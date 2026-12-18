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
        yield op, wmf[pos+6:pos+words*2]
        pos += words * 2
    assert pos == len(wmf)


def export(tex, *flags):
    rtf = run('rtf', tex, *flags)
    assert r'\objclass Equation.DSMT4' in rtf
    obj = bytes.fromhex(re.search(r'\\objdata\s+([a-f0-9\s]+)', rtf)[1])
    assert 'Equation Native'.encode('utf-16-le') in obj
    images = re.findall(r'\\wmetafile8\s+([a-f0-9\s]+)', rtf)
    assert len(images) == 2
    primary, fallback = [{op for op, _ in records(bytes.fromhex(i))} for i in images]
    assert 0x538 in fallback and 0xf43 not in fallback
    if '--word' in flags:
        assert 0x538 in primary and 0xf43 not in primary
    else:
        assert 0xf43 in primary
    return obj


def brace_test(height):
    # A tall cases block uses two pieces to connect the top and bottom
    # hooks to the central cusp. Both used to be drawn at the same origin.
    tex = r'\begin{cases}' + r'\\'.join(['x'] * height) + r'\end{cases}'
    images = re.findall(r'\\wmetafile8\s+([a-f0-9\s]+)', run('rtf', tex))
    hd, vector = [bytes.fromhex(i) for i in images]

    # In the HD preview, the left half contains only the brace. Check for
    # gaps along its height and a clear space beside the central cusp.
    dib = next(data for op, data in records(hd) if op == 0xf43)
    w, h = struct.unpack_from('<ii', dib, 26)
    stride = (w + 3) & ~3
    pixels = dib[22+40+256*4:]  # parameters, BITMAPINFOHEADER, grayscale palette
    rows = [pixels[y*stride:y*stride+w//2] for y in range(h)]
    assert all(min(row) < 128 for row in rows[h//10:9*h//10]), 'broken HD brace'
    assert min(rows[h//2][w//4:]) > 240, 'extra stroke at the HD brace cusp'

    # The vector fallback must have distinct connectors. Compare the
    # y ranges of the five component outlines, independent of WMF scale.
    ranges = []
    for op, data in records(vector):
        if op == 0x538:
            count, = struct.unpack_from('<H', data)
            ys = [y for x, y in struct.iter_unpack('<hh', data[2+2*count:])]
            ranges.append((min(ys), max(ys)))
    top, bottom, cusp, upper, lower = ranges[:5]
    assert upper[0] <= top[1] < upper[1] and cusp[0] < upper[1] < cusp[1]
    assert cusp[0] < lower[0] < cusp[1] and lower[0] < bottom[0] <= lower[1]
    assert upper[1] < lower[0], 'overlapping vector brace connectors'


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
                    assert 0x538 in {op for op, _ in records(z.read(name)[22:])}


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
    brace_test(5)
    brace_test(9)  # Very long connectors would cross the cusp without clipping.
    docx_test()
    print('Equa compatibility tests passed')
