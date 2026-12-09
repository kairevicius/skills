"""Nine more worked objects for softcad.py: the sheet on the skill's site page.

Run: "$BLENDER" -b --python softcad.py -- <out_dir> gallery.py [name ...]
They add two patterns to examples.py: parts at any angle (toward, Euler faces)
and closed rings (k.ring) for guards and rolled lips.
"""


def hole_disc(k, cx, cz, y, rmax, step, r):
    """Concentric perforation field on a front-facing plate."""
    k.hole("Hole", r, (cx, y, cz), face="front")
    ring = 1
    while ring * step < rmax:
        rr = ring * step
        cnt = max(6, round(2 * math.pi * rr / step))
        for j in range(cnt):
            a = 2 * math.pi * (j + 0.5 * (ring % 2)) / cnt
            k.hole("Hole", r, (cx + rr * math.cos(a), y, cz + rr * math.sin(a)), face="front")
        ring += 1


# ---- objects ------------------------------------------------------------------

def radio(k):
    W, D, H, R = 1.90, 0.60, 1.06, 0.14
    zs, gap = 0.88, 0.014
    fy = -D / 2
    k.shell("Body", W, D, R, box_prof(0, zs, 0.07, 0.014, 10), "body", (0, 0, 0))
    k.shell("TopPlate", W, D, R, box_prof(zs + gap, H, 0.014, 0.10, 10), "top", (0, 0, 0))
    gx, gz = -0.46, 0.45
    k.shell("Grille", 0.80, 0.68, 0.10, box_prof(-0.04, 0.022, 0, 0.012, 4), "top", (gx, fy, gz), face="front")
    hole_disc(k, gx, gz, fy - 0.022, 0.29, 0.064, 0.018)
    k.window("Display", 0.66, 0.18, 0.05, (0.50, fy, 0.68))
    k.dot("Led", 0.02, (0.12, fy, 0.68))
    k.dial("Tuner", 0.16, 0.10, (0.36, fy, 0.32), face="front")
    k.dial("Volume", 0.10, 0.08, (0.72, fy, 0.32), flutes=40, face="front")
    k.pill("PresetA", 0.20, 0.09, (0.08, 0, H), h=0.03)
    k.pill("PresetB", 0.20, 0.09, (0.36, 0, H), h=0.03)
    for sx in (-0.74, 0.74):
        k.lathe("PostCollar", cyl_prof(0.085, H - 0.04, H + 0.03, 0, 0.02, 5), "body", (sx, 0, 0), face="top")
        k.lathe("Post", cyl_prof(0.05, H - 0.04, H + 0.24), "accent", (sx, 0, 0), face="top")
    k.lathe("Handle", cyl_prof(0.055, -0.80, 0.80, 0.055, 0.055, 10), "top", (0, 0, H + 0.27), face="right")


def grinder(k):
    R = 0.46
    k.lathe("Foot", cyl_prof(R - 0.05, -0.03, 0.05, 0.015, 0, 4), "accent", (0, 0, 0), face="top")
    k.lathe("Body", cyl_prof(R, 0.0, 0.80, 0.08, 0.02, 8), "body", (0, 0, 0), face="top")
    k.lathe("GrindRing", cyl_prof(R + 0.012, 0.78, 0.96, 0.02, 0.02, 4), "accent", (0, 0, 0), face="top",
            knurl=(72, 0.012, 0.81, 0.93))
    k.lathe("Hopper", cyl_prof(R - 0.03, 0.94, 1.40, 0, 0.05, 8), "top", (0, 0, 0), face="top")
    k.lathe("Lid", cyl_prof(R - 0.01, 1.38, 1.47, 0.02, 0.04, 6, dome=0.04), "body", (0, 0, 0), face="top")
    k.lathe("Knob", cyl_prof(0.09, 1.45, 1.60, 0, 0.04, 6, dome=0.01), "accent", (0, 0, 0), face="top")
    k.window("Window", 0.16, 0.30, 0.05, (0, -(R - 0.03), 1.17))
    k.button("Start", 0.07, (0, -R, 0.52), face="front", h=0.05)
    k.dot("Led", 0.02, (0, -R, 0.36))
    k.pill("Drawer", 0.22, 0.05, (0, -R, 0.18), face="front", h=0.02, mat="glass")


