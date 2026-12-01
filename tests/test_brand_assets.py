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

class BrandAssets(unittest.TestCase):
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
