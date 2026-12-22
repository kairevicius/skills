import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { randomInt } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { renderPlacement } from './lib.mjs';

// Shuffle equal counts of left and right, with a random extra side for odd counts.
function balancedSides(count) {
    const left = Math.floor(count / 2) + (count % 2 ? randomInt(2) : 0);
    const sides = Array.from({ length: count }, (_, i) => i < left);
    for (let i = count - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [sides[i], sides[j]] = [sides[j], sides[i]];
    }
    return sides;
}

const out = process.argv[2] || 'preference-kit';
await mkdir(out, { recursive: true });
const manifest = JSON.parse(await readFile(new URL('../fixtures/validation/manifest.json', import.meta.url), 'utf8'));
const key = [], rows = [], pairs = [];
const options = { container: 96, element: 60, plate: '#fff', fg: '#111', scale: 4 };
for (const [index, name] of manifest.files.entries()) {
    const file = fileURLToPath(new URL('../fixtures/icons/' + name, import.meta.url));
    const p = await renderPlacement(file, options);
    const mass = await renderPlacement(file, { ...options, blend: 1 });
    for (const [alternative, image] of [['box', p.before.png], ['mass', mass.after.png]]) {
        const id = `pair-${index}-${alternative === 'box' ? 'a' : 'b'}`;
        pairs.push({ id, name, alternative, image, heuristic: p.after.png, identical: p.after.png.equals(image) });
    }
}

// Balance each comparison separately. Identical controls cannot distinguish methods.
for (const method of ['box', 'mass']) {
    const comparisons = pairs.filter(p => p.alternative === method && !p.identical);
    const sides = balancedSides(comparisons.length);
    comparisons.forEach((pair, i) => { pair.heuristicLeft = sides[i]; });
}
for (const { id, name, alternative, image, heuristic, identical, heuristicLeft = randomInt(2) === 1 } of pairs) {
    const inputs = heuristicLeft ? [heuristic, image] : [image, heuristic];
    await sharp({ create: { width: 800, height: 384, channels: 4, background: '#fff' } })
        .composite(inputs.map((input, i) => ({ input, left: i * 416, top: 0 }))).png().toFile(join(out, id + '.png'));
    key.push({ id, left: heuristicLeft ? 'heuristic' : alternative, right: heuristicLeft ? alternative : 'heuristic', fixture: name, identical });
    rows.push(`${id},,,,`);
}
await writeFile(join(out, 'organizer-key.json'), JSON.stringify(key, null, 2) + '\n');
await writeFile(join(out, 'results.csv'), 'pair,participant,preference(left|right|tie),confidence,notes\n' + rows.join('\n') + '\n');
console.log(`Generated stimuli and blank template in ${out}; no participant results.`);
