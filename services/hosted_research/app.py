"""PG public evidence pilot. One process, one writer loop, one paid slot."""
from contextlib import contextmanager, asynccontextmanager
from pathlib import Path
import json
import logging
import os
import secrets
import sqlite3
import threading
import time

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field
import httpx

import evidence
import provider

ROOT = Path(__file__).parent
DB = Path(os.getenv("STATE_DIRECTORY", ".")) / "research.db"
BASE = "/research-lab"
ORIGINS = {"https://app.puregamma.ai", "https://new.puregamma.ai"}
ACTIVE = ("queued", "creating", "dispatching", "running")
log = logging.getLogger("uvicorn.error")


@contextmanager
def db():
    con = sqlite3.connect(DB, timeout=4)
    con.row_factory = sqlite3.Row
    try:
        with con:
            yield con
    finally:
        con.close()


def init():
    with db() as c:
        c.execute("""CREATE TABLE IF NOT EXISTS jobs(
            id TEXT PRIMARY KEY, owner TEXT, hash TEXT, frozen TEXT, created INTEGER,
            status TEXT, sid TEXT, versions TEXT, report TEXT, closed INTEGER DEFAULT 0)""")
        # A crash during creation can only leave an empty session. Never
        # re-submit ambiguous inputs. Poll the stored session instead.
        c.execute("UPDATE jobs SET status='failed' WHERE status='creating'")
        c.execute("UPDATE jobs SET status='running' WHERE status='dispatching'")


def update(job, status, report=None):
    with db() as c:
        c.execute("UPDATE jobs SET status=?,report=? WHERE id=? AND status=?",
                  (status, report, job["id"], job["status"]))


def tick():
    with db() as c:
        job = c.execute("""SELECT * FROM jobs WHERE status IN ('queued','running')
            OR (sid IS NOT NULL AND closed=0) ORDER BY created LIMIT 1""").fetchone()
    if not job:
        return
    sid, job_id = job["sid"], job["id"]
    if job["status"] not in ACTIVE:
        if provider.close(sid):
            with db() as c:
                c.execute("UPDATE jobs SET closed=1 WHERE id=?", (job_id,))
        return
    if time.time() >= job["created"] + 1800:
        update(job, "timed_out")
        return
    if not provider.configured():
        update(job, "failed")
        return
    frozen = json.loads(job["frozen"])
    if not sid:
        with db() as c:
            if not c.execute("UPDATE jobs SET status='creating' WHERE id=? AND status='queued'",
                             (job_id,)).rowcount:
                return
        try:
            sid, av, ev = provider.create(job_id)
            with db() as c:
                c.execute("UPDATE jobs SET sid=?,versions=? WHERE id=?",
                          (sid, json.dumps([av, ev, provider.MODEL]), job_id))
                if not c.execute("""UPDATE jobs SET status='dispatching'
                           WHERE id=? AND status='creating'""", (job_id,)).rowcount:
                    return
            provider.send(sid, {"repo": frozen["repo"], "items": frozen["items"]})
            state = "running"
        except httpx.TransportError:
            state = "running" if sid else "failed"
        except Exception as exc:
            log.warning("Dispatch stopped: %s", type(exc).__name__)
            state = "failed"
        with db() as c:
            c.execute("""UPDATE jobs SET status=? WHERE id=?
                      AND status IN ('creating','dispatching')""", (state, job_id))
        return
    try:
        text = provider.read_result(sid)
        if text is not None:
            if time.time() >= job["created"] + 1800:
                update(job, "timed_out")
            else:
                update(job, "completed" if evidence.validate(text, frozen) else "degraded", text)
    except httpx.TransportError:
        return
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code != 429 and exc.response.status_code < 500:
            update(job, "failed")
    except Exception:
        update(job, "failed")


def pump(stop):
    while not stop.wait(5):
        try:
            tick()
        except Exception as exc:
            log.warning("Research reconciliation pending: %s", type(exc).__name__)
            stop.wait(25)


