#!/usr/bin/env node
/**
 * Bake one logo file into a square tile and print the verdict beside it.
 *
 *   node bake.mjs <logo file> --out tile.png [--size 256] [--art 0.76]
 *
 * cover, disc and unbaked need only sharp. The plate verdicts place the mark by its visual
 * center, which is the optical-balance skill's `tile`. Set OPTICAL_ROOT to the folder that
 * holds that skill's SKILL.md.
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { classify } from "./classify.mjs";

export const TILE_SIZE = 256;
export const ART_BOX = 0.76;

async function plated(file, verdict, { size, art }) {
    const root = process.env.OPTICAL_ROOT;
    const lib = root && join(root, "scripts", "lib.mjs");
    if (!lib || !existsSync(lib)) {
        throw new Error(`${verdict} places the mark by its visual center with the optical-balance skill. Install it and set OPTICAL_ROOT to its folder.`);
    }
    const { renderTile, offCenter } = await import(pathToFileURL(lib).href);
    const plate = verdict === "plate_dark" ? "#000000" : "#ffffff";
    const result = await renderTile(file, { size, art, plate });
    return { png: result.png, placed: result.placed, offCenterPct: Number(offCenter(result.result).pct.toFixed(2)), warnings: result.warnings };
}

/** Returns { verdict, rule, png|bytes, ... }. The caller writes the file. */
export async function bake(file, { size = TILE_SIZE, art = ART_BOX } = {}) {
    const decision = await classify(file);
    const { verdict } = decision;
    if (verdict === "unbaked") return { ...decision, bytes: readFileSync(file), ext: extname(file) || ".bin" };
    if (verdict === "cover") {
        const png = await sharp(file, { density: 384 }).resize(size, size, { fit: "cover" }).flatten({ background: "#ffffff" }).png().toBuffer();
        return { ...decision, png };
    }
    if (verdict === "disc") {
        const png = await sharp(file, { density: 384 }).resize(size, size, { fit: "cover" }).ensureAlpha().png().toBuffer();
        return { ...decision, png };
    }
    return { ...decision, ...(await plated(file, verdict, { size, art })) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const args = process.argv.slice(2);
    const flag = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
    const file = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
    const out = flag("--out");
    if (!file || !out) { console.error("usage: node bake.mjs <logo file> --out tile.png [--size 256] [--art 0.76]"); process.exit(2); }
    const result = await bake(file, { size: Number(flag("--size", TILE_SIZE)), art: Number(flag("--art", ART_BOX)) });
    if (result.verdict === "unbaked") copyFileSync(file, out);
    else writeFileSync(out, result.png);
    const { png, bytes, ...report } = result;
    console.log(JSON.stringify({ ...report, out }, null, 2));
}
