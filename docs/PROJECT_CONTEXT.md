# Project Context — Min-Min App

## 1. Visión del producto

**Min-Min App** es una aplicación móvil híbrida privada diseñada exclusivamente para **dos personas** (pareja a distancia). Su propósito es crear cercanía emocional cotidiana mediante microinteracciones ligeras, estados emocionales en vivo, contenido visual efímero o conservable, notificaciones respetuosas y planes compartidos.

No busca convertirse en una app de mensajería tradicional, red social ni producto comercial masivo.

---

## 2. Usuarios y alcance

- **Usuarios objetivo:** Exactamente 2 personas vinculadas como pareja (`Usuario A` y `Usuario B`), operando sobre sus dispositivos móviles (Android prioritario en `v1.0-mvp`, iOS en fase posterior).
- **Dentro del alcance:**
  - Microinteracciones diarias de presencia (*Termómetro "Te extraño"* + Heatmap mensual).
  - Contexto emocional en tiempo real (6 estados con Modo Silencioso automático).
  - Expresión visual rápida (*Walkie-Talkie* foto/video corto y *Pizarrón compartido* dibujo/nota).
  - Coordinación ligera (*Ruleta de planes* propia + sugerencias IA adaptadas a gustos y ciudad).
  - Notificaciones Push respetuosas de la concentración/disponibilidad del otro.
  - Futuros widgets nativos y evolución emocional (cápsula de recuerdos, cuenta regresiva, presencia compartida).
- **Fuera del alcance:**
  - Chat de texto convencional.
  - Rastreo GPS en tiempo real (la ubicación es estrictamente opcional, puntual y bajo demanda para la ciudad en la Ruleta).
  - Gamificación punitiva (rankings, rachas obligatorias, penalizaciones).
  - Migración a frameworks pesados (React, Flutter, React Native).

> Para el detalle funcional y reglas de negocio de cada módulo, consultar [docs/PRODUCT_SPEC.md](PRODUCT_SPEC.md).

---

## 3. Principios de experiencia (UX/UI)

1. **Presencia con cero fricción:** Abrir la app debe mostrar el pulso actual de inmediato (arranque Local-First) y permitir interactuar en 1 toque.
2. **Respeto emocional:** Cuando alguien está ocupado o concentrado, la app acumula toques en silencio sin interrumpir.
3. **Sin presión ni ruido:** Cero métricas punitivas; notificaciones agrupadas y tono visual sereno.
4. **Identidad visual consistente:** Dark Mode minimalista de alto contraste, bento modular y consumo estricto de Design Tokens (`docs/DESIGN_SYSTEM.md`).
5. **Estados completos:** Toda pantalla o acción remota debe contemplar estados offline, vacíos, de carga y de error con feedback háptico y visual discreto.
6. **Privacidad primero:** Los recuerdos, fotos, videos y preferencias pertenecen únicamente a la pareja; el endurecimiento de autenticación y privacidad es la prioridad inmediata (Fase 1).

---

## 4. Entorno de trabajo y continuidad entre computadoras

- **Desarrollo asistido por IA:** Google Antigravity en entorno local.
- **Fuente única de verdad:** Repositorio GitHub (`https://github.com/benjasnow5/Min-Min-App`).
- **Apoyo estratégico:** Auditoría, arquitectura y planificación documentadas directamente dentro del repositorio (`docs/` y `AGENTS.md`) para no depender del historial interno de una sola máquina o sesión.

### Flujo estándar de sesión
1. **Inicio:** `git status -sb` → `git pull --ff-only` → leer `AGENTS.md` y `docs/HANDOFF.md` → `npm ci` (solo si cambió `package-lock.json`).
2. **Desarrollo:** Trabajar en rama `feature/`, `fix/` o `refactor/` cuando el cambio sea significativo; mantener `main` estable.
3. **Cierre:** Ejecutar `npm run build` y validaciones → actualizar `docs/HANDOFF.md` → revisar `git diff` y `git status` → versionar y sincronizar con GitHub solo con autorización explícita.

## 5. Continuidad vigente

Fase 0 documental consolidada en `32415be`; segunda computadora pendiente de validación. Fase 1A es el siguiente trabajo, sin cambios productivos. AGENTS define el protocolo, ROADMAP las dependencias, DEVELOPMENT_STATUS los estados y HANDOFF la evidencia de cada sesión. Verificar HEAD real antes de trabajar; preservar identidad visual y datos existentes.
