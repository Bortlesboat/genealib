from base64 import b64encode
import hashlib
import html
import json
from pathlib import Path
import re
from struct import unpack
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import build_viewer as viewer


class BuildTests(unittest.TestCase):
    def test_anonymized_page_omits_private_source_data(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "family.ged"
            path.write_text("0 HEAD\n0 @a@ INDI\n1 NAME VisibleRelative\n1 DEAT Y\n1 FAMS @f@\n"
                            "0 @b@ INDI\n1 NAME PrivateCanary\n1 NAME HiddenAlias\n2 _GENEALIB_SEARCH_ONLY Y\n"
                            "1 NOTE PrivateAddress\n1 FAMC @f@\n0 @f@ FAM\n1 WIFE @a@\n1 CHIL @b@\n0 TRLR\n",
                            encoding="utf-8")
            page = viewer.build(viewer.read_tree(path, anonymize=True))
            self.assertNotRegex(page, "PrivateCanary|HiddenAlias|PrivateAddress")
            payload = json.loads(re.search(r'<script id="preload" type="application/json">(.*?)</script>', page)[1])
            self.assertEqual([p["name"] for p in payload["people"]], ["VisibleRelative", "Private 1"])
            self.assertEqual(payload["families"][0]["children"], ["person-1"])

    def test_clean_bundle_is_reproducible(self):
        self.assertEqual(viewer.build(), (viewer.ROOT / "index.html").read_text(encoding="utf-8"))
        self.assertEqual(hashlib.sha256(viewer.DEMO.read_text(encoding="utf-8").encode()).hexdigest(),
                         viewer.EXAMPLE_SHA256)

    def test_language_links_have_localized_previews_before_javascript(self):
        titles = {"en": "Family tree", "ca": "Arbre genealògic", "es": "Árbol genealógico", "ru": "Семейное древо",
                  "el": "Γενεαλογικό δέντρο"}
        descriptions = set()
        favicon = b64encode((viewer.BRAND / "favicon.png").read_bytes()).decode("ascii")
        icon_link = f'<link rel="icon" type="image/png" href="data:image/png;base64,{favicon}">'
        with tempfile.TemporaryDirectory() as folder:
            viewer.build_site(Path(folder))
            self.assertEqual((Path(folder) / "favicon.ico").read_bytes(), (viewer.BRAND / "favicon.ico").read_bytes())
            preview = (Path(folder) / "preview.png").read_bytes()
            self.assertTrue(preview.startswith(b"\x89PNG\r\n\x1a\n"))
            self.assertLess(len(preview), 600_000)
            width, height = unpack(">II", preview[16:24])
            self.assertEqual((width, height), (1200, 630))
            for path in ("", *titles):
                lang = path or "en"
                with (Path(folder) / path / "index.html").open("rb") as file:
                    head, end, _ = file.read(400_000).partition(b"</head>")
                self.assertTrue(end)
                head = head.decode()
                title = "Genealib | " + titles[lang]
                self.assertIn(f'<html lang="{lang}">', head)
                self.assertIn(f'<title>{title}</title>', head)
                self.assertIn(icon_link, head)
                tags = dict(re.findall(r'<meta property="og:([\w:]+)" content="([^"]+)">', head))
                self.assertEqual(tags["title"], title)
                self.assertEqual(tags["url"], "https://genealib.com/" + (path + "/" if path else ""))
                self.assertEqual(tags["locale"].split("_")[0], lang)
                self.assertEqual(tags["image"], "https://genealib.com/preview.png")
                self.assertEqual(tags["image:type"], "image/png")
                self.assertEqual(tags["image:width"], str(width))
                self.assertEqual(tags["image:height"], str(height))
                self.assertEqual(tags["image:alt"], "Genealib")
                self.assertIn(f'<meta name="description" content="{tags["description"]}">', head)
                descriptions.add(tags["description"])
        self.assertEqual(len(descriptions), len(titles))
        offline = viewer.build().partition("</head>")[0]
        self.assertIn(icon_link, offline)
        self.assertNotIn('property="og:', offline)

    def test_standalone_pages_carry_the_license_and_dependency_notices(self):
        license_text = (viewer.ROOT / "LICENSE").read_text(encoding="utf-8")
        for tree in (None, viewer.read_tree(viewer.DEMO)):
            page = viewer.build(tree)
            license_block = re.search(r'<details id="license">.*?<pre [^>]+>(.*?)</pre>', page, re.S)
            self.assertEqual(html.unescape(license_block[1]), license_text)
            notices = json.loads(re.search(
                r'<script id="third-party-notices" type="application/json">(.*?)</script>', page, re.S)[1])
            self.assertEqual(notices, {p.relative_to(viewer.VENDOR).as_posix(): p.read_text(encoding="utf-8")
                                      for p in viewer.VENDOR.rglob("*.LICENSE")})

    def test_public_portrait_rights_are_bound_to_the_image(self):
        media = "0 @M12@ OBJE\n1 FILE portraits/12.webp\n1 SOUR @C12@\n"
        source = ("0 @C12@ SOUR\n1 TITL Artist / https://commons.wikimedia.org/?curid=12"
                  " / Public domain / WebP thumbnail\n0 TRLR\n")
        self.assertEqual(viewer.demo_portraits(media + source), {"portraits/12.webp"})
        for modified in ("", source.replace("Public domain", "CC BY 4.0"),
                         source.replace("Public domain", "Public domain with credit"),
                         source.replace("curid=12", "curid=13"), source.replace("@C12@", "@C13@")):
            with self.assertRaisesRegex(ValueError, "public domain or CC0"):
                viewer.demo_portraits(media + modified)
        with self.assertRaisesRegex(ValueError, "matching Commons credit"):
            viewer.demo_portraits(media.replace("12.webp", "13.webp") + source)
        with self.assertRaisesRegex(ValueError, "exactly one file"):
            viewer.demo_portraits(media + "1 FILE portraits/13.webp\n" + source)

    def test_demo_sources_and_portrait_tables_match_the_audit(self):
        audit = (viewer.EXAMPLES / "SOURCES.md").read_text(encoding="utf-8")
        hosts = set()
        for group in viewer.PORTRAITS_SHA256:
            folder = viewer.EXAMPLES / group
            credits = (folder / "CREDITS.md").read_text(encoding="utf-8")
            titles = {}
            for filename in viewer.DEMO_SHA256:
                if Path(filename).parent.name != group:
                    continue
                ged = (viewer.EXAMPLES / filename).read_text(encoding="utf-8")
                self.assertNotRegex(ged, r"(?m)^\d+ TEXT(?: |$)")
                for key, title in re.findall(r"^0 @C(\d+)@ SOUR\n1 TITL (.+)$", ged, re.M):
                    self.assertEqual(titles.setdefault(key, title), title)
                hosts.update(urlsplit(url).hostname for url in re.findall(r"https?://[^\s)]+", ged + credits))
            rows = set()
            for row in credits.splitlines():
                if "](portraits/" not in row:
                    continue
                key = re.search(r"\]\(portraits/(\d+)\.webp\)", row)[1]
                rows.add(key)
                self.assertIn(f"](https://commons.wikimedia.org/?curid={key})", row)
                terms = "Public domain"
                if "Public domain (CC0)" in titles[key]:
                    terms += " ([CC0](https://creativecommons.org/publicdomain/zero/1.0/))"
                self.assertEqual(row.split("|")[-2].strip(), terms)
            self.assertEqual(rows, titles.keys())
            self.assertEqual(rows, {p.stem for p in (folder / "portraits").glob("*.webp")})
        self.assertEqual(hosts, set(re.findall(r"^\| `([\w.-]+)` \|", audit, re.M)))

    def test_replaced_demo_is_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "demo.ged"
            path.write_text("other content", encoding="utf-8")
            with patch.object(viewer, "DEMO", path), self.assertRaises(ValueError):
                viewer.build()

    def test_local_data_is_escaped_and_excluded_from_default_build(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "family.ged"
            marker = '</script><img src="test" onerror="test()">'
            path.write_text(f"0 HEAD\n0 @test@ INDI\n1 NAME Canary\n1 DEAT Y\n1 NOTE {marker}\n0 TRLR\n",
                            encoding="utf-8")
            local = viewer.build(viewer.read_tree(path))
            self.assertNotIn(marker, local)
            payload = re.search(r'<script id="preload" type="application/json">(.*?)</script>', local)[1]
            self.assertEqual(json.loads(payload)["people"][0]["notes"][0]["text"], marker)
            self.assertNotIn("Canary", viewer.build())
            self.assertNotIn("onerror=", viewer.script_json(viewer.read_tree(path, filtered=True)))

    def test_multifile_preloads_scope_local_ids_and_filter_every_copy(self):
        with tempfile.TemporaryDirectory() as folder:
            paths = [Path(folder) / name for name in ("a.ged", "b.ged")]
            for index, path in enumerate(paths):
                restriction = "1 RESN PRIVACY\n" if index else ""
                path.write_text("0 HEAD\n1 GEDC\n2 VERS 7.0\n1 LANG en\n"
                                "0 @1@ INDI\n1 UID shared\n1 NAME Jane\n2 TRAN Juana\n3 LANG es\n"
                                f"1 DEAT Y\n{restriction}0 @2@ INDI\n1 NAME Local {index}\n"
                                f"2 TRAN Registro {index}\n3 LANG es\n1 NOTE Private\n1 DEAT Y\n0 TRLR\n",
                                encoding="utf-8")
            tree = viewer.read_tree(paths, strict=True)
            self.assertEqual([p["name"] for p in tree["people"]], ["Jane", "Local 0", "Local 1"])
            filtered = viewer.read_tree(paths, strict=True, filtered=True)
            page = viewer.build(filtered)
            payload = re.search(r'<script id="preload" type="application/json">(.*?)</script>', page)[1]
            self.assertEqual(json.loads(payload), filtered)
            self.assertNotRegex(payload, "Jane|Juana|Private|shared")
            self.assertEqual([p["nameForms"][1]["name"] for p in filtered["people"]], ["Registro 0", "Registro 1"])

    def test_public_demos_only_embed_verified_referenced_portraits(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            expected = viewer.public_demos()
            self.assertEqual(len(json.loads(expected["portraits"])), 732)
            for group in viewer.PORTRAITS_SHA256:
                (root / group / "portraits").mkdir(parents=True)
                (root / group / "portraits/123456.webp").write_bytes(b"unrelated")
                (root / group / "extra.ged").write_text("unrelated", encoding="utf-8")
            for name in viewer.DEMO_SHA256:
                source = viewer.EXAMPLES / name
                target = root / name
                text = source.read_text(encoding="utf-8")
                target.write_text(text, encoding="utf-8")
                for path in viewer.demo_portraits(text):
                    (target.parent / path).parent.mkdir(parents=True, exist_ok=True)
                    (target.parent / path).write_bytes((source.parent / path).read_bytes())
            with patch.object(viewer, "EXAMPLES", root):
                self.assertEqual(viewer.public_demos(), expected)
                scan = root / "royals/documents/31452785.webp"
                original = scan.read_bytes()
                scan.write_bytes(b"replacement")
                with self.assertRaisesRegex(ValueError, "portrait data"):
                    viewer.build()
                scan.write_bytes(original)
                for name in ("royals/spain.ged", "kennedy/kennedy.ged", "mythology/mythology.ged"):
                    source = root / name
                    path = source.parent / re.search(r"^1 FILE (.+)$", source.read_text(encoding="utf-8"), re.M)[1]
                    for target, error in [(path, "portrait data"), (source, source.stem + " demo")]:
                        original = target.read_bytes()
                        target.write_bytes(b"replacement")
                        with self.assertRaisesRegex(ValueError, error):
                            viewer.build()
                        target.write_bytes(original)
