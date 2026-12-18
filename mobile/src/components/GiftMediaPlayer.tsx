import React, { useEffect, useState } from 'react';
import { StyleSheet, UIManager, View, ViewStyle } from 'react-native';
import Gift3DArtwork from './Gift3DArtwork';
import { GiftAnimationType, GiftDef } from '../types';

interface Props {
  giftId: number;
  animationType?: GiftAnimationType;
  animationUrl?: string;
  size: number;
  isFullScreen?: boolean;
  style?: ViewStyle;
  onFinish?: () => void;
}

const hasViewManager = (name: string) =>
  Boolean(UIManager.getViewManagerConfig && UIManager.getViewManagerConfig(name));

const SvgaPlayerNative: React.ComponentType<any> | null = null;
const SvgaCacheNative: { preload?: (items: string[]) => Promise<void> } | null = null;

let LottieNative: React.ComponentType<any> | null = null;
try {
  if (hasViewManager('LottieAnimationView')) {
    LottieNative = require('lottie-react-native').default ?? null;
  }
} catch {
  LottieNative = null;
}

let TransparentVideoMod: {
  TransparentVideoView?: React.ComponentType<any>;
  useVideoPlayer?: (src: { uri: string }) => any;
} | null = null;
try {
  if (hasViewManager('ExpoTransparentVideoView') || hasViewManager('TransparentVideoView')) {
    TransparentVideoMod = require('expo-transparent-video');
  }
} catch {
  TransparentVideoMod = null;
}

function AlphaMp4NativePlayer({
  url,
  style,
  onError,
}: {
  url: string;
  style?: ViewStyle;
  onError: () => void;
}) {
  const TransparentVideoView = TransparentVideoMod?.TransparentVideoView;
  const useVideoPlayer = TransparentVideoMod?.useVideoPlayer;

  const player = useVideoPlayer ? useVideoPlayer({ uri: url }) : null;

  useEffect(() => {
    if (!TransparentVideoView || !useVideoPlayer || !player) {
      onError();
      return;
    }
    try {
      player.play?.();
    } catch {
      onError();
    }
  }, [TransparentVideoView, useVideoPlayer, player, onError]);

  if (!TransparentVideoView || !player) {
    return null;
  }

  return <TransparentVideoView player={player} style={[styles.fullBox, style]} />;
}

export function preloadGiftMedia(gifts: GiftDef[]): void {
  if (!SvgaCacheNative?.preload) return;
  const svgaUrls = gifts
    .filter((g) => g.animationType === 'svga' && g.animationUrl)
    .map((g) => g.animationUrl as string);
  if (svgaUrls.length > 0) {
    SvgaCacheNative.preload(svgaUrls).catch(() => undefined);
  }
}

export default function GiftMediaPlayer({
  giftId,
  animationType = 'svg3d',
  animationUrl,
  size,
  isFullScreen = false,
  style,
  onFinish,
}: Props) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [giftId, animationType, animationUrl]);

  const boxStyle: ViewStyle = isFullScreen
    ? styles.fullBox
    : { width: size, height: size };

  if (!failed && animationUrl) {
    if (animationType === 'svga' && SvgaPlayerNative) {
      const Player = SvgaPlayerNative;
      return (
        <View style={[boxStyle, style]} pointerEvents="none">
          <Player
            source={animationUrl}
            loops={1}
            autoPlay
            scaleMode="aspectFit"
            style={styles.fullBox}
            onFinish={onFinish}
            onError={() => setFailed(true)}
          />
        </View>
      );
    }

    if (animationType === 'lottie' && LottieNative) {
      const Lottie = LottieNative;
      return (
        <View style={[boxStyle, style]} pointerEvents="none">
          <Lottie
            source={{ uri: animationUrl }}
            autoPlay
            loop={false}
            resizeMode="contain"
            style={styles.fullBox}
            onAnimationFinish={onFinish}
            onAnimationFailure={() => setFailed(true)}
          />
        </View>
      );
    }

    if (animationType === 'vap_mp4' && TransparentVideoMod?.TransparentVideoView) {
      return (
        <View style={[boxStyle, style]} pointerEvents="none">
          <AlphaMp4NativePlayer url={animationUrl} onError={() => setFailed(true)} />
        </View>
      );
    }
  }

  return (
    <View style={[styles.fallbackWrap, isFullScreen && styles.fullCenter, style]} pointerEvents="none">
      <Gift3DArtwork giftId={giftId} size={isFullScreen ? Math.round(size * 1.15) : size} />
    </View>
  );
}

const styles = StyleSheet.create({
  fullBox: {
    width: '100%',
    height: '100%',
  },
  fallbackWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullCenter: {
    flex: 1,
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
