import './styles/tokens.css';
import './styles/base.css';
import './modules/home/home.css';
import './modules/status-sheet/status-sheet.css';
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

  // Caché en memoria para modales cargados bajo demanda (lazy loading)
  const modalCache = {
    heatmap: null,
    walkie: null,
    board: null,
    roulette: null,
  };
  const modalLoading = new Set();

  // Módulos exclusivos de desarrollo (excluidos en build de producción)
  let devWidgetsRenderer = null;
  let devPanelRenderer = null;

  const ensureModal = async (key) => {
    if (modalCache[key] || modalLoading.has(key)) return;
    modalLoading.add(key);

    try {
      if (key === 'heatmap') {
        const mod = await import('./modules/heatmap-modal/heatmap-modal.js');
        mod.bindHeatmapEvents(overlaysRoot, renderAll);
        modalCache.heatmap = { render: mod.renderHeatmapModal };
      } else if (key === 'walkie') {
        const mod = await import('./modules/walkie-talkie/walkie-talkie.js');
        mod.bindWalkieTalkieEvents(overlaysRoot, renderAll);
        modalCache.walkie = {
          render: mod.renderWalkieTalkieOverlay,
          sync: mod.syncWalkieLifecycle,
        };
      } else if (key === 'board') {
        const mod = await import('./modules/board-editor/board-editor.js');
        mod.bindBoardEditorEvents(overlaysRoot, renderAll);
        modalCache.board = {
          render: mod.renderBoardEditorModal,
          sync: mod.syncBoardCanvas,
        };
      } else if (key === 'roulette') {
        const mod = await import('./modules/plan-roulette/plan-roulette.js');
        mod.bindPlanRouletteEvents(overlaysRoot, renderAll);
        modalCache.roulette = { render: mod.renderPlanRouletteModal };
      }
    } finally {
      modalLoading.delete(key);
      renderAll();
    }
  };

  const renderAll = () => {
    const state = getAppState();
    const overlay = state.ui.activeOverlay;

    // Disparar lazy load bajo demanda al abrir un modal o recibir alerta de Walkie-Talkie
    if (overlay === 'heatmap' && !modalCache.heatmap) ensureModal('heatmap');
    if (overlay === 'board' && !modalCache.board) ensureModal('board');
    if (overlay === 'roulette' && !modalCache.roulette) ensureModal('roulette');
    if (
      (overlay === 'walkie-player' ||
        overlay === 'walkie-camera' ||
        Boolean(state.ui.incomingWalkieAlert)) &&
      !modalCache.walkie
    ) {
      ensureModal('walkie');
    }

    const widgetsMarkup = devWidgetsRenderer ? devWidgetsRenderer(state) : '';
    homeRoot.innerHTML = renderHome(state, {
      widgetsMarkup,
      showDevTrigger: import.meta.env.DEV,
    });

    overlaysRoot.innerHTML = [
      renderStatusSheet(state),
      modalCache.heatmap ? modalCache.heatmap.render(state) : '',
      modalCache.walkie ? modalCache.walkie.render(state) : '',
      modalCache.board ? modalCache.board.render(state) : '',
      modalCache.roulette ? modalCache.roulette.render(state) : '',
      devPanelRenderer ? devPanelRenderer(state) : '',
      renderDevicePicker(state),
    ].join('');

    if (modalCache.walkie?.sync) {
      modalCache.walkie.sync(state, overlaysRoot);
    }
    if (modalCache.board?.sync) {
      modalCache.board.sync(state, overlaysRoot);
    }
  };

  bindHomeEvents(homeRoot);
  bindStatusSheetEvents(overlaysRoot);
  bindDevicePickerEvents(overlaysRoot);

  if (import.meta.env.DEV) {
    Promise.all([
      import('./modules/widgets-preview/widgets-preview.js'),
      import('./modules/dev-panel/dev-panel.js'),
    ]).then(([widgetsMod, devMod]) => {
      devWidgetsRenderer = widgetsMod.renderWidgetsPreview;
      devPanelRenderer = devMod.renderDevPanel;
      devMod.bindDevPanelEvents(overlaysRoot);
      renderAll();
    });
  }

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
