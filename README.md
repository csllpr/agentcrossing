# Agent Crossing

A small outdoor life sim and a local workspace for authoring it. In Garden Plaza, Robin carries a watering can from the cottage path to a dry flower bed. Catch up and say hello on the way.

## Run

Install Node.js 22 or newer and use a desktop browser with WebGL 2.

```sh
npm ci
npm start
```

Open [Play](http://127.0.0.1:4173/play) or [Backstage](http://127.0.0.1:4173/backstage). The header switches between them. From a stopped host, `npm run play` or `npm run backstage` starts the host and opens that entry point in your default browser. Set `PORT` to choose a different port. Dependencies, models and fonts are served locally after installation.

Three.js gives the game and asset inspector the same WebGL rendering path. Native ES modules let Node run the simulation, resident decisions and tests directly. A small loopback Node host gives the editor durable project-file saves.

## Author the plaza

Open **Backstage → Maps**, select the flower bed and edit its transform. Select the resident spawn to follow its character reference, or follow a placed object's asset reference to inspect its model and usages. A placed object has an instance ID independent of its asset. A character keeps its ID through a display-name edit.

Use **Save**, then **Play this map** to run the saved plaza. Move with WASD or arrow keys. From the cottage, hold **D** to walk east along the road. Press **W** to step onto the north verge, then **E** near Robin to talk. Dismiss the conversation to let the resident choose again. Press **R** to restart. Return to Backstage to see the original spawn and authored wetness.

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

The headless tests cover watering, interruption, controller substitution, rejection, stale asynchronous decisions, routing and durable authored edits. The trace follows one conversation and the resident's subsequent choices. To try the alternate controller in the same client, open [Play with the waiting controller](http://127.0.0.1:4173/play?controller=wait-after-talk).

See [architecture and extension points](docs/architecture.md), [verification and captures](docs/verification.md) and [resource provenance](docs/provenance.md).

The desktop acceptance replay uses installed Google Chrome and a temporary copy of the project.

```sh
node tests/desktop-acceptance.js
```

[Watch the plaza walkthrough](docs/evidence/garden-plaza.mp4) · [See the map editor](docs/evidence/backstage.png)
