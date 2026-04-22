# FAO-56 Irrigation Scheduler — Mediterranean edition

A browser-based reference-evapotranspiration calculator and irrigation
scheduler, implementing the **FAO-56 Penman-Monteith** method and the
single crop-coefficient (Kc) approach. Built for Mediterranean and
North-African cropping systems, with a database of twelve regional
crops, nine soil textures, and twelve Moroccan agricultural-region
presets.

**Live demo:** [open `index.html`](./index.html) — no build step, no
dependencies, works offline after first load.

<!-- Screenshot placeholder: add your own after deployment -->
<!--
  <img src="docs/screenshot.png" alt="Scheduler interface" width="820">
-->

---

## Why this exists

Morocco, like most of the southern Mediterranean, is entering a
structural water deficit. Agriculture accounts for roughly **80 %** of
the country's freshwater withdrawals, and the combination of prolonged
drought, falling dam-fill ratios, and over-exploited aquifers is making
*how* we irrigate the central engineering question of the decade.

The FAO-56 framework (Allen et al., 1998) is the international
reference for quantifying crop water requirements. Its equations are
well-understood, extensively validated, and embedded in every serious
irrigation advisory service — but they are rarely exposed to the people
who could most benefit from them in an accessible, transparent form.

This tool is my attempt to close that gap on a small scale: a single
HTML page that lets a student, extension agent, or curious farmer
compute ETc and a water-balance irrigation decision for any day of the
year, at any Moroccan location, for thirteen common crops, with every
intermediate quantity exposed for inspection.

## What it does

Given a location, a day's climate data, a crop, and a soil, the tool
computes:

1. **Reference evapotranspiration ET₀** via the FAO-56 Penman-Monteith
   equation (eq. 6 in the paper).
2. **Crop coefficient Kc** from a stage-interpolated database (FAO-56
   Tables 11 & 12), based on days after planting.
3. **Crop evapotranspiration ETc = Kc · ET₀**.
4. **Soil water balance** in the root zone — total available water
   (TAW), readily available water (RAW), today's updated depletion
   (previous + ETc − rainfall).
5. **An irrigation decision**: irrigate now if depletion exceeds RAW,
   otherwise a forward-projected estimate of days until the next
   intervention.

The radiation pathway automatically falls back:
`measured Rs → Angström-Prescott from sunshine hours → Hargreaves from
temperature range`. The active pathway is always labelled on screen.

## Methodology

All equation numbers below refer to
**Allen, Pereira, Raes & Smith (1998)**,
*Crop evapotranspiration — Guidelines for computing crop water
requirements*, FAO Irrigation and Drainage Paper No. 56.

| Quantity                     | Equation      | Implementation                 |
| ---------------------------- | ------------- | ------------------------------ |
| Atmospheric pressure         | eq. 7         | `atmosphericPressure()`        |
| Psychrometric constant γ     | eq. 8         | `psychrometric()`              |
| Saturation vapour pressure   | eq. 11        | `satVapourPressure()`          |
| Slope Δ of the e°(T) curve   | eq. 13        | `slopeSatVapourPressure()`     |
| Actual vapour pressure (RH)  | eq. 17, 19    | `actualVapourPressureFromRH*`  |
| Wind at 2 m                  | eq. 47        | `windAt2m()`                   |
| Extraterrestrial radiation   | eq. 21–25     | `extraterrestrialRadiation()`  |
| Daylight hours N             | eq. 34        | `daylightHours()`              |
| Clear-sky radiation Rso      | eq. 37        | `clearSkyRadiation()`          |
| Rs from sunshine             | eq. 35        | `solarRadiationFromSunshine()` |
| Rs from Hargreaves fallback  | eq. 50        | `solarRadiationHargreaves()`   |
| Net shortwave                | eq. 38        | `netShortwave()`               |
| Net longwave                 | eq. 39        | `netLongwave()`                |
| Net radiation                | eq. 40        | `netRadiation()`               |
| **Reference ET₀**            | **eq. 6**     | **`penmanMonteith()`**         |
| Kc at growth-stage day       | §6            | `kcAtDay()` (Tables 11 & 12)   |
| TAW, RAW                     | eq. 82, 83    | `totalAvailableWater()`, …     |

Soil heat flux G is set to zero at the daily scale, per §3.4 of the
paper. The Rs/Rso ratio in the net-longwave equation is clamped to
[0.35, 1.00] following Allen et al.'s guidance for overcast and
near-clear days.

### Validation

The module is checked against seven published worked examples from
FAO-56. Run the audit script:

```bash
node verify.mjs
```

