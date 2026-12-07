# Min-Min (`min-min-app`)

Aplicación móvil híbrida privada diseñada para una pareja a distancia (2 usuarios: **Usuario A** y **Usuario B**), enfocada en presencia diaria con cero fricción, micro-interacciones sensoriales y coordinación ligera. No incluye chat convencional ni rastreo GPS continuo.

- **Repositorio:** `https://github.com/benjasnow5/Min-Min-App`
- **Entorno principal:** Desarrollo local asistido por Google Antigravity + sincronización entre computadoras vía GitHub.

---

## Mapa de documentación

Para retomar el proyecto desde cualquier computadora o sesión de Antigravity, consulta:

| Documento | Contenido |
|---|---|
| [AGENTS.md](AGENTS.md) | Reglas y criterios obligatorios para agentes de desarrollo |
| [docs/HANDOFF.md](docs/HANDOFF.md) | Estado exacto de la última sesión, validaciones y próximos pasos |
| [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) | Visión, alcance, principios de experiencia y forma de trabajo |
| [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md) | Reglas de negocio detalladas por módulo |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Flujo técnico, Supabase, optimización y Edge Functions |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Design Tokens, tipografía, espaciados, accesibilidad y reglas visuales |
| [docs/TECHNICAL_AUDIT.md](docs/TECHNICAL_AUDIT.md) | Auditoría de seguridad (`SEC-01`–`SEC-07`) y errores técnicos (`BUG-01`–`BUG-12`) |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Fases de estabilización, seguridad, calidad y evolución |
| [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md) | Estatus actual por módulo (estable, en riesgo, pendiente) |
| [CHANGELOG.md](CHANGELOG.md) | Historial cronológico de versiones y cambios |

---

## Módulos principales

- **Home modular (`src/modules/home/`):** Vista bento con estado en vivo de la pareja, atmósfera reactiva, banners condicionales (*Apoyo*, *Modo Silencioso*, *De mal humor*) y termómetro diario *"Te extraño"* (niveles `0–4` con háptica diferenciada).
- **Selector de 6 estados (`src/modules/status-sheet/`):** Bottom Sheet 2×3 (`Alegre`, `Triste`, `Necesito cariño`, `Ocupado`, `Concentrado`, `De mal humor`) con `silent_mode` calculado en Postgres.
- **Historial Heatmap (`src/modules/heatmap-modal/`):** Calendario mensual real desde `miss_you_daily` coloreado por nivel (`0–4`).
- **Pizarrón compartido (`src/modules/board-editor/`):** Dibujo en `<canvas>` (WebP/JPEG) y notas post-it de 180 caracteres sincronizados vía `board_items`.
- **Walkie-Talkie visual (`src/modules/walkie-talkie/`):** Cámara viva (objetivos de foto `< 250 KB` / máx. `1080px` y video `20s`; límites efectivos pendientes de BUG-10/11), botón **Galería**, Storage `walkie-media`, alerta invasiva, `is_seen`, `reaction` y *"Guardar recuerdo"* (`is_favorite`).
- **Ruleta de planes inteligente (`src/modules/plan-roulette/`):** Planes en `roulette_plans` (`distancia` / `presencial`), `mood_tags`, preferencias en `profiles.preferences` con ubicación opcional y **"Sorpréndenos (IA)"**.
- **Identidad local (`src/modules/device-picker/`):** Selector temporal de **Usuario A / B** en `@capacitor/preferences` (se reemplazará por Supabase Auth en Fase 1 — ver `SEC-01`).

---

## Stack tecnológico y versiones del entorno

### Entorno local verificado
- **Node.js:** `v24.14.0`
- **npm:** `11.9.0`
- **Git:** `2.48.1`
- **Android SDK (`android/variables.gradle`):** `minSdkVersion = 26`, `compileSdkVersion = 37`, `targetSdkVersion = 37` (compilación nativa gestionada desde Android Studio / JDK embebido).
- **iOS:** Requiere macOS + Xcode + Swift Package Manager (`ios/App/CapApp-SPM/Package.swift`) para compilación nativa.

