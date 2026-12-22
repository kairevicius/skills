// Run from the repository root with a fresh output directory. No participant data is collected.
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GATES, measureFile, renderPlacement, toRaw } from '../../skills/optical-balance/scripts/lib.mjs';
import { playTriangle } from '../../skills/optical-balance/scripts/play-browser.mjs';

const root = new URL('../../skills/optical-balance/', import.meta.url);
const sharp = createRequire(new URL('scripts/lib.mjs', root))('sharp');
const out = process.argv[2];
if (!out) throw Error('Provide a fresh output directory to preserve previous assignments.');
await mkdir(out);
const scale = 4;
const blends = [0, 0.25, 0.5, 0.75, 1];
const icon = body => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="white">${body}</svg>`);
const thin = '<path d="M3 12H21M13 4L21 12L13 20" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
const bold = '<path d="M2 10H11V3L22 12L11 21V14H2Z"/>';
const arrows = {
    'Thin right': icon(thin),
    'Bold right': icon(bold),
    'Heavy head': icon('<path d="M2 11H13V2L23 12L13 22V13H2Z"/>'),
    'Bold left': icon(`<g transform="translate(24) scale(-1 1)">${bold}</g>`),
    'Send': icon('<path d="M2 2L22 12L2 22L5 13L16 12L5 11Z"/>'),
    'Paper plane': icon('<path d="M1 10L23 1L14 23L10 14L19 5L9 12Z"/>'),
    'Reply': icon('<path d="M1 11L11 2V7Q22 7 23 22Q20 14 11 15V20Z"/>'),
    'Fast forward': icon('<path d="M1 4L12 12L1 20ZM12 4L23 12L12 20Z"/>'),
    'Download': icon('<path d="M10 2H14V10H20L12 18L4 10H10ZM3 20H21V22H3Z"/>'),
    'Play': Buffer.from(playTriangle(0, '#fff')),
};
const icons = ['moon','flag','heart','lightning','umbrella','cloud','shield','bookmark','chat','star'];
const logos = ['amazon','apple','paypal','shopify','mastercard','netflix','slack','google','airbnb','stripe'];
const fixtures = [
    ...Object.entries(arrows).map(([name, file]) => ({ name, file, group: 'Arrows' })),
    ...icons.map(name => ({ name, file: fileURLToPath(new URL(`fixtures/icons/${name}-fill.svg`, root)), group: 'Symbols' })),
    ...logos.map(name => ({ name, file: fileURLToPath(new URL(`sources/${name}.svg`, import.meta.url)), group: 'Logos' })),
];

// Independent of blend. Measure the closest visible ink to the plate edge.
// Keep faint logo accents in the silhouette, excluding very low contrast fringes.
async function clearance(png, shape, background) {
    const { data, width } = await toRaw(png);
    let farthest = 0;
    for (let i = 0; i < width * width; i++) {
        const k = i * 4;
        if (data[k+3] < 128) continue;
        const contrast = Math.max(Math.abs(data[k]-background.r), Math.abs(data[k+1]-background.g), Math.abs(data[k+2]-background.b));
        if (contrast < 24) continue;
        const x = Math.abs(i % width + 0.5 - width / 2);
        const y = Math.abs(Math.floor(i / width) + 0.5 - width / 2);
        farthest = Math.max(farthest, shape === 'circle' ? Math.hypot(x, y) : Math.max(x, y));
    }
    assert.ok(farthest > 0);
    return (width / 2 - farthest) / scale;
}

const rows = [], images = new Map(), previews = [];
for (const { name, file, group } of fixtures) {
    const logo = group === 'Logos';
    const plate = logo ? '#fff' : '#1d2025';
    const fg = group === 'Symbols' ? '#fff' : undefined;
    const source = await measureFile(file, { bg: plate, fg });
    const ratio = Math.min(1, source.width / source.height);
    for (const [container, edge] of (logo ? [[96, 68], [64, 46]] : [[56, 32], [36, 20]])) {
        const element = edge * ratio;
        for (const shape of ['circle', 'rect']) {
            const row = { group, name, container, element, shape, placements: [] };
            for (const blend of blends) {
                const p = await renderPlacement(file, { shape, container, element, scale, plate, fg, blend });
                assert.deepEqual(p.warnings, [], name);
                const gap = await clearance(p.after.png, shape, p.plate);
                assert.ok(gap > 1, name + ' may clip');
                row.placements.push({ blend, ...p.offset.px, gap, error: p.after.pct });
                previews.push(p.after.png.toString('base64'));
                if (container === 96 || container === 56) images.set([name, shape, blend].join(), p.after.png);
            }
            rows.push(row);
        }
    }
    console.log(name);
}
await writeFile(join(out, 'measurements.json'), JSON.stringify(rows, null, 2));
const measured = rows.flatMap(r => r.placements);
const failures = measured.filter(m => m.error > GATES.offCenterPct);
console.log({ count: measured.length, failures: failures.length, maxError: Math.max(...measured.map(m => m.error)) });
assert.equal(failures.length, 0, 'Inspect measurements.json for placements outside the gate');
const template = await readFile(new URL('comparison.html', import.meta.url), 'utf8');
await writeFile(join(out, 'comparison.html'), template.replace('/*DATA*/', () => JSON.stringify({ rows, previews })));

// Each row is a preselected comparison. Randomize before rendering the blind sheet.
// Include two identical controls and balance sides within each alternative.
const trials = [
    ['Bold right', 'circle', .25], ['Send', 'circle', .25], ['Thin right', 'circle', .25], ['Bold left', 'rect', .25],
    ['Fast forward', 'circle', .25], ['flag', 'rect', .25], ['paypal', 'circle', .25], ['shopify', 'rect', .25],
    ['Reply', 'circle', 1], ['Play', 'circle', 1], ['heart', 'circle', 1], ['moon', 'circle', 1],
    ['apple', 'circle', 1], ['amazon', 'rect', 1], ['mastercard', 'circle', 1], ['umbrella', 'rect', 1],
    ['lightning', 'circle', 0], ['cloud', 'rect', 0], ['netflix', 'rect', 0], ['slack', 'circle', 0],
    ['Heavy head', 'circle', .25], ['Paper plane', 'circle', .25], ['chat', 'circle', .5], ['stripe', 'rect', .5],
];
function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}
const key = [];
for (const alternative of [0, .25, 1, .5]) {
    const group = shuffle(trials.filter(t => t[2] === alternative));
    assert.equal(group.length % 2, 0);
    for (const [index, [name, shape]] of group.entries()) {
        const [left, right] = index % 2 ? [.5, alternative] : [alternative, .5];
        key.push({ name, shape, left, right });
    }
}
shuffle(key);
const labels = [], layers = [];
for (const [index, trial] of key.entries()) {
    const { name, shape, left, right } = trial;
    trial.id = index + 1;
    const pair = [left, right].map(b => images.get([name, shape, b].join()));
    assert.equal(pair[0].equals(pair[1]), left === right, name);
    const x = (index % 3) * 280, y = Math.floor(index / 3) * 116;
    labels.push(`<text x="${x+12}" y="${y+63}">${String(trial.id).padStart(2, '0')}</text>`);
    for (const [side, input] of pair.entries()) {
        const { width } = await sharp(input).metadata();
        const cx = x + 92 + side * 116, cy = y + 58;
        const size = width / scale;
        if (size === 96) labels.push(`<rect x="${cx-48}" y="${cy-48}" width="96" height="96" rx="${shape === 'circle' ? 48 : 0}" fill="white" stroke="#d3d5d9" stroke-width="2"/>`);
        layers.push({ input, left: cx * scale - width / 2, top: cy * scale - width / 2 });
    }
}
const canvas = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="3360" height="3712" viewBox="0 0 840 928">
    <rect width="840" height="928" fill="#f7f8fa"/><g font-family="Helvetica" font-size="12" fill="#707581">${labels.join('')}</g></svg>`);
await sharp(canvas).composite(layers).png().toFile(join(out, 'blind.png'));
await writeFile(join(out, 'organizer-key.json'), JSON.stringify(key, null, 2));
await writeFile(join(out, 'results.csv'), 'pair,participant,preference(left|right|tie),confidence,notes\n' + key.map(t => t.id + ',,,,\n').join(''));
