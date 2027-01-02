"""Bounded same-origin CardDAV gateway to GoreeCloud DAV; one fixed TLS upstream, no credential persistence."""
import base64
import binascii
import http.client
import json
import os
import re
import socket
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote_to_bytes

def configured_origin(value):
    """Canonical HTTPS DNS origin, with optional non-default TCP port."""
    match = re.fullmatch(r"https://([A-Za-z0-9.-]{1,253})(?::([0-9]{1,5}))?/?", value)
    if not match or not all(re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?", part)
                            for part in match[1].split(".")):
        raise ValueError("Explicit HTTPS origin required")
    port = int(match[2]) if match[2] else 443
    if not 1 <= port <= 65535:
        raise ValueError("Invalid HTTPS port")
    host = match[1].lower()
    if not re.search(r"[a-z]", host.split(".")[-1]):
        raise ValueError("DNS hostname required")
    return "https://" + host + (":" + str(port) if port != 443 else ""), host, port
def web_origin(value, local):
    """(origin, only allowed Host header or None). Plain http is only for a copy on this computer, and must be asked for."""
    if not local:
        return configured_origin(value)[0], None
    match = re.fullmatch(r"http://(localhost:([0-9]{1,5}))", value)
    if not match or not 1 <= int(match[2]) <= 65535:
        raise ValueError("A local copy needs http://localhost and a port")
    return value, match[1]
def fixed_upstream(settings):
    """(origin, host, port) of GoreeCloud DAV, the only server a request can ever reach.

    Versions before 0.1.29 named their server GC_CONTACTS_UPSTREAM, and that was often a Radicale. Using it silently
    would send passwords to another server than the one meant now, so an old setting stops the start."""
    if settings.get("GC_CONTACTS_UPSTREAM"):
        raise ValueError("GC_CONTACTS_UPSTREAM is no longer used. Name your GoreeCloud DAV in GC_CONTACTS_DAV_UPSTREAM")
    return configured_origin(settings.get("GC_CONTACTS_DAV_UPSTREAM", ""))
ROOT = Path(__file__).resolve().parents[1] / "web" / "dist"
LIMIT = 16 * 1024 * 1024
REQUEST_LIMIT = 1024 * 1024
XML_LIMIT = 64 * 1024
USER = re.compile(r"[A-Za-z0-9_.-]{1,80}")
METHODS = {"PROPFIND", "REPORT", "MKCOL", "PUT", "DELETE"}
SENSITIVE_HEADERS = ("Authorization", "X-GC-Contacts", "X-GC-DAV-Origin", "Sec-Fetch-Site", "Origin",
                     "Content-Length", "Content-Type", "Transfer-Encoding",
                     "If-Match", "If-None-Match", "Depth")

def safe_name(raw):
    """One address book or contact name, only in the single form the web app writes. See web/src/address.js."""
    if len(raw) > 765:
        return False
    try:
        name = unquote_to_bytes(raw).decode("utf-8")
    except UnicodeError:
        return False
    return (name not in ("", ".", "..") and len(name.encode()) <= 255 and
            not re.search(r"[/\\\x00-\x1f\x7f-\x9f]|%[0-9A-Fa-f]{2}", name) and quote(name, safe="") == raw)

def dav_path(path):
    """(user, book or None, contact or None) for /dav/user/[book/[contact]], or None."""
    parts = path.split("/")
    if len(parts) not in (4, 5) or parts[:2] != ["", "dav"] or not USER.fullmatch(parts[2]) or parts[2] in (".", ".."):
        return None
    if len(parts) == 4:
        return (parts[2], None, None) if parts[3] == "" else None
    if not safe_name(parts[3]) or parts[4] and not safe_name(parts[4]):
        return None
    return parts[2], parts[3], parts[4] or None

def authorized_path(path, auth):
    where = dav_path(path)
    if not where or len(auth) > 1024:
        return False
    try:
        scheme, value = auth.split(" ", 1)
        username, password = base64.b64decode(value, validate=True).decode("utf-8").split(":", 1)
        return scheme == "Basic" and username == where[0] and bool(password)
    except (ValueError, UnicodeError, binascii.Error):
        return False

def method_path(method, path):
    where = dav_path(path)
    if not where:
        return False
    card = where[2] is not None
    collection = where[1] is not None and not card
    principal = where[1] is None
    return ((method == "PROPFIND" and (principal or collection)) or
            (method in ("REPORT", "MKCOL") and collection) or
            (method in ("PUT", "DELETE") and card))

