import { useEffect, useRef, useState } from 'react';
import { Camera, CameraRef, GeoJSONSource, Layer, LayerProps, Map } from '@maplibre/maplibre-react-native';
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

// Celular (Android/iOS): @maplibre/maplibre-react-native. Precisa de build nativo (EAS), não roda no Expo Go.
export function TempleMap({ data, bounds, onViewChange, onSelect }: TempleMapProps) {
  const camera = useRef<CameraRef>(null);
  const zoom = useRef(3);
  // Área a enquadrar: muda só quando o estado/cidade escolhidos mudam
  const [fit, setFit] = useState(bounds ?? BRAZIL_BOUNDS);
  useEffect(() => {
    if (bounds) setFit(bounds);
  }, [bounds?.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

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
      <Camera ref={camera} initialViewState={{ bounds: bounds ?? BRAZIL_BOUNDS }} bounds={fit} padding={{ top: 40, right: 40, bottom: 40, left: 40 }} duration={600} />
      <GeoJSONSource
        id={SOURCE_ID}
        data={data}
        onPress={(e) => {
          const f = e.nativeEvent.features?.[0];
          if (!f || f.geometry.type !== 'Point') return;
          if (f.properties?.kind === 'cluster') {
            camera.current?.flyTo({
              center: f.geometry.coordinates as [number, number],
              zoom: zoom.current + CLUSTER_ZOOM_STEP,
              duration: 500,
            });
          } else if (f.properties?.id) {
            onSelect(Number(f.properties.id));
          }
        }}
      >
        <Layer {...(CLUSTER_LAYER as unknown as LayerProps)} />
        <Layer {...(CLUSTER_COUNT_LAYER as unknown as LayerProps)} />
        <Layer {...(POINT_LAYER as unknown as LayerProps)} />
      </GeoJSONSource>
    </Map>
  );
}
