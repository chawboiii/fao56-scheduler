// =============================================================================
//  soils.js  —  soil water characteristics, FAO-56 Table 19 (indicative).
//
//  thetaFC = volumetric water content at field capacity  (m³/m³)
//  thetaWP = volumetric water content at wilting point   (m³/m³)
//  TAW_per_m = 1000·(thetaFC - thetaWP)  →  mm per metre of root depth
//
//  These are ranges; the midpoint is used. For site-specific work, measure
//  or use a pedotransfer function on texture + bulk density.
// =============================================================================

export const SOILS = [
  { id: 'sand',        name: 'Sand',            thetaFC: 0.10, thetaWP: 0.05 },
  { id: 'loamy_sand',  name: 'Loamy sand',      thetaFC: 0.13, thetaWP: 0.06 },
  { id: 'sandy_loam',  name: 'Sandy loam',      thetaFC: 0.18, thetaWP: 0.08 },
  { id: 'loam',        name: 'Loam',            thetaFC: 0.25, thetaWP: 0.12 },
  { id: 'silt_loam',   name: 'Silt loam',       thetaFC: 0.30, thetaWP: 0.15 },
  { id: 'silt_clay_l', name: 'Silty clay loam', thetaFC: 0.33, thetaWP: 0.17 },
  { id: 'clay_loam',   name: 'Clay loam',       thetaFC: 0.35, thetaWP: 0.19 },
  { id: 'silty_clay',  name: 'Silty clay',      thetaFC: 0.38, thetaWP: 0.22 },
  { id: 'clay',        name: 'Clay',            thetaFC: 0.40, thetaWP: 0.25 },
];

export function getSoil(id) {
  return SOILS.find(s => s.id === id);
}

// Total Available Water (mm) for a given root depth Zr (m).
// FAO-56 eq. 82.
export function totalAvailableWater(soil, Zr) {
  return 1000 * (soil.thetaFC - soil.thetaWP) * Zr;
}

// Readily Available Water (mm) — the portion that can be depleted before
// stomatal closure begins to depress actual ET. FAO-56 eq. 83.
export function readilyAvailableWater(TAW, depletionFraction) {
  return depletionFraction * TAW;
}
