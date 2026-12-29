import { Linking, Platform } from 'react-native';
import type * as NotificationsModule from 'expo-notifications';

function getExpoNotificationsModule(): typeof NotificationsModule | null {
  try {
    return require('expo-notifications') as typeof NotificationsModule;
  } catch {
    return null;
  }
}

export interface ReminderScheduleResult {
  scheduled: boolean;
  granted: boolean;
  canAskAgain?: boolean;
  message?: string;
}

export interface ReminderActualStatus {
  granted: boolean;
  canAskAgain: boolean;
  scheduled: boolean;
}

export const REMINDER_DENIED_MESSAGE =
  'No se concedió permiso para mostrar notificaciones. El recordatorio quedó desactivado; puedes activarlo más adelante en los ajustes de tu teléfono.';

export const REMINDER_UNAVAILABLE_MESSAGE =
  'No pudimos activar el recordatorio en este momento. Inténtalo de nuevo más tarde.';

export const REMINDER_SUCCESS_MESSAGE =
  'Listo. Te enviaremos un aviso local en este teléfono cada día a las 6:30 p. m.';

export const REMINDER_CHANNEL_ID = 'recordatorio-diario';
export const REMINDER_NOTIFICATION_KIND = 'daily-streak-reminder';

/**
 * Registra cómo se muestra el recordatorio cuando la app está abierta.
 * Debe invocarse una sola vez al arrancar la aplicación.
 */
export function configureReminderNotificationHandler(): void {
  const Notifications = getExpoNotificationsModule();
  if (!Notifications) return;
  try {
    if (typeof Notifications.setNotificationHandler !== 'function') return;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Entornos sin módulo de notificaciones nativo (Jest / web)
  }
}

export async function getReminderActualStatus(): Promise<ReminderActualStatus> {
  const Notifications = getExpoNotificationsModule();
  if (!Notifications) {
    return { granted: false, canAskAgain: true, scheduled: false };
  }
  try {
    const permission =
      typeof Notifications.getPermissionsAsync === 'function'
        ? await Notifications.getPermissionsAsync()
        : { granted: false, canAskAgain: true };
    let scheduledCount = 0;
    if (typeof Notifications.getAllScheduledNotificationsAsync === 'function') {
      const scheduled =
        await Notifications.getAllScheduledNotificationsAsync().catch(
          () => [],
        );
      if (Array.isArray(scheduled)) {
        scheduledCount = scheduled.filter((item) => {
          const kind = (
            item as { content?: { data?: { kind?: unknown } } } | null | undefined
          )?.content?.data?.kind;
          return kind === REMINDER_NOTIFICATION_KIND || kind === undefined;
        }).length;
      }
    }
    return {
      granted: Boolean(permission.granted),
      canAskAgain: permission.canAskAgain !== false,
      scheduled: scheduledCount > 0,
    };
  } catch {
    return { granted: false, canAskAgain: true, scheduled: false };
  }
}

export async function openReminderSystemSettings(): Promise<boolean> {
  try {
    if (typeof Linking.openSettings !== 'function') return false;
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}

/**
 * Solicita permiso solo al activar el recordatorio y programa un aviso local
 * diario a las 6:30 p. m. Si el permiso se deniega, devuelve un resultado claro.
 */
export async function scheduleDailyStreakReminder(): Promise<ReminderScheduleResult> {
  const Notifications = getExpoNotificationsModule();
  if (!Notifications) {
    return {
      scheduled: false,
      granted: false,
      canAskAgain: true,
      message: REMINDER_UNAVAILABLE_MESSAGE,
    };
  }
  try {
    const current = await Notifications.getPermissionsAsync();
    let granted = Boolean(current.granted);

    if (!granted) {
      if (current.canAskAgain === false) {
        return {
          scheduled: false,
          granted: false,
          canAskAgain: false,
          message: REMINDER_DENIED_MESSAGE,
        };
      }
      const requested = await Notifications.requestPermissionsAsync();
      granted = Boolean(requested.granted);
      if (!granted) {
        return {
          scheduled: false,
          granted: false,
          canAskAgain: requested.canAskAgain !== false,
          message: REMINDER_DENIED_MESSAGE,
        };
      }
    }

    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch {
      // Sin avisos previos que cancelar
    }

    if (
      Platform.OS === 'android' &&
      typeof Notifications.setNotificationChannelAsync === 'function'
    ) {
      try {
        await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
          name: 'Recordatorio diario',
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      } catch {
        // El canal puede existir ya o no estar disponible en este entorno
      }
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Un momento para practicar',
        body: 'Haz una ronda corta para mantener tus días seguidos.',
        data: { kind: REMINDER_NOTIFICATION_KIND },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 18,
        minute: 30,
        ...(Platform.OS === 'android'
          ? { channelId: REMINDER_CHANNEL_ID }
          : {}),
      },
    });

    return { scheduled: true, granted: true, canAskAgain: true };
  } catch {
    return {
      scheduled: false,
      granted: false,
      canAskAgain: true,
      message: REMINDER_UNAVAILABLE_MESSAGE,
    };
  }
}

export async function reconcileReminderState(): Promise<{
  actualActive: boolean;
  granted: boolean;
  canAskAgain: boolean;
}> {
  const status = await getReminderActualStatus();
  return {
    actualActive: status.granted && status.scheduled,
    granted: status.granted,
    canAskAgain: status.canAskAgain,
  };
}

/**
 * Escucha el toque del usuario sobre el recordatorio diario (sin solicitar
 * permisos ni mostrar diálogos). Devuelve una función para desuscribirse.
 */
export function subscribeReminderNotificationTap(
  onOpenPractice: () => void,
): () => void {
  const Notifications = getExpoNotificationsModule();
  if (!Notifications) return () => {};
  const matchesReminder = (response: unknown): boolean => {
    const kind = (
      response as {
        notification?: { request?: { content?: { data?: { kind?: unknown } } } };
      } | null | undefined
    )?.notification?.request?.content?.data?.kind;
    return kind === REMINDER_NOTIFICATION_KIND;
  };

  let subscription: { remove: () => void } | null = null;
  try {
    if (typeof Notifications.addNotificationResponseReceivedListener === 'function') {
      subscription = Notifications.addNotificationResponseReceivedListener(
        (response) => {
          if (matchesReminder(response)) {
            onOpenPractice();
          }
        },
      );
    }
    if (typeof Notifications.getLastNotificationResponseAsync === 'function') {
      void Notifications.getLastNotificationResponseAsync()
        .then((lastResponse) => {
          if (lastResponse && matchesReminder(lastResponse)) {
            onOpenPractice();
          }
        })
        .catch(() => {});
    }
  } catch {
    // Entornos sin módulo nativo de notificaciones
  }

  return () => {
    try {
      subscription?.remove();
    } catch {
      // Ignorar al desmontar
    }
  };
}

export async function cancelDailyStreakReminder(): Promise<void> {
  const Notifications = getExpoNotificationsModule();
  if (!Notifications) return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // No hay avisos programados o el entorno no lo permite
  }
}
