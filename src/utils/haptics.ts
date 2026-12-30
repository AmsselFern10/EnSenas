import * as Haptics from 'expo-haptics';

/**
 * Utilidades puras de retroalimentación háptica controlada por preferencia del usuario.
 */
export function triggerSelectionHaptic(enabled = false): void {
  if (!enabled) return;
  void Haptics.selectionAsync().catch(() => {});
}

export function triggerLightImpactHaptic(enabled = false): void {
  if (!enabled) return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function triggerSuccessHaptic(enabled = false): void {
  if (!enabled) return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function triggerErrorHaptic(enabled = false): void {
  if (!enabled) return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}
