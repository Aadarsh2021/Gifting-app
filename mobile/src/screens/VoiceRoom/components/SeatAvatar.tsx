import React, { memo, useEffect, useRef, useState } from 'react';
import { View, Text, Animated, StyleSheet } from 'react-native';
import CachedImage from '../../../components/CachedImage';

export const SeatAvatar = memo(function SeatAvatar({
  uri,
  label,
  isSpeaking = false,
}: {
  uri?: string;
  label: string;
  isSpeaking?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isSpeaking) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.15, duration: 400, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isSpeaking, pulseAnim]);

  return (
    <View style={styles.seatAvatarWrap}>
      {isSpeaking && (
        <Animated.View
          style={[
            styles.speakingRing,
            { transform: [{ scale: pulseAnim }], borderColor: '#10B981' },
          ]}
        />
      )}
      {!failed && uri ? (
        <CachedImage
          source={uri}
          style={styles.seatAvatarImg}
          contentFit="cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Text style={styles.seatInitial}>{label.charAt(0).toUpperCase()}</Text>
      )}
    </View>
  );
});

SeatAvatar.displayName = 'SeatAvatar';

const styles = StyleSheet.create({
  seatAvatarWrap: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  speakingRing: {
    position: 'absolute',
    top: -3,
    left: -3,
    right: -3,
    bottom: -3,
    borderRadius: 999,
    borderWidth: 2,
  },
  seatAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
  },
  seatInitial: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '700',
  },
});

export default SeatAvatar;
