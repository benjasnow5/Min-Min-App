import { ICONS } from '../../core/icons.js';
import {
  getLevelMeta,
  getStatusMeta,
  incrementMissYou,
  openOverlay,
  showToast,
  toggleDevPanel,
} from '../../core/store.js';
import { triggerLevelHaptic, triggerSelectionHaptic } from '../../native/haptics.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getProgressPercent(count) {
  if (count <= 0) return 0;
  return Math.min(100, Math.round((count / 16) * 100));
}

function renderConditionalBanner(state, partnerStatus) {
  if (partnerStatus.needsSupport) {
    const isCarino = partnerStatus.id === 'necesito_carino';
    const headline = isCarino
      ? `${state.partner.name} necesita cariño ahora`
      : `${state.partner.name} se siente triste hoy`;
    const subtext = isCarino
      ? 'Un gesto rápido puede cambiarle el momento.'
      : 'Hazle sentir tu presencia sin presión.';

    return `
      <section
        class="context-banner context-banner--support"
        style="--banner-accent: ${partnerStatus.token}; --banner-soft: ${partnerStatus.softToken};"
        aria-live="polite"
      >
        <div class="context-banner__copy">
          <span class="context-banner__dot" aria-hidden="true"></span>
          <div>
            <p class="context-banner__title">${escapeHtml(headline)}</p>
            <p class="context-banner__sub">${escapeHtml(subtext)}</p>
          </div>
        </div>
        <div class="context-banner__actions">
          <button type="button" class="context-banner__btn context-banner__btn--primary" data-action="quick-hug">
            ${ICONS.heartFilled}
            <span>Mandar abrazo</span>
          </button>
          <button type="button" class="context-banner__btn" data-action="open-walkie-camera">
            ${ICONS.camera}
            <span>Grabar clip</span>
          </button>
        </div>
      </section>
    `;
  }

  if (state.partner.silentMode || partnerStatus.silent) {
    const acc = state.missYou.silentAccumulated;
    const accLabel = acc > 0 ? ` · ${acc} en espera` : '';
    return `
      <section
        class="context-banner context-banner--silent"
        style="--banner-accent: ${partnerStatus.token}; --banner-soft: ${partnerStatus.softToken};"
        aria-live="polite"
      >
        <div class="context-banner__silent-row">
          <span class="context-banner__icon" aria-hidden="true">${ICONS.bellOff}</span>
          <p class="context-banner__silent-text">
            En modo silencio · Acumulando tus toques${escapeHtml(accLabel)}
          </p>
        </div>
      </section>
    `;
  }

  if (partnerStatus.id === 'mal_humor') {
    return `
      <section
        class="context-banner context-banner--silent"
        style="--banner-accent: ${partnerStatus.token}; --banner-soft: ${partnerStatus.softToken};"
        aria-live="polite"
      >
        <div class="context-banner__silent-row">
          <span class="context-banner__dot" aria-hidden="true"></span>
          <p class="context-banner__silent-text">
            ${escapeHtml(state.partner.name)} está de mal humor · Priorizando planes tranquilos en la ruleta
          </p>
        </div>
      </section>
    `;
  }

  return '';
}

