import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Image,
  StyleSheet,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CommonActions, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { LinearGradient } from '../components/LinearGradient';
import {
  Settings,
  Coins,
  Shield,
  ShieldCheck,
  ChevronRight,
  Zap,
  Crown,
  Trash2,
  X,
  LogOut,
  History,
  UserCheck,
  Car,
  Award,
  Sparkles,
  Edit3,
  Copy,
  Check,
  MapPin,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { RootStackParamList } from '../navigation/RootNavigator';
import VipPerksModal from '../components/VipPerksModal';
import CoinRechargeModal from '../components/CoinRechargeModal';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';

const MY_AVATAR = 'https://i.pravatar.cc/200?u=indigo-djsir';

export default function WalletScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {
    user,
    rooms,
    followingIds,
    transactions,
    updateBalances,
    updateProfile,
    setUser,
    toggleFollow,
    addTransaction,
  } = useAppStore();

  const [vipVisible, setVipVisible] = useState(false);
  const [rechargeVisible, setRechargeVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [txVisible, setTxVisible] = useState(false);
  const [listModal, setListModal] = useState<'following' | 'rooms' | null>(null);
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const [upiId, setUpiId] = useState('aarav.mehta@okicici');
  const [lastPayout, setLastPayout] = useState('Last Payout: ₹1,200 (IMPS 18s)');

  // Edit profile form state
  const [draftName, setDraftName] = useState(user?.name || 'DJ Sir');
  const [draftCity, setDraftCity] = useState(user?.city || 'Mumbai, IN');
  const [draftLang, setDraftLang] = useState(user?.language || 'Hindi');

  const inrValue = user ? ((user.points / 10000) * 80).toFixed(2) : '0.00';
  const inrNumeric = Number(inrValue);
  const wealthLv = user?.wealthLevel ?? 18;
  const charmLv = user?.charmLevel ?? 14;
  const wealthPct = Math.min(100, Math.max(74, wealthLv * 4));
  const charmPct = Math.min(100, Math.max(62, charmLv * 4));
  const displayName = user?.name || 'DJ Sir';
  const displayId = user?.isVanityId ? '7777' : String(user?.uid ?? 7777);
  const isTablet = width >= 600;
  const horizontalPad = isTablet ? 24 : width < 360 ? 12 : 16;

  const openSettings = () => {
    setDraftName(user?.name || 'DJ Sir');
    setDraftCity(user?.city || 'Mumbai, IN');
    setDraftLang(user?.language || 'Hindi');
    setSettingsVisible(true);
  };

  const saveProfile = () => {
    const cleanName = draftName.trim();
    if (cleanName.length < 2) {
      Alert.alert('Invalid Name', 'Please enter at least 2 characters.');
      return;
    }
    updateProfile({
      name: cleanName,
      city: draftCity.trim() || 'India',
      language: draftLang,
    });
    setSettingsVisible(false);
  };

  const handleCopyId = () => {
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const resetToAuth = () => {
    setSettingsVisible(false);
    setUser(null);
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'Auth' }],
      }),
    );
  };

  const handleWithdraw = () => {
    if (!upiId.includes('@')) {
      Alert.alert('Invalid UPI ID', 'Please enter a valid UPI ID (e.g. name@okicici).');
      return;
    }
    if (inrNumeric < 100) {
      Alert.alert(
        'Minimum ₹100 Required',
        `Current host earnings: ₹${inrValue}. Earn ₹${(100 - inrNumeric).toFixed(2)} more to withdraw.`,
      );
      return;
    }
    const pointsToDeduct = user?.points ?? 0;
    updateBalances(0, -pointsToDeduct);
    addTransaction({
      title: `Host Payout (${upiId})`,
      amount: `₹${inrValue}`,
      kind: 'payout',
    });
    setLastPayout(`Last Payout: ₹${inrValue} (${upiId})`);
    Alert.alert('Instant UPI Payout Sent', `₹${inrValue} transferred via IMPS to ${upiId}!`);
  };

  const deleteAccount = () => {
    Alert.alert(
      'Delete Account (DPDP)',
      'This will permanently delete your account and personal data under DPDP rules. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Request Deletion',
          style: 'destructive',
          onPress: resetToAuth,
        },
      ],
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom + 28, 36),
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Luxury Gradient Hero Header */}
        <LinearGradient
          colors={['#312E81', '#6D28D9', '#9D174D']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.heroBanner,
            {
              paddingTop: Math.max(insets.top + 12, 20),
              paddingHorizontal: horizontalPad,
            },
          ]}
        >
          <View style={styles.topHeader}>
            <View style={styles.svipTopPill}>
              <Crown size={12} color="#2A1700" />
              <Text style={styles.svipTopText}>SVIP 4 • ACTIVE</Text>
            </View>
            <View style={styles.headerBtns}>
              <TouchableOpacity style={styles.glassIconBtn} onPress={() => setTxVisible(true)}>
                <History size={16} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.glassIconBtn} onPress={openSettings}>
                <Settings size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.heroProfileRow}>
            <TouchableOpacity activeOpacity={0.9} onPress={openSettings} style={styles.avatarWrap}>
              <LinearGradient colors={[COLORS.gold, COLORS.accentMagenta, COLORS.gold]} style={styles.avatarRing}>
                <View style={styles.avatarInner}>
                  {!avatarFailed ? (
                    <Image
                      source={{ uri: MY_AVATAR }}
                      style={styles.avatarImg}
                      resizeMode="cover"
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    <Text style={styles.avatarText}>{displayName.slice(0, 2).toUpperCase()}</Text>
                  )}
                </View>
              </LinearGradient>
              <View style={styles.vipOverlapBadge}>
                <Crown size={9} color="#2A1700" />
                <Text style={styles.vipOverlapText}>VIP 4</Text>
              </View>
            </TouchableOpacity>

            <View style={styles.profileMeta}>
              <View style={styles.nameEditRow}>
                <Text style={styles.profileName} numberOfLines={1}>{displayName}</Text>
                <TouchableOpacity onPress={openSettings} style={styles.editPill}>
                  <Edit3 size={11} color="#FFFFFF" />
                  <Text style={styles.editPillText}>Edit</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.profileSubRow}>
                <TouchableOpacity onPress={handleCopyId} style={styles.idPill}>
                  <Text style={styles.idPillText}>ID: {displayId}</Text>
                  {copiedId ? <Check size={10} color="#2A1700" /> : <Copy size={10} color="#2A1700" />}
                </TouchableOpacity>
                <View style={styles.locPill}>
                  <MapPin size={10} color="rgba(255,255,255,0.85)" />
                  <Text style={styles.locationText}>
                    {user?.language ?? 'Hindi'} • {user?.city ?? 'Mumbai, IN'}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Frosted Social Stats Strip */}
          <View style={styles.heroStatsBar}>
            <View style={styles.statCol}>
              <Text style={styles.statValue}>1,284</Text>
              <Text style={styles.statLabel}>Followers</Text>
            </View>
            <View style={styles.statDivider} />
            <TouchableOpacity style={styles.statCol} onPress={() => setListModal('following')}>
              <Text style={styles.statValue}>{followingIds.length}</Text>
              <Text style={styles.statLabel}>Following</Text>
            </TouchableOpacity>
            <View style={styles.statDivider} />
            <TouchableOpacity style={styles.statCol} onPress={() => setListModal('rooms')}>
              <Text style={styles.statValue}>{rooms.length}</Text>
              <Text style={styles.statLabel}>Live Rooms</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        <View style={[styles.bodyWrap, { paddingHorizontal: horizontalPad }]}>
          {/* Nobility Medals & Perks Strip */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.medalRow}>
            <TouchableOpacity style={styles.medalPill} onPress={() => setVipVisible(true)}>
              <Car size={13} color={COLORS.gold} />
              <Text style={styles.medalText}>Neon Sports Car</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.medalPill} onPress={() => setVipVisible(true)}>
              <Award size={13} color={COLORS.accentMagenta} />
              <Text style={styles.medalText}>PK Champion</Text>
            </TouchableOpacity>
            <View style={styles.medalPillEmerald}>
              <ShieldCheck size={13} color={COLORS.emerald} />
              <Text style={[styles.medalText, { color: COLORS.emerald }]}>KYC Verified</Text>
            </View>
          </ScrollView>

          {/* 2-Column Wealth & Charm Level Cards */}
          <View style={styles.xpGridRow}>
            <View style={styles.xpCard}>
              <View style={styles.xpHeaderRow}>
                <View style={styles.xpTitleRow}>
                  <Sparkles size={13} color={COLORS.gold} />
                  <Text style={[styles.xpLabel, { color: COLORS.gold }]}>Wealth Lv.{wealthLv}</Text>
                </View>
                <Text style={styles.xpPct}>{wealthPct}%</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${wealthPct}%`, backgroundColor: COLORS.gold }]} />
              </View>
            </View>

            <View style={styles.xpCard}>
              <View style={styles.xpHeaderRow}>
                <View style={styles.xpTitleRow}>
                  <Crown size={13} color={COLORS.accentMagenta} />
                  <Text style={[styles.xpLabel, { color: COLORS.accentMagenta }]}>Charm Lv.{charmLv}</Text>
                </View>
                <Text style={styles.xpPct}>{charmPct}%</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${charmPct}%`, backgroundColor: COLORS.accentMagenta }]} />
              </View>
            </View>
          </View>

          {/* Family Guild Card */}
          <TouchableOpacity activeOpacity={0.85} style={styles.familyCard} onPress={() => setVipVisible(true)}>
            <View style={styles.familyLeft}>
              <LinearGradient colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]} style={styles.familyBadge}>
                <Shield size={20} color="#FFFFFF" />
              </LinearGradient>
              <View>
                <Text style={styles.familyTitle}>Family: Royal Royals</Text>
                <Text style={styles.familySub}>Rank #3 • 42 Members • 1.84M Combat Pts</Text>
              </View>
            </View>
            <ChevronRight size={20} color={COLORS.textSecondary} />
          </TouchableOpacity>

          {/* Gradient Coins Wallet Card */}
          <LinearGradient
            colors={['#1E1B4B', '#312E81']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.coinsCard}
          >
            <View>
              <Text style={styles.coinsLabel}>Indigo Coins Balance</Text>
              <View style={styles.coinsRow}>
                <Coins size={24} color={COLORS.gold} />
                <Text style={styles.coinsValue}>{(user?.coins ?? 14850).toLocaleString()}</Text>
              </View>
            </View>
            <TouchableOpacity activeOpacity={0.9} onPress={() => setRechargeVisible(true)}>
              <LinearGradient
                colors={[COLORS.gold, '#D97706']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.rechargeBtn}
              >
                <Text style={styles.rechargeText}>+ Top Up</Text>
              </LinearGradient>
            </TouchableOpacity>
          </LinearGradient>

          {/* Host Earnings (75% Split) Card */}
          <View style={styles.earningsCard}>
            <View style={styles.earningsHeader}>
              <Text style={styles.earningsTitle}>Host Earnings (75% Fair Split)</Text>
              <View style={styles.kycBadge}>
                <ShieldCheck size={13} color={COLORS.emerald} />
                <Text style={styles.kycText}>IMPS Ready</Text>
              </View>
            </View>

            <View style={styles.amountRow}>
              <Text style={styles.amountValue}>₹{inrValue}</Text>
              <Text style={styles.rateNote}>10,000 pts = ₹80</Text>
            </View>

            <View style={styles.upiInputBox}>
              <Text style={styles.upiPrefix}>UPI:</Text>
              <TextInput
                value={upiId}
                onChangeText={setUpiId}
                placeholder="yourname@okicici"
                placeholderTextColor={COLORS.textSecondary}
                autoCapitalize="none"
                style={styles.upiInput}
              />
            </View>

            <TouchableOpacity activeOpacity={0.9} style={styles.withdrawBtn} onPress={handleWithdraw}>
              <Zap size={17} color={COLORS.bgPrimary} />
              <Text style={styles.withdrawText}>Instant UPI Withdraw (Min ₹100)</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.payoutFooter} onPress={() => setTxVisible(true)}>
              <Text style={styles.payoutNote} numberOfLines={1}>{lastPayout}</Text>
              <Text style={styles.payoutSettled}>View History →</Text>
            </TouchableOpacity>
          </View>

          {/* VIP Perks & DPDP Account Actions */}
          <View style={styles.footerActions}>
            <TouchableOpacity style={styles.vipPerksBtn} onPress={() => setVipVisible(true)}>
              <Crown size={15} color={COLORS.gold} />
              <Text style={styles.vipPerksText} numberOfLines={1}>
                VIP Perks ({user?.vipDaysLeft ?? 30}d)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.deleteBtn} onPress={deleteAccount}>
              <Trash2 size={14} color={COLORS.danger} />
              <Text style={styles.deleteText} numberOfLines={1}>Delete (DPDP)</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      <VipPerksModal visible={vipVisible} onClose={() => setVipVisible(false)} />
      <CoinRechargeModal visible={rechargeVisible} onClose={() => setRechargeVisible(false)} />

      {/* Settings & Edit Profile Modal */}
      <Modal visible={settingsVisible} transparent animationType="slide" onRequestClose={() => setSettingsVisible(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Edit Profile &amp; Settings</Text>
              <TouchableOpacity onPress={() => setSettingsVisible(false)} style={styles.closeBtn}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Stage Name</Text>
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              placeholder="Stage Name"
              placeholderTextColor={COLORS.textSecondary}
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>City / Region</Text>
            <TextInput
              value={draftCity}
              onChangeText={setDraftCity}
              placeholder="Mumbai, IN"
              placeholderTextColor={COLORS.textSecondary}
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>Primary Language</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {INDIAN_LANGUAGES.map((lang) => {
                const active = draftLang === lang;
                return (
                  <TouchableOpacity
                    key={lang}
                    onPress={() => setDraftLang(lang)}
                    style={[styles.langChip, active && styles.langChipActive]}
                  >
                    <Text style={[styles.langChipText, active && { color: '#FFFFFF' }]}>{lang}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity style={styles.saveBtn} onPress={saveProfile}>
              <Text style={styles.saveBtnText}>Save Profile</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.logoutBtn} onPress={resetToAuth}>
              <LogOut size={15} color={COLORS.danger} />
              <Text style={styles.logoutText}>Log Out</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Transaction Ledger Modal */}
      <Modal visible={txVisible} transparent animationType="slide" onRequestClose={() => setTxVisible(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { maxHeight: '75%', paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Transaction History</Text>
              <TouchableOpacity onPress={() => setTxVisible(false)} style={styles.closeBtn}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {transactions.map((tx) => (
                <View key={tx.id} style={styles.txRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.txTitle}>{tx.title}</Text>
                    <Text style={styles.txTime}>{tx.time}</Text>
                  </View>
                  <Text
                    style={[
                      styles.txAmt,
                      tx.kind === 'credit' && { color: COLORS.gold },
                      tx.kind === 'payout' && { color: COLORS.emerald },
                      tx.kind === 'debit' && { color: COLORS.accentMagenta },
                    ]}
                  >
                    {tx.amount}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Following / Live Rooms Inspector Modal */}
      <Modal visible={!!listModal} transparent animationType="slide" onRequestClose={() => setListModal(null)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { maxHeight: '75%', paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {listModal === 'following' ? `Following (${followingIds.length})` : `Active Rooms (${rooms.length})`}
              </Text>
              <TouchableOpacity onPress={() => setListModal(null)} style={styles.closeBtn}>
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {listModal === 'following' ? (
                followingIds.length === 0 ? (
                  <Text style={styles.emptyListText}>You aren&apos;t following anyone yet.</Text>
                ) : (
                  followingIds.map((person) => (
                    <View key={person} style={styles.txRow}>
                      <TouchableOpacity
                        style={styles.personRow}
                        onPress={() => {
                          setListModal(null);
                          setViewedProfile({ name: person });
                        }}
                      >
                        <UserCheck size={16} color={COLORS.emerald} />
                        <Text style={styles.txTitle}>{person}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.unfollowBtn} onPress={() => toggleFollow(person)}>
                        <Text style={styles.unfollowText}>Unfollow</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )
              ) : (
                rooms.map((rm) => (
                  <TouchableOpacity
                    key={rm.id}
                    style={styles.txRow}
                    onPress={() => {
                      setListModal(null);
                      navigation.navigate('VoiceRoom', {
                        roomId: rm.id,
                        title: rm.title,
                        hostName: rm.host,
                        category: rm.category,
                      });
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.txTitle}>{rm.title}</Text>
                      <Text style={styles.txTime}>{rm.host} • {rm.lang} • {rm.listeners} listening</Text>
                    </View>
                    <Text style={styles.joinLink}>Join →</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <UserProfileModal
        visible={!!viewedProfile}
        profile={viewedProfile}
        onClose={() => setViewedProfile(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bgPrimary },
  container: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  heroBanner: {
    paddingBottom: 18,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    gap: 16,
  },
  topHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  svipTopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  svipTopText: { color: '#2A1700', fontSize: 10.5, fontWeight: '900', letterSpacing: 0.4 },
  headerBtns: { flexDirection: 'row', gap: 8 },
  glassIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(11, 15, 25, 0.35)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroProfileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarWrap: { width: 82, height: 82, alignItems: 'center', justifyContent: 'center' },
  avatarRing: { width: 78, height: 78, borderRadius: 39, padding: 3, alignItems: 'center', justifyContent: 'center' },
  avatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 36,
    backgroundColor: COLORS.bgCard,
    borderWidth: 2,
    borderColor: COLORS.bgPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800' },
  vipOverlapBadge: {
    position: 'absolute',
    bottom: -3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    borderColor: COLORS.bgPrimary,
  },
  vipOverlapText: { color: '#2A1700', fontSize: 9.5, fontWeight: '900' },
  profileMeta: { flex: 1, gap: 6 },
  nameEditRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  profileName: { color: '#FFFFFF', fontSize: 21, fontWeight: '800', flexShrink: 1 },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  editPillText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '700' },
  profileSubRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  idPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  idPillText: { color: '#2A1700', fontSize: 11, fontWeight: '900' },
  locPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  locationText: { color: 'rgba(255,255,255,0.86)', fontSize: 12, fontWeight: '600' },
  heroStatsBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(11, 15, 25, 0.45)',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingVertical: 11,
    alignItems: 'center',
  },
  statCol: { flex: 1, alignItems: 'center' },
  statValue: { color: '#FFFFFF', fontSize: 16.5, fontWeight: '800' },
  statLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 11, marginTop: 1, fontWeight: '600' },
  statDivider: { width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.18)' },
  bodyWrap: { gap: 13 },
  medalRow: { gap: 8 },
  medalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.32)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  medalPillEmerald: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16,185,129,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.4)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  medalText: { color: COLORS.textPrimary, fontSize: 11.5, fontWeight: '700' },
  xpGridRow: { flexDirection: 'row', gap: 10 },
  xpCard: {
    flex: 1,
    gap: 7,
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 13,
  },
  xpHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  xpTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  xpLabel: { fontSize: 11.5, fontWeight: '800' },
  xpPct: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
  track: { height: 8, borderRadius: RADIUS.full, backgroundColor: '#2C303B', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: RADIUS.full },
  familyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.42)',
    padding: SPACING.lg,
  },
  familyLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  familyBadge: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  familyTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '800' },
  familySub: { color: COLORS.textSecondary, fontSize: 11.5, marginTop: 2 },
  coinsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    padding: SPACING.lg,
  },
  coinsLabel: { color: 'rgba(248,250,252,0.78)', fontSize: 12, fontWeight: '600' },
  coinsRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4 },
  coinsValue: { color: COLORS.goldSoft, fontSize: 25, fontWeight: '900' },
  rechargeBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: RADIUS.full },
  rechargeText: { color: '#2A1700', fontSize: 12.5, fontWeight: '900' },
  earningsCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
    padding: SPACING.lg,
    gap: 12,
  },
  earningsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  earningsTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '800', flexShrink: 1 },
  kycBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(16,185,129,0.14)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full },
  kycText: { color: COLORS.emerald, fontSize: 10.5, fontWeight: '800' },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  amountValue: { color: COLORS.textPrimary, fontSize: 29, fontWeight: '900' },
  rateNote: { color: COLORS.textSecondary, fontSize: 12 },
  upiInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  upiPrefix: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  upiInput: { flex: 1, color: COLORS.textPrimary, fontSize: 13, fontWeight: '600', padding: 0 },
  withdrawBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.emerald,
    paddingVertical: 13,
    borderRadius: RADIUS.full,
  },
  withdrawText: { color: COLORS.bgPrimary, fontSize: 14, fontWeight: '800' },
  payoutFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    gap: 8,
  },
  payoutNote: { color: COLORS.textSecondary, fontSize: 12, flex: 1 },
  payoutSettled: { color: COLORS.emerald, fontSize: 12, fontWeight: '800' },
  footerActions: { flexDirection: 'row', gap: 10 },
  vipPerksBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.38)',
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  vipPerksText: { color: COLORS.gold, fontSize: 12, fontWeight: '800' },
  deleteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(186, 26, 26, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(186, 26, 26, 0.4)',
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  deleteText: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: 12,
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '800' },
  closeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center' },
  fieldLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  fieldInput: {
    backgroundColor: COLORS.bgPrimary,
    color: COLORS.textPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  langChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.full, backgroundColor: COLORS.bgPrimary, borderWidth: 1, borderColor: COLORS.borderSubtle },
  langChipActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigoGlow },
  langChipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  saveBtn: { backgroundColor: COLORS.accentIndigo, paddingVertical: 13, borderRadius: RADIUS.full, alignItems: 'center', marginTop: 4 },
  saveBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(186,26,26,0.45)',
    backgroundColor: 'rgba(186,26,26,0.1)',
    paddingVertical: 12,
    borderRadius: RADIUS.full,
  },
  logoutText: { color: COLORS.danger, fontSize: 13.5, fontWeight: '700' },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgPrimary,
    padding: 12,
    borderRadius: RADIUS.md,
    gap: 10,
  },
  txTitle: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700' },
  txTime: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  txAmt: { fontSize: 13, fontWeight: '800' },
  emptyListText: { color: COLORS.textSecondary, fontSize: 13, textAlign: 'center', paddingVertical: 20 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  unfollowBtn: { borderWidth: 1, borderColor: COLORS.borderSubtle, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full },
  unfollowText: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '700' },
  joinLink: { color: COLORS.emerald, fontSize: 12.5, fontWeight: '800' },
});
