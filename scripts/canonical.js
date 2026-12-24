"use strict";

// Inject <link rel="canonical"> into all pages with consistent percent-encoding
// (preserving ASCII case and avoiding double-encoding) matching sitemap.xml & og:url.
hexo.extend.filter.register("after_render:html", function (str, data) {
  const config = hexo.config;
  if (!config.url) return str;

  const baseUrl = config.url.replace(/\/$/, "");
  let path = String((data && data.path) || "").replace(/index\.html$/, "");

  if (path && path[0] !== "/") {
    path = "/" + path;
  }

  if (!path || path === "/") {
    path = "/";
  } else if (!path.match(/\.[a-zA-Z0-9]+$/)) {
    path = path.replace(/\/?$/, "/");
  }

  let normalizedPath = path;
  try {
    normalizedPath = encodeURI(decodeURI(path));
  } catch (_) {
    normalizedPath = encodeURI(path);
  }

  const canonical = baseUrl + normalizedPath;
  const tag = '<link rel="canonical" href="' + canonical + '">';

  if (str.indexOf('rel="canonical"') === -1) {
    str = str.replace("</head>", "  " + tag + "\n</head>");
  }

  return str;
});