function renderWalkieThumb(walkie) {
  const hasClip = Boolean(walkie.id || walkie.mediaUrl);
  const isUnseenIncoming = hasClip && !walkie.seen && !walkie.isMine;
  const unseenClass = isUnseenIncoming ? 'walkie-thumb--unseen' : '';
  const statusLabel = !hasClip
    ? 'Vacío'
    : walkie.isMine
      ? walkie.seen
        ? 'Visto'
        : 'Enviado'
      : walkie.seen
        ? 'Visto'
        : 'No visto';

  const mediaMarkup = walkie.mediaUrl
    ? walkie.type === 'video'
      ? `<video class="walkie-thumb__media" src="${escapeHtml(walkie.mediaUrl)}" muted playsinline preload="metadata"></video>`
      : `<img class="walkie-thumb__media" src="${escapeHtml(walkie.mediaUrl)}" alt="Última cápsula de ${escapeHtml(walkie.sender)}" />`
    : `<span class="walkie-thumb__orb" aria-hidden="true"></span>`;

  return `
    <button
      type="button"
      class="walkie-thumb ${unseenClass} walkie-thumb--${walkie.themeVariant}"
      data-action="${hasClip ? 'open-walkie-player' : 'open-walkie-camera'}"
      aria-label="${
        hasClip
          ? `Reproducir último clip de ${escapeHtml(walkie.sender)}`
          : 'Grabar primer clip'
      }"
    >
      ${mediaMarkup}
      <span class="walkie-thumb__play" aria-hidden="true">${hasClip ? ICONS.play : ICONS.camera}</span>
      ${
        hasClip
          ? `<span class="walkie-thumb__duration">${walkie.type === 'photo' ? 'Foto' : `0:${String(walkie.durationSec).padStart(2, '0')}`}</span>`
          : ''
      }
      <span class="walkie-thumb__badge ${isUnseenIncoming ? 'is-unseen' : 'is-seen'}">${statusLabel}</span>
    </button>
  `;
}

function renderBoardPreview(board) {
  if (board.type === 'drawing' && board.drawingDataUrl) {
    return `
      <div class="board-preview board-preview--drawing">
        <img src="${board.drawingDataUrl}" alt="Último dibujo del pizarrón compartido" class="board-preview__img" />
      </div>
    `;
  }

  return `
    <div class="board-preview board-preview--note">
      <p class="board-preview__text">${escapeHtml(board.noteText)}</p>
    </div>
  `;
}

