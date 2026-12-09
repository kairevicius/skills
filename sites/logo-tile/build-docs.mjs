/**
 * Builds the logo-tile pages from the skill's own code, so each tile on a page is the
 * output of bake.mjs and each number is a measurement of that tile.
 *
 *   node sites/logo-tile/build-docs.mjs     # dist/index.html, dist/write-up.html, dist/assets
 *
 * Install both skills' dependencies first: `npm ci` in skills/logo-tile/scripts and in skills/optical-balance/scripts.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sitePage } from "../site.mjs";
import { installCommand } from "../optical-balance/page-parts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
process.env.OPTICAL_ROOT ??= join(HERE, "../../skills/optical-balance");
const { bake } = await import("../../skills/logo-tile/scripts/bake.mjs");
const { renderTile, offCenter } = await import(join(process.env.OPTICAL_ROOT, "scripts/lib.mjs"));

const SRC = join(HERE, "sources");
const OUT = join(HERE, "dist/assets");
mkdirSync(OUT, { recursive: true });

const cases = [
    ["Spotify", "spotify.png", "Brand tile, 128px", "Arrives as an opaque brand tile. Kept full-bleed, nothing to fix."],
    ["Vercel", "vercel.png", "Connector catalog, 180px", "Pure black, with the box already in the file. Kept full-bleed. Only the edge separates it from a dark surface."],
    ["PayPal", "paypal.png", "Connector catalog, transparent", "Floats on transparency, and most of its visible ink reads on white. White plate."],
    ["OpenAI", "openai.png", "Connector catalog, transparent", "A dark mark on transparency. It would vanish on a dark surface, so it gets a white plate."],
    ["OpenAI (chat)", "openai-white.png", "Dark-theme logo, all white", "An all-white mark would vanish on white, so it gets a black plate."],
    ["American Express", "amex.png", "Bank catalog, round badge", "A circular badge is its own background. Full disc, no plate, and the edge follows the circle."],
    ["Amazon", "amazon.svg", "Company website, SVG", "A dark wordmark with a faint smile. White plate. The eye centers the wordmark and the smile hangs below."],
    ["Y Combinator", "yc.png", "Favicon fallback, 18px", "An opaque icon. Upscaled and kept full-bleed. The softness is the source's."],
];

const baked = [];
for (const [name, file, source, does] of cases) {
    const result = await bake(join(SRC, file));
    const id = file.replace(/\.[a-z]+$/, "");
    writeFileSync(join(OUT, `${id}.png`), result.png);
    writeFileSync(join(OUT, `source-${file}`), (await import("node:fs")).readFileSync(join(SRC, file)));
    baked.push({ name, id, file, source, does, verdict: result.verdict, rule: result.rule, offCenterPct: result.offCenterPct, round: result.verdict === "disc" });
}

const figure = async (name, file, centering) => {
    const r = await renderTile(join(SRC, file), { size: 256, art: 0.76, plate: "#ffffff", centering });
    writeFileSync(join(OUT, `${name}.png`), r.png);
    const o = offCenter(r.result);
    return { name, pct: o.pct.toFixed(1), px: o.px.toFixed(1) };
};
const amazonBox = await figure("amazon-box", "amazon.svg", "box");
const paypalForced = await figure("paypal-forced", "paypal.png", "forced");
const byId = Object.fromEntries(baked.map((b) => [b.id, b]));
const amazonVisual = { pct: byId.amazon.offCenterPct.toFixed(1), px: "" };
const paypalVisual = { pct: byId.paypal.offCenterPct.toFixed(1) };

const tile = (src, size, { round = false, edge = true } = {}) =>
    `<span class="tile${edge ? " edged" : ""}" style="width:${size}px;height:${size}px;border-radius:${round ? "50%" : size >= 24 ? "8px" : "4px"}"><img src="${src}" alt="" width="${size}" height="${size}"></span>`;
const initials = (letter, size) => `<span class="tile edged initials" style="width:${size}px;height:${size}px;border-radius:${size >= 24 ? 8 : 4}px;font-size:${Math.round(size * 0.42)}px">${letter}</span>`;
const before = (b, size) => `<span class="tile raw" style="width:${size}px;height:${size}px"><img src="assets/source-${b.file}" alt="${b.name} as fetched" width="${size}" height="${size}"></span>`;
const dash = (size) => `<span class="tile raw dash" style="width:${size}px;height:${size}px" role="img" aria-label="No logo">—</span>`;
const amounts = { spotify: "€29.00", vercel: "$20.00", paypal: "€120.50", openai: "$200.00", "openai-white": "$200.00", amex: "€310.00", amazon: "€86.13", yc: "€500.00" };

const rows = baked.map((b) => `<tr><td><strong>${b.name}</strong><br><span class="small">${b.source}</span></td><td>${before(b, 48)}</td><td>${tile(`assets/${b.id}.png`, 48, { round: b.round })}</td><td><code>${b.verdict}</code><br><span class="small">${b.does}</span></td></tr>`).join("")
    + `<tr><td><strong>Deel</strong><br><span class="small">No source produced a logo</span></td><td>${dash(48)}</td><td>${initials("D", 48)}</td><td><code>initials</code><br><span class="small">The product draws initials. No asset is stored.</span></td></tr>`;

const listPanel = (title, mode) => `<div class="panel"><p class="small">${title}</p><ul>${baked.map((b) => `<li>${mode === "after" ? tile(`assets/${b.id}.png`, 32, { round: b.round }) : before(b, 32)}<span class="name">${b.name}</span><span class="amount">${amounts[b.id]}</span></li>`).join("")}<li>${mode === "after" ? initials("D", 32) : dash(32)}<span class="name">Deel</span><span class="amount">€4,200.00</span></li></ul>
<p class="small">Records table, 16px</p><div class="chips">${baked.map((b) => `<span class="chip">${mode === "after" ? tile(`assets/${b.id}.png`, 16, { round: b.round }) : before(b, 16)}<span>${b.name}</span></span>`).join("")}<span class="chip">${mode === "after" ? initials("D", 16) : dash(16)}<span>Deel</span></span></div></div>`;

const pair = (a, b) => `<figure class="pair">${[a, b].map(([src, label, note]) => `<div><img class="plain" src="assets/${src}.png" alt="${label}" width="256" height="256"><p class="label">${label}</p><p class="small">${note}</p></div>`).join("")}</figure>`;

const css = `
.tile { position: relative; display: inline-flex; align-items: center; justify-content: center; flex: none; overflow: hidden; vertical-align: middle; }
.tile img { display: block; width: 100%; height: 100%; object-fit: contain; }
.tile.edged { outline: 1px solid rgb(0 0 0 / .1); outline-offset: -1px; }
.tile.dash { color: var(--faint); }
.tile.initials { background: var(--well); color: var(--muted); font-weight: 500; }
.matrix td:first-child code { white-space: nowrap; }
table.matrix { width: 100%; border-collapse: collapse; font-size: 12px; margin: 20px 0; }
.matrix th { text-align: left; color: var(--muted); font-weight: 500; padding: 6px 12px 6px 0; border-bottom: 1px solid var(--hair); }
.matrix td { padding: 10px 12px 10px 0; border-bottom: 1px solid var(--hair); vertical-align: middle; }
.scroll { overflow-x: auto; }
.matrix { min-width: 480px; }
.panels { display: grid; grid-template-columns: 1fr; gap: 16px; margin: 20px 0; }
@media (min-width: 700px) { .panels { grid-template-columns: 1fr 1fr; } }
.panel { background: #fff; border-radius: 12px; box-shadow: var(--card-shadow); padding: 8px; }
.panel .small { padding: 6px 8px; margin: 0; }
.panel ul { list-style: none; margin: 0; padding: 0; }
.panel li { display: flex; align-items: center; gap: 12px; padding: 6px 8px; }
.panel .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.panel .amount { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.chips { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; padding: 4px 8px 8px; }
.chip { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 12px; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; max-width: 520px; }
.pair img.plain { width: 100%; height: auto; outline: 1px solid var(--hair); outline-offset: -1px; border-radius: 8px; display: block; }
.pair p { margin: 6px 0 0; }
`;

const document = (title, description, content) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#fafafa"><title>${title}</title><meta name="description" content="${description}"><style>${css}</style></head><body><main>${content}</main></body></html>`;

const footer = `<footer><p>MIT · <a href="https://github.com/kairevicius/skills/blob/main/LICENSE">License</a> · <a href="https://github.com/kairevicius/skills">GitHub</a></p></footer>`;

const hero = `<figure class="hero"><div class="strip">${baked.map((b) => tile(`assets/${b.id}.png`, 48, { round: b.round })).join(" ")} ${initials("D", 48)}</div></figure>`;

const landing = sitePage(document("Logo tile · One tile for every logo", "Bake company logos once into one even tile, and render it with a shape and an edge.", `
<h1>Logo tile <span class="subtitle">· an agent skill</span></h1>
<p>Give every company logo <em>one baked tile</em>, so a list of logos looks like one set.</p>
<p class="meta"><span>Classify · Bake · Render</span><a href="#install">Install ↓</a><a href="https://github.com/kairevicius/skills/tree/main/skills/logo-tile">Skill source ↗</a></p>
${hero}
<h2>What it does</h2>
<p>Logos arrive as brand tiles, black boxes, transparent marks, white marks, round badges and tiny favicons. The skill reads each file and picks one of five verdicts. It bakes a 256px square, and it sets the shape, the edge and the initials fallback for the render.</p>
<p>Plated marks are centered by what the eye sees, with the <a href="../optical-balance/">optical-balance</a> skill.</p>
<h2 id="install">Install</h2>
<pre><code>${installCommand("one-skill", "logo-tile")}
${installCommand("one-skill", "optical-balance")}</code></pre>
<p>Ask your agent to bake your logos, or to check why one disappears on a dark card. Follow <a href="https://github.com/kairevicius/skills/blob/main/skills/logo-tile/SKILL.md">SKILL.md</a>.</p>
<h2>Read the standard</h2>
<p><a href="write-up.html">Bake the logo once</a> shows the nine logos before and after, and explains the edge.</p>
<h2>Limits</h2>
<p>An opaque white box around a mark is kept as the artwork. A small source stays soft. The luma threshold that picks a white or a black plate is a heuristic.</p>
${footer}
`), "logo-tile");

const writeUp = sitePage(document("Bake the logo once", "Nine company logos before and after one bake, with the rules for the shape, the optical centering and the edge.", `
<h1>Bake the logo once</h1>
<p class="lede">Company logos arrive in every shape: a brand tile, a black box, a transparent mark that vanishes on white, a white mark that vanishes on black, a round badge, a tiny favicon. Put them in a list of counterparties and the list looks like it came from nine different apps. I wrote a standard that settles it once, when the logo is first saved, and I turned it into an agent skill called logo-tile. Every tile on this page is that skill's output, and every number is a measurement of a tile.</p>
${hero}
<p>The bake decides everything: the plate, the crop, the centering. The render draws the baked file full-bleed and adds two things, a shape and a one-pixel edge. It never looks at the artwork.</p>

<h2 id="five-verdicts">Five verdicts</h2>
<p>Every logo is baked once, when its bytes are first saved, into a square 256px PNG. The tile is opaque, except a disc, which keeps its transparent corners. The bake stores its verdict beside the tile, and the render reads that one fact.</p>
<div class="scroll"><table class="matrix"><thead><tr><th>Verdict</th><th>What the bake does</th><th>It applies when</th></tr></thead><tbody>
<tr><td><code>cover</code></td><td>Passes the artwork through full-bleed</td><td>It already fills its own frame</td></tr>
<tr><td><code>plate_light</code></td><td>White plate, optically centered</td><td>The mark floats on transparency and reads on white</td></tr>
<tr><td><code>plate_dark</code></td><td>Black plate, optically centered</td><td>The mark is nearly white</td></tr>
<tr><td><code>disc</code></td><td>Keeps the circle, transparent corners</td><td>The artwork is a round badge</td></tr>
<tr><td><code>unbaked</code></td><td>Keeps the original bytes</td><td>The input cannot be decoded</td></tr>
</tbody></table></div>
<p>The skill picks the verdict from pixels. A pixel counts as legible on white when its luma is at least 0.3 away from white.</p>
<pre><code>node scripts/classify.mjs paypal.png
verdict: ${byId.paypal.verdict}
rule:    ${byId.paypal.rule}</code></pre>

<h2 id="nine-logos">Nine logos, before and after</h2>
<p>Each row is one kind of artwork the fetch chain produces. Before is the file as it arrives, with no rounding, no plate and no edge. After is what the bake stores, drawn the way the render draws it: people stay circles, organisations stay rounded squares, 8px from 24px up and 4px at 16px.</p>
<div class="scroll"><table class="matrix"><thead><tr><th>Logo</th><th>Before</th><th>After</th><th>The bake</th></tr></thead><tbody>${rows}</tbody></table></div>
<p class="small">The Spotify file is a 128px copy of a brand tile. The all-white OpenAI mark is the same artwork recolored white, standing in for a dark-theme logo file.</p>

<h2 id="lists-and-tables">In a list and in a table</h2>
<p>Consistency shows in a list. The same nine counterparties at 32px, and again at 16px, the size of a records table.</p>
<div class="panels">${listPanel("Before", "before")}${listPanel("After", "after")}</div>

<h2 id="optical-centering">Optical centering</h2>
<p>The eye centers the ink, not the box. The bake places each plated mark by its visual center, under two bounds. Each exists because a bake broke it once.</p>
<ol><li>Discount a faint accent only while it stays a minority of the mark. Amazon's orange smile is an accent. PayPal's lighter blue is half the mark.</li><li>Spend only the slack inside the art box.</li></ol>
<h3>Amazon</h3>
${pair(["amazon-box", "Centered by its box", `${amazonBox.pct}% off center, ${amazonBox.px}px`], ["amazon", "Placed by its visual center", `${amazonVisual.pct}% off center`])}
<h3>PayPal</h3>
${pair(["paypal-forced", "Lighter blue discounted", `${paypalForced.pct}% off center, ${paypalForced.px}px`], ["paypal", "Baked", `${paypalVisual.pct}% off center`])}
<p>PayPal's mark is 195px tall in a 195px art box, so it has no vertical slack. The remainder is what the second bound allows.</p>

<h2 id="the-edge">The edge</h2>
<p>A brand tile in its own black is invisible against a dark surface, and a white plate is invisible against a white one. The render gives every tile a one-pixel edge in a low-emphasis divider color. It sits inside the tile, so a 16px tile stays 16px. An outer ring paints 18px and is clipped by an overflow-hidden parent. A border shrinks the image. An inset shadow paints under the image and vanishes. An outline with a negative offset paints above the image and follows the radius.</p>
<pre><code>.logo-tile { outline: 1px solid var(--divider-low); outline-offset: -1px; }</code></pre>

<h2 id="using-it">Using it</h2>
<pre><code>${installCommand("one-skill", "logo-tile")}
${installCommand("one-skill", "optical-balance")}</code></pre>
<p>Then ask your agent to bake your logos. It classifies each file, bakes it, puts the shape and the edge in the avatar component, and checks the render in a browser.</p>
<h2 id="what-it-gets-wrong">What it gets wrong</h2>
<ul><li>An opaque white box around a mark is kept as the artwork.</li><li>A rounded brand tile with transparent corners is baked as a cover.</li><li>A small source stays soft.</li><li>The 0.3 luma gap is a constant I picked. It reproduces the 96% for PayPal and has not been tested on a large set.</li></ul>
${footer}
`), "logo-tile-write-up");

writeFileSync(join(HERE, "dist/index.html"), landing);
writeFileSync(join(HERE, "dist/write-up.html"), writeUp);
console.log("logo-tile docs PASS:", baked.map((b) => `${b.id}=${b.verdict}`).join(" "));
