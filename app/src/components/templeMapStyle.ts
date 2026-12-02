import brasil from '../content/brasil.json';
import type { TempleCluster, TemplePoint } from '../lib/api';
import type { MapView } from '../lib/queries';
import { colors } from '../theme';
import { RELIGION_COLORS } from './temples';

// Definições comuns aos mapas web (maplibre-gl) e nativo (@maplibre/maplibre-react-native).
// O mapa mostra só o Brasil: uma máscara cobre o resto do mundo, os estados são clicáveis e o
// estado escolhido fica "aberto" (ruas do mapa de base + templos); os demais ficam esmaecidos.

/** Mapa de base gratuito e sem chave (OpenFreeMap, dados OpenStreetMap): ruas do estado escolhido. */
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
export type Bounds = [number, number, number, number];
export const BRAZIL_BOUNDS: Bounds = [-74, -34, -34.5, 5.5];
/** Limite de arraste: o Brasil com folga. */
export const MAX_BOUNDS: Bounds = [-86, -40, -24, 12];

export const SOURCES = { mask: 'brasil-mask', states: 'brasil-states', labels: 'brasil-labels', temples: 'temples' };

type StateFeature = { properties: { uf: string; name: string }; bbox: number[] };
const STATES = brasil.states as unknown as GeoJSON.FeatureCollection;
export const MASK = brasil.mask as unknown as GeoJSON.Feature;
export const STATE_BOUNDS: Record<string, Bounds> = Object.fromEntries(
  (brasil.states.features as unknown as StateFeature[]).map((f) => [f.properties.uf, f.bbox as Bounds])
);
export const STATE_NAMES: Record<string, string> = Object.fromEntries(
  (brasil.states.features as unknown as StateFeature[]).map((f) => [f.properties.uf, f.properties.name])
);

export type TempleMapProps = {
  /** Estado escolhido (null = Brasil inteiro, sem templos). */
  selectedUf: string | null;
  /** Templos do estado escolhido (agrupamentos ou pontos), em GeoJSON. */
  temples: GeoJSON.FeatureCollection;
  /** Estados com a contagem no rótulo. */
  labels: GeoJSON.FeatureCollection;
  /** Área a enquadrar quando muda (Brasil, estado ou cidade). */
  fitTo: Bounds;
  onViewChange: (view: MapView) => void;
  onSelectState: (uf: string) => void;
  onSelectTemple: (id: number) => void;
};

/** Estados com a marcação de selecionado (o estado aberto fica transparente). */
export function statesData(selectedUf: string | null): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: STATES.features.map((f) => ({
      ...f,
      properties: { ...f.properties, selected: f.properties?.uf === selectedUf ? 1 : 0, dim: selectedUf && f.properties?.uf !== selectedUf ? 1 : 0 },
    })),
  };
}

const short = (n: number) =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1).replace('.', ',')} mi`
    : n >= 1000
      ? `${(Math.round(n / 100) / 10).toString().replace('.', ',')} mil`
      : String(n);

/** Rótulos dos estados: sigla + quantidade de templos (com o filtro de religião). */
export function labelsData(counts: Record<string, number>, selectedUf: string | null): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: (brasil.labels.features as unknown as GeoJSON.Feature[])
      .filter((f) => f.properties?.uf !== selectedUf)
      .map((f) => {
        const uf = f.properties?.uf as string;
        return { ...f, properties: { ...f.properties, label: counts[uf] !== undefined ? `${uf}\n${short(counts[uf])}` : uf } };
      }),
  };
}

/** Converte a resposta da API em GeoJSON: agrupamentos (com contagem) ou pontos (coloridos pela religião). */
export function templesData(clusters?: TempleCluster[], points?: TemplePoint[]): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const c of clusters ?? []) {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
      properties:
        c.count === 1 && c.id
          ? { kind: 'point', id: c.id, color: colors.navy }
          : { kind: 'cluster', count: c.count, label: short(c.count) },
    });
  }
  for (const p of points ?? []) {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
      properties: { kind: 'point', id: p.id, color: RELIGION_COLORS[p.religion] ?? colors.navy, name: p.name },
    });
  }
  return { type: 'FeatureCollection', features };
}

// ---------- camadas (formato da especificação de estilo do MapLibre, iguais na web e no celular) ----------
const LAND = '#F3E7D6';
const LAND_DIM = '#EAE0D2';

/** Esconde o resto do mundo (cor do fundo da página). */
export const MASK_LAYER = { id: 'brasil-mask', type: 'fill', paint: { 'fill-color': colors.background, 'fill-opacity': 1 } } as const;

/** Estados: opacos (mapa limpo do Brasil); o escolhido fica transparente para mostrar as ruas. */
export const STATES_FILL_LAYER = {
  id: 'brasil-states-fill',
  type: 'fill',
  paint: {
    'fill-color': ['case', ['==', ['get', 'dim'], 1], LAND_DIM, LAND],
    'fill-opacity': ['case', ['==', ['get', 'selected'], 1], 0, 1],
  },
} as const;

export const STATES_LINE_LAYER = {
  id: 'brasil-states-line',
  type: 'line',
  paint: { 'line-color': colors.navy, 'line-opacity': 0.35, 'line-width': 1 },
} as const;

export const STATE_SELECTED_LAYER = {
  id: 'brasil-state-selected',
  type: 'line',
  filter: ['==', ['get', 'selected'], 1],
  paint: { 'line-color': colors.gold, 'line-width': 3 },
} as const;

export const STATE_LABEL_LAYER = {
  id: 'brasil-state-labels',
  type: 'symbol',
  layout: {
    'text-field': ['get', 'label'],
    'text-size': 12,
    'text-font': ['Noto Sans Bold'],
    'text-line-height': 1.15,
    'text-allow-overlap': false,
  },
  paint: { 'text-color': colors.navy, 'text-halo-color': LAND, 'text-halo-width': 1.5 },
} as const;

export const CLUSTER_LAYER = {
  id: 'temple-clusters',
  type: 'circle',
  filter: ['==', ['get', 'kind'], 'cluster'],
  paint: {
    'circle-color': colors.gold,
    'circle-opacity': 0.9,
    'circle-stroke-color': '#FFFFFF',
    'circle-stroke-width': 2,
    'circle-radius': ['interpolate', ['linear'], ['get', 'count'], 2, 14, 50, 18, 500, 24, 5000, 32, 50000, 40],
  },
} as const;

export const CLUSTER_COUNT_LAYER = {
  id: 'temple-cluster-count',
  type: 'symbol',
  filter: ['==', ['get', 'kind'], 'cluster'],
  layout: { 'text-field': ['get', 'label'], 'text-size': 12, 'text-font': ['Noto Sans Bold'], 'text-allow-overlap': true },
  paint: { 'text-color': '#FFFFFF' },
} as const;

export const POINT_LAYER = {
  id: 'temple-points',
  type: 'circle',
  filter: ['==', ['get', 'kind'], 'point'],
  paint: { 'circle-color': ['get', 'color'], 'circle-radius': 7, 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2 },
} as const;

/** Clique num agrupamento: aproxima 2 níveis sobre ele. */
export const CLUSTER_ZOOM_STEP = 2;
