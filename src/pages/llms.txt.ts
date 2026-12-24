import type { APIRoute } from 'astro';
import { posts, projects, type Post } from '../lib/blog';

export const GET: APIRoute = async ({ site }) => {
  const all = await posts();
  const entries = (section: Post['section'], limit: number) => all.filter(p => p.section === section).slice(0, limit)
    .map(p => `- [${p.title}](${new URL(p.url, site)}) (${p.day}): ${p.description}`).join('\n');
  return new Response(`# Wh1isper's Blog

> Engineering notes on AI agents, infrastructure, context engineering, coding tools and data observability.

## Site & Author

- [Wh1isper](${site}about/)
- [Sitemap](${site}sitemap.xml)
- [Atom](${site}atom.xml)
${Object.entries(projects).map(([name, url]) => `- [${name}](${url})`).join('\n')}
- [MCP Email Server](https://mcp-email-server.wh1isper.top/)

## Core Engineering

${entries('engineering', 25)}

## Essays

${entries('essay', 12)}

## Pulse

${entries('pulse', 12) || 'No posts yet.'}

## Recent AI Weekly

${entries('weekly', 8)}
`);
};
