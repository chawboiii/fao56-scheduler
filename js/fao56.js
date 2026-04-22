// =============================================================================
//  fao56.js
//  Reference evapotranspiration (ET0) via the FAO-56 Penman-Monteith method.
//
//  All equation numbers below refer to:
//    Allen, R.G., Pereira, L.S., Raes, D. & Smith, M. (1998).
//    "Crop evapotranspiration — Guidelines for computing crop water
//     requirements." FAO Irrigation and Drainage Paper No. 56.
//
//  SI units throughout. Temperatures in °C unless noted (_K suffix = Kelvin).
//  No dependencies. No side effects. The functions below compose cleanly.
// =============================================================================

const GSC   = 0.0820;      // solar constant, MJ m-2 min-1
const SIGMA = 4.903e-9;    // Stefan-Boltzmann, MJ K-4 m-2 day-1
const ALBEDO_CROP = 0.23;  // hypothetical reference crop (short grass)

// ---- atmospheric scaffolding --------------------------------------------------

// eq. 7 — atmospheric pressure as a function of elevation z (m)
export function atmosphericPressure(z) {
  return 101.3 * Math.pow((293 - 0.0065 * z) / 293, 5.26);
}

// eq. 8 — psychrometric constant γ (kPa °C-1), given pressure P (kPa)
export function psychrometric(P) {
  return 6.65e-4 * P;
}

// eq. 11 — saturation vapour pressure e°(T) at temperature T (°C), returns kPa
export function satVapourPressure(T) {
  return 0.6108 * Math.exp((17.27 * T) / (T + 237.3));
}

// eq. 13 — slope of the e°(T) curve, Δ (kPa °C-1)
export function slopeSatVapourPressure(T) {
  const es = satVapourPressure(T);
  return (4098 * es) / Math.pow(T + 237.3, 2);
}

// eq. 12 — mean saturation vapour pressure from daily Tmax, Tmin
export function meanSatVapourPressure(Tmax, Tmin) {
  return 0.5 * (satVapourPressure(Tmax) + satVapourPressure(Tmin));
}

// Actual vapour pressure from mean relative humidity (eq. 19 — the pragmatic
// path when only RHmean is available, which is the common case for field data).
export function actualVapourPressureFromRHmean(Tmax, Tmin, RHmean) {
  return (RHmean / 100) * meanSatVapourPressure(Tmax, Tmin);
}

// eq. 17 — the better path, when we have RHmax and RHmin.
export function actualVapourPressureFromRHminmax(Tmax, Tmin, RHmax, RHmin) {
  return 0.5 * (
    satVapourPressure(Tmin) * (RHmax / 100) +
    satVapourPressure(Tmax) * (RHmin / 100)
  );
}

// eq. 47 — adjust wind from measurement height z to the 2 m reference.
export function windAt2m(uz, z) {
  if (z === 2) return uz;
  return uz * 4.87 / Math.log(67.8 * z - 5.42);
}

// ---- solar geometry -----------------------------------------------------------

// Day of year from a JS Date (1 = Jan 1).
export function dayOfYear(date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const diff = Date.UTC(
    date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()
  ) - start;
  return Math.floor(diff / 86400000);
}

// eq. 23 — inverse relative distance Earth–Sun (dimensionless)
export function inverseRelDistance(J) {
  return 1 + 0.033 * Math.cos((2 * Math.PI * J) / 365);
}

// eq. 24 — solar declination δ (rad)
export function solarDeclination(J) {
  return 0.409 * Math.sin((2 * Math.PI * J) / 365 - 1.39);
}

// eq. 25 — sunset hour angle ωs (rad), given latitude φ (rad) and δ (rad)
export function sunsetHourAngle(phi, delta) {
  // clamp handles polar extremes; negligible in Mediterranean latitudes
  const x = -Math.tan(phi) * Math.tan(delta);
  return Math.acos(Math.max(-1, Math.min(1, x)));
}

// eq. 21 — extraterrestrial radiation Ra (MJ m-2 day-1)
export function extraterrestrialRadiation(latitudeDeg, J) {
  const phi   = (Math.PI / 180) * latitudeDeg;
  const delta = solarDeclination(J);
  const dr    = inverseRelDistance(J);
  const ws    = sunsetHourAngle(phi, delta);
  return (
    (24 * 60 / Math.PI) * GSC * dr *
    (ws * Math.sin(phi) * Math.sin(delta) +
     Math.cos(phi) * Math.cos(delta) * Math.sin(ws))
  );
}

// eq. 34 — maximum possible daylight hours N, from ωs
export function daylightHours(latitudeDeg, J) {
  const phi   = (Math.PI / 180) * latitudeDeg;
  const delta = solarDeclination(J);
  const ws    = sunsetHourAngle(phi, delta);
  return (24 / Math.PI) * ws;
}

// eq. 37 — clear-sky radiation Rso (MJ m-2 day-1)
export function clearSkyRadiation(Ra, z) {
  return (0.75 + 2e-5 * z) * Ra;
}

// eq. 35 — solar radiation from sunshine hours n (Angström)
// as = 0.25, bs = 0.50 are FAO-56 global defaults.
export function solarRadiationFromSunshine(Ra, n, N, as = 0.25, bs = 0.50) {
  return (as + bs * (n / N)) * Ra;
}

