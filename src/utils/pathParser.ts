import { FileFormat, HourTier } from '../types/studio';

export const SUPPORTED_EXTENSIONS = new Set<FileFormat>([
  'jpg',
  'jpeg',
  'png',
  'svg',
  'pdf',
  'webp',
]);

export const MONTHS = [
  { num: 1, short: 'Jan', folder: '001. Jan', days: 31 },
  { num: 2, short: 'Feb', folder: '002. Feb', days: 28 },
  { num: 3, short: 'Mar', folder: '003. Mar', days: 31 },
  { num: 4, short: 'Apr', folder: '004. Apr', days: 30 },
  { num: 5, short: 'May', folder: '005. May', days: 31 },
  { num: 6, short: 'Jun', folder: '006. Jun', days: 30 },
  { num: 7, short: 'Jul', folder: '007. Jul', days: 31 },
  { num: 8, short: 'Aug', folder: '008. Aug', days: 31 },
  { num: 9, short: 'Sep', folder: '009. Sep', days: 30 },
  { num: 10, short: 'Oct', folder: '010. Oct', days: 31 },
  { num: 11, short: 'Nov', folder: '011. Nov', days: 30 },
  { num: 12, short: 'Dec', folder: '012. Dec', days: 31 },
] as const;

export const YEARS = ['2026', '2027', '2028'] as const;

export const HOUR_TIERS: HourTier[] = [1, 2, 3, 4, 5];

export function formatDayFolderName(dayNumber: number, monthShort: string): string {
  const clamped = Math.max(1, Math.min(31, dayNumber));
  const prefix = clamped < 10 ? `00${clamped}` : `${clamped}`;
  return `${prefix}. ${monthShort}`;
}

export function getMonthInfo(monthNumber: number, year?: string) {
  const info = MONTHS.find((m) => m.num === monthNumber) ?? MONTHS[0];
  const isLeap = year ? Number(year) % 4 === 0 : false;
  const days = info.num === 2 && isLeap ? 29 : info.days;
  return { ...info, days };
}

export function makeDayKey(year: string, monthFolder: string, dayFolder: string): string {
  return `${year}|${monthFolder}|${dayFolder}`;
}

export function parseDayKey(dayKey: string): {
  year: string;
  monthFolder: string;
  dayFolder: string;
} {
  const [year = '2027', monthFolder = '001. Jan', dayFolder = '001. Jan'] = dayKey.split('|');
  return { year, monthFolder, dayFolder };
}

export function getCurrentDefaultDate(): {
  year: string;
  monthFolder: string;
  dayFolder: string;
} {
  const now = new Date();
  const rawYear = now.getFullYear();
  const year = YEARS.includes(String(rawYear) as (typeof YEARS)[number]) ? String(rawYear) : '2027';
  const monthInfo = getMonthInfo(now.getMonth() + 1, year);
  const dayFolder = formatDayFolderName(now.getDate(), monthInfo.short);
  return {
    year,
    monthFolder: monthInfo.folder,
    dayFolder,
  };
}

export function extractFileExtension(fileName: string): FileFormat | null {
  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx === -1) return null;
  const ext = fileName.slice(dotIdx + 1).toLowerCase() as FileFormat;
  return SUPPORTED_EXTENSIONS.has(ext) ? ext : null;
}

export function cleanTitleFromFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  return withoutExt
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseHourTierSegment(segment: string): HourTier | null {
  const cleaned = segment.trim().toLowerCase();
  const match = cleaned.match(/^([1-5])\s*,?\s*(hour|hours|hr|hrs|h)\b/);
  if (match) {
    return Number(match[1]) as HourTier;
  }
  return null;
}

export function parseMonthSegment(segment: string): { num: number; folder: string; short: string } | null {
  const cleaned = segment.trim().toLowerCase();
  for (const m of MONTHS) {
    const shortLower = m.short.toLowerCase();
    const numStr = String(m.num);
    const pad3 = numStr.padStart(3, '0');
    const pad2 = numStr.padStart(2, '0');
    if (
      cleaned === m.folder.toLowerCase() ||
      cleaned.startsWith(`${pad3}.`) ||
      cleaned.startsWith(`${pad2}.`) ||
      cleaned.includes(shortLower)
    ) {
      // Avoid confusing day folders like "001. Jan" when month was already matched;
      // this helper is run in hierarchical order or after checking year.
      return { num: m.num, folder: m.folder, short: m.short };
    }
  }
  return null;
}

