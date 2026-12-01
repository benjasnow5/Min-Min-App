import { ICONS } from '../../core/icons.js';
import {
  AI_SURPRISE_PLANS,
  PLAN_POOLS,
  STATUS_CATALOG,
  acceptRoulettePlan,
  addRoulettePlan,
  closeOverlay,
  getAppState,
  getStatusMeta,
  setRouletteModality,
  showToast,
} from '../../core/store.js';
import { triggerLevelHaptic, triggerSelectionHaptic } from '../../native/haptics.js';

let wheelRotation = 0;
let isSpinning = false;
let resultPlan = null;
let showAiSuggestions = false;
let showAddForm = false;
let newPlanTitle = '';
let newPlanMoods = [];

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getSliceShortLabel(plan) {
  const words = String(plan.title || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join(' ');
  return words.length > 13 ? `${words.slice(0, 12)}…` : words || 'Plan';
}

function getMoodLabelList(moodTags = []) {
  if (!Array.isArray(moodTags) || moodTags.length === 0) return 'Cualquier estado';
  return moodTags
    .slice(0, 2)
    .map((id) => getStatusMeta(id).shortLabel)
    .join(' · ');
}

function getFilteredPool(state) {
  const modality = state.roulette.modality;
  const partnerStatus = state.partner.status;
  const myStatus = state.me.status;
  const partnerMeta = getStatusMeta(partnerStatus);
  const myMeta = getStatusMeta(myStatus);
  const calmNeeded = partnerMeta.calmPriority || myMeta.calmPriority;

  // Usar planes reales desde Supabase (`roulette_plans`); fallback a mock solo si no está configurado
  const sourcePlans = state.roulette.plansLoaded
    ? state.roulette.plans.filter((p) => p.modality === modality)
    : (PLAN_POOLS[modality] ?? PLAN_POOLS.distancia).map((p) => ({
        id: p.id,
        title: p.title,
        modality,
        moodTags: p.calm ? ['triste', 'necesito_carino', 'mal_humor'] : ['alegre'],
        duration: p.duration,
      }));

  const activeMoods = new Set([partnerStatus, myStatus]);
  const prioritized = sourcePlans.map((plan) => {
    const tags = Array.isArray(plan.moodTags) ? plan.moodTags : [];
    const matchCount = tags.filter((tag) => activeMoods.has(tag)).length;
    return {
      ...plan,
      matchCount,
      tag: getMoodLabelList(tags),
    };
  });

  // Ordenar poniendo primero los que coinciden con el estado de ambos
  prioritized.sort((a, b) => b.matchCount - a.matchCount);

  const matchingCount = prioritized.filter((p) => p.matchCount > 0).length;
  const contextLabel =
    matchingCount > 0
      ? `Priorizando ${matchingCount} ${matchingCount === 1 ? 'plan ideal' : 'planes ideales'} para ${partnerMeta.shortLabel} / ${myMeta.shortLabel}`
      : `Planes ${modality === 'distancia' ? 'a distancia' : 'presenciales'} (${prioritized.length})`;

  return {
    plans: prioritized,
    calmNeeded,
    contextLabel,
  };
}

function getAiIdeas(state, calmNeeded) {
  const key = `${state.roulette.modality}_${calmNeeded ? 'calm' : 'active'}`;
  return AI_SURPRISE_PLANS[key] ?? AI_SURPRISE_PLANS.distancia_calm;
}

function buildWheelSvg(plans) {
  if (!plans.length) {
    return `
      <svg class="roulette-svg" viewBox="0 0 260 260" width="260" height="260" aria-hidden="true">
        <circle cx="130" cy="130" r="120" class="wheel-empty-circle" />
      </svg>
    `;
  }

  if (plans.length === 1) {
    return `
      <svg class="roulette-svg" viewBox="0 0 260 260" width="260" height="260" aria-hidden="true">
        <g class="wheel-slice wheel-slice--a">
          <circle cx="130" cy="130" r="120" />
          <text x="130" y="70" text-anchor="middle" class="wheel-slice__label">
            ${escapeHtml(getSliceShortLabel(plans[0]))}
          </text>
        </g>
      </svg>
    `;
  }

  const count = plans.length;
  const sliceAngle = 360 / count;
  const radius = 120;
  const cx = 130;
  const cy = 130;

  const slices = plans
    .map((plan, index) => {
      const startDeg = index * sliceAngle - 90;
      const endDeg = startDeg + sliceAngle;
      const startRad = (startDeg * Math.PI) / 180;
      const endRad = (endDeg * Math.PI) / 180;
      const midRad = (((startDeg + endDeg) / 2) * Math.PI) / 180;

      const x1 = cx + radius * Math.cos(startRad);
      const y1 = cy + radius * Math.sin(startRad);
      const x2 = cx + radius * Math.cos(endRad);
      const y2 = cy + radius * Math.sin(endRad);
      const largeArcFlag = sliceAngle > 180 ? 1 : 0;

      const labelX = cx + radius * 0.62 * Math.cos(midRad);
      const labelY = cy + radius * 0.62 * Math.sin(midRad);
      const labelRot = (startDeg + endDeg) / 2 + 90;

      const isEven = index % 2 === 0;
      return `
        <g class="wheel-slice ${isEven ? 'wheel-slice--a' : 'wheel-slice--b'} ${
          plan.matchCount > 0 ? 'wheel-slice--match' : ''
        }">
          <path d="M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" />
          <text
            x="${labelX.toFixed(1)}"
            y="${labelY.toFixed(1)}"
            transform="rotate(${labelRot.toFixed(1)} ${labelX.toFixed(1)} ${labelY.toFixed(1)})"
            text-anchor="middle"
            dominant-baseline="middle"
            class="wheel-slice__label"
          >
            ${escapeHtml(getSliceShortLabel(plan))}
          </text>
        </g>
      `;
    })
    .join('');

  return `
    <svg class="roulette-svg" viewBox="0 0 260 260" width="260" height="260" aria-hidden="true">
      ${slices}
    </svg>
  `;
}

function renderAddPlanForm(state) {
  if (!showAddForm) return '';

  const moodChips = STATUS_CATALOG.map((status) => {
    const active = newPlanMoods.includes(status.id);
    return `
      <button
        type="button"
        class="plan-mood-chip ${active ? 'is-active' : ''}"
        style="--chip-accent: ${status.token};"
        data-toggle-plan-mood="${status.id}"
        aria-pressed="${active}"
      >
        <span class="plan-mood-chip__dot" aria-hidden="true"></span>
        <span>${status.shortLabel}</span>
      </button>
    `;
  }).join('');

  return `
    <form class="add-plan-card" data-add-plan-form>
      <p class="card-eyebrow">Nuevo plan (${state.roulette.modality === 'distancia' ? 'A distancia' : 'Presencial'})</p>
      <input
        type="text"
        class="add-plan-input"
        maxlength="90"
        placeholder="Ej. Maratón de ramen y peli..."
        value="${escapeHtml(newPlanTitle)}"
        data-new-plan-input
        required
      />
      <div class="add-plan-moods">
        <span class="add-plan-moods__label">Ideal para estado:</span>
        <div class="plan-mood-chips">${moodChips}</div>
      </div>
      <div class="add-plan-actions">
        <button type="button" class="btn-secondary" data-cancel-add-plan>Cancelar</button>
        <button type="submit" class="btn-primary">Guardar plan</button>
      </div>
    </form>
  `;
}

export function renderPlanRouletteModal(state) {
  const isOpen = state.ui.activeOverlay === 'roulette';
  const modality = state.roulette.modality;
  const { plans, calmNeeded, contextLabel } = getFilteredPool(state);
  const aiIdeas = getAiIdeas(state, calmNeeded);

  const aiCardsMarkup = aiIdeas
    .map(
      (idea, idx) => `
        <button type="button" class="ai-idea-card" data-pick-ai="${idx}">
          <div class="ai-idea-card__top">
            <span class="ai-idea-card__tag">${escapeHtml(idea.tag)}</span>
            <span class="ai-idea-card__pick">Elegir</span>
          </div>
          <p class="ai-idea-card__title">${escapeHtml(idea.title)}</p>
          <p class="ai-idea-card__reason">${escapeHtml(idea.reason)}</p>
        </button>
      `
    )
    .join('');

  return `
    <div
      class="overlay-backdrop overlay-backdrop--fullscreen ${isOpen ? 'is-open' : ''}"
      data-overlay="roulette"
      role="dialog"
      aria-modal="true"
      aria-labelledby="roulette-modal-title"
      ${isOpen ? '' : 'aria-hidden="true"'}
    >
      <div class="modal-fullscreen roulette-modal">
        <div class="roulette-modal__header">
          <div>
            <p class="card-eyebrow">Planes inteligentes</p>
            <h2 id="roulette-modal-title" class="roulette-modal__title">Ruleta de planes</h2>
          </div>
          <button type="button" class="icon-btn" data-close-overlay aria-label="Cerrar ruleta de planes">
            ${ICONS.close}
          </button>
        </div>

        <div class="segmented-control" role="tablist" aria-label="Modalidad de plan">
          <button
            type="button"
            class="segmented-control__btn ${modality === 'distancia' ? 'is-active' : ''}"
            data-roulette-modality="distancia"
            role="tab"
            aria-selected="${modality === 'distancia'}"
          >
            A distancia
          </button>
          <button
            type="button"
            class="segmented-control__btn ${modality === 'presencial' ? 'is-active' : ''}"
            data-roulette-modality="presencial"
            role="tab"
            aria-selected="${modality === 'presencial'}"
          >
            Presencial
          </button>
        </div>

        <div class="roulette-context-row">
          <div class="roulette-context-pill">
            <span class="roulette-context-pill__dot" aria-hidden="true"></span>
            <span>${escapeHtml(contextLabel)}</span>
          </div>
          <button
            type="button"
            class="add-plan-trigger ${showAddForm ? 'is-active' : ''}"
            data-toggle-add-plan
            aria-label="Agregar nuevo plan"
          >
            ${ICONS.plus}
          </button>
        </div>

        <div class="roulette-scroll-body">
          ${renderAddPlanForm(state)}

          ${
            resultPlan
              ? `
                <section class="roulette-result-card" aria-live="polite">
                  <span class="roulette-result-card__badge">Plan elegido · ${escapeHtml(resultPlan.tag || 'Recomendado')}</span>
                  <h3 class="roulette-result-card__title">${escapeHtml(resultPlan.title)}</h3>
                  ${
                    resultPlan.reason
                      ? `<p class="roulette-result-card__reason">${escapeHtml(resultPlan.reason)}</p>`
                      : `<p class="roulette-result-card__reason">Modalidad: ${
                          modality === 'distancia' ? 'A distancia' : 'Presencial'
                        }</p>`
                  }
                  <div class="roulette-result-card__actions">
                    <button type="button" class="btn-primary" data-roulette-accept>
                      ${ICONS.check}
                      <span>Aceptar plan</span>
                    </button>
                    <button type="button" class="btn-secondary" data-roulette-reset>
                      ${ICONS.refresh}
                      <span>Girar de nuevo</span>
                    </button>
                  </div>
                </section>
              `
              : `
                <div class="wheel-stage">
                  <div class="wheel-pointer" aria-hidden="true"></div>
                  <div
                    class="wheel-disc ${isSpinning ? 'is-spinning' : ''}"
                    data-wheel-disc
                    style="transform: rotate(${wheelRotation}deg);"
                  >
                    ${buildWheelSvg(plans)}
                  </div>
                  <button
                    type="button"
                    class="wheel-center-btn"
                    data-roulette-spin
                    ${isSpinning || plans.length === 0 ? 'disabled' : ''}
                  >
                    ${isSpinning ? '...' : 'Girar'}
                  </button>
                </div>
              `
          }

          <div class="ai-surprise-block">
            <button
              type="button"
              class="btn-secondary ai-surprise-btn ${showAiSuggestions ? 'is-active' : ''}"
              data-roulette-ai
            >
              ${ICONS.sparkles}
              <span>Sorpréndenos (IA)</span>
            </button>

            ${
              showAiSuggestions
                ? `<div class="ai-ideas-list" aria-live="polite">${aiCardsMarkup}</div>`
                : ''
            }
          </div>
        </div>
      </div>
    </div>
  `;
}

export function bindPlanRouletteEvents(container, rerender) {
  container.addEventListener('input', (event) => {
    const input = event.target.closest('[data-new-plan-input]');
    if (!input) return;
    newPlanTitle = input.value;
  });

  container.addEventListener('submit', async (event) => {
    const form = event.target.closest('[data-add-plan-form]');
    if (!form) return;
    event.preventDefault();

    const state = getAppState();
    const title = newPlanTitle.trim();
    if (!title) {
      showToast('Escribe el nombre del plan');
      return;
    }

    const moodTags =
      newPlanMoods.length > 0 ? [...newPlanMoods] : [state.partner.status, state.me.status];

    triggerLevelHaptic(1);
    showAddForm = false;
    newPlanTitle = '';
    newPlanMoods = [];
    await addRoulettePlan({
      title,
      modality: state.roulette.modality,
      moodTags: Array.from(new Set(moodTags)),
    });
    showToast('Plan guardado en la ruleta');
  });

  container.addEventListener('click', (event) => {
    const overlay = event.target.closest('[data-overlay="roulette"]');
    if (!overlay) return;

    if (event.target.closest('[data-close-overlay]')) {
      isSpinning = false;
      showAddForm = false;
      closeOverlay();
      return;
    }

    if (event.target.closest('[data-toggle-add-plan]')) {
      const state = getAppState();
      showAddForm = !showAddForm;
      if (showAddForm && newPlanMoods.length === 0) {
        newPlanMoods = Array.from(new Set([state.partner.status, state.me.status]));
      }
      triggerSelectionHaptic();
      rerender();
      return;
    }

    if (event.target.closest('[data-cancel-add-plan]')) {
      showAddForm = false;
      newPlanTitle = '';
      rerender();
      return;
    }

    const moodBtn = event.target.closest('[data-toggle-plan-mood]');
    if (moodBtn) {
      const id = moodBtn.dataset.togglePlanMood;
      if (newPlanMoods.includes(id)) {
        newPlanMoods = newPlanMoods.filter((m) => m !== id);
      } else {
        newPlanMoods = [...newPlanMoods, id];
      }
      triggerSelectionHaptic();
      rerender();
      return;
    }

    const modalityBtn = event.target.closest('[data-roulette-modality]');
    if (modalityBtn) {
      if (isSpinning) return;
      resultPlan = null;
      showAiSuggestions = false;
      triggerSelectionHaptic();
      setRouletteModality(modalityBtn.dataset.rouletteModality);
      return;
    }

    if (event.target.closest('[data-roulette-spin]')) {
      if (isSpinning) return;
      const state = getAppState();
      const { plans } = getFilteredPool(state);
      if (!plans.length) {
        showToast('Agrega al menos un plan para girar');
        return;
      }

      // Priorizar planes que coinciden con el estado actual de ambos (`mood_tags`)
      const matchingIndices = plans
        .map((p, i) => (p.matchCount > 0 ? i : -1))
        .filter((i) => i >= 0);
      const poolIndices =
        matchingIndices.length > 0 ? matchingIndices : plans.map((_, i) => i);

      const chosenIndex =
        poolIndices[Math.floor(Math.random() * poolIndices.length)] ?? 0;

      const sliceAngle = 360 / plans.length;
      const targetAngle = 360 - (chosenIndex * sliceAngle + sliceAngle / 2);
      const extraSpins = 4 * 360;
      const normalizedBase = wheelRotation - (wheelRotation % 360);
      wheelRotation = normalizedBase + extraSpins + targetAngle;

      isSpinning = true;
      showAiSuggestions = false;
      triggerSelectionHaptic();

      const disc = overlay.querySelector('[data-wheel-disc]');
      const spinBtn = overlay.querySelector('[data-roulette-spin]');
      const aiList = overlay.querySelector('.ai-ideas-list');
      if (aiList) aiList.remove();

      if (spinBtn) {
        spinBtn.disabled = true;
        spinBtn.textContent = '...';
      }
      if (disc) {
        disc.classList.add('is-spinning');
        disc.style.transform = `rotate(${wheelRotation}deg)`;
      } else {
        rerender();
      }

      setTimeout(() => {
        isSpinning = false;
        resultPlan = plans[chosenIndex];
        triggerLevelHaptic(2);
        rerender();
      }, 3450);
      return;
    }

    if (event.target.closest('[data-roulette-ai]')) {
      triggerSelectionHaptic();
      showAiSuggestions = !showAiSuggestions;
      rerender();
      return;
    }

    const aiPickBtn = event.target.closest('[data-pick-ai]');
    if (aiPickBtn) {
      const idx = Number(aiPickBtn.dataset.pickAi);
      const state = getAppState();
      const { calmNeeded } = getFilteredPool(state);
      const ideas = getAiIdeas(state, calmNeeded);
      const picked = ideas[idx];
      if (!picked) return;
      resultPlan = picked;
      showAiSuggestions = false;
      triggerLevelHaptic(1);
      rerender();
      return;
    }

    if (event.target.closest('[data-roulette-accept]')) {
      if (!resultPlan) return;
      triggerLevelHaptic(2);
      acceptRoulettePlan(resultPlan);
      const title = resultPlan.title;
      resultPlan = null;
      closeOverlay();
      showToast(`Plan aceptado: ${title}`);
      return;
    }

    if (event.target.closest('[data-roulette-reset]')) {
      resultPlan = null;
      triggerSelectionHaptic();
      rerender();
    }
  });
}
