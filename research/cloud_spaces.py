"""Mixing in perceptual / cylindrical spaces: vector vs polar means, short/long/naive hue arcs."""
from cloud_explore import *
from colorspaces import srgb_to_linear, linear_to_srgb

M1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]])
M2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]])


def to_ok(rgb):
    lms = np.cbrt(M1 @ srgb_to_linear(np.asarray(rgb, float)))
    return M2 @ lms


def from_ok(L):
    lms = (np.linalg.inv(M2) @ L) ** 3
    return np.clip(linear_to_srgb(np.linalg.inv(M1) @ lms), 0.5, 255)


def to_lab(rgb):
    from colorspaces import rgb_to_lab
    return rgb_to_lab(np.asarray(rgb, float))


def from_lab(L):
    fy = (L[0] + 16) / 116; fx = fy + L[1] / 500; fz = fy - L[2] / 200
    finv = lambda t: np.where(t > 6 / 29, t ** 3, 3 * (6 / 29) ** 2 * (t - 4 / 29))
    xyz = np.array([finv(fx), finv(fy), finv(fz)]) * np.array([0.95047, 1.0, 1.08883])
    Mx = np.array([[3.2404542, -1.5371385, -0.4985314], [-0.9692660, 1.8760108, 0.0415560], [0.0556434, -0.2040259, 1.0572252]])
    return np.clip(linear_to_srgb(Mx @ xyz), .5, 255)


OK = np.array([to_ok(c) for c in X]); LAB = np.array([to_lab(c) for c in X])


def hmean(h1, h2, mode, w1=.5):
    """hue mean in turns. short: circular; naive: numeric (Lua bug); long: the other way round."""
    if mode == 'naive': return (h1 * w1 + h2 * (1 - w1)) % 1
    d = (h2 - h1 + .5) % 1 - .5  # short signed diff
    if mode == 'long': d = d - np.sign(d) if d != 0 else d
    return (h1 + d * (1 - w1)) % 1


def polar(S, inv, mode, lpow=1):
    def f(a, b):
        A, B = S[a], S[b]
        L = ((A[0] ** lpow + B[0] ** lpow) / 2) ** (1 / lpow) if lpow != 1 else (A[0] + B[0]) / 2
        if mode == 'vector': ab = (A[1:] + B[1:]) / 2
        else:
            ca, cb = np.hypot(*A[1:]), np.hypot(*B[1:])
            ha, hb = np.arctan2(A[2], A[1]) / 2 / np.pi, np.arctan2(B[2], B[1]) / 2 / np.pi
            if ca < 1e-3 * (1 if S is OK else 100): ha = hb
            if cb < 1e-3 * (1 if S is OK else 100): hb = ha
            h = hmean(ha % 1, hb % 1, mode); c = (ca + cb) / 2
            ab = c * np.array([np.cos(2 * np.pi * h), np.sin(2 * np.pi * h)])
        return inv(np.array([L, *ab]))
    return f


def hsvmix(mode, smode='mean', vmode='mean', vp=.5):
    def f(a, b):
        (h1, s1, v1), (h2, s2, v2) = HSV[a], HSV[b]
        if s1 < 1e-3: h1 = h2
        if s2 < 1e-3: h2 = h1
        if mode == 'vector':
            z = (s1 * np.exp(2j * np.pi * h1) + s2 * np.exp(2j * np.pi * h2)) / 2; h = np.angle(z) / 2 / np.pi; s = abs(z)
        else:
            h = hmean(h1, h2, mode); s = (s1 + s2) / 2
        if smode == 'min': s = min(s1, s2)
        if smode == 'max': s = max(s1, s2)
        if vmode == 'mean': v = (v1 + v2) / 2
        elif vmode == 'pow': v = ((v1 ** vp + v2 ** vp) / 2) ** (1 / vp)
        elif vmode == 'rgbpow':  # V of the RGB power mean
            v = (((X[a] ** vp + X[b] ** vp) / 2) ** (1 / vp)).max() / 255
        return np.maximum(hsv2rgb(h, min(s, 1), v), .5)
    return f


if __name__ == '__main__':
    for nm, S, inv in (('oklab', OK, from_ok), ('lab', LAB, from_lab)):
        for lp in (1, .7, .5):
            for mode in ('vector', 'short', 'long', 'naive'):
                report(f'{nm} {mode} Lpow={lp}', polar(S, inv, mode, lp))
    for mode in ('vector', 'short', 'naive', 'long'):
        for sm in ('mean', 'min'):
            for vm, vp in (('mean', 1), ('pow', .5), ('rgbpow', .5), ('rgbpow', .35)):
                report(f'hsv {mode} S={sm} V={vm}{vp}', hsvmix(mode, sm, vm, vp))
