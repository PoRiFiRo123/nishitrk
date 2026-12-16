"""Pictures for the made-up films on the TV demo. Every one is a small scene of its own.

usage: python3 art.py <out folder> [name ...]   DRAFT=1 for small, quick ones"""
import sys

from kit import *

OUT = sys.argv[1]
WHAT = sys.argv[2:]
os.makedirs(OUT, exist_ok=True)
DRAFT = bool(os.environ.get("DRAFT"))
PX, SPP = (640, 16) if DRAFT else (1280, 40)


def fractal(n_, beta=2.1, seed=0, stretch=(1, 1)):
    """Cloud noise: n_ by n_, mean 0, deviation 1."""
    g = np.random.default_rng(seed)
    f = np.fft.fftfreq(n_)
    fx, fy = np.meshgrid(f * stretch[0], f * stretch[1])
    r = np.sqrt(fx * fx + fy * fy)
    r[0, 0] = 1
    a = np.fft.ifft2(np.fft.fft2(g.standard_normal((n_, n_))) * r ** (-beta / 2)).real
    return (a - a.mean()) / a.std()


def land(name, h, sx, sy, m, loc=(0, 0, 0)):
    """A height field as ground: h[y][x], sx by sy metres."""
    H, W = h.shape
    x, y = np.meshgrid(np.linspace(-sx / 2, sx / 2, W), np.linspace(0, sy, H))
    vs = np.stack([x, y, h], -1).reshape(-1, 3)
    i = np.arange(H * W).reshape(H, W)
    fs = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs.tolist(), [], fs.tolist())
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return obj(name, me, m, loc)


def glow(name, color, strength):
    m = mat(name, "#000000", 1.0, spec=0.0)
    b = next(q for q in m.node_tree.nodes if q.type == "BSDF_PRINCIPLED")
    b.inputs["Emission Color"].default_value = hexc(color)
    b.inputs["Emission Strength"].default_value = strength
    return m


def backdrop(stops, strength=1.0, side=None):
    """The sky as a ramp from the horizon (0) to straight up (1). side: (direction, colour, size, strength) of the sun."""
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    nt = w.node_tree
    bg = next(q for q in nt.nodes if q.type == "BACKGROUND")
    tc = n(nt, "ShaderNodeTexCoord")
    sp = n(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sp.inputs["Vector"])
    r = ramp(nt, stops)
    nt.links.new(sp.outputs["Z"], r.inputs["Fac"])
    last = r.outputs["Color"]
    if side:
        d, color, size, power = side
        dt = n(nt, "ShaderNodeVectorMath", operation="DOT_PRODUCT")
        dt.inputs[1].default_value = Vector(d).normalized()
        nt.links.new(tc.outputs["Generated"], dt.inputs[0])
        mr = n(nt, "ShaderNodeMapRange", interpolation_type="SMOOTHERSTEP")
        mr.inputs["From Min"].default_value = math.cos(math.radians(size))
        mr.inputs["From Max"].default_value = 1.0
        nt.links.new(dt.outputs["Value"], mr.inputs["Value"])
        pw = n(nt, "ShaderNodeMath", operation="POWER")
        pw.inputs[1].default_value = 2.2
        nt.links.new(mr.outputs["Result"], pw.inputs[0])
        mx = n(nt, "ShaderNodeMix", data_type="RGBA", blend_type="ADD", clamp_result=False)
        c = hexc(color)
        mx.inputs["B"].default_value = (c[0] * power, c[1] * power, c[2] * power, 1)
        nt.links.new(pw.outputs[0], mx.inputs["Factor"])
        nt.links.new(last, mx.inputs["A"])
        last = mx.outputs["Result"]
    nt.links.new(last, bg.inputs["Color"])
    bg.inputs["Strength"].default_value = strength
    scene.world = w


def sun(d, e, color="#ffffff", angle=0.6):
    l = bpy.data.lights.new("sun", "SUN")
    l.energy, l.color, l.angle = e, hexc(color)[:3], math.radians(angle)
    o = bpy.data.objects.new("sun", l)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(d).normalized())
    link(o)


