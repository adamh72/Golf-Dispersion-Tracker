import {
  COURSES,
  WIND_CONDITIONS,
  INTENDED_SHAPES,
  START_LINES,
  CURVES_SHOT_1,
  CURVES_SHOT_2,
  STRIKE_SHOT_1,
  STRIKE_SHOT_2,
  SHOT_1_OUTCOMES,
  SHOT_2_LIES,
  SHOT_2_INTENTS,
  SHOT_2_OUTCOMES_APPROACH,
  SHOT_2_OUTCOMES_LAYUP,
  mapShot1OutcomeToShot2Lie,
  suggestShot2Intent,
  deriveBallFlight
} from './data.js';

import {
  loadDB,
  saveDB,
  getSavedTheme,
  setSavedTheme,
  startNewRound,
  getActiveRound,
  finishActiveRound,
  resumeRound,
  deleteRound,
  upsertShot,
  deleteShot,
  setHoleScore,
  addBagConfig,
  deleteBagConfig,
  addClub,
  removeClub,
  exportToCSV,
  exportToJSON,
  importFromJSON,
  loadDemoRounds,
  clearDemoRounds
} from './storage.js';

import {
  filterShots,
  computeSummaryKPIs,
  computeMissMatrix,
  computeCascadeRates,
  computeIronComparison,
  computeConfigComparison,
  computeBeerwahHoleBreakdown
} from './analytics.js';

// --- Global UI State ---
let db = loadDB();
let currentTab = 'round';
let expandedRoundId = null;

// New Round Setup Form State
let newRoundForm = {
  teeColour: 'Blue',
  configId: db.bag_configs[db.bag_configs.length - 1]?.config_id || '',
  conditions: 'Calm',
  playedDate: new Date().toISOString().slice(0, 10)
};

// Active Shot Draft State (synced when switching hole/shot)
let draft = createEmptyDraft();

// Analytics UI Filter State
let analyticsFilters = {
  configId: 'ALL',
  teeColour: 'ALL',
  shotNumber: 'ALL',
  matrixClub: 'ALL',
  compareA: db.bag_configs[0]?.config_id || '',
  compareB: db.bag_configs[1]?.config_id || db.bag_configs[0]?.config_id || ''
};

function createEmptyDraft() {
  return {
    club: '',
    starting_lie: 'Tee',
    lie_auto_filled: false,
    shot_intent: 'Tee Shot',
    intended_shape: 'Straight',
    start_line: '',
    curve: '',
    strike_quality: 'Flush',
    outcome: '',
    short_sided: false,
    penalty_strokes: 0
  };
}

// --- Utilities ---
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2400);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const icon = document.getElementById('theme-icon');
  const meta = document.getElementById('meta-theme-color');
  if (icon) icon.textContent = theme === 'dark' ? '☀️' : '🌙';
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0B1110' : '#14532D');
  setSavedTheme(theme);
}

function getHoleInfo(holeNumber) {
  return COURSES.beerwah.holes[holeNumber - 1];
}

function getShot(roundId, holeNumber, shotNumber) {
  return db.shots.find(
    (s) => s.round_id === roundId && s.hole_number === holeNumber && s.shot_number === shotNumber
  ) || null;
}

function syncDraftFromActiveState() {
  const round = getActiveRound(db);
  if (!round) return;
  const hole = getHoleInfo(db.activeHole);
  if (hole.par === 3 && db.activeShotNum === 2) {
    db.activeShotNum = 1;
  }

  const existing = getShot(round.round_id, db.activeHole, db.activeShotNum);
  if (existing) {
    draft = {
      club: existing.club,
      starting_lie: existing.starting_lie,
      lie_auto_filled: false,
      shot_intent: existing.shot_intent,
      intended_shape: existing.intended_shape || 'Straight',
      start_line: existing.start_line,
      curve: existing.curve,
      strike_quality: existing.strike_quality || 'Flush',
      outcome: existing.outcome,
      short_sided: Boolean(existing.short_sided),
      penalty_strokes: Number(existing.penalty_strokes || 0)
    };
    return;
  }

  // Fresh draft
  draft = createEmptyDraft();
  if (db.activeShotNum === 1) {
    draft.starting_lie = 'Tee';
    draft.shot_intent = 'Tee Shot';
  } else {
    const shot1 = getShot(round.round_id, db.activeHole, 1);
    const autoLie = shot1 ? mapShot1OutcomeToShot2Lie(shot1.outcome) : 'Fairway';
    draft.starting_lie = autoLie;
    draft.lie_auto_filled = Boolean(shot1);
    draft.shot_intent = suggestShot2Intent(hole.par, autoLie);
  }
}

function updateHeaderSubtitle() {
  const sub = document.getElementById('header-subtitle');
  if (!sub) return;
  const round = getActiveRound(db);
  if (round) {
    const cfg = db.bag_configs.find((c) => c.config_id === round.config_id);
    sub.textContent = `${round.tee_colour} Tees • ${cfg ? cfg.name : 'Default'} • Hole ${db.activeHole}/18`;
  } else {
    sub.textContent = `Beerwah Golf Club • ${db.rounds.length} Round${db.rounds.length === 1 ? '' : 's'} Logged`;
  }
}

// --- Rendering Root ---
function render() {
  updateHeaderSubtitle();
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === currentTab);
  });

  const main = document.getElementById('main-content');
  if (!main) return;

  if (currentTab === 'round') {
    const active = getActiveRound(db);
    main.innerHTML = active ? renderActiveRound(active) : renderStartRound();
    if (active) {
      // Scroll active hole pill into view smoothly
      const activePill = main.querySelector('.hole-pill.active');
      if (activePill) activePill.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
    }
  } else if (currentTab === 'analytics') {
    main.innerHTML = renderAnalytics();
  } else if (currentTab === 'history') {
    main.innerHTML = renderHistory();
  } else if (currentTab === 'setup') {
    main.innerHTML = renderSetup();
  }
}

