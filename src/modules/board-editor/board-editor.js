import './board-editor.css';
import { ICONS } from '../../core/icons.js';
import {
  closeOverlay,
  saveBoardDrawing,
  saveBoardNote,
  showToast,
} from '../../core/store.js';
import { triggerLevelHaptic, triggerSelectionHaptic } from '../../native/haptics.js';

const MAX_NOTE_CHARS = 180;

const INK_SWATCHES = [
  { id: 'light', label: 'Blanco', cssVar: '--ink-light' },
  { id: 'accent', label: 'Naranja', cssVar: '--ink-accent' },
  { id: 'pink', label: 'Rosa', cssVar: '--ink-pink' },
  { id: 'amber', label: 'Ámbar', cssVar: '--ink-amber' },
];

const BRUSH_SIZES = [
  { id: 'thin', label: 'Fino', width: 3 },
  { id: 'thick', label: 'Grueso', width: 8 },
];

let editorMode = 'draw'; // 'draw' | 'note'
let selectedInk = INK_SWATCHES[0].cssVar;
let selectedSize = BRUSH_SIZES[0].width;
let noteDraft = '';
let strokes = [];
let currentStroke = null;
let isDrawing = false;

function resolveCssVarColor(varName) {
  return getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
}

function redrawCanvas(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, rect.width, rect.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const stroke of strokes) {
    if (stroke.points.length < 2) continue;
    ctx.beginPath();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.moveTo(stroke.points[0].x * rect.width, stroke.points[0].y * rect.height);
    for (let i = 1; i < stroke.points.length; i += 1) {
      ctx.lineTo(stroke.points[i].x * rect.width, stroke.points[i].y * rect.height);
    }
    ctx.stroke();
  }
}

export function syncBoardCanvas(state, container) {
  if (state.ui.activeOverlay !== 'board') return;
  if (!noteDraft && state.board.noteText) {
    noteDraft = state.board.noteText;
  }
  const canvas = container.querySelector('[data-board-canvas]');
  if (canvas) {
    requestAnimationFrame(() => redrawCanvas(canvas));
  }
}

export function renderBoardEditorModal(state) {
  const isOpen = state.ui.activeOverlay === 'board';
  const draftValue = noteDraft || state.board.noteText || '';

  const swatchesMarkup = INK_SWATCHES.map((swatch) => {
    const isActive = selectedInk === swatch.cssVar;
    return `
      <button
        type="button"
        class="ink-swatch ${isActive ? 'is-active' : ''}"
        style="--swatch-color: var(${swatch.cssVar});"
        data-board-ink="${swatch.cssVar}"
        aria-label="Color ${swatch.label}"
        aria-pressed="${isActive}"
      ></button>
    `;
  }).join('');

  const sizesMarkup = BRUSH_SIZES.map((brush) => {
    const isActive = selectedSize === brush.width;
    return `
      <button
        type="button"
        class="brush-btn ${isActive ? 'is-active' : ''}"
        data-board-size="${brush.width}"
        aria-label="Grosor ${brush.label}"
        aria-pressed="${isActive}"
      >
        <span class="brush-btn__dot brush-btn__dot--${brush.id}" aria-hidden="true"></span>
      </button>
    `;
  }).join('');

  return `
    <div
      class="overlay-backdrop overlay-backdrop--fullscreen ${isOpen ? 'is-open' : ''}"
      data-overlay="board"
      role="dialog"
      aria-modal="true"
      aria-labelledby="board-modal-title"
      ${isOpen ? '' : 'aria-hidden="true"'}
    >
      <div class="modal-fullscreen board-modal">
        <div class="board-modal__header">
          <h2 id="board-modal-title" class="board-modal__title">Pizarrón</h2>
          <button type="button" class="icon-btn" data-close-overlay aria-label="Cerrar editor de pizarrón">
            ${ICONS.close}
          </button>
        </div>

        <div class="segmented-control" role="tablist" aria-label="Modo del pizarrón">
          <button
            type="button"
            class="segmented-control__btn ${editorMode === 'draw' ? 'is-active' : ''}"
            data-board-mode="draw"
            role="tab"
            aria-selected="${editorMode === 'draw'}"
          >
            Dibujar
          </button>
          <button
            type="button"
            class="segmented-control__btn ${editorMode === 'note' ? 'is-active' : ''}"
            data-board-mode="note"
            role="tab"
            aria-selected="${editorMode === 'note'}"
          >
            Nota
          </button>
        </div>

        ${
          editorMode === 'draw'
            ? `
              <div class="board-canvas-wrap">
                <canvas class="board-canvas" data-board-canvas></canvas>
                ${
                  strokes.length === 0
                    ? `<span class="board-canvas__placeholder" aria-hidden="true">Dibuja aquí con tu dedo o mouse</span>`
                    : ''
                }
              </div>

              <div class="board-toolbar">
                <div class="board-toolbar__group" aria-label="Colores de trazo">
                  ${swatchesMarkup}
                </div>

                <div class="board-toolbar__group" aria-label="Grosor de trazo">
                  ${sizesMarkup}
                </div>

                <div class="board-toolbar__group">
                  <button type="button" class="icon-btn" data-board-undo aria-label="Deshacer último trazo">
                    ${ICONS.undo}
                  </button>
                  <button type="button" class="icon-btn" data-board-clear aria-label="Limpiar lienzo">
                    ${ICONS.trash}
                  </button>
                </div>
              </div>

              <button type="button" class="btn-primary board-submit-btn" data-board-submit-draw>
                ${ICONS.send}
                <span>Enviar al pizarrón</span>
              </button>
            `
            : `
              <div class="board-note-wrap">
                <div class="postit-card">
                  <label for="board-note-input" class="postit-card__label">Nota rápida tipo post-it</label>
                  <textarea
                    id="board-note-input"
                    class="postit-card__textarea"
                    maxlength="${MAX_NOTE_CHARS}"
                    placeholder="Escribe algo corto para su Home..."
                    data-board-textarea
                  >${draftValue}</textarea>
                  <div class="postit-card__footer">
                    <span class="postit-card__counter" data-board-counter>${draftValue.length}/${MAX_NOTE_CHARS}</span>
                  </div>
                </div>
              </div>

              <button type="button" class="btn-primary board-submit-btn" data-board-submit-note>
                ${ICONS.send}
                <span>Enviar nota</span>
              </button>
            `
        }
      </div>
    </div>
  `;
}

