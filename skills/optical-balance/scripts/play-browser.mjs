import assert from 'node:assert/strict';
import { join } from 'node:path';
import sharp from 'sharp';
import { GATES, measureFile, offCenter, parseColor, renderPlacement } from './lib.mjs';

// Round joins expand an equilateral triangle by r on each side.
// Keep the visible width at 18 in a padded 24-unit viewBox.
export function playTriangle(r, color = '#111') {
    const halfBase = (18 - 2 * r) / Math.sqrt(3);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
        <path d="M${3+r} ${12-halfBase}v${2*halfBase}L${21-r} 12Z" fill="${color}"
            stroke="${color}" stroke-width="${2*r}" stroke-linejoin="round"/>
    </svg>`;
}

// Independent of the centering model. Split the circle into three 120° sectors.
// The difference between extreme radii equals the difference between rim gaps.
function gapSpread({ data, width }, plate, fg) {
    const radii = [0, 0, 0];
    const bg = parseColor(plate).r, contrast = parseColor(fg).r - bg;
    for (let i = 0; i < width * width; i++) {
        // These monochrome fixtures have high contrast in the red channel.
        if (data[4*i+3] < 128 || (data[4*i] - bg) / contrast < 0.5) continue;
        const x = i % width + 0.5 - width / 2;
        const y = Math.floor(i / width) + 0.5 - width / 2;
        const corner = Math.abs(y) < Math.sqrt(3) * x ? 0 : y < 0 ? 1 : 2;
        radii[corner] = Math.max(radii[corner], Math.hypot(x, y));
    }
    assert.ok(radii.every(r => r > 0));
    return Math.max(...radii) - Math.min(...radii);
}

export async function checkPlayButtons(browser, out) {
    const scale = 4, cell = 72, columns = 8;
    const cases = [];
    for (const fraction of [0, 0.12, 0.22]) {
        for (const [container, element] of [[56, 24], [36, 16]]) {
            for (const [plate, fg] of [['#17191c', '#fff'], ['#e7e9ec', '#111']]) {
                const svg = playTriangle(18 * fraction, fg);
                for (const blend of [0.5, 1]) {
                    const { offset } = await renderPlacement(Buffer.from(svg), { shape: 'circle', container, element, scale, plate, play: blend === 1 });
                    const move = `translate(${offset.x.toFixed(2)}%, ${offset.y.toFixed(2)}%)`;
                    cases.push({ container, plate, fg, blend, html: `<div style="background:${plate};width:${container}px">
                        <span style="width:${element}px;transform:${move}">${svg}</span></div>` });
                }
            }
        }
    }

    const viewport = { width: columns * cell, height: cases.length / columns * cell };
    const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
    await page.setContent(`<!doctype html><style>
        body { margin:0; display:grid; grid-template-columns:repeat(${columns},${cell}px); grid-auto-rows:${cell}px; place-items:center }
        div { aspect-ratio:1; border-radius:50%; overflow:hidden; display:grid; place-items:center }
        svg { display:block; width:100%; height:auto }
    </style>${cases.map(c => c.html).join('')}`);
    // Include the white page around each plate to exercise the screenshot mask.
    const screenshot = await page.screenshot({ path: join(out, 'play-4x.png') });
    await page.close();

    const errors = [], midpoint = [], full = [];
    for (const [i, { container, plate, fg, blend }] of cases.entries()) {
        const inset = (cell - container) / 2;
        const left = ((i % columns) * cell + inset) * scale;
        const top = (Math.floor(i / columns) * cell + inset) * scale;
        const width = container * scale;
        const crop = await sharp(screenshot).extract({ left, top, width, height: width }).png().toBuffer();
        const measured = await measureFile(crop, { bg: plate, circle: true, blend });
        const error = offCenter(measured).pct;
        assert.ok(error <= GATES.offCenterPct, `play cell ${i} at blend ${blend}: ${error}%`);
        const spread = gapSpread(measured.raw, plate, fg) / scale;
        if (blend === 1) {
            assert.ok(spread < midpoint.at(-1), `play cell ${i} did not improve rim clearance`);
            full.push(spread);
            errors.push(error);
        } else midpoint.push(spread);
    }
    return { fullBlendCount: errors.length, worstFullBlendPct: Math.max(...errors),
        worstGapSpreadPx: { midpoint: Math.max(...midpoint), full: Math.max(...full) } };
}
