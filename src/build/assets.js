import { cp, readdir, writeFile } from 'node:fs/promises';
import sirv from 'sirv';
import { readPost } from './markdown.js';
import { postPath } from '../lib/routes.js';
import legacy from './hexo-routes.json' with { type: 'json' };

const VERIFIED_LEGACY_ALIASES = [
  ["/2023/10/22/2023-10-23-人若无名专心练剑/", "/2023/10/23/人若无名专心练剑/"],
  ["/2023/10/29/2023-10-30-可观测性行业发展与机遇/", "/2023/10/30/可观测性行业发展与机遇/"],
  ["/2023/10/30/2023-10-31-定义数据使用可观测性/", "/2023/10/31/定义数据使用可观测性/"],
  ["/2024/01/09/2024-01-10-AIGC与数字经济/", "/2024/01/10/AIGC与数字经济/"],
  ["/2024/11/06/2024-11-07-AIGC-for-what/", "/2024/11/07/AIGC-for-what/"],
  ["/2024/12/14/2024-12-15-human-in-loop/", "/2024/12/15/human-in-loop/"],
  ["/2024/12/22/2024-12-23-llm-as-os/", "/2024/12/23/llm-as-os/"],
  ["/2025/02/16/2025-02-17-走的越快越进入空谷/", "/2025/02/17/走的越快越进入空谷/"],
  ["/2025/04/07/2025-04-08-agent-design-note/", "/2025/04/08/agent-design-note/"],
  ["/2025/06/07/2025-06-08-agi-product-design/", "/2025/06/08/agi-product-design/"],
  ["/2025/06/16/2025-06-17-context-engineering/", "/2025/06/17/context-engineering/"],
  ["/2025/07/04/2025-07-05-ergonomics-to-agent/", "/2025/07/05/ergonomics-to-agent/"],
];

async function redirects() {
  const lines = ['# Legacy date-prefixed post slugs -> canonical short slugs (HTTP 301)'];
  const files = await readdir('source/_posts');
  // Keep the original rule order so the migration is byte-comparable. Always
  // derive the destination from the current post, never from the snapshot.
  for (const name of new Set([...Object.keys(legacy), ...files.sort()])) {
    if (!/^\d{4}-\d{2}-\d{2}-.+\.md$/.test(name)) continue;
    const id = name.slice(0, -3);
    const path = postPath(id, readPost(id));
    const old = path.slice(0, 12) + id + '/';
    if (old !== path) lines.push(`${encodeURI(old)} ${encodeURI(path)} 301`);
  }
  lines.push('', '# Verified historical off-by-one-day legacy aliases (HTTP 301)');
  for (const [src, dst] of VERIFIED_LEGACY_ALIASES) lines.push(`${encodeURI(src)} ${encodeURI(dst)} 301`);
  return lines.join('\n') + '\n';
}

const assets = ['img', '_headers', 'robots.txt', 'googlec5a2a89a2b347b1d.html'];
export default {
  name: 'blog-assets',
  hooks: {
    'astro:server:setup'({ server }) {
      const serve = sirv('source', { dev: true });
      server.middlewares.use((req, res, next) => {
        const path = new URL(req.url, 'http://localhost').pathname;
        if (path.startsWith('/img/') || assets.includes(path.slice(1))) return serve(req, res, next);
        next();
      });
    },
    async 'astro:build:done'({ dir }) {
      for (const name of assets) await cp(`source/${name}`, new URL(name, dir), { recursive: true });
      await writeFile(new URL('_redirects', dir), await redirects());
    },
  },
};
