# Min-Min (`min-min-app`)

Aplicación móvil híbrida privada diseñada para una pareja a distancia (2 usuarios: **Usuario A** y **Usuario B**), enfocada en presencia diaria con cero fricción, micro-interacciones sensoriales y coordinación ligera. No incluye login tradicional, chat ni rastreo GPS continuo.

## Módulos principales

- **Home modular (`src/modules/home/`):** Vista principal tipo bento con estado en vivo de la pareja, atmósfera visual reactiva al estado, banners condicionales (*Apoyo*, *Modo Silencioso*, *De mal humor*) y termómetro diario *"Te extraño"* (niveles `0–4` con respuesta háptica diferenciada).
- **Selector de 6 estados (`src/modules/status-sheet/`):** Bottom Sheet 2×3 (`Alegre`, `Triste`, `Necesito cariño`, `Ocupado`, `Concentrado`, `De mal humor`) con activación automática de `silent_mode` en Postgres.
- **Historial Heatmap (`src/modules/heatmap-modal/`):** Calendario mensual real construido desde `miss_you_daily` coloreado por nivel alcanzado (`0–4`).
- **Pizarrón compartido (`src/modules/board-editor/`):** Editor fullscreen con dos modos (`Dibujar` en `<canvas>` exportado a WebP/JPEG y `Nota` tipo post-it de máx. 180 caracteres) sincronizado en vivo vía `board_items`.
- **Walkie-Talkie visual (`src/modules/walkie-talkie/`):** Captura en cámara viva (foto comprimida `< 250 KB` / máx. `1080px` y video máx. `20s` con `MediaRecorder`), botón dedicado de **Galería**, subida a Supabase Storage (`walkie-media`), alerta invasiva al recibir un clip nuevo, estado *No visto / Visto* (`is_seen`), reacción rápida (`reaction`) y *"Guardar recuerdo"* (`is_favorite`).
- **Ruleta de planes inteligente (`src/modules/plan-roulette/`):** Ruleta interactiva conectada a `roulette_plans` con filtro `A distancia | Presencial`, priorización por `mood_tags`, alta de nuevos planes, configuración de preferencias (`profiles.preferences`) con detección opcional de ciudad y botón **"Sorpréndenos (IA)"** conectado a Gemini 2.5 Flash.
- **Identidad local única (`src/modules/device-picker/`):** Selección inicial de dispositivo (**Usuario A** o **Usuario B**) persistida en `@capacitor/preferences`.

---

## Stack tecnológico

Versiones declaradas en `package.json`:

- **Frontend:** Vanilla JavaScript (ES Modules), HTML semántico, CSS nativo con Design Tokens (`src/styles/tokens.css`).
- **Bundler:** `vite` `^8.4.0` (Rolldown + Oxc nativo, minificación JS/CSS y `dropConsole` en build de producción).
- **Capa nativa:**
  - `@capacitor/core` `^8.6.3`
  - `@capacitor/cli` `^8.6.3`
  - `@capacitor/android` `^8.6.3`
  - `@capacitor/ios` `^8.6.3`
  - `@capacitor/camera` `^8.2.7`
  - `@capacitor/haptics` `^8.0.2`
  - `@capacitor/preferences` `^8.0.1`
  - `@capacitor/push-notifications` `^8.1.3`
- **Backend y Tiempo Real:** `@supabase/supabase-js` `^2.120.0` (PostgreSQL con RLS, Realtime, Storage `walkie-media`, `pg_cron` y Edge Functions en Deno).
- **App ID (`capacitor.config.json`):** `com.benjasnow5.minminapp` (`MinMinApp`, `webDir: "dist"`).

---

## Estructura de carpetas

