# ARCHITECTURE.md — Reglas Técnicas y de Desarrollo

## 1. Stack Tecnológico Obligatorio
* **Core Frontend:** Vite + Vanilla JavaScript (ES Modules) + CSS nativo con variables (`src/styles/tokens.css`).
* **Capa Nativa:** Capacitor (iOS y Android).
* **Backend & Tiempo Real:** Supabase (PostgreSQL, Realtime, Storage y Edge Functions).
* **CI/CD iOS:** Codemagic (builds en la nube hacia TestFlight) + actualizaciones OTA para iteraciones rápidas de UI/lógica.

### Restricciones Estrictas
* **Cero bloat:** No instalar frameworks pesados (React, Tailwind, librerías de UI de terceros) salvo aprobación explícita.
* **Rendimiento:** Priorizar animaciones con `transform` y `opacity` a 60–120 fps. Mantener el *bundle* inicial lo más ligero posible.
* **Tokens de diseño:** Prohibido usar valores hexadecimales o espaciados arbitrarios en componentes. Todos los estilos deben consumir las variables definidas en `src/styles/tokens.css` (exportadas desde Figma).

---

## 2. Plugins Nativos Autorizados (Capacitor)
* `@capacitor/preferences`: Persistencia local (*Local-First*) y puente de datos hacia futuros Widgets nativos.
* `@capacitor/haptics`: Respuesta táctil diferenciada por nivel de interacción.
* `@capacitor/push-notifications`: Notificaciones en tiempo real (FCM / APNs).
* `@capacitor/camera`: Captura rápida de foto y video para el módulo Walkie-Talkie.

---

## 3. Principios de Arquitectura
1. **Local-First (Arranque instantáneo):** Al iniciar la app, renderizar inmediatamente desde `@capacitor/preferences` y sincronizar con Supabase Realtime en segundo plano. Evitar pantallas de carga bloqueantes.
2. **UI Optimista:** Toda acción del usuario (presionar "Te extraño", cambiar estado) debe reflejarse al instante en el DOM y disparar háptica local antes de confirmar la escritura en Supabase.
3. **Compresión en Cliente:**
   * Fotos: Redimensionar en `<canvas>` oculto a máximo `1080px` (WebP/JPEG, peso objetivo < 250 KB) antes de subir a Supabase Storage.
   * Videos: Duración máxima de 20 segundos en resolución estándar (`720p`).
4. **Preparación para Widgets Nativos:** Mantener el resumen de estado de la pareja en un objeto JSON plano (< 2 KB) sincronizado en caché local bajo una llave fija (`partner_widget_snapshot`):
   ```json
   {
     "partner_status": "alegre",
     "miss_you_count": 0,
     "miss_you_level": 0,
     "last_board_type": "note",
     "last_updated": "ISO-8601"
   }