# Build the docs

From the repository root, in a virtual environment, run

```sh
python -m pip install -e '.[docs]'
make -C docs html
```

Open `docs/_build/html/index.html` in a browser.
