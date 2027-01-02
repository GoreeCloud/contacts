import base64
import http.client
import json
import threading
import tempfile
import unittest
from unittest.mock import patch, Mock
import os
from pathlib import Path
from server.serve import BoundedServer, Handler, configured_origin

FIXTURE = {"GC_CONTACTS_DAV_UPSTREAM": "https://carddav.example", "GC_CONTACTS_PUBLIC_ORIGIN": "https://contacts.example"}

AUTH = "Basic " + base64.b64encode(b"alice:synthetic-only").decode()
BOOK = "/dav/alice/book/"
CARD = BOOK + "test.vcf"
XML = b'<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>'
VCARD = b"BEGIN:VCARD\r\nVERSION:3.0\r\nUID:test\r\nFN:Fixture\r\nEND:VCARD\r\n"

class HttpGateway(unittest.TestCase):
    settings = FIXTURE

    def setUp(self):
        with patch.dict(os.environ, self.settings):
            self.server = BoundedServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.upstream = Mock()
        self.upstream.getresponse.return_value.status = 207
        self.upstream.getresponse.return_value.read.return_value = b"<fixture/>"
        self.patch = patch("server.serve.http.client.HTTPSConnection", return_value=self.upstream)
        self.factory = self.patch.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.patch.stop()

    def req(self, method, path, body=None, extra=None):
        headers = {"Authorization": AUTH, "X-GC-Contacts": "1", "X-GC-DAV-Origin": "https://carddav.example", "Sec-Fetch-Site": "same-origin"}
        headers.update(extra or {})
        c = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=4)
        try:
            c.request(method, path, body=body, headers=headers)
            r = c.getresponse()
            return r.status, dict(r.getheaders()), r.read()
        finally:
            c.close()

    def test_fixed_upstream_and_response_headers(self):
        status, headers, body = self.req("PROPFIND", "/dav/alice/", XML, {"Content-Type":"application/xml","Depth":"1","X-Forwarded-For":"spoofed"})
        self.assertEqual(status,207)
        self.assertEqual(body,b"<fixture/>")
        self.assertEqual(headers["Cache-Control"],"no-store")
        self.assertIn("img-src 'self' blob:;",headers["Content-Security-Policy"])
        self.assertNotIn("data:",headers["Content-Security-Policy"])
        self.assertNotIn("Set-Cookie",headers)
        self.factory.assert_called_once_with("carddav.example",443,timeout=25)
        self.upstream.request.assert_called_once_with("PROPFIND","/alice/",body=XML,headers={"Authorization":AUTH,"Content-Type":"application/xml","Depth":"1"})
        self.upstream.close.assert_called_once()

    def test_names_its_servers(self):
        status, headers, body = self.req("GET", "/server.json", extra={"Authorization": ""})
        self.assertEqual((status, body), (200, b'{"server": "https://carddav.example"}'))
        self.assertEqual((headers["Content-Type"], headers["Cache-Control"]), ("application/json", "no-store"))
        self.assertEqual(self.req("GET", "/server.json?x=1")[0], 404)
        self.factory.assert_not_called()

    def test_programs_find_the_icon_without_signing_in(self):
        public = Path(__file__).resolve().parent.parent / "web/public"
        with patch("server.serve.ROOT", public):
            status, headers, body = self.req("GET", "/favicon.ico", extra={"Authorization": ""})
            self.assertEqual((status, body), (200, (public / "favicon.ico").read_bytes()))
            self.assertIn({k.lower(): v for k, v in headers.items()}["content-type"], ("image/vnd.microsoft.icon", "image/x-icon"))
            self.assertEqual(self.req("HEAD", "/favicon.ico")[0], 200)
            for path in ("/favicon.ico/", "/favicon.ico?x=1", "/other.ico", "/a/favicon.ico", "/../favicon.ico", "/favicon.icon"):
                self.assertEqual(self.req("GET", path)[0], 404, path)
        self.factory.assert_not_called()

    def test_the_app_can_be_kept_for_offline(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "assets").mkdir()
            (root / "sw.js").write_text("// worker")
            (root / "assets/contacts.webmanifest").write_text("{}")
            (root / "other.js").write_text("// no")
            with patch("server.serve.ROOT", root):
                for path, kind in (("/sw.js", "text/javascript"), ("/assets/contacts.webmanifest", "application/manifest+json")):
                    status, headers, _ = self.req("GET", path, extra={"Authorization": ""})
                    headers = {k.lower(): v for k, v in headers.items()}
                    self.assertEqual((status, headers["content-type"], headers["cache-control"]), (200, kind, "no-store"))
                for path in ("/other.js", "/sw.js?x=1", "/assets/sw.js", "/a/sw.js", "/sw.js/"):
                    self.assertEqual(self.req("GET", path)[0], 404, path)
        self.factory.assert_not_called()

    def test_reject_wrong_scope_methods_and_csrf(self):
        cases = [
          ("PROPFIND","/dav/bob/",XML,{"Content-Type":"application/xml","Depth":"1"},403),
          ("PROPFIND","/dav/alice/../bob/",XML,{"Content-Type":"application/xml","Depth":"1"},403),
          ("REPORT","/dav/alice/",XML,{"Content-Type":"application/xml","Depth":"1"},403),
          ("DELETE",BOOK,None,{"If-Match":'"a"'},403),
          ("DELETE",CARD,None,{"If-Match":"*"},403),
          ("PUT",CARD,VCARD,{"Content-Type":"text/vcard"},403),
          ("PUT",CARD,VCARD,{"Content-Type":"text/vcard","If-Match":'"a"',"If-None-Match":"*"},403),
          ("PUT",CARD,VCARD,{"Content-Type":"text/vcard","If-None-Match":"*","Origin":"https://evil.invalid"},403),
          ("PUT",CARD,VCARD,{"Content-Type":"text/vcard","If-None-Match":"*","Sec-Fetch-Site":"cross-site"},403),
          ("PROPFIND",BOOK,b'<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a/>',{"Content-Type":"application/xml","Depth":"1"},400),
          ("PROPFIND",BOOK,XML,{"Content-Type":"application/xml","Depth":"infinity"},400),
        ]
        for method,path,body,headers,want in cases:
            with self.subTest(method=method,path=path):
                self.assertEqual(self.req(method,path,body,headers)[0],want)
        self.factory.assert_not_called()

    def test_origin_binding_denies_before_upstream(self):
        for value in ("", "https://other.example", "https://carddav.example:8443"):
            self.assertEqual(self.req("PROPFIND", "/dav/alice/", XML, {"Content-Type":"application/xml","Depth":"1","X-GC-DAV-Origin":value})[0],403)
        self.factory.assert_not_called()

    def test_independent_configuration(self):
        for key in FIXTURE:
            with patch.dict(os.environ, dict(FIXTURE, **{key:""})):
                with self.assertRaises(ValueError):
                    BoundedServer(("127.0.0.1",0),Handler)
        for value in ("http://other.example","https://user:pass@other.example","https://other.example/path","https://other.example:99999"):
            with self.assertRaises(ValueError):
                configured_origin(value)
        with patch.dict(os.environ, {"GC_CONTACTS_DAV_UPSTREAM":"https://other.example:8443","GC_CONTACTS_PUBLIC_ORIGIN":"https://web.example"}):
            other=BoundedServer(("127.0.0.1",0),Handler)
        try:
            self.assertEqual(other.upstream[1:],("other.example",8443))
            self.assertNotEqual(other.upstream[0],self.server.upstream[0])
        finally:
            other.server_close()

    def test_local_copy_answers_to_its_own_name_only(self):
        with patch.dict(os.environ, {"GC_CONTACTS_DAV_UPSTREAM": "https://practice", "GC_CONTACTS_PUBLIC_ORIGIN": "http://localhost:8787", "GC_CONTACTS_LOCAL_ONLY": "1"}):
            local = BoundedServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=local.serve_forever, daemon=True).start()
        def ask(method, path, headers, body=None):
            c = http.client.HTTPConnection("127.0.0.1", local.server_port, timeout=4)
            try:
                c.request(method, path, body, headers); r = c.getresponse(); return r.status, r.read()
            finally:
                c.close()
        dav = {"Authorization": AUTH, "X-GC-Contacts": "1", "X-GC-DAV-Origin": "https://practice", "Sec-Fetch-Site": "same-origin", "Origin": "http://localhost:8787", "Content-Type": "application/xml", "Depth": "1"}
        try:
            for host in ("127.0.0.1:8787", "localhost", "localhost:8788", "evil.example:8787", "192.168.4.20:8787", "LOCALHOST:8787", ""):
                for method, path in (("GET", "/"), ("HEAD", "/"), ("PROPFIND", "/dav/alice/")):
                    self.assertEqual(ask(method, path, {**dav, "Host": host}, XML if method == "PROPFIND" else None)[0], 421, host)
            self.assertIn(b"http://localhost:8787", ask("GET", "/", {"Host": "127.0.0.1:8787"})[1])
            self.factory.assert_not_called()
            self.assertEqual(ask("PROPFIND", "/dav/alice/", {**dav, "Host": "localhost:8787"}, XML)[0], 207)
            self.factory.assert_called_once_with("practice", 443, timeout=25)
            self.assertEqual(ask("PROPFIND", "/dav/alice/", {**dav, "Host": "localhost:8787", "Origin": "http://127.0.0.1:8787"}, XML)[0], 403)
        finally:
            local.shutdown(); local.server_close()

    def test_plain_http_must_be_asked_for_and_stays_local(self):
        for origin, local in (("http://localhost:8787", ""), ("http://localhost:8787", "yes"), ("https://contacts.example", "1"), ("http://contacts.example:8787", "1"), ("http://127.0.0.1:8787", "1"), ("http://localhost", "1"), ("http://localhost:0", "1"), ("http://localhost:99999", "1"), ("http://localhost:8787/", "1"), ("http://localhost:8787@evil.example", "1")):
            with patch.dict(os.environ, {"GC_CONTACTS_DAV_UPSTREAM": "https://practice", "GC_CONTACTS_PUBLIC_ORIGIN": origin, "GC_CONTACTS_LOCAL_ONLY": local}):
                with self.assertRaises(ValueError, msg=origin):
                    BoundedServer(("127.0.0.1", 0), Handler)
        self.assertIsNone(self.server.only_host)

    def test_redirect_is_not_followed(self):
        self.upstream.getresponse.return_value.status = 302
        self.assertEqual(self.req("PROPFIND","/dav/alice/",XML,{"Content-Type":"application/xml","Depth":"1"})[0],502)
        self.factory.assert_called_once()

    def test_conditional_put_and_delete(self):
        self.upstream.getresponse.return_value.status = 201
        self.assertEqual(self.req("PUT",CARD,VCARD,{"Content-Type":"text/vcard","If-None-Match":"*"})[0],201)
        self.upstream.getresponse.return_value.status = 204
        self.assertEqual(self.req("DELETE",CARD,None,{"If-Match":'"a"'})[0],204)

