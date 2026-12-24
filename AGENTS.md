# AGENTS.md

## Project Overview
- Project type: Hexo static technical blog (`https://blog.wh1isper.top/`)
- Hosting: Cloudflare Workers Static Assets (`wrangler.jsonc`, worker name `wh1isper-blog`)
- Runtime: Node.js 24
- Main framework: `hexo@^6.3.0` with `hexo-theme-fluid`
- GitHub Pages (`gh-pages`, `CNAME`, `hexo-deployer-git`) is retired; do not reintroduce it.

## Repository Structure
- `source/_posts/`: Published blog posts (Markdown)
- `draft/`: Draft articles
- `source/about/`: About page, author entity authority, and curated reading map
- `source/css/`: Custom styles
- `source/img/`: Static images
- `source/_headers`: Cloudflare Workers static response headers
- `scripts/`: Hexo build plugins (`canonical.js`, `seo-enhancements.js`, `short-permalink.js`, `legacy-redirects.js`, `llms-txt.js`)
- `tools/`: CLI validation scripts (`check-seo.mjs`)
- `.agents/skills/`: Repo-local AI authoring, SEO/GEO, and cross-platform syndication skills
- `wrangler.jsonc`: Cloudflare Workers Static Assets configuration
- `scaffolds/`: Hexo scaffold templates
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
- **Single visible SSR `<h1>`**: `scripts/seo-enhancements.js` renders the canonical post `title` as the sole visible `<h1>` in the hero banner (Fluid typing animation is disabled) and safely shifts any body `<h1>` headings down without flattening hierarchy. Start body sections at `##`.
- **Stable dates**: `_config.yml` sets `updated_option: "date"` so CI checkouts never overwrite `<lastmod>`, Atom `<updated>`, or JSON-LD `dateModified`. Only set explicit `updated:` in front matter on substantive content revisions.
- **Zero broken internal links & clean 301s**: All internal links use canonical short URLs (`/YYYY/MM/DD/short-slug/`); `scripts/legacy-redirects.js` emits edge HTTP 301 rules in `public/_redirects` with verified targets and no redirect chains.
- **Focused indexable surface**: `sitemap.xml` includes posts, `/`, and `/about/` only; taxonomy, archive, pagination, links, and 404 pages emit `noindex, follow`.
- **Language alignment**: Default language is `zh-CN`; English-body posts must set `lang: en`, English `title`, and English `description`.
- **Clean global assets**: Use `cdnjs.cloudflare.com` / `cdn.jsdelivr.net` or local assets; never introduce mainland-only CDNs (`lib.baomitu.com`, `cdn.staticfile.org`) or dead analytics endpoints.
- **Anti-SEO-slop**: Preserve Wh1isper's direct engineering voice. Never stuff keywords, auto-append mechanical FAQ sections, inflate WIP notes, or fabricate benchmarks/citations.

## Common Commands
- Install dependencies: `npm ci`
- Start local server: `npm run server`
- Build static site: `npm run build`
- Run SEO & GEO quality gate: `npm run check:seo`
- Clean generated artifacts: `npm run clean`
- Dry-run Workers deployment: `npx wrangler@4 deploy --dry-run`

## AI Weekly Publishing
- Publish AI Weekly as one new post per week; do not merge weekly posts into monthly files.
- Use the date-prefixed filename pattern `YYYY-MM-DD-ai-weekly-YYYY-MM-DD-to-YYYY-MM-DD.md`.
- Keep `categories: [AI Weekly]` (or `category: [AI Weekly]`) and `archive: true` in every AI Weekly front matter so Fluid excludes it from the homepage while keeping it on `/categories/AI-Weekly/`, archives, direct URLs, and Atom feed.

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
