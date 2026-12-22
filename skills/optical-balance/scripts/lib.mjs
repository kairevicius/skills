/**
 * Optical alignment core: measure where the eye sees an element's center and
 * how large it reads, then place or scale it from those numbers.
 *
 * Every function works on a raster. Browsers can round CSS sizes and paint SVG
 * edges differently, so check the final layout separately.
 */
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const positive = (n, name) => { if (!Number.isFinite(n) || n <= 0) throw new Error(`${name} must be positive and finite`); };

/** Rec.601 luma of an sRGB pixel, 0..255. */
export const luminance = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

const linearRgb = Array.from({ length: 256 }, (_, v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

function chroma(r, g, b) {
    if (r === g && g === b) return { a: 0, b: 0 };
    const linear = v => linearRgb[v] ?? (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    const R = linear(r), G = linear(g), B = linear(b);
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const t = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    return { a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * t,
        b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * t };
}

function contrastReader(background) {
    const color = typeof background === "number" ? { r: background, g: background, b: background } : background;
    if (!color || [color.r, color.g, color.b].some(v => !Number.isFinite(v) || v < 0 || v > 255)) throw new Error("invalid background luminance or RGB");
    const lum = typeof background === "number" ? background : luminance(color.r, color.g, color.b);
    const bg = chroma(color.r, color.g, color.b);
    const cache = new Map();
    return (r, g, b, scale = 1) => {
        const key = r * 65536 + g * 256 + b;
        let contrast = cache.get(key);
        if (!contrast) {
            const c = chroma(r, g, b);
            contrast = {
                luma: Math.abs(luminance(r, g, b) - lum) / 255,
                chroma: Math.hypot(c.a - bg.a, c.b - bg.b),
            };
            cache.set(key, contrast);
        }
        return Math.min(1, contrast.chroma === 0 ? contrast.luma : Math.hypot(contrast.luma, contrast.chroma / scale));
    };
}

export function inkContrast(r, g, b, background) {
    return contrastReader(background)(r, g, b);
}

export function perceptualContrast(r, g, b, background) {
    return contrastReader(background)(r, g, b, 0.25);
}

function softBounds(values, first, last) {
    const low = 0.3, high = 0.5;
    const maximum = values.reduce((m, c) => Math.max(m, c), 0);
    const bound = (start, end, step) => {
        let result = start, seen = 0;
        for (let i = start; i !== end; i += step) {
            seen = Math.max(seen, values[i]);
            const share = Math.max(0, Math.min(high, maximum) - Math.max(low, seen)) / (high - low);
            result += step * share;
        }
        return result;
    };
    return [bound(first, last, 1), bound(last, first, -1)];
}

/**
 * Ink below this contrast against the background is a candidate accent: the
 * eye registers it, but faintly next to the mark's dominant tone.
 */
export const ACCENT_CONTRAST = 0.6;
/**
 * The accent discount applies only while faint ink stays a minority of the
 * mark. Above this share it is a second tone the eye reads together with the
 * first, and discounting it swings the whole mark off center (PayPal's two
 * blues), instead of letting an accent hang off the mass (Amazon's smile).
 */
export const ACCENT_MAX_SHARE = 1 / 3;
/**
 * How far the visual center moves from the extent center toward the mass
 * centroid. A circle alone cannot distinguish a play icon from an arrow.
 */
export const CENTER_BLEND = 0.5;
/** Full mass gives equal clearance for a uniform equilateral triangle with equal corner radii. */
export const CIRCLE_PLAY_BLEND = 1;

/**
 * Blend of extent toward mass for the visual center.
 * Rectangular and rounded-square containers, and non-triangle marks in
 * circles, use `CENTER_BLEND`. A single triangular play-style icon in a
 * circular container uses `CIRCLE_PLAY_BLEND`. The script does not infer
 * a triangle from filenames or pixels; the caller passes `play`.
 */
export function centerBlend({ shape = "rect", play = false } = {}) {
    if (!["rect", "circle"].includes(shape)) throw new Error("unknown shape");
    if (play !== true && play !== false) throw new Error("play must be true or false");
    return play && shape === "circle" ? CIRCLE_PLAY_BLEND : CENTER_BLEND;
}
/** Longest edge, in px, an SVG is rasterized to before measuring. */
export const DEFAULT_RASTER_EDGE = 1024;
/** Alpha pixels at or below this are treated as margin when cropping to the ink. */
const TRIM_THRESHOLD = 10;
/** Ink whose strongest pixel is below this contrast is barely visible on the background. */
const LOW_CONTRAST = 0.15;
/** Share of an opaque border that must match one color for that color to be the image's own background. */
const BORDER_UNIFORM = 0.6;
/**
 * A pixel within this contrast of the background is background, not ink, so
 * an opaque export measures correctly against its real background: the plate
 * pixels neither pull the alpha centroid to the box center nor count as faint
 * ink for the accent guard.
 */
export const BACKGROUND_CONTRAST = 0.02;
/**
 * A pixel at least this opaque defines extent. Resampling leaves nearly
 * transparent fringe pixels whose colour is noise after unpremultiplying, and
 * a box that included them would stretch to the fringe of a discounted accent.
 */
export const EXTENT_ALPHA = 128;

const NAMED = { white: "#ffffff", black: "#000000", transparent: null };

/**
 * Parse a background given as a luminance ("255"), a hex color ("#1a1a1a"),
 * or "white" / "black". Returns { r, g, b, lum }.
 */
export function parseColor(input) {
    if (input === undefined || input === null || input === "") return parseColor("255");
    const s = String(input).trim().toLowerCase();
    if (s in NAMED && NAMED[s]) return parseColor(NAMED[s]);
    if (s === "auto") throw new Error("auto reads a file's own backdrop, so it works only as --bg for measure, check, and equalize. Give the colour here");
    // A bare number is always a luminance. A hex colour made of digits needs its #, as in '#111'.
    if (/^\d+(\.\d+)?$/.test(s)) {
        const v = Number(s);
        if (!Number.isFinite(v) || v > 255) throw new Error(`"${input}" is a bare number, so it is read as a luminance, which must be 0..255. Write a hex colour with a leading #`);
        return { r: v, g: v, b: v, lum: v };
    }
    const hex = s.replace(/^#/, "");
    const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
    if (!/^[0-9a-f]{6}$/.test(full)) throw new Error(`Cannot parse color "${input}" (use a luminance 0..255 or #rrggbb)`);
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return { r, g, b, lum: luminance(r, g, b) };
}

const toHex = ({ r, g, b }) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** Raw RGBA pixels of a PNG buffer. */
export async function toRaw(png) {
    const { data, info } = await sharp(png, { failOn: "none" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
}

/**
 * Load an image file as a PNG buffer plus raw pixels. An SVG is rasterized so
 * its longest edge is `maxEdge`. `trim` crops to the visible ink against `bg`,
 * the background the element renders on: an opaque tile that contrasts with the
 * background is kept whole, and padding that matches the background is removed.
 * `full` is the size before the crop, so a caller can scale the file as placed.
 */
export async function loadRaster(file, { maxEdge = DEFAULT_RASTER_EDGE, trim = false, bg = "255", fg } = {}) {
    positive(maxEdge, "maxEdge");
    if (fg !== undefined) {
        const color = toHex(parseColor(fg));
        const bytes = await readFile(file);
        if (bytes.toString().includes("<svg")) file = Buffer.from(bytes.toString().replace(/currentColor/gi, color));
    }
    const meta = await sharp(file, { failOn: "none" }).metadata();
    const pipeline = meta.format === "svg"
        ? sharp(file, { failOn: "none", density: (72 * maxEdge) / Math.max(meta.width || 1, meta.height || 1) })
        : sharp(file, { failOn: "none" });
    const png = await pipeline.ensureAlpha().png().toBuffer();
    const raw = await toRaw(png);
    const full = { width: raw.width, height: raw.height, png, raw };
    if (!trim) return { png, raw, format: meta.format, full };
    return { ...(await cropToInk(png, raw, parseColor(bg))), format: meta.format, full };
}

/**
 * Crop to the bounds of every visible pixel that differs from the background.
 * Unlike a trim against the corner pixel, this keeps an opaque tile that
 * contrasts with the background, and it never crops into the artwork.
 */
export async function cropToInk(png, raw, background, backgroundContrast = BACKGROUND_CONTRAST) {
    const { data, width, height } = raw;
    const classify = contrastReader(background);
    let left = width, top = height, right = -1, bottom = -1;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            if (data[i + 3] <= TRIM_THRESHOLD) continue;
            if (classify(data[i], data[i + 1], data[i + 2]) <= backgroundContrast) continue;
            if (x < left) left = x;
            if (x > right) right = x;
            if (y < top) top = y;
            if (y > bottom) bottom = y;
        }
    }
    if (right < 0) return { png, raw, crop: null };
    const crop = { left, top, width: right - left + 1, height: bottom - top + 1 };
    const out = await sharp(png).extract(crop).png().toBuffer();
    return { png: out, raw: await toRaw(out), crop };
}

/**
 * Read an image's own background from its one-pixel border. A border that is
 * mostly transparent means the element has no background of its own. An opaque
 * border reports its dominant color and how much of the border matches it.
 */
export function detectBackground(raw, border) {
    const { data, width: w, height: h } = raw;
    const ring = border ?? [];
    if (!border) {
        for (let x = 0; x < w; x++) ring.push(x, (h - 1) * w + x);
        for (let y = 1; y < h - 1; y++) ring.push(y * w, y * w + w - 1);
    }
    const buckets = new Map();
    let transparent = 0;
    for (const p of ring) {
        const i = p * 4;
        if (data[i + 3] < 128) { transparent++; continue; }
        const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
        const b = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
        b.n++; b.r += data[i]; b.g += data[i + 1]; b.b += data[i + 2];
        buckets.set(key, b);
    }
    if (transparent / ring.length >= 0.5) return { opaque: false, share: transparent / ring.length };
    let best = null;
    for (const b of buckets.values()) if (!best || b.n > best.n) best = b;
    const color = { r: best.r / best.n, g: best.g / best.n, b: best.b / best.n };
    color.lum = luminance(color.r, color.g, color.b);
    const classify = contrastReader(color);
    let match = 0;
    for (const p of ring) {
        const i = p * 4;
        if (data[i + 3] >= 128 && classify(data[i], data[i + 1], data[i + 2]) <= BACKGROUND_CONTRAST) match++;
    }
    return { opaque: true, color, hex: toHex(color), share: match / ring.length };
}

/**
 * Whether an opaque border is a backdrop with artwork on it, or only the edge of a solid
 * shape that fills its frame, such as a square icon. A backdrop holds pixels of another color.
 */
function holdsArtwork(raw, own) {
    const { data } = raw;
    const classify = contrastReader(own.color);
    let visible = 0, other = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        visible++;
        if (classify(data[i], data[i + 1], data[i + 2]) > BACKGROUND_CONTRAST) other++;
    }
    return visible > 0 && other / visible >= 0.02;
}

/**
 * Resolve the `bg` option. `auto` uses the image's own opaque background; a
 * transparent image has none, so auto falls back to white and says so.
 */
export function resolveBackground(bg, raw, border) {
    if (String(bg ?? "").trim().toLowerCase() !== "auto") return { color: parseColor(bg), notes: [] };
    const found = detectBackground(raw, border);
    if (found.opaque && found.share >= BORDER_UNIFORM) return { color: parseColor(found.hex), notes: [] };
    return {
        color: parseColor("255"),
        notes: [found.opaque
            ? "--bg auto: the border has no single color, so white was assumed. Pass the background with --bg."
            : "--bg auto: the image is transparent and has no background of its own, so white was assumed. Pass the background it renders on with --bg."],
    };
}

/**
 * Checks that catch a confident wrong answer before it reaches a layout: an
 * element that is invisible or nearly invisible on the given background, and an
 * image that carries its own background. Each message says what to do next.
 */
export function inputWarnings(raw, bg) {
    const color = typeof bg === "object" ? bg : parseColor(bg);
    const { data } = raw;
    const classify = contrastReader(color);
    let visible = 0, ink = 0, maxContrast = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        visible++;
        const c = classify(data[i], data[i + 1], data[i + 2]);
        if (c > BACKGROUND_CONTRAST) ink++;
        if (c > maxContrast) maxContrast = c;
    }
    const warnings = [];
    const bgText = `background ${toHex(color)} (luminance ${Math.round(color.lum)})`;
    if (visible === 0) warnings.push("The image has no visible pixels, so there is no ink to measure.");
    else if (ink === 0) warnings.push(`No ink differs from the ${bgText}. The element may be the same color as the background, for example a white or currentColor icon. Pass the real background with --bg.`);
    else if (maxContrast < LOW_CONTRAST) warnings.push(`The element barely shows on the ${bgText}: its strongest contrast is ${maxContrast.toFixed(2)}. Check --bg.`);
    const own = detectBackground(raw);
    if (own.opaque && holdsArtwork(raw, own)) {
        const differs = inkContrast(own.color.r, own.color.g, own.color.b, color) > BACKGROUND_CONTRAST;
        const tinted = Math.max(Math.abs(own.color.r - color.r), Math.abs(own.color.g - color.g), Math.abs(own.color.b - color.b)) > 4;
        if (own.share >= BORDER_UNIFORM && differs) {
            warnings.push(`The image has its own opaque background (${own.hex}), unlike the ${bgText}. It renders as a tile or badge. To check the artwork inside it, use --bg auto. On a different plate, a transparent source works better.`);
        } else if (own.share >= BORDER_UNIFORM && tinted) {
            warnings.push(`The image has its own opaque background (${own.hex}), close to the ${bgText} but not the same color. It may show as a faint rectangle. A transparent source avoids that.`);
        } else if (own.share < BORDER_UNIFORM && differs) {
            warnings.push("The image is opaque and its border has no single color, so it may be a photo or full-bleed artwork. Use frame for a photo, or pass the backdrop with --bg.");
        }
    }
    return warnings;
}

/** Rasterize an SVG string at `scale` times its intrinsic size. */
export async function rasterizeSvg(svg, { scale = 1 } = {}) {
    return sharp(Buffer.from(svg), { density: 72 * scale }).ensureAlpha().png().toBuffer();
}

/**
 * Measure an element against the background colour it renders on.
 *
 * For each pixel: contrast = perceptualContrast(pixel, background) and weight = alpha *
 * contrast^2. The mass centroid is the weighted centroid. Squaring the
 * contrast is how ink competes for the eye: at half contrast a pixel earns a
 * quarter of the weight, so a faint accent hangs off the dominant mass instead
 * of dragging it. Equal-contrast marks reduce to the plain alpha centroid.
 *
 * The accent discount is kept only while faint ink is a minority
 * (ACCENT_MAX_SHARE); otherwise the alpha centroid is the mass. Pixels within
 * BACKGROUND_CONTRAST of the background are not ink. Compositing translucent
 * edges changes their position weights. With no measurable ink, measurement fails.
 *
 * The visual center is the extent center moved `blend` of the way toward
 * the mass. The default is CENTER_BLEND. Pass CIRCLE_PLAY_BLEND, or the
 * result of `centerBlend`, for a play triangle in a circular container.
 * The extent is the bounding box of the ink the eye reads: bounds
 * integrated over a contrast band while discounted, all ink otherwise.
 * `forceDiscount` applies the accent discount regardless of the guard, for
 * demonstrating what the guard prevents. `backgroundContrast` widens the band
 * of pixels treated as background; a photograph on a plain backdrop needs
 * 0.1 to 0.2, because a backdrop carries grain and gradient that a flat plate
 * does not. For a known open chevron, `chevron` selects a directional
 * target for placement without changing visual center or size.
 *
 * Visual size is sqrt of the contrast-weighted ink area, a length in px that
 * scales linearly with the element. Perceived size is the geometric mean of
 * the linear-contrast visual size and the ink height: the quantity the
 * default equalize() rule holds constant across a set, so re-measuring
 * rendered elements and comparing perceived sizes verifies a strip.
 */
export function measure(raw, bgLum, { blend = CENTER_BLEND, forceDiscount = false, backgroundContrast = BACKGROUND_CONTRAST, chevron } = {}) {
    if (chevron !== undefined && !["left", "right"].includes(chevron)) throw new Error("chevron must be left or right");
    const { data, width, height } = raw;
    positive(width, "width"); positive(height, "height");
    if (!Number.isInteger(width) || !Number.isInteger(height)) throw new Error("raster dimensions must be integers");
    if (data.length !== width * height * 4) throw new Error("invalid RGBA buffer");
    const background = typeof bgLum === "number" ? { r: bgLum, g: bgLum, b: bgLum, lum: bgLum } : bgLum;
    const backgroundLum = typeof bgLum === "number" ? bgLum : luminance(background?.r, background?.g, background?.b);
    const classify = contrastReader(bgLum);
    if (!Number.isFinite(backgroundLum) || backgroundLum < 0 || backgroundLum > 255) throw new Error("invalid background luminance");
    if (!Number.isFinite(blend) || blend < 0 || blend > 1 || !Number.isFinite(backgroundContrast) || backgroundContrast < 0 || backgroundContrast >= 1) throw new Error("invalid measurement options");
    let w = 0, wx = 0, wy = 0;
    let aw = 0, ax = 0, ay = 0;
    let cw = 0;
    let accent = 0, lumaAccent = 0;
    let left = width, top = height, right = -1, bottom = -1;
    const columns = new Float64Array(width), rows = new Float64Array(height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            const a = data[i + 3];
            if (a <= TRIM_THRESHOLD) continue;
            if (classify(data[i], data[i + 1], data[i + 2]) <= backgroundContrast) continue;
            const contrast = classify(data[i], data[i + 1], data[i + 2], 0.25);
            const alpha = a / 255;
            const weight = alpha * contrast * contrast;
            w += weight; wx += weight * x; wy += weight * y;
            aw += alpha; ax += alpha * x; ay += alpha * y;
            cw += alpha * contrast;
            if (contrast < ACCENT_CONTRAST) accent += alpha;
            if (Math.abs(luminance(data[i], data[i + 1], data[i + 2]) - backgroundLum) / 255 < ACCENT_CONTRAST) lumaAccent += alpha;
            if (a < EXTENT_ALPHA) continue;
            columns[x] = Math.max(columns[x], contrast);
            rows[y] = Math.max(rows[y], contrast);
            if (x < left) left = x;
            if (x > right) right = x;
            if (y < top) top = y;
            if (y > bottom) bottom = y;
        }
    }
    if (aw <= 0) throw new Error("no ink against this background");
    const box = { x: width / 2, y: height / 2 };
    const alphaCentroid = aw > 0 ? { x: ax / aw + 0.5, y: ay / aw + 0.5 } : { ...box };
    const massCentroid = w > 0 ? { x: wx / w + 0.5, y: wy / w + 0.5 } : { ...alphaCentroid };
    const accentShare = aw > 0 ? accent / aw : 0;
    const lumaAccentShare = lumaAccent / aw;
    const discounted = w > 0 && (forceDiscount || Math.max(accentShare, lumaAccentShare) <= ACCENT_MAX_SHARE);
    const mass = discounted ? massCentroid : alphaCentroid;
    const inkBox = right >= 0
        ? { left, top, width: right - left + 1, height: bottom - top + 1 }
        : { left: 0, top: 0, width, height };
    const [softLeft, softRight] = right >= 0 ? softBounds(columns, left, right) : [0, width - 1];
    const [softTop, softBottom] = right >= 0 ? softBounds(rows, top, bottom) : [0, height - 1];
    const extentBox = discounted
        ? { left: softLeft, top: softTop, width: softRight - softLeft + 1, height: softBottom - softTop + 1 }
        : inkBox;
    const extent = right >= 0
        ? { x: extentBox.left + extentBox.width / 2, y: extentBox.top + extentBox.height / 2 }
        : { ...box };
    const visual = { x: extent.x + blend * (mass.x - extent.x), y: extent.y + blend * (mass.y - extent.y) };
    const offset = { x: box.x - visual.x, y: box.y - visual.y };
    // The reviewed open chevron calls for one extra pixel toward the tip
    // at 16px of visible height. Keep the ordinary center for comparison.
    let preference;
    if (chevron) {
        const shiftX = (chevron === "right" ? 1 : -1) * extentBox.height / 16;
        const boxErrorPct = Math.hypot(offset.x, offset.y) / Math.min(width, height) * 100;
        preference = { direction: chevron, shiftX, boxErrorPct };
        offset.x += shiftX;
    }
    return {
        width,
        height,
        bgLum: backgroundLum,
        bg: { r: background.r, g: background.g, b: background.b, lum: backgroundLum },
        box,
        alphaCentroid,
        massCentroid,
        mass,
        extent,
        extentBox,
        visual,
        blend,
        accentShare,
        lumaAccentShare,
        discounted,
        alphaArea: aw,
        massArea: w,
        contrastArea: cw,
        visualSize: Math.sqrt(cw),
        sizes: { alpha: Math.sqrt(aw), contrast: Math.sqrt(cw), mass: Math.sqrt(w) },
        perceivedSize: Math.sqrt(Math.sqrt(cw) * inkBox.height),
        inkBox,
        ...(preference && { chevron: preference }),
        offset,
        offsetPct: { x: (offset.x / width) * 100, y: (offset.y / height) * 100 },
    };
}

/**
 * `measure`, for a file. When there is no ink, the error carries the file and the input
 * warnings, so a caller can print the hint (usually: pass the real background) with it.
 */
function measureInk(raw, color, file, warnings, options) {
    try {
        return measure(raw, color, options);
    } catch (error) {
        if (/^no ink/.test(error.message)) Object.assign(error, { code: "NO_INK", file, warnings: warnings() });
        throw error;
    }
}

// A circular screenshot includes page pixels in its corners. Ignore those
// and the outermost device pixel where the rim blends with the page.
// Keep the full coordinate system and sample just inside the rim for auto.
function maskCircularCapture({ width, height, data }) {
    if (width !== height) throw new Error("A circle needs a square container capture");
    const center = width / 2, radius = center - 1;
    const border = [];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const p = y * width + x;
            const d2 = (x + 0.5 - center) ** 2 + (y + 0.5 - center) ** 2;
            if (d2 > radius ** 2) data[p * 4 + 3] = 0;
            else if (d2 >= (radius - 1) ** 2) border.push(p);
        }
    }
    if (!border.length) throw new Error("Circular capture too small to isolate the plate");
    return border;
}

