import type { LyricLine } from '../types/album';

const TIME_TAG_RE = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

function parseRawLrc(raw: string): Array<{ time: number; text: string }> {
  if (!raw) return [];
  const entries: Array<{ time: number; text: string }> = [];
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const times: number[] = [];
    TIME_TAG_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = TIME_TAG_RE.exec(line)) !== null) {
      const min = Number(match[1]);
      const sec = Number(match[2]);
      const msRaw = match[3] ?? '0';
      const ms = Number(msRaw.padEnd(3, '0').slice(0, 3));
      times.push(min * 60 + sec + ms / 1000);
    }
    if (times.length === 0) continue;
    const text = line.replace(TIME_TAG_RE, '').trim();
    if (!text) continue;
    for (const t of times) {
      entries.push({ time: t, text });
    }
  }

  entries.sort((a, b) => a.time - b.time);
  return entries;
}

/**
 * Parses standard LRC + optional translated LRC (tlyric) into merged synced LyricLine[].
 */
export function parseSyncedLyrics(lrc?: string, tlrc?: string): LyricLine[] {
  const main = parseRawLrc(lrc ?? '');
  if (main.length === 0) return [];
  const trans = parseRawLrc(tlrc ?? '');

  if (trans.length === 0) return main;

  return main.map((line) => {
    let best: string | undefined;
    let bestDiff = 0.45;
    for (const tr of trans) {
      const diff = Math.abs(tr.time - line.time);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = tr.text;
      }
    }
    return best ? { ...line, trans: best } : line;
  });
}

export function findActiveLyricIndex(lines: LyricLine[], currentTime: number): number {
  if (lines.length === 0) return -1;
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= currentTime + 0.12) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}
