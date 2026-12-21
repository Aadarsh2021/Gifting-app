import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from './LinearGradient';
import { Coins, X, Swords } from 'lucide-react-native';
import { COLORS, GRADIENTS, RADIUS } from '../theme/tokens';
import CachedImage from './CachedImage';
import { GIFTS_CATALOG } from '../data/catalog';
import { GiftDef, GiftTab } from '../types';
import { useAppStore } from '../store/useAppStore';
import { getSocket } from '../services/socket';
import { fetchGiftBackpackApi } from '../services/api';

type TrayTab = GiftTab | 'Bag';

function formatCompactCoins(coins: number): string {
  if (coins >= 1_000_000_000) return `${(coins / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (coins >= 1_000_000) return `${(coins / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (coins >= 100_000) return `${(coins / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return coins.toLocaleString();
}
import CoinRechargeModal from './CoinRechargeModal';
import { AppDialogCard, AppDialogConfig } from './AppDialog';
import Gift3DArtwork from './Gift3DArtwork';

const TABS: { key: TrayTab; label: string }[] = [
  { key: 'Popular', label: 'Popular' },
  { key: 'Lucky 2x-50x', label: 'Lucky' },
  { key: 'Luxury', label: 'Luxury' },
  { key: 'VIP', label: 'VIP' },
  { key: 'Bag', label: 'Bag' },
];

const COMBOS = [1, 10, 66, 99] as const;

function displayGiftName(name: string): string {
  return name.replace(/\bRoyal\b/g, 'Velvet');
}

export interface GiftRecipientOption {
  id: string;
  name: string;
  avatar?: string;
  badge?: string;
  accentColor?: string;
  pkSide?: 'red' | 'blue';
  fourWayIdx?: number;
  available?: boolean;
}

export interface PKGiftFighter {
  id: string;
  name: string;
  avatar?: string;
  available: boolean;
}

export interface PKGiftContext {
  active: boolean;
  red?: PKGiftFighter;
  blue?: PKGiftFighter;
}

interface Props {
  visible: boolean;
  roomId: string;
  targetRecipient?: string;
  recipientOptions?: GiftRecipientOption[];
  pkContext?: PKGiftContext;
  onClose: () => void;
  onGiftSent?: (
    gift: GiftDef,
    combo: number,
    luckyBonus: number,
    multiplier: number,
    recipient: string,
    actualCost: number,
    selectedOption?: GiftRecipientOption,
  ) => void;
}

export default function GiftTrayModal({
  visible,
  roomId,
  targetRecipient,
  recipientOptions,
  pkContext,
  onClose,
  onGiftSent,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user } = useAppStore();

  const [activeTab, setActiveTab] = useState<TrayTab>('Popular');
  const [combo, setCombo] = useState<number>(10);
  const [selectedGift, setSelectedGift] = useState<GiftDef>(GIFTS_CATALOG[0]);
  const [backpackCounts, setBackpackCounts] = useState<Record<number, number>>({});
  const [bagError, setBagError] = useState<string | null>(null);
  const [allSeats, setAllSeats] = useState(false);
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>('');
  const [rechargeOpen, setRechargeOpen] = useState(false);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);
  const wasVisibleRef = useRef(false);

  const loadBackpack = async () => {
    try {
      const res = await fetchGiftBackpackApi();
      const map: Record<number, number> = {};
      for (const item of res.items || []) {
        if (item.quantity > 0) map[item.giftId] = item.quantity;
      }
      setBackpackCounts(map);
      setBagError(null);
    } catch (err) {
      setBackpackCounts({});
      setBagError(err instanceof Error ? err.message : 'Gift Bag unavailable');
    }
  };

  const normalizedOptions = useMemo<GiftRecipientOption[]>(() => {
    const filtered = (recipientOptions ?? []).filter(
      (o) => Boolean(o.id) && o.id !== user?.id && o.available !== false,
    );
    return filtered;
  }, [recipientOptions, user?.id]);

  const isPk1v1 = Boolean(pkContext?.active && (pkContext.red || pkContext.blue));
  const isActivePkFighter = Boolean(
    isPk1v1 &&
      user?.id &&
      (user.id === pkContext?.red?.id || user.id === pkContext?.blue?.id),
  );

  useEffect(() => {
    if (!visible) {
      wasVisibleRef.current = false;
      return;
    }
    if (!wasVisibleRef.current) {
      wasVisibleRef.current = true;
      setAllSeats(false);
      void loadBackpack();
      const match = targetRecipient
        ? normalizedOptions.find((o) => o.name === targetRecipient || o.id === targetRecipient)
        : undefined;
      setSelectedRecipientId((match ?? normalizedOptions[0])?.id ?? '');
    }
  }, [visible, targetRecipient, normalizedOptions]);

  const activeOption = useMemo(
    () => normalizedOptions.find((o) => o.id === selectedRecipientId),
    [normalizedOptions, selectedRecipientId],
  );

  const useBackpack = activeTab === 'Bag';
  const bagGifts = useMemo(
    () => GIFTS_CATALOG.filter((g) => (backpackCounts[g.id] ?? 0) > 0),
    [backpackCounts],
  );
  const recipientName = allSeats ? 'All Seats' : activeOption?.name || targetRecipient || 'Select Fighter';
  const gifts = useBackpack ? bagGifts : GIFTS_CATALOG.filter((g) => g.tab === activeTab);
  const selectedBagQty = backpackCounts[selectedGift.id] ?? 0;
  const unitCost = selectedGift.coinCost * combo;
  const recipientCount = allSeats ? Math.max(1, normalizedOptions.length) : 1;
  const requiredBagUnits = combo * recipientCount;
  const totalCost = useBackpack ? 0 : unitCost * recipientCount;
  const hasRecipient = allSeats ? normalizedOptions.length > 0 : Boolean(activeOption?.id);
  const pkModeActive = isPk1v1 || (normalizedOptions.length > 0 && normalizedOptions[0].pkSide !== undefined);

  const isCompact = width < 360;
  const isShort = height < 660;
  const sheetWidth = Math.min(width, 540);
  const horizontalPad = isCompact ? 14 : 18;
  const cols = isCompact ? 3 : 4;
  const gridGap = 8;
  const tileWidth = Math.floor(
    (sheetWidth - horizontalPad * 2 - gridGap * (cols - 1)) / cols,
  );

  const handleSend = () => {
    if (isActivePkFighter) {
      setDialog({
        title: 'PK Battle Rule',
        message: 'Active PK fighters cannot send gifts during their own battle.',
        tone: 'info',
        confirmLabel: 'OK',
      });
      return;
    }

    if (!hasRecipient) {
      setDialog({
        title: 'No recipient available',
        message: 'Join a room with another seated participant to send gifts.',
        tone: 'info',
        confirmLabel: 'OK',
      });
      return;
    }

    if (useBackpack) {
      if (selectedBagQty < requiredBagUnits) {
        setDialog({
          title: 'Insufficient Bag Quantity',
          message: `You have ${selectedBagQty}× ${displayGiftName(selectedGift.name)} in your Bag, but need ${requiredBagUnits}× for this send.`,
          tone: 'info',
          confirmLabel: 'OK',
        });
        return;
      }
    } else if (!user || user.coins < totalCost) {
      setDialog({
        title: 'Insufficient Coins',
        message: `You need ${totalCost.toLocaleString()} Coins to send ${displayGiftName(selectedGift.name)} x${combo}${allSeats ? ` to ${recipientCount} seats` : ''}. Top up with +10% UPI bonus.`,
        tone: 'gold',
        cancelLabel: 'Cancel',
        confirmLabel: 'Recharge',
        onConfirm: () => setRechargeOpen(true),
      });
      return;
    }

    const giftLabel = displayGiftName(selectedGift.name);
    const receiverId = allSeats ? 'all-seats' : activeOption?.id ?? '';
    if (!receiverId || receiverId === user?.id) {
      setDialog({
        title: 'Invalid recipient',
        message: 'You cannot send a gift to yourself.',
        tone: 'info',
        confirmLabel: 'OK',
      });
      return;
    }

    if (__DEV__ && isPk1v1) {
      console.info('[PK-GIFT] emit gift:send', {
        roomId,
        senderId: user?.id,
        receiverId,
        pkSide: activeOption?.pkSide,
        giftId: selectedGift.id,
        combo,
      });
    }

    getSocket().emit('gift:send', {
      idempotencyKey: `${user?.id || 'u'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      senderId: user?.id,
      senderName: user?.name,
      receiverId,
      roomId,
      giftId: selectedGift.id,
      combo,
      allSeats,
      useBackpack,
      giftName: `${giftLabel} x${combo}`,
    });

    if (useBackpack) {
      setBackpackCounts((prev) => ({
        ...prev,
        [selectedGift.id]: Math.max(0, (prev[selectedGift.id] ?? 0) - requiredBagUnits),
      }));
    }

    onGiftSent?.(
      selectedGift,
      combo,
      0,
      1,
      recipientName,
      totalCost,
      allSeats ? undefined : activeOption,
    );
    onClose();
  };

  return (
    <>
      <Modal
        visible={visible && !rechargeOpen}
        transparent
        animationType="slide"
        onRequestClose={onClose}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              {
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 14, 20),
                maxHeight: Math.min(height * 0.86, 620),
              },
            ]}
          >
            <View style={styles.handle} />

            {/* Receiver Header */}
            {isPk1v1 ? (
              <View style={styles.pkSelectorWrap}>
                <View style={styles.pkSelectorHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Swords size={14} color={COLORS.gold} />
                    <Text style={styles.pkSelectorTitle}>Support PK Fighter</Text>
                  </View>
                  <TouchableOpacity
                    onPress={onClose}
                    style={styles.closeBtn}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityRole="button"
                    accessibilityLabel="Close gift tray"
                  >
                    <X size={16} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>
                <View style={styles.pkFighterRow}>
                  {(['red', 'blue'] as const).map((side) => {
                    const fighter = side === 'red' ? pkContext?.red : pkContext?.blue;
                    const isSelf = Boolean(fighter?.id && fighter.id === user?.id);
                    const canSelect = Boolean(fighter?.id && fighter.available && !isSelf);
                    const isSelected = Boolean(canSelect && activeOption?.id === fighter?.id);
                    const teamColor = side === 'red' ? '#E11D48' : '#9333EA';
                    const teamBg =
                      side === 'red' ? 'rgba(225,29,72,0.16)' : 'rgba(147,51,234,0.18)';
                    return (
                      <TouchableOpacity
                        key={side}
                        activeOpacity={canSelect ? 0.85 : 1}
                        disabled={!canSelect}
                        onPress={() => {
                          if (!fighter?.id || !canSelect) return;
                          if (__DEV__) {
                            console.info('[PK-GIFT] select fighter', {
                              side,
                              fighterId: fighter.id,
                              available: fighter.available,
                            });
                          }
                          setAllSeats(false);
                          setSelectedRecipientId(fighter.id);
                        }}
                        style={[
                          styles.pkFighterCard,
                          isSelected && {
                            borderColor: teamColor,
                            backgroundColor: teamBg,
                          },
                          !canSelect && { opacity: 0.48 },
                        ]}
                      >
                        <View style={[styles.pkFighterAvWrap, { borderColor: teamColor }]}>
                          {fighter?.avatar ? (
                            <CachedImage
                              source={fighter.avatar}
                              style={styles.pkFighterAvImg}
                              contentFit="cover"
                            />
                          ) : (
                            <Text style={[styles.miniAvText, { color: COLORS.gold }]}>
                              {(fighter?.name || side).charAt(0).toUpperCase()}
                            </Text>
                          )}
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.pkTeamLabel, { color: side === 'red' ? '#FDA4AF' : '#D8B4FE' }]}>
                            {side === 'red' ? 'RED TEAM' : 'BLUE TEAM'}
                          </Text>
                          <Text style={styles.pkFighterName} numberOfLines={1}>
                            {fighter?.name || 'Fighter'}
                          </Text>
                          {isSelf ? (
                            <Text style={styles.pkFighterStatus}>You</Text>
                          ) : !fighter?.available ? (
                            <Text style={[styles.pkFighterStatus, { color: COLORS.danger }]}>
                              Disconnected
                            </Text>
                          ) : isSelected ? (
                            <Text style={[styles.pkFighterStatus, { color: COLORS.gold }]}>
                              Selected ✓
                            </Text>
                          ) : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : (
              <View style={styles.receiverRow}>
                <Text style={styles.toLabel}>Send To:</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.receiverScroll}
                  style={{ flex: 1 }}
                >
                  {normalizedOptions.length === 0 ? (
                    <View style={[styles.hostPill, { opacity: 0.65 }]}>
                      <Text style={styles.hostPillText} numberOfLines={1}>
                        No other seated participants
                      </Text>
                    </View>
                  ) : (
                    normalizedOptions.map((opt) => {
                      const isSelected = !allSeats && activeOption?.id === opt.id;
                      const accent = opt.accentColor || COLORS.gold;
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          onPress={() => {
                            setAllSeats(false);
                            setSelectedRecipientId(opt.id);
                          }}
                          activeOpacity={0.85}
                          style={[
                            styles.hostPill,
                            isSelected && {
                              borderColor: accent,
                              backgroundColor: `${accent}22`,
                            },
                          ]}
                        >
                          <View style={[styles.miniAv, { backgroundColor: `${accent}30` }]}>
                            {opt.avatar ? (
                              <CachedImage source={opt.avatar} style={styles.miniAvImg} contentFit="cover" />
                            ) : (
                              <Text style={[styles.miniAvText, { color: accent }]}>
                                {opt.name.charAt(0).toUpperCase()}
                              </Text>
                            )}
                          </View>
                          {opt.badge ? (
                            <Text style={[styles.recipientBadge, { color: accent }]}>
                              {opt.badge}
                            </Text>
                          ) : null}
                          <Text
                            style={[styles.hostPillText, isSelected && { color: '#FFFFFF', fontWeight: 'bold' }]}
                            numberOfLines={1}
                          >
                            {opt.name} {isSelected && '✓'}
                          </Text>
                        </TouchableOpacity>
                      );
                    })
                  )}
                  {!pkModeActive && normalizedOptions.length > 0 && (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => setAllSeats((v) => !v)}
                      style={[
                        styles.allSeatsPill,
                        allSeats && { borderColor: COLORS.goldSoft, backgroundColor: 'rgba(245, 208, 138, 0.22)' },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Send gift to all seated hosts and guests"
                    >
                      <Text style={[styles.allSeatsText, allSeats && { color: COLORS.goldSoft }]}>
                        All Seats {allSeats ? '✓' : `(${normalizedOptions.length})`}
                      </Text>
                    </TouchableOpacity>
                  )}
                </ScrollView>

                <TouchableOpacity
                  onPress={onClose}
                  style={styles.closeBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close gift tray"
                >
                  <X size={16} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>
            )}

            {/* Underline Category Tabs */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabRow}
            >
              {TABS.map((t) => {
                const active = activeTab === t.key;
                return (
                  <TouchableOpacity
                    key={t.key}
                    onPress={() => {
                      setActiveTab(t.key);
                      if (t.key === 'Bag') {
                        void loadBackpack();
                        const firstBag = GIFTS_CATALOG.find((g) => (backpackCounts[g.id] ?? 0) > 0);
                        if (firstBag) setSelectedGift(firstBag);
                      } else {
                        const first = GIFTS_CATALOG.find((g) => g.tab === t.key);
                        if (first) setSelectedGift(first);
                      }
                    }}
                    style={[styles.tab, active && styles.tabActive]}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Gift Grid */}
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: isShort ? 190 : 250 }}
              contentContainerStyle={[styles.giftGrid, { gap: gridGap }]}
            >
              {gifts.length === 0 ? (
                <View style={{ width: '100%', paddingVertical: 28, alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: bagError ? '#F87171' : COLORS.textSecondary, fontSize: 13, fontWeight: '700', textAlign: 'center' }}>
                    {useBackpack ? (bagError || 'Your Gift Bag is empty') : 'No gifts available'}
                  </Text>
                  {useBackpack ? (
                    <Text style={{ color: COLORS.textMuted, fontSize: 11.5, textAlign: 'center' }}>
                      {bagError
                        ? 'Gift Bag inventory is not available on this server yet.'
                        : 'Buy gifts in the Gifts Store to stock your Bag.'}
                    </Text>
                  ) : null}
                </View>
              ) : gifts.map((g) => {
                const selected = selectedGift.id === g.id;
                const bagQty = backpackCounts[g.id] ?? 0;
                return (
                  <TouchableOpacity
                    key={g.id}
                    activeOpacity={0.86}
                    onPress={() => setSelectedGift(g)}
                    style={[
                      styles.giftCard,
                      { width: tileWidth },
                      selected && styles.giftSelected,
                    ]}
                  >
                    {g.isLucky ? (
                      <View style={styles.luckyBadge}>
                        <Text style={styles.luckyBadgeText}>2x-50x</Text>
                      </View>
                    ) : g.id >= 6 ? (
                      <View style={styles.badge3d}>
                        <Text style={styles.badge3dText}>3D</Text>
                      </View>
                    ) : null}
                    <View style={styles.giftIconCircle}>
                      <Gift3DArtwork giftId={g.id} size={42} />
                    </View>
                    <Text style={styles.giftName} numberOfLines={1}>
                      {displayGiftName(g.name)}
                    </Text>
                    <View style={styles.costRow}>
                      {useBackpack ? (
                        <Text style={[styles.giftCost, { color: '#34D399' }]}>×{bagQty} in Bag</Text>
                      ) : (
                        <>
                          <Coins size={10} color="#F5D08A" />
                          <Text style={styles.giftCost}>{g.coinCost.toLocaleString()}</Text>
                        </>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Selected Recipient Summary + Multiplier + Send Row */}
            {activeOption ? (
              <View style={styles.targetSummaryRow}>
                <Text style={styles.targetSummaryLabel}>To:</Text>
                {activeOption.avatar ? (
                  <CachedImage
                    source={activeOption.avatar}
                    style={styles.targetSummaryAv}
                    contentFit="cover"
                  />
                ) : null}
                <Text style={styles.targetSummaryName} numberOfLines={1}>
                  {activeOption.name}
                </Text>
                {activeOption.pkSide ? (
                  <View
                    style={[
                      styles.targetTeamTag,
                      {
                        backgroundColor:
                          activeOption.pkSide === 'red' ? '#E11D48' : '#9333EA',
                      },
                    ]}
                  >
                    <Text style={styles.targetTeamTagText}>
                      {activeOption.pkSide === 'red' ? 'RED TEAM' : 'BLUE TEAM'}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : isPk1v1 ? (
              <Text style={styles.selectPromptText}>
                Select an available RED or BLUE fighter above to send a gift.
              </Text>
            ) : null}

            <View style={styles.sendRow}>
              <View style={styles.comboRow}>
                {COMBOS.map((c) => {
                  const active = combo === c;
                  return (
                    <TouchableOpacity
                      key={c}
                      onPress={() => setCombo(c)}
                      style={[
                        styles.comboPill,
                        isCompact && { paddingHorizontal: 9 },
                        active && styles.comboActive,
                      ]}
                    >
                      <Text style={[styles.comboText, active && { color: COLORS.bgPrimary }]}>
                        {c}x
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                onPress={handleSend}
                activeOpacity={0.9}
                disabled={!hasRecipient || isActivePkFighter || (useBackpack && selectedBagQty < requiredBagUnits)}
                style={!hasRecipient || isActivePkFighter || (useBackpack && selectedBagQty < requiredBagUnits) ? { opacity: 0.45 } : undefined}
              >
                <LinearGradient
                  colors={GRADIENTS.goldHighlight}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.sendBtn}
                >
                  <Text style={styles.sendText}>
                    {isActivePkFighter
                      ? 'Fighter Mode'
                      : useBackpack
                        ? `Send Bag • ×${requiredBagUnits}`
                        : `Send • ${totalCost.toLocaleString()}`}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>

            {/* Bottom Balance & Recharge */}
            <View style={styles.bottomBar}>
              <View style={styles.balLeft}>
                <Coins size={15} color="#F5D08A" />
                <Text style={styles.balText} numberOfLines={1}>{formatCompactCoins(user?.coins ?? 0)}</Text>
              </View>
              <TouchableOpacity
                style={styles.rechargeBtn}
                onPress={() => setRechargeOpen(true)}
                activeOpacity={0.85}
              >
                <Text style={styles.rechargeText}>+ Top up (10% Bonus)</Text>
              </TouchableOpacity>
            </View>
          </View>

          {dialog ? (
            <AppDialogCard {...dialog} onClose={() => setDialog(null)} />
          ) : null}
        </View>
      </Modal>

      <CoinRechargeModal visible={rechargeOpen} onClose={() => setRechargeOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.74)',
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: COLORS.goldBorder,
    gap: 10,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.goldBorder,
    alignSelf: 'center',
  },
  pkSelectorWrap: {
    gap: 8,
  },
  pkSelectorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pkSelectorTitle: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  pkFighterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  pkFighterCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1.5,
    borderColor: COLORS.borderSubtle,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pkFighterAvWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    backgroundColor: COLORS.bgCardElevated,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pkFighterAvImg: {
    width: '100%',
    height: '100%',
    borderRadius: 17,
  },
  pkTeamLabel: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  pkFighterName: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  pkFighterStatus: {
    color: COLORS.textSecondary,
    fontSize: 9.5,
    fontWeight: '700',
    marginTop: 1,
  },
  miniAvImg: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  targetSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  targetSummaryLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  targetSummaryAv: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  targetSummaryName: {
    color: COLORS.textPrimary,
    fontSize: 11.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  targetTeamTag: {
    marginLeft: 'auto',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  targetTeamTagText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  selectPromptText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  receiverRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  receiverScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  toLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  hostPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#171A26',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    maxWidth: 170,
  },
  recipientBadge: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  miniAv: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(245,208,138,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniAvText: { color: '#F5D08A', fontSize: 10, fontWeight: '800' },
  hostPillText: { color: '#F8FAFC', fontSize: 12, fontWeight: '700', flexShrink: 1 },
  allSeatsPill: {
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.35)',
    backgroundColor: 'rgba(245,208,138,0.08)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  allSeatsActive: { backgroundColor: '#F5D08A', borderColor: '#F5D08A' },
  allSeatsText: { color: '#F5D08A', fontSize: 11, fontWeight: '700' },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRow: {
    gap: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  tab: { paddingVertical: 8, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: '#F5D08A' },
  tabText: { color: '#94A3B8', fontSize: 13.5, fontWeight: '600' },
  tabTextActive: { color: '#F8FAFC', fontWeight: '800' },
  giftGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  giftCard: {
    backgroundColor: COLORS.bgPrimary,
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    gap: 5,
  },
  giftSelected: {
    borderColor: COLORS.gold,
    backgroundColor: 'rgba(245,208,138,0.14)',
  },
  luckyBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(244,114,182,0.2)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  luckyBadgeText: { color: '#F472B6', fontSize: 8.5, fontWeight: '800' },
  badge3d: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(245,208,138,0.18)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  badge3dText: { color: '#F5D08A', fontSize: 8, fontWeight: '900' },
  giftIconCircle: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftName: { color: '#F8FAFC', fontSize: 11, fontWeight: '700' },
  costRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  giftCost: { color: '#F5D08A', fontSize: 11, fontWeight: '800' },
  sendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  comboRow: { flexDirection: 'row', gap: 6 },
  comboPill: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: '#171A26',
  },
  comboActive: { backgroundColor: '#F5D08A' },
  comboText: { color: '#CBD5E1', fontWeight: '800', fontSize: 12 },
  sendBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: RADIUS.full },
  sendText: { color: '#05060A', fontWeight: '800', fontSize: 13 },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  balLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 },
  balText: { color: '#F5D08A', fontSize: 14, fontWeight: '800', flexShrink: 1 },
  rechargeBtn: {
    backgroundColor: 'rgba(245,208,138,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.35)',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  rechargeText: { color: '#F5D08A', fontSize: 11.5, fontWeight: '700' },
});
