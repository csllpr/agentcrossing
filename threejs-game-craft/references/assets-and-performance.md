# Assets and performance

## A model floats, faces sideways, or fills the screen

Inspect the loaded bounds, hierarchy, and clips. Place the model beside a known-size block on a ground plane and inspect from the gameplay camera. Put corrective rotation, scale, and pivot offsets on a visual child. Let the gameplay root own the canonical heading, position, and collider.

**Check.** Rotate the actor in place, walk through a doorway, and align its feet with a visible ground marker. Inspect bounds again during a wide animation. A rest-pose box can underestimate the space swept by a moving limb.

## Animation drifts or two characters move together

Decide whether the animation clip or the movement controller owns travel. Driving both can double displacement or make the model snap back when a clip loops. Independently animated characters need independent skeleton state and appropriate mixer updates. Geometries and textures can still be shared.

**Check.** Play different clips on two instances and stop one. Step through the loop boundary while watching the visual root, collider, and contact foot.

## Textures wash out or surfaces shade strangely

Check a neutral test material under known lighting before editing the asset. For imported glTF, inspect the loader's assignments before overriding them. For manually assigned textures in a color-managed pipeline, identify base color and emissive as color data, normal and roughness as numeric data. Check the installed revision's texture color-space API. With post-processing, trace where tone mapping and output conversion occur to catch duplicate conversions.

**Check.** Compare the same material under the same light with and without the post-processing chain. Keep exposure and camera fixed. A roughness map should alter highlight shape without painting its pattern into the base color.

## Locate an expensive frame

Choose a reproducible camera path and warm up asset loading and shader compilation. Record frame times, draw calls and resolution on the same device. Change one variable per run.

| Experiment | What an improvement suggests |
|---|---|
| Lower drawing-buffer resolution while preserving layout | Investigate pixel shading, transparency, render targets and full-screen passes. |
| Freeze simulation and animation updates while rendering the same scene | Profile CPU update work and allocations. |
| Temporarily disable shadow maps or an individual post-processing pass | Measure that feature's cost in the representative scene. |
| Batch repeated static props that share geometry and material | Compare draw calls and frame time. Check culling and visibility after batching. |

Replay the original camera path after the change. Compare slow frames as well as typical ones. Report the tested device, resolution, scene, and remaining spikes.
