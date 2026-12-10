import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect, Defs, RadialGradient as SvgRadial, LinearGradient as SvgLinear, Stop, Pattern, Polygon } from 'react-native-svg';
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
      {/* Base Multi-Stop Royal Gradient */}
      <LinearGradient
        colors={themeDef.gradient as any}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Pattern Design Overlay by Theme */}
      {activeKey === 'midnight' && (
        <Svg height="100%" width="100%" style={StyleSheet.absoluteFillObject}>
          <Defs>
            <SvgRadial id="orb1" cx="80%" cy="15%" r="60%">
              <Stop offset="0%" stopColor="#6366F1" stopOpacity="0.25" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </SvgRadial>
            <SvgRadial id="orb2" cx="15%" cy="65%" r="50%">
              <Stop offset="0%" stopColor="#4F46E5" stopOpacity="0.18" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </SvgRadial>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#orb1)" />
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#orb2)" />
          {/* Celestial Stardust Stars */}
          <Circle cx="15%" cy="12%" r="1.2" fill="#818CF8" opacity="0.6" />
          <Circle cx="85%" cy="22%" r="1.8" fill="#F8FAFC" opacity="0.7" />
          <Circle cx="70%" cy="48%" r="1.4" fill="#C7D2FE" opacity="0.5" />
          <Circle cx="25%" cy="75%" r="1.5" fill="#818CF8" opacity="0.6" />
          <Circle cx="90%" cy="85%" r="1.2" fill="#F8FAFC" opacity="0.4" />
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
          {/* Velvet Wave Arcs */}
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
            stroke="#EC4899"
            strokeWidth="1.5"
            strokeOpacity="0.15"
          />
          <Path
            d="M -50 600 Q 200 480 450 620 T 900 540"
            fill="none"
            stroke="#C084FC"
            strokeWidth="1"
            strokeOpacity="0.12"
          />
        </Svg>
      )}

      {activeKey === 'obsidian' && (
        <Svg height="100%" width="100%" style={StyleSheet.absoluteFillObject}>
          <Defs>
            <Pattern id="hexGrid" width="30" height="30" patternUnits="userSpaceOnUse">
              <Polygon points="15,0 30,8.66 30,25.98 15,34.64 0,25.98 0,8.66" fill="none" stroke="#F5D08A" strokeWidth="0.5" strokeOpacity="0.07" />
            </Pattern>
            <SvgRadial id="goldCore" cx="50%" cy="15%" r="55%">
              <Stop offset="0%" stopColor="#F5D08A" stopOpacity="0.12" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </SvgRadial>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#hexGrid)" />
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#goldCore)" />
          {/* Gold Dust Particles */}
          <Polygon points="120,80 123,86 129,89 123,92 120,98 117,92 111,89 117,86" fill="#F5D08A" opacity="0.3" />
          <Polygon points="280,240 282,244 286,246 282,248 280,252 278,248 274,246 278,244" fill="#F5D08A" opacity="0.25" />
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
          {/* Diagonal Light Rays */}
          <Polygon points="-100,-50 200,-50 500,900 200,900" fill="#FB7185" opacity="0.03" />
          <Polygon points="100,-50 350,-50 650,900 400,900" fill="#E11D48" opacity="0.025" />
          {/* Diamond Facet Stars */}
          <Polygon points="80,140 83,148 91,151 83,154 80,162 77,154 69,151 77,148" fill="#FDA4AF" opacity="0.4" />
          <Polygon points="310,320 312,326 318,328 312,330 310,336 308,330 302,328 308,326" fill="#FDA4AF" opacity="0.35" />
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
          {/* Concentric Royal Rings */}
          <Circle cx="30%" cy="20%" r="140" fill="none" stroke="#34D399" strokeWidth="1" strokeOpacity="0.08" />
          <Circle cx="30%" cy="20%" r="220" fill="none" stroke="#10B981" strokeWidth="0.8" strokeOpacity="0.06" />
          <Circle cx="30%" cy="20%" r="320" fill="none" stroke="#059669" strokeWidth="0.6" strokeOpacity="0.05" />
        </Svg>
      )}
    </View>
  );
}
