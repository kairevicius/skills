---
name: soft-cad-objects
description: "Model product objects (gadgets, devices, tools) in Blender at industrial-design detail and render them in one locked soft CAD look: pastel blue, lamp-free shading, one blue-gray outline, flat #F7F7F7, no shadows. Use for \"an object in the soft CAD style\", \"a product illustration\", \"an object sheet\", \"render a gadget like the set\", or \"3D icon of a device\"."
---

# Soft CAD objects

## Quick start

Set `SKILL_ROOT` to the installed soft-cad-objects folder and `BLENDER` to the Blender 5.2 executable.

```bash
SKILL_ROOT='/absolute/path/to/installed/soft-cad-objects'
BLENDER='/Applications/Blender.app/Contents/MacOS/Blender'   # macOS; use the blender binary elsewhere
"$BLENDER" -b --python "$SKILL_ROOT/scripts/softcad.py" -- out "$SKILL_ROOT/scripts/examples.py"
```

The run writes `object-<name>.png` at 2048 px, `objects-sheet.png` in three columns of 1024 px tiles, and `objects.blend` into `out/`.

## Scope

It does ONE thing: it models objects and renders them in one locked look. It does not change the look per object, texture a photo, add text or logos, or animate.

The look and the modeling kit live in `scripts/softcad.py`. You write only the object file. The kit's parts, profiles and placement rules live in [KIT.md](KIT.md). Load it before you write the first object.

## Hard rules

1. **Never change the look.** The shading, the four blues, the line, the background and the camera are constants at the top of `softcad.py`. Every object uses them as they are.
2. **One line weight.** Every outline is `LINE = (3.4, "#4E6A8E")`, about 1.7 px at 2048 px. A three-weight line hierarchy was tried and rejected.
3. **Model as an industrial designer.** Real parts at real proportions, never a stack of primitives. See "Modeling standard" in [KIT.md](KIT.md).
4. **Generic forms only.** Never copy a real product's recognisable design, and add no logos or text.
5. **Keep the work.** Write the object file and the output where the user can keep them, never only in a temporary folder. Ask where when no place is named.
6. **Edit `softcad.py` only to add a reusable kit part.** A part for one object stays in the object file.

## Workflow

### 1. Plan

Read `scripts/examples.py`, then `scripts/gallery.py`. Copy the closest object as the start: together they show every kit pattern. List the object's parts and give real proportions before you write code.

### 2. Write

Write `<objects.py>`: one function per object that takes a `Kit`, and `OBJECTS = [(name, function, turn_degrees), ...]`. It runs inside `softcad.py`, so every kit name is in scope without imports.

### 3. Render

```bash
"$BLENDER" -b --python "$SKILL_ROOT/scripts/softcad.py" -- <out_dir> <objects.py> [name ...]
```

Names after the file render only those objects, and the sheet then holds only those. Re-render only the objects you changed.

### 4. Inspect

Look at the sheet first, then read each object at full size with a crop. Check it against the gates below. Fix and re-render until every gate passes.

### 5. Deliver

Send the sheet and the single renders, and name their full paths.

## Decision points

- **Very flat object** (a remote, a tray): give it more thickness or a turn in `OBJECTS`, or it reads as a line on the sheet.
- **Part on a curved face**: keep a flat part narrow enough that its edges stay inside the surface. A flat part wider than about half the radius floats at its ends.
- **Part at an angle**: pass an Euler tuple as `face`, or `face=toward(direction)` for any direction. See `lamp` in `examples.py` and `fan` in `gallery.py`.
- **Ring, guard or rolled lip**: use `k.ring`, not a lathe. A lathe profile must start and end on the axis.

## Verification gates

Every object passes all of these at full size before you deliver it:

1. Every part faces the right way. A part with the wrong `face` lies flat or sticks out sideways.
2. Holes read as holes (`k.hole`), not bumps (`k.dot`).
3. No part pokes through another or floats in front of a curved surface.
4. Knurl flutes show. A knurl needs profile points inside its band; `lathe` adds them along the walls.
5. Outlines are closed and blue-gray, never black. To check, sample the darkest pixels of the render.
6. The object reads at sheet size.

## Known limits

- The kit is tested on Blender 5.2.2 with EEVEE. Other versions may name nodes or sockets differently.
- A run of nine objects took 22.8 s and six took 12.7 s on an Apple M5 Max, Blender 5.2.2. Reproduce with `time "$BLENDER" -b --python "$SKILL_ROOT/scripts/softcad.py" -- out "$SKILL_ROOT/scripts/gallery.py"`.
- Line Art strokes render near-black unless the stroke material has `show_stroke = True` and the layer has `use_lights = False`. `softcad.py` sets both. Keep them if you change `line_pass`.
- In Blender 5.2, Mix node sockets share names across types. Pick sockets by name and type with `sock()`, never by name alone.
- An edge marked sharp becomes a crease line, and creases on smooth edges are off. Mark a profile corner sharp with a turn above 40°, not with a bevel.
- `ShaderNodeMix`, `Material.use_nodes` and `World.use_nodes` print deprecation warnings in Blender 5.2. They are harmless.

## Files

- `scripts/softcad.py`: the locked look, the modeling kit and the render runner.
- `scripts/examples.py`: six worked objects: camera, speaker, earbuds case, thermostat, desk lamp, remote.
- `scripts/gallery.py`: nine more: radio, coffee grinder, handheld console, desk fan, alarm clock, turntable, walkie-talkie, projector, air purifier.
- [KIT.md](KIT.md): coordinates, profiles, parts, placement and the modeling standard.
