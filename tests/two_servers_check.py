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
# A complete copy counts. The same copy without one of its lines, or with one line changed, never does.
JUDGE = r"""
import {arrived} from "./web/src/places.js";
import {parse,unfold,key} from "./web/src/cards.js";
let s="";for await(const part of process.stdin.setEncoding("utf8"))s+=part;
const wrong=[];let damaged=0;
for(const [what,sent,got] of JSON.parse(s)){
 if(!arrived(sent,[parse(got)]))wrong.push("refused although complete: "+what+"\n"+sent+"\n"+got);
 const lines=unfold(got);
 lines.forEach((line,i)=>{
  if(["BEGIN","VERSION","UID","END"].includes(key(line)))return;
  for(const bad of [[],[line+"x"]]){damaged++;if(arrived(sent,[parse([...lines.slice(0,i),...bad,...lines.slice(i+1)].join("\r\n")+"\r\n")]))wrong.push("accepted although damaged: "+what+": "+line.slice(0,80));}
 });
}
if(wrong.length){console.error(wrong.join("\n"));process.exit(1);}
console.log(damaged);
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

            # Moving someone: what one server gives back is stored on the other, read again, and judged by the app's own arrived().
            # Only then may the app touch the original, so every notation that phones and other apps write has to come through, in both directions.
            shelf, pairs = {"radicale": "/owen/family/", "dav": "/owen/home/"}, []
            for n, (what, lines) in enumerate(NOTATIONS.items()):
                for here, there in (("radicale", "dav"), ("dav", "radicale")):
                    name = f"move-{n}-to-{there}"
                    raw = card(name, "Move Test", *lines)
                    put(here, f"{shelf[here]}{name}.vcf", raw.replace(b"VERSION:3.0", b"VERSION:4.0") if what.startswith("vCard 4") else raw)
                    pairs.append([f"{what}, {here} to {there}", here, there, name])
            stored = {place: everyone(place, shelf[place]) for place in shelf}
            for pair in pairs:
                what, here, there, name = pair
                pair.append(stored[here][f"{shelf[here]}{name}.vcf"][1])
                put(there, f"{shelf[there]}{name}.vcf", pair[4].encode())
            stored = {place: everyone(place, shelf[place]) for place in shelf}
            moves = [[what, sent, stored[there][f"{shelf[there]}{name}.vcf"][1]] for what, here, there, name, sent in pairs]
            told = subprocess.run(["node", "--input-type=module", "-e", JUDGE], cwd=HERE, input=json.dumps(moves).encode(), capture_output=True)
            assert told.returncode == 0, told.stderr.decode()[-2000:]
            print(f"ok: {len(moves)} moves between the two servers arrive complete, and {told.stdout.decode().strip()} damaged copies are all refused")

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

            # The app's own two questions, sent to the real servers, with more photos than one answer may hold.
            shapes = json.loads(subprocess.run(["node", "--input-type=module", "-e", SHAPES], cwd=HERE, check=True, capture_output=True, input=b"").stdout)
            photos = {n: os.urandom(500 * 1024) for n in range(36)}
            for place, book in shelf.items():
                for n, picture in photos.items():
                    put(place, f"{book}big%20{n}.vcf", card(f"big-{n}-{place}", "Big Photo", "PHOTO;ENCODING=b;TYPE=JPEG:" + base64.b64encode(picture).decode()))
                ask(place, "REPORT", book, ALL, want=502, **xml)
                found = ElementTree.fromstring(ask(place, "PROPFIND", book, shapes["versions"], want=207, **xml))
                wanted = [{"href": r.findtext("{DAV:}href"), "size": int(r.findtext(".//{DAV:}getcontentlength"))} for r in found if r.findtext("{DAV:}href") != book]
                assert all(r.findtext(".//{DAV:}getetag") for r in found if r.findtext("{DAV:}href") != book)
                groups = json.loads(subprocess.run(["node", "--input-type=module", "-e", SHAPES], cwd=HERE, check=True, capture_output=True, input=json.dumps(wanted).encode()).stdout)["bodies"]
                back = {}
                for body in groups:
                    for r in ElementTree.fromstring(ask(place, "REPORT", book, body, want=207, Content_Type="application/xml", Depth="0")):
                        back[r.findtext("{DAV:}href")] = re.sub(r"\r?\n[ \t]", "", r.findtext(".//{urn:ietf:params:xml:ns:carddav}address-data"))
                assert sorted(back) == sorted(w["href"] for w in wanted) and len(groups) > 1, (len(back), len(wanted), len(groups))
                assert all(base64.b64encode(p).decode() in back[f"{book}big%20{n}.vcf"] for n, p in photos.items())
                gone = ElementTree.fromstring(ask(place, "REPORT", book, groups[0].replace("</c:addressbook-multiget>", f"<d:href>{book}nobody.vcf</d:href></c:addressbook-multiget>"), want=207, Content_Type="application/xml", Depth="0"))
                assert [r.findtext("{DAV:}status") for r in gone if r.findtext("{DAV:}href") == book + "nobody.vcf"] == ["HTTP/1.1 404 Not Found"]
                print(f"ok: {place} sends {len(back)} people with {len(photos)} large photos in {len(groups)} parts, where one answer was too large, and names a contact that is gone")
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
