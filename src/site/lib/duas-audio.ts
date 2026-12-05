// Kit v56 (RQ-014 v1.3 R2, P-17): build-time duas audio data for the pages. The map scripts/build.ts
// wrote (RIFQ_DUAS_AUDIO_MAP, outside the site) gives which items and chapters have Play and the
// size of each chapter's offline save. The pages carry ids and sizes only, never a URL.
import { readFileSync } from 'node:fs';
import { chapterSaveFiles, mb1, type AudioMap } from '../../core/duas-audio.ts';

export const duasAudioOn = process.env.RIFQ_DUAS === 'on' && process.env.RIFQ_DUAS_AUDIO === 'on';
export const audioMap: AudioMap | null = duasAudioOn && process.env.RIFQ_DUAS_AUDIO_MAP ? JSON.parse(readFileSync(process.env.RIFQ_DUAS_AUDIO_MAP, 'utf8')) as AudioMap : null;
export const hasItemPlay = (id: number) => !!audioMap?.items[id];
export const hasChapterPlay = (c: number) => !!audioMap?.chapterPlay.includes(c);
// R7: the chapter's offline save (items with Play and the chapter file), MB with one decimal.
export function chapterSave(c: number): { files: number; mb: string } | null {
  if (!audioMap) return null;
  const f = chapterSaveFiles(audioMap, c);
  return f.length ? { files: f.length, mb: mb1(f.reduce((n, x) => n + (x.bytes ?? 0), 0)) } : null;
}
