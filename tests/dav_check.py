#!/usr/bin/env python3
"""Contacts with the real GoreeCloud DAV, which is thrown away afterwards.

    DAV_SOURCE=<folder of GoreeCloud/dav> DAV_PYTHON=<its test Python> python3 tests/dav_check.py

Everybody in it is invented. It opens ports on this computer only and contacts nothing else. Needs openssl.
"""
import base64, json, os, re, shutil, socket, ssl, subprocess, sys, tempfile, threading, time
import http.client
from contextlib import contextmanager
from pathlib import Path
from xml.etree import ElementTree

HERE = Path(__file__).resolve().parents[1]
DAV, PYTHON = Path(os.environ["DAV_SOURCE"]).resolve(), os.environ["DAV_PYTHON"]
OTHER = "X-OTHER-APP;TYPE=a:keep\\, this"
BOOKS = b'<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:displayname/><d:current-user-privilege-set/></d:prop></d:propfind>'
ALL = (b'<c:addressbook-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:prop><d:getetag/><c:address-data/></d:prop>'
       b'<c:filter/></c:addressbook-query>')
NEW_BOOK = (b'<d:mkcol xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:set><d:prop><d:resourcetype><d:collection/><c:addressbook/>'
            b'</d:resourcetype><d:displayname>Made here</d:displayname></d:prop></d:set></d:mkcol>')

# One contact each, in the notations of phones and other apps. Everything is invented.
PICTURE = base64.b64encode(b"\xff\xd8" + bytes(range(256)) * 3).decode()
NOTATIONS = {
    "plain": ["TEL;TYPE=CELL:3125550101", "EMAIL:a@example.com"],
    "iPhone phone": ["TEL;type=CELL;type=VOICE;type=pref:3125550101"],
    "iPhone email": ["EMAIL;type=INTERNET;type=HOME;type=pref:a@example.com"],
    "iPhone own label": ["item1.TEL:3125550101", "item1.X-ABLabel:Boat"],
    "iPhone address": ["item1.ADR;type=HOME;type=pref:;;1 Main St;Springfield;IL;62701;USA", "item1.X-ABADR:us"],
    "iPhone website": ["item2.URL;type=pref:https://example.com/a,b", "item2.X-ABLabel:_$!<HomePage>!$_"],
    "iPhone birthday without a year": ["BDAY;X-APPLE-OMIT-YEAR=1604:1604-03-08"],
    "small letters": ["tel;type=home:3125550101"],
    "quoted type": ['TEL;TYPE="HOME":3125550101'],
    "note with a bare comma": ["NOTE:one, two"],
    "note with every escape": ["NOTE:one\\, two\\; three\\nfour \\\\ five\\Nsix"],
    "long note": ["NOTE:Zürich " + "long " * 60],
    "organization": ["ORG:Acme\\, Inc.;Sales"],
    "categories": ["CATEGORIES:Family,Friends"],
    "unknown lines, twice the same": ["X-OTHER-APP;TYPE=a:keep", "X-OTHER-APP;TYPE=a:keep", "X-OTHER-APP;B=2;A=1:v"],
    "unknown line with data": ['X-OTHER-APP:{"a":"b","c":1}'],
    "photo": ["PHOTO;ENCODING=b;TYPE=JPEG:" + PICTURE],
    "old photo": ["PHOTO;BASE64;TYPE=JPEG:" + PICTURE],
    "vCard 4 phone": ['TEL;VALUE=uri;TYPE="voice,cell":tel:+1-312-555-0101', "EMAIL;PREF=1:a@example.com"],
    "vCard 4 photo": ["PHOTO:data:image/jpeg;base64," + PICTURE],
}
# What DAV gives back has to be the same contact: every line, as the app itself unfolds it. The order of lines does not matter.
JUDGE = r"""
import {unfold} from "./web/src/cards.js";
let s="";for await(const part of process.stdin.setEncoding("utf8"))s+=part;
const wrong=JSON.parse(s).filter(([,sent,got])=>JSON.stringify(unfold(sent).sort())!==JSON.stringify(unfold(got).sort()));
if(wrong.length){console.error(wrong.map(w=>w.join("\n")).join("\n"));process.exit(1);}
"""

