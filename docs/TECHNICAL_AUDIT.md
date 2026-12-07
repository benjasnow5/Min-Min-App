# Technical Audit — Min-Min App

Registro estructurado de hallazgos de seguridad, errores funcionales, higiene de credenciales y deuda técnica. Cada hallazgo distingue explícitamente entre **confirmado en código local** y **riesgo pendiente de validación en entorno/servidor**.

**Fecha de consolidación:** 2026-12-03  
**Rama inspeccionada:** `main` (`43e66cc`)  
**Alcance:** Revisión estática del repositorio local y verificación de compilación. No se realizaron pruebas de penetración, cambios en producción ni pruebas en dispositivos físicos durante esta Fase 0.

---

## 1. Hallazgos de Seguridad y Privacidad (`SEC-XX`)

### SEC-01 — Identidad del usuario sin autenticación real
- **Prioridad:** `P0 — Crítica`
- **Estado:** **Confirmado en código**
- **Archivos:** `src/core/supabase.js`, `src/core/store.js`, `src/modules/device-picker/device-picker.js`
- **Evidencia:** La identidad se resuelve eligiendo `Usuario A` o `Usuario B` en `@capacitor/preferences` (`minmin_device_role`) o mediante `?role=A|B` en `getUrlRoleOverride()` sin restricción a `import.meta.env.DEV`, usando UUIDs expuestos en `VITE_USER_A_ID` y `VITE_USER_B_ID`.
- **Riesgos:** Suplantación de identidad, acceso no autorizado a información privada y controles ejecutados solo en cliente.
- **Solución propuesta (Fase 1):** Implementar Supabase Auth con sesiones persistentes, flujo inicial de vinculación por invitación, políticas RLS basadas en `auth.uid()` y pertenencia a la pareja, y restringir `?role=` estrictamente a `import.meta.env.DEV`.

### SEC-02 — Edge Functions sin autorización suficiente
- **Prioridad:** `P0 — Crítica`
- **Estado:** **Confirmado en código** (impacto en producción pendiente de validar en panel de Supabase)
- **Archivos:** `supabase/functions/send-push/index.ts`, `supabase/functions/surprise-plan/index.ts`
- **Evidencia:** Ambas funciones usan `SUPABASE_SERVICE_ROLE_KEY`, no validan JWT ni pertenencia del solicitante a `couple_id`, carecen de rate-limiting y se documentan con `--no-verify-jwt`.
- **Riesgos:** Envío no autorizado de Push, consumo indebido de cuotas de Gemini, procesamiento no autorizado de datos privados y abuso del backend.
- **Solución propuesta (Fase 1):** Habilitar verificación JWT, validar `auth.uid()` y pertenencia al `couple_id`, validar payloads estrictamente, agregar rate-limiting y minimizar el uso de credenciales privilegiadas.

### SEC-03 — Archivos multimedia accesibles mediante URLs públicas
- **Prioridad:** `P0 — Crítica`
- **Estado:** **Confirmado en código** (configuración exacta del bucket pendiente de validar en Supabase)
- **Archivo:** `src/core/supabase.js` (`uploadWalkieMedia`)
- **Evidencia:** El módulo Walkie-Talkie usa `supabase.storage.from('walkie-media').getPublicUrl(path)` sobre un bucket documentado como público.
- **Riesgos:** Cualquier persona que obtenga la URL podría ver fotos o videos privados de la pareja.
- **Solución propuesta (Fase 1):** Convertir `walkie-media` en bucket privado, usar `createSignedUrl()` de corta duración, restringir políticas RLS de `storage.objects` a usuarios autenticados de la pareja y verificar eliminación física de archivos expirados.

### SEC-04 — Datos personales enviados a Gemini
- **Prioridad:** `P1 — Alta`
- **Estado:** **Confirmado en código**
- **Archivo:** `supabase/functions/surprise-plan/index.ts`
- **Evidencia:** `formatProfileForPrompt()` envía `display_name`, `status`, `city`, `interests`, `favorite_food`, `budget` y `avoid` de ambos usuarios al API de Gemini.
- **Solución propuesta (Fase 1):** Anonimizar nombres (ej. `Persona A` / `Persona B`), minimizar el payload enviado, ofrecer opción para desactivar personalización IA y revisar términos de retención/procesamiento del proveedor.

