# Blind placement comparisons

On December 22, 2026, two rounds followed the [blind comparison protocol](KIT.md) in Light mode.
Each round presented eight randomized pairs. One observer made the choices below. The session summary and the original PR supply the counts.
Counts refer to pairs. The original stimuli, assignment keys, and individual response sheets are unavailable in this checkout.

The midpoint uses blend 0.5. Full mass uses blend 1.

| Round | Comparison | Midpoint preferred | Full mass preferred |
|---|---|---:|---:|
| 1 | Single play triangle in a circle | 0 | 6 |
| 1 | Play triangle in a rounded square | 1 | 0 |
| 2 | Other asymmetric icons in circles | 5 | 1 |
| 2 | Chevron in a rounded square | 1 | 0 |

The table excludes identical controls. Both sides used the midpoint.
The [original session notes](https://github.com/kairevicius/skills/blob/3e8b2ebe4477f1f1fe19e28b2e0a665fa891755a/skills/optical-balance/EVIDENCE.md#L59-L88) report a right choice on the identical circular play pair in Round 1.
The second control repeated the bold arrow. Neither control counts toward a method preference.

## Round 1

The circular buttons covered sharp corners and radii of 12% and 22% of the visible width.
The comparisons included light and dark plates and button sizes of 56 pt and 36 pt.
The rounded square measured 56 pt with a 12 pt corner radius.

## Round 2

The midpoint won for filled fast-forward, the filled paper plane, the bold right arrow, and both stroked chevrons.
Reported separations were 0.72 pt for fast-forward, 0.77 pt diagonally for send, and 0.88 pt for the bold arrow.
Reply differed by 0.30 pt and the two chevrons by 0.16 pt each.
The curved reply arrow favored full mass.
Fast-forward, the paper plane, and the bold arrow showed the largest differences between placements.
The reviewer said the plane and bold arrow “could still be better centered” even at the midpoint.

**Side bias limits this round.** The midpoint appeared on the right in all seven non-tie comparisons.
The results cannot separate a preference for placement from a preference for the right side.
They leave open whether a smaller shift would work better for the plane and bold arrow.

## Decision

Use full mass for a single triangle in a circular button. Keep the midpoint elsewhere.
The [geometry and browser checks](../../skills/optical-balance/EVIDENCE.md#play-triangles-in-circles) explain when this equalizes the three rim gaps.
The reported choices do not establish a general preference across viewers.
For a repeat, balance sides within each comparison, retain identical controls, and archive the key with the stimuli.

## Follow-up render study

Run from the repository root with the optical-balance dependencies installed.

```bash
study="$(mktemp -d)/placement"
node tests/optical-balance/shape-study.mjs "$study"
```

The study renders 30 designs at two sizes in circles and squares. It compares blends 0, 0.25, 0.5, 0.75, and 1.
Zero centers the visible bounds. Padding can move those bounds away from the center of the file.
The arrow drawings are new examples. The symbols and logos come from the repository fixtures.
These drawings cannot reproduce the original blind sessions.

All 600 placements passed the 1% gate for their own blend. The largest error was 0.67%.
That gate checks whether the renderer applied the chosen rule. It cannot rank competing rules.

### Closest edge gap

The study measures the shortest distance from a visible pixel center to the plate edge.
It uses a 4× render and counts pixels with alpha at least 128 and a channel difference of at least 24 from the plate.
The table gives CSS pixels for the larger circles. The smaller circles showed the same direction of change for each example below.

| Artwork | Diameter | Blend 0.25 | Blend 0.5 | Blend 1 |
|---|---:|---:|---:|---:|
| Thin right arrow | 56 | 13.87 | 13.12 | 11.62 |
| Heavy arrowhead | 56 | 13.06 | 12.31 | 10.82 |
| Diagonal paper plane | 56 | 8.20 | 8.91 | 10.50 |
| Flag | 56 | 6.67 | 5.43 | 3.33 |
| Apple | 96 | 10.09 | 8.60 | 5.70 |
| PayPal | 96 | 12.88 | 11.61 | 9.60 |
| Shopify | 96 | 13.04 | 12.01 | 9.70 |

Moving toward full mass brought the arrow tails, flagpole, and Apple leaf closer to the rim.
The diagonal plane gained space. Its triangular appearance alone gives no reason to apply the play rule.
Compare 0.25 with 0.5 when a thin detail looks crowded. Keep 0.5 as the default pending human comparisons.

### Inspect or repeat

- `comparison.html` shows the rendered pixels at their CSS sizes. Switch artwork, container, and size. Toggle edge gaps to inspect the measurements.
- `measurements.json` contains the offsets, gaps, and errors for every render. Positive coordinates move right and down.
- `blind.png` contains 24 randomized pairs, including two identical controls. Display it at 840 × 928 CSS pixels, in row order.
- Keep `organizer-key.json` separate from the participant. Use the blank `results.csv` and follow the [protocol](KIT.md) before viewing the labeled comparisons.

No human responses were collected in this follow-up.
