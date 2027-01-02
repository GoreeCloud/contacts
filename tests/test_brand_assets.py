import hashlib
from pathlib import Path
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
SVG = ROOT / "web/public/assets/contacts-icon.svg"
ANDROID = ROOT / "android/app/src/main"
NS = "{http://schemas.android.com/apk/res/android}"
# Exact copies from GoreeCloud/brand-assets, products/contacts.
ICON = {
    "web/public/assets/contacts-icon.svg": "005b26456f62a7ffd5ed0b3278b6cfa77e75a0b5ebaea54863c90149bfe85f37",
    "web/public/assets/contacts-tab.svg": "e6e8e91bfaaa09c2f20f09c0b5f8ba9a5c65a13b7cdd3d973d2d4a7d9a3f80c8",
    "web/public/favicon.ico": "a8bee37316eb65de8ada0214148fa63e7865cbd7a1a3658c3e85fb7e5aed468a",
    "android/app/src/main/res/drawable/contacts_launcher_foreground.xml": "d0c0b56d9e284e04fc4d41b8bb237bd20a9a4ca9e12722f8bf860c407e5db01d",
    "android/app/src/main/res/drawable/contacts_launcher_monochrome.xml": "5d800ba4f93af3eb55835d34c61123406f8e7d5d3ab9010907a828df8022fbd4",
    "android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml": "43285d1d637d091e1212219ac445ad23fe87531835793f7caa77f8a62d724639",
    "android/app/src/main/res/values/contacts_launcher_colors.xml": "233116f41e6f30aea96f2e403a20a4ad51f001b47fd1b11b41ac0997f7c98697",
}

# DAV: its approved yellow version, products/dav/app-icon-yellow.svg, because the white one gets lost on a light page.
MARKS = {"mark-dav.svg": "abac3a98cf84a52ec83b6008068ed894e74c7e675eaa3764582ac6957180b632", "mark-radicale.svg": "3dd9c89d08e01b02332db2f7171e50e7474fbe4de83abe56bd03c4739d2dce9a"}

class BrandAssets(unittest.TestCase):
    def test_marks_of_the_two_places_are_the_approved_ones(self):
        for name, sha in MARKS.items():
            raw = (ROOT / "web/public/assets" / name).read_bytes()
            self.assertEqual(hashlib.sha256(raw).hexdigest(), sha, name)
            for unsafe in (b"<script", b"href=", b"onload", b"<style"):
                self.assertNotIn(unsafe, raw)

    def test_the_icon_files_are_the_approved_ones(self):
        for path, sha in ICON.items():
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), sha, path)

    def test_every_android_drawing_has_the_shapes_of_the_approved_icon(self):
        master = [(e.tag, e.get("fill")) for e in ET.parse(SVG).getroot().iter() if e.get("fill")]
        self.assertEqual(len(master), 21)
        for file, tile in (("contacts_icon", 1), ("contacts_launcher_foreground", 0)):
            drawn = [p.get(NS + "fillColor") for p in ET.parse(ANDROID / "res/drawable" / (file + ".xml")).getroot().iter("path")]
            self.assertEqual(drawn, [fill for _, fill in master[1 - tile:]], file)

    def test_the_icon_is_used_everywhere(self):
        manifest = ET.parse(ANDROID / "AndroidManifest.xml").getroot().find("application")
        self.assertEqual({manifest.get(NS + "icon"), manifest.get(NS + "roundIcon")}, {"@mipmap/ic_launcher"})
        adaptive = ET.parse(ANDROID / "res/mipmap-anydpi-v26/ic_launcher.xml").getroot()
        self.assertEqual({part.tag: part.get(NS + "drawable") for part in adaptive},
                         {"background": "@color/contacts_launcher_background", "foreground": "@drawable/contacts_launcher_foreground", "monochrome": "@drawable/contacts_launcher_monochrome"})
        page = (ROOT / "web/index.html").read_text()
        for href in ("/favicon.ico", "/assets/contacts-tab.svg"):
            self.assertIn(f'href="{href}"', page)
