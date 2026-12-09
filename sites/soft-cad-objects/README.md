# Soft CAD objects skill

An agent skill that models product objects in Blender and renders them in one locked look: pastel blue lit
without lamps, one blue-gray outline, a flat `#F7F7F7` background and no shadows.

## What is here

- `examples/objects-sheet.webp`: the nine objects of `scripts/gallery.py`, rendered by the skill and scaled to 2400 px.
- The skill itself is in [`skills/soft-cad-objects/`](../../skills/soft-cad-objects/SKILL.md).

## Install

```bash
npx skills@latest add kairevicius/skills --skill soft-cad-objects
```

## Needs

- Blender 5.2 (tested on 5.2.2). Set `BLENDER` to its executable.
