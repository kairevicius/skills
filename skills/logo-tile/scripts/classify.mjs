/**
 * Decide which of the five bake verdicts a logo file gets. Pure measurement: it reads
 * pixels and returns a verdict with the numbers that decided it.
 *
 *   cover        opaque to its own edge: it already fills its frame
 *   disc         a circular badge on transparent corners: it is its own background
 *   plate_light  floats on transparency and reads on white (the default)
 *   plate_dark   floats on transparency and is mostly too light for white
 *   unbaked      the bytes do not decode: keep them as they are
 */
import { readFileSync } from "node:fs";
import sharp from "sharp";

/** Raster edge used for vector input, so an SVG measures like the bitmap a browser paints. */
export const RASTER_EDGE = 512;
/** A pixel counts as opaque from this alpha (0 to 1). */
export const OPAQUE = 0.98;
/** A pixel counts as transparent up to this alpha. */
export const TRANSPARENT = 0.02;
/** A visible pixel is legible on white when its luma differs from white by at least this much (0 to 1). */
export const LEGIBLE_ON_WHITE = 0.3;
/** A mark is plated light when at least this share of its visible ink is legible on white. */
export const LIGHT_PLATE_SHARE = 0.5;
/** A disc fills at least this much of its box in each direction. */
export const DISC_SPAN = 0.95;

/** Decode to straight RGBA. Returns null when the bytes are not an image. */
export async function decode(input) {
    const bytes = typeof input === "string" ? readFileSync(input) : input;
    try {
        const meta = await sharp(bytes, { density: 384 }).metadata();
        if (!meta.width || !meta.height) return null;
        let image = sharp(bytes, { density: 384 }).ensureAlpha();
        if (meta.format === "svg") {
            const edge = Math.max(meta.width, meta.height);
            image = image.resize(Math.round((meta.width / edge) * RASTER_EDGE), Math.round((meta.height / edge) * RASTER_EDGE), { fit: "fill" });
        }
        const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
        return { data, width: info.width, height: info.height, format: meta.format };
    } catch {
        return null;
    }
}

const round = (n, digits = 3) => Math.round(n * 10 ** digits) / 10 ** digits;

/** The measurements behind a verdict. All shares are 0 to 1. */
export function measureArtwork({ data, width, height }) {
    const a = (x, y) => data[(y * width + x) * 4 + 3] / 255;
    // The middle half of each side. A corner may be rounded away; the middle of a side may not.
    let edgeCount = 0;
    let edgeOpaque = 0;
    const edge = (x, y) => { edgeCount++; if (a(x, y) >= OPAQUE) edgeOpaque++; };
    for (let x = Math.floor(width / 4); x < Math.ceil((width * 3) / 4); x++) { edge(x, 0); edge(x, height - 1); }
    for (let y = Math.floor(height / 4); y < Math.ceil((height * 3) / 4); y++) { edge(0, y); edge(width - 1, y); }

    let minX = width, minY = height, maxX = -1, maxY = -1;
    let visible = 0, legible = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            const alpha = data[i + 3] / 255;
            if (alpha < 0.5) continue;
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
    }
    for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3] / 255;
        if (alpha <= TRANSPARENT) continue;
        const luma = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
        visible += alpha;
        if (1 - luma >= LEGIBLE_ON_WHITE) legible += alpha;
    }
    const inkWidth = maxX >= minX ? (maxX - minX + 1) / width : 0;
    const inkHeight = maxY >= minY ? (maxY - minY + 1) / height : 0;

    // Circle fit: the inscribed circle is opaque inside and transparent outside.
    const r = Math.min(width, height) / 2;
    const cx = width / 2, cy = height / 2;
    let inside = 0, insideOpaque = 0, outside = 0, outsideClear = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
            if (d <= 0.95 * r) { inside++; if (a(x, y) >= OPAQUE) insideOpaque++; }
            else if (d >= 1.03 * r) { outside++; if (a(x, y) <= TRANSPARENT) outsideClear++; }
        }
    }
    return {
        width,
        height,
        edgeOpaque: round(edgeOpaque / edgeCount),
        inkWidth: round(inkWidth),
        inkHeight: round(inkHeight),
        legibleOnWhite: visible ? round(legible / visible) : 0,
        circleInside: round(insideOpaque / Math.max(1, inside)),
        circleOutside: round(outsideClear / Math.max(1, outside)),
        visible: visible > 0,
    };
}

/** The verdict for the measurements, with the rule that fired. */
export function verdictFor(m) {
    if (!m.visible) return { verdict: "unbaked", rule: "no visible pixels, so there is nothing to bake" };
    const square = Math.abs(m.width - m.height) / Math.max(m.width, m.height) <= 0.05;
    if (square && m.inkWidth >= DISC_SPAN && m.inkHeight >= DISC_SPAN && m.circleInside >= 0.9 && m.circleOutside >= 0.98) {
        return { verdict: "disc", rule: `the ink spans ${pct(m.inkWidth)} by ${pct(m.inkHeight)} of the box and fits its inscribed circle` };
    }
    if (m.edgeOpaque >= 0.98) return { verdict: "cover", rule: `${pct(m.edgeOpaque)} of the middle half of each side is opaque, so the artwork fills its own frame` };
    if (m.legibleOnWhite >= LIGHT_PLATE_SHARE) return { verdict: "plate_light", rule: `${pct(m.legibleOnWhite)} of the visible ink is legible on white` };
    return { verdict: "plate_dark", rule: `only ${pct(m.legibleOnWhite)} of the visible ink is legible on white` };
}

const pct = (n) => `${Math.round(n * 100)}%`;

/** Classify a file path or a Buffer. */
export async function classify(input) {
    const image = await decode(input);
    if (!image) return { verdict: "unbaked", rule: "the bytes do not decode as an image", measurements: null };
    const measurements = measureArtwork(image);
    return { ...verdictFor(measurements), measurements, format: image.format };
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const file = process.argv[2];
    if (!file) { console.error("usage: node classify.mjs <logo file>"); process.exit(2); }
    console.log(JSON.stringify(await classify(file), null, 2));
}
