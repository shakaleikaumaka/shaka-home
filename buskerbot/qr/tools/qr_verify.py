# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
"""qr_verify.py — proof for qr_encode.py: (1) the matrix equals the independent `qrcode` library's matrix at the same
version + mask, bit for bit; (2) a rendering decodes with OpenCV's QRCodeDetector to the exact URL; (3) every mask 0–7
decodes too (so the mask chooser cannot pick a broken one). Dev tool only — the page itself ships no library."""
import sys
import numpy as np
import cv2
import qrcode
from qrcode.constants import ERROR_CORRECT_M
import qr_encode

text = sys.argv[1]
m, v, mask = qr_encode.encode(text)
print('version', v, 'mask', mask, 'size', len(m))

q = qrcode.QRCode(version=v, error_correction=ERROR_CORRECT_M, mask_pattern=mask, border=0)
q.add_data(text); q.make(fit=False)
lib = [[1 if x else 0 for x in row] for row in q.get_matrix()]
assert len(lib) == len(m), ('size differs', len(lib), len(m))
diff = sum(1 for i in range(len(m)) for j in range(len(m)) if lib[i][j] != m[i][j])
print('modules differing from the qrcode library:', diff)
assert diff == 0


def render(mat, scale=10, quiet=4):
    n = len(mat)
    img = np.full(((n + 2 * quiet) * scale, (n + 2 * quiet) * scale), 255, np.uint8)
    for i in range(n):
        for j in range(n):
            if mat[i][j]:
                img[(i + quiet) * scale:(i + quiet + 1) * scale, (j + quiet) * scale:(j + quiet + 1) * scale] = 0
    return img


det = cv2.QRCodeDetector()
for k in range(8):
    mk, _, _ = qr_encode.encode(text, v) if k == mask else (None, None, None)
    base = qr_encode.make_matrix(v)
    free = [[x is None for x in row] for row in base]
    qr_encode.place_data(base, qr_encode.interleave(qr_encode.data_codewords(text, v), v))
    mat = qr_encode.apply_mask(base, free, k)
    got, _, _ = det.detectAndDecode(render(mat))
    print('mask', k, 'decodes to', repr(got))
    assert got == text, ('decode failed for mask', k)
print('OK — all eight masks decode to the exact URL; chosen mask', mask, 'matches the library bit for bit')