/**
 * Measure a file against a background (`bg` may be `auto`). Pass `circle`
 * only for a full circular container capture, never for a source icon. The result carries
 * `warnings` for inputs that would otherwise give a quiet wrong answer, and
 * `full`, the file's size before any crop, so a caller can size the file as placed.
 */
export async function measureFile(file, { bg = "255", trim = false, maxEdge, blend, tolerance, fg, chevron, circle = false } = {}) {
    const loaded = await loadRaster(file, { maxEdge, fg });
    const border = circle ? maskCircularCapture(loaded.raw) : undefined;
    if (circle) {
        const { data, width, height } = loaded.raw;
        loaded.png = await sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
    }
    const { color, notes } = resolveBackground(bg, loaded.raw, border);
    const { png, raw } = trim ? await cropToInk(loaded.png, loaded.raw, color, tolerance) : loaded;
    const warnings = () => [...notes, ...inputWarnings(loaded.raw, color)];
    const m = measureInk(raw, color, file, warnings, { blend, backgroundContrast: tolerance, chevron });
    return { file, format: loaded.format, color, png, raw, full: { width: loaded.raw.width, height: loaded.raw.height }, ...m, warnings: warnings() };
}

/** Distance from the visual center to the selected target (the box center by default). */
export function offCenter(m) {
    const px = Math.hypot(m.box.x - m.visual.x + (m.chevron?.shiftX ?? 0), m.box.y - m.visual.y);
    return { px, pct: (px / Math.min(m.width, m.height)) * 100 };
}

