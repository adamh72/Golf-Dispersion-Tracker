import { COURSES, getCurveBucket, isIronOrWedge, deriveBallFlight } from './data.js';

function pct(num, den) {
  if (!den) return 0;
  return Math.round((num / den) * 100);
}

/**
 * Filter shots by configId, teeColour, shotNumber, club
 */
export function filterShots(db, filters = {}) {
  const roundMap = Object.fromEntries(db.rounds.map((r) => [r.round_id, r]));
  return db.shots.filter((s) => {
    const r = roundMap[s.round_id];
    if (!r) return false;
    if (filters.configId && filters.configId !== 'ALL' && r.config_id !== filters.configId) return false;
    if (filters.teeColour && filters.teeColour !== 'ALL' && r.tee_colour !== filters.teeColour) return false;
    if (filters.shotNumber && filters.shotNumber !== 'ALL' && s.shot_number !== Number(filters.shotNumber)) return false;
    if (filters.club && filters.club !== 'ALL' && s.club !== filters.club) return false;
    return true;
  });
}

/**
 * High-level KPI summary for a set of shots
 */
export function computeSummaryKPIs(shots) {
  const total = shots.length;
  const teePar45 = shots.filter((s) => s.shot_number === 1 && s.par > 3);
  const fairwaysHit = teePar45.filter((s) => s.outcome === 'Fairway').length;

  const approachShots = shots.filter(
    (s) => (s.shot_number === 1 && s.par === 3) || (s.shot_number === 2 && s.shot_intent === 'Approach to Green')
  );
  const girHit = approachShots.filter(
    (s) => s.outcome === 'Green (Par 3)' || s.outcome.startsWith('GIR')
  ).length;

  const flushCount = shots.filter((s) => s.strike_quality === 'Flush').length;
  const thinCount = shots.filter((s) => s.strike_quality === 'Thin').length;
  const pullHookCount = shots.filter(
    (s) => s.start_line === 'Left' && (s.curve === 'Hook' || s.curve === 'Over-Draw')
  ).length;
  const pushSliceCount = shots.filter(
    (s) => s.start_line === 'Right' && (s.curve === 'Slice' || s.curve === 'Push-Slice')
  ).length;
  const penaltyCount = shots.filter(
    (s) => s.outcome === 'Penalty / Hazard' || s.outcome === 'OB / Lost' || s.outcome === 'Hazard / OB' || s.penalty_strokes > 0
  ).length;
  const shortSidedCount = shots.filter((s) => s.short_sided).length;

  return {
    total,
    teePar45Count: teePar45.length,
    fairwayPct: pct(fairwaysHit, teePar45.length),
    approachCount: approachShots.length,
    girPct: pct(girHit, approachShots.length),
    flushPct: pct(flushCount, total),
    thinPct: pct(thinCount, total),
    pullHookPct: pct(pullHookCount, total),
    pushSlicePct: pct(pushSliceCount, total),
    penaltyCount,
    shortSidedCount
  };
}

/**
 * View 1: 3x3 Two-Way Miss Matrix (Start Line x Curve Bucket)
 */
