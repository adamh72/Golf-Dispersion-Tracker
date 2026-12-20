// Beerwah Golf Club (Sunshine Coast, QLD) — Course Data, Bag Defaults & Shot Enums

export const COURSES = {
  beerwah: {
    id: 'beerwah',
    name: 'Beerwah Golf Club',
    location: 'Sunshine Coast, QLD',
    par: 72,
    tees: {
      Blue: {
        name: 'Blue',
        label: 'Blue Tees',
        totalMetres: 6086,
        slope: 127,
        colour: '#2563EB'
      },
      White: {
        name: 'White',
        label: 'White Tees',
        totalMetres: 5887,
        slope: 125,
        colour: '#E2E8F0'
      }
    },
    holes: [
      { hole: 1,  par: 4, si: 6,  Blue: 363, White: 348 },
      { hole: 2,  par: 3, si: 13, Blue: 164, White: 153 },
      { hole: 3,  par: 4, si: 2,  Blue: 386, White: 372 },
      { hole: 4,  par: 4, si: 16, Blue: 314, White: 304 },
      { hole: 5,  par: 3, si: 18, Blue: 162, White: 135 },
      { hole: 6,  par: 4, si: 4,  Blue: 356, White: 343 },
      { hole: 7,  par: 5, si: 12, Blue: 471, White: 463 },
      { hole: 8,  par: 5, si: 8,  Blue: 489, White: 475 },
      { hole: 9,  par: 4, si: 15, Blue: 330, White: 330 },
      { hole: 10, par: 4, si: 1,  Blue: 339, White: 329 },
      { hole: 11, par: 5, si: 3,  Blue: 493, White: 486 },
      { hole: 12, par: 4, si: 5,  Blue: 368, White: 353 },
      { hole: 13, par: 4, si: 14, Blue: 315, White: 305 },
      { hole: 14, par: 4, si: 9,  Blue: 348, White: 338 },
      { hole: 15, par: 5, si: 11, Blue: 504, White: 494 },
      { hole: 16, par: 3, si: 17, Blue: 144, White: 134 },
      { hole: 17, par: 4, si: 10, Blue: 351, White: 343 },
      { hole: 18, par: 3, si: 7,  Blue: 189, White: 182 }
    ]
  }
};

export const DEFAULT_CLUBS = [
  { name: 'Mini Driver 14.5°', short: 'Mini Dr', group: 'Woods' },
  { name: 'Driver 10°',        short: 'Driver',  group: 'Woods' },
  { name: 'ZXi 5W',            short: '5W',      group: 'Woods' },
  { name: 'ZXiU #3',           short: 'ZXiU 3',  group: 'Woods' },
  { name: '4H',                short: '4H',      group: 'Woods' },
  { name: '5i',                short: '5i',      group: 'Irons' },
  { name: '6i',                short: '6i',      group: 'Irons' },
  { name: '7i',                short: '7i',      group: 'Irons' },
  { name: '8i',                short: '8i',      group: 'Irons' },
  { name: '9i',                short: '9i',      group: 'Irons' },
  { name: 'PW',                short: 'PW',      group: 'Irons' },
  { name: '48°',               short: '48°',     group: 'Wedges' },
  { name: '52°',               short: '52°',     group: 'Wedges' },
  { name: '56°',               short: '56°',     group: 'Wedges' }
];

export const DEFAULT_BAG_CONFIGS = [
  {
    config_id: 'cfg_baseline_mcc',
    name: 'Baseline_MCC',
    active_from: '2026-01-01',
    notes: 'Baseline Golf Pride MCC grips across the bag'
  },
  {
    config_id: 'cfg_jmx_small_1',
    name: 'JMX_Small_Batch1',
    active_from: '2026-03-01',
    notes: 'JMX Zen Lite Small grips — testing pull-hook & dispersion reduction'
  }
];

export const WIND_CONDITIONS = [
  'Calm',
  'Into',
  'Downwind',
  'Left-to-Right',
  'Right-to-Left'
];

export const INTENDED_SHAPES = [
  'Straight',
  'Draw',
  'Fade',
  'Layup / Position'
];

export const START_LINES = [
  { value: 'Left',   label: '↖ Left',   tone: 'warn' },
  { value: 'Centre', label: '↑ Centre', tone: 'good' },
  { value: 'Right',  label: '↗ Right',  tone: 'warn' }
];

export const CURVES_SHOT_1 = [
  { value: 'Hook',       label: 'Hook',       bucket: 'Left',     tone: 'bad' },
  { value: 'Over-Draw',  label: 'Over-Draw',  bucket: 'Left',     tone: 'warn' },
  { value: 'Draw',       label: 'Draw',       bucket: 'Left',     tone: 'good' },
  { value: 'Straight',   label: 'Straight',   bucket: 'Straight', tone: 'good' },
  { value: 'Fade',       label: 'Fade',       bucket: 'Right',    tone: 'good' },
  { value: 'Push-Slice', label: 'Push-Slice', bucket: 'Right',    tone: 'warn' },
  { value: 'Slice',      label: 'Slice',      bucket: 'Right',    tone: 'bad' }
];

