import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Path,
  Polygon,
  Pattern,
  RadialGradient as SvgRadial,
  Rect,
  Stop,
} from 'react-native-svg';
import { LinearGradient } from './LinearGradient';
import { APP_THEMES } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';

export type ThemeKey = keyof typeof APP_THEMES;

interface Props {
  themeKey?: ThemeKey;
}

export default function AppBackground({ themeKey }: Props) {
  const storeTheme = useAppStore((s) => s.appTheme);
  const activeKey = themeKey || storeTheme || 'midnight';
  const themeDef = APP_THEMES[activeKey as ThemeKey] || APP_THEMES.midnight;

  return (
    <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
      {/* Base Multi-Stop Royal Obsidian Gradient */}
      <LinearGradient
        colors={themeDef.gradient as any}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      {activeKey === 'midnight' && (
        <Svg height="100%" width="100%" style={StyleSheet.absoluteFillObject}>
          <Defs>
            <SvgRadial id="royalOrb1" cx="78%" cy="14%" r="58%">
              <Stop offset="0%" stopColor="#9333EA" stopOpacity="0.22" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </SvgRadial>
            <SvgRadial id="royalOrb2" cx="20%" cy="60%" r="52%">
              <Stop offset="0%" stopColor="#F5D08A" stopOpacity="0.09" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </SvgRadial>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#royalOrb1)" />
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#royalOrb2)" />
          <Circle cx="15%" cy="12%" r="1.4" fill="#F5D08A" opacity="0.5" />
          <Circle cx="84%" cy="22%" r="1.8" fill="#E9D5FF" opacity="0.6" />
          <Circle cx="72%" cy="48%" r="1.3" fill="#F5D08A" opacity="0.35" />
          <Circle cx="24%" cy="76%" r="1.5" fill="#C084FC" opacity="0.45" />
          <Circle cx="90%" cy="84%" r="1.2" fill="#F5D08A" opacity="0.35" />
        </Svg>
      )}

      {activeKey === 'plum' && (
        <Svg height="100%" width="100%" style={StyleSheet.absoluteFillObject}>
          <Defs>
            <SvgRadial id="plumGlow" cx="50%" cy="20%" r="70%">
              <Stop offset="0%" stopColor="#EC4899" stopOpacity="0.18" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </SvgRadial>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#plumGlow)" />
          <Path
            d="M -50 180 Q 180 80 450 220 T 900 160"
            fill="none"
            stroke="#A855F7"
            strokeWidth="1.2"
            strokeOpacity="0.18"
          />
          <Path
            d="M -50 220 Q 180 120 450 260 T 900 200"
            fill="none"
            stroke="#F5D08A"
            strokeWidth="1.1"
            strokeOpacity="0.14"
          />
        </Svg>
      )}

      {activeKey === 'obsidian' && (
        <Svg height="100%" width="100%" style={StyleSheet.absoluteFillObject}>
          <Defs>
            <Pattern id="hexGrid" width="30" height="30" patternUnits="userSpaceOnUse">
              <Polygon
                points="15,0 30,8.66 30,25.98 15,34.64 0,25.98 0,8.66"
                fill="none"
                stroke="#F5D08A"
                strokeWidth="0.5"
                strokeOpacity="0.07"
              />
            </Pattern>
            <SvgRadial id="goldCore" cx="50%" cy="15%" r="55%">
              <Stop offset="0%" stopColor="#F5D08A" stopOpacity="0.14" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </SvgRadial>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#hexGrid)" />
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#goldCore)" />
        </Svg>
      )}

      {activeKey === 'rosegold' && (
        <Svg height="100%" width="100%" style={StyleSheet.absoluteFillObject}>
          <Defs>
            <SvgRadial id="roseGlow" cx="70%" cy="25%" r="65%">
              <Stop offset="0%" stopColor="#FB7185" stopOpacity="0.16" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </SvgRadial>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#roseGlow)" />
          <Polygon points="-100,-50 200,-50 500,900 200,900" fill="#FB7185" opacity="0.03" />
          <Polygon points="100,-50 350,-50 650,900 400,900" fill="#E11D48" opacity="0.025" />
        </Svg>
      )}

      {activeKey === 'emerald' && (
        <Svg height="100%" width="100%" style={StyleSheet.absoluteFillObject}>
          <Defs>
            <SvgRadial id="emeraldGlow" cx="30%" cy="20%" r="60%">
              <Stop offset="0%" stopColor="#10B981" stopOpacity="0.16" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </SvgRadial>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#emeraldGlow)" />
          <Circle cx="30%" cy="20%" r="140" fill="none" stroke="#34D399" strokeWidth="1" strokeOpacity="0.08" />
          <Circle cx="30%" cy="20%" r="220" fill="none" stroke="#10B981" strokeWidth="0.8" strokeOpacity="0.06" />
        </Svg>
      )}
    </View>
  );
}
