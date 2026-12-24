// Astro parses unzoned YAML timestamps as UTC wall-clock values. The archive
// was authored in Asia/Shanghai (UTC+8 throughout this site's history).
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });
export const day = (date) => calendar.format(date);

export function timestamp(value) {
  if (value instanceof Date) return new Date(value.getTime() - 8 * 3600_000);
  const text = value.trim();
  if (/(?:Z|[+-]\d{2}:?\d{2})$/.test(text)) return new Date(text);
  const [ymd, time = '00:00'] = text.split(/[T ]/);
  return new Date(`${ymd}T${time}+08:00`);
}

export function postPath(id, data) {
  const slug = data.short_slug || id.replace(/^\d{4}-\d{2}-\d{2}-/, '');
  return `/${day(timestamp(data.date)).replaceAll('-', '/')}/${slug}/`;
}

export const taxonomySlug = (name) => name.replace(/\s+/g, '-');
