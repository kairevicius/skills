// Renders proof.md and proof.html as pure functions of a validated proof.json
// document. Both renderers read the same document and share every helper
// below, so the two reports can never drift from each other or from the data.
//
// Design reference: REPORT-TEMPLATE.md (markdown) and
// HTML-REPORT.md (html) are the contracts; a hand-accepted
// rendering of a real proof.json is the concrete "reproduce this look"
// target for the html design (see the proof skill's own commit history for
// that reference render).

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const LEVEL_LABELS = {
  very_strong: "Extensive evidence",
  strong: "Strong evidence",
  moderate: "Moderate evidence",
  weak: "Thin evidence",
};

const MAX_LOGO_BYTES = 64 * 1024;

/* ---------------------------------- shared, exported helpers ---------------------------------- */

/** "2025-01" -> "January 2025". */
export function monthName(yyyymm) {
  const [y, m] = String(yyyymm).split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/**
 * English-humanized calendar span. Deterministic (no clock): a pure function
 * of the day count using the average month/year length, never wall-clock
 * "now". Thresholds and formula are the format, not a UX nicety.
 */
export function humanizeSpan(days) {
  if (days < 31) return `${days} day${days === 1 ? "" : "s"}`;
  if (days < 365) {
    const months = Math.max(1, Math.round(days / 30.4375));
    return `${months} month${months === 1 ? "" : "s"}`;
  }
  const years = Math.max(1, Math.floor(days / 365.25));
  const months = Math.round((days - years * 365.25) / 30.4375);
  const yearsPart = `${years} year${years === 1 ? "" : "s"}`;
  return months > 0 ? `${yearsPart} ${months} month${months === 1 ? "" : "s"}` : yearsPart;
}

/** The evidence-strength word for a skill's level enum. */
export function levelLabel(level) {
  return LEVEL_LABELS[level] ?? "Unknown evidence";
}

/** Markdown bar: `Math.floor(score * 10)` filled blocks (█) out of 10, rest empty (░). */
export function bar(score) {
  const filled = Math.max(0, Math.min(10, Math.floor(score * 10)));
  return "█".repeat(filled) + "░".repeat(10 - filled);
}

/**
 * Normalizes a git remote to an https base URL, or null when the shape is
 * not recognized. Handles the three forms git actually produces:
 * https://host/o/r(.git), git@host:o/r(.git), ssh://git@host/o/r(.git).
 */
export function forgeBase(remote) {
  if (!remote || typeof remote !== "string") return null;
  const patterns = [
    /^https?:\/\/([^/]+)\/(.+?)(?:\.git)?\/?$/,
    /^ssh:\/\/(?:git@)?([^/]+)\/(.+?)(?:\.git)?\/?$/,
    /^git@([^:]+):(.+?)(?:\.git)?\/?$/,
  ];
  for (const pattern of patterns) {
    const m = remote.match(pattern);
    if (!m || !/^[A-Za-z0-9.-]+(?::[0-9]+)?$/.test(m[1])) continue;
    if (m[2].split("/").some((part) => !/^[\w.-]+$/.test(part) || part === "." || part === "..")) continue;
    return `https://${m[1]}/${m[2]}`;
  }
  return null;
}

/**
 * Per-host link builders for a forge base URL. Returns null for a host that
 * is neither GitHub nor GitLab — evidence still stands as plain text without
 * a link.
 */
export function forgeLinks(base, host) {
  const h = String(host ?? "").toLowerCase();
  if (h === "github.com") {
    return {
      commit: (sha) => `${base}/commit/${sha}`,
      commitRange: (a, b) => `${base}/compare/${a}...${b}`,
      file: (headSha, path) => `${base}/blob/${headSha}/${path}`,
      directory: (headSha, path) => `${base}/tree/${headSha}/${path}`,
      pullRequest: (n) => `${base}/pull/${n}`,
    };
  }
  if (h.startsWith("gitlab.")) {
    return {
      commit: (sha) => `${base}/-/commit/${sha}`,
      commitRange: (a, b) => `${base}/-/compare/${a}...${b}`,
      file: (headSha, path) => `${base}/-/blob/${headSha}/${path}`,
      directory: (headSha, path) => `${base}/-/tree/${headSha}/${path}`,
      pullRequest: (n) => `${base}/-/merge_requests/${n}`,
    };
  }
  return null;
}

/**
 * The forge URL for one evidence item, or null when it cannot (or must not)
 * link out: metric/pattern evidence is never a URL, a redacted document
 * never links, and an unresolvable or unrecognized remote yields no link.
 */
export function evidenceHref(evidence, doc) {
  if (evidence.type === "metric" || evidence.type === "pattern") return null;
  if (doc?.repository?.redacted) return null;
  const base = forgeBase(doc?.repository?.remote);
  if (!base) return null;
  let host;
  try {
    host = new URL(base).hostname;
  } catch {
    return null;
  }
  const links = forgeLinks(base, host);
  if (!links) return null;
  const headSha = doc?.repository?.head_sha;
  const encoded = String(evidence.ref).split("/").map((part) =>
    encodeURIComponent(part).replace(/[()]/g, (c) => c === "(" ? "%28" : "%29")
  ).join("/");
  switch (evidence.type) {
    case "commit":
      return /^[a-f0-9]{40}$/.test(evidence.ref) ? links.commit(evidence.ref) : null;
    case "commit_range": {
      const [a, b] = String(evidence.ref).split("..");
      return /^[a-f0-9]{40}\.\.[a-f0-9]{40}$/.test(evidence.ref) ? links.commitRange(a, b) : null;
    }
    case "file":
    case "test":
    case "document":
    case "asset":
      return links.file(headSha, encoded);
    case "directory":
      return links.directory(headSha, encoded);
    case "pull_request":
      return /^#\d+$/.test(evidence.ref) ? links.pullRequest(evidence.ref.slice(1)) : null;
    default:
      return null;
  }
}

/* ---------------------------------- private helpers ---------------------------------- */

// Unicode bidi-override, zero-width, and tag characters can visually reorder
// or hide text — or, run together, smuggle a message to an AI reader — with
// no HTML syntax at all, so `&<>"'` escaping alone doesn't make a
// string from proof.json safe to display. Replace them with a visible
// `\u{XXXX}` escape before any other formatting, in both renderers: a report
// this hides from is a report a viewer can't check.
const HIDDEN_CHAR_RE = /[\u00AD\u034F\u061C\u115F\u1160\u3164\uFFA0\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFE00-\uFE0E\uFEFF\u{1D173}-\u{1D17A}\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]|(?<![\p{Extended_Pictographic}0-9#*])\uFE0F/gu;

function escapeHidden(str) {
  return String(str).replace(
    HIDDEN_CHAR_RE,
    (ch) => `\\u{${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}}`,
  );
}

function escapeHtml(str) {
  return escapeHidden(str).replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
  ));
}

// Plain-prose markdown insertion. The text comes from proof.json, so it must stay one inline
// run of plain text: a line break could start a heading, a table or a forged section, and
// "<" could open raw HTML, a comment that swallows the report, or a remote image. Line
// breaks fold to a space, and the characters that open markup are escaped. Underscores
// stay unless they could open emphasis, so paths and identifiers read as written.
function mdText(str) {
  const flat = escapeHidden(str).replace(/[\r\n\u0085\u2028\u2029\t\v\f]+/g, " ");
  const escaped = flat
    .replace(/[\\`*[\]]/g, "\\$&")
    .replace(/</g, "&lt;")
    .replace(/(?<![A-Za-z0-9])_|_(?![A-Za-z0-9])/g, "\\_");
  // A field can start a line; keep it from opening a heading, a quote, a list or a rule.
  return escaped.replace(/^(\s*)([#>+\-=~])/, "$1\\$2").replace(/^(\s*\d+)([.)])(?=\s|$)/, "$1\\$2");
}

// The only other markdown table hazard worth guarding: an unescaped "|"
// inside a cell would split the row.
function mdCell(str) {
  return mdText(str).replace(/\|/g, "\\|");
}

function commas(n) {
  const sign = n < 0 ? "-" : "";
  return sign + String(Math.trunc(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function pct(share) {
  return Math.round(share * 100);
}

function shaShort(sha) {
  return String(sha).slice(0, 10);
}

function monthAbbrevYear(yyyymm) {
  const [name, year] = monthName(yyyymm).split(" ");
  return `${name.slice(0, 3)} ${year}`;
}

function profileLabelForHost(host) {
  if (host === "github.com") return "GitHub";
  if (host === "gitlab.com") return "GitLab";
  if (host === "codeberg.org") return "Codeberg";
  return "Profile";
}

// The subject's forge profile is derived from `subject.account {host,
// login}`, never taken as a URL from the document, and omitted whenever the
// document is redacted (a profile link would re-identify a withheld repo).
function accountProfileUrl(doc) {
  if (doc.repository.redacted) return null;
  const account = doc.subject.account;
  if (!account) return null;
  return `https://${account.host}/${account.login}`;
}

// One proof per project: the title names the project, never the person.
// Redacted documents have no project identity to show, so the subject's
// name fills the slot instead.
function projectTitle(doc) {
  if (doc.repository.redacted) return doc.subject.name;
  return doc.repository.project?.name || doc.repository.name || doc.subject.name;
}

function repoLabelForFacts(doc) {
  if (doc.repository.redacted) return "Repository withheld";
  return doc.repository.name || "this repository";
}

function claimMap(doc) {
  return new Map(doc.claims.map((c) => [c.id, c]));
}

function projectFactsLine(doc) {
  const { project, context } = doc.repository;
  const facts = [];
  if (project.first_commit) facts.push(`First commit in ${monthName(project.first_commit.slice(0, 7))}.`);
  if (context?.total_commits != null && context?.total_authors != null) {
    const window = context.since ? ` since ${context.since}` : "";
    const authors = context.total_authors;
    facts.push(`Git records ${commas(context.total_commits)} non-merge commit${context.total_commits === 1 ? "" : "s"}${window} across ${commas(authors)} author email${authors === 1 ? "" : "s"}.`);
  }
  if (project.structure) facts.push(project.structure.replace(/\.?$/, "."));
  if (project.subject_slice) facts.push(project.subject_slice);
  return facts.join(" ");
}

function coverage(doc) {
  const { first_authored_commit: first, last_authored_commit: last, context } = doc.repository;
  const dates = first === last ? first : `${first} – ${last}`;
  return [
    context?.since ? `Since ${context.since}` : "Full history",
    `Authored work ${dates}`,
    `Generated ${doc.repository.analyzed_at.slice(0, 10)}`,
    `Proof v${doc.proof_version}`,
  ].join(" · ");
}

function trustNote(command) {
  return `Follow the evidence IDs to inspect each change. In a trusted clone, ${command} checks references and counts. ` +
    "Figures from commit titles are self-reported. Work outside this repository is out of scope.";
}

const CHECK_COMMAND = 'node "$SKILL_ROOT/scripts/validate-proof.mjs" proof.json --git';
const LEGEND = "Bars show the strength of the cited evidence. Scores and levels are self-assessed.";

/* ---------------------------------- markdown ---------------------------------- */

export function renderMarkdown(doc) {
  const claims = claimMap(doc);
  const sections = [];

  sections.push(`# Proof of work — ${mdText(projectTitle(doc))}`);

  const headline = doc.subject.headline;
  sections.push(headline
    ? `**${mdText(doc.subject.name)}** — ${mdText(headline)}`
    : `**${mdText(doc.subject.name)}**`);

  const header = [mdFactsLine(doc)];
  const profileLine = mdProfileLine(doc);
  if (profileLine) header.push(profileLine);
  sections.push(header.join("\n"));

  sections.push(`> **How to read this.** ${trustNote("`" + CHECK_COMMAND + "`")}`);

  if (doc.repository.project) {
    const project = doc.repository.project;
    const projectLines = [`## The project`, mdText(project.description)];
    const factsLine = projectFactsLine(doc);
    if (factsLine) projectLines.push(mdText(factsLine));
    sections.push(projectLines.join("\n\n"));
  }

  const skillLines = ["## Skills", LEGEND];
  for (const skill of doc.skills) {
    const bullets = skill.claim_refs
      .map((ref) => claims.get(ref))
      .filter(Boolean)
      .map((claim) => skillBulletMd(claim));
    skillLines.push([`### ${mdText(skill.name)}  ${bar(skill.score)}  ${levelLabel(skill.level)}`, ...bullets].join("\n"));
  }
  if (doc.skills.length) sections.push(skillLines.join("\n\n"));

  if (doc.stack && doc.stack.length > 0) {
    const stackLine = doc.stack.map((s) => `${mdText(s.name)} (${s.evidence_refs.join(", ")})`).join(" · ");
    sections.push(["## Stack", stackLine].join("\n\n"));
  }

  if (doc.capabilities?.length) {
    const items = doc.capabilities.map((c) => `- ${mdText(c.label)} (${c.claim_refs.join(", ")})`);
    sections.push(["## Demonstrated capabilities", items.join("\n")].join("\n\n"));
  }

  const authorshipParagraph = authorshipNarrative(doc);
  if (authorshipParagraph) {
    sections.push(["## How the work was produced", mdText(authorshipParagraph)].join("\n\n"));
  }

  sections.push(["## Weak or no evidence", doc.gaps.map((g) => `– ${mdText(g)}`).join("\n")].join("\n\n"));

  sections.push(["## Claims register", claimsTableMd(doc)].join("\n\n"));
  sections.push(["## Evidence register", evidenceTableMd(doc)].join("\n\n"));

  sections.push(["## Provenance", provenanceParagraphMd(doc)].join("\n\n"));

  return sections.join("\n\n") + "\n";
}

function mdFactsLine(doc) {
  const parts = [mdText(repoLabelForFacts(doc))];
  const { authored_commits: count, active_days: days } = doc.summary;
  parts.push(`${commas(count)} authored commit${count === 1 ? "" : "s"} on ${commas(days)} active day${days === 1 ? "" : "s"}`);
  parts.push(coverage(doc));
  return parts.join(" · ");
}

function mdProfileLine(doc) {
  const url = accountProfileUrl(doc);
  if (!url) return null;
  return `${profileLabelForHost(doc.subject.account.host)}: ${url}`;
}

function authorshipNarrative(doc) {
  if (doc.narrative?.authorship) return doc.narrative.authorship;
  const count = doc.summary.ai_coauthored_commits;
  if (!count) return null;
  const total = doc.summary.authored_commits;
  const observation = total === 1 ? "The authored commit carries" : `${commas(count)} of ${commas(total)} authored commits carry`;
  return `${observation} a recognized AI co-author trailer. ` +
    "Trailers alone cannot establish who specified, wrote or reviewed a change.";
}

function skillBulletMd(claim) {
  return `- ${mdText(claim.short ?? claim.claim)} (${claim.evidence_refs.join(", ")})`;
}

function claimRowMd(claim) {
  const cells = [
    claim.id,
    mdCell(claim.claim),
    claim.category,
    claim.confidence.toFixed(2),
    claim.authorship,
    claim.evidence_refs.join(", "),
  ];
  return `| ${cells.join(" | ")} |`;
}

function claimsTableMd(doc) {
  const rows = doc.claims.map((c) => claimRowMd(c));
  return [
    "| id | claim | category | self-assessed confidence | authorship | evidence |",
    "|----|-------|----------|-----------:|------------|----------|",
    ...rows,
  ].join("\n");
}

function evidenceRowMd(evidence, doc) {
  const href = evidenceHref(evidence, doc);
  const ref = mdCell(evidence.ref);
  const cells = [evidence.id, evidence.type, href ? `[${ref}](${href})` : ref, mdCell(evidence.description)];
  return `| ${cells.join(" | ")} |`;
}

function evidenceTableMd(doc) {
  const rows = doc.evidence.map((e) => evidenceRowMd(e, doc));
  return [
    "| id | type | ref | description |",
    "|----|------|-----|-------------|",
    ...rows,
  ].join("\n");
}

function provenanceParagraphMd(doc) {
  const lines = [
    `Generated locally by ${mdText(doc.provenance.generator)} against commit ${doc.repository.head_sha}.`,
    "This file contains paths, hashes, and metrics and no source code.",
  ];
  if (doc.provenance.notes) lines.push(mdText(doc.provenance.notes));
  return lines.join("\n");
}

/* ---------------------------------- html ---------------------------------- */

export function renderHtml(doc, { logoSvg = null } = {}) {
  const claims = claimMap(doc);
  const title = projectTitle(doc);
  const docTitle = doc.repository.redacted
    ? `Proof of work — ${escapeHtml(doc.subject.name)}`
    : `Proof of work — ${escapeHtml(title)} · ${escapeHtml(doc.subject.name)}`;

  const logo = doc.repository.redacted ? null : logoImgHtml(logoSvg);

  const parts = [];
  parts.push("<!doctype html>");
  parts.push('<html lang="en">');
  parts.push("<head>");
  parts.push('<meta charset="utf-8">');
  parts.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  parts.push('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:">');
  parts.push(`<title>${docTitle}</title>`);
  parts.push(`<style>${CSS}</style>`);
  parts.push("</head>");
  parts.push("<body>");
  parts.push("<main>");
  parts.push(renderHeaderHtml(doc, title, logo));
  parts.push(renderProjectHtml(doc));
  parts.push(renderSkillsHtml(doc, claims));
  parts.push(renderStackHtml(doc));
  parts.push(renderCapabilitiesHtml(doc));
  parts.push(renderAuthorshipHtml(doc));
  parts.push(renderGapsHtml(doc));
  parts.push(renderActivityHtml(doc));
  parts.push(renderClaimsTableHtml(doc));
  parts.push(renderEvidenceTableHtml(doc));
  parts.push(renderProvenanceHtml(doc));
  parts.push("</main>");
  parts.push("</body>");
  parts.push("</html>");

  return parts.filter((p) => p !== "").join("\n") + "\n";
}

// Always an inert raster image, never inline `<svg>` DOM: an `<img>` loading
// a data: URI cannot run script or be reached by page CSS, so a repository's
// logo can't execute anything, even though its bytes are untrusted. Still
// capped at 64 KB.
function logoImgHtml(logoSvg) {
  if (!logoSvg || Buffer.byteLength(logoSvg, "utf8") > MAX_LOGO_BYTES) return null;
  const b64 = Buffer.from(logoSvg, "utf8").toString("base64");
  return `<img class="mark" src="data:image/svg+xml;base64,${b64}" alt="">`;
}

function renderMastheadHtml(doc, logo) {
  const items = [];
  if (logo) items.push(logo);
  if (!doc.repository.redacted && doc.repository.name) {
    const base = forgeBase(doc.repository.remote);
    items.push(base
      ? `<a class="repo" href="${escapeHtml(base)}">${escapeHtml(doc.repository.name)}</a>`
      : `<span class="repo">${escapeHtml(doc.repository.name)}</span>`);
  }
  if (items.length === 0) return "";
  return `    <div class="masthead">\n      ${items.join("\n      ")}\n    </div>\n`;
}

function renderHeaderHtml(doc, title, logo) {
  const masthead = renderMastheadHtml(doc, logo);
  const headline = doc.subject.headline;
  const headlineHtml = headline
    ? `<p class="headline"><span class="who">${escapeHtml(doc.subject.name)}</span> — ${escapeHtml(headline)}</p>`
    : `<p class="headline"><span class="who">${escapeHtml(doc.subject.name)}</span></p>`;

  const facts = factsGridEntries(doc)
    .map(({ label, value }) => `<div><dt>${escapeHtml(label)}</dt><dd>${value}</dd></div>`)
    .join("\n      ");

  // Blank lines separate the header into its visual groups (masthead / h1 +
  // headline / facts / coverage / trust note); no blank line within a group.
  const groups = [];
  if (masthead) groups.push(masthead.replace(/\n$/, ""));
  groups.push([`    <h1><span class="quiet">Proof of work —</span> ${escapeHtml(title)}</h1>`, `    ${headlineHtml}`].join("\n"));
  groups.push(['    <dl class="facts">', `      ${facts}`, "    </dl>"].join("\n"));
  groups.push(`    <p class="coverage">${escapeHtml(coverage(doc))}</p>`);
  groups.push(`    <p class="note">\n      <b>How to read this.</b> ${trustNote("<code>" + CHECK_COMMAND + "</code>")}\n    </p>`);

  return ["  <header>", groups.join("\n\n"), "  </header>"].join("\n");
}

function factsGridEntries(doc) {
  const entries = [];
  const profileUrl = accountProfileUrl(doc);
  if (profileUrl) {
    const text = `@${doc.subject.account.login}`;
    entries.push({ label: profileLabelForHost(doc.subject.account.host), value: `<a href="${escapeHtml(profileUrl)}">${escapeHtml(text)}</a>` });
  }
  entries.push({ label: "Authored commits", value: commas(doc.summary.authored_commits) });
  entries.push({ label: "Files touched", value: commas(doc.summary.files_touched) });
  entries.push({ label: "Active days", value: `${commas(doc.summary.active_days)} of ${commas(doc.summary.span_days + 1)}` });
  return entries;
}

function renderActivityHtml(doc) {
  const s = doc.summary;
  const stats = [`Lines +${commas(s.lines_added)} −${commas(s.lines_removed)}`];
  if (s.test_files != null) stats.push(`Test files touched ${commas(s.test_files)}`);
  if (s.ai_assisted_commit_share != null) stats.push(`AI trailers ${pct(s.ai_assisted_commit_share)}%`);
  if (s.recent_commits_90d != null) stats.push(`Commits in last 90 days ${commas(s.recent_commits_90d)}`);
  return [
    "  <h2>Activity</h2>",
    `  <p class="activity-stats">${stats.join(" · ")}</p>`,
    activityHtml(doc),
  ].join("\n");
}

function activityHtml(doc) {
  const months = doc.summary.activity_by_month;
  if (!months || months.length < 2) return "";
  // Leave inactive months empty. Sparse positions avoid allocating a row per
  // month when a date in an imported history is far out of range.
  const monthIndex = (key) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5));
  const start = monthIndex(months[0].month);
  const span = monthIndex(months.at(-1).month) - start + 1;
  if (span < 2) return "";
  const max = Math.max(0, ...months.map((m) => m.commits));
  const peak = months.reduce((best, m) => (m.commits > best.commits ? m : best), months[0]);
  const bars = months
    .map((m) => {
      const h = max > 0 ? Math.round((m.commits / max) * 100) : 0;
      const offset = (monthIndex(m.month) - start) / span * 100;
      return `<i style="left:${offset}%;width:${100 / span}%;height:${h}%" title="${escapeHtml(m.month)}: ${commas(m.commits)} commits"></i>`;
    })
    .join("\n      ");
  const first = months[0].month, last = months[months.length - 1].month;
  const range = `${monthAbbrevYear(first)} – ${monthAbbrevYear(last)}`;
  const caption = `Commits per month, ${range} · peak ${commas(max)} in ${monthAbbrevYear(peak.month)}`;
  return [
    `    <div class="activity" role="img" aria-label="${escapeHtml(caption)}">`,
    `      ${bars}`,
    "    </div>",
    `    <p class="activity-caption">${escapeHtml(caption)}</p>`,
  ].join("\n");
}

function renderProjectHtml(doc) {
  const project = doc.repository.project;
  if (!project) return "";
  const factsLine = projectFactsLine(doc);
  const lines = [
    "  <h2>The project</h2>",
    `  <p class="body">${escapeHtml(project.description)}</p>`,
  ];
  if (factsLine) lines.push(`  <p class="body dim">${escapeHtml(factsLine)}</p>`);
  return lines.join("\n");
}

function skillBulletHtml(claim) {
  const eids = claim.evidence_refs.map((id) => `<a href="#${id}">${id}</a>`).join(", ");
  return `      <li>${escapeHtml(claim.short ?? claim.claim)} <span class="eids">(${eids})</span></li>`;
}

function renderSkillsHtml(doc, claims) {
  if (!doc.skills.length) return "";
  const lines = ["  <h2>Skills</h2>", `  <p class="legend">${LEGEND}</p>`];
  for (const skill of doc.skills) {
    const bullets = skill.claim_refs
      .map((ref) => claims.get(ref))
      .filter(Boolean)
      .map((claim) => skillBulletHtml(claim))
      .join("\n");
    lines.push([
      '  <div class="skill">',
      `    <div class="skill-head"><h3>${escapeHtml(skill.name)}</h3><div class="bar"><span style="width:${widthPct(skill.score)}%"></span></div><span class="level">${escapeHtml(levelLabel(skill.level))}</span></div>`,
      "    <ul>",
      bullets,
      "    </ul>",
      "  </div>",
    ].join("\n"));
  }
  return lines.join("\n\n");
}

function widthPct(score) {
  return Math.round(score * 100);
}

function renderStackHtml(doc) {
  if (!doc.stack || doc.stack.length === 0) return "";
  const items = doc.stack.map((s) => {
    const eids = s.evidence_refs.map((id) => `<a href="#${id}">${id}</a>`).join(", ");
    return `    <span>${escapeHtml(s.name)} <span class="eids">(${eids})</span></span>`;
  });
  const joined = items.join('<span class="sep">·</span>\n');
  return ["  <h2>Stack</h2>", '  <p class="runline">', joined, "  </p>"].join("\n");
}

function renderCapabilitiesHtml(doc) {
  if (!doc.capabilities?.length) return "";
  const items = doc.capabilities.map((c) => {
    const refs = c.claim_refs.map((id) => `<a href="#${id}">${id}</a>`).join(", ");
    return `    <span>${escapeHtml(c.label)} <span class="eids">(${refs})</span></span>`;
  });
  const joined = items.join('<span class="sep">·</span>\n');
  return ["  <h2>Demonstrated capabilities</h2>", '  <p class="runline">', joined, "  </p>"].join("\n");
}

function renderAuthorshipHtml(doc) {
  const paragraph = authorshipNarrative(doc);
  if (!paragraph) return "";
  return ["  <h2>How the work was produced</h2>", `  <p class="body dim">${escapeHtml(paragraph)}</p>`].join("\n");
}

function renderGapsHtml(doc) {
  const items = doc.gaps.map((g) => `    <li>${escapeHtml(g)}</li>`).join("\n");
  return ['  <h2>Weak or no evidence</h2>', '  <ul class="gaps">', items, "  </ul>"].join("\n");
}

function claimRowHtml(claim) {
  const eids = claim.evidence_refs.map((id) => `<a href="#${id}">${id}</a>`).join(", ");
  const meta = `${escapeHtml(claim.category.replaceAll("_", " "))} · Authorship ${escapeHtml(claim.authorship.replaceAll("_", " "))}`;
  return `      <tr id="${claim.id}"><td class="id">${claim.id}</td><td>${escapeHtml(claim.claim)}<div class="meta">${meta}</div></td><td class="num">${claim.confidence.toFixed(2)}</td><td class="eids">${eids}</td></tr>`;
}

function renderClaimsTableHtml(doc) {
  const rows = doc.claims.map((c) => claimRowHtml(c));
  return [
    "  <h2>Claims register</h2>",
    '  <div class="tablewrap claims">',
    "  <table>",
    "    <thead><tr><th>id</th><th>claim</th><th>self-assessed<br>confidence</th><th>evidence</th></tr></thead>",
    "    <tbody>",
    rows.join("\n"),
    "    </tbody>",
    "  </table>",
    "  </div>",
  ].join("\n");
}

function evidenceRowHtml(evidence, doc) {
  const href = evidenceHref(evidence, doc);
  const refText = evidence.type === "commit"
    ? shaShort(evidence.ref)
    : evidence.type === "commit_range"
      ? evidence.ref.split("..").map(shaShort).join("..")
      : evidence.ref;
  const refCell = href ? `<a href="${escapeHtml(href)}">${escapeHtml(refText)}</a>` : escapeHtml(refText);
  return `      <tr id="${evidence.id}"><td class="id">${evidence.id}</td><td><span class="tag">${escapeHtml(evidence.type.replaceAll("_", " "))}</span></td><td class="ref">${refCell}</td><td>${escapeHtml(evidence.description)}</td></tr>`;
}

function renderEvidenceTableHtml(doc) {
  const rows = doc.evidence.map((e) => evidenceRowHtml(e, doc));
  return [
    "  <h2>Evidence register</h2>",
    '  <div class="tablewrap evidence">',
    "  <table>",
    "    <thead><tr><th>id</th><th>type</th><th>ref</th><th>description</th></tr></thead>",
    "    <tbody>",
    rows.join("\n"),
    "    </tbody>",
    "  </table>",
    "  </div>",
  ].join("\n");
}

function renderProvenanceHtml(doc) {
  const notes = doc.provenance.notes ? ` ${escapeHtml(doc.provenance.notes)}` : "";
  return [
    '  <p class="prov">',
    `    Generated locally by ${escapeHtml(doc.provenance.generator)} against commit`,
    `    <code>${escapeHtml(doc.repository.head_sha)}</code>.`,
    `    This file contains paths, hashes, and metrics and no source code.${notes}`,
    "  </p>",
  ].join("\n");
}

// One family, four sizes, two weights; one light palette with no
// prefers-color-scheme override (the report renders the same in every
// viewer, like the PDF it becomes); no chrome — hierarchy comes from type
// and hairline rules only. See HTML-REPORT.md for the rationale.
const CSS = `
  :root {
    --paper: #fcfcfa;
    --ink: #1c1a17;
    --soft: #55524b;
    --faint: #706d65;
    --line: #e7e4dc;
    --accent: #1da1f2;
    --accent-text: #0b78bc;
    --accent-soft: #e8f4fd;
    --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    --type-title: 600 1.9rem/1.2 var(--sans);
    --type-body: 400 1rem/1.6 var(--sans);
    --type-data: 600 0.8125rem/1.5 var(--sans);
    --type-caption: 400 0.8125rem/1.5 var(--sans);
    --type-label: 600 0.6875rem/1 var(--sans);
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { -webkit-font-smoothing: antialiased; overflow-wrap: anywhere; background: var(--paper); color: var(--ink); font: var(--type-body); padding: 4rem 1.5rem 5rem; }
  main { max-width: 700px; margin: 0 auto; }
  b, strong { font-weight: 600; }
  a { color: inherit; text-decoration: underline; text-decoration-color: var(--faint); text-underline-offset: 2px; }
  a:hover { text-decoration-color: var(--ink); }
  a:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }

  h1, h2, h3 { text-wrap: balance; break-after: avoid; }
  [id] { scroll-margin-top: 1.5rem; }
  .masthead { display: flex; align-items: center; gap: 0.9rem; }
  .masthead .mark { flex: none; display: block; height: 20px; width: auto; max-width: 40%; object-fit: contain; }
  .masthead .repo { font: var(--type-data); color: var(--soft); text-decoration: none; }
  .masthead .repo:hover { text-decoration: underline; }

  h1 { margin-top: 2.4rem; font: var(--type-title); letter-spacing: -0.02em; }
  h1 .quiet { color: var(--faint); font-weight: 400; }
  .headline { margin-top: 0.9rem; color: var(--soft); }
  .headline .who { color: var(--ink); font-weight: 600; }

  .facts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1.3rem 1.5rem; margin-top: 2.2rem; padding-top: 1.7rem; border-top: 1px solid var(--line); }
  .facts div dt { font: var(--type-label); text-transform: uppercase; letter-spacing: 0.12em; color: var(--faint); margin-bottom: 0.4rem; }
  .facts div dd { font: var(--type-data); color: var(--ink); font-variant-numeric: tabular-nums; }
  .facts div dd a { text-decoration: none; }
  .facts div dd a:hover { text-decoration: underline; }

  .activity { position: relative; height: 56px; margin-top: 1.6rem; border-bottom: 1px solid var(--line); }
  .activity i { position: absolute; bottom: 0; background: var(--accent); opacity: 0.65; border-right: 1px solid var(--paper); }
  .activity-stats { font: var(--type-data); font-variant-numeric: tabular-nums; }
  .coverage { font: var(--type-caption); color: var(--faint); margin-top: 1.2rem; }
  .activity-caption { font: var(--type-caption); color: var(--faint); margin-top: 0.45rem; }

  .note { font: var(--type-caption); margin-top: 1.5rem; color: var(--soft); }
  .note code { font: var(--type-data); }
  .note b { color: var(--ink); }

  h2 { font: var(--type-label); text-transform: uppercase; letter-spacing: 0.12em; color: var(--faint); margin: 3.4rem 0 1.1rem; }
  p.body + p.body { margin-top: 0.8rem; }
  p.dim { color: var(--soft); }
  .legend { font: var(--type-caption); color: var(--faint); margin: -0.5rem 0 1.4rem; }

  .skill { margin-bottom: 2.1rem; break-inside: avoid; }
  .skill-head { display: flex; align-items: center; gap: 0.7rem; flex-wrap: wrap; }
  .skill-head h3 { font-size: 1rem; font-weight: 600; }
  .bar { flex: none; width: 110px; height: 3px; background: var(--line); }
  .bar span { display: block; height: 100%; background: var(--accent); }
  .level { font: var(--type-label); text-transform: uppercase; letter-spacing: 0.12em; color: var(--faint); }
  .skill ul { list-style: none; margin-top: 0.6rem; }
  .skill li { color: var(--soft); margin-bottom: 0.45rem; padding-left: 1.05em; text-indent: -1.05em; }
  .skill li::before { content: "\\2022  "; }

  .eids { font: var(--type-data); color: var(--faint); }
  .eids a { color: var(--accent-text); text-decoration: none; }
  .eids a:hover { text-decoration: underline; }

  .runline { line-height: 2; }
  .runline .sep { color: var(--faint); margin: 0 0.45em; }

  .gaps { list-style: none; }
  .gaps li { color: var(--soft); margin-bottom: 0.45rem; padding-left: 1.05em; text-indent: -1.05em; }
  .gaps li::before { content: "\\2022  "; }

  .tablewrap { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; }
  th { white-space: nowrap; overflow-wrap: normal; font: var(--type-label); text-transform: uppercase; letter-spacing: 0.12em; color: var(--faint); text-align: left; padding: 0 0.9rem 0.5rem 0; border-bottom: 1px solid var(--line); }
  td { font: var(--type-caption); padding: 0.55rem 0.9rem 0.55rem 0; border-bottom: 1px solid var(--line); vertical-align: top; }
  th:last-child, td:last-child { padding-right: 0; }
  td.num { font: var(--type-data); text-align: right; font-variant-numeric: tabular-nums; }
  .id { font: var(--type-data); color: var(--accent-text); white-space: nowrap; }
  .meta { font: var(--type-caption); margin-top: 0.25rem; color: var(--faint); }
  .tag { white-space: nowrap; font: var(--type-caption); color: var(--faint); }
  .ref { font: var(--type-data); width: 27%; }
  .ref a { color: var(--accent-text); text-decoration: none; }
  .ref a:hover { text-decoration: underline; }
  tr:target td { background: var(--accent-soft); }

  .prov { margin-top: 3.5rem; padding-top: 1.4rem; border-top: 1px solid var(--line); font: var(--type-caption); color: var(--soft); }
  .prov code { font: var(--type-data); word-break: break-all; }

  @media (max-width: 640px) {
    body { padding: 2.5rem 1.1rem 4rem; }
    h1 { font-size: 1.7rem; }
    .facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media screen and (max-width: 640px) {
    .tablewrap, table, tbody { display: block; }
    thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    tr { display: flex; flex-wrap: wrap; gap: 0.4rem 0.8rem; padding: 1rem 0; border-top: 1px solid var(--line); }
    td { padding: 0; border: 0; min-width: 0; }
    tr:target { background: var(--accent-soft); }
    td.num::before { content: "Self-assessed confidence "; font-weight: 400; }
    .claims td:nth-child(2), .evidence td:last-child { order: 1; flex-basis: 100%; font: var(--type-body); }
    .claims .eids { order: 2; }
    .ref { width: auto; }
    .eids a { padding-block: 0.25rem; }
  }
  @media print {
    body { background: #ffffff; font-size: 13px; padding: 0; }
    .bar span, .activity i { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    tr, .skill, .note, .prov, .facts { break-inside: avoid; }
    a { color: inherit; }
  }
`;
