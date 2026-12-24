const en = document.documentElement.lang === 'en';
const theme = () => document.documentElement.dataset.theme!;
const body = document.querySelector<HTMLElement>('.prose')!;
const badge = document.querySelector<HTMLElement>('.achievement')!;
const progress = document.querySelector<HTMLElement>('.progress')!;
function updateProgress() {
  const end = body.getBoundingClientRect().bottom + scrollY - innerHeight;
  progress.style.transform = `scaleX(${end <= 0 ? 1 : Math.min(1, scrollY / end)})`;
}
addEventListener('scroll', updateProgress, { passive: true });
addEventListener('resize', updateProgress);
new ResizeObserver(updateProgress).observe(body);
new IntersectionObserver(([entry], observer) => {
  if (entry.isIntersecting) {
    badge.classList.add('earned');
    observer.disconnect();
  }
}).observe(badge);
const toc = document.querySelector('details');
if (toc) document.addEventListener('click', e => {
  if (!(e.target as Element).closest('summary')) toc.open = false;
});

// Move the actual SVG into the viewer: duplicate gradient/marker IDs break diagrams.
const viewer = document.querySelector<HTMLDialogElement>('#viewer')!;
const canvas = viewer.querySelector<HTMLElement>('.canvas')!;
const zoom = viewer.querySelector<HTMLButtonElement>('#zoom')!;
function setZoom(large: boolean) {
  canvas.classList.toggle('large', large);
  zoom.textContent = large ? (en ? 'Fit' : '适应窗口') : (en ? 'Zoom in' : '放大 +');
}
function openViewer(target: Element) {
  const parent = target.parentElement!;
  // Reserve space while the original moves to the dialog so scrolling stays put.
  parent.style.height = `${parent.offsetHeight}px`;
  parent.style.width = `${parent.offsetWidth}px`;
  canvas.append(target);
  setZoom(false);
  viewer.showModal();
  viewer.onclose = () => {
    parent.style.removeProperty('height');
    parent.style.removeProperty('width');
    // A system theme change may have regenerated the diagram in the meantime.
    if (parent.firstElementChild) target.remove();
    else parent.append(target);
  };
}
zoom.onclick = () => setZoom(!canvas.classList.contains('large'));
viewer.querySelector<HTMLButtonElement>('#close')!.onclick = () => viewer.close();
viewer.onclick = e => {
  if (e.target === viewer || e.target === canvas) viewer.close();
  else if (canvas.contains(e.target as Node)) zoom.click();
};

for (const img of body.querySelectorAll('img')) {
  if (img.closest('a')) continue;
  const figure = document.createElement('figure');
  const button = document.createElement('button');
  button.className = 'picture';
  button.setAttribute('aria-label', `${en ? 'Enlarge' : '点击放大'}: ${img.alt}`);
  button.onclick = () => openViewer(img);
  const parent = img.parentElement!;
  if (parent.tagName === 'P' && parent.childNodes.length === 1) parent.replaceWith(figure);
  else img.replaceWith(figure);
  figure.append(button);
  button.append(img);
  if (img.alt && img.alt !== 'img') {
    const caption = document.createElement('figcaption');
    caption.textContent = img.alt;
    figure.append(caption);
  }
}

for (const pre of body.querySelectorAll<HTMLPreElement>('pre.astro-code')) {
  const bar = document.createElement('div');
  bar.className = 'codebar';
  const copy = document.createElement('button');
  const label = en ? 'Copy' : '复制';
  copy.textContent = label;
  copy.setAttribute('aria-live', 'polite');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(pre.textContent);
      copy.textContent = en ? 'Copied' : '已复制';
    } catch { copy.textContent = en ? 'Copy failed' : '复制失败'; }
    setTimeout(() => copy.textContent = label, 1800);
  };
  bar.append(pre.dataset.language || 'text', copy);
  pre.before(bar);
}

const diagrams = body.querySelectorAll<HTMLElement>('code.language-mermaid');
if (diagrams.length) import('./diagrams').then(({ setup }) => setup(diagrams, openViewer, en));

const comments = document.querySelector<HTMLElement>('.giscus')!;
new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  const script = document.createElement('script');
  script.src = 'https://giscus.app/client.js';
  script.async = true;
  script.crossOrigin = 'anonymous';
  Object.assign(script.dataset, {
    repo: 'Wh1isper/wh1isper.github.io', repoId: 'MDEwOlJlcG9zaXRvcnkxNjUyNjUyMTA=',
    category: 'Comments', categoryId: 'DIC_kwDOCdm_Os4CzNv3', mapping: 'pathname', strict: '1',
    theme: theme(), lang: en ? 'en' : 'zh-CN', reactionsEnabled: '1',
  });
  comments.append(script);
  document.addEventListener('themechange', () => {
    script.dataset.theme = theme();
    comments.querySelector('iframe')?.contentWindow?.postMessage({ giscus: { setConfig: { theme: theme() } } }, 'https://giscus.app');
  });
}, { rootMargin: '500px' }).observe(comments);
