import { emptyJournal, progress, readPoints, record, type Action, type Journal, type Reading } from '../lib/journal';

const key = 'wh1isper-journal-v1';
const en = document.documentElement.lang === 'en';
const dialog = document.querySelector<HTMLDialogElement>('#journal')!;
const opener = document.querySelector<HTMLButtonElement>('#open-journal')!;
const reset = dialog.querySelector<HTMLButtonElement>('#reset-journal')!;
const card = document.querySelector<HTMLButtonElement>('.achievement');
const rows = document.querySelectorAll<HTMLElement>('.row[data-path]');
const reward = document.querySelector<HTMLButtonElement>('#reward')!;
const recall = document.querySelector('#recall')!;
let temporary = false;
let journal = emptyJournal();
let justRead = false;

function load(): Journal {
  if (temporary) return journal;
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null');
    const object = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value);
    if (data && [data.read, data.actions, data.milestones].every(object) && Object.values(data.read).every(object)) return data;
  } catch { /* Blocked storage or malformed JSON. */ }
  return emptyJournal();
}

function save(clear = false) {
  try {
    if (clear) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(journal));
  } catch { temporary = true; }
}

function render() {
  const { points, title, count, engineering, essay, weekly, earned } = progress(journal);
  opener.querySelector('span')!.textContent = String(points);
  opener.setAttribute('aria-label', `成就手札 · ${points} 点`);
  dialog.querySelector('#rank')!.textContent = `<${title}>`;
  dialog.querySelector('#points')!.textContent = `${points} 点`;
  dialog.querySelector('#explored')!.textContent = String(count);
  dialog.querySelector('progress')!.value = count;
  dialog.querySelector('#regions')!.textContent = `工程 ${engineering} · 随笔 ${essay} · 周报 ${weekly}`;
  for (const item of dialog.querySelectorAll<HTMLElement>('li')) {
    const done = earned.some(m => m.id === item.dataset.id);
    item.classList.toggle('unlocked', done);
    const score = item.querySelector('i')!;
    score.setAttribute('aria-label', `${done ? '已达成' : '未达成'} ${score.textContent} 点`);
  }
  for (const row of rows) {
    if (journal.read[row.dataset.path!]) row.dataset.read = 'true';
    else delete row.dataset.read;
  }
  if (card) {
    const done = !!journal.read[card.dataset.path!];
    card.classList.toggle('earned', done);
    card.querySelector('span')!.textContent = done ? (en ? 'Completed' : '已达成') : (en ? 'Reading' : '阅读进度');
    if (en) card.querySelector('b')!.textContent = done ? 'Article read' : 'Finish this article';
    card.querySelector('i')!.textContent = done && !justRead ? (en ? `${points} pts` : `共 ${points} 点`) : `+${readPoints}`;
  }
}

type Reward = { name: string; points: number; english?: boolean };
const queue: Reward[] = [];
let timer: number;
function showNext() {
  if (!reward.hidden || recall.textContent || document.querySelector('dialog[open]')) return;
  const next = queue.shift();
  if (!next) return;
  reward.lang = next.english ? 'en' : 'zh-CN';
  reward.querySelector('small')!.textContent = next.english ? 'Achievement earned' : '成就达成';
  reward.querySelector('b')!.textContent = next.name;
  reward.querySelector('i')!.textContent = `+${next.points}`;
  reward.hidden = false;
  timer = window.setTimeout(() => {
    reward.hidden = true;
    timer = window.setTimeout(showNext, 100);
  }, 3500);
}
function dismiss() {
  clearTimeout(timer);
  reward.hidden = true;
  queue.length = 0;
}
for (const modal of document.querySelectorAll('dialog')) modal.addEventListener('close', showNext);

function earn(event: Action | Reading) {
  journal = load();
  const unlocked = record(journal, event);
  if (!unlocked) return;
  save();
  if (typeof event !== 'string') {
    justRead = true;
    queue.push({ name: en ? 'Article complete' : '读完本篇', points: readPoints, english: en });
  }
  queue.push(...unlocked);
  render();
  showNext();
}
function sync() {
  journal = load();
  if (!Object.keys(journal.milestones).length) dismiss();
  justRead = false;
  render();
}
sync();
opener.hidden = false;
addEventListener('storage', event => { if (!event.key || event.key === key) sync(); });
addEventListener('pageshow', event => { if (event.persisted) sync(); });
document.querySelector('#theme')!.addEventListener('click', () => earn('theme'));
document.querySelector('#finder')!.addEventListener('searchopen', () => earn('search'));

