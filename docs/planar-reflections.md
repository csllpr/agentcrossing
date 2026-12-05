# Planar reflections at Cockle Beach

**Worth enabling for first-person harbour views. Keep regular as the default.** The extra pass gives the pier a recognizable reflection at both noon and dusk for 0.61–0.70 ms of additional GPU p95 in the close view. Both camera walks averaged 60.00 FPS with the option enabled. From the town camera on the wading shelf the pass costs 0.77–0.90 ms. In that particular composition, the largest change in any 8-bit colour channel was four levels at noon and two at dusk.

Enable **Settings → Graphics → Planar reflections** to try it. For the close view, start at Harbour Landing, step off the west end of the ferry pier and follow the bank north and then east. Look south toward the side of the deck.

## Regular and planar at 1080p

![The ferry pier from the opposite bank. Each row compares regular and planar reflections at the same time of day.](evidence/planar-pier.webp)

The rails, deck and sign are visible in the water from the north bank. At noon the teal water separates the wooden silhouette from its cast shadow. At dusk the reflection takes on the darker colour of the deck. From the Cockle Beach wading shelf, the most visible change is the headland and orchard tree across the water. In the north-facing town view the shallow water changes very little. [First-person beach comparison](evidence/planar-beach-eye.webp) · [Town-view beach comparison](evidence/planar-beach-town.webp)

Each column contains native 1920 × 1080 game captures. Within each pair the player and camera transforms, simulation tick, ripple phase and clock minute match. Both use 100% render scale, 100% curvature and shadows on. Only the planar setting changes. The two wading views were captured 2.0 seconds into the saved Cockle Beach start at X 32.09, Z 39.00. The closer first-person view uses a repeatable walk from Harbour Landing, captured at 7.2 seconds at X 5.29, Z 36.44.

## What the extra pass draws

A mirrored camera draws opaque banks, buildings, bridge geometry, props and visible actors into a 640 × 360 colour target with a depth buffer. It refreshes each eligible frame so moving objects and the day clock stay in sync, and reuses the main view’s shadows. The water shader samples that target with a small ripple offset and blends silhouettes into the regular water. Depth, viewing angle and foam control how much of the reflection shows through.

Alder Bay’s horizon bends differently in the two cameras. The mirror accounts for the bend and clips geometry at the authored waterline. Reflections fade between 25 and 40 m from the player and where the bend becomes pronounced. This prevents distant hills from folding into the foreground water. Open water keeps the existing sky reflection. Disabling the option frees the target. [Mirror camera and target](../client/planar-water.js) · [Water shading](../client/island-water.js) · [Curvature](../client/town-horizon.js)

## M4 cost

Stationary GPU timings include the main shadow and colour draws and the nested reflection draw. On a 16 GB Apple M4 Mac mini, foreground Chrome 158.0.8127.108 used ANGLE Metal and a verified 1920 × 1080 drawing buffer. Each setting ran three times per pose, with the order reversed in the middle pair. Each run collected 120 alternate-frame GPU queries. Every regular query included zero mirror passes and every planar query included one 640 × 360 pass. The table reports the median of three run p95s, with differences calculated before rounding.

| Camera and location | Time | Regular GPU p95 | Planar GPU p95 | Added | Extra draws |
| --- | --- | ---: | ---: | ---: | ---: |
| Town · beach | Noon | 4.44 ms | 5.21 ms | +0.77 ms | 43 |
| Town · beach | Dusk | 4.34 ms | 5.24 ms | +0.90 ms | 42 |
| First person · beach | Noon | 4.71 ms | 5.53 ms | +0.82 ms | 82 |
| First person · beach | Dusk | 4.85 ms | 5.67 ms | +0.81 ms | 80 |
| First person · ferry pier | Noon | 3.52 ms | 4.22 ms | +0.70 ms | 15 |
| First person · ferry pier | Dusk | 3.72 ms | 4.34 ms | +0.61 ms | 15 |

The separate frame-pacing test used real keyboard input for three warmed walks from the beach start in each mode and camera.

| Beach walking route | Regular mean FPS | Planar mean FPS | Regular → planar frame p95 | Intervals over 25 ms, regular → planar |
| --- | ---: | ---: | ---: | ---: |
| Town | 60.01 | 60.00 | 18.3 → 18.1 ms | 0/578 → 0/577 |
| First person | 59.99 | 60.00 | 18.1 → 18.2 ms | 0/578 → 0/576 |

In one fresh-page toggle test on the warm host, first enable took 60.8 ms from the checkbox change to CPU submission of the first frame with a reflection. Re-enabling it in the same scene took 15.8 ms. These one-off activation times are separate from the steady-state GPU measurements.

[Individual GPU runs, triangle counts and walking results](evidence/planar-profile.json)

## Play checks

The checkbox sequence off → on → off → on produced zero → one → zero → one mirror submissions per frame. At 75% render scale the 1080p test viewport produced a 480 × 270 mirror. Looking above the water, entering a cottage and diving each suspended the pass. Turning back toward water, leaving the cottage and surfacing restored it. Reload preserved the option and Restore defaults turned it off.

With planar reflections enabled, the field replay caught and donated the minnow, moth and whelk in both towns, including the first-person dive. The graphics checks reported no WebGL errors or context loss. All 148 headless tests and the desktop Backstage/Play regression passed. [Frame and camera checks](../tests/desktop-gpu-profile.js) · [Mirror projection tests](../tests/planar-water.test.js) · [Field replay](../tests/desktop-field.js)

## Replay

Use a disposable project and a local host as described in the README. Run the same commands once per mode. Add `--planar` for the experimental setting.

```sh
node tests/desktop-beach-captures.js --1080p /tmp/beach-regular
node tests/desktop-beach-captures.js --1080p --pier-view /tmp/pier-regular
node tests/desktop-gpu-profile.js --1080p --beach-views --pier-view
MAP_ID=alder-bay START_ID=cockle-beach node tests/desktop-profile.js --1080p
MAP_ID=alder-bay START_ID=cockle-beach node tests/desktop-profile.js --1080p --first-person
```

[Regular and exploration performance targets](rendering-performance.md)
