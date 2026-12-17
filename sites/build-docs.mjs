// Local reference pages and measurement checks only. Pages publishes redirects from build-redirects.mjs.
import { mkdirSync, writeFileSync, cpSync } from 'node:fs';
import { document, sitePage } from './site.mjs';
import './proof/build-docs.mjs';
import { installCommand } from './optical-balance/page-parts.mjs';

const home = sitePage(document('Skills · Measure and verify', 'Agent skills for optical balance and evidence from git history.', `
<h1>Skills <span class="subtitle">· for agents that measure and verify</span></h1>
<p>Make a design decision you can repeat. Turn a claim into <em>evidence you can check</em>.</p>
<div class="preview-strip">
<a href="optical-balance/" aria-label="Optical logo centering"><img src="optical-balance/assets/amazon-visual.webp" alt="Amazon wordmark centered optically on a tile"></a>
<a href="optical-balance/write-up.html" aria-label="Read the optical balance method"><img src="optical-balance/assets/play-after.webp" alt="Play icon centered optically in a button"></a>
<a href="optical-balance/demo.html" aria-label="Try the optical alignment demo"><img src="optical-balance/assets/vercel-visual.webp" alt="Triangle centered optically in a disc"></a>
</div>
<p class="meta"><span>Any agent that reads skills</span><a href="#install">Install ↓</a><a href="https://github.com/kairevicius/skills">Source ↗</a></p>
<h2>Choose a skill</h2>
<p>Each skill has one job, a repeatable workflow, and scripts that check its output.</p>
<ul class="skill-list">
<li><a href="optical-balance/"><strong>Optical balance <span aria-hidden="true">↗</span></strong><span>Center and size logos and icons by what the eye sees. Get the CSS offset and check the rendered result.</span></a></li>
<li><a href="logo-tile/"><strong>Logo tile <span aria-hidden="true">↗</span></strong><span>Bake company logos once into one even tile. Set the shape, the edge and the initials fallback so a list looks like one set.</span></a></li>
<li><a href="proof/"><strong>Proof <span aria-hidden="true">↗</span></strong><span>Turn one person's git history into claims backed by commits and files. Re-derive a received proof before trusting it.</span></a></li>
<li><a href="soft-cad-objects/"><strong>Soft CAD objects <span aria-hidden="true">↗</span></strong><span>Model product objects in Blender and render every one in the same soft blue look, with one outline and no shadows.</span></a></li>
</ul>
<h2 id="install">Install</h2>
<p>Use the skills CLI. It asks which skills and agents to install for.</p>
<pre><code>${installCommand('whole-set')}</code></pre>
<p>Add <code>-a &lt;agent&gt;</code> to choose agents, such as <code>-a codex -a cursor</code>. Add <code>-g</code> for a user install.</p>
<p>Without the CLI, copy a folder from <code>skills/</code> into your agent's skills folder. Follow its <code>SKILL.md</code> for setup.</p>
<h2>Use it</h2>
<p>Ask your agent to run a skill against your actual asset or repository.</p>
<pre class="prompt"><code>Use optical-balance to center this logo in its tile.
Use proof to turn my work in this repository into evidence.</code></pre>
<h2>Read the method</h2>
<p><a href="optical-balance/write-up.html">The box is not the ink</a> walks through the optical measurements. The <a href="optical-balance/demo.html">live demo</a> lets you compare the alignment rules.</p>
<footer><p>MIT · <a href="https://github.com/kairevicius/skills/blob/main/LICENSE">License</a> · <a href="https://github.com/kairevicius/skills">GitHub</a></p></footer>
`), 'home');

const softCad = sitePage(document('Soft CAD objects · One look for every object', 'Model product objects in Blender and render them in one locked soft CAD look.', `
<h1>Soft CAD objects <span class="subtitle">· an agent skill</span></h1>
<p>Model a product object and render it in <em>the same look as every other one</em>.</p>
<p class="meta"><span>Blender 5.2</span><a href="#install">Install ↓</a><a href="https://github.com/kairevicius/skills/tree/main/skills/soft-cad-objects">Skill source ↗</a></p>
<h2>What it does</h2>
<p>The agent plans the object as an industrial designer would: parts, proportions, split lines, real buttons and dials. It writes only the object. A kit builds the parts, and one script renders them.</p>
<p>The look is locked: pastel blue lit without lamps, one blue-gray outline, a flat light background and no shadows. A new object matches the set without tuning.</p>
<h2>Nine objects</h2>
<p>A radio, a coffee grinder, a handheld console, a desk fan, an alarm clock, a turntable, a walkie-talkie, a projector and an air purifier, from <code>scripts/gallery.py</code>.</p>
<p><a href="examples/objects-sheet.webp"><img src="examples/objects-sheet.webp" alt="Nine product objects rendered in pastel blue with a thin blue-gray outline, in a three by three grid" width="2400" height="2400" style="width:100%;height:auto"></a></p>
<h2 id="install">Install</h2>
<pre><code>${installCommand('one-skill', 'soft-cad-objects')}</code></pre>
<p>The skill needs Blender 5.2. Set <code>SKILL_ROOT</code> to the installed folder and <code>BLENDER</code> to the Blender executable.</p>
<pre><code>"$BLENDER" -b --python "$SKILL_ROOT/scripts/softcad.py" -- out "$SKILL_ROOT/scripts/gallery.py"</code></pre>
<p>Then ask your agent for an object in the soft CAD style. Follow <a href="https://github.com/kairevicius/skills/blob/main/skills/soft-cad-objects/SKILL.md">SKILL.md</a>.</p>
<h2>Limits</h2>
<p>It renders stills of generic forms. It adds no text or logos, and it does not copy a real product's design.</p>
<p>The kit is tested on Blender 5.2.2. Other versions may name shader sockets differently.</p>
<footer><p>MIT · <a href="https://github.com/kairevicius/skills/blob/main/LICENSE">License</a> · <a href="https://github.com/kairevicius/skills">GitHub</a></p></footer>
`), 'soft-cad-objects');

writeFileSync(new URL('./index.html', import.meta.url), home);
mkdirSync(new URL('./soft-cad-objects/dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./soft-cad-objects/dist/index.html', import.meta.url), softCad);
mkdirSync(new URL('../_site/', import.meta.url), { recursive: true });
writeFileSync(new URL('../_site/index.html', import.meta.url), home);
cpSync(new URL('./optical-balance/dist/', import.meta.url), new URL('../_site/optical-balance/', import.meta.url), { recursive: true });
cpSync(new URL('./logo-tile/dist/', import.meta.url), new URL('../_site/logo-tile/', import.meta.url), { recursive: true });
cpSync(new URL('./proof/dist/', import.meta.url), new URL('../_site/proof/', import.meta.url), { recursive: true });
cpSync(new URL('./soft-cad-objects/dist/', import.meta.url), new URL('../_site/soft-cad-objects/', import.meta.url), { recursive: true });
cpSync(new URL('./soft-cad-objects/examples/', import.meta.url), new URL('../_site/soft-cad-objects/examples/', import.meta.url), { recursive: true });
console.log('Site assembly PASS: home, optical-balance, write-up, demo, logo-tile, proof, soft-cad-objects');
