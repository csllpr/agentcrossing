# Cockle Beach visual polish

The water now reflects Alder Bay’s changing sky. In the town camera, ripples break up the sky colour beside the player. At eye level, the band of open water looking west toward the ferry picks up the peach horizon at dusk. The sand shelf stays visible underfoot.

## Matched captures

Both builds start at the saved Cockle Beach marker. The player walks 4.41 m west and stops in 25 cm of water. Each pair has the same player and camera transforms, town clock, simulation tick, 1280 × 738 drawing buffer, shadows and exposure. The panels contain native-resolution game pixels with the HUD hidden. Open a sheet for the full-size frames.

![Noon, before and after in the town and first-person cameras](evidence/cockle-polish-noon.webp)

![Dusk, before and after in the town and first-person cameras](evidence/cockle-polish-dusk.webp)

The same route was also captured at midnight to check the moonlit water. [Midnight comparison](evidence/cockle-polish-midnight.webp) · [Capture driver](../tests/desktop-beach-captures.js)

## What changed

- **Water.** The original water draw samples the live sky palette and cloud mask in the reflected viewing direction. The existing ripple tile now carries two surface slopes alongside its painted crests. The orthographic camera has parallel viewing rays, while first person reflects the ray from the eye to each point on the curved water. Reflection strength increases at grazing angles and falls in shallow water. Foam and wake take precedence. The underwater backing surface now sits beneath the deepest authored relief, removing a straight seam across the visible sand shelf. [Water material](../client/island-water.js) · [Shared sky](../client/daylight.js)
- **Horizon.** The ferry sign appeared suspended above the pier in the original first-person view. Outdoor civic fixtures and rebuilt activity stations now use the terrain’s curvature, shadow depth and visibility bounds. Fixtures outside the view can be culled, which affects the total frame cost below. [Civic fixtures](../client/town-life-view.js) · [Horizon](../client/town-horizon.js)
- **Ground contact.** Standing actors and placed furniture share an instanced draw of soft patches. A patch follows its support and weakens as the actor lifts off. Open water suppresses it. A seated actor uses the furniture’s patch. The comparison shows Robin and a chair placed during play, with directional shadows off so the contact is visible on its own. [Garden Plaza contact comparison](evidence/movable-contacts.png) · [Contact shading](../client/contact-shading.js)
- **First-person enamel.** The equipped lagoon-dyed can was compared at three headings in Kitchen Garden at 18:00. The procedural sky and a local 1K overcast HDR panorama brightened the shaded side. The shipped Phong material already produced a warm moving highlight on the handle and barrel and preserved better contrast. It remains the default. The two trial probes were matched for overhead grey irradiance at the same exposure. [Nine matched crops](evidence/first-person-enamel-dusk.jpg) · [Trial HDRI by Greg Zaal](https://polyhaven.com/a/kloppenheim_01)

## GPU cost

The 0.50 ms allowance below applied to this milestone at 1280 × 738. Future graphics work uses the [1080p M4 performance targets](rendering-performance.md).

All runs used foreground Chrome 158.0.8127.108 on an Apple M4 at 1280 × 738 and render scale 1. The baseline was `ff58f5e`. For each case, baseline and candidate ran alternately three times, one browser workload at a time. Each run collected 120 valid alternate-frame WebGL timer queries around the shadow and colour draws. The table reports the median of the three run p95s.

For the four captures, the Settings pause held the simulation at 2.00 s while the renderer continued to draw the exact pose. The independent water control used the candidate build with only `client/island-water.js` restored from the baseline. Three more runs on that control estimate the cost of the water changes with the new contact shading and fixture culling present.

| Captured view | Baseline GPU p95 | Shipped GPU p95 | Total change | Estimated water-only change |
| --- | ---: | ---: | ---: | ---: |
| Town · noon | 3.43 ms | 3.53 ms | +0.09 ms | +0.04 ms |
| Town · dusk | 3.32 ms | 3.42 ms | +0.11 ms | +0.08 ms |
| First person · noon | 3.46 ms | 3.63 ms | +0.17 ms | +0.04 ms |
| First person · dusk | 3.54 ms | 3.70 ms | +0.16 ms | +0.11 ms |

The stationary route checks below use their original spawn framing at noon with residents active. The walking numbers come from three warm keyboard repetitions per route. Browser frame intervals include scheduling and compositing. GPU time is measured separately.

| Route | Shadows | Baseline → shipped GPU p95 | Baseline → shipped walk p95 |
| --- | --- | ---: | ---: |
| Market Square | On | 3.33 → 3.40 ms | 17.4 → 17.4 ms |
| Market Square | Off | 2.33 → 2.32 ms | — |
| Cockle Beach | On | 3.36 → 3.28 ms | 18.1 → 17.4 ms |
| Garden Plaza | On | 2.30 → 2.22 ms | 17.5 → 17.3 ms |

The combined effects stayed inside the proposed 0.50 ms allowance on the median of three p95s for each view. Individual runs varied. In the third first-person noon pair, p95 rose from 3.46 to 4.11 ms, a 0.65 ms increase. All three walking routes held a 16.7 ms median and met the 1 ms p95 regression allowance. Differences in the tables are calculated before rounding. [Individual runs and draw counts](evidence/visual-polish-profile.json)

These measurements cover a 16 GB M4 Mac mini. Laptop battery power, thermal behaviour and sustained pacing on a lower-power GPU remain unmeasured.

## Play checks

At 18:00 in first person, a 75%-scale run with shadows off and curvature at 200% rendered at 960 × 553. The player walked from dry sand into the shallows and turned along the beach. Chrome reported a healthy WebGL context with no shader errors.

With a warm local host and browser, three fresh cache-disabled contexts per build reached the first real WASD displacement in a median 1,070 ms on baseline and 1,077 ms on the candidate. First-render medians were 689 and 695 ms, respectively. One warm-up per build was discarded. These short startup measurements varied more between launches than the 7 ms difference.

All 145 headless tests passed and the simulation trace completed watering. In both towns the field replay cast, waited for the bite prompt, hooked and reeled a minnow, then dived for a whelk and verified the donations. The desktop regression also exercised both day cycles, edited terrain, bridge crossings and furniture placement on a disposable project. The shipped project remained byte-identical. [Field replay](../tests/desktop-field.js) · [Desktop regression](../tests/desktop-acceptance.js)

## Replay

Use disposable hosts for baseline revision `ff58f5e` and the checkout under test. Select each host with `PLAZA_URL`. Run one headed Chrome workload at a time. The capture driver writes six frames and their camera/player records. The GPU profiler prints elapsed milliseconds from hardware timer queries and reports when the extension is unavailable.

```sh
PLAZA_URL=http://127.0.0.1:4173 node tests/desktop-beach-captures.js /tmp/cockle-after
PLAZA_URL=http://127.0.0.1:4173 node tests/desktop-gpu-profile.js --beach-views
PLAZA_URL=http://127.0.0.1:4173 node tests/desktop-gpu-profile.js
MAP_ID=alder-bay START_ID=cockle-beach node tests/desktop-profile.js
```

[Original milestone, references and proposed budgets](visual-polish.md)
