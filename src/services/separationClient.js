const STEM_KEYS = ['vocals', 'drums', 'bass', 'guitar', 'other'];

function guessAudioType(fileName = '') {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.flac')) return 'audio/flac';
  return 'audio/*';
}

function joinUrl(baseUrl, path) {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export async function separateSongWithLocalServer({ song, serverUrl, onStatus }) {
  const baseUrl = serverUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('Informe o endereco do servidor local.');
  }

  onStatus?.('Enviando musica para o separador local...');

  const body = new FormData();
  body.append('file', {
    uri: song.uri,
    name: song.name || 'musick-track.m4a',
    type: guessAudioType(song.name),
  });

  const response = await fetch(`${baseUrl}/separate`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body,
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || 'O separador local nao conseguiu processar essa musica.');
  }

  onStatus?.('Preparando mixer de instrumentos...');

  const stems = {};
  STEM_KEYS.forEach((key) => {
    const uri = joinUrl(baseUrl, payload?.stems?.[key]);
    if (!uri) return;
    stems[key] = {
      name: `${key}.wav`,
      uri,
      volume: key === 'other' ? 50 : 80,
    };
  });

  if (Object.keys(stems).length === 0) {
    throw new Error('A separacao terminou, mas nenhum instrumento foi retornado.');
  }

  return stems;
}
