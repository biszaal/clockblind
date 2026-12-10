import * as Sharing from 'expo-sharing';
import { useState, type RefObject } from 'react';
import { Alert, Platform, Share, type HostInstance } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { track, type Mode } from '@/analytics';

import { CARD_HEIGHT_PX, CARD_WIDTH_PX } from './ShareCard';

/**
 * Opens the system share sheet with the plain-text result. Resolving, including
 * a cancel, means the sheet was shown. A throw means it never opened.
 */
async function sharePlainText(dialogTitle: string, message: string): Promise<boolean> {
  try {
    await Share.share(Platform.OS === 'android' ? { message, title: dialogTitle } : { message }, {
      dialogTitle,
      subject: 'Clockblind',
    });
    return true;
  } catch (error) {
    if (__DEV__) {
      console.warn('Text share failed', error);
    }
    return false;
  }
}

/**
 * Captures the off-screen card as a 1080 × 1920 PNG and opens the system share
 * sheet. If the device cannot share a file, or the capture fails, it falls
 * back to the plain-text message through the React Native share API. Cancelling
 * the sheet is not an error. The temp PNG is deleted afterwards.
 */
export function useShareCard(ref: RefObject<HostInstance | null>, card: Mode) {
  const [busy, setBusy] = useState(false);

  const share = async (dialogTitle: string, message: string) => {
    if (busy || !ref.current) {
      return;
    }
    setBusy(true);
    let uri: string | null = null;
    try {
      let canShareImage = false;
      try {
        canShareImage = await Sharing.isAvailableAsync();
      } catch {
        canShareImage = false;
      }
      if (canShareImage) {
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
          uri = null;
        }
      }
      if (uri) {
        track('result_shared', { card, via: 'image' });
        track('share_opened', { card });
        try {
          await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle });
        } catch (error) {
          // Dismissing the sheet can reject on some platforms; that is not something to report.
          if (__DEV__) {
            console.log('Share sheet closed', error);
          }
        }
        return;
      }
      const sharedText = await sharePlainText(dialogTitle, message);
      if (sharedText) {
        track('result_shared', { card, via: 'text' });
        return;
      }
      Alert.alert('Couldn’t share the result', 'Please try again.');
    } finally {
      if (uri) {
        releaseCapture(uri);
      }
      setBusy(false);
    }
  };

  return { share, busy };
}
