import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../../components/Button';
import { TempleMap } from '../../components/TempleMap';
import { BRAZIL_BOUNDS, Bounds, STATE_BOUNDS, STATE_NAMES, labelsData, templesData } from '../../components/templeMapStyle';
import {
  RELIGION_COLORS,
  RELIGION_OPTIONS,
  SOURCES_NOTE,
  TempleDetail,
  TempleFilters,
  count,
  useTempleFilters,
} from '../../components/temples';
import { Card, PageHeader } from '../../components/ui';
import { MapView, useTempleBounds, useTempleMap, useTempleStates } from '../../lib/queries';
import { colors, fonts, radii, type } from '../../theme';

// Templos — Mapa do Brasil: escolha um estado (tocando no mapa ou no filtro) para ver os templos dele.
export function TemplesMapWeb() {
  const { filter, setFilter } = useTempleFilters();
  const { width, height } = useWindowDimensions();
  const narrow = width < 700;
  const [view, setView] = useState<MapView | null>(null);
  const [detail, setDetail] = useState<number | null>(null);

  const states = useTempleStates(filter.religion);
  const counts = useMemo(() => Object.fromEntries((states.data ?? []).map((s) => [s.uf, s.count])), [states.data]);
  const labels = useMemo(() => labelsData(counts, filter.uf), [counts, filter.uf]);

  const map = useTempleMap(view, filter);
  const temples = useMemo(
    () => (filter.uf ? templesData(map.data?.clusters, map.data?.points) : templesData()),
    [map.data, filter.uf]
  );

  // Enquadra: cidade (limites vindos da API) > estado (contorno) > Brasil
  const cityBounds = useTempleBounds(filter.city ? filter.uf : null, filter.city);
  const fitTo: Bounds =
    (filter.city && cityBounds.data) || (filter.uf && STATE_BOUNDS[filter.uf]) || BRAZIL_BOUNDS;

  const visible = map.data?.points
    ? map.data.points.length
    : (map.data?.clusters ?? []).reduce((sum, c) => sum + c.count, 0);

  return (
    <View style={{ gap: 20 }}>
      <PageHeader eyebrow="Templos" title="Mapa de templos" />
      <Card style={{ gap: 16 }}>
        <TempleFilters compact={narrow} />
      </Card>

      <View style={styles.bar}>
        {filter.uf ? (
          <>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Text style={styles.barTitle}>{STATE_NAMES[filter.uf] ?? filter.uf}</Text>
              <Text style={styles.meta}>
                {counts[filter.uf] !== undefined ? `${count(counts[filter.uf])} no estado` : ''}
                {view && map.data ? ` · ${visible.toLocaleString('pt-BR')} nesta área` : ''}
                {map.data?.clusters ? ' · aproxime para ver cada templo' : ''}
                {map.data?.truncated ? ' · mostrando parte; aproxime mais' : ''}
              </Text>
            </View>
            {map.isFetching ? <ActivityIndicator size="small" color={colors.gold} /> : null}
            <Button
              title="Ver o Brasil"
              size="sm"
              variant="tertiary"
              icon={<Ionicons name="arrow-back" size={14} color={colors.navy} />}
              onPress={() => setFilter({ uf: null })}
            />
          </>
        ) : (
          <View style={styles.hint}>
            <Ionicons name="hand-left-outline" size={18} color={colors.goldText} />
            <Text style={styles.hintText}>Toque em um estado para ver os templos dele.</Text>
          </View>
        )}
      </View>

      <View style={[styles.mapBox, { height: narrow ? Math.max(420, Math.round(height * 0.62)) : 620 }]}>
        <TempleMap
          selectedUf={filter.uf}
          temples={temples}
          labels={labels}
          fitTo={fitTo}
          onViewChange={setView}
          onSelectState={(uf) => setFilter({ uf })}
          onSelectTemple={setDetail}
        />
      </View>

      {filter.uf ? (
        <View style={styles.legend}>
          {RELIGION_OPTIONS.filter((o) => o.key !== 'todas').map((o) => (
            <View key={o.key} style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: RELIGION_COLORS[o.key] }]} />
              <Text style={styles.legendText}>{o.label}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={styles.meta}>{SOURCES_NOTE}</Text>
      <TempleDetail id={detail} onClose={() => setDetail(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, minHeight: 44 },
  barTitle: { fontFamily: fonts.serif, fontSize: 22, color: colors.title },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.peach,
  },
  hintText: { fontFamily: fonts.medium, fontSize: 14, color: colors.tagText },
  mapBox: {
    borderRadius: radii.card,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.background,
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: '#FFFFFF' },
  legendText: { fontFamily: fonts.regular, fontSize: 13, color: colors.text },
  meta: { ...type.meta, color: colors.muted },
});
