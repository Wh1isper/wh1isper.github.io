# AGENTS.md

## Project Overview
- Project type: Hexo static blog site (`https://blog.wh1isper.top/`)
- Hosting: Cloudflare Workers Static Assets (`wrangler.jsonc`, worker name `wh1isper-blog`)
- Runtime: Node.js 24
- Main framework: `hexo@^6.3.0` with `hexo-theme-fluid`
- GitHub Pages (`gh-pages`, `CNAME`, `hexo-deployer-git`) is retired; do not reintroduce it.

## Repository Structure
- `source/_posts/`: Published blog posts (Markdown)
- `draft/`: Draft articles
- `source/about/`: About page content
- `source/css/`: Custom styles
- `source/img/`: Static images
- `source/_headers`: Cloudflare Workers static response headers
- `scripts/`: Hexo build plugins (`canonical.js`, `seo-enhancements.js`, `short-permalink.js`, `legacy-redirects.js`, `llms-txt.js`)
- `wrangler.jsonc`: Cloudflare Workers Static Assets configuration
- `scaffolds/`: Hexo scaffold templates
- `draw/`: Draw.io architecture/design files
- `public/`: Generated site output (build artifacts, ignored by Git)

## Common Commands
- Install dependencies:
  - `npm ci`
- Start local server:
  - `npm run server`
- Build static site:
  - `npm run build`
- Clean generated artifacts:
  - `npm run clean`
- Dry-run Workers deployment:
  - `npx wrangler@4 deploy --dry-run`

## Content and Editing Conventions
- Write posts in Markdown under `source/_posts/`.
- Blog post language is Chinese by default for this project.
- Keep file names date-prefixed (`YYYY-MM-DD-slug.md`); `scripts/short-permalink.js` strips the date prefix from the published slug and `scripts/legacy-redirects.js` automatically emits HTTP 301 rules in `public/_redirects`.
- Put reusable/custom style changes in `source/css/custom.css` when possible.
- Store diagrams in `draw/` and reference exported assets in posts when needed.
- Prefer Mermaid for diagrams in Markdown docs when practical.
- For architecture articles, prefer an evolution narrative (e.g., from Chatbot to Agent) with less marketing tone and more practical reasoning.

## SEO and Search-Intent Guidelines
- **Title and search terms (critical for engineering posts)**: Put concrete technical entities and real search terms directly in `title` (for example, `Cloud Agent 架构`, `Agent Tool Proxy`, `MCP Server`, `IMAP/SMTP`, `AI Harness`). Keep poetic or hook-style phrasing in `subtitle` if desired; `scripts/seo-enhancements.js` guarantees `<h1>` uses `title` rather than `subtitle`.
- **Meta description**: Always write a specific, 80–150 character `description` in front matter summarizing the technical problem, architecture, and takeaway. Do not rely on auto-truncated opening paragraphs.
- **URL slug**: Use short, descriptive lowercase English hyphenated slugs (or set `short_slug` in front matter when the filename is long). Avoid Chinese characters in new post slugs.
- **Tags and categories**: Keep tags sparse and reusable; do not invent one-off tags. Keep categories flat (avoid multi-level nested category chains). Taxonomy, archive, and pagination pages (`/tags/*`, `/categories/*`, `/archives/*`, `/page/*`) are intentionally excluded from `sitemap.xml` and marked `noindex, follow` so crawl budget stays focused on real posts.
- **Internal linking**: When writing a follow-up engineering post, link naturally to related earlier architecture posts with descriptive anchor text.
- **Structured data and GEO**: `scripts/seo-enhancements.js` emits `BlogPosting` JSON-LD on posts and `WebSite` + `Person` JSON-LD on the homepage; `scripts/llms-txt.js` regenerates `/llms.txt` on every build. Verify both after template or config edits.
- **Assets and performance**: Use global CDNs (`cdnjs.cloudflare.com` / `cdn.jsdelivr.net`) or local assets under `source/`; do not add mainland-only CDNs (`lib.baomitu.com`, `cdn.staticfile.org`) or dead third-party analytics endpoints.

## AI Weekly Publishing
- Publish AI Weekly as one new post per week; do not merge weekly posts into monthly files.
- Use the date-prefixed filename pattern `YYYY-MM-DD-ai-weekly-YYYY-MM-DD-to-YYYY-MM-DD.md`.
- Keep `category: [AI Weekly]` (YAML list form) so the post appears in the dedicated `/categories/AI-Weekly/` column.
- Set `archive: true` in every AI Weekly front matter. Fluid uses this field to exclude the post from the home page while retaining it elsewhere.
- AI Weekly remains available on its category page, archive pages, direct post URLs, and the main Atom feed.

## Configuration Notes
- Main Hexo config: `_config.yml`
- Theme config: `_config.fluid.yml`
- Workers config: `wrangler.jsonc`
- Keep configuration changes minimal and scoped to the requested task.

## Technical Blog Writing Style (Architecture Articles)
- Use analytical, engineering-oriented tone; avoid marketing language.
- Prefer declarative structure: definition -> boundary -> flow -> constraints -> conclusion.
- Reduce rhetorical transitions (e.g., excessive “但是/如果/只” style pivots); keep statements direct.
- Focus on system behavior and trade-offs, not persuasion.
- Keep section goals explicit; each subsection should answer one technical question.
- Prefer small, single-purpose diagrams over one overloaded diagram.
- For diagrams, pair static architecture view with runtime/request flow when needed.
- Keep terminology stable across sections (e.g., Display Layer vs Business Layer).
- Summaries should capture concrete architectural outcomes, not generic benefits.
- Keep evolution narrative practical: from current constraints to next architectural need.

## Agent Working Guidelines
- Follow existing naming and content conventions in this repository.
- Do not manually edit generated output under `public/` unless explicitly requested.
- Validate changes with `npm run build` and `npx wrangler@4 deploy --dry-run` before committing.
- Keep commits focused and task-scoped.