def console(k):
    W, Hh, R = 2.0, 0.92, 0.30
    back, split, front = 0.12, 0.15, 0.24
    cz = Hh / 2
    # built standing: face "front" sends local z toward -y, so loc.y is the back face
    k.shell("Back", W, Hh, R, box_prof(0, split, 0.06, 0.012, 8), "body", (0, back, cz), face="front", n=18)
    k.shell("Front", W, Hh, R, box_prof(split + 0.014, front, 0.012, 0.07, 8), "top", (0, back, cz),
            face="front", n=18)
    fy = back - front
    k.window("Screen", 0.86, 0.56, 0.06, (0, fy, 0.50))
    px, pz = -0.68, 0.50
    k.lathe("Dpad", bezel_prof(0.16, 0.08, -0.03, 0.04, 0.025, f=0.02, lip=0.01), "accent", (px, fy, pz))
    k.lathe("DpadCenter", cyl_prof(0.07, -0.03, 0.03, 0, 0.012, 5, dome=0.006), "top", (px, fy, pz))
    for a in (0, 90, 180, 270):
        t = math.radians(a)
        k.dot("Arrow", 0.012, (px + 0.12 * math.cos(t), fy - 0.04, pz + 0.12 * math.sin(t)), segs=24)
    bx, bz = 0.68, 0.50
    for dx, dz in ((0.11, 0), (-0.11, 0), (0, 0.11), (0, -0.11)):
        k.button("Action", 0.045, (bx + dx, fy, bz + dz), h=0.035, face="front", collar=False)
    k.pill("Select", 0.13, 0.04, (-0.60, fy, 0.22), face="front", h=0.012)
    k.pill("Start", 0.13, 0.04, (0.60, fy, 0.22), face="front", h=0.012)
    k.dot("Led", 0.02, (-0.62, fy, 0.78))
    for sx in (-0.52, 0.52):
        k.pill("Shoulder", 0.34, 0.08, (sx, 0.0, Hh), h=0.03)
    k.pill("Volume", 0.22, 0.07, (W / 2, 0.0, 0.46), face="right", h=0.02)


def fan(k):
    hz = 1.10
    k.lathe("Foot", cyl_prof(0.42, -0.03, 0.03, 0.012, 0, 4), "accent", (0, 0, 0), face="top")
    k.lathe("Base", cyl_prof(0.48, 0.0, 0.13, 0.03, 0.06, 8), "body", (0, 0, 0), face="top")
    k.button("Power", 0.055, (0.0, -0.26, 0.13), h=0.05)
    k.dot("Led", 0.018, (0.18, -0.24, 0.13), face="top")
    k.lathe("Collar", cyl_prof(0.09, 0.10, 0.22, 0, 0.03, 6), "accent", (0, 0, 0), face="top")
    k.lathe("Neck", cyl_prof(0.05, 0.18, hz - 0.18), "body", (0, 0, 0), face="top")
    k.lathe("Joint", cyl_prof(0.09, -0.09, 0.09, 0.09, 0.09, 12), "accent", (0, 0, hz - 0.18), face="top")
    head = (0, 0, hz)
    k.lathe("Motor", cyl_prof(0.20, -0.16, 0.12, 0.12, 0.03, 8), "body", head)
    k.lathe("Hub", cyl_prof(0.09, 0.10, 0.22, 0, 0.05, 6, dome=0.02), "accent", head)
    k.lathe("Badge", cyl_prof(0.08, 0.25, 0.30, 0, 0.02, 4, dome=0.01), "top", head)
    yb = -0.17
    for i in range(3):
        a = math.radians(90 + 120 * i)
        k.shell("Blade", 0.40, 0.22, 0.10, box_prof(-0.012, 0.012, 0.006, 0.006, 3), "top",
                (0.27 * math.cos(a), yb, hz + 0.27 * math.sin(a)), face=(math.pi / 2, -a, 0))
    k.ring("Guard", 0.54, 0.03, (0, yb, hz), face="front")
    inner, outer, yf = 0.06, 0.54, -0.28
    for i in range(12):
        a = 2 * math.pi * i / 12
        start = Vector((inner * math.cos(a), yf, hz + inner * math.sin(a)))
        end = Vector(((outer + 0.01) * math.cos(a), yb, hz + (outer + 0.01) * math.sin(a)))
        k.lathe("Spoke", cyl_prof(0.010, 0.0, (end - start).length), "accent", start,
                face=toward(end - start), segs=24)


