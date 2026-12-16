"""The ultrawide at night and a remote to drive it, for the LG TV OS page.

The monitor's light is split in three (left, middle, right), in front and behind, so the desk and
the wall take on the colours of whatever the screen shows.

usage: FRAME_DASHBOARD=~/frame-dashboard python3 tv.py <out folder> [set|remote] [light ...]"""
import sys

OUT = sys.argv[1]
WHAT = sys.argv[2:]
KIND = "remote" if "remote" in WHAT else "set"
LIGHT = [w for w in WHAT if w not in ("set", "remote")]

import os

os.makedirs(OUT, exist_ok=True)
if KIND == "set":
    from room import *
else:
    from kit import *

meta_ = {}


def glow(name, tl, tr, bl, power):
    """A rectangle of light; it shines to the left-hand side of tl, bl, tr."""
    tl, tr, bl = Vector(tl), Vector(tr), Vector(bl)
    xa, ya = tr - tl, tl - bl
    l = bpy.data.lights.new(name, "AREA")
    l.shape = "RECTANGLE"
    l.size, l.size_y = xa.length, ya.length
    l.energy = power
    o = bpy.data.objects.new(name, l)
    M = Matrix.Identity(3)
    M.col[0], M.col[1] = xa.normalized(), ya.normalized()
    M.col[2] = xa.normalized().cross(ya.normalized())
    M = M.to_4x4()
    M.translation = (tr + bl) / 2
    o.matrix_world = M
    o.visible_camera = False
    link(o)
    return o


def view(cam, x0, x1, z0, z1, eye, plane, px):
    """The rectangle x0..x1, z0..z1 on the plane Y=plane, seen from eye."""
    d = plane - eye[1]
    W, H = x1 - x0, z1 - z0
    cam.location = eye
    cam.rotation_euler = (math.radians(90), 0, 0)
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.sensor_width = 36
    cam.data.clip_start = 0.02
    cam.data.lens = 36 * d / W
    cam.data.shift_x = ((x0 + x1) / 2 - eye[0]) / W
    cam.data.shift_y = ((z0 + z1) / 2 - eye[2]) / W
    scene.render.resolution_x = int(px)
    scene.render.resolution_y = int(round(px * H / W))

    def spot(p):
        k = d / (p[1] - eye[1])
        return [round((eye[0] + (p[0] - eye[0]) * k - x0) / W, 5), round(1 - (eye[2] + (p[2] - eye[2]) * k - z0) / H, 5)]
    return spot


def run(name, lights, spp, world=None):
    cy.samples = spp
    for light in lights:
        if LIGHT and light not in LIGHT:
            continue
        path = os.path.join(OUT, f"{name}_{light}.exr")
        if os.path.exists(path):
            continue
        for k, v in lights.items():
            for o in v:
                o.hide_render = True
        for o in lights[light]:
            o.hide_render = False
        if world:
            world.inputs["Strength"].default_value = 1.0 if light == "room" else 0.0
        scene.render.resolution_percentage = 100 if light in ("sky", "bulb", "room") else 50
        scene.render.filepath = path
        t = time.time()
        bpy.ops.render.render(write_still=True)
        print("RENDER", name, light, "%.1fs" % (time.time() - t), flush=True)


if KIND == "set":
    # straight on, and a little nearer than the room's own camera
    mo.rotation_euler = (0, 0, 0)
    ms.rotation_euler = (0, 0, 0)
    kb.rotation_euler = (0, 0, math.radians(-1.5))
    for o in scene.objects:
        if o.name.split(".")[0] in PEND:
            o.hide_render = True
    bpy.context.view_layer.update()
    c = scr_corners("monitor")
    L = {"sky": LIGHTS["sky"], "bulb": LIGHTS["bulb"]}
    tl, tr, br, bl = [Vector(q) + Vector((0, -0.004, 0)) for q in c]
    w3 = (tr - tl) / 3
    for i, k in enumerate("lcr"):
        # in front: the picture itself
        L["front" + k] = [glow("front" + k, tl + w3 * i, tl + w3 * (i + 1), bl + w3 * i, 2.2)]
        # behind: a strip along the edge of the case, shining at the wall
        up, dn = Vector((0, 0.030, -0.030)), Vector((0, 0.030, 0.030))
        a, b = tl + w3 * i + up, tl + w3 * (i + 1) + up
        bits = [glow("backt" + k, b + Vector((0, 0, 0.006)), a + Vector((0, 0, 0.006)), b - Vector((0, 0, 0.006)), 0.75),
                glow("backb" + k, bl + w3 * (i + 1) + dn + Vector((0, 0, 0.006)), bl + w3 * i + dn + Vector((0, 0, 0.006)), bl + w3 * (i + 1) + dn - Vector((0, 0, 0.006)), 0.75)]
        if k != "c":
            s = tl if k == "l" else tr
            e = bl if k == "l" else br
            off = Vector((0.030 if k == "l" else -0.030, 0.030, 0))
            bits.append(glow("backs" + k, s + off + Vector((0.006, 0, -0.03)), s + off + Vector((-0.006, 0, -0.03)), e + off + Vector((0.006, 0, 0.03)), 0.6))
        L["back" + k] = bits
    for v in LIGHTS.values():
        for o in v:
            o.hide_render = True
    cy = cycles()
    X0, X1, Z0, Z1 = MX - 0.50, MX + 0.68, 0.47, 1.90
    spot = view(cam, X0, X1, Z0, Z1, (MX, -2.05, 1.16), MY - 0.0102, 2040)
    meta_["set"] = {"aspect": round((X1 - X0) / (Z1 - Z0), 5), "width": round(X1 - X0, 4), "screen": [spot(q) for q in c]}
    run("set", L, 26)
