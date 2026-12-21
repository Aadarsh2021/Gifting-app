import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Coins,
  Gift,
  History,
  RefreshCw,
  Sparkles,
  XCircle,
} from 'lucide-react-native';
import AppBackground from '../components/AppBackground';
import AppDialog, { AppDialogConfig } from '../components/AppDialog';
import { LinearGradient } from '../components/LinearGradient';
import { RootStackParamList } from '../navigation/RootNavigator';
import {
  createRazorpayOrder,
  fetchCoinPacksApi,
  fetchOrderStatusApi,
  fetchWalletTransactionsApi,
  ServerCoinPack,
  ServerWalletTx,
  verifyRazorpayPayment,
} from '../services/api';
import { isUuid } from '../services/supabase';
import { useAppStore } from '../store/useAppStore';
import { COLORS, GRADIENTS, RADIUS } from '../theme/tokens';
import { formatRelTime } from '../utils/format';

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

export default function WalletRechargeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, setCoins, addTransaction } = useAppStore();

  const [activeTab, setActiveTab] = useState<'recharge' | 'transactions'>('recharge');
  const [packs, setPacks] = useState<ServerCoinPack[]>([]);
  const [firstRechargeEligible, setFirstRechargeEligible] = useState(false);
  const [gatewayConfigured, setGatewayConfigured] = useState(true);
  const [selectedPackId, setSelectedPackId] = useState<string>('p3');
  const [transactions, setTransactions] = useState<ServerWalletTx[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [processingOrder, setProcessingOrder] = useState(false);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);
  const pendingOrderIdRef = useRef<string | null>(null);
  const handledCallbackUrlsRef = useRef<Set<string>>(new Set());

  const loadWalletData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const [packsRes, txRes] = await Promise.all([
          fetchCoinPacksApi(),
          fetchWalletTransactionsApi(),
        ]);
        setPacks(packsRes.packs);
        setFirstRechargeEligible(packsRes.firstRechargeEligible);
        setGatewayConfigured(packsRes.gatewayConfigured);
        setTransactions(txRes.transactions);
        if (typeof txRes.coins === 'number') {
          setCoins(txRes.coins);
        }
        if (packsRes.packs.length > 0 && !packsRes.packs.some((p) => p.id === selectedPackId)) {
          const popular = packsRes.packs.find((p) => p.popular) ?? packsRes.packs[0];
          setSelectedPackId(popular.id);
        }

        const latestPendingOrderId =
          pendingOrderIdRef.current ??
          txRes.transactions.find((t) => t.status === 'pending' && Boolean(t.orderId))?.orderId ??
          null;
        if (latestPendingOrderId) {
          const st = await fetchOrderStatusApi(latestPendingOrderId).catch(() => null);
          if (st && st.status === 'paid') {
            setCoins(st.userCoins);
            pendingOrderIdRef.current = null;
            const refreshedTx = await fetchWalletTransactionsApi().catch(() => null);
            if (refreshedTx) {
              setTransactions(refreshedTx.transactions);
            }
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load wallet details');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedPackId, setCoins],
  );

  useFocusEffect(
    useCallback(() => {
      void loadWalletData(false);
    }, [loadWalletData]),
  );

  const handleCallbackUrl = useCallback(
    (url: string | null) => {
      if (!url || !url.startsWith('indigo://payment/callback')) return;
      if (handledCallbackUrlsRef.current.has(url)) return;
      handledCallbackUrlsRef.current.add(url);

      const params = parseQueryParams(url);
      if (params.cancelled === '1') {
        setProcessingOrder(false);
        setDialog({
          title: 'Payment Cancelled',
          message: 'Checkout was closed before payment completed. No coins were charged.',
          tone: 'info',
          confirmLabel: 'OK',
        });
        void loadWalletData(true);
        return;
      }

      const orderId = params.razorpay_order_id;
      const paymentId = params.razorpay_payment_id;
      const signature = params.razorpay_signature;
      if (!orderId || !paymentId || !signature) return;

      setProcessingOrder(true);
      void verifyRazorpayPayment({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: signature,
      })
        .then((res) => {
          pendingOrderIdRef.current = null;
          if (typeof res.coins === 'number') {
            setCoins(res.coins);
          }
          const isDuplicate = res.status === 'duplicate';
          if (!isDuplicate) {
            addTransaction({
              title: `Coin Recharge (₹${res.inrAmount})`,
              amount: `+${res.coinsCredited.toLocaleString()} Coins`,
              kind: 'credit',
            });
          }
          setDialog({
            title: isDuplicate ? 'Already Credited' : 'Recharge Successful',
            message: isDuplicate
              ? 'This payment was already verified and credited to your wallet.'
              : `${res.coinsCredited.toLocaleString()} coins have been credited to your wallet.`,
            tone: 'success',
            confirmLabel: 'Done',
          });
          void loadWalletData(true);
        })
        .catch((err) => {
          setDialog({
            title: 'Verification Failed',
            message:
              err instanceof Error
                ? err.message
                : 'Could not verify payment signature. Contact support if debited.',
            tone: 'danger',
            confirmLabel: 'OK',
          });
        })
        .finally(() => {
          setProcessingOrder(false);
        });
    },
    [addTransaction, loadWalletData, setCoins],
  );

  useEffect(() => {
    void Linking.getInitialURL().then((initialUrl) => {
      handleCallbackUrl(initialUrl);
    });
    const sub = Linking.addEventListener('url', ({ url }) => {
      handleCallbackUrl(url);
    });

    return () => sub.remove();
  }, [handleCallbackUrl]);

  const selectedPack = packs.find((p) => p.id === selectedPackId) ?? packs[0];

  const startCheckout = async (pack: ServerCoinPack) => {
    if (!user || !isUuid(user.id)) {
      setDialog({
        title: 'Sign In Required',
        message: 'Please sign in with Google or Phone to purchase coins.',
        tone: 'info',
        confirmLabel: 'OK',
      });
      return;
    }

    setProcessingOrder(true);
    try {
      const order = await createRazorpayOrder(pack.id);
      pendingOrderIdRef.current = order.orderId;
      await Linking.openURL(order.checkoutUrl);
    } catch (err) {
      setDialog({
        title: 'Checkout Unavailable',
        message: err instanceof Error ? err.message : 'Unable to start payment checkout.',
        tone: 'danger',
        confirmLabel: 'OK',
      });
    } finally {
      setProcessingOrder(false);
    }
  };

  const confirmPurchase = () => {
    if (!selectedPack || processingOrder) return;
    if (!gatewayConfigured) {
      setDialog({
        title: 'Payment Gateway Unavailable',
        message: 'Razorpay credentials are not configured on the backend server.',
        tone: 'danger',
        confirmLabel: 'OK',
      });
      return;
    }
    setDialog({
      title: 'Confirm Coin Recharge',
      message: `Purchase ${selectedPack.coins.toLocaleString()} Coins for ₹${selectedPack.inr}?`,
      tone: 'info',
      confirmLabel: 'Proceed to Pay',
      cancelLabel: 'Cancel',
      onConfirm: () => {
        void startCheckout(selectedPack);
      },
    });
  };

  const horizontalPad = width >= 600 ? 24 : 16;

  return (
    <View style={styles.screen}>
      <AppBackground themeKey="midnight" />
      <View
        style={[
          styles.shell,
          { paddingTop: Math.max(insets.top + 8, 16), paddingHorizontal: horizontalPad },
        ]}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <ArrowLeft size={18} color={COLORS.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>My Wallet</Text>
          <TouchableOpacity
            onPress={() => void loadWalletData(true)}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel="Refresh wallet"
          >
            <RefreshCw size={16} color={COLORS.goldSoft} />
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadWalletData(true)}
              tintColor={COLORS.goldSoft}
            />
          }
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 24, 32), gap: 14 }}
        >
          {/* Balance Card */}
          <LinearGradient
            colors={GRADIENTS.purpleBanner}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.balanceCard}
          >
            <View style={styles.balanceTop}>
              <View style={{ gap: 4 }}>
                <Text style={styles.balanceLabel}>My Coins</Text>
                <View style={styles.balanceValueRow}>
                  <Coins size={24} color={COLORS.goldSoft} />
                  <Text style={styles.balanceAmount}>
                    {(user?.coins ?? 0).toLocaleString()}
                  </Text>
                </View>
              </View>
              <View style={styles.coinOrb}>
                <Coins size={28} color={COLORS.goldSoft} />
              </View>
            </View>

            <View style={styles.tabSwitchRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setActiveTab('recharge')}
                style={[styles.tabPill, activeTab === 'recharge' && styles.tabPillActive]}
              >
                <Sparkles size={13} color={activeTab === 'recharge' ? '#05050A' : COLORS.textSecondary} />
                <Text style={[styles.tabPillText, activeTab === 'recharge' && styles.tabPillTextActive]}>
                  Recharge
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setActiveTab('transactions')}
                style={[styles.tabPill, activeTab === 'transactions' && styles.tabPillActive]}
              >
                <History size={13} color={activeTab === 'transactions' ? '#05050A' : COLORS.textSecondary} />
                <Text style={[styles.tabPillText, activeTab === 'transactions' && styles.tabPillTextActive]}>
                  Transactions
                </Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color={COLORS.goldSoft} size="large" />
              <Text style={styles.stateText}>Loading wallet...</Text>
            </View>
          ) : error ? (
            <View style={styles.centerBox}>
              <AlertTriangle size={26} color="#F87171" />
              <Text style={styles.stateText}>{error}</Text>
              <TouchableOpacity style={styles.retryBtn} onPress={() => void loadWalletData(false)}>
                <Text style={styles.retryBtnText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : activeTab === 'recharge' ? (
            <>
              {firstRechargeEligible ? (
                <LinearGradient
                  colors={GRADIENTS.burgundyCard}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.bonusBanner}
                >
                  <View style={styles.bonusIconWrap}>
                    <Gift size={20} color={COLORS.goldSoft} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bonusTitle}>First Recharge Bonus</Text>
                    <Text style={styles.bonusSub}>
                      Select any bonus pack below to unlock extra coins on your first top-up!
                    </Text>
                  </View>
                </LinearGradient>
              ) : null}

              <Text style={styles.sectionTitle}>Select Recharge Pack</Text>

              {packs.length === 0 ? (
                <View style={styles.centerBox}>
                  <Text style={styles.stateText}>No recharge packages available right now.</Text>
                </View>
              ) : (
                <View style={styles.packGrid}>
                  {packs.map((pack) => {
                    const selected = pack.id === selectedPack?.id;
                    return (
                      <TouchableOpacity
                        key={pack.id}
                        activeOpacity={0.86}
                        onPress={() => setSelectedPackId(pack.id)}
                        style={[styles.packCard, selected && styles.packCardSelected]}
                      >
                        {pack.popular ? (
                          <View style={styles.popularTag}>
                            <Text style={styles.popularTagText}>Popular</Text>
                          </View>
                        ) : null}
                        <Coins size={24} color={COLORS.goldSoft} />
                        <Text style={styles.packCoins}>{pack.coins.toLocaleString()}</Text>
                        <Text style={styles.packPrice}>₹{pack.inr}</Text>
                        {pack.bonusLabel ? (
                          <View style={styles.bonusChip}>
                            <Text style={styles.bonusChipText}>{pack.bonusLabel}</Text>
                          </View>
                        ) : (
                          <View style={styles.bonusChipMuted}>
                            <Text style={styles.bonusChipMutedText}>Standard</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {selectedPack ? (
                <TouchableOpacity
                  activeOpacity={0.9}
                  disabled={processingOrder}
                  onPress={confirmPurchase}
                >
                  <LinearGradient
                    colors={['#FDE68A', '#E5A93C']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.payCta}
                  >
                    {processingOrder ? (
                      <ActivityIndicator color="#05050A" size="small" />
                    ) : (
                      <Text style={styles.payCtaText}>
                        Recharge {selectedPack.coins.toLocaleString()} Coins · ₹{selectedPack.inr}
                      </Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              ) : null}
            </>
          ) : transactions.length === 0 ? (
            <View style={styles.centerBox}>
              <History size={28} color={COLORS.textMuted} />
              <Text style={styles.stateText}>No transactions yet.</Text>
            </View>
          ) : (
            <View style={styles.txListCard}>
              {transactions.map((tx) => {
                const StatusIcon =
                  tx.status === 'paid'
                    ? CheckCircle2
                    : tx.status === 'failed'
                      ? XCircle
                      : Clock;
                const statusColor =
                  tx.status === 'paid'
                    ? '#34D399'
                    : tx.status === 'failed'
                      ? '#F87171'
                      : '#FBBF24';
                return (
                  <View key={tx.id} style={styles.txRow}>
                    <StatusIcon size={18} color={statusColor} />
                    <View style={styles.txMid}>
                      <Text style={styles.txTitle} numberOfLines={1}>
                        {tx.title}
                      </Text>
                      <Text style={styles.txSub}>
                        {formatRelTime(tx.createdAt)} · {tx.status.toUpperCase()}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.txAmount,
                        tx.kind === 'debit' && { color: '#FB7185' },
                        tx.kind === 'credit' && { color: '#34D399' },
                      ]}
                    >
                      {tx.amount}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      </View>

      <AppDialog dialog={dialog} onClose={() => setDialog(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bgPrimary },
  shell: { flex: 1, width: '100%', maxWidth: 680, alignSelf: 'center' },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(18, 11, 30, 0.85)',
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: COLORS.textPrimary, fontSize: 19, fontWeight: '800' },
  balanceCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    padding: 18,
    gap: 16,
  },
  balanceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceLabel: { color: '#E9D5FF', fontSize: 12.5, fontWeight: '600' },
  balanceValueRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  balanceAmount: { color: COLORS.textPrimary, fontSize: 30, fontWeight: '900', letterSpacing: -0.5 },
  coinOrb: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(245, 208, 138, 0.14)',
    borderWidth: 1.5,
    borderColor: COLORS.goldBorderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabSwitchRow: { flexDirection: 'row', gap: 10 },
  tabPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(7, 6, 13, 0.72)',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  tabPillActive: {
    backgroundColor: COLORS.goldSoft,
    borderColor: COLORS.goldSoft,
  },
  tabPillText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '700' },
  tabPillTextActive: { color: '#05050A', fontWeight: '800' },
  bonusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    padding: 14,
  },
  bonusIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(245, 208, 138, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bonusTitle: { color: COLORS.goldSoft, fontSize: 14, fontWeight: '800' },
  bonusSub: { color: '#E9D5FF', fontSize: 11.5, marginTop: 2 },
  sectionTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '800' },
  packGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  packCard: {
    width: '48.2%',
    backgroundColor: 'rgba(13, 10, 22, 0.9)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingVertical: 16,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 6,
    position: 'relative',
  },
  packCardSelected: {
    borderColor: COLORS.goldSoft,
    backgroundColor: 'rgba(30, 17, 50, 0.92)',
  },
  popularTag: {
    position: 'absolute',
    top: -9,
    right: 10,
    backgroundColor: '#EC4899',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  popularTagText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' },
  packCoins: { color: COLORS.textPrimary, fontSize: 19, fontWeight: '900' },
  packPrice: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '700' },
  bonusChip: {
    backgroundColor: 'rgba(245, 208, 138, 0.16)',
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    marginTop: 2,
  },
  bonusChipText: { color: COLORS.goldSoft, fontSize: 10.5, fontWeight: '800' },
  bonusChipMuted: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginTop: 2,
  },
  bonusChipMutedText: { color: COLORS.textMuted, fontSize: 10.5, fontWeight: '600' },
  payCta: {
    borderRadius: RADIUS.full,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  payCtaText: { color: '#05050A', fontSize: 14.5, fontWeight: '900' },
  txListCard: {
    backgroundColor: 'rgba(13, 10, 22, 0.9)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.borderPurple,
    overflow: 'hidden',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  txMid: { flex: 1, minWidth: 0 },
  txTitle: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700' },
  txSub: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  txAmount: { color: COLORS.goldSoft, fontSize: 13, fontWeight: '800' },
  centerBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 10 },
  stateText: { color: COLORS.textSecondary, fontSize: 13, textAlign: 'center' },
  retryBtn: {
    backgroundColor: COLORS.goldSoft,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
  },
  retryBtnText: { color: '#05050A', fontSize: 12.5, fontWeight: '800' },
});
