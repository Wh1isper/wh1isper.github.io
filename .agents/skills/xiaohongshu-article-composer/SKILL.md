---
name: xiaohongshu-article-composer
description: Compose, illustrate, design a 9:15 (3:5) custom cover for, and prepare Xiaohongshu (小红书) Long-Form Articles (`写长文`) in an authenticated browser via Harness UI browser automation and CodeAct (`run_code` / `run_program`). Use when adapting Chinese blog posts or drafts into mobile-optimized Xiaohongshu long-form notes with zero off-platform links/redirection, native `#话题` pills, and visual preview verification—especially on a remote attached device browser.
---

# Xiaohongshu Long-Form Article Composer (Browser Automation + CodeAct)

Compose mobile-optimized Xiaohongshu Long-Form Articles (`https://creator.xiaohongshu.com/publish/publish?from=tab_switch` -> `写长文`) reliably through `browser_*` tools and CodeAct (`run_code` / `run_program`) without popping OS file pickers, triggering background-tab timer stalls, clipping covers, or violating Xiaohongshu anti-redirection moderation rules.

Never click **发布** (`Publish`) without explicit user confirmation. Leave the finished work on the verified `下一步` publish screen (or auto-saved draft) for the user to inspect and publish.

---

## 1. Browser Binding, Tab Hygiene, and Background-Tab Timer Safety

1. **Select the right browser binding.** Check `<browser-context>`. Pass `browser="<binding-id>"` explicitly on every `browser_*` call when targeting a remote attached device browser.
2. **Open a dedicated tab.** Never hijack existing user tabs. Open `https://creator.xiaohongshu.com/publish/publish?from=tab_switch` in a new tab, switch to `写长文`, and click `开始写作`.
3. **Avoid `setTimeout` loops inside `browser_js` on remote browsers.** When the target Chrome tab on a remote laptop is occluded or in the background, Chromium Intensive Wake Up Throttling stalls `await new Promise(r => setTimeout(...))` past the 15s `browser_js` deadline.
   - **Rule:** Keep `browser_js` calls synchronous (or zero-wait DOM actions) and use Harness UI's native `browser_wait` (`text` or `element` condition) between UI transitions.

---

## 2. Strict Anti-Redirection & Moderation Hygiene (Mandatory)

Xiaohongshu aggressively throttles or penalizes off-platform redirection (`站外引流`), including text **and OCR on images/covers**. Before clicking `下一步` or handing off for publish, enforce zero external-traffic signals across all three surfaces:

1. **Long-form body (`.ProseMirror`):**
   - Strip all `http://` / `https://` URLs, bare domain names (`*.com`, `*.dev`, `*.top`, `*.ai`, `*.build`, `*.org`, `*.io`, `*.cn`), `GitHub: org/repo` pointers, and phrases like `原文见个人博客` / `去公众号看` / `关注推特`.
   - Convert reference lists into clean Chinese project/paper descriptions (e.g., `Agent Foundation（A13N / a13n Service） — 开源 Agent 运行时与托管服务底座`).
2. **Custom cover image (OCR-checked):**
   - Never put domains (`a13n.dev`, `blog.xxx.top`), URLs, handles with `@`, or QR codes anywhere on the cover. Use clean editorial metadata (e.g., `架构工程复盘 · 含 6 张图解`).
3. **Publish-page companion description (`下一步`):**
   - Zero URLs, zero domain names, zero off-platform pointers.
4. **Automated regex audit before handoff:**
   Run via `browser_js` on both the long-form editor and the publish description:
   ```js
   /https?:\/\/|\b[a-z0-9-]+\.(com|dev|top|ai|build|org|io|net|cn)\b|github:|博客|公众号|微信/i
   ```
   Confirm zero unwanted hits.

---

## 3. Long-Form Editor (`写长文`) Formatting and Inline Images

Xiaohongshu `写长文` uses a Tiptap / ProseMirror editor (`.ProseMirror`) with automatic mobile pagination and a live phone preview (`阅读预览`).

### Title and Body Paste Mapping
- **Long-form title (`textarea.title-input`):** Set via `HTMLTextAreaElement.prototype.value` native setter + `input`/`change`. Both title and body must be non-empty before `添加封面` unlocks.
- **HTML paste via `ClipboardEvent('paste')` (`text/html`):**

| Markdown / Intent | HTML Tag to Paste | Mobile Reader Result |
| :--- | :--- | :--- |
| Opening TL;DR summary | `<blockquote><p>...</p></blockquote>` | Scannable quote card on Page 1 |
| Chapter heading (`##`) | `<h1>...</h1>` | Native Heading 1 |
| Subsection (`###`) | `<h2>...</h2>` | Native Heading 2 (`<h3>` flattens to `<p>`) |
| Body & inline code | `<p>...</p>`, `<strong>`, `<em>`, `<code>` | Native body, emphasis, inline code pill |
| Section divider (`---`) | `<hr>` | Native horizontal rule |
| Lists | `<ul><li>...</li></ul>`, `<ol><li>...</li></ol>` | Native lists |

