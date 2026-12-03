# First playable verification

Verified December 3, 2026. The shipped Garden Plaza starts with Robin, one tree, and dry placement `bed-01` at (5.4, 1.7) m.

## Simulation and authoring

`npm test` passed **11 of 11** checks. These include watering exactly once, holding position and progress through conversation, resuming with the gardening controller, waiting with the alternate controller, rejecting an out-of-range attempt and observing that rejection, and discarding a delayed decision after interruption. Additional checks cover a rotated obstacle, a relocated target, rename and transform persistence, usage links, malformed records, missing assets and conflicting or failed saves.

`npm run trace` follows the same code as Play. In the shipped scenario at 0.42 s the simulation records that the player spoke within range and interrupted walking. The resident observes that outcome and proposes listening. At 2.42 s dismissal triggers another observation with the same target ID. Robin proposes walking, arrives, then waters the bed.

**All six desktop acceptance steps passed** using a disposable project, including restarting both the browser and authoring host. Mira's saved name appeared in conversation, both tree usage links selected their own placement, and the relocated bed became wet in Play. Returning to the editor restored the selection and the saved dry bed. The driver checked the original project byte for byte. [Full observations and replay command](desktop-acceptance.md).

Additional browser checks covered drag, pan, zoom, fit, overlays, unsaved launch and return, broken references and conflicting external edits. The tree preview responded to orbit and zoom and restored its original image on reset. The waiting controller used the same conversation UI and released player control on dismissal.

## Gameplay captures

| Baseline | Final |
| --- | --- |
| ![Initial lighting at the cottage path](evidence/baseline.png) | ![Same viewpoint after the lighting pass](evidence/final.png) |

No ACNH reference image accompanied the brief. The provisional orthographic camera looks down about 30.5° from just east of south. Its follow target moves by 66% of the player's displacement. This lets the player, resident, can and short walk to the bed share the frame.

The first walk showed a yellow-green haze over the resident's face and watering can. One lighting pass moved the fog start behind the foreground, cooled the sky fill and increased the directional light. The comparison holds the meshes, camera, shadows, resolution and render scale constant. The can rim and Robin's shaded profile remain distinct from the lawn.

[30-second gameplay recording](evidence/garden-plaza.mp4) · [Backstage with the resident spawn selected](evidence/backstage.png)

The first half shows uninterrupted watering and the soil changing colour. At about 14 s the player restarts, walks to Robin and speaks. After **Continue**, Robin walks to the bed and finishes watering again.

## Desktop frame times

| Lighting | Warm-route samples | Median | 95th percentile | Maximum |
| --- | ---: | ---: | ---: | ---: |
| Baseline | 575 | 16.7 ms | 17.5 ms | 17.7 ms |
| Final | 573 | 16.7 ms | 17.4 ms | 17.8 ms |

Measured foreground Chrome 158.0.8127.89 on a 16 GB Apple M4 Mac mini with a 60 Hz display. Three.js uses WebGL 2 through ANGLE Metal on the Apple M4 GPU. Chrome reported WebGL and GPU compositing enabled. The window viewport was 1280 × 800 CSS pixels, the scene drawing buffer was 1280 × 738, and render scale and device pixel ratio were 1.

Each pass warmed up by walking the route, then restarted the plaza and sampled three repetitions. From the cottage path the player moved right, up toward the tree, right past it and down to the resident. Each screenshot shows the starting viewpoint of the first measured repetition. Measurements are animation-frame intervals during movement, with video recording disabled. The one-tenth-millisecond difference in the 95th percentile is within ordinary run variation.

To repeat the measurement against a running host with the shipped plaza, run `node tests/desktop-profile.js /tmp/plaza.png` with desktop Chrome installed.

## Review boundary

Desktop acceptance and timing cover the Mac and Chrome configuration above. Visual fidelity against a supplied reference and performance on other hardware remain unverified. The first art-direction decision is whether the current camera gives Robin and the can enough presence during the walk, while keeping the bed visible.
