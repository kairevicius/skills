# Blind preference test kit

This protocol lives in the repository. It is not part of the installed optical-balance skill and is not loaded during measurement.

## Scope

It does ONE thing: prepares a blind comparison of the heuristic with box and mass placement.
It supplies no participant results.

## Hard rules

1. Keep `organizer-key.json` away from participants and facilitators who present stimuli.
2. Show equal-size images on one light background. Disable scaling differences between pairs.
3. Preserve ties and negative judgments. Never infer responses from the measurement gates.
4. Obtain consent before collecting participant identifiers. Use anonymous codes.

## Workflow

### Phase 1: Generate

Run `cd skills/optical-balance/scripts && npm run kit -- /absolute/output/folder`.
The generator uses shipped MIT-licensed fixtures. It balances sides separately for midpoint versus box and midpoint versus full mass.
It assigns the extra side randomly for odd counts. Identical images are marked in the key and randomized separately.
For custom rounds, balance sides within each comparison using the same rule.
Archive the generated key with the stimuli so the assignment can be recovered.

### Phase 2: Present

Shuffle pair order separately for each participant.
Ask: “Which placement looks more centered: left, right, or equal?”
Do not identify the method or show measurement scores.
Keep viewing distance, zoom, and display theme constant; record them with the session.

### Phase 3: Record

Use the generated `results.csv` template.
Leave unanswered cells empty. Record optional confidence and comments verbatim.
Select participant count and stopping rules before examining responses.

### Phase 4: Analyze

Decode assignments only after collection ends.
Report sample size, ties, preferences, uncertainty, and fixture-level disagreements.
Keep repeated judgments from one observer grouped in analysis.

## Decision points

Symmetric fixtures may produce ties. Keep them as controls.
The kit tests centering preference only. Sizing and photo-framing preferences need separate stimuli.

## Verification gates

Check that every pair uses the same canvas dimensions and light background.
Before presentation, have the organizer verify that side counts differ by at most one per comparison, excluding identical controls.
Verify that each response maps to one archived key entry.
No measurement gate substitutes for a participant response.

## Known limits

These icons cannot establish general preference across logos, typefaces, photos, or themes.
The method remains a heuristic until independent evidence supports broader claims.
The [December session notes](EVIDENCE.md) document a side imbalance in a custom round.

## Files

- `skills/optical-balance/scripts/preference-kit.mjs`: stimuli and blank results generator.
- `skills/optical-balance/fixtures/validation/manifest.json`: fixture identities and license.
- Generated `organizer-key.json`: concealed assignments.
- Generated `results.csv`: empty participant results template.