def clock(k):
    R, T = 0.58, 0.34
    cx, cz = 0.0, 0.82
    c = (cx, 0, cz)
    k.lathe("Body", cyl_prof(R, -T / 2, T / 2, 0.07, 0.05, 8), "body", c)
    k.lathe("Bezel", bezel_prof(R - 0.01, R - 0.12, T / 2 - 0.04, T / 2 + 0.08, 0.06, f=0.03, lip=0.015),
            "accent", c)
    k.lathe("Dial", cyl_prof(R - 0.118, T / 2 - 0.04, T / 2 + 0.03), "top", c)
    yd = -(T / 2 + 0.03)
    for i in range(12):
        a = 2 * math.pi * i / 12
        k.dot("Index", 0.024 if i % 3 == 0 else 0.015, (cx + 0.36 * math.sin(a), yd, cz + 0.36 * math.cos(a)), segs=24)
    for tag, deg, length, width, h in (("Hour", 300, 0.26, 0.05, 0.014), ("Minute", 60, 0.36, 0.036, 0.024)):
        a = math.radians(deg)
        off = length / 2 - 0.03
        k.pill(tag, length, width, (cx + off * math.sin(a), yd, cz + off * math.cos(a)),
               face=(math.pi / 2, a - math.pi / 2, 0), h=h)
    k.button("Cap", 0.035, (cx, yd, cz), h=0.045, face="front", collar=False)
    for s in (-1, 1):
        tilt = math.radians(36) * s
        d = Vector((math.sin(tilt), 0, math.cos(tilt)))
        base = Vector(c) + d * (R - 0.04)
        bell = base + d * 0.11
        k.lathe("BellStem", cyl_prof(0.03, 0.0, 0.14), "accent", base, face=(0, tilt, 0))
        k.lathe("Bell", [(0, 0)] + arc(0, 0, 0.19, 0, 90, 18), "top", bell, face=(0, tilt, 0))
        k.lathe("BellMouth", cyl_prof(0.168, -0.012, 0.002), "glass", bell, face=(0, tilt, 0))
        k.ring("BellLip", 0.185, 0.022, bell, face=(0, tilt, 0))
        leg = math.radians(150) * s
        dl = Vector((math.sin(leg), 0, math.cos(leg)))
        k.lathe("Leg", cyl_prof(0.035, 0.0, 0.32), "accent", Vector(c) + dl * 0.48, face=(0, leg, 0))
        k.lathe("Toe", arc(0, 0, 0.06, -90, 90, 20), "accent", Vector(c) + dl * 0.80, face="top")
    k.button("Alarm", 0.05, (cx, 0, cz + R), h=0.05, face="top")