def camera(loc, aim, lens=35, focus=None, stop=2.0):
    c = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    link(c)
    c.location = loc
    c.rotation_mode = "QUATERNION"
    c.rotation_quaternion = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y")
    c.data.lens = lens
    c.data.clip_end = 5000
    if focus:
        c.data.dof.use_dof = True
        c.data.dof.focus_distance = focus
        c.data.dof.aperture_fstop = stop
    scene.camera = c


# ------------------------------------------------------------------ the films


def nine_lanterns():
    backdrop([(0.0, "#0a1020"), (0.5, "#0c1730"), (1.0, "#081022")], 0.5)
    wood_ = mat("cap", "#1a0f0a", 0.5)

    def paper(name, inner, outer, strength):
        """Lit from inside: bright where you look straight at it, deeper towards the edge, with bamboo ribs."""
        m = mat(name, "#000000", 0.7, spec=0.2)
        nt = m.node_tree
        b = next(q for q in nt.nodes if q.type == "BSDF_PRINCIPLED")
        lw = n(nt, "ShaderNodeLayerWeight", Blend=0.42)
        r = ramp(nt, [(0.0, inner), (0.55, outer), (1.0, "#2a0603")])
        nt.links.new(lw.outputs["Facing"], r.inputs["Fac"])
        tc = n(nt, "ShaderNodeTexCoord")
        sp = n(nt, "ShaderNodeSeparateXYZ")
        nt.links.new(tc.outputs["Generated"], sp.inputs["Vector"])
        mu = n(nt, "ShaderNodeMath", operation="MULTIPLY")
        mu.inputs[1].default_value = 2 * math.pi * 11
        nt.links.new(sp.outputs["Z"], mu.inputs[0])
        sn = n(nt, "ShaderNodeMath", operation="SINE")
        nt.links.new(mu.outputs[0], sn.inputs[0])
        mr = n(nt, "ShaderNodeMapRange")
        mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = -1.0, -0.55
        mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = strength * 0.42, strength
        nt.links.new(sn.outputs[0], mr.inputs["Value"])
        nt.links.new(r.outputs["Color"], b.inputs["Emission Color"])
        nt.links.new(mr.outputs["Result"], b.inputs["Emission Strength"])
        return m
    warm = [paper("paper%d" % i, a, c, s) for i, (a, c, s) in enumerate((("#ffb765", "#e8541a", 2.0), ("#ff8f52", "#cf2f12", 1.9), ("#ffd28a", "#f07a1e", 2.0), ("#ff6b46", "#a81208", 1.8)))]
    g = random.Random(5)

    def lantern(x, y, z, r, m):
        prof = []
        for i in range(61):
            t = i / 60
            a = math.pi * (0.09 + 0.82 * t)
            prof.append((r * math.sin(a) * (1 + 0.016 * math.cos(t * 60 * math.pi / 3)), -r * 0.86 * math.cos(a)))
        lathe("l", prof, m, (x, y, z), segs=56, smooth=60)
        for s in (-1, 1):
            cyl("c", (x, y, z + s * r * 0.80), (x, y, z + s * r * 0.92), r * 0.30, wood_, segs=32)
        cyl("s", (x, y, z + r * 0.9), (x, y, z + 6), 0.004, wood_, segs=8)
        for k in range(5):
            cyl("t", (x + (k - 2) * 0.012, y, z - r * 0.9), (x + (k - 2) * 0.014, y, z - r * 1.5), 0.003, warm[3], segs=6)
        l = bpy.data.lights.new("p", "POINT")
        l.energy, l.color, l.shadow_soft_size = 10 * r * r / 0.07, (1, 0.5, 0.2), r
        o = bpy.data.objects.new("p", l)
        o.location = (x, y - r * 1.4, z)
        link(o)

    for x, y, z, r, k in ((-1.15, 4.2, 0.16, 0.36, 0), (0.12, 5.0, 0.42, 0.36, 2), (1.30, 3.9, 0.02, 0.38, 1)):
        lantern(x, y, z, r, warm[k])
    for i in range(46):
        y = g.uniform(6.2, 22)
        lantern(g.uniform(-0.62, 0.62) * y, y, g.uniform(-0.18, 0.30) * y + 0.2, g.uniform(0.26, 0.42), warm[g.randrange(4)])
    for x, z in ((-1.28, -0.62), (1.05, 0.86)):
        lantern(x, 1.9, z, 0.30, warm[g.randrange(4)])
    camera((0, 0, 0), (0.05, 5, 0.12), 40, 4.4, 0.9)


