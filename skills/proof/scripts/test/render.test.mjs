import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync, symlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  renderMarkdown,
  renderHtml,
  forgeBase,
  levelLabel,
  monthName,
} from "../lib/render.mjs";

const exampleUrl = new URL("../../fixtures/proof.example.json", import.meta.url);
const example = JSON.parse(readFileSync(exampleUrl, "utf8"));

// A synthetic proof.json written against the OLDER 0.1.2 schema (no `short`,
// no `capabilities`, no `narrative`, no `subject_slice`, no
// `ai_coauthored_commits`) — fictional subject and project, placeholder
// repeated-hex SHAs. It pins two regressions a real 0.1.2 document once
// exposed, where a hand-rendered report drifted from its source JSON: a
// multi-em-dash headline had its dashes flattened to commas, and a stack
// entry's parenthetical gloss ("MCP (Model Context Protocol)") was dropped
// to just "MCP". A pure-function renderer must reproduce neither drift.
const legacyUrl = new URL("./fixtures/proof.0.1.2.json", import.meta.url);
const legacyDoc = JSON.parse(readFileSync(legacyUrl, "utf8"));

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function rowFor(html, id) {
  const m = html.match(new RegExp(`<tr id="${id}">.*?</tr>`, "s"));
  return m ? m[0] : "";
}

function hasUrl(html) {
  return /https?:\/\//.test(html);
}

test("rendering the same document twice is byte-identical", () => {
  assert.equal(renderMarkdown(example), renderMarkdown(example));
  assert.equal(renderHtml(example), renderHtml(example));
  assert.equal(renderMarkdown(clone(example)), renderMarkdown(clone(example)));
});

test("the headline and every stack name appear verbatim in both renders", () => {
  const md = renderMarkdown(example);
  const html = renderHtml(example);
  assert.ok(md.includes(example.subject.headline), "markdown headline diverged");
  assert.ok(html.includes(example.subject.headline), "html headline diverged");
  for (const s of example.stack) {
    assert.ok(md.includes(s.name), `markdown missing stack name ${s.name}`);
    assert.ok(html.includes(s.name), `html missing stack name ${s.name}`);
  }
});

test("each contribution links to its evidence in Sources", () => {
  const html = renderHtml(example);
  const cited = new Set(example.claims.flatMap(claim => claim.evidence_refs));
  assert.ok(cited.size > 0);
  for (const id of cited) {
    assert.ok(html.includes(`href="#${id}"`), `no anchor link for ${id}`);
    assert.ok(html.includes(`id="${id}"`), `no register row for ${id}`);
  }
});

test("html has no script, no dark-mode override, no stray http (redacted example), and print styles", () => {
  const html = renderHtml(example);
  assert.ok(!html.includes("<script"));
  assert.ok(!html.includes("prefers-color-scheme"));
  assert.ok(!hasUrl(html), "redacted example must carry zero forge/profile links");
  assert.ok(html.includes("@media print"));
  assert.ok(html.includes("print-color-adjust"));
});

test("a 0.1.2 document renders without throwing and keeps its headline and stack gloss verbatim", () => {
  let md;
  assert.doesNotThrow(() => {
    md = renderMarkdown(legacyDoc);
    renderHtml(legacyDoc);
  });
  assert.ok(md.includes(legacyDoc.subject.headline.slice(1)), "em dashes did not survive verbatim");
  assert.ok(md.includes("MCP (Model Context Protocol)"), "stack gloss was dropped");
});

