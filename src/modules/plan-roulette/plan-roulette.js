import './plan-roulette.css';
import { ICONS } from '../../core/icons.js';
import {
  STATUS_CATALOG,
  acceptRoulettePlan,
  addRoulettePlan,
  closeOverlay,
  fetchAISurprisePlans,
  getAppState,
  getStatusMeta,
  setRouletteModality,
  showToast,
  updateMyPreferences,
} from '../../core/store.js';
import { triggerLevelHaptic, triggerSelectionHaptic } from '../../native/haptics.js';

const PRESET_INTERESTS = [
  'Cafeterías',
  'Museos',
  'Cine/Series',
  'Videojuegos',
  'Cocinar',
  'Aire libre',
  'Conciertos',
  'Juegos de mesa',
];

const BUDGET_OPTIONS = ['Bajo', 'Medio', 'Flexible'];

let wheelRotation = 0;
let isSpinning = false;
let resultPlan = null;

// AI Surprise state
let aiLoading = false;
let aiPlans = [];
let aiSavedIndices = new Set();

// Add Plan form state
let showAddForm = false;
let newPlanTitle = '';
let newPlanMoods = [];

// Preferences setup / edit state
let prefsEditorOpen = false;
let prefsSkippedSession = false;
let prefsDraftInitialized = false;
let locatingCity = false;
let savingPrefs = false;
let customInterestInput = '';
let prefsDraft = {
  city: '',
  interests: [],
  favorite_food: '',
  budget: 'Medio',
  avoid: '',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hasUserPreferences(prefs) {
  if (!prefs || typeof prefs !== 'object') return false;
  return Boolean(
    (typeof prefs.city === 'string' && prefs.city.trim()) ||
      (Array.isArray(prefs.interests) && prefs.interests.length > 0) ||
      (typeof prefs.favorite_food === 'string' && prefs.favorite_food.trim()) ||
      (typeof prefs.budget === 'string' && prefs.budget.trim()) ||
      (typeof prefs.avoid === 'string' && prefs.avoid.trim())
  );
}

function hydratePrefsDraftFromState(state) {
  const saved = state.me.preferences || {};
  prefsDraft = {
    city: typeof saved.city === 'string' ? saved.city : '',
    interests: Array.isArray(saved.interests) ? [...saved.interests] : [],
    favorite_food: typeof saved.favorite_food === 'string' ? saved.favorite_food : '',
    budget: BUDGET_OPTIONS.includes(saved.budget) ? saved.budget : 'Medio',
    avoid: typeof saved.avoid === 'string' ? saved.avoid : '',
  };
  customInterestInput = '';
  prefsDraftInitialized = true;
}

/**
 * Detecta la ciudad actual usando geolocalización del navegador + BigDataCloud reverse geocode.
 * Retorna `"${city}, ${principalSubdivision}"` o `null` de forma silenciosa si se niega el permiso.
 */
export async function detectCurrentCity() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return null;
  }

  try {
    const coords = await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve(pos.coords),
        (err) => reject(err),
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
      );
    });

    const lat = coords.latitude;
    const lon = coords.longitude;
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(lon)}&localityLanguage=es`;

    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();

    const city = String(data?.city || data?.locality || '').trim();
    const subdivision = String(data?.principalSubdivision || '').trim();
    if (city && subdivision && city !== subdivision) {
      return `${city}, ${subdivision}`;
    }
    return city || subdivision || null;
  } catch {
    return null;
  }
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

  const sourcePlans = state.roulette.plans.filter((p) => p.modality === modality);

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

  prioritized.sort((a, b) => b.matchCount - a.matchCount);

  const matchingCount = prioritized.filter((p) => p.matchCount > 0).length;
  const contextLabel =
    matchingCount > 0
      ? `Priorizando ${matchingCount} ${matchingCount === 1 ? 'plan ideal' : 'planes ideales'} para ${partnerMeta.shortLabel} / ${myMeta.shortLabel}`
      : `Planes ${modality === 'distancia' ? 'a distancia' : 'presenciales'} (${prioritized.length})`;

  return {
    plans: prioritized,
    contextLabel,
  };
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

function renderPreferencesSetupView(state, isFirstTime) {
  const allInterests = Array.from(new Set([...PRESET_INTERESTS, ...prefsDraft.interests]));

  const interestChips = allInterests
    .map((label) => {
      const active = prefsDraft.interests.includes(label);
      return `
        <button
          type="button"
          class="prefs-chip ${active ? 'is-active' : ''}"
          data-prefs-interest="${escapeHtml(label)}"
          aria-pressed="${active}"
        >
          ${escapeHtml(label)}
        </button>
      `;
    })
    .join('');

  const budgetButtons = BUDGET_OPTIONS.map((option) => {
    const active = prefsDraft.budget === option;
    return `
      <button
        type="button"
        class="prefs-budget-btn ${active ? 'is-active' : ''}"
        data-prefs-budget="${option}"
        aria-pressed="${active}"
      >
        ${option}
      </button>
    `;
  }).join('');

  return `
    <form class="prefs-setup-form" data-prefs-form>
      <div class="prefs-setup__intro">
        <p class="card-eyebrow">${isFirstTime ? 'Personalización rápida' : 'Mis gustos'}</p>
        <h3 class="prefs-setup__title">Afina tus recomendaciones IA</h3>
        <p class="prefs-setup__sub">
          Usaremos tu ciudad y gustos para sugerir planes reales adaptados a ambos.
        </p>
      </div>

      <div class="prefs-field">
        <label for="prefs-city-input" class="prefs-label">Ciudad</label>
        <div class="prefs-city-row">
          <input
            id="prefs-city-input"
            type="text"
            class="add-plan-input"
            placeholder="Ej. Ciudad de México, CDMX"
            value="${escapeHtml(prefsDraft.city)}"
            data-prefs-input="city"
          />
          <button
            type="button"
            class="btn-secondary prefs-locate-btn"
            data-prefs-locate
            ${locatingCity ? 'disabled' : ''}
          >
            ${locatingCity ? 'Ubicando...' : 'Usar mi ubicación'}
          </button>
        </div>
      </div>

      <div class="prefs-field">
        <span class="prefs-label">Intereses</span>
        <div class="prefs-chips-wrap">${interestChips}</div>
        <div class="prefs-custom-row">
          <input
            type="text"
            class="add-plan-input"
            maxlength="32"
            placeholder="Otro interés..."
            value="${escapeHtml(customInterestInput)}"
            data-prefs-custom-interest
          />
          <button type="button" class="btn-secondary prefs-add-interest-btn" data-prefs-add-interest>
            Añadir
          </button>
        </div>
      </div>

      <div class="prefs-field">
        <label for="prefs-food-input" class="prefs-label">Comida favorita</label>
        <input
          id="prefs-food-input"
          type="text"
          class="add-plan-input"
          placeholder="Ej. ramen, tacos, sushi, pan dulce"
          value="${escapeHtml(prefsDraft.favorite_food)}"
          data-prefs-input="favorite_food"
        />
      </div>

      <div class="prefs-field">
        <span class="prefs-label">Presupuesto</span>
        <div class="prefs-budget-row">${budgetButtons}</div>
      </div>

      <div class="prefs-field">
        <label for="prefs-avoid-input" class="prefs-label">Evitar (opcional)</label>
        <input
          id="prefs-avoid-input"
          type="text"
          class="add-plan-input"
          placeholder="Ej. lugares muy ruidosos, terror..."
          value="${escapeHtml(prefsDraft.avoid)}"
          data-prefs-input="avoid"
        />
      </div>

      <div class="prefs-actions">
        <button type="button" class="btn-secondary" data-prefs-cancel>
          ${isFirstTime ? 'Ahora no' : 'Volver'}
        </button>
        <button type="submit" class="btn-primary" ${savingPrefs ? 'disabled' : ''}>
          ${savingPrefs ? 'Guardando...' : 'Guardar gustos'}
        </button>
      </div>
    </form>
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

