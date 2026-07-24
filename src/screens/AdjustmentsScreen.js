import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView } from 'react-native';
import Slider from '@react-native-community/slider';
import { Feather } from '@expo/vector-icons';
import { colors } from '../theme/theme';
import { useLibrary } from '../context/LibraryContext';

export default function AdjustmentsScreen({ navigation }) {
  const { bassBoost: savedBassBoost, setBassBoostLevel, setRate } = useLibrary();
  const [tempo, setTempo] = useState(1.0);
  const [pitch, setPitch] = useState(0);
  const [bassBoost, setBassBoost] = useState(savedBassBoost);

  async function handleTempoChange(value) {
    await setRate(value);
  }

  async function handleBassBoostChange(value) {
    await setBassBoostLevel(value);
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Feather name="x" size={22} color={colors.textSecondary} />
        </TouchableOpacity>
        <Text style={styles.title}>Ajustes</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={styles.control}>
        <View style={styles.labelRow}>
          <Text style={styles.label}>Tempo</Text>
          <Text style={styles.value}>{(tempo * 100).toFixed(0)}%</Text>
        </View>
        <Slider style={{ width: '100%' }} minimumValue={0.75} maximumValue={1.5} value={tempo}
          minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.surfaceAlt}
          thumbTintColor="#fff" onValueChange={setTempo} onSlidingComplete={handleTempoChange} />
        <View style={styles.rangeRow}>
          <Text style={styles.rangeText}>0.75x</Text>
          <Text style={styles.rangeText}>1.5x</Text>
        </View>
      </View>

      <View style={styles.control}>
        <View style={styles.labelRow}>
          <Text style={styles.label}>Tom</Text>
          <Text style={styles.value}>{pitch > 0 ? `+${pitch}` : pitch} semitons</Text>
        </View>
        <Slider style={{ width: '100%' }} minimumValue={-12} maximumValue={12} step={1} value={pitch}
          minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.surfaceAlt}
          thumbTintColor="#fff" onValueChange={setPitch} />
        <View style={styles.rangeRow}>
          <Text style={styles.rangeText}>-12</Text>
          <Text style={styles.rangeText}>+12</Text>
        </View>
      </View>

      <View style={styles.control}>
        <View style={styles.labelRow}>
          <Text style={styles.label}>Bass Boost</Text>
          <Text style={styles.value}>{Math.round(bassBoost)}%</Text>
        </View>
        <Slider style={{ width: '100%' }} minimumValue={0} maximumValue={100} value={bassBoost}
          minimumTrackTintColor={colors.bass} maximumTrackTintColor={colors.surfaceAlt}
          thumbTintColor="#fff" onValueChange={setBassBoost} onSlidingComplete={handleBassBoostChange} />
        <View style={styles.rangeRow}>
          <Text style={styles.rangeText}>0%</Text>
          <Text style={styles.rangeText}>100%</Text>
        </View>
        <Text style={styles.hint}>Melhor depois de separar instrumentos, porque reforca o stem de baixo.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 18 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, marginBottom: 32 },
  title: { color: '#fff', fontSize: 15, fontWeight: '500' },
  control: { marginBottom: 32 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  label: { color: '#fff', fontSize: 14 },
  value: { color: colors.textSecondary, fontSize: 13 },
  rangeRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  rangeText: { color: colors.textMuted, fontSize: 11 },
  hint: { color: colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: 8 },
});
