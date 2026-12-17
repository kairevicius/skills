import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '../skills/optical-balance/scripts/node_modules/playwright-core/index.mjs';

let browser;
before(async () => {
    browser = await chromium.launch({ executablePath: process.env.OPTICAL_CHROMIUM });
});
after(async () => browser?.close());

test('the design report matches its Git fixture and links to readable evidence', async t => {
    const work = mkdtempSync(join(tmpdir(), 'proof-report-'));
    t.after(() => rmSync(work, { recursive: true, force: true }));
    const repo = join(work, 'design');
    const sample = fileURLToPath(new URL('./proof/proof.json', import.meta.url));
    const scripts = fileURLToPath(new URL('../skills/proof/scripts/', import.meta.url));
    const run = (script, ...args) => execFileSync(process.execPath, [join(scripts, script), ...args]);

    run('make-fixture-repo.mjs', '--out', join(work, 'widget'), '--design-out', repo);
    run('render-proof.mjs', sample, '--out', work);
    run('validate-proof.mjs', sample, '--repo', repo, '--git', '--rendered', work);

    for (const width of [320, 390, 768, 1280]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        await page.goto(pathToFileURL(join(work, 'proof.html')).href);
        assert.equal(await page.locator('h1').innerText(), 'Forma design system');
        assert.equal((await page.locator('header').innerText()).match(/Dana Example/g)?.length, 1);
        assert.equal(await page.locator('.work li').count(), 3);
        assert.equal(await page.locator('details[open]').count(), 0);
        assert.equal(await page.locator('.examples a').count(), 3);
        assert.equal(await page.getByRole('link', { name: /Explore the palette/ }).getAttribute('href'),
            'https://kairevicius.com/blog/proof/example/forma.html#palette');
        assert.equal(await page.locator('#e5').isVisible(), false);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        await page.locator('summary').click();
        await page.locator('.citation a[href="#e5"]').first().click();
        assert.equal(await page.locator(':target th').innerText(), 'components/button.stories.tsx');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        const ids = await page.locator('a[href^="#"]').evaluateAll(links => [...new Set(links.map(a => a.hash))]);
        assert.ok(ids.includes('#e5'));
        for (const id of ids) {
            await page.locator(`a[href="${id}"]`).first().click();
            assert.equal(await page.locator(':target').getAttribute('id'), id.slice(1));
        }
        await page.goto(pathToFileURL(join(work, 'proof.html')).href + '#e5');
        await page.reload();
        await page.locator('#e5').waitFor({ state: 'visible', timeout: 3000 });
        assert.equal(await page.locator('details[open]').count(), 1);
        await page.close();
    }
});

test('legacy links reach the portfolio with their query and section intact', async () => {
    const page = await browser.newPage();
    // Intercept the destination so CI needs no access to the portfolio.
    await page.route('https://kairevicius.com/**', route => route.fulfill({ contentType: 'text/html', body: 'OK' }));
    for (const [file, destination] of [
        ['index.html', '/skills'],
        ['character-sheet/index.html', '/skills'],
        ['logo-tile/index.html', '/blog/logo-tile'],
        ['logo-tile/write-up.html', '/blog/logo-tile'],
        ['optical-balance/index.html', '/blog/optical-balance'],
        ['optical-balance/write-up.html', '/blog/optical-balance'],
        ['optical-balance/demo.html', '/blog/optical-balance/demo.html'],
        ['optical-balance/reel.html', '/blog/optical-balance/reel.html'],
        ['proof/index.html', '/blog/proof'],
        ['proof/example/proof.html', '/blog/proof/example/proof.html'],
        ['soft-cad-objects/index.html', '/post/soft-cad-objects'],
    ]) {
        const suffix = '?from=bookmark#example';
        const url = new URL(`../_redirects/${file}${suffix}`, import.meta.url);
        await page.goto(url.href, { waitUntil: 'commit' });
        await page.waitForURL(`https://kairevicius.com${destination}${suffix}`, { timeout: 5000 });
    }
});
