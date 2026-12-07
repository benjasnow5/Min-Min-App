# Development Handoff — Min-Min App

## Revisión vigente — 2026-12-07

- Commit base inspeccionado: `32415befdbce83a18f3a2ac5ed26374712339996` en `main`.
- Fase 0 documental consolidada; falta validar clonado/continuidad en otra computadora. Los cinco archivos Android anteriormente locales se versionaron en ese commit.
- Comparación con `43e66cc`: ocho archivos nuevos y siete modificados; sin cambios en `src/`, Edge Functions ni dependencias. AGP 9.5.3, Gradle 9.9.3, Foojay 1.0.0 y permisos Android actualizados.
- Revisión estática de GitHub y documentación; **no** se ejecutaron nuevas compilaciones, pruebas físicas ni inspección de producción. Los resultados siguientes son históricos de Antigravity.
- Próximo trabajo: Fase 1A del ROADMAP (inventario autorizado del backend, migraciones base, entorno aislado, plan de preservación y pruebas de autorización). SEC-01 a SEC-07 y BUG-01 a BUG-12 siguen abiertos. Si no hay acceso, registrar BLOCKED y preparar el plan sin aplicar cambios.
- Antes de iniciar una nueva sesión, comprobar HEAD y estado local reales; no asumir que los datos históricos siguen vigentes.

## Registro histórico de la sesión del 2026-12-03

- **Fecha:** 2026-12-03
- **Rama:** `main` (`main...origin/main`)
- **Último commit en HEAD:** `43e66cc` (`docs: agregar README y actualizar arquitectura y spec al estado real del MVP`)
- **Entorno verificado:** Node `v24.14.0`, npm `11.9.0`, Git `2.48.1.windows.1`, Android SDK (`minSdk 26`, `compileSdk 37`, `targetSdk 37`). *(Sin `java` en `PATH` del shell; Android Studio gestiona su JDK embebido).*

---

## Objetivo actual

Completar **Fase 0: Continuidad de Desarrollo** estableciendo una base documental reproducible y segura dentro del repositorio para continuar el proyecto desde cualquier computadora o sesión de Google Antigravity vía GitHub, sin alterar funcionalidad, UI ni entornos desplegados.

---

## Cambios realizados

- Se inspeccionó el estado real del repositorio, historial Git, dependencias, `.gitignore`, `.env.example`, tamaños de `store.js` (`1,713` líneas) / `supabase.js` (`813` líneas) y las Edge Functions.
- Se crearon los documentos de continuidad y gobernanza para agentes y sesiones futuras.
- Se contrastaron todos los hallazgos `SEC-01`–`SEC-04` y `BUG-01`–`BUG-07` contra el código actual, distinguiendo hallazgos confirmados en código de riesgos pendientes de validación en servidor/dispositivo.
- Se preservó `docs/PRODUCT_SPEC.md` intacto (sin duplicar sus especificaciones) y no se tocaron los 5 archivos locales pendientes en `android/`.

---

## Archivos creados y modificados

### Creados
- `AGENTS.md`
- `CHANGELOG.md`
- `docs/PROJECT_CONTEXT.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/TECHNICAL_AUDIT.md`
- `docs/ROADMAP.md`
- `docs/DEVELOPMENT_STATUS.md`
- `docs/HANDOFF.md`

### Modificados
- `README.md`
- `docs/ARCHITECTURE.md`

### Cambios locales previos conservados sin modificar
- `android/app/src/main/AndroidManifest.xml`
- `android/build.gradle`
- `android/gradle/wrapper/gradle-wrapper.jar`
- `android/gradle/wrapper/gradle-wrapper.properties`
- `android/settings.gradle`

---

## Pruebas ejecutadas

1. `npm run build` (`vite build`)
2. Auditoría estática de Design Tokens CSS (búsqueda de valores hexadecimales fuera de `src/styles/tokens.css`)
3. Auditoría de archivos sensibles rastreados en Git (`git ls-files .env .env.local android/app/google-services.json ios/App/App/GoogleService-Info.plist`)
4. Inspección de código fuente para contrastar `SEC-01`–`SEC-04` y `BUG-01`–`BUG-07`

---

## Resultados de validación

