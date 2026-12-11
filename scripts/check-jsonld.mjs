#!/usr/bin/env node
/**
 * Build-output check for the JSON-LD on every prerendered page.
 *
 * The structured data is assembled from the same content the page renders, so a
 * mistake in it is invisible to typecheck, lint and the build: none of them
 * parses a rendered document. Four mistakes are worth failing on, and all four
 * have happened or nearly did:
 *
 *   1. A duplicated `@id` — two nodes claiming one identifier, so the graph is
 *      ambiguous and Google silently keeps one.
 *   2. A second `FAQPage` or `HowTo` on a page. `DownloaderGuides` used to emit
 *      its own HowTo beside the page's, with a different `@id`: valid JSON,
 *      useless markup.
 *   3. A `@id` pointer with nothing behind it.
 *   4. A `Question` a visitor cannot read. The markup is supposed to describe
 *      visible content; an answer that exists only in the script tag is a
 *      policy problem, not a formatting one.
 *
 * Two scope decisions keep it from crying wolf:
 *
 *   - All blocks on a page are one graph. Next renders the sitewide entities
 *     and the page's entities in separate `<script>` tags that reference each
 *     other, so scoping per tag would report every cross-block `@id` as broken.
 *   - Only fragment ids (`…#faq`) must be defined locally. An absolute-URL
 *     `@id` names a node in the merged graph, and a plain URL (as in
 *     `mainEntityOfPage`) points at a document — neither needs a local
 *     definition.
 *
 * Visible text is read after removing `<script>` — the RSC payload repeats
 * every string, so matching the raw HTML would make the visibility check
 * vacuous — then stripping tags, decoding entities and collapsing whitespace.
 *
 * Usage: `node scripts/check-jsonld.mjs [dir]`, defaulting to the build output.
 * The argument exists so the failure modes can be exercised against fixtures.
 *
 * Exit codes: 0 = clean, 1 = at least one problem.
 */

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const appDir = path.resolve(root, process.argv[2] ?? ".next/server/app");
const rel = (absolute) => path.relative(root, absolute).split(path.sep).join("/");

async function htmlFiles(dir) {
  const files = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await htmlFiles(full)));
    else if (entry.name.endsWith(".html")) files.push(full);
  }
  return files;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** React escapes quotes and ampersands in text nodes; the JSON holds them raw. */
function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, body) => {
    if (!body.startsWith("#")) return ENTITIES[body] ?? match;
    const hex = body.startsWith("#x");
    const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : match;
  });
}

/** What a reader can actually see: no scripts, no styles, no tags. */
function visibleText(html) {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(text).replace(/\s+/g, " ").trim();
}

/** Inline markup and line breaks must not decide whether copy is "visible". */
const normalize = (value) => value.replace(/\s+/g, " ").trim();

const isReference = (node) =>
  typeof node["@id"] === "string" &&
  Object.keys(node).every((key) => key === "@id" || key === "@type");
const typesOf = (node) => {
  const type = node["@type"];
  return Array.isArray(type) ? type : type ? [type] : [];
};

/** Every object in a block, depth first. */
function collectNodes(value, out = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectNodes(item, out);
    return out;
  }
  if (!value || typeof value !== "object") return out;
  out.push(value);
  for (const [key, child] of Object.entries(value)) {
    if (key !== "@context") collectNodes(child, out);
  }
  return out;
}

const blocksOf = (html) => [
  ...html.matchAll(/<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi),
].map((match) => match[1]);

const pages = await htmlFiles(appDir);
if (pages.length === 0) {
  console.error(`\njson-ld: no prerendered HTML under ${rel(appDir)} — run this after \`next build\`.\n`);
  process.exit(1);
}

const failures = [];
const counts = { blocks: 0, nodes: 0, faqPages: 0, howTos: 0, questions: 0, references: 0 };
const fail = (page, problem, message) => failures.push({ page, problem, message });

