# The method

This file explains the formulas behind `scripts/lib.mjs`. `SKILL.md` defines the terms. The code is the source of truth: if this file and `lib.mjs` disagree, `lib.mjs` is correct, and this file needs an update.

## One pass over the pixels

The script reads a raster. It rasterizes vector input first, at a 1024px longest edge. Browser rasterization can differ. For each pixel with alpha above the trimming threshold:

```
luma         = 0.299 R + 0.587 G + 0.114 B       Rec. 601
contrast     = min(1, hypot(luma contrast, OKLab chroma distance / 0.25))
             skip the pixel when contrast ≤ 0.02 (it is background)
mass weight  w = alpha × contrast²               for position
size weight  s = alpha × contrast                for size
```

Contrast combines Rec.601 luma contrast with OKLab chroma distance; it does not use OKLab lightness.

The conversion follows [the OKLab reference](https://bottosson.github.io/posts/oklab/), after linearising sRGB.

OKLab chroma distance is `sqrt((a − background a)² + (b − background b)²)`.
Luminance contrast remains `abs(luma − background luma) / 255`.
The 0.25 normalisation is a heuristic scale, not measured human preference.
Reproduce it with `node --test scripts/v2-test.mjs`; the saturated-orange test checks the resulting weight.
Neutral colours have zero chroma, so greyscale weights stay unchanged.
Alpha multiplies each weight; flattened pixels use their composited colour.
Ink classification, crop, background detection, warnings, and photo tolerance use unscaled `hypot(luma contrast, OKLab chroma distance)`.
Weights and the colour faint-ink split use the scaled metric.

Position and size need different weights:

- **Position uses contrast squared.** At half contrast, a pixel gets a quarter of the weight. So a faint accent hangs below the strong ink and does not pull it. On a mark with one contrast, the weights are equal, and the result is the alpha centroid.
- **Size uses linear contrast.** The squared form turns differences in color into differences in size. With it, a coral wordmark would measure a third smaller than a black wordmark of the same shape.

The background threshold of 0.02 lets background pixels be excluded; translucent edges still change after compositing. Without it, a white background in the file pulls every centroid toward the box center.

## The visual center

```
alpha centroid   Σ(alpha · p) / Σ alpha
mass centroid    Σ(w · p) / Σ w
faint-ink share  Σ alpha where contrast < 0.6  ÷  Σ alpha
mass             both colour and luma faint shares ≤ 1/3 ? mass centroid : alpha centroid
extent center    center of the ink box (alpha ≥ 128)
                 bounds integrated across contrast 0.3–0.5 while discounted
visual center    extent + blend × (mass − extent)
                 blend is CENTER_BLEND (0.5) by default
                 blend is CIRCLE_PLAY_BLEND (1) for a play triangle in a circle
offset           box center − visual center      positive y moves down
```

`centerBlend({ shape, play })` returns the blend to use. The script does not infer a triangle from filenames or pixels. Pass `play: true` with `shape: "circle"`, or pass `--blend` yourself.

The two readings fail in opposite directions against straight edges:

- The extent center ignores where the weight is. A triangle on its box center looks low.
- The mass centroid ignores where the shape ends. A triangle on its mass centroid looks high.

For a triangle against a rectangle or rounded square, the two errors are almost equal, so the midpoint is the answer. In exact terms, the mass centroid of a solid triangle is a third of its height above its base. Its box center is at half its height. So, from box centering, the mass centroid moves the triangle up by a sixth of its height. The visual center at blend 0.5 moves it up by a twelfth.

Against a circular rim, all three vertices face a curve rather than two straight vertical edges. Equal rim clearance is the circumcenter, which is the mass centroid of the triangle, so blend is 1. That reading matches Diego Haz's `(W − 2r)/6` to within 0.01 of the source unit on a sharp play triangle (`r = 0`). Reproduce it with `cd scripts && node --test --test-name-pattern="sharp play triangle" test.mjs`. Pixel mass still applies when the viewBox is padded, the path is stroked, the corners are rounded, or the triangle is not equilateral. Keep blend 0.5 for non-triangle marks in circles.

**The accent discount** checks both luma and colour faint shares on the `mass` line. It is for an accent, not for a second tone. When faint ink is more than 1/3 of the ink, the eye reads it with the rest of the mark. A discount would then move the whole mark toward the darker tone.

**The ink box** counts only pixels that are at least half opaque. Resampling leaves almost transparent pixels at the edges, and their color is noise after unpremultiplication. If the ink box counted them, it would grow to the edge of an accent that the mass centroid just discounted.

**Fallbacks:**

1. If the faint-ink share is above 1/3, or no pixel has weight, the mass is the alpha centroid.
2. If no ink is measurable, measurement fails clearly.

## Open navigation chevrons

The explicit `chevron` option changes the horizontal placement target. It leaves the visual center, vertical target, and size calculation unchanged.
Use it only for a single open left or right chevron. The script does not infer a direction from filenames or pixels.

```
shiftX = direction × extentBox.height / 16        right +1, left −1
offset.x = box.x + shiftX − visual.x
offset.y = box.y − visual.y
```

The reference adjustment was one CSS pixel toward the tip for a measured extent height of 16 CSS pixels.
This proportion follows the visible stroke as it scales. File padding and button size do not set the shift.
The multiplier is a design preference from the reviewed example. The [stroke tests](EVIDENCE.md#open-navigation-chevrons) check implementation and rendering.

`place` measures the flattened, box-centered render, accounts for whole-pixel placement, and clamps the move to available room.
It measures the final render again. Both `place` and `check` use the existing tolerance against the selected target.
`chevron.boxErrorPct` retains the ordinary distance to the box center on that same image.
`chevron.shiftX` uses CSS pixels in `place` and image pixels in `measure` and `check`.

## Play triangles in circular containers

The explicit `play` option selects `CIRCLE_PLAY_BLEND` when the container shape is a circle. It leaves size calculation unchanged.
Use it only for a single triangular or play-style icon in a circular plate (`rounded-full`, `border-radius: 50%`, or `--shape circle`).
The script does not infer a triangle from filenames or pixels.

`--play` on `place` requires `--shape circle`. Pass the same `--play` to `check`.
`--blend` still overrides the selected value, so a comparison of 0.5 against 1.0 stays possible.
`--play` without a circle, and `--play` on `strip`, `tile`, or `frame`, is rejected.

A circular container is masked before measurement, as before. Blend 1 then places the mass centroid on the plate center.
See [the blend tests](EVIDENCE.md#play-triangles-in-circular-buttons) for the preference counts and the 0.01 source-unit match.

## The perceived size

```
visual size      √ Σ s
perceived size   √( visual size × ink height )
baseline         min( row height ÷ ink height , max width ÷ ink width )
baseline perceived size = perceived size × baseline
correction       target perceived size ÷ baseline perceived size  (default)
```

`equalize` works in three steps:

1. It fits each element to the row: the baseline is the scale that fits its ink box in the row height and the maximum width.
2. It picks a target. `fit` is the smallest baseline size, so no element grows past its cell. `median` is the median. A file name makes that element the anchor, for example the keyline square of an icon set.
3. It scales each element by the correction. Without `--grow`, a correction above 1 stays at 1, and the output marks that row as clamped.

The default uses perceived size directly, including unequal width-limited baseline heights.
`strip` renders these sizes, then corrects each render toward the same rule, at the `--strength` and `--metric` given.
If the default fit still misses the gate, it tries the adjacent whole-pixel file height toward the goal for each non-anchor.
It preserves the fit anchor and rejects candidates outside the height or width limits.
It keeps the combination with the smallest spread among these choices. The flattened strip still decides the result.
Reproduce the rounding case with `cd scripts && node --test --test-name-pattern="small strip" v2-test.mjs`.

Browsers can round a fractional image height before drawing it.
The fixed-cell styles use the measured device dimensions and scale the image down around its top left corner.
They round the center in device pixels and subtract the crop origin for exported PNGs.
Run `cd scripts && npm run test:browser` to check the resulting screenshots.

The size gate always reads perceived size. A row at another power or metric is not equalized to it, and `strip` says so.
The historical power 0.5 has an exact meaning at equal baseline heights. When all elements start at one ink height, the correction makes their perceived sizes equal. Perceived size gives the mass and the extent equal weight, as the visual center does. A power of 1 makes the ink areas equal, and that goes too far, because it ignores the extent.

## Offsets and the clamp

Apply the offset as a translation of the element. Clamp the applied offset so that the artwork stays inside its safe area. A strongly skewed mark could otherwise move past the edge of its container.

A clamp can stop a correction completely. A wordmark that fills the width of its art box cannot move horizontally. Leave free space in the art box on the axis that needs a correction.

## Why zero is not reachable

A rendered element never lands exactly on the center. There are three causes:

1. **Whole pixels.** Placement uses integer coordinates, so up to half a pixel of each offset rounds away.
2. **Edge pixels.** An anti-aliased edge pixel is part artwork and part background. After compositing, its contrast changes, so the visual center of the output moves a small distance from the measurement of the artwork. You can correct this cause: measure the output, move it by the residual, and repeat until the position stops changing. `renderTile` and `renderFrame` do this.
3. **The clamp.** An element that fills its safe area cannot move on that axis.

So the gate is a tolerance (1% or less off center), not zero. A residual below one pixel is smaller than the pixel grid can show.

## The constants

| constant | value | controls | set by |
|---|---|---|---|
| `BACKGROUND_CONTRAST` | 0.02 | which pixels are background | an opaque export must measure like a transparent one |
| `EXTENT_ALPHA` | 128 | which pixels set the ink box | half opaque, so edge pixels from resampling cannot grow the box |
| `ACCENT_CONTRAST` | 0.6 | which ink is faint | legacy luma minority guard; retained for two-tone marks, independently of chroma promotion |
| `ACCENT_MAX_SHARE` | 1/3 | when faint ink stops being an accent | the lighter PayPal blue is 41% of its mark and must keep its full weight |
| `CENTER_BLEND` | 0.5 | default visual-center mix of extent and mass | against straight edges, box centering and mass centering miss a triangle by almost equal amounts in opposite directions |
| `CIRCLE_PLAY_BLEND` | 1 | play triangle in a circular container | equal rim clearance is the mass centroid; `centerBlend({ shape: "circle", play: true })` returns this value |
| size power | 0.5 | how strongly a set is equalized | it makes perceived sizes equal at one ink height; the icon-set calibration in [EVIDENCE.md](EVIDENCE.md) checks the equation, not human preference |
| `DEFAULT_RASTER_EDGE` | 1024px | the raster size of vector input | a fixed size, so that one SVG always gives one result; no experiment set this value |

The colour snapshot test measures the Amazon and PayPal artwork. See [EVIDENCE.md](EVIDENCE.md) for the commands.

## Output contracts

`visualSize` and `sizes.contrast` both mean linear-contrast visual size.
`massArea` and `sizes.mass` use squared contrast for diagnostic comparisons.
No successful measurement contains a non-finite number. Blank input fails.
Circle placement is measured after masking. Strip gates read pixels from the flattened output.
`--max-width` applies during initial sizing and refinement, including with `--grow`.
A clamped median or named target can fail; report incompatible constraints instead of claiming equalization.
The sharp edge at one-third is retained and tested numerically. Smooth weighting remains an experiment.

Reproduce constants and contracts with `cd scripts && npm test`.
This is an implementation check, not independent perceptual validation.

Measurement and cropping exclude alpha at or below 10/255 to reject invisible resampling noise.
Reproduce the faint-input regression with `cd scripts && node --test v2-test.mjs`.


## Colour revision checks

Extent bounds are averaged over thresholds from 0.3 to 0.5, rather than switching at 0.6.
This is a heuristic transition band, checked against both orange Amazon variants on white and cream.
It is not a human calibration. Run `cd scripts && npm test` to reproduce those checks.
The 0.6 split remains a minority guard, with separate luma and colour shares.
Both shares must stay below one third before discounting; chroma cannot promote a second tone out of this guard.
This preserves PayPal and prevents symmetric Mastercard from acquiring a large colour-driven translation.
Run `node tests/optical-balance/colour-test.mjs` from the repository root for the logo snapshots.
Grey weights remain identical; mixed-grey extent bounds can change inside the transition band.
No archived validation readings were changed. The mixed-grey test records its intentional extent shift.
Flattened colour edges do not scale chroma linearly with alpha; measure their composited RGB directly.
Run `cd scripts && node --test --test-name-pattern="colour compositing" v2-test.mjs` for an explicit flattened-pixel contract.
Yellow on white and blue on black can still receive large weights. Human colour preferences remain unvalidated.
