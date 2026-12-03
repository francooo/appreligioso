import { useState } from 'react';
import { Image, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { coverUrl } from '../content/plans';
import { colors } from '../theme';
import { SunLogo } from './SunLogo';

// Capa de plano: ilustração gerada por IA (app/public/covers). Enquanto carrega, ou se a capa
// não existir, aparecem as listras em areia com o sol ao centro (como no mockup).
export function PlanCover({ planKey, style }: { planKey?: string; style?: StyleProp<ViewStyle> }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [failed, setFailed] = useState<string | null>(null);
  const uri = planKey ? coverUrl(planKey) : null;
  const step = 22;
  const lines = box.w ? Math.ceil((box.w + box.h) / step) + 1 : 0;

  return (
    <View style={[styles.cover, style]} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {box.w > 0 && (
        <Svg width={box.w} height={box.h} style={StyleSheet.absoluteFill}>
          {Array.from({ length: lines }, (_, i) => {
            const x = i * step - box.h;
            return <Line key={i} x1={x} y1={box.h} x2={x + box.h} y2={0} stroke="#EFE0CB" strokeWidth={9} />;
          })}
        </Svg>
      )}
      <SunLogo size={34} color={colors.goldLight} />
      {uri && failed !== uri && (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={() => setFailed(uri)}
          accessibilityIgnoresInvertColors
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    backgroundColor: '#F6EADB',
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
