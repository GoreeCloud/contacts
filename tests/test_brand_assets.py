import hashlib
from pathlib import Path
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
SVG = ROOT / "web/public/assets/contacts-icon.svg"
ANDROID = ROOT / "android/app/src/main"
NS = "{http://schemas.android.com/apk/res/android}"
SVG_NS = "{http://www.w3.org/2000/svg}"
SHA = "b41cbaae13ec5139576961ca34bcd15b9793663ef82a573c6890febb30a22bd3"

MARKS = {"mark-dav.svg": "b903a248679afd4f9b4e736f7cc8b455d5367b2c3ab4b210d72cd0c71ed80f68", "mark-radicale.svg": "3dd9c89d08e01b02332db2f7171e50e7474fbe4de83abe56bd03c4739d2dce9a"}

class BrandAssets(unittest.TestCase):
    def test_marks_of_the_two_places_are_the_approved_ones(self):
        for name, sha in MARKS.items():
            raw = (ROOT / "web/public/assets" / name).read_bytes()
            self.assertEqual(hashlib.sha256(raw).hexdigest(), sha, name)
            for unsafe in (b"<script", b"href=", b"onload", b"<style"):
                self.assertNotIn(unsafe, raw)

    def test_pinned_master_and_platform_paths(self):
        self.assertEqual(hashlib.sha256(SVG.read_bytes()).hexdigest(), SHA)
        source = ET.parse(SVG).getroot()
        expected = [(p.get("fill"), p.get("d")) for p in source.findall(SVG_NS+"path")]
        self.assertEqual(len(expected), 3)
        for file in ["contacts_icon", "contacts_foreground"]:
            tree = ET.parse(ANDROID / "res/drawable" / (file+".xml")).getroot()
            actual = [(p.get(NS+"fillColor"), p.get(NS+"pathData")) for p in tree.findall(".//path")]
            self.assertEqual(actual[-3:], expected)
        manifest = ET.parse(ANDROID / "AndroidManifest.xml").getroot().find("application")
        self.assertEqual(manifest.get(NS+"icon"), "@mipmap/ic_launcher")
        self.assertEqual(manifest.get(NS+"roundIcon"), "@mipmap/ic_launcher")
        adaptive = ET.parse(ANDROID / "res/mipmap-anydpi-v26/ic_launcher.xml").getroot()
        self.assertEqual(adaptive.find("background").get(NS+"drawable"), "@color/contacts_icon_background")
        self.assertEqual(adaptive.find("foreground").get(NS+"drawable"), "@drawable/contacts_foreground")
        self.assertIn('href="/assets/contacts-icon.svg"', (ROOT/"web/index.html").read_text())
