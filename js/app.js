// =============================================================================
//  app.js  —  UI orchestration.
//  Keeps state implicit: every input event triggers a full recompute. The
//  dataflow is read_inputs → computeET0 → computeSchedule → render. The
//  rendering functions are pure; they touch the DOM but don't hold state.
// =============================================================================

import { computeET0 } from './fao56.js';
import { CROPS, getCrop, kcAtDay, cycleLength } from './crops.js';
import { SOILS, getSoil, totalAvailableWater, readilyAvailableWater } from './soils.js';
import { LOCATIONS, getLocation } from './locations.js';

// ---- one-time setup --------------------------------------------------------

function populatePresets() {
  const grid = document.getElementById('location-presets');
  LOCATIONS.forEach((loc, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'preset-chip' + (i === 0 ? ' active' : '');
    b.dataset.id = loc.id;
    b.textContent = loc.name;
    b.title = `${loc.region} · ${loc.elev} m`;
    b.addEventListener('click', () => {
      document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
      b.classList.add('active');
      applyLocation(loc);
      recompute();
    });
    grid.appendChild(b);
  });
}

function populateCrops() {
  const sel = document.getElementById('in-crop');
  CROPS.forEach(c => {
    const o = document.createElement('option');
    o.value = c.id;
    o.textContent = `${c.emoji}  ${c.name}`;
    sel.appendChild(o);
  });
  sel.value = 'wheat_winter';
}

function populateSoils() {
  const sel = document.getElementById('in-soil');
  SOILS.forEach(s => {
    const o = document.createElement('option');
    o.value = s.id;
    o.textContent = s.name;
    sel.appendChild(o);
  });
  sel.value = 'clay_loam';
}

function applyLocation(loc) {
  document.getElementById('in-lat').value     = loc.lat;
  document.getElementById('in-lon').value     = loc.lon;
  document.getElementById('in-elev').value    = loc.elev;
  document.getElementById('in-coastal').checked = loc.coastal;
}

function setInitialDates() {
  const today = new Date();
  const iso = today.toISOString().slice(0, 10);
  document.getElementById('in-date').value = iso;

  // Planting date: default to 60 days ago — puts a winter wheat crop
  // roughly into its development stage, so the app opens to something alive.
  const plant = new Date(today);
  plant.setDate(plant.getDate() - 60);
  document.getElementById('in-planting').value = plant.toISOString().slice(0, 10);

  // Masthead stamp
  document.getElementById('meta-timestamp').textContent =
    'computed ' + today.toISOString().slice(0, 10);
}

// When user picks a crop, default the root depth to its typical value
// (they can still override). Without this, the root depth lingers from
// a previous crop and produces silently wrong TAW.
function syncRootDepthToCrop() {
  const crop = getCrop(document.getElementById('in-crop').value);
  if (crop) document.getElementById('in-zr').value = crop.Zr;
}

// ---- read inputs -----------------------------------------------------------

function readInputs() {
  const num = id => {
    const v = document.getElementById(id).value;
    return v === '' ? null : Number(v);
  };
  return {
    date:        new Date(document.getElementById('in-date').value + 'T12:00:00Z'),
    latitude:    num('in-lat'),
    longitude:   num('in-lon'),
    elevation:   num('in-elev'),
    coastal:     document.getElementById('in-coastal').checked,
    Tmax:        num('in-tmax'),
    Tmin:        num('in-tmin'),
    RHmean:      num('in-rh'),
    windSpeed:   num('in-wind'),
    windHeight:  num('in-wind-height'),
    sunshineHours: num('in-sunshine'),
    solarRadiation: num('in-rs'),
    cropId:      document.getElementById('in-crop').value,
    plantingDate:new Date(document.getElementById('in-planting').value + 'T12:00:00Z'),
    soilId:      document.getElementById('in-soil').value,
    rootDepth:   num('in-zr'),
    depletion:   num('in-depletion'),
    rainfall:    num('in-rain') || 0,
  };
}

// Gate the compute: complain loudly if essential inputs are missing, but
// keep the UI resilient — we don't want a single blank field to wipe the
// whole readout.
function validate(inp) {
  const missing = [];
  for (const k of ['latitude','elevation','Tmax','Tmin','RHmean','windSpeed']) {
    if (inp[k] == null || Number.isNaN(inp[k])) missing.push(k);
  }
  if (inp.Tmin != null && inp.Tmax != null && inp.Tmin > inp.Tmax) {
    missing.push('Tmin>Tmax');
  }
  return missing;
}

