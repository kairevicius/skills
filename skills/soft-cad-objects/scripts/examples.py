"""Worked examples for softcad.py: six objects at industrial-design detail.

Run: Blender -b --python softcad.py -- <out_dir> examples.py [name ...]
Each function takes a Kit. Units are scene units, z is up, the front faces -y.
"""


def compact(k):
    W, D, H, R = 1.80, 0.64, 1.16, 0.17
    zs, gap = 0.86, 0.014
    fy = -D / 2
    k.shell("Body", W, D, R, box_prof(0, zs, 0.07, 0.014, 10), "body", (0, 0, 0))
    k.shell("TopPlate", W, D, R, box_prof(zs + gap, H, 0.014, 0.11, 10), "top", (0, 0, 0))
    k.shell("Grip", 0.34, 0.74, 0.15, box_prof(-0.05, 0.13, 0, 0.09, 12), "body", (-0.61, fy, 0.43), face="front")
    lx, lz = 0.18, 0.44
    k.lathe("Mount", cyl_prof(0.42, -0.05, 0.06, 0, 0.03, 8), "body", (lx, fy, lz))
    k.lathe("FocusRing", cyl_prof(0.38, 0.0, 0.20, 0, 0.02, 6), "accent", (lx, fy, lz), knurl=(64, 0.011, 0.04, 0.17))
    k.lathe("Bezel", bezel_prof(0.34, 0.25, 0.15, 0.30, 0.07), "body", (lx, fy, lz))
    k.lathe("Glass", cyl_prof(0.242, 0.18, 0.23, dome=0.025), "glass", (lx, fy, lz))
    k.window("Viewfinder", 0.32, 0.14, 0.05, (-0.56, fy, 0.985))
    k.window("Flash", 0.38, 0.14, 0.05, (0.48, fy, 0.985))
    k.dot("Led", 0.024, (0.70, fy, 0.74))
    k.button("Shutter", 0.11, (0.56, 0.0, H))
    k.dial("ModeDial", 0.21, 0.11, (-0.48, 0.02, H))
    k.shell("Power", 0.20, 0.075, 0.037, box_prof(-0.04, 0.022, 0, 0.012, 4), "accent", (0.12, 0.04, H))



def speaker(k):
    R, H = 0.64, 1.20
    rb, rt, ri, recess = 0.11, 0.10, 0.50, 0.05
    # body: filleted cylinder with a recessed top that holds the grille
    prof = [(0, 0.03), (R - rb, 0.03)] + arc(R - rb, 0.03 + rb, rb, -90, 0, 10)[1:]
    prof += arc(R - rt, H - rt, rt, 0, 90, 10)
    prof += arc(ri + 0.02, H - 0.02, 0.02, 90, 180, 5)[1:]
    prof += [(ri, H - recess), (0, H - recess)]
    k.lathe("Body", prof, "body", (0, 0, 0), face="top")
    k.lathe("Foot", cyl_prof(R - 0.09, -0.02, 0.06, 0.015, 0, 5), "accent", (0, 0, 0), face="top")
    k.lathe("LightRing", cyl_prof(R + 0.006, H - 0.30, H - 0.265), "glass", (0, 0, 0), face="top")
    gz = H - recess + 0.012
    k.lathe("Grille", cyl_prof(ri - 0.006, H - 0.09, gz, 0, 0.008, 4), "top", (0, 0, 0), face="top")
    step = 0.068
    k.hole("Hole", 0.019, (0, 0, gz))
    ring = 1
    while ring * step < ri - 0.05:
        rr = ring * step
        cnt = max(6, round(2 * math.pi * rr / step))
        for j in range(cnt):
            a = 2 * math.pi * (j + 0.5 * (ring % 2)) / cnt
            k.hole("Hole", 0.019, (rr * math.cos(a), rr * math.sin(a), gz))
        ring += 1
    k.button("Action", 0.07, (0, -R, 0.62), face="front", h=0.045)
    k.dot("Mic", 0.016, (0, -R, 0.84))


def earbuds(k):
    W, D = 1.30, 0.64
    zs, gap, H = 0.50, 0.016, 0.94
    k.shell("Base", W, D, D / 2 - 0.002, box_prof(0, zs, 0.20, 0.012, 12), "body", (0, 0, 0), n=20)
    k.shell("Lid", W, D, D / 2 - 0.002, box_prof(zs + gap, H, 0.012, 0.25, 12), "top", (0, 0, 0), n=20)
    k.dot("Led", 0.026, (0, -D / 2, 0.36))
    k.pill("Thumb", 0.30, 0.05, (0, -D / 2, zs - 0.035), face="front", h=0.012, mat="body")
    k.pill("Pair", 0.05, 0.16, (W / 2 - 0.004, 0, 0.30), face="right", h=0.018)


