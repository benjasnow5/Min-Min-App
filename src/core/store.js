import { Preferences } from '@capacitor/preferences';
import { initPushNotifications } from '../native/push.js';
import {
  SUPABASE_ENV,
  fetchCoupleProfiles,
  fetchLatestBoardItem,
  fetchLatestWalkieClip,
  fetchMissYouDailyRows,
  fetchRoulettePlans,
  getCurrentMonthMeta,
  getLogicalDayKey,
  getUrlRoleOverride,
  insertBoardItem,
  insertRoulettePlan,
  insertWalkieClip,
  isSupabaseConfigured,
  resetQueuedSilentCount,
  resolveIdentityIds,
  savePushToken,
  subscribeToCoupleRealtime,
  triggerPushNotification,
  updateProfileStatus,
  updateWalkieClip,
  uploadWalkieMedia,
  upsertMissYouDaily,
} from './supabase.js';

export const STORAGE_KEYS = Object.freeze({
  PARTNER_WIDGET_SNAPSHOT: 'partner_widget_snapshot',
  DEVICE_ROLE: 'minmin_device_role',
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

/**
 * Catálogo de los 6 estados oficiales de Min-Min.
 */
export const STATUS_CATALOG = Object.freeze([
  {
    id: 'alegre',
    label: 'Alegre',
    shortLabel: 'Alegre',
    token: 'var(--status-alegre)',
    softToken: 'var(--status-alegre-soft)',
    silent: false,
    needsSupport: false,
    calmPriority: false,
    helper: 'Alertas y toques en tiempo real',
  },
  {
    id: 'triste',
    label: 'Triste',
    shortLabel: 'Triste',
    token: 'var(--status-triste)',
    softToken: 'var(--status-triste-soft)',
    silent: false,
    needsSupport: true,
    calmPriority: true,
    helper: 'Avisa a tu pareja para mandarte apoyo',
  },
  {
    id: 'necesito_carino',
    label: 'Necesito cariño',
    shortLabel: 'Cariño',
    token: 'var(--status-carino)',
    softToken: 'var(--status-carino-soft)',
    silent: false,
    needsSupport: true,
    calmPriority: true,
    helper: 'Prioridad visual en el Home de tu pareja',
  },
  {
    id: 'ocupado',
    label: 'Ocupado',
    shortLabel: 'Ocupado',
    token: 'var(--status-ocupado)',
    softToken: 'var(--status-ocupado-soft)',
    silent: true,
    needsSupport: false,
    calmPriority: false,
    helper: 'Silencia alertas y acumula toques',
  },
  {
    id: 'concentrado',
    label: 'Concentrado',
    shortLabel: 'Concentrado',
    token: 'var(--status-concentrado)',
    softToken: 'var(--status-concentrado-soft)',
    silent: true,
    needsSupport: false,
    calmPriority: false,
    helper: 'Silencia alertas y acumula toques',
  },
  {
    id: 'mal_humor',
    label: 'De mal humor',
    shortLabel: 'Mal humor',
    token: 'var(--status-malhumor)',
    softToken: 'var(--status-malhumor-soft)',
    silent: false,
    needsSupport: false,
    calmPriority: true,
    helper: 'Avisa contexto y prioriza planes tranquilos',
  },
]);

export const STATUS_MAP = Object.freeze(
  Object.fromEntries(STATUS_CATALOG.map((item) => [item.id, item]))
);

/**
 * Niveles oficiales del termómetro diario "Te extraño".
 */
export const MISS_YOU_LEVELS = Object.freeze([
  {
    level: 0,
    min: 0,
    max: 0,
    title: 'Reposo',
    subtitle: 'Toca para mandar tu primer pulso del día',
    color: 'var(--text-secondary)',
    softColor: 'var(--bg-surface-elevated)',
    glow: 'none',
  },
  {
    level: 1,
    min: 1,
    max: 3,
    title: 'Pensando en ti',
    subtitle: 'Un recordatorio suave de presencia',
    color: 'var(--level-1)',
    softColor: 'var(--level-1-soft)',
    glow: 'var(--glow-level-1)',
  },
  {
    level: 2,
    min: 4,
    max: 8,
    title: 'Te extraño bastante',
    subtitle: 'El pulso sube y tu tarjeta cambia de tono',
    color: 'var(--level-2)',
    softColor: 'var(--level-2-soft)',
    glow: 'var(--glow-level-2)',
  },
  {
    level: 3,
    min: 9,
    max: 15,
    title: 'Urgencia de abrazo',
    subtitle: 'Doble pulso háptico activado',
    color: 'var(--level-3)',
    softColor: 'var(--level-3-soft)',
    glow: 'var(--glow-level-3)',
  },
  {
    level: 4,
    min: 16,
    max: Infinity,
    title: 'Nivel crítico',
    subtitle: 'Pulso máximo · Se nota al abrir la app',
    color: 'var(--level-4)',
    softColor: 'var(--level-4-soft)',
    glow: 'var(--glow-level-4)',
  },
]);

export function getMissYouLevel(count) {
  if (count <= 0) return 0;
  if (count <= 3) return 1;
  if (count <= 8) return 2;
  if (count <= 15) return 3;
  return 4;
}

export function getLevelMeta(level) {
  return MISS_YOU_LEVELS[level] ?? MISS_YOU_LEVELS[0];
}

export function getStatusMeta(statusId) {
  return STATUS_MAP[statusId] ?? STATUS_MAP.alegre;
}

function getInitials(name, fallback = 'M') {
  const clean = String(name || '').trim();
  if (!clean) return fallback;
  return clean.charAt(0).toUpperCase();
}

export function formatRelativeTime(isoString) {
  if (!isoString) return 'sin registro';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'ahora';

  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 45) return 'ahora';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin} min`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'ayer';

  const shortMonths = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${date.getDate()} ${shortMonths[date.getMonth()]} · ${hh}:${mm}`;
}

