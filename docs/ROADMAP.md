# Roadmap de Implementación — Min-Min App

Plan priorizado de evolución desde `v1.0-mvp` hacia una aplicación privada segura, estable y mantenible. **Regla de prioridad:** resolver primero seguridad (`P0`) y estabilidad (`P1`) antes de agregar nuevas funcionalidades.

---

## Fase 0 — Continuidad de desarrollo *(Base documental consolidada; 3/4 objetivos)*
- [x] Estandarizar documentación en el repositorio (`AGENTS.md`, `README.md`, `CHANGELOG.md`, `docs/`).
- [x] Registrar auditoría técnica (`SEC-01`–`SEC-04`, `BUG-01`–`BUG-07`) y métricas base.
- [x] Documentar versiones del entorno local, compilación y configuración nativa.
- [ ] Validar clonado y continuidad de sesión desde una segunda computadora vía GitHub.

---

## Fase 1 — Seguridad, Autenticación y Privacidad *(Próxima fase prioritaria)*

### 1A — Preparación (siguiente tarea, PENDING)
- [ ] Reconciliar HEAD, inventario de esquema, RLS, Storage, Auth, funciones y cron mediante acceso autorizado de solo lectura.
- [ ] Versionar esquema base y migraciones desde esta fase; preparar entorno aislado con datos ficticios, respaldo y plan de reversión.
- [ ] Diseñar correspondencia entre perfiles existentes e identidades Auth; definir pruebas positivas/negativas y criterios de corte. Si falta acceso, registrar BLOCKED.

### 1B — Identidad; 1C — Autorización; 1D — Privacidad
Ejecutar en entregas pequeñas con pruebas por intervención. No publicar un estado intermedio inseguro; coordinar corte de clientes/backend y preservar datos.
- [ ] **SEC-01:** Implementar Supabase Auth con sesiones persistentes y vinculación inicial por invitación (sin pedir login en cada apertura).
- [ ] **SEC-01:** Reescribir políticas RLS en las 5 tablas basadas en `auth.uid()` y pertenencia a la pareja; restringir `?role=A|B` estrictamente a `import.meta.env.DEV`.
- [ ] **SEC-02:** Habilitar verificación JWT y validación de pertenencia a `couple_id` en `send-push` y `surprise-plan` + rate-limiting y validación estricta de payloads.
- [ ] **SEC-03:** Convertir bucket `walkie-media` en **privado**, migrar lectura a URLs firmadas de corta duración (`createSignedUrl`) y endurecer políticas RLS en `storage.objects`.
- [ ] **SEC-04:** Anonimizar nombres y minimizar datos personales enviados a Gemini en `surprise-plan` + permitir desactivar personalización IA.
- [ ] **Higiene de secretos:** Revisar `ios/App/App/GoogleService-Info.plist` rastreado en Git y ampliar `.gitignore` (`.env.*.local`, `*.keystore`, `*.jks`, `*.p8`, `*.p12`).

---

- [ ] **SEC-05/06/07:** sanitizar HTML y dibujos, informar geolocalización externa y minimizar consultas de perfiles.
- [ ] **Puerta de cierre:** pruebas de sesión persistente, acceso anónimo/ajeno denegado, Edge Functions autorizadas, archivos privados y datos históricos preservados. Despliegue productivo solo con autorización.

## Fase 2 — Estabilización y Resiliencia
- [ ] **BUG-01:** Implementar cola persistente de operaciones offline con reintentos e indicador discreto de sincronización.
- [ ] **BUG-02:** Migrar incremento diario de `miss_you_daily` a operación atómica (RPC en PostgreSQL) con restricción única y manejo consistente de fecha/zona horaria.
- [ ] **BUG-03:** Resincronizar estado tras confirmar `SUBSCRIBED`, al volver de segundo plano (`appStateChange`) y al recuperar conectividad (`online`).
- [ ] **BUG-04:** Corregir integración con Gemini (modelo parametrizado por variable de entorno y grounding/búsqueda habilitado o documentado con precisión).
- [ ] **BUG-05:** Validar respuestas estructuradas de IA con esquema estricto y manejo de respuestas incompletas/errores.
- [ ] **BUG-06:** Optimizar `renderAll()` para actualizaciones selectivas del DOM y evitar bucles en errores de `import()` dinámico.
- [ ] **BUG-07:** Agregar borrado compensatorio si falla `insertWalkieClip` tras subir a Storage y verificar eliminación física de clips vencidos (`pg_cron`).

---

- [ ] **BUG-08/09:** estado por canal Realtime y recuperación de escrituras optimistas.
- [ ] **BUG-10/11/12:** límites reales multimedia, compresión garantizada y registro push confirmado; validar Android físico.
- [ ] Antes de BUG-02: decidir con propietario semántica del contador y zona horaria de las 04:00; pruebas de concurrencia, idempotencia y cambio de día/mes.
- [ ] **Puerta de cierre:** pruebas de offline, reconexión, multimedia, notificaciones y fallos de IA; no pérdida de operaciones ni falsas confirmaciones.

## Fase 3 — Calidad Técnica y Mantenibilidad
- [ ] Dividir progresivamente `src/core/store.js` (`1,713` líneas) y `src/core/supabase.js` (`813` líneas) por dominio (`profile`, `mood`, `miss-you`, `board`, `walkie-talkie`, `roulette`, `sync`).
- [ ] Ampliar mantenimiento y pruebas de migraciones SQL iniciadas en Fase 1A.
- [ ] Incorporar ESLint + Prettier y análisis estático en `package.json`.
- [ ] Ampliar pruebas unitarias/integración (Vitest) y E2E (Playwright), iniciadas junto con seguridad y sincronización.
- [ ] Configurar CI en `.github/workflows/ci.yml`.
- [ ] Evaluar adopción gradual de TypeScript en módulos core.

---

## Fase 4 — Evolución del Producto y Plataformas
- [ ] Pruebas completas en dispositivos Android físicos (cámara, micrófono, geolocalización, Push en background/cerrada).
- [ ] Compilación y distribución iOS (APNs en `send-push`, TestFlight / Codemagic).
- [ ] **Widgets nativos reales** (Android AppWidget / Kotlin e iOS WidgetKit / Swift) consumiendo `partner_widget_snapshot`.
- [ ] **Cápsula de recuerdos** (galería cronológica de fotos, videos, dibujos y notas guardadas).
- [ ] **Cuenta regresiva para volver a verse** (tarjeta dinámica en Home).
- [ ] **Presencia compartida** (interacción voluntaria simultánea con feedback visual y háptico).
- [ ] **Rituales compartidos** (buenos días / buenas noches sin texto) y **Ruleta colaborativa** (aceptación mutua persistida).

## Reglas de ejecución

- Fase 0 pendiente de continuidad desde otro equipo; puede avanzar en paralelo a 1A sin tocar producción.
- Cada fase conserva estados y evidencias en DEVELOPMENT_STATUS/HANDOFF. Las casillas no se marcan por crear documentación o escribir código sin pruebas.
- ADR cuando haya una decisión relevante: autenticación/vinculación, almacenamiento privado, cola offline, semántica del contador y fecha lógica. No aprobar decisiones por inferencia.
- No iniciar nuevas funcionalidades de Fase 4 hasta superar las puertas de seguridad y estabilidad. Orden sugerido (no compromiso): cuenta regresiva, rituales, presencia, recuerdos, ruleta colaborativa, widgets.
