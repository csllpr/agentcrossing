# Rendering targets on Apple M4

Use the 16 GB Apple M4 Mac mini and a **1920 × 1080 WebGL drawing buffer** as the reference for graphics work.

| Settings | Target | Frame time | How to judge the result |
| --- | ---: | ---: | --- |
| Regular | 60 FPS | 16.67 ms | Use the shipped defaults at 100% render scale, with shadows on and 100% world curvature. Check frame pacing while moving through both towns and in both camera views. |
| Graphical explorations | 30 FPS when the improvement warrants it | 33.33 ms | Compare the candidate to regular settings at the same resolution, camera, and time of day. Use matched gameplay captures or short clips to show what the extra time buys. Keep costlier effects optional if they need this budget. |

These are whole-frame targets. Use warmed keyboard walks to report mean FPS and p95 frame interval. On the 60 Hz reference display, intervals over 25 ms flag likely missed refreshes. Stationary GPU timers help explain rendering cost. The earlier polish study’s per-effect cost allowance was specific to its 1280 × 738 comparison. [Earlier measurements](visual-polish-results.md#gpu-cost)

## Regular-settings reference

Measured 5 December 2026 on game revision `61f7b80`, in foreground Chrome 158.0.8127.108 using WebGL 2 through ANGLE Metal. Each row pools three walks after a warm-up. The times come from Play’s own animation loop.

| Walking route | Camera | Mean FPS | p95 frame interval | Intervals over 25 ms / sampled |
| --- | --- | ---: | ---: | ---: |
| Alder Bay · Market Square | Town | 60.00 | 17.4 ms | 0 / 579 |
| Alder Bay · Cockle Beach | Town | 60.00 | 17.4 ms | 0 / 576 |
| Alder Bay · Cockle Beach | First person | 60.00 | 17.4 ms | 0 / 576 |
| Garden Plaza | Town | 60.00 | 17.4 ms | 0 / 577 |

Across seven stationary regular-settings cases, GPU p95 ranged from 3.02 ms in Garden Plaza to 4.74 ms at noon in the first-person beach view. Each case used 120 asynchronous GPU queries. The walking runs establish the regular baseline for these routes. The [Cockle Beach planar reflection experiment](planar-reflections.md) compares an optional graphics setting against regular at this resolution.

The [four optional lighting effects](lighting-options.md) were also measured independently and together, including the cost of their geometry and fullscreen passes.

## Reproduce

Start the local host with a disposable project as described in the README. Run one foreground Chrome workload at a time. The 1080p drivers include the toolbar in a 1920 × 1142 viewport at device scale factor 1 and verify the actual WebGL buffer size.

```sh
MAP_ID=alder-bay START_ID=market-square node tests/desktop-profile.js --1080p
MAP_ID=alder-bay START_ID=cockle-beach node tests/desktop-profile.js --1080p
MAP_ID=alder-bay START_ID=cockle-beach node tests/desktop-profile.js --1080p --first-person
MAP_ID=garden-plaza node tests/desktop-profile.js --1080p
node tests/desktop-gpu-profile.js --1080p
node tests/desktop-gpu-profile.js --1080p --beach-views
```
