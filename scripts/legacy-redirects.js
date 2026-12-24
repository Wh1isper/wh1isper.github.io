"use strict";

// Emit genuine HTTP 301 rules in public/_redirects for Cloudflare Workers Static Assets
// whenever a post's date-prefixed source slug was shortened by short-permalink.js.

hexo.extend.generator.register("legacy_redirects", function legacyRedirects(locals) {
  const lines = [
    "# Legacy date-prefixed post slugs -> canonical short slugs (HTTP 301)",
  ];
  const seen = new Set();
  const posts = locals.posts ? locals.posts.toArray() : [];

  for (const post of posts) {
    if (!post.date || typeof post.slug !== "string") continue;
    if (!/^\d{4}-\d{2}-\d{2}-/.test(post.slug)) continue;

    const legacyPath = `/${post.date.format("YYYY")}/${post.date.format("MM")}/${post.date.format("DD")}/${post.slug}/`;
    const targetPath = "/" + String(post.path || "").replace(/^\/+/, "");
    if (legacyPath === targetPath) continue;

    const encodedLegacy = encodeURI(legacyPath);
    const encodedTarget = encodeURI(targetPath);
    if (seen.has(encodedLegacy)) continue;
    seen.add(encodedLegacy);

    lines.push(`${encodedLegacy} ${encodedTarget} 301`);
  }

  return {
    path: "_redirects",
    data: lines.join("\n") + "\n",
  };
});