function openJournal() {
  dismiss();
  dialog.showModal();
  dialog.scrollTop = 0;
}
opener.onclick = reward.onclick = openJournal;
dialog.querySelector('button')!.onclick = () => dialog.close();
dialog.onclick = event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
};
const cancelReset = () => { reset.textContent = '重置记录'; };
dialog.onclose = cancelReset;
reset.onblur = cancelReset;
reset.onclick = () => {
  if (reset.textContent === '重置记录') {
    reset.textContent = '确认重置？';
    return;
  }
  journal = emptyJournal();
  save(true);
  sync();
  cancelReset();
};

if (card) {
  card.hidden = false;
  card.onclick = openJournal;
  const { path, section, featured } = card.dataset;
  const reading = { path: path!, section: section!, featured: featured === 'true' };
  // Intersection alone would award short posts on load. Require a scroll, or
  // time spent on a fully visible short post when there is nothing to scroll.
  let scrolled = false;
  let visible = false;
  let dwell: number;
  const readingNow = () => visible && !document.hidden && !journal.read[reading.path] && !document.querySelector('dialog[open]');
  function check() {
    clearTimeout(dwell);
    if (!readingNow()) return;
    if (scrolled) earn(reading);
    else if (document.documentElement.scrollHeight <= innerHeight) {
      dwell = window.setTimeout(() => { if (readingNow()) earn(reading); }, 10000);
    }
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .95;
    check();
  }, { threshold: .95 }).observe(card);
  addEventListener('scroll', () => {
    if (!scrolled && scrollY > 0 && !document.hidden && !document.querySelector('dialog[open]')) {
      scrolled = true;
      check();
    }
  }, { passive: true });
  document.addEventListener('visibilitychange', check);
}

const header = document.querySelector('header.line')!;
let arrival: number;
function arrive() {
  recall.textContent = '已回到旅店';
  earn('hearth');
  arrival = window.setTimeout(() => { recall.textContent = ''; showNext(); }, 1200);
}
for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-hearth]')) {
  link.onclick = event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (header.classList.contains('casting')) return;
    clearTimeout(arrival);
    dismiss();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function finish() {
      header.classList.remove('casting');
      recall.textContent = '';
      if (location.pathname !== '/') {
        try { sessionStorage.setItem('recall', 'home'); } catch { earn('hearth'); }
        location.href = link.href;
        return;
      }
      if (location.hash) location.hash = '';
      scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
      arrive();
    }
    if (reduced) return finish();
    header.classList.add('casting');
    recall.textContent = '正在施放：炉石……';
    setTimeout(finish, 600);
  };
}
if (location.pathname === '/') {
  try {
    if (sessionStorage.getItem('recall') === 'home') {
      sessionStorage.removeItem('recall');
      arrive();
    }
  } catch { /* A blocked session store must not prevent navigation. */ }
}

function setupTooltip(tip: HTMLElement) {
  let active: HTMLElement | undefined;
  function hide() {
    if (!active) return;
    active.setAttribute('aria-expanded', 'false');
    active.removeAttribute('aria-describedby');
    active = undefined;
    tip.hidden = true;
  }
  for (const row of rows) {
    const dot = row.querySelector<HTMLElement>('.dot')!;
    dot.tabIndex = 0;
    dot.role = 'button';
    dot.setAttribute('aria-expanded', 'false');
    function show() {
      hide();
      active = dot;
      dot.setAttribute('aria-expanded', 'true');
      dot.setAttribute('aria-describedby', 'quality');
      const label = tip.querySelector('b')!;
      label.textContent = dot.getAttribute('aria-label');
      label.className = dot.classList[1];
      tip.querySelector('span')!.textContent = `拾取后绑定 · 约 ${row.dataset.minutes} 分钟`;
      tip.querySelector('small')!.hidden = !row.dataset.read;
      tip.hidden = false;
      const rect = dot.getBoundingClientRect();
      tip.style.left = `${Math.max(16, Math.min(rect.left - 10, innerWidth - tip.offsetWidth - 16))}px`;
      const top = rect.top - tip.offsetHeight - 14;
      tip.style.top = `${top >= 8 ? top : rect.bottom + 14}px`;
    }
    dot.onpointerenter = event => { if (event.pointerType === 'mouse') show(); };
    dot.onpointerleave = event => { if (event.pointerType === 'mouse') hide(); };
    dot.onfocus = () => { if (dot.matches(':focus-visible')) show(); };
    dot.onblur = hide;
    dot.onclick = () => active === dot ? hide() : show();
    dot.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); dot.click(); }
    };
  }
  document.addEventListener('pointerdown', event => { if (event.target !== active) hide(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
  addEventListener('scroll', hide, { passive: true });
  addEventListener('resize', hide);
}
const tip = document.querySelector<HTMLElement>('#quality');
if (tip) setupTooltip(tip);
