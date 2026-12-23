"""The practice command without Docker: its people, its settings and what it refuses. CI runs the real containers."""
import contextlib, importlib.util, io, json, os, re, socket, stat, subprocess, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("practice", ROOT / "practice/practice.py")
practice = importlib.util.module_from_spec(spec); spec.loader.exec_module(practice)
from server.serve import safe_name

class Practice(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        p = patch.dict(os.environ, {"XDG_STATE_HOME": self.tmp.name}); p.start(); self.addCleanup(p.stop)

    def test_people_are_invented_complete_and_well_formed(self):
        books = json.loads((ROOT / "practice/people.json").read_text(encoding="utf-8"))["books"]
        for b in books:
            ids = [p["id"] for p in b["people"]]
            self.assertEqual(len(ids), len(set(ids))); self.assertTrue(safe_name(b["address"]))
            for p in b["people"]:
                self.assertLessEqual(set(p.get("members", [])), set(ids)); self.assertTrue(safe_name(p.get("file", p["id"] + ".vcf")))
                for _, number in p.get("phone", []): self.assertRegex(number, r"^\+1 555 01\d\d$")
                for _, mail in p.get("email", []): self.assertRegex(mail, r"@example\.com$")
                raw = practice.card(p); lines = raw.split("\r\n")
                self.assertEqual((lines[0], lines[-2], lines[-1]), ("BEGIN:VCARD", "END:VCARD", "")); self.assertNotRegex(raw, r"(?<!\r)\n")
        self.assertIn("NOTE:a\\, b\\; c\\nd\\\\", practice.card({"id": "x", "name": "X Y", "note": "a, b; c\nd\\"}))

    def test_reachable_from_this_computer_only_and_radicale_not_at_all(self):
        text = (ROOT / "practice/compose.yaml").read_text()
        self.assertEqual(re.findall(r"ports: (.*)", text), ['["127.0.0.1:${PRACTICE_PORT:?Use practice.py}:8787"]'])
        self.assertIn("inside: {internal: true}", text); self.assertEqual(text.count('restart: "no"'), 2)
        for rule in ("read_only: true", "cap_drop: [ALL]", "no-new-privileges:true", "mem_limit: 128m"): self.assertEqual(text.count(rule), 2, rule)
        self.assertRegex(practice.RADICALE, r"^ghcr\.io/kozea/radicale@sha256:[0-9a-f]{64}$"); self.assertNotIn("goreecloud.com", text)

    def test_settings_are_private_and_the_password_is_new_each_time(self):
        with patch.object(practice, "has_image", return_value=True):
            first = practice.write_settings(8787)
            self.assertEqual(stat.S_IMODE(practice.folder().stat().st_mode), 0o700)
            self.assertEqual(stat.S_IMODE((practice.folder() / "practice.json").stat().st_mode), 0o600)
            self.assertEqual({f.name for f in practice.folder().iterdir()}, set(practice.FILES))
            names = subprocess.run(["openssl", "x509", "-in", str(practice.folder() / "cert.pem"), "-noout", "-ext", "subjectAltName"], capture_output=True, text=True).stdout
            self.assertIn("DNS:practice", names)
            with patch.object(practice, "run"): practice.clear(8787)
            self.assertFalse(practice.folder().exists())
            self.assertNotEqual(first["password"], practice.write_settings(8787)["password"])

    def test_removing_leaves_files_it_did_not_make(self):
        with patch.object(practice, "has_image", return_value=True): practice.write_settings(8787)
        mine = practice.folder() / "mine.txt"; mine.write_text("keep")
        with patch.object(practice, "run"): practice.clear(8787)
        self.assertEqual([f.name for f in practice.folder().iterdir()], ["mine.txt"])

    def test_docker_is_only_ever_asked_about_this_project(self):
        calls = []
        def fake(*cmd, **kw): calls.append(cmd); return subprocess.CompletedProcess(cmd, 0, "")
        with patch.object(practice, "run", fake), patch.object(practice, "has_image", return_value=False):
            practice.folder().mkdir(parents=True); (practice.folder() / "practice.json").write_text(json.dumps({"port": 9000, "password": "x", "had_radicale_image": False}))
            practice.clear(9000); practice.parts()
        for c in calls:
            text = " ".join(c); self.assertNotIn("prune", text)
            self.assertTrue(f"-p {practice.PROJECT} " in text or f"project={practice.PROJECT} " in text or c == ("docker", "image", "rm", practice.RADICALE), text)

    def test_starting_refuses_politely(self):
        ok = lambda *cmd, **kw: subprocess.CompletedProcess(cmd, 0, "")
        with patch.object(practice, "run", ok), patch.object(practice.shutil, "which", return_value="/x"):
            with socket.socket() as s:
                s.bind(("127.0.0.1", 0)); s.listen()
                with self.assertRaisesRegex(practice.Stop, "Choose another one"): practice.ready(s.getsockname()[1])
            with patch.object(practice, "parts", return_value={"containers": ["old"]}), self.assertRaisesRegex(practice.Stop, "Run remove first"): practice.ready(8787)
        with patch.object(practice.shutil, "which", return_value=None), self.assertRaisesRegex(practice.Stop, "Docker"): practice.ready(8787)

    def test_a_failed_start_cleans_up_after_itself(self):
        def fail(*a, **kw):
            if a[0] == "build": raise practice.Stop("build failed")
            return subprocess.CompletedProcess(a, 0, "")
        with patch.object(practice, "ready"), patch.object(practice, "has_image", return_value=True), patch.object(practice, "compose", fail), contextlib.redirect_stdout(io.StringIO()):
            with self.assertRaisesRegex(practice.Stop, "removed again"): practice.start(type("A", (), {"port": 8787}))
        self.assertFalse(practice.folder().exists())
