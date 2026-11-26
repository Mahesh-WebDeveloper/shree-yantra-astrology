import type { MediaCategory, MediaItem } from './api';

export function isBookChapterAudio(item: MediaItem) {
  const collection = item.subCategory?.trim().toLowerCase();
  return collection === 'mahabharat_audio' || collection === 'mahabharata_audio' || collection === 'ramayan_audio' || isGitaCommentary(item);
}

export function isGitaCommentary(item: MediaItem) {
  return /^yatharth_geeta(?:_|$)/i.test(item.subCategory?.trim() || '');
}

export function groupLibraryMedia(items: MediaItem[]) {
  const byCategory: Record<MediaCategory, MediaItem[]> = {
    aarti: [], bhajan: [], mantra: [], meditation: [], spiritual_music: [],
  };
  const discoverable = items.filter((item) => !isBookChapterAudio(item));
  for (const item of discoverable) {
    byCategory[item.category]?.push(item);
  }
  return { byCategory, discoverable };
}
