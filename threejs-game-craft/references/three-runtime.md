# Three.js runtime

## An object moves in the wrong direction

Write down the coordinate space of the input, simulated body, and rendered mesh. A child's position is local to its parent. A world-space hit point used to place a child needs conversion into its parent's local space. Update world matrices before querying transforms if an ancestor moved earlier in the tick. Keep the collider and simulation root at gameplay scale. Put model-specific scale and facing corrections on a visual child.

**Check.** Rotate the parent by a quarter turn and move it away from the origin. Repeat the same interaction. A marker placed at the hit point should still line up with the surface.

## Movement changes with refresh rate

Express velocity in world units per second and elapsed time in seconds. Give the simulation one clock. When collision or replay depends on stable increments, accumulate elapsed time and advance the simulation in fixed steps. Cap catch-up work after stalls and define what a backgrounded tab should do. Consume a jump press once, even if several steps run in one rendered frame.

**Check.** Feed one second of identical input as 30 and 120 frame intervals. Compare travel distance and jump height within a tolerance appropriate to the game. Background the tab and return while standing beside a wall. Check for teleportation or repeated jumps.

## The canvas stretches or picking drifts

Measure the displayed canvas when its container resizes. For a perspective camera, update aspect and the projection matrix together. Set drawing-buffer size using one pixel-ratio policy. For pointer picking, normalize client coordinates against the canvas bounding rectangle, including its offset. A high-DPI drawing buffer still receives pointer coordinates in CSS pixels.

**Check.** Pick a visible target near each corner, resize the containing pane without resizing the window, and repeat. Skip projection updates while the pane has zero height.

## Restart leaves stale objects or duplicate input

Give each running scene ownership of its listeners, animation updates and outstanding loads. Handle an asset load completing after a scene change. Detach obsolete objects and dispose exclusively owned geometries, materials, textures, and render targets when their lifetime ends. Shared resources need an owner that outlives their consumers.

**Check.** Restart during loading, then restart twice during play. One key press should produce one action. Observe renderer resource counts over repeated cycles after warm-up. A growing trend merits investigation even when the first restart looks correct.
