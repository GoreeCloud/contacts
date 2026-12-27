"""CI only: starts the real practice copy in Docker, checks it from outside, and proves that removing it leaves nothing."""
import json, re, subprocess, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; sys.path[:0] = [str(ROOT / "practice"), str(ROOT)]
import practice
def sh(*c, ok=True):
    r = subprocess.run(c, text=True, capture_output=True)
    if ok and r.returncode: sys.exit(f"{c}: {r.stdout}{r.stderr}")
    return r
def cmd(*a): r = sh(sys.executable, str(ROOT / "practice/practice.py"), *a); print(r.stdout); return r.stdout
FIND = '<c:addressbook-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:prop><d:getetag/><c:address-data/></d:prop><c:filter/></c:addressbook-query>'
def people(client, book="family"):
    status, text = client.ask("REPORT", f"/dav/practice/{book}/", FIND, Content_Type="application/xml", Depth="1"); assert status == 207, (status, text[:300]); return text
# As on a computer that keeps new files private to their owner: nobody else may read the source here.
for top in ("server", "web", "practice"):
    for f in [ROOT / top, *(ROOT / top).rglob("*")]:
        if "node_modules" not in f.parts: f.chmod(0o700 if f.is_dir() else 0o600)
before = {k: sh("docker", *c).stdout for k, c in {"containers": ("ps", "-aq"), "volumes": ("volume", "ls", "-q"), "networks": ("network", "ls", "-q"), "images": ("image", "ls", "-aq")}.items()}
assert "no practice copy" in cmd("status")
out = cmd("start", "--port", "8799"); info = practice.saved(); assert info["password"] in out and "http://localhost:8799" in out
c = practice.Client(info); text = people(c); assert text.count("BEGIN:VCARD") == 16 and "Inés Calloway" in text, text.count("BEGIN:VCARD"); assert people(c, "work").count("BEGIN:VCARD") == 2
wrong = practice.Client({**info, "password": "wrong"}); assert wrong.ask("PROPFIND", "/dav/practice/", "<x/>", Content_Type="application/xml", Depth="1")[0] == 401
assert c.ask("GET", "/", Host="127.0.0.1:8799")[0] == 421 and c.ask("GET", "/")[0] == 200
files = re.findall(r'(?:src|href)="(/[^"]+)"', c.ask("GET", "/")[1]); assert len(files) >= 5, files
for f in files + ["/assets/keyline-LICENSE.txt"]: assert c.ask("GET", f)[0] == 200, f
names = practice.parts()["containers"]; assert len(names) == 2, names
for n in names:
    i = json.loads(sh("docker", "inspect", n).stdout)[0]; h = i["HostConfig"]
    assert h["Memory"] == h["MemorySwap"] == 128 * 1024 ** 2 and h["ReadonlyRootfs"] and h["CapDrop"] == ["ALL"] and h["RestartPolicy"]["Name"] == "no" and not h["Privileged"], n
    assert i["Config"]["User"] not in ("", "0", "root"), n
    shared = [m["Source"] for m in i["Mounts"] if m["Type"] == "bind"]; assert all(s.startswith(str(practice.folder()) + "/") for s in shared), shared
    bound = [b for v in (h["PortBindings"] or {}).values() for b in v]; assert bound == ([{"HostIp": "127.0.0.1", "HostPort": "8799"}] if "contacts-" in n.replace(practice.PROJECT, "") else []), (n, bound)
    print(n, i["State"]["Health"]["Status"], sh("docker", "stats", "--no-stream", "--format", "{{.MemUsage}}", n).stdout.strip())
radicale = next(n for n in names if "radicale" in n)
assert sh("docker", "exec", radicale, "curl", "-sS", "-m", "5", "https://example.com", ok=False).returncode, "Radicale could reach the internet"
own = sh("hostname", "-I").stdout.split()[0]; assert sh("curl", "-sS", "-m", "5", f"http://{own}:8799/", ok=False).returncode, "reachable from the network"
assert c.ask("PUT", "/dav/practice/family/new.vcf", practice.card({"id": "new", "name": "Kept Person"}), Content_Type="text/vcard", If_None_Match="*")[0] == 201
cmd("stop"); assert sh("curl", "-sS", "-m", "5", "http://localhost:8799/", ok=False).returncode; cmd("start"); assert "Kept Person" in people(c), "changes were lost"
# An update builds the version in the folder, keeps the people and the password, and leaves no old image behind.
assert json.loads(c.ask("GET", "/server.json")[1]) == {"server": "https://practice", "places": [{"place": "radicale", "server": "https://practice"}]}
serve = ROOT / "server/serve.py"; images = lambda: sorted(sh("docker", "image", "ls", "-aq", "--no-trunc").stdout.split()); had = images()
serve.write_text(serve.read_text() + "# changed\n"); assert info["password"] in cmd("update") and practice.saved() == info
assert people(practice.Client(info)) == people(c) and len(images()) == len(had) and images() != had, (had, images())
assert "Removed" in cmd("remove", "--yes") and "no practice copy" in cmd("status") and not practice.folder().exists()
after = {k: sh("docker", *c).stdout for k, c in {"containers": ("ps", "-aq"), "volumes": ("volume", "ls", "-q"), "networks": ("network", "ls", "-q"), "images": ("image", "ls", "-aq")}.items()}
assert before == after, (before, after)
print("PASS practice copy: started, reachable from this computer only, limited, stopped, started again with changes kept, removed without a trace")
