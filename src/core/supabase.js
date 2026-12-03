import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
const coupleId = import.meta.env.VITE_COUPLE_ID?.trim() || '';
const userAId = import.meta.env.VITE_USER_A_ID?.trim() || '';
const userBId = import.meta.env.VITE_USER_B_ID?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const hasCoupleEnv = Boolean(coupleId && userAId && userBId);

export const SUPABASE_ENV = Object.freeze({
  coupleId,
  userAId,
  userBId,
  isConfigured: isSupabaseConfigured,
  hasCoupleEnv,
});

if (!isSupabaseConfigured && import.meta.env.DEV) {
  console.warn(
    '[supabase] Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en el entorno. Operando en modo local.'
  );
}

/**
 * Cliente base de Supabase (PostgreSQL, Realtime, Storage y Edge Functions).
 * Será `null` si las variables de entorno aún no están configuradas, permitiendo
 * el arranque Local-First sin bloqueos.
 */
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

/**
 * Lee un rol explícito desde la URL (?role=A o ?role=B) para pruebas multi-pestaña.
 */
export function getUrlRoleOverride() {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('role');
  if (!raw) return null;
  const normalized = raw.trim().toUpperCase();
  return normalized === 'A' || normalized === 'B' ? normalized : null;
}

/**
 * Resuelve los UUIDs de usuario actual y pareja según el rol local ('A' | 'B').
 */
export function resolveIdentityIds(role) {
  if (role === 'A') {
    return { role: 'A', myId: userAId || null, partnerId: userBId || null };
  }
  if (role === 'B') {
    return { role: 'B', myId: userBId || null, partnerId: userAId || null };
  }
  return { role: null, myId: null, partnerId: null };
}

/**
 * Calcula la fecha lógica del día respetando el reinicio a las 04:00 AM (hora local).
 * Devuelve formato ISO corto `YYYY-MM-DD`.
 */
