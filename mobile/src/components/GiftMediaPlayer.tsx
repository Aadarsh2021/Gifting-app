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

let SvgaPlayerNative: React.ComponentType<any> | null = null;
let SvgaCacheNative: { preload?: (items: string[]) => Promise<void> } | null = null;
try {
  // Nitro/native SVGA view — only mount if native binary includes it
  if (hasViewManager('SvgaPlayer') || hasViewManager('SvgaPlayerView')) {
    const mod = require('@dasimems/react-native-svga');
    SvgaPlayerNative = mod.SvgaPlayer ?? null;
    SvgaCacheNative = mod.SvgaCache ?? null;
  }
} catch {
  SvgaPlayerNative = null;
}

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

  if (!TransparentVideoView || !useVideoPlayer) {
    onError();
    return null;
  }

  const player = useVideoPlayer({ uri: url });

  useEffect(() => {
    try {
      player?.play?.();
    } catch {
      onError();
    }
  }, [player, onError]);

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
    <View style={[styles.fallbackWrap, style]} pointerEvents="none">
      <Gift3DArtwork giftId={giftId} size={size} />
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
});
