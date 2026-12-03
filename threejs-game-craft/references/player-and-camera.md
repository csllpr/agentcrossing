# Player and camera

## A third-person camera clips at a doorway

Isolate one wall and doorway using the game's real dimensions, player collider, camera lens, and follow distance. First trace the player through the opening. Then hold the player still and orbit the camera. These tests separate a blocked collider from an obstructed view.

Compute the desired camera position from the follow target. Check the path from the target toward that position against the level geometry and allow clearance for the camera's near plane. A center ray can miss a pillar covering a corner of the image. Shorten the camera arm promptly when obstructed, then ease it back out when space opens. Check the final smoothed camera pose too.

**Replay.** Walk through, stop halfway, orbit, and back out. Try a glancing angle beside the jamb and a narrow viewport. Watch for wall interiors, a hidden player, and a jump in camera distance.

## Steering changes when the camera pitches

For camera-relative ground movement, project the camera's forward direction onto the movement plane and normalize it. Define a stable heading when looking straight up or down. Clamp combined directional input to unit length while retaining small analog inputs. Let collision resolve the intended displacement, then drive locomotion feedback from actual motion.

**Replay.** Hold forward, diagonal, then a half-tilted stick on open ground. Slide along an angled wall. A body pressing into it should stay on the playable side without building up a burst of speed on release.

## A key sticks or a deliberate action disappears

Track continuous input separately from press events. Clear held state on focus loss, cancellation, and controller disconnect where applicable. For an action with a recovery window, decide whether an early press should queue and when that queue expires.

**Replay.** Hold forward, switch tabs, release the key outside the game, and return. Then press jump or attack just before recovery ends. Confirm that a valid buffered press triggers once and an expired press stays expired.

## Players miss the cue

Place a hazard cue where the player is already looking and give it a shape or motion readable during play. Keep hit confirmation tied to the actual hit event. Scale shake and effects by event significance and respect reduced-motion settings.

**Replay.** Trigger an ordinary hit and a dangerous attack together with sound muted. Check that the danger direction and the player's silhouette remain legible.
