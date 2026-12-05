# Optional lighting in Alder Bay

Four independent controls are available under **Play → Settings → Graphics**. All default off. Cottage bounce lighting has the clearest effect indoors. Outdoors, contact-hardening shadows add canopy softness at a modest cost, ambient occlusion adds depth to architectural details, and volumetric lighting makes low sunlight visible through the orchard.

![Four matched regular and enhanced crops from actual play, showing the cottage, canopy, civic hall and morning orchard](evidence/lighting-options.webp)

## Where to see each effect

| Option | Where to look | How it works |
| --- | --- | --- |
| **Cottage bounce lighting** | In Garden Plaza, enter the cottage and walk between the door and windows. The noon light on the floorboards and shaded panels is more noticeable than the tint on the player’s blue shirt. The glass and room light both track dusk. | The room shell, finish colours, windows and entrance supply a diffuse lighting bake. A grid of 75 spherical-harmonic probes, or 105 in an expanded room, represents daylight from the openings and one bounce off fixed surfaces. Actors and furnishings sample the field as they move. Moving furniture receives light; expansion and finish changes rebuild the shell bake. [Noon and dusk](evidence/cottage-probe-lighting.webp) · [Same outfit at two positions](evidence/cottage-probe-avatar.png) · [Implementation](../client/cottage-bounce.js) |
| **Contact-hardening shadows** | In East Orchard at noon, compare the shadow touching a trunk with the edge of the canopy’s shadow on the path. In the square, compare the shadow at a bench leg with its far end. | A blocker search on the sun’s existing 2048² depth map estimates the distance between the blocker and receiving surface. That distance sets the width of the filter. Each of its 25 disk positions interpolates visibility across four shadow texels. This option requires **Shadows**. [Sun shadow filter](../client/soft-shadows.js) |
| **Ambient occlusion** | Face the civic hall. The band below the eaves, window trim and stall shelves pick up short-range shading. | Ground-truth ambient occlusion (GTAO) searches for occluding geometry up to 0.8 m away in a curved depth/normal view. The horizon search and denoise run at half width and height. The full-resolution guide limits bleeding across depth and normal edges. The sky, transparent water, emissive exterior windows and fine instanced meadow plants are excluded from the guide. [AO passes](../client/ambient-occlusion.js) |
| **Volumetric lighting** | Select East Orchard, switch to first person and set the clock to **07:00**. The tree crowns and market awning interrupt the warm light between the camera and the ground. | A half-resolution pass takes 32 samples along each viewing ray, terminating at the visible surface or 38 m. It integrates low-lying mist against the live sun shadow map. A depth-aware composite keeps foreground edges readable. This outdoor sunlight effect fades at twilight and requires **Shadows**. [Full orchard comparison](evidence/orchard-volumetric-light.webp) · [Scattering and composite](../client/volumetric-lighting.js) |

## Model silhouettes and contact shadows

In the civic hall close-up, the tabby's rounded head, tail and watering can serve as both the visible geometry and the shadow casters. Rounded foreground pieces now use more segments where their radius warrants it. The shirt fits inside the apron, the tail colours meet at one ring, and idle feet meet the paving at ground level.

![Before and after at the civic hall with ambient occlusion and contact-hardening shadows enabled](evidence/model-shadow-edges.webp)

The AO pass records how much depth varies across each pixel so sloped surfaces receive occlusion across their antialiased samples. Its bilateral filter covers the full repeating sample pattern. The sun filter compares against the receiver plane at each shadow texel and interpolates the four visibility results. On walls lit at a shallow angle, it widens the filter along the line of equal light-space depth. This smooths stair steps under the eaves while keeping the shadow beneath a foot sharp.

At this noon hall pose on the M4, whole-frame GPU p95 with both effects enabled went from 7.06 ms to 8.69 ms. With both disabled it went from 4.15 ms to 4.41 ms. Each figure is the median of three 120-sample runs at 1920 × 1080. With all four lighting options enabled, three first-person walks through East Orchard averaged 60.00 FPS with a 17.4 ms p95 frame interval.

Replay the first-person close-up with `node tests/desktop-lighting-study.js /tmp/lighting-study --case hall`. Select `--case paving` for the ground-level detail. Run `node tests/desktop-shading-coverage.js` for the isolated slope, foreground occluder and shadow-edge checks.

## Measured cost at 1080p

