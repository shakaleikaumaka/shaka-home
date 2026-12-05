# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
"""build.py — assembles ../index.html from ../index.src.html:
  <!--SIGNATURE-->    ← ../signature.svg (Shaka's own mark, unmodified strokes) with a once-only pen animation: each path gets
                        --t (start) and --d (duration) from its data-len, the same lengths the Open Source Orchestra Frames use
                        (2.8 s of ink + 70 ms pen lifts, as in frames/src/pieces/signature.js — reused as CSS, no rAF);
  <!--QR-->           ← the QR for the URL below, from qr_encode.py (verified by qr_verify.py);
  <!--ROBOT-->        ← the ʻohana's surf agent drawing, verbatim from Shaka's home (surf-robot.svg.frag);
  <!--FROND-->        ← the palm frond's leaflets (a small generator below);
  <!--SLIDES-->, <!--CREDITS-->, <!--POOL-->
                      ← the photo pool: ../photos/pool.json when it exists (the photos lane: [{src, credit, who}]), else the inline
                        seven of photos/CREDITS.md. The first two <image>s carry href, the rest data-href (qr.js sets it just in time);
  <!--POPO-PATTERN--> ← when ../photos/popo-blanket.webp exists: an SVG pattern of Shaka's own photo of Popo's quilt (mirrored 2×2 so the
                        tile has no seam), and every data-popo="fill" fill switches from the drawn weave to it; else the drawn weave stays;
  <!--POPO-NOTE-->    ← the footer sentence that says which of the two it is.
Run:  python3 -I build.py   (from this folder). Edit index.src.html, never index.html. Rebuild after dropping in pool.json or the blanket."""
import json
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
QR_DIR = os.path.join(HERE, '..')
QR_URL = 'https://ethereumbard.com/buskerbot/#give'
BLANKET = 'photos/popo-blanket.webp'          # the drop-in: a flat, straight-on crop of the quilt's patchwork, 720 × 432 px (3:2 fits), WebP ≤ 100 KB
sys.path.insert(0, HERE)
import qr_encode  # noqa: E402

src = open(os.path.join(QR_DIR, 'index.src.html'), encoding='utf-8').read()

# signature — strokes stay byte-identical; only per-path animation timing is added as inline custom properties
sig = open(os.path.join(QR_DIR, 'signature.svg'), encoding='utf-8').read()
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


# the palm frond's leaflets along the midrib M0 0 Q100 -50 200 -40 (base at the origin)
def frond():
    p0, p1, p2 = (0.0, 0.0), (100.0, -50.0), (200.0, -40.0)
    segs = []
    for i in range(1, 17):
        u = i / 17.0
        x = (1 - u) ** 2 * p0[0] + 2 * (1 - u) * u * p1[0] + u * u * p2[0]
        y = (1 - u) ** 2 * p0[1] + 2 * (1 - u) * u * p1[1] + u * u * p2[1]
        dx = 2 * (1 - u) * (p1[0] - p0[0]) + 2 * u * (p2[0] - p1[0])
        dy = 2 * (1 - u) * (p1[1] - p0[1]) + 2 * u * (p2[1] - p1[1])
        L = math.hypot(dx, dy); dx /= L; dy /= L
        nx, ny = -dy, dx
        ln = 22 - abs(i - 8) * 1.2
        for s in (1, -1):
            segs.append('M%.1f %.1f L%.1f %.1f' % (x, y, x + (dx * .35 + nx * s) * ln, y + (dy * .35 + ny * s) * ln))
    return ' '.join(segs)


