export type Action = 'theme' | 'hearth' | 'search';
export type Reading = { path: string; section: string; featured: boolean };
export type Journal = {
  read: Record<string, Omit<Reading, 'path'> & { at: number }>;
  actions: Partial<Record<Action, number>>;
  milestones: Record<string, number>;
};

export const readPoints = 10;
export const milestones = [
  { id: 'first', name: '初入艾泽拉斯', hint: '读完第一篇文章', points: 10,
    nameEn: 'Into Azeroth', hintEn: 'Finish your first article' },
  { id: 'scholar', name: '博学者', hint: '读完 5 篇不同文章', points: 25,
    nameEn: 'Loremaster', hintEn: 'Read 5 different articles' },
  { id: 'curator', name: '卡拉赞馆长', hint: '读完 15 篇不同文章', points: 50,
    nameEn: 'Karazhan Curator', hintEn: 'Read 15 different articles' },
  { id: 'legend', name: '传说拾遗', hint: '读完 2 篇传说代表作', points: 20,
    nameEn: 'Legend Collector', hintEn: 'Read 2 featured articles' },
  { id: 'mastery', name: '全系通晓', hint: '工程、随笔、周报各读一篇', points: 25,
    nameEn: 'All Schools', hintEn: 'Read an engineering post, an essay and a weekly issue' },
  { id: 'theme', name: '暗影漫游', hint: '切换一次明暗主题', points: 10,
    nameEn: 'Shadow Walker', hintEn: 'Switch themes' },
  { id: 'hearth', name: '炉石绑定', hint: '使用炉石回到旅店', points: 10,
    nameEn: 'Homeward Bound', hintEn: 'Use your Hearthstone' },
  { id: 'search', name: '探路者', hint: '打开一次全站搜索', points: 10,
    nameEn: 'Pathfinder', hintEn: 'Open site search' },
] as const;

export function emptyJournal(): Journal {
  return { read: {}, actions: {}, milestones: {} };
}

const dictionary = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const timestamp = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export function parseJournal(raw: string | null): Journal {
  const state = emptyJournal();
  if (!raw) return state;
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return state; }
  if (!dictionary(data)) return state;
  if (dictionary(data.read)) {
    for (const [path, entry] of Object.entries(data.read)) {
      if (!path.startsWith('/') || !path.endsWith('/') || !dictionary(entry)) continue;
      const { section, featured, at } = entry;
      if (typeof section !== 'string' || !['engineering', 'essay', 'pulse', 'weekly'].includes(section)) continue;
      if (typeof featured === 'boolean' && timestamp(at)) state.read[path] = { section, featured, at };
    }
  }
  if (dictionary(data.actions)) {
    for (const id of ['theme', 'hearth', 'search'] as const) {
      const at = data.actions[id];
      if (timestamp(at)) state.actions[id] = at;
    }
  }
  if (dictionary(data.milestones)) {
    for (const { id } of milestones) {
      const at = data.milestones[id];
      if (timestamp(at)) state.milestones[id] = at;
    }
  }
  return state;
}

export function progress({ read, actions }: Journal, en = false) {
  const entries = Object.values(read);
  const count = entries.length;
  const bySection = (section: string) => entries.filter(entry => entry.section === section).length;
  const engineering = bySection('engineering'), essay = bySection('essay'), weekly = bySection('weekly');
  const met = {
    first: count >= 1, scholar: count >= 5, curator: count >= 15,
    legend: entries.filter(entry => entry.featured).length >= 2,
    mastery: engineering && essay && weekly,
    theme: actions.theme !== undefined, hearth: actions.hearth !== undefined, search: actions.search !== undefined,
  };
  const earned = milestones.filter(m => met[m.id]);
  const points = count * readPoints + earned.reduce((sum, m) => sum + m.points, 0);
  const rank = points < 30 ? 0 : points < 80 ? 1 : points < 150 ? 2 : 3;
  const title = en ? ['Mist Wanderer', 'Loremaster', 'Karazhan Apprentice', 'Last Guardian'][rank]
    : ['迷雾旅人', '博学者', '卡拉赞学徒', '最后守护者'][rank];
  return { count, engineering, essay, weekly, earned, points, title };
}

// Store first encounters, never an incrementing balance.
export function record(journal: Journal, event: Action | Reading, at = Date.now()) {
  if (typeof event === 'string') {
    if (journal.actions[event] !== undefined) return;
    journal.actions[event] = at;
  } else {
    const { path, section, featured } = event;
    if (journal.read[path]) return;
    journal.read[path] = { section, featured, at };
  }
  const unlocked = progress(journal).earned.filter(m => journal.milestones[m.id] === undefined);
  for (const m of unlocked) journal.milestones[m.id] = at;
  return unlocked;
}

// All tabs must read the latest snapshot *inside* the same exclusive lock.
export async function withJournalLock(update: () => void) {
  try {
    if (navigator.locks) return await navigator.locks.request('wh1isper-journal', update);
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error;
  }
  update();
}

export function readingSession(afterReset = false) {
  let elapsed = 0, distance = 0;
  let since: number | undefined;
  let waitingForRestart = afterReset;
  return {
    visible(active: boolean, now: number) {
      if (since !== undefined) elapsed += now - since;
      since = active ? now : undefined;
    },
    scroll(delta: number, now: number) {
      if (since === undefined || !delta) return;
      if (waitingForRestart) {
        // Idle time at the reset position does not belong to the next read.
        waitingForRestart = false;
        elapsed = 0;
        since = now;
      }
      if (delta > 0) distance += delta;
    },
    remaining(short: boolean, now: number) {
      if (since === undefined || (distance < 80 && (!short || afterReset))) return;
      return Math.max(0, (short ? 4000 : 3000) - elapsed - (now - since));
    },
  };
}
