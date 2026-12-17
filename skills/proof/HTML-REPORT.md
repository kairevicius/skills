# HTML report

Follow [the shared report order](REPORT-TEMPLATE.md). Inspect the generated page from the skill folder.

```bash
node scripts/render-proof.mjs fixtures/proof.example.json --stdout --html
```

## Layout

- Use the existing paper palette, system font and type tokens in `scripts/lib/render.mjs`. Reserve blue for evidence, links and measurements.
- Lead with the project, subject and work period. Keep secondary activity figures after the gaps.
- Use the available width of the reading column. Keep labels and headings legible without breaking words.
- Leave blank space for inactive calendar months in the chart. Omit the chart when only one month is present.
- Group each claim with its category and authorship. Label confidence as self-assessed.
- Keep tables on wide displays. On narrow screens, wrap each row into a readable block with its own references.
- Keep rows and skill groups together when printing. Preserve chart colors and suppress appended link destinations.

## Checking evidence

Use fragment links for claim and evidence IDs. Highlight the destination row and keep keyboard focus visible.
Pin file and directory links to the analyzed commit. Encode path segments, including spaces, parentheses and fragment delimiters.
Use the appropriate routes for GitHub and GitLab. Leave unsupported references, metrics and patterns as text.

## Safety

Keep the report self-contained. Use inline CSS, the restrictive content security policy and no JavaScript.
Validate the JSON shape before rendering. Escape document values and show hidden Unicode characters as visible escapes.
Only embed a permitted SVG from the committed tree as a base64 image. Never inline SVG markup or fetch a logo.
Redaction suppresses the logo, repository name, remote and profile links.

Run the checks from the skill folder. Inspect a narrow screen, desktop and print preview after layout changes.

```bash
node --test scripts/test/render.test.mjs scripts/test/validator.test.mjs
```
