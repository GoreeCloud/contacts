#!/usr/bin/env python3
"""Contacts with two real servers at once: a Radicale of its own and the real GoreeCloud DAV. Both are thrown away afterwards.

    DAV_SOURCE=<folder of GoreeCloud/dav> DAV_PYTHON=<its test Python> python3 tests/two_servers_check.py

Everybody in it is invented. It opens ports on this computer only and contacts nothing else. Needs openssl.
"""
import base64, json, os, re, secrets, shutil, socket, ssl, subprocess, sys, tempfile, threading, time
import http.client
from contextlib import contextmanager
from pathlib import Path
from xml.etree import ElementTree

HERE = Path(__file__).resolve().parents[1]
DAV, PYTHON = Path(os.environ["DAV_SOURCE"]).resolve(), os.environ["DAV_PYTHON"]
LINK = "X-GOREECLOUD-LINK:0f8fad5b-d9cb-469f-a165-70867728950e"
BOOKS = b'<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:displayname/><d:current-user-privilege-set/></d:prop></d:propfind>'
ALL = (b'<c:addressbook-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:prop><d:getetag/><c:address-data/></d:prop>'
       b'<c:filter/></c:addressbook-query>')
NEW_BOOK = (b'<d:mkcol xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:set><d:prop><d:resourcetype><d:collection/><c:addressbook/>'
            b'</d:resourcetype><d:displayname>Made here</d:displayname></d:prop></d:set></d:mkcol>')

DONE = (200, 201, 204)  # Each of these says that a change or a deletion was carried out.

def card(uid, name, *lines):
    return "\r\n".join(["BEGIN:VCARD", "VERSION:3.0", "UID:" + uid, "FN:" + name, "N:" + name + ";;;;", *lines, "END:VCARD", ""]).encode()

def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]

def wait_for(port, what):
    for _ in range(150):
        try:
            socket.create_connection(("127.0.0.1", port), 1).close()
            return
        except OSError:
            time.sleep(0.1)
    raise SystemExit(what + " did not start")

def https_in_front(port, inside, cert, key):
    """DAV speaks plain HTTP to a web server beside it, which brings HTTPS. This stands in for that web server."""
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(cert, key)
    door = socket.create_server(("127.0.0.1", port))
    def pump(a, b):
        try:
            while data := a.recv(65536):
                b.sendall(data)
        except OSError:
            pass
        for s in (a, b):
            try:
                s.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
    def serve(raw):
        try:
            outer = context.wrap_socket(raw, server_side=True)
            inner = socket.create_connection(("127.0.0.1", inside), 5)
        except OSError:
            raw.close()
            return
        back = threading.Thread(target=pump, args=(inner, outer), daemon=True)
        back.start()
        pump(outer, inner)
        back.join(5)
        inner.close()
        outer.close()
    def accept():
        while True:
            threading.Thread(target=serve, args=(door.accept()[0],), daemon=True).start()
    threading.Thread(target=accept, daemon=True).start()

@contextmanager
def servers(root):
    """Yields (gateway port, {place: origin}, {place: password}, start and stop of DAV, logs)."""
    cert, key = root / "cert.pem", root / "key.pem"
    subprocess.run(["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2", "-subj", "/CN=localhost",
                    "-addext", "subjectAltName=DNS:localhost", "-keyout", key, "-out", cert], check=True, capture_output=True)
    ports = {name: free_port() for name in ("radicale", "dav", "inside", "gateway")}
    running, logs = {}, {}
    def start(name, *command, env=None, cwd=None):
        logs.setdefault(name, open(root / (name + ".log"), "ab"))
        running[name] = subprocess.Popen(command, env={**os.environ, **(env or {})}, cwd=cwd, stdout=logs[name], stderr=logs[name])
    def stop(name):
        p = running.pop(name)
        p.terminate()
        p.wait(20)
    try:
        password = secrets.token_urlsafe(18)
        (root / "users").write_text("owen:" + password + "\n")
        (root / "radicale.ini").write_text(f"""[server]
hosts = localhost:{ports['radicale']}
ssl = True
certificate = {cert}
key = {key}
[auth]
type = htpasswd
htpasswd_filename = {root / 'users'}
htpasswd_encryption = plain
[rights]
type = owner_only
[storage]
filesystem_folder = {root / 'radicale'}
[web]
type = none
""")
        start("radicale", PYTHON, "-B", "-m", "radicale", "--config", str(root / "radicale.ini"))
        settings = root / "dav.toml"
        settings.write_text(f"data = {json.dumps(str(root / 'dav'))}\nkey_file = {json.dumps(str(root / 'journal.key'))}\nlisten = \"127.0.0.1:{ports['inside']}\"\n")
        def admin(*words):
            done = subprocess.run([PYTHON, "-B", "-m", "services.dav_policy.admin", str(settings), *words], cwd=DAV, capture_output=True, text=True)
            if done.returncode:
                raise SystemExit("DAV's administrator tool: " + done.stderr[-400:])
            return json.loads(done.stdout)
        admin("prepare")
        for place, title in (("owen/home", "Home"), ("owen/school", "School"), ("anna/club", "Swim club"), ("anna/secret", "Secret")):
            admin("add", "contacts", place, title)
        for place, what in (("owen/home", "full"), ("owen/school", "read"), ("anna/club", "read")):
            admin("allow", "owen", place, what)
        device = admin("add-device", "owen", "contacts", "full")["password"]
        start_dav = lambda: (start("dav", PYTHON, "-B", "-m", "services.dav_policy.server", str(settings), cwd=DAV), wait_for(ports["inside"], "DAV"))
        start_dav()
        https_in_front(ports["dav"], ports["inside"], cert, key)
        origins = {name: f"https://localhost:{ports[name]}" for name in ("radicale", "dav")}
        start("gateway", sys.executable, "-B", str(HERE / "server/serve.py"), env={
            "GC_CONTACTS_UPSTREAM": origins["radicale"], "GC_CONTACTS_DAV_UPSTREAM": origins["dav"], "GC_CONTACTS_LOCAL_ONLY": "1",
            "GC_CONTACTS_PUBLIC_ORIGIN": f"http://localhost:{ports['gateway']}", "PORT": str(ports["gateway"]), "SSL_CERT_FILE": str(cert)})
        wait_for(ports["radicale"], "Radicale")
        wait_for(ports["gateway"], "Contacts")
        yield ports["gateway"], origins, {"radicale": password, "dav": device}, (start_dav, lambda: stop("dav")), root
    finally:
        for name in list(running):
            stop(name)
        for f in logs.values():
            f.close()

