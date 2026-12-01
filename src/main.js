import './styles/tokens.css';
import './styles/base.css';
import './modules/home/home.css';
import './modules/widgets-preview/widgets-preview.css';
import './modules/status-sheet/status-sheet.css';
import './modules/heatmap-modal/heatmap-modal.css';
import './modules/walkie-talkie/walkie-talkie.css';
import './modules/board-editor/board-editor.css';
import './modules/plan-roulette/plan-roulette.css';
import './modules/dev-panel/dev-panel.css';
import './modules/device-picker/device-picker.css';

import {
  closeOverlay,
  getAppState,
  initAppState,
  onToast,
  subscribeAppState,
  toggleDevPanel,
} from './core/store.js';
import { bindHomeEvents, renderHome } from './modules/home/home.js';
import { bindStatusSheetEvents, renderStatusSheet } from './modules/status-sheet/status-sheet.js';
import { bindHeatmapEvents, renderHeatmapModal } from './modules/heatmap-modal/heatmap-modal.js';
import {
  bindWalkieTalkieEvents,
  renderWalkieTalkieOverlay,
  syncWalkieLifecycle,
} from './modules/walkie-talkie/walkie-talkie.js';
import {
  bindBoardEditorEvents,
  renderBoardEditorModal,
  syncBoardCanvas,
} from './modules/board-editor/board-editor.js';
import {
  bindPlanRouletteEvents,
  renderPlanRouletteModal,
} from './modules/plan-roulette/plan-roulette.js';
import { bindDevPanelEvents, renderDevPanel } from './modules/dev-panel/dev-panel.js';
import {
  bindDevicePickerEvents,
  renderDevicePicker,
} from './modules/device-picker/device-picker.js';

function mountToastRegion() {
  const region = document.createElement('div');
  region.className = 'toast-region';
  region.setAttribute('aria-live', 'polite');
  region.setAttribute('aria-atomic', 'true');
  document.body.appendChild(region);

  onToast((message) => {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span class="toast__dot" aria-hidden="true"></span><span></span>`;
    toast.lastElementChild.textContent = message;
    region.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 2400);
  });
}

async function bootstrap() {
  const app = document.querySelector('#app');
  if (!app) return;

  const homeRoot = document.createElement('div');
  homeRoot.className = 'app-home-root';
  const overlaysRoot = document.createElement('div');
  overlaysRoot.className = 'app-overlays-root';

  app.innerHTML = '';
  app.append(homeRoot, overlaysRoot);
  mountToastRegion();

  const renderAll = () => {
    const state = getAppState();
    homeRoot.innerHTML = renderHome(state);
    overlaysRoot.innerHTML = [
      renderStatusSheet(state),
      renderHeatmapModal(state),
      renderWalkieTalkieOverlay(state),
      renderBoardEditorModal(state),
      renderPlanRouletteModal(state),
      renderDevPanel(state),
      renderDevicePicker(state),
    ].join('');

    syncWalkieLifecycle(state, overlaysRoot);
    syncBoardCanvas(state, overlaysRoot);
  };

  bindHomeEvents(homeRoot);
  bindStatusSheetEvents(overlaysRoot);
  bindHeatmapEvents(overlaysRoot, renderAll);
  bindWalkieTalkieEvents(overlaysRoot, renderAll);
  bindBoardEditorEvents(overlaysRoot, renderAll);
  bindPlanRouletteEvents(overlaysRoot, renderAll);
  bindDevPanelEvents(overlaysRoot);
  bindDevicePickerEvents(overlaysRoot);

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const state = getAppState();
    if (state.ui.devPanelOpen) {
      toggleDevPanel(false);
    } else if (state.ui.activeOverlay) {
      closeOverlay();
    }
  });

  subscribeAppState(renderAll);

  // Arranque Local-First: hidratar estado desde @capacitor/preferences
  renderAll();
  await initAppState();
}

bootstrap();
