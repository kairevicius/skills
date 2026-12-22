import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { renderPlacement, measureFile, offCenter, sizeSpread, GATES } from './lib.mjs';
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { checkPlayButtons } from './play-browser.mjs';
import { checkChevrons } from './chevron-browser.mjs';

const root = new URL('../', import.meta.url);

// Use the CLI output verbatim, including the cropped files' different origins.
async function checkStrip(page, out) {
    const dir = fileURLToPath(new URL('fixtures/icons/', root));
    const files = (await readdir(dir)).filter(name => name.endsWith('.svg')).sort().map(name => join(dir, name));
    const scale = await page.evaluate(() => devicePixelRatio);
    const result = spawnSync(process.execPath, [
        fileURLToPath(new URL('./optical.mjs', import.meta.url)), 'strip', ...files,
        '--height', '24', '--scale', String(scale), '--out', join(out, 'strip.png'), '--export', out, '--json',
    ], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const { logos, spread } = JSON.parse(result.stdout);
    const scores = {};
    for (const mode of ['before', 'file', 'crop']) {
        const cells = await Promise.all(logos.map(async ({ file, css }) => {
            const png = mode === 'crop';
            const path = png ? join(out, basename(file, '.svg') + '@' + scale + 'x.png') : file;
            const src = 'data:image/' + (png ? 'png' : 'svg+xml') + ';base64,' + (await readFile(path)).toString('base64');
            const style = mode === 'before' ? 'height:24px' : css.positioned[mode];
            return `<div><img src="${src}" style="${style}"></div>`;
        }));
        await page.setContent(`<!doctype html><style>
            body { margin:0; display:grid; grid-template-columns:repeat(8, 60px); background:white }
            div { position:relative; height:60px; display:grid; place-items:center; overflow:clip }
        </style>${cells.join('')}`);
        await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
        const screenshot = await page.locator('body').screenshot({ path: join(out, 'strip-' + mode + '.png') });
        const readings = await Promise.all(logos.map(async (_, i) => {
            const side = 60 * scale;
            const crop = { left: (i % 8) * side, top: Math.floor(i / 8) * side, width: side, height: side };
            return measureFile(await sharp(screenshot).extract(crop).png().toBuffer(), { bg: '#fff' });
        }));
        scores[mode] = sizeSpread(readings.map(m => m.perceivedSize));
        if (mode !== 'before') assert.ok(readings.every(m => offCenter(m).pct <= GATES.offCenterPct), mode);
    }
    assert.ok(scores.before > GATES.sizeSpreadPct, JSON.stringify(scores));
    assert.ok(scores.file <= GATES.sizeSpreadPct, JSON.stringify(scores));
    assert.ok(Math.abs(scores.crop - spread) < 0.001, JSON.stringify(scores));
    return scores;
}

const fixture = fileURLToPath(new URL('fixtures/icons/triangle-fill.svg', root));
const placement = await renderPlacement(fixture, { container: 96, element: 60, plate: '#fff', fg: '#111', scale: 2 });
const icon = await readFile(fixture, 'utf8');
const css = `translate(${placement.offset.x}%, ${placement.offset.y}%)`;
const executablePath = process.env.OPTICAL_CHROMIUM;
let browser;
try {
    browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), args: ['--no-sandbox'] });
} catch (error) {
    if (!/executable.*(doesn.t exist|not found)|ENOENT/i.test(error.message)) throw error;
    throw new Error(`Chromium was not found${executablePath ? ` at OPTICAL_CHROMIUM=${executablePath}` : ' by playwright-core'}. Run npx playwright-core install chromium from this scripts folder, or set OPTICAL_CHROMIUM to an installed browser.`, { cause: error });
}
try {
    const context = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 500, height: 300 } });
    const page = await context.newPage();
    await page.setContent(`<style>body{margin:0;background:white}#container{width:96px;height:96px;display:flex;align-items:center;justify-content:center;background:#fff;color:#111}svg{width:60px;height:60px;flex:none}#text{width:160px;height:60px;display:flex;align-items:center;justify-content:center;background:white;color:#111;font:24px sans-serif}</style><div id="container">${icon}</div><div id="text"><span>Ag</span></div><img width="1" height="1" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1' height='1'%3E%3C/svg%3E">`);
    await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(image => image.decode()));
    });
    const out = process.env.OPTICAL_PROOF_DIR || join(tmpdir(), 'optical-browser-proof');
    await mkdir(out, { recursive: true });
    const container = page.locator('#container');
    await container.screenshot({ path: join(out, 'before.png'), animations: 'disabled' });
    await page.locator('#container svg').evaluate((el, transform) => { el.style.transform = transform; }, css);
    await container.screenshot({ path: join(out, 'after.png'), animations: 'disabled' });
    const before = offCenter(await measureFile(join(out, 'before.png'), { bg: '#fff' }));
    const after = offCenter(await measureFile(join(out, 'after.png'), { bg: '#fff' }));
    assert.ok(before.pct > 1, JSON.stringify(before));
    assert.ok(after.pct <= 1, JSON.stringify(after));
    const check = spawnSync(process.execPath, [fileURLToPath(new URL('./optical.mjs', import.meta.url)), 'check', join(out, 'after.png'), '--bg', '#fff', '--json'], { encoding: 'utf8' });
    assert.equal(check.status, 0, check.stdout + check.stderr);
    assert.equal(JSON.parse(check.stdout)[0].pass, true);
    const amazonFile = fileURLToPath(new URL('fixtures/colour/amazon-color.svg', root));
    const amazon = await renderPlacement(amazonFile, { container: 200, element: 112, plate: '#fff' });
    await page.evaluate(html => { document.body.insertAdjacentHTML('beforeend', html); }, `<style>#amazon{width:200px;height:200px;display:flex;align-items:center;justify-content:center;background:white}#amazon svg{width:112px;height:112px;flex:none;transform:translate(${amazon.offset.x}%,${amazon.offset.y}%)}</style><div id="amazon">${await readFile(amazonFile, 'utf8')}</div>`);
    await page.locator('#amazon').screenshot({ path: join(out, 'amazon-after.png') });
    const amazonAfter = offCenter(await measureFile(join(out, 'amazon-after.png'), { bg: '#fff' }));
    assert.ok(amazonAfter.pct <= 1, JSON.stringify(amazonAfter));
    console.log('Colour Amazon browser PASS: '+JSON.stringify({ offset: amazon.offset, after: amazonAfter }));
    const text = page.locator('#text');
    await text.screenshot({ path: join(out, 'text-before.png') });
    const textMeasure = await measureFile(join(out, 'text-before.png'), { bg: '#fff' });
    await page.locator('#text span').evaluate((el, offset) => { el.style.transform = `translate(${offset.x / 2}px, ${offset.y / 2}px)`; }, textMeasure.offset);
    await text.screenshot({ path: join(out, 'text-after.png') });
    const textAfter = offCenter(await measureFile(join(out, 'text-after.png'), { bg: '#fff' }));
    assert.ok(textAfter.pct <= 1, JSON.stringify(textAfter));
    const values = await container.evaluate(el => ({ background: getComputedStyle(el).backgroundColor, foreground: getComputedStyle(el).color, dpr: devicePixelRatio }));
    const stripSpread = await checkStrip(page, out);
    const playButtons = await checkPlayButtons(browser, out);
    const chevrons = await checkChevrons(browser, out);
    const report = { css, before, after, amazonAfter, textAfter, stripSpread, playButtons, chevrons, ...values };
    await writeFile(join(out, 'browser-proof.json'), JSON.stringify(report, null, 2)+'\n');
    console.log('Browser PASS: '+JSON.stringify(report));
} finally {
    await browser.close();
}
