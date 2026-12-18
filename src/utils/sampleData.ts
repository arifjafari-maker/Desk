import { AssetTask, FileFormat, HourTier } from '../types/studio';
import { makeDayKey, parseMonthSegment } from './pathParser';
import { saveMediaRecord } from './storage';

interface SampleBlueprint {
  fileName: string;
  title: string;
  format: FileFormat;
  hourTier: HourTier;
  clientName: string;
  tags: string[];
  colorA: string;
  colorB: string;
  shape: 'hex' | 'circle' | 'arch' | 'wave' | 'grid' | 'crest' | 'prism';
}

const SAMPLE_BLUEPRINTS: SampleBlueprint[] = [
  {
    fileName: 'nordic_roast_emblem.svg',
    title: 'Nordic Roast Emblem',
    format: 'svg',
    hourTier: 5,
    clientName: 'Nordic Roast Co.',
    tags: ['logo', 'packaging', 'beverage'],
    colorA: '#1E293B',
    colorB: '#D97706',
    shape: 'crest',
  },
  {
    fileName: 'kestrel_logistics_mark.png',
    title: 'Kestrel Logistics Mark',
    format: 'png',
    hourTier: 4,
    clientName: 'Kestrel Freight',
    tags: ['monogram', 'transport', 'vector'],
    colorA: '#0F172A',
    colorB: '#2563EB',
    shape: 'prism',
  },
  {
    fileName: 'solis_solar_wordmark.pdf',
    title: 'Solis Solar Wordmark',
    format: 'pdf',
    hourTier: 3,
    clientName: 'Solis Energy',
    tags: ['print', 'brand-sheet', 'energy'],
    colorA: '#065F46',
    colorB: '#10B981',
    shape: 'circle',
  },
  {
    fileName: 'mariner_watch_badge.jpg',
    title: 'Mariner Watch Badge',
    format: 'jpg',
    hourTier: 3,
    clientName: 'Mariner Horology',
    tags: ['badge', 'retail', 'luxury'],
    colorA: '#1E3A8A',
    colorB: '#60A5FA',
    shape: 'hex',
  },
  {
    fileName: 'verve_botanical_seal.svg',
    title: 'Verve Botanical Seal',
    format: 'svg',
    hourTier: 2,
    clientName: 'Verve Apothecary',
    tags: ['seal', 'skincare', 'minimal'],
    colorA: '#3F6212',
    colorB: '#84CC16',
    shape: 'arch',
  },
  {
    fileName: 'atlas_studio_grid.png',
    title: 'Atlas Studio Grid',
    format: 'png',
    hourTier: 2,
    clientName: 'Atlas Architecture',
    tags: ['architecture', 'geometric'],
    colorA: '#334155',
    colorB: '#0EA5E9',
    shape: 'grid',
  },
  {
    fileName: 'tidal_surf_stamp.jpeg',
    title: 'Tidal Surf Stamp',
    format: 'jpeg',
    hourTier: 1,
    clientName: 'Tidal Goods',
    tags: ['apparel', 'stamp'],
    colorA: '#0F766E',
    colorB: '#2DD4BF',
    shape: 'wave',
  },
  {
    fileName: 'halo_audio_icon.svg',
    title: 'Halo Audio Icon',
    format: 'svg',
    hourTier: 1,
    clientName: 'Halo Acoustics',
    tags: ['app-icon', 'audio'],
    colorA: '#4338CA',
    colorB: '#818CF8',
    shape: 'circle',
  },
  {
    fileName: 'cedar_bakery_label.png',
    title: 'Cedar Bakery Label',
    format: 'png',
    hourTier: 4,
    clientName: 'Cedar Hearth',
    tags: ['label', 'food', 'emboss'],
    colorA: '#78350F',
    colorB: '#F59E0B',
    shape: 'arch',
  },
  {
    fileName: 'vertex_medical_crest.pdf',
    title: 'Vertex Medical Crest',
    format: 'pdf',
    hourTier: 2,
    clientName: 'Vertex Labs',
    tags: ['healthcare', 'identity'],
    colorA: '#0369A1',
    colorB: '#38BDF8',
    shape: 'hex',
  },
];

function buildVectorPreviewDataUrl(bp: SampleBlueprint): string {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240">
      <rect width="320" height="240" fill="#F8FAFC"/>
      <rect x="16" y="16" width="288" height="208" rx="12" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5"/>
      <circle cx="160" cy="108" r="46" fill="${bp.colorA}" opacity="0.08"/>
      <polygon points="160,64 198,86 198,130 160,152 122,130 122,86" fill="none" stroke="${bp.colorA}" stroke-width="4"/>
      <circle cx="160" cy="108" r="18" fill="${bp.colorB}"/>
      <text x="160" y="188" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="#0F172A">${bp.clientName}</text>
    </svg>
  `.trim();
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export async function generateSampleDayTasks(
  rootFolderName: string,
  year: string,
  monthFolder: string,
  dayFolder: string
): Promise<{ tasks: AssetTask[]; thumbnails: Record<string, string> }> {
  const monthMeta = parseMonthSegment(monthFolder);
  const monthNum = monthMeta?.num ?? 1;
  const dayNumMatch = dayFolder.match(/\d+/);
  const dayNumber = dayNumMatch ? Number(dayNumMatch[0]) : 1;
  const dayKey = makeDayKey(year, monthFolder, dayFolder);
  const now = new Date().toISOString();

  const tasks: AssetTask[] = [];
  const thumbnails: Record<string, string> = {};

  for (let i = 0; i < SAMPLE_BLUEPRINTS.length; i++) {
    const bp = SAMPLE_BLUEPRINTS[i];
    const id = `sample-${Date.now()}-${i}`;
    const hourFolder = `${bp.hourTier} Hour`;
    const relativePath = `${rootFolderName}/${year}/${monthFolder}/${dayFolder}/${hourFolder}/${bp.fileName}`;
    const previewUrl = bp.format === 'pdf' ? null : buildVectorPreviewDataUrl(bp);

    if (previewUrl) {
      thumbnails[id] = previewUrl;
    }

    await saveMediaRecord({
      id,
      thumbnailDataUrl: previewUrl,
      blob: null,
      mimeType: bp.format === 'pdf' ? 'application/pdf' : 'image/svg+xml',
    });

    tasks.push({
      id,
      fileName: bp.fileName,
      title: bp.title,
      format: bp.format,
      fileSize: 184000 + i * 42300,
      year,
      monthFolder,
      monthNumber: monthNum,
      dayFolder,
      dayNumber,
      dayKey,
      hourTier: bp.hourTier,
      hourFolder,
      relativePath,
      assignedTo: null,
      status: 'unassigned',
      clientName: bp.clientName,
      tags: bp.tags,
      notes: '',
      hasMediaBlob: Boolean(previewUrl),
      createdAt: now,
      assignedAt: null,
      completedAt: null,
    });
  }

  return { tasks, thumbnails };
}
