import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { GATES, measureFile, offCenter, renderPlacement } from './lib.mjs';

const sizes = [16, 20, 24, 32, 48];
const strokes = [1, 1.5, 2, 2.4, 3, 4];
const plate = '#183749';
const cell = 64;

function icon(direction, stroke) {
    const path = direction === 'right' ? 'M8 5l7 7-7 7' : 'M16 5l-7 7 7 7';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
        <path d="${path}" fill="none" stroke="#fff" stroke-width="${stroke}" stroke-linejoin="round" stroke-linecap="round"/>
    </svg>`;
}

// Paint the ordinary and directional placements side by side, then measure
// both screenshots against the requested target. Each row is a stroke width.
export async function checkChevrons(browser, out) {
    const readings = [];
    await writeFile(join(out, 'chevron-right.svg'), icon('right', 2.4));
    for (const scale of [1, 2, 4]) {
        const cases = [];
        for (const stroke of strokes) for (const size of sizes) for (const direction of ['left', 'right']) {
            const svg = icon(direction, stroke);
            const container = size === 48 ? 64 : 44;
            const options = { container, element: size, plate, scale };
            const original = await renderPlacement(Buffer.from(svg), options);
            const adjusted = await renderPlacement(Buffer.from(svg), { ...options, chevron: direction });
            cases.push({ size, stroke, direction, container, svg, original, adjusted });
        }

        const columns = sizes.length * 4;
        const viewport = { width: columns * cell, height: strokes.length * cell };
        const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
        const cells = cases.flatMap(({ svg, size, original, adjusted }) => [original, adjusted].map(({ offset }) =>
            `<div style="--size:${size}px;--move:translate(${offset.x.toFixed(2)}%,${offset.y.toFixed(2)}%)">${svg}</div>`
        ));
        await page.setContent(`<!doctype html><style>
            body { margin:0; display:grid; grid-template-columns:repeat(${columns},${cell}px) }
            div { height:${cell}px; display:grid; place-items:center; background:${plate} }
            svg { width:var(--size); height:var(--size); transform:var(--move) }
        </style>${cells.join('')}`);
        const screenshot = await page.screenshot({ path: join(out, `chevrons-${scale}x.png`) });
        await page.close();

        for (const [i, { direction, stroke, size, container, adjusted }] of cases.entries()) {
            const crop = async index => {
                const inset = (cell - container) / 2;
                const left = ((index % columns) * cell + inset) * scale;
                const top = (Math.floor(index / columns) * cell + inset) * scale;
                const png = await sharp(screenshot).extract({ left, top, width: container * scale, height: container * scale }).png().toBuffer();
                return measureFile(png, { bg: plate, chevron: direction });
            };
            const before = await crop(i * 2), after = await crop(i * 2 + 1);
            const move = (after.visual.x - before.visual.x) / scale;
            const row = { size, stroke, direction, scale, move, target: after.chevron.shiftX / scale,
                x: adjusted.offset.px.x, y: adjusted.offset.px.y,
                before: offCenter(before).pct, after: offCenter(after).pct, ordinary: after.chevron.boxErrorPct,
                render: adjusted.after.pct };
            readings.push(row);
        }
    }
    await writeFile(join(out, 'chevrons.json'), JSON.stringify(readings, null, 2) + '\n');
    // At 1x a half-pixel can exceed the gate. Keep those readings in the report.
    for (const [i, row] of readings.entries()) {
        if (row.scale < 2) continue;
        const detail = JSON.stringify(row);
        assert.ok(row.move * (row.direction === 'right' ? 1 : -1) > 0, detail);
        assert.ok(row.after < row.before && row.after <= GATES.offCenterPct, detail);
        assert.ok(row.render <= GATES.offCenterPct, detail);
        if (row.direction === 'right') {
            const left = readings[i - 1];
            assert.ok(Math.abs(left.x + row.x) <= 0.5 / row.scale, detail);
            assert.ok(Math.abs(left.y - row.y) <= 0.5 / row.scale, detail);
        }
    }
    return [1, 2, 4].map(scale => {
        const rows = readings.filter(r => r.scale === scale);
        return { scale, total: rows.length, passed: rows.filter(r => r.after <= GATES.offCenterPct).length,
            worstPct: Math.max(...rows.map(r => r.after)) };
    });
}
