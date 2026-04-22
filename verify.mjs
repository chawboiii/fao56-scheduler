// Sanity check against a canonical Mediterranean summer case + FAO-56 figures.
// This script is for validation only — not part of the deployed app.

import {
  atmosphericPressure, psychrometric, satVapourPressure,
  slopeSatVapourPressure, extraterrestrialRadiation, daylightHours,
  computeET0,
} from './js/fao56.js';

// --- FAO-56 Example 3 (Atmospheric pressure at z=1800m) -----------------
// FAO gives P = 81.8 kPa
console.log('Example 3  P(z=1800) =', atmosphericPressure(1800).toFixed(2), 'kPa (expected ~81.8)');

// --- FAO-56 Example 4 (psychrometric constant at P=81.8) ----------------
// FAO gives γ = 0.054 kPa/°C
console.log('Example 4  γ(P=81.8) =', psychrometric(81.8).toFixed(4), 'kPa/°C (expected ~0.054)');

// --- FAO-56 Example 5 (e°(T) at T=24.5 and T=15) -----------------------
// FAO gives 3.075 and 1.705 kPa
console.log('Example 5  e°(24.5) =', satVapourPressure(24.5).toFixed(3), 'kPa (expected 3.075)');
console.log('Example 5  e°(15.0) =', satVapourPressure(15.0).toFixed(3), 'kPa (expected 1.705)');

// --- FAO-56 Example 6 (Δ at T=30) ---------------------------------------
// FAO gives Δ = 0.243 kPa/°C
console.log('Example 6  Δ(30)    =', slopeSatVapourPressure(30).toFixed(3), 'kPa/°C (expected 0.243)');

// --- FAO-56 Example 8 (Ra for φ=-20°, J=246) ---------------------------
// FAO gives Ra = 32.2 MJ/m²/day
const RaTest = extraterrestrialRadiation(-20, 246);
console.log('Example 8  Ra       =', RaTest.toFixed(1), 'MJ/m²/day (expected 32.2)');

// --- FAO-56 Example 9 (N for φ=-20°, J=246) ----------------------------
// FAO gives N ≈ 11.7 hours
console.log('Example 9  N        =', daylightHours(-20, 246).toFixed(1), 'h (expected 11.7)');

// --- End-to-end: a realistic Meknès-in-July day ------------------------
// This is just a reasonableness check — summer in the Saïss plain should
// produce ET0 somewhere in the 6-8 mm/day band.
const meknes = computeET0({
  date: new Date(Date.UTC(2024, 6, 15)), // July 15
  latitude: 33.9, longitude: -5.5, elevation: 540,
  Tmax: 35, Tmin: 18, RHmean: 45,
  windSpeed: 2, windHeight: 2,
  sunshineHours: 11,
});
console.log('\nMeknès, July 15 (typical):');
console.log('  ET0            =', meknes.ET0.toFixed(2), 'mm/day');
console.log('  radiation term =', meknes.radiationTerm.toFixed(2), 'mm/day');
console.log('  aerodynamic    =', meknes.aerodynamicTerm.toFixed(2), 'mm/day');
console.log('  Rn             =', meknes.radiation.Rn.toFixed(2), 'MJ/m²/day');
console.log('  Ra             =', meknes.radiation.Ra.toFixed(2), 'MJ/m²/day');
console.log('  vapour deficit =', meknes.thermodynamics.vapourDeficit.toFixed(2), 'kPa');
