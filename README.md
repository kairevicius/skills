# Skills

Agent skills that turn design decisions and git history into results you can check.

[Browse the site](https://kairevicius.github.io/skills/) · [Optical balance write-up](https://kairevicius.github.io/skills/optical-balance/write-up.html) · [Live demo](https://kairevicius.github.io/skills/optical-balance/demo.html)

## What they do

- **Optical balance** estimates the visual center and perceived size of logos and icons, gives you a CSS offset, and checks the rendered result. Its heuristic does not prove human preference.
- **Logo tile** bakes company logos into one even 256px tile and sets the shape, the edge and the initials fallback for the render. It centers plated marks with optical balance.
- **Proof** turns one person's git history into a CV-style report whose claims cite commits and files. Check the counts against a clone and see which figures come only from commit titles.
- **Character sheet** turns photos of a real person into 13 studio views with the same face, clothes and light. It is user-invoked and makes paid Gemini image calls.
- **Soft CAD objects** models product objects in Blender and renders them in one locked look: pastel blue, one blue-gray outline, no shadows. It needs Blender 5.2.

They work with any agent that reads skills, including Claude Code, Codex, Cursor, OpenCode, and Gemini CLI.

## Install

Use Node 22.20 or later for the skills CLI.

```bash
npx skills@latest add kairevicius/skills
```

The CLI asks which skills and agents to install for. To choose one skill:

```bash
npx skills@latest add kairevicius/skills --skill optical-balance
```

Add `-a <agent>` to pick agents, for example `-a codex -a cursor`. Add `-g` for a user install.
Without the CLI, copy a folder from `skills/` into your agent's skills folder.

## Quick start

Ask your agent:

```text
Use optical-balance to center this logo in its tile and check the result.
Use proof to turn my work in this repository into evidence. Include the gaps.
Use proof to check this proof.json against my clone of the repository.
```

For scripts, set `SKILL_ROOT` to the folder containing the installed skill's `SKILL.md`.
The following optical example runs from a checkout of this repository:

```bash
export SKILL_ROOT="$PWD/skills/optical-balance"
(cd "$SKILL_ROOT/scripts" && npm ci)
node "$SKILL_ROOT/scripts/optical.mjs" place \
  "$SKILL_ROOT/fixtures/icons/triangle-fill.svg" \
  --container 96 --element 60 --plate '#111' --fg '#fff' --out pair.png
```

Optical balance needs Node compatible with sharp; see its [package.json](skills/optical-balance/scripts/package.json).
Proof needs git 2.40+ and Node 18.17+. It has no npm dependencies.
Set `SKILL_ROOT` to the proof folder, then run extraction from the target repository:

```bash
node "$SKILL_ROOT/scripts/git-evidence.mjs" --draft --print --author me@example.com
```

This starts a new `proof/proof.json` with the measured fields filled in. Follow [Proof](skills/proof/SKILL.md) to write claims, validate, and render. Keep `proof/evidence.json` private.

## Reference

- [optical-balance](./skills/optical-balance/SKILL.md) — measurement workflow, commands, and limits. [Site](https://kairevicius.github.io/skills/optical-balance/).
- [logo-tile](./skills/logo-tile/SKILL.md) — verdicts, the bake, and the render rules for company logos. [Site](https://kairevicius.github.io/skills/logo-tile/).
- [proof](./skills/proof/SKILL.md) — extraction, validation, rendering, and checking a received proof. [Site](https://kairevicius.github.io/skills/proof/).
- [character-sheet](./skills/character-sheet/SKILL.md) — views, review checklist, and film cast export. [Site](https://kairevicius.github.io/skills/character-sheet/).
- [soft-cad-objects](./skills/soft-cad-objects/SKILL.md) — the locked look, the modeling kit, and 15 worked objects. [Site](https://kairevicius.github.io/skills/soft-cad-objects/).

## Develop

Read [AGENTS.md](AGENTS.md). Only `skills/<name>/` installs; websites and larger sources stay under `sites/`.

```bash
node scripts/check-repo.mjs
(cd skills/optical-balance/scripts && npm ci && npm test)
(cd skills/logo-tile/scripts && npm ci && npm test)
(cd skills/proof/scripts && npm ci && npm test)
node sites/optical-balance/build-docs.mjs
node sites/logo-tile/build-docs.mjs
node sites/build-docs.mjs
node scripts/site-smoke.mjs
```

Smoke checks require Playwright's Chromium, installed with `npx playwright-core install chromium` from `skills/optical-balance/scripts`.
Set `OPTICAL_CHROMIUM` to use another Chromium executable. Pages runs the checks before publishing pushes to `main`.

## License

[MIT](LICENSE). Brand logos are their owners' trademarks and appear as test material.
[Bootstrap Icons](https://icons.getbootstrap.com/) fixtures use the MIT license.
Vermeer's *Girl with a Pearl Earring* is in the public domain.
The reel's button label is set in [Geist](https://vercel.com/font) under the SIL Open Font License 1.1.
