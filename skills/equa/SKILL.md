---
name: equa
description: Put editable MathType equations into .docx files (papers, replies to reviewers) with the local `equa` command. Use whenever a Word or WPS document needs MathType formulas.
---
# equa: LaTeX to MathType in .docx

Write the .docx as usual (python-docx, pandoc, a template…) and type each formula into the text as LaTeX:

- inline: `$x_i^2$` or `\(x_i^2\)`
- display: `$$…$$` or `\[…\]` as the only content of a paragraph (it gets centered)
- a literal dollar sign: `\$`

Then convert once:

    equa docx draft.docx -o reply.docx

Every LaTeX formula and every Word (OMML) equation becomes an editable MathType object (Equation.DSMT4). MathType objects already in the file are kept. A formula that cannot be converted stays as text and is listed with its error. Exit code 0: all converted; 2: file written, some formulas left as text; 1: failed.

Other commands:

    equa check '\frac{a}{b}' 'x_i'     # validate only, nothing written
    equa copy '\alpha+\beta'           # one formula to the clipboard for WPS (--word for Word)
    equa rtf 'E=mc^2' -o eq.rtf        # one formula as RTF

Use `--word` with `copy`, `rtf` or `docx` for a vector preview in Word. The default is an HD preview for WPS. Both preserve editable MathType data. Ordinary brackets stay fixed. Use `\left[...\right]` to size them to their contents. Row breaks such as `\\[10pt]` use default spacing.

Supported: `_ ^ \frac \sqrt \hat \tilde`, `\sum_{i=1}^{n}{body}` and `\prod` (put the summand in braces), `\int_{a}^{b}{f(x)\,\mathrm{d}x}` and `\iint \iiint \oint` (integrand in braces), `\left( \right)` with `( [ \{ |` (one side may be `.`), `\begin{matrix|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix}…\end{…}` and `\begin{cases} a, & x>0 \\ b, & x\le 0 \end{cases}` (`&` separates columns, `\\` rows), `\mathcal \mathbf \mathbb \mathrm`, `\boldsymbol` and `\bm` for Latin or Greek letters, `\prime`, Greek letters, `\times \cdot \pm \le \ge \neq \approx \equiv \in \subset \cup \cap \to \Rightarrow \infty \partial \nabla \propto`, `\sin \cos \log \ln \exp \max \min`, Unicode symbols. Not supported: `array` with rules, `\sqrt[n]`, `\bigcup`-style operators, `\text{…}` with spaces, custom macros. Run `equa check` first when unsure.