- **`npm run build`:** Exitoso (`exit code 0`, `431ms`, `83 modules transformed`).
  - Bundle inicial: `dist/assets/index-z5fNVVHi.js` (`279.39 kB` / `73.77 kB` gzip) y `dist/assets/index-C6CFWAmd.css` (`27.53 kB` / `4.91 kB` gzip).
  - Chunks lazy intactos: `heatmap-modal`, `board-editor`, `plan-roulette`, `walkie-talkie`.
- **Auditoría CSS:** Exitoso (`0` coincidencias de colores hexadecimales fuera de `src/styles/tokens.css`).
- **Archivos sensibles rastreados:** `.env`, `.env.local` y `android/app/google-services.json` **NO** están rastreados. **Alerta confirmada:** `ios/App/App/GoogleService-Info.plist` **SÍ** está rastreado en Git.
- **Pruebas NO ejecutadas (pendientes):** Pruebas unitarias/E2E (no existen aún), compilación nativa Android/iOS, pruebas en dispositivo físico y verificación en vivo de políticas RLS/Storage/pg_cron en Supabase.

---

## Errores y riesgos pendientes

- **Seguridad `P0` (Fase 1):** `SEC-01` (identidad sin Supabase Auth + `?role=` sin guardia DEV), `SEC-02` (Edge Functions sin verificación JWT/rate-limit), `SEC-03` (bucket `walkie-media` público con `getPublicUrl`), más `ios/App/App/GoogleService-Info.plist` rastreado en Git y reglas faltantes en `.gitignore`.
- **Seguridad `P1` (Fase 1):** `SEC-04` (envío de nombres/preferencias sin anonimizar a Gemini).
- **Estabilidad `P1`/`P2` (Fase 2):** `BUG-01` (cola offline), `BUG-02` (RPC atómico en `miss_you_daily`), `BUG-03` (resincronización post-`SUBSCRIBED`/background/reconexión), `BUG-04` (`//tools: [{ google_search: {} }]` comentado y modelo `gemini-3.5-flash-lite` en `surprise-plan/index.ts`), `BUG-05` (validación JSON IA), `BUG-06` (re-render completo en `renderAll()` y reintento en fallo de `import()`), `BUG-07` (archivos huérfanos y borrado físico en Storage).

---

## Decisiones tomadas

- Conservar el stack actual (Vanilla JS + Vite 8 + Capacitor 8 + Supabase + CSS Tokens); no migrar a React/Flutter/React Native.
- Mantener `docs/PRODUCT_SPEC.md` como fuente de verdad de reglas funcionales y evitar duplicarlo en `docs/PROJECT_CONTEXT.md`.
- No modificar comportamiento funcional, UI, `.gitignore` ni archivos rastreados en esta Fase 0; dejar la limpieza de `GoogleService-Info.plist` y `.gitignore` explícita para autorización en Fase 1.
- No ejecutar `git commit` ni `git push` sin autorización del propietario.

---

## Próximos pasos históricos (superados por el ROADMAP vigente)

1. Completado en `32415be`: documentación y cinco archivos Android versionados.
2. Crear rama `feature/phase-1-auth-security` desde `main`.
3. Implementar **SEC-01:** Supabase Auth con sesiones persistentes, vinculación inicial de pareja, políticas RLS basadas en `auth.uid()` y restricción de `?role=A|B` a `import.meta.env.DEV`.
4. Implementar **SEC-02:** Verificación JWT y validación de pertenencia a `couple_id` en `send-push` y `surprise-plan`.
5. Implementar **SEC-03:** Migrar `walkie-media` a bucket privado con `createSignedUrl()` de corta duración y políticas RLS en `storage.objects`.
6. Implementar **SEC-04** y limpieza de `.gitignore` / `GoogleService-Info.plist`.

---

## Instrucciones para continuar en otra computadora

```bash
git status -sb
# Si no hay cambios incompatibles y la rama/upstream son correctos:
git pull --ff-only
npm ci
```
Luego abre `AGENTS.md`, `docs/HANDOFF.md` y `docs/TECHNICAL_AUDIT.md` en tu nueva sesión de Google Antigravity antes de iniciar la Fase 1.
