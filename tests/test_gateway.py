import base64,unittest
from server.serve import authorized_path
class Gateway(unittest.TestCase):
 def test_scope(self):
  auth="Basic "+base64.b64encode(b"alice:secret").decode()
  for path in ["/dav/alice/","/dav/alice/book/","/dav/alice/book/a.vcf"]: self.assertTrue(authorized_path(path,auth))
  for path in ["/dav/bob/","/dav/alice/../bob/","/dav/alice/%2e%2e/","/dav/alice/a/b/c","/dav/alice/a?x=y"]: self.assertFalse(authorized_path(path,auth))
