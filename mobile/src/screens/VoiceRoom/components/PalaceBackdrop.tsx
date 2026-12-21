import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinear,
  Path,
  RadialGradient as SvgRadial,
  Rect,
  Stop,
} from 'react-native-svg';
import { LinearGradient } from '../../../components/LinearGradient';

interface PalaceBackdropProps {
  wallpaperColors: readonly [string, string, string];
}

/**
 * Full-screen royal palace atmosphere for Voice Room:
 * Obsidian-purple base, warm golden arch & stage glow, architectural pillars, and bokeh motes.
 */
export const PalaceBackdrop = memo(function PalaceBackdrop({
  wallpaperColors,
}: PalaceBackdropProps) {
  return (
    <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
      {/* Base theme/wallpaper gradient */}
      <LinearGradient
        colors={[wallpaperColors[0], wallpaperColors[1], '#06050B']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      <Svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFillObject}>
        <Defs>
          <SvgRadial id="palaceTopGlow" cx="50%" cy="22%" r="48%">
            <Stop offset="0%" stopColor="#F5D08A" stopOpacity="0.26" />
            <Stop offset="45%" stopColor="#9333EA" stopOpacity="0.16" />
            <Stop offset="100%" stopColor="#05050A" stopOpacity="0" />
          </SvgRadial>
          <SvgRadial id="stageFloorGlow" cx="50%" cy="62%" r="44%">
            <Stop offset="0%" stopColor="#F59E0B" stopOpacity="0.18" />
            <Stop offset="60%" stopColor="#581C87" stopOpacity="0.12" />
            <Stop offset="100%" stopColor="#05050A" stopOpacity="0" />
          </SvgRadial>
          <SvgLinear id="pillarGrad" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0%" stopColor="#090710" stopOpacity="0.9" />
            <Stop offset="50%" stopColor="#2B1C10" stopOpacity="0.45" />
            <Stop offset="100%" stopColor="#090710" stopOpacity="0.9" />
          </SvgLinear>
        </Defs>

        {/* Warm Royal Halo & Stage Glow */}
        <Rect x="0" y="0" width="390" height="844" fill="url(#palaceTopGlow)" />
        <Rect x="0" y="0" width="390" height="844" fill="url(#stageFloorGlow)" />

        {/* Left & Right Architectural Palace Pillars */}
        <Rect x="6" y="70" width="26" height="440" fill="url(#pillarGrad)" />
        <Rect x="358" y="70" width="26" height="440" fill="url(#pillarGrad)" />
        <Path
          d="M 32 140 Q 195 40 358 140"
          fill="none"
          stroke="#F5D08A"
          strokeOpacity="0.18"
          strokeWidth="1.5"
        />
        <Path
          d="M 55 165 Q 195 75 335 165"
          fill="none"
          stroke="#C084FC"
          strokeOpacity="0.14"
          strokeWidth="1"
        />

        {/* Subtle Grand Staircase / Stage Horizon */}
        <Rect x="50" y="455" width="290" height="3" rx="1.5" fill="#F5D08A" opacity="0.14" />
        <Rect x="30" y="472" width="330" height="2" rx="1" fill="#F5D08A" opacity="0.1" />

        {/* Floating Golden Bokeh Motes */}
        <Circle cx="52" cy="180" r="2.2" fill="#FDE68A" opacity="0.5" />
        <Circle cx="338" cy="210" r="2.5" fill="#F5D08A" opacity="0.45" />
        <Circle cx="78" cy="310" r="1.6" fill="#FDE047" opacity="0.4" />
        <Circle cx="315" cy="340" r="1.8" fill="#F5D08A" opacity="0.4" />
        <Circle cx="44" cy="430" r="2.8" fill="#F59E0B" opacity="0.32" />
        <Circle cx="350" cy="450" r="2.4" fill="#FDE68A" opacity="0.38" />
        <Circle cx="195" cy="115" r="1.5" fill="#FEF08A" opacity="0.55" />
      </Svg>

      {/* Bottom dark vignette for crisp chat legibility */}
      <LinearGradient
        colors={['transparent', 'rgba(5, 5, 10, 0.72)', 'rgba(5, 5, 10, 0.94)']}
        locations={[0.42, 0.72, 1]}
        style={StyleSheet.absoluteFillObject}
      />
    </View>
  );
});

export default PalaceBackdrop;
