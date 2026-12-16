import * as Haptics from 'expo-haptics';
import { usePreferencesStore } from '@/store/usePreferencesStore';

function isHapticsEnabled(): boolean {
  return usePreferencesStore.getState().preferences.haptics_enabled;
}

export function triggerSelectionHaptic(): void {
  if (!isHapticsEnabled()) return;
  void Haptics.selectionAsync().catch(() => {});
}

export function triggerLightImpactHaptic(): void {
  if (!isHapticsEnabled()) return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function triggerSuccessHaptic(): void {
  if (!isHapticsEnabled()) return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function triggerErrorHaptic(): void {
  if (!isHapticsEnabled()) return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}
