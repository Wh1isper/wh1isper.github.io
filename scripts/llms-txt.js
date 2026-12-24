"use strict";

// Auto-generate /llms.txt for AI crawlers and GEO discoverability.

function cleanText(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isAiWeekly(post) {
  const categories = post.categories ? post.categories.toArray() : [];
  return categories.some((c) => c && c.name === "AI Weekly");
}

hexo.extend.generator.register("llms_txt", function generateLlmsTxt(locals) {
  const config = hexo.config;
  const baseUrl = String(config.url || "https://blog.wh1isper.top").replace(
    /\/$/,
    ""
  );
  const posts = (locals.posts ? locals.posts.toArray() : [])
    .slice()
    .sort((a, b) => (b.date ? b.date.valueOf() : 0) - (a.date ? a.date.valueOf() : 0));

  const corePosts = posts.filter((p) => !isAiWeekly(p)).slice(0, 30);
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
    "- Author: Wh1isper (https://github.com/Wh1isper)",
    "",
    "## Featured Engineering & Technical Articles",
    "",
  ];

  for (const post of corePosts) {
    const url = `${baseUrl}/${String(post.path || "").replace(/^\/+/, "")}`;
    const date = post.date ? post.date.format("YYYY-MM-DD") : "";
    const desc = cleanText(post.description).slice(0, 140);
    const suffix = desc ? `: ${desc}` : "";
    lines.push(`- [${cleanText(post.title)}](${url}) (${date})${suffix}`);
  }

  if (recentWeekly.length > 0) {
    lines.push("", "## Recent AI Weekly Issues", "");
    for (const post of recentWeekly) {
      const url = `${baseUrl}/${String(post.path || "").replace(/^\/+/, "")}`;
      const date = post.date ? post.date.format("YYYY-MM-DD") : "";
      lines.push(`- [${cleanText(post.title)}](${url}) (${date})`);
    }
  }

  return {
    path: "llms.txt",
    data: lines.join("\n") + "\n",
  };
});
