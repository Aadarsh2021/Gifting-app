import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
  Coins,
  Gift,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react-native';
import AppBackground from '../components/AppBackground';
import AppDialog, { AppDialogConfig } from '../components/AppDialog';
import Gift3DArtwork from '../components/Gift3DArtwork';
import { LinearGradient } from '../components/LinearGradient';
import { RootStackParamList } from '../navigation/RootNavigator';
import {
  fetchGiftsCatalogApi,
  purchaseStoreGiftApi,
  ServerGiftItem,
} from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { COLORS, GRADIENTS, RADIUS } from '../theme/tokens';
import { formatCompactCoins } from '../utils/format';

type StoreCategory = 'All' | 'Luxury' | 'Effects' | 'Festival';
const CATEGORIES: StoreCategory[] = ['All', 'Luxury', 'Effects', 'Festival'];

function createIdempotencyKey(): string {
  return `gstore_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export default function GiftsStoreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, setCoins, addTransaction } = useAppStore();

  const [category, setCategory] = useState<StoreCategory>('All');
  const [gifts, setGifts] = useState<ServerGiftItem[]>([]);
  const [selectedGiftId, setSelectedGiftId] = useState<number>(1);
  const [quantity, setQuantity] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const [bagAvailable, setBagAvailable] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);
  const pendingAttemptRef = useRef<{ signature: string; key: string } | null>(null);

  const loadCatalog = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetchGiftsCatalogApi();
        setGifts(res.gifts || []);
        setBagAvailable(res.bagAvailable !== false);
        if (typeof res.coins === 'number') {
          setCoins(res.coins);
        }
        if (res.gifts.length > 0 && !res.gifts.some((g) => g.id === selectedGiftId)) {
          setSelectedGiftId(res.gifts[0].id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load gifts store');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedGiftId, setCoins],
  );

  useFocusEffect(
    useCallback(() => {
      void loadCatalog(false);
    }, [loadCatalog]),
  );

  const filteredGifts = useMemo(
    () =>
      category === 'All'
        ? gifts
        : gifts.filter((g) => g.category === category),
    [category, gifts],
  );

  const selectedGift = useMemo(
    () => gifts.find((g) => g.id === selectedGiftId) ?? filteredGifts[0] ?? gifts[0],
    [filteredGifts, gifts, selectedGiftId],
  );

  const totalCost = (selectedGift?.coinCost ?? 0) * quantity;

  const executePurchase = async (gift: ServerGiftItem, qty: number) => {
    setPurchasing(true);
    const attemptSig = `${gift.id}:${qty}`;
    if (!pendingAttemptRef.current || pendingAttemptRef.current.signature !== attemptSig) {
      pendingAttemptRef.current = { signature: attemptSig, key: createIdempotencyKey() };
    }
    const idempotencyKey = pendingAttemptRef.current.key;
    try {
      const res = await purchaseStoreGiftApi({
        giftId: gift.id,
        quantity: qty,
        idempotencyKey,
      });
      pendingAttemptRef.current = null;
      setCoins(res.coins);
      const nextBagQty = Number(res.inventoryQuantity ?? (gift.ownedQuantity ?? 0) + res.quantity);
      setGifts((prev) =>
        prev.map((item) =>
          item.id === res.giftId ? { ...item, ownedQuantity: nextBagQty } : item,
        ),
      );
      if (res.status !== 'duplicate') {
        addTransaction({
          title: `Gift Bag: ${res.giftName} ×${res.quantity}`,
          amount: `-${res.totalCost.toLocaleString()} Coins`,
          kind: 'debit',
        });
      }
      setDialog({
        title: res.status === 'duplicate' ? 'Already Added' : 'Added to Gift Bag',
        message:
          res.status === 'duplicate'
            ? `This purchase was already processed. You have ${nextBagQty}× ${res.giftName} in your Bag.`
            : `Purchased ${res.quantity}× ${res.giftName} for ${res.totalCost.toLocaleString()} Coins (${nextBagQty}× now in your Bag to send in any live room).`,
        tone: 'success',
        confirmLabel: 'Done',
      });
    } catch (err) {
      setDialog({
        title: 'Purchase Failed',
        message: err instanceof Error ? err.message : 'Could not complete gift purchase.',
        tone: 'danger',
        confirmLabel: 'OK',
      });
    } finally {
      setPurchasing(false);
    }
  };

  const handleConfirmPurchase = () => {
    if (!selectedGift || purchasing) return;
    if (!user || user.coins < totalCost) {
      setDialog({
        title: 'Insufficient Coins',
        message: `You need ${totalCost.toLocaleString()} Coins, but your balance is ${(user?.coins ?? 0).toLocaleString()} Coins.`,
        tone: 'info',
        confirmLabel: 'Recharge Coins',
        cancelLabel: 'Cancel',
        onConfirm: () => navigation.navigate('WalletRecharge'),
      });
      return;
    }

    setDialog({
      title: 'Confirm Gift Purchase',
      message: `Spend ${totalCost.toLocaleString()} Coins for ${quantity}× ${selectedGift.name}?`,
      tone: 'info',
      confirmLabel: 'Confirm',
      cancelLabel: 'Cancel',
      onConfirm: () => {
        void executePurchase(selectedGift, quantity);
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
          <Text style={styles.headerTitle}>Gifts</Text>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigation.navigate('WalletRecharge')}
            style={styles.coinPill}
          >
            <Coins size={13} color={COLORS.goldSoft} />
            <Text style={styles.coinText}>{formatCompactCoins(user?.coins ?? 0)}</Text>
          </TouchableOpacity>
        </View>

        {/* Category Tabs */}
        <View style={styles.catRow}>
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <TouchableOpacity
                key={cat}
                activeOpacity={0.85}
                onPress={() => setCategory(cat)}
                style={[styles.catPill, active && styles.catPillActive]}
              >
                <Text style={[styles.catText, active && styles.catTextActive]}>{cat}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadCatalog(true)}
              tintColor={COLORS.goldSoft}
            />
          }
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 130, 150), gap: 14 }}
        >
          {/* Featured Banner */}
          <LinearGradient
            colors={GRADIENTS.purpleBanner}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroBanner}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.heroTitle}>Send Gifts</Text>
              <Text style={styles.heroSub}>Make Them Special</Text>
            </View>
            <View style={styles.heroBadge}>
              <Gift size={26} color={COLORS.goldSoft} />
            </View>
          </LinearGradient>

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color={COLORS.goldSoft} size="large" />
              <Text style={styles.stateText}>Loading gifts catalog...</Text>
            </View>
          ) : error ? (
            <View style={styles.centerBox}>
              <AlertTriangle size={26} color="#F87171" />
              <Text style={styles.stateText}>{error}</Text>
              <TouchableOpacity style={styles.retryBtn} onPress={() => void loadCatalog(false)}>
                <Text style={styles.retryBtnText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : filteredGifts.length === 0 ? (
            <View style={styles.centerBox}>
              <Sparkles size={26} color={COLORS.textMuted} />
              <Text style={styles.stateText}>No gifts in this category.</Text>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {!bagAvailable ? (
                <View style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.4)', borderRadius: 12, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={16} color="#FBBF24" />
                  <Text style={{ color: '#FDE68A', fontSize: 12, flex: 1 }}>
                    Gift Bag purchases require database migration v16 before stocking items.
                  </Text>
                </View>
              ) : null}
              <View style={styles.grid}>
              {filteredGifts.map((gift) => {
                const selected = gift.id === selectedGift?.id;
                return (
                  <TouchableOpacity
                    key={gift.id}
                    activeOpacity={0.85}
                    onPress={() => setSelectedGiftId(gift.id)}
                    style={[styles.giftCard, selected && styles.giftCardSelected]}
                  >
                    {gift.isLucky ? (
                      <View style={styles.luckyBadge}>
                        <Text style={styles.luckyText}>Up to {gift.maxMultiplier}x</Text>
                      </View>
                    ) : null}
                    <Gift3DArtwork giftId={gift.id} size={52} />
                    <Text style={styles.giftName} numberOfLines={1}>
                      {gift.name}
                    </Text>
                    <View style={styles.priceRow}>
                      <Coins size={11} color={COLORS.goldSoft} />
                      <Text style={styles.giftPrice}>{gift.coinCost.toLocaleString()}</Text>
                    </View>
                    {(gift.ownedQuantity ?? 0) > 0 ? (
                      <Text style={{ color: '#34D399', fontSize: 10, fontWeight: '800' }}>
                        In Bag: ×{gift.ownedQuantity}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
              </View>
            </View>
          )}
        </ScrollView>

        {/* Bottom Quantity + Send Gift Bar */}
        {selectedGift ? (
          <View
            style={[
              styles.bottomBar,
              {
                paddingBottom: Math.max(insets.bottom + 12, 16),
                paddingHorizontal: horizontalPad,
              },
            ]}
          >
            <View style={styles.qtyRow}>
              <Text style={styles.qtyLabel}>
                Selected: <Text style={{ color: COLORS.goldSoft }}>{selectedGift.name}</Text>
              </Text>
              <View style={styles.qtyControls}>
                <TouchableOpacity
                  onPress={() => setQuantity((q) => Math.max(1, q - 1))}
                  style={styles.qtyBtn}
                >
                  <Minus size={14} color={COLORS.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.qtyValue}>{quantity}</Text>
                <TouchableOpacity
                  onPress={() => setQuantity((q) => Math.min(99, q + 1))}
                  style={styles.qtyBtn}
                >
                  <Plus size={14} color={COLORS.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.9}
              disabled={purchasing}
              onPress={handleConfirmPurchase}
            >
              <LinearGradient
                colors={['#FDE68A', '#E5A93C']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.sendBtn}
              >
                {purchasing ? (
                  <ActivityIndicator color="#05050A" size="small" />
                ) : (
                  <Text style={styles.sendBtnText}>
                    Buy for Bag ({totalCost.toLocaleString()} Coins)
                  </Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        ) : null}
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
    marginBottom: 12,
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
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(18, 11, 30, 0.85)',
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  coinText: { color: COLORS.goldSoft, fontSize: 12, fontWeight: '800' },
  catRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  catPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(14, 10, 22, 0.9)',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
  },
  catPillActive: { backgroundColor: COLORS.goldSoft, borderColor: COLORS.goldSoft },
  catText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  catTextActive: { color: '#05050A', fontWeight: '800' },
  heroBanner: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroTitle: { color: COLORS.textPrimary, fontSize: 19, fontWeight: '800' },
  heroSub: { color: '#E9D5FF', fontSize: 12.5, fontWeight: '500' },
  heroBadge: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(245, 208, 138, 0.14)',
    borderWidth: 1,
    borderColor: COLORS.goldBorderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  giftCard: {
    width: '31.2%',
    backgroundColor: 'rgba(13, 10, 22, 0.9)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 6,
    position: 'relative',
  },
  giftCardSelected: {
    borderColor: COLORS.goldSoft,
    backgroundColor: 'rgba(30, 17, 50, 0.92)',
  },
  luckyBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(236, 72, 153, 0.25)',
    borderWidth: 0.8,
    borderColor: '#EC4899',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
  },
  luckyText: { color: '#F9A8D4', fontSize: 8.5, fontWeight: '800' },
  giftName: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  giftPrice: { color: COLORS.goldSoft, fontSize: 11.5, fontWeight: '800' },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(7, 6, 13, 0.96)',
    borderTopWidth: 1,
    borderTopColor: COLORS.goldBorder,
    paddingTop: 12,
    gap: 10,
  },
  qtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qtyLabel: { color: COLORS.textSecondary, fontSize: 12.5, fontWeight: '700' },
  qtyControls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  qtyBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#1E1132',
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyValue: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '800', minWidth: 22, textAlign: 'center' },
  sendBtn: {
    borderRadius: RADIUS.full,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnText: { color: '#05050A', fontSize: 14.5, fontWeight: '900' },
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