export function computeMissMatrix(shots) {
  const rows = ['Left', 'Centre', 'Right'];
  const cols = ['Left', 'Straight', 'Right'];
  const grid = {};
  let maxCount = 0;

  rows.forEach((r) => {
    grid[r] = {};
    cols.forEach((c) => {
      grid[r][c] = { count: 0, pct: 0, curves: {} };
    });
  });

  shots.forEach((s) => {
    const r = rows.includes(s.start_line) ? s.start_line : 'Centre';
    const c = getCurveBucket(s.curve);
    grid[r][c].count += 1;
    grid[r][c].curves[s.curve] = (grid[r][c].curves[s.curve] || 0) + 1;
    if (grid[r][c].count > maxCount) maxCount = grid[r][c].count;
  });

  const total = shots.length;
  rows.forEach((r) => {
    cols.forEach((c) => {
      grid[r][c].pct = pct(grid[r][c].count, total);
    });
  });

  // Check for two-way miss (both Left+Left/Straight and Right+Right/Straight >= 15% each)
  const hardLeft = grid.Left.Left.count + grid.Centre.Left.count;
  const hardRight = grid.Right.Right.count + grid.Right.Straight.count;
  const isTwoWay = total >= 4 && pct(hardLeft, total) >= 20 && pct(hardRight, total) >= 20;

  // Dominant pattern
  const patternCounts = {};
  shots.forEach((s) => {
    const d = deriveBallFlight(s.start_line, s.curve);
    const label = d ? d.label : `${s.start_line} + ${s.curve}`;
    patternCounts[label] = (patternCounts[label] || 0) + 1;
  });
  const sortedPatterns = Object.entries(patternCounts).sort((a, b) => b[1] - a[1]);
  const topPattern = sortedPatterns[0] ? { label: sortedPatterns[0][0], count: sortedPatterns[0][1], pct: pct(sortedPatterns[0][1], total) } : null;

  return {
    total,
    maxCount,
    grid,
    isTwoWay,
    topPattern,
    flushPct: pct(shots.filter((s) => s.strike_quality === 'Flush').length, total)
  };
}

/**
 * View 2: Tee-to-Shot-2 Cascade Rate (Par 4s & Par 5s)
 */
export function computeCascadeRates(db, filters = {}) {
  const allFiltered = filterShots(db, { ...filters, shotNumber: 'ALL', club: 'ALL' });
  const shot1s = allFiltered.filter((s) => s.shot_number === 1 && s.par > 3);
  const shot2Map = new Map();
  allFiltered
    .filter((s) => s.shot_number === 2)
    .forEach((s) => {
      shot2Map.set(`${s.round_id}__${s.hole_number}`, s);
    });

  const groups = {};

  shot1s.forEach((s1) => {
    if (filters.club && filters.club !== 'ALL' && s1.club !== filters.club) return;
    const d = deriveBallFlight(s1.start_line, s1.curve);
    const key = d ? d.label : `${s1.start_line} + ${s1.curve}`;
    if (!groups[key]) {
      groups[key] = {
        label: key,
        tone: d ? d.tone : 'neutral',
        total: 0,
        approach: 0,
        layup: 0,
        recovery: 0,
        penalty: 0
      };
    }
    const g = groups[key];
    g.total += 1;

    const isPenalty = s1.outcome === 'Penalty / Hazard' || s1.outcome === 'OB / Lost' || s1.penalty_strokes > 0;
    const s2 = shot2Map.get(`${s1.round_id}__${s1.hole_number}`);

    if (isPenalty) {
      g.penalty += 1;
    } else if (s2) {
      if (s2.shot_intent === 'Approach to Green') g.approach += 1;
      else if (s2.shot_intent === 'Layup / Positional') g.layup += 1;
      else g.recovery += 1;
    } else if (s1.outcome === 'Trees / Blocked Out') {
      g.recovery += 1;
    } else if (s1.par === 5) {
      g.layup += 1;
    } else {
      g.approach += 1;
    }
  });

  return Object.values(groups)
    .map((g) => ({
      ...g,
      playablePct: pct(g.approach + g.layup, g.total),
      recoveryPct: pct(g.recovery, g.total),
      penaltyPct: pct(g.penalty, g.total)
    }))
    .sort((a, b) => b.total - a.total);
}

/**
 * View 3: Par 3 Tee vs. Par 4/5 Fairway Iron Dispersion
 */