// ---- derive schedule (water balance for the day) ---------------------------

function computeSchedule(inp, ET0) {
  const crop = getCrop(inp.cropId);
  const soil = getSoil(inp.soilId);
  const dap  = Math.floor(
    (inp.date - inp.plantingDate) / 86400000
  );
  const { Kc, stage } = kcAtDay(crop, dap);
  const ETc = Kc == null ? null : Kc * ET0;

  const TAW = totalAvailableWater(soil, inp.rootDepth);
  const RAW = readilyAvailableWater(TAW, crop.p);

  // Update the depletion: yesterday's depletion + today's ETc − today's rainfall.
  // Clamp to [0, TAW]: a soil cannot hold more than field capacity (excess
  // percolates below the root zone) nor drop below the permanent wilting point.
  const rawDepletion = inp.depletion + (ETc || 0) - inp.rainfall;
  const newDepletion = Math.max(0, Math.min(TAW, rawDepletion));
  const percolation  = Math.max(0, inp.depletion + (ETc || 0) - inp.rainfall < 0
                                   ? inp.rainfall - inp.depletion - (ETc || 0) : 0);

  // Irrigation decision: if we're past RAW, recommend irrigating back to FC.
  const overshoot  = newDepletion - RAW;
  const shouldIrrigate = overshoot > 0;

  // Estimate days until next irrigation based on today's ETc
  // (a naive forward projection — real scheduling uses forecasted ET).
  const headroom = Math.max(0, RAW - newDepletion);
  const daysToRAW = (ETc && ETc > 0) ? Math.floor(headroom / ETc) : Infinity;

  return {
    crop, soil, dap, Kc, stage, ETc, TAW, RAW,
    depletion: newDepletion, percolation,
    shouldIrrigate, overshoot, daysToRAW, headroom,
    fillToFC: Math.ceil(newDepletion),  // mm to bring back to field capacity
  };
}

// ---- renderers ------------------------------------------------------------

const fmt = (v, d = 2) => (v == null || Number.isNaN(v)) ? '—' : v.toFixed(d);

function renderVerdict(sch, calc) {
  document.getElementById('out-et0').textContent = fmt(calc.ET0);
  document.getElementById('out-etc').textContent = fmt(sch.ETc);
  document.getElementById('out-kc').textContent  = fmt(sch.Kc, 2);

  const stageNames = {
    ini: 'initial stage',
    dev: 'development stage',
    mid: 'mid-season stage',
    late:'late-season stage',
    'post-harvest': 'post-harvest',
    'pre-plant':    'before planting',
  };
  const stageLabel = stageNames[sch.stage] || '—';
  document.getElementById('verdict-stage').textContent =
    sch.dap >= 0 ? `day ${sch.dap} · ${stageLabel}` : stageLabel;

  const dec = document.getElementById('verdict-decision');
  dec.classList.remove('alert','warn');

  if (sch.stage === 'pre-plant') {
    dec.innerHTML = 'The crop has not yet been planted. Reference ET₀ is <strong>' + fmt(calc.ET0) + ' mm</strong> today.';
  } else if (sch.shouldIrrigate) {
    dec.classList.add('alert');
    dec.innerHTML =
      `Depletion has crossed RAW. <strong>Irrigate ${sch.fillToFC} mm</strong> ` +
      `to refill the root zone to field capacity (overshoot: ${fmt(sch.overshoot,1)} mm).`;
  } else if (sch.headroom < sch.ETc * 1.5) {
    dec.classList.add('warn');
    dec.innerHTML =
      `Hold off — ${fmt(sch.headroom,1)} mm of headroom left. ` +
      `At today's rate, <strong>irrigate within ${sch.daysToRAW} day${sch.daysToRAW===1?'':'s'}</strong>.`;
  } else {
    dec.innerHTML =
      `No irrigation needed. Headroom is <strong>${fmt(sch.headroom,1)} mm</strong>; ` +
      `next irrigation expected in ~${sch.daysToRAW} days at this demand.`;
  }
}