export const CURVES_SHOT_2 = [
  { value: 'Hook',      label: 'Hook',      bucket: 'Left',     tone: 'bad' },
  { value: 'Over-Draw', label: 'Over-Draw', bucket: 'Left',     tone: 'warn' },
  { value: 'Draw',      label: 'Draw',      bucket: 'Left',     tone: 'good' },
  { value: 'Straight',  label: 'Straight',  bucket: 'Straight', tone: 'good' },
  { value: 'Fade',      label: 'Fade',      bucket: 'Right',    tone: 'good' },
  { value: 'Slice',     label: 'Slice',     bucket: 'Right',    tone: 'bad' }
];

export const STRIKE_SHOT_1 = [
  { value: 'Flush',        label: 'Flush',        tone: 'good' },
  { value: 'Thin',         label: 'Thin',         tone: 'warn' },
  { value: 'Fat / Heavy',  label: 'Fat / Heavy',  tone: 'warn' },
  { value: 'Toe',          label: 'Toe',          tone: 'warn' },
  { value: 'Heel',         label: 'Heel',         tone: 'warn' },
  { value: 'Sky / Pop-up', label: 'Sky / Pop-up', tone: 'bad' }
];

export const STRIKE_SHOT_2 = [
  { value: 'Flush',       label: 'Flush',       tone: 'good' },
  { value: 'Thin',        label: 'Thin',        tone: 'warn' },
  { value: 'Fat / Heavy', label: 'Fat / Heavy', tone: 'warn' },
  { value: 'Toe',         label: 'Toe',         tone: 'warn' },
  { value: 'Heel',        label: 'Heel',        tone: 'warn' }
];

export const SHOT_1_OUTCOMES = [
  { value: 'Fairway',                 label: 'Fairway',            tone: 'good', par3Only: false },
  { value: 'Green (Par 3)',           label: 'Green (GIR)',        tone: 'good', par3Only: true },
  { value: 'First Cut / Light Rough', label: 'Light Rough',        tone: 'neutral', par3Only: false },
  { value: 'Heavy Rough',             label: 'Heavy Rough',        tone: 'warn', par3Only: false },
  { value: 'Fairway Bunker',          label: 'Fairway Bunker',     tone: 'warn', par3Only: false },
  { value: 'Greenside Bunker',        label: 'Greenside Bunker',   tone: 'warn', par3Only: false },
  { value: 'Trees / Blocked Out',     label: 'Trees / Blocked',    tone: 'bad', par3Only: false },
  { value: 'Penalty / Hazard',        label: 'Penalty / Hazard',   tone: 'bad', par3Only: false },
  { value: 'OB / Lost',               label: 'OB / Lost',          tone: 'bad', par3Only: false }
];

export const SHOT_2_LIES = [
  'Fairway',
  'Light Rough',
  'Heavy Rough',
  'Fairway Bunker',
  'Trees / Punch-out',
  'Tee (Re-tee)',
  'Drop Zone'
];

export const SHOT_2_INTENTS = [
  { value: 'Approach to Green',  label: 'Approach to Green' },
  { value: 'Layup / Positional', label: 'Layup / Positional' },
  { value: 'Recovery / Chip-out', label: 'Recovery / Chip-out' }
];

export const SHOT_2_OUTCOMES_APPROACH = [
  { value: 'GIR (Good Look)', label: 'GIR — Good Look', tone: 'good' },
  { value: 'GIR (Lag Putt)',  label: 'GIR — Lag Putt',  tone: 'good' },
  { value: 'Miss Short',      label: 'Miss Short',      tone: 'warn' },
  { value: 'Miss Long',       label: 'Miss Long',       tone: 'warn' },
  { value: 'Miss Left',       label: 'Miss Left',       tone: 'warn' },
  { value: 'Miss Right',      label: 'Miss Right',      tone: 'warn' },
  { value: 'Hazard / OB',     label: 'Hazard / OB',     tone: 'bad' }
];

export const SHOT_2_OUTCOMES_LAYUP = [
  { value: 'Fairway (Target Zone)', label: 'Fairway (Target)', tone: 'good' },
  { value: 'Rough (Playable)',      label: 'Rough (Playable)', tone: 'neutral' },
  { value: 'Bunker',                label: 'Bunker',           tone: 'warn' },
  { value: 'Still Blocked / Trouble', label: 'Still Blocked',  tone: 'bad' },
  { value: 'Hazard / OB',           label: 'Hazard / OB',      tone: 'bad' }
];

/**
 * Automatically maps Shot 1 Resting Lie -> Shot 2 Starting Lie
 */
