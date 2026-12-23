---
name: x-article-composer
description: Compose, format, illustrate, and visually verify long-form (including bilingual) X Articles in an authenticated browser via Harness UI browser automation and CodeAct (`run_program`). Use when turning blog posts or drafts into formatted X Articles with 5:2 cover banners, rich headings/lists/links/dividers, and inline images—especially on a remote attached device browser.
---

# X Article Composer (Browser Automation + CodeAct)

Compose publication-grade X Articles (`https://x.com/compose/articles`) reliably through `browser_*` tools and `run_program` without popping OS file pickers, overflowing tool payload limits, or triggering Draft.js formatting corruption.

Never click **Publish** without explicit user confirmation. Always leave the finished work as a verified Draft (and inspect Preview screenshots before handoff).

---

## 1. Browser Binding, Tab Hygiene, and Hydration

1. **Select the right browser binding.** Check `<browser-context>`. Pass `browser="<binding-id>"` explicitly on every `browser_*` call when targeting a remote attached browser (e.g., a personal laptop).
2. **Never hijack existing user tabs.** Open a fresh tab with `browser_tabs(action="new", browser=..., url="https://x.com/compose/articles")`.
3. **Observe afresh after transitions.** Always call `browser_observe` after switching tabs, navigating, reloading, or recovering from a canceled/failed browser call.
4. **Hydrate cleanly via `Write`.** Navigating directly to or reloading `/compose/articles/edit/<id>` can occasionally leave empty SPA regions. Creating/opening a draft from `https://x.com/compose/articles` via the `Write` button reliably mounts `textarea[placeholder="Add a title"]` and `[contenteditable="true"]`.

---

## 2. Title and 5:2 Cover Image

- **Title limit (`maxLength = 100`).** Verify title length is <= 100 characters (critical for bilingual titles). Set React-controlled `<textarea>` values via the native setter:
  ```js
  const el = document.querySelector('textarea[placeholder="Add a title"]');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
  setter.call(el, TITLE);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  ```
- **Cover image aspect ratio (5:2).** X Articles recommends a `5:2` cover banner and accepts `image/jpeg`, `image/png`, and `image/webp`. Pre-crop the cover image to exact `5:2` (e.g., `1344x538`, centered vertically) before uploading.
- **Upload cover without OS dialogs.** Construct a `File` in page JS, attach it to `input[data-testid="fileInput"]` via `DataTransfer`, and dispatch `change`. Poll up to ~5s for the crop modal's `Apply` button (`button` with text `"Apply"` or `data-testid="applyMediaButton"`) and click it.

---

## 3. Markdown -> X Articles HTML Mapping (Draft.js Rules)

X Articles uses a Draft.js rich-text editor (`[contenteditable="true"]`, `data-testid="composer"`). Pasting `text/html` via `ClipboardEvent('paste')` is far faster and cleaner than simulating keystrokes, provided you follow its exact tag mapping:

| Markdown / Intent | HTML Tag to Paste | Resulting X Article Block |
| :--- | :--- | :--- |
| Top callout / bilingual jump cue | `<blockquote>...</blockquote>` | Native Quote (`longform-blockquote`) |
| Major section (`##` / `#`) | `<h1>...</h1>` | Native **Heading** (`longform-header-one`) |
| Subsection (`###`) | `<h2>...</h2>` | Native **Subheading** (`longform-header-two`) |
| Body paragraph | `<p>...</p>` | Native Body (`longform-unstyled`) |
| Ordered / bulleted lists | `<ol><li>...</li></ol>`, `<ul><li>...</li></ul>` | Native lists |
| Emphasis & hyperlinks | `<strong>`, `<em>`, `<a href="...">` | Native bold, italic, clickable links |
| Horizontal rule (`---`) | **Do not paste `<hr>`** (Draft.js strips it) | Use `Insert` (`Add Media`) -> `Divider` |

### Parser Pitfalls to Avoid
- **`<h3>` degrades to plain body text.** Map Markdown `##` -> `<h1>` and `###` -> `<h2>`.
- **Bold/italic spanning links.** Replace `[label](url)` with temporary sentinel tokens first, escape remaining text, run `**...**` and `*...*` regexes *across* sentinel tokens, then restore link tags. Assert `"**" not in plain_text` and no leading/trailing `*` before running browser automation.
- **Cross-links.** Convert site-local tags (e.g., Hexo `{% post_link ... %}`) to full `https://` URLs.
- **Bilingual layout pattern.** Place a concise Chinese scroll cue in a top `<blockquote>` (e.g., `中文版在下方，可直接往下翻阅读。（English version first; Chinese version below.）`), followed by the English article, a native Divider, and the Chinese article.

