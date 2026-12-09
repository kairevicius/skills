"""Soft CAD object renders: the locked look, a modeling kit and the render runner.

Run:
  Blender -b --python softcad.py -- <out_dir> <objects.py> [name ...]

<objects.py> defines object functions that take a Kit and build the object,
plus a list of (name, function, turn_degrees) tuples named OBJECTS. It runs
inside this module, so every kit helper (shell, lathe, box_prof, cyl_prof,
bezel_prof, arc, lin, toward, Vector, math) is in scope. See examples.py
and gallery.py.

Outputs in <out_dir>: object-<name>.png (2048 px), objects-sheet.png,
objects.blend.
"""
import bpy, bmesh, math, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(argv) < 2:
    sys.exit("usage: Blender -b --python softcad.py -- <out_dir> <objects.py> [name ...]")
OUT = os.path.abspath(argv[0])
OBJECTS_FILE = os.path.abspath(argv[1])
ONLY = set(argv[2:])
os.makedirs(OUT, exist_ok=True)

# ---- look -----------------------------------------------------------------
FINAL_RES = 2048
SUPERSAMPLE = 2                 # render larger, scale down for smooth lines
RES = FINAL_RES * SUPERSAMPLE
BG = "#F7F7F7"
# outline: (width, colour), one weight for every line. Width 2.0 is about 1 px in the final image.
LINE = (3.4, "#4E6A8E")
KEY_DIR = Vector((-0.45, -0.55, 0.80)).normalized()
KEY_MIX = 0.6
RIM_AMOUNT = 0.30
GRAD_AMOUNT = 0.22              # slow drift across the frame, lighter to the upper left
BOUNCE_AMOUNT = 0.30            # lifts faces that point down
AO_AMOUNT = float(os.environ.get("AO_AMOUNT", 0.85))                # soft darkening where parts meet
AO_DISTANCE = 0.38
HL_DIR = Vector((-0.05, -0.70, 0.71)).normalized()
HL_POWER = 7.0
HL_AMOUNT = 0.45                # broad pale highlight on rounded edges
HL_COLOR = "#F4F9FE"
CAM_AZIMUTH, CAM_ELEV = 28.0, 30.0
ORTHO_SCALE = 3.5
SHARP_TURN = math.radians(40)

RAMPS = {
    "body":   [(0.00, "#A3C2E4"), (0.45, "#BCD4EE"), (0.80, "#D2E4F7"), (1.00, "#E4EFFB")],
    "top":    [(0.00, "#B0CCEA"), (0.45, "#C8DCF2"), (0.80, "#DCEAF9"), (1.00, "#EBF3FC")],
    "accent": [(0.00, "#93B5DC"), (0.45, "#AFCAE9"), (0.80, "#C6DBF2"), (1.00, "#D8E7F7")],
    "glass":  [(0.00, "#7C9FCB"), (0.50, "#A3C0E3"), (1.00, "#C8DDF4")],
}
RIM = {"body": "#8FB0D8", "top": "#9BBADD", "accent": "#7FA2CF", "glass": "#6E92C2"}
SATURATION = float(os.environ.get("SATURATION", 1.55))   # multiplies the HSV saturation of every surface blue


def saturate(hexstr, k=SATURATION):
    import colorsys
    h = hexstr.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    hh, ss, vv = colorsys.rgb_to_hsv(r, g, b)
    r, g, b = colorsys.hsv_to_rgb(hh, min(1.0, ss * k), vv)
    return "#%02X%02X%02X" % tuple(round(c * 255) for c in (r, g, b))


RAMPS = {k: [(pos, saturate(c)) for pos, c in v] for k, v in RAMPS.items()}
RIM = {k: saturate(c) for k, c in RIM.items()}


def srgb(hexstr):
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def sock(sockets, name, typ):
    return next(s for s in sockets if s.name == name and s.type == typ)


