"""The bike's left grip, its three media keys and the phone on the bars, for the RTX Buttons page.

Two sets of pictures, each with one file per light, so the page can ride past street lamps:
  bar    the grip and the switches, seen from the rider's seat
  phone  the phone in its claw mount
World as in kit.py; "up" on the road is tilted, because the rider looks down at the bars.

usage: python3 bike.py <out folder> [bar|barp|phone ...] [light ...]"""
import sys

from kit import *

OUT = sys.argv[1]
WHAT = sys.argv[2:]
os.makedirs(OUT, exist_ok=True)
random.seed(3)

M_bar = mat("bar", "#17191b", 0.34, metal=0.85, build=grain(0.05, 900))
M_pod = mat("pod", "#15161a", 0.46, spec=0.45, build=grain(0.16, 1500))
M_panel = mat("panel", "#0b0c0e", 0.55, spec=0.4, build=grain(0.10, 1500))
M_cap = mat("cap", "#1b1d21", 0.50, spec=0.45, coat=0.12, build=grain(0.10, 1900))
M_grip = mat("grip", "#101012", 0.72, spec=0.35, build=grain(0.35, 1100))
M_alu = mat("alu", "#8d9196", 0.36, metal=1.0, build=grain(0.10, 700))
M_lever = mat("lever", "#2c2f33", 0.30, metal=0.9, build=grain(0.06, 900))
M_bolt = mat("bolt", "#b9bdc2", 0.22, metal=1.0)
M_cable = mat("cable", "#0e0f10", 0.5, spec=0.45)
M_glass2 = mat("phoneglass", "#020203", 0.05, spec=0.5)
M_case = mat("case", "#202328", 0.36, metal=0.5, build=grain(0.05, 1200))
M_tie = mat("tie", "#1a1b1d", 0.4)
M_orange = mat("orange", "#e2571c", 0.30, metal=0.85, build=grain(0.08, 800))


def bolt(p, r=0.0034, d=(0, -1, 0), parent=None, m=None):
    """Socket head, facing d."""
    d = Vector(d).normalized()
    o = lathe("bolt", [(0, 0.0016), (r * 0.48, 0.0016), (r * 0.52, 0.0032), (r * 0.88, 0.0032), (r, 0.0026), (r, 0)], m or M_bolt, segs=28, smooth=30, parent=parent)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
    o.location = p
    return o


