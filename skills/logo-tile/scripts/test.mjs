import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { classify } from "./classify.mjs";
import { bake } from "./bake.mjs";

const svg = (body, size = 200) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${body}</svg>`);
const dir = mkdtempSync(join(tmpdir(), "logo-tile-"));
const file = (name, bytes) => { const path = join(dir, name); writeFileSync(path, bytes); return path; };

const fixtures = {
    cover: svg('<rect width="200" height="200" fill="#1db954"/><circle cx="100" cy="100" r="50" fill="#fff"/>'),
    disc: svg('<circle cx="100" cy="100" r="100" fill="#0a6cd6"/><rect x="50" y="85" width="100" height="30" fill="#fff"/>'),
    dark: svg('<rect x="40" y="50" width="120" height="100" rx="12" fill="#111"/>'),
    white: svg('<rect x="40" y="50" width="120" height="100" rx="12" fill="#fff"/>'),
    // Only 36% of the ink is dark enough to read on white, so the mark gets the dark plate.
    pale: svg('<rect x="30" y="60" width="50" height="80" fill="#003087"/><rect x="80" y="60" width="90" height="80" fill="#e6f0ff"/>'),
};

test("each artwork class gets its verdict", async () => {
    const verdicts = Object.fromEntries(await Promise.all(Object.entries(fixtures).map(async ([name, bytes]) => [name, (await classify(file(`${name}.svg`, bytes))).verdict])));
    assert.deepEqual(verdicts, { cover: "cover", disc: "disc", dark: "plate_light", white: "plate_dark", pale: "plate_dark" });
});

test("bytes that do not decode stay unbaked and keep their bytes", async () => {
    const bytes = Buffer.from("not an image");
    const result = await bake(file("broken.png", bytes));
    assert.equal(result.verdict, "unbaked");
    assert.deepEqual(result.bytes, bytes);
});

test("a rounded square with transparent corners is a cover, not a disc", async () => {
    const tile = svg('<rect width="200" height="200" rx="44" fill="#0a6cd6"/><rect x="60" y="60" width="80" height="80" fill="#fff"/>');
    assert.equal((await classify(file("rounded.svg", tile))).verdict, "cover");
});

test("cover bakes an opaque 256px square", async () => {
    const { png } = await bake(file("cover.svg", fixtures.cover));
    const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, 256);
    assert.equal(info.height, 256);
    assert.ok(info.channels === 3 || data.filter((_, i) => i % info.channels === info.channels - 1).every((a) => a === 255), "no transparency");
});

test("disc keeps its transparent corners", async () => {
    const { png } = await bake(file("disc.svg", fixtures.disc));
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const alphaAt = (x, y) => data[(y * info.width + x) * 4 + 3];
    assert.equal(alphaAt(0, 0), 0);
    assert.equal(alphaAt(255, 255), 0);
    assert.equal(alphaAt(128, 128), 255);
});

const optical = process.env.OPTICAL_ROOT && existsSync(join(process.env.OPTICAL_ROOT, "scripts", "lib.mjs"));
test("plate verdicts bake an opaque 256px tile", { skip: !optical && "set OPTICAL_ROOT to the optical-balance folder" }, async () => {
    for (const [name, plate] of [["dark", 255], ["white", 0]]) {
        const { png, verdict } = await bake(file(`${name}.svg`, fixtures[name]));
        assert.equal(verdict, name === "dark" ? "plate_light" : "plate_dark");
        const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        assert.equal(info.width, 256);
        assert.equal(data[3], 255);
        assert.equal(data[0], plate, "the corner pixel is the plate");
    }
});