def main():
    if not (HERE / "web/dist").is_dir():
        raise SystemExit("Build web/dist first")
    root = Path(tempfile.mkdtemp(prefix="gc-contacts-two-"))
    root.chmod(0o700)
    try:
        with servers(root) as (port, origins, passwords, (start_dav, stop_dav), _):
            def ask(place, method, path, body=None, *, password=None, want, user="owen", **headers):
                login = base64.b64encode(f"{user}:{password or passwords[place]}".encode()).decode()
                c = http.client.HTTPConnection("127.0.0.1", port, timeout=40)
                c.request(method, "/dav" + path, body, {"Host": f"localhost:{port}", "Authorization": "Basic " + login, "X-GC-Contacts": "1", "X-GC-DAV-Origin": origins[place],
                          **{k.replace("_", "-"): v for k, v in headers.items()}})
                r = c.getresponse()
                data = r.read()
                c.close()
                assert r.status in (want if isinstance(want, tuple) else (want,)), f"{place} {method} {path}: {r.status} instead of {want}"
                return data
            xml = dict(Content_Type="application/xml", Depth="1")
            put = lambda place, path, raw, want=201, **h: ask(place, "PUT", path, raw, want=want, Content_Type="text/vcard", **(h or {"If_None_Match": "*"}))
            def books(place):
                tree = ElementTree.fromstring(ask(place, "PROPFIND", "/owen/", BOOKS, want=207, **xml))
                return {r.findtext("{DAV:}href"): r.findtext(".//{DAV:}displayname") for r in tree if r.find(".//{urn:ietf:params:xml:ns:carddav}addressbook") is not None}
            def changeable(place):
                """The address books that the web app offers for saving: the server says so itself."""
                tree = ElementTree.fromstring(ask(place, "PROPFIND", "/owen/", BOOKS, want=207, **xml))
                return {r.findtext("{DAV:}href") for r in tree if any(r.find(".//{DAV:}current-user-privilege-set/{DAV:}privilege/{DAV:}" + w) is not None for w in ("all", "write", "write-content"))}
            def everyone(place, book):
                tree = ElementTree.fromstring(ask(place, "REPORT", book, ALL, want=207, **xml))
                return {r.findtext("{DAV:}href"): (r.findtext(".//{DAV:}getetag"), re.sub(r"\r?\n[ \t]", "", r.findtext(".//{urn:ietf:params:xml:ns:carddav}address-data"))) for r in tree}

            ask("radicale", "PROPFIND", "/owen/", BOOKS, want=207, **xml)
            ask("radicale", "MKCOL", "/owen/family/", NEW_BOOK, want=201, Content_Type="application/xml")
            assert list(books("radicale")) == ["/owen/family/"]
            found = books("dav")
            assert found == {"/owen/home/": "Home", "/owen/school/": "School", "/owen/anna~club/": "Swim club"}, found
            print("ok: both servers are signed in to at the same time, and DAV lists a shared address book but not a secret one")

            for place, other in (("radicale", "dav"), ("dav", "radicale")):
                ask(place, "PROPFIND", "/owen/", BOOKS, want=401, password="wrong", **xml)
                ask(place, "PROPFIND", "/owen/", BOOKS, want=401, password=passwords[other], **xml)
            print("ok: the password of one server opens nothing on the other")

            nora = {"dav": "/owen/home/nora.vcf", "radicale": "/owen/family/nora.vcf"}
            for place, path in nora.items():
                put(place, path, card("nora-" + place, "Nora Field", "TEL;TYPE=CELL:(312) 555-0142", LINK, "X-OTHER-APP;TYPE=a:keep\\, this", "NOTE:Zürich " + "long " * 40))
            for place, path in nora.items():
                tag, raw = everyone(place, path.rsplit("/", 1)[0] + "/")[path]
                assert LINK in raw and "X-OTHER-APP" in raw and "keep\\, this" in raw and "Zürich" in raw, raw
                put(place, path, card("nora-" + place, "Nora Field", "BDAY:1980-03-08", LINK), want=DONE, If_Match=tag)
                put(place, path, card("nora-" + place, "Nora Lost", LINK), want=412, If_Match=tag)
                assert "BDAY" in everyone(place, path.rsplit("/", 1)[0] + "/")[path][1]
            print("ok: both keep the link and lines of other apps, and refuse a change that is based on an old version")

            # Transfer an actual server-normalized card to the other provider.
            # A successful response alone must never authorize moving its source.
            source = "/owen/family/fidelity.vcf"
            target = "/owen/home/fidelity.vcf"
            put("radicale", source, card("fidelity", "Fidelity Fixture",
                "X-OTHER-APP;TYPE=a:opaque", "X-OTHER-APP;TYPE=b:second", "NOTE:long " * 1 + "text " * 30))
            _, original = everyone("radicale", "/owen/family/")[source]
            put("dav", target, original.encode())
            _, copied = everyone("dav", "/owen/home/")[target]
            proof = r"""
import {arrived} from './web/src/places.js';
import {parse} from './web/src/cards.js';
const {original,copied}=JSON.parse(await new Promise(resolve=>{
 let s='';process.stdin.setEncoding('utf8');process.stdin.on('data',x=>s+=x);process.stdin.on('end',()=>resolve(s));
}));
if(!arrived(original,[parse(copied)])) process.exit(1);
if(arrived(original,[parse(copied.replace(/X-OTHER-APP[^\r\n]*\r?\n/,'') )])) process.exit(2);
"""
            subprocess.run(["node", "--input-type=module", "-e", proof], cwd=HERE,
                           input=json.dumps({"original": original, "copied": copied}).encode(), check=True)
            print("ok: actual cross-provider copy retains opaque fields and missing opaque fields refuse confirmation")


            put("dav", "/owen/school/x.vcf", card("x", "Not Allowed"), want=403)
            put("dav", "/owen/anna~club/x.vcf", card("x", "Not Allowed"), want=403)
            ask("dav", "MKCOL", "/owen/made-here/", NEW_BOOK, want=403, Content_Type="application/xml")
            assert {b for b in changeable("dav") if b in found} == {"/owen/home/"}, changeable("dav")
            assert "/owen/family/" in changeable("radicale")
            print("ok: both servers say which address books can be changed, and DAV names the read-only and the shared one as not")
            print("ok: DAV refuses changes in a read-only and in a shared address book, and new address books")

            stop_dav()
            ask("dav", "PROPFIND", "/owen/", BOOKS, want=502, **xml)
            assert nora["radicale"] in everyone("radicale", "/owen/family/")
            put("radicale", "/owen/family/ben.vcf", card("ben", "Ben Okafor"))
            start_dav()
            assert nora["dav"] in everyone("dav", "/owen/home/")
            print("ok: with DAV stopped, Radicale can be read and changed; DAV comes back with everything")

            for n in range(250):
                for place, book in (("dav", "/owen/home/"), ("radicale", "/owen/family/")):
                    put(place, f"{book}p{n}.vcf", card(f"{place}-{n}", f"Person {n}", f"TEL:(312) 555-{n:04}"))
            for place, book in (("dav", "/owen/home/"), ("radicale", "/owen/family/")):
                begin = time.monotonic()
                count = len(everyone(place, book))
                print(f"measured: {count} people from {place} in {time.monotonic() - begin:.2f} seconds")
                assert count >= 251

            for place, path in nora.items():
                ask(place, "DELETE", path, want=412, If_Match='"old"')
                ask(place, "DELETE", path, want=DONE, If_Match=everyone(place, path.rsplit("/", 1)[0] + "/")[path][0])
            print("ok: deleting needs the current version")
        said = b"".join((root / (n + ".log")).read_bytes() for n in ("gateway", "dav"))
        assert not any(p.encode() in said for p in passwords.values()) and b"Nora" not in said
        print("ok: no password and no name in the logs of Contacts and DAV")
    except AssertionError:
        for log in root.glob("*.log"):
            print(f"--- end of {log.name}\n" + log.read_text(errors="replace")[-1500:])
        raise
    finally:
        shutil.rmtree(root)

if __name__ == "__main__":
    main()