def bars():
    # the tube, thicker towards the middle of the bars
    prof = [(0, -0.175), (0.0111, -0.175), (0.0111, 0.145), (0.0146, 0.215), (0.0146, 0.50), (0, 0.50)]
    lathe("tube", prof, M_bar, (0, 0, 0), (0, math.radians(90), 0), segs=96, smooth=30)

    # grip: a flange, then rows of small ribs
    gp = [(0.0112, 0.0), (0.0238, 0.0), (0.0246, -0.0012), (0.0246, -0.0040), (0.0232, -0.0056), (0.0178, -0.0078)]
    z = -0.0090
    while z > -0.150:
        gp += [(0.0169, z), (0.0173, z - 0.0004), (0.0173, z - 0.0017), (0.0169, z - 0.0021), (0.0159, z - 0.0026), (0.0159, z - 0.0034)]
        z -= 0.0040
    gp += [(0.0170, z), (0.0185, z - 0.002), (0.0185, z - 0.006), (0.0112, z - 0.007)]
    lathe("grip", gp, M_grip, (-0.0445, 0, 0), (0, math.radians(90), 0), segs=120, smooth=28)

    # the switch pod, two halves with a seam
    pod = empty((0, -0.004, 0.001), (math.radians(-3), math.radians(-1.2), math.radians(2.5)))
    rbox("podfront", (0.0800, 0.0235, 0.0610), (0, -0.0120, 0), 0.0098, M_pod, seg=7, parent=pod)
    rbox("podback", (0.0790, 0.0230, 0.0600), (0, 0.0120, 0), 0.0098, M_pod, seg=7, parent=pod)
    slab("ring", 0.0700, 0.0300, 0.0016, 0.0078, 0.0005, M_pod, (0, -0.0241, 0.0025), parent=pod, cs=12)
    slab("panel", 0.0676, 0.0276, 0.0012, 0.0068, 0.0003, M_panel, (0, -0.0248, 0.0025), parent=pod, cs=12)
    for name, x, w, h in KEYS:
        cap = slab("cap-" + name, w, h, 0.0050, 0.0048, 0.0013, M_cap, (x, -0.0262, 0.0025), parent=pod, cs=10, es=5)
        cap["key"] = name
        dish(cap, w, h)
    # below: the indicator switch, part of the furniture
    slab("slot", 0.0240, 0.0050, 0.0012, 0.0024, 0.0003, M_panel, (0.0, -0.0240, -0.0213), parent=pod)
    nub = rbox("nub", (0.0095, 0.0080, 0.0088), (0.0, -0.0270, -0.0213), 0.0024, M_cap, seg=4, parent=pod)
    for i in (-1, 0, 1):
        rbox("rib", (0.0007, 0.0012, 0.0060), (i * 0.0022, -0.0041, 0), 0.0003, M_pod, parent=nub)
    for sx in (-1, 1):
        bolt((sx * 0.0325, -0.0232, -0.0232), 0.0021, parent=pod, m=M_cable)

    # clutch perch and lever, in front of the grip
    per = empty((0.0640, 0, 0), (math.radians(-6), 0, 0))
    rbox("perch", (0.0225, 0.0105, 0.0350), (0, -0.0137, 0.001), 0.0040, M_lever, seg=6, parent=per)
    rbox("perchback", (0.0225, 0.0270, 0.0350), (0, 0.0060, 0.001), 0.0050, M_lever, seg=6, parent=per)
    bolt((0, -0.0186, 0.0122), 0.0031, parent=per)
    bolt((0, -0.0186, -0.0098), 0.0031, parent=per)
    rbox("arm", (0.0170, 0.0200, 0.0400), (-0.001, 0.0200, 0.0240), 0.0052, M_lever, seg=5, parent=per)
    rbox("boss", (0.0380, 0.0240, 0.0185), (-0.004, 0.0270, 0.0440), 0.0070, M_lever, seg=6, parent=per)
    lathe("pivot", [(0, 0.0030), (0.0040, 0.0030), (0.0044, 0.0042), (0.0074, 0.0042), (0.0084, 0.0032), (0.0084, 0)], M_bolt, (-0.0080, 0.0150, 0.0450), (math.radians(90), 0, 0), segs=40, parent=per)
    lv = tube("blade", [(0.0570, 0.030, 0.0452), (0.022, 0.034, 0.0515), (-0.030, 0.036, 0.0540), (-0.085, 0.030, 0.0495), (-0.135, 0.022, 0.0455), (-0.168, 0.020, 0.0465)], 0.0048, M_lever, res=8)
    for bp, rr in zip(lv.data.splines[0].bezier_points, (1.0, 1.15, 0.98, 0.92, 0.95, 1.0)):
        bp.radius = rr
    lathe("ball", [(0, -0.0078), (0.0048, -0.0060), (0.0076, -0.0015), (0.0076, 0.0020), (0.0050, 0.0062), (0, 0.0078)], M_lever, (-0.170, 0.020, 0.0467), (0, math.radians(90), 0), segs=48)
    tube("adjuster", [(0.0760, 0.028, 0.0440), (0.1010, 0.031, 0.0440)], 0.0040, M_orange)
    for i in range(9):
        lathe("knurl", [(0.0036, 0), (0.0062, 0), (0.0062, 0.0012), (0.0036, 0.0012)], M_orange, (0.0820 + i * 0.0019, 0.0295, 0.0440), (0, math.radians(90), 0), segs=24)

    # cable and loom, tied along the bar
    tube("clutch", [(0.0990, 0.031, 0.0440), (0.135, 0.034, 0.0440), (0.200, 0.050, 0.0330), (0.280, 0.080, 0.0120), (0.40, 0.11, -0.01)], 0.0026, M_cable)
    tube("loom", [(0.0300, 0.004, -0.0290), (0.0520, 0.000, -0.0300), (0.0900, -0.0040, -0.0190), (0.150, -0.0050, -0.0178), (0.220, -0.0040, -0.0210), (0.40, 0.00, -0.030)], 0.0030, M_cable)
    for x in (0.112, 0.178):
        r = 0.0136 if x < 0.15 else 0.0150
        tube("tie", [(x, math.cos(a) * r, math.sin(a) * (r + 0.0024) - 0.0022) for a in [i * math.pi / 6 for i in range(12)]], 0.0010, M_tie, cyclic=True)
        rbox("tiehead", (0.0040, 0.0036, 0.0046), (x, -r - 0.001, 0.004), 0.0008, M_tie)

    # the middle clamp
    cl = empty((0.262, 0, 0), (math.radians(-4), 0, 0))
    rbox("clamp", (0.0560, 0.0185, 0.0480), (0, -0.0067, 0), 0.0064, M_alu, seg=6, parent=cl)
    rbox("clampback", (0.0560, 0.0200, 0.0480), (0, 0.0140, 0), 0.0064, M_alu, seg=6, parent=cl)
    for sx in (-1, 1):
        for sz in (-1, 1):
            bolt((sx * 0.0175, -0.0160, sz * 0.0160), 0.0042, parent=cl)


