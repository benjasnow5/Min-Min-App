import { Preferences } from '@capacitor/preferences';

export const STORAGE_KEYS = Object.freeze({
  PARTNER_WIDGET_SNAPSHOT: 'partner_widget_snapshot',
});

/**
 * Estructura plana (< 2 KB) sincronizada bajo la llave fija `partner_widget_snapshot`
 * para arranque Local-First y puente hacia futuros Widgets nativos.
 */
export const DEFAULT_WIDGET_SNAPSHOT = Object.freeze({
  partner_status: 'alegre',
  miss_you_count: 0,
  miss_you_level: 0,
  last_board_type: 'note',
  last_updated: null,
});

const memoryCache = new Map();
const listeners = new Map();

function notify(key, value) {
  const keyListeners = listeners.get(key);
  if (!keyListeners) return;

  for (const listener of keyListeners) {
    listener(value);
  }
}

/**
 * Suscribe un callback a cambios locales de una llave específica.
 * Devuelve una función para cancelar la suscripción.
 */
export function subscribe(key, listener) {
  if (!listeners.has(key)) {
    listeners.set(key, new Set());
  }

  const keyListeners = listeners.get(key);
  keyListeners.add(listener);

  return () => {
    keyListeners.delete(listener);
    if (keyListeners.size === 0) {
      listeners.delete(key);
    }
  };
}

/**
 * Lee un valor JSON desde caché en memoria o `@capacitor/preferences`.
 */
export async function getItem(key, fallback = null) {
  if (memoryCache.has(key)) {
    return memoryCache.get(key);
  }

  try {
    const { value } = await Preferences.get({ key });
    if (value === null || value === undefined) {
      return fallback;
    }

    const parsed = JSON.parse(value);
    memoryCache.set(key, parsed);
    return parsed;
  } catch (error) {
    console.error(`[store] Error leyendo "${key}":`, error);
    return fallback;
  }
}

/**
 * Guarda un valor JSON aplicando actualización optimista en memoria y
 * persistiendo en `@capacitor/preferences`.
 */
export async function setItem(key, value) {
  memoryCache.set(key, value);
  notify(key, value);

  try {
    await Preferences.set({
      key,
      value: JSON.stringify(value),
    });
  } catch (error) {
    console.error(`[store] Error guardando "${key}":`, error);
    throw error;
  }

  return value;
}

/**
 * Elimina una llave de la caché en memoria y de `@capacitor/preferences`.
 */
export async function removeItem(key) {
  memoryCache.delete(key);
  notify(key, null);

  try {
    await Preferences.remove({ key });
  } catch (error) {
    console.error(`[store] Error eliminando "${key}":`, error);
    throw error;
  }
}

/**
 * Obtiene el snapshot plano de la pareja listo para renderizado inmediato y Widgets.
 */
export async function getWidgetSnapshot() {
  const stored = await getItem(STORAGE_KEYS.PARTNER_WIDGET_SNAPSHOT, null);
  return {
    ...DEFAULT_WIDGET_SNAPSHOT,
    ...(stored && typeof stored === 'object' ? stored : {}),
  };
}

/**
 * Actualiza parcialmente `partner_widget_snapshot` manteniendo el formato plano
 * y actualizando `last_updated` en formato ISO-8601.
 */
export async function updateWidgetSnapshot(partial = {}) {
  const current = await getWidgetSnapshot();
  const next = {
    partner_status: partial.partner_status ?? current.partner_status,
    miss_you_count: partial.miss_you_count ?? current.miss_you_count,
    miss_you_level: partial.miss_you_level ?? current.miss_you_level,
    last_board_type: partial.last_board_type ?? current.last_board_type,
    last_updated: partial.last_updated ?? new Date().toISOString(),
  };

  return setItem(STORAGE_KEYS.PARTNER_WIDGET_SNAPSHOT, next);
}

export const store = {
  KEYS: STORAGE_KEYS,
  subscribe,
  getItem,
  setItem,
  removeItem,
  getWidgetSnapshot,
  updateWidgetSnapshot,
};
