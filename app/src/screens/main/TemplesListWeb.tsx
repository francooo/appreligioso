import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../../components/Button';
import {
  SOURCES_NOTE,
  TempleCard,
  TempleDetail,
  TempleFilters,
  count,
  useTempleFilters,
} from '../../components/temples';
import { Card, PageHeader } from '../../components/ui';
import { useTempleCities, useTempleList, useTempleStates } from '../../lib/queries';
import { colors, fonts, radii, type } from '../../theme';

// Templos — Lista por estado → cidade, com filtro de religião e busca por nome.
export function TemplesListWeb() {
  const { filter, setFilter } = useTempleFilters();
  const { width } = useWindowDimensions();
  const narrow = width < 700;
  const [detail, setDetail] = useState<number | null>(null);

  // A busca só dispara depois de uma pausa na digitação
  const [typed, setTyped] = useState(filter.q);
  useEffect(() => {
    const t = setTimeout(() => setFilter({ q: typed }), 400);
    return () => clearTimeout(t);
  }, [typed]); // eslint-disable-line react-hooks/exhaustive-deps

  const states = useTempleStates(filter.religion);
  const cities = useTempleCities(filter.uf, filter.religion);
  const list = useTempleList(filter);
  const temples = list.data?.pages.flatMap((p) => p.temples) ?? [];
  const searching = filter.q.trim().length >= 3;

  const total = filter.city
    ? cities.data?.find((c) => c.code === filter.city)?.count
    : filter.uf
      ? states.data?.find((s) => s.uf === filter.uf)?.count
      : undefined;
  const place = filter.city
    ? `${cities.data?.find((c) => c.code === filter.city)?.name ?? ''} · ${filter.uf}`
    : states.data?.find((s) => s.uf === filter.uf)?.name;

  return (
    <View style={{ gap: 24 }}>
      <PageHeader eyebrow="Templos" title="Templos religiosos" />

      <Card style={{ gap: 16 }}>
        <TempleFilters compact={narrow} />
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={colors.muted} />
          <TextInput
            value={typed}
            onChangeText={setTyped}
            placeholder={filter.uf ? 'Buscar pelo nome do templo…' : 'Buscar pelo nome em todo o Brasil…'}
            placeholderTextColor={colors.placeholder}
            style={styles.searchInput}
            accessibilityLabel="Buscar templo pelo nome"
          />
          {typed ? (
            <Pressable onPress={() => setTyped('')} hitSlop={8} accessibilityLabel="Limpar busca">
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </Card>

      {!filter.uf && !searching ? (
        <View style={{ gap: 12 }}>
          <Text style={styles.section}>Escolha um estado</Text>
          {states.isLoading ? (
            <ActivityIndicator color={colors.gold} />
          ) : (
            <View style={styles.grid}>
              {(states.data ?? []).map((s) => (
                <Pressable
                  key={s.uf}
                  onPress={() => setFilter({ uf: s.uf })}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.state, narrow && styles.stateNarrow, pressed && { opacity: 0.85 }]}
                >
                  <Text style={styles.stateUf}>{s.uf}</Text>
                  <Text style={styles.stateName} numberOfLines={1}>
                    {s.name}
                  </Text>
                  <Text style={styles.meta}>{count(s.count)}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Text style={styles.section}>
            {searching ? `Resultados para “${filter.q.trim()}”` : place}
            {total !== undefined && !searching ? <Text style={styles.meta}>  {count(total)}</Text> : null}
          </Text>

          {list.isLoading ? (
            <ActivityIndicator color={colors.gold} />
          ) : list.isError ? (
            <Text style={styles.meta}>{list.error.message}</Text>
          ) : temples.length === 0 ? (
            <Text style={styles.meta}>Nenhum templo encontrado com esses filtros.</Text>
          ) : (
            <>
              {temples.map((t) => (
                <TempleCard key={t.id} temple={t} onPress={() => setDetail(t.id)} />
              ))}
              {list.hasNextPage ? (
                <Button
                  title="Carregar mais"
                  variant="tertiary"
                  loading={list.isFetchingNextPage}
                  onPress={() => list.fetchNextPage()}
                  style={{ alignSelf: 'center' }}
                />
              ) : null}
            </>
          )}
        </View>
      )}

      <Text style={styles.meta}>{SOURCES_NOTE}</Text>
      <TempleDetail id={detail} onClose={() => setDetail(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radii.field,
    backgroundColor: colors.white,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.navy,
    outlineStyle: 'none',
  } as object,
  section: { fontFamily: fonts.serif, fontSize: 22, color: colors.title },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  state: {
    width: 200,
    flexGrow: 1,
    gap: 4,
    padding: 16,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.paper,
  },
  stateNarrow: { width: '45%' },
  stateUf: { fontFamily: fonts.semibold, fontSize: 13, letterSpacing: 1.5, color: colors.goldText },
  stateName: { fontFamily: fonts.serif, fontSize: 18, color: colors.title },
  meta: { ...type.meta, color: colors.muted },
});
