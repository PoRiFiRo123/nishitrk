"""Nishit's room: one wall, one desk, the devices that run his code.
Every light is rendered on its own (linear EXR), so the website can mix them live.

usage: python3 room.py <job.json>
job = {"renders":[{"view":"master","light":"sky","px":1200,"spp":32,"out":"x.exr"}], "meta":"meta.json"}
World: X right, Y into the wall (wall at Y=0, camera at Y<0), Z up. Metres."""
import bpy, bmesh, json, math, os, pickle, random, sys, time
import numpy as np
from mathutils import Vector, Matrix, Euler

CAM = Vector((0.06, -2.9, 1.50))
D = -CAM.y
DESK = 0.74
random.seed(7)

# views are rectangles on the wall plane (Y=0): x0, x1, z0, z1
VIEWS = {
    "master": (-1.80, 1.80, 0.42, 2.34),
    "tall": (-0.54, 0.56, 0.28, 2.58),
    "frame": (-0.30, 0.36, 1.22, 1.88),
    "bulb": (-0.10, 1.02, 1.20, 2.32),
    "phone": (-0.53, -0.01, 0.50, 1.02),
    "monitor": (0.50, 1.50, 0.52, 1.52),
    "bike": (-1.32, -0.38, 0.46, 1.40),
    "pi": (0.50, 1.50, 1.20, 2.20),
}

scene = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

# ------------------------------------------------------------------ materials
_m = {}


def hexc(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1.0,)


