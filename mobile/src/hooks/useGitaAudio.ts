// Yatharth Geeta (Bhagavad Gita audio commentary) — fetched once, organized for the
// Gita reader: per-chapter audio + ordered playlist (queue) for auto-next.
import { useEffect, useMemo, useState } from 'react';
import { getMedia, MediaItem } from '../lib/api';
import { Track } from '../data/library';
import { mediaTrack } from '../audio/mediaTrack';
import { isGitaCommentary } from '../lib/libraryMedia';

export const gitaTrack = mediaTrack;

export interface GitaAudio {
  items: MediaItem[];          // ordered: prakkathan, ch1..18, upasham
  queue: Track[];              // full playlist (auto-next)
  byChapter: Map<number, MediaItem>;
  prakkathan?: MediaItem;
  upasham?: MediaItem;
  ready: boolean;
}

export function useGitaAudio(): GitaAudio {
  const [raw, setRaw] = useState<MediaItem[] | null>(null);

  useEffect(() => {
    let on = true;
    getMedia({ limit: 500 })
      .then((r) => { if (on) setRaw((r.media || []).filter(isGitaCommentary)); })
      .catch(() => { if (on) setRaw([]); });
    return () => { on = false; };
  }, []);

  return useMemo(() => {
    const items = [...(raw || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
    const byChapter = new Map<number, MediaItem>();
    for (const m of items) {
      const mm = (m.subCategory || '').match(/chapter_(\d+)/);
      if (mm) byChapter.set(Number(mm[1]), m);
    }
    return {
      items,
      queue: items.map(gitaTrack),
      byChapter,
      prakkathan: items.find((m) => /prakkathan/.test(m.subCategory || '')),
      upasham: items.find((m) => /upasham/.test(m.subCategory || '')),
      ready: raw !== null,
    };
  }, [raw]);
}