/**
 * Construye el calendario del mes lógico actual a partir de filas reales de `miss_you_daily`.
 */
function buildMonthHeatmap(rows = [], fallbackTodayCount = 0) {
  const meta = getCurrentMonthMeta();
  const countsByDay = new Map();

  for (const row of rows) {
    if (!row?.dayDate) continue;
    const parts = String(row.dayDate).split('-');
    if (parts.length !== 3) continue;
    const rowYear = Number(parts[0]);
    const rowMonth = Number(parts[1]) - 1;
    const rowDay = Number(parts[2]);
    if (rowYear !== meta.year || rowMonth !== meta.monthIndex) continue;

    const prev = countsByDay.get(rowDay) ?? 0;
    countsByDay.set(rowDay, Math.max(prev, Number(row.count ?? 0) || 0));
  }

  if (!countsByDay.has(meta.todayDay) && fallbackTodayCount > 0) {
    countsByDay.set(meta.todayDay, fallbackTodayCount);
  }

  const days = [];
  for (let day = 1; day <= meta.daysInMonth; day += 1) {
    const count = countsByDay.get(day) ?? 0;
    days.push({
      day,
      count,
      level: getMissYouLevel(count),
    });
  }

  return {
    days,
    monthLabel: meta.monthLabel,
    todayDay: meta.todayDay,
    firstWeekdayOffset: meta.firstWeekdayOffset,
  };
}

function updateTodayHeatmapCell(heatmap, todayDay, count) {
  const level = getMissYouLevel(count);
  return heatmap.map((cell) => (cell.day === todayDay ? { ...cell, count, level } : cell));
}

function normalizePlanRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    modality: row.modality === 'presencial' ? 'presencial' : 'distancia',
    moodTags: Array.isArray(row.mood_tags) ? row.mood_tags : [],
    isAiGenerated: Boolean(row.is_ai_generated),
    createdAt: row.created_at ?? null,
  };
}

export const AI_SURPRISE_PLANS = Object.freeze({
  distancia_calm: [
    {
      title: 'Audio-carta de 2 minutos + vela encendida',
      reason: 'Cero presión, ideal para bajar revoluciones juntos.',
      tag: 'Calma · 15 min',
    },
    {
      title: 'Tour virtual por una cafetería en Tokio',
      reason: 'Ambiente lo-fi suave mientras conversan despacio.',
      tag: 'Suave · 30 min',
    },
    {
      title: 'Dibujarse un retrato rápido de 60 segundos',
      reason: 'Saca una sonrisa ligera sin requerir energía alta.',
      tag: 'Ligero · 20 min',
    },
  ],
  distancia_active: [
    {
      title: 'Reto de desayuno sorpresa por delivery',
      reason: 'Cada uno elige el antojo del otro sin avisar.',
      tag: 'Sorpresa · 40 min',
    },
    {
      title: 'Noche de cortos animados y votación',
      reason: 'Tres cortos de 10 min con puntaje propio.',
      tag: 'Dinámico · 50 min',
    },
    {
      title: 'Planear el próximo fin de semana en 3 pines',
      reason: 'Emoción compartida mirando su próximo encuentro.',
      tag: 'Ilusión · 25 min',
    },
  ],
  presencial_calm: [
    {
      title: 'Siesta compartida con lluvia de fondo',
      reason: 'Presencia pura sin agenda ni ruido.',
      tag: 'Refugio · 1h',
    },
    {
      title: 'Panadería de barrio + banca al sol',
      reason: 'Plan corto, rico y sin multitudes.',
      tag: 'Suave · 45 min',
    },
    {
      title: 'Masaje de hombros + playlist acústica',
      reason: 'Recarga directa cuando el día estuvo pesado.',
      tag: 'Cuidado · 30 min',
    },
  ],
  presencial_active: [
    {
      title: 'Ruta de 3 cafés de especialidad',
      reason: 'Caminar, probar y calificar el mejor espresso.',
      tag: 'Exploración · 2h',
    },
    {
      title: 'Tarde de arcade o boliche retro',
      reason: 'Competencia sana y risas garantizadas.',
      tag: 'Energía · 1.5h',
    },
    {
      title: 'Mirador al atardecer con termo de chocolate',
      reason: 'Cierre memorable para celebrar que están cerca.',
      tag: 'Especial · 1.5h',
    },
  ],
});

/* ============================================================================
 * Storage Layer (@capacitor/preferences + in-memory cache)
 * ========================================================================== */
const memoryCache = new Map();
const listeners = new Map();

function notify(key, value) {
  const keyListeners = listeners.get(key);
  if (!keyListeners) return;

  for (const listener of keyListeners) {
    listener(value);
  }
}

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
  }

  return value;
}

export async function removeItem(key) {
  memoryCache.delete(key);
  notify(key, null);

  try {
    await Preferences.remove({ key });
  } catch (error) {
    console.error(`[store] Error eliminando "${key}":`, error);
  }
}

export async function getWidgetSnapshot() {
  const stored = await getItem(STORAGE_KEYS.PARTNER_WIDGET_SNAPSHOT, null);
  return {
    ...DEFAULT_WIDGET_SNAPSHOT,
    ...(stored && typeof stored === 'object' ? stored : {}),
  };
}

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

/* ============================================================================
 * Reactive App State (Local-First + Supabase Realtime Sync)
 * ========================================================================== */
const appListeners = new Set();

let mySentRow = null;
let partnerSentRow = null;
let myLastSentWalkie = null;
let unsubscribeRealtime = null;
let cleanupPush = null;
let missYouSyncInFlight = false;
let missYouSyncPending = false;
let missYouPushTimer = null;
let missYouPushBatchCount = 0;

