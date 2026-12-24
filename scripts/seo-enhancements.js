"use strict";

// SEO & GEO build pipeline:
// 1. Per-post HTML lang / og:locale / JSON-LD inLanguage (`lang: en` for English posts)
// 2. noindex, follow on thin taxonomy/archive/pagination/utility pages
// 3. Single visible SSR <h1> per page (homepage, /about/, posts) + safe body heading level shift
// 4. Unified Person @id (https://blog.wh1isper.top/about/#person) & clean JSON-LD
// 5. Remove leaked unrendered xml/local-search.xml template & stabilize homepage sitemap <lastmod>

const DEFAULT_IMAGE = "/img/banner.png";

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function stripTags(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizePath(rawPath) {
  let path = String(rawPath || "").replace(/index\.html$/, "");
  if (path && path[0] !== "/") {
    path = "/" + path;
  }
  if (!path || path === "/") {
    return "/";
  }
  if (!path.match(/\.[a-zA-Z0-9]+$/)) {
    return path.replace(/\/?$/, "/");
  }
  return path;
}

function encodeCanonicalPath(path) {
  try {
    return encodeURI(decodeURI(path));
  } catch (_) {
    return encodeURI(path);
  }
}

function shouldNoIndex(path) {
  return (
    path === "/404.html" ||
    path === "/links/" ||
    path.startsWith("/tags/") ||
    path.startsWith("/categories/") ||
    path.startsWith("/archives/") ||
    path.startsWith("/page/")
  );
}

function normalizeBodyHeadings(html, postTitle) {
  const marker = '<div class="markdown-body">';
  const start = html.indexOf(marker);
  if (start === -1) return html;
  const end = html.indexOf("</div>", start);
  // Find the closing of article.post-content (markdown-body contains nested divs)
  const articleEnd = html.indexOf("</article>", start);
  if (articleEnd === -1) return html;

  let bodyChunk = html.slice(start, articleEnd);
  if (!/<h1[\s>]/i.test(bodyChunk)) return html;

  const cleanTitle = stripTags(postTitle).toLowerCase();

  // If the first <h1> inside markdown-body duplicates the post title, replace it with an anchor span
  bodyChunk = bodyChunk.replace(
    /<h1([^>]*)>([\s\S]*?)<\/h1>/i,
    function (match, attrs, inner) {
      if (stripTags(inner).toLowerCase() === cleanTitle) {
        const idMatch = attrs.match(/\bid="([^"]+)"/i);
        return idMatch ? '<span id="' + idMatch[1] + '"></span>' : "";
      }
      return match;
    }
  );

  // If any <h1> remains in body, shift h5->h6, h4->h5, h3->h4, h2->h3, h1->h2 to preserve hierarchy
  if (/<h1[\s>]/i.test(bodyChunk)) {
    for (let level = 5; level >= 1; level--) {
      const next = level + 1;
      const openRe = new RegExp("<h" + level + "(?=[\\s>])", "gi");
      const closeRe = new RegExp("</h" + level + ">", "gi");
      bodyChunk = bodyChunk
        .replace(openRe, "<h" + next)
        .replace(closeRe, "</h" + next + ">");
    }
  }

  return html.slice(0, start) + bodyChunk + html.slice(articleEnd);
}

