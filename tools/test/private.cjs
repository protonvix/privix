/* Nothing private is in the published site.
 *
 * This exists because the site WAS the repository, and a denylist in
 * _redirects was believed to be holding the line. It was not: Cloudflare
 * Pages matches a static asset before it reads _redirects, so a rule can
 * only answer for a path that is not in the deployment. Every file the
 * denylist named was being served with 200.
 *
 * The lesson is that a belief about what is public has to be MEASURED
 * against the artefact that actually ships, which is dist/, never against
 * the rule that is supposed to prevent it.
 *
 * Run:  node tools/publish.mjs && node tools/test/private.cjs
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const DIST = path.join(ROOT, "dist");

let failures = 0;
const fail = m => { console.error("  FAIL  " + m); failures++; };
const ok = m => console.log("  ok    " + m);

if (!fs.existsSync(DIST)) {
  console.error("dist/ does not exist. Run node tools/publish.mjs first.");
  process.exit(1);
}

/* Every file in dist, as a URL path. */
const published = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else published.push(path.relative(DIST, full).split(path.sep).join("/"));
  }
})(DIST);

console.log(`private: ${published.length} published files\n`);

/* 1. The nine files that were actually leaking on 5 December 2026, by name. */
const WERE_LEAKING = [
  "CLAUDE.md", "SECURITY-POLICY.md", "README.md", "LICENSE", ".gitignore",
  "tools/make-pages.py", "tools/make-previews.py",
  "tools/make-store-previews.py", "tools/make_templates.py",
];
for (const f of WERE_LEAKING) {
  if (published.includes(f)) fail(`${f} is published again`);
}
if (!failures) ok(`none of the ${WERE_LEAKING.length} files that were leaking are published`);

/* 2. Nothing of these SHAPES, wherever it sits. A new internal note called
      NOTES.md, or a second builder script, must not have to be listed above
      to be caught. */
const NEVER = [
  [/\.(py|pyc|sh|bash|zsh|mjs)$/i, "a script"],
  [/(^|\/)[^/]*\.md$/i, "a markdown document"],
  [/(^|\/)\.(git|github|claude|env|wrangler)/i, "a dotfile or dot directory"],
  [/(^|\/)(package(-lock)?\.json|wrangler\.(toml|jsonc))$/i, "a project manifest"],
  [/(^|\/)functions\//i, "the Pages functions source"],
  [/\.(log|bak|orig|swp|tmp)$/i, "a working file"],
  [/(^|\/)(quarantine|node_modules|tools)\//i, "a private directory"],
];
let shapeHits = 0;
for (const f of published) {
  for (const [re, what] of NEVER) {
    if (re.test(f)) { fail(`${f} is ${what} and must not be published`); shapeHits++; }
  }
}
if (!shapeHits) ok(`no scripts, markdown, dotfiles, manifests or working files`);

/* 3. The supplier is never named by a PATH. A filename is a public URL, and
      no test of page CONTENT reads it. This repo has no exceptions. */
const named = published.filter(f => /gohighlevel|highlevel|\bghl\b/i.test(f));
if (named.length) named.forEach(f => fail(`${f} names the supplier in its path`));
else ok("no published path names the supplier");

/* 4. The supplier is never named INSIDE a published text file either. */
const TEXT = /\.(html|js|css|json|txt|xml)$/i;
let contentHits = 0;
for (const f of published.filter(f => TEXT.test(f))) {
  const s = fs.readFileSync(path.join(DIST, f), "utf8");
  const m = s.match(/gohighlevel|highlevel|\bghl\b/i);
  if (m) {
    /* "highlighted" contains ghl. Only flag a real word boundary. */
    const real = s.match(/\bgo\s*high\s*level\b|\bhigh\s*level\b|\bghl\b/i);
    if (real) { fail(`${f} names the supplier: "${real[0]}"`); contentHits++; }
  }
}
if (!contentHits) ok("no published page names the supplier");

/* 5. The things that MUST ship, so a publisher that quietly drops the site
      fails loudly instead of deploying an empty directory. */
for (const f of ["index.html", "_redirects", "404.html", "styles.css", "app.js"]) {
  if (!published.includes(f)) fail(`${f} is missing from dist/`);
}
const leaves = published.filter(f => /^t\/[^/]+\/[^/]+\/index\.html$/.test(f));
if (leaves.length < 30) fail(`only ${leaves.length} template pages published, expected 30`);
else ok(`${leaves.length} template pages and the site chrome are published`);

console.log();
if (failures) { console.error(`private: ${failures} failure(s)`); process.exit(1); }
console.log("private: clean");
