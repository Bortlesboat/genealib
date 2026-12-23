"""Run trusted manual examples against public fixtures in a temporary directory."""

import json
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

import genealib
import nbformat

from agent_reference import interfaces

DOCS = Path(__file__).resolve().parent
HTML = DOCS / "_build/html"
RENDER = os.environ.get("GENEALIB_TEST_RENDER") == "1"


def check_reference():
    from importlib.metadata import version

    reference = json.loads((HTML / "reference.json").read_text(encoding="utf-8"))
    assert reference == json.loads(json.dumps(interfaces(version("genealib")))), "Rebuild the manual."
    api = (HTML / "api.html").read_text(encoding="utf-8")
    manual = (HTML / "llms-full.txt").read_text(encoding="utf-8")
    for target in re.findall(r"\]\(([^()\s]+)\)", manual):
        if "://" not in target:
            assert (HTML / target.split("#")[0]).is_file(), f"Broken manual link {target}"
    options = (DOCS / "options.md").read_text(encoding="utf-8")
    for name in genealib.__all__:
        assert f'id="genealib.{name}"' in api, f"{name} did not render in api.html"
        entry = reference["python"][name]
        assert entry["signature"] in manual, name
        for key in entry["parameters"]:
            assert re.search(r"\b" + key + r"\b", options), f"Undocumented parameter {key}"
    for name, command in reference["cli"].items():
        assert f"## {name}\n" in manual, name
        for arg in command["arguments"]:
            for flag in arg["flags"]:
                assert re.search(re.escape(flag) + r"(?![\w-])", options), f"Undocumented flag {flag}"
            for choice in arg.get("choices", []):
                assert str(choice) in options, f"Undocumented choice {choice}"
    index = (HTML / "llms.txt").read_text(encoding="utf-8")
    sitemap = (HTML / "sitemap.xml").read_text(encoding="utf-8")
    for page in pages():
        url = page.relative_to(DOCS).with_suffix(".html").as_posix()
        assert f"/{url})" in index and f"/{url}</loc>" in sitemap, url
    assert "[Ancestry](https://" in manual and "```{include}" not in manual
    print("All public functions, command options and discovery files checked.", flush=True)


def check_family_guides():
    languages = ("en", "es", "ca", "el", "ru")
    readings, cadiz = set(), set()
    for language in languages:
        for name in ("start", "download"):
            path = HTML / "family-tree" / language / f"{name}.html"
            page = path.read_text(encoding="utf-8")
            assert f'lang="{language}"' in page and f'href="https://genealib.com/{language}/"' in page, path
            for other in languages:
                if other != language:
                    assert f'href="../{other}/{name}.html"' in page, path
            if name == "start":
                assert "family.ged" in page and 'href="download.html"' in page, path
                assert f'href="https://genealib.com/{language}/?demo=sample"' in page, path
                for example in ("surname", "keyword"):
                    image = f"bellmere-{example}.{language}.webp"
                    assert image in page and (HTML / "_images" / image).is_file(), (path, image)
                assert "paleography.js" in page, path
                assert "DM0617.pdf#page=1" in page and (HTML / "_images/cadiz-oval.webp").is_file(), path
                note = re.search(r'<img [^>]*src="[^"]*/cadiz-oval\.webp"[^>]*>.*?<td>\s*<p>(.*?)</p>', page, re.S)
                assert note and note[1].count("<br>") == 12, path
                assert "[?]" in note[1] and "Rey Roberto, llamado el devoto,<br>que vivió en 996" in note[1], path
                cadiz.add(note[1])
                for image in ("72849897-161.webp", "72849897-162.webp"):
                    assert image in page and (HTML / "_images" / image).is_file(), (path, image)
                # The overlay follows eight lines on page 161 and two on page 162.
                reading = re.search(r'72849897-162\.webp"[^>]*>.*?<td>\s*<p>(.*?)</p>', page, re.S)
                assert reading and reading[1].count("<br>") == 9, path
                lines = reading[1].split("<br>")
                assert "María Jesús Palma" in lines[4] and lines[7].endswith("Do-"), path
                assert lines[8].startswith("mingo Pereyra"), path
                readings.add(reading[1])
                sections = re.findall(r"<details>(.*?)</details>", page, re.S)
                assert "findagrave.com" in page and any("<pre>" in part for part in sections), path
                archives = re.search(r"<details open[^>]*>(.*?)</details>", page, re.S)
                assert archives and "<table" in archives[1], path
                for source in ("arxiusenlinia.cultura.gencat.cat", "arquivo.galiciana.gal/arpadweb/",
                               "www.sipca.es/dara/censos/index.jsp", "https://jable.ulpgc.es/"):
                    assert source in archives[1], (path, source)
            else:
                assert 'href="start.html"' in page and ".ged" in page, path
                for service in ("Ancestry", "MyHeritage", "FamilySearch", "Geneanet", "Findmypast", "Gramps"):
                    assert f">{service}</a>" in page, (path, service)
    assert len(readings) == len(cadiz) == 1, "The Spanish readings should match in every guide."