def dish(cap, w, h):
    """Hollows a key's face a little, where the thumb goes."""
    me = cap.data
    bm = bmesh.new()
    bm.from_mesh(me)
    front = min(bm.faces, key=lambda f: f.calc_center_median().y)
    bmesh.ops.triangulate(bm, faces=[front])
    lo = min(v.co.y for v in bm.verts)
    es = {e for f in bm.faces if abs(f.calc_center_median().y - lo) < 1e-6 for e in f.edges}
    bmesh.ops.subdivide_edges(bm, edges=list(es), cuts=5, use_grid_fill=True)
    for v in bm.verts:
        if abs(v.co.y - lo) < 2e-5:
            q = max(0.0, 1 - ((v.co.x / (w * 0.46)) ** 2 + (v.co.z / (h * 0.46)) ** 2))
            v.co.y += 0.0011 * q ** 0.8
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))


# name, middle, width, height of each key, in metres on the pod's face
KEYS = [("prev", -0.0217, 0.0196, 0.0212), ("play", 0.0, 0.0218, 0.0230), ("next", 0.0217, 0.0196, 0.0212)]

PW, PH, PT = 0.1630, 0.0758, 0.0086


def phone():
    tilt = math.radians(-9)
    e = empty((0, 0, 0), (tilt, 0, math.radians(0)))
    slab("body", PW, PH, PT, 0.0102, 0.0024, M_case, parent=e, cs=16, es=5)
    slab("glass", PW - 0.0026, PH - 0.0026, 0.0012, 0.0090, 0.0003, M_glass2, (0, -PT / 2 - 0.0001, 0), parent=e, cs=16, es=1)
    iw, ih = PW - 0.0068, PH - 0.0064
    y = -PT / 2 - 0.0009
    screen("phone", [(-iw / 2, y, ih / 2), (iw / 2, y, ih / 2), (iw / 2, y, -ih / 2), (-iw / 2, y, -ih / 2)], e, 0.0066 / iw)
    # claws
    for sx in (-1, 1):
        for sz in (-1, 1):
            a, p = Vector((0, 0.013, 0)), Vector((sx * 0.0560, 0.011, sz * 0.0435))
            cyl("arm", a, p, 0.0038, M_lever, parent=e, segs=20)
            cyl("nub", p + Vector((0, 0.005, 0)), p + Vector((0, -0.0190, 0)), 0.0066, M_grip, parent=e, segs=36, edge=0.0016)
            bolt(p + Vector((0, -0.0190, 0)), 0.0030, parent=e, m=M_lever)
    lathe("hub", [(0, 0), (0.017, 0), (0.017, 0.010), (0, 0.010)], M_lever, (0, 0.0060, 0), (math.radians(-90), 0, 0), parent=e)
    # arm down to the bar
    cyl("stalk", (0, 0.022, 0.0), (0.0, 0.030, -0.120), 0.0088, M_lever, segs=40, edge=0.001)
    rbox("joint", (0.0270, 0.0300, 0.0300), (0, 0.026, -0.0600), 0.0070, M_pod, seg=5)
    lathe("knob", [(0, 0.016), (0.0080, 0.016), (0.0098, 0.014), (0.0098, 0.004), (0.0060, 0)], M_orange, (0.0130, 0.026, -0.0600), (0, math.radians(90), 0), segs=10, smooth=10)
    # charging lead
    rbox("plug", (0.0150, 0.0070, 0.0110), (PW / 2 + 0.0070, 0.0004, -0.006), 0.0022, M_cable, rot=(tilt, 0, 0), seg=4)
    tube("lead", [(PW / 2 + 0.013, 0.0004, -0.006), (PW / 2 + 0.024, 0.004, -0.012), (PW / 2 + 0.018, 0.018, -0.046), (0.050, 0.034, -0.078), (0.030, 0.036, -0.130)], 0.0019, M_cable)


