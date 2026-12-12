# PureGamma public research pilot

Same-origin mount at /research-lab on app.puregamma.ai and new.puregamma.ai.
The existing research, gateway, credits and trading services stay independent.
No database migration. The local path collects public version notes and creates
numbered Markdown exports. It performs no model inference. No arbitrary source
URLs, customer uploads, portfolio data, private queries or user API keys.
Release notes are excerpts. Check the original for dates and applicability.

Run in this directory with Python 3.12+, an isolated venv and requirements.txt.
Use python -m unittest -v test_lab and then python -m uvicorn app:app --workers 1
on a loopback port. Use a private writable STATE_DIRECTORY. Keep the SQLite
file across upgrades. Never run multiple workers against this pilot.
For Japan use pg-hosted-research.service, a versioned current symlink under
/opt/pg-hosted-research, venv-v1, and revision.env containing PG_BUILD.
In both Caddy site blocks add:

    @pgResearchLab path /research-lab /research-lab/*
    reverse_proxy @pgResearchLab 127.0.0.1:18316

Validate Caddy before reloading. Verify /research-lab/status and the four
evidence routes. Roll back the two matchers before removing this service.

## Optional Kimi international beta

Disabled unless all four server settings are configured. No access to PG's
application credentials. PG checks pg_session through the existing /me API.
Only authenticated administrators can initiate a paid task from the page.
Review data licensing and set a dedicated project spending limit before use.
Use an isolated project with no other agents or untrusted writers.
With an approved server-side KIMI_API_KEY run python provider.py --provision
once to create the tool-free agent and restricted environment. Wait for ready.
In /etc/puregamma/hosted-research.env (root only, 0600) provide KIMI_API_KEY,
PG_KHA_AGENT and PG_KHA_ENV with the returned IDs, and PG_KHA_ENABLED=1.
Restart this unit only. Check status, then approve one public release review.
The beta API must be validated with real credentials before expanding access.

One global slot, three attempts per rolling day, 30 minute deadline. Session
history is polled for one end_turn. No blind resubmission after a lost reply.
Terminal results are immutable. Unconfirmed remote closure holds the slot.
Disable new work by setting PG_KHA_ENABLED=0 and restarting with credentials
retained for cleanup. Check for open sessions on the vendor console before
revoking access. Archive is not deletion. Apply a retention policy separately.
Costs are borne by the project. There is no per-user billing, automatic USD
cap or link to prepaid balances. No automatic notification or order placement.

### Japan interactive setup

Instead of manual provisioning, on a fresh installation run this command in
an administrator terminal on the host with a dedicated project key ready.

    sudo /opt/pg-hosted-research/venv-v1/bin/python -B /opt/pg-hosted-research/current/enable.py

The command prompts for confirmation and a hidden key, creates project resources,
waits for the environment, writes a new root-only config and restarts only this
pilot. It refuses to overwrite existing configuration. Check the printed IDs
before retrying an interrupted setup. Readiness does not imply paid inference
was tested. Do not put the key on the command line.