const initialMonth = buildMonthHeatmap([], 0);

let appState = {
  device: {
    role: null, // 'A' | 'B' | null
    roleSource: null, // 'url' | 'storage' | null
    myId: null,
    partnerId: null,
    profileLabels: {
      A: 'Usuario A',
      B: 'Usuario B',
    },
  },
  sync: {
    configured: isSupabaseConfigured,
    status: isSupabaseConfigured ? 'connecting' : 'local', // 'local' | 'connecting' | 'synced' | 'error'
  },
  partner: {
    name: 'Pareja',
    initials: 'P',
    status: 'alegre',
    silentMode: false,
    updatedAt: null,
    lastActive: 'sin registro',
  },
  me: {
    name: 'Tú',
    status: 'alegre',
    silentMode: false,
  },
  missYou: {
    count: 0,
    level: 0,
    silentAccumulated: 0,
    incomingQueuedSilentCount: 0,
    lastTapAt: null,
    monthLabel: initialMonth.monthLabel,
    todayDay: initialMonth.todayDay,
    firstWeekdayOffset: initialMonth.firstWeekdayOffset,
    heatmap: initialMonth.days,
  },
  walkieTalkie: {
    id: null,
    senderId: null,
    type: 'photo', // 'photo' | 'video'
    mediaUrl: null,
    durationSec: 20,
    seen: true,
    isFavorite: false,
    reacted: false,
    reaction: null,
    caption: 'Graba o toma una foto rápida para tu pareja',
    sentAt: 'sin cápsulas',
    sender: 'Walkie-Talkie',
    isMine: false,
    expiresInDays: 14,
    themeVariant: 'sunset',
    uploading: false,
  },
  board: {
    id: null,
    type: 'note', // 'note' | 'drawing'
    noteText: 'Escribe una nota o dibuja algo para tu pareja ✦',
    drawingDataUrl: null,
    updatedBy: 'Pizarrón',
    updatedAt: 'sin publicaciones',
  },
  roulette: {
    modality: 'distancia', // 'distancia' | 'presencial'
    plans: [],
    plansLoaded: false,
    acceptedPlan: null,
  },
  ui: {
    activeOverlay: null, // null | 'status' | 'heatmap' | 'walkie-player' | 'walkie-camera' | 'board' | 'roulette'
    incomingWalkieAlert: null, // null | { id, sender, type, mediaUrl, sentAt }
    needsDeviceSetup: false,
    devPanelOpen: false,
  },
};

function emitAppState() {
  for (const listener of appListeners) {
    listener(appState);
  }
}

export function getAppState() {
  return appState;
}

export function subscribeAppState(listener) {
  appListeners.add(listener);
  return () => appListeners.delete(listener);
}

function syncSnapshotFromState() {
  updateWidgetSnapshot({
    partner_status: appState.partner.status,
    miss_you_count: appState.missYou.count,
    miss_you_level: appState.missYou.level,
    last_board_type: appState.board.type,
    last_updated: new Date().toISOString(),
  });
}

function applyProfileRow(row, { notifySilentRelease = false } = {}) {
  if (!row || !row.id) return;

  const { myId, partnerId } = appState.device;
  const rowName = row.display_name || row.name || null;
  const validStatus = STATUS_MAP[row.status] ? row.status : null;
  const statusMeta = validStatus ? getStatusMeta(validStatus) : null;
  const silentMode =
    typeof row.silent_mode === 'boolean'
      ? row.silent_mode
      : Boolean(statusMeta?.silent);

  // Actualizar etiquetas visibles para el selector de dispositivo
  if (rowName && row.id === SUPABASE_ENV.userAId) {
    appState = {
      ...appState,
      device: {
        ...appState.device,
        profileLabels: { ...appState.device.profileLabels, A: rowName },
      },
    };
  } else if (rowName && row.id === SUPABASE_ENV.userBId) {
    appState = {
      ...appState,
      device: {
        ...appState.device,
        profileLabels: { ...appState.device.profileLabels, B: rowName },
      },
    };
  }

  if (partnerId && row.id === partnerId) {
    const wasSilent = appState.partner.silentMode;
    const nextName = rowName || appState.partner.name;
    const updatedAt = row.updated_at || appState.partner.updatedAt;
    appState = {
      ...appState,
      partner: {
        ...appState.partner,
        name: nextName,
        initials: getInitials(nextName, appState.partner.initials),
        status: validStatus ?? appState.partner.status,
        silentMode,
        updatedAt,
        lastActive: formatRelativeTime(updatedAt),
      },
    };

    if (notifySilentRelease && wasSilent && !silentMode) {
      const deliveredCount = mySentRow?.queuedSilentCount || appState.missYou.silentAccumulated || 0;
      if (deliveredCount > 0) {
        showToast(
          `${nextName} salió de modo silencio · ${deliveredCount} ${
            deliveredCount === 1 ? 'toque entregado' : 'toques entregados'
          }`
        );
        appState = {
          ...appState,
          missYou: {
            ...appState.missYou,
            silentAccumulated: 0,
          },
        };
        if (mySentRow?.id) {
          mySentRow = { ...mySentRow, queuedSilentCount: 0 };
          resetQueuedSilentCount(mySentRow.id);
        }
      }
    }

    syncSnapshotFromState();
    emitAppState();
    return;
  }

  if (myId && row.id === myId) {
    appState = {
      ...appState,
      me: {
        ...appState.me,
        name: rowName || appState.me.name,
        status: validStatus ?? appState.me.status,
        silentMode,
      },
    };
    emitAppState();
  }
}

function isRowForToday(row) {
  if (!row) return false;
  const todayKey = getLogicalDayKey();
  return !row.dayDate || row.dayDate === todayKey;
}

