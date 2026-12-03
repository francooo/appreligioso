import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AudioStatus, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { colors, fonts } from '../theme';

/**
 * Um player por tela: tocar outra oração troca o áudio (nunca duas ao mesmo tempo).
 * Funciona na web (HTMLAudio) e no celular (expo-audio nativo).
 */
export function usePrayerAudio() {
  const player = useAudioPlayer(null, { updateInterval: 500 });
  const status = useAudioPlayerStatus(player);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    // iPhone no modo silencioso: oração é conteúdo principal, deve tocar.
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  const ended = status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration - 0.3);

  function toggle(next: string) {
    if (next !== url) {
      player.replace({ uri: next });
      setUrl(next);
      player.play();
      return;
    }
    if (status.playing) return player.pause();
    if (ended) player.seekTo(0);
    player.play();
  }

  return {
    url,
    status,
    toggle,
    isPlaying: (u: string | null | undefined) => !!u && u === url && status.playing,
    isActive: (u: string | null | undefined) => !!u && u === url,
  };
}

export function formatTime(s: number) {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** Barra de progresso + tempo do áudio que está tocando. */
export function AudioProgress({ status, fallbackDuration, dark }: { status: AudioStatus; fallbackDuration?: number | null; dark?: boolean }) {
  const duration = status.duration || fallbackDuration || 0;
  const pct = duration ? Math.min(100, (status.currentTime / duration) * 100) : 0;
  return (
    <View style={{ gap: 6, flex: 1 }}>
      <View style={[styles.track, dark && styles.trackDark]}>
        <View style={[styles.fill, { width: `${pct}%` }]} />
      </View>
      <Text style={[styles.time, dark && styles.timeDark]}>
        {status.isBuffering && !status.playing ? 'Carregando…' : `${formatTime(status.currentTime)} / ${formatTime(duration)}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 4, borderRadius: 2, backgroundColor: colors.divider, overflow: 'hidden' },
  trackDark: { backgroundColor: 'rgba(255,255,255,0.18)' },
  fill: { height: 4, backgroundColor: colors.gold },
  time: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  timeDark: { color: colors.navyTextLight },
});
