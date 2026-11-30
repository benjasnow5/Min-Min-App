---

## 2. `docs/PRODUCT_SPEC.md`

```markdown
# PRODUCT_SPEC.md — Especificación Funcional del MVP Personal

## 1. Visión y Alcance
Aplicación móvil híbrida privada diseñada inicialmente para una pareja a distancia (2 usuarios), enfocada en **presencia diaria con cero fricción**, micro-interacciones sensoriales y coordinación ligera. Sin chat integrado ni rastreo GPS en tiempo real.

---

## 2. Módulos del MVP

### Módulo 1: Termómetro Diario de "Te extraño"
* **Mecánica:** Botón principal de acción rápida que suma `+1` al contador diario de "Te extraño" enviados a la pareja.
* **Reinicio diario:** El contador se reinicia automáticamente a las `04:00 AM` (hora local) y guarda el total del día anterior en el historial (*heatmap*).
* **Niveles visuales y hápticos:**
  * **Nivel 1 (1–3 toques):** *Pensando en ti* — Vibración ligera (`ImpactStyle.Light`).
  * **Nivel 2 (4–8 toques):** *Te extraño bastante* — Vibración media (`ImpactStyle.Medium`) + cambio de color/intensidad en tarjeta.
  * **Nivel 3 (9–15 toques):** *Urgencia de abrazo* — Doble pulso háptico (`ImpactStyle.Heavy`).
  * **Nivel 4 (16+ toques):** *Nivel crítico* — Patrón especial de vibración + micro-animación destacada al abrir la app.
* **Anti-spam:** Agrupar notificaciones consecutivas en ventanas cortas (ej. *"Te mandó 4 abrazos"*).

---

### Módulo 2: Selector de Estado Inteligente (6 Estados)
Cada usuario selecciona su estado actual con un toque. El estado de la pareja determina cómo se entregan las notificaciones:

| ID de Estado | Etiqueta | Comportamiento de Notificaciones |
|---|---|---|
| `alegre` | Alegre | Entrega normal (sonido + vibración). |
| `triste` | Triste | Destaca aviso visual sutil a la pareja y sugiere acciones rápidas de apoyo. |
| `necesito_carino` | Necesito cariño | Prioridad alta visual en el *Home* de la pareja + acceso directo a mandar abrazo o walkie-talkie. |
| `ocupado` | Ocupado | **Modo Silencioso Automático:** Acumula los "Te extraño" sin sonar/vibrar; entrega un resumen al cambiar a un estado disponible. |
| `concentrado` | Concentrado | **Modo Silencioso Automático:** Mismo comportamiento de acumulación silenciosa que `ocupado`. |
| `mal_humor` | De mal humor | Avisa contexto emocional antes de interactuar y prioriza planes relajados en la ruleta. |

---

### Módulo 3: Walkie-Talkie Visual (Foto / Video Diario)
* **Formato:** Captura rápida de foto o video corto (máximo 20 segundos).
* **Consumo asíncrono:** Muestra la última cápsula enviada por la pareja con indicador de "No visto / Visto" y reacción rápida de un toque.
* **Ciclo de vida:** Los archivos se marcan para auto-eliminación a los 14 días en Supabase Storage, salvo que alguno active el botón **"Guardar recuerdo"** (`is_favorite = true`).

---

### Módulo 4: Pizarrón Compartido (Dibujo + Notas)
* **Dos modos en el mismo módulo:**
  * **Lienzo (`<canvas>`):** Dibujo a dedo con 3–4 colores del tema, 2 grosores de trazo, botón de deshacer y limpiar.
  * **Nota rápida:** Texto corto tipo *post-it* (máximo 180 caracteres).
* **Sincronización:** Al guardar, reemplaza el contenido activo en el *Home* de la pareja y actualiza `last_board_type` en el snapshot local.

---

### Módulo 5: Ruleta de Planes con Sugerencias Inteligentes
* **Filtros rápidos:**
  * Modalidad: `A distancia` | `Presencial`.
  * Energía / Contexto: Se pre-filtra automáticamente leyendo el estado actual de ambos usuarios (ej. si alguno está `triste` o `mal_humor`, sugiere planes tranquilos).
* **Fuentes de planes:**
  1. Lista personalizable guardada en Supabase (planes propios de la pareja con etiquetas).
  2. Botón **"Sorpréndenos"**: Consulta una Edge Function conectada a API de IA para generar 3 ideas nuevas según modalidad, hora del día y estado de ánimo actual.

---

## 3. Hoja de Ruta de Construcción
* **Bloque 0 (Cimientos):** Setup Vite + Capacitor + Supabase + `tokens.css` + caché local.
* **Bloque 1 (Pulso diario):** Módulo 1 (Termómetro) + Módulo 2 (6 Estados + Push con modo silencioso).
* **Bloque 2 (Expresión):** Módulo 3 (Walkie-Talkie) + Módulo 4 (Pizarrón).
* **Bloque 3 (Ruleta y Widgets):** Módulo 5 (Ruleta + IA) + validación del snapshot JSON para fase de Widgets nativos.