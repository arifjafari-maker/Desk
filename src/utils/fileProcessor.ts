import { AssetTask, FileFormat, HourTier } from '../types/studio';
import {
  cleanTitleFromFileName,
  extractFileExtension,
  parseRelativePathToContext,
} from './pathParser';
import { MediaRecord, saveMediaRecord } from './storage';

function createThumbnailDataUrl(file: File, ext: FileFormat): Promise<string | null> {
  if (ext === 'pdf') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) {
        resolve(null);
        return;
      }

      // SVGs are already lightweight vector strings
      if (ext === 'svg') {
        resolve(dataUrl);
        return;
      }

      const img = new Image();
      img.onload = () => {
        const maxDim = 360;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export interface IngestFileEntry {
  file: File;
  relativePath: string;
}

export interface IngestContext {
  rootFolderName: string;
  year: string;
  monthFolder: string;
  dayFolder: string;
  hourTier: HourTier;
}

export interface IngestResult {
  newTasks: AssetTask[];
  thumbnails: Record<string, string>;
  skippedCount: number;
  duplicateCount: number;
}

export async function ingestFilesIntoStudio(
  entries: IngestFileEntry[],
  context: IngestContext,
  existingPaths: Set<string>
): Promise<IngestResult> {
  const newTasks: AssetTask[] = [];
  const thumbnails: Record<string, string> = {};
  let skippedCount = 0;
  let duplicateCount = 0;
  const now = new Date().toISOString();

  for (const entry of entries) {
    const ext = extractFileExtension(entry.file.name);
    if (!ext) {
      skippedCount++;
      continue;
    }

    const parsed = parseRelativePathToContext(entry.relativePath || entry.file.name, context);
    const dedupeKey = parsed.relativePath.toLowerCase();

    if (existingPaths.has(dedupeKey)) {
      duplicateCount++;
      continue;
    }
    existingPaths.add(dedupeKey);

    const id = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const thumbnailDataUrl = await createThumbnailDataUrl(entry.file, ext);

    const media: MediaRecord = {
      id,
      thumbnailDataUrl,
      blob: entry.file,
      mimeType: entry.file.type || (ext === 'pdf' ? 'application/pdf' : `image/${ext}`),
    };
    await saveMediaRecord(media);

    if (thumbnailDataUrl) {
      thumbnails[id] = thumbnailDataUrl;
    }

    const task: AssetTask = {
      id,
      fileName: entry.file.name,
      title: cleanTitleFromFileName(entry.file.name) || entry.file.name,
      format: ext,
      fileSize: entry.file.size,
      year: parsed.year,
      monthFolder: parsed.monthFolder,
      monthNumber: parsed.monthNumber,
      dayFolder: parsed.dayFolder,
      dayNumber: parsed.dayNumber,
      dayKey: parsed.dayKey,
      hourTier: parsed.hourTier,
      hourFolder: parsed.hourFolder,
      relativePath: parsed.relativePath,
      assignedTo: null,
      status: 'unassigned',
      clientName: '',
      tags: [],
      notes: '',
      hasMediaBlob: true,
      createdAt: now,
      assignedAt: null,
      completedAt: null,
    };

    newTasks.push(task);
  }

  return {
    newTasks,
    thumbnails,
    skippedCount,
    duplicateCount,
  };
}

/**
 * Recursively walks a FileSystemDirectoryHandle (Chrome/Edge local folder access)
 */
export async function collectFilesFromDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  prefix = ''
): Promise<IngestFileEntry[]> {
  const results: IngestFileEntry[] = [];
  const currentPath = prefix ? `${prefix}/${dirHandle.name}` : dirHandle.name;

  for await (const handle of dirHandle.values()) {
    if (handle.kind === 'file') {
      const file = await (handle as FileSystemFileHandle).getFile();
      results.push({
        file,
        relativePath: `${currentPath}/${file.name}`,
      });
    } else if (handle.kind === 'directory') {
      const nested = await collectFilesFromDirectoryHandle(
        handle as FileSystemDirectoryHandle,
        currentPath
      );
      results.push(...nested);
    }
  }
  return results;
}