function renderAiCards() {
  if (!aiPlans.length) return '';

  const cards = aiPlans
    .map((idea, idx) => {
      const isSaved = aiSavedIndices.has(idx);
      return `
        <article class="ai-idea-card">
          <div class="ai-idea-card__top">
            <span class="ai-idea-card__tag">IA · ${escapeHtml(idea.estimated_time || '1 h')}</span>
            <button type="button" class="ai-idea-card__pick-btn" data-pick-ai="${idx}">
              Elegir
            </button>
          </div>
          <p class="ai-idea-card__title">${escapeHtml(idea.title)}</p>
          <p class="ai-idea-card__reason">${escapeHtml(idea.description)}</p>
          <div class="ai-idea-card__footer">
            <button
              type="button"
              class="ai-save-btn ${isSaved ? 'is-saved' : ''}"
              data-save-ai="${idx}"
              ${isSaved ? 'disabled' : ''}
            >
              ${isSaved ? ICONS.check : ICONS.plus}
              <span>${isSaved ? 'Guardado en ruleta' : 'Guardar en ruleta'}</span>
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  return `<div class="ai-ideas-list" aria-live="polite">${cards}</div>`;
}

export function renderPlanRouletteModal(state) {
  const isOpen = state.ui.activeOverlay === 'roulette';
  const modality = state.roulette.modality;
  const { plans, contextLabel } = getFilteredPool(state);

  const hasPrefs = hasUserPreferences(state.me.preferences);
  const showingPrefs = isOpen && (prefsEditorOpen || (!hasPrefs && !prefsSkippedSession));

  if (showingPrefs && !prefsDraftInitialized) {
    hydratePrefsDraftFromState(state);
  }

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

          <div class="roulette-header__actions">
            <button
              type="button"
              class="roulette-prefs-pill ${showingPrefs ? 'is-active' : ''}"
              data-open-prefs
              aria-pressed="${showingPrefs}"
            >
              ${ICONS.sliders}
              <span>Mis gustos</span>
            </button>
            <button type="button" class="icon-btn" data-close-overlay aria-label="Cerrar ruleta de planes">
              ${ICONS.close}
            </button>
          </div>
        </div>

        ${
          showingPrefs
            ? `
              <div class="roulette-scroll-body">
                ${renderPreferencesSetupView(state, !hasPrefs)}
              </div>
            `
            : `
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
                    class="btn-secondary ai-surprise-btn ${aiPlans.length > 0 ? 'is-active' : ''}"
                    data-roulette-ai
                    ${aiLoading ? 'disabled' : ''}
                  >
                    ${ICONS.sparkles}
                    <span>${aiLoading ? 'Buscando ideas con IA...' : 'Sorpréndenos (IA)'}</span>
                  </button>

                  ${renderAiCards()}
                </div>
              </div>
            `
        }
      </div>
    </div>
  `;
}

export function bindPlanRouletteEvents(container, rerender) {
  container.addEventListener('input', (event) => {
    const planInput = event.target.closest('[data-new-plan-input]');
    if (planInput) {
      newPlanTitle = planInput.value;
      return;
    }

    const prefField = event.target.closest('[data-prefs-input]');
    if (prefField) {
      const key = prefField.dataset.prefsInput;
      prefsDraft[key] = prefField.value;
      return;
    }

    const customInterest = event.target.closest('[data-prefs-custom-interest]');
    if (customInterest) {
      customInterestInput = customInterest.value;
    }
  });

  container.addEventListener('submit', async (event) => {
    const prefsForm = event.target.closest('[data-prefs-form]');
    if (prefsForm) {
      event.preventDefault();
      if (savingPrefs) return;

      const trimmedCustom = customInterestInput.trim();
      const nextInterests = trimmedCustom
        ? Array.from(new Set([...prefsDraft.interests, trimmedCustom]))
        : [...prefsDraft.interests];

      const payload = {
        city: prefsDraft.city.trim(),
        interests: nextInterests,
        favorite_food: prefsDraft.favorite_food.trim(),
        budget: prefsDraft.budget,
        avoid: prefsDraft.avoid.trim(),
      };

      savingPrefs = true;
      rerender();

      const res = await updateMyPreferences(payload);
      savingPrefs = false;
      prefsEditorOpen = false;
      prefsDraftInitialized = false;
      customInterestInput = '';

      if (res?.ok) {
        triggerLevelHaptic(1);
        showToast('Gustos guardados para tus planes IA');
      } else {
        showToast('No se pudieron guardar tus gustos');
      }
      rerender();
      return;
    }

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
      isAiGenerated: false,
    });
    showToast('Plan guardado en la ruleta');
  });

  container.addEventListener('click', async (event) => {
    const overlay = event.target.closest('[data-overlay="roulette"]');
    if (!overlay) return;

    if (event.target.closest('[data-close-overlay]')) {
      isSpinning = false;
      showAddForm = false;
      prefsEditorOpen = false;
      prefsDraftInitialized = false;
      closeOverlay();
      return;
    }

    if (event.target.closest('[data-open-prefs]')) {
      const state = getAppState();
      const currentlyShowing =
        prefsEditorOpen || (!hasUserPreferences(state.me.preferences) && !prefsSkippedSession);
      if (currentlyShowing) {
        prefsEditorOpen = false;
        prefsSkippedSession = true;
      } else {
        hydratePrefsDraftFromState(state);
        prefsEditorOpen = true;
      }
      triggerSelectionHaptic();
      rerender();
      return;
    }

    if (event.target.closest('[data-prefs-cancel]')) {
      prefsEditorOpen = false;
      prefsSkippedSession = true;
      prefsDraftInitialized = false;
      triggerSelectionHaptic();
      rerender();
      return;
    }

    if (event.target.closest('[data-prefs-locate]')) {
      if (locatingCity) return;
      locatingCity = true;
      triggerSelectionHaptic();
      rerender();

      const detected = await detectCurrentCity();
      locatingCity = false;
      if (detected) {
        prefsDraft.city = detected;
        showToast(`Ubicación detectada: ${detected}`);
      } else {
        showToast('No se pudo obtener tu ubicación · escríbela manualmente');
      }
      rerender();
      return;
    }

    const interestBtn = event.target.closest('[data-prefs-interest]');
    if (interestBtn) {
      const label = interestBtn.dataset.prefsInterest;
      if (prefsDraft.interests.includes(label)) {
        prefsDraft.interests = prefsDraft.interests.filter((i) => i !== label);
      } else {
        prefsDraft.interests = [...prefsDraft.interests, label];
      }
      triggerSelectionHaptic();
      rerender();
      return;
    }

    if (event.target.closest('[data-prefs-add-interest]')) {
      const custom = customInterestInput.trim();
      if (!custom) return;
      if (!prefsDraft.interests.includes(custom)) {
        prefsDraft.interests = [...prefsDraft.interests, custom];
      }
      customInterestInput = '';
      triggerSelectionHaptic();
      rerender();
      return;
    }

    const budgetBtn = event.target.closest('[data-prefs-budget]');
    if (budgetBtn) {
      prefsDraft.budget = budgetBtn.dataset.prefsBudget;
      triggerSelectionHaptic();
      rerender();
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
      aiPlans = [];
      aiSavedIndices = new Set();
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
      aiPlans = [];
      aiSavedIndices = new Set();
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
      if (aiLoading) return;
      const state = getAppState();
      aiLoading = true;
      aiPlans = [];
      aiSavedIndices = new Set();
      triggerSelectionHaptic();
      rerender();

      const { plans: generated, error } = await fetchAISurprisePlans(state.roulette.modality);
      aiLoading = false;

      if (error || !generated.length) {
        showToast('No se pudieron generar sugerencias IA ahora');
        rerender();
        return;
      }

      aiPlans = generated.slice(0, 3);
      triggerLevelHaptic(1);
      rerender();
      return;
    }

    const aiSaveBtn = event.target.closest('[data-save-ai]');
    if (aiSaveBtn) {
      const idx = Number(aiSaveBtn.dataset.saveAi);
      const idea = aiPlans[idx];
      if (!idea || aiSavedIndices.has(idx)) return;

      const state = getAppState();
      aiSavedIndices.add(idx);
      triggerLevelHaptic(1);
      rerender();

      await addRoulettePlan({
        title: idea.title,
        modality: state.roulette.modality,
        moodTags: Array.from(new Set([state.partner.status, state.me.status])),
        isAiGenerated: true,
      });
      showToast('Sugerencia IA guardada en tu ruleta');
      return;
    }

    const aiPickBtn = event.target.closest('[data-pick-ai]');
    if (aiPickBtn) {
      const idx = Number(aiPickBtn.dataset.pickAi);
      const picked = aiPlans[idx];
      if (!picked) return;
      resultPlan = {
        title: picked.title,
        reason: picked.description,
        tag: `IA · ${picked.estimated_time || '1 h'}`,
      };
      aiPlans = [];
      aiSavedIndices = new Set();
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
