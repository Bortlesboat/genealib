project = "Genealib"
extensions = ["myst_nb", "sphinx_copybutton", "sphinx_design"]
exclude_patterns = ["_build", "README.md"]
myst_enable_extensions = ["colon_fence"]
nb_execution_mode = "off"

html_theme = "furo"
html_title = project
html_theme_options = {
    "light_css_variables": {
        "color-brand-primary": "#1f766f",
        "color-brand-content": "#195f5a",
    },
    "dark_css_variables": {
        "color-brand-primary": "#5ec9bf",
        "color-brand-content": "#8adbd4",
    },
}
