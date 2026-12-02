import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { TempleMap } from '../../components/TempleMap';
import { toGeoJSON } from '../../components/templeMapStyle';
import {
  RELIGION_COLORS,
  RELIGION_OPTIONS,
  SOURCES_NOTE,
  TempleDetail,
  TempleFilters,
  useTempleFilters,
} from '../../components/temples';
import { Card, PageHeader } from '../../components/ui';
import { MapView, useTempleBounds, useTempleMap } from '../../lib/queries';
import { colors, fonts, radii, type } from '../../theme';

// Templos — Mapa: agrupamentos com contagem de longe, pinos coloridos pela religião de perto.
export function TemplesMapWeb() {
  const { filter } = useTempleFilters();
  const { width, height } = useWindowDimensions();
  const narrow = width < 700;
  const [view, setView] = useState<MapView | null>(null);
  const [detail, setDetail] = useState<number | null>(null);

  const bounds = useTempleBounds(filter.uf, filter.city);
  const map = useTempleMap(view, filter.religion);
  const data = useMemo(() => toGeoJSON(map.data?.clusters, map.data?.points), [map.data]);

  const visible = map.data?.points
    ? map.data.points.length
    : (map.data?.clusters ?? []).reduce((sum, c) => sum + c.count, 0);

  return (
    <View style={{ gap: 20 }}>
      <PageHeader eyebrow="Templos" title="Mapa de templos" />
      <Card style={{ gap: 16 }}>
        <TempleFilters compact={narrow} />
      </Card>

      <View style={[styles.mapBox, { height: narrow ? Math.max(420, height * 0.62) : 600 }]}>
        <TempleMap data={data} bounds={bounds.data ?? null} onViewChange={setView} onSelect={setDetail} />
        <View style={styles.status} pointerEvents="none">
          {map.isFetching ? <ActivityIndicator size="small" color={colors.gold} /> : null}
          <Text style={styles.statusText}>
            {visible.toLocaleString('pt-BR')} {visible === 1 ? 'templo' : 'templos'} nesta área
            {map.data?.clusters ? ' · aproxime para ver cada um' : ''}
            {map.data?.truncated ? ' · mostrando parte; aproxime mais' : ''}
          </Text>
        </View>
      </View>

      <View style={styles.legend}>
        {RELIGION_OPTIONS.filter((o) => o.key !== 'todas').map((o) => (
          <View key={o.key} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: RELIGION_COLORS[o.key] }]} />
            <Text style={styles.legendText}>{o.label}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.meta}>{SOURCES_NOTE}</Text>
      <TempleDetail id={detail} onClose={() => setDetail(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  mapBox: {
    borderRadius: radii.card,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.sand,
  },
  status: {
    position: 'absolute',
    left: 12,
    top: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,253,249,0.94)',
    maxWidth: '80%',
  },
  statusText: { fontFamily: fonts.medium, fontSize: 13, color: colors.navy },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: '#FFFFFF' },
  legendText: { fontFamily: fonts.regular, fontSize: 13, color: colors.text },
  meta: { ...type.meta, color: colors.muted },
});
