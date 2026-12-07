# ARCHITECTURE.md — Arquitectura Técnica Real (`min-min-app`)

## 1. Stack Tecnológico y Reglas Base

- **Core Frontend:** Vite `^8.4.0` (Rolldown + Oxc) + Vanilla JavaScript (ES Modules) + CSS nativo con variables en `src/styles/tokens.css`.
- **Capa Nativa:** Capacitor `^8.6.3` (Android activo en `v1.0-mvp`, iOS preparado para fase posterior).
- **Plugins Nativos Instalados:**
  - `@capacitor/preferences` (`^8.0.1`): Persistencia Local-First (`partner_widget_snapshot`, `minmin_device_role`, `minmin_push_token`).
  - `@capacitor/haptics` (`^8.0.2`): Respuesta táctil diferenciada por nivel (`ImpactStyle.Light`, `Medium`, `Heavy` y selección).
  - `@capacitor/camera` (`^8.2.7`): Permisos y captura de foto en entorno nativo.
  - `@capacitor/push-notifications` (`^8.1.3`): Registro de token FCM/APNs y enrutamiento por módulo al abrir notificaciones.
- **Backend & Tiempo Real:** `@supabase/supabase-js` (`^2.120.0`) sobre PostgreSQL con RLS, Supabase Realtime, Supabase Storage (`walkie-media`), `pg_cron` y Edge Functions en Deno.
- **Cero bloat & Design Tokens:** Sin frameworks de UI (React/Tailwind). Todos los estilos de componentes consumen estrictamente variables definidas en `src/styles/tokens.css` (sin valores hexadecimales fuera de `tokens.css`).

---

## 2. Esquema de Flujo e Integración

```text
+----------------------------------------------------------------------------+
|                        FRONTEND (Vite 8 + Vanilla JS)                      |
|  index.html -> src/main.js -> Home / Status Sheet / Device Picker (eager)  |
|                            -> Heatmap / Board / Walkie / Roulette (lazy)   |
|                            -> Dev Panel / Widgets Preview (DEV only)       |
+-------------------------------+--------------------------------------------+
                                |
          +---------------------+---------------------+
          v                                           v
+-----------------------------+       +--------------------------------------+
|  PUENTES NATIVOS (src/native)       |  CORE REACTIVO (src/core)            |
|  - camera.js (Camera API,   |       |  - store.js (UI optimista, caché     |
|    <canvas> <250KB,         |       |    Local-First, debounce Push 3s)    |
|    MediaRecorder 20s)       |       |  - supabase.js (CRUD, Storage,       |
|  - haptics.js (niveles 0-4) |       |    5 canales Realtime dedicados)     |
|  - push.js (guardia nativa, |       +------------------+-------------------+
|    deep-link por módulo)    |                          |
+-----------------------------+                          |
                                                         v
+----------------------------------------------------------------------------+
|                              SUPABASE BACKEND                              |
|  PostgreSQL (RLS por couple_id + Realtime con canales dedicados por tabla) |
|   ├── profiles        (status, silent_mode GENERATED, preferences, token)  |
|   ├── miss_you_daily  (count, level GENERATED, queued_silent_count)        |
|   ├── board_items     (type: note|drawing, content, author_id)             |
|   ├── walkie_clips    (media_type, media_url, is_seen, is_favorite,        |
|   │                    reaction, expires_at + pg_cron limpieza 14 días)    |
|   └── roulette_plans  (title, modality, mood_tags, is_ai_generated)        |
|                                                                            |
|  Storage Bucket público: walkie-media                                      |
|   └── Ruta RLS obligatoria: ${COUPLE_ID}/${timestamp}_${myId}.${ext}       |
|                                                                            |
|  Edge Functions (Deno):                                                    |
|   ├── send-push      ---> Valida silent_mode ---> Firebase FCM HTTP v1     |
|   └── surprise-plan  ---> Lee profiles + plans -> Gemini (Search deshabilitado)|
+----------------------------------------------------------------------------+
```

---