export function parseDaySegment(segment: string, fallbackMonthShort: string): { dayNumber: number; dayFolder: string } | null {
  const match = segment.trim().match(/^0*([1-9]|[12][0-9]|3[01])(?:\s*[.\-_ ]\s*([a-zA-Z]{3,9}))?$/);
  if (!match) return null;
  const dayNumber = Number(match[1]);
  const monthShort = match[2]
    ? match[2].slice(0, 1).toUpperCase() + match[2].slice(1, 3).toLowerCase()
    : fallbackMonthShort;
  return {
    dayNumber,
    dayFolder: formatDayFolderName(dayNumber, monthShort),
  };
}

export interface ParsedFolderContext {
  year: string;
  monthNumber: number;
  monthFolder: string;
  dayNumber: number;
  dayFolder: string;
  dayKey: string;
  hourTier: HourTier;
  hourFolder: string;
  relativePath: string;
}

/**
 * Parses a file's webkitRelativePath (or manual path) matching:
 * snap jpegs / 2027 / 001. Jan / 001. Jan / 2, Hour / logo.png
 * Falls back cleanly to the provided active context for any missing level.
 */
export function parseRelativePathToContext(
  rawRelativePath: string,
  fallback: {
    rootFolderName: string;
    year: string;
    monthFolder: string;
    dayFolder: string;
    hourTier: HourTier;
  }
): ParsedFolderContext {
  const normalized = rawRelativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/').filter(Boolean);
  const fileName = parts[parts.length - 1] ?? 'asset';
  const dirParts = parts.slice(0, -1);

  let year = fallback.year;
  let monthMeta = parseMonthSegment(fallback.monthFolder) ?? MONTHS[0];
  let dayNumber = 1;
  let dayFolder = fallback.dayFolder;
  let hourTier: HourTier = fallback.hourTier;

  const fallbackDayParsed = parseDaySegment(fallback.dayFolder, monthMeta.short);
  if (fallbackDayParsed) {
    dayNumber = fallbackDayParsed.dayNumber;
    dayFolder = fallbackDayParsed.dayFolder;
  }

  let foundYearIdx = -1;
  let foundMonthIdx = -1;

  for (let i = 0; i < dirParts.length; i++) {
    const seg = dirParts[i];
    if (/^20(2[0-9]|3[0-5])$/.test(seg.trim())) {
      year = seg.trim();
      foundYearIdx = i;
      continue;
    }

    const parsedHour = parseHourTierSegment(seg);
    if (parsedHour) {
      hourTier = parsedHour;
      continue;
    }

    // If we haven't found month yet (or right after year), treat as month folder
    if (foundMonthIdx === -1 && (foundYearIdx === -1 || i === foundYearIdx + 1)) {
      const m = parseMonthSegment(seg);
      if (m) {
        monthMeta = m;
        foundMonthIdx = i;
        // Also update dayFolder month suffix if day wasn't parsed yet
        dayFolder = formatDayFolderName(dayNumber, m.short);
        continue;
      }
    }

    // Otherwise check if it's a day folder (e.g. "001. Jan", "15. Jan", "01")
    const d = parseDaySegment(seg, monthMeta.short);
    if (d) {
      dayNumber = d.dayNumber;
      dayFolder = d.dayFolder;
    }
  }

  const hourFolder = `${hourTier} Hour`;
  const canonicalPath = `${fallback.rootFolderName}/${year}/${monthMeta.folder}/${dayFolder}/${hourFolder}/${fileName}`;

  return {
    year,
    monthNumber: monthMeta.num,
    monthFolder: monthMeta.folder,
    dayNumber,
    dayFolder,
    dayKey: makeDayKey(year, monthMeta.folder, dayFolder),
    hourTier,
    hourFolder,
    relativePath: canonicalPath,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
