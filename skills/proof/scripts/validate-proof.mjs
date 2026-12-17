#!/usr/bin/env node
// The gate for proof.json. Zero dependencies so the skill runs in any repository
// without an install step.
//
// Usage: node validate-proof.mjs <proof.json> [--git] [--rendered <dir>] [--repo <path>]
//
//   (no flags)        schema + semantic checks that need no repository.
//   --git             every commit, path, and pull-request reference is resolved against
//                     the repository at repository.head_sha, the summary is re-derived from
//                     git, and every narrative string is swept for other contributors.
//   --rendered <dir>  <dir>/proof.md and <dir>/proof.html must be byte-identical to a fresh
//                     render of this document.
//   --repo <path>     the repository to check against (default: the current directory).
//                     A reader checks a proof they received by pointing this at their
//                     own clone.
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { loadSchema, checkSchema } from "./lib/schema-check.mjs";
import { runChecks } from "./lib/checks.mjs";
import { readLogoSvg } from "./lib/evidence.mjs";

const USAGE = "usage: validate-proof.mjs <proof.json> [--git] [--rendered <dir>] [--repo <path>]";
const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log(USAGE);
  process.exit(0);
}
function usageError(message) {
  console.error(`${message}\n${USAGE}`);
  process.exit(2);
}

let file, renderedDir, repoPath;
let gitMode = false;
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--git") gitMode = true;
  else if (arg === "--repo" || arg === "--rendered") {
    const value = args[++i];
    if (!value || value.startsWith("-")) usageError(`${arg} needs a directory`);
    if (arg === "--repo") repoPath = value;
    else renderedDir = value;
  } else if (arg.startsWith("-") || file) usageError(`Unexpected argument: ${arg}`);
  else file = arg;
}
if (!file) usageError("Missing proof.json");
if (repoPath && !gitMode && !renderedDir) usageError("Use --git to check against --repo");
const repo = path.resolve(repoPath ?? process.cwd());

let doc;
try {
  doc = JSON.parse(readFileSync(file, "utf8"));
} catch (e) {
  console.error(`FAIL: not valid JSON: ${e.message}`);
  process.exit(1);
}

// Phase 1: the schema. Everything after this relies on the shapes it guarantees, so
// a structural failure ends the run before the semantic checks can throw on them.
const schema = loadSchema();
const structural = checkSchema(schema, doc);
if (structural.length > 0) {
  console.error(`FAIL: ${structural.length} schema problem(s)`);
  for (const f of structural) console.error(`  - ${f.path || "/"}: ${f.message}`);
  process.exit(1);
}

// Phases 2-3: semantics, and (with --git) the repository at repository.head_sha.
const { findings, stats } = await runChecks(doc, { repo, gitMode });
const notes = findings.filter((f) => f.class === "info").map((f) => f.message);
const warnings = findings.filter((f) => f.class === "warn").map((f) => f.message);
const errors = findings.filter((f) => f.class !== "info" && f.class !== "warn").map((f) => f.message);

// Phase 4: the rendered reports must be exactly what the renderer produces.
const r = doc.repository;
let renderedMatch = null;
if (renderedDir) {
  const { renderMarkdown, renderHtml } = await import("./lib/render.mjs");
  // Read from the committed tree at head_sha, never the working tree: the proof
  // describes that commit, and a bare clone has no working tree.
  const logoSvg =
    r.project?.logo_path && !r.redacted ? readLogoSvg(repo, r.head_sha, r.project.logo_path) : null;
  const expected = { "proof.md": renderMarkdown(doc), "proof.html": renderHtml(doc, { logoSvg }) };
  renderedMatch = true;
  for (const [name, want] of Object.entries(expected)) {
    const p = path.join(renderedDir, name);
    if (!existsSync(p)) { errors.push(`rendered: ${p} is missing — run render-proof.mjs`); renderedMatch = false; continue; }
    const have = readFileSync(p, "utf8");
    if (have === want) continue;
    renderedMatch = false;
    const a = have.split("\n"), b = want.split("\n");
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    errors.push(`rendered: ${name} differs from a fresh render at line ${i + 1}:\n      - ${a[i] ?? "<end of file>"}\n      + ${b[i] ?? "<end of file>"}`);
  }
}

for (const n of notes) console.error(`note: ${n}`);
for (const w of warnings) console.error(`warn: ${w}`);
if (errors.length > 0) {
  console.error(`FAIL: ${errors.length} problem(s)`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
const count = (items, label) => `${items.length} ${label}${items.length === 1 ? "" : "s"}`;
const parts = [count(doc.claims, "claim"), count(doc.evidence, "evidence item"), count(doc.skills, "skill"), count(doc.gaps, "gap")];
if (gitMode)
  parts.push(
    `git: ${stats.gitResolved} resolved, ${stats.gitSkipped} skipped (metric/pattern)`,
    `summary re-derived: ${stats.summaryRederived ? "match" : "not checked"}`,
    `numbers: ${stats.numbersRederived} re-derived, ${stats.numbersSelfReported} self-reported`,
  );
else parts.push("document only, Git history unchecked");
if (renderedDir) parts.push(`rendered: ${renderedMatch ? "match" : "mismatch"}`);
console.log(`PASS: ${parts.join(", ")}`);
