import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgGradient,
  Path,
  Stop,
} from 'react-native-svg';

interface RoyalAvatarFrameProps {
  size?: number;
  variant?: 'gold' | 'silver' | 'bronze' | 'purple';
  showCrown?: boolean;
  showLaurels?: boolean;
  children: React.ReactNode;
}

const PALETTES = {
  gold: {
    ringStart: '#FEF08A',
    ringMid: '#F5D08A',
    ringEnd: '#B45309',
    glow: 'rgba(245, 208, 138, 0.32)',
    crown: '#FDE047',
  },
  silver: {
    ringStart: '#F8FAFC',
    ringMid: '#CBD5E1',
    ringEnd: '#64748B',
    glow: 'rgba(203, 213, 225, 0.25)',
    crown: '#E2E8F0',
  },
  bronze: {
    ringStart: '#FED7AA',
    ringMid: '#FB923C',
    ringEnd: '#9A3412',
    glow: 'rgba(251, 146, 60, 0.25)',
    crown: '#FDBA74',
  },
  purple: {
    ringStart: '#E9D5FF',
    ringMid: '#A855F7',
    ringEnd: '#581C87',
    glow: 'rgba(168, 85, 247, 0.35)',
    crown: '#F5D08A',
  },
} as const;

/**
 * Reusable royal metallic avatar frame with optional crown and laurel wings.
 * Used across VoiceRoom Host Seat, Rankings Podium, Home Recommended Hosts, and Profile.
 */
export const RoyalAvatarFrame = memo(function RoyalAvatarFrame({
  size = 76,
  variant = 'gold',
  showCrown = true,
  showLaurels = true,
  children,
}: RoyalAvatarFrameProps) {
  const palette = PALETTES[variant];
  const outerSize = showLaurels ? size + 36 : size + 12;
  const crownOffset = showCrown ? 14 : 0;

  return (
    <View
      style={[
        styles.wrap,
        {
          width: outerSize,
          height: size + crownOffset + 12,
        },
      ]}
    >
      {/* Subtle radial glow behind avatar */}
      <View
        style={[
          styles.glow,
          {
            width: size + 18,
            height: size + 18,
            borderRadius: (size + 18) / 2,
            backgroundColor: palette.glow,
            top: crownOffset + 2,
          },
        ]}
      />

      {/* SVG Crown & Laurel Wings */}
      <Svg
        width={outerSize}
        height={size + crownOffset + 12}
        viewBox={`0 0 ${outerSize} ${size + crownOffset + 12}`}
        style={StyleSheet.absoluteFillObject}
        pointerEvents="none"
      >
        <Defs>
          <SvgGradient id={`ring-${variant}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={palette.ringStart} />
            <Stop offset="50%" stopColor={palette.ringMid} />
            <Stop offset="100%" stopColor={palette.ringEnd} />
          </SvgGradient>
        </Defs>

        {/* Crown */}
        {showCrown ? (
          <Path
            d={`M ${outerSize / 2 - 12} ${crownOffset + 4} L ${outerSize / 2 - 15} ${crownOffset - 6} L ${outerSize / 2 - 6} ${crownOffset - 1} L ${outerSize / 2} ${crownOffset - 10} L ${outerSize / 2 + 6} ${crownOffset - 1} L ${outerSize / 2 + 15} ${crownOffset - 6} L ${outerSize / 2 + 12} ${crownOffset + 4} Z`}
            fill={palette.crown}
            stroke="#78350F"
            strokeWidth={0.9}
          />
        ) : null}

        {/* Left & Right Laurel Wings */}
        {showLaurels ? (
          <>
            <Path
              d={`M ${outerSize / 2 - size * 0.42} ${crownOffset + size * 0.88} Q ${outerSize / 2 - size * 0.72} ${crownOffset + size * 0.62} ${outerSize / 2 - size * 0.62} ${crownOffset + size * 0.25}`}
              fill="none"
              stroke={`url(#ring-${variant})`}
              strokeWidth={3}
              strokeLinecap="round"
            />
            <Path
              d={`M ${outerSize / 2 - size * 0.52} ${crownOffset + size * 0.76} L ${outerSize / 2 - size * 0.74} ${crownOffset + size * 0.65}`}
              stroke={`url(#ring-${variant})`}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            <Path
              d={`M ${outerSize / 2 - size * 0.58} ${crownOffset + size * 0.56} L ${outerSize / 2 - size * 0.78} ${crownOffset + size * 0.42}`}
              stroke={`url(#ring-${variant})`}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            <Path
              d={`M ${outerSize / 2 + size * 0.42} ${crownOffset + size * 0.88} Q ${outerSize / 2 + size * 0.72} ${crownOffset + size * 0.62} ${outerSize / 2 + size * 0.62} ${crownOffset + size * 0.25}`}
              fill="none"
              stroke={`url(#ring-${variant})`}
              strokeWidth={3}
              strokeLinecap="round"
            />
            <Path
              d={`M ${outerSize / 2 + size * 0.52} ${crownOffset + size * 0.76} L ${outerSize / 2 + size * 0.74} ${crownOffset + size * 0.65}`}
              stroke={`url(#ring-${variant})`}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            <Path
              d={`M ${outerSize / 2 + size * 0.58} ${crownOffset + size * 0.56} L ${outerSize / 2 + size * 0.78} ${crownOffset + size * 0.42}`}
              stroke={`url(#ring-${variant})`}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
          </>
        ) : null}

        {/* Outer Metallic Ring */}
        <Circle
          cx={outerSize / 2}
          cy={crownOffset + size / 2 + 6}
          r={size / 2 + 2}
          fill="none"
          stroke={`url(#ring-${variant})`}
          strokeWidth={2.8}
        />
      </Svg>

      {/* Avatar Content */}
      <View
        style={[
          styles.avatarInner,
          {
            width: size - 2,
            height: size - 2,
            borderRadius: (size - 2) / 2,
            marginTop: crownOffset + 7,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'flex-start',
    position: 'relative',
  },
  glow: {
    position: 'absolute',
    opacity: 0.55,
  },
  avatarInner: {
    overflow: 'hidden',
    backgroundColor: '#120920',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default RoyalAvatarFrame;
