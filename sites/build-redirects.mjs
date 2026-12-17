// GitHub Pages supports static files. Publish only these forwarding pages, never the local fixture gallery.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const output = fileURLToPath(new URL('../_redirects/', import.meta.url));
const portfolio = 'https://kairevicius.com';
const routes = {
    'index.html': '/skills',
    'optical-balance/index.html': '/blog/optical-balance',
    'optical-balance/write-up.html': '/blog/optical-balance',
    'optical-balance/demo.html': '/blog/optical-balance/demo.html',
    'optical-balance/reel.html': '/blog/optical-balance/reel.html',
    'logo-tile/index.html': '/blog/logo-tile',
    'logo-tile/write-up.html': '/blog/logo-tile',
    'proof/index.html': '/blog/proof',
    'proof/example/proof.html': '/blog/proof/example/proof.html',
    'soft-cad-objects/index.html': '/post/soft-cad-objects',
    'character-sheet/index.html': '/skills',
};

for (const [file, path] of Object.entries(routes)) {
    const url = portfolio + path;
    const target = join(output, file);
    mkdirSync(dirname(target), { recursive: true });
    // Preserve bookmarks such as #example and #e5. Meta refresh covers readers without JavaScript.
    writeFileSync(target, `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<title>Moved to kairevicius.com</title>
<link rel="canonical" href="${url}">
<script>location.replace("${url}" + location.search + location.hash)</script>
<meta http-equiv="refresh" content="0;url=${url}">
</head><body><a href="${url}">Continue to kairevicius.com</a></body></html>
`);
}

for (const file of readdirSync(output, { recursive: true, withFileTypes: true })) {
    if (file.isDirectory()) continue;
    const path = relative(output, join(file.parentPath, file.name)).split(sep).join('/');
    if (!Object.hasOwn(routes, path)) throw new Error(`Unexpected file in the Pages deployment: ${path}`);
}
