import type { APIRoute } from 'astro';
import { posts } from '../lib/blog';

const xml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export const GET: APIRoute = async ({ site }) => {
  const recent = (await posts()).slice(0, 20);
  const entries = recent.map(p => {
    const url = xml(new URL(p.url, site).href);
    return `<entry xml:lang="${p.entry.data.lang}">
  <title>${xml(p.title)}</title><id>${url}</id><link href="${url}"/>
  <published>${p.date.toISOString()}</published><updated>${p.modified.toISOString()}</updated>
  <summary>${xml(p.description)}</summary>
  <content type="html" xml:base="${url}">${xml(p.entry.rendered!.html)}</content>
</entry>`;
  });
  const updated = new Date(Math.max(...recent.map(p => p.modified.getTime())));
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
<title>Wh1isper's Blog</title><id>${site}</id><link href="${site}"/><link href="${site}atom.xml" rel="self"/>
<updated>${updated.toISOString()}</updated><author><name>Wh1isper</name><uri>${site}about/</uri></author>
${entries.join('\n')}
</feed>`, { headers: { 'Content-Type': 'application/atom+xml' } });
};
