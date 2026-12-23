# Build and test the manual

The Sphinx manual lives in `docs/`. Furo supplies navigation and search. MyST-NB reads Markdown and Jupyter notebooks. Autodoc and Napoleon read the installed Python functions. The copy buttons, cards, source links and sitemap are part of the HTML build.

## Build a local copy

Start with a trusted checkout and a Python 3.13 virtual environment. Install the editable package and documentation tools together so imports and the CLI parser reflect the same code.

```bash
python -m pip install -e '.[docs]'
make -C docs html
```

Without Make, use this equivalent command from the repository root.

```bash
python -m sphinx -a -W --keep-going -b html docs docs/_build/html
```

Open `docs/_build/html/index.html`. The build also generates the [agent files](agents.md#context-files-for-automation). The site can be served locally for testing.

```bash
python -m http.server 8000 --bind 127.0.0.1 --directory docs/_build/html
```

Open `http://127.0.0.1:8000/` and stop the server with Ctrl+C. The default canonical base for sitemap and discovery links is `https://genealib.com/docs/`. To test these links locally, set `GENEALIB_DOCS_URL=http://127.0.0.1:8000/` before building. The build only writes files. Publishing is a separate step.

## Run the examples

With Node.js 18+ available, run either of the following commands. The second also runs the graphics, tree PDF and tree SVG examples using local Chrome or Chromium.

```bash
make -C docs check
GENEALIB_TEST_RENDER=1 make -C docs check
```

Without Make, run `python docs/check_examples.py` after the HTML build. The checker executes the manual's `sh` and `python` examples and notebook code in a temporary working directory with the bundled examples. It checks report and export files and compares the option tables with the CLI and API. A temporary directory keeps outputs separate. It is not a security sandbox. Only run the checker on trusted code.

Pull requests run the strict build and examples, including Chrome rendering. On pushes to `main`, the website workflow runs the same checks and publishes the viewer at [genealib.com](https://genealib.com/) and the rendered manual at [genealib.com/docs/](https://genealib.com/docs/).

## Maintain the sources

- Add a page to the navigation in `docs/index.md`. Use relative links and keep the guides readable as plain Markdown. Check both the HTML and the [agent reference](agents.md).
- Write examples from the repository root. Each `python` block stands alone. Use `sh` for executable Genealib commands. Keep installation, server and maintenance commands in `bash` or `powershell` blocks. Use `text` for templates that require user input.
- Use the public example families. Keep real family data out of pages, notebook outputs, generated reports and test failures. Clear notebook outputs before committing. MyST-NB renders notebooks without executing them during the HTML build.
- When adding a public Python function, update its docstring and `genealib.__all__` and add an autodoc entry in `api.md`. Keep flag and keyword descriptions in `options.md` and document result changes in `reports.md`. The machine reference uses the live CLI parser and Python signatures.
- After changing shared viewer scripts, rebuild the packaged viewer from the repository root with `python scripts/build_viewer.py` before testing HTML exports.
- Use `make -C docs clean` for a fresh build. `make -C docs linkcheck` also checks external links and needs network access. Keep generated files under the ignored `docs/_build/` directory.