def wet_neon():
    backdrop([(0.0, "#3a1d5c"), (0.3, "#161234"), (1.0, "#070714")], 0.5)
    wall = mat("bwall", "#17151c", 0.6, build=grain(0.4, 14))
    dark = mat("bdark", "#0b0b10", 0.5)

    def wet(nt, b):
        geo = n(nt, "ShaderNodeNewGeometry")
        t = n(nt, "ShaderNodeTexNoise", Scale=0.7, Detail=5.0, Roughness=0.6)
        nt.links.new(geo.outputs["Position"], t.inputs["Vector"])
        r = ramp(nt, [(0.42, (0.02, 0.02, 0.02, 1)), (0.60, (0.32, 0.32, 0.32, 1))])
        nt.links.new(t.outputs["Fac"], r.inputs["Fac"])
        nt.links.new(r.outputs["Color"], b.inputs["Roughness"])
        f = n(nt, "ShaderNodeTexNoise", Scale=26.0, Detail=4.0)
        nt.links.new(geo.outputs["Position"], f.inputs["Vector"])
        bp = n(nt, "ShaderNodeBump", Strength=0.09, Distance=0.02)
        nt.links.new(f.outputs["Fac"], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    rbox("floor", (16, 90, 0.1), (0, 40, -0.05), 0, mat("road", "#08090c", 0.1, spec=0.6, build=wet))
    g = random.Random(11)
    neon = [glow("n%d" % i, c, 26) for i, c in enumerate(("#ff2f7e", "#19d3ff", "#ff9a2e", "#9b5cff", "#3dffb0"))]
    for side in (-1, 1):
        y = 2.0
        while y < 62:
            d, w, h = g.uniform(4, 7.5), g.uniform(3, 4), g.uniform(6, 15)
            x = side * (3.3 + g.uniform(0, 0.5) + w / 2)
            rbox("b", (w, d - 0.25, h), (x, y + d / 2, h / 2), 0.05, wall)
            fx = x - side * (w / 2)
            rbox("shade", (0.9, d * 0.7, 0.07), (fx - side * 0.42, y + d / 2, 2.75), 0.02, dark, rot=(0, side * 0.12, 0))
            for k in range(g.randrange(2, 5)):
                yy, zz, m = y + g.uniform(0.6, d - 0.8), g.uniform(2.2, 6.2), neon[g.randrange(5)]
                kind, out = g.randrange(4), fx - side * g.uniform(0.12, 1.0)
                if kind == 0:
                    s = g.uniform(0.25, 0.5)
                    tube("ring", [(out + math.cos(a) * s, yy, zz + math.sin(a) * s) for a in [i * math.pi / 4 for i in range(8)]], 0.022, m, cyclic=True)
                elif kind == 1:
                    hh = g.uniform(0.9, 2.2)
                    for q in (-0.14, 0.14):
                        tube("bar", [(out + q, yy, zz - hh / 2), (out + q, yy, zz + hh / 2)], 0.022, m)
                elif kind == 2:
                    for q in range(3):
                        tube("dash", [(out - 0.35, yy, zz + q * 0.2), (out + 0.35 - q * 0.16, yy, zz + q * 0.2)], 0.02, m)
                else:
                    k3 = g.randrange(3)
                    rbox("sign", (0.50, 0.08, g.uniform(0.6, 1.3)), (out, yy, zz), 0.04, glow("s%d" % k3, ("#ff7a3c", "#ffb35c", "#4aa8ff")[k3], 1.5))
            y += d
    umbrella = empty((0.55, 7.6, 0))
    cloth = mat("coat", "#0a0b0f", 0.6)
    lathe("umb", [(0, 2.16), (0.22, 2.12), (0.42, 2.02), (0.60, 1.86), (0.58, 1.86), (0.40, 2.0), (0.2, 2.1), (0, 2.14)], mat("umbr", "#b3122d", 0.35, coat=0.6), parent=umbrella, segs=8, smooth=10)
    cyl("stick", (0, 0, 1.2), (0, 0, 2.2), 0.008, cloth, parent=umbrella)
    lathe("body", [(0.0, 0.0), (0.15, 0.02), (0.17, 0.5), (0.19, 0.9), (0.21, 1.25), (0.16, 1.45), (0.06, 1.52), (0.06, 1.56), (0.105, 1.64), (0.10, 1.76), (0, 1.80)], cloth, parent=umbrella, segs=40, smooth=60)
    camera((-0.5, 0, 1.25), (0.15, 12, 1.75), 32, 9.0, 1.6)
    return ("#6a2f8f", 0.0105, 0.42)


def second_moon():
    backdrop([(0.0, "#010204"), (1.0, "#010204")], 1.0)

    def planet(nt, b):
        tc = n(nt, "ShaderNodeTexCoord")
        mp = n(nt, "ShaderNodeMapping")
        mp.inputs["Rotation"].default_value = (0.35, 0.42, 0)
        mp.inputs["Scale"].default_value = (0.10, 0.10, 0.62)
        nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
        t = n(nt, "ShaderNodeTexNoise", Scale=1.5, Detail=10.0, Roughness=0.56, Distortion=0.55)
        nt.links.new(mp.outputs["Vector"], t.inputs["Vector"])
        r = ramp(nt, [(0.26, "#5b2a1d"), (0.38, "#b0633a"), (0.46, "#e7c79b"), (0.53, "#f4e9d6"), (0.60, "#cf8f5c"), (0.70, "#3d6f78"), (0.80, "#163a4c")])
        nt.links.new(t.outputs["Fac"], r.inputs["Fac"])
        nt.links.new(r.outputs["Color"], b.inputs["Base Color"])

    def rocks(nt, b):
        tc = n(nt, "ShaderNodeTexCoord")
        t = n(nt, "ShaderNodeTexVoronoi", Scale=5.0)
        nt.links.new(tc.outputs["Object"], t.inputs["Vector"])
        q = n(nt, "ShaderNodeTexNoise", Scale=9.0, Detail=9.0)
        nt.links.new(tc.outputs["Object"], q.inputs["Vector"])
        ad = n(nt, "ShaderNodeMath", operation="MULTIPLY_ADD")
        ad.inputs[1].default_value = 0.5
        nt.links.new(t.outputs["Distance"], ad.inputs[0])
        nt.links.new(q.outputs["Fac"], ad.inputs[2])
        bp = n(nt, "ShaderNodeBump", Strength=0.9, Distance=0.12)
        nt.links.new(ad.outputs[0], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])

    def ball(name, r, loc, m):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=160, v_segments=90, radius=r)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        return obj(name, me, m, loc, smooth=80)
    ball("planet", 10, (7.5, 30, -7.2), mat("planet", "#888", 0.75, build=planet))
    air = mat("air", "#000", 1.0)
    nt = air.node_tree
    nt.nodes.clear()
    lw = n(nt, "ShaderNodeLayerWeight", Blend=0.16)
    inv = n(nt, "ShaderNodeMath", operation="POWER")
    inv.inputs[1].default_value = 3.0
    nt.links.new(lw.outputs["Facing"], inv.inputs[0])
    geo = n(nt, "ShaderNodeNewGeometry")
    dt = n(nt, "ShaderNodeVectorMath", operation="DOT_PRODUCT")
    dt.inputs[1].default_value = Vector((-0.75, -0.25, 0.62)).normalized()
    nt.links.new(geo.outputs["Normal"], dt.inputs[0])
    mr = n(nt, "ShaderNodeMapRange")
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = -0.15, 0.6
    nt.links.new(dt.outputs["Value"], mr.inputs["Value"])
    mu = n(nt, "ShaderNodeMath", operation="MULTIPLY")
    nt.links.new(inv.outputs[0], mu.inputs[0])
    nt.links.new(mr.outputs["Result"], mu.inputs[1])
    em = n(nt, "ShaderNodeEmission", Strength=1.6)
    em.inputs["Color"].default_value = hexc("#5fc4ff")
    tr = n(nt, "ShaderNodeBsdfTransparent")
    mxs = n(nt, "ShaderNodeMixShader")
    nt.links.new(mu.outputs[0], mxs.inputs[0])
    nt.links.new(tr.outputs[0], mxs.inputs[1])
    nt.links.new(em.outputs[0], mxs.inputs[2])
    o = n(nt, "ShaderNodeOutputMaterial")
    nt.links.new(mxs.outputs[0], o.inputs["Surface"])
    ball("air", 10.28, (7.5, 30, -7.2), air)
    ball("moon", 1.5, (-6.4, 22, 1.6), mat("moon", "#b9aea2", 0.9, build=rocks))
    ball("moon2", 0.42, (-1.6, 20, 4.4), mat("moonb", "#d8c7b4", 0.9, build=rocks))
    g = random.Random(2)
    star = glow("star", "#dfe9ff", 9)
    for _ in range(420):
        s = g.uniform(0.016, 0.05) * (2.0 if g.random() > 0.95 else 1)
        rbox("st", (s, s, s), (g.uniform(-48, 48), 100, g.uniform(-21, 21)), 0, star)
    sun((-0.75, -0.25, 0.62), 5.5, "#fff1dc", 0.3)
    camera((0, 0, 0), (0, 10, 0), 38)


