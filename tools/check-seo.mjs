#!/usr/bin/env node
"use strict";

// Deterministic SEO & GEO quality gate for source/_posts and generated public/ output.
// - Site-wide hard invariants run on every build (PR, push, manual).
// - New-post strict authoring rules apply to posts newly added vs origin/master (or HEAD~1).

import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

const ROOT = process.cwd();
const POSTS_DIR = path.join(ROOT, "source", "_posts");
const PUBLIC_DIR = path.join(ROOT, "public");

const errors = [];
const warnings = [];

function walkHtml(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkHtml(full));
    } else if (entry.name.endsWith(".html")) {
      out.push(full);
    }
  }
  return out;
}

function normalizeCategories(fm) {
  const raw = fm.categories ?? fm.category;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return [raw];
}

function normalizeTags(fm) {
  const raw = fm.tags ?? fm.tag;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return [raw];
}

function detectNewlyAddedPosts() {
  const added = new Set();
  for (const range of ["origin/master...HEAD", "master...HEAD", "HEAD~1..HEAD"]) {
    try {
      const out = execSync(
        `git diff --name-only --diff-filter=A ${range} -- source/_posts/`,
        { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }
      )
        .toString("utf8")
        .trim();
      if (out) {
        for (const line of out.split("\n")) {
          const base = path.basename(line.trim());
          if (base.endsWith(".md")) added.add(base);
        }
      }
      break;
    } catch (_) {
      // Try next fallback range
    }
  }
  return added;
}

function resolvePublicTarget(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch (_) {
    decoded = urlPath;
  }
  const clean = decoded.replace(/^\/+/, "");
  if (!clean) return fs.existsSync(path.join(PUBLIC_DIR, "index.html"));
  const direct = path.join(PUBLIC_DIR, clean);
  if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return true;
  if (fs.existsSync(path.join(direct, "index.html"))) return true;
  return false;
}

function checkPosts() {
  const addedPosts = detectNewlyAddedPosts();
  const files = fs
    .readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith(".md"))
    .sort();

  for (const file of files) {
    const full = path.join(POSTS_DIR, file);
    const content = fs.readFileSync(full, "utf8");
    const match = content.match(/^\s*---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!match) {
      errors.push(`${file}: missing YAML front matter`);
      continue;
    }

    let fm;
    try {
      fm = yaml.load(match[1]) || {};
    } catch (err) {
      errors.push(
        `${file}: invalid YAML front matter (${err.message.split("\n")[0]})`
      );
      continue;
    }

    const body = match[2];
    const title = String(fm.title || "").trim();
    const desc = String(fm.description || "").trim();
    const cats = normalizeCategories(fm);
    const tags = normalizeTags(fm);
    const isWeekly =
      cats.some((c) => String(c) === "AI Weekly") ||
      file.toLowerCase().includes("ai-weekly");
    const isNew = addedPosts.has(file);

    if (!title) {
      errors.push(`${file}: missing title`);
    }

    // Site-wide: never allow legacy off-by-one or wh1isper.github.io post links in Markdown
    const oldDomainMatch = body.match(
      /https?:\/\/wh1isper\.github\.io\/20\d{2}\/[^)\s"']+/g
    );
    if (oldDomainMatch) {
      errors.push(
        `${file}: contains retired wh1isper.github.io post link (${oldDomainMatch[0]})`
      );
    }

    if (!isNew) continue;

    // Hard structural gates for newly added posts
    if (!desc) {
      errors.push(`${file}: new post missing front-matter description`);
    } else if (desc.length < 80 || desc.length > 150) {
      warnings.push(
        `${file}: description length is ${desc.length} chars (recommended 80-150)`
      );
    }

    const effectiveSlug = String(fm.short_slug || file.replace(/\.md$/, ""));
    if (/[\u4e00-\u9fff]/.test(effectiveSlug)) {
      errors.push(
        `${file}: new post filename/short_slug must use ASCII hyphenated English`
      );
    }

    const legacyLinkMatch = body.match(
      /\/20\d{2}\/\d{2}\/\d{2}\/20\d{2}-\d{2}-\d{2}-[^)\s"']+/g
    );
    if (legacyLinkMatch) {
      errors.push(
        `${file}: new post links to legacy date-prefixed slug (${legacyLinkMatch[0]})`
      );
    }

    if (isWeekly) {
      if (!cats.includes("AI Weekly") || fm.archive !== true) {
        errors.push(
          `${file}: AI Weekly post must set categories: [AI Weekly] and archive: true`
        );
      }
    } else if (cats.length === 0) {
      errors.push(`${file}: new post missing categories`);
    } else if (cats.some((c) => Array.isArray(c)) || cats.length > 1) {
      warnings.push(
        `${file}: prefer a single flat category instead of nested/multiple categories`
      );
    }

    // Language consistency check
    const zhBody = (body.match(/[\u4e00-\u9fff]/g) || []).length;
    const zhDesc = (desc.match(/[\u4e00-\u9fff]/g) || []).length;
    const isEnglishBody = zhBody < 80 && body.length > 500;
    if (isEnglishBody && !/^en\b/i.test(String(fm.lang || ""))) {
      errors.push(
        `${file}: English-body post must set 'lang: en' in front matter`
      );
    }
    if (isEnglishBody && zhDesc > 10) {
      errors.push(`${file}: English-body post has Chinese description`);
    }

    // Editorial advisories (non-blocking)
    if (/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(title)) {
      warnings.push(`${file}: avoid leading emoji in title`);
    }
    if (tags.length > 5) {
      warnings.push(`${file}: ${tags.length} tags (recommended <= 5)`);
    }
  }
}

