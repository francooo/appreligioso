import { ReactNode, createContext, useContext, useMemo, useState } from 'react';
import { FlatList, Linking, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Temple } from '../lib/api';
import { TempleFilter, useSaved, useTemple, useTempleCities, useTempleStates, useToggleSaved, useTraditionKey } from '../lib/queries';
import { shareText } from '../lib/share';
import { colors, fonts, radii, shadows, type } from '../theme';
import { Button } from './Button';
import { useToast } from './Toast';
import { Chip, Eyebrow } from './ui';

// Peças da área "Templos": filtros compartilhados entre Mapa e Lista, seletor com busca,
// card e detalhe do templo. Servem web e celular.

export const RELIGION_OPTIONS = [
  { key: 'todas', label: 'Todas' },
  { key: 'catolica', label: 'Católica' },
  { key: 'evangelica', label: 'Evangélica' },
  { key: 'espirita', label: 'Espírita' },
  { key: 'matriz_africana', label: 'Matriz africana' },
  { key: 'judaica', label: 'Judaica' },
  { key: 'islamica', label: 'Islâmica' },
  { key: 'budista', label: 'Budista' },
  { key: 'outras', label: 'Outras' },
  { key: 'nao_identificada', label: 'Não identificada' },
] as const;

/** Cor do pino de cada religião no mapa. */
export const RELIGION_COLORS: Record<string, string> = {
  catolica: '#1E3A5F',
  evangelica: '#3E8B6A',
  espirita: '#6B5CA5',
  matriz_africana: '#B4533C',
  judaica: '#2F6FB0',
  islamica: '#1F7A72',
  budista: '#D98A3A',
  outras: '#8A7F72',
  nao_identificada: '#A3A7AE',
};

export const SOURCES_NOTE =
  'Fontes: IBGE, CNEFE/Censo 2022; Receita Federal, CNPJ (nov/2026). Nomes e religião são estimados a partir dos registros e podem conter imprecisões.';

// ---------- filtros compartilhados (Mapa e Lista) ----------
type Ctx = { filter: TempleFilter; setFilter: (patch: Partial<TempleFilter>) => void };
const FilterContext = createContext<Ctx | null>(null);

export function TempleFiltersProvider({ children }: { children: ReactNode }) {
  const tradition = useTraditionKey();
  const initialReligion = RELIGION_OPTIONS.some((o) => o.key === tradition) ? tradition : 'todas';
  const [filter, setState] = useState<TempleFilter>({ uf: null, city: null, religion: initialReligion, q: '' });
  const value = useMemo<Ctx>(
    () => ({
      filter,
      setFilter: (patch) =>
        setState((f) => ({
          ...f,
          ...patch,
          // Trocar de estado limpa a cidade
          ...(patch.uf !== undefined && patch.uf !== f.uf && patch.city === undefined ? { city: null } : {}),
        })),
    }),
    [filter]
  );
  return <FilterContext.Provider value={value}>{children}</FilterContext.Provider>;
}

export function useTempleFilters() {
  const ctx = useContext(FilterContext);
  if (!ctx) throw new Error('useTempleFilters precisa de <TempleFiltersProvider>.');
  return ctx;
}

/** Estado, cidade e religião (a busca por nome fica na Lista). */
export function TempleFilters({ compact = false }: { compact?: boolean }) {
  const { filter, setFilter } = useTempleFilters();
  const states = useTempleStates(filter.religion);
  const cities = useTempleCities(filter.uf, filter.religion);
  const stateName = states.data?.find((s) => s.uf === filter.uf)?.name;
  const cityName = cities.data?.find((c) => c.code === filter.city)?.name;

  return (
    <View style={{ gap: 12 }}>
      <View style={[styles.selects, compact && { flexWrap: 'wrap' }]}>
        <Select
          label="Estado"
          value={stateName ?? null}
          placeholder="Todos os estados"
          loading={states.isLoading}
          options={(states.data ?? []).map((s) => ({ key: s.uf, label: s.name, meta: count(s.count) }))}
          onChange={(uf) => setFilter({ uf })}
          clearLabel="Todos os estados"
        />
        <Select
          label="Cidade"
          value={cityName ?? null}
          placeholder={filter.uf ? 'Todas as cidades' : 'Escolha um estado'}
          disabled={!filter.uf}
          loading={cities.isLoading}
          options={(cities.data ?? []).map((c) => ({ key: String(c.code), label: c.name, meta: count(c.count) }))}
          onChange={(code) => setFilter({ city: code ? Number(code) : null })}
          clearLabel="Todas as cidades"
        />
      </View>
      <View style={styles.pills}>
        {RELIGION_OPTIONS.map((o) => (
          <Chip key={o.key} label={o.label} active={filter.religion === o.key} onPress={() => setFilter({ religion: o.key })} />
        ))}
      </View>
    </View>
  );
}

