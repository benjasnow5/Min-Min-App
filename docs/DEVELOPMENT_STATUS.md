# Development Status — Min-Min App

Estado técnico real por módulo al cierre de **Fase 0 (Continuidad de Desarrollo)** sobre la rama `main` (`43e66cc`).

---

## 1. Matriz de estado por módulo

| Módulo / Componente | Archivo(s) principal(es) | Estado funcional | Riesgos abiertos asociados |
|---|---|---|---|
| **Design System & Base** | `src/styles/tokens.css`, `src/styles/base.css` | **Estable** (0 hex fuera de `tokens.css`) | — |
| **Bootstrap & Lazy Loading** | `src/main.js`, `vite.config.js` | **Operativo** (`dist/` minificado con Oxc) | `BUG-06` (re-render completo por `innerHTML` y manejo de fallo en `import()`) |
| **Identidad del Dispositivo** | `src/modules/device-picker/`, `src/core/store.js` | **Provisional (MVP)** | `SEC-01` (sin Supabase Auth; `?role=` sin guardia DEV) |
| **Home & Termómetro Diario** | `src/modules/home/`, `src/core/store.js` | **Operativo en web** | `BUG-01` (sin cola offline), `BUG-02` (sin RPC atómico), `BUG-03` (ventana de arranque/reconexión) |
| **Selector de 6 Estados** | `src/modules/status-sheet/` | **Operativo en web** | `SEC-01` (autorización basada en cliente) |
| **Heatmap Mensual** | `src/modules/heatmap-modal/` | **Operativo en web** | Pendiente validar cruce de mes y zonas horarias (`BUG-02`) |
| **Pizarrón Compartido** | `src/modules/board-editor/` | **Operativo en web** (WebP `0.72` / JPEG) | `BUG-03` (reconexión tras background) |
| **Walkie-Talkie Visual** | `src/modules/walkie-talkie/`, `src/native/camera.js` | **Operativo en web** / permisos Android en prueba | `SEC-03` (bucket público `walkie-media`), `BUG-07` (archivos huérfanos / verificación borrado físico) |
| **Ruleta de Planes + IA** | `src/modules/plan-roulette/`, `supabase/functions/surprise-plan/` | **Operativo parcial** | `SEC-02` (sin JWT), `SEC-04` (PII a Gemini), `BUG-04` (`google_search` comentado + modelo `gemini-3.5-flash-lite`), `BUG-05` (validación JSON por regex) |
| **Notificaciones Push** | `src/native/push.js`, `supabase/functions/send-push/` | **Implementado para Android** (pendiente prueba en dispositivo físico) | `SEC-02` (sin JWT/rate-limit), iOS/APNs pendiente |
| **Dev Panel & Widgets Preview** | `src/modules/dev-panel/`, `src/modules/widgets-preview/` | **Estable (DEV-only)**, excluidos del bundle prod | Widgets nativos reales pendientes (Fase 4) |

---

## 2. Estado de infraestructura y plataformas

- **Web (Vite 8):** Compilación de producción validada y reproducible.
- **Android (Capacitor 8):** Proyecto configurado (`minSdk 26`, `targetSdk 37`), permisos de cámara, audio, galería, ubicación y notificaciones declarados en `AndroidManifest.xml`, `google-services.json` presente en local (ignorado en Git). **Nota:** Existen 5 archivos modificados en `android/` sin commit provenientes de Android Studio.
- **iOS (Capacitor 8):** Estructura base y descripciones de permisos en `Info.plist` preparadas; sin compilación ni pruebas en macOS/Xcode todavía. **Riesgo detectado:** `ios/App/App/GoogleService-Info.plist` está rastreado en Git.
- **Pruebas automatizadas y CI:** No implementadas aún (planificadas para Fase 3).