function renderReservoir(sch) {
  const track = document.getElementById('reservoir-fill');
  const marker= document.getElementById('reservoir-raw');

  // We visualise *water present* (not depletion) so the bar drains left→right.
  // waterPresent = TAW − depletion → fraction of RAW consumed determines color.
  const waterPresent = Math.max(0, sch.TAW - sch.depletion);
  const fillPct = (waterPresent / sch.TAW) * 100;
  track.style.width = fillPct + '%';
  track.classList.remove('warn','alert');
  if (sch.depletion > sch.RAW) track.classList.add('alert');
  else if (sch.depletion > sch.RAW * 0.8) track.classList.add('warn');

  // The RAW marker sits at (TAW − RAW)/TAW of the track from the left —
  // i.e. at the point where depletion = RAW and water remaining = TAW − RAW.
  const rawPct = ((sch.TAW - sch.RAW) / sch.TAW) * 100;
  marker.style.left = rawPct + '%';

  document.getElementById('legend-fc').textContent  = fmt(sch.TAW, 0) + ' mm';
  document.getElementById('legend-raw').textContent = fmt(sch.RAW, 0) + ' mm';
  document.getElementById('legend-wp').textContent  = '0 mm avail.';

  const prose = document.getElementById('reservoir-prose');
  prose.innerHTML =
    `Of the <b>${fmt(sch.TAW,0)} mm</b> of total available water in the ` +
    `${sch.rootDepth ?? sch.crop.Zr} m root zone, <b>${fmt(waterPresent,0)} mm</b> ` +
    `remain. The readily-available threshold — below which the crop begins ` +
    `to close its stomata — stands at <b>${fmt(sch.RAW,0)} mm</b> depleted.`;
}

function renderDecomp(calc) {
  const rad  = Math.max(0, calc.radiationTerm);
  const aero = Math.max(0, calc.aerodynamicTerm);
  const total= rad + aero;
  const pct  = x => total > 0 ? (x / total * 100) : 0;

  document.getElementById('decomp-rad-fill').style.width  = pct(rad)  + '%';
  document.getElementById('decomp-aero-fill').style.width = pct(aero) + '%';
  document.getElementById('decomp-rad-val').textContent   = fmt(rad,  2) + ' mm';
  document.getElementById('decomp-aero-val').textContent  = fmt(aero, 2) + ' mm';

  const note = document.getElementById('decomp-note');
  if (rad > aero * 1.3) {
    note.innerHTML = '<em>Energy-limited day</em> — net radiation is the dominant driver.';
  } else if (aero > rad * 1.3) {
    note.innerHTML = '<em>Demand-limited day</em> — dry, windy air is pulling most of the water.';
  } else {
    note.innerHTML = '<em>Balanced regime</em> — radiation and aerodynamic terms in roughly equal proportion.';
  }
}

