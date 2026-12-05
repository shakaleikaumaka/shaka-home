# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
"""build.py — assembles ../index.html from ../index.src.html:
  <!--SIGNATURE--> ← ../signature.svg (Shaka's own mark, unmodified strokes) with a once-only pen animation: each path gets
                     --t (start) and --d (duration) from its data-len, the same lengths the Open Source Orchestra Frames use
                     (2.8 s of ink + 70 ms pen lifts, as in frames/src/pieces/signature.js — reused as CSS, no rAF);
  <!--QR-->        ← the QR for the URL below, from qr_encode.py (verified by qr_verify.py);
  <!--ROBOT-->     ← the ʻohana's surf agent drawing, verbatim from Shaka's home (surf-robot.svg.frag).
Run:  python3 -I build.py   (from this folder). Edit index.src.html, never index.html."""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
QR_URL = 'https://ethereumbard.com/buskerbot/#give'
sys.path.insert(0, HERE)
import qr_encode  # noqa: E402

src = open(os.path.join(HERE, '..', 'index.src.html'), encoding='utf-8').read()

# signature — strokes stay byte-identical; only per-path animation timing is added as inline custom properties
sig = open(os.path.join(HERE, '..', 'signature.svg'), encoding='utf-8').read()
paths = re.findall(r'<path [^>]*/>', sig)
lens = [float(re.search(r'data-len="([\d.]+)"', p).group(1)) for p in paths]
INK, LIFT = 2800.0, 70.0
total = sum(lens)
ink = INK - LIFT * (len(paths) - 1)
t, out = 600.0, []   # the pen waits 0.6 s after load
for p, L in zip(paths, lens):
    d = max(60.0, ink * L / total)
    out.append(p.replace('<path ', '<path style="--t:%dms;--d:%dms" ' % (round(t), round(d)), 1))
    t += d + LIFT
inner = sig[sig.index('>', sig.index('<svg')) + 1:sig.rindex('</svg>')]
for p, q in zip(paths, out):
    inner = inner.replace(p, q, 1)
sig_svg = ('<svg class="ink" viewBox="0 0 375 312" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" '
           'stroke-linejoin="round" focusable="false">' + inner + '</svg>')

# QR
m, v, mask = qr_encode.encode(QR_URL)
size, d = qr_encode.to_svg_path(m)
qr_svg = ('<!-- QR → %s · version %d-M · mask %d · tools/qr_encode.py, no library, no request -->'
          '<svg viewBox="0 0 %d %d" shape-rendering="crispEdges" role="img" aria-label="QR code: %s">'
          '<rect width="%d" height="%d" fill="#fff"/><path d="%s" fill="#1a1408"/></svg>') % (QR_URL, v, mask, size, size, QR_URL, size, size, d)

robot = open(os.path.join(HERE, 'surf-robot.svg.frag'), encoding='utf-8').read().strip()

html = src.replace('<!--SIGNATURE-->', sig_svg).replace('<!--QR-->', qr_svg).replace('<!--ROBOT-->', robot)
assert '<!--' + 'SIGNATURE' + '-->' not in html and '<!--QR-->' not in html and '<!--ROBOT-->' not in html
open(os.path.join(HERE, '..', 'index.html'), 'w', encoding='utf-8').write(html)
print('index.html written: %d bytes · signature %d strokes, pen done at %.1f s · QR version %d-M mask %d → %s' % (len(html.encode()), len(paths), t / 1000, v, mask, QR_URL))
