const root = document.documentElement;
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const key = 'wh1isper-theme';

function applyTheme(theme) {
  root.dataset.theme = theme;
  // An explicit choice overrides both OS color schemes, including on the 404 page.
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.content = theme === 'dark' ? '#12151c' : '#f6f3eb';
  }
}

// Apply the saved choice before the stylesheet loads. Otherwise follow the OS.
try {
  const saved = localStorage.getItem(key);
  if (saved === 'dark' || saved === 'light') applyTheme(saved);
} catch {
  // Storage can be disabled by the browser.
}

document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.querySelector('#theme');
  if (!toggle) return;

  function syncTheme() {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches;
    toggle.setAttribute('aria-pressed', String(dark));
  }

  syncTheme();
  toggle.hidden = false;
  systemDark.addEventListener('change', syncTheme);
  toggle.addEventListener('click', () => {
    applyTheme(toggle.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark');
    syncTheme();
    try {
      localStorage.setItem(key, root.dataset.theme);
    } catch {
      // Keep the choice for this page even if it cannot be persisted.
    }
  });

  const wechat = document.querySelector('#wechat');
  const toast = document.querySelector('#toast');
  if (!navigator.clipboard) return;
  wechat.disabled = false;
  wechat.setAttribute('aria-label', `复制微信号 ${wechat.textContent}`);
  let timeout;
  wechat.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(wechat.textContent);
      toast.textContent = '微信号已复制';
    } catch {
      toast.textContent = `请手动复制微信号：${wechat.textContent}`;
    }
    clearTimeout(timeout);
    timeout = setTimeout(() => { toast.textContent = ''; }, 2200);
  });
});