# The requests exactly as the web app builds them.
SHAPES = r"""
import {VERSIONS,these,parts} from "./web/src/dav.js";
let s="";for await(const part of process.stdin.setEncoding("utf8"))s+=part;
console.log(JSON.stringify({versions:VERSIONS,bodies:parts(JSON.parse(s||"[]")).map(these)}));
"""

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
    """Yields (gateway port, origin of DAV, device password, start and stop of DAV)."""
    cert, key = root / "cert.pem", root / "key.pem"
    subprocess.run(["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2", "-subj", "/CN=localhost",
                    "-addext", "subjectAltName=DNS:localhost", "-keyout", key, "-out", cert], check=True, capture_output=True)
    ports = {name: free_port() for name in ("dav", "inside", "gateway")}
    running, logs = {}, {}
    def start(name, *command, env=None, cwd=None):
        logs.setdefault(name, open(root / (name + ".log"), "ab"))
        running[name] = subprocess.Popen(command, env={**os.environ, **(env or {})}, cwd=cwd, stdout=logs[name], stderr=logs[name])
    def stop(name):
        p = running.pop(name)
        p.terminate()
        p.wait(20)
    try:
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
        origin = f"https://localhost:{ports['dav']}"
        start("gateway", sys.executable, "-B", str(HERE / "server/serve.py"), env={
            "GC_CONTACTS_DAV_UPSTREAM": origin, "GC_CONTACTS_LOCAL_ONLY": "1",
            "GC_CONTACTS_PUBLIC_ORIGIN": f"http://localhost:{ports['gateway']}", "PORT": str(ports["gateway"]), "SSL_CERT_FILE": str(cert)})
        wait_for(ports["gateway"], "Contacts")
        yield ports["gateway"], origin, device, (start_dav, lambda: stop("dav"))
    finally:
        for name in list(running):
            stop(name)
        for f in logs.values():
            f.close()

