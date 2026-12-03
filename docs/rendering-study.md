# Outdoor rendering study

The first thing to borrow from *Animal Crossing: New Horizons* is its sense of scale. You can read a whole tree, an individual orange and the patch of ground where the tree meets the lawn at the same camera distance. Garden Plaza already had the right objects. Its canopy hid most of its fruit, the grass had one dominant colour, and water filled the background all the way to the top of the screen.

## Four reference frames

Click a Nintendo still for the full-size image. The captions describe what is visible in the frame.

| Orchard and stone path | Vaulting the river |
| --- | --- |
| [![Orchard, fruit trees and a stone path](https://animalcrossing.nintendo.com/new-horizons/assets/img/explore/thumbnail-acnh-explore-decorating-5-2x.jpg)](https://animalcrossing.nintendo.com/new-horizons/assets/img/explore/thumbnail-acnh-explore-decorating-5-2x.jpg) | [![Player vaulting between two grassy riverbanks](https://animalcrossing.nintendo.com/new-horizons/assets/img/explore/thumbnail-acnh-explore-polevaulting-2x.jpg)](https://animalcrossing.nintendo.com/new-horizons/assets/img/explore/thumbnail-acnh-explore-polevaulting-2x.jpg) |
| The canopy reads in large clusters. Fruit stands out at their edges. Small grass marks break up the lawn without interrupting the path. | A strip of sky sits behind the land. Bright turf, the exposed bank face, reflected shapes and the splash each mark a different depth. |

| Beach campsite | Evening campfire |
| --- | --- |
| [![Beach campsite seen from above](https://www.nintendo.com/jp/switch/acbaa/assets/images/guide/card_01_pic02.jpg)](https://www.nintendo.com/jp/switch/acbaa/assets/images/guide/card_01_pic02.jpg) | [![Outdoor campsite in evening light](https://animalcrossing.nintendo.com/new-horizons/assets/img/explore/thumbnail-acnh-explore-decorating-4-2x.jpg)](https://animalcrossing.nintendo.com/new-horizons/assets/img/explore/thumbnail-acnh-explore-decorating-4-2x.jpg) |
| From land to sea, the dry sand darkens at the wet edge, then breaks into pale foam and blue-green water. That sequence makes the shoreline readable from above. | Dusk changes the colour of the clearing as a whole. The flame draws the eye to a small warm area, with darker, cooler foliage around it. |

Reference images © Nintendo, hosted in Nintendo’s [exploration gallery](https://animalcrossing.nintendo.com/new-horizons/explore/) and [Japanese island guide](https://www.nintendo.com/jp/switch/acbaa/guide/index.html#c01).

## What the technical sources establish

**Camera and horizon.** In the *City Folk* developer interview, Nintendo explains that drum-shaped terrain let the player see the sky while looking down at the ground. The vaulting still shows the compositional effect in *New Horizons*. NotSlot demonstrates one independent implementation that offsets vertices with distance and explains why mesh density and culling matter when the displayed world bends. Nintendo’s exact *New Horizons* camera and deformation parameters remain undocumented in these sources. [Nintendo developer interview](https://iwataasks.nintendo.com/interviews/wii/accf/0/4/) · [World Bending Effect, NotSlot](https://notslot.com/tutorials/2020/04/world-bending-effect)

**Shape, lighting and materials.** Nintendo’s furniture design lead describes building props that retain their distinguishing characteristics from all sides within a common visual style and grid. Digital Foundry’s retail Switch analysis examines how hair and other surfaces respond to light, and identifies contact darkening between objects. For our scene, the practical question is whether the tree roots feel planted and the watering can reads as enamel beside Robin’s matte apron. A still alone cannot identify the occlusion algorithm or material model. [Nintendo’s account of HD prop design](https://www.nintendo.co.jp/jobs/keyword/90.html) · [Digital Foundry’s retail analysis](https://www.youtube.com/watch?v=Iw5epbkgSQM)

**Foliage and seasonal colour.** An independent reconstruction from ACNH textures found grayscale values selecting colours across a palette texture, with different rows supplying seasonal variations. A lawn can thus change colour through the year while retaining the same arrangement of grass motifs. Garden Plaza uses a fixed daylight palette for this pass. [Goated Games’ seasonal material reconstruction](https://goated.games/blog/2024/ac-shader/)

**Water and shore.** The river still shows reflected shapes and a localized splash. The beach still shows foam following the shore. Those images establish the cues, while the reflection method remains unknown. Cyanilux demonstrates how to animate incoming crests, a thinner advancing wash and a wet-sand edge using shoreline coordinates or depth. The mesh approach suits our island because its banks already have authored edges. [Cyanilux’s shoreline shader breakdown](https://www.cyanilux.com/tutorials/shoreline-shader-breakdown/)

## Garden Plaza experiments

| Before | Selected daylight pass |
| --- | --- |
| [![Original daylight view](evidence/daylight-before.png)](evidence/daylight-before.png) | [![Selected daylight view](evidence/daylight-final.png)](evidence/daylight-final.png) |

Both images use the same saved plaza, player spawn, viewport and render scale. The camera framing changes intentionally. The walking clip also shows the water and foam in motion. [20-second island walkthrough](evidence/island-tour.mp4)

- **Horizon.** I tried a perspective lens first. That gave the nearer bridge more scale, but off-centre north–south edges converged as the player walked. The selected view uses a due-north orthographic camera pitched down about 25°. Two metres beyond the north shore, a quadratic drop in the ocean mesh exposes a painted sky. Roads, bridge decks, picking and resident positions keep the same map coordinates. [Perspective trial](evidence/daylight-perspective-trial.png)
- **Orchard.** Each fruit sits outside the crown and has a readable stem. Layered boughs, tapered leaf accents and a flared trunk give the eye three sizes of detail. The tree remains one opaque draw per instance in Play and in the Backstage asset preview.
- **Light and ground.** A warm sun and cool sky fill separate lit surfaces from shade. A wider shadow filter softens the cast edge, while soft darkening baked around fixed footprints anchors their bases. The grass texture combines metre-scale colour patches with small groups of blades. A narrow specular highlight distinguishes the enamel can from cloth.
- **Water.** Distance from banks and the coast controls mint shallows, deeper river colour and blue offshore water. Two drifting samples of one original ripple tile produce intermittent glints. A broken foam crest moves along the shoreline ribbon on a separate rhythm. Both the water and the foam receive shadows. The dusk image remains a reference for a later lighting decision.

All game geometry, textures and shader changes in this pass are original. The daylight pass runs locally without fetching the reference images.

## Desktop result

Measured foreground Chrome 158 on the Apple M4 using hardware-accelerated WebGL 2. Both builds used a 1280 × 738 drawing buffer at render scale 1 on a 60 Hz display. The driver warmed the route, restarted the scene, then repeated the same movement three times with recording disabled.

| Build | Frame intervals | Median | 95th percentile |
| --- | ---: | ---: | ---: |
| Original island | 575 | 16.7 ms | 17.5 ms |
| Selected daylight pass | 577 | 16.7 ms | 18.2 ms |

The median held steady. The 95th percentile was 0.7 ms higher in this run. These are browser frame intervals on one machine. They include scheduling as well as rendering. [Replay the route](../tests/desktop-profile.js)
