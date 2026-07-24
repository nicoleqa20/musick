import React, { useState } from 'react';
import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, SafeAreaView, TextInput,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { colors } from '../theme/theme';
import { useLibrary } from '../context/LibraryContext';
import { navigate } from '../navigation/RootNavigation';

export default function LibraryScreen() {
  const { songs, addSong, removeSong } = useLibrary();
  const [search, setSearch] = useState('');

  async function handleImport() {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'audio/*',
      copyToCacheDirectory: true,
      multiple: true,
    });
    if (result.canceled) return;
    const assets = result.assets ?? [result];
    assets.forEach((asset) => addSong({ name: asset.name, uri: asset.uri }));
  }

  const filtered = songs.filter((song) =>
    song.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.appTitle}>MUSICK</Text>

        <View style={styles.playlistCard}>
          <View style={styles.playlistIcon}>
            <Feather name="music" size={20} color={colors.accent} />
          </View>
          <View>
            <Text style={styles.playlistTitle}>Playlist</Text>
            <Text style={styles.playlistSub}>{songs.length} musica{songs.length !== 1 ? 's' : ''} na sua biblioteca</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.importBtn} onPress={handleImport}>
          <Feather name="upload" size={16} color={colors.accent} />
          <Text style={styles.importText}>Importar musicas</Text>
        </TouchableOpacity>

        <View style={styles.searchBox}>
          <Feather name="search" size={15} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Pesquisar musicas..."
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
          />
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 100 }}
          renderItem={({ item, index }) => (
            <TouchableOpacity
              style={styles.row}
              onPress={() => navigate('Player', { songId: item.id })}
            >
              <View style={styles.rowNum}>
                <Text style={styles.rowNumText}>{index + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.songName} numberOfLines={1}>{item.name}</Text>
              </View>
              <TouchableOpacity onPress={() => removeSong(item.id)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Feather name="x" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <Text style={styles.emptyText}>Nenhuma musica ainda. Importe para comecar!</Text>
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1, paddingHorizontal: 24, paddingTop: 16 },
  appTitle: {
    color: colors.accent, fontSize: 32, fontWeight: '800',
    textAlign: 'center', letterSpacing: 4, marginBottom: 20,
  },
  playlistCard: {
    backgroundColor: colors.surface, borderRadius: 16,
    borderWidth: 1, borderColor: colors.border,
    padding: 16, flexDirection: 'row', alignItems: 'center',
    gap: 12, marginBottom: 14,
  },
  playlistIcon: {
    width: 40, height: 40, borderRadius: 10,
    backgroundColor: colors.accentLight,
    alignItems: 'center', justifyContent: 'center',
  },
  playlistTitle: { color: colors.accent, fontSize: 16, fontWeight: '600' },
  playlistSub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  importBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderWidth: 1.5, borderColor: colors.accent, borderRadius: 30,
    paddingVertical: 13, marginBottom: 12,
  },
  importText: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.surface, borderRadius: 30,
    paddingHorizontal: 16, paddingVertical: 10,
    borderWidth: 1, borderColor: colors.borderLight, marginBottom: 16,
  },
  searchInput: { flex: 1, color: colors.textPrimary, fontSize: 14 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12, borderBottomWidth: 0.5, borderBottomColor: colors.borderLight,
  },
  rowNum: {
    width: 28, height: 28, borderRadius: 8,
    backgroundColor: colors.accentLight,
    alignItems: 'center', justifyContent: 'center',
  },
  rowNumText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  songName: { color: colors.textPrimary, fontSize: 14 },
  emptyText: { color: colors.textMuted, textAlign: 'center', marginTop: 40, fontSize: 14, lineHeight: 22 },
});
