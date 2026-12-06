"""Makes the extra colour shots in public/products from the main product renders.

    python3 scripts/recolor-products.py

Each render has a flat #f3f3f5 background, so the garment is everything not connected to
the edges. Its shading is kept and mapped onto the new colour; small sharp marks in the
opposite tone (logos, buttons) are kept as they are. Needs numpy and Pillow.
The colours must match `colors` in src/data/products.ts.
"""
import sys, numpy as np
from PIL import Image
from collections import deque

BG = np.array([243, 243, 245], float)

def garment_alpha(a):
    h, w, _ = a.shape
    dist = np.abs(a - BG).max(axis=2)
    near = dist <= 3
    # flood fill background from the borders through near-background pixels
    bg = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if near[y, x] and not bg[y, x]: bg[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if near[y, x] and not bg[y, x]: bg[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny, nx = y+dy, x+dx
            if 0 <= ny < h and 0 <= nx < w and near[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True; q.append((ny, nx))
    # The garment's outermost pixels are a mix of old colour and background: shrink the mask
    # by a pixel and feather it, so the new colour gets a clean anti-aliased edge.
    from PIL import ImageFilter
    mask = Image.fromarray(((~bg) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))
    mask = mask.filter(ImageFilter.GaussianBlur(0.8))
    return np.asarray(mask).astype(float) / 255

def soft_blur(x, r, passes=3):
    """Approximate Gaussian blur in full precision: repeated box blurs along each axis."""
    def box(a, axis):
        pad = [(0, 0), (0, 0)]; pad[axis] = (r + 1, r)
        c = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis)
        hi = np.take(c, range(2 * r + 1, c.shape[axis]), axis=axis)
        lo = np.take(c, range(0, c.shape[axis] - 2 * r - 1), axis=axis)
        return (hi - lo) / (2 * r + 1)
    for _ in range(passes):
        x = box(box(x, 0), 1)
    return x

def recolor(src, dst, hexcol, keep_detail=0.35):
    im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(float)
    alpha = garment_alpha(a)
    L = (0.2126*a[...,0] + 0.7152*a[...,1] + 0.0722*a[...,2]) / 255
    m = alpha > 0.99
    lo, med, hi = np.percentile(L[m], [3, 50, 97])
    Ln = np.clip((L - lo) / max(hi - lo, 1e-3), 0, 1)
    # smooth the shading a little: stretching a narrow tonal range also stretches JPEG noise
    from PIL import ImageFilter as _F
    Ln = soft_blur(Ln, 2)
    t = np.array([int(hexcol[i:i+2], 16) for i in (1, 3, 5)], float)
    tl = (0.2126*t[0] + 0.7152*t[1] + 0.0722*t[2]) / 255
    medn = (med - lo) / max(hi - lo, 1e-3)
    # shading: the fabric's middle tone lands on the target colour; darker and lighter
    # areas keep their relative shading. Dark colours need a wider range to show folds.
    amp = 0.55 if tl > 0.45 else 0.9
    shade = np.clip(1 + amp * (Ln - medn), 0.25, 1.6)
    col = np.clip(t[None, None, :] * shade[..., None] + np.clip(Ln - 0.9, 0, 1)[..., None] * 120, 0, 255)
    # keep details: small, sharp marks in the opposite tone to the fabric (a black logo on
    # a white shirt; white buttons or a white logo on a dark one). Broad shine and tonal
    # prints are fabric and get recoloured.
    from PIL import ImageFilter
    blur = np.asarray(Image.fromarray((L * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(18))).astype(float) / 255
    src_light = med > 0.5
    if src_light:
        tone = np.clip((0.35 - L) / 0.1, 0, 1)
        sharp = np.clip(((blur - L) - 0.12) / 0.1, 0, 1)
    else:
        tone = np.clip((L - 0.55) / 0.12, 0, 1)
        sharp = np.clip(((L - blur) - 0.12) / 0.1, 0, 1)
    detail = tone * sharp
    # grow slightly so anti-aliased edges of logos stay with the logo
    detail = np.asarray(Image.fromarray((detail * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))).astype(float) / 255
    # Inside the garment: recoloured fabric with the details kept. Along the anti-aliased
    # outline, blend the new colour straight onto the background so the old colour
    # doesn't leave a dark rim.
    inside = a * detail[..., None] + col * (1 - detail[..., None])
    out = BG[None, None, :] * (1 - alpha[..., None]) + inside * alpha[..., None]
    Image.fromarray(out.astype(np.uint8)).save(dst, quality=90)

COLOURS = {
    'atelier-band-collar-shirt': {'sky': '#a9c3df', 'sand': '#d9c9ab'},
    'boarding-pass-oversized-tee': {'bone': '#e9e3d6', 'olive': '#59603d'},
    'noir-floral-camp-shirt': {'burgundy': '#6b2030', 'forest': '#23402f'},
    'midnight-oxford-shirt': {'oxford-blue': '#8aa6c6', 'stone': '#a29d92'},
}

if __name__ == '__main__':
    import os
    folder = os.path.join(os.path.dirname(__file__), '..', 'public', 'products')
    for slug, colours in COLOURS.items():
        for key, hexcol in colours.items():
            for side in ('front', 'back'):
                out = os.path.join(folder, f'{slug}-{key}-{side}.jpg')
                recolor(os.path.join(folder, f'{slug}-{side}.jpg'), out, hexcol)
                print('wrote', os.path.relpath(out))
