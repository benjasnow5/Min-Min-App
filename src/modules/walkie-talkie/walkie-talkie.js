import './walkie-talkie.css';
import { ICONS } from '../../core/icons.js';
import {
  closeOverlay,
  dismissIncomingWalkieAlert,
  getAppState,
  markWalkieSeen,
  openOverlay,
  reactToWalkie,
  sendWalkieClip,
  showToast,
  toggleWalkieFavorite,
} from '../../core/store.js';
import {
  MAX_VIDEO_SECONDS,
  capturePhoto,
  capturePhotoFromVideoElement,
  pickMediaFromGallery,
  requestCameraStream,
  startVideoRecording,
  stopCameraStream,
} from '../../native/camera.js';
import { triggerLevelHaptic, triggerSelectionHaptic } from '../../native/haptics.js';

let playerPlaying = true;
let playerElapsed = 0;
let playerTimer = null;

let cameraMode = 'photo'; // 'photo' | 'video'
let isRecording = false;
let recordElapsed = 0;
let activeRecorder = null;
let liveStream = null;
let streamAttempted = false;
let capturedClip = null;
let lastAlertedClipId = null;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatKb(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function revokeCapturedPreview() {
  if (capturedClip?.previewUrl && capturedClip.previewUrl.startsWith('blob:')) {
    URL.revokeObjectURL(capturedClip.previewUrl);
  }
}

function cleanupPlayer(container) {
  if (playerTimer) {
    clearInterval(playerTimer);
    playerTimer = null;
  }
  if (container) {
    const videoEl = container.querySelector('[data-walkie-player-video]');
    if (videoEl) {
      videoEl.pause();
      videoEl.currentTime = 0;
    }
  }
}

function cleanupCamera() {
  if (activeRecorder) {
    activeRecorder.stop();
    activeRecorder = null;
  }
  if (liveStream) {
    stopCameraStream(liveStream);
    liveStream = null;
  }
  isRecording = false;
  recordElapsed = 0;
  streamAttempted = false;
}

function attachLiveStreamToDom(container) {
  if (!liveStream) return;
  const videoEl = container.querySelector('[data-camera-live-video]');
  if (videoEl && videoEl.srcObject !== liveStream) {
    videoEl.srcObject = liveStream;
    videoEl.play().catch(() => {});
  }
}

export function syncWalkieLifecycle(state, container) {
  const overlay = state.ui.activeOverlay;
  const incomingAlert = state.ui.incomingWalkieAlert;

  // Pulso háptico fuerte una sola vez cuando entra una alerta invasiva nueva
  if (incomingAlert?.id && incomingAlert.id !== lastAlertedClipId) {
    lastAlertedClipId = incomingAlert.id;
    triggerLevelHaptic(3);
  }

  if (overlay === 'walkie-player') {
    cleanupCamera();

    // Marcar como visto en Supabase solo si es un clip recibido y aún no visto
    if (state.walkieTalkie.id && !state.walkieTalkie.isMine && !state.walkieTalkie.seen) {
      markWalkieSeen(true);
    }

    const playerVideo = container.querySelector('[data-walkie-player-video]');
    if (playerVideo) {
      if (playerPlaying) {
        playerVideo.play().catch(() => {});
      } else {
        playerVideo.pause();
      }
    }

    if (!playerTimer && playerPlaying) {
      startPlayerLoop(container);
    }
    return;
  }

  if (overlay === 'walkie-camera') {
    cleanupPlayer(container);

    if (capturedClip) {
      return;
    }

    if (liveStream) {
      attachLiveStreamToDom(container);
    } else if (!streamAttempted) {
      streamAttempted = true;
      requestCameraStream().then((stream) => {
        if (getAppState().ui.activeOverlay !== 'walkie-camera') {
          stopCameraStream(stream);
          return;
        }
        if (stream) {
          liveStream = stream;
          attachLiveStreamToDom(container);
        }
      });
    }
    return;
  }

  // Closed: detener reproducción y liberar cámara
  cleanupPlayer(container);
  cleanupCamera();
  revokeCapturedPreview();
  capturedClip = null;
  playerElapsed = 0;
  playerPlaying = true;
}

function startPlayerLoop(container) {
  cleanupPlayer();
  playerTimer = setInterval(() => {
    const state = getAppState();
    if (state.ui.activeOverlay !== 'walkie-player' || !playerPlaying) {
      cleanupPlayer();
      return;
    }

    const videoEl = container.querySelector('[data-walkie-player-video]');
    const fill = container.querySelector('[data-walkie-progress]');
    const timeLabel = container.querySelector('[data-walkie-elapsed]');

    if (videoEl && Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
      const dur = Math.min(videoEl.duration, MAX_VIDEO_SECONDS);
      const cur = Math.min(videoEl.currentTime, dur);
      if (fill) fill.style.width = `${Math.min(100, (cur / dur) * 100)}%`;
      if (timeLabel) {
        timeLabel.textContent = `0:${String(Math.floor(cur)).padStart(2, '0')} / 0:${String(Math.round(dur)).padStart(2, '0')}`;
      }
      return;
    }

    const duration = Math.min(state.walkieTalkie.durationSec || 8, MAX_VIDEO_SECONDS);
    playerElapsed += 0.1;
    if (playerElapsed >= duration) {
      playerElapsed = 0;
    }

    if (fill) {
      fill.style.width = `${Math.min(100, (playerElapsed / duration) * 100)}%`;
    }
    if (timeLabel) {
      timeLabel.textContent = `0:${String(Math.floor(playerElapsed)).padStart(2, '0')} / 0:${String(duration).padStart(2, '0')}`;
    }
  }, 100);
}

function renderPlayerMode(state) {
  const clip = state.walkieTalkie;
  const duration = Math.min(clip.durationSec || MAX_VIDEO_SECONDS, MAX_VIDEO_SECONDS);
  const progressPct = Math.min(100, (playerElapsed / duration) * 100);

  const mediaStage = clip.mediaUrl
    ? clip.type === 'video'
      ? `
        <div class="walkie-media-frame">
          <video
            class="walkie-media-element"
            data-walkie-player-video
            src="${escapeHtml(clip.mediaUrl)}"
            playsinline
            loop
            autoplay
          ></video>
        </div>
      `
      : `
        <div class="walkie-media-frame">
          <img
            class="walkie-media-element"
            src="${escapeHtml(clip.mediaUrl)}"
            alt="Foto de ${escapeHtml(clip.sender)}"
          />
        </div>
      `
    : `
      <div class="walkie-center-card">
        <span class="walkie-media-pill">Sin cápsulas aún</span>
        <p class="walkie-caption-large">Graba o toma la primera foto para tu pareja</p>
      </div>
    `;

  return `
    <div class="walkie-stage walkie-stage--${clip.themeVariant}">
      <div class="walkie-stage__ambient" aria-hidden="true"></div>

      <div class="walkie-top">
        <div class="walkie-progress-track">
          <div class="walkie-progress-fill" data-walkie-progress style="width: ${progressPct}%;"></div>
        </div>

        <div class="walkie-top__bar">
          <div class="walkie-sender-info">
            <span class="walkie-sender-name">${escapeHtml(clip.sender)}</span>
            <span class="walkie-sender-meta" data-walkie-elapsed>
              ${escapeHtml(clip.sentAt)} · ${clip.isFavorite ? 'Recuerdo guardado' : `Expira en ${clip.expiresInDays}d`}
            </span>
          </div>

          <div class="walkie-top__actions">
            ${
              clip.type === 'video' && clip.mediaUrl
                ? `
                  <button type="button" class="icon-btn" data-walkie-toggle-play aria-label="${playerPlaying ? 'Pausar' : 'Reproducir'}">
                    ${playerPlaying ? ICONS.pause : ICONS.play}
                  </button>
                `
                : ''
            }
            <button type="button" class="icon-btn" data-close-overlay aria-label="Cerrar reproductor">
              ${ICONS.close}
            </button>
          </div>
        </div>
      </div>

      ${mediaStage}

      <div class="walkie-bottom-bar">
        <button
          type="button"
          class="walkie-pill-btn ${clip.reacted ? 'is-reacted' : ''}"
          data-walkie-react
          aria-label="Enviar reacción rápida"
        >
          ${ICONS.heartFilled}
          <span>${clip.reaction ? `Reacción ${escapeHtml(clip.reaction)}` : 'Reacción'}</span>
        </button>

        <button
          type="button"
          class="walkie-pill-btn ${clip.isFavorite ? 'is-saved' : ''}"
          data-walkie-favorite
          aria-pressed="${clip.isFavorite}"
        >
          ${clip.isFavorite ? ICONS.bookmarkFilled : ICONS.bookmark}
          <span>${clip.isFavorite ? 'Guardado' : 'Guardar recuerdo'}</span>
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

function renderCameraMode(state) {
  const circumference = 2 * Math.PI * 36;
  const ringOffset = isRecording
    ? circumference * (1 - Math.min(1, recordElapsed / MAX_VIDEO_SECONDS))
    : circumference;
  const isUploading = Boolean(state.walkieTalkie.uploading);

  const statusText = isUploading
    ? 'Subiendo a walkie-media...'
    : capturedClip
      ? `${capturedClip.mediaType === 'photo' ? 'Foto comprimida' : `Video ${capturedClip.durationSec}s`} · ${formatKb(capturedClip.sizeBytes)}`
      : isRecording
        ? `0:${String(Math.floor(recordElapsed)).padStart(2, '0')} / 0:20`
        : cameraMode === 'photo'
          ? 'Foto rápida (compresión < 250 KB)'
          : 'Video rápido (límite 20s)';

  const previewMarkup = capturedClip
    ? `
      <div class="walkie-media-frame walkie-media-frame--preview">
        ${
          capturedClip.mediaType === 'video'
            ? `<video class="walkie-media-element" src="${escapeHtml(capturedClip.previewUrl)}" controls playsinline></video>`
            : `<img class="walkie-media-element" src="${escapeHtml(capturedClip.previewUrl)}" alt="Vista previa capturada" />`
        }
      </div>
    `
    : `
      <div class="walkie-media-frame walkie-media-frame--live">
        <video class="walkie-media-element" data-camera-live-video autoplay muted playsinline></video>
        <div class="walkie-reticle ${isRecording ? 'is-recording' : ''}" aria-hidden="true"></div>
      </div>
    `;

  return `
    <div class="walkie-stage walkie-stage--camera">
      <div class="walkie-viewfinder-grid" aria-hidden="true"></div>

      <div class="walkie-top">
        <div class="walkie-top__bar">
          <div class="walkie-sender-info">
            <span class="walkie-sender-name">Walkie-Talkie</span>
            <span class="walkie-sender-meta" data-record-counter>${escapeHtml(statusText)}</span>
          </div>

          <button type="button" class="icon-btn" data-close-overlay aria-label="Cerrar cámara">
            ${ICONS.close}
          </button>
        </div>

        <div class="segmented-control walkie-mode-switch" role="tablist" aria-label="Modo de captura">
          <button
            type="button"
            class="segmented-control__btn ${cameraMode === 'photo' ? 'is-active' : ''}"
            data-camera-mode="photo"
          >
            Foto rápida
          </button>
          <button
            type="button"
            class="segmented-control__btn ${cameraMode === 'video' ? 'is-active' : ''}"
            data-camera-mode="video"
          >
            Video (20s)
          </button>
        </div>
      </div>

      <div class="walkie-camera-preview">
        ${previewMarkup}
      </div>

      <div class="walkie-camera-controls">
        ${
          capturedClip
            ? `
              <button type="button" class="btn-secondary" data-camera-retake ${isUploading ? 'disabled' : ''}>
                ${ICONS.refresh}
                <span>Repetir</span>
              </button>
              <button type="button" class="btn-primary walkie-send-btn" data-camera-send ${isUploading ? 'disabled' : ''}>
                ${ICONS.send}
                <span>${isUploading ? 'Subiendo...' : 'Enviar'}</span>
              </button>
            `
            : `
              <div class="walkie-shutter-bar">
                <button
                  type="button"
                  class="walkie-gallery-btn"
                  data-camera-gallery
                  ${isRecording ? 'disabled' : ''}
                  aria-label="Elegir imagen o video de la galería"
                >
                  ${ICONS.gallery}
                  <span>Galería</span>
                </button>

                <button
                  type="button"
                  class="shutter-btn ${isRecording ? 'is-recording' : ''}"
                  data-camera-shutter
                  aria-label="${
                    cameraMode === 'photo'
                      ? 'Tomar foto'
                      : isRecording
                        ? 'Detener grabación'
                        : 'Grabar video'
                  }"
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

                <span class="walkie-shutter-spacer" aria-hidden="true"></span>
              </div>
            `
        }
      </div>
    </div>
  `;
}

function renderIncomingWalkieAlert(state) {
  const alert = state.ui.incomingWalkieAlert;
  const isOpen = Boolean(alert) && state.ui.activeOverlay !== 'walkie-player';
  if (!isOpen) return '';

  const isVideo = alert.type === 'video';
  const thumbMarkup = alert.mediaUrl
    ? isVideo
      ? `<video class="walkie-alert__media" src="${escapeHtml(alert.mediaUrl)}" muted playsinline preload="metadata"></video>`
      : `<img class="walkie-alert__media" src="${escapeHtml(alert.mediaUrl)}" alt="Vista previa recibida" />`
    : '';

  return `
    <div
      class="overlay-backdrop overlay-backdrop--center walkie-alert-overlay is-open"
      data-overlay="walkie-alert"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="walkie-alert-title"
    >
      <div class="walkie-alert-card">
        <div class="walkie-alert__pulse" aria-hidden="true">
          ${thumbMarkup || ICONS.camera}
          <span class="walkie-alert__play-badge">${ICONS.play}</span>
        </div>

        <div class="walkie-alert__copy">
          <span class="walkie-alert__eyebrow">Walkie-Talkie · Nuevo</span>
          <h2 id="walkie-alert-title" class="walkie-alert__title">
            ${isVideo ? 'Nuevo video' : 'Nueva foto'} de ${escapeHtml(alert.sender)}
          </h2>
          <p class="walkie-alert__sub">
            Recibido ${escapeHtml(alert.sentAt)} · Toca para abrirlo ahora.
          </p>
        </div>

        <div class="walkie-alert__actions">
          <button type="button" class="btn-primary walkie-alert__cta" data-walkie-alert-open>
            ${ICONS.play}
            <span>Ver ahora</span>
          </button>
          <button type="button" class="btn-secondary" data-walkie-alert-dismiss>
            Después
          </button>
        </div>
      </div>
    </div>
  `;
}

export function renderWalkieTalkieOverlay(state) {
  const isPlayer = state.ui.activeOverlay === 'walkie-player';
  const isCamera = state.ui.activeOverlay === 'walkie-camera';
  const isOpen = isPlayer || isCamera;

  // IMPORTANTE: No montar <video autoplay> cuando el overlay está cerrado para evitar reproducción en segundo plano
  const bodyMarkup = isCamera
    ? renderCameraMode(state)
    : isPlayer
      ? renderPlayerMode(state)
      : '';

  return `
    ${renderIncomingWalkieAlert(state)}
    <div
      class="overlay-backdrop overlay-backdrop--fullscreen ${isOpen ? 'is-open' : ''}"
      data-overlay="walkie"
      role="dialog"
      aria-modal="true"
      aria-label="Walkie-Talkie visual"
      ${isOpen ? '' : 'aria-hidden="true"'}
    >
      <div class="modal-fullscreen walkie-modal">
        ${bodyMarkup}
      </div>
    </div>
  `;
}

export function bindWalkieTalkieEvents(container, rerender) {
  container.addEventListener('click', async (event) => {
    const alertOverlay = event.target.closest('[data-overlay="walkie-alert"]');
    if (alertOverlay) {
      if (event.target.closest('[data-walkie-alert-open]')) {
        triggerSelectionHaptic();
        dismissIncomingWalkieAlert();
        openOverlay('walkie-player');
        return;
      }
      if (event.target === alertOverlay || event.target.closest('[data-walkie-alert-dismiss]')) {
        triggerSelectionHaptic();
        dismissIncomingWalkieAlert();
        return;
      }
      return;
    }

    const overlayEl = event.target.closest('[data-overlay="walkie"]');
    if (!overlayEl) return;

    if (event.target.closest('[data-close-overlay]')) {
      cleanupPlayer(container);
      cleanupCamera();
      closeOverlay();
      return;
    }

    if (event.target.closest('[data-walkie-toggle-play]')) {
      playerPlaying = !playerPlaying;
      const videoEl = container.querySelector('[data-walkie-player-video]');
      if (videoEl) {
        if (playerPlaying) videoEl.play().catch(() => {});
        else videoEl.pause();
      }
      if (playerPlaying) startPlayerLoop(container);
      else cleanupPlayer();
      rerender();
      return;
    }

    if (event.target.closest('[data-walkie-react]')) {
      triggerLevelHaptic(2);
      reactToWalkie('❤️');
      showToast('Reacción ❤️ enviada');
      return;
    }

    if (event.target.closest('[data-walkie-favorite]')) {
      triggerSelectionHaptic();
      const saved = toggleWalkieFavorite();
      showToast(saved ? 'Guardado en recuerdos permanentes' : 'Quitado de recuerdos');
      return;
    }

    if (event.target.closest('[data-walkie-switch-camera]')) {
      cleanupPlayer();
      openOverlay('walkie-camera');
      return;
    }

    const modeBtn = event.target.closest('[data-camera-mode]');
    if (modeBtn) {
      if (isRecording) return;
      const nextMode = modeBtn.dataset.cameraMode;
      if (nextMode !== cameraMode) {
        cameraMode = nextMode;
        revokeCapturedPreview();
        capturedClip = null;
        triggerSelectionHaptic();
        rerender();
      }
      return;
    }

    if (event.target.closest('[data-camera-gallery]')) {
      if (isRecording) return;
      try {
        const picked = await pickMediaFromGallery();
        if (!picked) return;
        cleanupCamera();
        capturedClip = picked;
        triggerLevelHaptic(1);
        rerender();
      } catch (error) {
        console.error('[walkie] Error seleccionando de galería:', error);
        showToast('No se pudo abrir el archivo');
      }
      return;
    }

    if (event.target.closest('[data-camera-shutter]')) {
      if (cameraMode === 'photo') {
        try {
          if (!liveStream) {
            liveStream = await requestCameraStream();
            attachLiveStreamToDom(container);
          }

          const liveVideo = container.querySelector('[data-camera-live-video]');
          if (liveStream && liveVideo && liveVideo.videoWidth > 0) {
            const result = await capturePhotoFromVideoElement(liveVideo);
            if (!result) return;
            cleanupCamera();
            capturedClip = result;
            triggerLevelHaptic(1);
            rerender();
            return;
          }

          // Solo en nativo o si no hay cámara disponible
          const result = await capturePhoto();
          if (!result) return;
          cleanupCamera();
          capturedClip = result;
          triggerLevelHaptic(1);
          rerender();
        } catch (error) {
          console.error('[walkie] Error capturando foto:', error);
          showToast('No se pudo tomar la foto · intenta desde Galería');
        }
        return;
      }

      // Video mode (max 20s)
      if (isRecording && activeRecorder) {
        activeRecorder.stop();
        return;
      }

      if (!liveStream) {
        liveStream = await requestCameraStream();
      }

      if (!liveStream) {
        showToast('Sin cámara disponible · usa el botón Galería');
        return;
      }

      attachLiveStreamToDom(container);
      isRecording = true;
      recordElapsed = 0;
      triggerSelectionHaptic();
      rerender();

      activeRecorder = startVideoRecording(liveStream, {
        maxSeconds: MAX_VIDEO_SECONDS,
        onTick: (elapsed) => {
          recordElapsed = elapsed;
          const ring = container.querySelector('[data-record-ring]');
          const counter = container.querySelector('[data-record-counter]');
          if (ring) {
            const circumference = 2 * Math.PI * 36;
            const offset = circumference * (1 - Math.min(1, elapsed / MAX_VIDEO_SECONDS));
            ring.style.strokeDashoffset = String(offset);
          }
          if (counter) {
            counter.textContent = `0:${String(Math.floor(elapsed)).padStart(2, '0')} / 0:20`;
          }
        },
        onComplete: (result) => {
          activeRecorder = null;
          isRecording = false;
          cleanupCamera();
          capturedClip = result;
          triggerLevelHaptic(1);
          rerender();
        },
        onError: (err) => {
          console.error('[walkie] Error grabando video:', err);
          activeRecorder = null;
          isRecording = false;
          showToast('Error al grabar video');
          rerender();
        },
      });
      return;
    }

    if (event.target.closest('[data-camera-retake]')) {
      revokeCapturedPreview();
      capturedClip = null;
      recordElapsed = 0;
      streamAttempted = false;
      triggerSelectionHaptic();
      rerender();
      return;
    }

    if (event.target.closest('[data-camera-send]')) {
      if (!capturedClip) return;
      const toSend = capturedClip;
      triggerLevelHaptic(2);

      const res = await sendWalkieClip(toSend);
      if (res?.ok) {
        revokeCapturedPreview();
        capturedClip = null;
        closeOverlay();
        showToast('Cápsula enviada al Walkie-Talkie');
      } else {
        showToast('Error al subir la cápsula');
      }
    }
  });
}