function applyMissYouRow(row) {
  if (!row || !isRowForToday(row)) return;

  const { myId } = appState.device;
  const isFromPartner = Boolean(row.senderId && myId && row.senderId !== myId);

  if (isFromPartner) {
    partnerSentRow = row;
  } else {
    mySentRow = row;
    // Evitar pisar un incremento optimista propio mientras la escritura sigue en vuelo
    if (missYouSyncInFlight || missYouSyncPending) return;
  }

  const nextCount = row.count;
  const nextLevel = getMissYouLevel(nextCount);
  const nextHeatmap = updateTodayHeatmapCell(
    appState.missYou.heatmap,
    appState.missYou.todayDay,
    nextCount
  );

  appState = {
    ...appState,
    missYou: {
      ...appState.missYou,
      count: nextCount,
      level: nextLevel,
      silentAccumulated: isFromPartner
        ? appState.missYou.silentAccumulated
        : row.queuedSilentCount,
      incomingQueuedSilentCount: isFromPartner
        ? row.queuedSilentCount
        : appState.missYou.incomingQueuedSilentCount,
      heatmap: nextHeatmap,
    },
  };

  syncSnapshotFromState();
  emitAppState();
}

function applyBoardItemRow(row, { fromRealtime = false } = {}) {
  if (!row || !row.type) return;

  const isMine = Boolean(appState.device.myId && row.author_id === appState.device.myId);
  const authorLabel = isMine ? 'Tú' : appState.partner.name;
  const isDrawing = row.type === 'drawing';

  appState = {
    ...appState,
    board: {
      id: row.id ?? null,
      type: isDrawing ? 'drawing' : 'note',
      noteText: isDrawing ? appState.board.noteText : String(row.content ?? ''),
      drawingDataUrl: isDrawing ? String(row.content ?? '') : appState.board.drawingDataUrl,
      updatedBy: authorLabel,
      updatedAt: formatRelativeTime(row.created_at),
    },
  };

  syncSnapshotFromState();
  emitAppState();

  if (fromRealtime && !isMine) {
    showToast(`${authorLabel} actualizó el pizarrón`);
  }
}

function applyRoulettePlanInsert(row) {
  const normalized = normalizePlanRow(row);
  if (!normalized) return;

  const exists = appState.roulette.plans.some(
    (p) =>
      p.id === normalized.id ||
      (String(p.id).startsWith('temp-') &&
        p.title === normalized.title &&
        p.modality === normalized.modality)
  );

  const nextPlans = exists
    ? appState.roulette.plans.map((p) =>
        p.id === normalized.id ||
        (String(p.id).startsWith('temp-') &&
          p.title === normalized.title &&
          p.modality === normalized.modality)
          ? normalized
          : p
      )
    : [normalized, ...appState.roulette.plans];

  appState = {
    ...appState,
    roulette: {
      ...appState.roulette,
      plans: nextPlans,
      plansLoaded: true,
    },
  };
  emitAppState();
}

