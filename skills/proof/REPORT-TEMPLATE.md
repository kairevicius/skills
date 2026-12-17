# Markdown report

The renderer owns the exact wording. Inspect the example from the skill folder with this command.

```bash
node scripts/render-proof.mjs fixtures/proof.example.json --stdout --md
```

## Reading order

- Lead with the project name or repository name. Use the subject’s name as the title when redacted.
- Name the subject once in the header. Preserve the headline’s spelling, punctuation and capitalization.
- Give the dates of the work, authored commit count and number of files touched.
- Describe the project and the subject’s part in it. Show only supplied facts.
- Present each full claim once under Contributions. Keep its references beside it.
- Preserve the authorship paragraph when supplied. Otherwise report only detected trailers and their limits.
- Give the relevant gaps before Sources. Never infer a weakness from missing data.
- Include full references and descriptions in Markdown. Link supported forge references only when the repository is disclosed.
- Put verification instructions and repository details after Sources. Include the selected window, generation date and version.
- Count author emails separately from people. Omit rankings.
- Connect tools to evidence and capabilities to claims. Label skill levels and confidence as self-assessed.
- Close with generator, pinned commit and supplied provenance notes. Never attest to verification.

## Text and privacy

Turn document strings into plain inline text. Escape markup, hidden characters and table delimiters.
Keep the repository, profile and logo out of redacted reports. Paths, commit hashes and subject names still appear.
Review the JSON separately for author email addresses.

Run the shared rendering checks from the skill folder.

```bash
node --test scripts/test/render.test.mjs scripts/test/validator.test.mjs
```
