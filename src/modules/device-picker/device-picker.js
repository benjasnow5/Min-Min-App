import { selectDeviceRole, showToast } from '../../core/store.js';
import { triggerSelectionHaptic } from '../../native/haptics.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Selector único por dispositivo (persistido en @capacitor/preferences).
 * Solo se muestra la primera vez hasta elegir Usuario A o Usuario B.
 */
export function renderDevicePicker(state) {
  const isOpen = Boolean(state.ui.needsDeviceSetup);
  const labelA = state.device.profileLabels?.A || 'Usuario A';
  const labelB = state.device.profileLabels?.B || 'Usuario B';

  return `
    <div
      class="overlay-backdrop device-picker-overlay ${isOpen ? 'is-open' : ''}"
      data-overlay="device-picker"
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-picker-title"
      ${isOpen ? '' : 'aria-hidden="true"'}
    >
      <div class="sheet-panel device-picker">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="device-picker__header">
          <p class="card-eyebrow">Configuración única</p>
          <h2 id="device-picker-title" class="device-picker__title">¿Quién usa este dispositivo?</h2>
          <p class="device-picker__sub">
            Se guardará en local para sincronizar tu estado y tus toques en tiempo real.
          </p>
        </div>

        <div class="device-picker__grid">
          <button type="button" class="device-role-card" data-select-device-role="A">
            <span class="device-role-card__badge">A</span>
            <span class="device-role-card__title">${escapeHtml(labelA)}</span>
            <span class="device-role-card__hint">Usuario A</span>
          </button>

          <button type="button" class="device-role-card" data-select-device-role="B">
            <span class="device-role-card__badge">B</span>
            <span class="device-role-card__title">${escapeHtml(labelB)}</span>
            <span class="device-role-card__hint">Usuario B</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

export function bindDevicePickerEvents(container) {
  container.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-select-device-role]');
    if (!btn) return;

    const role = btn.dataset.selectDeviceRole;
    if (role !== 'A' && role !== 'B') return;

    triggerSelectionHaptic();
    await selectDeviceRole(role);
    showToast(`Dispositivo vinculado como Usuario ${role}`);
  });
}
