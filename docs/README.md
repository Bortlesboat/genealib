# Genealib CLI and Python manual

Start with the [Kennedy quickstart](quickstart.md) or the [guide for AI agents](agents.md). All the guides below are readable here on GitHub. For full Python signatures, search, source links and machine-readable references, [build the Sphinx site](building.md) from the repository root.

```bash
python -m pip install -e '.[docs]'
make -C docs html
```

Open `docs/_build/html/index.html` in your browser.

<!-- guide-index -->

## Choose a starting point

| I want to… | Read |
| --- | --- |
| Get the package working in a terminal or notebook | [Installation](installation.md) and [quickstart](quickstart.md) |
| Find someone by an alias or a phrase in a record | [Names and keyword search](user_guide/search.md) |
| Trace ancestors, chromosome lines or several paths between relatives | [Branches and comparisons](user_guide/relationships.md) |
| Connect two family files without losing track of identities | [Matching across files](user_guide/matching.md) |
| Reproduce a browser view, add pictures or print a book | [Tree exports](user_guide/trees.md) |
| Plot events, filter decades or fill in missing coordinates | [Maps](user_guide/maps.md) and [the map notebook](tutorials/births.ipynb) |
| Send just part of a tree to a relative | [Privacy and sharing](user_guide/sharing.md) |
| Translate a flag to a keyword or interpret a result | [Options](options.md) and [report fields](reports.md) |
| Diagnose a failed or empty export | [Troubleshooting](troubleshooting.md) |

## Reference and automation

[CLI reference](cli.md) / [Python reference](api.md) / [Agent guide](agents.md) / [Build and test the manual](building.md)

Only have a browser? Open [Genealib](https://genealib.com) and choose **See how it works**. To repeat a view in code, use **Copy code** on a tree, map or print panel.
