# Markdown report

The renderer owns the exact wording. Inspect the example from the skill folder with this command.

```bash
node scripts/render-proof.mjs fixtures/proof.example.json --stdout --md
```

## Reading order

- Lead with the project name or repository name. Use the subject’s name as the title when redacted.
- Name the subject once in the header. Preserve the headline’s spelling, punctuation and capitalization.
- Show the work period near the byline. Keep counts in Git evidence and scope.
- Describe the project and the subject’s part in it. Show only supplied facts.
- Give each selected contribution a title, an observable result and any confirmed links to public work.
- Use the supplied title, then an existing capability, skill or category for older documents.
- Keep the contribution numbers, claim IDs and evidence IDs connected under Git evidence and scope.
- Preserve the authorship paragraph when supplied. Otherwise report only detected trailers and their limits.
- Give the relevant gaps after Sources. Never infer a weakness from missing data.
- Include full references and descriptions in Markdown. Link supported forge references only when the repository is disclosed.
- Put verification instructions and repository details after Sources. Include the selected window, generation date and version.
- Count author emails separately from people. Omit rankings.
- Connect tools to evidence and capabilities to claims. Describe the strength of the evidence. Label confidence as an estimate.
- Close with generator, pinned commit and supplied provenance notes. Never attest to verification.

## Text and privacy

Turn document strings into plain inline text. Escape markup, hidden characters and table delimiters.
Keep the repository, profile and logo out of redacted reports. Paths, commit hashes and subject names still appear.
Review the JSON separately for author email addresses.

Run the shared rendering checks from the skill folder.

```bash
node --test scripts/test/render.test.mjs scripts/test/validator.test.mjs
```
