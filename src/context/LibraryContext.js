import React, { createContext, useContext, useRef, useState } from 'react';
import { Audio, PitchCorrectionQuality } from 'expo-av';

const LibraryContext = createContext(null);

export function LibraryProvider({ children }) {
  const [songs, setSongs] = useState([]);
  const soundRef = useRef(null);
  const [currentSongId, setCurrentSongId] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bassBoost, setBassBoost] = useState(0);
  const [reverb, setReverb] = useState(0);
  const [loopRange, setLoopRangeState] = useState({ start: null, end: null, enabled: false });

  const currentSong = songs.find((song) => song.id === currentSongId) ?? null;
  const nextSongRef = useRef(null);
  const activeUriRef = useRef(null);
  const activeStemRef = useRef('original');
  const currentSongIdRef = useRef(null);
  const reverbRef = useRef(0);
  const bassBoostRef = useRef(0);
  const loopRangeRef = useRef({ start: null, end: null, enabled: false });
  const isLoopSeekingRef = useRef(false);
  const reverbSoundsRef = useRef([]);
  const bassSoundRef = useRef(null);

  function addSong(song) {
    setSongs((prev) => [
      { id: Date.now().toString(), name: song.name, uri: song.uri, separated: false, stems: null },
      ...prev,
    ]);
  }

  function removeSong(id) {
    setSongs((prev) => prev.filter((song) => song.id !== id));
  }

  function markSeparated(id, stems) {
    setSongs((prev) => prev.map((song) => (
      song.id === id ? { ...song, separated: true, stems } : song
    )));

    if (currentSongIdRef.current === id && bassBoostRef.current > 0) {
      setTimeout(refreshBassLayer, 0);
    }
  }

  function onPlaybackStatusUpdate(status) {
    if (!status.isLoaded) return;
    const positionSeconds = status.positionMillis / 1000;
    setPosition(positionSeconds);
    setIsPlaying(status.isPlaying);
    if (status.durationMillis) setDuration(status.durationMillis / 1000);
    handleLoopStatus(positionSeconds);
    if (status.didJustFinish) {
      nextSongRef.current?.();
    }
  }

  async function handleLoopStatus(positionSeconds) {
    const { start, end, enabled } = loopRangeRef.current;
    if (!enabled || start == null || end == null || end <= start || isLoopSeekingRef.current) return;
    if (positionSeconds < end) return;

    isLoopSeekingRef.current = true;
    try {
      await seekTo(start, { skipEffectsRefresh: true });
    } finally {
      setTimeout(() => {
        isLoopSeekingRef.current = false;
      }, 250);
    }
  }

  async function unloadAuxiliarySounds() {
    const sounds = [...reverbSoundsRef.current, bassSoundRef.current].filter(Boolean);
    reverbSoundsRef.current = [];
    bassSoundRef.current = null;

    await Promise.allSettled(sounds.map(async (sound) => {
      await sound.unloadAsync();
    }));
  }

  async function getMainStatus() {
    if (!soundRef.current) return null;
    const status = await soundRef.current.getStatusAsync();
    return status.isLoaded ? status : null;
  }

  async function refreshReverbLayer() {
    const oldSounds = reverbSoundsRef.current;
    reverbSoundsRef.current = [];
    await Promise.allSettled(oldSounds.map((sound) => sound.unloadAsync()));

    if (!soundRef.current || !activeUriRef.current || reverbRef.current <= 0) return;

    const status = await getMainStatus();
    if (!status) return;

    const wet = reverbRef.current / 100;
    const layers = [
      { delayMillis: 32, volume: wet * 0.08 },
      { delayMillis: 64, volume: wet * 0.04 },
    ];

    const created = [];
    for (const layer of layers) {
      const startAt = Math.max(0, status.positionMillis - layer.delayMillis);
      const { sound } = await Audio.Sound.createAsync(
        { uri: activeUriRef.current },
        {
          shouldPlay: status.isPlaying,
          positionMillis: startAt,
          volume: layer.volume,
          rate: status.rate ?? 1,
          shouldCorrectPitch: status.shouldCorrectPitch ?? true,
        }
      );
      created.push(sound);
    }
    reverbSoundsRef.current = created;
  }

  function getActiveSong() {
    return songs.find((song) => song.id === currentSongIdRef.current) ?? null;
  }

  function getBassBoostSource() {
    const song = getActiveSong();
    const bassStemUri = song?.stems?.bass?.uri;
    const activeStem = activeStemRef.current;
    const amount = bassBoostRef.current / 100;

    if (activeStem === 'original' && bassStemUri) {
      return {
        uri: bassStemUri,
        volume: Math.min(0.9, amount * 0.9),
      };
    }

    if (activeStem === 'bass') {
      return {
        uri: activeUriRef.current,
        volume: Math.min(0.55, amount * 0.55),
      };
    }

    if (activeStem === 'original') {
      return {
        uri: activeUriRef.current,
        volume: Math.min(0.22, amount * 0.22),
      };
    }

    return null;
  }

  async function refreshBassLayer() {
    if (bassSoundRef.current) {
      await bassSoundRef.current.unloadAsync();
      bassSoundRef.current = null;
    }

    if (!soundRef.current || !activeUriRef.current || bassBoostRef.current <= 0) return;

    const status = await getMainStatus();
    if (!status) return;

    const boostSource = getBassBoostSource();
    if (!boostSource?.uri) return;

    const { sound } = await Audio.Sound.createAsync(
      { uri: boostSource.uri },
      {
        shouldPlay: status.isPlaying,
        positionMillis: status.positionMillis,
        volume: boostSource.volume,
        rate: status.rate ?? 1,
        shouldCorrectPitch: status.shouldCorrectPitch ?? true,
      }
    );
    bassSoundRef.current = sound;
  }

  async function refreshEffects() {
    await refreshReverbLayer();
    await refreshBassLayer();
  }

  function resetLoopRange() {
    const nextRange = { start: null, end: null, enabled: false };
    loopRangeRef.current = nextRange;
    setLoopRangeState(nextRange);
  }

  async function loadSound(songId, uri, stemKey = 'original') {
    await unloadAuxiliarySounds();

    if (soundRef.current) {
      await soundRef.current.unloadAsync();
      soundRef.current = null;
    }

    await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
    const { sound, status } = await Audio.Sound.createAsync(
      { uri },
      { shouldPlay: true, volume: 1 },
      onPlaybackStatusUpdate
    );
    soundRef.current = sound;
    activeUriRef.current = uri;
    activeStemRef.current = stemKey;
    currentSongIdRef.current = songId;
    setCurrentSongId(songId);
    setPosition(0);
    resetLoopRange();
    if (status.durationMillis) setDuration(status.durationMillis / 1000);
    await refreshEffects();
  }

  async function loadAndPlay(songId) {
    const song = songs.find((item) => item.id === songId);
    if (!song) return;
    if (currentSongIdRef.current === songId && activeStemRef.current === 'original' && soundRef.current) return;
    await loadSound(songId, song.uri, 'original');
  }

  async function loadUriAndPlay(songId, uri, stemKey = 'stem') {
    await loadSound(songId, uri, stemKey);
  }

  async function togglePlay() {
    if (!soundRef.current) return;
    if (isPlaying) {
      await soundRef.current.pauseAsync();
      await Promise.allSettled(reverbSoundsRef.current.map((sound) => sound.pauseAsync()));
      if (bassSoundRef.current) await bassSoundRef.current.pauseAsync();
    } else {
      await soundRef.current.playAsync();
      await Promise.allSettled(reverbSoundsRef.current.map((sound) => sound.playAsync()));
      if (bassSoundRef.current) await bassSoundRef.current.playAsync();
    }
  }

  async function seekTo(seconds, options = {}) {
    if (!soundRef.current) return;
    const positionMillis = seconds * 1000;
    const sounds = [soundRef.current, ...reverbSoundsRef.current, bassSoundRef.current].filter(Boolean);
    await Promise.allSettled(sounds.map((sound) => sound.setPositionAsync(positionMillis)));
    if (!options.skipEffectsRefresh) {
      await refreshEffects();
    }
  }

  function setLoopPoint(pointKey, seconds = position) {
    setLoopRangeState((prev) => {
      const next = {
        ...prev,
        [pointKey]: Math.max(0, seconds),
      };

      if (next.start != null && next.end != null && next.end <= next.start) {
        next.enabled = false;
      }

      loopRangeRef.current = next;
      return next;
    });
  }

  function setLoopEnabled(enabled) {
    setLoopRangeState((prev) => {
      const canEnable = prev.start != null && prev.end != null && prev.end > prev.start;
      const next = {
        ...prev,
        enabled: enabled && canEnable,
      };
      loopRangeRef.current = next;
      return next;
    });
  }

  function clearLoopRange() {
    resetLoopRange();
  }

  async function skipForward(seconds = 10) {
    if (!soundRef.current) return;
    const newPos = Math.min(position + seconds, duration);
    await seekTo(newPos);
  }

  async function skipBackward(seconds = 10) {
    if (!soundRef.current) return;
    const newPos = Math.max(position - seconds, 0);
    await seekTo(newPos);
  }

  async function nextSong() {
    if (!currentSongId || songs.length === 0) return;
    const idx = songs.findIndex((song) => song.id === currentSongId);
    const nextIdx = (idx + 1) % songs.length;
    await loadAndPlay(songs[nextIdx].id);
  }

  async function prevSong() {
    if (!currentSongId || songs.length === 0) return;
    if (position > 3) {
      await seekTo(0);
      return;
    }
    const idx = songs.findIndex((song) => song.id === currentSongId);
    const prevIdx = (idx - 1 + songs.length) % songs.length;
    await loadAndPlay(songs[prevIdx].id);
  }

  async function setRate(rate) {
    if (!soundRef.current) return;
    const sounds = [soundRef.current, ...reverbSoundsRef.current, bassSoundRef.current].filter(Boolean);
    await Promise.allSettled(sounds.map((sound) => (
      sound.setRateAsync(rate, true, PitchCorrectionQuality.High)
    )));
  }

  async function setBassBoostLevel(level) {
    const normalized = Math.max(0, Math.min(level, 100));
    bassBoostRef.current = normalized;
    setBassBoost(normalized);
    await refreshBassLayer();
  }

  async function setReverbLevel(level) {
    const normalized = Math.max(0, Math.min(level, 100));
    reverbRef.current = normalized;
    setReverb(normalized);
    await refreshReverbLayer();
  }

  async function setPlaybackVolume(volume) {
    if (!soundRef.current) return;
    await soundRef.current.setVolumeAsync(Math.max(0, Math.min(volume, 1)));
  }

  nextSongRef.current = nextSong;

  return (
    <LibraryContext.Provider value={{
      songs, addSong, removeSong, markSeparated,
      currentSong, currentSongId, isPlaying, position, duration, bassBoost, reverb, loopRange,
      loadAndPlay, loadUriAndPlay, togglePlay, seekTo, skipForward, skipBackward,
      nextSong, prevSong, setRate, setBassBoostLevel, setReverbLevel, setPlaybackVolume,
      setLoopPoint, setLoopEnabled, clearLoopRange, soundRef,
    }}>
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  return useContext(LibraryContext);
}
