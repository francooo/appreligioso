import type { MapView } from '../lib/queries';
import type { TempleCluster, TemplePoint } from '../lib/api';
import { colors, fonts } from '../theme';
import { RELIGION_COLORS } from './temples';

// Definições comuns aos mapas web (maplibre-gl) e nativo (@maplibre/maplibre-react-native):
// mesmo estilo de base, mesmos dados GeoJSON e mesmas camadas.

/** Mapa de base gratuito e sem chave (OpenFreeMap, dados OpenStreetMap). */
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
export const BRAZIL_BOUNDS: [number, number, number, number] = [-74, -34, -34.5, 5.5];
export const SOURCE_ID = 'temples';

export type TempleMapProps = {
  data: GeoJSON.FeatureCollection;
  /** Enquadra o mapa nesta área quando muda (estado/cidade escolhidos). */
  bounds: [number, number, number, number] | null;
  onViewChange: (view: MapView) => void;
  onSelect: (id: number) => void;
};

const short = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.', ',')} mi` : n >= 1000 ? `${Math.round(n / 100) / 10} mil`.replace('.', ',') : String(n);

/** Converte a resposta da API em GeoJSON: agrupamentos (com contagem) ou pontos (coloridos pela religião). */
export function toGeoJSON(clusters?: TempleCluster[], points?: TemplePoint[]): GeoJSON.FeatureCollection {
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

// Camadas no formato da especificação de estilo do MapLibre (iguais na web e no celular)
export const CLUSTER_LAYER = {
  id: 'temple-clusters',
  type: 'circle',
  filter: ['==', ['get', 'kind'], 'cluster'],
  paint: {
    'circle-color': colors.gold,
    'circle-opacity': 0.88,
    'circle-stroke-color': '#FFFFFF',
    'circle-stroke-width': 2,
    'circle-radius': ['interpolate', ['linear'], ['get', 'count'], 2, 14, 50, 18, 500, 24, 5000, 32, 50000, 40],
  },
} as const;

export const CLUSTER_COUNT_LAYER = {
  id: 'temple-cluster-count',
  type: 'symbol',
  filter: ['==', ['get', 'kind'], 'cluster'],
  layout: {
    'text-field': ['get', 'label'],
    'text-size': 12,
    'text-font': ['Noto Sans Bold'],
    'text-allow-overlap': true,
  },
  paint: { 'text-color': '#FFFFFF' },
} as const;

export const POINT_LAYER = {
  id: 'temple-points',
  type: 'circle',
  filter: ['==', ['get', 'kind'], 'point'],
  paint: {
    'circle-color': ['get', 'color'],
    'circle-radius': 7,
    'circle-stroke-color': '#FFFFFF',
    'circle-stroke-width': 2,
  },
} as const;

/** Clique num agrupamento: aproxima 2 níveis sobre ele. */
export const CLUSTER_ZOOM_STEP = 2;

export const MAP_FONT = fonts.medium;
