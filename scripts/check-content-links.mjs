#!/usr/bin/env node
/**
 * Build-time integrity check for content cross-links.
 *
 * Every relationship below is resolved with a lookup that returns `null` when
 * the target is missing, and every caller filters those nulls out. That is the
 * right runtime behaviour — a card must not crash a page — but it also means a
 * typo is invisible: the page renders politely with one fewer link, and no
 * build, lint rule or type says a word. This happened once already, with a
 * guide pointing at a guide that never existed.
 *
 * So the failure is moved here, where it is loud and blocks the commit:
 *
 *   guides[].related[]        → must be a guide slug
 *   sub-tools[].related[]     → must be a sub-tool slug
 *   sub-tools[].guides[].slug → must be a guide slug
 *   groups[].slugs[]          → must be a sub-tool slug
 *   sub-tools[].slug          → must have an app/(site)/<slug>/page.tsx
 *   tool-seo links[].href     → must be a route that exists on disk, including
 *                              the /<locale>/<platform> pages under app/(i18n)
 *   app/sitemap.ts            → must agree with the routes on disk, both ways
 *
 * The last one is the invariant the registry comments promise: an entry without
 * a route file would 404 from the sitemap, and a route without an entry would be
 * an orphan no hub links to.
 *
 * Parsing is structural rather than a full TypeScript parse: the content
 * modules are flat data, the arrays are located by bracket matching (which
 * tolerates either one-per-line or inline formatting), and only string
 * literals are read. It is deliberately dependency-free so it can run before
 * the build without a compiler.
 *
 * Exit codes: 0 = every reference resolves, 1 = at least one does not.
 */

import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const guidesPath = path.join(root, "lib/content/guides.ts");
const subtoolsPath = path.join(root, "lib/content/sub-tools");
// Group definitions live outside sub-tools/ so the directory scan below never
// mistakes them for a tool entry (see lib/content/tool-groups.ts).
const groupsPath = path.join(root, "lib/content/tool-groups.ts");
const toolSeoPath = path.join(root, "lib/content/tool-seo.ts");
const sitemapPath = path.join(root, "app/sitemap.ts");
const sitePath = path.join(root, "app/(site)");

const rel = (absolute) => path.relative(root, absolute).split(path.sep).join("/");

/** 1-based line number of an offset, for messages you can click. */
function lineAt(source, index) {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i += 1) {
    if (source.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/**
 * Every `key: [...]` body in a source file, with its opening offset.
 * Brackets are counted with string awareness so a `]` inside a description
 * cannot end the array early.
 */
function arrayBodies(source, key) {
  const bodies = [];
  const pattern = new RegExp(`\\b${key}:\\s*\\[`, "g");

  for (const match of source.matchAll(pattern)) {
    let depth = 0;
    let quote = null;
    let index = match.index + match[0].length - 1;

    for (; index < source.length; index += 1) {
      const char = source[index];
      if (quote) {
        if (char === "\\") index += 1;
        else if (char === quote) quote = null;
        continue;
      }
      if (char === '"' || char === "'" || char === "`") {
        quote = char;
        continue;
      }
      if (char === "[" || char === "{" || char === "(") depth += 1;
      else if (char === "]" || char === "}" || char === ")") {
        depth -= 1;
        if (depth === 0) break;
      }
    }

    // `bodyStart` lets a caller report the line of a specific literal inside
    // the array; `start` reports the line of the key itself.
    bodies.push({
      start: match.index,
      bodyStart: match.index + match[0].length,
      body: source.slice(match.index + match[0].length, index),
    });
  }

  return bodies;
}

const literals = (body) => [...body.matchAll(/"([^"]+)"/g)].map((match) => match[1]);

/** Slugs declared as `{ slug: "..." }` objects — the sub-tool guide cards. */
const slugLiterals = (body) => [...body.matchAll(/\bslug:\s*"([^"]+)"/g)].map((match) => match[1]);

const failures = [];
const counts = {
  guideToGuide: 0,
  toolToTool: 0,
  toolToGuide: 0,
  groupToTool: 0,
  routes: 0,
  linkTarget: 0,
  sitemap: 0,
  hygiene: 0,
  redirectLinks: 0,
};

function fail(file, source, index, message) {
  failures.push({ file, line: index >= 0 ? lineAt(source, index) : null, message });
}

// ---------------------------------------------------------------------------
// Plan the corpus: every slug that exists, from every source of truth.
// ---------------------------------------------------------------------------

const guideSource = await readFile(guidesPath, "utf8");
const guideNodes = [...guideSource.matchAll(/^ {4}slug: "([^"]+)"/gm)].map((match) => ({
  slug: match[1],
  index: match.index,
}));
const guideSlugs = new Set(guideNodes.map((node) => node.slug));