def main():
    if not (HERE / "web/dist").is_dir():
        raise SystemExit("Build web/dist first")
    root = Path(tempfile.mkdtemp(prefix="gc-contacts-dav-"))
    root.chmod(0o700)
    try:
        with servers(root) as (port, origin, device, (start_dav, stop_dav)):
            def ask(method, path, body=None, *, password=device, want, **headers):
                login = base64.b64encode(f"owen:{password}".encode()).decode()
                c = http.client.HTTPConnection("127.0.0.1", port, timeout=40)
                c.request(method, "/dav" + path, body, {"Host": f"localhost:{port}", "Authorization": "Basic " + login, "X-GC-Contacts": "1", "X-GC-DAV-Origin": origin,
                          **{k.replace("_", "-"): v for k, v in headers.items()}})
                r = c.getresponse()
                data = r.read()
                c.close()
                assert r.status in (want if isinstance(want, tuple) else (want,)), f"{method} {path}: {r.status} instead of {want}"
                return data
            xml = dict(Content_Type="application/xml", Depth="1")
            put = lambda path, raw, want=201, **h: ask("PUT", path, raw, want=want, Content_Type="text/vcard", **(h or {"If_None_Match": "*"}))
            ask_books = lambda: ElementTree.fromstring(ask("PROPFIND", "/owen/", BOOKS, want=207, **xml))
            def everyone(book):
                tree = ElementTree.fromstring(ask("REPORT", book, ALL, want=207, **xml))
                return {r.findtext("{DAV:}href"): (r.findtext(".//{DAV:}getetag"), re.sub(r"\r?\n[ \t]", "", r.findtext(".//{urn:ietf:params:xml:ns:carddav}address-data"))) for r in tree}

            found = {r.findtext("{DAV:}href"): r.findtext(".//{DAV:}displayname") for r in ask_books() if r.find(".//{urn:ietf:params:xml:ns:carddav}addressbook") is not None}
            assert found == {"/owen/home/": "Home", "/owen/school/": "School", "/owen/anna~club/": "Swim club"}, found
            # The address books that the web app offers for saving: the server says so itself.
            can = {r.findtext("{DAV:}href") for r in ask_books() if any(r.find(".//{DAV:}current-user-privilege-set/{DAV:}privilege/{DAV:}" + w) is not None for w in ("all", "write", "write-content"))}
            assert can & set(found) == {"/owen/home/"}, can
            ask("PROPFIND", "/owen/", BOOKS, want=401, password="wrong", **xml)
            print("ok: DAV lists a shared address book but not a secret one, says which one can be changed, and refuses a wrong password")

            home, nora = "/owen/home/", "/owen/home/nora.vcf"
            put(nora, card("nora", "Nora Field", "TEL;TYPE=CELL:(312) 555-0142", OTHER, "NOTE:Zürich " + "long " * 40))
            tag, raw = everyone(home)[nora]
            assert OTHER in raw and "Zürich" in raw, raw
            put(nora, card("nora", "Nora Field", "BDAY:1980-03-08", OTHER), want=DONE, If_Match=tag)
            put(nora, card("nora", "Nora Lost"), want=412, If_Match=tag)
            put(nora, card("nora", "Nora Again"), want=412)
            assert "BDAY" in everyone(home)[nora][1]
            print("ok: lines of other apps are kept, and a change that is based on an old version is refused")

            # Every notation that phones and other apps write has to come back complete, or saving a contact would damage it.
            sent = {}
            for n, (what, lines) in enumerate(NOTATIONS.items()):
                raw = card(f"note-{n}", "Notation Test", *lines)
                sent[f"{home}note-{n}.vcf"] = (what, raw.replace(b"VERSION:3.0", b"VERSION:4.0") if what.startswith("vCard 4") else raw)
            for path, (_, raw) in sent.items():
                put(path, raw)
            once = everyone(home)
            # DAV may write a contact its own way the first time. What it gave back must then stay as it is.
            for path in sent:
                put(path, once[path][1].encode(), want=DONE, If_Match=once[path][0])
            again = everyone(home)
            told = subprocess.run(["node", "--input-type=module", "-e", JUDGE], cwd=HERE, input=json.dumps([[what, once[p][1], again[p][1]] for p, (what, _) in sent.items()]).encode(), capture_output=True)
            assert told.returncode == 0, told.stderr.decode()[-2000:]
            print(f"ok: {len(sent)} notations of phones and other apps come back complete after a change")

            two = subprocess.run(["node", str(HERE / "tests/devices.mjs")], cwd=HERE, input=json.dumps({"base": f"http://localhost:{port}", "origin": origin, "password": device}).encode(), capture_output=True)
            assert two.returncode == 0, two.stderr.decode()[-2500:].replace(device, "***")
            print("ok: two devices change people offline and agree afterwards, one question where both changed the same detail, and nothing is lost")

            put("/owen/school/x.vcf", card("x", "Not Allowed"), want=403)
            put("/owen/anna~club/x.vcf", card("x", "Not Allowed"), want=403)
            ask("MKCOL", "/owen/made-here/", NEW_BOOK, want=403, Content_Type="application/xml")
            print("ok: DAV refuses changes in a read-only and in a shared address book, and new address books")

            stop_dav()
            ask("PROPFIND", "/owen/", BOOKS, want=502, **xml)
            start_dav()
            assert nora in everyone(home)
            print("ok: with DAV stopped, Contacts says so; DAV comes back with everything")

            for n in range(250):
                put(f"{home}p{n}.vcf", card(f"p-{n}", f"Person {n}", f"TEL:(312) 555-{n:04}"))
            begin = time.monotonic()
            count = len(everyone(home))
            print(f"measured: {count} people in {time.monotonic() - begin:.2f} seconds")
            assert count >= 251
            ask("DELETE", nora, want=412, If_Match='"old"')
            ask("DELETE", nora, want=DONE, If_Match=everyone(home)[nora][0])
            print("ok: deleting needs the current version")

            # The app's own two questions, sent to the real server, with more photos than one answer may hold.
            shape = lambda wanted: json.loads(subprocess.run(["node", "--input-type=module", "-e", SHAPES], cwd=HERE, check=True, capture_output=True, input=wanted).stdout)
            photos = {n: os.urandom(500 * 1024) for n in range(36)}
            for n, picture in photos.items():
                put(f"{home}big%20{n}.vcf", card(f"big-{n}", "Big Photo", "PHOTO;ENCODING=b;TYPE=JPEG:" + base64.b64encode(picture).decode()))
            ask("REPORT", home, ALL, want=502, **xml)
            found = ElementTree.fromstring(ask("PROPFIND", home, shape(b"")["versions"], want=207, **xml))
            wanted = [{"href": r.findtext("{DAV:}href"), "size": int(r.findtext(".//{DAV:}getcontentlength"))} for r in found if r.findtext("{DAV:}href") != home]
            assert all(r.findtext(".//{DAV:}getetag") for r in found if r.findtext("{DAV:}href") != home)
            groups, back = shape(json.dumps(wanted).encode())["bodies"], {}
            for body in groups:
                for r in ElementTree.fromstring(ask("REPORT", home, body, want=207, Content_Type="application/xml", Depth="0")):
                    back[r.findtext("{DAV:}href")] = re.sub(r"\r?\n[ \t]", "", r.findtext(".//{urn:ietf:params:xml:ns:carddav}address-data"))
            assert sorted(back) == sorted(w["href"] for w in wanted) and len(groups) > 1, (len(back), len(wanted), len(groups))
            assert all(base64.b64encode(p).decode() in back[f"{home}big%20{n}.vcf"] for n, p in photos.items())
            gone = ElementTree.fromstring(ask("REPORT", home, groups[0].replace("</c:addressbook-multiget>", f"<d:href>{home}nobody.vcf</d:href></c:addressbook-multiget>"), want=207, Content_Type="application/xml", Depth="0"))
            assert [r.findtext("{DAV:}status") for r in gone if r.findtext("{DAV:}href") == home + "nobody.vcf"] == ["HTTP/1.1 404 Not Found"]
            print(f"ok: {len(back)} people with {len(photos)} large photos arrive in {len(groups)} parts, where one answer was too large, and a contact that is gone is named")
        said = b"".join((root / (n + ".log")).read_bytes() for n in ("gateway", "dav"))
        assert device.encode() not in said and b"Nora" not in said
        print("ok: no password and no name in the logs of Contacts and DAV")
    except AssertionError:
        for log in root.glob("*.log"):
            print(f"--- end of {log.name}\n" + log.read_text(errors="replace")[-1500:])
        raise
    finally:
        shutil.rmtree(root)

if __name__ == "__main__":
    main()