In the initial lighting study (`ecf5737`) on the 16 GB M4 Mac mini, the two walking routes with all four switches enabled averaged **59.99 FPS**. The stationary measurements below cover full GPU rendering, including the shadow map, any auxiliary geometry and fullscreen passes, and the final composite. Cottage bounce lighting activates in a room, while volumetric sunlight activates outdoors. Planar water reflections were off for these comparisons.

Foreground Chrome 158.0.8127.108 used ANGLE Metal, a verified 1920 × 1080 WebGL buffer, regular 100% render scale, 100% curvature and shadows on. Each stationary case used three runs of 120 asynchronous timer queries per setting. The middle run reversed the setting order. The table uses the median of the three run p95s. Each pair used the same camera, player state and frozen time. Differences are calculated before rounding.

| Matched pose | Enabled | Regular GPU p95 | Candidate GPU p95 | Added |
| --- | --- | ---: | ---: | ---: |
| Cottage · town · noon | Cottage bounce lighting | 2.13 ms | 2.17 ms | +0.05 ms |
| Cottage · first person · dusk | Cottage bounce lighting | 2.28 ms | 2.59 ms | +0.31 ms |
| Cottage · first person · dusk | All four selected | 2.28 ms | 7.44 ms | +5.16 ms |
| East Orchard · town · noon | Contact-hardening shadows | 4.04 ms | 4.48 ms | +0.45 ms |
| Market Square · town · noon | Ambient occlusion | 4.23 ms | 6.08 ms | +1.85 ms |
| Market Square · town · noon | All four selected | 4.23 ms | 8.69 ms | +4.46 ms |
| Civic hall · first person · noon | Ambient occlusion | 4.16 ms | 6.69 ms | +2.53 ms |
| East Orchard · first person · 07:00 | Volumetric lighting | 3.85 ms | 6.27 ms | +2.42 ms |
| East Orchard · first person · 07:00 | All four selected | 3.85 ms | 8.61 ms | +4.76 ms |

| Warm keyboard route | Regular FPS | All four FPS | Frame p95, regular → all four | Intervals over 25 ms, regular → all four |
| --- | ---: | ---: | ---: | ---: |
| Market Square · Town | 60.00 | 59.99 | 18.4 → 18.4 ms | 0/578 → 0/578 |
| East Orchard · First person | 59.99 | 59.99 | 18.3 → 17.6 ms | 0/578 → 0/577 |

A separate first-enable check on a warm host measured the time from a checkbox click to CPU submission of the first enhanced frame. The four results were 66 ms for cottage bounce lighting, 55 ms for contact-hardening shadows, 43 ms for ambient occlusion and 71 ms for volumetric lighting. Each was measured once. The stationary table measures warmed rendering.

Each walking row pools three repetitions. Frame intervals come from Play’s animation loop. The measured costs cover these routes and hardware. [Individual runs and draw counts](evidence/lighting-options-profile.json) · [Graphics targets](rendering-performance.md)

## Verification and replay

The four preferences persisted across reload and cleared with Restore defaults. Entering and expanding a room, returning outdoors, switching cameras, resizing the window and diving exercised the effect lifecycles. With planar water and all four new switches enabled, the mirror, AO and mist worked together. The underwater scene skipped the outdoor passes and restored them on surfacing. Two enable/disable cycles returned renderer texture and geometry counts to their previous values. All 154 headless tests passed, as did the Backstage regression and the fishing, diving and donation replays in both towns with the effects enabled.

An RGBA8 fallback was exercised for both AO and scattering on the M4. In the combined sunrise view the largest colour-channel difference from the half-float path was 5/255. The volumetric path renders the scene offscreen to read its depth; existing distant fog and antialiased silhouette edges can blend slightly differently. A zero-density control had a mean channel difference of 0.15/255 versus regular.

Start a disposable local host as described in the README. The capture driver writes PNGs, poses and per-run measurements. Set `PLAZA_URL` for a host other than the default.

```sh
node tests/desktop-lighting-study.js /tmp/lighting-study --profile
MAP_ID=alder-bay START_ID=market-square node tests/desktop-profile.js --1080p --high-lighting
MAP_ID=alder-bay START_ID=east-orchard node tests/desktop-profile.js --1080p --first-person --high-lighting
```

For a quicker visual replay, omit `--profile` or select one case, for example `--case orchard-sunrise`.
