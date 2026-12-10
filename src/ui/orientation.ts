import * as Device from 'expo-device';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Platform } from 'react-native';

import { orientationLockFor, type DeviceKind } from './layout';

export function deviceKind(type: Device.DeviceType | null): DeviceKind {
  if (type === Device.DeviceType.TABLET) {
    return 'tablet';
  }
  if (type === Device.DeviceType.PHONE) {
    return 'phone';
  }
  return 'unknown';
}

/**
 * Phones stay portrait-up. iPad is left on the plist mask (all four
 * orientations, so Split View and Slide Over stay available). Android tablets
 * are unlocked because the activity starts portrait with the phones.
 * A refused lock is ignored: iOS 27 can decline it when the window is
 * resizable, and the layout follows the window either way.
 */
export async function applyDeviceOrientation(): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }
  const policy = orientationLockFor(deviceKind(Device.deviceType));
  try {
    if (policy === 'unlocked') {
      if (Platform.OS === 'android') {
        await ScreenOrientation.unlockAsync();
      }
      return;
    }
    await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
  } catch (error) {
    if (__DEV__) {
      console.warn('Orientation lock was refused', error);
    }
  }
}