export const count = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'templo' : 'templos'}`;

// ---------- seletor com busca (modal) ----------
type Option = { key: string; label: string; meta?: string };

function Select({
  label,
  value,
  placeholder,
  options,
  onChange,
  clearLabel,
  disabled,
  loading,
}: {
  label: string;
  value: string | null;
  placeholder: string;
  options: Option[];
  onChange: (key: string | null) => void;
  clearLabel: string;
  disabled?: boolean;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const filtered = useMemo(() => options.filter((o) => norm(o.label).includes(norm(q.trim()))), [options, q]);

  const choose = (key: string | null) => {
    onChange(key);
    setOpen(false);
    setQ('');
  };

  return (
    <View style={{ flex: 1, minWidth: 200, gap: 6 }}>
      <Text style={styles.selectLabel}>{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ?? placeholder}`}
        style={[styles.select, disabled && { opacity: 0.5 }]}
      >
        <Text style={[styles.selectText, !value && { color: colors.placeholder }]} numberOfLines={1}>
          {value ?? placeholder}
        </Text>
        <Ionicons name="chevron-down" size={16} color={colors.muted} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>{label}</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityLabel="Fechar">
                <Ionicons name="close" size={22} color={colors.navy} />
              </Pressable>
            </View>
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder={`Buscar ${label.toLowerCase()}…`}
              placeholderTextColor={colors.placeholder}
              style={styles.search}
              autoFocus={Platform.OS === 'web'}
            />
            <FlatList
              data={filtered}
              keyExtractor={(o) => o.key}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                !q ? (
                  <Pressable style={styles.option} onPress={() => choose(null)}>
                    <Text style={[styles.optionText, { fontFamily: fonts.medium }]}>{clearLabel}</Text>
                  </Pressable>
                ) : undefined
              }
              ListEmptyComponent={<Text style={styles.empty}>{loading ? 'Carregando…' : 'Nada encontrado.'}</Text>}
              renderItem={({ item }) => (
                <Pressable style={styles.option} onPress={() => choose(item.key)}>
                  <Text style={styles.optionText}>{item.label}</Text>
                  {item.meta ? <Text style={styles.optionMeta}>{item.meta}</Text> : null}
                </Pressable>
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

// ---------- card e detalhe ----------
export function ReligionTag({ religion, label }: { religion: string; label: string }) {
  return (
    <View style={styles.tag}>
      <View style={[styles.dot, { backgroundColor: RELIGION_COLORS[religion] ?? colors.muted }]} />
      <Text style={styles.tagText}>{label}</Text>
    </View>
  );
}

export function TempleCard({ temple: t, onPress }: { temple: Temple; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}>
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={styles.cardTitle}>{t.name}</Text>
        <Text style={styles.cardAddress}>
          {[t.address, t.district].filter(Boolean).join(' · ')}
          {'\n'}
          {t.city} · {t.uf}
        </Text>
        <ReligionTag religion={t.religion} label={t.religion_label} />
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

function directionsUrl(t: Temple) {
  const dest = t.lat !== null && t.lng !== null ? `${t.lat},${t.lng}` : `${t.name}, ${t.address}, ${t.city} - ${t.uf}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

const PRECISION_NOTE: Record<number, string> = {
  0: 'Sem localização no mapa.',
  2: 'Localização aproximada (estimada pelo IBGE).',
  4: 'Localização aproximada (centro do CEP).',
};

/** Detalhe do templo numa folha/modal. `id` nulo fecha. */
export function TempleDetail({ id, onClose }: { id: number | null; onClose: () => void }) {
  const toast = useToast();
  const temple = useTemple(id);
  const saved = useSaved('templo');
  const toggle = useToggleSaved();
  const t = temple.data;
  const key = id ? `templo:${id}` : '';
  const savedItem = saved.data?.find((s) => s.key === key);

  async function share() {
    if (!t) return;
    try {
      const r = await shareText(`${t.name}\n${t.address} · ${t.city}/${t.uf}\n${directionsUrl(t)}\n\n— Lumina`);
      if (r === 'copied') toast('Endereço copiado para compartilhar.');
    } catch {
      toast('Não foi possível compartilhar agora.');
    }
  }

  const sources = t ? [t.sources & 1 ? 'IBGE (Censo 2022)' : null, t.sources & 2 ? 'Receita Federal' : null].filter(Boolean).join(' e ') : '';

  return (
    <Modal visible={id !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, styles.backdropBottom]} onPress={onClose}>
        <Pressable style={[styles.sheet, styles.detail]} onPress={() => {}}>
          <View style={styles.sheetHead}>
            <Eyebrow>Templo</Eyebrow>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Fechar">
              <Ionicons name="close" size={22} color={colors.navy} />
            </Pressable>
          </View>
          {!t ? (
            <Text style={styles.empty}>{temple.isError ? 'Não foi possível carregar.' : 'Carregando…'}</Text>
          ) : (
            <View style={{ gap: 14 }}>
              <Text style={styles.detailTitle}>{t.name}</Text>
              <ReligionTag religion={t.religion} label={t.religion_label} />
              <View style={{ gap: 4 }}>
                <Text style={styles.detailText}>{t.address}</Text>
                <Text style={styles.detailText}>
                  {[t.district, `${t.city} · ${t.uf}`].filter(Boolean).join(' · ')}
                  {t.cep ? ` · CEP ${String(t.cep).padStart(8, '0').replace(/(\d{5})(\d{3})/, '$1-$2')}` : ''}
                </Text>
                {PRECISION_NOTE[t.geo_precision] ? <Text style={styles.meta}>{PRECISION_NOTE[t.geo_precision]}</Text> : null}
              </View>
              <View style={styles.actions}>
                <Button
                  title="Como chegar"
                  size="sm"
                  icon={<Ionicons name="navigate" size={14} color={colors.white} />}
                  onPress={() => Linking.openURL(directionsUrl(t))}
                />
                <Button
                  title={savedItem ? 'Salvo' : 'Salvar'}
                  size="sm"
                  variant="tertiary"
                  loading={toggle.isPending}
                  icon={<Ionicons name={savedItem ? 'bookmark' : 'bookmark-outline'} size={14} color={savedItem ? colors.gold : colors.navy} />}
                  onPress={() =>
                    toggle.mutate(
                      { savedId: savedItem?.id, type: 'templo', key, title: t.name, subtitle: `${t.religion_label} · ${t.city}/${t.uf}` },
                      {
                        onSuccess: () => toast(savedItem ? 'Removido dos salvos.' : 'Salvo em Perfil · Salvos.'),
                        onError: (e) => toast(e.message),
                      }
                    )
                  }
                />
                <Button title="Compartilhar" size="sm" variant="tertiary" onPress={share} />
              </View>
              <Text style={styles.meta}>
                Dados de {sources}
                {t.cnpj ? ` · CNPJ ${t.cnpj.padStart(14, '0').replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')}` : ''}.
                Os nomes e a religião vêm dos registros públicos e podem conter imprecisões.
              </Text>
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  selects: { flexDirection: 'row', gap: 12 },
  selectLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.navy },
  select: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radii.field,
    backgroundColor: colors.white,
  },
  selectText: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.navy },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  backdrop: { flex: 1, backgroundColor: 'rgba(30,58,95,0.35)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  backdropBottom: { justifyContent: 'flex-end', padding: 0 },
  sheet: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '80%',
    backgroundColor: colors.paper,
    borderRadius: radii.card,
    padding: 20,
    gap: 12,
    boxShadow: shadows.popover,
  },
  detail: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: 32, alignSelf: 'center' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontFamily: fonts.serif, fontSize: 22, color: colors.title },
  search: {
    height: 44,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radii.field,
    backgroundColor: colors.white,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.navy,
    outlineStyle: 'none',
  } as object,
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  optionText: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.navy },
  optionMeta: { ...type.meta, color: colors.muted },
  empty: { ...type.meta, color: colors.muted, paddingVertical: 16, textAlign: 'center' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  tagText: { fontFamily: fonts.medium, fontSize: 12, color: colors.text },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radii.card,
    padding: 18,
  },
  cardTitle: { fontFamily: fonts.serif, fontSize: 18, lineHeight: 23, color: colors.title },
  cardAddress: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.text },
  detailTitle: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 31, color: colors.title },
  detailText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.body },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  meta: { ...type.meta, color: colors.muted },
});
