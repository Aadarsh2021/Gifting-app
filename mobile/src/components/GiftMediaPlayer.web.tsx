import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';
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

export function preloadGiftMedia(gifts: GiftDef[]): void {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  gifts.forEach((g) => {
    if (g.animationUrl && (g.animationType === 'svga' || g.animationType === 'lottie')) {
      if (!g.animationUrl.includes('github.com')) {
        fetch(g.animationUrl, { mode: 'cors' }).catch(() => undefined);
      }
    }
  });
}

function WebSvgaPlayer({
  url,
  size,
  isFullScreen,
  onFinish,
  onError,
}: {
  url: string;
  size: number;
  isFullScreen: boolean;
  onFinish?: () => void;
  onError: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let player: any = null;

    (async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const SVGA = require('svgaplayerweb');
        if (cancelled || !containerRef.current) return;
        const PlayerCtor = SVGA.Player || (SVGA as any).default?.Player;
        const ParserCtor = SVGA.Parser || (SVGA as any).default?.Parser;
        if (!PlayerCtor || !ParserCtor) {
          onError();
          return;
        }
        player = new PlayerCtor(containerRef.current);
        player.loops = 1;
        player.clearsAfterStop = false;
        player.onFinished(() => {
          if (!cancelled) onFinish?.();
        });
        const parser = new ParserCtor();
        parser.load(
          url,
          (videoItem: any) => {
            if (cancelled || !player) return;
            player.setVideoItem(videoItem);
            player.startAnimation();
          },
          () => {
            if (!cancelled) onError();
          },
        );
      } catch {
        if (!cancelled) onError();
      }
    })();

    return () => {
      cancelled = true;
      try {
        player?.stopAnimation?.();
        player?.clear?.();
      } catch {
        // ignore cleanup errors
      }
    };
  }, [url, onFinish, onError]);

  const dimStyle: React.CSSProperties = isFullScreen
    ? { width: '100%', height: '100%', pointerEvents: 'none' }
    : { width: size, height: size, pointerEvents: 'none' };

  return <div ref={containerRef} style={dimStyle} />;
}

/**
 * Web Alpha-MP4 (VAP-style) compositor:
 * Reads a vertically stacked MP4 (top half RGB, bottom half grayscale alpha mask)
 * and composites transparent 60fps frames onto a <canvas>.
 */
function WebAlphaMp4Player({
  url,
  size,
  isFullScreen,
  onFinish,
  onError,
}: {
  url: string;
  size: number;
  isFullScreen: boolean;
  onFinish?: () => void;
  onError: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let rafId = 0;

    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.playsInline = true;
    video.muted = true;
    video.autoplay = true;
    video.src = url;

    const bufferCanvas = document.createElement('canvas');
    const bufferCtx = bufferCanvas.getContext('2d', { willReadFrequently: true });

    const renderFrame = () => {
      if (cancelled) return;
      const outCanvas = canvasRef.current;
      if (outCanvas && bufferCtx && video.readyState >= 2 && video.videoWidth > 0) {
        const w = video.videoWidth;
        const halfH = Math.floor(video.videoHeight / 2);
        if (halfH > 0) {
          if (bufferCanvas.width !== w || bufferCanvas.height !== video.videoHeight) {
            bufferCanvas.width = w;
            bufferCanvas.height = video.videoHeight;
            outCanvas.width = w;
            outCanvas.height = halfH;
          }
          bufferCtx.drawImage(video, 0, 0, w, video.videoHeight);
          const rgbData = bufferCtx.getImageData(0, 0, w, halfH);
          const alphaData = bufferCtx.getImageData(0, halfH, w, halfH);
          const pixels = rgbData.data;
          const alphaPixels = alphaData.data;
          for (let i = 0; i < pixels.length; i += 4) {
            pixels[i + 3] = alphaPixels[i];
          }
          const outCtx = outCanvas.getContext('2d');
          outCtx?.putImageData(rgbData, 0, 0);
        }
      }
      if (!video.paused && !video.ended) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    video.onplay = () => {
      rafId = requestAnimationFrame(renderFrame);
    };
    video.onended = () => {
      if (!cancelled) onFinish?.();
    };
    video.onerror = () => {
      if (!cancelled) onError();
    };
    video.play().catch(() => {
      if (!cancelled) onError();
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      video.pause();
      video.src = '';
    };
  }, [url, onFinish, onError]);

  const canvasStyle: React.CSSProperties = isFullScreen
    ? { width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }
    : { width: size, height: size, objectFit: 'contain', pointerEvents: 'none' };

  return <canvas ref={canvasRef} style={canvasStyle} />;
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
    if (animationType === 'svga') {
      return (
        <View style={[boxStyle, styles.center, style]} pointerEvents="none">
          <WebSvgaPlayer
            url={animationUrl}
            size={size}
            isFullScreen={isFullScreen}
            onFinish={onFinish}
            onError={() => setFailed(true)}
          />
        </View>
      );
    }

    if (animationType === 'lottie') {
      return (
        <View style={[boxStyle, styles.center, style]} pointerEvents="none">
          <DotLottieReact
            src={animationUrl}
            autoplay
            loop={false}
            style={
              isFullScreen
                ? { width: '100%', height: '100%' }
                : { width: size, height: size }
            }
          />
        </View>
      );
    }

    if (animationType === 'vap_mp4') {
      return (
        <View style={[boxStyle, styles.center, style]} pointerEvents="none">
          <WebAlphaMp4Player
            url={animationUrl}
            size={size}
            isFullScreen={isFullScreen}
            onFinish={onFinish}
            onError={() => setFailed(true)}
          />
        </View>
      );
    }
  }

  return (
    <View style={[styles.center, style]} pointerEvents="none">
      <Gift3DArtwork giftId={giftId} size={size} />
    </View>
  );
}

const styles = StyleSheet.create({
  fullBox: {
    width: '100%',
    height: '100%',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
