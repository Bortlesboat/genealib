"""Write offline, agent-readable copies of the public interfaces and user manual."""

import argparse
import inspect
import json
from pathlib import Path, PurePosixPath
import re
from urllib.parse import urljoin

import genealib
from genealib._cli import _parser
from genealib._map import _options


def _argument(action):
    entry = {
        "name": action.dest,
        "flags": action.option_strings,
        "nargs": 1 if action.nargs is None else action.nargs,
        "repeatable": isinstance(action, argparse._AppendAction),
        "required": action.required and action.nargs != "*",
        "default": action.default,
    }
    if action.choices:
        entry["choices"] = list(action.choices)
    if action.help:
        entry["help"] = action.help
    if action.metavar:
        entry["metavar"] = action.metavar
    if action.type in (int, float, Path):
        entry["type"] = action.type.__name__
    if isinstance(action, argparse.BooleanOptionalAction):
        entry["values"] = dict(zip(action.option_strings, (True, False)))
    elif action.nargs == 0:
        entry["values"] = dict.fromkeys(action.option_strings, action.const)
    return entry


def interfaces(release):
    """Read the real parser and signatures, including forwarded keyword arguments."""
    parser = _parser()
    commands = next(a.choices for a in parser._actions if isinstance(a, argparse._SubParsersAction))
    cli = {}
    for name, command in commands.items():
        cli[name] = {
            "arguments": [_argument(a) for a in command._actions if a.dest != "help"],
            "mutually_exclusive": [
                [a.option_strings[0] for a in group._group_actions]
                for group in command._mutually_exclusive_groups
            ],
        }

    api = {}
    forwarded = {"map_data": _options, "view": genealib.export_tree}
    for name in genealib.__all__:
        function = getattr(genealib, name)
        signature = inspect.signature(function)
        params = dict(signature.parameters)
        if name in forwarded:
            for key, param in inspect.signature(forwarded[name]).parameters.items():
                if name == "view" and key in {"print_mode", "paper", "years"}:
                    continue  # The page opened by view() must be HTML.
                if param.kind == param.KEYWORD_ONLY:
                    params[key] = param
        api[name] = {
            "signature": f"genealib.{name}{signature}",
            "description": inspect.getdoc(function),
            "parameters": {
                key: {"kind": param.kind.name, "required": param.default is param.empty,
                      **({} if param.default is param.empty else {"default": param.default})}
                for key, param in params.items() if param.kind != param.VAR_KEYWORD
            },
        }
    return {"version": release, "cli": cli, "python": api}


def _plain_source(path, api):
    text = path.read_text(encoding="utf-8")
    if path.suffix == ".ipynb":
        cells = []
        for cell in json.loads(text)["cells"]:
            source = "".join(cell["source"])
            if cell["cell_type"] == "code":
                source = "```python\n" + source.rstrip() + "\n```"
            cells.append(source)
        return "\n\n".join(cells)

    def function(match):
        entry = api[match[1]]
        return "```text\n" + entry["signature"] + "\n```\n\n" + entry["description"]

    def readme_section(match):
        source = (path.parent / match[1]).read_text(encoding="utf-8")
        return source.split(match[2], 1)[1].split(match[3], 1)[0].strip()

    # Mirror the bounded MyST includes used by the guides.
    text = re.sub(r"```\{include\} (\S*README\.md)\n:start-after: (.+)\n:end-before: (.+)\n"
                  r"(?::relative-images:\n)?```",
                  readme_section, text)
    return re.sub(r"```\{eval-rst\}\n\.\. autofunction:: genealib\.(\w+)\n```", function, text)


def _manual_links(text, page):
    """Keep links usable from llms-full.txt after combining nested source pages."""
    def rewrite(match):
        path, _, fragment = match[1].partition("#")
        if "://" in path:
            return match[0]
        target = PurePosixPath(path)
        if target.suffix in {".md", ".ipynb"}:
            path = urljoin(page, str(target.with_suffix(".html")))
        elif "screenshots" in target.parts:
            path = "_images/" + target.name
        elif not path:
            path = page
        else:
            return match[0]
        return "](" + path + ("#" + fragment if fragment else "") + ")"

    return re.sub(r"\]\(([^()\s]+)\)", rewrite, text)


def write_agent_files(app, exception):
    if exception or app.builder.name != "html":
        return
    output = Path(app.outdir)
    data = interfaces(app.config.release)
    base = app.config.html_baseurl
    summary = [f"# Genealib {data['version']}", "",
               "> Work with GEDCOM files locally using the genealib CLI and Python package.", "",
               f"- [Complete manual]({base}llms-full.txt)",
               f"- [Command options and Python signatures]({base}reference.json)", "", "## Guides", ""]
    manual = [summary[0]]
    # Follow the navigation rather than globbing for documents, including only
    # public pages and notebook inputs. Never collect outputs from local runs.
    for name in app.env.toctree_includes[app.config.root_doc]:
        title = app.env.titles[name].astext()
        uri = app.builder.get_target_uri(name)
        summary.append(f"- [{title}]({base}{uri})")
        source = _plain_source(Path(app.env.doc2path(name)), data["python"]).strip()
        manual.append(_manual_links(source, uri))

    for name, text in [
        ("reference.json", json.dumps(data, indent=2, ensure_ascii=False)),
        ("llms.txt", "\n".join(summary)),
        ("llms-full.txt", "\n\n".join(manual)),
    ]:
        (output / name).write_text(text + "\n", encoding="utf-8")


def setup(app):
    app.connect("build-finished", write_agent_files)
    return {"parallel_read_safe": True, "parallel_write_safe": True}