/** The default gates: 1% off center for placement, 3% size spread for a set. */
export const GATES = { offCenterPct: 1, sizeSpreadPct: 3 };

/** (largest − smallest) ÷ smallest, as a percentage. */
export const sizeSpread = (sizes) => {
    if (!sizes.length || sizes.some((n) => !Number.isFinite(n) || n <= 0)) throw new Error("sizes must be positive and finite");
    const spread = ((Math.max(...sizes) - Math.min(...sizes)) / Math.min(...sizes)) * 100;
    if (!Number.isFinite(spread)) throw new Error("non-finite size spread");
    return spread;
};

/**
 * Render an element the way CSS places it: the file's own box centered in a
 * container, then moved by an offset given as a percentage of that box, which is
 * what `transform: translate(x%, y%)` does. `offset: "auto"` finds the optical
 * offset by measuring the rendered result and correcting the residual until it
 * stops moving; an explicit `{ x, y }` checks an offset you already use.
 *
 * Rendering happens at `scale` device pixels per CSS pixel, so the check is not
 * limited by whole-pixel rounding at 1x. The plate fills the whole square for the
 * measurement; a round container is masked before measurement and residual correction.
 * `play: true` requires `shape: "circle"` and selects CIRCLE_PLAY_BLEND unless
 * `blend` is passed. The script does not infer a triangle from the file.
 */
