import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Rect, Stop, LinearGradient as SvgGradient } from 'react-native-svg';
import { Mic, Pencil, Trash2, Video } from 'lucide-react-native';
import CachedImage from '../../../components/CachedImage';
import { LinearGradient } from '../../../components/LinearGradient';
import { useAppStore } from '../../../store/useAppStore';
import { APP_THEMES } from '../../../theme/tokens';
import { Room } from '../../../types';
import { exploreStyles as styles } from '../styles';

const COVER_GRADIENTS: readonly [string, string][] = [
  ['#1A1536', '#3B185F'],
  ['#2E102B', '#6B1245'],
  ['#0F172A', '#1E3A8A'],
  ['#064E3B', '#1E3A8A'],
  ['#3B0764', '#831843'],
  ['#1E293B', '#312E81'],
];

const AVATAR_COLORS = ['#4F46E5', '#EC4899', '#D97706', '#059669', '#6366F1', '#DB2777'];

export function IndigoMark() {
  return (
    <Svg width={30} height={30} viewBox="0 0 36 36">
      <Defs>
        <SvgGradient id="markRing" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#F5D08A" />
          <Stop offset="60%" stopColor="#818CF8" />
          <Stop offset="100%" stopColor="#EC4899" />
        </SvgGradient>
      </Defs>
      <Circle cx={18} cy={18} r={16.5} fill="#0D0F18" stroke="url(#markRing)" strokeWidth={1.4} />
      <Rect x={11} y={15} width={2.4} height={6} rx={1.2} fill="#F5D08A" opacity={0.75} />
      <Rect x={16.8} y={10.5} width={2.4} height={15} rx={1.2} fill="#F8FAFC" />
      <Rect x={22.6} y={13.5} width={2.4} height={9} rx={1.2} fill="#F5D08A" opacity={0.85} />
    </Svg>
  );
}

export function MiniEqualizer({ color }: { color: string }) {
  const b1 = useRef(new Animated.Value(0.45)).current;
  const b2 = useRef(new Animated.Value(1)).current;
  const b3 = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    const makeLoop = (val: Animated.Value, d: number, low: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(val, { toValue: 1, duration: d, useNativeDriver: true }),
          Animated.timing(val, { toValue: low, duration: d, useNativeDriver: true }),
        ]),
      );
    const l1 = makeLoop(b1, 340, 0.35);
    const l2 = makeLoop(b2, 420, 0.4);
    const l3 = makeLoop(b3, 300, 0.3);
    l1.start();
    l2.start();
    l3.start();
    return () => {
      l1.stop();
      l2.stop();
      l3.stop();
    };
  }, [b1, b2, b3]);

  return (
    <View style={styles.eqWrap}>
      <Animated.View style={[styles.eqBar, { height: 9, backgroundColor: color, transform: [{ scaleY: b1 }] }]} />
      <Animated.View style={[styles.eqBar, { height: 9, backgroundColor: color, transform: [{ scaleY: b2 }] }]} />
      <Animated.View style={[styles.eqBar, { height: 9, backgroundColor: color, transform: [{ scaleY: b3 }] }]} />
    </View>
  );
}

export function AvatarImage({
  uri,
  fallback,
  style,
  textStyle,
}: {
  uri?: string;
  fallback: string;
  style?: object;
  textStyle?: object;
}) {
  const [failed, setFailed] = useState(false);
  if (uri && !failed) {
    return (
      <CachedImage
        source={uri}
        style={style as any}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={200}
        onError={() => setFailed(true)}
      />
    );
  }
  return <Text style={textStyle}>{fallback}</Text>;
}