export function bindBoardEditorEvents(container, rerender) {
  function getNormalizedPoint(canvas, event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
  }

  container.addEventListener('pointerdown', (event) => {
    const canvas = event.target.closest('[data-board-canvas]');
    if (!canvas) return;
    canvas.setPointerCapture(event.pointerId);
    isDrawing = true;
    const pt = getNormalizedPoint(canvas, event);
    currentStroke = {
      color: resolveCssVarColor(selectedInk),
      width: selectedSize,
      points: [pt, { x: pt.x + 0.001, y: pt.y + 0.001 }],
    };
    strokes.push(currentStroke);

    const placeholder = container.querySelector('.board-canvas__placeholder');
    if (placeholder) placeholder.remove();

    redrawCanvas(canvas);
  });

  container.addEventListener('pointermove', (event) => {
    if (!isDrawing || !currentStroke) return;
    const canvas = container.querySelector('[data-board-canvas]');
    if (!canvas) return;
    currentStroke.points.push(getNormalizedPoint(canvas, event));
    redrawCanvas(canvas);
  });

  const endStroke = () => {
    isDrawing = false;
    currentStroke = null;
  };
  container.addEventListener('pointerup', endStroke);
  container.addEventListener('pointercancel', endStroke);

  container.addEventListener('input', (event) => {
    const textarea = event.target.closest('[data-board-textarea]');
    if (!textarea) return;
    noteDraft = textarea.value.slice(0, MAX_NOTE_CHARS);
    const counter = container.querySelector('[data-board-counter]');
    if (counter) {
      counter.textContent = `${noteDraft.length}/${MAX_NOTE_CHARS}`;
    }
  });

  container.addEventListener('click', (event) => {
    const overlay = event.target.closest('[data-overlay="board"]');
    if (!overlay) return;

    if (event.target.closest('[data-close-overlay]')) {
      closeOverlay();
      return;
    }

    const modeBtn = event.target.closest('[data-board-mode]');
    if (modeBtn) {
      editorMode = modeBtn.dataset.boardMode;
      triggerSelectionHaptic();
      rerender();
      return;
    }

    const inkBtn = event.target.closest('[data-board-ink]');
    if (inkBtn) {
      selectedInk = inkBtn.dataset.boardInk;
      triggerSelectionHaptic();
      rerender();
      return;
    }

    const sizeBtn = event.target.closest('[data-board-size]');
    if (sizeBtn) {
      selectedSize = Number(sizeBtn.dataset.boardSize);
      triggerSelectionHaptic();
      rerender();
      return;
    }

    if (event.target.closest('[data-board-undo]')) {
      strokes.pop();
      triggerSelectionHaptic();
      const canvas = container.querySelector('[data-board-canvas]');
      redrawCanvas(canvas);
      if (strokes.length === 0) rerender();
      return;
    }

    if (event.target.closest('[data-board-clear]')) {
      strokes = [];
      triggerSelectionHaptic();
      rerender();
      return;
    }

    if (event.target.closest('[data-board-submit-draw]')) {
      const canvas = container.querySelector('[data-board-canvas]');
      if (!canvas || strokes.length === 0) {
        showToast('Dibuja al menos un trazo antes de enviar');
        return;
      }
      // Exportar en WebP ligero (0.72) con fallback a JPEG (sin PNG pesado)
      let dataUrl = canvas.toDataURL('image/webp', 0.72);
      if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = canvas.width;
        exportCanvas.height = canvas.height;
        const exportCtx = exportCanvas.getContext('2d');
        exportCtx.fillStyle = resolveCssVarColor('--bg-surface') || '#1C1C1E';
        exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
        exportCtx.drawImage(canvas, 0, 0);
        dataUrl = exportCanvas.toDataURL('image/jpeg', 0.78);
      }
      triggerLevelHaptic(2);
      saveBoardDrawing(dataUrl);
      closeOverlay();
      showToast('Dibujo actualizado en el pizarrón');
      return;
    }

    if (event.target.closest('[data-board-submit-note]')) {
      const textarea = container.querySelector('[data-board-textarea]');
      const text = (textarea ? textarea.value : noteDraft).trim();
      if (!text) {
        showToast('Escribe una nota antes de enviar');
        return;
      }
      triggerLevelHaptic(1);
      saveBoardNote(text);
      closeOverlay();
      showToast('Nota publicada en el pizarrón');
    }
  });
}
