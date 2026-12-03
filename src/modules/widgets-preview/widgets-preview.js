import './widgets-preview.css';
import { getLevelMeta, getStatusMeta } from '../../core/store.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Bloque de referencia de Widgets Nativos (2×2 y 4×2) para iOS/Android.
 * Refleja en vivo `partner_widget_snapshot` y el contenido del pizarrón.
 */
export function renderWidgetsPreview(state) {
  const partnerStatus = getStatusMeta(state.partner.status);
  const levelMeta = getLevelMeta(state.missYou.level);
  const hasDrawing = state.board.type === 'drawing' && Boolean(state.board.drawingDataUrl);

  const boardMiniMarkup = hasDrawing
    ? `<img class="widget-board__img" src="${state.board.drawingDataUrl}" alt="Dibujo reciente del pizarrón" />`
    : `<p class="widget-board__note">${escapeHtml(state.board.noteText)}</p>`;

  return `
    <section class="widgets-section" aria-labelledby="widgets-section-title">
      <div class="widgets-section__header">
        <div>
          <p class="widgets-section__eyebrow">Referencia iOS / Android</p>
          <h2 id="widgets-section-title" class="widgets-section__title">Widgets Nativos</h2>
        </div>
        <span class="widgets-section__badge">Live Snapshot</span>
      </div>

      <div class="widgets-showcase">
        <!-- Widget Pequeño 2×2 -->
        <div class="widget-slot">
          <article
            class="native-widget native-widget--small"
            style="--w-status: ${partnerStatus.token}; --w-status-soft: ${partnerStatus.softToken}; --w-level: ${levelMeta.color};"
            aria-label="Widget pequeño 2 por 2"
          >
            <div class="widget-top">
              <div class="widget-avatar" aria-hidden="true">${escapeHtml(state.partner.initials)}</div>
              <span class="widget-status-dot" aria-hidden="true"></span>
            </div>

            <div class="widget-small__body">
              <span class="widget-partner-name">${escapeHtml(state.partner.name)}</span>
              <span class="widget-status-label">${escapeHtml(partnerStatus.shortLabel)}</span>
            </div>

            <div class="widget-level-pill">
              <span class="widget-level-pill__count">${state.missYou.count}</span>
              <span class="widget-level-pill__tag">Nvl ${state.missYou.level}</span>
            </div>
          </article>
          <span class="widget-caption">Pequeño · 2×2</span>
        </div>

        <!-- Widget Mediano 4×2 -->
        <div class="widget-slot widget-slot--wide">
          <article
            class="native-widget native-widget--medium"
            style="--w-status: ${partnerStatus.token}; --w-status-soft: ${partnerStatus.softToken}; --w-level: ${levelMeta.color};"
            aria-label="Widget mediano 4 por 2"
          >
            <div class="widget-medium__left">
              <div class="widget-medium__person">
                <div class="widget-avatar widget-avatar--sm" aria-hidden="true">${escapeHtml(state.partner.initials)}</div>
                <div class="widget-medium__meta">
                  <span class="widget-partner-name">${escapeHtml(state.partner.name)}</span>
                  <span class="widget-status-chip">
                    <span class="widget-status-dot" aria-hidden="true"></span>
                    ${escapeHtml(partnerStatus.shortLabel)}
                  </span>
                </div>
              </div>

              <div class="widget-medium__metric">
                <span class="widget-medium__count">${state.missYou.count}</span>
                <span class="widget-medium__level">${escapeHtml(levelMeta.title)}</span>
              </div>
            </div>

            <div class="widget-medium__board">
              <span class="widget-board__label">Pizarrón</span>
              <div class="widget-board__content">
                ${boardMiniMarkup}
              </div>
            </div>
          </article>
          <span class="widget-caption">Mediano · 4×2</span>
        </div>
      </div>
    </section>
  `;
}