### Dependencias (`package.json`)
- **Bundler:** `vite` `^8.4.0` (Rolldown + Oxc, minificación JS/CSS y `dropConsole` en build).
- **Capa nativa:** `@capacitor/core` `^8.6.3`, `@capacitor/cli` `^8.6.3`, `@capacitor/android` `^8.6.3`, `@capacitor/ios` `^8.6.3`, `@capacitor/camera` `^8.2.7`, `@capacitor/haptics` `^8.0.2`, `@capacitor/preferences` `^8.0.1`, `@capacitor/push-notifications` `^8.1.3`.
- **Backend:** `@supabase/supabase-js` `^2.120.0`.
- **App ID (`capacitor.config.json`):** `com.benjasnow5.minminapp` (`MinMinApp`, `webDir: "dist"`).

---

## Estructura de carpetas

```text
min-min-app/
├── AGENTS.md                    # Reglas para agentes de IA
├── CHANGELOG.md                 # Historial de cambios
├── README.md                    # Guía principal del proyecto
├── docs/                        # Contexto, arquitectura, diseño, auditoría, roadmap y handoff
├── public/
│   └── favicon.svg
├── src/
│   ├── main.js                  # Arranque Local-First, lazy loading y carga DEV-only
│   ├── core/                    # icons.js, store.js (1713 L), supabase.js (813 L)
│   ├── native/                  # camera.js, haptics.js, push.js
│   ├── modules/                 # home, status-sheet, device-picker, heatmap-modal,
│   │                            # board-editor, walkie-talkie, plan-roulette,
│   │                            # dev-panel (DEV), widgets-preview (DEV)
│   └── styles/                  # tokens.css, base.css
├── supabase/
│   └── functions/
│       ├── send-push/index.ts   # Push FCM HTTP v1 (valida silent_mode)
│       └── surprise-plan/index.ts # Sugerencias IA con Gemini
├── android/                     # Proyecto Capacitor Android
├── ios/                         # Proyecto Capacitor iOS
├── .env.example                 # Plantilla de variables de entorno (sin secretos)
├── .gitignore                   # Exclusiones locales y de credenciales
├── capacitor.config.json
├── package.json / package-lock.json
└── vite.config.js
```

---

## Desarrollo local y continuidad entre computadoras

### 1. Clonar o actualizar el repositorio
```bash
git status
git pull --ff-only
npm ci
```
*(Usa `npm install` solo si modificaste `package.json`; si las dependencias no cambiaron en tu máquina, no es necesario repetir `npm ci` en cada sesión).*

### 2. Configurar variables de entorno
Copia `.env.example` a `.env` y rellena tus valores locales (nunca subas `.env` a GitHub):

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_COUPLE_ID=
VITE_USER_A_ID=
VITE_USER_B_ID=
```

> **Advertencia de seguridad:** Toda variable con prefijo `VITE_` se incrusta en el bundle cliente y debe considerarse pública. Nunca coloques claves privadas (`SUPABASE_SERVICE_ROLE_KEY`, `FIREBASE_SERVICE_ACCOUNT`, `GEMINI_API_KEY`) en `.env` con prefijo `VITE_`. Ver `docs/TECHNICAL_AUDIT.md`.

### 3. Ejecutar en web y probar ambos usuarios
```bash
npm run dev
```
Para probar ambos usuarios en dos pestañas del mismo navegador (sin colisión de `localStorage`):
- **Usuario A:** `http://localhost:5173/?role=A`
- **Usuario B:** `http://localhost:5173/?role=B`

### 4. Compilar y sincronizar con Android
```bash
npm run build
npx cap sync android
npx cap open android
```
> **Credenciales nativas:** `android/app/google-services.json` debe colocarse manualmente en cada computadora local (está excluido en `.gitignore`).

### 5. Despliegue de Edge Functions (Supabase)
Secretos requeridos en el servidor de Supabase (**Project Settings → Edge Functions → Secrets**):
- `FIREBASE_SERVICE_ACCOUNT` (JSON de cuenta de servicio Firebase para FCM HTTP v1)
- `GEMINI_API_KEY` (API key de Gemini)

**No desplegar las funciones actuales en producción sin autorización y sin resolver SEC-02.** El despliegue histórico utilizaba `--no-verify-jwt`; no es una instrucción vigente. La Fase 1C definirá la configuración JWT compatible y la validación explícita de sesión y pertenencia dentro de cada función, con pruebas en entorno aislado.

## Estado vigente

Base documental consolidada en `32415be` (2026-12-07). Siguiente tarea: Fase 1A, ver [ROADMAP](docs/ROADMAP.md). Android actualizó AGP a 9.5.3 y Gradle a 9.9.3; compatibilidad y build nativo pendientes. No confundir documentación o build histórico con seguridad de producción verificada.
