---
name: wechat-mp-article-composer
description: Compose, style, illustrate, upload a textless 2.35:1 cover for, and save WeChat Official Account (微信公众号, `mp.weixin.qq.com`) articles via Harness UI browser automation and CodeAct (`run_code` / `run_program`). Use when adapting Markdown blog posts or drafts into inline-styled WeChat articles using `__MP_Editor_JSAPI__`, WeChat CDN (`mmbiz.qpic.cn`) image uploads, numbered footnote citations, and draft verification—especially on a remote attached device browser.
---

# WeChat Official Account Article Composer (Browser Automation + CodeAct)

Compose publication-grade WeChat Official Account (`https://mp.weixin.qq.com/`) articles reliably through `browser_*` tools and CodeAct (`run_code` / `run_program`) without popping OS file pickers, losing styles to ProseMirror reconciliation, hotlinking blocked external images, or colliding cover text with WeChat's overlaid title.

Never click **发表** (`Publish`) without explicit user confirmation. Always click **保存为草稿** (`Save as Draft`), verify the saved `appmsgid` and screenshots, and hand off for the user to preview on mobile and publish.

---

## 1. Browser Binding, Direct Editor Entry, and Timer Safety

1. **Select the authenticated browser binding.** Check `<browser-context>`. Pass `browser="<binding-id>"` explicitly on every `browser_*` call when targeting a remote attached device browser. Do not open a Host Browser login handoff unless requested.
2. **Extract the active session `token` and open a fresh editor tab.** Open `https://mp.weixin.qq.com/` in a new tab; once redirected to `https://mp.weixin.qq.com/cgi-bin/home?t=home/index&lang=zh_CN&token=<TOKEN>`, grab `<TOKEN>`. Synthetic `.click()` on the home page's `文章` button can be blocked as a popup, so open the editor directly in a new tab:
   ```text
   https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit_v2&action=edit&isNew=1&type=77&createType=0&token=<TOKEN>&lang=zh_CN
   ```
3. **Dismiss feature announcements** (e.g., `我知道了`) before interacting.
4. **Avoid `setTimeout` loops inside `browser_js`.** On remote attached browsers, occluded/background tabs trigger Chromium Intensive Wake Up Throttling and stall `await new Promise(r => setTimeout(...))` past the 15s `browser_js` deadline. Keep `browser_js` calls synchronous (except fast `fetch()` calls) and use Harness UI's `browser_wait` (`text` / `element`) between UI states.

---

## 2. Two `.ProseMirror` Editors and Official `__MP_Editor_JSAPI__`

Modern `mp.weixin.qq.com` mounts **two** `.ProseMirror` instances:

- `document.querySelectorAll('.ProseMirror')[0]` is the **visible title editor** (`window.__mpTitleEditor`). Updating only `#title` updates the left sidebar card while leaving the center title editor stale. Always update **both**:
  1. Focus `.ProseMirror[0]`, `document.execCommand('selectAll')`, `document.execCommand('insertText', false, TITLE)`.
  2. Set `#title` via `HTMLTextAreaElement.prototype.value` native setter + `input`/`change`.
- `document.querySelectorAll('.ProseMirror')[1]` is the **article body editor**.
  - **Do not use `document.execCommand('insertHTML')` for body content:** ProseMirror reconciles it away and leaves `正文字数 0`.
  - **Use WeChat's official `window.__MP_Editor_JSAPI__` instead:**
    ```js
    // Read canonical HTML
    window.__MP_Editor_JSAPI__.invoke({
      apiName: 'mp_editor_get_content',
      sucCb: (r) => { /* r.content */ },
      errCb: (e) => {}
    });

    // Write complete inline-styled HTML atomically
    window.__MP_Editor_JSAPI__.invoke({
      apiName: 'mp_editor_set_content',
      apiParam: { content: fullHtml },
      sucCb: (r) => {},
      errCb: (e) => {}
    });
    ```

---

## 3. Two-Phase Image Pipeline (`mmbiz.qpic.cn`) and `nodeleaf` Caption Rule

WeChat strips external `<img src="https://...">` URLs. Every inline image must be uploaded to WeChat's own CDN (`mmbiz.qpic.cn`) with its `data-imgfileid`, `data-ratio`, `data-w`, and `data-src`.

### Phase 1: Upload Inline Images via Toolbar `本地上传`
- `mp.weixin.qq.com` allows `fetch()` to CORS-enabled image hosts (e.g., a live static blog), and its toolbar `本地上传` `<input type="file">` natively accepts `image/gif,image/jpeg,image/jpg,image/png,image/svg,image/webp` without opening an OS dialog.
- For each diagram in order inside `run_code`:
  1. `fetch(url)` -> `blob` -> `new File([blob], filename, { type: 'image/webp' })` -> attach to `document.querySelector('input[type="file"]')` via `DataTransfer` -> dispatch `change`.
  2. Poll `mp_editor_get_content` until the count of `https://mmbiz.qpic.cn` `<img>` nodes increments.
