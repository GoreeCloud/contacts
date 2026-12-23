import base64,unittest
from pathlib import Path
from server.serve import METHODS,authorized_path,method_path
class Gateway(unittest.TestCase):
 def test_scope(self):
  auth="Basic "+base64.b64encode(b"alice:secret").decode()
  for path in ["/dav/alice/","/dav/alice/book/","/dav/alice/book/a.vcf"]: self.assertTrue(authorized_path(path,auth))
  for path in ["/dav/bob/","/dav/alice/../bob/","/dav/alice/%2e%2e/","/dav/alice/a/b/c","/dav/alice/a?x=y"]: self.assertFalse(authorized_path(path,auth))

 def test_shared_addresses(self):
  # The web app rewrites every address to one form. The gateway accepts that form only.
  auth="Basic "+base64.b64encode(b"fixture:secret").decode()
  rows=[l.split("\t") for l in (Path(__file__).parents[1]/"web/src/address-vectors.txt").read_text(encoding="utf-8").split("\n") if l and not l.startswith("#")]
  self.assertGreater(len(rows),55)
  for kind,given,*want in rows:
   if kind=="no": self.assertFalse(authorized_path("/dav"+given,auth),given);continue
   self.assertTrue(authorized_path("/dav"+want[0],auth),want[0])
   self.assertEqual(authorized_path("/dav"+given,auth),given==want[0],given)
 def test_methods_fit_the_kind_of_address(self):
  want={"/dav/fixture/":{"PROPFIND"},"/dav/fixture/My%20book/":{"PROPFIND","REPORT","MKCOL"},"/dav/fixture/book/Jane%20Doe":{"PUT","DELETE"},"/dav/fixture/book":set(),"/dav/fixture/book/a/b":set(),"/dav/fixture/book/a%2Fb":set()}
  for path,allowed in want.items(): self.assertEqual({m for m in METHODS|{"GET","MOVE"} if method_path(m,path)},allowed,path)
