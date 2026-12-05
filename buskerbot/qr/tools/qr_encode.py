# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Shaka Lei Kaumaka & the Open Source Orchestra ʻohana
"""qr_encode.py — a small pure-Python QR encoder (byte mode, error-correction level M, versions 1–10, automatic mask),
written by machines of the Open Source Orchestra ʻohana so the BuskerBot QR page makes ZERO external requests and
vendors no library. Output: an inline SVG path (one unit per module, 4-module quiet zone) printed to stdout.

Reference: ISO/IEC 18004 (QR Code model 2) — tables below are the public ones (codeword counts for level M, alignment
pattern centres, format/version BCH generators, the eight mask conditions, the four penalty rules).
Verification: tools/qr_verify.py compares the matrix bit-for-bit with the independent `qrcode` library at the same
version + mask, then decodes a rendering with OpenCV. Run:  python3 -I qr_encode.py "https://…"  > ../qr.svg
"""
import sys

# level M: version -> (ec codewords per block, [(blocks, data codewords per block), …])
EC_M = {
    1: (10, [(1, 16)]), 2: (16, [(1, 28)]), 3: (26, [(1, 44)]), 4: (18, [(2, 32)]), 5: (24, [(2, 43)]),
    6: (16, [(4, 27)]), 7: (18, [(4, 31)]), 8: (22, [(2, 38), (2, 39)]), 9: (22, [(3, 36), (2, 37)]),
    10: (26, [(4, 43), (1, 44)]),
}
ALIGN = {1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42],
         9: [6, 26, 46], 10: [6, 28, 50]}

# GF(256) with the QR primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
EXP = [0] * 512
LOG = [0] * 256
_x = 1
for _i in range(255):
    EXP[_i] = _x
    LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    EXP[_i] = EXP[_i - 255]


def gf_mul(a, b):
    return 0 if a == 0 or b == 0 else EXP[LOG[a] + LOG[b]]


def rs_generator(n):
    g = [1]
    for i in range(n):
        g = [(g[j] if j < len(g) else 0) ^ (gf_mul(g[j - 1], EXP[i]) if j > 0 else 0) for j in range(len(g) + 1)]
    return g


def rs_encode(data, n):
    g = rs_generator(n)
    rem = [0] * n
    for d in data:
        f = d ^ rem[0]
        rem = rem[1:] + [0]
        if f:
            for j in range(n):
                rem[j] ^= gf_mul(g[j + 1], f)
    return rem


def choose_version(nbytes):
    for v in range(1, 11):
        ec, groups = EC_M[v]
        cap = sum(b * c for b, c in groups)
        head = 4 + (8 if v < 10 else 16)
        if head + 8 * nbytes <= cap * 8:
            return v
    raise ValueError('text too long for version 10-M')


def data_codewords(text, v):
    data = text.encode('utf-8')
    ec, groups = EC_M[v]
    cap = sum(b * c for b, c in groups)
    bits = '0100' + format(len(data), '016b' if v >= 10 else '08b') + ''.join(format(b, '08b') for b in data)
    bits += '0' * min(4, cap * 8 - len(bits))
    bits += '0' * (-len(bits) % 8)
    pad = (0xEC, 0x11)
    cw = [int(bits[i:i + 8], 2) for i in range(0, len(bits), 8)]
    i = 0
    while len(cw) < cap:
        cw.append(pad[i % 2])
        i += 1
    return cw


def interleave(cw, v):
    ec, groups = EC_M[v]
    blocks, ecs, pos = [], [], 0
    for nblk, ncw in groups:
        for _ in range(nblk):
            blk = cw[pos:pos + ncw]
            pos += ncw
            blocks.append(blk)
            ecs.append(rs_encode(blk, ec))
    out = []
    for i in range(max(len(b) for b in blocks)):
        for b in blocks:
            if i < len(b):
                out.append(b[i])
    for i in range(ec):
        for e in ecs:
            out.append(e[i])
    return out


def bch(data, poly, nbits):
    """Append BCH remainder: data shifted left by (nbits - len(data) bits) and divided by poly."""
    top = poly.bit_length() - 1
    v = data << top
    for i in range(nbits - top - 1, -1, -1):
        if v & (1 << (i + top)):
            v ^= poly << i
    return (data << top) | v


def format_bits(mask):
    return bch((0b00 << 3) | mask, 0x537, 15) ^ 0x5412   # level M = 00


def version_bits(v):
    return bch(v, 0x1F25, 18)


