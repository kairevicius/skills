import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { document, sitePage } from '../site.mjs';
import { installCommand } from '../optical-balance/page-parts.mjs';

const local = path => fileURLToPath(new URL(path, import.meta.url));
const read = path => readFileSync(local(path), 'utf8');
const example = local('dist/example/');
const source = local('proof.json');
const scripts = local('../../skills/proof/scripts/');
mkdirSync(example, { recursive: true });
execFileSync(process.execPath, [scripts + 'validate-proof.mjs', source]);
execFileSync(process.execPath, [scripts + 'render-proof.mjs', source, '--out', example]);
copyFileSync(source, local('dist/example/proof.json'));

const report = JSON.parse(read('proof.json'));
const claim = report.claims.find(entry => entry.category === 'documentation');
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const title = `Proof of work — ${escape(report.subject.name)}`;
const html = 'example/proof.html';
const citations = claim.evidence_refs.map(id =>
    `<a href="${html}#${id}" aria-label="Show evidence ${id} in the report">${id}</a>`
).join(' ');
const downloadIcon = '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>';
const preview = `
<figure class="report">
  <div class="report-card">
    <div class="report-peek" inert>
      <iframe title="Report preview" src="${html}" loading="lazy" sandbox tabindex="-1"></iframe>
    </div>
    <div class="report-meta">
      <div>${title}<span class="small">${report.summary.authored_commits} authored commits · ${report.summary.files_touched} files touched</span></div>
      <a href="${html}" aria-label="Preview proof of work">Preview</a>
    </div>
  </div>
  <figcaption>“${escape(claim.claim)}” ${citations}
    <p>${escape(report.gaps[0])}</p>
  </figcaption>
</figure>
<dialog id="report-viewer" aria-label="${title}">
  <div class="report-tools">
    <a href="${html}" download aria-label="Download HTML">${downloadIcon}HTML</a>
    <a href="example/proof.md" download aria-label="Download Markdown">${downloadIcon}Markdown</a>
    <a href="example/proof.json" download aria-label="Download JSON">${downloadIcon}JSON</a>
    <button type="button" aria-label="Close" autofocus>×</button>
  </div>
</dialog>
<script type="module">${read('preview.js')}</script>`;

const proof = sitePage(document('Proof · Claims a reader can check', 'Turn git history into a report whose claims cite commits and files.', `
<h1>Proof <span class="subtitle">· an agent skill</span></h1>
<p>Turn your work in a repository into <em>claims a reader can check</em>.</p>
<p class="meta"><span>Generate · Check</span><a href="#install">Install ↓</a><a href="https://github.com/kairevicius/skills/tree/main/skills/proof">Skill source ↗</a></p>
<h2>What it does</h2>
<p>A CV names a skill. A proof points to the commits and files that show it. The agent extracts one person's work, writes evidence-backed claims, and renders Markdown and HTML reports.</p>
<h2 id="example">A sample report</h2>
<p>Dana Example is a fictional designer. This report uses a <a href="https://github.com/kairevicius/skills/blob/main/sites/proof/README.md#reproduce-the-sample-report">test repository</a>. Did Dana build the button or document it?</p>
${preview}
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

writeFileSync(local('dist/index.html'), proof.replace('</head>', `<style>${read('preview.css')}</style></head>`));
