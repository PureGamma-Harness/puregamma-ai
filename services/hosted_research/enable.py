"""Interactive server-side setup for the PG Kimi research pilot. Never logs the key."""
import getpass
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import urllib.request
import json

import provider


def main():
    if os.geteuid() or not sys.stdin.isatty() or not sys.stderr.isatty():
        raise SystemExit("Run from an interactive administrator terminal.")
    conf = Path("/etc/puregamma/hosted-research.env")
    if conf.exists() or conf.is_symlink():
        raise SystemExit("Existing configuration preserved. Review the service settings first.")
    print("This creates an isolated Kimi agent and cloud environment and enables admin-only paid runs.")
    print("Use a dedicated international project with spending limits. No research will be submitted now.")
    if input("Type ENABLE to continue: ") != "ENABLE":
        return
    secret = getpass.getpass("Kimi international project API key (hidden): ").strip()
    if not re.fullmatch(r"[A-Za-z0-9_.=-]{16,512}", secret):
        raise SystemExit("Invalid key format. No changes made.")
    os.environ["KIMI_API_KEY"] = secret
    env = provider.identifier(provider.request("POST", "environments", {
        "name": "PG public research", "config": {"type": "cloud", "networking": provider.NETWORK}})["id"])
    print("PG_KHA_ENV=" + env)
    for _ in range(90):
        status = provider.request("GET", "environments/" + env)["build_status"]
        if status == "ready":
            break
        if status == "failed":
            raise SystemExit("Environment build failed. Review the printed environment ID.")
        time.sleep(5)
    else:
        raise SystemExit("Environment is still building. Review the printed environment ID.")
    agent = provider.identifier(provider.request("POST", "agents", {
        "name": "PG public releases", "model": provider.MODEL,
        "system": provider.SYSTEM, "tools": provider.TOOLS})["id"])
    print("PG_KHA_AGENT=" + agent)
    del os.environ["KIMI_API_KEY"]
    settings = f"PG_KHA_ENV={env}\nPG_KHA_AGENT={agent}\nKIMI_API_KEY={secret}\nPG_KHA_ENABLED=1\n"
    conf.parent.mkdir(exist_ok=True, mode=0o700)
    fd = os.open(conf, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(settings)
        f.flush()
        os.fsync(f.fileno())
    try:
        subprocess.run(["systemctl", "restart", "pg-hosted-research.service"], check=True)
        for _ in range(12):
            time.sleep(1)
            try:
                with urllib.request.urlopen("http://127.0.0.1:18316/research-lab/status", timeout=2) as r:
                    if json.load(r).get("hosted") is True:
                        print("Configuration loaded. No inference has been run.")
                        return
            except OSError:
                continue
        raise RuntimeError("Readiness check failed")
    except BaseException:
        conf.write_text(settings.replace("PG_KHA_ENABLED=1", "PG_KHA_ENABLED=0"))
        subprocess.run(["systemctl", "restart", "pg-hosted-research.service"], check=False)
        raise


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        raise SystemExit("Setup stopped: " + type(exc).__name__ +
                         ". Inspect provider resources before retrying.") from None