export async function renderPlacement(file, {
    container = 96, element, plate = "#ffffff", shape = "rect", offset = "auto", scale = 4, passes = 6, blend, fg, chevron, play = false,
} = {}) {
    const color = parseColor(plate);
    const [cw, ch] = typeof container === "number" ? [container, container] : container;
    const W = Math.round(cw * scale), H = Math.round(ch * scale);
    const loaded = await loadRaster(file, { fg });
    const meta = { ...loaded.full, format: loaded.format };
    const [ew, eh] = typeof element === "number" ? [element, element * meta.height / meta.width] : element;
    [cw, ch, ew, eh, scale].forEach((n) => positive(n, "placement dimension"));
    const defaultBlend = centerBlend({ shape, play });
    if (shape === "circle" && cw !== ch) throw new Error("A circle needs equal container width and height");
    if (play && chevron !== undefined) throw new Error("play and chevron cannot be combined");
    if (play && shape !== "circle") throw new Error("play needs shape circle");
    const usedBlend = blend !== undefined ? blend : defaultBlend;
    const pw = Math.round(ew * scale), ph = Math.round(eh * scale);
    if (pw > W || ph > H) throw new Error("element exceeds container");
    const art = await sharp(loaded.png).resize(pw, ph, { fit: "fill", kernel: "lanczos3" }).ensureAlpha().png().toBuffer();
    const artRaw = await toRaw(art);
    const warnings = inputWarnings(artRaw, color);
    const artwork = measureInk(artRaw, color, file, () => warnings, { blend: usedBlend, chevron });
    // An opaque file always looks centered as a whole, so the gate on the container says
    // nothing about the artwork inside it. Measure that artwork against its own backdrop.
    const own = detectBackground(artRaw);
    let inside = null;
    if (own.opaque && own.share >= BORDER_UNIFORM && holdsArtwork(artRaw, own)) {
        const m = measure(artRaw, own.color, { blend: usedBlend });
        const off = Math.hypot(m.visual.x - m.box.x, m.visual.y - m.box.y);
        inside = { backdrop: own.hex, pct: (off / Math.min(pw, ph)) * 100, offset: { x: m.offsetPct.x, y: m.offsetPct.y } };
    }
    const enlarged = ew / (meta.width || ew);
    if (meta.format !== "svg" && enlarged > 1.05) warnings.push(`The raster source is enlarged ${enlarged.toFixed(1)}x at 1x (from ${meta.width}px), so its edges blur and the offset is less exact. Use an SVG or a larger PNG.`);
    const mask = shape === "circle" ? Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><circle cx="${W/2}" cy="${H/2}" r="${W/2}" fill="#fff"/></svg>`) : null;
    const clampX = (v) => Math.min(Math.max(v, -(W-pw)/2), (W-pw)/2);
    const clampY = (v) => Math.min(Math.max(v, -(H-ph)/2), (H-ph)/2);
    const bake = async (dx, dy) => {
        let png = await sharp({ create: { width: W, height: H, channels: 4, background: toHex(color) } })
            .composite([{ input: art, left: Math.round((W-pw)/2+clampX(dx)), top: Math.round((H-ph)/2+clampY(dy)) }])
            .flatten({ background: toHex(color) }).png().toBuffer();
        if (mask) png = await sharp(png).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
        return png;
    };
    const score = async (png) => {
        const m = measure(await toRaw(png), color, { blend: usedBlend, chevron });
        const { pct, px } = offCenter(m);
        return { m, pct, px: px / scale };
    };

    const before = await bake(0, 0);
    const initial = await score(before);
    let dx, dy;
    if (offset === "auto" && chevron) {
        // The flattened render includes the actual stroke edges. Account for
        // rounding of the initial origin, then snap only once in bake().
        dx = clampX(initial.m.offset.x + Math.round((W-pw)/2) - (W-pw)/2);
        dy = clampY(initial.m.offset.y + Math.round((H-ph)/2) - (H-ph)/2);
    } else if (offset === "auto") {
        dx = clampX(artwork.offset.x); dy = clampY(artwork.offset.y);
        for (let i = 0; i < passes; i++) {
            const r = (await score(await bake(dx, dy))).m;
            const nx = clampX(dx - (r.visual.x - r.box.x)), ny = clampY(dy - (r.visual.y - r.box.y));
            if (Math.abs(nx - dx) < 0.25 && Math.abs(ny - dy) < 0.25) { dx = nx; dy = ny; break; }
            dx = nx; dy = ny;
        }
    } else {
        dx = clampX((offset.x / 100) * pw); dy = clampY((offset.y / 100) * ph);
    }
    const after = await bake(dx, dy);
    const final = await score(after);
    return {
        before: { png: before, ...initial },
        after: { png: after, ...final },
        ...(chevron && { chevron: { ...final.m.chevron, shiftX: final.m.chevron.shiftX / scale } }),
        offset: { x: (dx / pw) * 100, y: (dy / ph) * 100, px: { x: dx / scale, y: dy / scale } },
        element: { width: ew, height: eh }, container: { width: cw, height: ch }, scale, plate: color, warnings, inside,
        blend: usedBlend, play,
    };
}

/**
 * Frame a photograph for a square or round avatar: crop a square of `zoom`
 * times the shorter side around its visual center instead of around the image
 * center. The subject is whatever contrasts with the backdrop (`bg`, with
 * `tolerance` for grain), weighted by contrast squared with no accent guard:
 * a photograph is a continuous field, and the eye settles on its brightest,
 * highest-contrast region (a face, a collar), not on the silhouette's center
 * of mass, which sits in the torso. This suits portraits and product shots on
 * a plain backdrop; a busy scene needs a face or subject detector instead.
 * The square is clamped inside the image, so the crop moves only as far as
 * the image has room.
 */
export async function renderFrame(file, { size = 256, bg = "0", tolerance = 0.15, zoom = 1, centering = "visual", circle = false, passes = 4 } = {}) {
    const color = parseColor(bg);
    const { png, raw } = await loadRaster(file, { maxEdge: 2048 });
    const options = { backgroundContrast: tolerance, forceDiscount: true };
    const source = measureInk(raw, color, file, () => [`Nothing contrasts with the backdrop ${toHex(color)} at tolerance ${tolerance}. Pass the backdrop colour with --bg, or lower --tolerance.`], options);
    positive(size, "size"); positive(zoom, "zoom");
    if (zoom > 1 || !["visual", "box"].includes(centering)) throw new Error("invalid framing options");
    const side = Math.max(1, Math.round(Math.min(raw.width, raw.height) * zoom));
    const clampX = (v) => Math.round(Math.min(Math.max(v, 0), raw.width - side));
    const clampY = (v) => Math.round(Math.min(Math.max(v, 0), raw.height - side));
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`);
    const build = async (left, top) => {
        let out = sharp(png).extract({ left, top, width: side, height: side }).resize(size, size);
        if (circle) out = out.composite([{ input: mask, blend: "dest-in" }]);
        return out.png().toBuffer();
    };

    let left = clampX(centering === "visual" ? source.visual.x - side / 2 : (raw.width - side) / 2);
    let top = clampY(centering === "visual" ? source.visual.y - side / 2 : (raw.height - side) / 2);
    let clamped = false;
    if (centering === "visual") {
        // Cropping changes what is inside the frame, and a round mask discards the
        // corners, so one pass does not land the FRAMED result's own visual center on
        // its center. Re-measure the output and correct until the crop stops moving.
        const want = { x: source.visual.x - side / 2, y: source.visual.y - side / 2 };
        clamped = clampX(want.x) !== Math.round(want.x) || clampY(want.y) !== Math.round(want.y);
        for (let i = 0; i < passes; i++) {
            const m = measure(await toRaw(await build(left, top)), color, options);
            const dx = ((m.visual.x - size / 2) * side) / size;
            const dy = ((m.visual.y - size / 2) * side) / size;
            const nextLeft = clampX(left + dx), nextTop = clampY(top + dy);
            if (nextLeft === left && nextTop === top) break;
            if (Math.abs(nextLeft - left - dx) > 0.5 || Math.abs(nextTop - top - dy) > 0.5) clamped = true;
            left = nextLeft;
            top = nextTop;
        }
    }
    const framed = await build(left, top);
    const result = measure(await toRaw(framed), color, options);
    return { png: framed, source, crop: { left, top, side }, clamped, result, bg: color };
}

