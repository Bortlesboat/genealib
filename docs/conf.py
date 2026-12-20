"""Sphinx configuration for the Genealib CLI and Python manual."""

from datetime import date
from importlib.metadata import version
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))

project = "Genealib"
author = "Genealib contributors"
copyright = f"{date.today().year}, {author}"
release = version("genealib")
version = release

extensions = [
    "myst_nb",
    "sphinx.ext.autodoc",
    "sphinx.ext.napoleon",
    "sphinx.ext.viewcode",
    "sphinx_copybutton",
    "sphinx_design",
    "sphinx_sitemap",
    "agent_reference",
]

exclude_patterns = ["_build", "**/.ipynb_checkpoints", "README*.md", "Thumbs.db", ".DS_Store"]
myst_enable_extensions = ["colon_fence", "fieldlist"]
myst_heading_anchors = 3
nb_execution_mode = "off"  # The example checker runs the notebook against the public fixtures.
autodoc_member_order = "bysource"
autodoc_typehints = "none"
napoleon_use_rtype = False
nitpicky = True

html_theme = "furo"
html_title = "Genealib"
html_favicon = "../scripts/brand/favicon.png"
html_baseurl = os.environ.get("GENEALIB_DOCS_URL", "https://genealib.com/docs/").rstrip("/") + "/"
html_static_path = ["_static", "../scripts/vendor/inter"]
html_css_files = ["inter.css", "custom.css"]
html_extra_path = ["_extra"]
html_show_sourcelink = True
html_theme_options = {
    "source_repository": "https://github.com/davidbonet/genealib/",
    "source_branch": "main",
    "source_directory": "docs/",
    "light_css_variables": {
        "color-brand-primary": "#28523e",
        "color-brand-content": "#26583f",
        "color-sidebar-background": "#f6f6ef",
    },
    "dark_css_variables": {
        "color-brand-primary": "#a2ddba",
        "color-brand-content": "#afe4c5",
        "color-sidebar-background": "var(--color-background-secondary)",
    },
}
sitemap_url_scheme = "{link}"
sitemap_excludes = ["search.html", "genindex.html", "py-modindex.html", "_modules/*"]
sitemap_indent = 2
sitemap_show_lastmod = False
copybutton_prompt_text = r"^\$ "
copybutton_prompt_is_regexp = True
copybutton_only_copy_prompt_lines = False


def family_guide_language(app, pagename, templatename, context, doctree):
    # Only the guide is translated. The surrounding manual navigation is in English.
    if pagename.startswith("family-tree/"):
        language = pagename.split("/")[1]
        context["body"] = f'<div class="family-guide" lang="{language}">{context["body"]}</div>'
        if pagename.endswith("/start"):
            app.add_js_file("paleography.js", defer="defer")


def setup(app):
    app.connect("html-page-context", family_guide_language)