test("a non-redacted document with a known forge yields commit/blob/pull links, never for metric evidence", () => {
  const doc = clone(example);
  doc.repository.redacted = false;
  doc.repository.name = "org/repo";
  doc.repository.remote = "git@github.com:org/repo.git";
  doc.evidence.push(
    { id: "e8", type: "file", ref: "src/index.ts", description: "Entry point." },
    { id: "e7", type: "pull_request", ref: "#142", description: "The PR that shipped it." },
  );
  const html = renderHtml(doc);

  const commitSha = doc.evidence.find((e) => e.id === "e2").ref;
  assert.ok(html.includes(`https://github.com/org/repo/commit/${commitSha}`));
  assert.ok(html.includes(`https://github.com/org/repo/blob/${doc.repository.head_sha}/src/index.ts`));
  assert.ok(html.includes("https://github.com/org/repo/pull/142"));

  const metricRow = rowFor(html, "e5");
  assert.ok(metricRow.length > 0, "metric row e5 not found");
  assert.ok(!metricRow.includes("<a "), "metric evidence must never render a link");
});

test("forgeBase normalizes the three git remote shapes and rejects garbage", () => {
  assert.equal(forgeBase("https://github.com/org/repo.git"), "https://github.com/org/repo");
  assert.equal(forgeBase("https://github.com/org/repo"), "https://github.com/org/repo");
  assert.equal(forgeBase("git@github.com:org/repo.git"), "https://github.com/org/repo");
  assert.equal(forgeBase("ssh://git@github.com/org/repo.git"), "https://github.com/org/repo");
  assert.equal(forgeBase("not a remote at all"), null);
  assert.equal(forgeBase(""), null);
  assert.equal(forgeBase(null), null);
});

test("a report names the project and presents each contribution once before verification", () => {
  const doc = clone(example);
  doc.repository.redacted = false;
  doc.repository.project.name = "Example project";
  doc.claims[0].claim = "Added file export.";
  doc.skills.push({ ...doc.skills[0], name: "Another skill" });
  for (const report of [renderHtml(doc), renderMarkdown(doc)]) {
    assert.ok(report.indexOf("Example project") < report.indexOf("Selected contributions"));
    assert.equal(report.split("Added file export.").length, 2);
    assert.ok(report.indexOf("Added file export.") < report.indexOf("Sources"));
    assert.ok(report.indexOf("Git evidence and scope") < report.indexOf("Sources"));
    assert.doesNotMatch(report, /█|░/);
  }
  doc.repository.redacted = true;
  const header = renderHtml(doc).split("<header>")[1].split("</header>")[0];
  for (const intro of [header, renderMarkdown(doc).split("## Selected contributions")[0]]) {
    assert.ok(!intro.includes("Example project"));
    assert.equal(intro.split(doc.subject.name).length, 2);
  }
});

test("paths with the same filename remain distinguishable in a contribution", () => {
  const doc = clone(example);
  doc.evidence.push(
    { id: "e80", type: "file", ref: "web/index.ts", description: "First file." },
    { id: "e81", type: "file", ref: "cli/index.ts", description: "Second file." }
  );
  doc.claims[0].evidence_refs = ["e80", "e81"];
  const row = renderHtml(doc).split('class="citation">')[1].split("</p>")[0];
  assert.ok(row.includes(">web/index.ts</a>"));
  assert.ok(row.includes(">cli/index.ts</a>"));
});

test("levelLabel maps every schema level to its evidence-strength phrase", () => {
  assert.equal(levelLabel("very_strong"), "Extensive evidence");
  assert.equal(levelLabel("strong"), "Strong evidence");
  assert.equal(levelLabel("moderate"), "Moderate evidence");
  assert.equal(levelLabel("weak"), "Thin evidence");
});

test("monthName renders a YYYY-MM key as a full month name and year", () => {
  assert.equal(monthName("2025-01"), "January 2025");
});

const cliPath = fileURLToPath(new URL("../render-proof.mjs", import.meta.url));
const exampleJsonPath = fileURLToPath(exampleUrl);

test("the CLI writes both proof.md and proof.html to --out by default", () => {
  const outDir = mkdtempSync(join(tmpdir(), "proof-render-test-"));
  execFileSync(process.execPath, [cliPath, exampleJsonPath, "--out", outDir]);
  assert.ok(existsSync(join(outDir, "proof.md")));
  assert.ok(existsSync(join(outDir, "proof.html")));
});

