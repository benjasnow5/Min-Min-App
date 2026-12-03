import './dev-panel.css';
import { ICONS } from '../../core/icons.js';
import {
  STATUS_CATALOG,
  markWalkieSeen,
  selectDeviceRole,
  setMissYouCount,
  setPartnerStatus,
  showToast,
  toggleDevPanel,
} from '../../core/store.js';
import { triggerSelectionHaptic } from '../../native/haptics.js';

const LEVEL_PRESETS = [
  { level: 0, count: 0, label: 'N0 (0)' },
  { level: 1, count: 2, label: 'N1 (2)' },
  { level: 2, count: 6, label: 'N2 (6)' },
  { level: 3, count: 12, label: 'N3 (12)' },
  { level: 4, count: 18, label: 'N4 (18)' },
];

export function renderDevPanel(state) {
  const isOpen = state.ui.devPanelOpen;

  const levelBtns = LEVEL_PRESETS.map((preset) => {
    const active = state.missYou.level === preset.level;
    return `
      <button
        type="button"
        class="dev-chip ${active ? 'is-active' : ''}"
        data-dev-count="${preset.count}"
      >
        ${preset.label}
      </button>
    `;
  }).join('');

  const statusBtns = STATUS_CATALOG.map((status) => {
    const active = state.partner.status === status.id;
    return `
      <button
        type="button"
        class="dev-chip dev-chip--status ${active ? 'is-active' : ''}"
        style="--chip-dot: ${status.token};"
        data-dev-partner-status="${status.id}"
      >
        <span class="dev-chip__dot" aria-hidden="true"></span>
        <span>${status.shortLabel}</span>
      </button>
    `;
  }).join('');

  const snapshotPreview = JSON.stringify(
    {
      partner_status: state.partner.status,
      miss_you_count: state.missYou.count,
      miss_you_level: state.missYou.level,
      last_board_type: state.board.type,
    },
    null,
    2
  );

  return `
    <div
      class="overlay-backdrop dev-overlay ${isOpen ? 'is-open' : ''}"
      data-overlay="dev"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dev-panel-title"
      ${isOpen ? '' : 'aria-hidden="true"'}
    >
      <div class="sheet-panel dev-panel">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="dev-panel__header">
          <div>
            <p class="card-eyebrow">Live QA Controls</p>
            <h2 id="dev-panel-title" class="dev-panel__title">Dev Panel</h2>
          </div>
          <button type="button" class="icon-btn" data-dev-close aria-label="Cerrar Dev Panel">
            ${ICONS.close}
          </button>
        </div>

        <div class="dev-group">
          <p class="dev-group__label">
            Dispositivo & Supabase (${state.sync.status}${state.device.roleSource === 'url' ? ' · URL' : ''})
          </p>
          <div class="dev-chip-row">
            <button
              type="button"
              class="dev-chip ${state.device.role === 'A' ? 'is-active' : ''}"
              data-dev-role="A"
            >
              Usuario A
            </button>
            <button
              type="button"
              class="dev-chip ${state.device.role === 'B' ? 'is-active' : ''}"
              data-dev-role="B"
            >
              Usuario B
            </button>
          </div>
        </div>

        <div class="dev-group">
          <p class="dev-group__label">Escenarios rápidos</p>
          <div class="dev-chip-row">
            <button type="button" class="dev-chip" data-dev-scenario="normal">Normal</button>
            <button type="button" class="dev-chip" data-dev-scenario="silent">Modo Silencioso</button>
            <button type="button" class="dev-chip" data-dev-scenario="carino">Necesito cariño</button>
          </div>
        </div>

        <div class="dev-group">
          <p class="dev-group__label">Nivel de "Te extraño" (0–4)</p>
          <div class="dev-chip-row">${levelBtns}</div>
        </div>

        <div class="dev-group">
          <p class="dev-group__label">Estado de la pareja (6 estados)</p>
          <div class="dev-chip-row">${statusBtns}</div>
        </div>

        <div class="dev-group">
          <p class="dev-group__label">Walkie-Talkie</p>
          <div class="dev-chip-row">
            <button
              type="button"
              class="dev-chip ${!state.walkieTalkie.seen ? 'is-active' : ''}"
              data-dev-walkie-seen="false"
            >
              No visto
            </button>
            <button
              type="button"
              class="dev-chip ${state.walkieTalkie.seen ? 'is-active' : ''}"
              data-dev-walkie-seen="true"
            >
              Visto
            </button>
          </div>
        </div>

        <div class="dev-group">
          <p class="dev-group__label">partner_widget_snapshot</p>
          <pre class="dev-json">${snapshotPreview}</pre>
        </div>
      </div>
    </div>
  `;
}

export function bindDevPanelEvents(container) {
  container.addEventListener('click', (event) => {
    const backdrop = event.target.closest('[data-overlay="dev"]');
    if (!backdrop) return;

    if (event.target === backdrop || event.target.closest('[data-dev-close]')) {
      toggleDevPanel(false);
      return;
    }

    const roleBtn = event.target.closest('[data-dev-role]');
    if (roleBtn) {
      const role = roleBtn.dataset.devRole;
      triggerSelectionHaptic();
      selectDeviceRole(role);
      showToast(`Cambiado a Usuario ${role}`);
      return;
    }

    const scenarioBtn = event.target.closest('[data-dev-scenario]');
    if (scenarioBtn) {
      const scenario = scenarioBtn.dataset.devScenario;
      triggerSelectionHaptic();
      if (scenario === 'normal') {
        setPartnerStatus('alegre');
        setMissYouCount(5);
        showToast('Escenario: Normal');
      } else if (scenario === 'silent') {
        setPartnerStatus('concentrado');
        setMissYouCount(9);
        showToast('Escenario: Modo Silencioso');
      } else if (scenario === 'carino') {
        setPartnerStatus('necesito_carino');
        setMissYouCount(17);
        showToast('Escenario: Necesito cariño + Nivel crítico');
      }
      return;
    }

    const countBtn = event.target.closest('[data-dev-count]');
    if (countBtn) {
      triggerSelectionHaptic();
      setMissYouCount(Number(countBtn.dataset.devCount));
      return;
    }

    const statusBtn = event.target.closest('[data-dev-partner-status]');
    if (statusBtn) {
      triggerSelectionHaptic();
      setPartnerStatus(statusBtn.dataset.devPartnerStatus);
      return;
    }

    const walkieBtn = event.target.closest('[data-dev-walkie-seen]');
    if (walkieBtn) {
      triggerSelectionHaptic();
      markWalkieSeen(walkieBtn.dataset.devWalkieSeen === 'true');
    }
  });
}
