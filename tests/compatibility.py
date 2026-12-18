"""Run with python3 tests/compatibility.py after ./build.sh on a Mac."""
import re
import struct
import subprocess
import tempfile
from pathlib import Path
from xml.sax.saxutils import escape
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
EQUA = ROOT / 'build/Equa.app/Contents/MacOS/Equa'
original = r"""\\[\
[\boldsymbol{P}]\_{i,j}=\
\begin{cases}\
\displaystyle\frac{e^{a\_{i,j}}}\
{\sum\_{k=1,\\,k\ne i}^{n} e^{a\_{i,k}}}, & j\ne i,\\\\[10pt]\
0, & j=i.\
\end{cases}\
\\]"""
clean = r"""[\bm{P}]_{i,j}=\begin{cases}\frac{e^{a_{i,j}}}{\sum_{k=1,\,k\ne i}^{n}{e^{a_{i,k}}}}, & j\ne i,\\0, & j=i.\end{cases}"""


def run(*args, expected=0):
    result = subprocess.run([EQUA, *args], capture_output=True, text=True, timeout=45)
    assert result.returncode == expected, result.stdout + result.stderr
    return result.stdout


def records(wmf):
    pos = 18  # RTF omits the 22-byte placeable header
    while pos < len(wmf):
        words, op = struct.unpack_from('<IH', wmf, pos)
        assert words >= 3
        pos += words * 2
        yield op
    assert pos == len(wmf)


def export(tex, *flags):
    rtf = run('rtf', tex, *flags)
    assert r'\objclass Equation.DSMT4' in rtf
    obj = bytes.fromhex(re.search(r'\\objdata\s+([a-f0-9\s]+)', rtf)[1])
    assert 'Equation Native'.encode('utf-16-le') in obj
    images = re.findall(r'\\wmetafile8\s+([a-f0-9\s]+)', rtf)
    assert len(images) == 2
    primary, fallback = [set(records(bytes.fromhex(i))) for i in images]
    assert 0x538 in fallback and 0xf43 not in fallback
    if '--word' in flags:
        assert 0x538 in primary and 0xf43 not in primary
    else:
        assert 0xf43 in primary
    return obj


def docx_test():
    with tempfile.TemporaryDirectory() as temp:
        inp, out = (Path(temp)/name for name in ('source.docx', 'result.docx'))
        # Minimal input for the internal ZIP reader, not an Office template.
        with ZipFile(inp, 'w') as z:
            z.writestr('word/_rels/document.xml.rels',
                       '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>')
            z.writestr('[Content_Types].xml',
                       '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>')
            body = ''.join('<w:p><w:r><w:t>'+escape(s)+'</w:t></w:r></w:p>'
                           for s in [original, '$'+clean+'$', r'\(\bm{\alpha}\)', r'\[M+1\]', '$$x^2$$'])
            z.writestr('word/document.xml',
                       '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
                       '<w:body>'+body+'</w:body></w:document>')
        run('docx', inp, '-o', out, '--word')
        with ZipFile(out) as z:
            assert z.read('word/document.xml').count(b'Equation.DSMT4') == 5
            assert z.read('word/embeddings/oleObject3001.bin') == z.read('word/embeddings/oleObject3002.bin')
            for name in z.namelist():
                if name.endswith('.wmf'):
                    assert 0x538 in set(records(z.read(name)[22:]))


if __name__ == '__main__':
    run('check', original, clean, r'\bm{V}+\mathbf{V}+\mathcal{L}', r'\mathcal{L}+\boldsymbol{\theta}',
        r'\begin{matrix}a&b\\[X]&[Y]\end{matrix}', r'\int_0^1{x^2}', r'\left[\frac{1}{2}\right]')
    run('check', r'\bm{\frac{a}{b}}', expected=1)
    run('check', r'\frac{1}', expected=1)
    assert export("L'_i", '--word') == export(r'L_i^{\prime}', '--word') == export('L_{i}^{′}', '--word')
    run('check', r'A_{L^{′},L^{′}}', "f''(x)", r'\\begin{matrix}a&b\\\\c&d\\end{matrix}')
    obj = export(original, '--word')
    assert obj == export(clean)
    assert obj != export(clean.replace(r'\bm', r'\mathbf'), '--word')
    assert obj != export(clean.replace('i.', 'i'), '--word')
    docx_test()
    print('Equa compatibility tests passed')