### Inline Images
- **Direct `fetch()` works on Xiaohongshu.** Unlike `x.com` CSP, `creator.xiaohongshu.com` allows `fetch()` to CORS-enabled image hosts (such as a published static blog). Fetch the `.webp`/`.png` blob in page JS, wrap it in `new File([blob], filename, { type: blob.type })`, put it in `new DataTransfer()`, and dispatch `new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })` onto `.ProseMirror`.
- If images exist only locally on the Host, fall back to chunked base64 via CodeAct (`<= 44,000` chars per chunk, `<= 1` WebP per `.codeact.py` under `262,144` bytes).
- **Reading background theme (`切换配色`):** Keep pure white `#FFFFFF` whenever mixing white-background vector/architecture diagrams with warm illustrations; tinted themes (cream/green/blue) expose visible rectangular boxes around white-background diagrams.
- **Inspecting rendered preview (`阅读预览`):** The phone preview renders inside `iframe.readium-navigator-iframe` (`375x625` logical px, exact `3:5` ratio). Inspect `iframe.contentDocument.querySelectorAll('img')` to confirm every inline diagram (`complete && naturalWidth > 0`) and the cover image.

---

## 4. Custom `9:15` (3:5) Cover Design and OS-Dialog-Free Upload

Built-in cover templates (`清晰明朗`, `手帐书写`, etc.) awkwardly crop horizontal diagrams. Design a bespoke portrait cover instead.

### Exact Aspect Ratio and Dual-Safe Framing
- **Mandatory crop ratio is `9:15` (`3:5`, width/height = `0.60`), NOT `3:4`!** Uploading a `3:4` cover causes Xiaohongshu's `封面裁剪` modal (`固定裁剪为 9:15`) to clip left and right margins.
- Render at exact **`900x1500` px** via headless Chrome (`--window-size=900,1500 --force-device-scale-factor=1`) and save as WebP (`quality=86`, ~110–120 KB):
  - **Top clearance (`padding-top >= 90px`):** Keeps top-right pill badges clear of the `1/N` page counter overlay in the phone reader.
  - **Central `3:4` safe zone (`y = 150..1350`):** Place the main title, hero visual, and key chapter cards inside this central band so the cover displays with **0% clipping** in the full `9:15` long-form cover AND frames cleanly in Xiaohongshu's `3:4` discovery feed card.
  - **OCR-clean footer:** Author name + content metadata only; zero domains or URLs.

### Uploading Custom Cover Without OS File Picker
1. Push base64 chunks (`<= 44,000` chars each) into `window.__b64` via a `.codeact.py` script (`run_program`, total file `< 262,144` bytes).
2. Click `添加封面` synchronously. Hook `HTMLElement.prototype.click` to intercept `this.tagName === 'INPUT' && this.type === 'file'` and store it on `window.__xhsCoverInput`.
3. Click `自定义封面` synchronously, reconstruct `new File([arr], 'cover.webp', { type: 'image/webp' })`, attach via `DataTransfer` to `window.__xhsCoverInput.files`, and dispatch `new Event('change', { bubbles: true })`.
4. Wait via `browser_wait(condition={"kind": "text", "present": True, "text": "固定裁剪为 9:15"})`. (Do not check `document.body.innerText.includes('封面裁剪')`—the modal stays mounted in DOM when hidden.)
5. Visually verify the red `9:15` crop box fits 100% of the cover, then click the red `确定` button using a real `browser_act` visual click.
6. Wait via `browser_wait(condition={"kind": "text", "present": False, "text": "固定裁剪为 9:15"})`. Note that the CDN upload and `readium-navigator-iframe` re-render complete 1–3 seconds *after* the modal closes—verify the last `<img>` in `iframe.readium-navigator-iframe` updated to `0.60` aspect ratio (e.g., `810x1350`) and take a fresh `browser_screenshot`.
7. **Always restore `HTMLElement.prototype.click`** (`delete window.__origClickXhs`, `window.__b64`, `window.__xhsCoverInput`) before handoff so normal file pickers work for the user.

---

## 5. Publish Screen (`下一步`): Title Cap, Description, and Native `#话题` Pills

After clicking `下一步`, Xiaohongshu opens the note publish form. Watch three platform-specific quirks:

1. **20-full-width-character title cap:** Xiaohongshu silently truncates long-form titles on the publish screen at **20 full-width characters** (CJK = 1.0, ASCII/space = 0.5). Always inspect `input[placeholder*="填写标题"]` and rewrite to a complete, untruncated title within 20 full-width chars using `HTMLInputElement.prototype.value` native setter + `input`/`change`.
2. **Visible description editor (`div.tiptap.ProseMirror`):** The hidden long-form editor may remain in DOM; select the **visible** instance (`el.getBoundingClientRect().width > 200`). Paste a concise, link-free Chinese summary (<= 1,000 chars total including topics).
3. **Insert real clickable `#话题` pills via `run_code`:** Do not leave plain-text `#Tag` strings. For each topic:
   - Collapse `window.getSelection()` to the end of the visible description editor.
   - Type `#<topic>` via `browser_act` (`kind: "type"`).
   - Call `browser_wait(condition={"kind": "text", "present": True, "text": "浏览"}, timeout=5)`.
   - Click `.item.is-selected` via synchronous `browser_js` to commit the real `#Topic[话题]#` pill (prioritize high-view and `活动话题` matches).

---

## 6. Final Verification Checklist Before Handoff

1. Confirm cover in `1/N` preview has zero clipping and zero OCR-sensitive domains/URLs.
2. Confirm publish title is untruncated (`<= 20` full-width chars).
3. Confirm companion description + long-form body pass the zero-link / zero-redirection regex audit.
4. Confirm all `#话题` tags rendered as native `#...[话题]#` pills.
5. Capture a final `browser_screenshot` showing both the filled publish form and the phone preview, keep `发布` unclicked unless explicitly authorized, and mention optional switches (such as `原创声明`) for the user to toggle before publishing.
