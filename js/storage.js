import { COURSES, DEFAULT_BAG_CONFIGS, DEFAULT_CLUBS, deriveBallFlight } from './data.js';

const STORAGE_KEY = 'beerwah_dispersion_db_v1';
const THEME_KEY = 'beerwah_dispersion_theme';

function createInitialState() {
  return {
    bag_configs: structuredClone(DEFAULT_BAG_CONFIGS),
    clubs: structuredClone(DEFAULT_CLUBS),
    rounds: [],
    shots: [],
    activeRoundId: null,
    activeHole: 1,
    activeShotNum: 1
  };
}

export function loadDB() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const init = createInitialState();
      saveDB(init);
      return init;
    }
    const parsed = JSON.parse(raw);
    return {
      ...createInitialState(),
      ...parsed
    };
  } catch (err) {
    console.error('Failed to load DB, resetting:', err);
    return createInitialState();
  }
}

export function saveDB(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export function getSavedTheme() {
  return localStorage.getItem(THEME_KEY) || 'light';
}

export function setSavedTheme(theme) {
  localStorage.setItem(THEME_KEY, theme);
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// --- Round Operations ---
export function startNewRound(db, { teeColour, configId, conditions, playedDate }) {
  const round = {
    round_id: uid('rnd'),
    played_date: playedDate || new Date().toISOString().slice(0, 10),
    course_name: COURSES.beerwah.name,
    course_id: 'beerwah',
    tee_colour: teeColour,
    config_id: configId,
    conditions: conditions || 'Calm',
    status: 'in_progress',
    hole_scores: {} // { [holeNumber]: scoreInt }
  };
  db.rounds.unshift(round);
  db.activeRoundId = round.round_id;
  db.activeHole = 1;
  db.activeShotNum = 1;
  saveDB(db);
  return round;
}

export function getActiveRound(db) {
  if (!db.activeRoundId) return null;
  return db.rounds.find((r) => r.round_id === db.activeRoundId) || null;
}

export function finishActiveRound(db) {
  const round = getActiveRound(db);
  if (round) {
    round.status = 'completed';
  }
  db.activeRoundId = null;
  db.activeHole = 1;
  db.activeShotNum = 1;
  saveDB(db);
}

export function resumeRound(db, roundId) {
  const round = db.rounds.find((r) => r.round_id === roundId);
  if (!round) return null;
  round.status = 'in_progress';
  db.activeRoundId = roundId;
  // Jump to first unlogged hole or hole 1
  const roundShots = db.shots.filter((s) => s.round_id === roundId);
  let targetHole = 1;
  for (let h = 1; h <= 18; h++) {
    const holeInfo = COURSES.beerwah.holes[h - 1];
    const has1 = roundShots.some((s) => s.hole_number === h && s.shot_number === 1);
    const has2 = roundShots.some((s) => s.hole_number === h && s.shot_number === 2);
    if (!has1 || (holeInfo.par > 3 && !has2)) {
      targetHole = h;
      break;
    }
  }
  db.activeHole = targetHole;
  db.activeShotNum = 1;
  saveDB(db);
  return round;
}

export function deleteRound(db, roundId) {
  db.rounds = db.rounds.filter((r) => r.round_id !== roundId);
  db.shots = db.shots.filter((s) => s.round_id !== roundId);
  if (db.activeRoundId === roundId) {
    db.activeRoundId = null;
  }
  saveDB(db);
}

// --- Shot Operations ---
export function upsertShot(db, shotData) {
  const derived = deriveBallFlight(shotData.start_line, shotData.curve);
  const existingIdx = db.shots.findIndex(
    (s) =>
      s.round_id === shotData.round_id &&
      s.hole_number === shotData.hole_number &&
      s.shot_number === shotData.shot_number
  );

  const record = {
    shot_id: existingIdx >= 0 ? db.shots[existingIdx].shot_id : uid('shot'),
    round_id: shotData.round_id,
    hole_number: shotData.hole_number,
    par: shotData.par,
    shot_number: shotData.shot_number,
    club: shotData.club,
    starting_lie: shotData.starting_lie,
    shot_intent: shotData.shot_intent,
    intended_shape: shotData.intended_shape || 'Straight',
    start_line: shotData.start_line,
    curve: shotData.curve,
    derived_flight: derived ? derived.label : '',
    derived_key: derived ? derived.key : '',
    strike_quality: shotData.strike_quality,
    outcome: shotData.outcome,
    short_sided: Boolean(shotData.short_sided),
    penalty_strokes: Number(shotData.penalty_strokes || 0),
    hole_score: shotData.hole_score ? Number(shotData.hole_score) : null,
    logged_at: new Date().toISOString()
  };

  if (existingIdx >= 0) {
    db.shots[existingIdx] = record;
  } else {
    db.shots.push(record);
  }
  saveDB(db);
  return record;
}

export function deleteShot(db, roundId, holeNumber, shotNumber) {
  db.shots = db.shots.filter(
    (s) => !(s.round_id === roundId && s.hole_number === holeNumber && s.shot_number === shotNumber)
  );
  saveDB(db);
}

export function setHoleScore(db, roundId, holeNumber, score) {
  const round = db.rounds.find((r) => r.round_id === roundId);
  if (!round) return;
  if (!round.hole_scores) round.hole_scores = {};
  if (score === null || score === undefined) {
    delete round.hole_scores[holeNumber];
  } else {
    round.hole_scores[holeNumber] = Number(score);
  }
  // Sync onto shots for that hole for flat SQL/CSV convenience
  db.shots.forEach((s) => {
    if (s.round_id === roundId && s.hole_number === holeNumber) {
      s.hole_score = score ? Number(score) : null;
    }
  });
  saveDB(db);
}

// --- Bag Configs & Clubs ---
export function addBagConfig(db, { name, active_from, notes }) {
  const cfg = {
    config_id: uid('cfg'),
    name: name.trim(),
    active_from: active_from || new Date().toISOString().slice(0, 10),
    notes: (notes || '').trim()
  };
  db.bag_configs.push(cfg);
  saveDB(db);
  return cfg;
}

export function deleteBagConfig(db, configId) {
  if (db.bag_configs.length <= 1) return false;
  db.bag_configs = db.bag_configs.filter((c) => c.config_id !== configId);
  saveDB(db);
  return true;
}

export function addClub(db, { name, group }) {
  const trimmed = name.trim();
  if (!trimmed) return;
  db.clubs.push({
    name: trimmed,
    short: trimmed.length > 8 ? trimmed.slice(0, 8) : trimmed,
    group: group || 'Irons'
  });
  saveDB(db);
}

export function removeClub(db, clubName) {
  db.clubs = db.clubs.filter((c) => c.name !== clubName);
  saveDB(db);
}

// --- Export / Import ---
export function exportToCSV(db) {
  const configMap = Object.fromEntries(db.bag_configs.map((c) => [c.config_id, c.name]));
  const roundMap = Object.fromEntries(db.rounds.map((r) => [r.round_id, r]));

  const headers = [
    'shot_id', 'round_id', 'played_date', 'course_name', 'tee_colour', 'bag_config', 'conditions',
    'hole_number', 'par', 'shot_number', 'club', 'starting_lie', 'shot_intent', 'intended_shape',
    'start_line', 'curve', 'derived_flight', 'strike_quality', 'outcome',
    'short_sided', 'penalty_strokes', 'hole_score'
  ];

  const esc = (v) => {
    if (v === null || v === undefined) return '';
    const str = String(v);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };

  const rows = db.shots.map((s) => {
    const r = roundMap[s.round_id] || {};
    return [
      s.shot_id, s.round_id, r.played_date || '', r.course_name || 'Beerwah Golf Club',
      r.tee_colour || '', configMap[r.config_id] || '', r.conditions || '',
      s.hole_number, s.par, s.shot_number, s.club, s.starting_lie, s.shot_intent,
      s.intended_shape, s.start_line, s.curve, s.derived_flight, s.strike_quality,
      s.outcome, s.short_sided ? 'TRUE' : 'FALSE', s.penalty_strokes,
      s.hole_score ?? (r.hole_scores ? r.hole_scores[s.hole_number] ?? '' : '')
    ].map(esc).join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function exportToJSON(db) {
  return JSON.stringify(db, null, 2);
}

export function importFromJSON(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!Array.isArray(parsed.rounds) || !Array.isArray(parsed.shots)) {
    throw new Error('Invalid backup file: missing rounds or shots arrays.');
  }
  const merged = {
    ...createInitialState(),
    ...parsed,
    activeRoundId: null
  };
  saveDB(merged);
  return merged;
}

// --- Sample Demo Data (2 full rounds at Beerwah for testing Analytics) ---
export function loadDemoRounds(db) {
  // Remove any previous demo rounds first
  clearDemoRounds(db);

  const demoRounds = [
    {
      round_id: 'demo_round_baseline',
      played_date: '2026-02-14',
      course_name: 'Beerwah Golf Club',
      course_id: 'beerwah',
      tee_colour: 'Blue',
      config_id: 'cfg_baseline_mcc',
      conditions: 'Left-to-Right',
      status: 'completed',
      is_demo: true,
      hole_scores: { 1: 5, 2: 3, 3: 5, 4: 4, 5: 4, 6: 4, 7: 5, 8: 6, 9: 4, 10: 5, 11: 5, 12: 5, 13: 4, 14: 4, 15: 6, 16: 3, 17: 5, 18: 4 }
    },
    {
      round_id: 'demo_round_jmx',
      played_date: '2026-03-08',
      course_name: 'Beerwah Golf Club',
      course_id: 'beerwah',
      tee_colour: 'White',
      config_id: 'cfg_jmx_small_1',
      conditions: 'Calm',
      status: 'completed',
      is_demo: true,
      hole_scores: { 1: 4, 2: 3, 3: 4, 4: 4, 5: 3, 6: 4, 7: 5, 8: 5, 9: 4, 10: 4, 11: 5, 12: 4, 13: 4, 14: 4, 15: 5, 16: 3, 17: 4, 18: 3 }
    }
  ];

  // Realistic shots illustrating pull-hook & thin misses on Baseline_MCC vs tightened dispersion on JMX_Small_Batch1
  const baselineShots = [
    [1, 4, 1, 'Mini Driver 14.5°', 'Tee', 'Tee Shot', 'Straight', 'Left', 'Hook', 'Toe', 'Trees / Blocked Out', false, 0],
    [1, 4, 2, '7i', 'Trees / Punch-out', 'Recovery / Chip-out', 'Layup / Position', 'Centre', 'Straight', 'Flush', 'Fairway (Target Zone)', false, 0],
    [2, 3, 1, '7i', 'Tee', 'Tee Shot', 'Draw', 'Centre', 'Draw', 'Flush', 'Green (Par 3)', false, 0],
    [3, 4, 1, 'Driver 10°', 'Tee', 'Tee Shot', 'Straight', 'Right', 'Push-Slice', 'Heel', 'Heavy Rough', false, 0],
    [3, 4, 2, '6i', 'Heavy Rough', 'Approach to Green', 'Straight', 'Right', 'Fade', 'Fat / Heavy', 'Miss Right', true, 0],
    [4, 4, 1, 'ZXi 5W', 'Tee', 'Tee Shot', 'Draw', 'Left', 'Over-Draw', 'Flush', 'First Cut / Light Rough', false, 0],
    [4, 4, 2, '52°', 'Light Rough', 'Approach to Green', 'Straight', 'Centre', 'Straight', 'Flush', 'GIR (Good Look)', false, 0],
    [5, 3, 1, '8i', 'Tee', 'Tee Shot', 'Straight', 'Left', 'Straight', 'Thin', 'Greenside Bunker', false, 0],
    [6, 4, 1, 'Mini Driver 14.5°', 'Tee', 'Tee Shot', 'Straight', 'Right', 'Straight', 'Flush', 'First Cut / Light Rough', false, 0],
    [6, 4, 2, '8i', 'Light Rough', 'Approach to Green', 'Straight', 'Centre', 'Draw', 'Flush', 'GIR (Lag Putt)', false, 0],
    [7, 5, 1, 'Driver 10°', 'Tee', 'Tee Shot', 'Draw', 'Centre', 'Draw', 'Flush', 'Fairway', false, 0],
    [7, 5, 2, 'ZXiU #3', 'Fairway', 'Layup / Positional', 'Layup / Position', 'Left', 'Hook', 'Toe', 'Rough (Playable)', false, 0],
    [8, 5, 1, 'Driver 10°', 'Tee', 'Tee Shot', 'Straight', 'Left', 'Hook', 'Toe', 'Penalty / Hazard', false, 1],
    [8, 5, 2, '5i', 'Drop Zone', 'Layup / Positional', 'Straight', 'Centre', 'Straight', 'Flush', 'Fairway (Target Zone)', false, 0],
    [9, 4, 1, 'ZXiU #3', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Straight', 'Flush', 'Fairway', false, 0],
    [9, 4, 2, 'PW', 'Fairway', 'Approach to Green', 'Straight', 'Centre', 'Draw', 'Flush', 'GIR (Good Look)', false, 0],
    [10, 4, 1, 'ZXi 5W', 'Tee', 'Tee Shot', 'Straight', 'Right', 'Straight', 'Thin', 'First Cut / Light Rough', false, 0],
    [10, 4, 2, '9i', 'Light Rough', 'Approach to Green', 'Straight', 'Left', 'Over-Draw', 'Thin', 'Miss Left', true, 0],
    [11, 5, 1, 'Driver 10°', 'Tee', 'Tee Shot', 'Draw', 'Right', 'Straight', 'Flush', 'Fairway', false, 0],
    [11, 5, 2, '4H', 'Fairway', 'Layup / Positional', 'Straight', 'Centre', 'Fade', 'Flush', 'Fairway (Target Zone)', false, 0],
    [12, 4, 1, 'Driver 10°', 'Tee', 'Tee Shot', 'Straight', 'Right', 'Slice', 'Heel', 'Trees / Blocked Out', false, 0],
    [12, 4, 2, '8i', 'Trees / Punch-out', 'Recovery / Chip-out', 'Layup / Position', 'Centre', 'Straight', 'Flush', 'Fairway (Target Zone)', false, 0],
    [13, 4, 1, 'ZXi 5W', 'Tee', 'Tee Shot', 'Draw', 'Centre', 'Draw', 'Flush', 'Fairway', false, 0],
    [13, 4, 2, '48°', 'Fairway', 'Approach to Green', 'Straight', 'Centre', 'Straight', 'Flush', 'GIR (Good Look)', false, 0],
    [14, 4, 1, 'Mini Driver 14.5°', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Fade', 'Flush', 'Fairway', false, 0],
    [14, 4, 2, '9i', 'Fairway', 'Approach to Green', 'Straight', 'Right', 'Straight', 'Flush', 'Miss Right', false, 0],
    [15, 5, 1, 'Driver 10°', 'Tee', 'Tee Shot', 'Straight', 'Left', 'Hook', 'Toe', 'Heavy Rough', false, 0],
    [15, 5, 2, 'ZXi 5W', 'Heavy Rough', 'Layup / Positional', 'Straight', 'Left', 'Over-Draw', 'Fat / Heavy', 'Bunker', false, 0],
    [16, 3, 1, '9i', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Straight', 'Flush', 'Green (Par 3)', false, 0],
    [17, 4, 1, 'Mini Driver 14.5°', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Straight', 'Thin', 'Fairway', false, 0],
    [17, 4, 2, '7i', 'Fairway', 'Approach to Green', 'Straight', 'Right', 'Fade', 'Thin', 'Miss Short', false, 0],
    [18, 3, 1, '5i', 'Tee', 'Tee Shot', 'Draw', 'Right', 'Straight', 'Flush', 'First Cut / Light Rough', false, 0]
  ];

  const jmxShots = [
    [1, 4, 1, 'Mini Driver 14.5°', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Draw', 'Flush', 'Fairway', false, 0],
    [1, 4, 2, '9i', 'Fairway', 'Approach to Green', 'Straight', 'Centre', 'Straight', 'Flush', 'GIR (Good Look)', false, 0],
    [2, 3, 1, '8i', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Straight', 'Flush', 'Green (Par 3)', false, 0],
    [3, 4, 1, 'Driver 10°', 'Tee', 'Tee Shot', 'Straight', 'Right', 'Straight', 'Flush', 'First Cut / Light Rough', false, 0],
    [3, 4, 2, '7i', 'Light Rough', 'Approach to Green', 'Straight', 'Centre', 'Draw', 'Flush', 'GIR (Lag Putt)', false, 0],
    [4, 4, 1, 'ZXi 5W', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Straight', 'Flush', 'Fairway', false, 0],
    [4, 4, 2, '56°', 'Fairway', 'Approach to Green', 'Straight', 'Centre', 'Straight', 'Flush', 'GIR (Good Look)', false, 0],
    [5, 3, 1, '9i', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Draw', 'Flush', 'Green (Par 3)', false, 0],
    [6, 4, 1, 'Mini Driver 14.5°', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Fade', 'Flush', 'Fairway', false, 0],
    [6, 4, 2, '8i', 'Fairway', 'Approach to Green', 'Straight', 'Centre', 'Straight', 'Flush', 'GIR (Good Look)', false, 0],
    [7, 5, 1, 'Driver 10°', 'Tee', 'Tee Shot', 'Draw', 'Centre', 'Draw', 'Flush', 'Fairway', false, 0],
    [7, 5, 2, 'ZXiU #3', 'Fairway', 'Layup / Positional', 'Straight', 'Centre', 'Straight', 'Flush', 'Fairway (Target Zone)', false, 0],
    [8, 5, 1, 'Driver 10°', 'Tee', 'Tee Shot', 'Straight', 'Right', 'Fade', 'Flush', 'First Cut / Light Rough', false, 0],
    [8, 5, 2, '4H', 'Light Rough', 'Layup / Positional', 'Straight', 'Centre', 'Draw', 'Flush', 'Fairway (Target Zone)', false, 0],
    [9, 4, 1, 'ZXiU #3', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Draw', 'Flush', 'Fairway', false, 0],
    [9, 4, 2, '52°', 'Fairway', 'Approach to Green', 'Straight', 'Right', 'Straight', 'Flush', 'Miss Right', false, 0],
    [10, 4, 1, 'ZXi 5W', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Straight', 'Flush', 'Fairway', false, 0],
    [10, 4, 2, 'PW', 'Fairway', 'Approach to Green', 'Straight', 'Centre', 'Straight', 'Flush', 'GIR (Good Look)', false, 0],
    [11, 5, 1, 'Driver 10°', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Fade', 'Flush', 'Fairway', false, 0],
    [11, 5, 2, 'ZXi 5W', 'Fairway', 'Approach to Green', 'Draw', 'Centre', 'Draw', 'Flush', 'Miss Short', false, 0],
    [12, 4, 1, 'Mini Driver 14.5°', 'Tee', 'Tee Shot', 'Straight', 'Right', 'Straight', 'Flush', 'Fairway', false, 0],
    [12, 4, 2, '8i', 'Fairway', 'Approach to Green', 'Straight', 'Left', 'Straight', 'Thin', 'Miss Left', false, 0],
    [13, 4, 1, 'ZXi 5W', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Draw', 'Flush', 'Fairway', false, 0],
    [13, 4, 2, '52°', 'Fairway', 'Approach to Green', 'Straight', 'Centre', 'Straight', 'Flush', 'GIR (Good Look)', false, 0],
    [14, 4, 1, 'Mini Driver 14.5°', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Straight', 'Flush', 'Fairway', false, 0],
    [14, 4, 2, 'PW', 'Fairway', 'Approach to Green', 'Straight', 'Centre', 'Fade', 'Flush', 'GIR (Lag Putt)', false, 0],
    [15, 5, 1, 'Driver 10°', 'Tee', 'Tee Shot', 'Draw', 'Centre', 'Draw', 'Flush', 'Fairway', false, 0],
    [15, 5, 2, 'ZXiU #3', 'Fairway', 'Layup / Positional', 'Straight', 'Right', 'Fade', 'Flush', 'Rough (Playable)', false, 0],
    [16, 3, 1, 'PW', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Straight', 'Flush', 'Green (Par 3)', false, 0],
    [17, 4, 1, 'Mini Driver 14.5°', 'Tee', 'Tee Shot', 'Straight', 'Right', 'Straight', 'Flush', 'First Cut / Light Rough', false, 0],
    [17, 4, 2, '8i', 'Light Rough', 'Approach to Green', 'Straight', 'Centre', 'Draw', 'Flush', 'GIR (Good Look)', false, 0],
    [18, 3, 1, '6i', 'Tee', 'Tee Shot', 'Straight', 'Centre', 'Straight', 'Flush', 'Green (Par 3)', false, 0]
  ];

  const makeShots = (round, list) =>
    list.map((row) => {
      const [hole_number, par, shot_number, club, starting_lie, shot_intent, intended_shape, start_line, curve, strike_quality, outcome, short_sided, penalty_strokes] = row;
      const derived = deriveBallFlight(start_line, curve);
      return {
        shot_id: uid('demo_shot'),
        round_id: round.round_id,
        hole_number,
        par,
        shot_number,
        club,
        starting_lie,
        shot_intent,
        intended_shape,
        start_line,
        curve,
        derived_flight: derived ? derived.label : '',
        derived_key: derived ? derived.key : '',
        strike_quality,
        outcome,
        short_sided,
        penalty_strokes,
        hole_score: round.hole_scores[hole_number] || null,
        logged_at: new Date().toISOString()
      };
    });

  db.rounds.push(...demoRounds);
  db.shots.push(...makeShots(demoRounds[0], baselineShots), ...makeShots(demoRounds[1], jmxShots));
  saveDB(db);
}

export function clearDemoRounds(db) {
  const demoIds = new Set(db.rounds.filter((r) => r.is_demo).map((r) => r.round_id));
  db.rounds = db.rounds.filter((r) => !r.is_demo);
  db.shots = db.shots.filter((s) => !demoIds.has(s.round_id));
  if (demoIds.has(db.activeRoundId)) db.activeRoundId = null;
  saveDB(db);
}