class BoundedServer(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 16

    def __init__(self, address, handler, workers=16):
        self.upstream = fixed_upstream(os.environ)
        self.public_origin, self.only_host = web_origin(os.environ.get("GC_CONTACTS_PUBLIC_ORIGIN", ""),
                                                        os.environ.get("GC_CONTACTS_LOCAL_ONLY") == "1")
        self.slots = threading.BoundedSemaphore(workers)
        super().__init__(address, handler)

    def get_request(self):
        sock, address = super().get_request()
        sock.settimeout(10)
        return sock, address

    def process_request(self, request, client_address):
        if not self.slots.acquire(blocking=False):
            try:
                request.settimeout(1)
                request.sendall(b"HTTP/1.0 503 Service Unavailable\r\nConnection: close\r\nContent-Length: 0\r\nCache-Control: no-store\r\n\r\n")
            except OSError:
                pass
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except BaseException:
            self.slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()

    def handle_error(self, request, client_address):
        # Never emit request headers, bodies, credentials or private paths.
        pass

class Handler(SimpleHTTPRequestHandler):
    server_version = "GoreeCloudContacts"
    sys_version = ""
    # Said here, because the lists of computers differ and a browser refuses a worker or an app description of another type.
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".webmanifest": "application/manifest+json"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
        self.send_header("Connection", "close")
        self.close_connection = True
        super().end_headers()

    def misdirected(self):
        """A local copy answers to its own name only, so no other website can point its address here."""
        name = self.server.only_host
        if name is None or self.headers.get_all("Host", []) == [name]:
            return False
        self.send_error(421, "Open http://" + name)
        return True

    def static_allowed(self):
        if self.path in ("/", "/index.html"):
            return (ROOT / "index.html").is_file() and not (ROOT / "index.html").is_symlink()
        # Password managers and other programs that fetch icons look for /favicon.ico.
        # /sw.js keeps the web app in the browser, so it opens without a connection. A browser accepts it only from the top.
        if self.path not in ("/favicon.ico", "/sw.js") and not re.fullmatch(r"/(?:assets|gc-ui)/[A-Za-z0-9_.-]+", self.path):
            return False
        p = ROOT / self.path[1:]
        return p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(ROOT.resolve())

    def name_server(self):
        """The one GoreeCloud DAV this gateway works with. The app shows it, so nobody has to know and type it."""
        data = json.dumps({"server": self.server.upstream[0]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.misdirected():
            return
        if self.path == "/server.json":
            self.name_server()
            return
        if not self.static_allowed():
            self.send_error(404)
            return
        super().do_GET()

    def do_HEAD(self):
        if self.misdirected():
            return
        if not self.static_allowed():
            self.send_error(404)
            return
        super().do_HEAD()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def proxy(self):
        if self.misdirected():
            return
        if any(len(self.headers.get_all(k, [])) > 1 for k in SENSITIVE_HEADERS):
            self.send_error(400)
            return
        if (self.command not in METHODS or self.headers.get("X-GC-Contacts") != "1" or
                self.headers.get("Sec-Fetch-Site") not in (None, "same-origin")):
            self.send_error(403)
            return
        auth = self.headers.get("Authorization", "")
        if not authorized_path(self.path, auth) or not method_path(self.command, self.path):
            self.send_error(403)
            return
        origin = self.headers.get("Origin")
        # The app names the server that this password belongs to. It has to be the one server this gateway serves, letter for
        # letter, so a password never goes to another server.
        wanted = self.headers.get("X-GC-DAV-Origin")
        known, host, port = self.server.upstream
        if wanted != known or (origin is not None and origin != self.server.public_origin):
            self.send_error(403)
            return
        if self.headers.get("Transfer-Encoding") or self.headers.get("Expect"):
            self.send_error(400)
            return
        length = self.headers.get("Content-Length", "0")
        if not re.fullmatch(r"[0-9]{1,8}", length):
            self.send_error(400)
            return
        size = int(length)
        if size > (REQUEST_LIMIT if self.command == "PUT" else XML_LIMIT):
            self.send_error(413)
            return
        tag = self.headers.get("If-Match", "")
        valid_tag = bool(re.fullmatch(r'"[^"\r\n]{1,512}"', tag))
        none = self.headers.get("If-None-Match")
        if self.command == "DELETE" and (not valid_tag or none is not None or size):
            self.send_error(403)
            return
        if self.command == "PUT" and (not ((valid_tag and none is None) or (not tag and none == "*")) or not size):
            self.send_error(403)
            return
        if self.command in ("PROPFIND", "REPORT", "MKCOL") and (tag or none is not None or not size):
            self.send_error(400)
            return
        depth = self.headers.get("Depth")
        if (self.command in ("PROPFIND", "REPORT") and depth not in ("0", "1")) or (self.command not in ("PROPFIND", "REPORT") and depth is not None):
            self.send_error(400)
            return
        content_type = self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
        if (self.command == "PUT" and content_type not in ("text/vcard", "text/x-vcard")) or (self.command in ("PROPFIND", "REPORT", "MKCOL") and content_type not in ("application/xml", "text/xml")):
            self.send_error(415)
            return
        headers = {k: self.headers[k] for k in ("Authorization", "Content-Type", "Depth", "If-Match", "If-None-Match") if k in self.headers}
        conn = None
        try:
            body = self.rfile.read(size) if size else None
            if size and len(body) != size:
                self.send_error(400)
                return
            if self.command in ("PROPFIND", "REPORT", "MKCOL") and (b"\0" in body or re.search(rb"<!\s*(DOCTYPE|ENTITY)", body, re.I)):
                self.send_error(400)
                return
            conn = http.client.HTTPSConnection(host, port, timeout=25)
            conn.request(self.command, self.path[4:], body=body, headers=headers)
            r = conn.getresponse()
            if 300 <= r.status < 400:
                self.send_error(502)
                return
            data = r.read(LIMIT + 1)
            if len(data) > LIMIT:
                self.send_error(502)
                return
        except (OSError, http.client.HTTPException):
            self.send_error(502)
            return
        finally:
            if conn is not None:
                conn.close()
        # No upstream cookies, authentication challenges, Location or arbitrary headers.
        self.send_response(r.status)
        self.send_header("Content-Type", "application/xml; charset=utf-8" if r.status == 207 else "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except OSError:
            pass

    do_PROPFIND = do_REPORT = do_MKCOL = do_PUT = do_DELETE = proxy

if __name__ == "__main__":
    if not ROOT.is_dir():
        raise SystemExit("Build web/dist first")
    # Explicit container mode only: no host port publication in the Compose candidate.
    bind = "0.0.0.0" if os.environ.get("GC_CONTACTS_CONTAINER") == "1" else "127.0.0.1"
    BoundedServer((bind, int(os.environ.get("PORT", "8787"))), Handler).serve_forever()