function computeDaysRemaining(expiresAt) {
  if (!expiresAt) return 14;
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return 0;
  return Math.max(1, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

function applyWalkieClipRow(row, { fromRealtime = false, eventType = '' } = {}) {
  if (!row || !row.id) return;

  const isMine = Boolean(appState.device.myId && row.sender_id === appState.device.myId);
  const mediaType = row.media_type === 'video' ? 'video' : 'photo';

  // Los clips propios NO sustituyen el clip recibido de la pareja en tu Home.
  // Solo los rastreamos para avisarte cuando tu pareja los ve o reacciona.
  if (isMine) {
    const prev = myLastSentWalkie;
    myLastSentWalkie = {
      id: row.id,
      seen: Boolean(row.is_seen),
      reaction: row.reaction || null,
    };

    if (fromRealtime && eventType === 'UPDATE') {
      if (row.reaction && row.reaction !== prev?.reaction) {
        showToast(`${appState.partner.name} reaccionó ${row.reaction} a tu clip`);
      } else if (row.is_seen && !prev?.seen) {
        showToast(`${appState.partner.name} vio tu clip`);
      }
    }
    return;
  }

  // Clip enviado por la pareja -> se conserva en tu Home hasta que envíe uno nuevo
  const senderLabel = appState.partner.name;
  const nextReaction = row.reaction || null;
  const nextSeen = Boolean(row.is_seen);
  const sentAt = formatRelativeTime(row.created_at);

  appState = {
    ...appState,
    walkieTalkie: {
      ...appState.walkieTalkie,
      id: row.id,
      senderId: row.sender_id ?? null,
      type: mediaType,
      mediaUrl: row.media_url ?? null,
      durationSec: mediaType === 'video' ? 20 : 8,
      seen: nextSeen,
      isFavorite: Boolean(row.is_favorite),
      reacted: Boolean(nextReaction),
      reaction: nextReaction,
      caption:
        mediaType === 'video'
          ? `Video enviado por ${senderLabel}`
          : `Foto enviada por ${senderLabel}`,
      sentAt,
      sender: senderLabel,
      isMine: false,
      expiresInDays: computeDaysRemaining(row.expires_at),
      themeVariant: mediaType === 'photo' ? 'dusk' : 'sunset',
      uploading: false,
    },
    ui: {
      ...appState.ui,
      incomingWalkieAlert:
        fromRealtime && eventType === 'INSERT'
          ? {
              id: row.id,
              sender: senderLabel,
              type: mediaType,
              mediaUrl: row.media_url ?? null,
              sentAt,
            }
          : appState.ui.incomingWalkieAlert,
    },
  };
  emitAppState();
}

export function dismissIncomingWalkieAlert() {
  if (!appState.ui.incomingWalkieAlert) return;
  appState = {
    ...appState,
    ui: {
      ...appState.ui,
      incomingWalkieAlert: null,
    },
  };
  emitAppState();
}

async function flushMissYouSync() {
  if (!isSupabaseConfigured || !appState.device.role) return;

  if (missYouSyncInFlight) {
    missYouSyncPending = true;
    return;
  }

  missYouSyncInFlight = true;
  missYouSyncPending = false;

  try {
    const { data } = await upsertMissYouDaily({
      existingRow: mySentRow,
      senderId: appState.device.myId,
      receiverId: appState.device.partnerId,
      dayDate: getLogicalDayKey(),
      count: appState.missYou.count,
      queuedSilentCount: appState.missYou.silentAccumulated,
    });

    if (data) {
      mySentRow = data;
    }
  } finally {
    missYouSyncInFlight = false;
    if (missYouSyncPending) {
      flushMissYouSync();
    }
  }
}

function handlePushModuleNavigation(moduleName) {
  switch (moduleName) {
    case 'walkie':
      dismissIncomingWalkieAlert();
      openOverlay('walkie-player');
      break;
    case 'board':
      openOverlay('board');
      break;
    case 'roulette':
      openOverlay('roulette');
      break;
    case 'miss-you':
      closeOverlay();
      break;
    default:
      break;
  }
}

async function setupPushForCurrentUser() {
  if (cleanupPush) {
    cleanupPush();
    cleanupPush = null;
  }

  const userId = appState.device.myId;
  if (!userId) return;

  const result = await initPushNotifications(
    async (token) => {
      await savePushToken(userId, token);
    },
    (moduleName) => {
      handlePushModuleNavigation(moduleName);
    },
    {
      onForegroundNotification: (notification) => {
        const text = notification?.title || notification?.body;
        if (text) {
          showToast(String(text));
        }
      },
    }
  );

  cleanupPush = result?.cleanup ?? null;
}

async function connectSupabaseSync() {
  if (unsubscribeRealtime) {
    unsubscribeRealtime();
    unsubscribeRealtime = null;
  }

  // Inicializar Push Notifications nativas una vez definido `myId` (no-op seguro en web)
  setupPushForCurrentUser();

  if (!isSupabaseConfigured || !appState.device.role) {
    appState = {
      ...appState,
      sync: {
        ...appState.sync,
        status: 'local',
      },
    };
    emitAppState();
    return;
  }

  appState = {
    ...appState,
    sync: {
      ...appState.sync,
      status: 'connecting',
    },
  };
  emitAppState();

  // 1. Hidratación inicial desde Supabase en segundo plano (sin bloquear primer render)
  const [
    { data: profiles },
    { data: dailyRows },
    { data: latestBoard },
    { data: planRows },
    { data: partnerWalkie },
    { data: myWalkie },
  ] = await Promise.all([
    fetchCoupleProfiles(),
    fetchMissYouDailyRows(),
    fetchLatestBoardItem(),
    fetchRoulettePlans(),
    fetchLatestWalkieClip({ senderId: appState.device.partnerId }),
    fetchLatestWalkieClip({ senderId: appState.device.myId }),
  ]);

  if (Array.isArray(profiles)) {
    for (const row of profiles) {
      applyProfileRow(row);
    }
  }

  if (Array.isArray(dailyRows)) {
    const todayRows = dailyRows.filter((row) => isRowForToday(row));
    const { myId, partnerId } = appState.device;
    mySentRow = todayRows.find((r) => r.senderId === myId) ?? null;
    partnerSentRow = todayRows.find((r) => r.senderId === partnerId) ?? null;

    // Elegir la fila más reciente (o de mayor conteo) entre ambos para reflejar el pulso actual
    const latestRow = todayRows[0] ?? null;
    const displayCount = latestRow
      ? Math.max(mySentRow?.count ?? 0, partnerSentRow?.count ?? 0, latestRow.count)
      : 0;
    const displayLevel = getMissYouLevel(displayCount);
    const monthGrid = buildMonthHeatmap(dailyRows, displayCount);

    appState = {
      ...appState,
      missYou: {
        ...appState.missYou,
        count: displayCount,
        level: displayLevel,
        silentAccumulated: mySentRow?.queuedSilentCount ?? 0,
        incomingQueuedSilentCount: partnerSentRow?.queuedSilentCount ?? 0,
        monthLabel: monthGrid.monthLabel,
        todayDay: monthGrid.todayDay,
        firstWeekdayOffset: monthGrid.firstWeekdayOffset,
        heatmap: monthGrid.days,
      },
    };
    syncSnapshotFromState();
    emitAppState();
  }

  if (latestBoard) {
    applyBoardItemRow(latestBoard, { fromRealtime: false });
  }

  if (Array.isArray(planRows)) {
    appState = {
      ...appState,
      roulette: {
        ...appState.roulette,
        plans: planRows.map(normalizePlanRow).filter(Boolean),
        plansLoaded: true,
      },
    };
    emitAppState();
  }

  if (partnerWalkie) {
    applyWalkieClipRow(partnerWalkie, { fromRealtime: false });
  }
  if (myWalkie) {
    applyWalkieClipRow(myWalkie, { fromRealtime: false });
  }

  // 2. Suscripción Realtime a `profiles`, `miss_you_daily`, `board_items`, `roulette_plans` y `walkie_clips`
  unsubscribeRealtime = subscribeToCoupleRealtime({
    onProfileChange: (row) => applyProfileRow(row, { notifySilentRelease: true }),
    onMissYouChange: (row) => applyMissYouRow(row),
    onBoardInsert: (row) => applyBoardItemRow(row, { fromRealtime: true }),
    onRoulettePlanInsert: (row) => applyRoulettePlanInsert(row),
    onWalkieChange: (row, eventType) =>
      applyWalkieClipRow(row, { fromRealtime: true, eventType }),
    onStatusChange: (status) => {
      appState = {
        ...appState,
        sync: {
          ...appState.sync,
          status,
        },
      };
      emitAppState();
    },
  });
}

export async function selectDeviceRole(role) {
  if (role !== 'A' && role !== 'B') return;

  const identity = resolveIdentityIds(role);
  await setItem(STORAGE_KEYS.DEVICE_ROLE, role);

  mySentRow = null;
  partnerSentRow = null;
  appState = {
    ...appState,
    device: {
      ...appState.device,
      role: identity.role,
      roleSource: 'storage',
      myId: identity.myId,
      partnerId: identity.partnerId,
    },
    ui: {
      ...appState.ui,
      needsDeviceSetup: false,
    },
  };
  emitAppState();

  await connectSupabaseSync();
}

export async function initAppState() {
  // 1. Arranque Local-First desde partner_widget_snapshot + prioridad a ?role=A|B en URL
  const urlRole = getUrlRoleOverride();
  const [snapshot, savedRole] = await Promise.all([
    getWidgetSnapshot(),
    getItem(STORAGE_KEYS.DEVICE_ROLE, null),
  ]);

  // Cuando se usa ?role=A|B en multi-pestaña evitamos mezclar el snapshot compartido de localStorage al arrancar
  if (!urlRole && snapshot && snapshot.last_updated) {
    const count = Number.isFinite(snapshot.miss_you_count)
      ? snapshot.miss_you_count
      : appState.missYou.count;
    const status = STATUS_MAP[snapshot.partner_status]
      ? snapshot.partner_status
      : appState.partner.status;

    const monthGrid = buildMonthHeatmap([], count);
    appState = {
      ...appState,
      partner: {
        ...appState.partner,
        status,
        silentMode: getStatusMeta(status).silent,
      },
      missYou: {
        ...appState.missYou,
        count,
        level: getMissYouLevel(count),
        monthLabel: monthGrid.monthLabel,
        todayDay: monthGrid.todayDay,
        firstWeekdayOffset: monthGrid.firstWeekdayOffset,
        heatmap: monthGrid.days,
      },
    };
  } else {
    syncSnapshotFromState();
  }

  const effectiveRole = urlRole || (savedRole === 'A' || savedRole === 'B' ? savedRole : null);

  if (effectiveRole) {
    const identity = resolveIdentityIds(effectiveRole);
    appState = {
      ...appState,
      device: {
        ...appState.device,
        role: identity.role,
        roleSource: urlRole ? 'url' : 'storage',
        myId: identity.myId,
        partnerId: identity.partnerId,
      },
      ui: {
        ...appState.ui,
        needsDeviceSetup: false,
      },
    };
    emitAppState();
    await connectSupabaseSync();
  } else {
    // Primera vez en este dispositivo: pedir selección única de Usuario A o B
    appState = {
      ...appState,
      ui: {
        ...appState.ui,
        needsDeviceSetup: true,
      },
    };
    emitAppState();

    // Precargar nombres reales desde profiles si Supabase está configurado
    if (isSupabaseConfigured) {
      const { data: profiles } = await fetchCoupleProfiles();
      if (Array.isArray(profiles)) {
        for (const row of profiles) {
          applyProfileRow(row);
        }
        emitAppState();
      }
    }
  }

  return appState;
}

/* ============================================================================
 * Toast Bus
 * ========================================================================== */
const toastListeners = new Set();

export function onToast(listener) {
  toastListeners.add(listener);
  return () => toastListeners.delete(listener);
}

export function showToast(message) {
  for (const listener of toastListeners) {
    listener(message);
  }
}

/* ============================================================================
 * Domain Actions (Optimistic UI + Background Sync)
 * ========================================================================== */
function scheduleMissYouPush({ prevLevel, nextLevel, nextCount, amount }) {
  const receiverId = appState.device.partnerId;
  if (!isSupabaseConfigured || !receiverId) return;

  missYouPushBatchCount += amount;

  const sendBatch = () => {
    if (missYouPushTimer) {
      clearTimeout(missYouPushTimer);
      missYouPushTimer = null;
    }

    const batch = missYouPushBatchCount;
    if (batch <= 0) return;
    missYouPushBatchCount = 0;

    const levelMeta = getLevelMeta(appState.missYou.level);
    const senderName = appState.me.name || 'Tu pareja';
    const body =
      batch === 1
        ? `Te mandó 1 abrazo · ${levelMeta.title} (${appState.missYou.count} hoy)`
        : `Te mandó ${batch} abrazos · ${levelMeta.title} (${appState.missYou.count} hoy)`;

    triggerPushNotification({
      receiverId,
      title: `${senderName} te extraña`,
      body,
      module: 'miss-you',
    });
  };

  // Si subió de nivel, disparar al instante; si no, agrupar tras 3s sin toques (anti-spam)
  if (nextLevel > prevLevel) {
    sendBatch();
    return;
  }

  if (missYouPushTimer) {
    clearTimeout(missYouPushTimer);
  }
  missYouPushTimer = setTimeout(sendBatch, 3000);
}

export function incrementMissYou(amount = 1) {
  const prevLevel = appState.missYou.level;
  const nextCount = appState.missYou.count + amount;
  const nextLevel = getMissYouLevel(nextCount);
  const partnerMeta = getStatusMeta(appState.partner.status);
  const isPartnerSilent = Boolean(appState.partner.silentMode || partnerMeta.silent);
  const nextSilentAccumulated = isPartnerSilent
    ? appState.missYou.silentAccumulated + amount
    : appState.missYou.silentAccumulated;

  const nextHeatmap = updateTodayHeatmapCell(
    appState.missYou.heatmap,
    appState.missYou.todayDay,
    nextCount
  );

  // 1. UI Optimista + caché local inmediata
  appState = {
    ...appState,
    missYou: {
      ...appState.missYou,
      count: nextCount,
      level: nextLevel,
      silentAccumulated: nextSilentAccumulated,
      lastTapAt: Date.now(),
      heatmap: nextHeatmap,
    },
  };

  syncSnapshotFromState();
  emitAppState();

  // 2. Sincronización en segundo plano hacia Supabase (`miss_you_daily`) y Push anti-spam
  flushMissYouSync();
  scheduleMissYouPush({ prevLevel, nextLevel, nextCount, amount });

  return {
    count: nextCount,
    level: nextLevel,
    silent: isPartnerSilent,
    queuedSilentCount: nextSilentAccumulated,
  };
}

export function setMissYouCount(count) {
  const safeCount = Math.max(0, Number(count) || 0);
  const nextLevel = getMissYouLevel(safeCount);
  const nextHeatmap = updateTodayHeatmapCell(
    appState.missYou.heatmap,
    appState.missYou.todayDay,
    safeCount
  );

  appState = {
    ...appState,
    missYou: {
      ...appState.missYou,
      count: safeCount,
      level: nextLevel,
      heatmap: nextHeatmap,
    },
  };

  syncSnapshotFromState();
  emitAppState();
  flushMissYouSync();
}

export function setMyStatus(statusId) {
  if (!STATUS_MAP[statusId]) return;
  const meta = getStatusMeta(statusId);
  const wasSilent = Boolean(appState.me.silentMode);
  const isNowAvailable = !meta.silent;

  // 1. UI Optimista
  appState = {
    ...appState,
    me: {
      ...appState.me,
      status: statusId,
      silentMode: meta.silent,
    },
  };

  // Si salimos de ocupado/concentrado a un estado disponible, entregar resumen y reiniciar queued_silent_count
  if (wasSilent && isNowAvailable) {
    const queuedIncoming =
      partnerSentRow?.queuedSilentCount || appState.missYou.incomingQueuedSilentCount || 0;

    if (queuedIncoming > 0) {
      showToast(
        `Mientras estabas en silencio recibiste ${queuedIncoming} ${
          queuedIncoming === 1 ? 'toque' : 'toques'
        } de ${appState.partner.name}`
      );

      appState = {
        ...appState,
        missYou: {
          ...appState.missYou,
          incomingQueuedSilentCount: 0,
        },
      };

      if (partnerSentRow?.id) {
        partnerSentRow = { ...partnerSentRow, queuedSilentCount: 0 };
        resetQueuedSilentCount(partnerSentRow.id);
      }
    }
  }

  emitAppState();

  // 2. Sincronización en segundo plano hacia Supabase (`profiles`)
  if (isSupabaseConfigured && appState.device.myId) {
    updateProfileStatus({
      userId: appState.device.myId,
      displayName: appState.me.name,
      status: statusId,
    }).then(({ error }) => {
      if (error) {
        console.error('[store] No se pudo guardar tu estado en profiles:', error);
      }
    });
  }
}

export function setPartnerStatus(statusId) {
  if (!STATUS_MAP[statusId]) return;
  const nextMeta = getStatusMeta(statusId);
  appState = {
    ...appState,
    partner: {
      ...appState.partner,
      status: statusId,
      silentMode: nextMeta.silent,
      lastActive: 'ahora',
    },
    missYou: {
      ...appState.missYou,
      silentAccumulated: nextMeta.silent ? Math.max(appState.missYou.silentAccumulated, 2) : 0,
    },
  };
  syncSnapshotFromState();
  emitAppState();
}

export function openOverlay(overlayName) {
  appState = {
    ...appState,
    ui: {
      ...appState.ui,
      activeOverlay: overlayName,
    },
  };
  emitAppState();
}

export function closeOverlay() {
  appState = {
    ...appState,
    ui: {
      ...appState.ui,
      activeOverlay: null,
    },
  };
  emitAppState();
}

export function toggleDevPanel(force) {
  const next = typeof force === 'boolean' ? force : !appState.ui.devPanelOpen;
  appState = {
    ...appState,
    ui: {
      ...appState.ui,
      devPanelOpen: next,
    },
  };
  emitAppState();
}

export function markWalkieSeen(seen = true) {
  const clip = appState.walkieTalkie;
  appState = {
    ...appState,
    walkieTalkie: {
      ...clip,
      seen,
    },
  };
  emitAppState();

  // Persistir `is_seen` en Supabase cuando la pareja abre el clip recibido
  if (isSupabaseConfigured && clip.id && !clip.isMine) {
    updateWalkieClip(clip.id, { is_seen: Boolean(seen) });
  }
}

export function toggleWalkieFavorite() {
  const clip = appState.walkieTalkie;
  const nextFav = !clip.isFavorite;
  appState = {
    ...appState,
    walkieTalkie: {
      ...clip,
      isFavorite: nextFav,
    },
  };
  emitAppState();

  if (isSupabaseConfigured && clip.id) {
    updateWalkieClip(clip.id, { is_favorite: nextFav });
  }

  return nextFav;
}

export function reactToWalkie(reactionEmoji = '❤️') {
  const clip = appState.walkieTalkie;
  appState = {
    ...appState,
    walkieTalkie: {
      ...clip,
      reacted: true,
      reaction: reactionEmoji,
    },
  };
  emitAppState();

  if (isSupabaseConfigured && clip.id) {
    updateWalkieClip(clip.id, { reaction: reactionEmoji });
  }
}

export async function sendWalkieClip({
  blob = null,
  mediaType = 'photo',
  ext = 'webp',
  mimeType = 'image/webp',
  previewUrl = null,
  durationSec = 8,
}) {
  const type = mediaType === 'video' ? 'video' : 'photo';

  // Modo local sin Supabase
  if (!isSupabaseConfigured || !appState.device.myId || !blob) {
    appState = {
      ...appState,
      walkieTalkie: {
        ...appState.walkieTalkie,
        id: `local-${Date.now()}`,
        senderId: appState.device.myId,
        type,
        mediaUrl: previewUrl,
        durationSec,
        seen: false,
        isFavorite: false,
        reacted: false,
        reaction: null,
        caption: type === 'video' ? 'Video enviado por Tú' : 'Foto enviada por Tú',
        sentAt: 'ahora',
        sender: 'Tú',
        isMine: true,
        themeVariant: type === 'photo' ? 'dusk' : 'ember',
        uploading: false,
      },
    };
    emitAppState();
    return { ok: true };
  }

  appState = {
    ...appState,
    walkieTalkie: {
      ...appState.walkieTalkie,
      uploading: true,
    },
  };
  emitAppState();

  const { publicUrl, error: uploadError } = await uploadWalkieMedia({
    blob,
    myId: appState.device.myId,
    ext,
    mimeType,
  });

  if (uploadError || !publicUrl) {
    appState = {
      ...appState,
      walkieTalkie: {
        ...appState.walkieTalkie,
        uploading: false,
      },
    };
    emitAppState();
    return { ok: false, error: uploadError || new Error('No se obtuvo URL pública') };
  }

  const { data, error: insertError } = await insertWalkieClip({
    senderId: appState.device.myId,
    mediaType: type,
    mediaUrl: publicUrl,
  });

  if (insertError) {
    appState = {
      ...appState,
      walkieTalkie: {
        ...appState.walkieTalkie,
        uploading: false,
      },
    };
    emitAppState();
    return { ok: false, error: insertError };
  }

  if (data) {
    applyWalkieClipRow(data, { fromRealtime: false });
  }

  // Push no bloqueante hacia la pareja
  triggerPushNotification({
    receiverId: appState.device.partnerId,
    title: 'Nuevo Walkie-Talkie',
    body: 'Te envió un momento nuevo',
    module: 'walkie',
  });

  appState = {
    ...appState,
    walkieTalkie: {
      ...appState.walkieTalkie,
      uploading: false,
    },
  };
  emitAppState();

  return { ok: true, data };
}

export function saveBoardNote(noteText) {
  const cleanText = noteText.trim().slice(0, 180);
  if (!cleanText) return;

  // 1. UI Optimista + widget snapshot
  appState = {
    ...appState,
    board: {
      ...appState.board,
      type: 'note',
      noteText: cleanText,
      updatedBy: 'Tú',
      updatedAt: 'ahora',
    },
  };
  syncSnapshotFromState();
  emitAppState();

  // 2. Persistencia en Supabase (`board_items`) + Push no bloqueante
  if (isSupabaseConfigured && appState.device.myId) {
    insertBoardItem({
      authorId: appState.device.myId,
      type: 'note',
      content: cleanText,
    }).then(({ error }) => {
      if (error) {
        console.error('[store] Error guardando nota en board_items:', error);
        return;
      }
      triggerPushNotification({
        receiverId: appState.device.partnerId,
        title: 'Pizarrón actualizado',
        body: 'Dejó una nota o dibujo nuevo',
        module: 'board',
      });
    });
  }
}

export function saveBoardDrawing(dataUrl) {
  if (!dataUrl) return;

  // 1. UI Optimista + widget snapshot
  appState = {
    ...appState,
    board: {
      ...appState.board,
      type: 'drawing',
      drawingDataUrl: dataUrl,
      updatedBy: 'Tú',
      updatedAt: 'ahora',
    },
  };
  syncSnapshotFromState();
  emitAppState();

  // 2. Persistencia en Supabase (`board_items`) + Push no bloqueante
  if (isSupabaseConfigured && appState.device.myId) {
    insertBoardItem({
      authorId: appState.device.myId,
      type: 'drawing',
      content: dataUrl,
    }).then(({ error }) => {
      if (error) {
        console.error('[store] Error guardando dibujo en board_items:', error);
        return;
      }
      triggerPushNotification({
        receiverId: appState.device.partnerId,
        title: 'Pizarrón actualizado',
        body: 'Dejó una nota o dibujo nuevo',
        module: 'board',
      });
    });
  }
}

export function setRouletteModality(modality) {
  appState = {
    ...appState,
    roulette: {
      ...appState.roulette,
      modality,
    },
  };
  emitAppState();
}

export async function addRoulettePlan({ title, modality, moodTags = [] }) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return null;

  const safeModality = modality === 'presencial' ? 'presencial' : 'distancia';
  const tempPlan = {
    id: `temp-${Date.now()}`,
    title: cleanTitle,
    modality: safeModality,
    moodTags,
    isAiGenerated: false,
    createdAt: new Date().toISOString(),
  };

  // 1. UI Optimista
  appState = {
    ...appState,
    roulette: {
      ...appState.roulette,
      plans: [tempPlan, ...appState.roulette.plans],
      plansLoaded: true,
    },
  };
  emitAppState();

  // 2. Persistencia en Supabase (`roulette_plans`)
  if (isSupabaseConfigured) {
    const { data } = await insertRoulettePlan({
      title: cleanTitle,
      modality: safeModality,
      moodTags,
    });
    if (data) {
      applyRoulettePlanInsert(data);
      return normalizePlanRow(data);
    }
  }

  return tempPlan;
}

export function acceptRoulettePlan(plan) {
  appState = {
    ...appState,
    roulette: {
      ...appState.roulette,
      acceptedPlan: plan,
    },
  };
  emitAppState();
}

export const store = {
  KEYS: STORAGE_KEYS,
  subscribe,
  getItem,
  setItem,
  removeItem,
  getWidgetSnapshot,
  updateWidgetSnapshot,
  getAppState,
  subscribeAppState,
  initAppState,
  selectDeviceRole,
};
