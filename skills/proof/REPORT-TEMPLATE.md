# Markdown report

The renderer owns the exact wording. Inspect the example from the skill folder with this command.

```bash
node scripts/render-proof.mjs fixtures/proof.example.json --stdout --md
```

## Reading order

- Title the page with the project name, falling back to the repository name. Use the subject's name when redacted.
- Start the byline with the subject's name. Preserve the headline's spelling, punctuation and capitalization.
- Give the activity dates, selected window, generation date and version. Count author emails separately from people. Omit rankings.
- Explain how to check the proof and which results still require judgment.
- Describe the project before the subject's contribution. Show only supplied project facts.
- Group short claims by skill. Fall back to the full claim. End each bullet with its evidence IDs.
- Explain that bars represent self-assessed evidence strength. Use the score bands in [the schema](schema/proof.schema.json).
- Show the stack with evidence IDs and authored capabilities with claim IDs. Omit empty sections.
- Preserve the authorship paragraph when supplied. Otherwise report only detected trailers and their limits.
- Give the relevant gaps before the claims and evidence registers. Never infer a weakness from missing data.
- Include full references and descriptions. Link supported forge references only when the repository is disclosed.
- Close with generator, pinned commit and supplied provenance notes. Never attest to verification.

## Text and privacy

Turn document strings into plain inline text. Escape markup, hidden characters and table delimiters.
Keep the repository, profile and logo out of redacted reports. Paths, commit hashes and subject names still appear.
Review the JSON separately for author email addresses.

Run the shared rendering checks from the skill folder.

```bash
node --test scripts/test/render.test.mjs scripts/test/validator.test.mjs
```
