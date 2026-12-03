# Mechanics and playtests

## Build one encounter that answers the design question

Name the decision, what the player can perceive before acting, and the consequence. In a driving game, build one bend where entry speed changes the exit line. Put the restart just before the braking point. In a puzzle, build one position where a tempting immediate reward closes off a later move. In an exploration game, test whether a landmark lets the player find their way back.

**Check.** Play two plausible approaches from the same start. If both work identically, inspect which rule or level dimension was meant to distinguish them. Easy success can be appropriate when the intent is teaching a control.

## Compare runs with a stated expectation

For that bend, record entry speed, whether the car leaves the road, and time to the same exit landmark. Predict which measurements should differ under early braking versus holding the throttle. Keep the initial pose, controls, and seed fixed where relevant. Record what happened before changing the handling. Tune one influential variable and replay both approaches.

## Verify rules and the playable path

A simulation test can establish a scoring or timing invariant quickly. Exercise the browser path too when camera, focus, pointer coordinates, menus, or frame timing affect the result. Enter through normal controls, act, reach a meaningful outcome, and retry. During diagnosis, observe selected game state alongside the screen. A state transition can succeed while the player sees an opaque overlay.

**Evidence to keep.** Write down the starting condition, input sequence, expected outcome, observed outcome, and how to replay. Capture a short sequence for movement defects. A single still can hide oscillation. Report any sequence you could only inspect in code.

## Ask a player a question the harness cannot answer

After confirming the hazard appears before impact, ask a fresh player which cue they noticed and when they decided to dodge. Their answer can distinguish a hard timing window from a warning they never saw.
