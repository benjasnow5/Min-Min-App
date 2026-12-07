# Development Status — Min-Min App

Estado técnico por módulo, revisado el **2026-12-07** sobre el commit base de `main` `32415befdbce83a18f3a2ac5ed26374712339996`. Fase 0 documental consolidada (3/4 objetivos); continuidad desde otro equipo pendiente. Próxima intervención: Fase 1A. Los estados funcionales describen implementación y evidencia histórica, no una nueva prueba de ejecución.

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
| **Pizarrón Compartido** | `src/modules/board-editor/` | **Operativo en web** (WebP `0.72` / JPEG) | `SEC-05` (HTML no sanitizado), `BUG-03`, `BUG-09` (escrituras optimistas) |
| **Walkie-Talkie Visual** | `src/modules/walkie-talkie/`, `src/native/camera.js` | **Operativo en web** / permisos Android en prueba | `SEC-03` (URLs públicas), `BUG-07`, `BUG-09`, `BUG-10`, `BUG-11` |
| **Ruleta de Planes + IA** | `src/modules/plan-roulette/`, `supabase/functions/surprise-plan/` | **Operativo parcial** | `SEC-02` (sin JWT), `SEC-04` (PII a Gemini), `BUG-04` (`google_search` comentado + modelo `gemini-3.5-flash-lite`), `BUG-05` (validación JSON por regex) |
| **Notificaciones Push** | `src/native/push.js`, `supabase/functions/send-push/` | **Implementado para Android** (pendiente prueba en dispositivo físico) | `SEC-02` (sin JWT/rate-limit), `BUG-12` (registro de token), iOS/APNs pendiente |
| **Dev Panel & Widgets Preview** | `src/modules/dev-panel/`, `src/modules/widgets-preview/` | **Estable (DEV-only)**, excluidos del bundle prod | Widgets nativos reales pendientes (Fase 4) |

---

## 2. Estado de infraestructura y plataformas

- **Web (Vite 8):** Compilación de producción exitosa según HANDOFF del 2026-12-03; reproducibilidad en otro equipo y nueva ejecución pendientes.
- **Android (Capacitor 8):** Proyecto configurado (`minSdk 26`, `targetSdk 37`), permisos de cámara, audio, galería, ubicación y notificaciones declarados en `AndroidManifest.xml`, `google-services.json` presente en local (ignorado en Git). **Nota:** Los cinco archivos Android quedaron versionados en `32415be` (AGP 9.5.3, Gradle 9.9.3, Foojay 1.0.0 y permisos). Compatibilidad y build nativo aún no verificados.
- **iOS (Capacitor 8):** Estructura base y descripciones de permisos en `Info.plist` preparadas; sin compilación ni pruebas en macOS/Xcode todavía. **Riesgo detectado:** `ios/App/App/GoogleService-Info.plist` está rastreado en Git.
- **Pruebas automatizadas y CI:** No implementadas aún (planificadas para Fase 3).

## 3. Estado transversal y bloqueos

- Seguridad: SEC-01 a SEC-07 abiertos; SEC-01/02/03 P0. No se ha inspeccionado el backend desplegado.
- Estabilidad: BUG-01 a BUG-12 abiertos; el código de `src/`, Edge Functions y dependencias no cambió entre `43e66cc` y `32415be`. BUG-08 afecta el indicador global Realtime; BUG-09 afecta estados, notas, favoritos, reacciones y vistos.
- IA: SEC-04/06/07, BUG-04/05 y AI-01 a AI-04; modelo configurado no verificado en proveedor.
- Android: permisos declarados no equivalen a permisos concedidos ni a pruebas físicas. iOS: callbacks y FCM/APNs pendientes. Widgets son previsualizaciones DEV.
- Fase 1A: PENDING; requiere inventario autorizado del backend, migraciones base, entorno aislado y estrategia de preservación de datos. No se ejecutaron pruebas nuevas en la revisión del 7 de diciembre.
- Repositorio público al revisar; evaluar visibilidad privada con el propietario. El plist de Firebase cliente versionado no prueba exposición de un secreto privilegiado.