hexo.extend.filter.register("after_render:html", function (str, data) {
  const config = hexo.config;
  if (!config.url) return str;

  const baseUrl = config.url.replace(/\/$/, "");
  const personId = baseUrl + "/about/#person";
  const page = data && data.page ? data.page : {};
  const path = normalizePath(data && data.path);
  const pageUrl = baseUrl + encodeCanonicalPath(path);
  const pageLang = page.lang || config.language || "zh-CN";
  const isEnglish = /^en\b/i.test(String(pageLang));
  const ogLocale = isEnglish ? "en_US" : "zh_CN";

  // --- 1. Per-post HTML lang alignment ---
  if (isEnglish) {
    str = str.replace(/<html\s+lang="[^"]*"/i, '<html lang="en"');
  }

  // --- 2. noindex, follow on thin taxonomy/archive/pagination/404 pages ---
  if (shouldNoIndex(path) && !/<meta[^>]+name=["']robots["']/i.test(str)) {
    str = str.replace(
      "</head>",
      '  <meta name="robots" content="noindex, follow">\n</head>'
    );
  }

  // --- 3. Single visible SSR <h1> per page ---
  if (page.layout === "post" && page.title) {
    // Remove Fluid's display:none #seo-header H1
    str = str.replace(/\s*<h1 id="seo-header">[\s\S]*?<\/h1>/i, "");

    // Promote hero banner title to visible SSR <h1> using canonical page.title
    const subtitleBlock =
      page.subtitle && stripTags(page.subtitle) !== stripTags(page.title)
        ? '\n          <p class="mt-2 mb-0" style="font-size:1.05rem;opacity:0.9;">' +
          escapeHtml(page.subtitle) +
          "</p>"
        : "";
    str = str.replace(
      /<div class="h2">\s*<span id="subtitle"[^>]*>[\s\S]*?<\/span>\s*<\/div>/i,
      '<h1 class="h2" id="subtitle">' +
        escapeHtml(page.title) +
        "</h1>" +
        subtitleBlock
    );

    // Normalize body headings so no secondary <h1> remains in .markdown-body
    str = normalizeBodyHeadings(str, page.title);
  } else if (path === "/") {
    const siteTitle = escapeHtml(config.title || "Wh1isper's Blog");
    const slogan =
      config.index && config.index.slogan && config.index.slogan.text
        ? '<p class="mt-2 mb-0" style="font-size:1.1rem;opacity:0.9;">' +
          escapeHtml(config.index.slogan.text) +
          "</p>"
        : "";
    str = str.replace(
      /<div class="h2">\s*<span id="subtitle"[^>]*>[\s\S]*?<\/span>\s*<\/div>/i,
      '<h1 class="h2" id="subtitle">' + siteTitle + "</h1>" + (slogan ? "\n          " + slogan : "")
    );
  } else if (path === "/about/") {
    str = str.replace(
      /<div class="about-name">([\s\S]*?)<\/div>/i,
      '<h1 class="about-name">$1</h1>'
    );
  }

  // --- 4. og:image fallback & og:locale ---
  if (str.indexOf("og:image") === -1) {
    let ogImage = page.banner_img || page.index_img || DEFAULT_IMAGE;
    if (ogImage.indexOf("http") !== 0) {
      ogImage = baseUrl + (ogImage[0] === "/" ? "" : "/") + ogImage;
    }
    str = str.replace(
      "</head>",
      '  <meta property="og:image" content="' +
        escapeHtml(ogImage) +
        '">\n</head>'
    );
  }

  if (/<meta[^>]+property=["']og:locale["']/i.test(str)) {
    str = str.replace(
      /<meta[^>]+property=["']og:locale["'][^>]*>/i,
      '<meta property="og:locale" content="' + ogLocale + '">'
    );
  } else {
    str = str.replace(
      "</head>",
      '  <meta property="og:locale" content="' + ogLocale + '">\n</head>'
    );
  }

  // --- 5. JSON-LD structured data with unified Person @id ---
  if (str.indexOf("application/ld+json") === -1) {
    const author = page.author || config.author || "Wh1isper";
    const personEntity = {
      "@type": "Person",
      "@id": personId,
      name: author,
      url: baseUrl + "/about/",
      sameAs: ["https://github.com/Wh1isper", "https://x.com/wh1isper_"],
    };

    if (page.layout === "post" && page.title) {
      let description = page.description || page.excerpt || "";
      if (description) {
        description = stripTags(description).substring(0, 200).trim();
      }

      const datePublished = page.date ? new Date(page.date).toISOString() : "";
      const dateModified = page.updated
        ? new Date(page.updated).toISOString()
        : datePublished;

      let schemaImage = page.banner_img || page.index_img || DEFAULT_IMAGE;
      if (schemaImage.indexOf("http") !== 0) {
        schemaImage =
          baseUrl + (schemaImage[0] === "/" ? "" : "/") + schemaImage;
      }

      const jsonLd = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: page.title,
        url: pageUrl,
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": pageUrl,
        },
        inLanguage: isEnglish ? "en" : pageLang,
        datePublished: datePublished,
        dateModified: dateModified,
        author: { "@id": personId, "@type": "Person", name: author, url: baseUrl + "/about/" },
        publisher: { "@id": personId, "@type": "Person", name: author, url: baseUrl + "/about/" },
        description: description,
        image: schemaImage,
      };

      str = str.replace(
        "</head>",
        '  <script type="application/ld+json">' +
          JSON.stringify(jsonLd) +
          "</script>\n</head>"
      );
    } else if (path === "/") {
      const jsonLd = {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "WebSite",
            "@id": baseUrl + "/#website",
            name: config.title || "Wh1isper's Blog",
            url: baseUrl + "/",
            description: config.description || "",
            inLanguage: config.language || "zh-CN",
            publisher: { "@id": personId },
          },
          personEntity,
        ],
      };

      str = str.replace(
        "</head>",
        '  <script type="application/ld+json">' +
          JSON.stringify(jsonLd) +
          "</script>\n</head>"
      );
    } else if (path === "/about/") {
      const jsonLd = {
        "@context": "https://schema.org",
        "@type": "ProfilePage",
        url: pageUrl,
        mainEntity: personEntity,
      };

      str = str.replace(
        "</head>",
        '  <script type="application/ld+json">' +
          JSON.stringify(jsonLd) +
          "</script>\n</head>"
      );
    }
  }

  return str;
});

// Clean up leaked unrendered Fluid template & stabilize homepage sitemap <lastmod>
hexo.extend.filter.register("after_generate", function () {
  // 1. Remove leaked unrendered template (real search index lives at /local-search.xml)
  if (hexo.route.get("xml/local-search.xml")) {
    hexo.route.remove("xml/local-search.xml");
  }

  // 2. Replace hardcoded build-time <lastmod> on homepage in sitemap.xml with latest post date
  const smStream = hexo.route.get("sitemap.xml");
  if (!smStream) return;

  const posts = hexo.locals.get("posts").toArray();
  let latestMs = 0;
  for (const p of posts) {
    const ts = p.updated ? p.updated.valueOf() : p.date ? p.date.valueOf() : 0;
    if (ts > latestMs) latestMs = ts;
  }
  if (!latestMs) return;
  const latestDate = new Date(latestMs).toISOString().slice(0, 10);
  const baseUrl = String(hexo.config.url || "https://blog.wh1isper.top").replace(
    /\/$/,
    ""
  );

  return new Promise((resolve, reject) => {
    const chunks = [];
    smStream.on("data", (c) => chunks.push(Buffer.from(c)));
    smStream.on("error", reject);
    smStream.on("end", () => {
      let xml = Buffer.concat(chunks).toString("utf8");
      const homeUrlEsc = baseUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "/(?:index\\.html)?";
      const homeRe = new RegExp(
        "(<loc>" + homeUrlEsc + "</loc>\\s*<lastmod>)[^<]+(</lastmod>)",
        "i"
      );
      xml = xml.replace(homeRe, "$1" + latestDate + "$2");
      hexo.route.set("sitemap.xml", xml);
      resolve();
    });
  });
});
