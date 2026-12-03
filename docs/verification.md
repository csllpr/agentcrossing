# First playable verification

Verified December 3, 2026. The shipped Garden Plaza starts with Robin, three trees, and dry placement `bed-01` at (5, −0.5) m.

## Full-size town

Alder Bay is the default map. Its eight named test starts, five bank-to-bank crossings, four slopes and ferry pier connect to the same walking network. The full suite now includes multi-resident decision, conversation and watering tests. [Town atlas and verification](alder-bay.md).

## Garden Plaza simulation and authoring

`npm test` passed **22 of 22** checks. These include watering exactly once, holding position and progress through conversation, resuming with the gardening controller, waiting with the alternate controller, rejecting an out-of-range attempt and observing that rejection, and discarding a delayed decision after interruption. Terrain scenarios cover ocean boundaries, water blocked outside bridge decks, all four slope directions, cliff interactions, actor starts in water, resident detours over bridges and resident ascents. Geometry checks cover the east–west road and transformed cottage entrances. Additional checks cover a rotated obstacle, a relocated target, rename and transform persistence, usage links, malformed records, missing assets and conflicting or failed saves.

`npm run trace` follows the same code as Play. In the shipped scenario at 0.85 s the simulation records that the player spoke within range and interrupted walking. The resident observes that outcome and proposes listening. At 2.85 s dismissal triggers another observation with the same target ID. Robin proposes walking, arrives, then waters the bed.

**All six desktop acceptance steps passed** using a disposable project, including restarting both the browser and authoring host. Mira's saved name appeared in conversation, each tree usage link selected its own placement, and the relocated bed became wet in Play. Returning to the editor restored the selection and the saved dry bed. The driver checked the original project byte for byte. [Full observations and replay command](desktop-acceptance.md).

Additional browser checks covered drag, pan, zoom, fit, overlays, unsaved launch and return, broken references and conflicting external edits. The tree preview responded to orbit and zoom and restored its original image on reset. The waiting controller used the same conversation UI and released player control on dismissal.

## Garden Plaza island

![Garden Plaza with East River and the terrace](evidence/island-play.png)

Garden Plaza is the 28 × 20 m regression island. The recording used the local saved resident spawn. The tour follows Plaza Road to the slope, climbs North Terrace, descends to Plaza Bridge and returns over North Footbridge. The desktop replay also edits all six terrain categories before restarting and walking the changed map. [Island walkthrough](evidence/island-tour.mp4) · [Terrain editor](evidence/island-backstage.png) · [Edited-island acceptance](desktop-acceptance.md).

## Plaza alignment pass

![Garden Plaza with the flower bed beside the east–west road](evidence/aligned-plaza.png)

The camera now faces due north. Play and Backstage render the same 2.8 m-wide road along Z = 2 m and join it to each cottage’s transformed front step. The original scene drifted 0.71 m north over 5.41 m of D travel. In the corrected scene D carried the player 15.02 m east at constant Z. The rendered south edge stayed level to within one pixel in a separate traversal. [Desktop acceptance measurements](desktop-acceptance.md).

In the recording, the player holds D from the cottage until they pass the flower bed, then walks west with A as Robin finishes watering. At about 13 s the player restarts, approaches Robin from the road and interrupts the walk. Dismissing the conversation lets Robin continue to the bed and water it. [Gameplay recording](evidence/garden-plaza.mp4) · [Backstage view](evidence/backstage.png)

The outdoor reference study compares Nintendo screenshots with the camera, foliage, light and water choices in the current client. [Rendering study and matched captures](rendering-study.md).

## Original lighting comparison

| Initial lighting | Revised lighting |
| --- | --- |
| ![Initial lighting at the cottage path](evidence/baseline.png) | ![Same viewpoint after the lighting pass](evidence/final.png) |

These matched captures show the first commit (`b2af6ed`). Its camera looked down about 30.5° from just east of south.

The first walk showed a yellow-green haze over the resident's face and watering can. One lighting pass moved the fog start behind the foreground, cooled the sky fill and increased the directional light. The comparison holds the meshes, camera, shadows, resolution and render scale constant. The can rim and Robin's shaded profile remain distinct from the lawn.

## Desktop frame times

| Build | Warm-route samples | Median | 95th percentile | Maximum |
| --- | ---: | ---: | ---: | ---: |
| Initial lighting | 575 | 16.7 ms | 17.5 ms | 17.7 ms |
| Revised lighting | 573 | 16.7 ms | 17.4 ms | 17.8 ms |
| Aligned plaza | 575 | 16.7 ms | 18.1 ms | 18.6 ms |
| Island terrain | 574 | 16.7 ms | 17.4 ms | 17.7 ms |
| Daylight rendering pass | 577 | 16.7 ms | 18.2 ms | 18.7 ms |

Measured foreground Chrome 158.0.8127.89 on a 16 GB Apple M4 Mac mini with a 60 Hz display. Three.js uses WebGL 2 through ANGLE Metal on the Apple M4 GPU. Chrome reported WebGL and GPU compositing enabled. The window viewport was 1280 × 800 CSS pixels, the scene drawing buffer was 1280 × 738, and render scale and device pixel ratio were 1.

Each pass warmed up by walking the route, then restarted the plaza and sampled three repetitions. From the cottage path the player moved right, up toward the tree, right past it and down to the resident. The two original lighting screenshots show the starting viewpoint of the first measured repetition. Measurements are animation-frame intervals during movement, with video recording disabled.

To repeat the measurement against a running host with the shipped plaza, run `node tests/desktop-profile.js /tmp/plaza.png` with desktop Chrome installed.

## Review boundary

Desktop acceptance and timing cover the Mac and Chrome configuration above. Visual fidelity against a supplied reference and performance on other hardware remain unverified. The first art-direction decision is whether the current camera gives Robin and the can enough presence during the walk, while keeping the bed visible.