def salt_road():
    backdrop([(0.0, "#ffb27a"), (0.035, "#f58a5c"), (0.11, "#a65a7c"), (0.30, "#3d3f78"), (1.0, "#131a42")], 0.85, ((-0.20, 1, 0.028), "#ffc27a", 8.5, 12))

    def crust(nt, b):
        geo = n(nt, "ShaderNodeNewGeometry")
        wob = n(nt, "ShaderNodeTexNoise", Scale=0.5, Detail=3.0)
        nt.links.new(geo.outputs["Position"], wob.inputs["Vector"])
        mx = n(nt, "ShaderNodeVectorMath", operation="MULTIPLY_ADD")
        mx.inputs[1].default_value = (0.9, 0.9, 0)
        nt.links.new(wob.outputs["Color"], mx.inputs[0])
        nt.links.new(geo.outputs["Position"], mx.inputs[2])
        t = n(nt, "ShaderNodeTexVoronoi", Scale=0.62, feature="DISTANCE_TO_EDGE")
        nt.links.new(mx.outputs["Vector"], t.inputs["Vector"])
        r = ramp(nt, [(0.0, (1, 1, 1, 1)), (0.045, (0.35, 0.35, 0.35, 1)), (0.12, (0, 0, 0, 1))])
        nt.links.new(t.outputs["Distance"], r.inputs["Fac"])
        fine = n(nt, "ShaderNodeTexNoise", Scale=14.0, Detail=6.0)
        nt.links.new(geo.outputs["Position"], fine.inputs["Vector"])
        ad = n(nt, "ShaderNodeMath", operation="MULTIPLY_ADD")
        ad.inputs[1].default_value = 0.22
        nt.links.new(fine.outputs["Fac"], ad.inputs[0])
        nt.links.new(r.outputs["Color"], ad.inputs[2])
        bp = n(nt, "ShaderNodeBump", Strength=1.0, Distance=0.07)
        nt.links.new(ad.outputs[0], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
        nt.links.new(ramp_rough(nt, r), b.inputs["Roughness"])

    def ramp_rough(nt, r):
        mr = n(nt, "ShaderNodeMapRange")
        mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 0.22, 0.8
        nt.links.new(r.outputs["Color"], mr.inputs["Value"])
        return mr.outputs["Result"]
    rbox("salt", (900, 1400, 0.1), (0, 690, -0.05), 0, mat("salt", "#d9cfc6", 0.4, spec=0.6, build=crust))
    h = fractal(256, 3.1, 4)
    prof = np.clip(h + 0.5, 0.06, None)
    y = np.linspace(0, 1, 256)[:, None]
    land("range", prof * 26 * np.clip(y * 5, 0, 1), 1500, 260, mat("range", "#3a2b4a", 0.95), (0, 820, -4))
    # someone riding towards the light
    body = mat("rider", "#0b0a0d", 0.6)
    rider = empty((2.5, 21, 0), (0, 0, math.radians(14)))
    for yy in (-0.65, 0.65):
        w_ = lathe("wheel", [(0.22, -0.05), (0.33, -0.05), (0.33, 0.05), (0.22, 0.05)], body, (0, yy, 0.33), (0, math.radians(90), 0), segs=40, parent=rider)
    rbox("frame", (0.28, 1.1, 0.42), (0, 0, 0.66), 0.12, body, parent=rider, seg=4)
    lathe("torso", [(0, 0.8), (0.19, 0.84), (0.23, 1.2), (0.20, 1.45), (0.07, 1.52), (0.14, 1.58), (0.15, 1.74), (0.08, 1.84), (0, 1.85)], body, (0, -0.1, 0), segs=32, smooth=60, parent=rider)
    rbox("tail", (0.16, 0.03, 0.06), (0, -0.60, 0.80), 0.01, glow("tail", "#ff2a1a", 30), parent=rider)
    sun((-0.20, 1, 0.045), 3.0, "#ffb070", 1.5)
    camera((0, 0, 0.95), (0.4, 40, 2.4), 42, 30, 1.2)
    return ("#c8748a", 0.0011, 0.62)


def harbour_light():
    backdrop([(0.0, "#20405e"), (0.08, "#17304e"), (0.3, "#0b1a33"), (1.0, "#040914")], 0.55, ((-0.32, 1, 0.21), "#dfe8ff", 3.1, 26))
    me = bpy.data.meshes.new("sea")
    sea = obj("sea", me, mat("water", "#04121a", 0.06, spec=0.6, ior=1.33))
    oc = sea.modifiers.new("ocean", "OCEAN")
    oc.resolution = 10 if DRAFT else 15
    oc.spatial_size = 70
    oc.size = 1.0
    oc.repeat_x, oc.repeat_y = 6, 6
    oc.wave_scale = 1.15
    oc.choppiness = 1.1
    oc.wind_velocity = 9
    oc.random_seed = 4
    sea.location = (-210, 2, 0)
    rock = mat("cliff", "#15181d", 0.85)
    h = np.clip(fractal(160, 2.9, 3) * 1.3 + 1.4, 0, None)
    r = np.hypot(*np.meshgrid(np.linspace(-1, 1, 160), np.linspace(-1, 1, 160)))
    land("island", (h * 2.2 + 5) * np.clip(1 - r ** 2.2, 0, 1) - 1.2, 46, 30, rock, (38, 92, 0))
    white, red = mat("tower", "#d9d4c8", 0.6), mat("towerr", "#9c2a22", 0.55)
    tw = empty((38, 106, 5.5))
    for i in range(5):
        a, b_ = 2.3 - i * 0.22, 2.3 - (i + 1) * 0.22
        lathe("t", [(a, i * 3.0), (b_, (i + 1) * 3.0)], red if i % 2 else white, parent=tw, segs=48)
    lathe("gal", [(0, 15), (1.9, 15), (1.9, 15.3), (0, 15.3)], rock, parent=tw)
    lathe("lamp", [(0, 15.3), (0.85, 15.3), (0.85, 17.0), (0, 17.0)], glow("lamp", "#ffdf9a", 60), parent=tw)
    lathe("roof", [(1.25, 17.0), (0, 18.4)], red, parent=tw)
    l = bpy.data.lights.new("p", "POINT")
    l.energy, l.color = 42000, (1, 0.8, 0.5)
    o = bpy.data.objects.new("p", l)
    o.location = (36.5, 102, 21)
    link(o)
    sun((-0.32, 1, 0.21), 0.9, "#cfdcff", 0.5)
    camera((0, -2, 3.4), (4, 60, 5.0), 36)
    return ("#1a3350", 0.0040, 0.85)


def first_rain():
    backdrop([(0.0, "#1c2745"), (0.12, "#2c3a66"), (0.45, "#4a6496"), (1.0, "#6f8fc0")], 0.62)
    g = random.Random(9)
    pal = [("#ffb04a", 7), ("#ff6a3c", 6), ("#ff3550", 6), ("#49c8ff", 5), ("#ffe0a8", 7), ("#5bffb0", 4)]
    ms = [glow("bk%d" % i, c, s) for i, (c, s) in enumerate(pal)]
    for i in range(130):
        y = g.uniform(14, 60)
        x, z = g.uniform(-0.75, 0.75) * y, (-0.10 + g.gauss(0, 0.085)) * y
        r = g.uniform(0.05, 0.12) * (1 + y / 60)
        cyl("bk", (x, y, z), (x, y + 0.02, z), r, ms[min(5, int(abs(g.gauss(0, 2.0))))], segs=20)
    water = mat("drop", "#ffffff", 0.0, trans=1.0, ior=1.33)
    bm0 = bmesh.new()
    bmesh.ops.create_uvsphere(bm0, u_segments=24, v_segments=16, radius=1.0)
    ball = bpy.data.meshes.new("ball")
    bm0.to_mesh(ball)
    bm0.free()
    ball.polygons.foreach_set("use_smooth", [True] * len(ball.polygons))
    ball.materials.append(water)
    pts = []
    for i in range(1500):
        big = g.random() < 0.11
        r = g.uniform(0.0075, 0.0165) if big else g.uniform(0.0014, 0.0052)
        x, z = g.uniform(-0.36, 0.36), g.uniform(-0.155, 0.155)
        if any((x - a) ** 2 + (z - b_) ** 2 < (r + c) ** 2 * 1.1 for a, b_, c in pts):
            continue
        pts.append((x, z, r))
        o = bpy.data.objects.new("drop", ball)
        o.location = (x, 0.62, z)
        o.scale = (r, r * 0.62, r * g.uniform(1.0, 1.3))
        link(o)
        if big and g.random() < 0.6:     # it has run down the glass
            zz, q = z + r, r * 0.42
            for k in range(g.randrange(6, 22)):
                zz += q * g.uniform(0.9, 1.6)
                o = bpy.data.objects.new("trail", ball)
                o.location = (x + g.uniform(-0.0008, 0.0008), 0.62, zz)
                s = q * g.uniform(0.35, 0.8)
                o.scale = (s, s * 0.4, s * g.uniform(1, 1.9))
                link(o)
    camera((0, 0, 0), (0, 1, 0), 36, 0.62, 1.0)
    scene.cycles.transmission_bounces = 6


FILMS = dict(nine_lanterns=nine_lanterns, wet_neon=wet_neon, second_moon=second_moon, salt_road=salt_road,
             harbour_light=harbour_light, first_rain=first_rain)


def develop(path, fog):
    """Haze by distance, then a film-like curve, then WebP-ready PNG."""
    import OpenEXR
    from PIL import Image
    with OpenEXR.File(path) as f:
        ch = {}
        for part in f.parts:
            ch.update(part.channels)
        key = next(k for k in ch if k.endswith("Combined") or k.endswith("Combined.RGBA") or k.endswith("RGBA") or k.endswith("RGB"))
        rgb = np.nan_to_num(ch[key].pixels[..., :3].astype(np.float32))
        zk = next((k for k in ch if "Depth" in k), None)
        z = ch[zk].pixels.astype(np.float32).reshape(rgb.shape[:2]) if zk else None
    if fog and z is not None:
        c, k, most = np.array(hexc(fog[0])[:3], np.float32), fog[1], fog[2]
        far = z > 4000
        a = np.clip((1 - np.exp(-k * np.where(far, 0, z))) , 0, most)[..., None]
        rgb = rgb * (1 - a) + c * a
    x = np.maximum(rgb, 0) * 0.82
    x = np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1)
    s = np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-6), 1 / 2.4) - 0.055)
    Image.fromarray((s * 255 + 0.5).astype(np.uint8)).save(path.replace(".exr", ".png"))


for name, film in FILMS.items():
    if WHAT and name not in WHAT:
        continue
    path = os.path.join(OUT, name + ".exr")
    if os.path.exists(path.replace(".exr", ".png")):
        continue
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    t = time.time()
    scene.render.image_settings.media_type = "IMAGE"
    cy = cycles()
    cy.samples = SPP
    fog = film()
    scene.render.resolution_x, scene.render.resolution_y = PX, int(PX / 2.37037)
    scene.view_layers[0].use_pass_z = True
    scene.render.image_settings.media_type = "MULTI_LAYER_IMAGE"
    scene.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    develop(path, fog)
    print("FILM", name, "%.1fs" % (time.time() - t), flush=True)
