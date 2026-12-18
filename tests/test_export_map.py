from collections import Counter
from importlib.util import find_spec
from pathlib import Path
import sys
import tempfile
import unittest
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

if find_spec("py_mini_racer") is None:
    raise unittest.SkipTest("Install the Python package to test map exports.")

import genealib
from validate import read_tree


def read_pins(source, century, event):
    result = genealib.map_data(source, century=century, event=event)
    return Counter({(p["label"], *p["coord"]): p["count"] for p in result["pins"]})


class ExportMapTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.source = self.folder / "family.ged"
        self.source.write_text("""0 HEAD
0 @I1@ INDI
1 NAME Secret /Name/
1 NOTE Private notes
1 BIRT
2 DATE 1800
2 PLAC Côte & <North>
3 MAP
4 LATI N0
4 LONG W0
1 DEAT
2 DATE AFT 1800
2 PLAC Unknown
3 MAP
4 LATI N0
4 LONG E0
0 @F1@ FAM
1 MARR
2 DATE BET 1700 AND 1702
2 PLAC Côte & <North>
3 MAP
4 LATI 0
4 LONG 0
1 EVEN
2 DATE 1701
2 PLAC Bad latitude
3 MAP
4 LATI S91
4 LONG E42
0 TRLR
""", encoding="utf-8-sig")

    def test_bundled_examples_match_the_viewer(self):
        def english_place(event):
            forms = event.get("translations", {}).get("place", [])
            return next((f["value"] for f in forms if f["lang"] == "en"), event["place"])

        for file in ("demo", "kennedy/kennedy", "royals/spain", "royals/britain", "royals/romanov"):
            source = ROOT / "examples" / (file + ".ged")
            with self.subTest(file=file):
                events = read_tree(source)["archive"]["events"]
                expected = Counter((english_place(e), *e["coord"]) for e in events if e["place"] and e["coord"])
                self.assertEqual(read_pins(source, None, None), expected)

    def test_svg_groups_locations_and_escapes_user_text(self):
        path = self.folder / "new" / "map.svg"
        self.assertEqual(genealib.export_map(self.source, path, century=18, title="A & <B>"), path)
        root = ET.parse(path).getroot()
        self.assertEqual(root.find("{*}title").text, "A & <B>")
        self.assertEqual([t.text for t in root.findall(".//{*}circle/{*}title") if "(" in t.text],
                         ["Côte & <North> (2)"])
        self.assertIn("2 events", "".join(root.itertext()))
        self.assertNotRegex(path.read_text(encoding="utf-8"), "Secret|Private|Unknown|Bad latitude")
        self.assertNotIn("<image", path.read_text(encoding="utf-8"))

    def test_event_and_date_filters(self):
        self.assertEqual(sum(read_pins(self.source, 18, "BIRT").values()), 1)
        self.assertEqual(sum(read_pins(self.source, 17, "MARR").values()), 1)
        self.assertEqual(sum(read_pins(self.source, None, None).values()), 3)
        target = self.folder / "map.svg"
        target.write_text("existing")
        with self.assertRaisesRegex(ValueError, "No matching"):
            genealib.export_map(self.source, target, century=18, event="DEAT")
        self.assertEqual(target.read_text(), "existing")
        with self.assertRaisesRegex(ValueError, "output"):
            genealib.export_map(self.source, self.source)
        with self.assertRaisesRegex(ValueError, "Century"):
            genealib.export_map(self.source, target, century=0)

    def test_pdf_offline(self):
        path = genealib.export_map(self.source, self.folder / "tree.PDF", event="birt", title="Семья")
        data = path.read_bytes()
        self.assertTrue(data.startswith(b"%PDF-"))
        self.assertTrue(data.rstrip().endswith(b"%%EOF"))
        self.assertIn(b"DejaVuSans", data)
        self.assertNotIn(b"DejaVuSerif", data)
        self.assertNotIn(b"/Subtype /Image", data)

    def test_spanish_readme_map(self):
        source = ROOT / "examples" / "royals" / "spain.ged"
        path = genealib.export_map(source, self.folder / "spain.svg", title="Spanish monarchy", century=18, detailed=False)
        root = ET.parse(path).getroot()
        self.assertIn("63 events", "".join(root.itertext()))
        self.assertEqual(len(root.findall(".//{*}circle/{*}title")), 33)  # Includes the legend.
        fonts = {t.text: t.get("font-family", root.get("font-family")) for t in root.findall(".//{*}text")}
        self.assertEqual(fonts["Madrid"], "DejaVu Sans, sans-serif")
        self.assertEqual(fonts["Spanish monarchy"], fonts["Madrid"])
        for path_element in root.findall(".//{*}path"):
            self.assertRegex(path_element.get("d"), r"^(?:[ML][-0-9.,]+|Z)+$")
        self.assertEqual(path.read_bytes(), (ROOT / "docs/screenshots/spanish-monarchy-map.svg").read_bytes())

    def test_copied_bounds_and_interactive_page(self):
        spain = ROOT / "examples/royals/spain.ged"
        args = dict(century=18, bounds=((35, -10), (44, 5)))
        result = genealib.map_data(spain, **args)
        self.assertEqual(len(result["events"]), 38)
        self.assertEqual(len(result["pins"]), 16)
        self.assertEqual(result, genealib.map_data(spain, bounds="35 -10 44 5", century=18))
        self.assertEqual(result["bounds"], [[35, -10], [44, 5]])
        path = genealib.export_map(spain, self.folder / "region.html", **args)
        self.assertRegex(path.read_text(encoding="utf-8"), r'"initialMap":\{[^}]*"detailed":true')
        path = genealib.export_map(spain, self.folder / "region.svg", **args)
        root = ET.parse(path).getroot()
        self.assertIn("38 events", "".join(root.itertext()))
        self.assertIn("Madrid", [t.text for t in root.findall(".//{*}text")])
        self.assertIn("GeoNames", root.find("{*}metadata").text)
        self.assertNotIn("Private", path.read_text(encoding="utf-8"))
        # Inclusive edges count an event on the southwest corner.
        self.assertEqual(len(genealib.map_data(self.source, bounds=((0, 0), (1, 1)))["events"]), 3)
        for bounds in ["", "0 0", "1 -10 0 5", [[0, 0], [0, 1]], [[0, 0], [1, 200]],
                       [[-95, 0], [1, 10]], [[0, 0], [1, float("nan")]]]:
            with self.subTest(bounds=bounds), self.assertRaisesRegex(ValueError, "southwest"):
                genealib.map_data(spain, bounds=bounds)

    def test_period_person_generation_search_and_language(self):
        spain = ROOT / "examples/royals/spain.ged"
        parents = genealib.map_data(spain, language="es", reference="Felipe VI of Spain", generation=-1)
        self.assertEqual({p["label"] for p in parents["pins"]}, {"Roma", "Atenas"})
        self.assertEqual({e["type"] for e in parents["events"]}, {"Nacimiento"})
        ids = [e["people"][0]["id"] for e in parents["events"]]
        self.assertEqual(len(genealib.map_data(spain, person=ids)["events"]), 2)
        self.assertEqual(len(genealib.map_data(spain, century=18, place="Madrid")["events"]), 14)
        self.assertEqual(len(genealib.map_data(spain, decade=1780)["events"]), 11)
        self.assertEqual(len(genealib.map_data(self.source, search="cote")["events"]), 2)
        self.assertEqual(len(genealib.map_data(self.source, century="unknown")["events"]), 1)
        self.assertEqual(len(genealib.map_data(self.source, decade=1700, event="MARR")["events"]), 1)
        for options in (dict(event="bogus"), dict(generation=-1), dict(century=18, decade=1700),
                        dict(decade=1791), dict(person="Missing Name"), dict(language="xx")):
            with self.subTest(options=options), self.assertRaises(ValueError):
                genealib.map_data(self.source, **options)

    def test_reviewed_coordinates_and_merging_files(self):
        before = self.source.read_bytes()
        data = genealib.map_data(self.source, place="?")
        self.assertEqual(data["missing"], [dict(place="Bad latitude", latitude=None, longitude=None)])
        self.assertEqual(genealib.map_data(self.source, exclude=["Bad latitude"])["missing"], [])
        rows = [dict(place="Bad latitude", latitude=-12, longitude=50),
                dict(place="Unknown", latitude=1, longitude=2)]
        data = genealib.map_data(self.source, coordinates=rows)
        self.assertEqual((data["skipped"], data["missing"]), (1, []))
        self.assertEqual(next(e["coordinates"] for e in data["events"] if e["imported"]), [-12, 50])
        rows.append(dict(place="Bad latitude", latitude=20, longitude=1))
        self.assertTrue(genealib.map_data(self.source, coordinates=rows)["missing"])
        self.assertEqual(self.source.read_bytes(), before)
        files = [self.folder / (key + ".ged") for key in ("X", "Y")]
        for path in files:
            path.write_text(f"0 HEAD\n0 @{path.stem}@ INDI\n1 NAME María /Pérez/\n"
                            "1 BIRT\n2 DATE 1901\n2 PLAC Barcelona\n0 TRLR\n", encoding="utf-8")
        report = genealib.map_data(files)
        self.assertEqual(len(report["events"]), 2)
        self.assertEqual(report["suggestions"][0]["pair"], ["1:X", "2:Y"])
        self.assertEqual(len(genealib.map_data(files, matches=[("1:X", "2:Y")])["events"]), 1)
        self.assertEqual(len(genealib.map_data(files, matches="all")["events"]), 1)
        self.assertEqual(len(genealib.map_data(files, matches="none")["events"]), 2)
        with self.assertRaisesRegex(ValueError, "Ambiguous"):
            genealib.map_data(files, person="Maria Perez")
