// =============================================================================
//  crops.js  —  Mediterranean crop database
//
//  Kc values and stage lengths drawn from FAO-56 Tables 11 (stage lengths)
//  and 12 (Kc values) for the canonical single-coefficient approach. Stage
//  lengths are indicative values for Mediterranean/North-African planting
//  windows; they should be calibrated locally for serious work.
//
//  Stages follow FAO-56 §6 convention:
//    Lini  = initial stage        (emergence → ~10% ground cover)
//    Ldev  = development stage    (→ ~effective full cover)
//    Lmid  = mid-season stage     (full cover → start of maturity)
//    Llate = late-season stage    (→ harvest)
//
//  Kc_ini, Kc_mid, Kc_end are the anchor values; Kc during Ldev and Llate
//  is interpolated linearly between them (see kcAtStage() below).
//
//  p = depletion fraction for no stress (Table 22); used to derive RAW.
//  Zr = typical effective rooting depth, m (Table 22).
// =============================================================================

export const CROPS = [
  {
    id: 'wheat_winter',
    name: 'Winter wheat',
    emoji: '🌾',
    notes: 'Main cereal in the Saïss and Chaouia. Plant Nov, harvest Jun.',
    Kc: { ini: 0.70, mid: 1.15, end: 0.25 },
    L:  { ini: 30,   dev: 140,  mid: 40,   late: 30 },   // total ~240 d
    Zr: 1.2,
    p:  0.55,
  },
  {
    id: 'barley',
    name: 'Barley',
    emoji: '🌾',
    notes: 'More drought-tolerant than wheat; typical in the eastern plateaux.',
    Kc: { ini: 0.30, mid: 1.15, end: 0.25 },
    L:  { ini: 20,   dev: 50,   mid: 60,   late: 30 },
    Zr: 1.0,
    p:  0.55,
  },
  {
    id: 'maize',
    name: 'Maize (grain)',
    emoji: '🌽',
    notes: 'Summer crop; very water-intensive under irrigation.',
    Kc: { ini: 0.30, mid: 1.20, end: 0.60 },
    L:  { ini: 30,   dev: 40,   mid: 50,   late: 30 },
    Zr: 1.2,
    p:  0.55,
  },
  {
    id: 'tomato_processing',
    name: 'Tomato (processing)',
    emoji: '🍅',
    notes: 'Major export crop in the Souss-Massa; transplanted in spring.',
    Kc: { ini: 0.60, mid: 1.15, end: 0.80 },
    L:  { ini: 30,   dev: 40,   mid: 40,   late: 25 },
    Zr: 1.0,
    p:  0.40,
  },
  {
    id: 'potato',
    name: 'Potato',
    emoji: '🥔',
    notes: 'Sensitive to water stress during tuber initiation.',
    Kc: { ini: 0.50, mid: 1.15, end: 0.75 },
    L:  { ini: 25,   dev: 30,   mid: 45,   late: 30 },
    Zr: 0.5,
    p:  0.35,
  },
  {
    id: 'sugar_beet',
    name: 'Sugar beet',
    emoji: '🫚',
    notes: 'Traditional in the Gharb and Doukkala; long mid-season.',
    Kc: { ini: 0.35, mid: 1.20, end: 0.70 },
    L:  { ini: 30,   dev: 45,   mid: 90,   late: 15 },
    Zr: 1.0,
    p:  0.55,
  },
  {
    id: 'sunflower',
    name: 'Sunflower',
    emoji: '🌻',
    notes: 'Drought-tolerant oilseed; short cycle fits dry-summer regimes.',
    Kc: { ini: 0.35, mid: 1.15, end: 0.35 },
    L:  { ini: 25,   dev: 35,   mid: 45,   late: 25 },
    Zr: 1.2,
    p:  0.45,
  },
  {
    id: 'alfalfa',
    name: 'Alfalfa (per cutting)',
    emoji: '🌿',
    notes: 'Perennial forage; Kc shown is for a single cutting cycle.',
    Kc: { ini: 0.40, mid: 1.20, end: 1.15 },
    L:  { ini: 10,   dev: 20,   mid: 20,   late: 10 },
    Zr: 1.5,
    p:  0.55,
  },
  {
    id: 'olive',
    name: 'Olive (40-60% cover)',
    emoji: '🫒',
    notes: 'Deep-rooted, drought-tolerant. Kc is nearly flat year-round.',
    Kc: { ini: 0.65, mid: 0.70, end: 0.70 },
    L:  { ini: 30,   dev: 90,   mid: 60,   late: 90 },
    Zr: 1.5,
    p:  0.65,
  },
  {
    id: 'citrus',
    name: 'Citrus (70% cover, no cover crop)',
    emoji: '🍊',
    notes: 'Evergreen; Kc drops slightly in the hottest months.',
    Kc: { ini: 0.70, mid: 0.65, end: 0.70 },
    L:  { ini: 60,   dev: 90,   mid: 120,  late: 95 },
    Zr: 1.3,
    p:  0.50,
  },
  {
    id: 'date_palm',
    name: 'Date palm',
    emoji: '🌴',
    notes: 'Oasis crop; nearly flat high Kc sustained through summer.',
    Kc: { ini: 0.90, mid: 0.95, end: 0.95 },
    L:  { ini: 60,   dev: 120,  mid: 120,  late: 65 },
    Zr: 2.0,
    p:  0.50,
  },
  {
    id: 'pepper_bell',
    name: 'Pepper (bell)',
    emoji: '🫑',
    notes: 'Greenhouse and open-field in the Souss.',
    Kc: { ini: 0.60, mid: 1.05, end: 0.90 },
    L:  { ini: 30,   dev: 35,   mid: 40,   late: 20 },
    Zr: 0.8,
    p:  0.30,
  },
  {
    id: 'melon',
    name: 'Melon',
    emoji: '🍈',
    notes: 'Short summer cycle; avoid late-stage stress for sugar content.',
    Kc: { ini: 0.50, mid: 1.05, end: 0.75 },
    L:  { ini: 15,   dev: 40,   mid: 65,   late: 15 },
    Zr: 1.0,
    p:  0.40,
  },
];