test("--stdout --md prints exactly the markdown render", () => {
  const stdout = execFileSync(process.execPath, [cliPath, exampleJsonPath, "--stdout", "--md"], { encoding: "utf8" });
  assert.equal(stdout, renderMarkdown(example));
});

test("--stdout without --md/--html, or with both, is a usage error", () => {
  assert.throws(() => execFileSync(process.execPath, [cliPath, exampleJsonPath, "--stdout"], { stdio: "pipe" }));
  assert.throws(() => execFileSync(process.execPath, [cliPath, exampleJsonPath, "--stdout", "--md", "--html"], { stdio: "pipe" }));
});

test("the markdown and HTML trust-note sentences are identical modulo markup, with explicit limits on what Git can verify", () => {
  const md = renderMarkdown(example);
  const html = renderHtml(example);
  const mdNote = md.match(/\*\*How to read this\.\*\* (.+)/)[1];
  const htmlNote = html.match(/<b>How to read this\.<\/b> ([\s\S]+?)<\/p>/)[1];
  const strip = (s) => s.replace(/`/g, "").replace(/<\/?(code|b)>/g, "").replace(/\s+/g, " ").trim();
  assert.equal(strip(mdNote).toLowerCase(), strip(htmlNote).toLowerCase());

  assert.match(mdNote, /self-reported/);
  assert.match(htmlNote, /outside this repository/);
  assert.ok(mdNote.includes('node "$SKILL_ROOT/scripts/validate-proof.mjs" proof.json --git'));
  assert.ok(htmlNote.includes('<code>node "$SKILL_ROOT/scripts/validate-proof.mjs" proof.json --git</code>'));
});

test("contribution rows carry id=\"cN\" for the :target highlight", () => {
  const html = renderHtml(example);
  for (const claim of example.claims) {
    assert.ok(html.includes(`<li id="${claim.id}">`), `missing id anchor for ${claim.id}`);
  }
});

test("active days count the span's calendar days", () => {
  const doc = clone(example);
  doc.summary.active_days = 3;
  doc.summary.span_days = 2;
  assert.match(renderHtml(doc), /3 of 3/, "a 2-day difference spans 3 calendar days");
});

test("the logo is always an <img> data URI, never inline <svg> from the repository", () => {
  const hostileSvg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
  assert.ok(!renderHtml(example, { logoSvg: hostileSvg }).includes("<img"));
  const doc = clone(example);
  doc.repository.redacted = false;
  doc.repository.name = "Example";
  const html = renderHtml(doc, { logoSvg: hostileSvg });
  assert.ok(html.includes('<img class="mark" src="data:image/svg+xml;base64,'));
  assert.ok(!html.includes("<svg"), "the raw <svg> must never appear in the DOM");
  assert.ok(!html.includes("<script>alert"));
});

test("the CSP meta tag is present", () => {
  const html = renderHtml(example);
  assert.ok(html.includes(
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:">',
  ));
});

test("hostile strings are escaped: no raw tag breakout, hidden characters shown visibly", () => {
  const doc = clone(example);
  doc.claims[0].claim = "Shipped </style><img src=x onerror=alert(1)> the feature\u202Ereversed";
  const html = renderHtml(doc);
  assert.ok(!html.includes("</style><img"), "raw markup must not appear unescaped");
  assert.ok(html.includes("&lt;/style&gt;&lt;img"), "the tag text must render escaped");
  assert.ok(!html.includes("<img src=x onerror"), "an unescaped tag must not appear");
  assert.ok(!html.includes("\u202E"), "the raw bidi override character must never reach the output");
  assert.ok(html.includes("\\u{202E}"), "the hidden character must be visibly escaped instead");
});

test("the CLI reads the logo from the committed tree at head_sha: a real SVG embeds as an inert image, a symlink or an uncommitted file never does", () => {
  const repo = mkdtempSync(join(tmpdir(), "proof-render-logo-"));
  const git = (...args) =>
    execFileSync("git", ["-C", repo, "-c", "user.name=Ada", "-c", "user.email=ada@example.dev", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  mkdirSync(join(repo, "assets"));
  const svg = '<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
  writeFileSync(join(repo, "assets", "logo.svg"), svg);
  symlinkSync("logo.svg", join(repo, "assets", "link.svg"));
  git("add", "-A");
  git("commit", "-q", "-m", "add logo");
  const head = git("rev-parse", "HEAD");
  // Present in the working tree only, never committed at head.
  writeFileSync(join(repo, "assets", "later.svg"), svg);

  const render = (logoPath) => {
    const doc = JSON.parse(JSON.stringify(example));
    doc.repository.redacted = false;
    doc.repository.name = "org/repo";
    doc.repository.head_sha = head;
    doc.repository.project.logo_path = logoPath;
    const docPath = join(repo, `doc-${logoPath.replace(/\W/g, "_")}.json`);
    writeFileSync(docPath, JSON.stringify(doc));
    return execFileSync(process.execPath, [cliPath, docPath, "--stdout", "--html", "--repo", repo], { encoding: "utf8" });
  };

  const committed = render("assets/logo.svg");
  const match = committed.match(/<img[^>]+src="data:image\/svg\+xml;base64,([^"]+)"/);
  assert.ok(match, "a committed SVG logo is embedded as a data-URI image");
  assert.equal(Buffer.from(match[1], "base64").toString("utf8"), svg);
  assert.ok(!committed.includes("<svg viewBox=\"0 0 10 10\">"), "the repository SVG is never inlined as DOM");

  for (const refused of ["assets/link.svg", "assets/later.svg"]) {
    assert.ok(!/<img[^>]+src="data:image\/svg\+xml/.test(render(refused)), `${refused} must not be embedded`);
  }
});

test("markdown: document text cannot forge a line, a section, raw HTML, a link or emphasis", () => {
  const doc = clone(example);
  doc.subject.headline = "inj\n\n**Forged** — line of its own";
  doc.repository.project.description = "# Forged heading\n<!-- <img src=\"https://x.example/b.png\"> [a](https://x.example) ![b](https://x.example/c.png)";
  doc.gaps = ["-->", "- nested", "1. numbered", "__bold__ and snake_case_name"];
  const md = renderMarkdown(doc);
  const lines = md.split("\n");
  assert.ok(!lines.some((l) => /^\*\*Forged\*\*/.test(l)), "no forged line");
  assert.ok(!lines.includes("# Forged heading"), "no forged heading");
  assert.ok(!md.includes("<!--") && !md.includes("<img"), "no raw HTML from the document");
  assert.ok(!/(?<!\\)\[a\]\(/.test(md) && !/!(?<!\\)\[b\]/.test(md), "no live link or image");
  assert.ok(md.includes("\\*\\*Forged\\*\\*"), "emphasis markers are escaped");
  assert.ok(md.includes("- \\- nested") && md.includes("- 1\\. numbered"), "a field cannot open a list");
  assert.ok(md.includes("\\_\\_bold\\_\\_ and snake_case_name"), "word-internal underscores stay readable");
});

test("both formats show scope, avoid ranking people and never infer AI review", () => {
  const doc = clone(example);
  delete doc.narrative;
  doc.repository.context.since = "2025-11-01";
  for (const report of [renderHtml(doc), renderMarkdown(doc)]) {
    assert.match(report, /Since 2025-11-01/);
    assert.match(report, /140 of 412 authored commits carry/);
    assert.doesNotMatch(report, /directing generation|contributor rank|#3 contributor/i);
    assert.match(report, /11 author emails/);
  }
});

test("forge links keep filename punctuation inside the path in both formats", () => {
  const doc = clone(example);
  doc.repository.redacted = false;
  doc.repository.name = "org/repo";
  doc.repository.remote = "ssh://github.com/org/repo.git";
  doc.evidence[0].ref = "docs/file (draft)#1?.md";
  doc.evidence[0].type = "document";
  for (const report of [renderHtml(doc), renderMarkdown(doc)]) {
    assert.ok(report.includes(`https://github.com/org/repo/blob/${doc.repository.head_sha}/docs/file%20%28draft%29%231%3F.md`));
  }
});

