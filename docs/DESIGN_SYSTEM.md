# Design System — Min-Min App

Fuente única de verdad en código: [src/styles/tokens.css](../src/styles/tokens.css) y [src/styles/base.css](../src/styles/base.css).

> **Regla estricta:** Está prohibido escribir valores hexadecimales o espaciados arbitrarios en hojas CSS de módulos. Todos los estilos deben consumir exclusivamente las variables declaradas en `src/styles/tokens.css`.

---

## 1. Dirección visual y viewport

- **Estilo:** Minimalista, moderno, Dark Mode por defecto (`color-scheme: dark`), alto contraste, tarjetas modulares tipo bento con bordes sutiles (`1px solid var(--border-subtle)`) y radios suaves (`16px` a `28px`).
- **Viewport de referencia:** Móvil `390 × 844 px` (`--viewport-width: 390px`, `--viewport-min-height: 844px`). En pantallas `>= 430px` se enmarca centrado sobre `--bg-desktop-stage`.
- **Safe Areas:**
  - Superior: `--safe-top: max(48px, env(safe-area-inset-top))`
  - Inferior: `--safe-bottom: max(34px, env(safe-area-inset-bottom))`
- **Áreas táctiles mínimas:** `--touch-min: 44px` (`44 × 44 px` en botones interactivos, pills y controles principales).

---

## 2. Paleta de colores (Tokens obligatorios)

### Superficies y texto
| Token | Valor | Uso |
|---|---|---|
| `--bg-canvas` | `#111112` | Fondo principal de la app |
| `--bg-surface` | `#1C1C1E` | Tarjetas bento, sheets y modales |
| `--bg-surface-elevated` | `#27272A` | Controles elevados, pills, inputs |
| `--border-subtle` | `#39393A` | Bordes `1px` de tarjetas y separadores |
| `--text-primary` | `#F5F5F7` | Títulos, contadores y contenido principal |
| `--text-secondary` | `#A1A1AA` | Etiquetas, timestamps y descripciones |
| `--accent-primary` | `#E6531E` | Acento principal, CTAs y alertas activas |

### Niveles del termómetro "Te extraño"
| Token | Valor | Nivel | Etiqueta |
|---|---|---|---|
| `--level-1` | `#F59E0B` | Nivel 1 (`1–3`) | Pensando en ti |
| `--level-2` | `#F97316` | Nivel 2 (`4–8`) | Te extraño bastante |
| `--level-3` | `#E6531E` | Nivel 3 (`9–15`) | Urgencia de abrazo |
| `--level-4` | `#FF2E63` | Nivel 4 (`16+`) | Nivel crítico (glow intenso `--glow-level-4`) |

### Estados de ánimo (6 estados)
| Token | Valor | Estado |
|---|---|---|
| `--status-alegre` | `#43F057` | Alegre |
| `--status-triste` | `#60A5FA` | Triste |
| `--status-carino` | `#F472B6` | Necesito cariño |
| `--status-ocupado` | `#FBBF24` | Ocupado (Modo Silencioso) |
| `--status-concentrado` | `#A78BFA` | Concentrado (Modo Silencioso) |
| `--status-malhumor` | `#EF4444` | De mal humor |

Cada nivel y estado cuenta además con su token translúcido (`--level-*-soft`, `--status-*-soft`) para fondos de badges, banners condicionales y resplandor ambiental superior en `.home-shell`.

### Paleta de tinta del Pizarrón
`--ink-light` (`#F5F5F7`), `--ink-accent` (`#E6531E`), `--ink-pink` (`#F472B6`), `--ink-amber` (`#FBBF24`).

---

## 3. Tipografía

- **Display y contadores (`--font-display`):** `Host Grotesk` (cargada desde Google Fonts en `index.html`, con fallback `'Clash Grotesk', -apple-system, BlinkMacSystemFont, sans-serif`). Los contadores numéricos usan `font-variant-numeric: tabular-nums`.
- **Cuerpo y etiquetas (`--font-body`):** `DM Sans` (fallback `-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`).
- **Escala:** `--text-xs` (`12px`), `--text-sm` (`13px`), `--text-base` (`15px`), `--text-md` (`17px`), `--text-lg` (`20px`), `--text-xl` (`24px`), `--text-2xl` (`36px`), `--text-hero` (`52px`).

---

## 4. Espaciado, radios y capas (`z-index`)

- **Escala de espaciado:** `--space-0` (`0px`), `--space-1` (`4px`), `--space-2` (`8px`), `--space-3` (`12px`), `--space-4` (`16px`), `--space-5` (`20px`), `--space-6` (`24px`), `--space-7` (`28px`), `--space-8` (`32px`), `--space-10` (`40px`), `--space-12` (`48px`).
- **Radios:** `--radius-xs` (`8px`), `--radius-sm` (`12px`), `--radius-md` (`16px`), `--radius-lg` (`20px`), `--radius-xl` (`24px`), `--radius-2xl` (`28px`), `--radius-full` (`9999px`).
- **Capas (`z-index`):** `--z-base` (`1`), `--z-sticky` (`20`), `--z-sheet` (`40`), `--z-modal` (`60`), `--z-dev` (`80`), `--z-toast` (`100`).

---

## 5. Primitivas de componentes, iconografía y motion

- **Navegación sin tabbar compleja:** Vista principal única con scroll ligero; las interacciones profundas abren **Bottom Sheets** (`.sheet-panel` con `.sheet-handle`) o **Modales Fullscreen** (`.modal-fullscreen`).
- **Primitivas compartidas (`src/styles/base.css`):** `.overlay-backdrop`, `.sheet-panel`, `.modal-fullscreen`, `.icon-btn`, `.segmented-control`, `.btn-primary`, `.btn-secondary`, `.toast`.
- **Iconografía (`src/core/icons.js`):** SVGs inline minimalistas (`stroke-width: 1.75–2.2`, `currentColor`, `aria-hidden="true"`), sin librerías externas de íconos.
- **Animaciones y microinteracciones:**
  - Priorizar `transform` y `opacity` para 60–120 fps (`--ease-out`, `--ease-spring`, `--ease-wheel`).
  - Duraciones: `--duration-fast` (`140ms`), `--duration-normal` (`240ms`), `--duration-slow` (`380ms`), `--duration-wheel` (`3400ms`).
  - Acompañar interacciones táctiles clave con respuesta háptica (`src/native/haptics.js`).
- **Accesibilidad:** Contraste alto sobre oscuro, `focus-visible` con `outline: 2px solid var(--accent-primary)`, roles ARIA en diálogos (`role="dialog"`, `aria-modal="true"`, `aria-live="polite"`) y textos alternativos / `aria-label` en botones de ícono.
