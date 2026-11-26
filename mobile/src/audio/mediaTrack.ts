import type { Track } from '../data/library';
import { avatarUrl, type MediaItem } from '../lib/api';

export function mediaTrack(media: MediaItem): Track {
  return {
    id: media._id,
    title: media.title,
    sub: media.subtitle || media.artist || '',
    artist: media.artist,
    category: media.category,
    color: media.category === 'bhajan' || media.category === 'aarti' ? 'rose'
      : media.category === 'meditation' || media.subCategory === 'flute' ? 'green' : 'gold',
    source: avatarUrl(media.audioUrl) || '',
    artworkUrl: avatarUrl(media.thumbnailImage) || undefined,
    credit: [media.attribution, media.licenseName, media.rightsNote].filter(Boolean).join(' · ') || undefined,
    loop: false,
  };
}