---

## 4. Cursor Safety Around Dividers, Lists, and Images

Draft.js can swallow the first pasted heading or overwrite an adjacent list if a paste or Divider occurs while selection sits inside a `LI`, `SECTION` (image/divider), or non-empty block.

Always run an `ensure_empty_line_at_end()` guard before **every** `paste_html`, `insert_divider`, or `paste_inline_image`:

1. Focus `[contenteditable="true"]` and inspect the last `[data-block="true"]`.
2. Collapse `window.getSelection()` to the end of that last block.
3. If the last block is NOT an empty `DIV.longform-unstyled`, press `Enter` via `browser_act`.
4. **If `last.tagName === "LI"`, press `Enter` a second time** so Draft.js exits the list into a fresh unstyled `DIV`.
5. Only then paste HTML, click `Insert -> Divider`, or paste an inline image.

---

## 5. Inline Image Uploads on Remote Browsers via CodeAct

`browser_files` only accepts paths on the browser's own host and cannot transfer local Host files to a remote attached laptop. In addition, `x.com`'s strict `connect-src` CSP blocks `fetch()` to external image URLs (`TypeError: Failed to fetch`) even when the remote host sends `Access-Control-Allow-Origin: *`. Use synthetic clipboard paste from chunked base64 inside CodeAct instead:

1. **Paste `File` directly into Draft.js.** Reconstruct a `Uint8Array` from base64 inside `browser_js`, wrap it in `new File([arr], filename, { type: "image/webp" })`, add it to `new DataTransfer()`, and dispatch `new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })` on `[contenteditable="true"]`. X Articles intercepts the paste and uploads the media inline without any OS file picker.
2. **Wait for upload completion.** Record `beforeImgs = ed.querySelectorAll("img").length` before pasting. Poll every 500 ms (up to ~25 s) until `ed.querySelectorAll("img").length > beforeImgs` **and** `!document.body.innerText.includes("Uploading media...")`.
3. **Batch via `run_program` (`.codeact.py`) to keep base64 out of LLM context.**
   - Generate `.codeact.py` scripts on disk (e.g., inside `thread-files`) using Python.
   - Respect hard size limits:
     - Keep each `.codeact.py` under `262,144` bytes (`max_source_bytes`): put **at most 1 WebP image (~80–130 KB)** plus its adjacent HTML/divider steps per `.codeact.py` file.
     - Keep each `browser_js` `expression` under `65,536` bytes: split base64 into `<= 45,000`-character chunks pushed into `window.__b64`, then join inside the upload expression.
   - Convert images to crisp `image/webp` (`quality=90–92`) so files stay small (~80–130 KB) and upload fast.

---

## 6. Editing Existing Drafts and Resuming After Disconnects

- **Clear body while keeping Cover & Title.** Select all inside `[contenteditable="true"]` via `Range.selectNodeContents(ed)` and press `Backspace` in a loop until `blocks.length === 1 && blocks[0].tagName === 'DIV' && inlineImgs === 0 && txtLen === 0`. Verify the cover image (`!ed.contains(im) && im.naturalWidth > 200`) remains intact.
- **Recover from remote browser disconnects.** If a Run's device browser binding expires mid-article (`This Run's Device browser binding is no longer valid`), wait for a fresh Run after reconnect, re-select the draft tab, `browser_observe`, and inspect `{ blocks: blocks.length, inlineImgs: ed.querySelectorAll('img').length, last3 }` via `browser_js`. Resume strictly from the first un-applied step so no image or section is duplicated.

---

## 7. Mandatory Audit and Visual Preview Verification

Before handing the draft to the user:

1. **Run a full DOM audit via `browser_js`:**
   - Confirm exact title value and cover image (`naturalWidth > 200`).
   - Confirm exact count of inline `<img>` nodes and `imgs.every(im => im.complete && im.naturalWidth > 0)`.
   - List every `H1`, `H2`, `BLOCKQUOTE`, `SECTION` (image/divider), and check that **every expected section heading and References block is present**.
   - Assert zero blocks contain stray Markdown syntax (`**`, leading/trailing `*`, raw `{%`).
   - Confirm total `<a href>` link count matches the source document.
2. **Inspect Preview visually.** Click the editor's `Preview` link (`/compose/articles/edit/<id>/preview`) and capture screenshots (`browser_screenshot`) across key scroll positions (cover + top quote, diagram transitions, bilingual divider, closing thoughts + references) to confirm visual polish.
3. **Clean up spare empty drafts** if any `(Needs title)` drafts were created during setup, and leave the final draft open for the user to review and publish.
