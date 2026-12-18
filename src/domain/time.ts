/**
 * Snapshot timestamp formatting utilities (strictly normalized to Asia/Tokyo / JST).
 * Never falls back to browser local time or hardcoded demo dates when missing/invalid.
 */

export function isValidSnapshotTimestamp(isoTime?: string | null): isoTime is string {
  if (!isoTime || typeof isoTime !== 'string' || isoTime.trim() === '') {
    return false;
  }
  const ts = new Date(isoTime).getTime();
  return !Number.isNaN(ts);
}

function getTokyoDateParts(isoTime: string) {
  const date = new Date(isoTime);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });

  const parts = formatter.formatToParts(date);
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find(p => p.type === type)?.value || '';

  return {
    year: getPart('year'),
    month: getPart('month'),
    day: getPart('day'),
    hour: getPart('hour'),
    minute: getPart('minute')
  };
}

export function getTokyoDateKey(isoOrDate?: string | null): string | null {
  if (!isoOrDate || typeof isoOrDate !== 'string') return null;
  const trimmed = isoOrDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  if (!isValidSnapshotTimestamp(trimmed)) {
    return null;
  }
  const { year, month, day } = getTokyoDateParts(trimmed);
  return `${year}-${month}-${day}`;
}

export function isSameTokyoDate(
  isoOrDate: string | null | undefined,
  referenceIso: string | null | undefined
): boolean {
  const a = getTokyoDateKey(isoOrDate);
  const b = getTokyoDateKey(referenceIso);
  return a !== null && b !== null && a === b;
}

export function formatSnapshotTime(
  isoTime: string | null | undefined,
  lang: 'zh-CN' | 'ja-JP',
  mode: 'full' | 'time' = 'full'
): string {
  if (!isValidSnapshotTimestamp(isoTime)) {
    return lang === 'ja-JP' ? 'データ更新日時不明' : '数据时点未知';
  }

  const { year, month, day, hour, minute } = getTokyoDateParts(isoTime);

  if (mode === 'time') {
    return `${hour}:${minute} JST`;
  }

  return `${year}/${month}/${day} ${hour}:${minute} JST`;
}

export function formatTokyoDateTime(isoTime: string | null | undefined): string {
  if (!isValidSnapshotTimestamp(isoTime)) {
    return '—';
  }

  const { year, month, day, hour, minute } = getTokyoDateParts(isoTime);
  return `${year}/${month}/${day} ${hour}:${minute}`;
}

export function formatTokyoShortTime(
  isoTime: string | null | undefined,
  referenceIso?: string | null
): string {
  if (!isValidSnapshotTimestamp(isoTime)) {
    return '—';
  }
  const { year, month, day, hour, minute } = getTokyoDateParts(isoTime);
  if (referenceIso && isSameTokyoDate(isoTime, referenceIso)) {
    return `${hour}:${minute}`;
  }
  return `${year}/${month}/${day} ${hour}:${minute}`;
}

export function safeDiffMinutes(
  startIso: string | null | undefined,
  endIso: string | null | undefined
): number | null {
  if (!isValidSnapshotTimestamp(startIso) || !isValidSnapshotTimestamp(endIso)) {
    return null;
  }
  const diff = (new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000;
  if (!Number.isFinite(diff) || diff < 0) {
    return null;
  }
  return diff;
}

export function formatIncidentReportTime(
  isoTime: string | null | undefined,
  lang: 'zh-CN' | 'ja-JP'
): string {
  const label = lang === 'ja-JP' ? '報告日時：' : '上报时间：';
  if (!isValidSnapshotTimestamp(isoTime)) {
    return `${label}—`;
  }

  const { year, month, day, hour, minute } = getTokyoDateParts(isoTime);
  return `${label}${year}/${month}/${day} ${hour}:${minute}`;
}