else:
    M_body = mat("rbody", "#232529", 0.42, metal=0.75, build=grain(0.07, 1100))
    M_face = mat("rface", "#101114", 0.50, spec=0.42, build=grain(0.14, 1700))
    M_key = mat("rkey", "#1c1e22", 0.52, spec=0.42, build=grain(0.12, 2000))
    M_ok = mat("rok", "#26282d", 0.46, spec=0.45, build=grain(0.10, 2000))
    e = empty((0, 0, 0), (math.radians(4), 0, 0))
    RW, RH = 0.0500, 0.1480
    slab("body", RW, RH, 0.0130, 0.0165, 0.0052, M_body, parent=e, cs=20, es=8)
    slab("face", RW - 0.0040, RH - 0.0040, 0.0012, 0.0147, 0.0004, M_face, (0, -0.0063, 0), parent=e, cs=20)
    keys = {}

    def turn(prof, m, x, z, name=None, r=None):
        """A round part on the face: prof is radius and height above it."""
        o = lathe(name or "part", prof, m, (x, -0.0068, z), (math.radians(90), 0, 0), segs=128, smooth=40, parent=e)
        if name:
            keys[name] = (x, z, r, max(q[1] for q in prof))
        return o

    def button(name, x, z, r):
        turn([(0, 0.0013), (r * 0.5, 0.0014), (r * 0.80, 0.0019), (r * 0.93, 0.0018), (r, 0.0010), (r, 0)], M_key, x, z, name, r)
        turn([(r + 0.0001, 0.0000), (r + 0.0005, 0.0004), (r + 0.0012, 0.0004), (r + 0.0016, 0)], M_face, x, z)

    button("power", -0.0125, 0.0565, 0.0056)
    button("light", 0.0125, 0.0565, 0.0056)
    CZ = 0.0215
    # the ring: high outside, dished towards OK
    turn([(0.0096, 0), (0.0096, 0.0013), (0.0103, 0.0019), (0.0140, 0.0020), (0.0180, 0.0027), (0.0199, 0.0028), (0.0209, 0.0020), (0.0211, 0)], M_key, 0, CZ)
    turn([(0.0213, 0), (0.0217, 0.0005), (0.0224, 0.0005), (0.0228, 0)], M_face, 0, CZ)
    turn([(0, 0.0022), (0.0045, 0.0021), (0.0075, 0.0016), (0.0088, 0.0007), (0.0090, 0)], M_ok, 0, CZ, "ok", 0.0090)
    for k, dx, dz in (("up", 0, 1), ("down", 0, -1), ("left", -1, 0), ("right", 1, 0)):
        keys[k] = (dx * 0.0152, CZ + dz * 0.0152, 0.0068, 0.0024)
    button("back", -0.0122, -0.0160, 0.0078)
    button("home", 0.0122, -0.0160, 0.0078)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    link(cam)
    scene.camera = cam

    def lamp(name, loc, size, power):
        l = bpy.data.lights.new(name, "AREA")
        l.shape = "RECTANGLE"
        l.size, l.size_y = size
        l.energy = power
        o = bpy.data.objects.new(name, l)
        o.location = loc
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = Vector((0, 0, -1)).rotation_difference((-Vector(loc)).normalized())
        o.visible_camera = False
        link(o)
        return o

    # the remote is held towards the screen, so the screen's light comes from above
    L = {"room": [lamp("win", (-1.4, -0.9, 0.7), (0.9, 0.9), 9.0)], "bulb": [lamp("bulb", (-0.9, -0.5, 1.5), (0.10, 0.10), 14.0)]}
    for k, x in (("l", -0.30), ("c", 0.0), ("r", 0.30)):
        L["front" + k] = [lamp("front" + k, (x, -0.30, 0.95), (0.23, 0.29), 5.0)]
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    bg = next(q for q in w.node_tree.nodes if q.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.05, 0.06, 0.085, 1)
    scene.world = w
    cy = cycles(transparent=True)
    X0, X1, Z0, Z1 = -0.0310, 0.0310, -0.0800, 0.0800
    spot = view(cam, X0, X1, Z0, Z1, (0.004, -0.60, -0.01), -0.0065, 900)
    bpy.context.view_layer.update()
    W = X1 - X0
    meta_["remote"] = {"aspect": round(W / (Z1 - Z0), 5), "width": round(W, 4), "keys": {k: spot(e.matrix_world @ Vector((x, -0.0068 - h, z))) + [round(r / W, 5)] for k, (x, z, r, h) in keys.items()}}
    run("remote", L, 48, bg)
mp = os.path.join(OUT, "tv.json")
old = json.load(open(mp)) if os.path.exists(mp) else {}
old.update(meta_)
json.dump(old, open(mp, "w"), indent=1)