function checkRedirects() {
  const redirPath = path.join(PUBLIC_DIR, "_redirects");
  if (!fs.existsSync(redirPath)) {
    errors.push("public/_redirects is missing");
    return new Map();
  }
  const map = new Map();
  const lines = fs.readFileSync(redirPath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 3) {
      errors.push(`public/_redirects: malformed rule '${line}'`);
      continue;
    }
    const [src, dst, code] = parts;
    if (code !== "301") {
      errors.push(`public/_redirects: expected 301 status in '${line}'`);
    }
    if (src === dst) {
      errors.push(`public/_redirects: self-redirect loop '${src}'`);
    }
    if (!resolvePublicTarget(dst)) {
      errors.push(`public/_redirects: target '${dst}' does not exist in public/`);
    }
    map.set(src, dst);
  }
  for (const [src, dst] of map.entries()) {
    if (map.has(dst)) {
      errors.push(`public/_redirects: redirect chain detected '${src}' -> '${dst}'`);
    }
  }
  return map;
}

function checkPublicOutput() {
  if (!fs.existsSync(PUBLIC_DIR)) {
    errors.push("public/ directory missing; run 'npm run build' first");
    return;
  }

  for (const required of [
    "sitemap.xml",
    "robots.txt",
    "llms.txt",
    "_headers",
    "_redirects",
    "404.html",
    "atom.xml",
    "search-index.json",
    "tags/index.html",
    "categories/index.html",
    "archives/index.html",
    "about/index.html",
  ]) {
    if (!fs.existsSync(path.join(PUBLIC_DIR, required))) {
      errors.push(`public/${required} is missing`);
    }
  }

  // Ensure leaked unrendered Nunjucks template is absent
  if (fs.existsSync(path.join(PUBLIC_DIR, "xml", "local-search.xml"))) {
    errors.push("public/xml/local-search.xml leaked unrendered template exists");
  }
  const search = fs.readFileSync(path.join(PUBLIC_DIR, "search-index.json"), "utf8");
  if (search.includes("{{ post.title }}") || search.includes("{%")) {
    errors.push("public/search-index.json contains unrendered template tags");
  }
  const index = JSON.parse(search);
  for (const row of index) {
    if (!row.title || !row.description || !row.section || !Array.isArray(row.tags) || !resolvePublicTarget(row.url)) {
      errors.push(`public/search-index.json has invalid entry: ${row.id}`);
    }
  }

  // Validate _redirects targets & no chains
  const redirectMap = checkRedirects();

  // Validate sitemap.xml
  const sitemap = fs.readFileSync(path.join(PUBLIC_DIR, "sitemap.xml"), "utf8");
  const locs = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  const lastmods = new Set(
    [...sitemap.matchAll(/<lastmod>(.*?)<\/lastmod>/g)].map((m) => m[1])
  );
  const expected = new Set(["/", "/about/", ...index.map(p => p.url)]);
  if (locs.length !== expected.size || new Set(locs).size !== expected.size ||
      locs.some(url => !expected.has(new URL(url).pathname))) {
    errors.push("Sitemap must contain exactly the post URLs, home and about");
  }
  if (locs.length === 0) {
    errors.push("public/sitemap.xml has 0 URLs");
  }
  if (locs.some((u) => u.includes("/tags/") || u.includes("/categories/"))) {
    errors.push("public/sitemap.xml contains /tags/ or /categories/ URLs");
  }
  if (lastmods.size <= 1) {
    errors.push(
      `public/sitemap.xml has only ${lastmods.size} unique <lastmod> date (check front-matter dates)`
    );
  }
  for (const loc of locs) {
    const u = new URL(loc);
    if (!resolvePublicTarget(u.pathname)) {
      errors.push(`public/sitemap.xml lists nonexistent URL '${loc}'`);
    }
  }

  const forbidden = [
    "lib.baomitu.com",
    "cdn.staticfile.org",
    "googletagmanager.com/gtag/js?id=",
    "lc-cn-n1-shared.com",
    'http-equiv="refresh"',
    'id="seo-header"',
  ];

  const profiles = [
    "https://wh1isper.top/", "https://learn.wh1isper.top/",
    "https://github.com/Wh1isper", "https://x.com/wh1isper_",
  ];
  const htmlFiles = walkHtml(PUBLIC_DIR);
  for (const htmlFile of htmlFiles) {
    const html = fs.readFileSync(htmlFile, "utf8");
    const rel = path.relative(PUBLIC_DIR, htmlFile);

    for (const pat of forbidden) {
      if (html.includes(pat)) {
        errors.push(`public/${rel}: contains forbidden pattern '${pat}'`);
      }
    }

    // Validate JSON-LD parses cleanly everywhere it appears
    for (const m of html.matchAll(
      /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    )) {
      try {
        const schema = JSON.parse(m[1]);
        const person = schema.author ?? schema.mainEntity ?? schema.publisher;
        if (person?.["@type"] === "Person" &&
            (person.sameAs?.length !== profiles.length || !profiles.every(url => person.sameAs.includes(url)))) {
          errors.push(`public/${rel}: Person.sameAs must contain only Wh1isper's personal profiles`);
        }
      } catch (e) {
        errors.push(`public/${rel}: invalid JSON-LD (${e.message})`);
      }
    }

    // Validate internal article links inside .markdown-body resolve in public/ or _redirects
    const mbIdx = html.search(/<div class="[^"]*\bmarkdown-body\b[^"]*"/);
    if (/^(?:20\d{2}|about)\//.test(rel) && mbIdx === -1) {
      errors.push(`public/${rel}: missing article body`);
    }
    if (/^(?:tags|categories|archives|page)\//.test(rel) || rel === "404.html") {
      if (!html.includes('name="robots" content="noindex, follow"')) {
        errors.push(`public/${rel}: missing noindex, follow directive`);
      }
    }
    if (html.includes("{% post_link")) errors.push(`public/${rel}: unresolved post_link`);
    if (rel !== "googlec5a2a89a2b347b1d.html" && (html.match(/<h1[\s>]/gi) || []).length !== 1) {
      errors.push(`public/${rel}: expected one h1`);
    }
    if (mbIdx !== -1) {
      const endIdx = html.indexOf("</article>", mbIdx);
      const bodyHtml = endIdx !== -1 ? html.slice(mbIdx, endIdx) : html.slice(mbIdx);
      for (const lm of bodyHtml.matchAll(/href="([^"]+)"/g)) {
        const href = lm[1];
        if (
          href.startsWith("#") ||
          href.startsWith("mailto:") ||
          href.startsWith("javascript:")
        ) {
          continue;
        }
        let targetPath = null;
        if (href.startsWith("/")) {
          targetPath = href.split("#")[0].split("?")[0];
        } else if (
          href.startsWith("https://blog.wh1isper.top/") ||
          href.startsWith("http://blog.wh1isper.top/")
        ) {
          try {
            targetPath = new URL(href).pathname;
          } catch (_) {
            errors.push(`public/${rel}: malformed blog URL '${href}'`);
          }
        }
        if (targetPath && targetPath !== "/") {
          const enc = encodeURI(decodeURI(targetPath));
          const ok =
            resolvePublicTarget(targetPath) ||
            redirectMap.has(enc) ||
            redirectMap.has(enc.replace(/\/?$/, "/"));
          if (!ok) {
            errors.push(`public/${rel}: broken internal link '${href}'`);
          }
        }
      }
    }
  }

  // Verify homepage Person @id & WebSite JSON-LD
  const home = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8");
  if (
    !home.includes('"@type":"WebSite"') ||
    !home.includes('https://blog.wh1isper.top/about/#person')
  ) {
    errors.push("public/index.html: missing WebSite or unified #person JSON-LD");
  }

  // Verify English post emits <html lang="en"> and inLanguage:"en"
  const enPost = path.join(
    PUBLIC_DIR,
    "2025/04/30/pymupdf4llm-mcp/index.html"
  );
  if (fs.existsSync(enPost)) {
    const html = fs.readFileSync(enPost, "utf8");
    if (!/<html\s+lang="en"/i.test(html)) {
      errors.push('English post pymupdf4llm-mcp missing <html lang="en">');
    }
    if (!html.includes('"inLanguage":"en"')) {
      errors.push('English post pymupdf4llm-mcp missing JSON-LD inLanguage:"en"');
    }
  }

  console.log(
    `SEO check scanned ${htmlFiles.length} HTML files, ${locs.length} sitemap URLs (${lastmods.size} unique lastmods), and ${redirectMap.size} 301 redirects.`
  );
}

checkPosts();
checkPublicOutput();

if (warnings.length > 0) {
  console.warn("\nWarnings:");
  for (const w of warnings) console.warn(`  - ${w}`);
}

if (errors.length > 0) {
  console.error("\nSEO check FAILED:");
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log("SEO check PASSED.");
