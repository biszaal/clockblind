import * as Sharing from 'expo-sharing';
import { useState, type RefObject } from 'react';
import { Alert, type HostInstance } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { track, type ShareCardKind } from '@/analytics';

import { CARD_HEIGHT_PX, CARD_WIDTH_PX } from './ShareCard';

/**
 * Captures the off-screen card as a 1080 × 1920 PNG and opens the system share
 * sheet. Cancelling the sheet is not an error. The temp PNG is deleted
 * afterwards, whether the player shared or cancelled. `ref` is the OffscreenCard.
 */
export function useShareCard(ref: RefObject<HostInstance | null>) {
  const [busy, setBusy] = useState(false);

  const share = async (dialogTitle: string, card: ShareCardKind) => {
    if (busy || !ref.current) {
      return;
    }
    setBusy(true);
    let uri: string | null = null;
    try {
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Sharing isn’t available', 'This device can’t open the share sheet.');
        return;
      }
      try {
        uri = await captureRef(ref, {
          format: 'png',
          width: CARD_WIDTH_PX,
          height: CARD_HEIGHT_PX,
          result: 'tmpfile',
          fileName: 'clockblind-result',
        });
      } catch (error) {
        if (__DEV__) {
          console.warn('Card capture failed', error);
        }
        Alert.alert('Couldn’t make the card', 'Please try again.');
        return;
      }
      try {
        track({ name: 'share_opened', properties: { card } });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle });
      } catch (error) {
        // Dismissing the sheet can reject on some platforms; that is not something to report.
        if (__DEV__) {
          console.log('Share sheet closed', error);
        }
      }
    } finally {
      if (uri) {
        releaseCapture(uri);
      }
      setBusy(false);
    }
  };

  return { share, busy };
}
