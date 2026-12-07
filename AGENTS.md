# AGENTS.md — Instrucciones para Agentes de Desarrollo (Min-Min App)

Este archivo define las reglas obligatorias para cualquier agente de IA (Google Antigravity u otro) que trabaje sobre **Min-Min App** en cualquier computadora o sesión.

---

## 1. Propósito del proyecto

Min-Min App es una aplicación móvil híbrida privada para **dos personas** (pareja a distancia), enfocada en presencia diaria con cero fricción, microinteracciones sensoriales, estados emocionales y planes compartidos. No es una app de mensajería tradicional ni un producto masivo.

Antes de modificar cualquier archivo, lee en este orden:
1. `AGENTS.md` (este archivo)
2. `docs/HANDOFF.md` (estado exacto de la última sesión)
3. `docs/PROJECT_CONTEXT.md` y `docs/ROADMAP.md`
4. `docs/TECHNICAL_AUDIT.md` (si trabajas en seguridad, sincronización o estabilidad)
5. `docs/ARCHITECTURE.md` y `docs/DESIGN_SYSTEM.md`

---

## 2. Stack tecnológico y restricciones de arquitectura

- **Frontend:** Vanilla JavaScript (ES Modules), HTML semántico, CSS nativo con Design Tokens (`src/styles/tokens.css`).
- **Bundler:** Vite `^8.4.0` (Rolldown + Oxc).
- **Capa nativa:** Capacitor `^8.6.3` (Android e iOS).
- **Backend:** Supabase (`@supabase/supabase-js ^2.120.0`, PostgreSQL + RLS, Realtime, Storage, Edge Functions Deno) + Firebase FCM HTTP v1 + Gemini API.

### Restricciones estrictas
- **No migrar a otro framework** (no instalar React, Vue, Tailwind ni librerías de UI de terceros) sin autorización explícita.
- **No introducir dependencias innecesarias** en `package.json`.
- **No reconstruir el proyecto desde cero.** Evolucionar de forma incremental, pequeña y verificable.
- **Preservar compatibilidad con Capacitor** (Android e iOS) en toda lógica de almacenamiento, cámara, háptica y notificaciones.
- **Respetar los Design Tokens:** Prohibido usar valores hexadecimales o espaciados arbitrarios en componentes CSS fuera de `src/styles/tokens.css`. Ver `docs/DESIGN_SYSTEM.md`.

---

## 3. Reglas de seguridad y privacidad

- **Nunca exponer secretos** (`.env`, `FIREBASE_SERVICE_ACCOUNT`, `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, keystores o archivos de credenciales) en el código cliente, logs, documentación ni commits de GitHub.
- Todas las variables con prefijo `VITE_` en Vite deben tratarse como **públicas**, ya que se empaquetan en el bundle cliente.
- **No modificar producción** (políticas RLS desplegadas, buckets de Storage, Edge Functions en la nube o configuración de Firebase) sin autorización explícita y evaluación de impacto.
- Priorizar la resolución de hallazgos `P0` (`SEC-01`, `SEC-02`, `SEC-03`) y `P1` (`SEC-04`, `BUG-01` a `BUG-04`) antes de agregar funcionalidades nuevas.

---

## 4. Convenciones de código y flujo Git

- **Ramas:** `main` contiene la versión estable. Trabajar cambios importantes en ramas `feature/<nombre>`, `fix/<nombre>` o `refactor/<nombre>`.
- **No sobrescribir cambios locales pendientes.** Siempre ejecutar `git status -sb` al iniciar.
- **No hacer `git commit`, `git push`, `git reset --hard` ni eliminar archivos sin autorización explícita.**
- Mantener cambios pequeños, reversibles y atómicos.
- Distinguir siempre entre **hallazgos confirmados en código**, **pruebas ejecutadas** y **riesgos/validaciones pendientes**. Nunca inventar resultados de pruebas ni marcar un bug como resuelto sin evidencia.

---

## 5. Comandos de validación obligatorios

Antes de cerrar cualquier intervención técnica:

```bash
# 1. Verificar compilación de producción
npm run build

# 2. Verificar que no existan colores hexadecimales fuera de tokens.css (PowerShell)
Get-ChildItem src -Recurse -Filter *.css | Where-Object { $_.Name -ne 'tokens.css' } | Select-String -Pattern '#[0-9a-fA-F]{3,8}'

# 3. Revisar estado limpio de Git y ausencia de secretos en staging
git status -sb
```

Si modificaste código que impacta la app nativa y el usuario solicita sincronizar:
```bash
npx cap sync android
```

---

## 6. Criterios de aceptación y actualización documental

Una tarea se considera terminada solo cuando:
1. `npm run build` compila sin errores.
2. No rompe funcionalidad existente ni la consistencia visual (`tokens.css`).
3. Se contemplan estados de carga, vacío, error y reconexión cuando aplique.
4. No introduce regresiones de seguridad ni expone credenciales.
5. Se actualiza `docs/HANDOFF.md` (y `docs/DEVELOPMENT_STATUS.md`, `docs/ROADMAP.md` o `CHANGELOG.md` si corresponde) con resultados reales y próximos pasos claros para continuar desde otra computadora.