export function getLogicalDayKey(date = new Date()) {
  const shifted = new Date(date.getTime() - 4 * 60 * 60 * 1000);
  const year = shifted.getFullYear();
  const month = String(shifted.getMonth() + 1).padStart(2, '0');
  const day = String(shifted.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

/**
 * Metadatos del mes lógico actual para el Heatmap real.
 */
export function getCurrentMonthMeta(date = new Date()) {
  const shifted = new Date(date.getTime() - 4 * 60 * 60 * 1000);
  const year = shifted.getFullYear();
  const monthIndex = shifted.getMonth();
  const todayDay = shifted.getDate();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstJsWeekday = new Date(year, monthIndex, 1).getDay(); // 0=Dom..6=Sáb
  const firstWeekdayOffset = (firstJsWeekday + 6) % 7; // 0=Lun..6=Dom
  const monthStr = String(monthIndex + 1).padStart(2, '0');

  return {
    year,
    monthIndex,
    todayDay,
    daysInMonth,
    firstWeekdayOffset,
    monthLabel: `${MONTH_NAMES_ES[monthIndex]} ${year}`,
    startDate: `${year}-${monthStr}-01`,
    endDate: `${year}-${monthStr}-${String(daysInMonth).padStart(2, '0')}`,
  };
}

/**
 * Normaliza una fila de `miss_you_daily`.
 */
export function normalizeMissYouRow(row) {
  if (!row || typeof row !== 'object') return null;

  return {
    id: row.id ?? null,
    coupleId: row.couple_id ?? null,
    senderId: row.sender_id ?? null,
    receiverId: row.receiver_id ?? null,
    dayDate: row.day_date ?? null,
    count: Number(row.count ?? 0) || 0,
    level: Number(row.level ?? 0) || 0,
    queuedSilentCount: Number(row.queued_silent_count ?? 0) || 0,
    updatedAt: row.updated_at ?? null,
    raw: row,
  };
}

/**
 * Lee los perfiles de la pareja desde `profiles`.
 */
export async function fetchCoupleProfiles() {
  if (!supabase) return { data: null, error: null };

  let query = supabase.from('profiles').select('*');
  const ids = [userAId, userBId].filter(Boolean);

  if (ids.length > 0) {
    query = query.in('id', ids);
  } else if (coupleId) {
    query = query.eq('couple_id', coupleId);
  }

  const { data, error } = await query;
  if (error) {
    console.error('[supabase] Error leyendo profiles:', error);
    return { data: null, error };
  }

  return { data: Array.isArray(data) ? data : [], error: null };
}

/**
 * Actualiza el estado del usuario actual en `profiles`.
 * Nota: `silent_mode` es una columna generada (GENERATED ALWAYS) en Postgres y no se envía.
 * Usa `.update()` primero para no sobrescribir `display_name`, y hace `.upsert()`
 * como respaldo si la fila aún no existiera.
 */
export async function updateProfileStatus({ userId, displayName, status }) {
  if (!supabase || !userId) return { data: null, error: null };

  const nowIso = new Date().toISOString();
  const updatePayload = {
    status,
    updated_at: nowIso,
  };

  const { data: updated, error: updateError } = await supabase
    .from('profiles')
    .update(updatePayload)
    .eq('id', userId)
    .select('*')
    .maybeSingle();

  if (updateError) {
    console.error('[supabase] Error actualizando profiles:', updateError);
    return { data: null, error: updateError };
  }

  if (updated) {
    return { data: updated, error: null };
  }

  const upsertPayload = {
    id: userId,
    couple_id: coupleId || undefined,
    display_name: displayName || 'Usuario',
    ...updatePayload,
  };

  const { data, error } = await supabase
    .from('profiles')
    .upsert(upsertPayload, { onConflict: 'id' })
    .select('*')
    .maybeSingle();

  if (error) {
    console.error('[supabase] Error haciendo upsert en profiles:', error);
    return { data: null, error };
  }

  return { data, error: null };
}

/**
 * Guarda el objeto JSON de preferencias en `profiles.preferences` para el usuario actual.
 */
export async function updateProfilePreferences(userId, preferencesObj) {
  if (!supabase || !userId) return { data: null, error: null };

  const safePrefs =
    preferencesObj && typeof preferencesObj === 'object' ? preferencesObj : {};

  const { data, error } = await supabase
    .from('profiles')
    .update({
      preferences: safePrefs,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select('*')
    .maybeSingle();

  if (error) {
    console.error('[supabase] Error guardando preferences en profiles:', error);
    return { data: null, error };
  }

  return { data: data ?? null, error: null };
}

/**
 * Guarda el token Push (FCM / APNs) en `profiles.push_token` para el usuario actual.
 */
export async function savePushToken(userId, token) {
  if (!supabase || !userId || !token) return { data: null, error: null };

  const { data, error } = await supabase
    .from('profiles')
    .update({
      push_token: token,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select('id, push_token')
    .maybeSingle();

  if (error) {
    console.error('[supabase] Error guardando push_token en profiles:', error);
    return { data: null, error };
  }

  return { data: data ?? null, error: null };
}

/**
 * Invoca la Edge Function `send-push` de forma no bloqueante y segura.
 * El servidor valida `silent_mode` automáticamente antes de enviar la notificación.
 */
export async function triggerPushNotification({ receiverId, title, body, module }) {
  if (!supabase || !receiverId) return;

  try {
    await supabase.functions.invoke('send-push', {
      body: {
        receiver_id: receiverId,
        title,
        body,
        module,
      },
    });
  } catch (error) {
    console.warn('[supabase] Error invocando send-push:', error);
  }
}

/**
 * Obtiene los registros de `miss_you_daily` del mes actual para la pareja.
 */
export async function fetchMissYouDailyRows() {
  if (!supabase || !coupleId) return { data: null, error: null };

  const { startDate, endDate } = getCurrentMonthMeta();

  const { data, error } = await supabase
    .from('miss_you_daily')
    .select('*')
    .eq('couple_id', coupleId)
    .gte('day_date', startDate)
    .lte('day_date', endDate)
    .order('updated_at', { ascending: false });

  if (error) {
    console.error('[supabase] Error leyendo miss_you_daily:', error);
    return { data: null, error };
  }

  return {
    data: Array.isArray(data) ? data.map(normalizeMissYouRow).filter(Boolean) : [],
    error: null,
  };
}

/**
 * Guarda o actualiza el contador diario de "Te extraño" en `miss_you_daily`,
 * enviando `sender_id`, `receiver_id` y `queued_silent_count`.
 * Nota: `level` es una columna generada (GENERATED ALWAYS) en Postgres y no se envía.
 */
export async function upsertMissYouDaily({
  existingRow,
  senderId,
  receiverId,
  dayDate,
  count,
  queuedSilentCount,
}) {
  if (!supabase || !coupleId || !senderId || !receiverId) {
    return { data: null, error: null };
  }

  const nowIso = new Date().toISOString();

  if (existingRow?.id) {
    const { data, error } = await supabase
      .from('miss_you_daily')
      .update({
        count,
        queued_silent_count: queuedSilentCount,
        receiver_id: receiverId,
        updated_at: nowIso,
      })
      .eq('id', existingRow.id)
      .select('*')
      .maybeSingle();

    if (error) {
      console.error('[supabase] Error actualizando miss_you_daily:', error);
      return { data: null, error };
    }

    return { data: normalizeMissYouRow(data), error: null };
  }

  const insertPayload = {
    couple_id: coupleId,
    sender_id: senderId,
    receiver_id: receiverId,
    day_date: dayDate,
    count,
    queued_silent_count: queuedSilentCount,
    updated_at: nowIso,
  };

  const { data, error } = await supabase
    .from('miss_you_daily')
    .insert(insertPayload)
    .select('*')
    .maybeSingle();

  if (error) {
    console.error('[supabase] Error insertando en miss_you_daily:', error);
    return { data: null, error };
  }

  return { data: normalizeMissYouRow(data), error: null };
}

/**
 * Reinicia `queued_silent_count` a 0 en una fila existente de `miss_you_daily`.
 */
export async function resetQueuedSilentCount(rowId) {
  if (!supabase || !rowId) return { data: null, error: null };

  const { data, error } = await supabase
    .from('miss_you_daily')
    .update({
      queued_silent_count: 0,
      updated_at: new Date().toISOString(),
    })
    .eq('id', rowId)
    .select('*')
    .maybeSingle();

  if (error) {
    console.error('[supabase] Error reiniciando queued_silent_count:', error);
    return { data: null, error };
  }

  return { data: normalizeMissYouRow(data), error: null };
}

/**
 * Lee el último elemento publicado en `board_items` para la pareja.
 */
export async function fetchLatestBoardItem() {
  if (!supabase || !coupleId) return { data: null, error: null };

  const { data, error } = await supabase
    .from('board_items')
    .select('*')
    .eq('couple_id', coupleId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('[supabase] Error leyendo board_items:', error);
    return { data: null, error };
  }

  return { data: data ?? null, error: null };
}

/**
 * Inserta una nota o dibujo en `board_items`.
 */
export async function insertBoardItem({ authorId, type, content }) {
  if (!supabase || !coupleId || !authorId) {
    console.error('[supabase] insertBoardItem omitido por configuración incompleta:', {
      hasSupabase: Boolean(supabase),
      coupleId,
      authorId,
    });
    return { data: null, error: new Error('Missing supabase/coupleId/authorId') };
  }

  const { data, error } = await supabase
    .from('board_items')
    .insert({
      couple_id: coupleId,
      author_id: authorId,
      type,
      content,
    })
    .select('*')
    .maybeSingle();

  if (error) {
    console.error('[supabase] Error insertando en board_items:', error);
    return { data: null, error };
  }

  return { data: data ?? null, error: null };
}

/**
 * Obtiene los planes guardados en `roulette_plans` para la pareja.
 */
export async function fetchRoulettePlans() {
  if (!supabase || !coupleId) {
    console.error('[supabase] fetchRoulettePlans omitido por falta de coupleId:', { coupleId });
    return { data: null, error: null };
  }

  const { data, error } = await supabase
    .from('roulette_plans')
    .select('*')
    .eq('couple_id', coupleId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[supabase] Error leyendo roulette_plans:', error);
    return { data: null, error };
  }

  return { data: Array.isArray(data) ? data : [], error: null };
}

/**
 * Inserta un nuevo plan en `roulette_plans`.
 */
export async function insertRoulettePlan({
  title,
  modality,
  moodTags = [],
  isAiGenerated = false,
}) {
  if (!supabase || !coupleId) {
    console.error('[supabase] insertRoulettePlan omitido por falta de coupleId:', { coupleId });
    return { data: null, error: new Error('Missing supabase/coupleId') };
  }

  const { data, error } = await supabase
    .from('roulette_plans')
    .insert({
      couple_id: coupleId,
      title,
      modality,
      mood_tags: moodTags,
      is_ai_generated: Boolean(isAiGenerated),
    })
    .select('*')
    .maybeSingle();

  if (error) {
    console.error('[supabase] Error insertando en roulette_plans:', error);
    return { data: null, error };
  }

  return { data: data ?? null, error: null };
}

/**
 * Invoca la Edge Function `surprise-plan` para obtener 3 sugerencias generadas con IA.
 */
export async function fetchAISurprisePlans(modality = 'distancia') {
  if (!supabase || !coupleId) {
    return { plans: [], error: new Error('Supabase no configurado') };
  }

  try {
    const safeModality = modality === 'presencial' ? 'presencial' : 'distancia';
    const { data, error } = await supabase.functions.invoke('surprise-plan', {
      body: {
        couple_id: coupleId,
        modality: safeModality,
      },
    });

    if (error) {
      console.error('[supabase] Error invocando surprise-plan:', error);
      return { plans: [], error };
    }

    const plans = Array.isArray(data?.plans) ? data.plans : [];
    return { plans, error: null };
  } catch (error) {
    console.error('[supabase] Excepción invocando surprise-plan:', error);
    return { plans: [], error };
  }
}

const WALKIE_BUCKET = 'walkie-media';

/**
 * Sube un archivo foto/video al bucket público `walkie-media` bajo la ruta
 * obligatoria `${coupleId}/${Date.now()}_${myId}.${ext}` (requerida por RLS).
 */
export async function uploadWalkieMedia({ blob, myId, ext, mimeType }) {
  if (!supabase || !coupleId || !myId || !blob) {
    console.error('[supabase] uploadWalkieMedia omitido por datos incompletos:', {
      hasSupabase: Boolean(supabase),
      coupleId,
      myId,
      hasBlob: Boolean(blob),
    });
    return { publicUrl: null, path: null, error: new Error('Missing upload parameters') };
  }

  const safeExt = String(ext || 'webp').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const path = `${coupleId}/${Date.now()}_${myId}.${safeExt}`;

  const { error: uploadError } = await supabase.storage
    .from(WALKIE_BUCKET)
    .upload(path, blob, {
      contentType: mimeType || blob.type || 'application/octet-stream',
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    console.error('[supabase] Error subiendo archivo a walkie-media:', uploadError);
    return { publicUrl: null, path: null, error: uploadError };
  }

  const { data: urlData } = supabase.storage.from(WALKIE_BUCKET).getPublicUrl(path);
  return {
    publicUrl: urlData?.publicUrl ?? null,
    path,
    error: null,
  };
}

/**
 * Inserta una nueva cápsula en `walkie_clips`.
 */
export async function insertWalkieClip({ senderId, mediaType, mediaUrl }) {
  if (!supabase || !coupleId || !senderId || !mediaUrl) {
    console.error('[supabase] insertWalkieClip omitido por datos incompletos:', {
      coupleId,
      senderId,
      mediaUrl,
    });
    return { data: null, error: new Error('Missing walkie clip parameters') };
  }

  const { data, error } = await supabase
    .from('walkie_clips')
    .insert({
      couple_id: coupleId,
      sender_id: senderId,
      media_type: mediaType === 'video' ? 'video' : 'photo',
      media_url: mediaUrl,
    })
    .select('*')
    .maybeSingle();

  if (error) {
    console.error('[supabase] Error insertando en walkie_clips:', error);
    return { data: null, error };
  }

  return { data: data ?? null, error: null };
}

/**
 * Obtiene el último clip no expirado (`expires_at > now()` o `is_favorite = true`).
 * Si se pasa `senderId`, devuelve el último clip enviado específicamente por ese usuario.
 */
export async function fetchLatestWalkieClip({ senderId = null } = {}) {
  if (!supabase || !coupleId) return { data: null, error: null };

  const nowIso = new Date().toISOString();
  let query = supabase
    .from('walkie_clips')
    .select('*')
    .eq('couple_id', coupleId)
    .or(`is_favorite.eq.true,expires_at.gt.${nowIso},expires_at.is.null`);

  if (senderId) {
    query = query.eq('sender_id', senderId);
  }

  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('[supabase] Error leyendo walkie_clips:', error);
    return { data: null, error };
  }

  return { data: data ?? null, error: null };
}

/**
 * Actualiza `is_seen`, `is_favorite` o `reaction` en `walkie_clips`.
 */
export async function updateWalkieClip(clipId, patch) {
  if (!supabase || !clipId || !patch) return { data: null, error: null };

  const { data, error } = await supabase
    .from('walkie_clips')
    .update(patch)
    .eq('id', clipId)
    .select('*')
    .maybeSingle();

  if (error) {
    console.error('[supabase] Error actualizando walkie_clips:', error);
    return { data: null, error };
  }

  return { data: data ?? null, error: null };
}

/**
 * Suscribe canales Realtime dedicados por tabla (`profiles`, `miss_you_daily`,
 * `board_items`, `roulette_plans` y `walkie_clips`) para garantizar la entrega fiable
 * de eventos con filtro `couple_id` en Supabase Realtime.
 * Devuelve una función de limpieza para cerrar todos los canales.
 */
export function subscribeToCoupleRealtime({
  onProfileChange,
  onMissYouChange,
  onBoardInsert,
  onRoulettePlanInsert,
  onWalkieChange,
  onStatusChange,
}) {
  if (!supabase || !coupleId) {
    onStatusChange?.('local');
    return () => {};
  }

  const suffix = `${coupleId}-${Date.now()}`;
  const filter = `couple_id=eq.${coupleId}`;

  const profilesChannel = supabase
    .channel(`minmin-profiles-${suffix}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'profiles',
        filter,
      },
      (payload) => {
        if (payload.new) {
          onProfileChange?.(payload.new, payload.eventType);
        }
      }
    )
    .subscribe((status, err) => {
      if (err) {
        console.error('[Realtime profiles] Error:', err);
      }
      if (status === 'SUBSCRIBED') {
        onStatusChange?.('synced');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        onStatusChange?.('error');
      }
    });

  const missYouChannel = supabase
    .channel(`minmin-miss-you-${suffix}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'miss_you_daily',
        filter,
      },
      (payload) => {
        if (payload.new) {
          onMissYouChange?.(normalizeMissYouRow(payload.new), payload.eventType);
        }
      }
    )
    .subscribe((status, err) => {
      if (err) console.error('[Realtime miss_you_daily] Error:', err);
    });

  const boardChannel = supabase
    .channel(`minmin-board-${suffix}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'board_items',
        filter,
      },
      (payload) => {
        if (payload.new) {
          onBoardInsert?.(payload.new);
        }
      }
    )
    .subscribe((status, err) => {
      if (err) console.error('[Realtime board_items] Error:', err);
    });

  const rouletteChannel = supabase
    .channel(`minmin-roulette-${suffix}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'roulette_plans',
        filter,
      },
      (payload) => {
        if (payload.new) {
          onRoulettePlanInsert?.(payload.new);
        }
      }
    )
    .subscribe((status, err) => {
      if (err) console.error('[Realtime roulette_plans] Error:', err);
    });

  const walkieChannel = supabase
    .channel(`minmin-walkie-${suffix}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'walkie_clips',
        filter,
      },
      (payload) => {
        if (payload.new) {
          onWalkieChange?.(payload.new, payload.eventType);
        }
      }
    )
    .subscribe((status, err) => {
      if (err) console.error('[Realtime walkie_clips] Error:', err);
    });

  const channels = [
    profilesChannel,
    missYouChannel,
    boardChannel,
    rouletteChannel,
    walkieChannel,
  ];

  return () => {
    for (const ch of channels) {
      supabase.removeChannel(ch);
    }
  };
}
