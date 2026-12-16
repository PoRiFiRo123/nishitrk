"""Full-face helmet modelled as a signed distance field, meshed with marching cubes.
Units: metres. Helmet faces +X (local), up is +Z, width is Y. Centre of the head at the origin."""
import numpy as np
from skimage import measure


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def ell(p, c, r):
    q = (p - np.array(c)) / np.array(r)
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm(q / np.array(r), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


def rbox(p, c, b, r):
    q = np.abs(p - np.array(c)) - (np.array(b) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(np.max(q, axis=-1), 0) - r


def outer(p):
    skull = ell(p, (-0.012, 0, 0.018), (0.152, 0.122, 0.135))
    back = ell(p, (-0.055, 0, -0.012), (0.112, 0.112, 0.118))
    chin = ell(p, (0.078, 0, -0.078), (0.098, 0.084, 0.056))
    cheek = ell(p, (0.022, 0, -0.065), (0.118, 0.112, 0.082))
    d = smin(skull, back, 0.05)
    d = smin(d, cheek, 0.05)
    d = smin(d, chin, 0.045)
    # flat bottom edge, slightly higher at the back
    plane = -(p[..., 2] + 0.122 + 0.10 * (p[..., 0] * 0.35))
    d = smax(d, plane, 0.018)
    return d


def aperture(p):
    """Eye port: a wide rounded slot through the front."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    zc = 0.012 - 0.22 * (np.abs(y) ** 1.6)
    hz = 0.046 - 0.10 * np.abs(y) ** 1.35
    q = np.stack([np.abs(z - zc) - hz, np.abs(y) - 0.108], -1)
    s = np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(np.max(q, axis=-1), 0) - 0.012
    return smax(s, -(x - 0.012), 0.01)


def mesh(f, res=0.0028, lo=(-0.20, -0.16, -0.16), hi=(0.21, 0.16, 0.19)):
    xs = [np.arange(lo[i], hi[i] + res, res) for i in range(3)]
    g = np.stack(np.meshgrid(*xs, indexing="ij"), -1)
    v, faces, _, _ = measure.marching_cubes(f(g).astype(np.float32), 0.0, spacing=(res,) * 3)
    return v + np.array(lo), faces[:, ::-1]


def shell(p):
    d = outer(p)
    inner = d + 0.022
    s = smax(d, -inner, 0.004)
    s = smax(s, -aperture(p), 0.006)
    # neck opening
    neck = np.linalg.norm((p[..., :2] - np.array([-0.02, 0])) / np.array([1.18, 1.0]), axis=-1) - 0.088
    neck = np.maximum(neck, p[..., 2] + 0.06)
    s = smax(s, -neck, 0.008)
    # side vents and a chin vent as shallow cuts
    for sy in (-1, 1):
        v = rbox(p, (0.118, sy * 0.040, -0.083), (0.05, 0.017, 0.0065), 0.004)
        s = smax(s, -np.maximum(v, -(d + 0.006)), 0.0025)
    top = rbox(p, (0.065, 0.0, 0.142), (0.032, 0.013, 0.03), 0.004)
    s = smax(s, -np.maximum(top, -(d + 0.005)), 0.0025)
    # raised spoiler line at the back
    return s


def visor(p):
    d = outer(p)
    v = np.abs(d - 0.0015) - 0.0016
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    zc = 0.013 - 0.20 * (np.abs(y) ** 1.6)
    hz = 0.054 - 0.09 * np.abs(y) ** 1.35
    q = np.stack([np.abs(z - zc) - hz, np.abs(y) - 0.114], -1)
    s = np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(np.max(q, axis=-1), 0) - 0.012
    s = np.maximum(s, -(x + 0.004))
    return smax(v, s, 0.001)


def rim(p):
    """Rubber trim around the eye port."""
    d = outer(p)
    a = aperture(p)
    return np.sqrt((d + 0.0015) ** 2 + (a + 0.001) ** 2) - 0.0042


def liner(p):
    d = outer(p)
    s = smax(d + 0.021, -(d + 0.040), 0.004)
    return smax(s, -(aperture(p) - 0.004), 0.006)


def build():
    return {
        "shell": mesh(shell, 0.0023),
        "visor": mesh(visor, 0.0017, lo=(-0.03, -0.14, -0.08), hi=(0.18, 0.14, 0.10)),
        "rim": mesh(rim, 0.0019, lo=(-0.03, -0.14, -0.08), hi=(0.18, 0.14, 0.10)),
        "liner": mesh(liner, 0.0034),
    }


if __name__ == "__main__":
    import time, pickle
    t = time.time()
    m = build()
    for k, (v, f) in m.items():
        print(k, v.shape, f.shape)
    pickle.dump(m, open("helmet.pkl", "wb"))
    print("t", time.time() - t)
