import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import yaml from 'js-yaml';
// Captured from Hexo's rendered canonical links at b9183f88, keyed by source filename.
import baseline from '../src/build/hexo-routes.json' with { type: 'json' };

const read = file => readFileSync(file, 'utf8');
const index = JSON.parse(read('public/search-index.json'));
const files = readdirSync('source/_posts').filter(file => file.endsWith('.md'));
const byFile = new Map(index.map(p => [`${p.id}.md`, p.url]));
assert.deepEqual([...byFile.keys()].sort(), files.sort(), 'Incomplete search index');
assert.equal(new Set(byFile.values()).size, index.length, 'Duplicate URLs');
const redirects = read('public/_redirects');
let links = 0;
for (const [file, url] of Object.entries(baseline)) {
  assert.equal(byFile.get(file), url, `Published URL changed: ${file}`);
  assert.ok(redirects.includes(`${url.slice(0, 12)}${encodeURI(file.slice(0, -3))}/ ${url} 301\n`), file);
}
for (const [file, url] of byFile) {
  const html = read(`public${decodeURI(url)}index.html`);
  const source = read(`source/_posts/${file}`);
  const data = yaml.load(source.match(/^\s*---\r?\n([\s\S]*?)\r?\n---\r?\n/)[1]);
  assert.ok(html.includes(`rel="canonical" href="https://blog.wh1isper.top${url}"`), file);
  assert.ok(html.includes(`<html lang="${data.lang || 'zh-CN'}"`), file);
  assert.ok(html.includes(`"inLanguage":"${data.lang || 'zh-CN'}"`), file);
  assert.equal((html.match(/<h1[\s>]/gi) || []).length, 1, file);
  for (const [, id] of source.matchAll(/{%\s*post_link\s+(\S+)/g)) {
    const target = byFile.get(`${id}.md`);
    assert.ok(target && html.includes(`href="${target}"`), `${file}: unresolved ${id}`);
    links++;
  }
}
const count = Object.keys(baseline).length;
console.log(`${count}/${count} Hexo canonical URLs unchanged; ${index.length} published posts; ${links} post_link references resolved.`);