for (const file of pages.sort()) {
  const page = rel(file);
  const html = await readFile(file, "utf8");
  const blocks = blocksOf(html);
  if (blocks.length === 0) continue;

  const defined = new Map(); // @id -> definitions seen on this page
  const nodes = [];

  for (const [index, raw] of blocks.entries()) {
    counts.blocks += 1;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      fail(page, "invalid JSON-LD", `block ${index + 1}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }

    const roots = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed["@graph"])
        ? parsed["@graph"]
        : [parsed];

    for (const node of roots) {
      if (!node || typeof node !== "object") continue;
      if (typeof node["@id"] === "string") {
        defined.set(node["@id"], (defined.get(node["@id"]) ?? 0) + 1);
      }
    }
    nodes.push(...roots);
    counts.nodes += roots.length;
  }

  // Everything below reads the whole page as one graph.
  const allNodes = [];
  for (const node of nodes) collectNodes(node, allNodes);

  for (const [id, times] of defined) {
    if (times > 1) fail(page, "duplicate @id", `"${id}" is defined ${times} times on one page`);
  }

  const faqPages = allNodes.filter((node) => typesOf(node).includes("FAQPage"));
  const howTos = allNodes.filter((node) => typesOf(node).includes("HowTo"));
  counts.faqPages += faqPages.length;
  counts.howTos += howTos.length;

  if (faqPages.length > 1) fail(page, "duplicate FAQPage", `${faqPages.length} FAQPage nodes; keep one`);
  if (howTos.length > 1) fail(page, "duplicate HowTo", `${howTos.length} HowTo nodes; keep one`);

  const unresolved = new Set();
  for (const node of allNodes) {
    if (!isReference(node)) continue;
    const id = node["@id"];
    // A plain URL points at a document; only a fragment names a local node.
    if (!id.includes("#")) continue;
    counts.references += 1;
    if (!defined.has(id)) unresolved.add(id);
  }
  for (const id of unresolved) fail(page, "unresolved @id", `"${id}" is pointed at but no node defines it`);

  const visible = faqPages.length ? normalize(visibleText(html)) : "";

  for (const faqPage of faqPages) {
    const questions = Array.isArray(faqPage.mainEntity)
      ? faqPage.mainEntity
      : faqPage.mainEntity
        ? [faqPage.mainEntity]
        : [];

    if (questions.length === 0) {
      fail(page, "empty FAQPage", "mainEntity is empty, so the markup describes no answer at all");
      continue;
    }

    for (const question of questions) {
      const name = normalize(typeof question?.name === "string" ? question.name : "");
      if (!name) {
        fail(page, "invalid question", "a Question has no name");
        continue;
      }
      counts.questions += 1;
      if (!visible.includes(name)) {
        fail(page, "question not visible", `"${name.slice(0, 90)}" is in the JSON-LD but not in the page text`);
      }
    }
  }
}

if (failures.length > 0) {
  const byPage = new Map();
  for (const failure of failures) {
    if (!byPage.has(failure.page)) byPage.set(failure.page, []);
    byPage.get(failure.page).push(failure);
  }

  console.error(`\njson-ld: ${failures.length} problem(s) on ${byPage.size} page(s)\n`);
  for (const [page, problems] of byPage) {
    console.error(`  ${page}`);
    for (const problem of problems) console.error(`    [${problem.problem}] ${problem.message}`);
  }
  console.error(
    "\nNone of these shows up in a browser: the page renders, the schema is wrong." +
      "\nOne @id per entity, one FAQPage and one HowTo per page, and only markup" +
      "\nthat matches copy a visitor can read.\n",
  );
  process.exit(1);
}

console.log(
  `json-ld: ${pages.length} prerendered page(s) parsed — ${counts.blocks} block(s), ` +
    `${counts.nodes} top-level node(s), ${counts.faqPages} FAQPage, ${counts.howTos} HowTo, ` +
    `${counts.questions} question(s) visible, ${counts.references} fragment reference(s) resolved`,
);