---

## 2. Higiene de Credenciales, `.gitignore` y `.env.example`

| Archivo / Hallazgo | Estado | Riesgo y acción recomendada |
|---|---|---|
| `ios/App/App/GoogleService-Info.plist` | **Confirmado rastreado en Git** (`git ls-files`) | Aunque `.gitignore` excluye `android/app/google-services.json`, `ios/App/App/GoogleService-Info.plist` está versionado en el repositorio. **Acción recomendada (Fase 1):** revisar si contiene configuración real de Firebase, añadirlo a `.gitignore` y retirarlo del índice con `git rm --cached` previa autorización. |
| `.gitignore` — claves de firma y variantes `.env` | **Confirmado en `.gitignore`** | Ignora `.env`, `.env.local`, `android/app/google-services.json`, `android/.idea/`, `supabase/.temp/`. **Faltantes recomendados:** `.env.*.local`, `ios/App/App/GoogleService-Info.plist`, `*.keystore`, `*.jks`, `*.p8`, `*.p12`, `*.mobileprovision`. |
| `.env.example` | **Confirmado limpio** | Solo declara las 5 llaves vacías (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_COUPLE_ID`, `VITE_USER_A_ID`, `VITE_USER_B_ID`), sin secretos reales. **Riesgo asociado (`SEC-01`):** `VITE_COUPLE_ID`, `VITE_USER_A_ID` y `VITE_USER_B_ID` terminan en el bundle cliente público; al migrar a Supabase Auth deben resolverse desde la sesión autenticada en servidor. |

---

## 3. Errores Funcionales y Riesgos Técnicos (`BUG-XX`)

### BUG-01 — Pérdida de interacciones en «Te extraño»
- **Prioridad:** `P1 — Alta` | **Estado:** **Confirmado en código**
- **Archivo:** `src/core/store.js` (`flushMissYouSync()`)
- **Evidencia:** Las escrituras consecutivas se serializan en memoria, pero no se maneja el `error` devuelto por `upsertMissYouDaily()` ni existe cola persistente con reintentos ante fallos de red.
- **Solución propuesta (Fase 2):** Cola persistente offline en `@capacitor/preferences`, confirmación desde servidor, reintentos con backoff, idempotencia e indicador discreto de sincronización.

### BUG-02 — Condiciones de carrera en el contador diario
- **Prioridad:** `P1 — Alta` | **Estado:** **Confirmado en código**
- **Archivo:** `src/core/supabase.js` (`upsertMissYouDaily()`)
- **Evidencia:** Hace `update` o `insert` por separado y no valida si `existingRow.dayDate` corresponde todavía al día lógico actual tras el cruce de las `04:00 AM`, ni usa incremento atómico en SQL.
- **Solución propuesta (Fase 2):** Función RPC atómica en PostgreSQL con restricción única `(couple_id, sender_id, day_date)` y centralización de fechas/zonas horarias.

### BUG-03 — Interacciones perdidas durante el arranque o reconexión
- **Prioridad:** `P1 — Alta` | **Estado:** **Confirmado en código**
- **Archivo:** `src/core/store.js` (`connectSupabaseSync()`)
- **Evidencia:** Primero consulta el estado inicial y después suscribe los canales Realtime, dejando una ventana sin cobertura; tampoco resincroniza al volver de segundo plano (`appStateChange`) o recuperar conexión (`online`).
- **Solución propuesta (Fase 2):** Resincronizar al confirmar `SUBSCRIBED`, al volver del background y al recuperar conectividad.

### BUG-04 — Gemini no realiza las búsquedas que promete y discrepancia de modelo
- **Prioridad:** `P1 — Alta` | **Estado:** **Confirmado en código**
- **Archivo:** `supabase/functions/surprise-plan/index.ts` (líneas 143 y 152)
- **Evidencia:** El prompt exige buscar lugares reales con Google Search, pero `//tools: [{ google_search: {} }],` está comentado. Además, el código apunta a `gemini-3.5-flash-lite` mientras la documentación previa citaba `gemini-2.5-flash`.
- **Solución propuesta (Fase 2):** Parametrizar el modelo por variable de entorno, habilitar grounding compatible con el modelo elegido y manejar errores/cuotas del proveedor.

### BUG-05 — Respuestas de IA insuficientemente validadas
- **Prioridad:** `P2 — Media` | **Estado:** **Confirmado en código**
- **Archivo:** `supabase/functions/surprise-plan/index.ts`
- **Evidencia:** Extrae JSON con regex (`/\{[\s\S]*\}/`) sin JSON Schema ni garantía de recibir 3 propuestas válidas y completas.
- **Solución propuesta (Fase 2):** Validación estricta de esquema, verificación de campos obligatorios y estado de error/reintento en cliente.

### BUG-06 — Renderizado excesivo de la interfaz y posible bucle en carga fallida
- **Prioridad:** `P2 — Media` | **Estado:** **Confirmado en código**
- **Archivo:** `src/main.js` (`renderAll()`, `ensureModal()`)
- **Evidencia:** Cada emisión del store reconstruye `homeRoot.innerHTML` y `overlaysRoot.innerHTML` completos. Además, si falla un `import()` dinámico en `ensureModal()`, `finally` vuelve a llamar a `renderAll()` sin registrar estado de error, lo que puede reintentar repetidamente.
- **Solución propuesta (Fase 2):** Actualizaciones selectivas por región/componente, estabilidad de nodos multimedia y estados explícitos `loading / ready / error` para cargas diferidas.

### BUG-07 — Posibles archivos multimedia huérfanos
- **Prioridad:** `P2 — Media` | **Estado:** **Confirmado en código** (comportamiento real de `pg_cron` sobre Storage **pendiente de validación en servidor**)
- **Archivos:** `src/core/supabase.js` (`uploadWalkieMedia`, `insertWalkieClip`), `src/core/store.js` (`sendWalkieClip`)
- **Evidencia:** La subida a Storage y el `INSERT` en `walkie_clips` son independientes; si falla el `INSERT`, el archivo queda huérfano en el bucket. Tampoco está verificado en esta auditoría si el cron de 14 días elimina físicamente el objeto en Storage o solo la fila SQL.
- **Solución propuesta (Fase 2):** Borrado compensatorio si falla el `INSERT` y verificación/tarea de limpieza física de archivos expirados y huérfanos.

---

## 4. Deuda técnica y evaluación de madurez

- **Concentración de responsabilidades:** `src/core/store.js` tiene `1,713` líneas y `src/core/supabase.js` tiene `813` líneas (ver plan de modularización gradual en `docs/ARCHITECTURE.md` y Fase 3 de `docs/ROADMAP.md`).
- **Automatización ausente:** `package.json` solo define `dev`, `build` y `preview`; no existen aún pruebas automatizadas (Vitest/Playwright), linter (ESLint/Prettier), migraciones SQL versionadas ni CI en GitHub Actions.

### Evaluación cualitativa inicial *(no basada en benchmarks automatizados)*
| Categoría | Valoración |
|---|---:|
| Concepto de producto | 9.0 / 10 |
| Elección tecnológica | 8.5 / 10 |
| Potencial de UX/UI | 8.5 / 10 |
| Arquitectura de código | 7.0 / 10 |
| Optimización técnica | 7.0 / 10 |
| Mantenibilidad | 5.5 / 10 |
| Sincronización y resiliencia | 5.0 / 10 |
| Seguridad y privacidad | 3.0 / 10 |
| Pruebas automatizadas | 2.0 / 10 |
| **General estimada** | **6.2 / 10 (MVP avanzado pendiente de estabilización)** |
