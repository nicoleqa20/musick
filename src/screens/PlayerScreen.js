import React, { useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  SafeAreaView, ActivityIndicator, Modal, Alert, ScrollView, TextInput,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { Feather } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { colors, stemMeta } from '../theme/theme';
import { useLibrary } from '../context/LibraryContext';
import { separateSongWithLocalServer } from '../services/separationClient';

function formatTime(sec) {
  if (!sec || isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function PlayerScreen({ route, navigation }) {
  const { songId } = route.params ?? {};
  const {
    songs, markSeparated, isPlaying, position, duration, bassBoost, reverb: savedReverb, loopRange,
    togglePlay, seekTo, setRate, setBassBoostLevel, setReverbLevel, setPlaybackVolume,
    loadAndPlay, loadUriAndPlay, currentSongId, setLoopPoint, setLoopEnabled, clearLoopRange,
  } = useLibrary();

  const song = songs.find((s) => s.id === songId);

  const [isSeparating, setIsSeparating] = useState(false);
  const [separatingStatus, setSeparatingStatus] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [tempo, setTempo] = useState(1.0);
  const [pitch, setPitch] = useState(0);
  const [reverb, setReverbVal] = useState(savedReverb);
  const [localBassBoost, setLocalBassBoost] = useState(bassBoost);
  const [activeStem, setActiveStem] = useState('original');
  const [separatorUrl, setSeparatorUrl] = useState('http://10.0.2.2:8765');
  const [stemVolumes, setStemVolumes] = useState({ vocals: 80, drums: 75, bass: 70, guitar: 65, other: 50 });
  const lastInitializedSongId = useRef(null);

  const currentIndex = songs.findIndex((s) => s.id === songId);
  const hasPrevious = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < songs.length - 1;

  React.useEffect(() => {
    if (!songId) return;

    const isDifferentSong = currentSongId !== songId;
    const shouldInitializeControls = lastInitializedSongId.current !== songId;

    if (isDifferentSong) {
      loadAndPlay(songId);
    }

    if (!shouldInitializeControls) return;

    lastInitializedSongId.current = songId;
    setTempo(1.0);
    setPitch(0);
    setReverbVal(savedReverb);
    setLocalBassBoost(bassBoost);
    setActiveStem('original');
    if (isDifferentSong) {
      setRate(1.0);
    }
    setStemVolumes(song?.stemVolumes ?? { vocals: 80, drums: 75, bass: 70, guitar: 65, other: 50 });
    setShowModal(false);
  }, [songId]);

  if (!song) return null;

  function goToPrevious() {
    if (!hasPrevious) return;
    navigation.setParams({ songId: songs[currentIndex - 1].id });
  }

  function goToNext() {
    if (!hasNext) return;
    navigation.setParams({ songId: songs[currentIndex + 1].id });
  }

  function skipBack10() {
    seekTo(Math.max(0, position - 10));
  }

  function skipForward10() {
    seekTo(Math.min(duration || 0, position + 10));
  }

  async function handleTempoChange(value) {
    await setRate(value);
  }

  async function handleBassBoostChange(value) {
    await setBassBoostLevel(value);
  }

  async function handleReverbChange(value) {
    await setReverbLevel(value);
  }

  function markLoopStart() {
    setLoopPoint('start', position);
  }

  function markLoopEnd() {
    if (loopRange.start != null && position <= loopRange.start) {
      Alert.alert('Loop', 'O ponto B precisa ficar depois do ponto A.');
      return;
    }
    setLoopPoint('end', position);
  }

  function toggleLoop() {
    const canEnable = loopRange.start != null && loopRange.end != null && loopRange.end > loopRange.start;
    if (!loopRange.enabled && !canEnable) {
      Alert.alert('Loop', 'Marque primeiro o ponto A e depois o ponto B.');
      return;
    }
    setLoopEnabled(!loopRange.enabled);
  }

  async function playOriginal() {
    setActiveStem('original');
    await loadAndPlay(song.id);
  }

  async function playStem(stemKey) {
    const stem = song.stems?.[stemKey];
    if (!stem) {
      Alert.alert('Stem ausente', 'Importe esse instrumento para tocar separado.');
      return;
    }
    setActiveStem(stemKey);
    await loadUriAndPlay(song.id, stem.uri, stemKey);
    await setPlaybackVolume((stemVolumes[stemKey] ?? 80) / 100);
  }

  async function updateStemVolume(stemKey, value) {
    setStemVolumes((prev) => ({ ...prev, [stemKey]: value }));
    if (activeStem === stemKey) {
      await setPlaybackVolume(value / 100);
    }
  }

  function detectStemType(fileName) {
    const name = fileName.toLowerCase();
    if (name.includes('vocal') || name.includes('voice') || name.includes('voz')) return 'vocals';
    if (name.includes('drum') || name.includes('bateria')) return 'drums';
    if (name.includes('bass') || name.includes('baixo')) return 'bass';
    if (name.includes('guitar') || name.includes('guitarra')) return 'guitar';
    return 'other';
  }

  async function handleImportStems() {
    setIsSeparating(true);
    setSeparatingStatus('Selecione os stems da musica');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
        multiple: true,
      });

      if (result.canceled) return;

      const importedStems = {};
      result.assets.forEach((asset) => {
        const stemType = detectStemType(asset.name);
        importedStems[stemType] = {
          name: asset.name,
          uri: asset.uri,
          volume: stemVolumes[stemType] ?? 80,
        };
      });

      markSeparated(song.id, importedStems);
      Alert.alert('Pronto!', 'Stems importados. O mixer de instrumentos esta ativo.');
    } catch (e) {
      console.log('Erro na separacao:', e);
      Alert.alert('Erro', 'Nao foi possivel importar os stems.');
    } finally {
      setIsSeparating(false);
      setSeparatingStatus('');
    }
  }

  async function handleSeparate() {
    setIsSeparating(true);
    try {
      const stems = await separateSongWithLocalServer({
        song,
        serverUrl: separatorUrl,
        onStatus: setSeparatingStatus,
      });
      markSeparated(song.id, stems);
      Alert.alert('Pronto!', 'Instrumentos separados. O mixer ja esta ativo.');
    } catch (e) {
      console.log('Erro na separacao local:', e);
      Alert.alert(
        'Separador local indisponivel',
        `${e.message}\n\nNo celular fisico, use o IP do seu PC, por exemplo: http://192.168.3.10:8765`
      );
    } finally {
      setIsSeparating(false);
      setSeparatingStatus('');
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Feather name="chevron-left" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
          <Text style={styles.headerLabel}>TOCANDO AGORA</Text>
          <View style={{ width: 32 }} />
        </View>

        <Text style={styles.songTitle} numberOfLines={2}>{song.name}</Text>
        <Text style={styles.songSub}>Mesa de instrumentos</Text>

        {!song.separated ? (
          <View style={styles.separateBox}>
            <Feather name="git-merge" size={36} color={colors.accentMid} />
            <Text style={styles.separateTitle}>Separar instrumentos</Text>
            <Text style={styles.separateBody}>Sem API paga: rode o separador local no PC e o Musick cria vocal, bateria, baixo, guitarra e outros.</Text>
            <TextInput
              style={styles.serverInput}
              value={separatorUrl}
              onChangeText={setSeparatorUrl}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="http://IP_DO_PC:8765"
              placeholderTextColor={colors.textMuted}
            />
            {separatingStatus ? <Text style={styles.separatingStatus}>{separatingStatus}</Text> : null}
            <TouchableOpacity style={styles.separateBtn} onPress={handleSeparate} disabled={isSeparating}>
              {isSeparating ? <ActivityIndicator color="#fff" /> : <Text style={styles.separateBtnText}>Separar agora</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.importStemsBtn} onPress={handleImportStems} disabled={isSeparating}>
              <Text style={styles.importStemsText}>Importar stems prontos</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.mixerCard}>
            <TouchableOpacity style={styles.originalBtn} onPress={playOriginal}>
              <Feather name="headphones" size={14} color={activeStem === 'original' ? '#fff' : colors.accent} />
              <Text style={[styles.originalText, activeStem === 'original' && styles.originalTextActive]}>Original</Text>
            </TouchableOpacity>
            <View style={styles.mixerRow}>
              {Object.entries(stemMeta).map(([key, meta]) => (
                <TouchableOpacity key={key} style={styles.stemCol} onPress={() => playStem(key)}>
                  <View style={styles.stemIconBox}>
                    <Feather name={meta.icon} size={14} color={activeStem === key ? '#fff' : colors.accent} />
                  </View>
                  <View style={styles.verticalTrack}>
                    <View style={[styles.verticalFill, { height: `${stemVolumes[key]}%` }]} />
                  </View>
                  <Text style={styles.stemLabel}>{meta.label}</Text>
                  <Text style={styles.stemValue}>{stemVolumes[key]}</Text>
                  {song.stems?.[key] ? <Text style={styles.stemLoaded}>OK</Text> : <Text style={styles.stemMissing}>--</Text>}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        <View style={{ flex: 1 }} />

        <Slider
          style={{ width: '100%' }}
          minimumValue={0}
          maximumValue={duration || 1}
          value={position}
          minimumTrackTintColor={colors.accent}
          maximumTrackTintColor={colors.surfaceAlt}
          thumbTintColor={colors.accent}
          onSlidingComplete={(v) => seekTo(v)}
        />
        <View style={styles.timeRow}>
          <Text style={styles.timeText}>{formatTime(position)}</Text>
          <Text style={styles.timeText}>{formatTime(duration)}</Text>
        </View>

        <View style={styles.controls}>
          <TouchableOpacity style={styles.plusBtn} onPress={() => setShowModal(true)}>
            <Feather name="plus" size={18} color={colors.accent} />
          </TouchableOpacity>
          <TouchableOpacity onPress={goToPrevious} disabled={!hasPrevious}>
            <Feather name="skip-back" size={20} color={hasPrevious ? colors.textSecondary : colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity onPress={skipBack10}>
            <Feather name="rewind" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.playBtn} onPress={togglePlay}>
            <Feather name={isPlaying ? 'pause' : 'play'} size={26} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity onPress={skipForward10}>
            <Feather name="fast-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={goToNext} disabled={!hasNext}>
            <Feather name="skip-forward" size={20} color={hasNext ? colors.textSecondary : colors.textMuted} />
          </TouchableOpacity>
          <View style={{ width: 36 }} />
        </View>
      </View>

      <Modal visible={showModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Mais configuracoes</Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Feather name="x" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.loopPanel}>
                <Text style={styles.loopTitle}>Loop</Text>
                <TouchableOpacity
                  style={[styles.loopPointBtn, loopRange.start != null && styles.loopPointBtnActive]}
                  onPress={markLoopStart}
                >
                  <Text style={[styles.loopPointText, loopRange.start != null && styles.loopPointTextActive]}>A</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.loopPointBtn, loopRange.end != null && styles.loopPointBtnActive]}
                  onPress={markLoopEnd}
                >
                  <Text style={[styles.loopPointText, loopRange.end != null && styles.loopPointTextActive]}>B</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.loopIconBtn, loopRange.enabled && styles.loopIconBtnActive]}
                  onPress={toggleLoop}
                >
                  <Feather name="repeat" size={18} color={loopRange.enabled ? '#fff' : colors.accent} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.loopIconBtn} onPress={clearLoopRange}>
                  <Feather name="x" size={20} color={colors.accent} />
                </TouchableOpacity>
              </View>
              <View style={styles.loopInfoRow}>
                <Text style={styles.loopInfoText}>A {loopRange.start == null ? '--:--' : formatTime(loopRange.start)}</Text>
                <Text style={styles.loopInfoText}>B {loopRange.end == null ? '--:--' : formatTime(loopRange.end)}</Text>
              </View>

              <View style={styles.modalControl}>
                <View style={styles.modalLabelRow}>
                  <Text style={styles.modalLabel}>Velocidade</Text>
                  <Text style={styles.modalValue}>{tempo.toFixed(2)}x</Text>
                </View>
                <Slider style={{ width: '100%' }} minimumValue={0.75} maximumValue={1.5}
                  value={tempo} minimumTrackTintColor={colors.accent}
                  maximumTrackTintColor={colors.borderLight} thumbTintColor={colors.accent}
                  onValueChange={setTempo}
                  onSlidingComplete={handleTempoChange} />
                <View style={styles.rangeRow}>
                  <Text style={styles.rangeText}>0.75x</Text>
                  <Text style={styles.rangeText}>1.5x</Text>
                </View>
                <Text style={styles.hintText}>Modo qualidade: preserva melhor o tom da musica.</Text>
              </View>

              <View style={styles.modalControl}>
                <View style={styles.modalLabelRow}>
                  <Text style={styles.modalLabel}>Tom</Text>
                  <Text style={styles.modalValue}>{pitch > 0 ? `+${pitch}` : pitch} semitons</Text>
                </View>
                <Slider style={{ width: '100%' }} minimumValue={-12} maximumValue={12} step={1}
                  value={pitch} minimumTrackTintColor={colors.accent}
                  maximumTrackTintColor={colors.borderLight} thumbTintColor={colors.accent}
                  onValueChange={setPitch} />
                <View style={styles.rangeRow}>
                  <Text style={styles.rangeText}>-12</Text>
                  <Text style={styles.rangeText}>+12</Text>
                </View>
                <Text style={styles.hintText}>Previa visual. O ajuste real de tom entra na etapa nativa de audio.</Text>
              </View>

              <View style={styles.modalControl}>
                <View style={styles.modalLabelRow}>
                  <Text style={styles.modalLabel}>Reverb</Text>
                  <Text style={styles.modalValue}>{Math.round(reverb)}%</Text>
                </View>
                <Slider style={{ width: '100%' }} minimumValue={0} maximumValue={100}
                  value={reverb} minimumTrackTintColor={colors.accent}
                  maximumTrackTintColor={colors.borderLight} thumbTintColor={colors.accent}
                  onValueChange={setReverbVal}
                  onSlidingComplete={handleReverbChange} />
                <View style={styles.rangeRow}>
                  <Text style={styles.rangeText}>0%</Text>
                  <Text style={styles.rangeText}>100%</Text>
                </View>
                <Text style={styles.hintText}>Ambiencia curta, sem eco longo.</Text>
              </View>

              <View style={styles.modalControl}>
                <View style={styles.modalLabelRow}>
                  <Text style={styles.modalLabel}>Bass Boost</Text>
                  <Text style={styles.modalValue}>{Math.round(localBassBoost)}%</Text>
                </View>
                <Slider style={{ width: '100%' }} minimumValue={0} maximumValue={100}
                  value={localBassBoost} minimumTrackTintColor={colors.bass}
                  maximumTrackTintColor={colors.borderLight} thumbTintColor={colors.bass}
                  onValueChange={setLocalBassBoost}
                  onSlidingComplete={handleBassBoostChange} />
                <View style={styles.rangeRow}>
                  <Text style={styles.rangeText}>0%</Text>
                  <Text style={styles.rangeText}>100%</Text>
                </View>
                <Text style={styles.hintText}>Melhor com instrumentos separados: reforca o baixo real. Sem stems, usa reforco leve na musica original.</Text>
              </View>

              {song.separated ? (
                <View style={styles.modalControl}>
                  <Text style={styles.modalLabel}>Volumes dos instrumentos</Text>
                  {Object.entries(stemMeta).map(([key, meta]) => (
                    <View key={key} style={styles.stemSliderRow}>
                      <Text style={styles.stemSliderLabel}>{meta.label}</Text>
                      <Slider style={styles.stemSlider} minimumValue={0} maximumValue={100}
                        value={stemVolumes[key]} minimumTrackTintColor={colors.accent}
                        maximumTrackTintColor={colors.borderLight} thumbTintColor={colors.accent}
                        onValueChange={(value) => updateStemVolume(key, value)} />
                      <Text style={styles.stemSliderValue}>{Math.round(stemVolumes[key])}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1, paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  backBtn: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  headerLabel: { color: colors.textSecondary, fontSize: 11, fontWeight: '600', letterSpacing: 2 },
  songTitle: { color: colors.textPrimary, fontSize: 20, fontWeight: '700', textAlign: 'center', marginBottom: 4 },
  songSub: { color: colors.accent, fontSize: 12, textAlign: 'center', marginBottom: 20 },
  separateBox: { alignItems: 'center', marginTop: 32, gap: 10, paddingHorizontal: 16 },
  separateTitle: { color: colors.textPrimary, fontSize: 17, fontWeight: '600', marginTop: 8 },
  separateBody: { color: colors.textSecondary, fontSize: 13, textAlign: 'center', lineHeight: 20 },
  serverInput: { width: '100%', color: colors.textPrimary, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontSize: 13 },
  separatingStatus: { color: colors.accent, fontSize: 12, textAlign: 'center', fontStyle: 'italic' },
  separateBtn: { backgroundColor: colors.accent, borderRadius: 30, paddingVertical: 13, paddingHorizontal: 40, marginTop: 8 },
  separateBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  importStemsBtn: { paddingVertical: 8, paddingHorizontal: 10 },
  importStemsText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  mixerCard: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 16 },
  originalBtn: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.accent, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7, marginBottom: 14 },
  originalText: { color: colors.accent, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  originalTextActive: { color: '#fff' },
  mixerRow: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end', height: 160 },
  stemCol: { alignItems: 'center', gap: 6, flex: 1 },
  stemIconBox: { width: 30, height: 30, borderRadius: 8, backgroundColor: colors.accentLight, alignItems: 'center', justifyContent: 'center' },
  verticalTrack: { width: 6, flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: 3, justifyContent: 'flex-end' },
  verticalFill: { width: 6, backgroundColor: colors.accent, borderRadius: 3 },
  stemLabel: { color: colors.textMuted, fontSize: 7, fontWeight: '700', letterSpacing: 0.5 },
  stemValue: { color: colors.accent, fontSize: 10, fontWeight: '600' },
  stemLoaded: { color: colors.textSecondary, fontSize: 8, fontWeight: '700' },
  stemMissing: { color: colors.textMuted, fontSize: 8, fontWeight: '700' },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  timeText: { color: colors.textSecondary, fontSize: 11 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  plusBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  playBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.7)' },
  modalCard: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, borderTopWidth: 1, borderColor: colors.border, maxHeight: '80%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  modalTitle: { color: colors.textPrimary, fontSize: 16, fontWeight: '600' },
  loopPanel: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, marginBottom: 4 },
  loopTitle: { flex: 1, color: colors.textPrimary, fontSize: 17, fontWeight: '600' },
  loopPointBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accentLight, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  loopPointBtnActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  loopPointText: { color: colors.accent, fontSize: 18, fontWeight: '800' },
  loopPointTextActive: { color: '#fff' },
  loopIconBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accentLight, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  loopIconBtnActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  loopInfoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 14, marginBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  loopInfoText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  modalControl: { marginBottom: 20 },
  modalLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  modalLabel: { color: colors.textPrimary, fontSize: 14 },
  modalValue: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  rangeRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  rangeText: { color: colors.textMuted, fontSize: 11 },
  hintText: { color: colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: 8 },
  disabledControl: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.accentLight, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: colors.border },
  disabledControlText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  stemSliderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  stemSliderLabel: { color: colors.textSecondary, fontSize: 10, fontWeight: '700', width: 56 },
  stemSlider: { flex: 1 },
  stemSliderValue: { color: colors.accent, fontSize: 11, fontWeight: '700', width: 28, textAlign: 'right' },
  comingSoon: { backgroundColor: colors.accentLight, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: colors.border },
  comingSoonText: { color: colors.textSecondary, fontSize: 12, textAlign: 'center' },
});