def thermostat(k):
    k.lathe("Base", cyl_prof(0.74, 0.0, 0.12, 0.03, 0.025, 6), "body", (0, 0, 0), face="top")
    k.lathe("Ring", bezel_prof(0.70, 0.56, 0.09, 0.42, 0.07, f=0.035, lip=0.018), "accent", (0, 0, 0),
            face="top", knurl=(120, 0.009, 0.13, 0.33))
    k.lathe("Face", cyl_prof(0.552, 0.30, 0.35, dome=0.03), "glass", (0, 0, 0), face="top")
    k.shell("Display", 0.40, 0.17, 0.07, box_prof(-0.03, 0.008, 0, 0.005, 3), "top", (0, -0.04, 0.372))
    k.pill("Setpoint", 0.16, 0.03, (0, 0.13, 0.372), h=0.008, mat="top")
    k.dot("Index", 0.022, (0, -0.635, 0.42), face="top")
    k.pill("Sensor", 0.26, 0.035, (0, -0.735, 0.06), face="front", h=0.01, mat="glass")


def lamp(k):
    bx = -0.32
    k.lathe("Foot", cyl_prof(0.46, -0.03, 0.03, 0.012, 0, 4), "accent", (bx, 0, 0), face="top")
    k.lathe("Base", cyl_prof(0.52, 0.0, 0.14, 0.035, 0.07, 8), "body", (bx, 0, 0), face="top")
    k.button("Switch", 0.055, (bx + 0.24, -0.22, 0.14), h=0.05)
    k.lathe("Collar", cyl_prof(0.10, 0.10, 0.22, 0, 0.035, 6), "accent", (bx, 0, 0), face="top")
    k.lathe("Stem", cyl_prof(0.048, 0.18, 1.12), "body", (bx, 0, 0), face="top")
    joint = Vector((bx, 0, 1.15))
    k.lathe("Knuckle", cyl_prof(0.095, -0.095, 0.095, 0.095, 0.095, 12), "accent", joint, face="top")
    k.lathe("HingeCap", cyl_prof(0.065, 0.0, 0.115, 0, 0.025, 5), "top", joint, face="front")
    tilt = math.radians(58)
    arm_dir = Vector((math.sin(tilt), 0, math.cos(tilt)))
    k.lathe("Arm", cyl_prof(0.04, 0.0, 0.80), "body", joint, face=(0, tilt, 0))
    end = joint + arm_dir * 0.80
    k.lathe("EndKnuckle", cyl_prof(0.07, -0.07, 0.07, 0.07, 0.07, 10), "accent", end, face="top")
    # shade: opening faces down and forward; axis points from opening to crown
    sh_tilt = math.radians(-12)
    axis = Vector((math.sin(sh_tilt), 0, math.cos(sh_tilt)))
    Rs, Hs, wall = 0.36, 0.36, 0.022
    prof = [(Rs * math.sin(t), Hs * math.cos(t)) for t in lin(0, math.pi / 2, 18)]
    prof += arc(Rs - wall / 2, 0, wall / 2, 0, -180, 6)[1:]
    prof += [((Rs - wall) * math.sin(t), (Hs - wall) * math.cos(t)) for t in lin(math.pi / 2, 0, 18)][1:]
    loc = end + axis * 0.04 - axis * Hs
    k.lathe("Shade", prof, "top", loc, face=(0, sh_tilt, 0))
    k.lathe("Diffuser", cyl_prof(Rs - 0.06, 0.05, 0.075, 0, 0.01, 3), "glass", loc, face=(0, sh_tilt, 0))
    k.lathe("Crown", cyl_prof(0.08, Hs - 0.05, Hs + 0.03, 0, 0.03, 6), "accent", loc, face=(0, sh_tilt, 0))


def remote(k):
    W, D, H = 1.70, 0.56, 0.20
    k.shell("Body", W, D, D / 2 - 0.002, box_prof(0, H, 0.075, 0.05, 10), "body", (0, 0, 0), n=18)
    k.shell("FacePlate", W - 0.20, D - 0.16, (D - 0.16) / 2 - 0.002, box_prof(H - 0.03, H + 0.008, 0, 0.006, 3),
            "top", (0, 0, 0), n=18)
    top = H + 0.008
    k.lathe("Dpad", bezel_prof(0.15, 0.078, top - 0.03, top + 0.035, 0.025, f=0.02, lip=0.01), "accent",
            (-0.48, 0, 0), face="top")
    k.lathe("Ok", cyl_prof(0.066, top - 0.03, top + 0.028, 0, 0.012, 5, dome=0.006), "top", (-0.48, 0, 0), face="top")
    for a in (0, 90, 180, 270):
        t = math.radians(a)
        k.dot("Arrow", 0.011, (-0.48 + 0.114 * math.cos(t), 0.114 * math.sin(t), top + 0.035), face="top", segs=24)
    k.button("Home", 0.05, (-0.13, 0, top), h=0.03, collar=False)
    k.button("Back", 0.05, (0.05, 0, top), h=0.03, collar=False)
    k.pill("Volume", 0.32, 0.10, (0.44, 0, top), h=0.03)
    k.dot("Mic", 0.015, (0.70, 0, top), face="top", segs=24)
    k.dot("Led", 0.02, (-0.72, 0, top), face="top", segs=24)


OBJECTS = [("camera", compact, 0), ("speaker", speaker, 0), ("earbuds", earbuds, 0),
           ("thermostat", thermostat, 0), ("lamp", lamp, -20), ("remote", remote, 18)]

