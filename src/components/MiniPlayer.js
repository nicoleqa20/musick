import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/theme';
import { useLibrary } from '../context/LibraryContext';
import { navigate } from '../navigation/RootNavigation';

function formatTime(sec) {
  if (!sec || isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function MiniPlayer() {
  const { songs, currentSongId, isPlaying, position, duration, togglePlay } = useLibrary();
  const insets = useSafeAreaInsets();

  const song = songs.find((s) => s.id === currentSongId);

  if (!song) return null;

  const progress = duration > 0 ? Math.min(position / duration, 1) : 0;

  function handleOpenPlayer() {
    navigate('Player', { songId: song.id });
  }

  return (
    <View style={[styles.wrapper, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
      </View>

      <View style={styles.container}>
        <TouchableOpacity style={styles.infoRow} onPress={handleOpenPlayer} activeOpacity={0.7}>
          <View style={styles.iconBox}>
            <Feather name="music" size={16} color={colors.accent} />
          </View>
          <View style={styles.textCol}>
            <Text style={styles.songName} numberOfLines={1}>{song.name}</Text>
            <Text style={styles.timeText}>{formatTime(position)} / {formatTime(duration)}</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.playBtn} onPress={togglePlay} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Feather name={isPlaying ? 'pause' : 'play'} size={18} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  progressTrack: {
    height: 2,
    width: '100%',
    backgroundColor: colors.surfaceAlt,
  },
  progressFill: {
    height: 2,
    backgroundColor: colors.accent,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 10,
    gap: 10,
  },
  infoRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  songName: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  timeText: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  playBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});