def pages():
    for folder in (DOCS, DOCS / "user_guide", DOCS / "family-tree" / "en"):
        for page in sorted(folder.glob("*.md")):
            if not page.name.startswith(("README", "index.")):
                yield page
    yield from sorted((DOCS / "tutorials").glob("*.ipynb"))


def examples(page):
    if page.suffix == ".ipynb":
        notebook = nbformat.read(page, as_version=4)
        nbformat.validate(notebook)
        cells = [cell for cell in notebook.cells if cell.cell_type == "code"]
        assert cells and all(not cell.outputs for cell in cells)
        yield "notebook", "\n\n".join(cell.source for cell in cells)
        return
    source = page.read_text(encoding="utf-8")
    for language, block in re.findall(r"^```(python|sh)\n(.*?)^```$", source, re.M | re.S):
        if language == "python":
            yield language, block
        else:
            for line in block.replace("\\\n", " ").splitlines():
                if line.strip():
                    yield language, line


def check_file(path):
    if path.suffix == ".json":
        json.loads(path.read_text(encoding="utf-8"))
    else:
        with path.open("rb") as stream:
            start = stream.read(100).lower()
        assert {".html": b"<html", ".svg": b"<svg", ".pdf": b"%pdf-", ".png": b"\x89png"}[path.suffix] in start, path


def run(work, language, source):
    if language == "sh":
        args = shlex.split(source)
        if args[:3] == ["python", "-m", "genealib"]:
            args = args[2:]
        assert args[0] == "genealib", source
        command = [sys.executable, "-m", *args]
    else:
        command = [sys.executable, "-c", source]
    result = subprocess.run(command, cwd=work, text=True, encoding="utf-8",
                            stdout=subprocess.PIPE, timeout=120, check=True)
    if language == "sh":
        outputs = [args[i + 1] for i, arg in enumerate(args)
                   if arg in {"--data", "-o", "--output", "--export-missing"}]
        if not outputs and args[1] == "tree" and "--help" not in args:
            assert "people" in json.loads(result.stdout)
        for output in outputs:
            check_file(work / output)


def main():
    check_reference()
    check_family_guides()
    counts = {"sh": 0, "python": 0, "notebook": 0, "skipped": 0}
    with TemporaryDirectory() as directory:
        work = Path(directory)
        for name in ("demo.ged", "kennedy/kennedy.ged", "mythology/mythology.ged",
                     "royals/britain.ged", "royals/spain.ged", "royals/romanov.ged"):
            source = DOCS.parent / "examples" / name
            target = work / "examples" / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
            for asset in ("portraits", "documents"):
                if (source.parent / asset).is_dir() and not (target.parent / asset).exists():
                    shutil.copytree(source.parent / asset, target.parent / asset)
        for page in pages():
            print(f"Checking {page.relative_to(DOCS)}", flush=True)
            for language, source in examples(page):
                tree = "genealib tree " in source or "export_tree(" in source
                graphic = "genealib graphic " in source or "export_graphic(" in source
                if not RENDER and (graphic or tree and re.search(r"\.(pdf|svg)\b", source)):
                    counts["skipped"] += 1
                    continue
                run(work, language, source)
                counts[language] += 1
        for path in (work / "local").rglob("*"):
            if path.is_file():
                check_file(path)
    print("Checked examples", counts)


if __name__ == "__main__":
    main()
