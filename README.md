# Agent Crossing

Start an independent town in Alder Bay or Garden Plaza. Garden, trade and collect alongside residents, furnish a cottage, and take the ferry to Shell Cay. Alder Bay also has nine named district starts for authoring playtests.

[Implementation status and baseline gameplay roadmap](docs/baseline-roadmap.md) · [Visual polish results and matched beach captures](docs/visual-polish-results.md) · [1080p performance targets](docs/rendering-performance.md)

## Run

Install Node.js 22 or newer and use a desktop browser with WebGL 2.

```sh
npm ci
npm start
```

Open [Games](http://127.0.0.1:4173/games) to start or continue a saved town. Open [Backstage](http://127.0.0.1:4173/backstage) to edit starting conditions. From a stopped host, `npm run play` or `npm run backstage` starts the host and opens that entry point in your default browser. Set `PORT` to choose a different port. Dependencies, models and fonts are served locally after installation.

Three.js gives the game and asset inspector the same WebGL rendering path. Native ES modules let Node run the simulation, resident decisions and tests directly. The loopback Node host stores the authored project and revision-checked game slots on disk.

## Play a saved town

Choose **New Game**, then a town. Walk with **WASD**, press **E** to talk to a neighbour, or use **X** for the nearby action shown on screen. Click a button in the dock or use its shortcut to open a player menu.

| Menu | Key | What you can do |
| --- | --- | --- |
| Interact | **F** | Choose an activity at a nearby fixture, trade at a counter or invite a nearby neighbour to act. |
| Pockets | **I** | Select an item to see its quantity, remaining tool uses and available actions. Equip a tool here. |
| Places | **G** | Choose a destination to walk there. Use the movement keys to take over. |
| Journal | **J** | Check your finds, favours, mail, market orders and receipts. |

Open **Pockets → Open wardrobe** to try on a hat or top and change your hair, skin or fur colors. Select a watering can in Pockets and choose **Dye** to recolor that particular can. For a cottage, bench, waypost or market stall, walk up to it and open **Interact**. Rotate the preview and choose **Apply changes** to use the new look. Claimed cottages can be restyled by their owner. You can also invite a nearby resident to change their outfit.

For a first outing, equip the axe in **Pockets** and choose the apple orchard in **Places**. At the orchard, open **Interact** to chop twice and pick up the wood. Walk to the joiner’s bench to learn the chair recipe and craft a chair, then sell it at the market. Open **Journal** to see the receipt. The residents’ desk offers a home kit, ferry ticket, builder permit and survey.

Use **Save & Quit** before closing the browser. **Continue** opens the most recently saved slot. **Load** shows the other towns with their day and time. The calendar advances during play. Clock scrubbing previews the lighting and growth advances at played day boundaries. The host keeps slot files in `.agent-crossing/slots/` beside the project file, or in the directory selected by `AGENT_CROSSING_SLOTS`.

Backstage’s **Game kits** tab edits templates, arrival pockets, item definitions, recipes, market stock and facility positions. **Play this map**, direct map links and named starts launch disposable playtests. [Baseline release checks](docs/baseline-acceptance.md)

## Explore Alder Bay

From Market Square, hold **D** to cross Market Bridge. Follow East Bank Road north to the Pine Steps and walk west across Ridge Footbridge to North Ridge. West End has six cottages around its crescent. To the south, Quay Street leads to the fish market and ferry pier. **E** speaks to the nearest resident in range. Dismiss the conversation to resume. **R** restarts the current test.

Press **M** or choose **Town map** to pause and orient yourself. The atlas shows the player, residents and nine numbered test starts on a 16 m grid. Select a district and choose **Restart at …** to start a fresh run there. Use the resulting URL to repeat or share the same starting conditions.

[Play Alder Bay](http://127.0.0.1:4173/play?map=alder-bay) · [Open the town in Backstage](http://127.0.0.1:4173/backstage?map=alder-bay) · [Town atlas and test routes](docs/alder-bay.md) · [Walk the town circuit at 4× speed](docs/evidence/alder-bay-circuit.mp4)

## Play settings

Open **Settings** in the Play toolbar or press **Esc** while walking. The menu pauses the world and previews changes immediately. **Done** or **Esc** returns to the same run. Preferences are saved in this browser for all maps.

For playtest diagnostics, choose **Settings → Debug menu** or press the backquote key. The former Notebook lets you inspect actions, pockets, places and journal entries for the selected actor. Choose **Trace** for recent simulation events, or enable **Show trace during play** to follow them as you move. Disposable playtests also offer **Restart playtest**.

- **Camera.** Town view uses map-aligned movement. In **First person**, use **WASD** to walk and strafe, drag the scene or press the **arrow keys** to look, and press **E** to speak or continue. The eye follows slopes and bridge decks. A Backstage placement inspection opens on its target first. Movement returns to first person.
- **Day cycle.** Scrub **Time of day**, enter an exact minute, or pick **Dawn**, **Noon**, **Dusk** or **Midnight**. Switch camera views in the menu to compare the same light. Choose **Frozen** to walk around at that time, or set the clock to 1×, 60×, 600× or 3600×. At the default 60×, a full day takes 24 minutes of play. At 3600× it takes 24 seconds. Residents and player movement keep their usual pace. Restarts use your last selected starting time and speed.
- **Graphics.** Set render scale to 50%, 75%, 100% or 150%, and turn shadows on or off. Enable **Planar reflections** for a live reflection of nearby piers, banks and props. It defaults off. **World curve** ranges from 0% (flat) to 200%. At eye level the curve begins farther away, so nearby streets stay readable while you turn. [Compare the two water settings at Cockle Beach](docs/planar-reflections.md)
- **Lighting.** Under Graphics, enable cottage bounce lighting, contact-hardening shadows, ambient occlusion or volumetric lighting independently. All four default off. [Matched comparisons and M4 costs](docs/lighting-options.md)
- **Sound.** Master volume controls footsteps, nearby watering and **Test sound**. At 0% all three are muted. Sound starts after a keyboard or pointer gesture.
- **Restore defaults** starts at noon with a 60× clock, town view, 100% render scale, shadows on, 100% curve and 50% volume.

[Day and night in both cameras](docs/evidence/day-cycle.jpg) · [Settings panel](docs/evidence/play-settings.png) · [First-person conversation](docs/evidence/first-person-dialogue.jpg)

## Add content to the playground

In **Backstage → Maps**, select **Foundry Field** under **Test starts** and use **Place object here** to zoom to the site and open the catalog. Place an object, drag it or edit its coordinates, then save. Select Foundry Field again and choose **Play from here**. **Find on map** searches names and stable IDs. To set up a new repeatable location, use **Add** under **Test starts**, give it a name and place its marker on clear ground.

Garden Plaza remains the 28 × 20 m regression scene. [Play Garden Plaza](http://127.0.0.1:4173/play?map=garden-plaza) · [Edit Garden Plaza](http://127.0.0.1:4173/backstage?map=garden-plaza)

## Build terrain in Backstage

Open **Backstage → Maps → Terrain**. Select **Ocean** to set sea level or the island's base elevation. Use **+** beside Terrain to place a height, slope, river, road or bridge. Select a feature on the overhead map or in the list to rename, drag or resize it. Height and slope records take a signed offset in metres. To make a beach, grade the land through sea level and continue the seabed into deeper water. Actors can wade until their footprint reaches water deeper than 45 cm. The overhead map shows sand, shallows and deep water. **Shoreline checks** flags places where a river covers wading ground or shallows run into the map boundary. Select a finding to inspect the spot. Slopes have an uphill direction, roads follow the ground, and bridges cross water at base elevation.

Use **Save changes** and **Play this map** to try your layout. Move a bridge along its river to see how the crossing changes. Terrain edits share the placement editor's undo and redo. Older flat maps have a **Create island terrain** action.

## Author objects and characters

Open **Backstage → Maps**, select the flower bed and edit its transform. Select the resident spawn to follow its character reference, or follow a placed object's asset reference to inspect its model and usages. A placed object has an instance ID independent of its asset. A character keeps its ID through a display-name edit.

Set a shared appearance in **Assets** or **Characters**, then select a placement, resident spawn or **Starting appearance** under **Maps** to override individual choices. West End in Alder Bay shows the cottage styles side by side. Garden Plaza’s guest lodge uses the same coastal cottage model.

Use **Save**, then **Play this map** to run the saved plaza. Move with WASD or arrow keys. Approach Robin and press **E** to talk. Dismiss the conversation to let the resident choose again. Press **R** to restart. Return to Backstage to see the original spawn and authored wetness.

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
npm run trace -- alder-bay east-orchard
```

The headless tests cover watering, interruption, controller substitution, rejection, stale asynchronous decisions, durable authored edits, slope navigation and river crossings. The trace follows one conversation and the resident's subsequent choices. To try the alternate controller in the same client, open [Play with the waiting controller](http://127.0.0.1:4173/play?controller=wait-after-talk).

See [architecture and extension points](docs/architecture.md), [verification and captures](docs/verification.md) and [resource provenance](docs/provenance.md).

The desktop acceptance replay uses installed Google Chrome and a temporary copy of the project.

```sh
node tests/desktop-acceptance.js
```

[Watch the Garden Plaza walkthrough](docs/evidence/island-tour.mp4) · [See the terrain editor](docs/evidence/island-backstage.png) · [Compare outdoor rendering references and experiments](docs/rendering-study.md)
