// =============================================================================
//  locations.js  —  Moroccan agricultural-region presets.
//
//  Coordinates and elevations are approximate city centroids. The "coastal"
//  flag is passed to FAO-56's Hargreaves Rs fallback (kRs = 0.19 coastal,
//  0.16 interior) — it matters only when the user supplies no radiation data.
// =============================================================================

export const LOCATIONS = [
  { id: 'meknes',    name: 'Meknès',        region: 'Saïss plain',          lat: 33.89, lon: -5.55, elev: 540,  coastal: false },
  { id: 'rabat',     name: 'Rabat',         region: 'Atlantic coast',        lat: 34.02, lon: -6.83, elev: 75,   coastal: true  },
  { id: 'casablanca',name: 'Casablanca',    region: 'Chaouia coast',         lat: 33.57, lon: -7.59, elev: 50,   coastal: true  },
  { id: 'kenitra',   name: 'Kénitra',       region: 'Gharb plain',           lat: 34.26, lon: -6.58, elev: 13,   coastal: true  },
  { id: 'fes',       name: 'Fès',           region: 'Saïss plain',           lat: 34.03, lon: -5.00, elev: 415,  coastal: false },
  { id: 'marrakech', name: 'Marrakech',     region: 'Haouz plain',           lat: 31.63, lon: -7.99, elev: 466,  coastal: false },
  { id: 'agadir',    name: 'Agadir',        region: 'Souss valley',          lat: 30.42, lon: -9.59, elev: 74,   coastal: true  },
  { id: 'ouarzazate',name: 'Ouarzazate',    region: 'Pre-Saharan',           lat: 30.93, lon: -6.89, elev: 1135, coastal: false },
  { id: 'errachidia',name: 'Errachidia',    region: 'Tafilalt oasis',        lat: 31.93, lon: -4.42, elev: 1060, coastal: false },
  { id: 'beni_mellal',name: 'Beni Mellal',  region: 'Tadla irrigated plain', lat: 32.34, lon: -6.36, elev: 620,  coastal: false },
  { id: 'tangier',   name: 'Tangier',       region: 'North-Atlantic coast',  lat: 35.76, lon: -5.83, elev: 20,   coastal: true  },
  { id: 'oujda',     name: 'Oujda',         region: 'Eastern plateau',       lat: 34.68, lon: -1.91, elev: 470,  coastal: false },
];

export function getLocation(id) {
  return LOCATIONS.find(l => l.id === id);
}
