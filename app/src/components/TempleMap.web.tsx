import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import type { GeoJSONSource, Map as MapLibreMap, MapLayerMouseEvent } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  CLUSTER_COUNT_LAYER,
  CLUSTER_LAYER,
  CLUSTER_ZOOM_STEP,
  MAP_STYLE_URL,
  MASK,
  MASK_LAYER,
  MAX_BOUNDS,
  POINT_LAYER,
  SOURCES,
  STATE_LABEL_LAYER,
  STATE_SELECTED_LAYER,
  STATES_FILL_LAYER,
  STATES_LINE_LAYER,
  TempleMapProps,
  statesData,
} from './templeMapStyle';

const FIT = { padding: 32, maxZoom: 14, duration: 700 };

// Web: maplibre-gl, carregado sob demanda (só quem abre o mapa baixa a biblioteca).
export function TempleMap(props: TempleMapProps) {
  const { selectedUf, temples, labels, fitTo } = props;
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const ready = useRef(false);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;

    const create = async () => {
      // O pacote é UMD: conforme o empacotador, os exports vêm no namespace ou em `default`.
      const mod = await import('maplibre-gl');
      const maplibregl = ((mod as { default?: typeof mod }).default ?? mod) as typeof mod;
      if (cancelled || !container.current) return;
      // Worker publicado em public/ (scripts/copy-maplibre-worker.mjs): sem isto o mapa nunca carrega.
      maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');
      const m = new maplibregl.Map({
        container: container.current,
        style: MAP_STYLE_URL,
        bounds: latest.current.fitTo,
        fitBoundsOptions: { padding: 32 },
        maxBounds: MAX_BOUNDS,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: { compact: true },
      });
      m.touchZoomRotate.disableRotation();
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.current = m;

      const report = () => {
        const b = m.getBounds();
        latest.current.onViewChange({ bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], zoom: m.getZoom() });
      };

      m.on('load', () => {
        const p = latest.current;
        m.addSource(SOURCES.mask, { type: 'geojson', data: MASK });
        m.addSource(SOURCES.states, { type: 'geojson', data: statesData(p.selectedUf) });
        m.addSource(SOURCES.labels, { type: 'geojson', data: p.labels });
        m.addSource(SOURCES.temples, { type: 'geojson', data: p.temples });
        m.addLayer({ ...MASK_LAYER, source: SOURCES.mask } as never);
        m.addLayer({ ...STATES_FILL_LAYER, source: SOURCES.states } as never);
        m.addLayer({ ...STATES_LINE_LAYER, source: SOURCES.states } as never);
        m.addLayer({ ...STATE_SELECTED_LAYER, source: SOURCES.states } as never);
        m.addLayer({ ...STATE_LABEL_LAYER, source: SOURCES.labels } as never);
        m.addLayer({ ...CLUSTER_LAYER, source: SOURCES.temples } as never);
        m.addLayer({ ...CLUSTER_COUNT_LAYER, source: SOURCES.temples } as never);
        m.addLayer({ ...POINT_LAYER, source: SOURCES.temples } as never);
        ready.current = true;
        m.resize();
        m.fitBounds(p.fitTo, { ...FIT, duration: 0 });
        report();
      });
      m.on('moveend', report);

      // Clique num estado (fora do estado já aberto) abre esse estado
      m.on('click', STATES_FILL_LAYER.id, (e: MapLayerMouseEvent) => {
        const hit = m.queryRenderedFeatures(e.point, { layers: [CLUSTER_LAYER.id, POINT_LAYER.id] });
        if (hit.length) return;
        const uf = e.features?.[0]?.properties?.uf as string | undefined;
        if (uf && uf !== latest.current.selectedUf) latest.current.onSelectState(uf);
      });
      m.on('click', CLUSTER_LAYER.id, (e: MapLayerMouseEvent) => {
        const f = e.features?.[0];
        if (!f || f.geometry.type !== 'Point') return;
        m.easeTo({ center: f.geometry.coordinates as [number, number], zoom: m.getZoom() + CLUSTER_ZOOM_STEP });
      });
      m.on('click', POINT_LAYER.id, (e: MapLayerMouseEvent) => {
        const id = Number(e.features?.[0]?.properties?.id);
        if (id) latest.current.onSelectTemple(id);
      });
      for (const layer of [STATES_FILL_LAYER.id, CLUSTER_LAYER.id, POINT_LAYER.id]) {
        m.on('mouseenter', layer, () => (m.getCanvas().style.cursor = 'pointer'));
        m.on('mouseleave', layer, () => (m.getCanvas().style.cursor = ''));
      }
    };

    // Só cria o mapa quando a área já tem tamanho na página (senão ele enquadra errado e
    // calcula uma área visível vazia).
    const node = container.current;
    if (node) {
      observer = new ResizeObserver(() => {
        if (node.clientWidth > 0 && node.clientHeight > 0 && !map.current && !cancelled) {
          observer?.disconnect();
          create();
        }
      });
      observer.observe(node);
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
      map.current?.remove();
      map.current = null;
      ready.current = false;
    };
  }, []);

  useEffect(() => {
    if (ready.current) (map.current?.getSource(SOURCES.temples) as GeoJSONSource | undefined)?.setData(temples);
  }, [temples]);

  useEffect(() => {
    if (ready.current) (map.current?.getSource(SOURCES.labels) as GeoJSONSource | undefined)?.setData(labels);
  }, [labels]);

  useEffect(() => {
    if (ready.current) (map.current?.getSource(SOURCES.states) as GeoJSONSource | undefined)?.setData(statesData(selectedUf));
  }, [selectedUf]);

  // Enquadra o Brasil, o estado ou a cidade escolhidos
  const fitKey = fitTo.join(',');
  useEffect(() => {
    if (ready.current) map.current?.fitBounds(fitTo, FIT);
  }, [fitKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1 }}>
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
    </View>
  );
}
