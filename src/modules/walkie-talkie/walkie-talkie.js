import { ICONS } from '../../core/icons.js';
import {
  closeOverlay,
  getAppState,
  markWalkieSeen,
  openOverlay,
  reactToWalkie,
  sendWalkieClip,
  showToast,
  toggleWalkieFavorite,
} from '../../core/store.js';
import { triggerLevelHaptic, triggerSelectionHaptic } from '../../native/haptics.js';

const MAX_SECONDS = 20;

let playerPlaying = true;
let playerElapsed = 0;
let playerTimer = null;

let cameraMode = 'video'; // 'video' | 'photo'
let isRecording = false;
let recordElapsed = 0;
let recordTimer = null;
let capturedClip = null;

function stopTimers() {
  if (playerTimer) {
    clearInterval(playerTimer);
    playerTimer = null;
  }
  if (recordTimer) {
    clearInterval(recordTimer);
    recordTimer = null;
  }
}

export function syncWalkieLifecycle(state, container) {
  const overlay = state.ui.activeOverlay;

  if (overlay === 'walkie-player') {
    if (!state.walkieTalkie.seen) {
      markWalkieSeen(true);
    }
    if (!playerTimer && playerPlaying) {
      startPlayerLoop(container);
    }
    return;
  }

  if (overlay === 'walkie-camera') {
    if (playerTimer) {
      clearInterval(playerTimer);
      playerTimer = null;
    }
    return;
  }

  // Closed
  stopTimers();
  playerElapsed = 0;
  playerPlaying = true;
  isRecording = false;
  recordElapsed = 0;
  capturedClip = null;
}

function startPlayerLoop(container) {
  stopTimers();
  playerTimer = setInterval(() => {
    const state = getAppState();
    if (state.ui.activeOverlay !== 'walkie-player' || !playerPlaying) {
      clearInterval(playerTimer);
      playerTimer = null;
      return;
    }

    const duration = Math.min(state.walkieTalkie.durationSec || MAX_SECONDS, MAX_SECONDS);
    playerElapsed += 0.1;
    if (playerElapsed >= duration) {
      playerElapsed = 0;
    }

    const fill = container.querySelector('[data-walkie-progress]');
    const timeLabel = container.querySelector('[data-walkie-elapsed]');
    if (fill) {
      fill.style.width = `${Math.min(100, (playerElapsed / duration) * 100)}%`;
    }
    if (timeLabel) {
      timeLabel.textContent = `0:${String(Math.floor(playerElapsed)).padStart(2, '0')} / 0:${String(duration).padStart(2, '0')}`;
    }
  }, 100);
}

function startRecordingLoop(container, rerender) {
  stopTimers();
  isRecording = true;
  recordElapsed = 0;
  capturedClip = null;
  rerender();

  recordTimer = setInterval(() => {
    recordElapsed = +(recordElapsed + 0.1).toFixed(1);

    const ring = container.querySelector('[data-record-ring]');
    const counter = container.querySelector('[data-record-counter]');
    if (ring) {
      const circumference = 2 * Math.PI * 36;
      const offset = circumference * (1 - Math.min(1, recordElapsed / MAX_SECONDS));
      ring.style.strokeDashoffset = String(offset);
    }
    if (counter) {
      counter.textContent = `0:${String(Math.floor(recordElapsed)).padStart(2, '0')} / 0:20`;
    }

    if (recordElapsed >= MAX_SECONDS) {
      finishRecording(rerender);
    }
  }, 100);
}

function finishRecording(rerender) {
  stopTimers();
  isRecording = false;
  const secs = Math.max(2, Math.round(recordElapsed));
  capturedClip = {
    type: 'video',
    durationSec: Math.min(secs, MAX_SECONDS),
    caption: `Video de ${Math.min(secs, MAX_SECONDS)}s grabado para Mina`,
  };
  triggerLevelHaptic(1);
  rerender();
}

