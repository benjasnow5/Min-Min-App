# PRODUCT_SPEC.md — Especificación Funcional Real del MVP

## 1. Visión y Alcance

> Revisión 2026-12-07 (`32415be`): este documento conserva las reglas de producto del MVP. Los límites y comportamientos descritos son objetivos cuando existe una incidencia abierta; no acreditan pruebas funcionales. Consultar TECHNICAL_AUDIT y DEVELOPMENT_STATUS para evidencia. La identidad provisional se reemplazará por Auth persistente sin fricción.
Aplicación móvil híbrida privada diseñada para una pareja a distancia (2 usuarios: **Usuario A** y **Usuario B**), enfocada en **presencia diaria con cero fricción**, micro-interacciones sensoriales y coordinación ligera. Sin login repetitivo (autenticación persistente prevista), sin chat integrado y sin rastreo GPS continuo.

---

## 2. Módulos Implementados y Reglas de Negocio Reales

### Módulo 0: Identidad del Dispositivo (`device-picker`)
- **Selección única:** Al abrir la app por primera vez en un dispositivo, se muestra un Bottom Sheet para vincularlo como **Usuario A** o **Usuario B** (precargando sus `display_name` reales desde `profiles` si hay conexión).
- **Persistencia local:** El rol se guarda en `@capacitor/preferences` (`minmin_device_role`) y resuelve `myId` / `partnerId` a partir de `VITE_USER_A_ID` y `VITE_USER_B_ID`.
- **Modo pruebas web:** `?role=A` o `?role=B` en la URL tiene prioridad sobre `@capacitor/preferences` sin sobrescribir la configuración local, permitiendo probar ambos usuarios en dos pestañas del mismo navegador.

---

### Módulo 1: Home Modular y Termómetro Diario "Te extraño" (`home` + `heatmap-modal`)
- **Header en vivo:** Muestra el avatar, nombre, badge de estado actual y timestamp relativo (`profiles.updated_at`) de la pareja. A la derecha, un pill interactivo con tu propio estado abre el selector de estados.
- **Atmósfera reactiva:** El fondo superior de la pantalla adapta su resplandor al token de color del estado actual de la pareja.
- **Banners condicionales:**
  - `triste` o `necesito_carino`: Banner de apoyo con acciones rápidas (*Mandar abrazo* / *Grabar clip*).
  - `ocupado` o `concentrado` (`silent_mode = true`): Banner de Modo Silencioso indicando *"En modo silencio · Acumulando tus toques"* y el conteo acumulado en espera.
  - `mal_humor`: Aviso contextual indicando que la Ruleta prioriza planes tranquilos.
- **Mecánica del termómetro (`miss_you_daily`):**
  - El botón `+1` suma al pulso diario con UI optimista y sincroniza en segundo plano con `miss_you_daily` (`sender_id`, `receiver_id`, `day_date`, `count`, `queued_silent_count`).
  - **Reinicio lógico a las `04:00 AM` (hora local):** Las fechas lógicas (`day_date`) cambian a las 4:00 AM.
  - **Niveles visuales y hápticos** (`level` calculado automáticamente en PostgreSQL):
    - **Nivel 0 (`0`):** *Reposo*.
    - **Nivel 1 (`1–3`):** *Pensando en ti* — vibración ligera (`ImpactStyle.Light`).
    - **Nivel 2 (`4–8`):** *Te extraño bastante* — vibración media (`ImpactStyle.Medium`).
    - **Nivel 3 (`9–15`):** *Urgencia de abrazo* — doble pulso háptico (`ImpactStyle.Heavy`).
    - **Nivel 4 (`16+`):** *Nivel crítico* — patrón háptico triple + glow animado en la tarjeta.
  - **Anti-spam de Push:** Los toques consecutivos se agrupan; la notificación Push (`send-push`, `module: 'miss-you'`) se dispara inmediatamente al subir de nivel o tras `3s` sin nuevos toques.
- **Historial Heatmap (`heatmap-modal`):** Calendario del mes lógico actual construido desde las filas reales de `miss_you_daily`, mostrando el nivel (`0–4`) de cada día, total mensual, día pico y detalle al tocar cada fecha.

---

### Módulo 2: Selector de 6 Estados (`status-sheet`)
Cuadrícula táctil 2×3 sincronizada en tiempo real vía `profiles` (`status` + `silent_mode` generado en Postgres):

| ID de Estado | Etiqueta | Comportamiento real implementado |
|---|---|---|
| `alegre` | Alegre | Notificaciones Push activas y entrega normal. |
| `triste` | Triste | Activa banner de apoyo en el Home de la pareja y prioriza planes compatibles en la Ruleta. |
| `necesito_carino` | Necesito cariño | Activa banner de apoyo prioritario en el Home de la pareja con acceso directo a abrazo y Walkie-Talkie. |
| `ocupado` | Ocupado | **Modo Silencioso (`silent_mode = true`):** `send-push` omite alertas y cada toque incrementa `queued_silent_count`. Al cambiar a un estado disponible, se muestra el resumen acumulado y `queued_silent_count` se reinicia a `0` en Supabase. |
| `concentrado` | Concentrado | **Modo Silencioso (`silent_mode = true`):** Mismo comportamiento de acumulación y entrega de resumen que `ocupado`. |
| `mal_humor` | De mal humor | Muestra aviso contextual en el Home de la pareja y prioriza planes acordes en la Ruleta. |

---

### Módulo 3: Walkie-Talkie Visual (`walkie-talkie`)
- **Captura de Foto y Video:**
  - Cámara en vivo activa tanto en modo **Foto rápida** como en **Video (20s)**.
  - **Obturador:** En foto captura desde la cámara (o `@capacitor/camera` en nativo) y comprime en `<canvas>` con objetivo máx. `1080px` y `< 250 KB` (WebP/JPEG; BUG-11). En video graba con `MediaRecorder` con objetivo de `20s`.
  - **Botón Galería:** Permite seleccionar imagen o video; la validación efectiva de tamaño y duración está pendiente (BUG-10/11).