class OneServer(unittest.TestCase):
    """A request reaches GoreeCloud DAV at its own address and port, and nothing else."""

    settings = FIXTURE | {"GC_CONTACTS_DAV_UPSTREAM": "https://dav.example:8443"}
    setUp, tearDown, req = HttpGateway.setUp, HttpGateway.tearDown, HttpGateway.req

    def test_names_its_server(self):
        self.assertEqual(json.loads(self.req("GET", "/server.json")[2]), {"server": "https://dav.example:8443"})

    def test_no_other_name_reaches_a_server(self):
        head = {"Content-Type": "application/xml", "Depth": "1"}
        for origin in ("", "dav", "https://dav.example", "https://dav.example:443", "https://DAV.example:8443", "https://dav.example:8443/",
                       "https://dav.example:8443, https://carddav.example", "https://evil.example", "http://dav.example:8443", "https://carddav.example"):
            self.assertEqual(self.req("PROPFIND", "/dav/alice/", XML, head | {"X-GC-DAV-Origin": origin})[0], 403, origin)
        self.factory.assert_not_called()
        self.assertEqual(self.req("PROPFIND", "/dav/alice/", XML, head | {"X-GC-DAV-Origin": "https://dav.example:8443"})[0], 207)
        self.factory.assert_called_once_with("dav.example", 8443, timeout=25)

    def test_wrong_settings_do_not_start(self):
        for bad in ("", "http://dav.example", "https://dav.example/x", "https://127.0.0.1"):
            with patch.dict(os.environ, FIXTURE | {"GC_CONTACTS_DAV_UPSTREAM": bad}), self.assertRaises(ValueError, msg=bad):
                BoundedServer(("127.0.0.1", 0), Handler)

    def test_the_setting_of_older_versions_stops_the_start(self):
        """It often named a Radicale. Passwords must not go there silently, also not when the new setting is there too."""
        for more in ({}, {"GC_CONTACTS_DAV_UPSTREAM": ""}):
            with patch.dict(os.environ, FIXTURE | more | {"GC_CONTACTS_UPSTREAM": "https://carddav.example"}), self.assertRaisesRegex(ValueError, "no longer used"):
                BoundedServer(("127.0.0.1", 0), Handler)

if __name__ == "__main__":
    unittest.main()