def soft_material(key):
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new
    L = nt.links.new

    def math_node(op, a=None, b=None, clamp=False):
        n = N("ShaderNodeMath"); n.operation = op; n.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L(v, n.inputs[i])
        return n.outputs["Value"]

    def tint(color_in, factor, hexcol):
        n = N("ShaderNodeMix"); n.data_type = "RGBA"
        sock(n.inputs, "B", "RGBA").default_value = srgb(hexcol)
        L(factor, sock(n.inputs, "Factor", "VALUE"))
        L(color_in, sock(n.inputs, "A", "RGBA"))
        return sock(n.outputs, "Result", "RGBA")

    geo = N("ShaderNodeNewGeometry")
    nrm = geo.outputs["Normal"]
    sep = N("ShaderNodeSeparateXYZ"); L(nrm, sep.inputs[0])

    def facing(direction):
        d = N("ShaderNodeVectorMath"); d.operation = "DOT_PRODUCT"
        d.inputs[1].default_value = direction
        L(nrm, d.inputs[0])
        return d.outputs["Value"]

    # base factor: top-is-lighter blended with the key direction
    mix = N("ShaderNodeMix"); mix.data_type = "FLOAT"
    sock(mix.inputs, "Factor", "VALUE").default_value = KEY_MIX
    L(sep.outputs["Z"], sock(mix.inputs, "A", "VALUE"))
    L(facing(KEY_DIR), sock(mix.inputs, "B", "VALUE"))
    mr = N("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = -1.0
    L(sock(mix.outputs, "Result", "VALUE"), mr.inputs["Value"])
    fac = mr.outputs["Result"]
    # slow drift across the frame so flat faces are not one flat colour
    tc = N("ShaderNodeTexCoord")
    win = N("ShaderNodeSeparateXYZ"); L(tc.outputs["Window"], win.inputs[0])
    drift = math_node("MULTIPLY", math_node("SUBTRACT", win.outputs["Y"], win.outputs["X"]), GRAD_AMOUNT)
    fac = math_node("ADD", fac, drift)
    # bounce: faces that point down get some light back
    down = math_node("MAXIMUM", math_node("MULTIPLY", sep.outputs["Z"], -1.0), 0.0)
    fac = math_node("ADD", fac, math_node("MULTIPLY", down, BOUNCE_AMOUNT), clamp=True)

    cr = N("ShaderNodeValToRGB"); cr.color_ramp.interpolation = "EASE"
    els = cr.color_ramp.elements
    while len(els) < len(RAMPS[key]):
        els.new(0.5)
    for el, (pos, col) in zip(els, RAMPS[key]):
        el.position, el.color = pos, srgb(col)
    L(fac, cr.inputs["Fac"])
    col = cr.outputs["Color"]

    # deeper blue toward silhouettes
    lw = N("ShaderNodeLayerWeight"); lw.inputs["Blend"].default_value = 0.5
    col = tint(col, math_node("MULTIPLY", math_node("POWER", lw.outputs["Facing"], 2.0), RIM_AMOUNT), RIM[key])
    # soft darkening where parts meet
    ao = N("ShaderNodeAmbientOcclusion"); ao.inputs["Distance"].default_value = AO_DISTANCE
    occl = math_node("SUBTRACT", 1.0, ao.outputs["AO"], clamp=True)
    col = tint(col, math_node("MULTIPLY", occl, AO_AMOUNT, clamp=True), RIM[key])
    # broad pale highlight
    hl = math_node("POWER", math_node("MAXIMUM", facing(HL_DIR), 0.0), HL_POWER)
    col = tint(col, math_node("MULTIPLY", hl, HL_AMOUNT), HL_COLOR)

    em = N("ShaderNodeEmission")
    out = N("ShaderNodeOutputMaterial")
    L(col, em.inputs["Color"])
    L(em.outputs["Emission"], out.inputs["Surface"])
    return m


MATS = {k: soft_material(k) for k in RAMPS}

# ---- mesh kit -------------------------------------------------------------

def lin(a, b, n):
    return [a + (b - a) * i / n for i in range(n + 1)]


def turn_angles(prof, cap_start=None, cap_end=None):
    """Turn angle at each profile point; caps give the direction of the flat cap."""
    out = [0.0] * len(prof)
    dirs = [Vector((b[0] - a[0], b[1] - a[1])) for a, b in zip(prof, prof[1:])]
    for i in range(1, len(prof) - 1):
        if dirs[i - 1].length > 1e-9 and dirs[i].length > 1e-9:
            out[i] = dirs[i - 1].angle(dirs[i])
    if cap_start is not None and dirs and dirs[0].length > 1e-9:
        out[0] = Vector(cap_start).angle(dirs[0])
    if cap_end is not None and dirs and dirs[-1].length > 1e-9:
        out[-1] = dirs[-1].angle(Vector(cap_end))
    return out


def finish(name, bm, mat, coll, rings, sharp):
    for ring, ang in zip(rings, sharp):
        if ang > SHARP_TURN and len(ring) > 1:
            for a, b in zip(ring, ring[1:] + ring[:1]):
                e = bm.edges.get((a, b))
                if e:
                    e.smooth = False
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    coll.objects.link(o)
    me.materials.append(MATS[mat])
    wn = o.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.mode = "FACE_AREA"; wn.weight = 50; wn.keep_sharp = True
    return o


def rr_ring(w, d, r, n):
    r = max(min(r, w / 2 - 1e-4, d / 2 - 1e-4), 1e-4)
    pts = []
    for cx, cy, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90),
                       (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def shell(name, w, d, r, prof, mat, coll, n=14):
    """Rounded-rectangle footprint swept along a (inset, z) profile, capped."""
    bm = bmesh.new()
    rings = []
    for inset, z in prof:
        rr = max(r - inset, 0.25 * r)
        rings.append([bm.verts.new((x, y, z)) for x, y in rr_ring(w - 2 * inset, d - 2 * inset, rr, n)])
    for a, b in zip(rings, rings[1:]):
        k = len(a)
        for i in range(k):
            bm.faces.new((a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return finish(name, bm, mat, coll, rings, turn_angles(prof, (-1, 0), (1, 0)))


def lathe(name, prof, mat, coll, segs=160, knurl=None):
    """Revolve an (r, z) profile that starts and ends on the axis.
    knurl = (count, depth, z0, z1): rounded flutes cut into the band z0..z1."""
    if knurl:
        segs = max(segs, knurl[0] * 8)
        dense = [prof[0]]
        for a, b in zip(prof, prof[1:]):
            steps = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / 0.008)) if a[0] > 1e-6 and b[0] > 1e-6 else 1
            dense += [(a[0] + (b[0] - a[0]) * j / steps, a[1] + (b[1] - a[1]) * j / steps) for j in range(1, steps + 1)]
        prof = dense
    bm = bmesh.new()
    rings = []
    th = [2 * math.pi * i / segs for i in range(segs)]
    for r, z in prof:
        if r < 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
            continue
        ring = []
        for t in th:
            rr = r
            if knurl:
                cnt, dep, z0, z1 = knurl
                if z0 <= z <= z1:
                    edge = min(z - z0, z1 - z) / max((z1 - z0) * 0.18, 1e-6)
                    w = min(1.0, edge) ** 0.5
                    flute = max(0.0, math.cos(cnt * t)) ** 2.5
                    rr = r - dep * w * flute
            ring.append(bm.verts.new((rr * math.cos(t), rr * math.sin(t), z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        if len(a) == 1:
            for i in range(segs):
                bm.faces.new((a[0], b[i], b[(i + 1) % segs]))
        elif len(b) == 1:
            for i in range(segs):
                bm.faces.new((a[i], a[(i + 1) % segs], b[0]))
        else:
            for i in range(segs):
                bm.faces.new((a[i], a[(i + 1) % segs], b[(i + 1) % segs], b[i]))
    return finish(name, bm, mat, coll, rings, turn_angles(prof))


# ---- profiles ---------------------------------------------------------------

def box_prof(z0, z1, fb, ft, n=10):
    p = []
    p += [(fb - fb * math.sin(t), z0 + fb - fb * math.cos(t)) for t in lin(0, math.pi / 2, n)] if fb > 0 else [(0, z0)]
    p += [(ft - ft * math.cos(t), z1 - ft + ft * math.sin(t)) for t in lin(0, math.pi / 2, n)] if ft > 0 else [(0, z1)]
    return p


def cyl_prof(r, z0, z1, f0=0.0, f1=0.0, n=10, dome=0.0):
    p = [(0, z0)]
    p += [(r - f0 + f0 * math.sin(t), z0 + f0 - f0 * math.cos(t)) for t in lin(0, math.pi / 2, n)] if f0 > 0 else [(r, z0)]
    p += [(r - f1 + f1 * math.cos(t), z1 - f1 + f1 * math.sin(t)) for t in lin(0, math.pi / 2, n)] if f1 > 0 else [(r, z1)]
    top_r = p[-1][0]
    if dome > 0 and top_r > 1e-6:
        p += [(top_r * (1 - s), z1 + dome * (1 - (1 - s) ** 2)) for s in lin(0, 1, 14)[1:]]
    else:
        p.append((0, z1))
    return p


def bezel_prof(R, ri, z0, z1, depth, f=0.03, lip=0.016, n=10):
    """Lens bezel: outer round, inner chamfered lip stepping down into a recess."""
    p = [(0, z0), (R, z0)]
    p += [(R - f + f * math.cos(t), z1 - f + f * math.sin(t)) for t in lin(0, math.pi / 2, n)]
    p += [(ri + lip - lip * math.sin(t), z1 - lip + lip * math.cos(t)) for t in lin(0, math.pi / 2, 5)]
    p += [(ri, z1 - depth), (0, z1 - depth)]
    return p


# ---- placement ----------------------------------------------------------------
ROT = {"top": (0, 0, 0), "front": (math.radians(90), 0, 0), "right": (0, math.radians(90), 0)}


def toward(d):
    """Euler that points a part's local z along direction d, for parts at any angle."""
    return Vector(d).normalized().to_track_quat("Z", "Y").to_euler()


def put(obj, loc, face="front"):
    obj.location = loc
    obj.rotation_euler = ROT[face] if isinstance(face, str) else face
    return obj


class Kit:
    """Parts of one object, parented to a root so the whole object can turn."""

    def __init__(self, name, origin_x, turn=0.0):
        self.coll = bpy.data.collections.new(name)
        scene.collection.children.link(self.coll)
        self.root = bpy.data.objects.new(name + ".root", None)
        self.coll.objects.link(self.root)
        self.root.location = (origin_x, 0, 0)
        self.root.rotation_euler = (0, 0, math.radians(turn))
        self.i = 0

    def _n(self, tag):
        self.i += 1
        return f"{self.coll.name}.{self.i:02d}.{tag}"

    def _own(self, obj, loc, face):
        put(obj, loc, face)
        obj.parent = self.root
        return obj

    def shell(self, tag, w, d, r, prof, mat, loc, face="top", n=14):
        return self._own(shell(self._n(tag), w, d, r, prof, mat, self.coll, n), loc, face)

    def lathe(self, tag, prof, mat, loc, face="front", **kw):
        return self._own(lathe(self._n(tag), prof, mat, self.coll, **kw), loc, face)

    # composite parts
    def window(self, tag, w, h, r, loc, face="front", proud=0.022, frame=0.035, mat="body"):
        self.shell(tag + "Frame", w, h, r, box_prof(-0.04, proud, 0, 0.012, 4), mat, loc, face)
        self.shell(tag + "Glass", w - 2 * frame, h - 2 * frame, max(r - frame, 0.01),
                   box_prof(-0.04, proud + 0.008, 0, 0.006, 3), "glass", loc, face)

    def button(self, tag, r, loc, h=0.07, face="top", collar=True, mat="accent", dome=0.012):
        if collar:
            self.lathe(tag + "Collar", cyl_prof(r + 0.045, -0.04, 0.025, 0, 0.012, 5), "body", loc, face)
        self.lathe(tag, cyl_prof(r, -0.02, h, 0, min(0.03, r * 0.35), 8, dome=dome), mat, loc, face)

    def dial(self, tag, r, h, loc, flutes=60, face="top", mat="accent"):
        self.lathe(tag, cyl_prof(r, -0.04, h, 0, 0.022, 6), mat, loc, face,
                   knurl=(flutes, 0.012, 0.005, h - 0.03))
        self.lathe(tag + "Cap", cyl_prof(r * 0.55, h - 0.03, h + 0.03, 0, 0.014, 6), "top", loc, face)

    def dot(self, tag, r, loc, face="front", segs=48):
        self.lathe(tag, cyl_prof(r, -0.03, 0.008, 0, r * 0.5, 4, dome=0.004), "glass", loc, face, segs=segs)

    def hole(self, tag, r, loc, face="top", segs=24):
        """A perforation: a flush dark disc, read as an opening."""
        self.lathe(tag, cyl_prof(r, -0.03, 0.0015), "glass", loc, face, segs=segs)

    def pill(self, tag, w, d, loc, face="top", h=0.022, mat="accent"):
        r = min(w, d) / 2 - 1e-3
        self.shell(tag, w, d, r, box_prof(-0.04, h, 0, min(0.012, h * 0.6), 4), mat, loc, face)

    def ring(self, tag, R, r, loc, face="top", mat="accent", segs=160, tube=24):
        """A closed ring of round section (a torus), axis along local z: guards, rolled lips."""
        bm = bmesh.new()
        rings = []
        for i in range(segs):
            t = 2 * math.pi * i / segs
            rings.append([bm.verts.new(((R + r * math.cos(p)) * math.cos(t), (R + r * math.cos(p)) * math.sin(t),
                                        r * math.sin(p))) for p in (2 * math.pi * j / tube for j in range(tube))])
        for i in range(segs):
            a, b = rings[i], rings[(i + 1) % segs]
            for j in range(tube):
                bm.faces.new((a[j], a[(j + 1) % tube], b[(j + 1) % tube], b[j]))
        return self._own(finish(self._n(tag), bm, mat, self.coll, [], []), loc, face)


def arc(cx, cz, rad, a0, a1, n):
    """(r, z) points on a circle arc, angles in degrees, measured from +r toward +z."""
    return [(cx + rad * math.cos(math.radians(a)), cz + rad * math.sin(math.radians(a))) for a in lin(a0, a1, n)]


exec(compile(open(OBJECTS_FILE).read(), OBJECTS_FILE, "exec"), globals())

kits = []
for i, (name, fn, turn) in enumerate(OBJECTS):
    k = Kit(name, i * 5.0, turn)
    fn(k)
    kits.append((name, k))
bpy.context.view_layer.update()

# ---- camera, world, render ------------------------------------------------------
az, el = math.radians(CAM_AZIMUTH), math.radians(CAM_ELEV)
VIEW = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
bpy.ops.object.camera_add()
cam = bpy.context.object
cam.data.type = "ORTHO"; cam.data.ortho_scale = ORTHO_SCALE; cam.data.clip_end = 200
target = bpy.data.objects.new("Target", None)
scene.collection.objects.link(target)
tc = cam.constraints.new("TRACK_TO"); tc.target = target
tc.track_axis = "TRACK_NEGATIVE_Z"; tc.up_axis = "UP_Y"
scene.camera = cam

world = bpy.data.worlds.new("World"); scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = srgb(BG)

scene.render.engine = "BLENDER_EEVEE"
scene.eevee.taa_render_samples = 64
scene.render.resolution_x = scene.render.resolution_y = RES
scene.render.filter_size = 1.2
try:
    scene.view_settings.view_transform = "Standard"
except TypeError:
    pass
scene.render.image_settings.file_format = "PNG"

bpy.ops.object.grease_pencil_add(type="LINEART_SCENE", location=(0, 0, 0))
gp = bpy.context.object; gp.name = "Outline"
for m_ in list(gp.modifiers):
    gp.modifiers.remove(m_)
for l_ in list(gp.data.layers):
    gp.data.layers.remove(l_)
while gp.data.materials:
    gp.data.materials.pop()
scene.grease_pencil_settings.antialias_threshold = 1.0
LINE_MODS = []


def line_pass(name, spec, filtering, crease, intersection):
    """One Line Art pass on its own layer."""
    width, colour = spec
    layer = gp.data.layers.new(name)
    layer.frames.new(scene.frame_current)
    layer.use_lights = False          # flat colour: the scene has no lamps to light strokes
    mat = bpy.data.materials.new("Line" + name)
    bpy.data.materials.create_gpencil_data(mat)
    mat.grease_pencil.show_stroke = True
    mat.grease_pencil.show_fill = False
    mat.grease_pencil.color = srgb(colour)
    gp.data.materials.append(mat)
    la = gp.modifiers.new(name, "LINEART")
    la.source_type = "COLLECTION"
    la.target_layer = name
    la.target_material = mat
    la.use_contour = True
    la.silhouette_filtering = filtering
    la.use_crease = crease
    la.use_crease_on_smooth = False
    la.use_crease_on_sharp = True
    la.crease_threshold = math.radians(140)
    la.use_intersection = intersection
    la.use_material = False
    la.use_loose = False
    la.use_edge_mark = False
    la.use_edge_overlap = True
    la.smooth_tolerance = 0.2
    la.radius = width * (ORTHO_SCALE / FINAL_RES) / 2
    LINE_MODS.append(la)


line_pass("Lines", LINE, "NONE", True, True)

FILL = 0.62          # share of the frame the object's longer side fills
MIN_ORTHO = 2.6      # keeps small objects from being blown up past the others


def frame(coll):
    """Centre and ortho scale that fit the object as the camera sees it."""
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in coll.objects:
        if o.type != "MESH":
            continue
        pts += [o.matrix_world @ Vector(c) for c in o.evaluated_get(dg).bound_box]
    fwd = -VIEW.normalized()
    right = fwd.cross(Vector((0, 0, 1))).normalized()
    up = right.cross(fwd)
    xs = [p.dot(right) for p in pts]; ys = [p.dot(up) for p in pts]; zs_ = [p.dot(fwd) for p in pts]
    cx, cy, cz = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, (min(zs_) + max(zs_)) / 2
    centre = right * cx + up * cy + fwd * cz
    extent = max(max(xs) - min(xs), max(ys) - min(ys))
    return centre, max(MIN_ORTHO, extent / FILL)


for name, k in kits:
    if ONLY and name not in ONLY:
        continue
    for _, other in kits:
        other.coll.hide_render = other is not k
    for la in LINE_MODS:
        la.source_collection = k.coll
    centre, ortho = frame(k.coll)
    target.location = centre
    cam.location = centre + VIEW * 30
    cam.data.ortho_scale = ortho
    for la in LINE_MODS:
        la.radius = LINE[0] * (ortho / FINAL_RES) / 2
    scene.render.filepath = os.path.join(OUT, f"object-{name}@{SUPERSAMPLE}x.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", scene.render.filepath)

for _, k in kits:
    k.coll.hide_render = False
for la in LINE_MODS:
    la.source_type = "SCENE"
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "objects.blend"))


# ---- downscale and sheet (numpy, inside Blender) ---------------------------------
import numpy as np

SHEET_COLS = 3
SHEET_TILE = FINAL_RES // 2


def load(path):
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)


def shrink(px, factor):
    h, w, c = px.shape
    return px.reshape(h // factor, factor, w // factor, factor, c).mean(axis=(1, 3))


def save(px, path):
    h, w, _ = px.shape
    img = bpy.data.images.new(os.path.basename(path), w, h, alpha=True)
    img.pixels.foreach_set(px.astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


finals = []
for name, _k in kits:
    big = os.path.join(OUT, f"object-{name}@{SUPERSAMPLE}x.png")
    if not os.path.exists(big):
        continue
    px = shrink(load(big), SUPERSAMPLE)
    save(px, os.path.join(OUT, f"object-{name}.png"))
    os.remove(big)
    finals.append(px)

if finals:
    bg = [c / 255 for c in bytes.fromhex(BG.lstrip("#"))] + [1.0]
    cols = min(SHEET_COLS, len(finals))
    rows = math.ceil(len(finals) / cols)
    f = FINAL_RES // SHEET_TILE
    sheet = np.tile(np.array(bg, dtype=np.float32), (rows * SHEET_TILE, cols * SHEET_TILE, 1))
    for i, px in enumerate(finals):
        r, c = divmod(i, cols)
        y0 = (rows - 1 - r) * SHEET_TILE          # Blender images start at the bottom row
        sheet[y0:y0 + SHEET_TILE, c * SHEET_TILE:(c + 1) * SHEET_TILE] = shrink(px, f)
    save(sheet, os.path.join(OUT, "objects-sheet.png"))
    print("SHEET", os.path.join(OUT, "objects-sheet.png"))