- **Almacenamiento y ciclo de vida:** Sube a Supabase Storage (`walkie-media/${COUPLE_ID}/${timestamp}_${myId}.${ext}`) y registra en `walkie_clips` (`expires_at` a 14 días, limpieza automática con `pg_cron` salvo `is_favorite = true`). Dispara Push `module: 'walkie'`.
- **Consumo asíncrono y conservación:**
  - En el Home cada usuario conserva siempre el último clip recibido de su pareja (`sender_id = partnerId`); responder con un nuevo clip no borra el que recibiste, solo se sustituye cuando tu pareja envía uno nuevo.
  - Al recibir un clip nuevo por Realtime se dispara una alerta invasiva centrada (*"Nuevo video / Nueva foto"*) con acceso directo **Ver ahora**.
  - El video solo se reproduce cuando el usuario abre el reproductor (sin reproducción en segundo plano).
  - Abrir el clip recibido actualiza `is_seen = true` en Supabase; **Reacción (`❤️`)** actualiza `reaction` y **Guardar recuerdo** alterna `is_favorite`, notificando en tiempo real a quien envió el clip.

---

### Módulo 4: Pizarrón Compartido (`board-editor`)
- **Dos modos en modal fullscreen:**
  - **Dibujar:** `<canvas>` táctil/mouse con 4 colores de tinta del tema, 2 grosores, *Deshacer* y *Limpiar*. Se exporta en `image/webp` (`0.72`, fallback `image/jpeg`).
  - **Nota:** Editor tipo post-it con límite de `180` caracteres y contador en vivo.
- **Sincronización:** Inserta en `board_items`, actualiza en vivo por Realtime la tarjeta del Home y `last_board_type` en `partner_widget_snapshot`, y dispara Push `module: 'board'`.

---

### Módulo 5: Ruleta de Planes Inteligente (`plan-roulette`)
- **Personalización y ciudad (`profiles.preferences`):**
  - Si el usuario aún no ha guardado preferencias (`{}`), se muestra una vista compacta inicial (accesible luego desde **"Mis gustos"**) con: **Ciudad** + botón *"Usar mi ubicación"* (geolocalización + BigDataCloud reverse geocode), **8 intereses predefinidos + interés personalizado**, **Comida favorita**, **Presupuesto** (`Bajo` / `Medio` / `Flexible`) y **Evitar**.
- **Ruleta conectada (`roulette_plans`):**
  - Filtra por modalidad `A distancia` | `Presencial`, prioriza automáticamente los planes cuyos `mood_tags` coincidan con el estado actual de ambos y permite crear planes nuevos directamente desde la UI (`+`).
- **"Sorpréndenos (IA)" (`surprise-plan`):**
  - Invoca la Edge Function `surprise-plan` (modelo configurado `gemini-3.5-flash-lite`; Google Search comentado, BUG-04; objetivo: planes presenciales reales y evitar los últimos 10 planes).
  - Muestra 3 tarjetas con título, descripción y tiempo estimado; cada una puede elegirse al instante o guardarse en `roulette_plans` (`is_ai_generated: true`).

---

## 3. Estado Actual y Roadmap

### Completado en `v1.0-mvp` (Web + Android)
- [x] Sistema de diseño dark minimalist con tokens obligatorios (`src/styles/tokens.css`).
- [x] Persistencia Local-First (`@capacitor/preferences`), selector único de dispositivo y `partner_widget_snapshot`.
- [x] Suscripciones Realtime implementadas en las 5 tablas (`profiles`, `miss_you_daily`, `board_items`, `walkie_clips`, `roulette_plans`) con RLS por `couple_id`.
- [x] Walkie-Talkie real con compresión `< 250 KB`, video `20s`, Galería, Storage `walkie-media` y limpieza automática a 14 días (`pg_cron`).
- [x] Ruleta inteligente con preferencias de usuario, geolocalización de ciudad y Edge Function `surprise-plan` (Gemini; grounding pendiente (BUG-04)).
- [x] Notificaciones Push Android vía FCM HTTP v1 (`send-push`) respetando `silent_mode` + puente nativo `src/native/push.js`.
- [x] Optimización de bundle (lazy loading de modales, exclusión de `dev-panel`/`widgets-preview` en producción y `dropConsole`).
- [x] Permisos nativos configurados en `AndroidManifest.xml` e `Info.plist`.

### Pendiente para futuras iteraciones
- [ ] Pruebas end-to-end en dispositivos Android físicos (cámara, micrófono, geolocalización y Push en segundo plano/app cerrada).
- [ ] Configuración y build de **iOS** (certificados APNs, integración en `send-push`, pipeline en Codemagic hacia TestFlight).
- [ ] Implementación nativa de **Widgets** en Android (AppWidget / Kotlin) e iOS (WidgetKit / Swift) consumiendo `partner_widget_snapshot`.
- [ ] Sincronización opcional del *"Plan aceptado"* en base de datos para que aparezca fijado en el Home de ambos usuarios.

## 4. Decisiones de producto pendientes antes de estabilización

- Definir si el pulso diario es total compartido o individual y qué zona horaria rige el reinicio a las 04:00. No cambiar semántica ni niveles hápticos sin aprobación.
- Definir conservación, consentimiento y revocación de recuerdos, alertas y personalización IA. La caducidad documentada de 14 días requiere comprobar borrado físico.
- Mantener exactamente dos usuarios vinculados y acceso sin login repetitivo; no confundir selección local con autorización.