# the photo pool
INLINE = [
    {'src': 'photos/shaka-uke-smile.webp', 'credit': 'Shaka smiling, playing ukulele in purple light — from his own doors', 'who': 'shaka'},
    {'src': 'photos/shaka-live.webp', 'credit': 'Shaka playing guitar and singing on the orchestra stage, under purple light — from his own doors', 'who': 'shaka'},
    {'src': 'photos/cannes-shaka-drums.webp', 'credit': 'Shaka barefoot on ukulele, jamming with a drummer amid cables and synths — from his own doors', 'who': 'shaka'},
    {'src': 'photos/portrait-shaka.webp', 'credit': 'portrait — opensourceorchestra.org/learn/', 'who': 'shaka'},
    {'src': 'photos/fox-mask-shaka.webp', 'credit': 'Shaka in a drawn fox mask — from his own doors', 'who': 'shaka'},
    {'src': 'photos/shaka-uke-hands.webp', 'credit': 'hands on the ukulele fretboard, stage lights bokeh — from his own doors', 'who': 'shaka'},
    {'src': 'photos/circle-shaka.webp', 'credit': 'Shaka in the circle — opensourceorchestra.org/garden/circle/', 'who': 'shaka'},
]
pool_path = os.path.join(QR_DIR, 'photos', 'pool.json')
pool_src = 'inline'
pool = INLINE
if os.path.exists(pool_path):
    raw = json.load(open(pool_path, encoding='utf-8'))
    good = []
    for it in raw if isinstance(raw, list) else []:
        if not isinstance(it, dict) or not isinstance(it.get('src'), str):
            continue
        s = it['src']
        if '://' in s or s.startswith('/') or '..' in s:
            continue                                                   # same-origin files under qr/ only
        if not s.startswith('photos/'):
            s = 'photos/' + s
        if not os.path.exists(os.path.join(QR_DIR, s)):
            print('pool.json: missing file, skipped: ' + s)
            continue
        good.append({'src': s, 'credit': str(it.get('credit', '')), 'who': str(it.get('who', 'shaka'))})
    if good:
        pool, pool_src = good, 'photos/pool.json'


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')


slides = []
for i, it in enumerate(pool):
    attr = 'href' if i < 2 else 'data-href'
    slides.append('<image class="slide" %s="%s" x="500" y="192" width="400" height="250" preserveAspectRatio="xMidYMid meet"/>' % (attr, esc(it['src'])))
credits = ''.join('<span>📷 %s</span>' % esc(it['credit']) for it in pool)
pool_json = json.dumps(pool, ensure_ascii=False).replace('</', '<\\/')
pool_tag = '<script type="application/json" id="photo-pool">%s</script>' % pool_json

# Popo's blanket: the real texture when the file is there
blanket = os.path.join(QR_DIR, BLANKET)
if os.path.exists(blanket):
    # the tile: the photo mirrored 2×2 (seamless), 252 × 151 drawing units per copy → a patch square ≈ 7 % of the quilt's 640-unit width
    W, H = 252, 151
    img = '<image href="%s" width="%d" height="%d" preserveAspectRatio="none"%s/>'
    pattern = ('<pattern id="popo-photo" x="400" y="500" width="%d" height="%d" patternUnits="userSpaceOnUse">' % (2 * W, 2 * H)
               + img % (BLANKET, W, H, '')
               + img % (BLANKET, W, H, ' transform="translate(%d 0) scale(-1 1)"' % (2 * W))
               + img % (BLANKET, W, H, ' transform="translate(0 %d) scale(1 -1)"' % (2 * H))
               + img % (BLANKET, W, H, ' transform="translate(%d %d) scale(-1 -1)"' % (2 * W, 2 * H))
               + '</pattern>')
    src = src.replace('<!--POPO-PATTERN-->', pattern)
    src = src.replace('fill="url(#popo-weave)" data-popo="fill"', 'fill="url(#popo-photo)" data-popo="photo"')
    popo_note = "Popo's blanket wears Shaka's own photo of it (<code>%s</code>)." % BLANKET
    popo_state = 'photo texture ' + BLANKET
else:
    src = src.replace('<!--POPO-PATTERN-->', '')
    popo_note = 'The blanket is drawn from his words until the photo of the real one is dropped in as <code>%s</code>.' % BLANKET
    popo_state = 'drawn weave (no ' + BLANKET + ')'

html = (src.replace('<!--SIGNATURE-->', sig_svg).replace('<!--QR-->', qr_svg).replace('<!--ROBOT-->', robot)
        .replace('<!--FROND-->', frond()).replace('<!--SLIDES-->', '\n          '.join(slides)).replace('<!--CREDITS-->', credits)
        .replace('<!--POOL-->', pool_tag).replace('<!--POPO-NOTE-->', popo_note))
for mark in ('SIGNATURE', 'QR', 'ROBOT', 'FROND', 'SLIDES', 'CREDITS', 'POOL', 'POPO-PATTERN', 'POPO-NOTE'):
    assert '<!--' + mark + '-->' not in html, mark
open(os.path.join(QR_DIR, 'index.html'), 'w', encoding='utf-8').write(html)
print('index.html written: %d bytes · signature %d strokes, pen done at %.1f s · QR version %d-M mask %d → %s · photos: %d from %s · blanket: %s'
      % (len(html.encode()), len(paths), t / 1000, v, mask, QR_URL, len(pool), pool_src, popo_state))
