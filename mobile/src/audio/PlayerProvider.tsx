import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { cancelAnimation, useDerivedValue, useSharedValue, withSpring, runOnJS, runOnUI, type SharedValue } from 'react-native-reanimated';
import { createAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import { Track } from '../data/library';
import { track as trackEvent } from '../lib/analytics';
import { useScreen } from '../context/AppConfigProvider';
import { avatarUrl } from '../lib/api';

// shared spring for the player sheet open/close + interactive drag
const SHEET_SPRING = { damping: 32, stiffness: 330, mass: 0.85, overshootClamping: true } as const;

interface PlayerCtx {
  track: Track | null;
  isPlaying: boolean;
  /** play this track; optional queue makes next/prev + auto-advance walk that list */
  play: (t: Track, queue?: Track[]) => void;
  toggle: () => void;
  setPlayback: (playing: boolean) => void;
  skipBy: (seconds: number) => void;
  seekFraction: (f: number) => void;
  nativePlayerId?: number;
  next: () => void;
  prev: () => void;
  canStep: boolean;
  stop: () => void;
  /** remote audio buffering (show a spinner instead of play icon) */
  loading: boolean;
  /** full-screen player visibility */
  expanded: boolean;
  showSheet: () => void;
  sheetProgress: SharedValue<number>;
  sheetTravel: Readonly<SharedValue<number>>;
  settleSheet: (open: boolean, velocity?: number) => void;
  setDockHeight: (height: number) => void;
  setDockBottom: (bottom: number) => void;
  setSheetHeight: (height: number) => void;
  artworkUrl?: string;
  openSheet: () => void;
  closeSheet: () => void;
}

const Ctx = createContext<PlayerCtx | null>(null);

// HOT context — position/duration tick several times a second while audio plays.
// Kept SEPARATE so that only the seekbar/time labels re-render on every tick; screens
// using usePlayer() (Library, Gita, playlists…) stay perfectly still → no scroll jank.
interface PlayerTimeCtx { position: number; duration: number }
const TimeCtx = createContext<PlayerTimeCtx>({ position: 0, duration: 0 });

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  // One long-lived player; we swap its source with replace().
  const player = useMemo(() => createAudioPlayer(null), []);
  const nativePlayerId = (player as typeof player & { __expo_shared_object_id__?: number }).__expo_shared_object_id__;
  const status = useAudioPlayerStatus(player);
  const [track, setTrack] = useState<Track | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [expanded, setExpanded] = useState(false);
  const library = useScreen('library');
  const defaultArtwork = avatarUrl(library.img('playerCoverImage')) || undefined;
  const artworkUrl = track?.artworkUrl || defaultArtwork;
  const finishedRef = useRef<string | null>(null); // auto-advance dedupe

  const { height: screenH } = useWindowDimensions();
  const sheetProgress = useSharedValue(0);
  const measuredHeight = useSharedValue(0);
  const dockHeight = useSharedValue(67);
  const dockBottom = useSharedValue(0);
  const sheetTravel = useDerivedValue(() => Math.max(1, (measuredHeight.value || screenH) - dockBottom.value - dockHeight.value));
  const setSheetHeight = useCallback((height: number) => { measuredHeight.value = height; }, [measuredHeight]);
  const setDockHeight = useCallback((height: number) => { dockHeight.value = height; }, [dockHeight]);
  const setDockBottom = useCallback((bottom: number) => { dockBottom.value = bottom; }, [dockBottom]);
  const showSheet = useCallback(() => setExpanded(true), []);
  const settleSheet = useCallback((open: boolean, velocity = 0) => {
    'worklet';
    if (open) runOnJS(showSheet)();
    sheetProgress.value = withSpring(open ? 1 : 0, { ...SHEET_SPRING, velocity }, (finished) => {
      if (finished && !open) runOnJS(setExpanded)(false);
    });
  }, [sheetProgress, showSheet]);
  const openSheet = useCallback(() => runOnUI(settleSheet)(true, 0), [settleSheet]);
  const closeSheet = useCallback(() => runOnUI(settleSheet)(false, 0), [settleSheet]);

  useEffect(() => {
    // background playback ON — long audio (Gita chapters/bhajans) screen-lock par bhi chalta rahe.
    // interruptionMode 'doNotMix' ZAROORI hai: (a) lock-screen/notification controls isi par
    // chalte hai, (b) industry standard — hamara audio shuru ho to doosre app ka ruk jaaye.
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(() => {});
    return () => {
      try { player.setActiveForLockScreen(false); } catch (_) {}
      try { player.remove(); } catch (_) {}
    };
  }, [player]);

  // Media notification + lock-screen controls (jo har music app dikhata hai) — expo-audio ka
  // AudioControlsService native side par pehle se declared hai (manifest me service +
  // FOREGROUND_SERVICE_MEDIA_PLAYBACK); ye call use track ke naam ke saath activate karti hai.
  // Bina iske Android background audio ~3 min me maar bhi deta hai.
  const showMediaControls = useCallback((t: Track) => {
    try {
      player.setActiveForLockScreen(
        true,
        { title: t.title, artist: t.artist || t.sub || 'Shree Yantra', albumTitle: 'Shree Yantra', artworkUrl: t.artworkUrl || defaultArtwork },
        { showSeekForward: true, showSeekBackward: true },
      );
    } catch (_) { /* purane OS/edge par bhi playback na ruke */ }
  }, [defaultArtwork, player]);

  const setPlayback = useCallback((playing: boolean) => {
    if (!playing) {
      player.pause();
      return;
    }
    if (player.duration > 0 && player.currentTime >= player.duration) {
      finishedRef.current = null;
      void player.seekTo(0).catch(() => {});
    }
    player.play();
  }, [player]);

  const play = useCallback(
    (t: Track, q?: Track[]) => {
      if (track?.id === t.id) {
        if (track.source !== t.source) {
          finishedRef.current = null;
          setTrack(t);
          player.replace(t.source);
          player.loop = t.loop !== false;
          player.play();
        } else {
          setTrack(t);
          setPlayback(!player.currentStatus.playing);
        }
        if (q) setQueue(q);
        showMediaControls(t);
        return;
      }
      setQueue(q ?? []); // q diya to uss playlist par next/prev/auto-advance; warna static TRACKS
      trackEvent('media_play', undefined, { id: t.id, title: t.title });
      finishedRef.current = null;
      setTrack(t);
      player.replace(t.source);
      // ambient drones loop (seamless); long-form audio (loop:false) ek baar chalke ruk jaaye
      player.loop = t.loop !== false;
      player.play();
      showMediaControls(t); // notification/lock-screen par naya track naam turant
    },
    [player, track, setPlayback, showMediaControls]
  );

  const toggle = useCallback(() => {
    if (!track) return;
    setPlayback(!player.currentStatus.playing);
  }, [player, setPlayback, track]);

  const skipBy = useCallback((seconds: number) => {
    const duration = player.duration;
    if (duration > 0) {
      const target = Math.max(0, Math.min(duration, player.currentTime + seconds));
      void player.seekTo(target).catch(() => {});
    }
  }, [player]);

  const seekFraction = useCallback(
    (f: number) => {
      const d = player.duration || 0;
      if (d > 0) player.seekTo(Math.max(0, Math.min(d, f * d))).catch(() => {});
    },
    [player]
  );

  const step = useCallback(
    (dir: 1 | -1) => {
      // next/prev sirf asli queue (playlist) me chalta hai — demo TRACKS fallback retired
      const list = queue;
      if (list.length < 2) return;
      const i = track ? list.findIndex((t) => t.id === track.id) : -1;
      if (i < 0) { play(list[0], list); return; }
      const ni = (i + dir + list.length) % list.length;
      play(list[ni], list);
    },
    [queue, track, play]
  );

  // auto-advance: long-form track (loop:false) khatam -> playlist ka agla chapter
  useEffect(() => {
    if (!track || track.loop !== false) return;
    if (status.didJustFinish && finishedRef.current !== track.id) {
      finishedRef.current = track.id;
      const list = queue.length ? queue : [];
      const i = list.findIndex((t) => t.id === track.id);
      if (i >= 0 && i < list.length - 1) play(list[i + 1], list);
    }
  }, [status, track, queue, play]);

  const stop = useCallback(() => {
    try { player.pause(); } catch (_) {}
    try { player.setActiveForLockScreen(false); } catch (_) {} // notification bhi hatao
    setTrack(null);
    setQueue([]);
    cancelAnimation(sheetProgress);
    sheetProgress.value = 0;
    setExpanded(false);
  }, [player, sheetProgress]);

  const isPlaying = !!track && !!status?.playing;
  // buffering: track selected but expo-audio abhi load/buffer kar raha hai (remote audio)
  const loading = !!track && (status.isBuffering || !status.isLoaded);
  const next = useCallback(() => step(1), [step]);
  const prev = useCallback(() => step(-1), [step]);
  const canStep = queue.length > 1;

  // STABLE value — memoized on discrete events only (track change, play/pause, buffer,
  // expand). It does NOT change on position ticks, so usePlayer() consumers (screens,
  // mini-bar shell) do not re-render several times a second while audio plays.
  const value = useMemo<PlayerCtx>(
    () => ({
      track, isPlaying, play, toggle, setPlayback, skipBy, seekFraction, nativePlayerId, next, prev, canStep, stop,
      loading, expanded, showSheet, sheetProgress, sheetTravel, settleSheet, setDockHeight, setDockBottom, setSheetHeight,
      artworkUrl, openSheet, closeSheet,
    }),
    [track, isPlaying, play, toggle, setPlayback, skipBy, seekFraction, nativePlayerId, next, prev, canStep, stop, loading, expanded, showSheet, sheetProgress, sheetTravel, settleSheet, setDockHeight, setDockBottom, setSheetHeight, artworkUrl, openSheet, closeSheet]
  );

  const time = useMemo<PlayerTimeCtx>(
    () => ({ position: status?.currentTime ?? 0, duration: status?.duration ?? 0 }),
    [status?.currentTime, status?.duration]
  );

  return (
    <Ctx.Provider value={value}>
      <TimeCtx.Provider value={time}>{children}</TimeCtx.Provider>
    </Ctx.Provider>
  );
}

/** HOT hook — re-renders on every playback tick. Use ONLY in seekbars/time labels. */
export function usePlayerTime(): PlayerTimeCtx {
  return useContext(TimeCtx);
}

export function usePlayer(): PlayerCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
}

export const fmtTime = (s: number) => {
  const t = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  const ss = sec < 10 ? `0${sec}` : String(sec);
  if (h > 0) {
    const mm = m < 10 ? `0${m}` : String(m);
    return `${h}:${mm}:${ss}`;
  }
  return `${m}:${ss}`;
};