# ------------------------------------------------------------------ lights: one dusk sky, eight places of a passing street lamp, the phone's own light
LIGHTS = {}


def area(name, loc, aim, size, power, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, "AREA")
    l.shape = "RECTANGLE"
    l.size, l.size_y = size
    l.energy = power
    l.color = color
    o = bpy.data.objects.new(name, l)
    o.location = loc
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, -1)).rotation_difference((Vector(aim) - Vector(loc)).normalized())
    o.visible_camera = False
    link(o)
    LIGHTS[name] = [o]
    return o


def lamps(pitch):
    """A lamp hangs 6.5 m up, 1.8 m to the left of the bike, and goes by from ahead to behind."""
    c, s = math.cos(pitch), math.sin(pitch)
    for i, ahead in enumerate((15.0, 9.4, 5.8, 3.4, 1.5, -0.3, -2.6, -6.5)):
        up, side = 6.5, -1.8
        # the road's "ahead" and "up" as this camera sees them
        loc = (side, ahead * c - up * s, ahead * s + up * c)
        d = Vector(loc).length
        area("lamp%d" % i, loc, (0.05, 0, 0), (1.5, 2.2), 1150 * (d / 7.0) ** 0.55)


def sky(pitch):
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    nt = w.node_tree
    bg = next(q for q in nt.nodes if q.type == "BACKGROUND")
    tc = n(nt, "ShaderNodeTexCoord")
    rot = n(nt, "ShaderNodeMapping")
    rot.vector_type = "NORMAL"
    rot.inputs["Rotation"].default_value = (pitch, 0, 0)
    nt.links.new(tc.outputs["Generated"], rot.inputs["Vector"])
    sp = n(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(rot.outputs["Vector"], sp.inputs["Vector"])
    mr = n(nt, "ShaderNodeMapRange")
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = -1.0, 1.0
    nt.links.new(sp.outputs["Z"], mr.inputs["Value"])
    r = ramp(nt, [(0.0, (0.002, 0.002, 0.003, 1)), (0.46, (0.010, 0.011, 0.016, 1)), (0.505, (0.55, 0.30, 0.20, 1)), (0.56, (0.26, 0.22, 0.34, 1)), (0.72, (0.11, 0.16, 0.33, 1)), (1.0, (0.06, 0.10, 0.24, 1))])
    nt.links.new(mr.outputs["Result"], r.inputs["Fac"])
    nt.links.new(r.outputs["Color"], bg.inputs["Color"])
    scene.world = w
    return bg


cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
link(cam)
scene.camera = cam
cam.data.sensor_fit = "HORIZONTAL"
cam.data.clip_start = 0.02


def look(x0, x1, z0, z1, dist, eye, px):
    """The rectangle x0..x1, z0..z1 on the plane Y=0, seen from eye (x, z) at that distance."""
    cam.location = (eye[0], -dist, eye[1])
    cam.rotation_euler = (math.radians(90), 0, 0)
    W, H = x1 - x0, z1 - z0
    cam.data.sensor_width = 36
    cam.data.lens = 36 * dist / W
    cam.data.shift_x = ((x0 + x1) / 2 - eye[0]) / W
    cam.data.shift_y = ((z0 + z1) / 2 - eye[1]) / W
    scene.render.resolution_x = int(px)
    scene.render.resolution_y = int(round(px * H / W))
    global VIEW
    VIEW = (x0, x1, z0, z1, dist, eye)


def spot(p):
    """Where a point lands in the picture: 0..1 from the left and from the top."""
    x0, x1, z0, z1, dist, eye = VIEW
    k = dist / (p[1] + dist)
    return [round((eye[0] + (p[0] - eye[0]) * k - x0) / (x1 - x0), 5), round(1 - (eye[1] + (p[2] - eye[1]) * k - z0) / (z1 - z0), 5)]


SETS = {
    # x0, x1, z0, z1, distance, eye, pixels, samples
    "bar": (-0.165, 0.300, -0.072, 0.088, 0.62, (0.045, 0.030), 2400, 40),
    "barp": (-0.061, 0.061, -0.044, 0.072, 0.62, (0.004, 0.022), 1240, 40),
    "phone": (-0.118, 0.118, -0.100, 0.062, 0.70, (0.0, 0.016), 1500, 40),
}
meta = {}
for name, (x0, x1, z0, z1, dist, eye, px, spp) in SETS.items():
    if WHAT and name not in WHAT and any(w in SETS for w in WHAT):
        continue
    for o in list(bpy.data.objects):
        if o is not cam:
            bpy.data.objects.remove(o, do_unlink=True)
    LIGHTS.clear()
    SCREENS.clear()
    pitch = math.radians(46 if name != "phone" else 20)
    (phone if name == "phone" else bars)()
    lamps(pitch)
    if name != "phone":
        # the phone hangs up and to the right, or right above the keys on a tall picture
        at = (0.128, -0.020, 0.135) if name == "bar" else (0.0, -0.020, 0.150)
        area("screen", at, (at[0] * 0.35, -0.02, 0), (0.155, 0.068), 0.75)
    bg = sky(pitch)
    look(x0, x1, z0, z1, dist, eye, px)
    cy = cycles(transparent=True)
    cy.samples = spp
    bpy.context.view_layer.update()
    m = {"aspect": round((x1 - x0) / (z1 - z0), 5), "width": round(x1 - x0, 4)}
    if "phone" in SCREENS:
        c, p, r = SCREENS["phone"]
        m["screen"] = [spot(p.matrix_world @ Vector(q)) for q in c]
        m["radius"] = round(r, 4)
    caps = [o for o in scene.objects if o.get("key")]
    if caps:
        m["keys"] = {}
        for o in caps:
            me = o.data
            lo = min(v.co.y for v in me.vertices)
            xs, zs = [v.co.x for v in me.vertices], [v.co.z for v in me.vertices]
            q = [spot(o.matrix_world @ Vector(v)) for v in ((min(xs), lo, max(zs)), (max(xs), lo, max(zs)), (max(xs), lo, min(zs)), (min(xs), lo, min(zs)))]
            m["keys"][o["key"]] = q
    meta[name] = m
    for light in ["sky"] + list(LIGHTS):
        if any(w == "sky" or w == "screen" or w.startswith("lamp") for w in WHAT) and light not in WHAT:
            continue
        path = os.path.join(OUT, f"{name}_{light}.exr")
        if os.path.exists(path):
            continue
        for k, v in LIGHTS.items():
            for o in v:
                o.hide_render = k != light
        bg.inputs["Strength"].default_value = 1.0 if light == "sky" else 0.0
        half = light != "sky"
        scene.render.resolution_percentage = 100 if not half else 67
        scene.render.filepath = path
        t = time.time()
        bpy.ops.render.render(write_still=True)
        print("RENDER", name, light, "%.1fs" % (time.time() - t), flush=True)
old = {}
mp = os.path.join(OUT, "bike.json")
if os.path.exists(mp):
    old = json.load(open(mp))
old.update(meta)
json.dump(old, open(mp, "w"), indent=1)
