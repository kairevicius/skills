import { mkdirSync, writeFileSync, cpSync } from 'node:fs';
import { sitePage } from './site.mjs';
import { installCommand } from './optical-balance/page-parts.mjs';

const document = (title, description, content) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#fafafa"><title>${title}</title><meta name="description" content="${description}"></head><body><main>${content}</main></body></html>`;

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
<li><a href="character-sheet/"><strong>Character sheet <span aria-hidden="true">↗</span></strong><span>Turn photos of a real person into 13 studio views with the same face, clothes and light, ready for a film's cast.</span></a></li>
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

const proof = sitePage(document('Proof · Claims a reader can check', 'Turn git history into a report whose claims cite commits and files.', `
<h1>Proof <span class="subtitle">· an agent skill</span></h1>
<p>Turn your work in a repository into <em>claims a reader can check</em>.</p>
<p class="meta"><span>Generate · Check</span><a href="#install">Install ↓</a><a href="https://github.com/kairevicius/skills/tree/main/skills/proof">Skill source ↗</a></p>
<h2>What it does</h2>
<p>A CV names a skill. A proof points to the commits and files that show it. The agent extracts one person's work, writes evidence-backed claims, and renders Markdown and HTML reports.</p>
<p>For example, “Added a regression test for duplicate invoices on retry” points a reader to the fix and the test. A reader can inspect both and decide whether the claim holds.</p>
<p class="editorial">Every claim has a reference. Every gap stays visible.</p>
<h2>Generate a proof</h2>
<p>Ask your agent:</p>
<pre class="prompt"><code>Use proof to turn my work in this repository into evidence.
My author email is me@example.com.
Write the gaps as well as the claims.</code></pre>
<p>The skill extracts git evidence, guides the agent's judgment, validates the claims, and renders <code>proof.md</code> and <code>proof.html</code>. Reports contain no source code.</p>
<h2>Check a received proof</h2>
<pre class="prompt"><code>Use proof to check this proof.json against my clone of the repository.</code></pre>
<p>With <code>--git</code>, the validator checks the cited changes and counts against your clone. It flags figures found only in commit titles as self-reported. A passing check cannot establish identity or prove a business result.</p>
<h2 id="install">Install</h2>
<pre><code>${installCommand('one-skill', 'proof')}</code></pre>
<p>The skill needs git and Node. Its scripts have no dependencies.</p>
<p>Set <code>SKILL_ROOT</code> to the installed proof folder. Run the commands from the target repository.</p>
<pre><code>node "$SKILL_ROOT/scripts/git-evidence.mjs" --draft --print --author me@example.com</code></pre>
<p>This creates <code>proof/evidence.json</code> and a draft <code>proof/proof.json</code> with measured fields filled in. Follow <a href="https://github.com/kairevicius/skills/blob/main/skills/proof/SKILL.md">SKILL.md</a> to write, validate, and render the proof.</p>
<h2>Limits</h2>
<p>Proof can cite design assets, documentation and tests in Git. It cannot see work outside the selected history.</p>
<p>Keep the raw evidence local. Redaction hides the repository and profile links. Paths and commit hashes remain visible, and the JSON includes author emails.</p>
<footer><p>MIT · <a href="https://github.com/kairevicius/skills/blob/main/LICENSE">License</a> · <a href="https://github.com/kairevicius/skills">GitHub</a></p></footer>
`), 'proof');

const characterSheet = sitePage(document('Character sheet · One person, thirteen views', 'Turn photos of a real person into 13 matching studio views for a film cast.', `
<h1>Character sheet <span class="subtitle">· an agent skill</span></h1>
<p>Turn photos of a real person into <em>13 studio views of the same face</em>.</p>
<p class="meta"><span>User-invoked</span><a href="#install">Install ↓</a><a href="https://github.com/kairevicius/skills/tree/main/skills/character-sheet">Skill source ↗</a></p>
<h2>What it does</h2>
<p>From one or more photos, the agent describes the person, then generates six head views, three full-body views and four close details. Each view is a separate image with the same clothes, backdrop and light.</p>
<p>The front is made and picked first. It then anchors every other view, so a hard photo cannot pull the views toward different faces.</p>
<h2>Hard photos</h2>
<p>Nine invented people, each from one hard photo: a dark bar, sunglasses, a close selfie, black-and-white film, a group, a far-away street shot, a backlit hijab, tattoos and a video call.</p>
<p><a href="examples/all-9-sheets.jpg"><img src="examples/all-9-sheets.jpg" alt="Nine character sheets, each with the source photo and 13 generated studio views" width="2848" height="2479" style="width:100%;height:auto"></a></p>
<h2 id="install">Install</h2>
<pre><code>${installCommand('one-skill', 'character-sheet')}</code></pre>
<p>The skill needs <code>uv</code> and a Gemini API key in <code>GOOGLE_GENERATIVE_AI_API_KEY</code>. Every view is a paid image call; the script does a dry run first.</p>
<p>Start it by typing its name in your agent. Follow <a href="https://github.com/kairevicius/skills/blob/main/skills/character-sheet/SKILL.md">SKILL.md</a>.</p>
<h2>Limits</h2>
<p>Use it only with the photos of a person who agreed. Personal photos and generated faces stay outside any repository.</p>
<p>Some faces keep a profile at 70 to 80 degrees; a real side photo fixes it.</p>
<footer><p>MIT · <a href="https://github.com/kairevicius/skills/blob/main/LICENSE">License</a> · <a href="https://github.com/kairevicius/skills">GitHub</a></p></footer>
`), 'character-sheet');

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

mkdirSync(new URL('./proof/dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./index.html', import.meta.url), home);
writeFileSync(new URL('./proof/dist/index.html', import.meta.url), proof);
mkdirSync(new URL('./character-sheet/dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./character-sheet/dist/index.html', import.meta.url), characterSheet);
mkdirSync(new URL('./soft-cad-objects/dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./soft-cad-objects/dist/index.html', import.meta.url), softCad);
mkdirSync(new URL('../_site/', import.meta.url), { recursive: true });
writeFileSync(new URL('../_site/index.html', import.meta.url), home);
cpSync(new URL('./optical-balance/dist/', import.meta.url), new URL('../_site/optical-balance/', import.meta.url), { recursive: true });
cpSync(new URL('./logo-tile/dist/', import.meta.url), new URL('../_site/logo-tile/', import.meta.url), { recursive: true });
cpSync(new URL('./proof/dist/', import.meta.url), new URL('../_site/proof/', import.meta.url), { recursive: true });
cpSync(new URL('./character-sheet/dist/', import.meta.url), new URL('../_site/character-sheet/', import.meta.url), { recursive: true });
cpSync(new URL('./character-sheet/examples/', import.meta.url), new URL('../_site/character-sheet/examples/', import.meta.url), { recursive: true });
cpSync(new URL('./soft-cad-objects/dist/', import.meta.url), new URL('../_site/soft-cad-objects/', import.meta.url), { recursive: true });
cpSync(new URL('./soft-cad-objects/examples/', import.meta.url), new URL('../_site/soft-cad-objects/examples/', import.meta.url), { recursive: true });
console.log('Site assembly PASS: home, optical-balance, write-up, demo, logo-tile, proof, character-sheet, soft-cad-objects');
