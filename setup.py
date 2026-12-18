"""Include the public viewer and its GEDCOM parser without copying local trees."""

from pathlib import Path

from setuptools import setup
from setuptools.command.build_py import build_py


# Protect both source distributions and wheels if a local tree was saved over index.html.
if Path("index.html").read_bytes().count(b'<script id="preload" type="application/json">null</script>') != 1:
    raise ValueError("Rebuild the public index.html without personal data before packaging.")


class BuildViewer(build_py):
    def run(self):
        super().run()
        # Only literal public assets are shared by the source archive and wheel.
        for line in Path("MANIFEST.in").read_text(encoding="utf-8").splitlines():
            if not line.startswith(("include index.html", "include scripts/")):
                continue
            source = line.removeprefix("include ")
            target = Path(self.build_lib) / "genealib" / "_bundle" / source
            self.mkpath(str(target.parent))
            self.copy_file(source, str(target))


setup(cmdclass={"build_py": BuildViewer})