## 3. Principios de Arquitectura Implementados

1. **Local-First (Arranque instantáneo):**
   - `src/main.js` pinta inmediatamente la UI y `initAppState()` hidrata desde `@capacitor/preferences` (`partner_widget_snapshot` y `minmin_device_role`, con prioridad a `?role=A|B` en URL para pruebas multi-pestaña) antes de sincronizar con Supabase en segundo plano.
2. **UI Optimista y serialización de escrituras:**
   - Tocar `+1` en *"Te extraño"*, cambiar estado, guardar nota/dibujo o reaccionar a un clip actualiza el DOM y la háptica al instante.
   - `flushMissYouSync()` serializa escrituras consecutivas en `miss_you_daily` para evitar condiciones de carrera en toques rápidos.
   - Columnas generadas en PostgreSQL (`profiles.silent_mode` y `miss_you_daily.level`) nunca se envían en `INSERT`/`UPDATE`; Postgres las calcula y devuelve automáticamente.
3. **5 canales Realtime dedicados por tabla:**
   - En `src/core/supabase.js`, `subscribeToCoupleRealtime()` abre un canal independiente por cada tabla (`profiles`, `miss_you_daily`, `board_items`, `roulette_plans`, `walkie_clips`) filtrados por `couple_id=eq.${COUPLE_ID}` para separar filtros; no garantiza entrega ni reconciliación (BUG-03/08).
4. **Puente para Widgets Nativos (`partner_widget_snapshot`):**
   - Se mantiene un JSON plano `< 2 KB` en `@capacitor/preferences` actualizado ante cada cambio de estado, conteo o pizarrón:
     ```json
     {
       "partner_status": "alegre",
       "miss_you_count": 0,
       "miss_you_level": 0,
       "last_board_type": "note",
       "last_updated": "ISO-8601"
     }
     ```
5. **Limpieza automática de Walkie-Talkie (`pg_cron`):**
   - Los clips en `walkie_clips` tienen fecha de expiración a 14 días (`expires_at`). Un job programado en Supabase elimina los clips expirados donde `is_favorite = false`, y la app solo consulta filas donde `is_favorite = true` o `expires_at > now()`.

---

## 4. Estrategia de Optimización de Bundle y Datos

- **Build con Vite 8 (Oxc + Rolldown) en `vite.config.js`:**
  - Minificación nativa (`minify: true`, `cssMinify: true`).
  - Eliminación automática de `console.*` y `debugger` (`dropConsole: true`, `dropDebugger: true`) exclusivamente en `command === 'build'`.
- **Exclusión de módulos de desarrollo en producción:**
  - `dev-panel` y `widgets-preview` (JS + CSS colocalizado) se importan dinámicamente solo dentro de `if (import.meta.env.DEV)` en `src/main.js`, por lo que Vite los descarta por completo de `dist/`.
- **Lazy Loading cacheado de modales pesados:**
  - El bundle inicial contiene únicamente `home`, `status-sheet` y `device-picker`.
  - `heatmap-modal`, `board-editor`, `plan-roulette` y `walkie-talkie` (cada uno con su `.css` importado dentro de su `.js`) se cargan bajo demanda con `await import(...)` y se cachean en memoria tras la primera apertura (o al llegar una alerta entrante de Walkie-Talkie por Realtime).
  - Resultado en `dist/`: CSS inicial `~4.91 kB` gzip y JS inicial `~73.77 kB` gzip.
- **Compresión en cliente:**
  - **Fotos (`src/native/camera.js`):** Redimensionadas en `<canvas>` oculto a máx. `1080px` y comprimidas iterativamente en `image/webp` (fallback `image/jpeg`) con objetivo `< 250 KB`; el resultado final no garantiza ese límite (BUG-11).
  - **Videos (`src/native/camera.js`):** Grabación con `MediaRecorder` con objetivo de `20s` (galería sin validación de duración/peso, BUG-10) con bitrates ligeros (`videoBitsPerSecond: 1_100_000`, `audioBitsPerSecond: 64_000`) en `video/webm` o `video/mp4`.
  - **Dibujos del Pizarrón (`src/modules/board-editor/board-editor.js`):** Exportados en `image/webp` (calidad `0.72`) con fallback a `image/jpeg` (`0.78`), evitando PNG pesados.