export function renderHome(state, { widgetsMarkup = '', showDevTrigger = import.meta.env.DEV } = {}) {
  const partnerStatus = getStatusMeta(state.partner.status);
  const myStatus = getStatusMeta(state.me.status);
  const levelMeta = getLevelMeta(state.missYou.level);
  const progressPct = getProgressPercent(state.missYou.count);
  const isCritical = state.missYou.level === 4;

  const calmMode = partnerStatus.calmPriority || myStatus.calmPriority;
  const rouletteHint = state.roulette.acceptedPlan
    ? `Plan activo: ${state.roulette.acceptedPlan.title}`
    : calmMode
      ? 'Adaptada a planes tranquilos'
      : 'A distancia o presencial · con IA';

  return `
    <div
      class="home-shell home-shell--mood-${partnerStatus.id}"
      style="--mood-color: ${partnerStatus.token}; --mood-soft: ${partnerStatus.softToken};"
    >
      <!-- 1. Header -->
      <header class="home-header">
        <div class="partner-identity">
          <div
            class="partner-avatar"
            style="--p-status: ${partnerStatus.token}; --p-status-soft: ${partnerStatus.softToken};"
            aria-hidden="true"
          >
            <span>${escapeHtml(state.partner.initials)}</span>
            <span class="partner-avatar__dot"></span>
          </div>
          <div class="partner-meta">
            <h1 class="partner-name">${escapeHtml(state.partner.name)}</h1>
            <div class="partner-status-row">
              <span
                class="partner-status-badge"
                style="--p-status: ${partnerStatus.token}; --p-status-soft: ${partnerStatus.softToken};"
              >
                <span class="partner-status-badge__dot" aria-hidden="true"></span>
                ${escapeHtml(partnerStatus.label)}
              </span>
              <span class="partner-status-time" title="${escapeHtml(state.partner.updatedAt || '')}">
                · ${escapeHtml(state.partner.lastActive)}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          class="my-status-pill"
          data-action="open-status-sheet"
          style="--my-status: ${myStatus.token}; --my-status-soft: ${myStatus.softToken};"
          aria-label="Cambiar mi estado actual (${escapeHtml(myStatus.label)})"
        >
          <span class="my-status-pill__dot" aria-hidden="true"></span>
          <span class="my-status-pill__text">${escapeHtml(myStatus.shortLabel)}</span>
          ${ICONS.chevronDown}
        </button>
      </header>

      <main class="home-main">
        <!-- 2 & 3. Banners Condicionales -->
        ${renderConditionalBanner(state, partnerStatus)}

        <!-- 4. Hero Card — Termómetro diario "Te extraño" -->
        <section
          class="bento-card hero-card ${isCritical ? 'hero-card--critical' : ''}"
          style="--lvl-color: ${levelMeta.color}; --lvl-soft: ${levelMeta.softColor}; --lvl-glow: ${levelMeta.glow};"
          aria-label="Termómetro diario Te extraño"
        >
          <div class="hero-card__top">
            <div>
              <p class="card-eyebrow">Pulso diario</p>
              <h2 class="hero-card__level-title">${escapeHtml(levelMeta.title)}</h2>
            </div>

            <button
              type="button"
              class="heatmap-trigger"
              data-action="open-heatmap"
              aria-label="Abrir historial mensual Heatmap"
            >
              ${ICONS.calendar}
              <span>Historial</span>
            </button>
          </div>

          <div class="hero-card__center">
            <div class="hero-counter">
              <span class="hero-counter__value" data-ref="miss-count">${state.missYou.count}</span>
              <span class="hero-counter__label">
                ${state.missYou.count === 1 ? 'toque hoy' : 'toques hoy'}
              </span>
            </div>

            <button
              type="button"
              class="pulse-tap-btn"
              data-action="tap-miss-you"
              aria-label="Sumar más uno a Te extraño"
            >
              <span class="pulse-tap-btn__ring" aria-hidden="true"></span>
              <span class="pulse-tap-btn__inner">
                ${ICONS.heartFilled}
                <span class="pulse-tap-btn__plus">+1</span>
              </span>
            </button>
          </div>

          <div class="thermometer-track-wrap">
            <div class="thermometer-bar" role="progressbar" aria-valuemin="0" aria-valuemax="16" aria-valuenow="${Math.min(state.missYou.count, 16)}">
              <div class="thermometer-bar__fill" style="width: ${progressPct}%;"></div>
            </div>

            <div class="thermometer-steps" aria-hidden="true">
              <span class="thermometer-step ${state.missYou.level >= 1 ? 'is-active' : ''}" data-lvl="1">N1</span>
              <span class="thermometer-step ${state.missYou.level >= 2 ? 'is-active' : ''}" data-lvl="2">N2</span>
              <span class="thermometer-step ${state.missYou.level >= 3 ? 'is-active' : ''}" data-lvl="3">N3</span>
              <span class="thermometer-step ${state.missYou.level >= 4 ? 'is-active' : ''}" data-lvl="4">N4</span>
            </div>
          </div>

          <p class="hero-card__hint">${escapeHtml(levelMeta.subtitle)}</p>
        </section>

        <!-- 5. Card — Walkie-Talkie visual -->
        <section class="bento-card walkie-card" aria-label="Walkie-Talkie visual">
          <div class="card-header">
            <div>
              <p class="card-eyebrow">Walkie-Talkie</p>
              <h2 class="card-title">Cápsula diaria</h2>
            </div>
            <span class="card-timestamp">${escapeHtml(state.walkieTalkie.sentAt)}</span>
          </div>

          <div class="walkie-card__body">
            ${renderWalkieThumb(state.walkieTalkie)}

            <div class="walkie-card__info">
              <p class="walkie-card__caption">${escapeHtml(state.walkieTalkie.caption)}</p>
              <div class="walkie-card__meta-row">
                <span class="walkie-card__sender">De ${escapeHtml(state.walkieTalkie.sender)}</span>
                ${state.walkieTalkie.reaction ? `<span class="walkie-card__react-pill">${escapeHtml(state.walkieTalkie.reaction)} Reacción</span>` : ''}
                ${state.walkieTalkie.isFavorite ? `<span class="walkie-card__fav-pill">Guardado</span>` : ''}
              </div>
              <button type="button" class="walkie-record-btn" data-action="open-walkie-camera">
                ${ICONS.camera}
                <span>Grabar clip</span>
              </button>
            </div>
          </div>
        </section>

        <!-- 6. Card — Pizarrón compartido -->
        <section class="bento-card board-card" aria-label="Pizarrón compartido">
          <div class="card-header">
            <div>
              <p class="card-eyebrow">Pizarrón compartido</p>
              <h2 class="card-title">
                ${state.board.type === 'drawing' ? 'Último dibujo' : 'Nota activa'}
              </h2>
            </div>
            <button type="button" class="card-action-pill" data-action="open-board">
              ${ICONS.pen}
              <span>Editar</span>
            </button>
          </div>

          ${renderBoardPreview(state.board)}

          <div class="board-card__footer">
            <span class="card-timestamp">Por ${escapeHtml(state.board.updatedBy)} · ${escapeHtml(state.board.updatedAt)}</span>
          </div>
        </section>

        <!-- 7. Card — Ruleta de planes -->
        <button type="button" class="bento-card roulette-card" data-action="open-roulette" aria-label="Abrir Ruleta de planes inteligente">
          <div class="roulette-card__icon" aria-hidden="true">
            ${ICONS.dice}
          </div>
          <div class="roulette-card__copy">
            <p class="card-eyebrow">Sin fricción</p>
            <h2 class="card-title">Ruleta de planes</h2>
            <p class="roulette-card__sub">${escapeHtml(rouletteHint)}</p>
          </div>
          <span class="roulette-card__arrow" aria-hidden="true">${ICONS.chevronRight}</span>
        </button>

        <!-- Referencia de Widgets Nativos (solo en DEV) -->
        ${widgetsMarkup}
      </main>

      <!-- Footer -->
      <footer class="home-footer">
        <span class="home-footer__brand">
          Min-Min${state.device.role ? ` · Tú: ${escapeHtml(state.me.name)}` : ' · Local-First'}
        </span>
        ${
          showDevTrigger
            ? `
              <button
                type="button"
                class="dev-trigger-btn ${state.ui.devPanelOpen ? 'is-active' : ''}"
                data-action="toggle-dev-panel"
                aria-expanded="${state.ui.devPanelOpen}"
              >
                ${ICONS.sliders}
                <span>Dev Panel</span>
              </button>
            `
            : ''
        }
      </footer>
    </div>
  `;
}