Expected output:

```
Example 3  P(z=1800) = 81.76 kPa    (expected ~81.8)
Example 4  γ(P=81.8) = 0.0544 kPa/°C (expected ~0.054)
Example 5  e°(24.5) = 3.075 kPa     (expected 3.075)
Example 5  e°(15.0) = 1.705 kPa     (expected 1.705)
Example 6  Δ(30)    = 0.243 kPa/°C  (expected 0.243)
Example 8  Ra       = 32.2 MJ/m²/d  (expected 32.2)
Example 9  N        = 11.7 h        (expected 11.7)
```

All results match the published figures to three significant figures.

## Crop database

Twelve Mediterranean crops, each with Kc_ini / Kc_mid / Kc_end, the
four stage lengths (L_ini, L_dev, L_mid, L_late), typical effective
rooting depth Zr, and the no-stress depletion fraction p:

wheat (winter), barley, maize, processing tomato, potato, sugar beet,
sunflower, alfalfa (per-cutting), olive, citrus, date palm, bell
pepper, melon.

Stage lengths in the repository are indicative values for
North-African planting windows and should be calibrated locally for
operational work.

## Soil database

Nine USDA texture classes with field capacity θ_FC and permanent
wilting point θ_WP from FAO-56 Table 19: sand, loamy sand, sandy loam,
loam, silt loam, silty clay loam, clay loam, silty clay, clay.

## Running

This is a single static HTML page with three JavaScript modules. It
requires no server except for module loading — open it through a local
HTTP server:

```bash
cd fao56-scheduler
python3 -m http.server 8000
# then open http://localhost:8000
```

Or deploy to GitHub Pages (Settings → Pages → Branch: main → /root).

## Limitations

Honest ones, because an irrigation tool with hidden caveats is
dangerous:

- **Daily time step only.** Sub-daily ET, which matters for drip
  scheduling and frost-risk analysis, is not supported.
- **Single-Kc approach, not the dual-Kc (Kcb + Ke) method.** Adequate
  for planning, less accurate for highly variable ground cover or
  mulched systems. See FAO-56 §7 for the dual approach.
- **No stress coefficient.** Ks (eq. 84) is implicitly 1 — the tool
  does not down-regulate ET when depletion exceeds RAW. In practice
  this means ETc is an *upper bound* during stress.
- **No deep percolation or capillary rise modelling.** Rainfall is
  treated as effective; over-irrigation is clipped at field capacity
  but not quantified as drainage.
- **Stage lengths are indicative.** Varietal differences, sowing date,
  latitude, and stress events all shift them. Calibrate locally.
- **The Hargreaves fallback is a fallback.** Where radiation or
  sunshine data are available, use them — kRs-based estimates can drift
  by 10–15 % in windy or humid conditions.
- **No substitute for field measurement.** Decisions that affect
  livelihoods should be validated against soil-moisture sensors,
  crop-water-stress observations, and local extension services.

## Project structure

```
fao56-scheduler/
├── index.html              # structure
├── styles.css              # typography and layout
├── js/
│   ├── fao56.js            # Penman-Monteith, radiation, vapour pressure
│   ├── crops.js            # Mediterranean crop database + Kc logic
│   ├── soils.js            # texture classes + TAW/RAW
│   ├── locations.js        # Moroccan region presets
│   └── app.js              # UI orchestration
├── verify.mjs              # FAO-56 worked-example checks
├── package.json
├── LICENSE
└── README.md
```

## References

- Allen, R.G., Pereira, L.S., Raes, D. & Smith, M. (1998).
  *Crop evapotranspiration — Guidelines for computing crop water
  requirements.* FAO Irrigation and Drainage Paper No. 56, FAO, Rome.
  ISBN 92-5-104219-5.
- Hargreaves, G.H. & Samani, Z.A. (1985). *Reference crop
  evapotranspiration from temperature.* Applied Engineering in
  Agriculture, 1(2): 96–99.
- Pereira, L.S., Allen, R.G., Smith, M. & Raes, D. (2015).
  *Crop evapotranspiration estimation with FAO56: Past and future.*
  Agricultural Water Management, 147: 4–20.

## Author

Built by **Mohamed Chawki Ayach**, final-year rural-engineering student
(Morocco), as a reference tool for Mediterranean irrigation scheduling
and as a worked demonstration of FAO-56 implementation.

If you find a bug in the math, please open an issue — faithful
implementation of the reference is the point of the project.

## License

MIT. See [LICENSE](./LICENSE). Use it, fork it, teach with it; the
underlying methodology is public-domain science.
