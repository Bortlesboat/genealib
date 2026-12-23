# Installation

## Install from PyPI

Activate a Python 3.9+ virtual environment and install the Python library and CLI together from [PyPI](https://pypi.org/project/genealib/).

```bash
pip install genealib
```

Run `pip install --upgrade genealib` to update an earlier installation. The graphic editor and `genealib graphic` require version 0.3.0 or later.

For the CLI alone, [install uv](https://docs.astral.sh/uv/getting-started/installation/) and run the following command from any folder.

```bash
uv tool install genealib
```

If your terminal can’t find `genealib` after installing it with uv, run `uv tool update-shell` and open a new terminal.

## Try the CLI

Run `genealib --help` to list commands. To save an interactive tree and open it in your browser, replace `family.ged` with your GEDCOM file path.

```bash
genealib view family.ged -o tree.html
```

For a script that saves the file without opening a browser, use `genealib tree family.ged -o tree.html`. See the [CLI reference](cli.md) for more commands and the [privacy guide](user_guide/sharing.md) before sharing an export.

## Install from the repository

Open a terminal in the folder containing `pyproject.toml`, `genealib/` and `examples/`. The examples in this manual use paths relative to that folder. The command and the Python module come from the same package.

### Install in a Python environment

The package requires Python 3.9 or newer. Use Python 3.13 for a development environment that can also build this manual.

On macOS or Linux, run the following commands.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install .
```

On Windows, use PowerShell.

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install .
```

For a checkout you plan to edit, use `python -m pip install -e .` in the active environment. If you change viewer sources, rebuild the bundled HTML as described in [Build and test](building.md).

### Install the command for use from any folder

If you use uv, you can install the CLI in its own tool environment. Keep the checkout in place for this editable install.

```bash
uv tool install --python 3.13 --editable .
genealib --help
```

## Check the installation

For either installation method, check that the terminal can find the CLI.

```sh
genealib --help
```

For Python scripts and notebooks, install the library in the environment you use for your project. A CLI installed with `uv tool install` has its own environment. Check the Python installation with these examples.

```sh
python -m genealib tree --help
```

```python
import genealib
from importlib.metadata import version

print(version("genealib"))
print(genealib.__file__)
print(genealib.__all__)
```

Use `python -m genealib` in scripts to select the same interpreter as the Python API. Outside this checkout, supply paths to your own files. The documentation examples use the repository’s GEDCOMs.

## What each task needs

| Task | Local requirements after installation |
| --- | --- |
| Tree and map queries, suggestions, coordinate prompts | Python and the installed `mini-racer` dependency |
| Write interactive tree or map HTML | Same. Open the resulting page in a browser when you want to explore it. |
| Map PDF or SVG | Same. The map renderer uses bundled fonts and geography. |
| Graphics (including drafts), tree PDF, SVG and print layouts | Chrome or Chromium for measuring cards and rendering the diagram. No interactive window is required. |
| Strict validation | Node.js 18 or newer on `PATH` |
| Build the docs | Optional `docs` extra. See [the build guide](building.md). |

Genealib runs queries and exports locally after installation. When the tree renderer is outside the usual search paths, set `GENEALIB_CHROME` to the executable, including the executable inside an application bundle on macOS.

```bash
export GENEALIB_CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
```

```powershell
$env:GENEALIB_CHROME = "C:\Program Files\Google\Chrome\Application\chrome.exe"
```

In a notebook, pick the kernel where `genealib` is installed. Check `sys.executable` if the command works in the terminal but the import fails in the notebook. See [troubleshooting](troubleshooting.md) for environment and renderer errors.
