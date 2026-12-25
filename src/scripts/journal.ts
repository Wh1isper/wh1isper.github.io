import {
  emptyJournal, parseJournal, progress, readingSession, readPoints, record, withJournalLock,
  type Action, type Journal, type Reading,
} from '../lib/journal';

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
let session = readingSession();
let intentUntil = 0;
let dwell: number;

function load(): Journal {
  if (temporary) return journal;
  try { return parseJournal(localStorage.getItem(key)); }
  catch { return journal; }
}

function save(clear = false) {
  try {
    if (clear) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(journal));
  } catch { temporary = true; }
}

function render() {
  const { points, title, count, engineering, essay, weekly, earned } = progress(journal, en);
  const balance = en ? `${points} pts` : `${points} 点`;
  opener.querySelector('span')!.textContent = String(points);
  opener.setAttribute('aria-label', `${opener.title} · ${balance}`);
  dialog.querySelector('#rank')!.textContent = `<${title}>`;
  dialog.querySelector('#points')!.textContent = balance;
  dialog.querySelector('#explored')!.textContent = String(count);
  dialog.querySelector('progress')!.value = count;
  dialog.querySelector('#regions')!.textContent = en ? `Engineering ${engineering} · Essays ${essay} · Weekly ${weekly}`
    : `工程 ${engineering} · 随笔 ${essay} · 周报 ${weekly}`;
  for (const item of dialog.querySelectorAll<HTMLElement>('li')) {
    const done = earned.some(m => m.id === item.dataset.id);
    item.classList.toggle('unlocked', done);
    const score = item.querySelector('i')!;
    score.setAttribute('aria-label', en ? `${done ? 'Earned' : 'Locked'} ${score.textContent} points`
      : `${done ? '已达成' : '未达成'} ${score.textContent} 点`);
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

type Reward = { name: string; points: number };
const queue: Reward[] = [];
let timer: number;
function showNext() {
  if (!reward.hidden || recall.textContent || document.querySelector('dialog[open]')) return;
  const next = queue.shift();
  if (!next) return;
  reward.querySelector('small')!.textContent = en ? 'Achievement earned' : '成就达成';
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
  const current = session;
  return withJournalLock(() => {
    if (typeof event !== 'string' && current !== session) return;
    journal = load();
    const unlocked = record(journal, event);
    if (!unlocked) return;
    save();
    if (typeof event !== 'string') {
      justRead = true;
      queue.push({ name: en ? 'Article complete' : '读完本篇', points: readPoints });
    }
    for (const m of unlocked) queue.push({ name: en ? m.nameEn : m.name, points: m.points });
    render();
    showNext();
  });
}
function invalidateReading() {
  clearTimeout(dwell);
  intentUntil = 0;
  session = readingSession(true);
  session.visible(!document.hidden && !document.querySelector('dialog[open]'), performance.now());
  justRead = false;
  dismiss();
}
function sync(cleared = false) {
  const latest = load();
  if (cleared || (card && journal.read[card.dataset.path!] && !latest.read[card.dataset.path!])) invalidateReading();
  journal = latest;
  justRead = false;
  render();
}
sync();
opener.hidden = false;
addEventListener('storage', event => {
  if (event.key !== null && event.key !== key) return;
  const incoming = parseJournal(event.newValue);
  sync(!Object.keys(incoming.read).length && !Object.keys(incoming.actions).length);
});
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
const resetLabel = reset.textContent;
const cancelReset = () => { reset.textContent = resetLabel; };
dialog.onclose = cancelReset;
reset.onblur = cancelReset;
reset.onclick = () => {
  if (reset.textContent === resetLabel) {
    reset.textContent = en ? 'Confirm reset?' : '确认重置？';
    return;
  }
  invalidateReading();
  cancelReset();
  withJournalLock(() => {
    journal = emptyJournal();
    save(true);
    render();
  });
};

if (card) {
  card.hidden = false;
  card.onclick = openJournal;
  const { path, section, featured } = card.dataset;
  const reading = { path: path!, section: section!, featured: featured === 'true' };
  let atEnd = false;
  let lastY = scrollY;
  const active = () => !document.hidden && !document.querySelector('dialog[open]');
  function check() {
    clearTimeout(dwell);
    if (!atEnd || !active() || journal.read[reading.path]) return;
    const short = document.documentElement.scrollHeight <= innerHeight + 80;
    const remaining = session.remaining(short, performance.now());
    if (remaining === 0) earn(reading);
    else if (remaining !== undefined) dwell = window.setTimeout(check, remaining);
  }
  function visibility() {
    intentUntil = 0;
    lastY = scrollY;
    session.visible(active(), performance.now());
    check();
  }
  visibility();
  document.addEventListener('visibilitychange', visibility);
  for (const modal of document.querySelectorAll('dialog')) modal.addEventListener('toggle', visibility);
  new IntersectionObserver(([entry]) => {
    atEnd = entry.intersectionRatio >= .95;
    check();
  }, { threshold: .95 }).observe(card);

  // Anchor jumps, history restoration and layout shifts also fire scroll events.
  // Measure movement only after user input, including inertial touch scrolling.
  function intent(event: Event) {
    if (!event.isTrusted || !active()) return;
    if (event instanceof KeyboardEvent && ![' ', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) return;
    // A passive wheel listener may already see the new scroll position.
    intentUntil = performance.now() + 1200;
  }
  addEventListener('wheel', intent, { passive: true });
  addEventListener('touchmove', intent, { passive: true });
  addEventListener('keydown', intent);
  addEventListener('pointerdown', event => { if (event.clientX >= document.documentElement.clientWidth) intent(event); });
  addEventListener('scroll', () => {
    const delta = scrollY - lastY;
    lastY = scrollY;
    const now = performance.now();
    if (now > intentUntil || !active()) return;
    session.scroll(delta, now);
    if (atEnd) check();
  }, { passive: true });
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
    recall.textContent = en ? 'Casting Hearthstone…' : '正在施放：炉石……';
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
      tip.dataset.quality = dot.classList[1];
      tip.querySelector('b')!.textContent = dot.getAttribute('aria-label');
      tip.querySelector('span')!.textContent = `拾取后绑定 · 约 ${row.dataset.minutes} 分钟`;
      tip.querySelector('small')!.hidden = !row.dataset.read;
      tip.hidden = false;
      const rect = dot.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const left = Math.max(8, Math.min(center - 20, innerWidth - tip.offsetWidth - 8));
      const top = rect.top - tip.offsetHeight - 14;
      const placedAbove = top >= 8;
      tip.dataset.place = placedAbove ? 'top' : 'bottom';
      tip.style.left = `${left}px`;
      tip.style.top = `${placedAbove ? top : rect.bottom + 14}px`;
      tip.style.setProperty('--arrow-x', `${center - left - tip.clientLeft}px`);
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