---

## 5. Detalle Técnico de Edge Functions (`supabase/functions/`)

### A. `send-push` (`supabase/functions/send-push/index.ts`)
- **Entrada (`POST`):** `{ receiver_id, title, body, module }`.
- **Flujo:**
  1. Consulta `profiles` (`push_token`, `silent_mode`) usando `SUPABASE_SERVICE_ROLE_KEY`.
  2. Si `profile.silent_mode === true`, responde `{ skipped: true, reason: 'silent_mode' }` sin enviar notificación.
  3. Si no existe `push_token`, responde `{ skipped: true, reason: 'no_push_token' }`.
  4. Autentica vía `GoogleAuth` (`npm:google-auth-library@9`) con el secreto `FIREBASE_SERVICE_ACCOUNT` y envía la notificación a **FCM HTTP v1** (`priority: 'high'`) incluyendo `data: { module }` para deep-linking en `src/native/push.js`.
- **Disparadores en cliente (`src/core/store.js`):**
  - `miss-you`: debounce anti-spam de 3 segundos o disparo inmediato al subir de nivel.
  - `walkie`: al subir un nuevo clip a `walkie_clips`.
  - `board`: al guardar una nueva nota o dibujo en `board_items`.

### B. `surprise-plan` (`supabase/functions/surprise-plan/index.ts`)
- **Entrada (`POST`):** `{ couple_id, modality = 'distancia' }`.
- **Flujo:**
  1. Consulta en paralelo `profiles` (`display_name`, `status`, `preferences`) y los últimos 10 títulos de `roulette_plans` para evitar repetir ideas.
  2. Construye un prompt con la fecha actual, la modalidad obligatoria, estados emocionales y preferencias de ambos (`city`, `interests`, `favorite_food`, `budget`, `avoid`).
  3. Invoca el endpoint `generateContent` de Gemini (`temperature: 0.8`). *Nota de auditoría (`BUG-04`, `BUG-05`, `SEC-04`):* en el código actual el modelo apunta a `gemini-3.5-flash-lite`, `tools: [{ google_search: {} }]` está comentado y el JSON se extrae con regex (`/\{[\s\S]*\}/`); pendiente de corrección en Fases 1 y 2.
  4. Parsea y devuelve `{ plans: [{ title, description, estimated_time }] }` (hasta 3 planes).

---

## 6. Deuda Arquitectónica y Evolución Modular

- Actualmente `src/core/store.js` (`1,713` líneas) y `src/core/supabase.js` (`813` líneas) concentran múltiples dominios.
- En la **Fase 3** (`docs/ROADMAP.md`) se prevé dividir progresivamente ambos archivos por dominio (`auth`, `sync`, `profile`, `miss-you`, `board`, `walkie-talkie`, `roulette`) y mantener migraciones SQL iniciadas en Fase 1A en `supabase/migrations/`, conservando el stack actual sin reescritura.
- Para el registro completo de hallazgos de seguridad (`SEC-01`–`SEC-07`) y riesgos técnicos (`BUG-01`–`BUG-12`), ver [docs/TECHNICAL_AUDIT.md](TECHNICAL_AUDIT.md). Para tokens y reglas visuales, ver [docs/DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

## 7. Alcance de evidencia y evolución

Revisión base `32415be` (2026-12-07). El esquema, RLS, configuración de bucket y cron anteriores describen el diseño documentado y consultas del cliente; no se verificaron en el servidor. No está confirmado el borrado físico de objetos. Local-First actual es caché y UI optimista, no una cola offline fiable. Las migraciones y pruebas de autorización comienzan en Fase 1A. El modelo de identidad futura debe preservar perfiles existentes y derivar permisos de la sesión, no de roles locales.
