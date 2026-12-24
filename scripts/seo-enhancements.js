"use strict";

// SEO enhancements:
// 1. noindex, follow on thin taxonomy/archive/pagination/utility pages
// 2. Semantic <h1> alignment on posts and homepage
// 3. og:image fallback & og:locale
// 4. Structured JSON-LD (BlogPosting on posts, WebSite + Person on homepage)

const DEFAULT_IMAGE = "/img/banner.png";

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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

hexo.extend.filter.register("after_render:html", function (str, data) {
  const config = hexo.config;
  if (!config.url) return str;

  const baseUrl = config.url.replace(/\/$/, "");
  const page = data && data.page ? data.page : {};
  const path = normalizePath(data && data.path);
  const pageUrl = baseUrl + path;

  // --- 1. noindex, follow on thin taxonomy/archive/pagination/404 pages ---
  if (shouldNoIndex(path) && !/<meta[^>]+name=["']robots["']/i.test(str)) {
    str = str.replace(
      "</head>",
      '  <meta name="robots" content="noindex, follow">\n</head>'
    );
  }

  // --- 2. Semantic <h1> alignment ---
  if (page.layout === "post" && page.title) {
    str = str.replace(
      /<h1 id="seo-header">[\s\S]*?<\/h1>/,
      '<h1 id="seo-header">' + escapeHtml(page.title) + "</h1>"
    );
  } else if (path === "/" && !/<h1[\s>]/i.test(str)) {
    const siteTitle = escapeHtml(config.title || "Wh1isper's Blog");
    str = str.replace(
      "<main>",
      '<main>\n  <h1 class="sr-only">' + siteTitle + "</h1>"
    );
  }

  // --- 3. og:image fallback & og:locale ---
  if (str.indexOf("og:image") === -1) {
    let ogImage = page.banner_img || page.index_img || DEFAULT_IMAGE;
    if (ogImage.indexOf("http") !== 0) {
      ogImage = baseUrl + (ogImage[0] === "/" ? "" : "/") + ogImage;
    }
    str = str.replace(
      "</head>",
      '  <meta property="og:image" content="' + escapeHtml(ogImage) + '">\n</head>'
    );
  }

  if (str.indexOf("og:locale") === -1) {
    str = str.replace(
      "</head>",
      '  <meta property="og:locale" content="zh_CN">\n</head>'
    );
  }

  // --- 4. JSON-LD structured data ---
  if (str.indexOf("application/ld+json") === -1) {
    if (page.layout === "post" && page.title) {
      let description = page.description || page.excerpt || "";
      if (description) {
        description = String(description)
          .replace(/<[^>]*>/g, "")
          .replace(/\s+/g, " ")
          .substring(0, 200)
          .trim();
      }

      const datePublished = page.date ? new Date(page.date).toISOString() : "";
      const dateModified = page.updated
        ? new Date(page.updated).toISOString()
        : datePublished;
      const author = page.author || config.author || "Wh1isper";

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
        inLanguage: config.language || "zh-CN",
        datePublished: datePublished,
        dateModified: dateModified,
        author: {
          "@type": "Person",
          name: author,
          url: baseUrl + "/about/",
        },
        publisher: {
          "@type": "Person",
          name: author,
          url: baseUrl + "/about/",
        },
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
      const author = config.author || "Wh1isper";
      const jsonLd = {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "WebSite",
            name: config.title || "Wh1isper's Blog",
            url: baseUrl + "/",
            description: config.description || "",
            inLanguage: config.language || "zh-CN",
          },
          {
            "@type": "Person",
            name: author,
            url: baseUrl + "/about/",
            sameAs: [
              "https://github.com/Wh1isper",
              "https://x.com/wh1isper_",
            ],
          },
        ],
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