// eq. 50 — Hargreaves fallback when only Tmax, Tmin are available.
// kRs = 0.16 interior, 0.19 coastal (Allen et al. 1998 §3.5.2).
export function solarRadiationHargreaves(Ra, Tmax, Tmin, kRs = 0.16) {
  return kRs * Math.sqrt(Math.max(0, Tmax - Tmin)) * Ra;
}

// ---- net radiation ------------------------------------------------------------

// eq. 38 — net shortwave after crop albedo
export function netShortwave(Rs) {
  return (1 - ALBEDO_CROP) * Rs;
}

// eq. 39 — net longwave Rnl (MJ m-2 day-1).
// Clamps Rs/Rso to ≤ 1, per Allen et al.: on overcast days the ratio
// can exceed 1 due to measurement noise, which would produce negative Rnl.
export function netLongwave(Tmax, Tmin, ea, Rs, Rso) {
  const Tmax_K4 = Math.pow(Tmax + 273.16, 4);
  const Tmin_K4 = Math.pow(Tmin + 273.16, 4);
  const cloudiness = Math.max(0.35, Math.min(1, Rs / Rso));
  return SIGMA *
    ((Tmax_K4 + Tmin_K4) / 2) *
    (0.34 - 0.14 * Math.sqrt(Math.max(0, ea))) *
    (1.35 * cloudiness - 0.35);
}

// eq. 40 — net radiation at the crop surface
export function netRadiation(Rns, Rnl) {
  return Rns - Rnl;
}

// ---- the headline equation ---------------------------------------------------

// eq. 6 — FAO-56 Penman-Monteith, daily, reference surface.
// All inputs at their daily means. G ≈ 0 at the daily scale.
export function penmanMonteith({ Tmean, u2, es, ea, Rn, G = 0, P }) {
  const Delta  = slopeSatVapourPressure(Tmean);
  const gamma  = psychrometric(P);
  const numRad = 0.408 * Delta * (Rn - G);
  const numAer = gamma * (900 / (Tmean + 273)) * u2 * (es - ea);
  const denom  = Delta + gamma * (1 + 0.34 * u2);
  return {
    ET0: (numRad + numAer) / denom,
    // also return the partitioning — useful to show *why* a given day is
    // high ET: dry windy air (aerodynamic term) vs. strong sun (radiation term).
    radiationTerm:   numRad / denom,
    aerodynamicTerm: numAer / denom,
    Delta, gamma,
  };
}

// ---- the orchestrator --------------------------------------------------------

/**
 * Compute ET0 end-to-end for a single day, given whatever climate data the
 * user was able to provide. The function picks the best-available pathway
 * (measured Rs > sunshine hours > Hargreaves from temperature range).
 *
 * Returns an object with every intermediate quantity — we want this transparent
 * so a user (or an admissions committee) can audit the calculation by eye.
 */
export function computeET0({
  date, latitude, longitude, elevation,
  Tmax, Tmin, RHmean, RHmax, RHmin,
  windSpeed, windHeight = 2,
  sunshineHours,        // n, hours of actual sunshine
  solarRadiation,       // Rs, MJ m-2 day-1 — if measured directly
  coastal = false,
}) {
  const Tmean = 0.5 * (Tmax + Tmin);
  const J     = dayOfYear(date);
  const P     = atmosphericPressure(elevation);
  const u2    = windAt2m(windSpeed, windHeight);

  const es = meanSatVapourPressure(Tmax, Tmin);
  const ea = (RHmax != null && RHmin != null)
    ? actualVapourPressureFromRHminmax(Tmax, Tmin, RHmax, RHmin)
    : actualVapourPressureFromRHmean(Tmax, Tmin, RHmean);

  const Ra  = extraterrestrialRadiation(latitude, J);
  const N   = daylightHours(latitude, J);
  const Rso = clearSkyRadiation(Ra, elevation);

  // Pick the best Rs pathway we have the data for.
  let Rs, RsSource;
  if (solarRadiation != null) {
    Rs = solarRadiation;
    RsSource = 'measured';
  } else if (sunshineHours != null) {
    Rs = solarRadiationFromSunshine(Ra, sunshineHours, N);
    RsSource = 'sunshine';
  } else {
    Rs = solarRadiationHargreaves(Ra, Tmax, Tmin, coastal ? 0.19 : 0.16);
    RsSource = 'hargreaves';
  }

  const Rns = netShortwave(Rs);
  const Rnl = netLongwave(Tmax, Tmin, ea, Rs, Rso);
  const Rn  = netRadiation(Rns, Rnl);

  const pm = penmanMonteith({ Tmean, u2, es, ea, Rn, P });

  return {
    ET0: pm.ET0,
    radiationTerm: pm.radiationTerm,
    aerodynamicTerm: pm.aerodynamicTerm,
    inputs: { Tmean, u2, P, J, es, ea, RsSource },
    radiation: { Ra, Rso, Rs, Rns, Rnl, Rn, N },
    thermodynamics: { Delta: pm.Delta, gamma: pm.gamma, vapourDeficit: es - ea },
  };
}