@asynccontextmanager
async def lifespan(_):
    init()
    stop = threading.Event()
    worker = threading.Thread(target=pump, args=(stop,), daemon=True)
    worker.start()
    yield
    stop.set()
    worker.join(15)


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def headers(req, call_next):
    response = await call_next(req)
    response.headers.update({"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer", "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; "
        "frame-ancestors 'none'; base-uri 'none'; form-action 'none'"})
    return response


@app.get(BASE)
@app.get(BASE + "/")
def home():
    return FileResponse(ROOT / "index.html")


@app.get(BASE + "/lab.js")
def script():
    return FileResponse(ROOT / "lab.js", media_type="application/javascript")


@app.get(BASE + "/lab.css")
def styles():
    return FileResponse(ROOT / "lab.css", media_type="text/css")


@app.get(BASE + "/status")
def health():
    return {"ok": True, "source": "public-releases", "hosted": provider.configured(),
            "revision": os.getenv("PG_BUILD", "dev")[:12]}


@app.get(BASE + "/evidence/{source}")
def public(source: str):
    if source not in evidence.SOURCES:
        raise HTTPException(404)
    try:
        return evidence.snapshot(source)
    except Exception:
        raise HTTPException(503, "Public source unavailable") from None


def admin(request: Request):
    if request.method == "POST" and (request.headers.get("origin") not in ORIGINS
            or request.headers.get("x-pg-research") != "1"):
        raise HTTPException(403)
    if not provider.configured():
        raise HTTPException(503, "Hosted research disabled")
    cookie = request.cookies.get("pg_session", "")
    if not cookie or len(cookie) > 4096 or ";" in cookie:
        raise HTTPException(401)
    try:
        with httpx.Client(timeout=5, trust_env=False, cookies={"pg_session": cookie}) as client:
            response = client.get("https://api.puregamma.ai/me")
        if response.status_code in (401, 403):
            raise HTTPException(response.status_code)
        response.raise_for_status()
        user = response.json()["user"]
        if user["role"] != "admin" or not user.get("id"):
            raise HTTPException(403)
        return str(user["id"])
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503, "PG identity unavailable") from None


class Start(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: str = Field(max_length=18)
    digest: str = Field(pattern="^[0-9a-f]{64}$")


@app.post(BASE + "/jobs")
def start(body: Start, owner=Depends(admin)):
    snap = public(body.source)
    if not secrets.compare_digest(body.digest, snap["digest"]):
        raise HTTPException(409, "Refresh the evidence before approval")
    now = int(time.time())
    with db() as c:
        c.execute("BEGIN IMMEDIATE")
        old = c.execute("""SELECT id FROM jobs WHERE owner=? AND hash=? AND created>?
            AND status NOT IN ('failed','timed_out','canceled')""",
                        (owner, body.digest, now-86400)).fetchone()
        if old:
            return {"id": old["id"]}
        if c.execute("""SELECT 1 FROM jobs WHERE status IN ('queued','running','creating',
                'dispatching') OR (sid IS NOT NULL AND closed=0)""").fetchone():
            raise HTTPException(429, "Worker busy")
        if c.execute("SELECT count(*) FROM jobs WHERE created>?", (now-86400,)).fetchone()[0] >= 3:
            raise HTTPException(429, "Daily pilot limit")
        key = secrets.token_hex(16)
        c.execute("INSERT INTO jobs(id,owner,hash,frozen,created,status) VALUES(?,?,?,?,?,?)",
                  (key, owner, body.digest, json.dumps(snap), now, "queued"))
        return {"id": key}


@app.get(BASE + "/jobs")
def jobs(owner=Depends(admin)):
    with db() as c:
        rows = c.execute("""SELECT id,status,created,report,frozen,closed,sid IS NOT NULL AS remote
            FROM jobs WHERE owner=? ORDER BY created DESC LIMIT 10""", (owner,)).fetchall()
        return [dict(dict(r), frozen=json.loads(r["frozen"])) for r in rows]


@app.post(BASE + "/jobs/{key}/cancel")
def cancel(key: str, owner=Depends(admin)):
    with db() as c:
        if not c.execute("""UPDATE jobs SET status='canceled' WHERE id=? AND owner=?
                AND status IN ('queued','creating','dispatching','running')""", (key, owner)).rowcount:
            raise HTTPException(409)
        return {"status": "canceled"}