function renderPlayerMode(state) {
  const clip = state.walkieTalkie;
  const duration = Math.min(clip.durationSec || MAX_SECONDS, MAX_SECONDS);
  const progressPct = Math.min(100, (playerElapsed / duration) * 100);

  return `
    <div class="walkie-stage walkie-stage--${clip.themeVariant}">
      <div class="walkie-stage__ambient" aria-hidden="true"></div>

      <div class="walkie-top">
        <div class="walkie-progress-track">
          <div class="walkie-progress-fill" data-walkie-progress style="width: ${progressPct}%;"></div>
        </div>

        <div class="walkie-top__bar">
          <div class="walkie-sender-info">
            <span class="walkie-sender-name">${clip.sender}</span>
            <span class="walkie-sender-meta" data-walkie-elapsed>
              0:${String(Math.floor(playerElapsed)).padStart(2, '0')} / 0:${String(duration).padStart(2, '0')}
            </span>
          </div>

          <div class="walkie-top__actions">
            <button type="button" class="icon-btn" data-walkie-toggle-play aria-label="${playerPlaying ? 'Pausar' : 'Reproducir'}">
              ${playerPlaying ? ICONS.pause : ICONS.play}
            </button>
            <button type="button" class="icon-btn" data-close-overlay aria-label="Cerrar reproductor">
              ${ICONS.close}
            </button>
          </div>
        </div>
      </div>

      <div class="walkie-center-card">
        <span class="walkie-media-pill">${clip.type === 'photo' ? 'Foto rápida' : 'Video · Máx 20s'}</span>
        <p class="walkie-caption-large">${clip.caption}</p>
        <span class="walkie-expiry">Auto-elimina en ${clip.expiresInDays} días salvo que lo guardes</span>
      </div>

      <div class="walkie-bottom-bar">
        <button
          type="button"
          class="walkie-pill-btn ${clip.reacted ? 'is-reacted' : ''}"
          data-walkie-react
          aria-label="Enviar reacción rápida"
        >
          ${ICONS.heartFilled}
          <span>${clip.reacted ? 'Reaccionado' : 'Reacción'}</span>
        </button>

        <button
          type="button"
          class="walkie-pill-btn ${clip.isFavorite ? 'is-saved' : ''}"
          data-walkie-favorite
          aria-pressed="${clip.isFavorite}"
        >
          ${clip.isFavorite ? ICONS.bookmarkFilled : ICONS.bookmark}
          <span>${clip.isFavorite ? 'Recuerdo guardado' : 'Guardar recuerdo'}</span>
        </button>

        <button
          type="button"
          class="icon-btn walkie-reply-btn"
          data-walkie-switch-camera
          aria-label="Responder con un clip"
        >
          ${ICONS.camera}
        </button>
      </div>
    </div>
  `;
}

function renderCameraMode() {
  const circumference = 2 * Math.PI * 36;
  const ringOffset = isRecording
    ? circumference * (1 - Math.min(1, recordElapsed / MAX_SECONDS))
    : circumference;

  const statusText = capturedClip
    ? capturedClip.type === 'photo'
      ? 'Foto lista para enviar'
      : `Clip de ${capturedClip.durationSec}s listo`
    : isRecording
      ? `0:${String(Math.floor(recordElapsed)).padStart(2, '0')} / 0:20`
      : cameraMode === 'photo'
        ? 'Toca para capturar foto'
        : 'Toca para grabar hasta 20s';

  return `
    <div class="walkie-stage walkie-stage--camera">
      <div class="walkie-viewfinder-grid" aria-hidden="true"></div>

      <div class="walkie-top">
        <div class="walkie-top__bar">
          <div class="walkie-sender-info">
            <span class="walkie-sender-name">Walkie-Talkie</span>
            <span class="walkie-sender-meta" data-record-counter>${statusText}</span>
          </div>

          <button type="button" class="icon-btn" data-close-overlay aria-label="Cerrar cámara">
            ${ICONS.close}
          </button>
        </div>

        <div class="segmented-control walkie-mode-switch" role="tablist" aria-label="Modo de captura">
          <button
            type="button"
            class="segmented-control__btn ${cameraMode === 'video' ? 'is-active' : ''}"
            data-camera-mode="video"
          >
            Video (20s)
          </button>
          <button
            type="button"
            class="segmented-control__btn ${cameraMode === 'photo' ? 'is-active' : ''}"
            data-camera-mode="photo"
          >
            Foto rápida
          </button>
        </div>
      </div>

      <div class="walkie-camera-preview">
        ${
          capturedClip
            ? `
              <div class="walkie-captured-badge">
                ${ICONS.check}
                <span>${capturedClip.caption}</span>
              </div>
            `
            : `
              <div class="walkie-reticle ${isRecording ? 'is-recording' : ''}" aria-hidden="true"></div>
            `
        }
      </div>

      <div class="walkie-camera-controls">
        ${
          capturedClip
            ? `
              <button type="button" class="btn-secondary" data-camera-retake>
                ${ICONS.refresh}
                <span>Repetir</span>
              </button>
              <button type="button" class="btn-primary walkie-send-btn" data-camera-send>
                ${ICONS.send}
                <span>Enviar</span>
              </button>
            `
            : `
              <button
                type="button"
                class="shutter-btn ${isRecording ? 'is-recording' : ''}"
                data-camera-shutter
                aria-label="${isRecording ? 'Detener grabación' : 'Capturar'}"
              >
                <svg class="shutter-ring" viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
                  <circle class="shutter-ring__bg" cx="42" cy="42" r="36" />
                  <circle
                    class="shutter-ring__progress"
                    data-record-ring
                    cx="42"
                    cy="42"
                    r="36"
                    stroke-dasharray="${circumference}"
                    stroke-dashoffset="${ringOffset}"
                  />
                </svg>
                <span class="shutter-btn__core"></span>
              </button>
            `
        }
      </div>
    </div>
  `;
}

