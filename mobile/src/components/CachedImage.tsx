import React from 'react';
import { Image as RNImage, StyleProp, ImageStyle, ImageResizeMode } from 'react-native';
import type { ImageProps as ExpoImageProps } from 'expo-image';

let ExpoImageComponent: any = null;
let hasExpoImageModule = false;

try {
  const { requireNativeModule } = require('expo-modules-core');
  if (requireNativeModule('ExpoImage')) {
    ExpoImageComponent = require('expo-image').Image;
    hasExpoImageModule = true;
  }
} catch {
  hasExpoImageModule = false;
}

export interface CachedImageProps extends Omit<ExpoImageProps, 'source'> {
  source: string | { uri: string } | number | null | undefined;
  style?: StyleProp<ImageStyle>;
  contentFit?: ExpoImageProps['contentFit'];
  fallbackSource?: string | number;
}

export const CachedImage: React.FC<CachedImageProps> = React.memo(({
  source,
  style,
  contentFit = 'cover',
  cachePolicy = 'memory-disk',
  transition = 200,
  fallbackSource,
  ...rest
}) => {
  let resolvedSource: any = source;
  if (typeof source === 'string') {
    resolvedSource = { uri: source };
  }

  if (!resolvedSource || (typeof resolvedSource === 'object' && !resolvedSource.uri)) {
    if (fallbackSource) {
      resolvedSource = typeof fallbackSource === 'string' ? { uri: fallbackSource } : fallbackSource;
    }
  }

  if (hasExpoImageModule && ExpoImageComponent) {
    return (
      <ExpoImageComponent
        source={resolvedSource}
        style={style}
        contentFit={contentFit}
        cachePolicy={cachePolicy}
        transition={transition}
        {...rest}
      />
    );
  }

  const fitStr = String(contentFit || 'cover');
  const resizeMode: ImageResizeMode =
    fitStr === 'contain'
      ? 'contain'
      : fitStr === 'stretch' || fitStr === 'fill'
        ? 'stretch'
        : fitStr === 'center'
          ? 'center'
          : 'cover';

  return (
    <RNImage
      source={resolvedSource}
      style={style as any}
      resizeMode={resizeMode}
      {...(rest as any)}
    />
  );
});

CachedImage.displayName = 'CachedImage';
export default CachedImage;
