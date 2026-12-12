import os
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

import app as lab
import evidence
import provider

SNAP = dict(repo="binance/binance-spot-api-docs", digest="a"*64, observed=123, url="https://github.com/",
            items=[dict(n=1, release="2026-12-03", excerpt="Public update")])
BODY = dict(source="spot", digest=SNAP["digest"])
HEADERS = {"Origin": "https://new.puregamma.ai", "X-PG-Research": "1"}
URL = "/research-lab/jobs"


class TestLab(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        lab.DB = Path(tmp.name) / "lab.db"
        lab.init()
        self.client = TestClient(lab.app)
        self.addCleanup(self.client.close)
        self.addCleanup(lab.app.dependency_overrides.clear)
        self.addCleanup(patch.stopall)
        patch.dict(os.environ, {"PG_KHA_ENABLED":"0", "PG_KHA_AGENT":"agent_test",
            "PG_KHA_ENV":"env_test", "KIMI_API_KEY":"offline"}).start()
        patch.object(evidence, "snapshot", return_value=SNAP).start()

    def pilot(self):
        os.environ["PG_KHA_ENABLED"] = "1"
        lab.app.dependency_overrides[lab.admin] = lambda:"owner"
        return self.client.post(URL, json=BODY).json()["id"]

    def row(self):
        return self.client.get(URL).json()[0]

    def test_disabled_and_origin(self):
        self.assertEqual(self.client.post(URL, json=BODY, headers=HEADERS).status_code,503)
        os.environ["PG_KHA_ENABLED"] = "1"
        self.assertEqual(self.client.post(URL,json=BODY).status_code,403)
        self.assertEqual(self.client.post(URL, json=BODY, headers=HEADERS).status_code,401)
        self.client.cookies.set("pg_session","test")
        with patch.object(httpx.Client, "get", return_value=httpx.Response(200,
                request=httpx.Request("GET","https://api.puregamma.ai/me"),
                json={"user":{"role":"user","id":"x"}})):
            self.assertEqual(self.client.post(URL,json=BODY,headers=HEADERS).status_code,403)

    def test_boundaries(self):
        key = self.pilot()
        self.assertEqual(self.pilot(), key)
        self.assertEqual(self.client.post(URL,json=dict(BODY,prompt="private")).status_code,422)
        self.assertEqual(self.client.post(URL,json=dict(BODY,digest="b"*64)).status_code,409)
        lab.app.dependency_overrides[lab.admin] = lambda:"other"
        self.assertEqual(self.client.get(URL).json(),[])
        self.assertEqual(self.client.post(URL+"/"+key+"/cancel").status_code,409)

    def test_run(self):
        self.pilot()
        with patch.object(provider,"create",return_value=("sesn_one","v1","v1")), \
                patch.object(provider,"send") as send:
            lab.tick()
            send.assert_called_once_with("sesn_one",{"repo":SNAP["repo"],"items":SNAP["items"]})
            lab.init()
            with patch.object(provider,"read_result",return_value="Public change [1]"):
                lab.tick()
            self.assertEqual(self.row()["status"],"completed")
            with patch.object(provider,"close",return_value=True):
                lab.tick()
            self.assertEqual(self.row()["closed"],1)

    def test_unknown_dispatch_and_late_cancel(self):
        key=self.pilot()
        with patch.object(provider,"create",return_value=("sesn_test","v","v")), \
                patch.object(provider,"send",side_effect=httpx.ReadTimeout("timeout")) as send:
            lab.tick()
            self.assertEqual(self.row()["status"],"running")
            def late(_):
                self.client.post(URL+"/"+key+"/cancel")
                return "late [1]"
            with patch.object(provider,"read_result",side_effect=late):
                lab.tick()
            self.assertEqual(send.call_count,1)
            self.assertEqual(self.row()["status"],"canceled")
            self.assertIsNone(self.row()["report"])

    def test_timeout(self):
        self.pilot()
        with patch.object(time,"time",return_value=time.time()+1801):
            lab.tick()
        self.assertEqual(self.row()["status"],"timed_out")

    def test_events(self):
        events = [{"id":"1","type":"session.status","data":{"status":"idle",
                    "stop_reason":{"type":"end_turn"}}},
                  {"id":"2","type":"agent.message","data":{"content":[{"type":"text","text":"A [1]"}]}}]
        with patch.object(provider,"request",return_value={"items":events}):
            self.assertEqual(provider.read_result("sesn_one"),"A [1]")
            events[0]["data"]["stop_reason"]["type"]="requires_action"
            with self.assertRaises(ValueError):
                provider.read_result("sesn_one")

    def test_isolation(self):
        def mock(method,path,payload=None):
            if path.startswith("agents/"):return {"version":"v1"}
            if path.startswith("environments/"):
                return {"config":{"type":"cloud","networking":provider.NETWORK},"build_status":"ready"}
            self.assertFalse(payload["agent_overrides"]["tools"][0]["default_config"]["enabled"])
            self.assertNotIn("resources",payload)
            return {"id":"sesn_1"}
        with patch.object(provider,"request",side_effect=mock):
            self.assertEqual(provider.create("run")[0],"sesn_1")
        with patch.object(provider,"request",side_effect=[{},{"config":{"type":"cloud",
                "networking":{"type":"unrestricted"}},"build_status":"ready"}]):
            with self.assertRaises(ValueError):provider.create("run")

    def test_evidence(self):
        for report in ("no evidence","[2]","[1] [0]","`[1]`"):
            self.assertFalse(evidence.validate(report,SNAP))
        with patch.object(httpx,"get",return_value=httpx.Response(200,request=httpx.Request("GET","https://example.org"),
              text="### 2026-12-03\n\n- Public update")):
            self.assertEqual(evidence.gather("spot")["items"][0]["release"],"2026-12-03")


class TestSetup(unittest.TestCase):
    def test_local_setup_no_network(self):
        import enable
        import io
        import contextlib
        import sys
        with tempfile.TemporaryDirectory() as tmp, patch.object(enable, "Path", return_value=Path(tmp)/"config"), \
                patch.object(os, "geteuid", return_value=0), patch.object(sys.stdin,"isatty",return_value=True), \
                patch.object(sys.stderr,"isatty",return_value=True), patch("builtins.input",return_value="ENABLE"), \
                patch.object(enable.getpass,"getpass",return_value="only-a-synthetic-test-input"), \
                patch.object(provider,"request", side_effect=[{"id":"env_demo"},{"build_status":"ready"},
                    {"id":"agent_demo"}]) as request, patch.object(enable.subprocess,"run") as command, \
                patch.object(time,"sleep"), patch.object(enable.urllib.request, "urlopen",
                    return_value=io.BytesIO(b'{"hosted":true}')), patch.dict(os.environ,{}), \
                contextlib.redirect_stdout(io.StringIO()) as result:
            enable.main()
            conf = Path(tmp)/"config"
            self.assertEqual(conf.stat().st_mode & 0o777,0o600)
            self.assertIn("PG_KHA_ENABLED=1",conf.read_text())
            self.assertNotIn("only-a-synthetic",result.getvalue())
            self.assertEqual(request.call_count,3)
            command.assert_called_once_with(["systemctl","restart","pg-hosted-research.service"],check=True)
            with self.assertRaises(SystemExit):
                enable.main()
