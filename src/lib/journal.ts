export type Action = 'theme' | 'hearth' | 'search';
export type Reading = { path: string; section: string; featured: boolean };
export type Journal = {
  read: Record<string, Omit<Reading, 'path'> & { at: number }>;
  actions: Partial<Record<Action, number>>;
  milestones: Record<string, number>;
};

export const readPoints = 10;
export const milestones = [
  { id: 'first', name: '初入艾泽拉斯', hint: '读完第一篇文章', points: 10 },
  { id: 'scholar', name: '博学者', hint: '读完 5 篇不同文章', points: 25 },
  { id: 'curator', name: '卡拉赞馆长', hint: '读完 15 篇不同文章', points: 50 },
  { id: 'legend', name: '传说拾遗', hint: '读完 2 篇传说代表作', points: 20 },
  { id: 'mastery', name: '全系通晓', hint: '工程、随笔、周报各读一篇', points: 25 },
  { id: 'theme', name: '暗影漫游', hint: '切换一次明暗主题', points: 10 },
  { id: 'hearth', name: '炉石绑定', hint: '使用炉石回到旅店', points: 10 },
  { id: 'search', name: '探路者', hint: '打开一次全站搜索', points: 10 },
] as const;

export function emptyJournal(): Journal {
  return { read: {}, actions: {}, milestones: {} };
}

export function progress({ read, actions }: Journal) {
  const entries = Object.values(read);
  const count = entries.length;
  const bySection = (section: string) => entries.filter(entry => entry.section === section).length;
  const engineering = bySection('engineering'), essay = bySection('essay'), weekly = bySection('weekly');
  const met = {
    first: count >= 1, scholar: count >= 5, curator: count >= 15,
    legend: entries.filter(entry => entry.featured).length >= 2,
    mastery: engineering && essay && weekly,
    theme: actions.theme, hearth: actions.hearth, search: actions.search,
  };
  const earned = milestones.filter(m => met[m.id]);
  const points = count * readPoints + earned.reduce((sum, m) => sum + m.points, 0);
  const title = points < 30 ? '迷雾旅人' : points < 80 ? '博学者' : points < 150 ? '卡拉赞学徒' : '最后守护者';
  return { count, engineering, essay, weekly, earned, points, title };
}

// Store first encounters, never an incrementing balance.
export function record(journal: Journal, event: Action | Reading, at = Date.now()) {
  if (typeof event === 'string') {
    if (journal.actions[event]) return;
    journal.actions[event] = at;
  } else {
    const { path, section, featured } = event;
    if (journal.read[path]) return;
    journal.read[path] = { section, featured, at };
  }
  const unlocked = progress(journal).earned.filter(m => !journal.milestones[m.id]);
  for (const m of unlocked) journal.milestones[m.id] = at;
  return unlocked;
}