const median = (xs) => {
    const s = [...xs].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Scale a set of measured elements so they read the same size.
 *
 * Each element first gets its equal-height baseline: the scale that fits its
 * ink box in `height` (and `maxWidth`). Its baseline visual size is then
 * compared with the target (`fit`: the smallest baseline size, so nothing has
 * to grow past its cell; `median`: the middle one, growth clamped at the
 * cell; a file name: that element's size, so an icon set can anchor on its
 * keyline square). The default compares baseline perceived sizes directly. Strength 1 equalizes
 * the ink measure exactly, 0 leaves equal heights. The default 0.5 equalizes
 * the geometric mean of ink size and height, because the eye reads extent as
 * well as mass: pure ink equalization shrinks a wide wordmark until it reads
 * smaller than a compact solid mark of the same ink area. The default metric
 * is linear contrast (ink weighted by how strongly it registers); the squared
 * weighting that anchors centering exaggerates colour differences in size.
 * `grow` lets an element exceed its cell to match; otherwise it is clamped.
 */
export function equalize(items, { height = 40, maxWidth = Infinity, strength = 0.5, target = "fit", metric = "contrast", grow = false } = {}) {
    positive(height, "height");
    if (maxWidth !== Infinity) positive(maxWidth, "maxWidth");
    if (!items.length || !["alpha", "contrast", "mass"].includes(metric) || !Number.isFinite(strength) || strength < 0 || strength > 1) throw new Error("invalid equalization options");
    const rows = items.map((m) => {
        positive(m.inkBox.width, "ink width"); positive(m.inkBox.height, "ink height");
        const baseline = Math.min(height / m.inkBox.height, maxWidth / m.inkBox.width);
        const size = m.sizes?.[metric] ?? m.visualSize;
        positive(size, "visual size");
        return { ...m, baseline, baselineSize: size * baseline, baselineObjective: (strength === 0.5 ? Math.sqrt(size * m.inkBox.height) : size) * baseline };
    });
    const sizes = rows.map((r) => r.baselineObjective);
    let goal;
    if (target === "fit") goal = Math.min(...sizes);
    else if (target === "median") goal = median(sizes);
    else {
        const isPath = (v) => typeof v === "string";
        const anchor = rows.find((r) => r.file === target || (isPath(r.file) && (r.file.endsWith("/" + target) || resolve(r.file) === resolve(target))) || r.name === target);
        if (!anchor) throw new Error(`equalize: no element named "${target}" to anchor on`);
        goal = anchor.baselineObjective;
    }
    return rows.map((r) => {
        let correction = Math.pow(goal / r.baselineObjective, strength === 0.5 ? 1 : strength);
        let clamped = false;
        const limit = Math.min(grow ? Infinity : 1, maxWidth / (r.inkBox.width * r.baseline));
        if (correction > limit) { correction = limit; clamped = true; }
        const scale = r.baseline * correction;
        return {
            ...r,
            target: goal,
            correction,
            clamped,
            constraints: clamped ? "incompatible constraints: target requires growth beyond the height or width limit" : null,
            // The max width, not the row height, set this element's baseline.
            widthLimited: maxWidth / r.inkBox.width < height / r.inkBox.height,
            scale,
            rendered: { width: r.inkBox.width * scale, height: r.inkBox.height * scale },
            renderedSize: r.baselineSize * correction,
        };
    });
}

const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

/**
 * Bake an element onto a square plate the way an avatar or app tile does:
 * trim, fit into an art box of `art` x the tile, then place it by its visual
 * center (or alpha center / box center for comparison). The offset may spend
 * the slack inside the art box and no more, so a skewed mass never pushes the
 * artwork flush to the tile edge.
 */
export async function renderTile(file, { size = 256, art = 0.76, plate = "#ffffff", centering = "visual", blend, fg, passes = 4 } = {}) {
    const color = parseColor(plate);
    const { png, full, format } = await loadRaster(file, { trim: true, bg: plate, fg });
    const warnings = inputWarnings(full.raw, color);
    positive(size, "size"); positive(art, "art");
    if (art > 1 || !["visual", "box", "mass", "alpha", "forced"].includes(centering)) throw new Error("invalid tile options");
    const artBox = Math.max(1, Math.round(size * art));
    const artwork = await sharp(png).resize(artBox, artBox, { fit: "inside", background: TRANSPARENT }).png().toBuffer();
    const raw = await toRaw(artwork);
    const trimmed = await sharp(png).metadata();
    const enlarged = Math.max(raw.width / trimmed.width, raw.height / trimmed.height);
    if (format !== "svg" && enlarged > 1.05) warnings.push(`The raster source is enlarged ${enlarged.toFixed(1)}x to fill the art box, so its edges blur. Use an SVG or a larger PNG, or bake at the device pixel ratio with a larger --size.`);
    const m = measureInk(raw, color, file, () => warnings, { blend, forceDiscount: centering === "forced" });
    const anchor = centering === "visual" || centering === "forced" ? m.visual
        : centering === "mass" ? m.massCentroid
        : centering === "alpha" ? m.alphaCentroid
        : m.box;
    const inset = Math.round((size - artBox) / 2);
    const place = (c, extent) => Math.min(Math.max(Math.round(size / 2 - c), inset), Math.max(inset, inset + artBox - extent));
    const bake = async (left, top) => sharp({ create: { width: size, height: size, channels: 4, background: toHex(color) } })
        .composite([{ input: artwork, left, top }])
        .flatten({ background: toHex(color) })
        .png()
        .toBuffer();

    let left = place(anchor.x, raw.width);
    let top = place(anchor.y, raw.height);
    let tile = await bake(left, top);
    if (centering === "visual" || centering === "forced") {
        // Placement is integer, and the artwork's anti-aliased edges blend into the
        // plate once composited, so the BAKED tile's own visual center is not exactly
        // where the artwork measured alone put it. Re-measure the tile and correct
        // until the placement stops moving or the inset clamp holds it.
        for (let i = 0; i < passes; i++) {
            const r = measure(await toRaw(tile), color, { blend, forceDiscount: centering === "forced" });
            const nextLeft = Math.min(Math.max(Math.round(left - (r.visual.x - r.box.x)), inset), Math.max(inset, inset + artBox - raw.width));
            const nextTop = Math.min(Math.max(Math.round(top - (r.visual.y - r.box.y)), inset), Math.max(inset, inset + artBox - raw.height));
            if (nextLeft === left && nextTop === top) break;
            left = nextLeft;
            top = nextTop;
            tile = await bake(left, top);
        }
    }
    const result = measure(await toRaw(tile), color, { blend, forceDiscount: centering === "forced" });
    return { png: tile, artwork: m, placed: { left, top }, result, plate: color, warnings };
}

// Independent rounding can leave the extremes on opposite sides of the goal.
// Keep each fit anchor fixed. For the others, also try the adjacent file height
// towards the goal, preserving the aspect ratio and the layout limits.
async function refineRoundedStrip(scaled, goal, render, fits) {
    const size = s => s.m.perceivedSize;
    const choices = [];
    for (const s of scaled) {
        const options = [s];
        const h = s.H + Math.sign(goal - size(s));
        if (h > 0 && h !== s.H && s.r.correction < 1) {
            try {
                const next = await render(s.r, h / s.r.full.height);
                if (fits(next)) options.push(next);
            } catch (error) {
                // A faint mark can disappear at the neighbouring size.
                if (error.code !== "NO_INK") throw error;
            }
        }
        choices.push(options.sort((a, b) => size(a) - size(b)));
    }

    // For each possible lower bound, choosing the smallest eligible size
    // per file minimizes the upper bound. Keep the original on ties.
    let best = scaled;
    let spread = sizeSpread(best.map(size));
    for (const low of new Set(choices.flat().map(size))) {
        if (low > goal) continue;
        const trial = choices.map(options => options.find(s => size(s) >= low));
        if (trial.includes(undefined)) continue;
        const candidate = sizeSpread(trial.map(size));
        if (candidate < spread) {
            spread = candidate;
            best = trial;
        }
    }
    return best;
}

/**
 * Lay logos out on shared baselines. `sizing: "height"` gives every logo the same
 * ink-box height (the geometric default); `sizing: "visual"` equalizes visual size,
 * always across the WHOLE set so wrapping into rows cannot change a logo's scale.
 * `centering: "visual"` places each logo's visual center on its row's centerline;
 * `"box"` centers the file's own box, which is what CSS `align-items: center` does.
 *
 * Each logo is rendered as it ships: the whole file, padding included, resized to the
 * height the page will set. Sizes, placement, and the size gate are measured on that
 * render, so the numbers describe the `<img>` as placed rather than a cropped copy.
 * Only the ink of each render is drawn into the strip, so padding never covers a neighbor.
 *
 * `columns` wraps the set into rows of that many logos; each row is centered, so a
 * short last row does not read as left-aligned. `paddingY` sets the plate's own top and
 * bottom room, since the horizontal padding also decides the canvas width, and `rowGap`
 * sets the space BETWEEN rows independently of it. `canvasWidth` forces the output width,
 * which is how two strips meant to be compared render at the SAME on-screen scale: the
 * page shows every figure at one width, so a wider canvas would silently shrink its
 * contents relative to a narrower one.
 *
 * `scale` renders at that many device pixels per CSS pixel: a 1px rounding step is
 * about 4% of a 24px logo. The canvas uses device pixels. The CSS dimensions
 * and `verify` use CSS pixels. `verify` holds the perceived size of each logo as
 * rendered, and their spread, which is the size gate.
 */
export async function renderStrip(files, {
    height = 40, gap = 48, padding = 32, paddingY = padding, rowGap = paddingY * 2, bg = "#ffffff", strength = 0.5, maxWidth = Infinity,
    sizing = "visual", centering = "visual", target = "fit", metric = "contrast", grow = false,
    columns = Infinity, canvasWidth, scale = 1, fg,
} = {}) {
    const color = parseColor(bg);
    positive(scale, "scale");
    if (!["visual", "height"].includes(sizing) || !["visual", "box"].includes(centering)) throw new Error("invalid strip options");
    for (const n of [gap, padding, paddingY, rowGap]) if (!Number.isFinite(n) || n < 0) throw new Error("strip spacing must be nonnegative and finite");
    const css = { height, gap, padding, paddingY, rowGap };
    [height, gap, padding, paddingY, rowGap, maxWidth] = [height, gap, padding, paddingY, rowGap, maxWidth].map((v) => v * scale);
    if (canvasWidth) canvasWidth *= scale;
    // An ink box is at least one device pixel, so a smaller row or width limit can never be met.
    if (height < 1 || maxWidth < 1) throw new Error(`strip --height and --max-width must be at least 1 device pixel; ${css.height}px at ${scale}x is ${height < 1 ? height : maxWidth}`);
    const loaded = await Promise.all(files.map(async (file) => {
        const { raw, full, format } = await loadRaster(file, { trim: true, bg, fg });
        const warnings = inputWarnings(full.raw, color);
        return { file, format, fullPng: full.png, full: { width: full.width, height: full.height }, ...measureInk(raw, color, file, () => warnings), warnings };
    }));
    const rows = equalize(loaded, { height, maxWidth, strength: sizing === "visual" ? strength : 0, target, metric, grow });
    const perRow = Math.max(1, Math.min(columns, rows.length));
    const equalized = sizing === "visual" && strength === 0.5 && metric === "contrast";
    const fits = (s) => s.m.inkBox.width <= maxWidth && (grow || s.m.inkBox.height <= height);

    /** The whole file at k device pixels per source pixel, measured, with its visible ink cut out for drawing. */
    const render = async (r, k) => {
        const W = Math.max(1, Math.round(r.full.width * k)), H = Math.max(1, Math.round(r.full.height * k));
        const filePng = await sharp(r.fullPng).resize(W, H, { fit: "fill", kernel: "lanczos3" }).png().toBuffer();
        const flattened = await sharp(filePng).flatten({ background: toHex(color) }).png().toBuffer();
        const fileRaw = await toRaw(flattened);
        const m = measureInk(fileRaw, color, r.file, () => r.warnings);
        const ink = await cropToInk(flattened, fileRaw, color);
        const cut = ink.crop ?? { left: 0, top: 0, width: W, height: H };
        return { r, k, W, H, m, png: ink.png, cut, w: cut.width, h: cut.height };
    };
    let scaled = [];
    for (const r of rows) {
        let s = await render(r, r.scale);
        for (let tries = 0; !fits(s); tries++) {
            if (tries === 24) throw new Error(`cannot fit ${r.file} into a ${css.height}px row at ${scale}x; raise --height, --max-width, or --scale`);
            const k = s.k * Math.min(maxWidth / s.m.inkBox.width, grow ? 1 : height / s.m.inkBox.height) * 0.99;
            s = await render(r, k);
        }
        scaled.push(s);
    }

    // Correct the size residual the way placement corrects its position. Resampling moves
    // an ink box by a pixel, which is several percent of a 24px logo, so measure each file
    // as rendered and rescale it toward the size the requested rule gives it, until the
    // sizes stop moving. The rule is the one equalize() used: `objective` is the quantity it
    // compares, and `strength` is how far each logo moves from equal height toward the anchor.
    // The anchor is the element the target names: the smallest for `fit`, the named file or
    // the median otherwise. Strength 0 asks for equal heights, which the fit above already gives.
    if (sizing === "visual" && strength > 0 && scaled.length > 1) {
        const objective = (s) => {
            const size = s.m.sizes[metric];
            return strength === 0.5 ? Math.sqrt(size * s.m.inkBox.height) : size;
        };
        const anchors = scaled.filter((s) => Math.abs(s.r.correction - 1) < 1e-3 && (target === "fit" || !s.r.clamped));
        if (anchors.length) {
            const goal = Math.min(...anchors.map(objective));
            for (let pass = 0; pass < 4; pass++) {
                let moved = false;
                for (const [i, s] of scaled.entries()) {
                    const now = objective(s);
                    // At strength 0.5 and 1 every logo meets the anchor. In between, a logo keeps
                    // (1 - strength) of its own equal-height size, measured on this render.
                    const wanted = strength === 0.5 || strength === 1 ? goal : Math.pow((now * s.r.baseline) / s.k, 1 - strength) * Math.pow(goal, strength);
                    const ratio = wanted / now;
                    if (Math.abs(ratio - 1) < 0.004) continue;
                    const next = await render(s.r, s.k * ratio);
                    if (next.W === s.W && next.H === s.H) continue;
                    if (!fits(next)) continue;
                    scaled[i] = next; moved = true;
                }
                if (!moved) break;
            }

            if (equalized && target === "fit" && sizeSpread(scaled.map(objective)) > GATES.sizeSpreadPct) {
                scaled = await refineRoundedStrip(scaled, goal, render, fits);
            }
        }
    }

    const groups = [];
    for (let i = 0; i < scaled.length; i += perRow) groups.push(scaled.slice(i, i + perRow));
    const groupWidth = (g) => g.reduce((sum, s) => sum + s.w, 0) + gap * (g.length - 1);
    const width = Math.round(canvasWidth ?? Math.max(...groups.map(groupWidth)) + padding * 2);

    const comps = [];
    const baselines = [];
    for (let gi = 0; gi < groups.length; gi++) {
        const g = groups[gi];
        const centerY = paddingY + height / 2 + gi * (height + rowGap);
        let x = (width - groupWidth(g)) / 2;
        for (const s of g) {
            // The anchor in the ink cut's coordinates: the visual center, or the file box center.
            const anchorY = (centering === "visual" ? s.m.visual.y : s.H / 2) - s.cut.top;
            const top = Math.round(centerY - anchorY);
            const left = Math.round(x);
            comps.push({ input: s.png, left, top });
            s.r.placed = {
                left, top, width: s.w, height: s.h,
                box: { x: left - s.cut.left + s.W / 2, y: top - s.cut.top + s.H / 2 },
                visual: { x: left - s.cut.left + s.m.visual.x, y: top - s.cut.top + s.m.visual.y },
            };
            baselines.push(centerY);
            x += s.w + gap;
        }
    }
    const totalHeight = Math.round(paddingY * 2 + height * groups.length + rowGap * (groups.length - 1));
    const png = await sharp({ create: { width, height: totalHeight, channels: 4, background: toHex(color) } })
        .composite(comps)
        .flatten({ background: toHex(color) })
        .png()
        .toBuffer();

    for (const s of scaled) {
        const r = s.r;
        r.render = { png: s.png, width: s.w, height: s.h };
        r.scale = s.k;
        const final = await sharp(png).extract({ left: r.placed.left, top: r.placed.top, width: s.w, height: s.h }).png().toBuffer();
        r.perceived = measure(await toRaw(final), color).perceivedSize / scale;
        // A browser can snap a fractional <img> height to a whole CSS pixel.
        // Keep the measured raster dimensions until the final transform. The
        // exported PNG has a different origin because we cropped the file.
        const center = centering === "visual" ? s.m.visual : s.m.box;
        const positioned = (w, h, x, y) =>
            `position:absolute;left:50%;top:50%;width:${w}px;height:${h}px;max-width:none;max-height:none;` +
            `transform-origin:top left;transform:scale(${1 / scale}) translate(${-Math.round(x)}px,${-Math.round(y)}px)`;
        r.css = {
            // The whole file as the page sets it, the ink inside it, and the optical move of the file box.
            file: { width: s.W / scale, height: s.H / scale },
            ink: { width: s.m.inkBox.width / scale, height: s.m.inkBox.height / scale },
            translate: { x: (s.W / 2 - center.x) / scale, y: (s.H / 2 - center.y) / scale },
            positioned: {
                file: positioned(s.W, s.H, center.x, center.y),
                crop: positioned(s.w, s.h, center.x - s.cut.left, center.y - s.cut.top),
            },
        };
        const enlarged = s.W / r.full.width;
        if (r.format !== "svg" && enlarged > 1.05) {
            r.warnings.push(`The raster source is enlarged ${enlarged.toFixed(1)}x at ${scale}x (${r.full.width}px file shown at ${(s.W / scale).toFixed(1)}px), so its edges blur and its size is less exact. Use an SVG or a larger PNG.`);
        }
    }
    const perceived = scaled.map((s) => s.r.perceived);
    return {
        png, rows, width, height: totalHeight, rowHeight: height + rowGap, baselines, bg: color, scale, css,
        // The gate is on perceived size, which only the default rule equalizes.
        equalized,
        verify: { perceived, spread: sizeSpread(perceived), reason: sizeSpread(perceived) > GATES.sizeSpreadPct ? "incompatible constraints or device-pixel rounding; increase resolution or relax limits" : null },
    };
}

const f1 = (n) => n.toFixed(1);
const pct = (n) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;

/**
 * Human-readable report for one measurement. `verdict` adds PASS or FAIL to the off
 * center line; use it only when the image is a rendered container, because the off
 * center of a bare element is the size of its correction, not a failure.
 */
export function formatMeasure(m, label = "", { verdict = false, css = true, note = "(to judge a rendered result, use check)" } = {}) {
    const side = (n) => (Number.isInteger(n) ? String(n) : f1(n));
    const lines = [];
    if (label) lines.push(label);
    lines.push(`image            ${m.width}x${m.height}, background ${toHex(m.bg)} (luminance ${f1(m.bgLum)})`);
    lines.push(`ink box          ${m.inkBox.width}x${m.inkBox.height} at ${m.inkBox.left},${m.inkBox.top}`);
    lines.push(`box center       ${f1(m.box.x)}, ${f1(m.box.y)}`);
    lines.push(`alpha centroid   ${f1(m.alphaCentroid.x)}, ${f1(m.alphaCentroid.y)}`);
    lines.push(`mass centroid    ${f1(m.mass.x)}, ${f1(m.mass.y)}${m.discounted ? "  (contrast-weighted, accent discounted)" : "  (accent discount off: faint ink is " + Math.round(Math.max(m.accentShare, m.lumaAccentShare) * 100) + "% of the mark, alpha centroid used)"}`);
    lines.push(`extent center    ${f1(m.extent.x)}, ${f1(m.extent.y)}  (box of the ink the eye reads, ${side(m.extentBox.width)}x${side(m.extentBox.height)})`);
    lines.push(`visual center    ${f1(m.visual.x)}, ${f1(m.visual.y)}  (extent moved ${m.blend} of the way to mass)`);
    if (m.chevron) lines.push(`chevron target  ${m.chevron.direction}, x shift ${m.chevron.shiftX.toFixed(2)}px (ordinary error ${m.chevron.boxErrorPct.toFixed(2)}%)`);
    lines.push(`faint-ink share  colour ${Math.round(m.accentShare * 100)}%, luma ${Math.round(m.lumaAccentShare * 100)}% below contrast ${ACCENT_CONTRAST}`);
    lines.push(`visual size      ${f1(m.sizes.contrast)}px (sqrt of contrast-weighted ink area)`);
    lines.push(`perceived size   ${f1(m.perceivedSize)}px (geometric mean of visual size and ink height; equal across an equalized set)`);
    lines.push(`offset to apply  x ${m.offset.x >= 0 ? "+" : ""}${f1(m.offset.x)}px (${pct(m.offsetPct.x)}), y ${m.offset.y >= 0 ? "+" : ""}${f1(m.offset.y)}px (${pct(m.offsetPct.y)})  (positive y moves the element down)`);
    if (css) lines.push(`css              transform: translate(${m.offsetPct.x.toFixed(2)}%, ${m.offsetPct.y.toFixed(2)}%)  (percent of this image's own box, as placed)`);
    const off = offCenter(m);
    if (verdict) lines.push(`off center       ${off.pct.toFixed(2)}% of the shorter side (${f1(off.px)}px)  ${off.pct <= GATES.offCenterPct ? "PASS" : "FAIL"} at ${GATES.offCenterPct}%`);
    else lines.push(`off center       ${off.pct.toFixed(2)}% of the shorter side (${f1(off.px)}px)${note ? `  ${note}` : ""}`);
    return lines.join("\n");
}
