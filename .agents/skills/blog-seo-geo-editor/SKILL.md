---
name: blog-seo-geo-editor
description: Author, review, and optimize blog posts in Wh1isper/wh1isper.github.io for Google Search (SEO) and AI citation engines (GEO). Use when drafting a new engineering post, refining titles or descriptions, auditing front matter, adding internal cross-links, or running pre-publish SEO validation.
---

# Blog SEO & GEO Editor

Use this workflow whenever creating a new post or optimizing existing posts in `Wh1isper/wh1isper.github.io` (`https://blog.wh1isper.top/`).

## 1. Start from the Reader's Question and Intent Owner

Before drafting or rewriting a title, decide:
1. **What concrete engineering question does this post answer?**
2. **Does an existing post already own this search intent?** If yes, extend or cross-link the existing owner instead of splitting the same intent across competing titles.
3. **Which discovery track does this post belong to?**

| Track | Primary Category | Primary Channel | Title Strategy |
| --- | --- | --- | --- |
| **Engineering & Architecture** | `AI Engineering`, `Agent`, or `技术分享` | Google Search + AI Citations (GEO) + GitHub/X | Put concrete technical entities and real search terms directly in `title`. Keep narrative or hook phrasing in `subtitle`. |
| **Essays & Reflections** | `随笔` | X / WeChat / Atom Feed / Direct Shares | Natural human title; still write a clear `description` and clean ASCII English slug. |
| **Pulse** | `Pulse` or `热点` | Short commentary | Use a specific headline and a clear description of the event and judgment. |
| **AI Weekly** | `AI Weekly` (`archive: true`) | Atom Feed + Category Column | Keep `AI 行业周报 · YYYY 年 M 月第 N 周（MM/DD - MM/DD）` and summarize the week's engineering themes in `description`. |

## 2. Reference Keyword Taxonomy (Baseline: 2026-12-24)

Observed via Google Search Console and DataForSEO (US + HK). Note: DataForSEO `competition` reflects ads competition, not organic SEO difficulty; treat volumes as relative demand indicators rather than ranking promises.

| Topic Pillar | Chinese / Bilingual Terms | English Terms | Canonical Pillar Owners |
| --- | --- | --- | --- |
| **Cloud Agent & Runtime** | `云上 Agent 架构设计`、`Cloud Agent`、`云上 Agent 实现`、`Agent 架构设计` | `cloud agent`, `ai agent architecture` | `/2026/02/17/architecture-of-cloud-agent/` (architecture trade-offs), `/2026/02/18/cloud-agent-implementation-details/` (SSE + Sandbox + recovery) |
| **Context & Memory** | `上下文工程`、`Context Engineering`、`Agent 记忆` | `context engineering` | `/2025/06/17/context-engineering/`, `/2025/09/02/context-is-memory/` |
| **Coding Agent & AI Engineering** | `Coding Agent`、`AI 编程`、`AI 工程化` | `coding agent` | `/2025/10/17/design-agentic-coding-agent/`, `/2026/03/13/ai-coding-is-a-framework/`, `/2026/02/02/AI-Assisted-Development-Consistency/` |
| **Agent Sandbox & Infrastructure** | `Agent 沙箱`、`AI 基础设施`、`Agent Harness` | `agentic infrastructure`, `agent sandbox` | `/2026/01/20/environment-as-dependency-inversion/` (SDK DI), `/2026/06/20/environment-as-agentic-infrastructure/` (standalone workspace infra), `/2026/08/16/next-generation-agent-foundation/` |
| **Tooling & MCP** | `MCP Server`、`MCP 协议`、`Agent 工具调用`、`Tool Search` | `mcp server` | `/2026/03/06/tool-search-for-agents/` (discovery & lazy loading), `/2026/03/12/tool-proxy-for-agents/` (fixed tool list + Prompt Cache), `/2025/04/30/pymupdf4llm-mcp/` |
| **Multi-Agent & Proactive** | `多 Agent 协作`、`Proactive Agent` | `proactive agent`, `multi agent collaboration` | `/2026/08/17/agent-federation/`, `/2026/05/20/proactive-agent-attention/` |

## 3. Front-Matter Contract

```yaml
---
title: "Concrete Technical Entity + Core Architectural Topic"
subtitle: "Optional concise framing or takeaway"
description: "80-150 chars summarizing the problem, architecture, and engineering takeaway in the same language as the body."
date: 2026-12-24 12:00:00
# Only set `updated:` when making substantive content revisions (the default is the publication date).
categories:
  - AI Engineering
tags:
  - AI Agent
  - Context Engineering
# Set `lang: en` for English-body posts (updates <html lang="en">, og:locale, and JSON-LD inLanguage).
# Set `short_slug: concise-english-slug` if the filename slug is overly long.
---
```

Hard rules (enforced by `npm run check:seo`):
1. **Valid YAML and unique route**: No tabs before comments, no broken front matter.
2. **Language alignment**: Chinese-body posts use Chinese (or bilingual `中文 + 英文标准术语`) titles and Chinese `description`; English-body posts MUST set `lang: en`, English `title`, and English `description`. Do not add `hreflang` between unrelated single-language posts.
3. **Never change published filenames or permalinks** when optimizing existing posts—preserve URLs and rankings.
4. **Never overwrite titles of already-performing posts** without first inspecting GSC query × page cohorts.
5. **ASCII hyphenated slugs only** for new posts (`YYYY-MM-DD-lowercase-english-slug.md`).
6. **Canonical internal links**: Always link to `/YYYY/MM/DD/short-slug/`, never retired `wh1isper.github.io` URLs or legacy date-prefixed slugs. Every internal link is verified against `public/` and `_redirects`.
7. **Target description length**: 80–150 characters (warning if outside range), matching the body language.

## 4. Writing for GEO & Anti-SEO-Slop Guardrails

- **Lead with a direct, quotable engineering thesis** (problem -> system boundary -> trade-off).
- **Use `##` as the top body heading** (`src/pages/[...path].astro` renders the canonical post `title` as the single visible SSR `<h1>`).
- **Include verifiable engineering evidence**: concrete versions, schemas, request/state flows, cache hit/miss or failure cases, and text conclusions next to diagrams. Never present estimates as measurements.
- **Cross-link 1–3 related pillar posts** with descriptive anchor text pointing to the exact sub-problem each post owns.
- **Preserve the author's crisp voice**: Do NOT stuff keywords, auto-append mechanical FAQ sections, inflate WIP notes into "complete tutorials", claim unsubstantiated superlatives ("Best"), or fabricate benchmarks.
- **PR handoff discipline**: In every content/SEO PR description, state the unique new engineering judgment or verified evidence added, and report validation output honestly.

## 5. Mandatory Pre-Publish Validation

```bash
npm run build
npm run check:seo
npx wrangler@4 deploy --dry-run
```

Confirm zero errors from `npm run check:seo` (validates YAML, zero broken internal links, `_redirects` integrity, stable `sitemap.xml` `<lastmod>`, single visible `<h1>`, valid JSON-LD, no leaked templates, and no mainland-only CDNs).
