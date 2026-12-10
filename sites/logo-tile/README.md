# Logo tile site

A landing page and a write-up for the logo-tile skill.

[Site](https://kairevicius.github.io/skills/logo-tile/) · [Skill](../../skills/logo-tile/SKILL.md)

## Build and check

Run from the repository root:

```bash
export SKILL_ROOT="$PWD/skills/logo-tile"
export OPTICAL_ROOT="$PWD/skills/optical-balance"
(cd "$SKILL_ROOT/scripts" && npm ci && npm test)
(cd "$OPTICAL_ROOT/scripts" && npm ci)
node sites/logo-tile/build-docs.mjs
node sites/build-docs.mjs
node scripts/site-smoke.mjs
```

Every tile on the pages is the output of `skills/logo-tile/scripts/bake.mjs` run on a file in `sources/`. The build writes `dist/`; the site assembly writes `_site/`.
Change the generator, never the HTML.

`sources/` holds the logo files as they arrived. They never install with the skill. `sources/openai-white.png` is the OpenAI mark recolored white, standing in for a dark-theme logo. `sources/spotify.png` is a 128px copy of a brand tile.

## License

[MIT](../../LICENSE). Logos are their owners' trademarks and appear as test material.
