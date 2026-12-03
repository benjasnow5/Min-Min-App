import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { PushNotifications } from '@capacitor/push-notifications';

const PUSH_TOKEN_STORAGE_KEY = 'minmin_push_token';

let activeHandles = [];

async function clearPushListeners() {
  if (!activeHandles.length) return;
  const toRemove = activeHandles;
  activeHandles = [];
  for (const handle of toRemove) {
    try {
      await handle.remove();
    } catch {
      // Ignorar errores al limpiar listeners previos
    }
  }
}

/**
 * Inicializa las notificaciones Push nativas (FCM / APNs) vía `@capacitor/push-notifications`.
 * En navegadores web (`!Capacitor.isNativePlatform()`) retorna de forma segura sin registrar listeners.
 *
 * @param {(token: string) => void | Promise<void>} onTokenReceived
 * @param {(moduleName: string, notification?: object) => void} onNotificationAction
 * @param {{ onForegroundNotification?: (notification: object) => void }} [options]
 */
export async function initPushNotifications(
  onTokenReceived,
  onNotificationAction,
  { onForegroundNotification } = {}
) {
  // Guardia de plataforma: no ejecutar en web (?role=A / ?role=B)
  if (!Capacitor.isNativePlatform()) {
    return { supported: false, granted: false, cleanup: () => {} };
  }

  try {
    let permStatus = await PushNotifications.checkPermissions();

    if (permStatus.receive === 'prompt' || permStatus.receive === 'prompt-with-rationale') {
      permStatus = await PushNotifications.requestPermissions();
    }

    if (permStatus.receive !== 'granted') {
      return { supported: true, granted: false, cleanup: () => {} };
    }

    // Evitar listeners duplicados si se reinicializa
    await clearPushListeners();

    const regHandle = await PushNotifications.addListener('registration', async (token) => {
      const nextToken = token?.value?.trim();
      if (!nextToken) return;

      try {
        const { value: cachedToken } = await Preferences.get({ key: PUSH_TOKEN_STORAGE_KEY });
        if (cachedToken === nextToken) {
          return;
        }
        await Preferences.set({ key: PUSH_TOKEN_STORAGE_KEY, value: nextToken });
      } catch {
        // Si Preferences falla, continuar enviando el token al callback
      }

      if (typeof onTokenReceived === 'function') {
        await onTokenReceived(nextToken);
      }
    });

    const errHandle = await PushNotifications.addListener('registrationError', (error) => {
      console.warn('[push] Error en registro de PushNotifications:', error);
    });

    const receivedHandle = await PushNotifications.addListener(
      'pushNotificationReceived',
      (notification) => {
        if (typeof onForegroundNotification === 'function') {
          onForegroundNotification(notification);
        }
      }
    );

    const actionHandle = await PushNotifications.addListener(
      'pushNotificationActionPerformed',
      (action) => {
        const moduleName = action?.notification?.data?.module;
        if (moduleName && typeof onNotificationAction === 'function') {
          onNotificationAction(String(moduleName), action.notification);
        }
      }
    );

    activeHandles = [regHandle, errHandle, receivedHandle, actionHandle];

    await PushNotifications.register();

    return {
      supported: true,
      granted: true,
      cleanup: () => {
        clearPushListeners();
      },
    };
  } catch (error) {
    console.warn('[push] No se pudo inicializar PushNotifications:', error);
    return { supported: true, granted: false, cleanup: () => {} };
  }
}
