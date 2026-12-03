import { ICONS } from '../../core/icons.js';
import {
  STATUS_CATALOG,
  closeOverlay,
  setMyStatus,
  showToast,
} from '../../core/store.js';
import { triggerSelectionHaptic } from '../../native/haptics.js';

export function renderStatusSheet(state) {
  const isOpen = state.ui.activeOverlay === 'status';
  const currentId = state.me.status;

  const cardsMarkup = STATUS_CATALOG.map((status) => {
    const isSelected = status.id === currentId;
    const microCopy = status.silent
      ? `<span class="status-card__micro">${status.helper}</span>`
      : '';

    return `
      <button
        type="button"
        class="status-card ${isSelected ? 'is-selected' : ''}"
        style="--st-color: ${status.token}; --st-soft: ${status.softToken};"
        data-status-id="${status.id}"
        aria-pressed="${isSelected}"
      >
        <div class="status-card__top">
          <span class="status-card__dot" aria-hidden="true"></span>
          ${isSelected ? `<span class="status-card__check" aria-hidden="true">${ICONS.check}</span>` : ''}
        </div>
        <span class="status-card__label">${status.label}</span>
        ${microCopy}
      </button>
    `;
  }).join('');

  return `
    <div
      class="overlay-backdrop ${isOpen ? 'is-open' : ''}"
      data-overlay="status"
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-sheet-title"
      ${isOpen ? '' : 'aria-hidden="true"'}
    >
      <div class="sheet-panel status-sheet">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="status-sheet__header">
          <div>
            <p class="card-eyebrow">Mi estado actual</p>
            <h2 id="status-sheet-title" class="status-sheet__title">¿Cómo estás ahora?</h2>
          </div>
          <button type="button" class="icon-btn" data-close-overlay aria-label="Cerrar selector de estado">
            ${ICONS.close}
          </button>
        </div>

        <div class="status-grid">
          ${cardsMarkup}
        </div>
      </div>
    </div>
  `;
}

export function bindStatusSheetEvents(container) {
  container.addEventListener('click', (event) => {
    const backdrop = event.target.closest('[data-overlay="status"]');
    if (!backdrop) return;

    if (event.target === backdrop || event.target.closest('[data-close-overlay]')) {
      closeOverlay();
      return;
    }

    const card = event.target.closest('[data-status-id]');
    if (!card) return;

    const statusId = card.dataset.statusId;
    const picked = STATUS_CATALOG.find((item) => item.id === statusId);
    if (!picked) return;

    triggerSelectionHaptic();
    setMyStatus(statusId);
    closeOverlay();
    showToast(
      picked.silent
        ? `Estado: ${picked.label} · Modo silencio activo`
        : `Tu estado cambió a ${picked.label}`
    );
  });
}
