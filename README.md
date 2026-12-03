# Agent Crossing

A small outdoor life sim and a local workspace for authoring it. Garden Plaza sits on an island. Robin tends the flowers beside the main road, between the cottage and East River. Catch up and say hello on the way.

## Run

Install Node.js 22 or newer and use a desktop browser with WebGL 2.

```sh
npm ci
npm start
```

Open [Play](http://127.0.0.1:4173/play) or [Backstage](http://127.0.0.1:4173/backstage). The header switches between them. From a stopped host, `npm run play` or `npm run backstage` starts the host and opens that entry point in your default browser. Set `PORT` to choose a different port. Dependencies, models and fonts are served locally after installation.

Three.js gives the game and asset inspector the same WebGL rendering path. Native ES modules let Node run the simulation, resident decisions and tests directly. A small loopback Node host gives the editor durable project-file saves.

## Explore the island

Walk east with **D** from the cottage. Turn north with **W** on Terrace Path to climb Orchard Slope. North Terrace stands 2.7 m above sea level, 1.5 m above the plaza. Return to Plaza Road to cross the timber bridge, then follow East Bank Lane north to the footbridge. The river opens into the surrounding ocean at both ends.

## Build terrain in Backstage

Open **Backstage → Maps → Terrain**. Select **Ocean** to set sea level or the island's base elevation. Use **+** beside Terrain to place a height, slope, river, road or bridge. Select a feature on the overhead map or in the list to rename, drag or resize it. Height and slope records have a rise in metres. Slopes also have an uphill direction. A road follows the ground beneath it. A bridge deck at base elevation connects banks when its footprint spans the water.

Use **Save changes** and **Play this map** to try your layout. Move Plaza Bridge along the river to see how the crossing changes. Terrain edits share the placement editor's undo and redo. Older flat maps have a **Create island terrain** action.

## Author the plaza

Open **Backstage → Maps**, select the flower bed and edit its transform. Select the resident spawn to follow its character reference, or follow a placed object's asset reference to inspect its model and usages. A placed object has an instance ID independent of its asset. A character keeps its ID through a display-name edit.

Use **Save**, then **Play this map** to run the saved plaza. Move with WASD or arrow keys. From the cottage, hold **D** to walk east along the road. Approach Robin and press **E** to talk. Dismiss the conversation to let the resident choose again. Press **R** to restart. Return to Backstage to see the original spawn and authored wetness.

The saved project is [content/data/project.json](content/data/project.json). The models are recipes under [content/models](content/models). To experiment in a separate file, stop the server and run the following from the project root.

```sh
cp content/data/project.json /tmp/agent-crossing-plaza.json
AGENT_CROSSING_PROJECT=/tmp/agent-crossing-plaza.json npm start
```

The copy still uses this checkout's model and material definitions. Switching hosts requires a browser reload.

## Verify

```sh
npm test
npm run trace
```

The headless tests cover watering, interruption, controller substitution, rejection, stale asynchronous decisions, durable authored edits, slope navigation and river crossings. The trace follows one conversation and the resident's subsequent choices. To try the alternate controller in the same client, open [Play with the waiting controller](http://127.0.0.1:4173/play?controller=wait-after-talk).

See [architecture and extension points](docs/architecture.md), [verification and captures](docs/verification.md) and [resource provenance](docs/provenance.md).

The desktop acceptance replay uses installed Google Chrome and a temporary copy of the project.

```sh
node tests/desktop-acceptance.js
```

[Watch the island walkthrough](docs/evidence/island-tour.mp4) · [See the terrain editor](docs/evidence/island-backstage.png) · [Compare outdoor rendering references and experiments](docs/rendering-study.md)
