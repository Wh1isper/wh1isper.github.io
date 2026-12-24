import { getCollection, type CollectionEntry } from 'astro:content';
import { day, postPath, timestamp } from './routes';

export const sections = { engineering: '工程', essay: '随笔', pulse: '热点', weekly: '周报' };
export const projects = {
  A13N: 'https://a13n.dev/', OwlSpace: 'https://owlspace.app/', FogApps: 'https://fogapps.com/',
  'learn.wh1isper.top': 'https://learn.wh1isper.top/', GitHub: 'https://github.com/Wh1isper', X: 'https://x.com/wh1isper_',
};
export const profiles = ['https://wh1isper.top/', projects['learn.wh1isper.top'], projects.GitHub, projects.X];
const featured = new Set([
  '2026-12-23-2026-review-and-2027-outlook', '2026-08-16-next-generation-agent-foundation',
  '2026-02-17-architecture-of-cloud-agent', '2025-06-17-context-engineering',
]);
const terms = (value?: string | string[] | null) => value ? [value].flat() : [];
function sectionFor(categories: string[], archive?: boolean) {
  if (archive || categories.includes('AI Weekly')) return 'weekly';
  if (categories.some(c => ['Pulse', '热点'].includes(c))) return 'pulse';
  if (categories.some(c => ['AI Engineering', 'Agent', '技术分享'].includes(c))) return 'engineering';
  return 'essay';
}

function post(entry: CollectionEntry<'posts'>) {
  const { id, data } = entry;
  const categories = terms(data.categories ?? data.category);
  const section = data.section ?? sectionFor(categories, data.archive);
  const date = timestamp(data.date);
  const path = postPath(id, data);
  return {
    entry, id, path, url: encodeURI(path), date, day: day(date), section, categories,
    tags: terms(data.tags ?? data.tag), featured: data.featured ?? featured.has(id),
    title: data.title, description: data.description, modified: data.updated ? timestamp(data.updated) : date,
  };
}
export type Post = ReturnType<typeof post>;
export function readingMinutes({ body = '', data }: Post['entry']) {
  const words = body.match(/\p{Script=Han}|[a-z0-9]+/giu)?.length ?? 0;
  return Math.max(1, Math.ceil(words / (data.lang === 'en' ? 220 : 380)));
}
export async function posts() {
  return (await getCollection('posts')).map(post).sort((a, b) => b.date.getTime() - a.date.getTime() || a.id.localeCompare(b.id));
}
export async function about() {
  const [page] = await getCollection('about');
  return page;
}
export async function taxonomy(field: 'tags' | 'categories') {
  const groups = new Map<string, Post[]>();
  for (const p of await posts()) for (const term of p[field]) {
    if (!groups.has(term)) groups.set(term, []);
    groups.get(term)!.push(p);
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length);
}
