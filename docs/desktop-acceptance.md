# Disposable plaza acceptance

The complete route passed on December 3, 2026 in headed Google Chrome 158.0.8127.89 with a 1440 × 900 viewport. Run it from the repository root with Google Chrome installed.

```sh
node tests/desktop-acceptance.js
```

The driver copies the example JSON to a temporary directory and starts a loopback host using that copy. It makes all edits and gameplay decisions through browser controls. It reads the disposable save and the client metrics to check persistence, motion and wetness.

Before making edits, the driver held D from X = −5.00 m to X = 10.02 m. Z stayed at 2.00 m through the full 15.02 m walk. A crossed 20 m back along the same line. Each WASD key and its arrow equivalent produced the expected heading and zero displacement on the perpendicular axis.

Before island terrain, a separate 1280 × 800 gameplay capture sampled the south road edge at 20 columns between screen X = 61 px and 1219 px. The initial commit's edge rose by 27 px between those endpoints. In the corrected opening view all samples were at Y = 645 px. After 12.02 m of D movement, the samples spanned Y = 644–645 px.

| Step | Observed result |
| --- | --- |
| Shape the island | Changed the sea level to −0.15 m, adjusted terrace and slope rise to 1.8 m, narrowed East River, renamed a road and moved Plaza Bridge to Z = 4.5 m. Added a road, undid, redid and removed it before saving. |
| Travel the saved terrain | After restarting Chrome and the host, all six changes appeared in their inspectors. A keyboard walk reached the edited terrace at 3.0 m, stopped on the riverbank at the old crossing and crossed the new deck at 1.2 m. |
| Follow resident reference | Selected the overhead spawn, opened character `robin`, renamed Robin to Mira, saw the dirty indicator and saved. |
| Edit spatial content | Set spawn X/Z to (−2, 0.9) m and bed X/Z to (4.2, 3.3) m. Added `tree-02`, saw it disappear on undo and return on redo, then saved. |
| Inspect tree usage | The tree inspector listed the three authored trees and the new `tree-02`. Each link selected its own object row and showed the matching placement ID in the inspector. The preview showed dimensions, changed under drag, and recovered its original image after zoom and reset. |
| Restart | Closed Chrome and the Node host, then started new processes against the same copy. Recovered Mira, all four tree placements, the edited spawn and the relocated dry bed. |
| Play the saved map | Launched through **Play this map**. The client reported the saved bed transform. Walked east with D, spoke with E and read Mira's line. Mira's position and heading held still through the conversation. **Continue** resumed walking. The activity changed to watering and then finished, with Mira at the moved bed and runtime wetness true. |
| Return | The Maps inspector restored `bed-01` at (4.2, 3.3) m with **Starts wet** unchecked. Disk still contained its dry initial state. |

The town pass opens the default Alder Bay client and pauses with **M**. It restarts at a named district, places and undoes a bench at Foundry Field, saves the placement and a new start name, reloads Backstage and launches from the saved coordinates.

The driver checked that the shipped project was byte-identical after the run and removed its temporary copy.


The Play Settings check compares live WebGL frames while the simulation is paused. It also verifies the drawing buffer at 50% scale, first-person eye height, movement relative to look direction, an inspection launched from Backstage, preference persistence after reload and restoration of town controls. A separate browser analyser check measures the master output at full, quarter and zero volume. [Settings panel](evidence/play-settings.png) · [Conversation with Ellis at eye level](evidence/first-person-dialogue.jpg)

The day-cycle check freezes the scene and samples rendered sky and ground pixels at noon, dusk and midnight in both cameras. It exercises all five clock rates, checks midnight rollover, and confirms that player and resident walking speeds stay constant. Changing the camera, shadows or clock speed preserves the current moment. Restarting uses the selected start time and rate. [Matched day and night views](evidence/day-cycle.jpg)
