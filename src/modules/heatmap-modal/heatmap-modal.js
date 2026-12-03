import './heatmap-modal.css';
import { ICONS } from '../../core/icons.js';
import { closeOverlay, getLevelMeta } from '../../core/store.js';
import { triggerSelectionHaptic } from '../../native/haptics.js';

let selectedDay = null;

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function renderHeatmapModal(state) {
  const isOpen = state.ui.activeOverlay === 'heatmap';
  const days = state.missYou.heatmap || [];
  const todayDay = state.missYou.todayDay ?? days.length;
  const firstOffset = state.missYou.firstWeekdayOffset ?? 0;

  const totalMonth = days.reduce((sum, item) => sum + item.count, 0);
  const peakDay = days.reduce(
    (best, item) => (item.count > best.count ? item : best),
    days[0] ?? { day: todayDay, count: 0, level: 0 }
  );

  const effectiveSelected = selectedDay ?? todayDay;
  const activeDay =
    days.find((d) => d.day === effectiveSelected) ??
    days.find((d) => d.day === todayDay) ??
    { day: todayDay, count: 0, level: 0 };
  const activeMeta = getLevelMeta(activeDay.level);

  const weekdayHeader = WEEKDAYS.map(
    (label) => `<span class="heatmap-weekday" aria-hidden="true">${label}</span>`
  ).join('');

  const leadingBlanks = Array.from(
    { length: firstOffset },
    () => `<span class="heatmap-blank" aria-hidden="true"></span>`
  ).join('');

  const cellsMarkup = days
    .map((item) => {
      const isSelected = item.day === activeDay.day;
      const isToday = item.day === todayDay;
      return `
        <button
          type="button"
          class="heatmap-cell heatmap-cell--lvl-${item.level} ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}"
          data-heatmap-day="${item.day}"
          aria-label="Día ${item.day}: ${item.count} toques, nivel ${item.level}"
          aria-pressed="${isSelected}"
        >
          <span>${item.day}</span>
        </button>
      `;
    })
    .join('');

  return `
    <div
      class="overlay-backdrop overlay-backdrop--center ${isOpen ? 'is-open' : ''}"
      data-overlay="heatmap"
      role="dialog"
      aria-modal="true"
      aria-labelledby="heatmap-modal-title"
      ${isOpen ? '' : 'aria-hidden="true"'}
    >
      <div class="heatmap-dialog">
        <div class="heatmap-dialog__header">
          <div>
            <p class="card-eyebrow">Historial · Te extraño</p>
            <h2 id="heatmap-modal-title" class="heatmap-dialog__title">${state.missYou.monthLabel}</h2>
          </div>
          <button type="button" class="icon-btn" data-close-overlay aria-label="Cerrar historial">
            ${ICONS.close}
          </button>
        </div>

        <div class="heatmap-stats">
          <div class="heatmap-stat">
            <span class="heatmap-stat__value">${totalMonth}</span>
            <span class="heatmap-stat__label">Toques del mes</span>
          </div>
          <div class="heatmap-stat">
            <span class="heatmap-stat__value">${peakDay.count}</span>
            <span class="heatmap-stat__label">${
              peakDay.count > 0 ? `Máximo (día ${peakDay.day})` : 'Sin pico aún'
            }</span>
          </div>
        </div>

        <div class="heatmap-grid-wrap">
          <div class="heatmap-weekdays">${weekdayHeader}</div>
          <div class="heatmap-grid">
            ${leadingBlanks}
            ${cellsMarkup}
          </div>
        </div>

        <div class="heatmap-detail" style="--det-color: ${activeMeta.color};">
          <span class="heatmap-detail__dot" aria-hidden="true"></span>
          <div class="heatmap-detail__copy">
            <p class="heatmap-detail__day">Día ${activeDay.day}${
              activeDay.day === todayDay ? ' (Hoy)' : ''
            } · ${activeDay.count} ${activeDay.count === 1 ? 'toque' : 'toques'}</p>
            <p class="heatmap-detail__level">${activeMeta.title} (Nivel ${activeDay.level})</p>
          </div>
        </div>

        <div class="heatmap-legend" aria-label="Leyenda de niveles">
          <span class="heatmap-legend__text">Menos</span>
          <span class="heatmap-legend__swatch heatmap-cell--lvl-0" title="Nivel 0"></span>
          <span class="heatmap-legend__swatch heatmap-cell--lvl-1" title="Nivel 1"></span>
          <span class="heatmap-legend__swatch heatmap-cell--lvl-2" title="Nivel 2"></span>
          <span class="heatmap-legend__swatch heatmap-cell--lvl-3" title="Nivel 3"></span>
          <span class="heatmap-legend__swatch heatmap-cell--lvl-4" title="Nivel 4"></span>
          <span class="heatmap-legend__text">Crítico</span>
        </div>
      </div>
    </div>
  `;
}

export function bindHeatmapEvents(container, rerender) {
  container.addEventListener('click', (event) => {
    const backdrop = event.target.closest('[data-overlay="heatmap"]');
    if (!backdrop) return;

    if (event.target === backdrop || event.target.closest('[data-close-overlay]')) {
      closeOverlay();
      return;
    }

    const dayBtn = event.target.closest('[data-heatmap-day]');
    if (!dayBtn) return;

    selectedDay = Number(dayBtn.dataset.heatmapDay);
    triggerSelectionHaptic();
    rerender();
  });
}
