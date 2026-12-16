"""What every scene shares: materials, shapes and the Cycles settings. Metres throughout.

Screens face the camera: X right, Y away from the camera, Z up."""
import bpy  # first: it brings bmesh and mathutils with it
import bmesh
import json
import math
import os
import pickle
import random
import sys
import time

import numpy as np
from mathutils import Euler, Matrix, Vector

scene = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

# ------------------------------------------------------------------ materials
_m = {}


def hexc(h):
    h = h.lstrip("#")
    h = "".join(c * 2 for c in h) if len(h) == 3 else h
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

# ------------------------------------------------------------------ rendering


def cycles(transparent=False):
    """Sets the renderer up: linear EXR, a denoised CPU render. Returns Cycles' settings."""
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
    scene.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    scene.render.film_transparent = transparent
    return cy


def grain(strength=0.12, scale=1400):
    """The fine texture moulded into plastic and rubber, so a surface never looks computed."""
    def f(nt, b):
        tc = n(nt, "ShaderNodeTexCoord")
        t = n(nt, "ShaderNodeTexNoise", Scale=scale, Detail=3.0, Roughness=0.6)
        nt.links.new(tc.outputs["Object"], t.inputs["Vector"])
        bp = n(nt, "ShaderNodeBump", Strength=strength, Distance=0.0002)
        nt.links.new(t.outputs["Fac"], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return f