test("inactive calendar months leave proportional gaps and a single month needs no graph", () => {
  const doc = clone(example);
  doc.summary.activity_by_month = [{ month: "2026-01", commits: 1 }, { month: "2026-04", commits: 2 }];
  const html = renderHtml(doc);
  assert.match(html, /left:75%;width:25%;height:100%/);
  doc.summary.activity_by_month.pop();
  assert.doesNotMatch(renderHtml(doc), /class="activity"/);
});

test("render CLI refuses invalid fragment identifiers and incomplete drafts", () => {
  const out = mkdtempSync(join(tmpdir(), "proof-invalid-"));
  const file = join(out, "proof.json");
  const doc = clone(example);
  doc.evidence[0].id = 'e1"><img src="bad">';
  writeFileSync(file, JSON.stringify(doc));
  assert.throws(() => execFileSync(process.execPath, [cliPath, file], { stdio: "pipe" }));
  assert.ok(!existsSync(join(out, "proof.html")));
});

test("headlines preserve names and capabilities link to their claims without inferred labels", () => {
  const doc = clone(example);
  doc.subject.headline = "Dana defined a shared palette.";
  assert.ok(renderMarkdown(doc).includes(doc.subject.headline));
  assert.ok(renderHtml(doc).includes(doc.subject.headline));
  assert.match(renderHtml(doc), /href="#c1"/);
  delete doc.capabilities;
  assert.doesNotMatch(renderHtml(doc), /Demonstrated capabilities/);
  assert.doesNotMatch(renderMarkdown(doc), /Demonstrated capabilities/);
});