export function mapShot1OutcomeToShot2Lie(shot1Outcome) {
  switch (shot1Outcome) {
    case 'Fairway':                 return 'Fairway';
    case 'First Cut / Light Rough': return 'Light Rough';
    case 'Heavy Rough':             return 'Heavy Rough';
    case 'Fairway Bunker':          return 'Fairway Bunker';
    case 'Greenside Bunker':        return 'Fairway Bunker';
    case 'Trees / Blocked Out':     return 'Trees / Punch-out';
    case 'Penalty / Hazard':        return 'Drop Zone';
    case 'OB / Lost':               return 'Tee (Re-tee)';
    default:                        return 'Fairway';
  }
}

/**
 * Suggests the smartest Shot 2 Intent based on hole par & starting lie
 */
export function suggestShot2Intent(par, startingLie) {
  if (startingLie === 'Trees / Punch-out') return 'Recovery / Chip-out';
  if (startingLie === 'Tee (Re-tee)' || startingLie === 'Drop Zone') {
    return par === 5 ? 'Layup / Positional' : 'Approach to Green';
  }
  if (par === 5) return 'Layup / Positional';
  return 'Approach to Green';
}

/**
 * Maps a detailed Curve value into the 3-column bucket for the 3x3 Two-Way Miss Matrix
 */
export function getCurveBucket(curve) {
  if (['Hook', 'Over-Draw', 'Draw'].includes(curve)) return 'Left';
  if (['Fade', 'Push-Slice', 'Slice'].includes(curve)) return 'Right';
  return 'Straight';
}

/**
 * Smart Derived Ball Flight Diagnostics (Zero extra taps)
 */
export function deriveBallFlight(startLine, curve) {
  if (!startLine || !curve) return null;

  if (startLine === 'Left') {
    if (curve === 'Hook')       return { label: 'Pull-Hook / Double Cross', tone: 'bad',  key: 'Pull-Hook' };
    if (curve === 'Over-Draw')  return { label: 'Pull Over-Draw',           tone: 'bad',  key: 'Pull-Hook' };
    if (curve === 'Draw')       return { label: 'Pull-Draw',                tone: 'warn', key: 'Pull-Draw' };
    if (curve === 'Straight')   return { label: 'Straight Pull',            tone: 'warn', key: 'Straight Pull' };
    if (curve === 'Fade')       return { label: 'Pull-Fade (Cut Back)',     tone: 'good', key: 'Pull-Fade' };
    if (curve === 'Push-Slice') return { label: 'Pull-Slice',               tone: 'warn', key: 'Pull-Slice' };
    if (curve === 'Slice')      return { label: 'Pull-Slice',               tone: 'bad',  key: 'Pull-Slice' };
  }

  if (startLine === 'Centre') {
    if (curve === 'Hook')       return { label: 'Straight Hook',            tone: 'bad',  key: 'Hook' };
    if (curve === 'Over-Draw')  return { label: 'Over-Draw',                tone: 'warn', key: 'Over-Draw' };
    if (curve === 'Draw')       return { label: 'Stock Draw',               tone: 'good', key: 'Stock Draw' };
    if (curve === 'Straight')   return { label: 'Pure Straight',            tone: 'good', key: 'Pure Straight' };
    if (curve === 'Fade')       return { label: 'Stock Fade',               tone: 'good', key: 'Stock Fade' };
    if (curve === 'Push-Slice') return { label: 'Weak Cut / Slice',         tone: 'warn', key: 'Slice' };
    if (curve === 'Slice')      return { label: 'Straight Slice',           tone: 'bad',  key: 'Slice' };
  }

  if (startLine === 'Right') {
    if (curve === 'Hook')       return { label: 'Push-Hook (Sling)',        tone: 'warn', key: 'Push-Hook' };
    if (curve === 'Over-Draw')  return { label: 'Push Over-Draw',           tone: 'neutral', key: 'Push-Draw' };
    if (curve === 'Draw')       return { label: 'Push-Draw (Power Draw)',   tone: 'good', key: 'Push-Draw' };
    if (curve === 'Straight')   return { label: 'Pure Push / Block',        tone: 'warn', key: 'Pure Push / Block' };
    if (curve === 'Fade')       return { label: 'Push-Fade',                tone: 'warn', key: 'Push-Fade' };
    if (curve === 'Push-Slice') return { label: 'Push-Slice',               tone: 'bad',  key: 'Push-Slice' };
    if (curve === 'Slice')      return { label: 'Push-Slice / Banana',      tone: 'bad',  key: 'Push-Slice' };
  }

  return { label: `${startLine} + ${curve}`, tone: 'neutral', key: `${startLine}-${curve}` };
}

export function isIronOrWedge(clubName) {
  if (!clubName) return false;
  return /^([5-9]i|PW|48°|52°|56°|AW|GW|SW|LW)$/i.test(clubName.trim());
}
