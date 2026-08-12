# 105 - Local mathematics

This page covers display and inline mathematics together with fragments. The
workspace uses `js/local-math.js`, which imports KaTeX and its stylesheet from the
installed `katex` package. No CDN request is required at runtime.

Use `\(...\)` or `$...$` for inline mathematics, and `\[...\]` or `$$...$$` for
display mathematics. The local plugin ignores `pre` and `code` elements so literal
LaTeX examples are not rendered accidentally.