const entries = (await readdir(subtoolsPath))
  .filter(
    (name) =>
      name.endsWith(".ts") &&
      !["index.ts", "groups.ts", "sub-tool-types.ts", "quick-answers.ts"].includes(name),
  )
  .sort();

const toolEntries = [];
for (const name of entries) {
  const file = path.join(subtoolsPath, name);
  const source = await readFile(file, "utf8");
  const slugMatch = /\bslug:\s*"([^"]+)"/.exec(source);
  if (!slugMatch) {
    fail(rel(file), source, null, "has no `slug` — it cannot be exported as a sub-tool");
    continue;
  }
  toolEntries.push({ file, source, slug: slugMatch[1], slugIndex: slugMatch.index });
}
const toolSlugs = new Set(toolEntries.map((entry) => entry.slug));

// ---------------------------------------------------------------------------
// Guides: related → guide
// ---------------------------------------------------------------------------

for (const { start, body } of arrayBodies(guideSource, "related")) {
  const owner = [...guideNodes].reverse().find((node) => node.index < start);
  if (!owner) continue;

  for (const target of literals(body)) {
    counts.guideToGuide += 1;
    if (target === owner.slug) {
      fail(rel(guidesPath), guideSource, start, `guide "${owner.slug}" lists itself in \`related\``);
    } else if (!guideSlugs.has(target)) {
      fail(
        rel(guidesPath),
        guideSource,
        start,
        `guide "${owner.slug}" links to "${target}", which is not a guide`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Sub-tools: related → sub-tool, guides → guide, and a route per slug
// ---------------------------------------------------------------------------

for (const { file, source, slug } of toolEntries) {
  for (const { start, body } of arrayBodies(source, "related")) {
    for (const target of literals(body)) {
      counts.toolToTool += 1;
      if (target === slug) {
        fail(rel(file), source, start, `tool "${slug}" lists itself in \`related\``);
      } else if (!toolSlugs.has(target)) {
        fail(rel(file), source, start, `tool "${slug}" links to "${target}", which is not a sub-tool`);
      }
    }
  }

  for (const { start, body } of arrayBodies(source, "guides")) {
    for (const target of slugLiterals(body)) {
      counts.toolToGuide += 1;
      if (!guideSlugs.has(target)) {
        fail(rel(file), source, start, `tool "${slug}" links to guide "${target}", which does not exist`);
      }
    }
  }

  counts.routes += 1;
  const route = path.join(sitePath, slug, "page.tsx");
  try {
    await stat(route);
  } catch {
    fail(rel(file), source, null, `tool "${slug}" has no route at ${rel(route)} — the sitemap would 404`);
  }
}

// ---------------------------------------------------------------------------
// The tools hub: group membership → sub-tool
// ---------------------------------------------------------------------------

const groupsSource = await readFile(groupsPath, "utf8");
const grouped = new Set();
for (const { start, body } of arrayBodies(groupsSource, "slugs")) {
  for (const target of literals(body)) {
    counts.groupToTool += 1;
    if (!toolSlugs.has(target)) {
      fail(rel(groupsPath), groupsSource, start, `a tool group lists "${target}", which is not a sub-tool`);
    } else if (grouped.has(target)) {
      fail(rel(groupsPath), groupsSource, start, `"${target}" appears in more than one tool group`);
    } else {
      grouped.add(target);
    }
  }
}

// ---------------------------------------------------------------------------
// Platform pages: every content link must point at a route that exists
// ---------------------------------------------------------------------------

/**
 * Discovered from the filesystem rather than a hand-kept list, so adding or
 * retiring a page can never leave this asserting yesterday's sitemap.
 */
async function discoverRoutes() {
  const routes = new Set();
  const add = (href) => routes.add(href.length > 1 ? href.replace(/\/+$/, "") : "/");

  try {
    await stat(path.join(sitePath, "page.tsx"));
    add("/");
  } catch {
    // no root page
  }

  for (const entry of await readdir(sitePath, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const segment = entry.name;
    // Route groups never appear in a URL, and a dynamic segment's valid values
    // come from content rather than from the directory name.
    if (segment.startsWith("(") || segment.startsWith("[")) continue;
    try {
      await stat(path.join(sitePath, segment, "page.tsx"));
      add(`/${segment}`);
    } catch {
      // a directory without a page is not a route
    }
  }

  try {
    await stat(path.join(sitePath, "guides/[slug]/page.tsx"));
    for (const slug of guideSlugs) add(`/guides/${slug}`);
  } catch {
    // guides are not dynamic in this build
  }

  /**
   * Single-locale twins: `app/(i18n)/[lang]/<slug>/page.tsx`.
   *
   * `/es/twitter-video-downloader` and `/es/instagram-reels-audio` are real
   * routes with a real `<link rel="alternate" hreflang="es">` partner, but
   * they are files under a dynamic segment, so the walk above never sees them
   * and the sitemap parity check called them 404s. The locale is read from the
   * page's own `generateStaticParams` instead of assuming `/es`, so a second
   * twin language is covered the day it is added.
   *
   * `[tool]` is skipped: it is the shared platform route, already expanded by
   * `discoverLocaleTargets` below.
   */
  const localeRoot = path.join(root, "app/(i18n)/[lang]");
  try {
    for (const entry of await readdir(localeRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith("[") || entry.name.startsWith("(")) continue;

      let source = "";
      try {
        source = await readFile(path.join(localeRoot, entry.name, "page.tsx"), "utf8");
      } catch {
        continue;
      }

      const params = source.match(/generateStaticParams[\s\S]*?\{([\s\S]*?)\}\s*\]/)?.[1] ?? "";
      for (const match of params.matchAll(/lang:\s*"([^"]+)"/g)) {
        add(`/${match[1]}/${entry.name}`);
      }
    }
  } catch {
    // no localized tree in this build
  }

  return routes;
}

const routes = await discoverRoutes();

/**
 * Localized platform pages (`/hi/youtube-downloader`, `/ur/instagram-reels-downloader`).
 *
 * They are served by app/(i18n)/[lang]/[tool]/page.tsx — outside the tree
 * `discoverRoutes` walks — and the sitemap emits them from a variable rather
 * than as literals. So they join the set of *link targets* only, never the
 * route set that the sitemap parity check compares.
 */
async function discoverLocaleTargets() {
  const targets = new Set();
  try {
    await stat(path.join(root, "app/(i18n)/[lang]/[tool]/page.tsx"));
  } catch {
    return targets; // no localized platform routes in this build
  }

  const source = await readFile(path.join(root, "lib/i18n/platform-landings.ts"), "utf8");
  const listOf = (pattern) =>
    [...(source.match(pattern)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((match) => match[1]);

  const locales = listOf(/export const PLATFORM_LOCALES[^=]*=\s*\[([\s\S]*?)\]/);
  const slugs = listOf(/export const LOCALIZED_PLATFORM_SLUGS[^=]*=\s*\{([\s\S]*?)\}/);
  for (const locale of locales) for (const slug of slugs) targets.add(`/${locale}/${slug}`);
  return targets;
}

const linkTargets = new Set([...routes, ...(await discoverLocaleTargets())]);
const toolSeoSource = await readFile(toolSeoPath, "utf8");

for (const { bodyStart, body } of arrayBodies(toolSeoSource, "links")) {
  for (const match of body.matchAll(/\bhref:\s*"([^"]+)"/g)) {
    const href = match[1];
    counts.linkTarget += 1;
    // Absolute URLs are somebody else's uptime; only an internal path can be
    // verified from here without touching the network.
    if (!href.startsWith("/")) continue;

    const target = href.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
    if (!linkTargets.has(target)) {
      fail(
        rel(toolSeoPath),
        toolSeoSource,
        bodyStart + match.index,
        `a platform page links to "${href}", which matches no route in app/(site) or app/(i18n)`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Sitemap parity: the sitemap and the routes on disk must agree
// ---------------------------------------------------------------------------

/**
 * The sitemap is generated code, not flat data, so its URLs are read from the
 * two shapes it uses: a literal path after `${siteUrl}`, and the arrays it
 * spreads. Anything built from a variable (the `/${code}` locale landing) is
 * skipped here — those live under app/(i18n), outside the tree compared below.
 *
 * The generated halves are only credited when the sitemap actually spreads
 * them, so deleting `...subTools` from the return value is caught rather than
 * silently assumed to be there.
 */
const sitemapSource = await readFile(sitemapPath, "utf8");
const spreads = (name) => new RegExp(`\\.\\.\\.\\s*${name}\\b`).test(sitemapSource);

const declared = new Set([""]);
for (const match of sitemapSource.matchAll(/url:\s*`\$\{siteUrl\}([^`]*)`/g)) {
  const path_ = match[1];
  if (path_.includes("${")) continue;
  declared.add(path_.replace(/\/+$/, ""));
}
if (/url:\s*siteUrl\b/.test(sitemapSource)) declared.add("");
if (spreads("subTools")) for (const slug of toolSlugs) declared.add(`/${slug}`);
if (spreads("guides") && /GUIDE_LIST\.map/.test(sitemapSource)) {
  for (const slug of guideSlugs) declared.add(`/guides/${slug}`);
}

/**
 * Locale landings are emitted from a variable (`/${code}`), so they never appear
 * as literals. They are counted from LOCALE_CODES and checked against the one
 * dynamic route that serves all of them; without this the sitemap would look
 * nine URLs shorter than it is.
 */
const localeCodes = [
  ...((await readFile(path.join(root, "lib/i18n/types.ts"), "utf8")).match(
    /export const LOCALE_CODES[^=]*=\s*\[([\s\S]*?)\]/,
  )?.[1] ?? "").matchAll(/"([^"]+)"/g),
].map((match) => match[1]);
const declaresLocales = /\$\{siteUrl\}\/\$\{code\}/.test(sitemapSource);

const declaredRoutes = new Set([...declared].map((path_) => (path_ === "" ? "/" : path_)));

/**
 * True when the page at `routePath` exports `robots: { index: false }`.
 *
 * Read from the source rather than the rendered HTML because this runs before
 * the build; the pattern allows the comment lines and nested `googleBot` object
 * that a hand-written metadata block tends to carry between the two keys.
 */
async function isNoindexed(routePath) {
  const segments = routePath.split("/").filter(Boolean);
  try {
    const source = await readFile(path.join(sitePath, ...segments, "page.tsx"), "utf8");
    return /robots:\s*\{[\s\S]{0,200}?index:\s*false/.test(source);
  } catch {
    return false;
  }
}

for (const path_ of declaredRoutes) {
  counts.sitemap += 1;
  if (!routes.has(path_)) {
    fail(
      rel(sitemapPath),
      sitemapSource,
      sitemapSource.indexOf(path_ === "/" ? "url: siteUrl" : path_),
      `the sitemap lists "${path_}", which no route serves — crawlers get a 404`,
    );
  }
}

for (const path_ of routes) {
  if (declaredRoutes.has(path_)) continue;
  // A route may be absent from the sitemap only when the page itself says it
  // must not be indexed. The legal pages are exactly that case: they answer 200
  // for visitors and ad reviewers, but they are `noindex, follow` so they stop
  // competing with `/` for the brand query. Without this exemption the parity
  // rule would force them back into the sitemap and undo the fix.
  if (await isNoindexed(path_)) continue;

  fail(
    rel(sitemapPath),
    sitemapSource,
    sitemapSource.lastIndexOf("return ["),
    `the route "${path_}" exists but is missing from the sitemap`,
  );
}

if (declaresLocales) {
  counts.sitemap += localeCodes.length;
  try {
    await stat(path.join(root, "app/(i18n)/[lang]/page.tsx"));
  } catch {
    fail(
      rel(sitemapPath),
      sitemapSource,
      sitemapSource.indexOf("${code}"),
      `the sitemap lists ${localeCodes.length} locale landing(s) but app/(i18n)/[lang]/page.tsx does not exist`,
    );
  }
}

// ---------------------------------------------------------------------------
// Link hygiene: an internal href must never redirect
// ---------------------------------------------------------------------------

/**
 * Ahrefs reported 3XX redirects, HTTP→HTTPS redirects and one redirect chain
 * on internal URLs. Every one of those is a link we control pointing at a
 * shape the server normalises: a trailing slash (`/privacy/` 308s to
 * `/privacy`), a bare apex (`lamptik.online` 308s to `www`), or plain `http:`.
 *
 * A single such link is a wasted crawl hop; a chain of them is a crawl-budget
 * leak. The fix is always the same — write the final destination — so the
 * check lives here where a new page cannot reintroduce the class silently.
 *
 * The same rule covers `next.config.ts` redirect sources, which are worse than
 * a trailing slash because they look intentional: `href="/fb-watch-downloader"`
 * renders, works, and costs a hop, so a page can link it forever without a
 * symptom. Those are read from the config below and checked as well.
 */
/**
 * Redirect sources declared in `next.config.ts`, keyed by normalised path.
 *
 * A link to one of these is the quietest kind of broken: the page works — it
 * just 308s first — so nothing in review, lint or types objects while every
 * crawler and every visitor spends an extra round trip, and Ahrefs reports it
 * as a 3XX warning forever.
 *
 * Only static sources become keys: a pattern carrying `:slug` or `*` cannot be
 * matched against a literal href, so it is skipped rather than guessed at.
 */
const nextConfigSource = await readFile(path.join(root, "next.config.ts"), "utf8");
const redirectSources = new Map();
for (const match of nextConfigSource.matchAll(
  /source:\s*"\/([^"]*)"[\s\S]{0,240}?destination:\s*"([^"]+)"/g,
)) {
  if (/[:*()]/.test(match[1])) continue;
  redirectSources.set(`/${match[1]}`.replace(/\/+$/, "") || "/", match[2]);
}

/** `href` without query, hash or trailing slash — the shape the server serves. */
const normalizeHref = (href) => {
  const pathOnly = href.split(/[?#]/)[0];
  return pathOnly.length > 1 ? pathOnly.replace(/\/+$/, "") : "/";
};

const hygieneSources = [];
async function collectSources(dir) {
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (["node_modules", ".next", ".git"].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await collectSources(full);
    else if (/\.(tsx?|mjs)$/.test(entry.name)) hygieneSources.push(full);
  }
}
await collectSources(path.join(root, "app"));
await collectSources(path.join(root, "components"));
await collectSources(path.join(root, "lib"));

for (const file of hygieneSources) {
  const source = await readFile(file, "utf8");
  const name = rel(file);

  for (const match of source.matchAll(/href[:=]\s*(["'\u0060])(\/[^"'\u0060$]*)/g)) {
    const delimiter = match[1];
    const href = match[2];
    // `/guides/${slug}` is a template, not a trailing-slash link: the capture is
    // only the literal prefix and the interpolation follows it immediately.
    const continuesTemplate =
      delimiter === "`" && source[match.index + match[0].length] === "$";
    counts.hygiene += 1;
    if (!continuesTemplate && href.length > 1 && href.endsWith("/")) {
      fail(
        name,
        source,
        match.index,
        `internal link "${href}" has a trailing slash — the server 308s it, so the crawler burns a redirect hop`,
      );
    }

    const destination = redirectSources.get(normalizeHref(href));
    if (destination) {
      counts.redirectLinks += 1;
      fail(
        name,
        source,
        match.index,
        `internal link "${href}" is a redirect source — it 308s to "${destination}"; link the destination directly`,
      );
    }
  }

  // The domain must sit in the *host* to be our own origin: a partner URL
  // that merely names the site as a path segment redirects nowhere.
  // Excluding `/` from the prefix confines the match to the authority.
  for (const match of source.matchAll(/["'\u0060](https?:\/\/(?!www\.)[^"'\u0060\s/]*lamptik\.online[^"'\u0060\s]*)/g)) {
    counts.hygiene += 1;
    fail(
      name,
      source,
      match.index,
      `absolute URL "${match[1]}" is not the canonical https://www. origin — it redirects`,
    );
  }

  // `http://www.w3.org/...` is an XML namespace, not a navigable URL: it is
  // never requested, so it can never redirect. Everything else is a link.
  for (const match of source.matchAll(
    /[\"'\u0060]http:\/\/(?!localhost|127\.0\.0\.1|www\.w3\.org)[^\"'\u0060\s]+/g,
  )) {
    // Any `xmlns` / `xmlns:prefix` declaration is the same kind of identifier —
    // including the sitemap schema URL that `app/sitemap-priority.xml/route.ts`
    // writes into its `<urlset>`. It names a namespace, it is never fetched.
    // The match starts at the opening quote, so the text before it ends in `=`.
    if (/xmlns(:[\w-]+)?=$/.test(source.slice(Math.max(0, match.index - 24), match.index))) {
      continue;
    }
    counts.hygiene += 1;
    fail(name, source, match.index, `plain-http URL "${match[0].slice(1)}" redirects on every request`);
  }
}

const ungrouped = [...toolSlugs].filter((slug) => !grouped.has(slug));

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

if (failures.length > 0) {
  console.error(`\ncontent links: ${failures.length} broken reference(s)\n`);
  for (const failure of failures) {
    console.error(`  ${failure.file}${failure.line ? `:${failure.line}` : ""}`);
    console.error(`    ${failure.message}`);
  }
  console.error(
    "\nEach of these renders as nothing, or 404s from the sitemap — silently." +
      "\nFix the slug, or add the page it names.\n",
  );
  process.exit(1);
}

if (ungrouped.length > 0) {
  // Not fatal: a new tool may be committed before it is filed. Say so loudly
  // rather than failing, since the hub silently omitting it is the real risk.
  console.warn(
    `\ncontent links: ${ungrouped.length} sub-tool(s) not listed in any tool group — ` +
      `they will be missing from /tools:\n${ungrouped.map((slug) => `  - ${slug}`).join("\n")}\n`,
  );
}

const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
console.log(
  `content links: ${total} reference(s) resolve — ` +
    `${counts.guideToGuide} guide→guide, ${counts.toolToTool} tool→tool, ` +
    `${counts.toolToGuide} tool→guide, ${counts.groupToTool} group→tool, ` +
    `${counts.linkTarget} link target(s), ${counts.routes} tool route(s), ` +
    `${counts.sitemap} sitemap URL(s), ${counts.hygiene} link-hygiene check(s), ` +
    `${counts.redirectLinks} redirect link(s)`,
);

if (ungrouped.length > 0) process.exit(0);
