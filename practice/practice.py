#!/usr/bin/env python3
"""A practice copy of Contacts on this computer, with invented people and a small test server in place of GoreeCloud DAV.

    python3 practice/practice.py start     sets it up, or starts it again after a restart of the computer
    python3 practice/practice.py status    shows whether it runs and how to sign in
    python3 practice/practice.py update    builds the version in this folder and keeps what you changed
    python3 practice/practice.py stop      stops it and keeps what you changed
    python3 practice/practice.py remove    removes it with everything in it

The test server is Radicale, the open-source engine that GoreeCloud DAV is built on. Only this practice copy and nothing in Contacts uses it.
It never contacts a real DAV, changes no network setting, and doesn't start by itself.
"""
import argparse, base64, getpass, http.client, json, os, secrets, shutil, socket, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJECT = "goreecloud-contacts-practice"
FILES = ("cert.pem", "key.pem", "config", "users", "practice.json")
RADICALE = next(l.split("image:")[1].strip() for l in (HERE / "compose.yaml").read_text().splitlines() if "image:" in l)
CONFIG = """[server]
hosts = 0.0.0.0:443
ssl = True
certificate = /etc/radicale/cert.pem
key = /etc/radicale/key.pem
[auth]
type = htpasswd
htpasswd_filename = /etc/radicale/users
htpasswd_encryption = plain
[rights]
type = owner_only
[storage]
filesystem_folder = /var/lib/radicale/collections
[web]
type = none
"""

class Stop(Exception):
    pass

def folder():
    base = os.environ.get("XDG_STATE_HOME") or Path.home() / ".local/state"
    return Path(base) / PROJECT

def run(*cmd, check=True, show=False, env=None):
    r = subprocess.run(cmd, text=True, env=env, stdout=None if show else subprocess.PIPE, stderr=None if show else subprocess.STDOUT)
    if check and r.returncode:
        raise Stop(f"This step failed: {' '.join(cmd[:4])} …\n{(r.stdout or '').strip()[-1500:]}")
    return r

def compose(*args, port, **kw):
    env = dict(os.environ, PRACTICE_PORT=str(port), PRACTICE_DIR=str(folder()))
    return run("docker", "compose", "-p", PROJECT, "-f", str(HERE / "compose.yaml"), *args, env=env, **kw)

def saved():
    f = folder() / "practice.json"
    return json.loads(f.read_text()) if f.is_file() else None

def parts():
    """Everything Docker keeps for this project, by its own label."""
    label = f"label=com.docker.compose.project={PROJECT}"
    return {kind: run("docker", *cmd, "--filter", label, "--format", fmt).stdout.split() for kind, cmd, fmt in (
        ("containers", ("ps", "-a"), "{{.Names}}"), ("volumes", ("volume", "ls"), "{{.Name}}"),
        ("networks", ("network", "ls"), "{{.Name}}"), ("images", ("image", "ls"), "{{.ID}}"))}

def has_image(name):
    return run("docker", "image", "inspect", name, check=False).returncode == 0

def ready(port):
    if not shutil.which("docker") or run("docker", "compose", "version", check=False).returncode:
        raise Stop("Docker with Compose is needed.")
    if run("docker", "info", check=False).returncode:
        raise Stop("Docker isn't running, or you may not use it.")
    if not shutil.which("openssl"):
        raise Stop("openssl is needed to encrypt the connection between Contacts and its test server.")
    if any(parts().values()):
        raise Stop("Parts of an earlier practice copy are still here. Run remove first.")
    with socket.socket() as s:
        try:
            s.bind(("127.0.0.1", port))
        except OSError:
            raise Stop(f"Port {port} is in use. Choose another one with --port.")
    try:
        free = int(next(l for l in open("/proc/meminfo") if l.startswith("MemAvailable")).split()[1]) // 1024
        if free < 1200:
            raise Stop(f"Only {free} MB of memory is free. Setting up needs about 1200 MB for a few minutes.")
    except (OSError, StopIteration):
        pass
    if shutil.disk_usage(Path.home()).free < 4 * 1024 ** 3:
        raise Stop("At least 4 GB of free disk space is needed.")