def make_matrix(v):
    n = 17 + 4 * v
    m = [[None] * n for _ in range(n)]   # None = free for data; 0/1 = function module

    def put(r, c, val):
        if 0 <= r < n and 0 <= c < n:
            m[r][c] = val

    for (r0, c0) in ((0, 0), (0, n - 7), (n - 7, 0)):
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = r0 + dr, c0 + dc
                if not (0 <= r < n and 0 <= c < n):
                    continue
                on = (0 <= dr <= 6 and dc in (0, 6)) or (0 <= dc <= 6 and dr in (0, 6)) or (2 <= dr <= 4 and 2 <= dc <= 4)
                put(r, c, 1 if on and 0 <= dr <= 6 and 0 <= dc <= 6 else 0)
    for i in range(8, n - 8):
        put(6, i, i % 2 == 0 and 1 or 0)
        put(i, 6, i % 2 == 0 and 1 or 0)
    cs = ALIGN[v]
    for r0 in cs:
        for c0 in cs:
            if m[r0][c0] is not None:
                continue       # overlaps a finder
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    put(r0 + dr, c0 + dc, 1 if max(abs(dr), abs(dc)) != 1 else 0)
    # reserve format info (filled later) + dark module
    def reserve(r, c):
        if m[r][c] is None:
            m[r][c] = 0
    for i in range(9):
        reserve(8, i); reserve(i, 8)
    for i in range(8):
        reserve(8, n - 1 - i); reserve(n - 1 - i, 8)
    put(n - 8, 8, 1)
    if v >= 7:
        vb = version_bits(v)
        for i in range(18):
            bit = (vb >> i) & 1
            put(i // 3, n - 11 + i % 3, bit)
            put(n - 11 + i % 3, i // 3, bit)
    return m


def place_data(m, codewords):
    n = len(m)
    bits = ''.join(format(c, '08b') for c in codewords)
    bi, up, col = 0, True, n - 1
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(n - 1, -1, -1) if up else range(n)
        for r in rows:
            for c in (col, col - 1):
                if m[r][c] is None:
                    m[r][c] = int(bits[bi]) if bi < len(bits) else 0
                    bi += 1
        up = not up
        col -= 2


MASKS = [
    lambda i, j: (i + j) % 2 == 0, lambda i, j: i % 2 == 0, lambda i, j: j % 3 == 0, lambda i, j: (i + j) % 3 == 0,
    lambda i, j: (i // 2 + j // 3) % 2 == 0, lambda i, j: (i * j) % 2 + (i * j) % 3 == 0,
    lambda i, j: ((i * j) % 2 + (i * j) % 3) % 2 == 0, lambda i, j: ((i + j) % 2 + (i * j) % 3) % 2 == 0,
]


def apply_mask(base, free, k):
    n = len(base)
    f = MASKS[k]
    out = [row[:] for row in base]
    for i in range(n):
        for j in range(n):
            if free[i][j] and f(i, j):
                out[i][j] ^= 1
    fb = format_bits(k)
    for i in range(15):
        bit = (fb >> i) & 1
        # vertical copy beside the top-left finder, horizontal copy below it (ISO 18004 figure 25)
        if i < 6: out[i][8] = bit
        elif i < 8: out[i + 1][8] = bit
        elif i == 8: out[8][7] = bit
        else: out[8][14 - i] = bit
        if i < 8: out[8][n - 1 - i] = bit
        else: out[n - 15 + i][8] = bit
    return out


def penalty(m):
    n = len(m)
    p = 0
    for lines in (m, [list(c) for c in zip(*m)]):
        for line in lines:
            run, prev = 0, None
            for x in line + [None]:
                if x == prev:
                    run += 1
                else:
                    if run >= 5:
                        p += 3 + run - 5
                    run, prev = 1, x
            s = ''.join(map(str, line))
            p += 40 * (s.count('10111010000') + s.count('00001011101'))
    for i in range(n - 1):
        for j in range(n - 1):
            if m[i][j] == m[i][j + 1] == m[i + 1][j] == m[i + 1][j + 1]:
                p += 3
    dark = sum(map(sum, m))
    p += 10 * (abs(dark * 100 // (n * n) - 50) // 5)
    return p


def encode(text, version=None):
    v = version or choose_version(len(text.encode('utf-8')))
    m = make_matrix(v)
    free = [[x is None for x in row] for row in m]
    place_data(m, interleave(data_codewords(text, v), v))
    best = min(range(8), key=lambda k: penalty(apply_mask(m, free, k)))
    return apply_mask(m, free, best), v, best


def to_svg_path(m):
    n = len(m)
    parts = []
    for i in range(n):
        j = 0
        while j < n:
            if m[i][j]:
                k = j
                while k < n and m[i][k]:
                    k += 1
                parts.append('M%d %dh%dv1h-%dz' % (j + 4, i + 4, k - j, k - j))
                j = k
            else:
                j += 1
    return n + 8, ''.join(parts)


if __name__ == '__main__':
    text = sys.argv[1]
    m, v, mask = encode(text)
    size, d = to_svg_path(m)
    print('<!-- QR for %s · version %d-M · mask %d · made by tools/qr_encode.py (GPL-3.0-or-later), no library -->' % (text, v, mask))
    print('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" shape-rendering="crispEdges"><rect width="%d" height="%d" fill="#fff"/><path d="%s"/></svg>' % (size, size, size, size, d))
