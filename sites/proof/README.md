# Proof site

An introduction to generating evidence from git history and checking it against a repository.

[Site](https://kairevicius.github.io/skills/proof/) · [Skill](../../skills/proof/SKILL.md)

## Build and check

Run from the repository root:

```bash
export SKILL_ROOT="$PWD/skills/proof"
(cd "$SKILL_ROOT/scripts" && npm ci && npm test)
node sites/optical-balance/build-docs.mjs
node sites/logo-tile/build-docs.mjs
node sites/build-docs.mjs
node scripts/site-smoke.mjs
```

Run `npm ci` in the optical-balance and logo-tile scripts directories before building their pages. The shared site build runs `sites/proof/build-docs.mjs`. Run it directly to rebuild only Proof.
Only the skill folder installs; this site's sources stay in the repository.

## Reproduce the sample report

The [preview](https://kairevicius.github.io/skills/proof/#example) uses the same fictional designer as the [blog post](https://kairevicius.com/blog/proof#example).
The site build validates [proof.json](proof.json) and uses the skill renderer for both HTML and Markdown.
To check the counts, citations and rendered files from the repository root, run

```bash
work=$(mktemp -d)
node skills/proof/scripts/make-fixture-repo.mjs --out "$work/widget" --design-out "$work/design"
node sites/proof/build-docs.mjs
node skills/proof/scripts/validate-proof.mjs sites/proof/proof.json \
  --repo "$work/design" --git --rendered sites/proof/dist/example
```

## Evaluation fixtures

`evals.json` contains prompts and checkable expectations. Build the fixture repositories with:

```bash
node "$SKILL_ROOT/scripts/make-fixture-repo.mjs" \
  --out /tmp/proof-fixture --design-out /tmp/proof-design-fixture
```

Add `--bare-out /tmp/proof-bare` for evaluations that check a proof against a second clone.

## License

[MIT](../../LICENSE).