def write_settings(port):
    d = folder()
    d.mkdir(parents=True, mode=0o700)
    d.chmod(0o700)  # Only you can open the folder. The files inside must be readable for the containers' own users.
    password = "-".join(secrets.token_hex(2) for _ in range(3))
    run("openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "365", "-subj", "/CN=practice", "-addext",
        "subjectAltName=DNS:practice", "-keyout", str(d / "key.pem"), "-out", str(d / "cert.pem"))
    (d / "config").write_text(CONFIG)
    (d / "users").write_text(f"practice:{password}\n")
    info = {"port": port, "password": password, "had_radicale_image": has_image(RADICALE)}
    (d / "practice.json").write_text(json.dumps(info))
    for f in FILES:
        (d / f).chmod(0o600 if f == "practice.json" else 0o644)
    return info

class Client:
    """Adds the invented people the same way the web app would: through the gateway, never around it."""
    def __init__(self, info):
        self.port = info["port"]
        self.auth = "Basic " + base64.b64encode(f"practice:{info['password']}".encode()).decode()
    def ask(self, method, path, body=None, **headers):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=30)
        base = {"Host": f"localhost:{self.port}", "Origin": f"http://localhost:{self.port}", "Authorization": self.auth,
                "X-GC-Contacts": "1", "X-GC-DAV-Origin": "https://practice", "Sec-Fetch-Site": "same-origin"}
        try:
            c.request(method, path, body.encode() if body else None, {**base, **{k.replace("_", "-"): v for k, v in headers.items()}})
            r = c.getresponse()
            return r.status, r.read().decode("utf-8", "replace")
        finally:
            c.close()

def card(p):
    esc = lambda s: s.replace("\\", "\\\\").replace("\n", "\\n").replace(",", "\\,").replace(";", "\\;")
    given, _, family = p["name"].partition(" ")
    lines = ["BEGIN:VCARD", "VERSION:3.0", "UID:" + p["id"], "FN:" + esc(p["name"])]
    if "members" in p:
        lines += ["X-ADDRESSBOOKSERVER-KIND:group"] + ["X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:" + m for m in p["members"]]
    else:
        lines += [f"N:{esc(family)};{esc(given)};;;"]
        lines += [f"{key}:{esc(p[k])}" for k, key in (("work", "ORG"), ("title", "TITLE"), ("nickname", "NICKNAME"), ("birthday", "BDAY"), ("web", "URL"), ("note", "NOTE")) if k in p]
        lines += [f"TEL;TYPE={t}:{v}" for t, v in p.get("phone", [])] + [f"EMAIL;TYPE={t}:{v}" for t, v in p.get("email", [])]
        lines += [f"ADR;TYPE={t}:;;{esc(street)};{esc(city)};;;" for t, street, city in p.get("address", [])]
        lines += [f"X-GOREECLOUD-{flag.upper()}:TRUE" for flag in ("favorite", "archived", "trashed") if p.get(flag)]
    return "\r\n".join(lines + ["END:VCARD", ""])

def add_people(info):
    client = Client(info)
    for book in json.loads((HERE / "people.json").read_text(encoding="utf-8"))["books"]:
        path = f"/dav/practice/{book['address']}/"
        status, _ = client.ask("MKCOL", path, '<d:mkcol xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:set><d:prop><d:resourcetype><d:collection/><c:addressbook/></d:resourcetype>'
                               f'<d:displayname>{book["name"]}</d:displayname></d:prop></d:set></d:mkcol>', Content_Type="application/xml")
        if status != 201:
            raise Stop(f"The address book {book['name']} could not be added ({status}).")
        for p in book["people"]:
            status, _ = client.ask("PUT", path + p.get("file", p["id"] + ".vcf"), card(p), Content_Type="text/vcard", If_None_Match="*")
            if status != 201:
                raise Stop(f"{p['name']} could not be added ({status}).")

def how(info):
    print(f"""
  Open       http://localhost:{info['port']}
  User       practice
  Password   {info['password']}

Everyone in it is invented. Don't add real contacts.
That address works on this computer only. If it has no screen, or to use your phone, keep this running in a terminal
on the other device, then open the same address there:
  ssh -N -L {info['port']}:localhost:{info['port']} {getpass.getuser()}@{socket.gethostname()}""")

