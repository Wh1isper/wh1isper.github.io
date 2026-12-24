import type { APIRoute } from 'astro';
import { about, posts } from '../lib/blog';
import { day, timestamp } from '../lib/routes';

export const GET: APIRoute = async ({ site }) => {
  const all = await posts();
  const { data } = await about();
  const item = (url: string, date: Date) => `<url><loc>${new URL(url, site).href}</loc><lastmod>${day(date)}</lastmod></url>`;
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${item('/', all[0].date)}
${item('/about/', timestamp(data.updated ?? data.date))}
${all.map(p => item(p.url, p.modified)).join('\n')}
</urlset>`, { headers: { 'Content-Type': 'application/xml' } });
};
