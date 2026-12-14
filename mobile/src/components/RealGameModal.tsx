// @ts-nocheck
// TEMPORARILY DISABLED — games paused for v1 launch
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExternalLink, RefreshCw, X } from 'lucide-react-native';
import { Linking } from 'react-native';
import { LinearGradient } from './LinearGradient';
import { RADIUS } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { GameProviderCatalog, launchGameProviderSession, getGameProviderCatalog } from '../services/api';
import { AppDialogCard, AppDialogConfig } from './AppDialog';

let WebViewComp: any = null;
try {
  // Optional dependency: install react-native-webview for in-app feed.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  WebViewComp = require('react-native-webview').WebView;
} catch {
  WebViewComp = null;
}

interface Props {
  visible: boolean;
  roomId?: string;
  initialGameCode?: string;
  onClose: () => void;
}

export default function RealGameModal({ visible, roomId, initialGameCode = 'ludo', onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { user, updateProfile } = useAppStore();
  const [catalog, setCatalog] = useState<GameProviderCatalog | null>(null);
  const [loading, setLoading] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [gameCode, setGameCode] = useState(initialGameCode);
  const [launchUrl, setLaunchUrl] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);

  useEffect(() => {
    if (visible) setGameCode(initialGameCode);
  }, [visible, initialGameCode]);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setLoading(true);
    getGameProviderCatalog()
      .then((c) => {
        if (active) setCatalog(c);
      })
      .catch((e) => {
        if (active) setDialog({ title: 'Game Provider', message: e instanceof Error ? e.message : 'Catalog load failed', tone: 'danger', confirmLabel: 'OK' });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visible]);

  const selected = useMemo(() => catalog?.games?.find((g) => g.code === gameCode) || catalog?.games?.[0], [catalog, gameCode]);

  const launch = async () => {
    if (!selected) return;
    setLaunching(true);
    try {
      const res = await launchGameProviderSession({
        roomId,
        gameCode: selected.code,
        mode: 'real',
        userName: user?.name,
      });
      setSessionId(res.sessionId);
      setLaunchUrl(res.launchUrl);
      if (!WebViewComp) {
        await Linking.openURL(res.launchUrl);
      }
    } catch (e) {
      setDialog({ title: 'Launch Failed', message: e instanceof Error ? e.message : 'Unable to launch real game', tone: 'danger', confirmLabel: 'OK' });
    } finally {
      setLaunching(false);
    }
  };

  const closeGame = () => {
    setLaunchUrl(null);
    setSessionId(null);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View style={styles.handle} />
          <View style={[styles.header, { paddingTop: Math.max(8, insets.top * 0.2) }]}> 
            <View>
              <Text style={styles.title}>Real Games</Text>
              <Text style={styles.sub}>{catalog?.provider || 'Provider'} • Coins wallet • Signed settlement</Text>
            </View>
            <View style={styles.headerActions}>
              {launchUrl ? (
                <TouchableOpacity style={styles.iconBtn} onPress={closeGame}>
                  <RefreshCw size={16} color="#F8FAFC" />
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.iconBtn} onPress={onClose}>
                <X size={18} color="#F8FAFC" />
              </TouchableOpacity>
            </View>
          </View>

          {loading ? (
            <View style={styles.center}><ActivityIndicator color="#F5D08A" /><Text style={styles.muted}>Loading provider…</Text></View>
          ) : launchUrl && WebViewComp ? (
            <View style={styles.webWrap}>
              <View style={styles.sessionBar}>
                <Text style={styles.sessionText} numberOfLines={1}>Session: {sessionId?.slice(0, 8)}… • {selected?.name}</Text>
                <TouchableOpacity onPress={() => Linking.openURL(launchUrl)} style={styles.openExtBtn}>
                  <ExternalLink size={13} color="#05060A" />
                  <Text style={styles.openExtText}>Open</Text>
                </TouchableOpacity>
              </View>
              <WebViewComp
                source={{ uri: launchUrl }}
                startInLoadingState
                javaScriptEnabled
                domStorageEnabled
                onMessage={(e: any) => {
                  // Optional: provider can postMessage({type:'balance', coins:n})
                  try {
                    const msg = JSON.parse(e?.nativeEvent?.data || '{}');
                    if (typeof msg?.coins === 'number') updateProfile({ coins: msg.coins });
                  } catch {}
                }}
              />
            </View>
          ) : (
            <View style={styles.body}>
              <View style={styles.notice}>
                <Text style={styles.noticeTitle}>{catalog?.configured ? 'Provider configured' : 'Provider setup required'}</Text>
                <Text style={styles.noticeText}>
                  {catalog?.configured
                    ? 'Game provider feed ready. Result/wallet settlement backend callback se hoga (signed + idempotent).'
                    : 'Backend .env me GAME_PROVIDER_LAUNCH_URL aur GAME_PROVIDER_SECRET set karo, phir real game launch hoga.'}
                </Text>
              </View>

              <View style={styles.gameRow}>
                {(catalog?.games || []).map((g) => (
                  <TouchableOpacity key={g.code} style={[styles.gameChip, gameCode === g.code && styles.gameChipActive]} onPress={() => setGameCode(g.code)}>
                    <Text style={[styles.gameChipText, gameCode === g.code && styles.gameChipTextActive]}>{g.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.infoCard}>
                <Text style={styles.infoLine}>• User ke Indigo coins use honge (wallet authoritative).</Text>
                <Text style={styles.infoLine}>• Provider bet/win callback bhejega → backend atomic credit/debit karega.</Text>
                <Text style={styles.infoLine}>• Real cash withdrawal sirf existing Points/UPI rules se (KYC/min limit).</Text>
              </View>

              <TouchableOpacity disabled={launching || !catalog?.configured} onPress={launch} activeOpacity={0.9}>
                <LinearGradient colors={catalog?.configured ? ['#F5D08A', '#D4A855'] : ['#475569', '#334155']} style={styles.primaryBtn}>
                  <Text style={styles.primaryText}>{launching ? 'Launching…' : `Launch ${selected?.name || ''}`}</Text>
                </LinearGradient>
              </TouchableOpacity>

              {!WebViewComp ? (
                <Text style={styles.mutedSmall}>In-app WebView ke liye react-native-webview install karo; abhi launch browser me open hoga.</Text>
              ) : null}
            </View>
          )}

          {dialog ? <AppDialogCard {...dialog} onClose={() => setDialog(null)} /> : null}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#0D0F18', borderTopLeftRadius: 28, borderTopRightRadius: 28, minHeight: '72%', maxHeight: '94%', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  handle: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)', marginTop: 8 },
  header: { paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#F8FAFC', fontSize: 18, fontWeight: '800' },
  sub: { color: '#94A3B8', fontSize: 11, marginTop: 2, fontWeight: '600' },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#171A26', alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 14 },
  center: { padding: 30, alignItems: 'center', gap: 10 },
  muted: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  mutedSmall: { color: '#94A3B8', fontSize: 11, textAlign: 'center' },
  notice: { backgroundColor: '#171A26', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: 'rgba(245,208,138,0.25)', gap: 4 },
  noticeTitle: { color: '#F5D08A', fontWeight: '800', fontSize: 13 },
  noticeText: { color: '#CBD5E1', fontSize: 12, lineHeight: 18 },
  gameRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  gameChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full, backgroundColor: '#171A26', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  gameChipActive: { backgroundColor: 'rgba(245,208,138,0.14)', borderColor: '#F5D08A' },
  gameChipText: { color: '#CBD5E1', fontWeight: '700', fontSize: 12 },
  gameChipTextActive: { color: '#F5D08A' },
  infoCard: { gap: 6, paddingHorizontal: 4 },
  infoLine: { color: '#94A3B8', fontSize: 12, lineHeight: 18 },
  primaryBtn: { paddingVertical: 14, borderRadius: RADIUS.full, alignItems: 'center' },
  primaryText: { color: '#05060A', fontWeight: '800', fontSize: 14 },
  webWrap: { flex: 1, minHeight: 520, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
  sessionBar: { paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, backgroundColor: '#11131D' },
  sessionText: { color: '#94A3B8', fontSize: 11, flex: 1 },
  openExtBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F5D08A', paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.full },
  openExtText: { color: '#05060A', fontWeight: '800', fontSize: 11 },
});
