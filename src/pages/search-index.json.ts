import { posts, sections } from '../lib/blog';

export async function GET() {
  return Response.json((await posts()).map(({ id, url, title, description, tags, section, day, entry }) => ({
    id, url, title, description, tags, section, label: sections[section], day,
    text: entry.rendered!.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
  })));
}
