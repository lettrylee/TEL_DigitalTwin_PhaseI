import { describe, it, expect } from 'vitest';
import { formatIncidentReportTime, formatSnapshotTime, formatTokyoDateTime, isValidSnapshotTimestamp } from '../src/domain/time';
import { INITIAL_SNAPSHOT } from '../src/data/fixtures';

describe('Snapshot Time Formatting (Asia/Tokyo JST)', () => {
  it('formats standard JST snapshot timestamp cleanly', () => {
    const iso = '2026-11-27T16:00:00+09:00';
    expect(isValidSnapshotTimestamp(iso)).toBe(true);
    expect(formatSnapshotTime(iso, 'zh-CN', 'full')).toBe('2026/11/27 16:00 JST');
    expect(formatSnapshotTime(iso, 'ja-JP', 'full')).toBe('2026/11/27 16:00 JST');
    expect(formatSnapshotTime(iso, 'zh-CN', 'time')).toBe('16:00 JST');
    expect(formatSnapshotTime(iso, 'ja-JP', 'time')).toBe('16:00 JST');
  });

  it('converts UTC timestamp 2026-11-27T16:05:00Z to 2026/11/28 01:05 JST', () => {
    const utcIso = '2026-11-27T16:05:00Z';
    expect(isValidSnapshotTimestamp(utcIso)).toBe(true);
    expect(formatSnapshotTime(utcIso, 'zh-CN', 'full')).toBe('2026/11/28 01:05 JST');
    expect(formatSnapshotTime(utcIso, 'ja-JP', 'full')).toBe('2026/11/28 01:05 JST');
    expect(formatSnapshotTime(utcIso, 'zh-CN', 'time')).toBe('01:05 JST');
    expect(formatSnapshotTime(utcIso, 'ja-JP', 'time')).toBe('01:05 JST');
  });

  it('returns localized unknown message for missing or empty timestamps', () => {
    for (const bad of [undefined, null, '', '   ']) {
      expect(isValidSnapshotTimestamp(bad)).toBe(false);
      expect(formatSnapshotTime(bad, 'zh-CN', 'full')).toBe('数据时点未知');
      expect(formatSnapshotTime(bad, 'ja-JP', 'full')).toBe('データ更新日時不明');
      expect(formatSnapshotTime(bad, 'zh-CN', 'time')).toBe('数据时点未知');
      expect(formatSnapshotTime(bad, 'ja-JP', 'time')).toBe('データ更新日時不明');
    }
  });

  it('returns localized unknown message for invalid timestamp strings', () => {
    for (const bad of ['invalid-date', '2026-13-45T99:99:99Z', 'N/A']) {
      expect(isValidSnapshotTimestamp(bad)).toBe(false);
      expect(formatSnapshotTime(bad, 'zh-CN', 'full')).toBe('数据时点未知');
      expect(formatSnapshotTime(bad, 'ja-JP', 'full')).toBe('データ更新日時不明');
      expect(formatSnapshotTime(bad, 'zh-CN', 'time')).toBe('数据时点未知');
      expect(formatSnapshotTime(bad, 'ja-JP', 'time')).toBe('データ更新日時不明');
    }
  });

  it('formats incident report time in Asia/Tokyo to the minute for zh-CN and ja-JP', () => {
    const mes8819 = INITIAL_SNAPSHOT.incidents.find(i => i.mesIncidentId === 'MES-INC-8819')!;
    expect(mes8819.boothId).toBe('INT-CU-01');
    expect(mes8819.status).toBe('PROCESSING');
    expect(formatIncidentReportTime(mes8819.occurrenceTime, 'zh-CN')).toBe('上报时间：2026/11/27 14:40');
    expect(formatIncidentReportTime(mes8819.occurrenceTime, 'ja-JP')).toBe('報告日時：2026/11/27 14:40');
    expect(formatTokyoDateTime(mes8819.occurrenceTime)).toBe('2026/11/27 14:40');

    // UTC timestamp converts accurately to Asia/Tokyo (+09:00)
    expect(formatIncidentReportTime('2026-11-27T16:05:00Z', 'zh-CN')).toBe('上报时间：2026/11/28 01:05');
    expect(formatIncidentReportTime('2026-11-27T16:05:00Z', 'ja-JP')).toBe('報告日時：2026/11/28 01:05');
    expect(formatTokyoDateTime('2026-11-27T16:05:00Z')).toBe('2026/11/28 01:05');

    // Missing or invalid timestamps fall back to em dash
    for (const bad of [undefined, null, '', '   ', 'invalid-date']) {
      expect(formatIncidentReportTime(bad, 'zh-CN')).toBe('上报时间：—');
      expect(formatIncidentReportTime(bad, 'ja-JP')).toBe('報告日時：—');
      expect(formatTokyoDateTime(bad)).toBe('—');
    }
  });
});