test("work links appear beside the claim and Git evidence stays in the disclosure", () => {
  const doc = clone(example);
  doc.repository.redacted = false;
  doc.repository.name = "Demo";
  const claim = doc.claims[0];
  claim.title = "Interface design";
  claim.work_links = [
    { label: "Try the editor", url: "https://example.org/editor#try" },
    { label: "Read the guide", url: "https://example.org/docs" },
  ];
  const [intro, details] = renderHtml(doc).split("<details>");
  assert.ok(intro.includes(claim.title));
  for (const { label, url } of claim.work_links) {
    assert.ok(intro.includes(`href="${url}" target="_blank" rel="noopener noreferrer">${label}`));
    assert.ok(renderMarkdown(doc).includes(`[${label}](${url})`));
  }
  assert.ok(!intro.includes(doc.evidence[0].ref));
  assert.ok(details.includes(doc.evidence[0].ref));
  assert.ok(details.includes(doc.gaps[0]));
  assert.match(details, /href="#c1"/);
  assert.match(details, /href="#e1"/);
  assert.ok(!details.includes(claim.claim));
});

test("omit redacted and unsafe work links even when calling the renderers directly", () => {
  const doc = clone(example);
  const c = doc.claims[0];
  c.work_links = [{ label: "Private destination", url: "https://example.org/secret" }];
  for (const render of [renderHtml, renderMarkdown]) {
    assert.doesNotMatch(render(doc), /Private destination|example.org/);
  }
  doc.repository.redacted = false;
  c.title = "Demo <iframe> [x](bad)";
  c.work_links[0].url = "https://example.org/evil)![x](bad)";
  assert.doesNotMatch(renderHtml(doc), /<iframe>|Private destination/);
  assert.doesNotMatch(renderMarkdown(doc), /<iframe>|Private destination/);
  delete c.title;
  delete doc.capabilities;
  assert.ok(renderHtml(doc).includes(doc.skills[0].name));
  assert.ok(renderMarkdown(doc).includes(doc.skills[0].name));
});
