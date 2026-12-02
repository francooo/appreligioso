import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import type { GeoJSONSource, Map as MapLibreMap, MapLayerMouseEvent } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  BRAZIL_BOUNDS,
  CLUSTER_COUNT_LAYER,
  CLUSTER_LAYER,
  CLUSTER_ZOOM_STEP,
  MAP_STYLE_URL,
  POINT_LAYER,
  SOURCE_ID,
  TempleMapProps,
} from './templeMapStyle';

// Web: maplibre-gl, carregado sob demanda (só quem abre o mapa baixa a biblioteca).
export function TempleMap({ data, bounds, onViewChange, onSelect }: TempleMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const ready = useRef(false);
  const latest = useRef({ data, onViewChange, onSelect });
  latest.current = { data, onViewChange, onSelect };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // O pacote é UMD: conforme o empacotador, os exports vêm no namespace ou em `default`.
      const mod = await import('maplibre-gl');
      const maplibregl = ((mod as { default?: typeof mod }).default ?? mod) as typeof mod;
      if (cancelled || !container.current) return;
      const m = new maplibregl.Map({
        container: container.current,
        style: MAP_STYLE_URL,
        bounds: bounds ?? BRAZIL_BOUNDS,
        fitBoundsOptions: { padding: 40 },
        attributionControl: { compact: true },
      });
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.current = m;

      const report = () => {
        const b = m.getBounds();
        latest.current.onViewChange({ bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], zoom: m.getZoom() });
      };

      m.on('load', () => {
        m.addSource(SOURCE_ID, { type: 'geojson', data: latest.current.data });
        m.addLayer({ ...CLUSTER_LAYER, source: SOURCE_ID } as never);
        m.addLayer({ ...CLUSTER_COUNT_LAYER, source: SOURCE_ID } as never);
        m.addLayer({ ...POINT_LAYER, source: SOURCE_ID } as never);
        ready.current = true;
        report();
      });
      m.on('moveend', report);

      m.on('click', CLUSTER_LAYER.id, (e: MapLayerMouseEvent) => {
        const f = e.features?.[0];
        if (!f || f.geometry.type !== 'Point') return;
        m.easeTo({ center: f.geometry.coordinates as [number, number], zoom: m.getZoom() + CLUSTER_ZOOM_STEP });
      });
      m.on('click', POINT_LAYER.id, (e: MapLayerMouseEvent) => {
        const id = Number(e.features?.[0]?.properties?.id);
        if (id) latest.current.onSelect(id);
      });
      for (const layer of [CLUSTER_LAYER.id, POINT_LAYER.id]) {
        m.on('mouseenter', layer, () => (m.getCanvas().style.cursor = 'pointer'));
        m.on('mouseleave', layer, () => (m.getCanvas().style.cursor = ''));
      }
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      ready.current = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Atualiza os dados sem recriar o mapa
  useEffect(() => {
    if (!ready.current) return;
    (map.current?.getSource(SOURCE_ID) as GeoJSONSource | undefined)?.setData(data);
  }, [data]);

  // Enquadra o estado/cidade escolhidos
  useEffect(() => {
    if (bounds && map.current) map.current.fitBounds(bounds, { padding: 40, maxZoom: 14 });
  }, [bounds?.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1 }}>
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
    </View>
  );
}