def turntable(k):
    W, D, R = 1.90, 1.46, 0.10
    zs, gap, H = 0.20, 0.014, 0.30
    k.shell("Foot", W - 0.16, D - 0.16, R, box_prof(-0.04, 0.03, 0.015, 0, 4), "accent", (0, 0, 0))
    k.shell("Base", W, D, R, box_prof(0, zs, 0.05, 0.012, 8), "body", (0, 0, 0))
    k.shell("Deck", W, D, R, box_prof(zs + gap, H, 0.012, 0.05, 8), "top", (0, 0, 0))
    C = (-0.24, 0.0, 0)
    k.lathe("Platter", cyl_prof(0.64, H - 0.02, H + 0.10, 0.01, 0.02, 4), "accent", C, face="top",
            knurl=(140, 0.008, H + 0.01, H + 0.08))
    k.lathe("Record", cyl_prof(0.60, H + 0.08, H + 0.11, 0, 0.006, 3), "glass", C, face="top")
    k.lathe("GrooveA", cyl_prof(0.48, H + 0.10, H + 0.112), "glass", C, face="top")
    k.lathe("GrooveB", cyl_prof(0.36, H + 0.10, H + 0.114), "glass", C, face="top")
    k.lathe("Label", cyl_prof(0.20, H + 0.10, H + 0.122, 0, 0.004, 2), "top", C, face="top")
    k.lathe("Spindle", cyl_prof(0.022, H + 0.11, H + 0.18, 0, 0.011, 4), "body", C, face="top")
    P = Vector((0.64, 0.42, 0))
    S = Vector((0.10, -0.36, 0))
    d = S - P
    L = d.length
    d.normalize()
    phi = math.atan2(d.y, d.x)
    az = H + 0.17
    k.lathe("PivotBase", cyl_prof(0.13, H - 0.03, H + 0.05, 0, 0.02, 5), "accent", P, face="top")
    k.lathe("Pivot", cyl_prof(0.06, H + 0.03, H + 0.22, 0, 0.03, 6), "body", P, face="top")
    k.lathe("Arm", cyl_prof(0.022, -0.02, L - 0.02), "body", P + Vector((0, 0, az)), face=(0, math.pi / 2, phi))
    k.lathe("Weight", cyl_prof(0.07, 0.04, 0.20, 0.02, 0.02, 5), "accent", P + Vector((0, 0, az)),
            face=(0, math.pi / 2, phi + math.pi))
    k.shell("Head", 0.16, 0.08, 0.035, box_prof(0, 0.05, 0.01, 0.015, 4), "top", (S.x, S.y, H + 0.13),
            face=(0, 0, phi))
    k.dial("Speed", 0.11, 0.08, (0.66, -0.50, H), flutes=44)
    k.button("Start", 0.055, (-0.78, -0.58, H), h=0.04)
    k.dot("Led", 0.018, (-0.60, -0.62, H), face="top", segs=24)


def walkie(k):
    W, D, H, R = 0.66, 0.38, 1.30, 0.12
    zs, gap = 1.08, 0.014
    fy = -D / 2
    k.shell("Body", W, D, R, box_prof(0, zs, 0.06, 0.014, 10), "body", (0, 0, 0))
    k.shell("Cap", W, D, R, box_prof(zs + gap, H, 0.014, 0.09, 10), "top", (0, 0, 0))
    ax, ay = -0.17, 0.02
    k.lathe("AntennaBase", cyl_prof(0.075, H - 0.04, H + 0.10, 0, 0.03, 6), "accent", (ax, ay, 0), face="top")
    k.lathe("Antenna", cyl_prof(0.042, H + 0.06, H + 0.62, 0, 0.042, 10), "body", (ax, ay, 0), face="top")
    k.dial("Knob", 0.085, 0.12, (0.15, ay, H), flutes=40)
    k.shell("Grille", 0.50, 0.42, 0.08, box_prof(-0.04, 0.02, 0, 0.01, 4), "top", (0, fy, 0.80), face="front")
    for i in range(5):
        k.pill("Slot", 0.36, 0.035, (0, fy - 0.02, 0.66 + 0.07 * i), face="front", h=0.006, mat="glass")
    k.window("Display", 0.42, 0.16, 0.04, (0, fy, 0.44))
    for x in (-0.14, 0.0, 0.14):
        k.button("Key", 0.045, (x, fy, 0.22), h=0.03, face="front", collar=False)
    k.dot("Led", 0.02, (0.20, fy, 1.18))
    k.pill("Talk", 0.34, 0.12, (W / 2, 0, 0.74), face="right", h=0.03)
    k.pill("Side", 0.10, 0.08, (W / 2, 0, 0.48), face="right", h=0.025)


