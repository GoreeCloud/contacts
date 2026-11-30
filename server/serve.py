"""Same-origin, fixed-destination CardDAV gateway; no credential persistence."""
import base64, binascii, http.client, os, re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

HOST = "radicale.goreecloud.com"
ROOT = Path(__file__).resolve().parents[1] / "web" / "dist"
LIMIT = 16 * 1024 * 1024
PATH = re.compile(r"/dav/([A-Za-z0-9_.-]{1,80})/(?:[A-Za-z0-9_.-]{1,200}/(?:[A-Za-z0-9_.-]{1,200})?)?\Z")
METHODS = {"PROPFIND","REPORT","MKCOL","PUT","DELETE"}
def authorized_path(path, auth):
    match = PATH.fullmatch(path)
    if not match or any(p in (".","..") for p in path.split("/")): return False
    try:
        scheme, value = auth.split(" ",1)
        username,password = base64.b64decode(value,validate=True).decode("utf-8").split(":",1)
        return scheme == "Basic" and username == match[1] and bool(password)
    except (ValueError,UnicodeError,binascii.Error): return False
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(ROOT),**kwargs)
    def log_message(self,*args): pass
    def end_headers(self):
        self.send_header("Cache-Control","no-store")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
        super().end_headers()
    def do_GET(self):
        if self.path.startswith("/dav/"): self.send_error(405);return
        super().do_GET()
    def list_directory(self,path): self.send_error(404);return None
    def proxy(self):
        if self.command not in METHODS or self.headers.get("X-GC-Contacts")!="1" or self.headers.get("Sec-Fetch-Site") not in (None,"same-origin"):
            self.send_error(403);return
        auth=self.headers.get("Authorization","")
        if not authorized_path(self.path,auth): self.send_error(403);return
        if self.headers.get("Transfer-Encoding"): self.send_error(400);return
        try:
            size=int(self.headers.get("Content-Length","0"))
            if not 0<=size<=LIMIT: self.send_error(413);return
        except ValueError: self.send_error(400);return
        tag=self.headers.get("If-Match","")
        valid_tag=bool(re.fullmatch(r'"[^"\r\n]+"',tag))
        card_path=bool(re.fullmatch(r"/dav/[^/]+/[^/]+/[^/]+\.vcf",self.path))
        if self.command=="DELETE" and (not card_path or not valid_tag): self.send_error(403);return
        if self.command=="PUT" and (not card_path or not (valid_tag or (not tag and self.headers.get("If-None-Match")=="*"))): self.send_error(403);return
        if self.command=="MKCOL" and not re.fullmatch(r"/dav/[^/]+/[^/]+/",self.path): self.send_error(403);return
        if self.headers.get("Depth") not in (None,"0","1"): self.send_error(400);return
        headers={k:self.headers[k] for k in ("Authorization","Content-Type","Depth","If-Match","If-None-Match") if k in self.headers}
        conn=http.client.HTTPSConnection(HOST,timeout=25)
        try:
            conn.request(self.command,self.path[4:],body=self.rfile.read(size) if size else None,headers=headers)
            r=conn.getresponse()
            if 300<=r.status<400: self.send_error(502);return
            body=r.read(LIMIT+1)
            if len(body)>LIMIT: self.send_error(502);return
            self.send_response(r.status)
            self.send_header("Content-Type",r.getheader("Content-Type","application/octet-stream"))
            self.send_header("Content-Length",str(len(body)))
            self.end_headers();self.wfile.write(body)
        except (OSError,http.client.HTTPException): self.send_error(502)
        finally: conn.close()
    do_PROPFIND=do_REPORT=do_MKCOL=do_PUT=do_DELETE=proxy
if __name__=="__main__":
    if not ROOT.is_dir(): raise SystemExit("Build web/dist first")
    ThreadingHTTPServer(("127.0.0.1",int(os.environ.get("PORT","8787"))),Handler).serve_forever()
