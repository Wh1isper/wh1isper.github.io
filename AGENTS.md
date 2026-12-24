# AGENTS.md

## Project Overview
- Project type: Astro 7 static technical blog (`https://blog.wh1isper.top/`)
- Hosting: Cloudflare Workers Static Assets (`wrangler.jsonc`, worker name `wh1isper-blog`)
- Runtime: Node.js 24
- Main framework: Astro Content Layer, Tailwind CSS 4 via Vite, and the unified Markdown processor
- GitHub Pages (`gh-pages`, `CNAME`, `hexo-deployer-git`) is retired; do not reintroduce it.

## Repository Structure
- `source/_posts/`: Published blog posts (Markdown)
- `draft/`: Draft articles
- `source/about/`: About page, author entity authority, and curated reading map
- `src/styles/`, `src/components/`, `src/scripts/`: Style D theme, layout, search and reading interactions
- `source/img/`: Static images
- `source/_headers`: Cloudflare Workers static response headers
- `src/build/`: Markdown compatibility, asset serving and Cloudflare redirects
- `src/pages/`: Static pages, sitemap, Atom, llms.txt and search-index.json
- `src/content.config.ts` and `src/lib/`: Source schemas, Shanghai dates, route and section mapping
- `tools/`: CLI validation scripts (`check-seo.mjs`, `check-routes.mjs`)
- `.agents/skills/`: Repo-local AI authoring, SEO/GEO, and cross-platform syndication skills
- `wrangler.jsonc`: Cloudflare Workers Static Assets configuration
- `static/`: Astro publicDir for the adaptive favicon; keep original images under `source/img/`
- `draw/`: Draw.io architecture/design files
- `public/`: Generated site output (build artifacts, ignored by Git)

## AI Contribution System

Every AI agent authoring or revising content in this repository follows one workflow:

1. **Frame & Draft**: Identify the concrete reader question, check existing pillar owners to avoid cannibalizing overlapping topics, and draft under `source/_posts/` (or `draft/` while iterating).
2. **SEO & GEO Pass (Mandatory)**: Read and follow `.agents/skills/blog-seo-geo-editor/SKILL.md` for search-intent alignment, bilingual terminology, front-matter contract, canonical internal links, and anti-SEO-slop guardrails.
3. **Deterministic Quality Gate (Mandatory)**: Run all three checks locally before committing or opening a PR:
   ```bash
   npm run build
   npm run check:seo
   npx wrangler@4 deploy --dry-run
   ```
4. **PR & Automated Deploy**: Open a focused PR to `master` summarizing the unique engineering judgment/evidence added. GitHub Actions validates `npm run build`, `npm run check:seo`, and `wrangler@4 deploy --dry-run` on every PR; merging to `master` deploys automatically to Cloudflare Workers Static Assets (`https://blog.wh1isper.top/`).
5. **Cross-Platform Syndication (Optional, On Request)**: Repurpose published posts using:
   - X Articles: `.agents/skills/x-article-composer/SKILL.md`
   - WeChat Official Account: `.agents/skills/wechat-mp-article-composer/SKILL.md`
   - Xiaohongshu: `.agents/skills/xiaohongshu-article-composer/SKILL.md`

## Core Invariants (Enforced by `npm run check:seo`)
- **Single visible SSR `<h1>`**: `src/pages/[...path].astro` renders the canonical post `title` and `src/build/markdown.js` shifts legacy body headings down without flattening hierarchy. Start body sections at `##`.
- **Stable dates**: Use `updated ?? date` from front matter in Asia/Shanghai so CI checkouts never overwrite `<lastmod>`, Atom `<updated>`, or JSON-LD `dateModified`. Only set explicit `updated:` in front matter on substantive content revisions.
- **Zero broken internal links & clean 301s**: All internal links use canonical short URLs (`/YYYY/MM/DD/short-slug/`); `src/build/assets.js` emits edge HTTP 301 rules in `public/_redirects` with verified targets and no redirect chains.
- **Focused indexable surface**: `sitemap.xml` includes posts, `/`, and `/about/` only; taxonomy, archive, pagination, links, and 404 pages emit `noindex, follow`.
- **Language alignment**: Default language is `zh-CN`; English-body posts must set `lang: en`, English `title`, and English `description`.
- **Clean global assets**: Use `cdnjs.cloudflare.com` / `cdn.jsdelivr.net` or local assets; never introduce mainland-only CDNs (`lib.baomitu.com`, `cdn.staticfile.org`) or dead analytics endpoints.
- **Anti-SEO-slop**: Preserve Wh1isper's direct engineering voice. Never stuff keywords, auto-append mechanical FAQ sections, inflate WIP notes, or fabricate benchmarks/citations.

## Common Commands
- Install dependencies: `npm ci`
- Start local server: `npm run dev` (or `npm run server`)
- Preview the production build: `npm run preview`
- Type-check: `npm run check`
- Build static site: `npm run build`
- Run SEO & GEO quality gate: `npm run check:seo`
- Clean generated artifacts: `npm run clean`
- Dry-run Workers deployment: `npx wrangler@4 deploy --dry-run`

## Sections and publication
- Content Layer reads `source/_posts/**/*.md` directly. Never rewrite existing filenames or the original `src/build/hexo-routes.json` canonical snapshot. The URL date comes from front matter, not the filename. Preserve `short_slug` overrides.
- Set `section: engineering | essay | pulse | weekly` to select an explicit section. Defaults: `AI Engineering`, `Agent`, `技术分享` → engineering; `随笔`, `读书笔记`, `时评` → essay; `Pulse`, `热点` → pulse; `AI Weekly` or `archive: true` → weekly. Use `featured: true` to highlight a representative post.
- The default list shows the latest 25 non-weekly posts. Section filters and archives expose the full collection. Search includes all sections. Use `math: true` when writing KaTeX formulas and fenced `mermaid` blocks for diagrams.
- Keep the Person identity at `/about/#person`, link to canonical short paths, and provide explicit language, description and modification dates as appropriate. Only the 20 latest entries appear in Atom.

## AI Weekly Publishing
- Publish AI Weekly as one new post per week; do not merge weekly posts into monthly files.
- Use the date-prefixed filename pattern `YYYY-MM-DD-ai-weekly-YYYY-MM-DD-to-YYYY-MM-DD.md`.
- Keep `categories: [AI Weekly]` (or `category: [AI Weekly]`) and `archive: true` in every AI Weekly front matter so the default homepage list excludes it while keeping it on `/categories/AI-Weekly/`, archives, direct URLs, and Atom feed.

## Technical Blog Writing Style (Architecture Articles)
- Use analytical, engineering-oriented tone; avoid marketing language.
- Prefer declarative structure: definition -> boundary -> flow -> constraints -> conclusion.
- Lead with a concise, quotable architectural thesis and ground claims in concrete versions, failure modes, or reproducible trade-offs.
- Reduce rhetorical transitions (e.g., excessive “但是/如果/只” style pivots); keep statements direct.
- Keep section goals explicit; each subsection should answer one technical question.
- Prefer small, single-purpose diagrams paired with text conclusions.
- Keep terminology stable across sections (e.g., Display Layer vs Business Layer).

## Agent Working Guidelines
- Never rename published filenames or change published permalinks during SEO cleanups.
- Do not manually edit generated output under `public/` unless explicitly requested.
- Keep commits focused and task-scoped.
