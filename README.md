# Trim Press Tonnage Calculator

**Live demo:** https://zov911.github.io/trim-press-tonnage-calculator/

[![Trim Press Tonnage Calculator: Trim press tonnage for castings, forgings and sheet metal](og.png)](https://zov911.github.io/trim-press-tonnage-calculator/)

Calculates the trimming and blanking force for die castings, forgings and sheet metal, then recommends a press capacity class. Results update live in US or metric units.

## Features

- **21 materials in 3 categories plus custom:**
  - *Die-cast:* A380/ADC12, A360, structural HPDC (AlSi10MnMg), Zamak 3, Zamak 5, ZA-8, AZ91D magnesium
  - *Sheet & plate:* aluminum 1100/5052/6061, copper, brass, mild steel, HSLA, stainless 304/316, AHSS DP600/DP980
  - *Forgings:* steel hot trim, steel cold trim, aluminum
  - *Custom:* enter any shear strength in MPa or ksi
- **One source of truth for material data:** shear strength is stored in MPa, so US and metric results always agree
- **Trim-line shapes:** round, square, rectangle, slot, or a custom/CAD perimeter, plus extra cut length for holes, gates and overflows
- **Die factors:** parts per stroke (multi-cavity), stripping allowance and safety margin
- **Press class recommendation** from standard capacities (10–1,600 t), targeting ≤ 80% working load
- **Engineering notes** for the selected material: gate breakout, hot-trim temperature sensitivity, AHSS snap-through and clearance, hydraulic vs mechanical tonnage curves, off-center loading
- Copy summary, shareable links, print, and a mobile layout

## See it in 3D

Four interactive three.js models live in [`3d/`](3d/) ([open](https://zov911.github.io/trim-press-tonnage-calculator/3d/)):

- **[Press anatomy](https://zov911.github.io/trim-press-tonnage-calculator/3d/anatomy.html):** a straight-side mechanical press with 17 labelled parts, x-ray, section cut, explode, a "follow the power" tour and per-part actions (take out, disengage the clutch, break the light curtain, roll out the bolster for a die change).
- **[Blanking physics](https://zov911.github.io/trim-press-tonnage-calculator/3d/physics.html):** a live blanking simulation: tonnage curve vs cutting force, flywheel slowdown, snap-through, strip feed and parts falling into a bin. Opens with the calculator's current job.
- **[Die assembly](https://zov911.github.io/trim-press-tonnage-calculator/3d/assembly.html):** a blanking die set taken apart and put back together step by step; remove, isolate or turn any single part.
- **[Stamping line](https://zov911.github.io/trim-press-tonnage-calculator/3d/line.html):** coil to parts on the flow: decoiler, straightener rolls, loop, servo feeder, the press with a 4-station progressive die, conveyor and scrap chopper, with buttons per machine.

The physics behind them is unit-tested (`node --test 3d/test/physics.test.mjs`). Details in [`3d/README.md`](3d/README.md).

## Method

```
F = cut length × thickness × shear strength × parts per stroke × (1 + stripping) × (1 + safety margin)
```

Results are given in kN, US tons and metric tonnes. Shear strengths are typical room-temperature handbook values (hot-trim values are approximate). Use certified material data and press-builder review for final design.

## Tech

A single self-contained `index.html`: vanilla HTML, CSS and JavaScript with no build step and no dependencies (Google Fonts only).

## More from zov911

| Tool | What it does |
|---|---|
| [B2B Revenue Engine](https://zov911.github.io/b2b-revenue-engine/) | Price the revenue leaking between marketing and sales |
| [AI Lead Qualification Agent](https://zov911.github.io/ai-lead-qualification-agent/) | Score, qualify and route inbound leads inside the CRM |
| [Marketing Signal Dashboard](https://zov911.github.io/marketing-signal-dashboard/) | GA4, Search Console and sGTM with six attribution models |
| [Release Launch Kit](https://zov911.github.io/release-launch-kit/) | Turn release notes into launch content for every channel |
| [FINTRAC Fines Calculator](https://zov911.github.io/fintrac-fines-calculator/) | Estimate AML penalty exposure under Canada's 2026 rules |
| [FINTRAC Report Checker](https://zov911.github.io/fintrac-report-checker/) | Check which FINTRAC report a transaction needs and when |
| [DFIR Investigation Builder](https://zov911.github.io/dfir-investigation-builder/) | Build a prioritized forensic artifact checklist for a case |
| [Generator Sizing Calculator](https://zov911.github.io/generator-sizing-calculator/) | Size a standby or prime generator with derating and fuel burn |
| [Production Target Calculator](https://zov911.github.io/production-target-calculator/) | Case targets, cycle time and staffing for assembly lines |
| [Foodservice ROI Calculator](https://zov911.github.io/foodservice-roi-calculator/) | Business case for foodservice software in senior living |
| [Ideas Lab](https://zov911.github.io/ideas-lab/) | Vote on the AI agents and calculators zov911 builds next |
| [Talk to Your Analytics](https://github.com/zov911/talk-to-your-analytics) | Ask Claude why leads dropped across GA4, Search Console and HubSpot |

---

## Want this calculator for your business?

I build custom engineering calculators and product configurators for press builders, die shops and foundries. They match your machines and brand, and send qualified quote requests to your sales team.

**Reach out → [zov911.com](https://zov911.com)**

© zov911. All rights reserved.
