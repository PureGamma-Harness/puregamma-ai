"""Fixed public sources only. No client-supplied URL, prompt or account data."""
import hashlib
import json
import re
import threading
import time
import httpx

SOURCES = {
    "spot": "binance/binance-spot-api-docs",
    "ccxt": "ccxt/ccxt",
    "nautilus": "nautechsystems/nautilus_trader",
    "kha": "MoonshotAI/kha",
}
cache = {}
lock = threading.Lock()


def clean(text):
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"https?://\S+|<[^>]*>|@[\w-]+", "", text)
    text = re.sub(r"[\w.+-]+@[\w.-]+|\b[a-zA-Z0-9_-]{36,}\b", "[redacted]", text)
    return " ".join(text.split())[:650]


def gather(key):
    repo = SOURCES[key]
    url = "https://github.com/" + repo
    if key == "spot":
        res = httpx.get("https://raw.githubusercontent.com/" + repo + "/master/CHANGELOG.md",
                        timeout=8, trust_env=False)
        res.raise_for_status()
        rows = re.split(r"(?m)^### (\d{4}-\d\d-\d\d)\s*$", res.text)[1:]
        entries = list(zip(rows[::2], rows[1::2]))
        url += "/blob/master/CHANGELOG.md"
    else:
        res = httpx.get("https://api.github.com/repos/" + repo + "/releases?per_page=8",
                        timeout=8, trust_env=False)
        res.raise_for_status()
        entries = [(r["published_at"][:10] + " · " + r["tag_name"], r["body"])
                   for r in res.json() if r.get("published_at") and r.get("body")]
        url += "/releases"
    items = [{"n": i, "release": clean(title), "excerpt": clean(body)}
             for i, (title, body) in enumerate(entries[:8], 1)]
    if not items or any(not i["excerpt"] for i in items):
        raise ValueError("Missing public source")
    public = {"repo": repo, "items": items}
    digest = hashlib.sha256(json.dumps(public, sort_keys=True).encode()).hexdigest()
    return dict(public, digest=digest, observed=int(time.time()), url=url)


def snapshot(key):
    with lock:
        stamp, result = cache.get(key, (0, None))
        if time.time() - stamp > (900 if result else 60):
            cache[key] = (time.time(), None)
            result = gather(key)
            cache[key] = (time.time(), result)
        if not result:
            raise ValueError("No recent snapshot")
        return result


def validate(text, frozen):
    prose = re.sub(r"```[\s\S]*?(?:```|$)|`[^`]*`", "", text)
    refs = re.findall(r"\[([1-9]\d{0,2})\]", prose)
    rest = re.sub(r"\[[1-9]\d{0,2}\]", "", prose)
    if not refs or "[" in rest or "]" in rest:
        return False
    return set(map(int, refs)) <= {item["n"] for item in frozen["items"]}
