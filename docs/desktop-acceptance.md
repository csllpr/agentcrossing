# Disposable plaza acceptance

The complete route passed on December 3, 2026 in headed Google Chrome 158.0.8127.89 with a 1440 × 900 viewport. Run it from the repository root with Google Chrome installed.

```sh
node tests/desktop-acceptance.js
```

The driver copies the example JSON to a temporary directory and starts a loopback host using that copy. It makes all edits and gameplay decisions through browser controls. It reads the disposable save and the client metrics to check persistence, motion and wetness.

| Step | Observed result |
| --- | --- |
| Follow resident reference | Selected the overhead spawn, opened character `robin`, renamed Robin to Mira, saw the dirty indicator and saved. |
| Edit spatial content | Set spawn Z to 0.9 m and bed X/Z to (4.2, 3.3) m. Added `tree-02`, saw it disappear on undo and return on redo, then saved. |
| Inspect tree usage | The tree inspector listed `tree-01` and `tree-02`. Each link selected its own object row and showed the matching placement ID in the inspector. The preview showed dimensions, changed under drag, and recovered its original image after zoom and reset. |
| Restart | Closed Chrome and the Node host, then started new processes against the same copy. Recovered Mira, both trees, the edited spawn and the relocated dry bed. |
| Play the saved map | Launched through **Play this map**. The client reported the saved bed transform. Walked east with D, spoke with E and read Mira's line. Mira's position and heading held still through the conversation. **Continue** resumed walking. The activity changed to watering and then finished, with Mira at the moved bed and runtime wetness true. |
| Return | The Maps inspector restored `bed-01` at (4.2, 3.3) m with **Starts wet** unchecked. Disk still contained its dry initial state. |

The driver checked that the shipped project was byte-identical after the run and removed its temporary copy.
