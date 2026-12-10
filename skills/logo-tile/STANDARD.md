# The logo tile standard

This file is the decision record. `SKILL.md` says how to apply it. The scripts implement the verdicts. If this file and `scripts/classify.mjs` disagree, the script is correct, and this file needs an update.

The standard comes from the company logo tile I wrote for Well. The artwork classes below are the ones its fetch chain produced.

## The rule

Every stored logo is baked once, when its bytes are first ingested, into a square 256px PNG. The tile is opaque, except a disc, which keeps its transparent corners. The bake stores its verdict beside the tile, and the render reads it. Five verdicts cover every artwork the fetch chain produces.

| verdict | what the bake does | applies when |
|---|---|---|
| `cover` | passes the artwork through full-bleed | it already fills its own frame, like an opaque brand tile |
| `plate_light` | composites the mark on a white plate, optically centered | the mark floats on transparency and reads on white. The default |
| `plate_dark` | composites it on a black plate instead | the mark is essentially white and would vanish on white |
| `disc` | keeps the circle full-bleed, transparent corners, no plate | the artwork is a circular badge, so it is its own background |
| `unbaked` | keeps the original bytes untouched | the input cannot be decoded, so logo availability never regresses |

The render draws the file full-bleed and reads one stored fact for each asset, the verdict. It never inspects the artwork.

## The shape

People stay circles. Organisations stay rounded squares: 8px corners from 24px up, 4px at 16px, where an 8px radius would read as a circle.

A disc is the one organisation tile whose silhouette is the circle itself. Its container and its edge are full-round. A person avatar is unchanged by this standard.

## Artwork classes

Each row is one real artwork class the fetch chain produced.

| class | example | verdict | why |
|---|---|---|---|
| opaque brand tile | a music app's green tile | `cover` | nothing to fix |
| pure black box | a deploy platform's 180px mark | `cover` | the box is in the file. Only the edge separates it from a dark surface |
| transparent, mostly legible on white | a payments mark, 96% legible | `plate_light` | it would vanish on a dark surface |
| transparent, dark | an AI lab's mark | `plate_light` | the same, on a dark surface |
| transparent, all white | the same mark from a dark-theme source | `plate_dark` | it would vanish on white |
| circular badge | a card network's badge | `disc` | its own background |
| dark wordmark with a faint accent | a retailer's wordmark and smile | `plate_light` | the eye centers the wordmark, and the accent hangs below |
| a tiny favicon | a 32px or smaller icon | `cover` | upscaled, and the softness is the source's |
| no source | nothing | initials | the product draws them. No asset is stored |

Four of nine are rebuilt: the marks that float on transparency get a plate and optical centering. Four arrive usable, and the bake only resizes them. One never arrives.

No row shows `unbaked`, because that verdict stores the original bytes. A tile for it would show the source file, not the standard.

## Optical centering

A mark centered on its bounding box can still look off center, because the eye centers the ink, not the box. The bake places each plated mark by its visual center, as the optical-balance skill measures it, under two bounds. Each exists because it was broken once.

| rule | why |
|---|---|
| Discount a faint accent, so it hangs off the mark instead of dragging it off center | an orange smile under a wordmark, counted at full weight, leaves the wordmark visibly high |
| Discount it only while that faint ink stays a minority of the mark | a payments mark's lighter blue is 57% of its ink. It is half the mark, not an accent. Discounting it swung the logo right and cropped the descender |
| Spend the artwork's slack inside the art box and no more | without the bound the correction ate the whole margin and pushed the mark flush to the tile edge |

An equal-contrast mark reduces to the plain mass centroid, so a single-tone logo is untouched either way.

## The edge

A brand tile in its own black is invisible against a dark surface. The mark floats and the tile has no shape. A white plate has the same problem on a white surface. The render gives every tile a one-pixel edge in a low-emphasis divider color. The initials fallback takes the same edge, so a list stays even.

The edge is inset, so a tile paints exactly its declared size. A 16px tile stays 16px. An outer ring paints 18px, eats a pixel of every gap, and is clipped by any overflow-hidden parent, which most table cells are.

Covering the outermost pixel row costs nothing, because on a baked tile that row is never artwork. It is plate on a plated mark, brand ground on an opaque tile, and the antialiased rim on a disc.

The asset carries no edge. The render draws it at whatever radius the avatar takes at its size, which a baked stroke could never track.

In code it is an outline with a negative offset:

```css
outline: 1px solid var(--divider-low);
outline-offset: -1px;
```

- **Not a border.** A border shrinks the image under `box-sizing: border-box`.
- **Not an inset shadow.** An inset shadow on the container paints below the full-bleed image and vanishes.
- **An outline** paints above the image and follows the radius.

The edge traces the tile's own silhouette. A disc is a circle with transparent corners, so its edge is full-round and sits on the rim. A rounded-square edge would draw a box around a round logo and pull away from the artwork at four corners.

## Judging a set

Consistency is judged in lists, not on single avatars. Check the set at the list size, 32px in the standard, stacked as the product stacks them. Then check it at the table size, 16px. At 16px a plate, a padding, and a ring have almost no pixels to work with. The standard has to survive that row.

## Measurements in `scripts/`

The verdict rules use these constants, all in `scripts/classify.mjs`:

| constant | value | decides |
|---|---|---|
| `OPAQUE` | 0.98 alpha | a pixel counts as opaque |
| `TRANSPARENT` | 0.02 alpha | a pixel counts as transparent |
| `LEGIBLE_ON_WHITE` | 0.3 luma gap | a pixel reads on white |
| `LIGHT_PLATE_SHARE` | 0.5 of the visible ink | white plate or black plate |
| `DISC_SPAN` | 0.95 of the box | the ink fills a disc's box |

They are heuristics. `LEGIBLE_ON_WHITE` reproduces the 96% legible figure for the payments mark in the table above. Test a change against that logo first.
