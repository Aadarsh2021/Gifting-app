import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import GiftTrayModal, { GiftRecipientOption, PKGiftContext } from '../../../components/GiftTrayModal';
import GiftAnimationOverlay from '../../../components/GiftAnimationOverlay';

interface GiftOverlaysProps {
  giftModalVisible: boolean;
  roomId: string;
  giftRecipient: string;
  recipientOptions: GiftRecipientOption[];
  pkContext?: PKGiftContext;
  isVideoStage?: boolean;
  vipEntryBanner: string | null;
  onCloseGiftModal: () => void;
  onGiftSent: (
    gift: any,
    combo: number,
    luckyBonus: number,
    multiplier: number,
    recipient: string,
    actualCost: number,
    selectedOption?: GiftRecipientOption,
  ) => void;
}

export const GiftOverlays = memo(function GiftOverlays({
  giftModalVisible,
  roomId,
  giftRecipient,
  recipientOptions,
  pkContext,
  isVideoStage = false,
  vipEntryBanner,
  onCloseGiftModal,
  onGiftSent,
}: GiftOverlaysProps) {
  return (
    <>
      <GiftAnimationOverlay isVideoStage={isVideoStage} />

      {vipEntryBanner ? (
        <View style={styles.vipEntryBanner}>
          <Text style={styles.vipEntryBannerText} numberOfLines={1}>
            {vipEntryBanner}
          </Text>
        </View>
      ) : null}

      <GiftTrayModal
        visible={giftModalVisible}
        roomId={roomId}
        targetRecipient={giftRecipient}
        recipientOptions={recipientOptions}
        pkContext={pkContext}
        onClose={onCloseGiftModal}
        onGiftSent={onGiftSent}
      />
    </>
  );
});

const styles = StyleSheet.create({
  vipEntryBanner: {
    position: 'absolute',
    top: 70,
    alignSelf: 'center',
    backgroundColor: 'rgba(245,208,138,0.92)',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    zIndex: 20,
  },
  vipEntryBannerText: {
    color: '#05060A',
    fontSize: 12,
    fontWeight: '800',
  },
});
