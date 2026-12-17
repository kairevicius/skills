import { isWorkUrl } from "./work-links.mjs";

// Renders proof.md and proof.html as pure functions of a validated proof.json
// document. Both renderers read the same document and share every helper
// below, so the two reports can never drift from each other or from the data.
//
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

/** The evidence-strength word for a skill's level enum. */
export function levelLabel(level) {
  return LEVEL_LABELS[level] ?? "Unknown evidence";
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

function projectFactsLine(doc) {
  const { project = {}, context } = doc.repository;
  const facts = [];
  if (project.first_commit) facts.push(`First commit in ${monthName(project.first_commit.slice(0, 7))}.`);
  if (context?.total_commits != null && context?.total_authors != null) {
    const window = context.since ? ` since ${context.since}` : "";
    const authors = context.total_authors;
    facts.push(`Git records ${commas(context.total_commits)} non-merge commit${context.total_commits === 1 ? "" : "s"}${window} across ${commas(authors)} author email${authors === 1 ? "" : "s"}.`);
  }
  if (project.structure) facts.push(project.structure.replace(/\.?$/, "."));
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
  return "Figures from commit titles are self-reported. Work outside this repository is out of scope. " +
    `To check references and counts, run this command in a trusted clone. ${command}`;
}

const CHECK_COMMAND = 'node "$SKILL_ROOT/scripts/validate-proof.mjs" proof.json --git';

// Older proofs have no title. Prefer the author’s own grouping when possible.
function contributionTitle(doc, claim) {
  const covers = entry => entry.claim_refs.includes(claim.id);
  const category = claim.category.replaceAll("_", " ");
  return claim.title || doc.capabilities?.find(covers)?.label || doc.skills.find(covers)?.name ||
    (category === "other" ? "Project work" : category[0].toUpperCase() + category.slice(1));
}

function workLinks(doc, claim) {
  if (doc.repository.redacted) return [];
  return (claim.work_links ?? []).filter(link => isWorkUrl(link.url));
}

/* ---------------------------------- markdown ---------------------------------- */

export function renderMarkdown(doc) {
  const title = projectTitle(doc);
  const { subject, repository, claims } = doc;
  const byline = [
    title !== subject.name && `**${mdText(subject.name)}**`,
    subject.headline && mdText(subject.headline),
  ].filter(Boolean).join(" · ");
  const sections = [
    `# Proof of work — ${mdText(title)}`,
    byline,
    mdProfileLine(doc),
    workDates(repository),
    repository.project && mdText(repository.project.description),
    repository.project?.subject_slice && mdText(repository.project.subject_slice),
    "## Selected contributions",
  ];
  for (const [i, claim] of claims.entries()) {
    sections.push(`### ${claimNumber(i)} ${mdText(contributionTitle(doc, claim))}`, mdText(claim.claim));
    const links = workLinks(doc, claim).map(link => `[${mdText(link.label)}](${link.url})`);
    if (links.length) sections.push(links.join(" · "));
  }
  sections.push("## Git evidence and scope", workCounts(doc),
    claims.map((c, i) => `- ${claimNumber(i)} · ${c.id} — ${c.evidence_refs.join(", ")}`).join("\n"),
    "### Sources", evidenceTableMd(doc));
  const authorship = authorshipNarrative(doc);
  if (authorship) sections.push("### Authorship", mdText(authorship));
  if (doc.gaps.length) sections.push("### What the evidence leaves open", doc.gaps.map(g => `- ${mdText(g)}`).join("\n"));

  sections.push("### Verification",
    `**How to read this.** ${trustNote("`" + CHECK_COMMAND + "`")}`,
    `${mdText(repoLabelForFacts(doc))} · ${coverage(doc)}`, mdText(projectFactsLine(doc)));
  if (doc.stack?.length) {
    sections.push("### Tools", doc.stack.map(s => `${mdText(s.name)} (${s.evidence_refs.join(", ")})`).join(" · "));
  }
  if (doc.capabilities?.length) {
    sections.push("### Demonstrated capabilities",
      doc.capabilities.map(c => `- ${mdText(c.label)} (${c.claim_refs.join(", ")})`).join("\n"));
  }
  if (doc.skills.length) {
    sections.push("### Skills and evidence strength",
      doc.skills.map(s => `- ${mdText(s.name)} · ${levelLabel(s.level)} (${s.claim_refs.join(", ")})`).join("\n"));
  }
  sections.push([
    "| id | category | authorship | estimated confidence |",
    "|----|----------|------------|------------------------:|",
    ...claims.map(c => `| ${c.id} | ${c.category} | ${c.authorship} | ${c.confidence.toFixed(2)} |`),
  ].join("\n"), "### Provenance", provenanceParagraphMd(doc));
  return sections.filter(Boolean).join("\n\n") + "\n";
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
  const title = projectTitle(doc);
  const docTitle = title === doc.subject.name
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
  parts.push('<meta name="referrer" content="no-referrer">');
  parts.push(`<title>${docTitle}</title>`);
  parts.push(`<style>${CSS}</style>`);
  parts.push("</head>");
  parts.push("<body>");
  parts.push("<main>");
  parts.push(renderHeaderHtml(doc, title, logo));
  parts.push(renderContributions(doc));
  parts.push(renderDetails(doc));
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

function workDates({ first_authored_commit: first, last_authored_commit: last }) {
  const format = (date, year) => {
    const [y, m, d] = date.split("-");
    return `${MONTH_NAMES[Number(m) - 1].slice(0, 3)} ${Number(d)}${year ? ", " + y : ""}`;
  };
  if (first === last) return format(first, true);
  if (first.slice(0, 7) === last.slice(0, 7)) {
    return `${format(first, false)}–${Number(last.slice(-2))}, ${last.slice(0, 4)}`;
  }
  return `${format(first, first.slice(0, 4) !== last.slice(0, 4))} – ${format(last, true)}`;
}

function workCounts(doc) {
  const { authored_commits: commits, files_touched: files } = doc.summary;
  return `${commas(commits)} commit${commits === 1 ? "" : "s"} · ${commas(files)} file${files === 1 ? "" : "s"} touched`;
}

function renderHeaderHtml(doc, title, logo) {
  const { subject, repository } = doc;
  const project = repository.project;
  const profile = accountProfileUrl(doc);
  const name = escapeHtml(subject.name);
  const author = profile ? `<a href="${escapeHtml(profile)}">${name}</a>` : name;
  const byline = [
    title !== subject.name && `<strong>${author}</strong>`,
    subject.headline && escapeHtml(subject.headline),
  ].filter(Boolean).join(' <span class="dot">·</span> ');
  return [
    '  <header>',
    `    <div class="masthead"><span>Proof of work</span><span>${workDates(repository)}</span></div>`,
    `    <h1>${logo || ""}${escapeHtml(title)}</h1>`,
    byline && `    <p class="byline">${byline}</p>`,
    project && `    <p class="intro">${escapeHtml(project.description)}</p>`,
    project?.subject_slice && `    <p class="intro">${escapeHtml(project.subject_slice)}</p>`,
    '  </header>',
  ].filter(Boolean).join("\n");
}

function renderActivityHtml(doc) {
  const s = doc.summary;
  const stats = [`${commas(s.active_days)} of ${commas(s.span_days + 1)} days active`, `Lines +${commas(s.lines_added)} −${commas(s.lines_removed)}`];
  if (s.test_files != null) stats.push(`Test files touched ${commas(s.test_files)}`);
  if (s.ai_assisted_commit_share != null) stats.push(`AI trailers ${pct(s.ai_assisted_commit_share)}%`);
  if (s.recent_commits_90d != null) stats.push(`Commits in last 90 days ${commas(s.recent_commits_90d)}`);
  return `<p>${stats.join(" · ")}</p>${activityHtml(doc)}`;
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

function refLabel({ type, ref }) {
  if (type === "commit") return shaShort(ref);
  if (type === "commit_range") return ref.split("..").map(shaShort).join("..");
  return ref;
}

function claimNumber(index) {
  return String(index + 1).padStart(2, "0");
}

function renderContributions(doc) {
  const rows = doc.claims.map((claim, i) => {
    const examples = workLinks(doc, claim).map(({ label, url }) =>
      `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)} <span aria-hidden="true">↗</span></a>`
    );
    return `    <li id="${claim.id}">
      <h3><span aria-hidden="true">${claimNumber(i)}</span>${escapeHtml(contributionTitle(doc, claim))}</h3>
      <p>${escapeHtml(claim.claim)}</p>${examples.length ? `\n      <div class="examples">${examples.join(" ")}</div>` : ""}
    </li>`;
  });
  return `  <section class="work">
    <h2>Selected contributions</h2>
    <ol role="list">
${rows.join("\n")}
    </ol>
  </section>`;
}

function renderLimits(doc) {
  const authorship = authorshipNarrative(doc);
  const gaps = doc.gaps.map(gap => `<li>${escapeHtml(gap)}</li>`).join("");
  return [
    authorship && `  <h3>Authorship</h3><p>${escapeHtml(authorship)}</p>`,
    gaps && `  <h3>What the evidence leaves open</h3><ul>${gaps}</ul>`,
  ].filter(Boolean).join("\n");
}

function renderSources(doc) {
  const rows = doc.evidence.map(item => {
    const href = evidenceHref(item, doc);
    const ref = escapeHtml(refLabel(item));
    const label = href ? `<a href="${escapeHtml(href)}">${ref}</a>` : ref;
    return `      <tr id="${item.id}"><th scope="row"><code>${label}</code></th><td>${escapeHtml(item.description)}</td></tr>`;
  });
  return `  <div class="sources">
    <h3 id="sources">Sources</h3>
    <table aria-labelledby="sources"><tbody>
${rows.join("\n")}
    </tbody></table>
  </div>`;
}

function renderDetails(doc) {
  const labels = new Map(doc.claims.map((claim, index) => [claim.id, claimNumber(index)]));
  for (const item of doc.evidence) labels.set(item.id, refLabel(item));
  const refs = ids => ids.map(id => `<a href="#${id}">${escapeHtml(labels.get(id))}</a>`).join(", ");
  const lines = [
    '  <details>',
    '    <summary>Git evidence and scope</summary>',
    `    <p class="counts">${workCounts(doc)}</p>`,
    ...doc.claims.map(c => `    <p class="citation">${refs([c.id])} ${escapeHtml(contributionTitle(doc, c))} · ${refs(c.evidence_refs)}</p>`),
    renderSources(doc),
    renderLimits(doc),
    "    <h3>Verification</h3>",
    `    <p class="note"><b>How to read this.</b> ${trustNote("<code>" + CHECK_COMMAND + "</code>")}</p>`,
  ];
  const repo = doc.repository;
  const base = !repo.redacted && forgeBase(repo.remote);
  const name = escapeHtml(repoLabelForFacts(doc));
  lines.push(`    <h3>Repository</h3><p>${base ? `<a href="${escapeHtml(base)}">${name}</a>` : name} · ${escapeHtml(coverage(doc))}</p>`);
  const facts = projectFactsLine(doc);
  if (facts) lines.push(`    <p>${escapeHtml(facts)}</p>`);
  lines.push(renderActivityHtml(doc));
  if (doc.stack?.length) lines.push("    <h3>Tools</h3><p>" + doc.stack.map(s => `${escapeHtml(s.name)} (${refs(s.evidence_refs)})`).join(" · ") + "</p>");
  if (doc.capabilities?.length) lines.push("    <h3>Demonstrated capabilities</h3><p>" + doc.capabilities.map(c => `${escapeHtml(c.label)} (${refs(c.claim_refs)})`).join(" · ") + "</p>");
  if (doc.skills.length) {
    lines.push("    <h3>Skills and evidence strength</h3>");
    for (const skill of doc.skills) lines.push(`    <p>${escapeHtml(skill.name)} · ${escapeHtml(levelLabel(skill.level))} (${refs(skill.claim_refs)})</p>`);
  }
  lines.push("    <h3>Authorship and estimated confidence</h3>");
  for (const c of doc.claims) {
    lines.push(`    <p>${refs([c.id])} · ${escapeHtml(c.category.replaceAll("_", " "))} · Authorship ${escapeHtml(c.authorship.replaceAll("_", " "))} · ${c.confidence.toFixed(2)}</p>`);
  }
  lines.push(`    <h3>Provenance</h3><p>${escapeHtml(doc.provenance.generator)} · <code>${escapeHtml(repo.head_sha)}</code></p>`);
  if (doc.provenance.notes) lines.push(`    <p>${escapeHtml(doc.provenance.notes)}</p>`);
  lines.push("  </details>");
  return lines.join("\n");
}

const CSS = `
  :root {
    --ink: #17181a; --secondary: #52555a; --quiet: #676a70; --rule: #e6e7ea;
    --link: #3453aa; --highlight: #edf2ff;
    --mono: ui-monospace, "SFMono-Regular", Consolas, monospace;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font: 1rem/1.5 system-ui, sans-serif; color: var(--ink); background: white; -webkit-font-smoothing: antialiased; }
  main { width: min(100% - 6rem, 40rem); margin: 0 auto; padding: 2.5rem 0; overflow-wrap: anywhere; }
  ::selection { background: #dce5fc; }
  a { color: var(--link); text-underline-offset: .21em; text-decoration-color: #b6c4e7; }
  a:focus-visible, summary:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; border-radius: 2px; }
  a:hover { text-decoration-color: currentColor; }
  h1, h2, h3, strong, b { font-weight: 600; }
  h1, h2, h3 { text-wrap: balance; break-after: avoid; }
  p, li { text-wrap: pretty; }
  code { font: .8125rem/1.5 var(--mono); }
  .masthead { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: .25rem .75rem; font-size: .8125rem; font-variant-numeric: tabular-nums; color: var(--quiet); }
  .masthead span:first-child { display: inline-flex; gap: .65rem; align-items: center; color: var(--ink); font-weight: 600; }
  .masthead span:first-child::before { content: ""; height: 1em; width: .3em; background: currentColor; transform: skew(-20deg); box-shadow: .44em 0, .88em 0; margin-right: .9em; margin-left: .18em; }
  h1 { font-size: clamp(1.875rem, 5vw, 2.375rem); line-height: 1.12; letter-spacing: -.045em; margin-top: 2rem; }
  .mark { max-height: 1em; max-width: 3em; margin-right: .35em; vertical-align: bottom; }
  .byline { margin-top: .75rem; color: var(--secondary); font-size: .9375rem; }
  .byline strong { color: var(--ink); font-weight: 500; }
  .dot { padding: 0 .25em; }
  .intro { margin-top: 1.1rem; color: var(--secondary); line-height: 1.55; }
  section, details { border-top: 1px solid var(--rule); padding-top: 1.3rem; margin-top: 1.55rem; }
  h2 { font-size: .875rem; color: var(--secondary); font-weight: 500; }
  ol { list-style: none; }
  ol li, tr { break-inside: avoid; scroll-margin-top: 1.5rem; }
  ol li:target, tr:target { background: var(--highlight); outline: .4rem solid var(--highlight); }
  ol li { position: relative; margin-top: 1.16rem; padding-left: 2.55rem; }
  ol li + li { margin-top: 1.42rem; }
  ol h3 { margin: 0; font-size: 1.0625rem; letter-spacing: -.02em; }
  ol h3 span { position: absolute; left: 0; font: .8125rem/1.5rem var(--mono); color: var(--quiet); }
  ol p { margin-top: .22rem; color: #3e4146; }
  .examples { display: flex; flex-wrap: wrap; gap: .3rem 1.3rem; margin-top: .42rem; }
  .examples a { font-size: .875rem; font-weight: 500; text-decoration: none; line-height: 1.6rem; }
  .examples a:hover { text-decoration: underline; }
  .examples span { font-size: .92em; }
  ul { padding-left: 1.1rem; margin-top: .5rem; }
  ul li + li { margin-top: .4rem; }
  table { width: 100%; margin-block: .5rem -.5rem; border-spacing: 0; text-align: left; }
  th, td { vertical-align: top; font-weight: 400; padding-block: .5rem; }
  .sources table { table-layout: fixed; font-size: .875rem; color: var(--secondary); }
  .sources th { width: 40%; padding-right: 1.25rem; color: var(--ink); }
  details { font-size: .875rem; color: var(--secondary); }
  summary { line-height: 1.8; cursor: pointer; font-weight: 500; color: var(--ink); }
  details p { margin-top: .45rem; }
  h3 { margin-top: 1.5rem; font-size: inherit; color: var(--ink); }
  .counts { margin-block: 1rem; }
  .note code { display: block; padding: .6rem .8rem; margin-block: .6rem; background: #f5f6f7; border-radius: .35rem; }
  .activity { position: relative; height: 3rem; margin: 1rem 0 .25rem; border-bottom: 1px solid var(--rule); }
  .activity i { position: absolute; bottom: 0; background: var(--link); border-right: 1px solid white; }
  .activity-caption { font-size: .8125rem; }
  @media screen and (max-width: 640px) {
    main { width: calc(100% - 2.5rem); padding-block: 1.75rem; }
    .byline strong { display: block; }
    .dot { display: none; }
    ol li { padding-left: 0; }
    ol h3 { padding-left: 1.9rem; }
    .examples { gap: 0 1rem; }
    .examples a { line-height: 2rem; }
    .sources table, .sources tbody, .sources tr, .sources td, .sources th { display: block; width: 100%; }
    .sources th { padding: .5rem 0 0; }
    .sources td { padding-top: .25rem; }
  }
  @media print {
    @page { margin: 14mm; }
    :root { font-size: 15px; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    main { width: 100%; padding: 0; }
    section, details { margin-top: 1.3rem; padding-top: 1rem; }
    h1 { margin-top: 1.25rem; }
    th, td { padding-block: .35rem; }
    details:not([open]) { display: none; }
    summary { list-style: none; }
    details a { color: inherit; }
  }
`;
