# Skills

Agent skills that turn design decisions and git history into results you can check.

[Browse the skills](https://kairevicius.com/skills) · [Optical balance write-up](https://kairevicius.com/blog/optical-balance) · [Live demo](https://kairevicius.com/blog/optical-balance/demo.html)

## What they do

- **Optical balance** estimates the visual center and perceived size of logos and icons, gives you a CSS offset, and checks the rendered result. Its heuristic does not prove human preference.
- **Logo tile** bakes company logos into one even 256px tile and sets the shape, the edge and the initials fallback for the render. It centers plated marks with optical balance.
- **Proof** turns one person's git history into a CV-style report whose claims cite commits and files. Check the counts against a clone and see which figures come only from commit titles.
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

- [optical-balance](./skills/optical-balance/SKILL.md) — measurement workflow, commands, and limits. [Blog post](https://kairevicius.com/blog/optical-balance).
- [logo-tile](./skills/logo-tile/SKILL.md) — verdicts, the bake, and the render rules for company logos. [Blog post](https://kairevicius.com/blog/logo-tile).
- [proof](./skills/proof/SKILL.md) — extraction, validation, rendering, and checking a received proof. [Blog post](https://kairevicius.com/blog/proof).
- [soft-cad-objects](./skills/soft-cad-objects/SKILL.md) — the locked look, the modeling kit, and 15 worked objects. [Project](https://kairevicius.com/post/soft-cad-objects).

## Develop

Read [AGENTS.md](AGENTS.md). Only `skills/<name>/` installs. Repository tests and larger fixtures live in `tests/`.

Run these commands from the repository root with Node 22.20 or later and Git.
If you already have Chromium, set `OPTICAL_CHROMIUM` to its executable and skip the browser download.

```bash
node scripts/check-repo.mjs
(cd skills/optical-balance/scripts && npm ci && npm test)
(cd skills/optical-balance/scripts && npx playwright-core install chromium)
(cd skills/optical-balance/scripts && npm run test:browser)
export OPTICAL_ROOT="$PWD/skills/optical-balance"
(cd skills/logo-tile/scripts && npm ci && npm test)
(cd skills/proof/scripts && npm ci && npm test)
node tests/optical-balance/colour-test.mjs
node scripts/build-redirects.mjs
node --test tests/browser.test.mjs
```

The browser tests check the [sample report](tests/proof/proof.json) against a fresh Git fixture and exercise the redirects offline.
[Proof evaluations](tests/proof/evals.json) contain the prompts and expected results for manual agent comparisons.

The [portfolio](https://kairevicius.com/skills) hosts the guides. GitHub Pages publishes only `_redirects/`.
Edit [the redirect generator](scripts/build-redirects.mjs) to change a legacy URL.

## License

[MIT](LICENSE). Brand logos are their owners' trademarks and appear as test material.
[Bootstrap Icons](https://icons.getbootstrap.com/) fixtures use the MIT license.