export function bindHomeEvents(container) {
  container.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-action]');
    if (!trigger) return;

    const action = trigger.dataset.action;

    switch (action) {
      case 'tap-miss-you': {
        const result = incrementMissYou(1);
        triggerLevelHaptic(result.level);
        if (result.silent) {
          showToast(`Toque #${result.count} acumulado en silencio`);
        } else if (result.level === 4 && result.count === 16) {
          showToast('Nivel crítico alcanzado · Pulso máximo');
        }
        break;
      }

      case 'quick-hug': {
        const result = incrementMissYou(1);
        triggerLevelHaptic(Math.max(result.level, 2));
        showToast('Abrazo enviado con prioridad');
        break;
      }

      case 'open-status-sheet':
        triggerSelectionHaptic();
        openOverlay('status');
        break;

      case 'open-heatmap':
        triggerSelectionHaptic();
        openOverlay('heatmap');
        break;

      case 'open-walkie-player':
        triggerSelectionHaptic();
        openOverlay('walkie-player');
        break;

      case 'open-walkie-camera':
        triggerSelectionHaptic();
        openOverlay('walkie-camera');
        break;

      case 'open-board':
        triggerSelectionHaptic();
        openOverlay('board');
        break;

      case 'open-roulette':
        triggerSelectionHaptic();
        openOverlay('roulette');
        break;

      case 'toggle-dev-panel':
        triggerSelectionHaptic();
        toggleDevPanel();
        break;

      default:
        break;
    }
  });
}
