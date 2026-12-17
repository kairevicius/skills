# HTML report

Follow [the shared report order](REPORT-TEMPLATE.md). Inspect the generated page from the skill folder.

```bash
node scripts/render-proof.mjs fixtures/proof.example.json --stdout --html
```

## Layout

- Use a single reading column, system fonts and blue links on white.
- Lead with the project, subject and work period. Show each contribution once with its title and optional public work links.
- Use descriptive links to public work. Preserve full paths and abbreviated commits inside the evidence section.
- Leave blank space for inactive calendar months in the chart. Omit the chart when only one month is present.
- Put sources, counts, authorship, gaps, verification and assessments inside the Git evidence and scope disclosure.
- Keep tables on wide displays. On narrow screens, wrap each row into a readable block with its own references.
- Keep rows together when printing. Print the extra details only when expanded.

## Checking evidence

Use fragment links for claim and evidence IDs. Highlight the destination row and keep keyboard focus visible.
Pin file and directory links to the analyzed commit. Encode path segments, including spaces, parentheses and fragment delimiters.
Use the appropriate routes for GitHub and GitLab. Leave unsupported references, metrics and patterns as text.

## Safety

Keep the report self-contained. Use inline CSS, the restrictive content security policy and no JavaScript.
Validate the JSON shape before rendering. Escape document values and show hidden Unicode characters as visible escapes.
Only embed a permitted SVG from the committed tree as a base64 image. Never inline SVG markup or fetch a logo.
Redaction suppresses the logo, repository name, remote, work links and profile links.
Never fetch a work link. Exclude unsafe destinations in both formats.

Run the checks from the skill folder. Inspect a narrow screen, desktop and print preview after layout changes.

```bash
node --test scripts/test/render.test.mjs scripts/test/validator.test.mjs
```
