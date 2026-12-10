# Kit

The modeling kit in `scripts/softcad.py`. Every name here is in scope inside an object file.

## Coordinates

- z is up, and the front faces -y.
- One unit is about 50 mm of a hand-sized object. Most objects are 1.2 to 2.2 units across.
- `loc` is relative to the object's root. `turn_degrees` in `OBJECTS` turns the whole object about z.
- The camera looks from the front right, 28° around and 30° above, so the front, the right side and the top show.

## Profiles

Profiles are lists of 2D points.

- `box_prof(z0, z1, fillet_bottom, fillet_top, n)`: (inset, z) points for `k.shell`.
- `cyl_prof(r, z0, z1, fillet_bottom=0, fillet_top=0, n=10, dome=0)`: (r, z) points for `k.lathe`. `dome` adds a convex cap.
- `bezel_prof(R, ri, z0, z1, depth, f, lip)`: a ring with a rounded inner lip that steps down into a recess.
- `arc(cx, cz, rad, a0, a1, n)` and `lin(a, b, n)`: build custom profiles. `[(0, 0)] + arc(0, 0, r, 0, 90, 18)` is a hemisphere; `arc(0, 0, r, -90, 90, 20)` is a sphere.

## Parts

Methods on the `Kit` `k` that each object function receives:

- `k.shell(tag, w, d, corner_r, prof, mat, loc, face="top", n=14)`: a rounded-rectangle footprint swept along a `box_prof`. Use it for bodies, lids, plates and pills.
- `k.lathe(tag, prof, mat, loc, face="front", segs=160, knurl=(count, depth, z0, z1))`: a revolved part. `knurl` cuts rounded flutes into the band z0..z1. The profile starts and ends on the axis.
- `k.ring(tag, R, r, loc, face="top", mat="accent")`: a closed ring of round section, for guards and rolled lips.
- `k.window(tag, w, h, r, loc)`: a raised frame with a glass inset.
- `k.button(tag, r, loc, h, face, collar=True, dome)`: a button, with an optional collar.
- `k.dial(tag, r, h, loc, flutes)`: a knurled dial with a raised cap.
- `k.dot(tag, r, loc, face)`: a small domed light or indicator.
- `k.hole(tag, r, loc, face)`: a flush dark disc that reads as a perforation.
- `k.pill(tag, w, d, loc, face, h, mat)`: a small rounded button or slot.

## Materials

Four materials, all blue:

- `body`: the main shell.
- `top`: lighter, for lids and top plates.
- `accent`: deeper, for rings, dials and buttons.
- `glass`: deepest, for windows, holes, slots and lights.

## Placement

`face` sets where a part's local z points:

- `"top"`: local z up.
- `"front"`: local z toward -y, local y up. A shell built this way stands upright; its `loc.y` is the back face.
- `"right"`: local z toward +x.
- An Euler tuple `(x, y, z)` in radians for any angle. `(0, t, 0)` tilts local z toward +x by t. `(0, pi/2, phi)` lays it flat along the direction at angle phi.
- `toward(direction)`: the Euler that points local z along any direction vector.

## Modeling standard

- **One family of radii:** a large fillet on the main shell, a medium one on secondary parts, a small one on buttons and edges.
- **Split lines:** a body and a lid or top plate as separate shells with a gap of about 0.014. Put the lid in `top`.
- **Real features at real sizes:** knurled rings and dials, collars under buttons, recessed glass, perforation fields, status lights, mic holes, ports, slots, feet and hinge caps.
- **Clean joins:** parts overlap a little, from about local z -0.04, so Line Art draws a clean intersection line.
- **Nothing hangs past the body by accident:** lenses, rings and buttons stay inside the face they sit on and clear its fillets.
