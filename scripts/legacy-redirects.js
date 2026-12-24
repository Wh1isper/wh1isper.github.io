"use strict";

// Emit genuine HTTP 301 rules in public/_redirects for Cloudflare Workers Static Assets:
// 1. All date-prefixed source slugs shortened by short-permalink.js
// 2. Exact verified off-by-one-day legacy paths historically published under UTC/CST skew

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

hexo.extend.generator.register("legacy_redirects", function legacyRedirects(locals) {
  const lines = [
    "# Legacy date-prefixed post slugs -> canonical short slugs (HTTP 301)",
  ];
  const seen = new Set();
  const posts = locals.posts ? locals.posts.toArray() : [];

  function addRule(src, dst) {
    const encodedSrc = encodeURI(src);
    const encodedDst = encodeURI(dst);
    if (encodedSrc === encodedDst || seen.has(encodedSrc)) return;
    seen.add(encodedSrc);
    lines.push(`${encodedSrc} ${encodedDst} 301`);
  }

  for (const post of posts) {
    if (!post.date || typeof post.slug !== "string") continue;
    if (!/^\d{4}-\d{2}-\d{2}-/.test(post.slug)) continue;

    const legacyPath = `/${post.date.format("YYYY")}/${post.date.format("MM")}/${post.date.format("DD")}/${post.slug}/`;
    const targetPath = "/" + String(post.path || "").replace(/^\/+/, "");
    addRule(legacyPath, targetPath);
  }

  lines.push("", "# Verified historical off-by-one-day legacy aliases (HTTP 301)");
  for (const [src, dst] of VERIFIED_LEGACY_ALIASES) {
    addRule(src, dst);
  }

  return {
    path: "_redirects",
    data: lines.join("\n") + "\n",
  };
});