def mat(name, color="#808080", rough=0.5, metal=0.0, coat=0.0, spec=0.5, trans=0.0, ior=1.45, build=None, sheen=0.0, sss=0.0):
    if name in _m:
        return _m[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = hexc(color) if isinstance(color, str) else color
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.06
    b.inputs["Specular IOR Level"].default_value = spec
    b.inputs["Transmission Weight"].default_value = trans
    b.inputs["IOR"].default_value = ior
    b.inputs["Sheen Weight"].default_value = sheen
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (0.004, 0.004, 0.004)
    if build:
        build(nt, b)
    _m[name] = m
    return m


def n(nt, t, **kw):
    x = nt.nodes.new(t)
    for k, v in kw.items():
        if k in x.inputs:
            x.inputs[k].default_value = v
        else:
            setattr(x, k, v)
    return x


def ramp(nt, stops):
    r = nt.nodes.new("ShaderNodeValToRGB")
    e = r.color_ramp.elements
    while len(e) < len(stops):
        e.new(0.5)
    for el, (p, c) in zip(e, stops):
        el.position = p
        el.color = hexc(c) if isinstance(c, str) else c
    return r


def wood(c1, c2, c3, rough=0.42, axis="X", scale=1.0):
    def f(nt, b):
        tc = n(nt, "ShaderNodeTexCoord")
        mp = n(nt, "ShaderNodeMapping")
        s = {"X": (1.1, 26, 26), "Y": (26, 1.1, 26), "Z": (26, 26, 1.1)}[axis]
        mp.inputs["Scale"].default_value = tuple(v * scale for v in s)
        nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
        n1 = n(nt, "ShaderNodeTexNoise", Scale=1.6, Detail=6.0, Roughness=0.62, Distortion=0.55)
        nt.links.new(mp.outputs["Vector"], n1.inputs["Vector"])
        mp2 = n(nt, "ShaderNodeMapping")
        mp2.inputs["Scale"].default_value = tuple(v * scale for v in {"X": (3, 210, 210), "Y": (210, 3, 210), "Z": (210, 210, 3)}[axis])
        nt.links.new(tc.outputs["Object"], mp2.inputs["Vector"])
        n2 = n(nt, "ShaderNodeTexNoise", Scale=1.0, Detail=4.0, Roughness=0.7)
        nt.links.new(mp2.outputs["Vector"], n2.inputs["Vector"])
        r = ramp(nt, [(0.30, c1), (0.52, c2), (0.72, c3)])
        nt.links.new(n1.outputs["Fac"], r.inputs["Fac"])
        pore = ramp(nt, [(0.34, (0.42, 0.42, 0.42, 1)), (0.47, (1, 1, 1, 1))])
        nt.links.new(n2.outputs["Fac"], pore.inputs["Fac"])
        mx = n(nt, "ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
        mx.inputs["Factor"].default_value = 0.55
        nt.links.new(r.outputs["Color"], mx.inputs["A"])
        nt.links.new(pore.outputs["Color"], mx.inputs["B"])
        nt.links.new(mx.outputs["Result"], b.inputs["Base Color"])
        bp = n(nt, "ShaderNodeBump", Strength=0.10, Distance=0.0006)
        nt.links.new(n2.outputs["Fac"], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
        b.inputs["Roughness"].default_value = rough
    return f


def layer_lines(pitch=0.0011, strength=0.25):
    """Fine horizontal lines, the way a 3D print catches the light."""
    def f(nt, b):
        tc = n(nt, "ShaderNodeNewGeometry")
        sp = n(nt, "ShaderNodeSeparateXYZ")
        nt.links.new(tc.outputs["Position"], sp.inputs["Vector"])
        ma = n(nt, "ShaderNodeMath", operation="MULTIPLY")
        ma.inputs[1].default_value = 2 * math.pi / pitch
        nt.links.new(sp.outputs["Z"], ma.inputs[0])
        sn = n(nt, "ShaderNodeMath", operation="SINE")
        nt.links.new(ma.outputs[0], sn.inputs[0])
        bp = n(nt, "ShaderNodeBump", Strength=strength, Distance=0.00025)
        nt.links.new(sn.outputs[0], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return f


def img(nt, path, scale, offset=(0, 0, 0), color=False, space="pos", axes="XZ"):
    """Image looked up by world position (metres): axes picks the plane."""
    im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = "sRGB" if color else "Non-Color"
    geo = n(nt, "ShaderNodeNewGeometry") if space == "pos" else n(nt, "ShaderNodeTexCoord")
    sp = n(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(geo.outputs["Position" if space == "pos" else "Object"], sp.inputs["Vector"])
    cb = n(nt, "ShaderNodeCombineXYZ")
    nt.links.new(sp.outputs[axes[0]], cb.inputs["X"])
    nt.links.new(sp.outputs[axes[1]], cb.inputs["Y"])
    mp = n(nt, "ShaderNodeMapping")
    mp.inputs["Location"].default_value = offset
    mp.inputs["Scale"].default_value = (1 / scale[0], 1 / scale[1], 1)
    nt.links.new(cb.outputs["Vector"], mp.inputs["Vector"])
    t = n(nt, "ShaderNodeTexImage")
    t.image = im
    t.interpolation = "Linear"
    nt.links.new(mp.outputs["Vector"], t.inputs["Vector"])
    return t


R = os.path.dirname(os.path.abspath(__file__)) + "/"


def teak(axes="XY", rough=0.4, off=(0, 0, 0), sc=(3.6, 0.66), mul=1.0):
    def f(nt, b):
        t = img(nt, R + "teak.jpg", sc, off, True, axes=axes)
        if mul != 1.0:
            mx = n(nt, "ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
            mx.inputs["Factor"].default_value = 1.0
            mx.inputs["B"].default_value = (mul, mul, mul, 1)
            nt.links.new(t.outputs["Color"], mx.inputs["A"])
            nt.links.new(mx.outputs["Result"], b.inputs["Base Color"])
        else:
            nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
        hh = img(nt, R + "teak_h.png", sc, off, False, axes=axes)
        bp = n(nt, "ShaderNodeBump", Strength=0.35, Distance=0.0005)
        nt.links.new(hh.outputs["Color"], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
        b.inputs["Roughness"].default_value = rough
    return f


PAL = {"dado": "#2f7f86", "stripe": "#f0b323", "wall": "#eeeae2", "helmet": "#f4f2ec", "accent": "#f0b323"}


def wall_mat():
    def f(nt, b):
        geo = n(nt, "ShaderNodeNewGeometry")
        sp = n(nt, "ShaderNodeSeparateXYZ")
        nt.links.new(geo.outputs["Position"], sp.inputs["Vector"])
        un = img(nt, R + "wall_u.png", (5.1, 2.78), (0.47, 0, 0))
        uc = n(nt, "ShaderNodeSeparateColor")
        nt.links.new(un.outputs["Color"], uc.inputs["Color"])
        # hand-painted edge: a hair of wobble
        sc = n(nt, "ShaderNodeMath", operation="MULTIPLY_ADD")
        sc.inputs[1].default_value = 0.0045
        nt.links.new(uc.outputs["Green"], sc.inputs[0])
        nt.links.new(sp.outputs["Z"], sc.inputs[2])
        lt = n(nt, "ShaderNodeMath", operation="LESS_THAN")
        lt.inputs[1].default_value = 1.176
        nt.links.new(sc.outputs[0], lt.inputs[0])
        lt2 = n(nt, "ShaderNodeMath", operation="LESS_THAN")
        lt2.inputs[1].default_value = 1.152
        nt.links.new(sc.outputs[0], lt2.inputs[0])
        m1 = n(nt, "ShaderNodeMix", data_type="RGBA")
        m1.inputs["A"].default_value = hexc(PAL["wall"])
        m1.inputs["B"].default_value = hexc(PAL["stripe"])
        nt.links.new(lt.outputs[0], m1.inputs["Factor"])
        m2 = n(nt, "ShaderNodeMix", data_type="RGBA")
        m2.inputs["B"].default_value = hexc(PAL["dado"])
        nt.links.new(m1.outputs["Result"], m2.inputs["A"])
        nt.links.new(lt2.outputs[0], m2.inputs["Factor"])
        ur = ramp(nt, [(0.15, (0.90, 0.90, 0.90, 1)), (0.85, (1, 1, 1, 1))])
        nt.links.new(uc.outputs["Red"], ur.inputs["Fac"])
        mm = n(nt, "ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
        mm.inputs["Factor"].default_value = 1.0
        nt.links.new(m2.outputs["Result"], mm.inputs["A"])
        nt.links.new(ur.outputs["Color"], mm.inputs["B"])
        nt.links.new(mm.outputs["Result"], b.inputs["Base Color"])
        rg = n(nt, "ShaderNodeMix", data_type="FLOAT")
        rg.inputs["A"].default_value = 0.85
        rg.inputs["B"].default_value = 0.27
        nt.links.new(lt.outputs[0], rg.inputs["Factor"])
        nt.links.new(rg.outputs["Result"], b.inputs["Roughness"])
        ht = img(nt, R + "wall_h.png", (1.2, 1.2))
        bp = n(nt, "ShaderNodeBump", Strength=0.30, Distance=0.0045)
        nt.links.new(ht.outputs["Color"], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return mat("wall", PAL["wall"], 0.85, build=f, spec=0.4)


# ------------------------------------------------------------------ geometry helpers
def link(o):
    scene.collection.objects.link(o)
    return o


def obj(name, me, m=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth=None, wn=False, parent=None):
    o = bpy.data.objects.new(name, me)
    if m:
        me.materials.clear()
        me.materials.append(m)
    o.location, o.rotation_euler = loc, rot
    if smooth is not None:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(smooth))
    if wn:
        w = o.modifiers.new("wn", "WEIGHTED_NORMAL")
        w.keep_sharp = True
        w.weight = 90
    link(o)
    if parent:
        o.parent = parent
    return o


def rbox(name, size, loc=(0, 0, 0), r=0.003, m=None, seg=3, rot=(0, 0, 0), parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if r > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(r, min(size) * 0.49), segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return obj(name, me, m, loc, rot, smooth=40, wn=True, parent=parent)


def slab(name, w, h, t, cr, edge, m, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, cs=10, es=3):
    """Rounded rectangle in XZ, thickness along Y (front face at -t/2)."""
    bm = bmesh.new()
    pts = []
    for cx, cz, a0 in ((w / 2 - cr, h / 2 - cr, 0), (-w / 2 + cr, h / 2 - cr, 90), (-w / 2 + cr, -h / 2 + cr, 180), (w / 2 - cr, -h / 2 + cr, 270)):
        for i in range(cs + 1):
            a = math.radians(a0 + 90 * i / cs)
            pts.append((cx + cr * math.cos(a), cz + cr * math.sin(a)))
    vs = [bm.verts.new((x, -t / 2, z)) for x, z in pts]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, t, 0), verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if edge > 0:
        es_ = [e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-6]
        bmesh.ops.bevel(bm, geom=es_, offset=edge, segments=es, profile=0.5, affect="EDGES", clamp_overlap=True)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return obj(name, me, m, loc, rot, smooth=35, wn=True, parent=parent)


def lathe(name, prof, m, loc=(0, 0, 0), rot=(0, 0, 0), segs=72, smooth=32, parent=None):
    vs, fs = [], []
    k = len(prof)
    for i in range(segs):
        a = 2 * math.pi * i / segs
        for r, z in prof:
            vs.append((r * math.cos(a), r * math.sin(a), z))
    for i in range(segs):
        j = (i + 1) % segs
        for q in range(k - 1):
            fs.append((i * k + q, j * k + q, j * k + q + 1, i * k + q + 1))
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return obj(name, me, m, loc, rot, smooth=smooth, parent=parent)


def tube(name, pts, r, m, parent=None, res=6, cyclic=False):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = res
    cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for p, c in zip(sp.bezier_points, pts):
        p.co = c
        p.handle_left_type = p.handle_right_type = "AUTO"
    sp.use_cyclic_u = cyclic
    cu.resolution_u = 14
    o = bpy.data.objects.new(name, cu)
    cu.materials.append(m)
    link(o)
    if parent:
        o.parent = parent
    return o


def cyl(name, p0, p1, r, m, parent=None, segs=40, edge=0.0):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    L = d.length
    prof = [(0, 0), (r - edge, 0), (r, edge), (r, L - edge), (r - edge, L), (0, L)] if edge else [(0, 0), (r, 0), (r, L), (0, L)]
    o = lathe(name, prof, m, segs=segs, parent=parent)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
    o.location = p0
    return o


def empty(loc, rot=(0, 0, 0)):
    e = bpy.data.objects.new("e", None)
    e.location, e.rotation_euler = loc, rot
    link(e)
    return e


SCREENS = {}


def screen(key, corners_local, parent=None, radius=0.0):
    """corners: TL, TR, BR, BL in local space"""
    SCREENS[key] = (corners_local, parent, radius)


# ------------------------------------------------------------------ common materials
M_black = mat("blackplastic", "#17181a", 0.42, spec=0.45)
M_rubber = mat("rubber", "#141414", 0.78, spec=0.3)
M_glass = mat("screenglass", "#050607", 0.07, spec=0.5, coat=0.0)
M_white = mat("whiteplastic", "#ecebe6", 0.32, spec=0.5)
M_steel = mat("steel", "#d9d9d6", 0.16, metal=1.0)
M_dsteel = mat("darksteel", "#55585c", 0.34, metal=1.0)
M_chrome = mat("chrome", "#e8e8e8", 0.07, metal=1.0)
M_teak = mat("teak", "#9a6236", 0.4, coat=0.25, build=teak("XY", 0.40, (0.5, 0, 0)))
M_teakf = mat("teakf", "#9a6236", 0.4, coat=0.2, build=teak("XZ", 0.42, (0.13, 0.2, 0)))
M_shelf = mat("shelfwood", "#9a6236", 0.45, coat=0.1, build=teak("XY", 0.45, (0.3, 0.45, 0), (2.2, 0.4), 0.95))
M_frame = mat("print", "#1d1e21", 0.52, spec=0.4, build=layer_lines())
M_brass = mat("brass", "#c99b48", 0.24, metal=1.0)

# ------------------------------------------------------------------ the room itself


def room():
    def quad(name, vs, m):
        me = bpy.data.meshes.new(name)
        me.from_pydata(vs, [], [(0, 1, 2, 3)])
        return obj(name, me, m)
    H = 2.78
    white = mat("paint", "#e9e5dc", 0.9)
    quad("back", [(-2.4, 0, 0), (2.7, 0, 0), (2.7, 0, H), (-2.4, 0, H)], wall_mat())
    quad("floor", [(-2.4, -5.2, 0), (2.7, -5.2, 0), (2.7, 0, 0), (-2.4, 0, 0)], mat("floor", "#8b857c", 0.5))
    quad("ceil", [(-2.4, 0, H), (2.7, 0, H), (2.7, -5.2, H), (-2.4, -5.2, H)], white)
    quad("right", [(2.7, 0, 0), (2.7, -5.2, 0), (2.7, -5.2, H), (2.7, 0, H)], white)
    quad("rear", [(2.7, -5.2, 0), (-2.4, -5.2, 0), (-2.4, -5.2, H), (2.7, -5.2, H)], white)
    # left wall with a window
    y0, y1, z0, z1 = -2.75, -1.10, 0.95, 2.36
    for i, vs in enumerate([
        [(-2.4, -5.2, 0), (-2.4, 0, 0), (-2.4, 0, z0), (-2.4, -5.2, z0)],
        [(-2.4, -5.2, z1), (-2.4, 0, z1), (-2.4, 0, H), (-2.4, -5.2, H)],
        [(-2.4, -5.2, z0), (-2.4, y0, z0), (-2.4, y0, z1), (-2.4, -5.2, z1)],
        [(-2.4, y1, z0), (-2.4, 0, z0), (-2.4, 0, z1), (-2.4, y1, z1)]]):
        quad("left%d" % i, vs, white)
    # the window grill: what throws the pattern on the wall
    g = mat("grill", "#f2efe8", 0.6)
    X = -2.43
    b = 0.0085
    W, Ht = y1 - y0, z1 - z0
    nb = 9
    band = (z0 + Ht * 0.56, z0 + Ht * 0.80)
    for i in range(nb + 1):
        y = y0 + W * i / nb
        for a, c in ((z0, band[0]), (band[1], z1)):
            cyl("bar", (X, y, a), (X, y, c), b, g, segs=10)
    for z in (z0, band[0], band[1], z1):
        cyl("hbar", (X, y0, z), (X, y1, z), b * 1.15, g, segs=10)
    # a band of circles and diamonds between the bars
    pitch = W / nb * 1.5
    k = int(round(W / pitch))
    zc, rr = (band[0] + band[1]) / 2, (band[1] - band[0]) / 2
    for i in range(k):
        yc = y0 + W * (i + 0.5) / k
        pts = [(X, yc + rr * math.cos(t), zc + rr * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 9)[:-1]]
        tube("ring", pts, b * 0.85, g, res=2, cyclic=True)
        for s in (1,):
            q = rr * 0.5
            cs = [(yc, zc + q), (yc + q, zc), (yc, zc - q), (yc - q, zc)]
            for (ya, za), (yb, zb) in zip(cs, cs[1:] + cs[:1]):
                cyl("dia", (X, ya, za), (X, yb, zb), b * 0.7, g, segs=8)
    # window frame
    for y in (y0 - 0.02, (y0 + y1) / 2, y1 + 0.02):
        rbox("wf", (0.05, 0.045, Ht + 0.08), (-2.39, y, (z0 + z1) / 2), 0.004, g)
    for z in (z0 - 0.02, z1 + 0.02):
        rbox("wf", (0.05, W + 0.08, 0.045), (-2.39, (y0 + y1) / 2, z), 0.004, g)
    return (y0, y1, z0, z1)


WIN = room()

# ------------------------------------------------------------------ desk and shelf
rbox("desk", (5.0, 0.64, 0.036), (0.1, -0.32, DESK - 0.018), 0.0045, M_teak, seg=4)
rbox("deskapron", (4.9, 0.02, 0.07), (0.1, -0.56, DESK - 0.072), 0.002, M_teakf)
for x in (-1.62, 1.72):
    rbox("leg", (0.05, 0.05, DESK - 0.1), (x, -0.55, (DESK - 0.1) / 2), 0.004, mat("legs", "#1b1c1e", 0.5))

SH_Z, SH_X0, SH_X1 = 1.560, 0.640, 1.540
rbox("shelf", (SH_X1 - SH_X0, 0.20, 0.024), ((SH_X0 + SH_X1) / 2, -0.10, SH_Z - 0.012), 0.003, M_shelf)
for x in (SH_X0 + 0.13, SH_X1 - 0.13):
    rbox("br1", (0.018, 0.15, 0.005), (x, -0.078, SH_Z - 0.0268), 0.001, M_black)
    rbox("br2", (0.018, 0.005, 0.12), (x, -0.0035, SH_Z - 0.085), 0.001, M_black)

# ------------------------------------------------------------------ Frame: the real enclosure STLs
S = 1.74 / 1000
SD = 1.12 / 1000
FX, FZ = 0.030, 1.545


def stl(path, name, m, zoff):
    bpy.ops.wm.stl_import(filepath=path)
    o = bpy.context.selected_objects[0]
    o.name = name
    me = o.data
    # scad: x to the viewer's left, y up, z towards the wall; screen face at z=0, case depth 57.4
    T = Matrix(((-S, 0, 0, FX), (0, 0, SD, -57.4 * SD + zoff * SD), (0, S, 0, FZ), (0, 0, 0, 1)))
    me.transform(T)
    o.matrix_world = Matrix.Identity(4)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    me.materials.append(m)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(28))
    return o


# the printed case of the wall display, from the frame-dashboard repo
ENC = os.path.join(os.environ.get("FRAME_DASHBOARD", os.path.expanduser("~/frame-dashboard")), "hardware/enclosure/stl/wall/")
stl(ENC + "bezel.stl", "bezel", M_frame, 0)
stl(ENC + "shell.stl", "shell", M_frame, 12.0)
fy = -57.4 * SD + 0.0022
gw, gh = 164.9 * S, 106.96 * S
rbox("lcd", (gw, 0.006, gh), (FX, fy + 0.004, FZ), 0.0008, M_glass)
aw, ah = 154.2 * S, 90.35 * S
fy2 = fy + 0.0008
screen("frame", [(FX - aw / 2, fy2, FZ + ah / 2), (FX + aw / 2, fy2, FZ + ah / 2), (FX + aw / 2, fy2, FZ - ah / 2), (FX - aw / 2, fy2, FZ - ah / 2)])
# power lead in a slim white channel
lead = FX + 0.150
rbox("channel", (0.011, 0.008, FZ - 65.4 * S - 0.5), (lead, -0.004, (FZ - 65.4 * S + 0.5) / 2), 0.0015, M_white)

# ------------------------------------------------------------------ bulb on a cord
BX, BY, BZ = 0.335, -0.40, 1.965     # centre of the glass
cloth = mat("cord", "#1a1a1a", 0.9)
tube("cordm", [(BX, BY, 2.78), (BX, BY, 2.4), (BX, BY, BZ + 0.142)], 0.0032, cloth)
lathe("holder", [(0.0, 0.152), (0.008, 0.152), (0.0095, 0.148), (0.0105, 0.138), (0.0165, 0.134), (0.0175, 0.130), (0.0175, 0.098), (0.0195, 0.096), (0.0195, 0.088), (0.0175, 0.086), (0.0172, 0.066), (0.0, 0.066)], M_brass, (BX, BY, BZ))
lathe("bulbbase", [(0.0, 0.069), (0.0125, 0.069), (0.0132, 0.061), (0.0150, 0.052), (0.0200, 0.036), (0.0252, 0.020), (0.0280, 0.008), (0.0284, 0.0012), (0.0272, 0.0)], mat("bulbplastic", "#dedcd6", 0.5), (BX, BY, BZ))
dome = [(0.0272, -0.0004), (0.0283, -0.0016)] + [(0.0312 * math.cos(a), -0.0135 - 0.0345 * math.sin(a)) for a in np.linspace(-0.36, math.pi / 2, 26)]
dome[-1] = (0.0, dome[-1][1])


def bulb_shader(nt, b):
    pass


M_bulb = mat("bulbglass", "#f6f4ee", 0.28, spec=0.5, sss=0.0)
BULB = lathe("bulbglass", dome, M_bulb, (BX, BY, BZ))

# ------------------------------------------------------------------ switchboard, the kind in every Indian home
SX, SZ = -0.335, 1.318
slab("plate", 0.152, 0.092, 0.010, 0.009, 0.0025, M_white, (SX, -0.005, SZ))
slab("plate2", 0.136, 0.076, 0.004, 0.004, 0.001, mat("switch", "#f4f3ef", 0.26), (SX, -0.0112, SZ))
for i in range(4):
    x = SX - 0.051 + i * 0.034
    on = i == 1
    rbox("rocker", (0.0295, 0.008, 0.058), (x, -0.0150, SZ), 0.0022, _m["switch"], rot=(math.radians(5.5 if on else -5.5), 0, 0))
    rbox("dot", (0.004, 0.0006, 0.0012), (x, -0.0192, SZ + 0.020), 0, mat("red", "#c8341f", 0.4), rot=(math.radians(5.5 if on else -5.5), 0, 0))

# ------------------------------------------------------------------ phones


def phone(key, w, h, t, cr, loc, rot, body, inset, scr_r, land=False):
    e = empty(loc, rot)
    slab(key + "body", w, h, t, cr, 0.0022, body, parent=e, cs=14, es=4)
    slab(key + "glass", w - 0.0022, h - 0.0022, 0.0012, cr - 0.0011, 0.0003, M_glass, (0, -t / 2 - 0.0001, 0), parent=e, cs=14, es=1)
    iw, ih = w - 2 * inset, h - 2 * inset
    y = -t / 2 - 0.00085
    c = [(-iw / 2, y, ih / 2), (iw / 2, y, ih / 2), (iw / 2, y, -ih / 2), (-iw / 2, y, -ih / 2)]
    if land:       # content is landscape while the phone lies on its side
        c = [c[3], c[0], c[1], c[2]]
    screen(key, c, e, scr_r / iw)
    return e


M_ti = mat("iphonebody", "#d9702b", 0.30, metal=0.9)      # 17 Pro, cosmic orange
PX, PY = -0.235, -0.335
tilt = math.radians(13)
PS = 1.26
ph = phone("phone", 0.0719 * PS, 0.150 * PS, 0.0098, 0.0130 * PS, (PX, PY, DESK + 0.0125 + 0.075 * PS * math.cos(tilt)), (-tilt, 0, math.radians(3)), M_ti, 0.0031 * PS, 0.0098 * PS)
st = empty((PX, PY, DESK), (0, 0, math.radians(3)))
alu = mat("alu", "#b9bbbd", 0.32, metal=1.0)
rbox("stbase", (0.066, 0.085, 0.006), (0, 0.030, 0.003), 0.0025, alu, parent=st)
rbox("stlip", (0.05, 0.006, 0.013), (0, -0.0245, 0.0085), 0.002, alu, parent=st)
rbox("sttray", (0.05, 0.026, 0.005), (0, -0.012, 0.0085), 0.002, alu, parent=st)
rbox("stback", (0.05, 0.005, 0.11), (0, 0.028, 0.060), 0.002, alu, rot=(-tilt, 0, 0), parent=st)

# ------------------------------------------------------------------ bike bench: handlebar, switch pod, phone in a claw mount
HX, HY = -0.60, -0.36
hb = empty((HX, HY, DESK + 0.058), (0, 0, math.radians(7)))
cyl("bar", (-0.215, 0, 0), (0.175, 0, 0), 0.011, mat("barblack", "#202225", 0.36, metal=0.7), parent=hb, edge=0.001)
gp = [(0, 0)]
L = 0.118
for i in range(0, 25):
    z = L * i / 24
    gp += [(0.0168 if i % 2 else 0.0158, z), (0.0168 if i % 2 else 0.0158, z + L / 24 * 0.8)]
gp += [(0.0185, L + 0.002), (0.0185, L + 0.006), (0.011, L + 0.006)]
gr = lathe("grip", gp, M_rubber, (-0.222, 0, 0), (0, math.radians(90), 0), segs=48, parent=hb)
lathe("barend", [(0, -0.018), (0.010, -0.018), (0.0135, -0.014), (0.0135, -0.002), (0.011, 0)], M_dsteel, (-0.222, 0, 0), (0, math.radians(90), 0), parent=hb)
pod = rbox("pod", (0.046, 0.040, 0.050), (-0.070, -0.002, 0.004), 0.009, mat("pod", "#1c1d1f", 0.48), seg=5, parent=hb)
rbox("podb1", (0.020, 0.006, 0.010), (-0.070, -0.0225, 0.016), 0.0025, mat("btn", "#2b2d30", 0.4), parent=hb)
lathe("podjoy", [(0, 0.008), (0.0055, 0.008), (0.0075, 0.006), (0.0075, 0)], mat("btn2", PAL["accent"], 0.45), (-0.070, -0.0215, 0.001), (math.radians(90), 0, 0), segs=32, parent=hb)
rbox("podb2", (0.022, 0.006, 0.008), (-0.070, -0.0225, -0.013), 0.0025, mat("btn3", "#c9402a", 0.42), parent=hb)
for x in (-0.16, 0.13):
    rbox("vblock", (0.022, 0.062, 0.050), (x, 0.0, -0.033), 0.003, M_shelf, parent=hb)
# claw mount
rbox("clamp", (0.026, 0.034, 0.034), (0.065, 0, 0), 0.006, M_black, parent=hb)
cyl("stalk", (0.065, 0.004, 0.010), (0.065, 0.022, 0.066), 0.0065, M_black, parent=hb, edge=0.001)
mp = phone("bike", 0.0755, 0.1630, 0.0086, 0.0095, (HX + 0.0645, HY - 0.012, DESK + 0.058 + 0.083), (math.radians(-12), math.radians(90), math.radians(7)), mat("android", "#23262b", 0.35, metal=0.6), 0.0029, 0.0070, land=True)
for sx in (-1, 1):
    for sz in (-1, 1):
        a = Vector((0, 0.011, 0))
        p = Vector((sx * 0.041, 0.010, sz * 0.050))
        cyl("arm", a, p, 0.0032, M_dsteel, parent=mp, segs=16)
        cyl("nub", p + Vector((0, 0.004, 0)), p + Vector((0, -0.0185, 0)), 0.0062, M_rubber, parent=mp, segs=24, edge=0.0015)
lathe("hub", [(0, 0), (0.014, 0), (0.014, 0.009), (0, 0.009)], M_black, (0, 0.0055, 0), (math.radians(-90), 0, 0), parent=mp)
# its cable
tube("bcable", [(HX + 0.146, HY - 0.004, DESK + 0.150), (HX + 0.185, HY + 0.02, DESK + 0.12), (HX + 0.20, HY + 0.10, DESK + 0.01), (HX + 0.26, HY + 0.22, DESK + 0.003), (HX + 0.36, HY + 0.33, DESK + 0.003)], 0.0019, M_rubber)

# ------------------------------------------------------------------ helmet
hm = pickle.load(open(R + "helmet.pkl", "rb"))


def helmet_paint(nt, b):
    tc = n(nt, "ShaderNodeTexCoord")
    sp = n(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sp.inputs["Vector"])

    def band(lo, hi, soft=0.0006):
        a = n(nt, "ShaderNodeMapRange", clamp=True)
        a.inputs["From Min"].default_value, a.inputs["From Max"].default_value = lo - soft, lo + soft
        c = n(nt, "ShaderNodeMapRange", clamp=True)
        c.inputs["From Min"].default_value, c.inputs["From Max"].default_value = hi + soft, hi - soft
        mu = n(nt, "ShaderNodeMath", operation="MULTIPLY")
        nt.links.new(a.outputs["Result"], mu.inputs[0])
        nt.links.new(c.outputs["Result"], mu.inputs[1])
        return a, c, mu
    col = None
    base = hexc(PAL["helmet"])
    prev = None
    for lo, hi, cc in ((-0.0155, 0.0155, PAL["dado"]), (-0.0255, -0.0195, PAL["accent"]), (0.0195, 0.0255, PAL["accent"])):
        a, c, mu = band(lo, hi)
        nt.links.new(sp.outputs["Y"], a.inputs["Value"])
        nt.links.new(sp.outputs["Y"], c.inputs["Value"])
        mx = n(nt, "ShaderNodeMix", data_type="RGBA")
        mx.inputs["B"].default_value = hexc(cc)
        if prev is None:
            mx.inputs["A"].default_value = base
        else:
            nt.links.new(prev.outputs["Result"], mx.inputs["A"])
        nt.links.new(mu.outputs[0], mx.inputs["Factor"])
        prev = mx
    nt.links.new(prev.outputs["Result"], b.inputs["Base Color"])


he = empty((-0.955, -0.262, DESK + 0.121), (0, 0, math.radians(-64)))
for part, mm in (("shell", mat("helmet", PAL["helmet"], 0.24, coat=1.0, build=helmet_paint)), ("visor", mat("visor", "#0a0b0d", 0.045, spec=0.6, coat=0.6)), ("rim", M_rubber), ("liner", mat("liner", "#1d1d1f", 0.95, sheen=0.4))):
    v, f = hm[part]
    me = bpy.data.meshes.new("h" + part)
    me.from_pydata(v.tolist(), [], f.tolist())
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    obj("h" + part, me, mm, smooth=75, parent=he)

# ------------------------------------------------------------------ ultrawide monitor
MX, MY, MZ = 0.915, -0.285, 1.018
mw, mh = 0.700, 0.306
mo = empty((MX, MY, MZ), (math.radians(-2), 0, math.radians(-4)))
slab("mbody", mw, mh, 0.018, 0.006, 0.0025, M_black, parent=mo)
slab("mglass", mw - 0.004, mh - 0.006, 0.0012, 0.0045, 0.0003, M_glass, (0, -0.0094, 0.001), parent=mo)
sw, sh = mw - 0.017, (mw - 0.017) * 1080 / 2560
screen("monitor", [(-sw / 2, -0.0102, sh / 2 + 0.003), (sw / 2, -0.0102, sh / 2 + 0.003), (sw / 2, -0.0102, -sh / 2 + 0.003), (-sw / 2, -0.0102, -sh / 2 + 0.003)], mo, 0.004)
rbox("mback", (0.30, 0.035, 0.16), (0, 0.022, -0.01), 0.012, M_black, parent=mo)
ms = empty((MX, MY, DESK), (0, 0, math.radians(-4)))
rbox("mneck", (0.050, 0.020, 0.200), (0, 0.042, 0.105), 0.006, M_black, parent=ms)
rbox("mfoot", (0.250, 0.165, 0.010), (0, 0.005, 0.005), 0.004, M_black, parent=ms, seg=4)

# ------------------------------------------------------------------ keyboard and mouse
kb = empty((MX - 0.02, -0.500, DESK), (0, 0, math.radians(-3)))
rbox("kbase", (0.318, 0.118, 0.016), (0, 0, 0.0090), 0.005, mat("kbase", "#e7e3d8", 0.45), rot=(math.radians(3), 0, 0), parent=kb, seg=4)
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
for v in bm.verts:
    top = v.co.z > 0
    v.co.x *= 0.0135 if top else 0.0178
    v.co.y *= 0.0130 if top else 0.0178
    v.co.y += 0.0010 if top else 0
    v.co.z *= 0.0085
bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.0017, segments=3, profile=0.5, affect="EDGES", clamp_overlap=True)
cap = bpy.data.meshes.new("cap")
bm.to_mesh(cap)
bm.free()
cap.polygons.foreach_set("use_smooth", [True] * len(cap.polygons))
K1, K2, K3 = mat("key1", "#f3f0e8", 0.5), mat("key2", PAL["dado"], 0.5), mat("key3", PAL["accent"], 0.5)
rows = [[1] * 13 + [2], [1.5] + [1] * 12 + [1.5], [1.75] + [1] * 11 + [2.25], [2.25] + [1] * 10 + [1.75, 1], [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25]]
u = 0.0201
for ri, row in enumerate(rows):
    x = -15 * u / 2
    for ci, w in enumerate(row):
        me = cap.copy()
        me.materials.clear()
        is_mod = w != 1 and w != 6.25 or (ri == 4 and w != 6.25) or (ri == 3 and ci == len(row) - 1)
        me.materials.append(K3 if (ri == 0 and ci == 0) or (ri == 2 and ci == len(row) - 1) else K2 if is_mod else K1)
        o = bpy.data.objects.new("key", me)
        o.scale = (w * u / 0.0201 + (w - 1) * 0.12, 1, 1)
        o.location = (x + w * u / 2, 0.0405 - ri * u, 0.0205 + (2 - ri) * 0.00105)
        o.rotation_euler = (math.radians(3 + (2 - ri) * 2.2), 0, 0)
        link(o)
        o.parent = kb
        x += w * u


def mouse():
    vs, fs = [], []
    N, Mm = 40, 24
    for i in range(N):
        t = 2 * math.pi * i / N
        for j in range(Mm + 1):
            s = j / Mm
            r = math.sin(s * math.pi / 2)
            x = 0.031 * r * math.copysign(abs(math.cos(t)) ** 0.82, math.cos(t))
            y = 0.054 * r * math.copysign(abs(math.sin(t)) ** 0.9, math.sin(t))
            z = 0.036 * (1 - r ** 3.2) ** 0.75 * (1 - 0.22 * (y / 0.054))
            vs.append((x, y, z))
    for i in range(N):
        k = (i + 1) % N
        for j in range(Mm):
            fs.append((i * (Mm + 1) + j, i * (Mm + 1) + j + 1, k * (Mm + 1) + j + 1, k * (Mm + 1) + j))
    me = bpy.data.meshes.new("mouse")
    me.from_pydata(vs, [], fs)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    obj("mouse", me, mat("mouse", "#26282b", 0.45), (MX + 0.245, -0.495, DESK + 0.0005), (0, 0, math.radians(-8)), smooth=60)
    rbox("wheel", (0.006, 0.018, 0.012), (MX + 0.2415, -0.5205, DESK + 0.0335), 0.0028, M_rubber, rot=(0, 0, math.radians(-8)))


mouse()

# ------------------------------------------------------------------ filter coffee: tumbler and davara
CX, CY = 0.235, -0.385
lathe("davara", [(0.0, 0.002), (0.030, 0.002), (0.0345, 0.004), (0.0385, 0.012), (0.0415, 0.026), (0.0432, 0.033), (0.0500, 0.0355), (0.0512, 0.0350), (0.0510, 0.0340), (0.0440, 0.0320), (0.0425, 0.0255), (0.0395, 0.0115), (0.0350, 0.0030), (0.0305, 0.0008), (0.0, 0.0008)], M_steel, (CX, CY, DESK), segs=96)
lathe("tumbler", [(0.0, 0.004), (0.0235, 0.004), (0.0255, 0.006), (0.0268, 0.016), (0.0318, 0.078), (0.0325, 0.083), (0.0365, 0.0865), (0.0372, 0.0858), (0.0368, 0.0848), (0.0332, 0.0820), (0.0325, 0.0775), (0.0277, 0.0165), (0.0262, 0.0052), (0.0238, 0.0030), (0.0, 0.0030)], M_steel, (CX, CY, DESK), segs=96)
lathe("coffee", [(0.0, 0.0742), (0.026, 0.0742), (0.0316, 0.0748)], mat("coffee", "#a5713f", 0.45), (CX, CY, DESK), segs=64)

# ------------------------------------------------------------------ shelf: books, the second Pi, money plant
books = [(0.030, 0.205, "#e9e4d8"), (0.022, 0.190, "#24484d"), (0.036, 0.215, "#c9402a"), (0.018, 0.180, "#f0b323"), (0.028, 0.200, "#1f2226"), (0.024, 0.196, "#d8d2c4"), (0.033, 0.210, "#2f7f86")]
x = SH_X0 + 0.40
for i, (w, h, c) in enumerate(books):
    rbox("book", (w - 0.0015, 0.135, h), (x + w / 2, -0.095, SH_Z + h / 2), 0.0022, mat("bk%d" % i, c, 0.62))
    if i in (1, 4, 6):
        rbox("bkband", (w - 0.0008, 0.001, 0.010), (x + w / 2, -0.1628, SH_Z + h * 0.80), 0, mat("bkb%d" % i, "#e8dcc0", 0.5))
    x += w
lean = rbox("booklean", (0.024, 0.135, 0.195), (x + 0.034, -0.095, SH_Z + 0.0975), 0.0022, mat("bkl", "#8a9a5b", 0.6), rot=(0, math.radians(-11), 0))

# Raspberry Pi standing in a printed slot
pi = empty((SH_X0 + 0.285, -0.115, SH_Z + 0.040), (math.radians(-8), 0, math.radians(10)))
pcb = mat("pcb", "#1c7a3f", 0.42, coat=0.3)
rbox("pcb", (0.085, 0.0016, 0.056), (0, 0, 0), 0.0006, pcb, parent=pi)
silver = mat("port", "#c9cbcc", 0.28, metal=1.0)
for z, h, w in ((0.0175, 0.0135, 0.021), (-0.0005, 0.0150, 0.0175), (-0.0190, 0.0150, 0.0175)):
    rbox("usb", (w, 0.016, h), (0.0355, -0.0088, z), 0.0006, silver, parent=pi)
    rbox("usbh", (0.0008, 0.012, h * 0.74), (0.0355 + w / 2, -0.0088, z), 0, M_rubber, parent=pi)
chip = mat("chip", "#141517", 0.4)
rbox("soc", (0.015, 0.0026, 0.015), (-0.0135, -0.002, 0.001), 0.0005, silver, parent=pi)
rbox("ram", (0.010, 0.0016, 0.013), (0.0045, -0.0016, 0.001), 0.0004, chip, parent=pi)
rbox("pmic", (0.007, 0.0014, 0.007), (-0.0335, -0.0015, -0.013), 0.0003, chip, parent=pi)
rbox("gpio", (0.051, 0.0026, 0.0051), (-0.010, -0.002, 0.0243), 0, chip, parent=pi)
gold = mat("gold", "#d8ab4e", 0.3, metal=1.0)
for i in range(20):
    for j in range(2):
        rbox("pin", (0.0006, 0.0085, 0.0006), (-0.0342 + i * 0.00254, -0.006, 0.0230 + j * 0.00254), 0, gold, parent=pi)
for i, xx in enumerate((-0.0320, -0.0175, -0.0030)):
    rbox("hd", (0.0085, 0.0034, 0.006), (xx, -0.0022, -0.0255), 0.0006, silver if i else M_black, parent=pi)
rbox("pislot", (0.060, 0.050, 0.012), (SH_X0 + 0.285, -0.112, SH_Z + 0.006), 0.003, mat("print2", PAL["accent"], 0.5, build=layer_lines()), rot=(0, 0, math.radians(10)))
LED = rbox("led", (0.0022, 0.0016, 0.0016), (-0.0395, -0.0016, 0.0105), 0.0003, mat("ledm", "#2bd55b", 0.3), parent=pi)

# money plant


def leaf_mesh(name, s):
    vs, fs = [], []
    N, Mm = 12, 6
    for i in range(N + 1):
        t = i / N
        w = (math.sin(math.pi * min(1, t * 1.02) ** 0.62) ** 0.82) * 0.43 * (1 - 0.22 * t)
        if t < 0.10:
            w *= 0.75 + 2.5 * t
        for j in range(-Mm, Mm + 1):
            q = j / Mm
            x = q * w
            y = t - 0.10 * (abs(q) ** 1.6) * (1 - t) ** 2.2 * 1.6
            z = 0.16 * abs(q) ** 1.25 * w * 1.6 - 0.34 * t * t + 0.018 * math.sin(t * 13 + q * 3)
            vs.append((x * s, y * s, z * s))
    k = 2 * Mm + 1
    for i in range(N):
        for j in range(2 * Mm):
            fs.append((i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j))
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    uv = me.uv_layers.new(name="uv")
    for poly in me.polygons:
        for li, vi in zip(poly.loop_indices, poly.vertices):
            uv.data[li].uv = ((vi % k) / (k - 1), (vi // k) / N)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return me


def leaf_paint(nt, b):
    u = n(nt, "ShaderNodeUVMap")
    sp = n(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(u.outputs["UV"], sp.inputs["Vector"])
    oi = n(nt, "ShaderNodeObjectInfo")
    r = ramp(nt, [(0.0, "#1f5d2c"), (0.45, "#3c8a3a"), (0.8, "#6fae45"), (1.0, "#a9c95a")])
    nz = n(nt, "ShaderNodeTexNoise", Scale=5.5, Detail=3.0)
    nt.links.new(u.outputs["UV"], nz.inputs["Vector"])
    ad = n(nt, "ShaderNodeMath", operation="MULTIPLY_ADD")
    ad.inputs[1].default_value = 0.75
    nt.links.new(nz.outputs["Fac"], ad.inputs[0])
    sb = n(nt, "ShaderNodeMath", operation="MULTIPLY_ADD")
    sb.inputs[1].default_value, sb.inputs[2].default_value = 0.45, -0.22
    nt.links.new(oi.outputs["Random"], sb.inputs[0])
    nt.links.new(sb.outputs[0], ad.inputs[2])
    nt.links.new(ad.outputs[0], r.inputs["Fac"])
    nt.links.new(r.outputs["Color"], b.inputs["Base Color"])
    # midrib
    ab = n(nt, "ShaderNodeMath", operation="SUBTRACT")
    ab.inputs[1].default_value = 0.5
    nt.links.new(sp.outputs["X"], ab.inputs[0])
    aa = n(nt, "ShaderNodeMath", operation="ABSOLUTE")
    nt.links.new(ab.outputs[0], aa.inputs[0])
    mr = n(nt, "ShaderNodeMapRange", clamp=True)
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = 0.0, 0.035
    nt.links.new(aa.outputs[0], mr.inputs["Value"])
    bp = n(nt, "ShaderNodeBump", Strength=0.35, Distance=0.002)
    nt.links.new(mr.outputs["Result"], bp.inputs["Height"])
    nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])


M_leaf = mat("leaf", "#3c8a3a", 0.34, spec=0.5, coat=0.15, build=leaf_paint)
M_vine = mat("vine", "#7aa05a", 0.5)
POT = (SH_X0 + 0.105, -0.105)
lathe("pot", [(0, 0.0), (0.044, 0.0), (0.048, 0.003), (0.056, 0.085), (0.0595, 0.092), (0.0595, 0.104), (0.054, 0.104), (0.052, 0.090), (0, 0.088)], mat("pot", "#f1ede4", 0.35, coat=0.4), (POT[0], POT[1], SH_Z), segs=72)
lathe("soil", [(0, 0.092), (0.053, 0.090)], mat("soil", "#3a2a20", 0.95), (POT[0], POT[1], SH_Z))
meshes = [leaf_mesh("leaf%d" % i, s) for i, s in enumerate((0.052, 0.062, 0.072, 0.082))]
rng = random.Random(21)


def bez(pts, k):
    """Catmull-Rom through pts"""
    out = []
    P = [Vector(p) for p in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    for i in range(1, len(P) - 2):
        for j in range(k):
            t = j / k
            a, b_, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
            out.append(0.5 * ((2 * b_) + (-a + c) * t + (2 * a - 5 * b_ + 4 * c - d) * t * t + (-a + 3 * b_ - 3 * c + d) * t ** 3))
    out.append(P[-2])
    return out


def add_leaf(p, yaw, pitch, roll=0.0, big=None):
    me = rng.choice(meshes if big is None else meshes[big:])
    o = bpy.data.objects.new("leafo", me)
    if not me.materials:
        me.materials.append(M_leaf)
    link(o)
    o.location = p
    o.rotation_euler = Euler((pitch, roll, yaw), "XYZ")
    s = rng.uniform(0.82, 1.12)
    o.scale = (s, s, s)


def vine(pts, every=0.034, droop=True):
    path = bez(pts, 14)
    vp = [tuple(p) for p in path[::4]]
    if (Vector(vp[-1]) - path[-1]).length > 0.004:
        vp.append(tuple(path[-1]))
    tube("vine", vp, 0.0021, M_vine, res=3)
    acc, side = 0, 1
    for a, b_ in zip(path, path[1:]):
        acc += (b_ - a).length
        if acc > every * rng.uniform(0.85, 1.2):
            acc = 0
            side *= -1
            yaw = math.pi + side * rng.uniform(0.35, 1.25)       # tip towards the camera, alternating sides
            pit = rng.uniform(-1.05, -0.35)
            st = a + Vector((-math.sin(yaw) * 0.020, math.cos(yaw) * 0.020, 0.012))
            tube("petiole", [tuple(a), tuple((a + st) / 2 + Vector((0, 0, 0.004))), tuple(st)], 0.0011, M_vine, res=2)
            add_leaf(st, yaw, pit, side * rng.uniform(0.0, 0.5))


px, py, pz = POT[0], POT[1], SH_Z + 0.10
vine([(px - 0.03, py - 0.02, pz), (px - 0.065, py - 0.055, pz + 0.02), (px - 0.085, py - 0.085, pz - 0.07), (px - 0.075, py - 0.075, pz - 0.20), (px - 0.100, py - 0.060, pz - 0.33), (px - 0.085, py - 0.055, pz - 0.45)])
vine([(px + 0.01, py - 0.04, pz), (px + 0.02, py - 0.09, pz + 0.015), (px + 0.035, py - 0.115, pz - 0.08), (px + 0.020, py - 0.095, pz - 0.19), (px + 0.045, py - 0.085, pz - 0.27)])
for i in range(17):
    a = 2 * math.pi * i / 17 + rng.uniform(-0.2, 0.2)
    r = rng.uniform(0.012, 0.045)
    base = Vector((px + math.cos(a) * r, py + math.sin(a) * r * 0.8, pz - 0.01))
    tip = base + Vector((math.cos(a) * 0.03, math.sin(a) * 0.025, rng.uniform(0.035, 0.10)))
    tube("stem", [tuple(base), tuple((base + tip) / 2 + Vector((0, 0, 0.012))), tuple(tip)], 0.0013, M_vine, res=2)
    add_leaf(tip, a - math.pi / 2, rng.uniform(-0.75, 0.25), rng.uniform(-0.3, 0.3), 1)

# a sheet of the app's own sample stickers, leaning on the wall: what Sticker Port moves


def sheet(nt, b):
    t = n(nt, "ShaderNodeTexImage")
    t.image = bpy.data.images.load(R + "sheet.png")
    u = n(nt, "ShaderNodeUVMap")
    nt.links.new(u.outputs["UV"], t.inputs["Vector"])
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])


def paper(name, w, h, loc, rot, m, bend=0.006, nx=8, nz=14):
    vs, fs, uvs = [], [], []
    for i in range(nz + 1):
        for j in range(nx + 1):
            x, z = (j / nx - 0.5) * w, i / nz * h
            vs.append((x, bend * math.sin(i / nz * math.pi) + 0.0012 * math.sin(j / nx * 3.1), z))
            uvs.append((j / nx, i / nz))
    for i in range(nz):
        for j in range(nx):
            a = i * (nx + 1) + j
            fs.append((a, a + 1, a + nx + 2, a + nx + 1))
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    ul = me.uv_layers.new(name="uv")
    for p in me.polygons:
        for li, vi in zip(p.loop_indices, p.vertices):
            ul.data[li].uv = uvs[vi]
    o = obj(name, me, m, loc, rot, smooth=60)
    so = o.modifiers.new("s", "SOLIDIFY")
    so.thickness = 0.0006
    return o


paper("sheet", 0.152, 0.212, (0.118, -0.058, DESK + 0.0008), (math.radians(-13.5), 0, math.radians(-2.5)), mat("sheet", "#ffffff", 0.32, build=sheet))
# ------------------------------------------------------------------ lights
LIGHTS = {}


def area(name, loc, rot, size, power, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, "AREA")
    l.shape = "RECTANGLE"
    l.size, l.size_y = size
    l.energy = power
    l.color = color
    o = bpy.data.objects.new(name, l)
    o.location, o.rotation_euler = loc, rot
    o.visible_camera = False
    link(o)
    return o


y0, y1, z0, z1 = WIN
LIGHTS["sky"] = [area("sky", (-2.52, (y0 + y1) / 2, (z0 + z1) / 2 + 0.15), (0, math.radians(-84), 0), (z1 - z0 + 0.2, y1 - y0 + 0.2), 150)]


def sun(name, dxdy, dzdy, e):
    l = bpy.data.lights.new(name, "SUN")
    l.energy = e
    l.angle = math.radians(0.42)
    o = bpy.data.objects.new(name, l)
    d = Vector((dxdy, 1.0, dzdy)).normalized()
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(d)
    link(o)
    return o


LIGHTS["sun"] = [sun("sunA", 1.36, -0.235, 9.0)]
LIGHTS["gold"] = [sun("sunB", 1.10, -0.055, 9.0)]


def point(name, loc, e, r=0.030):
    l = bpy.data.lights.new(name, "POINT")
    l.energy = e
    l.shadow_soft_size = r
    o = bpy.data.objects.new(name, l)
    o.location = loc
    o.visible_camera = False
    link(o)
    return o


c0 = (BX, BY, BZ - 0.022)
LIGHTS["bulb"] = [point("bulbL", c0, 26)]
# the same lamp at four more points of its swing
Lc = 2.78 - BZ
for key, deg in (("b1", -11), ("b2", -5.5), ("b3", 5.5), ("b4", 11)):
    t_ = math.radians(deg)
    LIGHTS[key] = [point(key, (BX + math.sin(t_) * (Lc + 0.022), BY, 2.78 - math.cos(t_) * (Lc + 0.022)), 26)]
bpy.context.view_layer.update()


def scr_corners(key):
    c, p, r = SCREENS[key]
    mw_ = p.matrix_world if p else Matrix.Identity(4)
    return [mw_ @ Vector(q) for q in c]


def scr_light(key, e):
    c = scr_corners(key)
    ctr = sum(c, Vector()) / 4
    xa, za = (c[1] - c[0]), (c[0] - c[3])
    nrm = za.cross(xa).normalized()          # towards the camera
    if nrm.y > 0:
        nrm = -nrm
    o = area("scr_" + key, ctr + nrm * 0.004, (0, 0, 0), (xa.length, za.length), e)
    R = Matrix((xa.normalized(), (-nrm).cross(-xa.normalized()).normalized(), -nrm)).transposed()
    R = Matrix.Identity(3)
    zc = nrm * -1
    # area lights shine along local -Z
    zax = nrm * -1 * -1
    xax = xa.normalized()
    yax = zax.cross(xax).normalized()
    R.col[0], R.col[1], R.col[2] = xax, yax, zax * 1
    M = R.to_4x4()
    M.translation = ctr + nrm * 0.004
    # local -Z must equal nrm
    M2 = Matrix.Identity(3)
    M2.col[2] = -nrm
    M2.col[0] = xax
    M2.col[1] = (-nrm).cross(xax)
    M = M2.to_4x4()
    M.translation = ctr + nrm * 0.004
    o.matrix_world = M
    return o


LIGHTS["monitor"] = [scr_light("monitor", 5.0)]
LIGHTS["frame"] = [scr_light("frame", 1.6)]
LIGHTS["phone"] = [scr_light("phone", 0.5)]
LIGHTS["bike"] = [scr_light("bike", 0.6)]

w = bpy.data.worlds.new("w")
w.use_nodes = True
bg = next(q for q in w.node_tree.nodes if q.type == "BACKGROUND")
bg.inputs[1].default_value = 0.0
scene.world = w
ALL = [o for v in LIGHTS.values() for o in v]

# ------------------------------------------------------------------ camera
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
link(cam)
cam.location = CAM
cam.rotation_euler = (math.radians(90), 0, 0)
cam.data.sensor_fit = "HORIZONTAL"
cam.data.clip_start = 0.05
scene.camera = cam


def set_view(v, px):
    x0, x1, z0, z1 = VIEWS[v] if isinstance(v, str) else v
    u0, u1, v0, v1 = (x0 - CAM.x) / D, (x1 - CAM.x) / D, (z0 - CAM.z) / D, (z1 - CAM.z) / D
    W, H_ = u1 - u0, v1 - v0
    cam.data.sensor_width = 36
    cam.data.lens = 36 / W
    cam.data.shift_x = (u0 + u1) / 2 / W
    cam.data.shift_y = (v0 + v1) / 2 / W
    scene.render.resolution_x = int(px)
    scene.render.resolution_y = int(round(px * H_ / W))
    scene.render.resolution_percentage = 100


scene.render.engine = "CYCLES"
cy = scene.cycles
cy.device = "CPU"
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"
cy.max_bounces = 6
cy.diffuse_bounces = 4
cy.glossy_bounces = 3
cy.transmission_bounces = 4
cy.caustics_reflective = False
cy.caustics_refractive = False
cy.sample_clamp_indirect = 6.0
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.03
cy.adaptive_min_samples = 16
scene.render.use_persistent_data = True
scene.render.image_settings.file_format = "OPEN_EXR"
scene.render.image_settings.color_depth = "16"
scene.render.image_settings.exr_codec = "ZIP"
scene.render.image_settings.color_mode = "RGB"
scene.render.film_transparent = False


def proj(p):
    k = D / (p[1] - CAM.y)
    return [round(CAM.x + (p[0] - CAM.x) * k, 5), round(CAM.z + (p[2] - CAM.z) * k, 5)]


def bbox(names):
    xs, zs = [], []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in scene.objects:
        if o.type not in ("MESH", "CURVE") or not any(o.name.startswith(q) for q in names):
            continue
        for c in o.bound_box:
            q = proj(o.matrix_world @ Vector(c))
            xs.append(q[0])
            zs.append(q[1])
    return [round(min(xs), 4), round(max(xs), 4), round(min(zs), 4), round(max(zs), 4)]


def meta():
    return {
        "cam": list(CAM), "views": VIEWS,
        "screens": {k: {"quad": [proj(c) for c in scr_corners(k)], "r": SCREENS[k][2]} for k in SCREENS},
        "bulb": proj((BX, BY, BZ - 0.02)), "pivot": proj((BX, BY, 2.78)), "bulbr": proj((BX + 0.03, BY, BZ))[0] - proj((BX, BY, BZ))[0],
        "hot": {"frame": bbox(["bezel", "shell"]), "phone": bbox(["phonebody"]), "monitor": bbox(["mbody"]), "helmet": bbox(["hshell"]), "bike": bbox(["bikebody", "pod", "grip"]),
                "switch": bbox(["plate"]), "bulb": bbox(["bulbglass", "bulbbase", "holder"]), "pi": bbox(["pcb", "usb"]), "coffee": bbox(["davara", "tumbler"]), "sheet": bbox(["sheet"]), "plant": bbox(["pot", "leafo"]), "books": bbox(["book"])},
        "stripe": [1.152, 1.176], "desk": [proj((0, -0.64, DESK))[1], DESK],
    }


PEND = ("cordm", "holder", "bulbbase", "bulbglass")
VIEWS["pendant"] = (proj((BX - 0.085, BY, 0))[0], proj((BX + 0.085, BY, 0))[0], proj((0, BY, BZ - 0.075))[1], proj((0, BY, BZ + 0.265))[1])


def pendant(only):
    """only=True: the camera sees nothing but the pendant; otherwise it sees everything else."""
    for o in scene.objects:
        if o.type in ("MESH", "CURVE"):
            p = o.name.split(".")[0] in PEND
            o.visible_camera = p if only else not p
            if p:
                o.visible_diffuse = o.visible_glossy = o.visible_shadow = only
    scene.render.film_transparent = only
    scene.render.image_settings.color_mode = "RGBA" if only else "RGB"


def render(job):
    pendant(job["view"] == "pendant")
    for o in ALL:
        o.hide_render = o not in LIGHTS[job["light"]]
    b = next(q for q in M_bulb.node_tree.nodes if q.type == "BSDF_PRINCIPLED")
    lit = job["light"] == "bulb" and job["view"] == "pendant"
    b.inputs["Emission Color"].default_value = (1, 1, 1, 1)
    b.inputs["Emission Strength"].default_value = 30.0 if lit else 0.0
    set_view(job["view"], job["px"])
    cy.samples = job["spp"]
    scene.render.filepath = job["out"]
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print("RENDER", job["view"], job["light"], scene.render.resolution_x, scene.render.resolution_y, job["spp"], "%.1fs" % (time.time() - t), flush=True)


def depth(path, rect=(-1.8, 1.8, 0.28, 2.58), w=540):
    h = int(round(w * (rect[3] - rect[2]) / (rect[1] - rect[0])))
    pendant(False)
    for o in scene.objects:
        if o.name.split(".")[0] in PEND:
            o.hide_viewport = True
    dg = bpy.context.evaluated_depsgraph_get()
    out = np.zeros((h, w), np.float32)
    for j in range(h):
        z = rect[3] - (j + 0.5) / h * (rect[3] - rect[2])
        for i in range(w):
            x = rect[0] + (i + 0.5) / w * (rect[1] - rect[0])
            d = Vector((x, 0, z)) - CAM
            hit, loc, *_ = scene.ray_cast(dg, CAM, d.normalized())
            out[j, i] = -loc.y if hit else 0.0
    np.save(path, out)
    for o in scene.objects:
        o.hide_viewport = False
    print("DEPTH", out.min(), out.max(), out.shape, flush=True)


if __name__ == "__main__":
    job = json.load(open(sys.argv[1]))
    os.makedirs("out", exist_ok=True)
    if job.get("meta"):
        json.dump(meta(), open(job["meta"], "w"), indent=1)
    if job.get("depth"):
        depth(job["depth"])
    for j in job["renders"]:
        if not os.path.exists(j["out"]):
            render(j)
