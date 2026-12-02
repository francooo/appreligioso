import { useMemo, useRef } from 'react';
import { Camera, CameraRef, GeoJSONSource, Layer, LayerProps, Map } from '@maplibre/maplibre-react-native';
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

const layer = (spec: object) => spec as unknown as LayerProps;

// Celular (Android/iOS): @maplibre/maplibre-react-native. Precisa de build nativo (EAS), não roda no Expo Go.
export function TempleMap({ selectedUf, temples, labels, fitTo, onViewChange, onSelectState, onSelectTemple }: TempleMapProps) {
  const camera = useRef<CameraRef>(null);
  const zoom = useRef(3);
  const states = useMemo(() => statesData(selectedUf), [selectedUf]);
  // Ao tocar num templo, o toque também cai no estado por baixo: este marcador evita trocar de estado.
  const templeTapped = useRef(0);

  return (
    <Map
      style={{ flex: 1 }}
      mapStyle={MAP_STYLE_URL}
      compass={false}
      touchRotate={false}
      touchPitch={false}
      onRegionDidChange={(e) => {
        const { bounds: b, zoom: z } = e.nativeEvent;
        zoom.current = z;
        onViewChange({ bbox: b, zoom: z });
      }}
    >
      <Camera
        ref={camera}
        initialViewState={{ bounds: fitTo, padding: { top: 24, right: 24, bottom: 24, left: 24 } }}
        bounds={fitTo}
        padding={{ top: 24, right: 24, bottom: 24, left: 24 }}
        duration={700}
        maxBounds={MAX_BOUNDS}
      />
      <GeoJSONSource id={SOURCES.mask} data={MASK}>
        <Layer {...layer(MASK_LAYER)} />
      </GeoJSONSource>
      <GeoJSONSource
        id={SOURCES.states}
        data={states}
        onPress={(e) => {
          if (Date.now() - templeTapped.current < 400) return;
          const uf = e.nativeEvent.features?.[0]?.properties?.uf as string | undefined;
          if (uf && uf !== selectedUf) onSelectState(uf);
        }}
      >
        <Layer {...layer(STATES_FILL_LAYER)} />
        <Layer {...layer(STATES_LINE_LAYER)} />
        <Layer {...layer(STATE_SELECTED_LAYER)} />
      </GeoJSONSource>
      <GeoJSONSource id={SOURCES.labels} data={labels}>
        <Layer {...layer(STATE_LABEL_LAYER)} />
      </GeoJSONSource>
      <GeoJSONSource
        id={SOURCES.temples}
        data={temples}
        onPress={(e) => {
          const f = e.nativeEvent.features?.[0];
          if (!f || f.geometry.type !== 'Point') return;
          templeTapped.current = Date.now();
          if (f.properties?.kind === 'cluster') {
            camera.current?.flyTo({
              center: f.geometry.coordinates as [number, number],
              zoom: zoom.current + CLUSTER_ZOOM_STEP,
              duration: 500,
            });
          } else if (f.properties?.id) {
            onSelectTemple(Number(f.properties.id));
          }
        }}
      >
        <Layer {...layer(CLUSTER_LAYER)} />
        <Layer {...layer(CLUSTER_COUNT_LAYER)} />
        <Layer {...layer(POINT_LAYER)} />
      </GeoJSONSource>
    </Map>
  );
}