export const RoomCard = React.memo(function RoomCard({
  item,
  index,
  cardGap,
  coverHeight,
  isOwner,
  onPress,
  onEdit,
  onEnd,
}: {
  item: Room;
  index: number;
  cardGap: number;
  coverHeight: number;
  isOwner?: boolean;
  onPress: () => void;
  onEdit?: () => void;
  onEnd?: () => void;
}) {
  const [coverFailed, setCoverFailed] = useState(false);
  const grad = COVER_GRADIENTS[index % COVER_GRADIENTS.length];
  const avatarBg = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const isVideo = item.category === 'Video';
  const isPK = item.category === 'PK';
  const isGame = item.category === 'Game';
  const occupiedMics = 4 + (index % 7);

  const handlePress = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  }, [onPress]);

  return (
    <TouchableOpacity
      style={[styles.roomCard, { margin: cardGap }]}
      activeOpacity={0.86}
      onPress={handlePress}
    >
      <LinearGradient colors={grad} style={[styles.coverBox, { height: coverHeight }]}>
        {item.coverImage && !coverFailed ? (
          <>
            <CachedImage
              source={item.coverImage}
              style={StyleSheet.absoluteFillObject}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={200}
              onError={() => setCoverFailed(true)}
            />
            <LinearGradient
              colors={['rgba(5,6,10,0.12)', 'rgba(13,15,24,0.94)']}
              style={StyleSheet.absoluteFillObject}
            />
          </>
        ) : null}

        <View style={styles.coverTopRow}>
          <View style={styles.listenerPill}>
            <MiniEqualizer color={isPK ? '#FB7185' : '#F5D08A'} />
            <Text style={styles.listenerText}>{item.listeners}</Text>
          </View>

          {isVideo ? (
            <View style={[styles.modeBadge, styles.modeBadgeVideo]}>
              <Video size={9.5} color="#05060A" />
              <Text style={[styles.modeBadgeText, { color: '#05060A' }]}>
                {item.videoLayout === 'grid' ? 'Multi Cam' : 'Video'}
              </Text>
            </View>
          ) : isPK ? (
            <View style={[styles.modeBadge, styles.modeBadgePk]}>
              <Text style={styles.modeBadgeText}>PK</Text>
            </View>
          ) : isGame ? (
            <View style={[styles.modeBadge, styles.modeBadgeGame]}>
              <Text style={[styles.modeBadgeText, { color: '#05060A' }]}>Game</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.coverBottomRow}>
          <View
            style={[
              styles.hostCoverAvatar,
              {
                borderColor: isPK ? '#FB7185' : 'rgba(255,255,255,0.45)',
                backgroundColor: avatarBg,
              },
            ]}
          >
            <AvatarImage
              uri={item.hostAvatar}
              fallback={item.host.charAt(0)}
              style={styles.hostCoverImg}
              textStyle={styles.hostCoverInitial}
            />
          </View>
          <Text style={styles.langLabel}>{item.lang}</Text>
        </View>
      </LinearGradient>

      <View style={styles.cardFooter}>
        <Text style={styles.roomTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <View style={styles.footerBottom}>
          <View style={styles.hostInfoRow}>
            <View style={styles.avatarStack}>
              <View style={[styles.miniAvatar, { backgroundColor: avatarBg }]}>
                <AvatarImage
                  uri={item.speakerAvatars?.[0] ?? item.hostAvatar}
                  fallback={item.host.charAt(0)}
                  style={styles.miniAvatarImg}
                  textStyle={styles.miniAvText}
                />
              </View>
              <View style={[styles.miniAvatar, { backgroundColor: '#312E81', marginLeft: -5 }]}>
                <AvatarImage
                  uri={item.speakerAvatars?.[1]}
                  fallback="+"
                  style={styles.miniAvatarImg}
                  textStyle={styles.miniAvText}
                />
              </View>
            </View>
            <Text style={styles.hostNameText} numberOfLines={1}>
              {item.host}
            </Text>
          </View>
          <View style={styles.micCountRow}>
            {isVideo ? (
              <Video size={10.5} color="#F5D08A" />
            ) : (
              <Mic size={10.5} color="#94A3B8" />
            )}
            <Text style={styles.micCountText}>
              {isVideo ? (item.videoLayout === 'grid' ? '4 cam' : 'Live') : `${occupiedMics}/12`}
            </Text>
          </View>
        </View>
        {isOwner ? (
          <View style={styles.ownerActionsRow}>
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation?.();
                onEdit?.();
              }}
              style={styles.ownerActionBtn}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            >
              <Pencil size={10} color="#F5D08A" />
              <Text style={styles.ownerEditText}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation?.();
                onEnd?.();
              }}
              style={[styles.ownerActionBtn, styles.ownerEndBtn]}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            >
              <Trash2 size={10} color="#FB7185" />
              <Text style={styles.ownerEndText}>End</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
});

RoomCard.displayName = 'RoomCard';

export function ThemeChooserModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isCompact = width < 360;
  const { appTheme, setAppTheme } = useAppStore();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={onClose} />
        <View
          style={[
            styles.modalSheet,
            {
              paddingHorizontal: isCompact ? 16 : 20,
              paddingBottom: Math.max(insets.bottom + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />

          <Text style={[styles.lbTitle, { marginBottom: 20, marginTop: 10, textAlign: 'center' }]}>
            Choose App Theme
          </Text>
          <Text style={{ color: '#94A3B8', textAlign: 'center', marginBottom: 24, fontSize: 13 }}>
            Change the entire look and feel of the app.
          </Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 }}>
            {Object.entries(APP_THEMES).map(([key, themeDef]) => {
              const isActive = appTheme === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => setAppTheme(key as any)}
                  activeOpacity={0.8}
                  style={{
                    width: '45%',
                    backgroundColor: '#11131D',
                    borderRadius: 16,
                    padding: 16,
                    alignItems: 'center',
                    borderWidth: 2,
                    borderColor: isActive ? '#F5D08A' : 'transparent',
                  }}
                >
                  <LinearGradient
                    colors={themeDef.gradient as any}
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 24,
                      marginBottom: 12,
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.2)',
                    }}
                  />
                  <Text
                    style={{
                      color: isActive ? '#F5D08A' : '#F8FAFC',
                      fontSize: 13,
                      fontWeight: '700',
                      textAlign: 'center',
                    }}
                  >
                    {themeDef.name}
                  </Text>
                  {isActive && <Text style={{ color: '#F5D08A', fontSize: 12, marginTop: 4 }}>✓ Active</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}