export function getCrop(id) {
  return CROPS.find(c => c.id === id);
}

// Crop coefficient for a given day after planting, via FAO-56 §6.
// Returns { Kc, stage, stageDay } where stage ∈ {ini, dev, mid, late, post}.
export function kcAtDay(crop, daysAfterPlanting) {
  const { L, Kc } = crop;
  const d = daysAfterPlanting;

  if (d < 0) {
    return { Kc: null, stage: 'pre-plant', stageDay: d };
  }

  const endIni  = L.ini;
  const endDev  = endIni + L.dev;
  const endMid  = endDev + L.mid;
  const endLate = endMid + L.late;

  if (d <= endIni) {
    return { Kc: Kc.ini, stage: 'ini', stageDay: d };
  }
  if (d <= endDev) {
    // Linear rise from Kc.ini to Kc.mid across Ldev
    const frac = (d - endIni) / L.dev;
    return { Kc: Kc.ini + frac * (Kc.mid - Kc.ini), stage: 'dev', stageDay: d - endIni };
  }
  if (d <= endMid) {
    return { Kc: Kc.mid, stage: 'mid', stageDay: d - endDev };
  }
  if (d <= endLate) {
    // Linear fall from Kc.mid to Kc.end across Llate
    const frac = (d - endMid) / L.late;
    return { Kc: Kc.mid + frac * (Kc.end - Kc.mid), stage: 'late', stageDay: d - endMid };
  }
  return { Kc: Kc.end, stage: 'post-harvest', stageDay: d - endLate };
}

export function cycleLength(crop) {
  const L = crop.L;
  return L.ini + L.dev + L.mid + L.late;
}
