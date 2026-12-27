#!/usr/bin/env python3
"""Says whether a picture of the first screen is light or dark, and nothing if its red button is not there: look.py PICTURE.png"""
import os, struct, subprocess, sys, tempfile

with tempfile.TemporaryDirectory() as folder:
    plain = os.path.join(folder, "page.bmp")
    subprocess.run(["sips", "-s", "format", "bmp", sys.argv[1], "--out", plain], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with open(plain, "rb") as f:
        data = f.read()
start, (width, height), bits = struct.unpack_from("<I", data, 10)[0], struct.unpack_from("<ii", data, 18), struct.unpack_from("<H", data, 28)[0]
row = (width * bits + 31) // 32 * 4


def pixel(x, y):
    at = start + y * row + x * bits // 8
    return data[at + 2], data[at + 1], data[at]


# A strip left of the middle, where the button has no letters.
if any(r > 150 and g < 60 and b < 90 for r, g, b in (pixel(width // 5, y) for y in range(abs(height)))):
    edge = pixel(4, abs(height) // 2)
    print("light" if min(edge) > 200 else "dark" if max(edge) < 60 else "")
