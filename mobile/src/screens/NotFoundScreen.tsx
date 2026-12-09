import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Svg, { Circle, Path, Line } from 'react-native-svg';
import { ArrowLeft, Compass } from 'lucide-react-native';
import { LinearGradient } from '../components/LinearGradient';
import { RADIUS } from '../theme/tokens';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAppStore } from '../store/useAppStore';

export default function NotFoundScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user } = useAppStore();

  const isCompact = width < 360;
  const isShort = height < 660;
  const emblemSize = isCompact ? 116 : isShort ? 124 : 140;

  const handleHome = () => {
    const target: keyof RootStackParamList = user ? 'MainTabs' : 'Auth';
    navigation.reset({
      index: 0,
      routes: [{ name: target }],
    });
  };

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: Math.max(insets.top + 16, 28),
          paddingBottom: Math.max(insets.bottom + 20, 28),
          paddingHorizontal: isCompact ? 20 : 28,
        },
      ]}
    >
      <View style={styles.content}>
        <View style={[styles.emblemWrap, { width: emblemSize, height: emblemSize }]}>
          <Svg width={emblemSize} height={emblemSize} viewBox="0 0 140 140">
            <Circle
              cx="70"
              cy="70"
              r="62"
              fill="#0D0F18"
              stroke="rgba(245,208,138,0.22)"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />
            <Circle
              cx="70"
              cy="70"
              r="46"
              fill="#11131D"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1.2"
            />
            <Path
              d="M52 54 C52 44, 88 44, 88 54 V70 C88 80, 52 80, 52 70 Z"
              fill="none"
              stroke="#F5D08A"
              strokeWidth="2.4"
            />
            <Path
              d="M44 68 C44 84, 96 84, 96 68"
              fill="none"
              stroke="rgba(245,208,138,0.55)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <Line
              x1="70"
              y1="82"
              x2="70"
              y2="96"
              stroke="#F5D08A"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <Line
              x1="56"
              y1="96"
              x2="84"
              y2="96"
              stroke="rgba(245,208,138,0.65)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <Line
              x1="44"
              y1="96"
              x2="96"
              y2="44"
              stroke="#F87171"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </Svg>
        </View>

        <View style={styles.codePill}>
          <Text style={styles.codeText}>404</Text>
        </View>

        <Text style={[styles.title, isCompact && { fontSize: 22 }]}>Page not found</Text>
        <Text style={styles.subtitle}>
          This room link expired or the page you opened isn&apos;t available anymore.
        </Text>

        <View style={styles.actions}>
          <TouchableOpacity activeOpacity={0.9} onPress={handleHome} style={styles.primaryWrap}>
            <LinearGradient
              colors={['#FDE68A', '#E5A93C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.primaryBtn}
            >
              <Compass size={17} color="#05060A" />
              <Text style={styles.primaryText}>
                {user ? 'Back to Party' : 'Go to Sign In'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          {navigation.canGoBack() ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => navigation.goBack()}
              style={styles.secondaryBtn}
            >
              <ArrowLeft size={16} color="#CBD5E1" />
              <Text style={styles.secondaryText}>Go back</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#05060A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    gap: 12,
  },
  emblemWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  codePill: {
    backgroundColor: 'rgba(245,208,138,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.28)',
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  codeText: {
    color: '#F5D08A',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 310,
  },
  actions: {
    width: '100%',
    gap: 10,
    marginTop: 10,
  },
  primaryWrap: {
    width: '100%',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.full,
  },
  primaryText: {
    color: '#05060A',
    fontSize: 14.5,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    borderRadius: RADIUS.full,
    backgroundColor: '#11131D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  secondaryText: {
    color: '#CBD5E1',
    fontSize: 14,
    fontWeight: '700',
  },
});
