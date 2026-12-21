import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Coins, X } from 'lucide-react-native';
import { LinearGradient } from './LinearGradient';
import { COLORS, RADIUS } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { createRazorpayOrder, verifyRazorpayPayment } from '../services/api';
import { isUuid } from '../services/supabase';
import { AppDialogCard, AppDialogConfig } from './AppDialog';

function formatCompactCoins(coins: number): string {
  if (coins >= 1_000_000_000) return `${(coins / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (coins >= 1_000_000) return `${(coins / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (coins >= 100_000) return `${(coins / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return coins.toLocaleString();
}

export const RECHARGE_PACKS = [
  { id: 'p1', inr: 49, coins: 500, bonus: '' },
  { id: 'p2', inr: 199, coins: 2200, bonus: '+10%' },
  { id: 'p3', inr: 499, coins: 5800, bonus: '+15%' },
  { id: 'p4', inr: 999, coins: 12000, bonus: '+20%' },
];

function parseQueryParams(url: string): Record<string, string> {
  const qIndex = url.indexOf('?');
  if (qIndex === -1) return {};
  const query = url.slice(qIndex + 1).split('#')[0] || '';
  const out: Record<string, string> = {};
  for (const part of query.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const key = decodeURIComponent(eq === -1 ? part : part.slice(0, eq));
    const val = decodeURIComponent(eq === -1 ? '' : part.slice(eq + 1));
    out[key] = val;
  }
  return out;
}

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function CoinRechargeModal({ visible, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user, updateProfile, addTransaction } = useAppStore();
  const [credited, setCredited] = useState<{ inr: number; coins: number } | null>(null);
  const [busyPackId, setBusyPackId] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);
  const pendingPackRef = useRef<{ inr: number; coins: number } | null>(null);
  const handledCallbackUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!visible) {
      setCredited(null);
      setBusyPackId(null);
      setVerifying(false);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const sub = Linking.addEventListener('url', ({ url }) => {
      if (!url.startsWith('indigo://payment/callback')) return;
      if (handledCallbackUrlsRef.current.has(url)) return;
      handledCallbackUrlsRef.current.add(url);
      const params = parseQueryParams(url);
      if (params.cancelled === '1') {
        setBusyPackId(null);
        setVerifying(false);
        setDialog({
          title: 'Payment cancelled',
          message: 'Checkout was closed before payment completed.',
          tone: 'info',
          confirmLabel: 'OK',
        });
        return;
      }

      const orderId = params.razorpay_order_id;
      const paymentId = params.razorpay_payment_id;
      const signature = params.razorpay_signature;
      if (!orderId || !paymentId || !signature) return;

      setVerifying(true);
      void verifyRazorpayPayment({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: signature,
      })
        .then((res) => {
          const fallbackInr = pendingPackRef.current?.inr ?? 0;
          const fallbackCoins = pendingPackRef.current?.coins ?? 0;
          const isDuplicate = res.status === 'duplicate';
          const coinsCredited = res.coinsCredited || fallbackCoins;
          const inrAmount = res.inrAmount || fallbackInr;

          if (typeof res.coins === 'number') {
            updateProfile({ coins: res.coins });
          }

          if (!isDuplicate) {
            addTransaction({
              title: `UPI Top-Up (₹${inrAmount})`,
              amount: `+${coinsCredited.toLocaleString()} Coins`,
              kind: 'credit',
            });
          }
          setCredited({ inr: inrAmount, coins: coinsCredited });
        })
        .catch((err) => {
          setDialog({
            title: 'Verification failed',
            message:
              err instanceof Error
                ? err.message
                : 'Could not verify payment signature. Contact support if debited.',
            tone: 'danger',
            confirmLabel: 'OK',
          });
        })
        .finally(() => {
          setBusyPackId(null);
          setVerifying(false);
        });
    });

    return () => {
      sub.remove();
    };
  }, [visible, updateProfile, addTransaction]);

  const isCompact = width < 360;
  const isTablet = width >= 600;
  const horizontalPad = isCompact ? 16 : 20;
  const sheetMaxWidth = isTablet ? 540 : 480;
  const gridContentWidth = Math.min(width, sheetMaxWidth) - horizontalPad * 2;
  const packWidth = Math.floor((gridContentWidth - 10) / 2);

  const handleBuy = async (pack: (typeof RECHARGE_PACKS)[number]) => {
    if (busyPackId || verifying) return;

    if (user && isUuid(user.id)) {
      setBusyPackId(pack.id);
      pendingPackRef.current = { inr: pack.inr, coins: pack.coins };
      try {
        const order = await createRazorpayOrder(pack.id);
        await Linking.openURL(order.checkoutUrl);
      } catch (err) {
        setDialog({
          title: 'Checkout unavailable',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to start Razorpay checkout right now.',
          tone: 'danger',
          confirmLabel: 'OK',
        });
      } finally {
        setBusyPackId(null);
      }
      return;
    }

    setDialog({
      title: 'Sign in required',
      message: 'Please sign in with Google or Phone to recharge coins.',
      tone: 'info',
      confirmLabel: 'OK',
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              maxWidth: sheetMaxWidth,
              maxHeight: Math.min(Math.round(height * 0.82), 540),
              paddingHorizontal: horizontalPad,
              paddingBottom: Math.max(insets.bottom + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>{credited ? 'Payment complete' : 'Top up coins'}</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Close recharge modal"
            >
              <X size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          {credited ? (
            <View style={styles.successBox}>
              <View style={styles.successIcon}>
                <Check size={26} color="#05060A" strokeWidth={2.8} />
              </View>
              <Text style={styles.successCoins}>+{credited.coins.toLocaleString()} Coins</Text>
              <Text style={styles.successSub}>
                ₹{credited.inr} UPI top-up added to your wallet
              </Text>
              <View style={styles.balRow}>
                <Text style={styles.balLabel}>New balance</Text>
                <View style={styles.balValRow}>
                  <Coins size={14} color="#F5D08A" />
                  <Text style={styles.balVal} numberOfLines={1}>{formatCompactCoins(user?.coins ?? 0)}</Text>
                </View>
              </View>
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={onClose}
                style={{ width: '100%', marginTop: 4 }}
              >
                <LinearGradient
                  colors={['#FDE68A', '#E5A93C']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.doneBtn}
                >
                  <Text style={styles.doneText}>Done</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }}>
              <View style={{ gap: 12 }}>
                <View style={styles.balRow}>
                  <Text style={styles.balLabel}>Current balance</Text>
                  <View style={styles.balValRow}>
                    <Coins size={14} color="#F5D08A" />
                    <Text style={styles.balVal} numberOfLines={1}>{formatCompactCoins(user?.coins ?? 0)}</Text>
                  </View>
                </View>

                <View style={styles.packGrid}>
                  {RECHARGE_PACKS.map((p) => {
                    const isBusy = busyPackId === p.id;
                    return (
                      <TouchableOpacity
                        key={p.id}
                        activeOpacity={0.85}
                        disabled={Boolean(busyPackId) || verifying}
                        style={[styles.packCard, { width: packWidth }]}
                        onPress={() => void handleBuy(p)}
                      >
                        {p.bonus ? (
                          <View style={styles.bonusPill}>
                            <Text style={styles.bonusText}>{p.bonus}</Text>
                          </View>
                        ) : null}
                        <Coins size={20} color="#F5D08A" />
                        <Text style={styles.packCoins}>{p.coins.toLocaleString()}</Text>
                        <View style={styles.pricePill}>
                          {isBusy ? (
                            <ActivityIndicator size="small" color="#05060A" />
                          ) : (
                            <Text style={styles.packPrice}>₹{p.inr}</Text>
                          )}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.note}>
                  {verifying ? 'Verifying payment signature...' : 'Razorpay UPI / Card checkout'}
                </Text>
              </View>
            </ScrollView>
          )}
        </View>

        {dialog ? <AppDialogCard {...dialog} onClose={() => setDialog(null)} /> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#11131D',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingTop: 10,
    gap: 12,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'center',
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#F8FAFC', fontSize: 17, fontWeight: '700' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  balRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#171A26',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
  },
  balLabel: { color: '#94A3B8', fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
  balValRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 },
  balVal: { color: '#F5D08A', fontSize: 15, fontWeight: '800', flexShrink: 1 },
  packGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  packCard: {
    backgroundColor: '#171A26',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    paddingVertical: 16,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 6,
  },
  bonusPill: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(52,211,153,0.16)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  bonusText: { color: '#34D399', fontSize: 10, fontWeight: '700' },
  packCoins: { color: '#F8FAFC', fontSize: 19, fontWeight: '800' },
  pricePill: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    marginTop: 2,
  },
  packPrice: { color: '#05060A', fontSize: 12.5, fontWeight: '800' },
  note: { color: '#64748B', fontSize: 11.5, textAlign: 'center', paddingTop: 2 },
  successBox: {
    alignItems: 'center',
    gap: 12,
    paddingTop: 8,
    paddingBottom: 4,
  },
  successIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successCoins: {
    color: '#F8FAFC',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  successSub: {
    color: '#94A3B8',
    fontSize: 13.5,
    textAlign: 'center',
    marginTop: -4,
  },
  doneBtn: {
    paddingVertical: 13.5,
    borderRadius: RADIUS.full,
    alignItems: 'center',
  },
  doneText: { color: '#05060A', fontSize: 14.5, fontWeight: '800' },
});
