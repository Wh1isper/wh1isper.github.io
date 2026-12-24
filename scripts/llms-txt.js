"use strict";

// Auto-generate /llms.txt for AI crawlers and GEO discoverability.

function cleanText(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getCategoryNames(post) {
  const categories = post.categories ? post.categories.toArray() : [];
  return categories.map((c) => (c && c.name ? String(c.name) : "")).filter(Boolean);
}

function isAiWeekly(post) {
  return getCategoryNames(post).includes("AI Weekly");
}

function isCoreEngineering(post) {
  const names = getCategoryNames(post);
  return names.some((n) =>
    ["AI Engineering", "Agent", "技术分享"].includes(n)
  );
}

function formatEntry(post, baseUrl, includeDesc) {
  const url = `${baseUrl}/${String(post.path || "").replace(/^\/+/, "")}`;
  const date = post.date ? post.date.format("YYYY-MM-DD") : "";
  const title = cleanText(post.title);
  if (!includeDesc) {
    return `- [${title}](${url}) (${date})`;
  }
  const desc = cleanText(post.description).slice(0, 160);
  const suffix = desc ? `: ${desc}` : "";
  return `- [${title}](${url}) (${date})${suffix}`;
}

hexo.extend.generator.register("llms_txt", function generateLlmsTxt(locals) {
  const config = hexo.config;
  const baseUrl = String(config.url || "https://blog.wh1isper.top").replace(
    /\/$/,
    ""
  );
  const posts = (locals.posts ? locals.posts.toArray() : [])
    .slice()
    .sort(
      (a, b) =>
        (b.date ? b.date.valueOf() : 0) - (a.date ? a.date.valueOf() : 0)
    );

  const engineeringPosts = posts
    .filter((p) => !isAiWeekly(p) && isCoreEngineering(p))
    .slice(0, 25);
  const essayPosts = posts
    .filter((p) => !isAiWeekly(p) && !isCoreEngineering(p))
    .slice(0, 12);
  const recentWeekly = posts.filter((p) => isAiWeekly(p)).slice(0, 8);

  const lines = [
    `# ${config.title || "Wh1isper's Blog"}`,
    "",
    `> ${cleanText(config.description)}`,
    "",
    "## Site & Author",
    "",
    `- Home: ${baseUrl}/`,
    `- About: ${baseUrl}/about/`,
    `- Sitemap: ${baseUrl}/sitemap.xml`,
    `- Atom Feed: ${baseUrl}/atom.xml`,
    "- Author: Wh1isper (https://github.com/Wh1isper, https://x.com/wh1isper_)",
    "- Core Topics: AI Agent Architecture, Cloud Agent, Context Engineering, Coding Agent, MCP Server, Agent Sandbox / Environment, Multi-Agent Collaboration, Data Observability",
    "",
    "## Core AI Agent & Engineering Architecture",
    "",
    ...engineeringPosts.map((p) => formatEntry(p, baseUrl, true)),
  ];

  if (essayPosts.length > 0) {
    lines.push(
      "",
      "## Essays & Technical Reflections",
      "",
      ...essayPosts.map((p) => formatEntry(p, baseUrl, true))
    );
  }

  if (recentWeekly.length > 0) {
    lines.push(
      "",
      "## Recent AI Weekly Issues",
      "",
      ...recentWeekly.map((p) => formatEntry(p, baseUrl, false))
    );
  }

  return {
    path: "llms.txt",
    data: lines.join("\n") + "\n",
  };
});