export function renderWalkieTalkieOverlay(state) {
  const isPlayer = state.ui.activeOverlay === 'walkie-player';
  const isCamera = state.ui.activeOverlay === 'walkie-camera';
  const isOpen = isPlayer || isCamera;

  return `
    <div
      class="overlay-backdrop overlay-backdrop--fullscreen ${isOpen ? 'is-open' : ''}"
      data-overlay="walkie"
      role="dialog"
      aria-modal="true"
      aria-label="Walkie-Talkie visual"
      ${isOpen ? '' : 'aria-hidden="true"'}
    >
      <div class="modal-fullscreen walkie-modal">
        ${isCamera ? renderCameraMode() : renderPlayerMode(state)}
      </div>
    </div>
  `;
}

export function bindWalkieTalkieEvents(container, rerender) {
  container.addEventListener('click', (event) => {
    const overlayEl = event.target.closest('[data-overlay="walkie"]');
    if (!overlayEl) return;

    if (event.target.closest('[data-close-overlay]')) {
      stopTimers();
      closeOverlay();
      return;
    }

    if (event.target.closest('[data-walkie-toggle-play]')) {
      playerPlaying = !playerPlaying;
      if (playerPlaying) {
        startPlayerLoop(container);
      } else {
        stopTimers();
      }
      rerender();
      return;
    }

    if (event.target.closest('[data-walkie-react]')) {
      triggerLevelHaptic(2);
      reactToWalkie();
      showToast('Reacción enviada a Mina');
      return;
    }

    if (event.target.closest('[data-walkie-favorite]')) {
      triggerSelectionHaptic();
      const saved = toggleWalkieFavorite();
      showToast(saved ? 'Guardado en recuerdos permanentes' : 'Quitado de recuerdos');
      return;
    }

    if (event.target.closest('[data-walkie-switch-camera]')) {
      stopTimers();
      openOverlay('walkie-camera');
      return;
    }

    const modeBtn = event.target.closest('[data-camera-mode]');
    if (modeBtn) {
      if (isRecording) return;
      cameraMode = modeBtn.dataset.cameraMode;
      capturedClip = null;
      triggerSelectionHaptic();
      rerender();
      return;
    }

    if (event.target.closest('[data-camera-shutter]')) {
      if (cameraMode === 'photo') {
        triggerLevelHaptic(1);
        capturedClip = {
          type: 'photo',
          durationSec: 5,
          caption: 'Foto rápida capturada ahora',
        };
        rerender();
        return;
      }

      if (isRecording) {
        finishRecording(rerender);
      } else {
        triggerSelectionHaptic();
        startRecordingLoop(container, rerender);
      }
      return;
    }

    if (event.target.closest('[data-camera-retake]')) {
      capturedClip = null;
      recordElapsed = 0;
      triggerSelectionHaptic();
      rerender();
      return;
    }

    if (event.target.closest('[data-camera-send]')) {
      if (!capturedClip) return;
      triggerLevelHaptic(2);
      sendWalkieClip(capturedClip);
      capturedClip = null;
      closeOverlay();
      showToast('Cápsula enviada al Walkie-Talkie');
    }
  });
}
