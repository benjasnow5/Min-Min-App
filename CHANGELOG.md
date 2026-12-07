# Changelog — Min-Min App

Todos los cambios relevantes del proyecto se documentan en este archivo siguiendo un formato cronológico basado en el historial real del repositorio.

---

## [Unreleased] — Cierre documental y preparación de Fase 1A

### Revisión documental (2026-12-07)
- Reconciliación de la documentación con el commit base `32415be`, actualización de incidencias y reglas agénticas, adelanto de migraciones y pruebas de seguridad. Sin cambios funcionales ni nuevas pruebas ejecutadas.

## Fase 0: Continuidad de Desarrollo (`32415be`, 2026-12-07)

### Android
- AGP 9.5.3, Gradle Wrapper 9.9.3, Foojay 1.0.0 y permisos de cámara, audio, multimedia, ubicación y notificaciones versionados; compilación nativa pendiente.

### Documentación y gobernanza técnica
- Creación de `AGENTS.md` con reglas operativas para sesiones de Google Antigravity y otros agentes.
- Creación de `docs/PROJECT_CONTEXT.md`, `docs/DESIGN_SYSTEM.md`, `docs/TECHNICAL_AUDIT.md`, `docs/ROADMAP.md`, `docs/DEVELOPMENT_STATUS.md` y `docs/HANDOFF.md`.
- Actualización de `README.md` y `docs/ARCHITECTURE.md` incorporando versiones del entorno, mapa documental, flujo multi-computadora con GitHub y notas de auditoría técnica (`SEC-01` a `SEC-04`, `BUG-01` a `BUG-07`).

---

## [1.0.0-mvp] — 2026-12-03

### Documentación (`43e66cc`)
- Creación inicial de `README.md` y actualización de `docs/ARCHITECTURE.md` y `docs/PRODUCT_SPEC.md` al estado real del MVP.

### Funcionalidades principales (`ca61f93`, `4c3af89`, `ecddb44`, `c48ddf2`, `85d880a`, `59b207e`)
- **UI Bento Dark Mode y Design Tokens:** Implementación de `src/styles/tokens.css`, `src/styles/base.css` (viewport 390×844 px + Safe Areas) y módulos en `src/modules/`.
- **Pulso Diario y Estados en Tiempo Real:** Termómetro "Te extraño" (niveles 0–4 con háptica, reinicio 04:00 AM, `queued_silent_count`), selector de 6 estados (`profiles`), banners condicionales y Heatmap mensual real (`miss_you_daily`).
- **Pizarrón Compartido:** Dibujo en `<canvas>` (WebP/JPEG) y notas post-it de 180 caracteres sincronizados en `board_items`.
- **Walkie-Talkie Visual:** Captura en cámara viva (foto `< 250 KB` / máx. `1080px` y video `20s` con `MediaRecorder`), botón Galería, subida a Storage (`walkie-media`), alerta invasiva al recibir clip nuevo, conservación del clip recibido, `is_seen`, `is_favorite` y `reaction`.
- **Ruleta de Planes + IA:** Conexión con `roulette_plans`, personalización en `profiles.preferences`, detección opcional de ciudad y Edge Function `surprise-plan`.
- **Notificaciones Push Android:** Puente nativo `src/native/push.js` (`@capacitor/push-notifications`), registro de `profiles.push_token` y Edge Function `send-push` (FCM HTTP v1 con validación de `silent_mode`).

### Rendimiento y configuración nativa (`d9983f8`, `d324a59`, `36f7d6c`)
- Code splitting y lazy loading cacheado para `heatmap-modal`, `board-editor`, `plan-roulette` y `walkie-talkie`.
- Exclusión en producción de `dev-panel` y `widgets-preview` (`import.meta.env.DEV`) y minificación con Vite 8 Oxc + `dropConsole`.
- Permisos nativos en `android/app/src/main/AndroidManifest.xml` e `ios/App/App/Info.plist`, y limpieza de `.gitignore`.

### Cimientos iniciales (`5b663e9` — `90fefe5`)
- Setup inicial de Vite + Capacitor v8 + Supabase y estructura base del proyecto.