```text
min-min-app/
├── docs/
│   ├── ARCHITECTURE.md          # Arquitectura técnica, flujos, optimización y Edge Functions
│   └── PRODUCT_SPEC.md          # Reglas de negocio reales por módulo y roadmap
├── public/
│   └── favicon.svg              # Ícono web
├── src/
│   ├── main.js                  # Arranque Local-First, lazy loading de modales y carga DEV-only
│   ├── core/
│   │   ├── icons.js             # Íconos SVG minimalistas (cero librerías de íconos)
│   │   ├── store.js             # Estado reactivo, UI optimista, @capacitor/preferences y sync Realtime
│   │   └── supabase.js          # Cliente Supabase, CRUD, Storage y 5 canales Realtime dedicados
│   ├── native/
│   │   ├── camera.js            # @capacitor/camera, compresión < 250 KB, MediaRecorder (20s) y Galería
│   │   ├── haptics.js           # @capacitor/haptics por nivel con fallback navigator.vibrate
│   │   └── push.js              # @capacitor/push-notifications con guardia nativa y caché de token
│   ├── modules/
│   │   ├── home/                # Vista principal bento + banners condicionales
│   │   ├── status-sheet/        # Bottom Sheet de 6 estados (cargado en bundle inicial)
│   │   ├── device-picker/       # Selector único Usuario A / B (cargado en bundle inicial)
│   │   ├── heatmap-modal/       # Calendario mensual real (lazy)
│   │   ├── board-editor/        # Editor de dibujo WebP/JPEG y notas (lazy)
│   │   ├── walkie-talkie/       # Reproductor, cámara 20s y alerta invasiva (lazy)
│   │   ├── plan-roulette/       # Ruleta, preferencias/ciudad y Sorpréndenos IA (lazy)
│   │   ├── dev-panel/           # Controles QA en vivo (solo import.meta.env.DEV)
│   │   └── widgets-preview/     # Referencia visual de Widgets 2×2 y 4×2 (solo import.meta.env.DEV)
│   └── styles/
│       ├── tokens.css           # Variables CSS obligatorias (colores, tipografía, espacios, radios)
│       └── base.css             # Reset móvil 390×844 px, Safe Areas y primitivas de overlays
├── supabase/
│   └── functions/
│       ├── send-push/index.ts   # Push FCM HTTP v1 respetando profiles.silent_mode
│       └── surprise-plan/index.ts # 3 planes IA con Gemini 2.5 Flash + Google Search
├── android/                     # Proyecto nativo Capacitor Android (FCM + permisos configurados)
├── ios/                         # Proyecto nativo Capacitor iOS (base + Info.plist listo)
├── .env.example                 # Plantilla de variables de entorno
├── capacitor.config.json        # Configuración de Capacitor
└── vite.config.js               # Configuración de Vite 8 (Oxc minify + dropConsole en build)
```

---

## Desarrollo local

### 1. Variables de entorno
Copia `.env.example` a `.env` y completa los valores de tu proyecto de Supabase (no subas `.env` al repositorio):

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_COUPLE_ID=
VITE_USER_A_ID=
VITE_USER_B_ID=
```

### 2. Instalar dependencias y levantar servidor web
```bash
npm install
npm run dev
```

### 3. Probar ambos usuarios en el mismo navegador
Para probar la sincronización en tiempo real entre los dos dispositivos desde dos pestañas sin colisión de `localStorage`, usa el parámetro `?role=` en la URL (tiene prioridad sobre `@capacitor/preferences`):

- **Pestaña 1 (Usuario A):** `http://localhost:5173/?role=A`
- **Pestaña 2 (Usuario B):** `http://localhost:5173/?role=B`

En desarrollo (`npm run dev`), el footer incluye un botón **Dev Panel** y el bloque de referencia de **Widgets Nativos (2×2 y 4×2)**; ambos se excluyen automáticamente del build de producción.

### 4. Compilar y sincronizar con Android
```bash
npm run build && npx cap sync android
```
Para abrir en Android Studio:
```bash
npx cap open android
```
> **Nota FCM Android:** El archivo `android/app/google-services.json` debe existir localmente (está ignorado en `.gitignore`).

---

## Despliegue de Edge Functions (Supabase)

### Secretos requeridos en Supabase
Configura estos secretos en tu proyecto de Supabase antes de desplegar (`supabase secrets set ...` o desde **Project Settings → Edge Functions → Secrets**):

- `FIREBASE_SERVICE_ACCOUNT`: JSON completo de la cuenta de servicio de Firebase (usado por `send-push` para autenticar FCM HTTP v1).
- `GEMINI_API_KEY`: API key de Google AI Studio / Gemini (usada por `surprise-plan` con `gemini-2.5-flash`).

> `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` los inyecta automáticamente el runtime de Supabase Edge Functions.

### Comandos de despliegue
```bash
supabase functions deploy send-push --no-verify-jwt
supabase functions deploy surprise-plan --no-verify-jwt
```
