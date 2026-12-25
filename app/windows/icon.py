#!/usr/bin/env python3
"""Draws the icons of the Windows app from web/console/page/icon.svg, so there is one shape and no picture in the repository.

  icon.py DIR            writes app.ico, on.ico, wait.ico and off.ico
  icon.py --sheet FILE   writes a PNG with all of them on a light and a dark ground, to look at

Windows wants a picture for each size, and a scaled one is blurred. The sizes are those of the tray and the desktop from 100 to
300 percent. This needs nothing but Python. Each pixel is as dark as the stroke covers it, by its distance from the middle line.
"""
import pathlib, re, struct, sys, zlib

SVG = pathlib.Path(__file__).resolve().parents[2] / "web/console/page/icon.svg"
TRAY = [16, 20, 24, 28, 32, 36, 40, 48]
DESKTOP = [16, 20, 24, 32, 40, 48, 64, 256]
# Legible on a light and on a dark taskbar.
GREY, AMBER, INK = (0x8b, 0x8b, 0x8b), (0xff, 0xb0, 0x20), (0x20, 0x18, 0x00)


def shape():
    """The colour, and the strokes as (width, points on the middle line)."""
    text = SVG.read_text()
    colour = re.search(r'stroke="#([0-9a-f]{6})"', text)[1]
    strokes = []
    for width, d in re.findall(r'stroke-width="([\d.]+)" d="([^"]+)"', text):
        n = [float(x) for x in re.findall(r"[\d.]+", d)]
        # One M and then cubic curves. Anything else would be drawn wrong.
        if re.sub(r"[\d. ]", "", d) != "MC" or len(n) % 6 != 2: sys.exit(f"{SVG}: icon.py knows no such path: {d}")
        at, points = n[:2], [tuple(n[:2])]
        for i in range(2, len(n), 6):
            a, b, c = n[i:i + 2], n[i + 2:i + 4], n[i + 4:i + 6]
            for k in range(1, 25):
                t = k / 24; u = 1 - t
                points.append(tuple(u ** 3 * at[j] + 3 * u * u * t * a[j] + 3 * u * t * t * b[j] + t ** 3 * c[j] for j in (0, 1)))
            at = c
        strokes.append((float(width), points))
    return tuple(bytes.fromhex(colour)), strokes


def far(x, y, points):
    """How far (x, y) is from the line through `points`."""
    best = 1e9
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        dx, dy = bx - ax, by - ay
        t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy or 1)))
        best = min(best, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2)
    return best ** .5


def draw(size, look):
    """Rows of (r, g, b, a)."""
    red, strokes = shape()
    left = min(p[0] - w / 2 for w, ps in strokes for p in ps); right = max(p[0] + w / 2 for w, ps in strokes for p in ps)
    top = min(p[1] - w / 2 for w, ps in strokes for p in ps); low = max(p[1] + w / 2 for w, ps in strokes for p in ps)
    s = size / max(right - left, low - top)
    ox, oy = (size / s - (right - left)) / 2 - left, (size / s - (low - top)) / 2 - top
    cover = lambda d: max(0.0, min(1.0, d * s + .5))
    # A badge in the corner, with a gap around it so that it does not melt into the vein.
    bx, by, br = size / s - ox - 7.6, size / s - oy - 7.6, 7.6
    rows = []
    for j in range(size):
        row = []
        for i in range(size):
            x, y = (i + .5) / s - ox, (j + .5) / s - oy
            a = max(cover(w / 2 - far(x, y, ps)) for w, ps in strokes)
            colour = GREY if look == "off" else red
            if look == "wait":
                r = ((x - bx) ** 2 + (y - by) ** 2) ** .5
                a *= 1 - cover(br + 2.2 - r)
                disc = cover(br - r)
                mark = max(cover(1.35 - far(x, y, [(bx, by - 4.3), (bx, by + .6)])), cover(1.5 - far(x, y, [(bx, by + 4.1), (bx, by + 4.2)])))
                if disc > 0: colour, a = tuple(round(p * (1 - mark) + q * mark) for p, q in zip(AMBER, INK)), disc
            if look == "off":
                # A cross in the same corner, so that it does not take an eye for colour.
                d = min(far(x, y, [(bx - 4.6, by - 3.4), (bx + 5.6, by + 6.4)]), far(x, y, [(bx - 4.6, by + 6.4), (bx + 5.6, by - 3.4)]))
                a = max(a * (1 - cover(4 - d)), cover(1.8 - d))
            row.append((*colour, round(a * 255)))
        rows.append(row)
    return rows


def png(rows):
    chunk = lambda kind, d: struct.pack(">I", len(d)) + kind + d + struct.pack(">I", zlib.crc32(kind + d))
    raw = b"".join(b"\0" + b"".join(bytes(p) for p in r) for r in rows)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", len(rows[0]), len(rows), 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def dib(rows):
    """A picture as icons have it: from the bottom up, blue first, and then a mask that nobody needs any more."""
    n = len(rows)
    body = b"".join(bytes((b, g, r, a)) for row in reversed(rows) for r, g, b, a in row)
    return struct.pack("<IiiHHIIiiII", 40, n, 2 * n, 1, 32, 0, len(body), 0, 0, 0, 0) + body + bytes((n + 31) // 32 * 4 * n)


def ico(sizes, look):
    # Only the largest is a PNG: some programs read no other size that way.
    pictures = [(png if n == 256 else dib)(draw(n, look)) for n in sizes]
    out, at = struct.pack("<HHH", 0, 1, len(sizes)), 6 + 16 * len(sizes)
    for n, p in zip(sizes, pictures):
        out += struct.pack("<BBBBHHII", n % 256, n % 256, 0, 0, 1, 32, len(p), at); at += len(p)
    return out + b"".join(pictures)


def sheet(zoom=4):
    """Every look in every size, as it is and enlarged, on both grounds."""
    out = []
    for ground in ((0xf3, 0xf3, 0xf3), (0x1c, 0x1c, 0x1c)):
        for z, sizes in ((1, TRAY), (zoom, TRAY[:3])):
            band = [[ground] * 1000 for _ in range(max(sizes) * z + 16)]
            x = 8
            for look in ("on", "wait", "off"):
                for n in sizes:
                    for j, row in enumerate(draw(n, look)):
                        for i, p in enumerate(row):
                            c = tuple(round(q * p[3] / 255 + g * (1 - p[3] / 255)) for q, g in zip(p, ground))
                            for v in range(z):
                                for u in range(z): band[8 + j * z + v][x + i * z + u] = c
                    x += n * z + 8
                x += 16
            out += band
    return png([[(*p, 255) for p in r] for r in out])


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--sheet": pathlib.Path(sys.argv[2]).write_bytes(sheet())
    elif len(sys.argv) == 2:
        to = pathlib.Path(sys.argv[1])
        (to / "app.ico").write_bytes(ico(DESKTOP, "on"))
        for look in ("on", "wait", "off"): (to / f"{look}.ico").write_bytes(ico(TRAY, look))
    else: sys.exit(__doc__)