def start(args):
    info = saved()
    if info:
        compose("up", "-d", "--no-build", "--wait", "--wait-timeout", "90", port=info["port"])
        print("The practice copy runs.")
        return how(info)
    ready(args.port)
    print("Setting up the practice copy. The first time takes a few minutes.")
    try:
        info = write_settings(args.port)
        compose("build", "--quiet", port=args.port)
        compose("up", "-d", "--wait", "--wait-timeout", "120", port=args.port)
        add_people(info)
    except BaseException as e:
        logs = compose("logs", "--no-color", "--tail", "20", port=args.port, check=False).stdout or ""
        clear(args.port)
        if isinstance(e, Stop):
            raise Stop(f"{e}\n{logs.strip()}\nEverything set up so far was removed again.") from None
        raise
    print("The practice copy runs.")
    how(info)

def update(args):
    info = saved()
    if not info:
        return print("There is no practice copy on this computer.")
    print("Building the version in this folder. Your changes and the password stay.")
    image = lambda: run("docker", "ps", "-aq", "--no-trunc", "--filter", f"label=com.docker.compose.project={PROJECT}", "--filter", "label=com.docker.compose.service=contacts").stdout.split()
    built = lambda: run("docker", "inspect", "--format", "{{.Image}}", *image()).stdout.strip()
    old = built() if image() else ""
    compose("build", "--quiet", port=info["port"])
    compose("up", "-d", "--wait", "--wait-timeout", "120", port=info["port"])
    if old and old != built():
        run("docker", "image", "rm", old, check=False)
    print("The practice copy runs the version in this folder.")
    how(info)

def status(args):
    info = saved()
    if not info:
        return print("There is no practice copy on this computer.")
    names = run("docker", "ps", "--filter", f"label=com.docker.compose.project={PROJECT}", "--format", "{{.Names}}: {{.Status}}").stdout.strip()
    print(names or "It is stopped. Run start to use it again.")
    if names:
        how(info)

def stop(args):
    info = saved()
    if not info:
        return print("There is no practice copy on this computer.")
    compose("stop", port=info["port"])
    print("Stopped. Your changes are kept. Run start to use it again.")

def clear(port):
    info = saved() or {}
    compose("down", "--volumes", "--rmi", "local", "--remove-orphans", "--timeout", "10", port=port, check=False)
    if info and not info.get("had_radicale_image", True):
        run("docker", "image", "rm", RADICALE, check=False)
    d = folder()
    for f in FILES:
        (d / f).unlink(missing_ok=True)
    if d.is_dir() and not any(d.iterdir()):
        d.rmdir()

def remove(args):
    info = saved()
    if not info and not any(parts().values()) and not folder().exists():
        return print("There is no practice copy on this computer.")
    if not args.yes and input("Remove the practice copy and everything in it? Type yes: ").strip().lower() != "yes":
        return print("Nothing was removed.")
    clear(info["port"] if info else args.port)
    left = [f"{kind}: {', '.join(v)}" for kind, v in parts().items() if v] + ([str(folder())] if folder().exists() else [])
    if left:
        raise Stop("Not everything could be removed:\n" + "\n".join(left))
    print("Removed: both containers, their network, the invented contacts, the password and the image built for it.\n"
          "Docker keeps downloaded build parts for next time. `docker builder prune` frees them, for all your projects at once.")

def main():
    p = argparse.ArgumentParser(description="A practice copy of Contacts on this computer, with invented people.")
    p.add_argument("action", choices=("start", "status", "update", "stop", "remove"))
    p.add_argument("--port", type=int, default=8787, help="port on this computer for a new copy (8787)")
    p.add_argument("--yes", action="store_true", help="remove without asking")
    args = p.parse_args()
    if not 1024 <= args.port <= 65535:
        raise Stop("Choose a port from 1024 to 65535.")
    {"start": start, "status": status, "update": update, "stop": stop, "remove": remove}[args.action](args)

if __name__ == "__main__":
    try:
        main()
    except Stop as e:
        sys.exit(str(e))
    except KeyboardInterrupt:
        sys.exit("\nStopped.")