- Harvest the ordered list of `{ fileid, ratio, w, type, src }` from `mp_editor_get_content`. (Fall back to chunked base64 via CodeAct if images exist only locally on Host.)

### Phase 2: Inject Complete Styled HTML with Native `<img>` Nodes
- Embed each harvested WeChat `<img>` inside `<section style="margin: 22px 0 6px 0; text-align: center;" nodeleaf=""><img class="rich_pages wxw-img js_insertlocalimg" data-ratio="..." data-s="300,640" data-type="webp" data-w="..." type="block" data-imgfileid="..." data-upload="1" data-aistatus="1" data-src="..." src="..." style="width: 100%; border-radius: 8px; border: 1px solid #E2E8F0; display: block; margin: 0 auto;" /></section>`.
- **Critical `nodeleaf=""` pitfall:** WeChat ProseMirror treats `<section nodeleaf="">` as an atomic media block and **silently strips any `<p>` caption placed inside it**. Always place the centered figure caption (`图 1：...`) as a **sibling `<p>` immediately after `</section>`**.
- Inject the full HTML via `mp_editor_set_content` (chunk HTML into `window.__wxHtml` pieces `<= 28,000` chars inside a `.codeact.py` script so every `browser_js` expression stays well under `65,536` bytes).

---

## 4. Inline-Styled Typography and External Link Handling

WeChat strips `<style>` blocks and external classes. Apply all formatting as inline `style="..."` attributes:

- **Base container (`<section>`):** `-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`, `font-size: 15.5px`, `line-height: 1.85`, `color: #1E293B`, `letter-spacing: 0.03em`.
- **Opening TL;DR callout:** `#F8FAFC` background, `4px solid #4F46E5` left accent bar, `14px 16px` padding, `6px` radius.
- **Section headings:** `H2` with `4px solid #4F46E5` left bar (`19px` bold `#0F172A`), `H3` (`16.5px` bold `#0F172A`), inline `<code>` pills (`#F1F5F9` background, `#4338CA` monospace text).
- **External links -> numbered footnotes:** WeChat disables clickable external `<a href>` links in body copy. Render inline citations as subtle dashed-underline spans with Indigo superscript indices (`<sup>[1]</sup>`..`<sup>[N]</sup>`) and append a compact bottom **`参考来源`** card displaying copyable monospace URLs (`word-break: break-all`). Do not enable `原文链接` unless explicitly requested.

---

## 5. Textless `2.35:1` Cover Upload and Metadata

- **Use a textless `900x383` (`2.35:1`) editorial illustration cover.** WeChat overlays the white article title across the bottom third of the `2.35:1` subscription-feed banner and crops the center to `1:1` for chat/Moments share cards. Baking text into the cover collides with WeChat's overlaid title and clips awkwardly in `1:1` thumbnails.
- **Upload cover without OS dialogs via `从图片库选择`:**
  1. Push `cover.jpg` base64 chunks (`<= 40,000` chars/chunk, keeping `.codeact.py` `< 262,144` bytes) into `window.__wxCoverB64`.
  2. Click `Array.from(document.querySelectorAll('a.js_imagedialog')).slice(-1)[0]` (`从图片库选择`) and `browser_wait` for `选择图片`.
  3. Find the modal's `<input type="file">` (`.weui-desktop-dialog` / `.img_pick_panel`), attach `new File([arr], 'cover-235-clean.jpg', { type: 'image/jpeg' })` via `DataTransfer`, and dispatch `change`.
  4. Wait for the uploaded thumbnail (note: WeChat truncates long filenames with `...` in the grid, so match a short prefix like `cover-235-cl` or count growth), click `下一步`, `browser_wait` for `编辑封面`, click `确认`, and `browser_wait` for `编辑封面` to close.
  5. Clean up `delete window.__wxCoverB64`.
- **Author (`#author`) and Digest (`#js_description`, max 120 chars):** Set via native `value` setter + `input` + `change`, then dispatch `new KeyboardEvent('keyup', { bubbles: true, key: ' ' })` on `#js_description` so WeChat's `N/120` character counter updates accurately.

---

## 6. Save Draft and Final Visual Audit

1. Click **`保存为草稿`** and confirm the page URL updates with `appmsgid=<id>` and `正文字数` reflects the full article (including figure captions).
2. Verify via `browser_js`:
   - `.ProseMirror[0].innerText.trim()` matches the full title; `#author` and `#js_description` are populated.
   - All inline images inside `.ProseMirror[1]` with `naturalWidth > 0` equal the expected diagram count and all have `complete && naturalWidth >= 1000`.
3. Capture and inspect screenshots (`browser_screenshot`) of:
   - The top viewport (left sidebar cover card with zero text collision + center title + TL;DR card + first chapter).
   - An interior diagram viewport (confirm crisp diagram framing and visible sibling figure caption).
   - The bottom settings/references viewport (confirm clean footnote card, cover thumbnail, and digest counter).
4. Leave **`发表`** unclicked and hand off the saved `appmsgid` draft for the user to toggle optional settings (such as `原创声明`), preview on mobile (`预览`), and publish.
