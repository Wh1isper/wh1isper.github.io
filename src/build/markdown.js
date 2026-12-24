import { readFileSync } from 'node:fs';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import { findAndReplace } from 'mdast-util-find-and-replace';
import { toString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';
import { postPath } from '../lib/routes.js';

export function readPost(id) {
  const source = readFileSync(`source/_posts/${id}.md`, 'utf8');
  return parseFrontmatter(source).frontmatter;
}

export function remarkArchive() {
  return (tree, file) => {
    findAndReplace(tree, [/\{%\s*post_link\s+([^\s/]+)(?:\s+(['"])(.*?)\2)?\s*%\}/g,
      (_, id, _quote, label) => {
        const data = readPost(id);
        return { type: 'link', url: encodeURI(postPath(id, data)), children: [{ type: 'text', value: label || data.title }] };
      }]);
    visit(tree, 'image', (image) => {
      image.url = image.url.replace(/^\.\.\/img\//, '/img/');
    });
    // Keep shared deep links: the old renderer preserved case and CJK
    // punctuation, separated ASCII punctuation with dashes and numbered repeats.
    const ids = new Map();
    const headings = [];
    visit(tree, 'heading', node => {
      const base = toString(node).trim()
        .replaceAll('...', '…').replace(/^"/, '“').replaceAll('"', '”').replaceAll("'", '’')
        .replace(/[\s!-/:-@[-`{-~]+/g, '-').replace(/^-|-$/g, '');
      const count = ids.get(base) ?? 0;
      ids.set(base, count + 1);
      node.data = { hProperties: { id: count ? `${base}-${count}` : base } };
      headings.push(node);
    });
    const first = headings.find(n => n.depth === 1);
    if (first && toString(first).trim() === file.data.astro.frontmatter.title) {
      first.data.hName = 'span';
      first.children = [];
    }
    if (headings.some(n => n.depth === 1 && !n.data.hName)) {
      for (const node of headings) node.depth = Math.min(6, node.depth + 1);
    }
  };
}