def projector(k):
    W, D, H, R = 1.60, 1.10, 0.62, 0.20
    zs, gap = 0.48, 0.014
    fy = -D / 2
    k.shell("Foot", W - 0.12, D - 0.12, R - 0.06, box_prof(-0.04, 0.03, 0.015, 0, 4), "accent", (0, 0, 0))
    k.shell("Body", W, D, R, box_prof(0, zs, 0.06, 0.014, 10), "body", (0, 0, 0))
    k.shell("Top", W, D, R, box_prof(zs + gap, H, 0.014, 0.10, 10), "top", (0, 0, 0))
    lx, lz = 0.36, 0.26
    k.lathe("LensMount", cyl_prof(0.21, -0.04, 0.05, 0, 0.02, 6), "body", (lx, fy, lz))
    k.lathe("FocusRing", cyl_prof(0.19, 0.0, 0.16, 0, 0.02, 6), "accent", (lx, fy, lz), knurl=(56, 0.01, 0.03, 0.13))
    k.lathe("Bezel", bezel_prof(0.17, 0.115, 0.12, 0.24, 0.06), "body", (lx, fy, lz))
    k.lathe("Glass", cyl_prof(0.117, 0.16, 0.20, dome=0.02), "glass", (lx, fy, lz))
    for i in range(5):
        k.pill("Vent", 0.46, 0.035, (-0.40, fy, 0.12 + 0.07 * i), face="front", h=0.008, mat="glass")
    k.button("Power", 0.06, (-0.50, -0.22, H), h=0.04)
    k.pill("Menu", 0.26, 0.08, (-0.15, -0.22, H), h=0.025)
    k.dot("Led", 0.02, (0.10, -0.24, H), face="top", segs=24)
    for row in range(4):
        for col in range(9):
            x = 0.02 + col * 0.07 + 0.035 * (row % 2)
            k.hole("Vent", 0.016, (x, 0.12 + row * 0.07, H))


def purifier(k):
    W, D, R, H = 0.86, 0.86, 0.20, 1.56
    zs, gap = 1.30, 0.016
    k.shell("Foot", W - 0.10, D - 0.10, R - 0.05, box_prof(-0.04, 0.04, 0.015, 0, 4), "accent", (0, 0, 0))
    k.shell("Body", W, D, R, box_prof(0, zs, 0.06, 0.014, 10), "body", (0, 0, 0))
    k.shell("Cap", W, D, R, box_prof(zs + gap, H, 0.014, 0.12, 10), "top", (0, 0, 0))
    k.lathe("Outlet", cyl_prof(0.29, H - 0.04, H + 0.012, 0, 0.008, 4), "accent", (0, 0, 0), face="top")
    top = H + 0.012
    k.hole("Hole", 0.017, (0, 0, top))
    ring, step = 1, 0.058
    while ring * step < 0.25:
        rr = ring * step
        cnt = max(6, round(2 * math.pi * rr / step))
        for j in range(cnt):
            a = 2 * math.pi * (j + 0.5 * (ring % 2)) / cnt
            k.hole("Hole", 0.017, (rr * math.cos(a), rr * math.sin(a), top))
        ring += 1
    step = 0.066
    for row in range(15):
        z = 0.16 + row * step
        off = 0.5 * step * (row % 2)
        for col in range(7):
            u = -0.20 + col * step + off
            if u > 0.21:
                continue
            k.hole("Perf", 0.017, (u, -D / 2, z), face="front")
            k.hole("Perf", 0.017, (W / 2, u, z), face="right")
    k.window("Display", 0.30, 0.10, 0.04, (0, -D / 2, 1.385))
    k.dot("Led", 0.018, (0.22, -D / 2, 1.385))


OBJECTS = [
    ("radio", radio, 0), ("grinder", grinder, 0), ("console", console, 0),
    ("fan", fan, 0), ("clock", clock, 0), ("turntable", turntable, 0),
    ("walkie", walkie, 0), ("projector", projector, 0), ("purifier", purifier, 0),
]