// ============================================================================
// 1. ROUND TAB — START ROUND & ACTIVE LOGGER
// ============================================================================
function renderStartRound() {
  const blue = COURSES.beerwah.tees.Blue;
  const white = COURSES.beerwah.tees.White;
  const hasDemo = db.rounds.some((r) => r.is_demo);

  if (!db.bag_configs.some((c) => c.config_id === newRoundForm.configId)) {
    newRoundForm.configId = db.bag_configs[0]?.config_id || '';
  }

  return `
    <section class="view-stack">
      <div class="card hero-card">
        <div class="hero-badge">Beerwah Golf Club • Sunshine Coast</div>
        <h2 class="section-title">Start New Round</h2>
        <p class="muted-text">Track Tee Shots on all 18 holes &amp; 2nd Shots on Par 4s &amp; 5s. Tap-only, zero typing.</p>

        <div class="field-group">
          <label class="field-label">Select Tees</label>
          <div class="tee-grid">
            <button type="button" class="tee-card ${newRoundForm.teeColour === 'Blue' ? 'selected' : ''}" data-action="set-new-tee" data-value="Blue">
              <span class="tee-dot tee-blue"></span>
              <div class="tee-card-body">
                <strong>Blue Tees</strong>
                <span>${blue.totalMetres.toLocaleString()} m • Slope ${blue.slope}</span>
              </div>
            </button>
            <button type="button" class="tee-card ${newRoundForm.teeColour === 'White' ? 'selected' : ''}" data-action="set-new-tee" data-value="White">
              <span class="tee-dot tee-white"></span>
              <div class="tee-card-body">
                <strong>White Tees</strong>
                <span>${white.totalMetres.toLocaleString()} m • Slope ${white.slope}</span>
              </div>
            </button>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">Bag / Grip Config Tag</label>
          <div class="pill-wrap">
            ${db.bag_configs.map((cfg) => `
              <button type="button" class="pill ${newRoundForm.configId === cfg.config_id ? 'selected' : ''}" data-action="set-new-config" data-value="${esc(cfg.config_id)}">
                ${esc(cfg.name)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">Wind / Conditions</label>
          <div class="pill-wrap">
            ${WIND_CONDITIONS.map((w) => `
              <button type="button" class="pill ${newRoundForm.conditions === w ? 'selected' : ''}" data-action="set-new-wind" data-value="${esc(w)}">
                ${esc(w)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="field-group">
          <label class="field-label" for="new-round-date">Date</label>
          <input id="new-round-date" type="date" class="text-input" value="${esc(newRoundForm.playedDate)}" data-action="set-new-date" />
        </div>

        <button type="button" class="btn-primary btn-lg" data-action="start-round">
          🏌️ Start Round (${esc(newRoundForm.teeColour)} Tees)
        </button>
      </div>

      ${db.rounds.length === 0 ? `
        <div class="card subtle-card">
          <div class="row-between">
            <div>
              <strong>Want to preview Analytics first?</strong>
              <p class="muted-text small">Load 2 realistic Beerwah rounds (Baseline_MCC vs JMX_Small_Batch1) to explore the Miss Matrix &amp; Cascade charts.</p>
            </div>
            <button type="button" class="btn-secondary" data-action="load-demo">Load Demo</button>
          </div>
        </div>
      ` : hasDemo ? `
        <div class="card subtle-card">
          <div class="row-between">
            <span class="muted-text small">Demo rounds are loaded for previewing analytics.</span>
            <button type="button" class="btn-ghost-danger" data-action="clear-demo">Clear Demo</button>
          </div>
        </div>
      ` : ''}
    </section>
  `;
}

function renderActiveRound(round) {
  const hole = getHoleInfo(db.activeHole);
  const metres = hole[round.tee_colour];
  const isPar3 = hole.par === 3;
  const shot1 = getShot(round.round_id, db.activeHole, 1);
  const shot2 = getShot(round.round_id, db.activeHole, 2);
  const currentSaved = db.activeShotNum === 1 ? shot1 : shot2;
  const holeScore = round.hole_scores ? round.hole_scores[db.activeHole] : null;

  const derived = deriveBallFlight(draft.start_line, draft.curve);
  const curves = db.activeShotNum === 1 ? CURVES_SHOT_1 : CURVES_SHOT_2;
  const strikes = db.activeShotNum === 1 ? STRIKE_SHOT_1 : STRIKE_SHOT_2;

  // Determine available outcomes
  let outcomes = [];
  if (db.activeShotNum === 1) {
    outcomes = SHOT_1_OUTCOMES.filter((o) => (isPar3 ? o.value !== 'Fairway' : !o.par3Only));
  } else {
    outcomes = draft.shot_intent === 'Approach to Green' ? SHOT_2_OUTCOMES_APPROACH : SHOT_2_OUTCOMES_LAYUP;
  }

  // Group clubs for clean visual rows
  const woods = db.clubs.filter((c) => c.group === 'Woods');
  const irons = db.clubs.filter((c) => c.group === 'Irons');
  const wedges = db.clubs.filter((c) => c.group === 'Wedges');

  // Count completed holes
  const roundShots = db.shots.filter((s) => s.round_id === round.round_id);
  const completedCount = COURSES.beerwah.holes.filter((h) => {
    const has1 = roundShots.some((s) => s.hole_number === h.hole && s.shot_number === 1);
    const has2 = roundShots.some((s) => s.hole_number === h.hole && s.shot_number === 2);
    return h.par === 3 ? has1 : has1 && has2;
  }).length;

  const showScoreSection = isPar3 || db.activeShotNum === 2;
  const scoreOptions = [hole.par - 1, hole.par, hole.par + 1, hole.par + 2, hole.par + 3];

  const primaryBtnLabel =
    db.activeShotNum === 1 && !isPar3
      ? 'Save Shot 1 → Shot 2'
      : db.activeHole < 18
        ? `Save & Next Hole (${db.activeHole + 1}) →`
        : 'Save & Finish Round ✓';

  return `
    <section class="view-stack logger-view">
      <!-- Active Round Top Strip -->
      <div class="round-status-bar">
        <div class="status-badges">
          <span class="badge tee-badge-${round.tee_colour.toLowerCase()}">${esc(round.tee_colour)}</span>
          <span class="badge">${esc(round.conditions)}</span>
          <span class="badge muted">${completedCount}/18 holes</span>
        </div>
        <button type="button" class="btn-chip-finish" data-action="finish-round">Finish</button>
      </div>

      <!-- 1-18 Hole Strip -->
      <div class="hole-strip" role="tablist" aria-label="Hole selector">
        ${COURSES.beerwah.holes.map((h) => {
          const h1 = roundShots.some((s) => s.hole_number === h.hole && s.shot_number === 1);
          const h2 = roundShots.some((s) => s.hole_number === h.hole && s.shot_number === 2);
          const full = h.par === 3 ? h1 : h1 && h2;
          const partial = !full && (h1 || h2);
          return `
            <button type="button"
              class="hole-pill ${db.activeHole === h.hole ? 'active' : ''} ${full ? 'done' : partial ? 'partial' : ''}"
              data-action="select-hole" data-hole="${h.hole}">
              <span class="hole-num">${h.hole}</span>
              <span class="hole-par">P${h.par}</span>
            </button>
          `;
        }).join('')}
      </div>

      <!-- Hole Header Card -->
      <div class="hole-hero">
        <button type="button" class="nav-arrow" data-action="prev-hole" ${db.activeHole === 1 ? 'disabled' : ''} aria-label="Previous hole">‹</button>
        <div class="hole-hero-center">
          <div class="hole-hero-title">Hole ${hole.hole} <span class="par-tag">Par ${hole.par}</span></div>
          <div class="hole-hero-meta">${metres} m (${esc(round.tee_colour)}) • SI ${hole.si}</div>
        </div>
        <button type="button" class="nav-arrow" data-action="next-hole" ${db.activeHole === 18 ? 'disabled' : ''} aria-label="Next hole">›</button>
      </div>

      <!-- Shot 1 / Shot 2 Switcher -->
      ${isPar3 ? `
        <div class="shot-tabs single">
          <div class="shot-tab active">
            Shot 1: Par 3 Tee Shot ${shot1 ? '✓' : ''}
          </div>
        </div>
      ` : `
        <div class="shot-tabs">
          <button type="button" class="shot-tab ${db.activeShotNum === 1 ? 'active' : ''}" data-action="select-shot" data-shot="1">
            Shot 1: Tee Shot ${shot1 ? '✓' : ''}
          </button>
          <button type="button" class="shot-tab ${db.activeShotNum === 2 ? 'active' : ''}" data-action="select-shot" data-shot="2">
            Shot 2: 2nd Shot ${shot2 ? '✓' : ''}
          </button>
        </div>
      `}

      <!-- Shot 2 Pre-Shot Situation -->
      ${db.activeShotNum === 2 ? `
        <div class="card compact-card">
          <div class="field-group tight">
            <div class="label-row">
              <label class="field-label">Starting Lie</label>
              ${draft.lie_auto_filled ? '<span class="auto-chip">Auto from Shot 1</span>' : ''}
            </div>
            <div class="pill-wrap">
              ${SHOT_2_LIES.map((lie) => `
                <button type="button" class="pill ${draft.starting_lie === lie ? 'selected' : ''}" data-action="set-draft" data-field="starting_lie" data-value="${esc(lie)}">
                  ${esc(lie)}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="field-group tight">
            <label class="field-label">Shot 2 Intent / Role</label>
            <div class="pill-grid cols-3">
              ${SHOT_2_INTENTS.map((item) => `
                <button type="button" class="pill ${draft.shot_intent === item.value ? 'selected' : ''}" data-action="set-intent" data-value="${esc(item.value)}">
                  ${esc(item.label).replace(' / ', '<br>')}
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      ` : ''}

      <!-- Club Selector -->
      <div class="card compact-card">
        <div class="field-group tight">
          <label class="field-label">Club Used</label>
          ${woods.length ? `
            <div class="club-row">
              ${woods.map((c) => `
                <button type="button" class="pill club-pill ${draft.club === c.name ? 'selected' : ''}" data-action="set-draft" data-field="club" data-value="${esc(c.name)}">
                  ${esc(c.short)}
                </button>
              `).join('')}
            </div>
          ` : ''}
          ${irons.length ? `
            <div class="club-row">
              ${irons.map((c) => `
                <button type="button" class="pill club-pill ${draft.club === c.name ? 'selected' : ''}" data-action="set-draft" data-field="club" data-value="${esc(c.name)}">
                  ${esc(c.short)}
                </button>
              `).join('')}
            </div>
          ` : ''}
          ${wedges.length ? `
            <div class="club-row">
              ${wedges.map((c) => `
                <button type="button" class="pill club-pill ${draft.club === c.name ? 'selected' : ''}" data-action="set-draft" data-field="club" data-value="${esc(c.name)}">
                  ${esc(c.short)}
                </button>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="field-group tight">
          <label class="field-label">Intended Shape</label>
          <div class="pill-grid cols-4">
            ${INTENDED_SHAPES.map((shape) => `
              <button type="button" class="pill sm ${draft.intended_shape === shape ? 'selected' : ''}" data-action="set-draft" data-field="intended_shape" data-value="${esc(shape)}">
                ${esc(shape === 'Layup / Position' ? 'Layup' : shape)}
              </button>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Ball Flight: Start Line + Curve + Derived Diagnostic -->
      <div class="card compact-card">
        <div class="field-group tight">
          <label class="field-label">Start Line (Face Angle)</label>
          <div class="pill-grid cols-3">
            ${START_LINES.map((sl) => `
              <button type="button" class="pill lg tone-${sl.tone} ${draft.start_line === sl.value ? 'selected' : ''}" data-action="set-draft" data-field="start_line" data-value="${esc(sl.value)}">
                ${esc(sl.label)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="field-group tight">
          <label class="field-label">Curve / Shape (Face-to-Path)</label>
          <div class="pill-wrap">
            ${curves.map((cv) => `
              <button type="button" class="pill tone-${cv.tone} ${draft.curve === cv.value ? 'selected' : ''}" data-action="set-draft" data-field="curve" data-value="${esc(cv.value)}">
                ${esc(cv.label)}
              </button>
            `).join('')}
          </div>
        </div>

        ${derived ? `
          <div class="derived-banner tone-${derived.tone}">
            <span class="derived-tag">Auto-Diagnosed</span>
            <strong>${esc(derived.label)}</strong>
          </div>
        ` : `
          <div class="derived-banner empty">
            Tap <strong>Start Line</strong> + <strong>Curve</strong> to auto-diagnose ball flight
          </div>
        `}

        <div class="field-group tight">
          <label class="field-label">Strike Quality</label>
          <div class="pill-wrap">
            ${strikes.map((st) => `
              <button type="button" class="pill tone-${st.tone} ${draft.strike_quality === st.value ? 'selected' : ''}" data-action="set-draft" data-field="strike_quality" data-value="${esc(st.value)}">
                ${esc(st.label)}
              </button>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Outcome / Resting Lie -->
      <div class="card compact-card">
        <div class="field-group tight">
          <label class="field-label">${db.activeShotNum === 1 ? 'Resting Lie / Result' : `Shot 2 Outcome (${draft.shot_intent})`}</label>
          <div class="pill-wrap">
            ${outcomes.map((o) => `
              <button type="button" class="pill tone-${o.tone} ${draft.outcome === o.value ? 'selected' : ''}" data-action="set-outcome" data-value="${esc(o.value)}">
                ${esc(o.label)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="extras-row">
          ${db.activeShotNum === 2 && draft.shot_intent === 'Approach to Green' ? `
            <button type="button" class="pill toggle-pill ${draft.short_sided ? 'selected tone-bad' : ''}" data-action="toggle-short-sided">
              ${draft.short_sided ? '⚠️ Short-Sided: YES' : 'Short-Sided?'}
            </button>
          ` : ''}

          <div class="penalty-group">
            <span class="mini-label">Penalty:</span>
            ${[0, 1, 2].map((p) => `
              <button type="button" class="pill sm ${Number(draft.penalty_strokes) === p ? 'selected' : ''}" data-action="set-draft" data-field="penalty_strokes" data-value="${p}">
                ${p === 0 ? 'None' : `+${p}`}
              </button>
            `).join('')}
          </div>
        </div>

        ${showScoreSection ? `
          <div class="field-group tight score-group">
            <label class="field-label">Hole ${hole.hole} Score (Optional)</label>
            <div class="pill-grid cols-5">
              ${scoreOptions.map((sc) => {
                const diff = sc - hole.par;
                const diffLabel = diff === -1 ? 'Birdie' : diff === 0 ? 'Par' : `+${diff}`;
                return `
                  <button type="button" class="pill sm ${holeScore === sc ? 'selected' : ''}" data-action="set-hole-score" data-value="${sc}">
                    <strong>${sc}</strong><small>${diffLabel}</small>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <!-- Primary Save Action -->
      <div class="action-bar">
        <button type="button" class="btn-primary btn-lg" data-action="save-shot">
          ${esc(primaryBtnLabel)}
        </button>
        ${currentSaved ? `
          <button type="button" class="btn-ghost-danger sm-btn" data-action="delete-current-shot">Clear Shot</button>
        ` : ''}
      </div>
    </section>
  `;
}

// ============================================================================
// 2. ANALYTICS TAB — ALL 4 HIGH-VALUE VIEWS + BEERWAH HOLE BREAKDOWN
// ============================================================================
function renderAnalytics() {
  if (db.shots.length === 0) {
    return `
      <section class="view-stack">
        <div class="card empty-state">
          <div class="empty-icon">📊</div>
          <h3>No Shots Logged Yet</h3>
          <p class="muted-text">Log a round at Beerwah or load the sample rounds to explore your Two-Way Miss Matrix, Cascade Rates, Iron Dispersion, and Grip A/B Comparisons.</p>
          <div class="btn-row">
            <button type="button" class="btn-primary" data-action="go-round">Start a Round</button>
            <button type="button" class="btn-secondary" data-action="load-demo">Load Demo Rounds</button>
          </div>
        </div>
      </section>
    `;
  }

  const filtered = filterShots(db, {
    configId: analyticsFilters.configId,
    teeColour: analyticsFilters.teeColour,
    shotNumber: analyticsFilters.shotNumber
  });
  const kpi = computeSummaryKPIs(filtered);

  // Clubs present in filtered dataset
  const clubsUsed = Array.from(new Set(filtered.map((s) => s.club)));
  const matrixShots =
    analyticsFilters.matrixClub === 'ALL'
      ? filtered
      : filtered.filter((s) => s.club === analyticsFilters.matrixClub);
  const matrix = computeMissMatrix(matrixShots);

  const cascades = computeCascadeRates(db, {
    configId: analyticsFilters.configId,
    teeColour: analyticsFilters.teeColour
  });

  const ironComp = computeIronComparison(db, {
    configId: analyticsFilters.configId,
    teeColour: analyticsFilters.teeColour
  });

  const cfgA = analyticsFilters.compareA || db.bag_configs[0]?.config_id;
  const cfgB = analyticsFilters.compareB || db.bag_configs[1]?.config_id || cfgA;
  const configComp = computeConfigComparison(db, cfgA, cfgB, analyticsFilters.teeColour);

  const holeBreakdown = computeBeerwahHoleBreakdown(db, {
    configId: analyticsFilters.configId,
    teeColour: analyticsFilters.teeColour
  });

  const renderDelta = (valB, valA, higherIsBetter = true) => {
    const diff = valB - valA;
    if (diff === 0) return '<span class="delta neutral">0%</span>';
    const good = higherIsBetter ? diff > 0 : diff < 0;
    return `<span class="delta ${good ? 'good' : 'bad'}">${diff > 0 ? '+' : ''}${diff}%</span>`;
  };

  return `
    <section class="view-stack">
      <!-- Global Filter Bar -->
      <div class="card compact-card">
        <div class="filter-row">
          <div class="filter-item">
            <label class="mini-label">Bag Config</label>
            <select class="select-input" data-action="filter-analytics" data-field="configId">
              <option value="ALL" ${analyticsFilters.configId === 'ALL' ? 'selected' : ''}>All Configs</option>
              ${db.bag_configs.map((c) => `
                <option value="${esc(c.config_id)}" ${analyticsFilters.configId === c.config_id ? 'selected' : ''}>${esc(c.name)}</option>
              `).join('')}
            </select>
          </div>
          <div class="filter-item">
            <label class="mini-label">Beerwah Tee</label>
            <select class="select-input" data-action="filter-analytics" data-field="teeColour">
              <option value="ALL" ${analyticsFilters.teeColour === 'ALL' ? 'selected' : ''}>Blue &amp; White</option>
              <option value="Blue" ${analyticsFilters.teeColour === 'Blue' ? 'selected' : ''}>Blue Tees</option>
              <option value="White" ${analyticsFilters.teeColour === 'White' ? 'selected' : ''}>White Tees</option>
            </select>
          </div>
          <div class="filter-item">
            <label class="mini-label">Shot</label>
            <select class="select-input" data-action="filter-analytics" data-field="shotNumber">
              <option value="ALL" ${analyticsFilters.shotNumber === 'ALL' ? 'selected' : ''}>All Shots</option>
              <option value="1" ${analyticsFilters.shotNumber === '1' ? 'selected' : ''}>Shot 1 (Tee)</option>
              <option value="2" ${analyticsFilters.shotNumber === '2' ? 'selected' : ''}>Shot 2</option>
            </select>
          </div>
        </div>
      </div>

      <!-- KPI Strip -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-value">${kpi.fairwayPct}%</span>
          <span class="kpi-label">Fairways (${kpi.teePar45Count})</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-value">${kpi.girPct}%</span>
          <span class="kpi-label">GIR (${kpi.approachCount})</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-value">${kpi.flushPct}%</span>
          <span class="kpi-label">Flush Strike</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-value ${kpi.pullHookPct > 15 ? 'text-bad' : ''}">${kpi.pullHookPct}%</span>
          <span class="kpi-label">Pull-Hook</span>
        </div>
      </div>

      <!-- VIEW 1: Two-Way Miss Matrix -->
      <div class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">1. Two-Way Miss Matrix</h3>
            <p class="muted-text small">Start Line (rows) × Curve Direction (columns)</p>
          </div>
          ${matrix.isTwoWay ? '<span class="badge bad">⚠️ Two-Way Miss</span>' : '<span class="badge good">Controlled</span>'}
        </div>

        <div class="pill-wrap club-filter-strip">
          <button type="button" class="pill sm ${analyticsFilters.matrixClub === 'ALL' ? 'selected' : ''}" data-action="set-matrix-club" data-value="ALL">All Clubs (${filtered.length})</button>
          ${clubsUsed.map((club) => `
            <button type="button" class="pill sm ${analyticsFilters.matrixClub === club ? 'selected' : ''}" data-action="set-matrix-club" data-value="${esc(club)}">
              ${esc(club)}
            </button>
          `).join('')}
        </div>

        <div class="matrix-wrapper">
          <div class="matrix-grid">
            <div class="matrix-corner">Start \ Curve</div>
            <div class="matrix-col-head">← Hook / Draw</div>
            <div class="matrix-col-head">↑ Straight</div>
            <div class="matrix-col-head">Fade / Slice →</div>

            ${['Left', 'Centre', 'Right'].map((row) => `
              <div class="matrix-row-head">${row}</div>
              ${['Left', 'Straight', 'Right'].map((col) => {
                const cell = matrix.grid[row][col];
                const intensity = matrix.maxCount > 0 ? cell.count / matrix.maxCount : 0;
                const isDanger = (row === 'Left' && col === 'Left') || (row === 'Right' && col === 'Right');
                const isIdeal = row === 'Centre' && (col === 'Straight' || col === 'Left' || col === 'Right');
                const cellClass = cell.count === 0 ? 'empty' : isDanger ? 'danger' : isIdeal ? 'ideal' : 'warn';
                return `
                  <div class="matrix-cell ${cellClass}" style="--heat: ${intensity.toFixed(2)}">
                    <span class="cell-pct">${cell.pct}%</span>
                    <span class="cell-count">${cell.count} shot${cell.count === 1 ? '' : 's'}</span>
                  </div>
                `;
              }).join('')}
            `).join('')}
          </div>
        </div>

        ${matrix.topPattern ? `
          <div class="matrix-footer">
            <span>Dominant flight: <strong>${esc(matrix.topPattern.label)}</strong> (${matrix.topPattern.pct}%)</span>
            <span>Flush: <strong>${matrix.flushPct}%</strong></span>
          </div>
        ` : ''}
      </div>

      <!-- VIEW 2: Tee-to-Shot-2 Cascade Rate -->
      <div class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">2. Tee-to-Shot-2 Cascade Rate</h3>
            <p class="muted-text small">How often each Tee Shot flight leads to a playable 2nd shot vs. forced recovery or penalty</p>
          </div>
        </div>

        ${cascades.length === 0 ? '<p class="muted-text small">No Par 4/5 tee shots in current filter.</p>' : `
          <div class="cascade-list">
            ${cascades.map((c) => `
              <div class="cascade-row">
                <div class="cascade-meta">
                  <strong>${esc(c.label)}</strong>
                  <span class="muted-text small">${c.total} tee shot${c.total === 1 ? '' : 's'} • ${c.playablePct}% playable</span>
                </div>
                <div class="stacked-bar">
                  ${c.playablePct > 0 ? `<div class="bar-seg good" style="width:${c.playablePct}%" title="Playable Approach/Layup: ${c.playablePct}%"></div>` : ''}
                  ${c.recoveryPct > 0 ? `<div class="bar-seg warn" style="width:${c.recoveryPct}%" title="Forced Recovery: ${c.recoveryPct}%"></div>` : ''}
                  ${c.penaltyPct > 0 ? `<div class="bar-seg bad" style="width:${c.penaltyPct}%" title="Penalty/OB: ${c.penaltyPct}%"></div>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
          <div class="legend-row">
            <span><i class="dot good"></i> Playable (Approach/Layup)</span>
            <span><i class="dot warn"></i> Forced Recovery</span>
            <span><i class="dot bad"></i> Penalty / OB</span>
          </div>
        `}
      </div>

      <!-- VIEW 3: Par 3 Tee vs. Fairway Iron Dispersion -->
      <div class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">3. Par 3 Tee vs. Fairway Iron Dispersion</h3>
            <p class="muted-text small">Irons &amp; wedges (5i–56°) off a tee peg vs. off the deck on Par 4/5 approaches</p>
          </div>
        </div>

        <div class="compare-grid">
          <div class="compare-col">
            <div class="compare-head">Par 3 Tee Peg <span class="badge">${ironComp.par3.count} shots</span></div>
            <div class="stat-line"><span>GIR</span><strong>${ironComp.par3.girPct}%</strong></div>
            <div class="stat-line"><span>Flush Strike</span><strong>${ironComp.par3.flushPct}%</strong></div>
            <div class="stat-line"><span>Thin / Fat</span><strong>${ironComp.par3.thinPct}% / ${ironComp.par3.fatPct}%</strong></div>
            <div class="stat-line"><span>Start (L/C/R)</span><strong>${ironComp.par3.startLeftPct}/${ironComp.par3.startCentrePct}/${ironComp.par3.startRightPct}%</strong></div>
          </div>
          <div class="compare-col">
            <div class="compare-head">Par 4/5 Approach <span class="badge">${ironComp.approach.count} shots</span></div>
            <div class="stat-line"><span>GIR</span><strong>${ironComp.approach.girPct}%</strong></div>
            <div class="stat-line"><span>Flush Strike</span><strong>${ironComp.approach.flushPct}%</strong></div>
            <div class="stat-line"><span>Thin / Fat</span><strong>${ironComp.approach.thinPct}% / ${ironComp.approach.fatPct}%</strong></div>
            <div class="stat-line"><span>Start (L/C/R)</span><strong>${ironComp.approach.startLeftPct}/${ironComp.approach.startCentrePct}/${ironComp.approach.startRightPct}%</strong></div>
          </div>
        </div>
      </div>

      <!-- VIEW 4: Before / After Grip & Bag Config Comparison -->
      <div class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">4. Before / After Bag Config Comparison</h3>
            <p class="muted-text small">Compare dispersion shifts across grip or club changes</p>
          </div>
        </div>

        <div class="filter-row two-col">
          <div class="filter-item">
            <label class="mini-label">Baseline (A)</label>
            <select class="select-input" data-action="filter-analytics" data-field="compareA">
              ${db.bag_configs.map((c) => `
                <option value="${esc(c.config_id)}" ${cfgA === c.config_id ? 'selected' : ''}>${esc(c.name)}</option>
              `).join('')}
            </select>
          </div>
          <div class="filter-item">
            <label class="mini-label">Test Config (B)</label>
            <select class="select-input" data-action="filter-analytics" data-field="compareB">
              ${db.bag_configs.map((c) => `
                <option value="${esc(c.config_id)}" ${cfgB === c.config_id ? 'selected' : ''}>${esc(c.name)}</option>
              `).join('')}
            </select>
          </div>
        </div>

        <div class="table-scroll">
        <table class="comp-table">
          <thead>
            <tr>
              <th>Metric</th>
              <th>${esc(configComp.a.config.name)}</th>
              <th>${esc(configComp.b.config.name)}</th>
              <th>Shift</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Shots (Rounds)</td>
              <td>${configComp.a.total} (${configComp.a.roundsCount})</td>
              <td>${configComp.b.total} (${configComp.b.roundsCount})</td>
              <td>—</td>
            </tr>
            <tr>
              <td>Fairways Hit</td>
              <td>${configComp.a.fairwayPct}%</td>
              <td>${configComp.b.fairwayPct}%</td>
              <td>${renderDelta(configComp.b.fairwayPct, configComp.a.fairwayPct, true)}</td>
            </tr>
            <tr>
              <td>GIR %</td>
              <td>${configComp.a.girPct}%</td>
              <td>${configComp.b.girPct}%</td>
              <td>${renderDelta(configComp.b.girPct, configComp.a.girPct, true)}</td>
            </tr>
            <tr>
              <td>Flush Strike</td>
              <td>${configComp.a.flushPct}%</td>
              <td>${configComp.b.flushPct}%</td>
              <td>${renderDelta(configComp.b.flushPct, configComp.a.flushPct, true)}</td>
            </tr>
            <tr>
              <td>Pull-Hook %</td>
              <td>${configComp.a.pullHookPct}%</td>
              <td>${configComp.b.pullHookPct}%</td>
              <td>${renderDelta(configComp.b.pullHookPct, configComp.a.pullHookPct, false)}</td>
            </tr>
            <tr>
              <td>Push-Slice %</td>
              <td>${configComp.a.pushSlicePct}%</td>
              <td>${configComp.b.pushSlicePct}%</td>
              <td>${renderDelta(configComp.b.pushSlicePct, configComp.a.pushSlicePct, false)}</td>
            </tr>
          </tbody>
        </table>
        </div>
      </div>

      <!-- Beerwah Hole-by-Hole Breakdown -->
      <div class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">Beerwah Hole-by-Hole Breakdown</h3>
            <p class="muted-text small">Spot which holes at Beerwah trigger trouble or recoveries</p>
          </div>
        </div>
        <div class="table-scroll">
          <table class="comp-table compact">
            <thead>
              <tr>
                <th>Hole</th>
                <th>Par</th>
                <th>Fwy %</th>
                <th>GIR %</th>
                <th>Trouble</th>
              </tr>
            </thead>
            <tbody>
              ${holeBreakdown.map((h) => `
                <tr>
                  <td><strong>#${h.hole}</strong></td>
                  <td>${h.par}</td>
                  <td>${h.fwyPct === null ? '—' : `${h.fwyPct}%`}</td>
                  <td>${h.loggedRounds ? `${h.girPct}%` : '—'}</td>
                  <td>${h.troubleCount > 0 ? `<span class="badge bad">${h.troubleCount}</span>` : '<span class="muted-text">0</span>'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}

// ============================================================================
// 3. HISTORY TAB
// ============================================================================
function renderHistory() {
  if (db.rounds.length === 0) {
    return `
      <section class="view-stack">
        <div class="card empty-state">
          <div class="empty-icon">📋</div>
          <h3>No Rounds Saved Yet</h3>
          <p class="muted-text">Your completed and in-progress Beerwah rounds will appear here.</p>
          <button type="button" class="btn-primary" data-action="go-round">Start a Round</button>
        </div>
      </section>
    `;
  }

  const configMap = Object.fromEntries(db.bag_configs.map((c) => [c.config_id, c.name]));

  return `
    <section class="view-stack">
      <div class="row-between">
        <h2 class="section-title">Round History (${db.rounds.length})</h2>
        <button type="button" class="btn-secondary sm-btn" data-action="export-csv">⬇ Export CSV</button>
      </div>

      ${db.rounds.map((r) => {
        const shots = db.shots.filter((s) => s.round_id === r.round_id);
        const kpi = computeSummaryKPIs(shots);
        const scores = Object.values(r.hole_scores || {});
        const totalScore = scores.length === 18 ? scores.reduce((a, b) => a + b, 0) : null;
        const isExpanded = expandedRoundId === r.round_id;
        const isActive = db.activeRoundId === r.round_id;

        return `
          <div class="card history-card">
            <div class="row-between">
              <div>
                <div class="history-title">
                  <strong>${esc(r.played_date)}</strong>
                  <span class="badge tee-badge-${r.tee_colour.toLowerCase()}">${esc(r.tee_colour)}</span>
                  ${r.is_demo ? '<span class="badge muted">Demo</span>' : ''}
                  ${isActive ? '<span class="badge good">Active</span>' : ''}
                </div>
                <div class="muted-text small">${esc(configMap[r.config_id] || 'Default')} • ${esc(r.conditions)}</div>
              </div>
              ${totalScore ? `<div class="score-badge">${totalScore}</div>` : ''}
            </div>

            <div class="mini-stats">
              <span>Shots: <strong>${shots.length}</strong></span>
              <span>Fwy: <strong>${kpi.fairwayPct}%</strong></span>
              <span>GIR: <strong>${kpi.girPct}%</strong></span>
              <span>Flush: <strong>${kpi.flushPct}%</strong></span>
            </div>

            <div class="btn-row">
              <button type="button" class="btn-secondary sm-btn" data-action="toggle-expand-round" data-id="${esc(r.round_id)}">
                ${isExpanded ? 'Hide Shots' : 'View Shots'}
              </button>
              <button type="button" class="btn-secondary sm-btn" data-action="resume-round" data-id="${esc(r.round_id)}">
                ${isActive ? 'Open Logger' : 'Resume / Edit'}
              </button>
              <button type="button" class="btn-ghost-danger sm-btn" data-action="delete-round" data-id="${esc(r.round_id)}">
                Delete
              </button>
            </div>

            ${isExpanded ? `
              <div class="shot-log-list">
                ${shots.length === 0 ? '<p class="muted-text small">No shots logged in this round yet.</p>' :
                  shots
                    .slice()
                    .sort((a, b) => a.hole_number - b.hole_number || a.shot_number - b.shot_number)
                    .map((s) => `
                      <div class="shot-log-item">
                        <div class="shot-log-head">
                          <strong>H${s.hole_number} (P${s.par}) • Shot ${s.shot_number}</strong>
                          <span class="badge">${esc(s.club)}</span>
                        </div>
                        <div class="shot-log-body">
                          <span>${esc(s.derived_flight || `${s.start_line} ${s.curve}`)} • ${esc(s.strike_quality)}</span>
                          <strong>${esc(s.outcome)}${s.short_sided ? ' (Short-Sided)' : ''}</strong>
                        </div>
                      </div>
                    `).join('')
                }
              </div>
            ` : ''}
          </div>
        `;
      }).join('')}
    </section>
  `;
}

// ============================================================================
// 4. BAG & SETUP TAB
// ============================================================================
function renderSetup() {
  const hasDemo = db.rounds.some((r) => r.is_demo);

  return `
    <section class="view-stack">
      <!-- Bag / Grip Configs -->
      <div class="card">
        <h3 class="card-title">Bag &amp; Grip Configurations</h3>
        <p class="muted-text small">Tag rounds by grip or shaft setup to A/B test dispersion shifts.</p>

        <div class="config-list">
          ${db.bag_configs.map((c) => `
            <div class="config-item">
              <div>
                <strong>${esc(c.name)}</strong>
                <div class="muted-text small">Since ${esc(c.active_from)}${c.notes ? ` — ${esc(c.notes)}` : ''}</div>
              </div>
              ${db.bag_configs.length > 1 ? `
                <button type="button" class="btn-ghost-danger sm-btn" data-action="delete-config" data-id="${esc(c.config_id)}">Remove</button>
              ` : ''}
            </div>
          `).join('')}
        </div>

        <form id="form-add-config" class="inline-form">
          <input type="text" id="input-config-name" class="text-input" placeholder="Config name (e.g. JMX_Small_FullBag)" required />
          <input type="text" id="input-config-notes" class="text-input" placeholder="Notes (optional)" />
          <button type="submit" class="btn-primary">Add Config</button>
        </form>
      </div>

      <!-- Bag Clubs -->
      <div class="card">
        <h3 class="card-title">Your Bag (${db.clubs.length} Clubs)</h3>
        <p class="muted-text small">Tap × to remove a club, or add a new club below.</p>

        <div class="pill-wrap">
          ${db.clubs.map((c) => `
            <span class="club-chip">
              ${esc(c.name)}
              <button type="button" class="chip-x" data-action="remove-club" data-name="${esc(c.name)}" aria-label="Remove ${esc(c.name)}">×</button>
            </span>
          `).join('')}
        </div>

        <form id="form-add-club" class="inline-form two-part">
          <input type="text" id="input-club-name" class="text-input" placeholder="Club name (e.g. 60° Lob)" required />
          <select id="input-club-group" class="select-input">
            <option value="Woods">Woods / Hybrid</option>
            <option value="Irons">Irons</option>
            <option value="Wedges">Wedges</option>
          </select>
          <button type="submit" class="btn-secondary">Add Club</button>
        </form>
      </div>

      <!-- Data & Export -->
      <div class="card">
        <h3 class="card-title">Data Backup &amp; Export</h3>
        <p class="muted-text small">All data is stored offline on your device. Export CSV for Excel/Sheets/BigQuery or JSON for full backup.</p>

        <div class="btn-stack">
          <button type="button" class="btn-primary" data-action="export-csv">⬇ Export All Shots (CSV)</button>
          <button type="button" class="btn-secondary" data-action="export-json">⬇ Export Full Backup (JSON)</button>
          <label class="btn-secondary file-btn">
            ⬆ Import Backup (JSON)
            <input type="file" id="input-import-json" accept="application/json" hidden />
          </label>
          ${hasDemo ? `
            <button type="button" class="btn-ghost-danger" data-action="clear-demo">Remove Demo Rounds</button>
          ` : `
            <button type="button" class="btn-secondary" data-action="load-demo">Load 2 Sample Beerwah Rounds</button>
          `}
        </div>
      </div>

      <!-- Course Reference -->
      <div class="card">
        <h3 class="card-title">Beerwah Golf Club Scorecard</h3>
        <p class="muted-text small">Blue: 6,086 m (Slope 127) • White: 5,887 m (Slope 125) • Par 72</p>
        <div class="table-scroll">
          <table class="comp-table compact">
            <thead>
              <tr><th>Hole</th><th>Par</th><th>SI</th><th>Blue (m)</th><th>White (m)</th></tr>
            </thead>
            <tbody>
              ${COURSES.beerwah.holes.map((h) => `
                <tr>
                  <td><strong>${h.hole}</strong></td>
                  <td>${h.par}</td>
                  <td>${h.si}</td>
                  <td>${h.Blue}</td>
                  <td>${h.White}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}

// ============================================================================
// EVENT HANDLING
// ============================================================================
function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function handleSaveShot() {
  const round = getActiveRound(db);
  if (!round) return;
  const hole = getHoleInfo(db.activeHole);

  if (!draft.club) return showToast('Select a Club first');
  if (!draft.start_line) return showToast('Select a Start Line');
  if (!draft.curve) return showToast('Select a Curve / Shape');
  if (!draft.outcome) return showToast('Select an Outcome / Resting Lie');

  upsertShot(db, {
    round_id: round.round_id,
    hole_number: db.activeHole,
    par: hole.par,
    shot_number: db.activeShotNum,
    club: draft.club,
    starting_lie: draft.starting_lie,
    shot_intent: draft.shot_intent,
    intended_shape: draft.intended_shape,
    start_line: draft.start_line,
    curve: draft.curve,
    strike_quality: draft.strike_quality,
    outcome: draft.outcome,
    short_sided: draft.shot_intent === 'Approach to Green' ? draft.short_sided : false,
    penalty_strokes: draft.penalty_strokes,
    hole_score: round.hole_scores ? round.hole_scores[db.activeHole] : null
  });

  if (db.activeShotNum === 1 && hole.par > 3) {
    db.activeShotNum = 2;
    saveDB(db);
    syncDraftFromActiveState();
    showToast(`Hole ${db.activeHole} Shot 1 saved → Shot 2`);
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (db.activeHole < 18) {
    const savedHole = db.activeHole;
    db.activeHole += 1;
    db.activeShotNum = 1;
    saveDB(db);
    syncDraftFromActiveState();
    showToast(`Hole ${savedHole} saved → Hole ${db.activeHole}`);
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    finishActiveRound(db);
    showToast('Round completed & saved! ⛳');
    currentTab = 'analytics';
    render();
  }
}

document.addEventListener('click', (e) => {
  // Bottom Nav
  const navBtn = e.target.closest('.nav-btn');
  if (navBtn) {
    currentTab = navBtn.dataset.tab;
    render();
    window.scrollTo({ top: 0 });
    return;
  }

  // Theme Toggle
  if (e.target.closest('#btn-theme-toggle')) {
    const cur = document.documentElement.getAttribute('data-theme');
    applyTheme(cur === 'dark' ? 'light' : 'dark');
    return;
  }

  const target = e.target.closest('[data-action]');
  if (!target) return;

  const action = target.dataset.action;

  switch (action) {
    case 'set-new-tee':
      newRoundForm.teeColour = target.dataset.value;
      render();
      break;
    case 'set-new-config':
      newRoundForm.configId = target.dataset.value;
      render();
      break;
    case 'set-new-wind':
      newRoundForm.conditions = target.dataset.value;
      render();
      break;
    case 'start-round':
      startNewRound(db, newRoundForm);
      syncDraftFromActiveState();
      showToast(`Started Beerwah (${newRoundForm.teeColour} Tees)`);
      render();
      break;
    case 'finish-round':
      if (confirm('Finish this round and save it to History? (You can resume it later anytime.)')) {
        finishActiveRound(db);
        showToast('Round saved to History');
        currentTab = 'history';
        render();
      }
      break;
    case 'select-hole':
      db.activeHole = Number(target.dataset.hole);
      db.activeShotNum = 1;
      saveDB(db);
      syncDraftFromActiveState();
      render();
      break;
    case 'prev-hole':
      if (db.activeHole > 1) {
        db.activeHole -= 1;
        db.activeShotNum = 1;
        saveDB(db);
        syncDraftFromActiveState();
        render();
      }
      break;
    case 'next-hole':
      if (db.activeHole < 18) {
        db.activeHole += 1;
        db.activeShotNum = 1;
        saveDB(db);
        syncDraftFromActiveState();
        render();
      }
      break;
    case 'select-shot':
      db.activeShotNum = Number(target.dataset.shot);
      saveDB(db);
      syncDraftFromActiveState();
      render();
      break;
    case 'set-draft': {
      const field = target.dataset.field;
      const val = target.dataset.value;
      draft[field] = field === 'penalty_strokes' ? Number(val) : val;
      if (field === 'starting_lie') draft.lie_auto_filled = false;
      render();
      break;
    }
    case 'set-intent':
      draft.shot_intent = target.dataset.value;
      draft.outcome = ''; // Reset outcome since options change between Approach vs Layup/Recovery
      if (draft.shot_intent !== 'Approach to Green') draft.short_sided = false;
      render();
      break;
    case 'set-outcome':
      draft.outcome = target.dataset.value;
      if (['Penalty / Hazard', 'OB / Lost', 'Hazard / OB'].includes(draft.outcome) && draft.penalty_strokes === 0) {
        draft.penalty_strokes = 1;
      }
      render();
      break;
    case 'toggle-short-sided':
      draft.short_sided = !draft.short_sided;
      render();
      break;
    case 'set-hole-score': {
      const round = getActiveRound(db);
      if (!round) break;
      const val = Number(target.dataset.value);
      const current = round.hole_scores?.[db.activeHole];
      setHoleScore(db, round.round_id, db.activeHole, current === val ? null : val);
      render();
      break;
    }
    case 'save-shot':
      handleSaveShot();
      break;
    case 'delete-current-shot': {
      const round = getActiveRound(db);
      if (round) {
        deleteShot(db, round.round_id, db.activeHole, db.activeShotNum);
        syncDraftFromActiveState();
        showToast('Shot cleared');
        render();
      }
      break;
    }
    case 'set-matrix-club':
      analyticsFilters.matrixClub = target.dataset.value;
      render();
      break;
    case 'go-round':
      currentTab = 'round';
      render();
      break;
    case 'toggle-expand-round':
      expandedRoundId = expandedRoundId === target.dataset.id ? null : target.dataset.id;
      render();
      break;
    case 'resume-round':
      resumeRound(db, target.dataset.id);
      syncDraftFromActiveState();
      currentTab = 'round';
      render();
      break;
    case 'delete-round':
      if (confirm('Delete this round and all its logged shots?')) {
        deleteRound(db, target.dataset.id);
        showToast('Round deleted');
        render();
      }
      break;
    case 'delete-config':
      if (deleteBagConfig(db, target.dataset.id)) {
        showToast('Config removed');
        render();
      }
      break;
    case 'remove-club':
      removeClub(db, target.dataset.name);
      showToast(`Removed ${target.dataset.name}`);
      render();
      break;
    case 'export-csv':
      downloadFile(`beerwah-dispersion-${new Date().toISOString().slice(0, 10)}.csv`, exportToCSV(db), 'text/csv;charset=utf-8;');
      showToast('CSV exported');
      break;
    case 'export-json':
      downloadFile(`beerwah-dispersion-backup-${new Date().toISOString().slice(0, 10)}.json`, exportToJSON(db), 'application/json');
      showToast('JSON backup exported');
      break;
    case 'load-demo':
      loadDemoRounds(db);
      showToast('Loaded 2 sample Beerwah rounds');
      currentTab = 'analytics';
      render();
      break;
    case 'clear-demo':
      clearDemoRounds(db);
      showToast('Demo rounds removed');
      render();
      break;
  }
});

document.addEventListener('change', (e) => {
  const target = e.target;
  if (target.dataset.action === 'set-new-date') {
    newRoundForm.playedDate = target.value;
  } else if (target.dataset.action === 'filter-analytics') {
    analyticsFilters[target.dataset.field] = target.value;
    if (target.dataset.field === 'configId' || target.dataset.field === 'teeColour' || target.dataset.field === 'shotNumber') {
      analyticsFilters.matrixClub = 'ALL';
    }
    render();
  } else if (target.id === 'input-import-json' && target.files?.[0]) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        db = importFromJSON(reader.result);
        showToast('Backup imported successfully');
        render();
      } catch (err) {
        showToast(err.message || 'Import failed');
      }
    };
    reader.readAsText(target.files[0]);
  }
});

document.addEventListener('submit', (e) => {
  if (e.target.id === 'form-add-config') {
    e.preventDefault();
    const name = document.getElementById('input-config-name').value;
    const notes = document.getElementById('input-config-notes').value;
    if (name.trim()) {
      addBagConfig(db, { name, notes });
      showToast(`Added config: ${name.trim()}`);
      render();
    }
  } else if (e.target.id === 'form-add-club') {
    e.preventDefault();
    const name = document.getElementById('input-club-name').value;
    const group = document.getElementById('input-club-group').value;
    if (name.trim()) {
      addClub(db, { name, group });
      showToast(`Added ${name.trim()} to bag`);
      render();
    }
  }
});

// --- Boot ---
applyTheme(getSavedTheme());
if (getActiveRound(db)) {
  syncDraftFromActiveState();
}
render();

// Register Service Worker for offline PWA use
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('SW registration skipped:', err);
    });
  });
}
