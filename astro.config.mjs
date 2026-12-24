import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';
import remarkCjkFriendly from 'remark-cjk-friendly';
import remarkBreaks from 'remark-breaks';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import assets from './src/build/assets.js';
import { remarkArchive } from './src/build/markdown.js';

export default defineConfig({
  site: 'https://blog.wh1isper.top',
  publicDir: './static',
  outDir: './public',
  integrations: [assets],
  vite: { plugins: [tailwindcss()] },
  markdown: {
    processor: unified({
      smartypants: false,
      remarkPlugins: [remarkCjkFriendly, remarkMath, remarkArchive, remarkBreaks],
      rehypePlugins: [[rehypeKatex, { strict: 'ignore' }]],
    }),
    syntaxHighlight: { type: 'shiki', excludeLangs: ['mermaid', 'math'] },
    shikiConfig: { themes: { light: 'github-light', dark: 'github-dark' } },
  },
});