export function computeIronComparison(db, filters = {}) {
  const baseShots = filterShots(db, { ...filters, shotNumber: 'ALL', club: 'ALL' }).filter((s) =>
    isIronOrWedge(s.club)
  );

  const par3Tee = baseShots.filter((s) => s.shot_number === 1 && s.par === 3);
  const fairwayDeck = baseShots.filter((s) => s.shot_number === 2 && s.shot_intent === 'Approach to Green');

  const summarize = (list) => {
    const n = list.length;
    const gir = list.filter((s) => s.outcome === 'Green (Par 3)' || s.outcome.startsWith('GIR')).length;
    const flush = list.filter((s) => s.strike_quality === 'Flush').length;
    const thin = list.filter((s) => s.strike_quality === 'Thin').length;
    const fat = list.filter((s) => s.strike_quality === 'Fat / Heavy').length;
    const startL = list.filter((s) => s.start_line === 'Left').length;
    const startC = list.filter((s) => s.start_line === 'Centre').length;
    const startR = list.filter((s) => s.start_line === 'Right').length;
    const curveL = list.filter((s) => getCurveBucket(s.curve) === 'Left').length;
    const curveS = list.filter((s) => getCurveBucket(s.curve) === 'Straight').length;
    const curveR = list.filter((s) => getCurveBucket(s.curve) === 'Right').length;

    return {
      count: n,
      girPct: pct(gir, n),
      flushPct: pct(flush, n),
      thinPct: pct(thin, n),
      fatPct: pct(fat, n),
      startLeftPct: pct(startL, n),
      startCentrePct: pct(startC, n),
      startRightPct: pct(startR, n),
      curveLeftPct: pct(curveL, n),
      curveStraightPct: pct(curveS, n),
      curveRightPct: pct(curveR, n)
    };
  };

  return {
    par3: summarize(par3Tee),
    approach: summarize(fairwayDeck)
  };
}

/**
 * View 4: Before / After Bag Config Comparison
 */
export function computeConfigComparison(db, configIdA, configIdB, teeColour = 'ALL') {
  const buildStats = (cfgId) => {
    const cfg = db.bag_configs.find((c) => c.config_id === cfgId);
    const shots = filterShots(db, { configId: cfgId, teeColour });
    const kpi = computeSummaryKPIs(shots);
    const matchingRounds = db.rounds.filter(
      (r) => r.config_id === cfgId && (teeColour === 'ALL' || r.tee_colour === teeColour)
    );
    return {
      config: cfg || { config_id: cfgId, name: 'Unknown' },
      roundsCount: matchingRounds.length,
      ...kpi
    };
  };

  return {
    a: buildStats(configIdA),
    b: buildStats(configIdB)
  };
}

/**
 * Beerwah Hole-by-Hole Trouble Breakdown
 */
export function computeBeerwahHoleBreakdown(db, filters = {}) {
  const shots = filterShots(db, { ...filters, shotNumber: 'ALL', club: 'ALL' });
  return COURSES.beerwah.holes.map((h) => {
    const hShots = shots.filter((s) => s.hole_number === h.hole);
    const teeShots = hShots.filter((s) => s.shot_number === 1);
    const s2Shots = hShots.filter((s) => s.shot_number === 2);

    const trouble = hShots.filter(
      (s) =>
        s.outcome === 'Trees / Blocked Out' ||
        s.outcome === 'Penalty / Hazard' ||
        s.outcome === 'OB / Lost' ||
        s.outcome === 'Hazard / OB' ||
        s.outcome === 'Still Blocked / Trouble' ||
        s.shot_intent === 'Recovery / Chip-out'
    ).length;

    const girs = hShots.filter(
      (s) => s.outcome === 'Green (Par 3)' || s.outcome.startsWith('GIR')
    ).length;

    const fwys = teeShots.filter((s) => s.outcome === 'Fairway').length;

    return {
      ...h,
      loggedRounds: teeShots.length,
      fwyPct: h.par > 3 ? pct(fwys, teeShots.length) : null,
      girPct: pct(girs, h.par === 3 ? teeShots.length : s2Shots.length),
      troubleCount: trouble
    };
  });
}