function renderKcCurve(sch) {
  const crop = sch.crop;
  const svg = document.getElementById('kc-curve');
  const W = 700, H = 240;
  const padL = 40, padR = 20, padT = 20, padB = 44;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const total = cycleLength(crop);
  const kcMax = Math.max(crop.Kc.ini, crop.Kc.mid, crop.Kc.end) * 1.15;

  const xAt = d => padL + (d / total) * plotW;
  const yAt = k => padT + plotH - (k / kcMax) * plotH;

  // Build the four-stage polyline
  const pts = [
    [0,                          crop.Kc.ini],
    [crop.L.ini,                 crop.Kc.ini],
    [crop.L.ini + crop.L.dev,    crop.Kc.mid],
    [crop.L.ini + crop.L.dev + crop.L.mid, crop.Kc.mid],
    [total,                      crop.Kc.end],
  ];
  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(p[0]).toFixed(1)},${yAt(p[1]).toFixed(1)}`).join(' ');
  const fillPath = path + ` L${xAt(total).toFixed(1)},${(padT + plotH).toFixed(1)} L${xAt(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  // Stage boundary markers
  const stageEnds = [
    crop.L.ini,
    crop.L.ini + crop.L.dev,
    crop.L.ini + crop.L.dev + crop.L.mid,
  ];
  const stageLabels = [
    { at: crop.L.ini * 0.5,                           t: 'INI' },
    { at: crop.L.ini + crop.L.dev * 0.5,              t: 'DEV' },
    { at: crop.L.ini + crop.L.dev + crop.L.mid * 0.5, t: 'MID' },
    { at: total - crop.L.late * 0.5,                  t: 'LATE' },
  ];

  // Kc gridlines
  const gridKc = [0.5, 1.0];

  // "Today" marker (clamped to the visible cycle range)
  const dapClamped = Math.max(0, Math.min(total, sch.dap));
  const showToday  = sch.dap >= 0 && sch.dap <= total;

  let out = '';
  // axes
  out += `<line class="kc-axis" x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}"/>`;
  out += `<line class="kc-axis" x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}"/>`;
  // Kc gridlines
  for (const k of gridKc) {
    if (k > kcMax) continue;
    const y = yAt(k);
    out += `<line class="kc-grid" x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}"/>`;
    out += `<text class="kc-axis-label" x="${padL - 6}" y="${y + 3}" text-anchor="end">${k.toFixed(1)}</text>`;
  }
  out += `<text class="kc-axis-label" x="${padL - 6}" y="${padT + 8}" text-anchor="end">Kc</text>`;
  // Stage boundaries
  for (const s of stageEnds) {
    const x = xAt(s);
    out += `<line class="kc-stage-rule" x1="${x}" y1="${padT}" x2="${x}" y2="${padT + plotH}"/>`;
  }
  // Day axis ticks
  const tickStep = Math.max(30, Math.round(total / 8 / 10) * 10);
  for (let d = 0; d <= total; d += tickStep) {
    const x = xAt(d);
    out += `<line class="kc-axis" x1="${x}" y1="${padT + plotH}" x2="${x}" y2="${padT + plotH + 4}"/>`;
    out += `<text class="kc-axis-label" x="${x}" y="${padT + plotH + 16}" text-anchor="middle">${d}</text>`;
  }
  // Axis caption — placed below the tick labels so it can't collide.
  out += `<text class="kc-axis-label" x="${W - padR}" y="${padT + plotH + 28}" text-anchor="end">days after planting</text>`;
  // Stage labels (top of plot)
  for (const lbl of stageLabels) {
    out += `<text class="kc-stage-label" x="${xAt(lbl.at)}" y="${padT - 6}" text-anchor="middle">${lbl.t}</text>`;
  }
  // Curve fill + line
  out += `<path class="kc-fill" d="${fillPath}"/>`;
  out += `<path class="kc-line" d="${path}"/>`;
  // Today marker
  if (showToday) {
    const xT = xAt(dapClamped);
    out += `<line class="kc-today" x1="${xT}" y1="${padT}" x2="${xT}" y2="${padT + plotH}"/>`;
    out += `<text class="kc-today-label" x="${xT + 5}" y="${padT + 12}">today · Kc ${fmt(sch.Kc,2)}</text>`;
  }

  svg.innerHTML = out;

  document.getElementById('kc-curve-hint').textContent =
    `${crop.name} · ${total} days · Kc range ${crop.Kc.ini.toFixed(2)}–${crop.Kc.mid.toFixed(2)}`;
}

function renderAudit(inp, calc, sch) {
  const rows = [
    { section: 'Inputs' },
    ['Date',              `${inp.date.toISOString().slice(0,10)} (J=${calc.inputs.J})`],
    ['Latitude',          `${inp.latitude.toFixed(2)} °`],
    ['Elevation',         `${inp.elevation} m`],
    ['T mean',            `${fmt(calc.inputs.Tmean)} °C`],
    ['u₂',                `${fmt(calc.inputs.u2)} m/s`],

    { section: 'Thermodynamics' },
    ['Atmospheric pressure P',  `${fmt(calc.inputs.P)} kPa`],
    ['Slope Δ',                 `${fmt(calc.thermodynamics.Delta, 4)} kPa/°C`],
    ['Psychrometric γ',         `${fmt(calc.thermodynamics.gamma, 4)} kPa/°C`],
    ['es (sat. vapour)',        `${fmt(calc.inputs.es, 3)} kPa`],
    ['ea (actual vapour)',      `${fmt(calc.inputs.ea, 3)} kPa`],
    ['Vapour pressure deficit', `${fmt(calc.thermodynamics.vapourDeficit, 3)} kPa`],

    { section: 'Radiation' },
    ['Ra (extraterrestrial)',   `${fmt(calc.radiation.Ra)} MJ/m²/d`],
    ['N (daylight hours)',      `${fmt(calc.radiation.N)} h`],
    ['Rso (clear-sky)',         `${fmt(calc.radiation.Rso)} MJ/m²/d`],
    ['Rs pathway',              calc.inputs.RsSource],
    ['Rs (solar)',              `${fmt(calc.radiation.Rs)} MJ/m²/d`],
    ['Rns (net shortwave)',     `${fmt(calc.radiation.Rns)} MJ/m²/d`],
    ['Rnl (net longwave)',      `${fmt(calc.radiation.Rnl)} MJ/m²/d`],
    ['Rn (net)',                `${fmt(calc.radiation.Rn)} MJ/m²/d`],

    { section: 'Outputs' },
    ['ET₀',                     `${fmt(calc.ET0)} mm/day`],
    ['  · radiation term',      `${fmt(calc.radiationTerm)} mm/day`],
    ['  · aerodynamic term',    `${fmt(calc.aerodynamicTerm)} mm/day`],
    ['Kc',                      `${fmt(sch.Kc, 2)}`],
    ['ETc = Kc · ET₀',          `${fmt(sch.ETc)} mm/day`],
    ['TAW',                     `${fmt(sch.TAW, 0)} mm`],
    ['RAW',                     `${fmt(sch.RAW, 0)} mm`],
    ['Depletion (updated)',     `${fmt(sch.depletion, 1)} mm`],
  ];

  const tbody = document.getElementById('audit-rows');
  tbody.innerHTML = rows.map(r => {
    if (r.section) {
      return `<tr class="audit-section"><td colspan="2">${r.section}</td></tr>`;
    }
    return `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`;
  }).join('');
}

function renderRsPathwayNote(inp) {
  const note = document.getElementById('rs-pathway-note');
  if (inp.solarRadiation != null) {
    note.innerHTML = 'Using <b>measured</b> R<sub>s</sub> (most accurate).';
  } else if (inp.sunshineHours != null) {
    note.innerHTML = 'R<sub>s</sub> estimated from <b>sunshine hours</b> via Angström-Prescott (eq. 35).';
  } else {
    note.innerHTML = 'No radiation data supplied — R<sub>s</sub> estimated from <b>temperature range</b> via Hargreaves (eq. 50).';
  }
}

function renderCropNote(inp) {
  const crop = getCrop(inp.cropId);
  const dap  = Math.floor((inp.date - inp.plantingDate) / 86400000);
  const { stage } = kcAtDay(crop, dap);
  document.getElementById('crop-note').innerHTML =
    `${crop.notes} <em>Currently ${stage === 'pre-plant' ? '' : 'in '}${stage} stage, day ${dap} after planting.</em>`;
}

// ---- main recompute --------------------------------------------------------

function recompute() {
  const inp = readInputs();
  renderRsPathwayNote(inp);
  renderCropNote(inp);

  const missing = validate(inp);
  if (missing.length > 0) {
    document.getElementById('verdict-decision').innerHTML =
      '<em>Waiting on input: ' + missing.join(', ') + '</em>';
    return;
  }

  const calc = computeET0(inp);
  const sch  = computeSchedule(inp, calc.ET0);
  sch.rootDepth = inp.rootDepth;

  renderVerdict(sch, calc);
  renderReservoir(sch);
  renderDecomp(calc);
  renderKcCurve(sch);
  renderAudit(inp, calc, sch);
}

// ---- boot ------------------------------------------------------------------

function boot() {
  populatePresets();
  populateCrops();
  populateSoils();
  setInitialDates();
  syncRootDepthToCrop();

  // Default to the first preset (Meknès)
  applyLocation(LOCATIONS[0]);

  // Wire: every input recomputes. Keep it simple — the model is cheap.
  document.querySelectorAll('input, select').forEach(el => {
    el.addEventListener('input',  recompute);
    el.addEventListener('change', recompute);
  });
  document.getElementById('in-crop').addEventListener('change', () => {
    syncRootDepthToCrop();
    recompute();
  });

  recompute();
}

document.addEventListener('DOMContentLoaded', boot);
