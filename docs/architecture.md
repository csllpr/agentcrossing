# Agent Crossing architecture

## Ownership and dependencies

`app/host.js` serves local ES modules and implements `GET/PUT /api/project`. `app/main.js` composes Play and Backstage. The URL chooses the entry point, the map ID chooses the document and the character's controller ID chooses the resident controller. The headless composition is `app/trace.js`.

```text
Backstage ──── content/index.js ──── project records
     │                                  │
     └── client asset preview            └── content/store.js ── local host
                 │
Play ────── shared model builder
  │
  └── simulation world ← proposed action ← resident runner ← bounded observation
```

Content definitions, spatial rules, simulation and controllers are JavaScript modules that run in Node. Only the 3D client and editor need the DOM. The host is the only component that writes the project.

## From project file to live plaza

The version-1 document is `content/data/project.json`. Maps, characters and assets use globally unique record IDs. Placements, resident spawns, terrain features and named test starts share an ID namespace within each map. Optional project field `defaultMapId` selects the opening map. Older projects open the first map. The map is centred at the origin. X increases east, Z increases south, distance is measured in metres and a zero-degree heading faces +Z. The orthographic camera looks north from the south, pitched down. On large maps the distant northern scene and its shadows bend below the skyline. The camera follows the local light and shadow region while the nearby interaction space keeps its authored coordinates. D/Right increases only X and W/Up decreases only Z. Diagonal input is normalized in the simulation. Play and Backstage draw the east–west road and entrance paths from `content/plaza-paths.js`. Each entrance starts at the same local step anchor used by the cottage model, transformed by its placement.

| Record | Authored fields and references |
| --- | --- |
| Map | Name, dimensions, player start and appearance, optional named test starts, placed assets, resident spawns and optional island terrain. Each placement owns an asset ID and a transform. A bed owns its starting wetness. A spawn owns its character, tool and local target placement IDs. |
| Character | Name, description, appearance asset ID and default controller ID. |
| Asset | Name, model type, local JSON recipe path, provenance and collision footprint in metres. A footprint describes occupied ground. Model bounds in the inspector also include features such as roof overhangs and the tree canopy. |

`content/index.js` implements the executable record schema, serializer and reference queries. `content/store.js` also checks source files. Backstage submits its draft with the revision read from disk. Save validates all records, acquires a per-document exclusive lock, checks the revision, flushes a sibling temporary file, then replaces the saved file by rename. Independent clients see a conflict on obsolete revisions. A forced host termination can leave a sibling `.lock` file. After confirming every host using that project is stopped, remove the abandoned lock to resume saving.

A disposable playtest fetches the saved project. `createWorld(project, mapId)` clones the map, retaining its stable references and copying initial wetness into the new instance. Backstage launches and named starts use this path. Persistent games load their own copies of the starting records. Asset usage lists are computed from links in the current project.

## Modular appearance

`content/appearance.js` defines each model family's slots and allowed option IDs. The renderer reads the actual recipe's `model`. Assets with custom source filenames can declare a matching `appearanceModel` for authoring and simulation. The host checks that declaration against the source recipe before saving. The original model paths also work in version-1 projects that predate customization.

An optional `appearance` object sets individual slots. An asset supplies defaults, a character can override them, and a map's player, resident spawn or placed object can override them again. For example, two placements of the same cottage can use different roof colors while both inherit its window boxes. A color of `original` uses the recipe's material palette. In Play, **Restore original look** instead restores the selections authored for that particular subject.

| Model family | Independent choices |
| --- | --- |
| Villager and tabby | Skin or fur, hair or markings, headwear, top and garment colors. The actor rig carries equipped tools and accessories through changes. |
| Cottage | Cottage, timber-frame or coastal construction, window boxes or shutters, wall and roof colors. Every style uses the same footprint and doorway. |
| Ordinary props | Bench slats, awning stripes, waypost boards and can enamel each accept dye. Hardware and trim keep their recipe colors. |

`sim/customization.js` offers one `set-appearance` action per editable subject. It checks the actor, ownership, proximity and every option before applying the patch. The snapshot carries the resulting selection on the actor, placement or owned item stack. Play, the wardrobe preview and Backstage build the same Three.js geometry. Repeated static placements share geometry for a given variation. [Model study](evidence/modular-assets.png)

## Terrain, water and crossings

In a version-1 map, optional `terrain` holds `baseHeight`, `seaLevel` and an array of named features. Each feature has an ID, kind, centre X/Z, width and depth in metres. Ocean surrounds the rectangular island. A flat map without this record continues to use the original meadow and cottage paths.

| Kind | Surface rule |
| --- | --- |
| Height | A level terrace at base plus its signed height offset. The highest landform supplies the ground where relief features overlap. |
| Slope | A linear incline between base height and the offset elevation, rising in the chosen cardinal direction. Meeting a terrace at its height gives a continuous route to the top. |
| River | Open water at sea level cuts through land and roads. |
| Road | An axis-aligned strip of dirt or stone paving follows the elevation beneath it. Cottage paths connect to the nearest lane. |
| Bridge | The footprint replaces water with a level deck at base height. Its longer dimension determines the direction of the planks and rails. |

`content/terrain.js` owns surface queries and validation. Submerged relief returns its seabed elevation and a surface of `shallows` up to 0.45 m deep or `deep-water` beyond it. Horizontal sections through the resolved relief give the wading limit for navigation and the water bands on the overhead maps. Channels cut the ground and bridges supply a deck. Backstage uses those sections to locate wading ground covered by a channel or cut off by the map perimeter.

`sim/terrain-navigation.js` supplies the river and deep-water obstacles, checks grade and height discontinuities along travel segments and supplies candidate waypoints at ramps and crossings. `sim/spatial.js` uses these in both player collision and resident routing. Actor Y is sampled from the surface. Watering and conversation also check terrain connectivity.

`client/terrain-contours.js` resolves the exposed land edges after adjoining rivers and terraces meet. Play uses the resulting contours for the ground mesh, cliff faces, shoreline wash, water colour and bank plantings. Bridge landings and ramp joins follow their authored coordinates. `backstage/terrain.js` supplies new records, measurements and overhead map symbols. Both clients read the same map. Backstage edit history and project saves include the entire terrain record.

Water and sky share the day clock’s horizon and zenith colours, sun and moon directions, and cloud mask. The water material reflects the viewing ray about the bent surface normal, perturbed by the two scrolling ripple samples. Sea depth controls how much reflected light reaches the shoreline. The existing water geometry draws the sky reflection in both cameras. The optional planar mode draws nearby opaque scenery into a one-third-size colour target before the water draws. Its mirrored camera uses the authored sea level for clipping and compensates for the displayed horizon bend. Regular sky lighting fills the open water outside nearby reflections. The two modes share the shoreline depth, foam and wading masks. [Planar comparison](planar-reflections.md) Outdoor civic fixtures and rebuilt activity stations register with the same horizon and shadow deformation as terrain.

`client/contact-shading.js` fits instanced contact patches under visible actors and placed furnishings. Ground height and slope come from the live map, including completed bridges. The view rebuilds furniture instances on a town revision or location change and updates actor instances after posing. [Matched water and grounding captures](visual-polish-results.md)

Play keeps broad meadow colour, bank washes and footprint shading in a map-sized texture. A separate mask selects turf, gravel or paving from a mipmapped four-metre detail tile. Both cameras use the same ground coordinates, including on legacy flat maps. Meadow grass, clover, daisies and stones share four instanced batches. Their seeded positions respect paths, shaped banks and placement footprints. Outdoor edits hide covered plants and restore them when the footprint clears.

[Terrain geometry study at Pine Bluff, Alder River, Cockle Flats and Garden Plaza](evidence/terrain-edges.jpg)

## One action, end to end

1. On spawn, `sim/world.js` issues a numbered decision opportunity.
2. `observe` in `residents/index.js` describes the resident, assigned bed, nearby player and previous outcome. The controller receives this plain-data snapshot.
3. The selected controller returns a walk proposal naming the assigned placement. A controller can return a promise. The runner supplies its opportunity token when it calls `world.propose`.
4. The simulation checks token, mode, target, wetness and reachability. `sim/spatial.js` computes a route to a reachable edge of the rotated footprint. Each simulation step advances the resident. Arrival opens the next decision.
5. If the player speaks within range, the world stops walking and turns both actors. The target survives. Conversation advances world time while suspending the activity. Dismissing the line issues a new opportunity. Gardening proposes walking or watering. The alternate controller proposes waiting.
6. Watering requires the correct tool and proximity. The simulation sets wetness when its timer completes and emits an outcome. The client presents the action and bed state. A rejected proposal becomes the next observation's previous outcome. A stale proposal is recorded and discarded.

`npm run trace` prints time-stamped triggers, observations, proposals and outcomes. Find the interrupted walking outcome, read the interaction range decision, then follow the next token through dismissal. The world retains its most recent 256 trace entries.

## Extending the milestone

- **Controller.** Add an implementation of `decide(observation) → action | Promise<action>` to `residents/index.js`, register it in `controllerFor` and add the ID to the content validator and Backstage choices. The browser composition can override the default with `?controller=wait-after-talk`.
- **Activity.** Define the proposal's fields, preconditions, target and completion rule in `sim/world.js` (`propose` and `advance`). Expose the necessary observation in `residents/index.js`. Add a scenario under `tests/` that observes the simulation outcome.
- **Content.** Extend the versioned schema in `content/index.js`, the sample in `content/data/` and its inspector in `backstage/`. Update reverse references alongside new links. Preserve stable IDs when editing or migrating records.
- **Watering presentation.** `client/models.js` builds the bed, selects its wet soil and poses the watering arm in `animateActor`. `client/play.js` draws droplets issuing from the animated can and updates the HUD from the world's activity. Tune soil colour in `content/models/flower-bed.json`.
- **Model preview.** `client/preview.js` and Play both use `createModel` in `client/models.js`, the material in `client/geometry.js` and lights in `client/environment.js`. The inspector measures model bounds, marks the local origin and provides an orbit camera. Instance links identify a specific placement on a saved map.
- **Editor.** `backstage/index.js` owns record forms, selection, draft snapshots, undo/redo and launch confirmation. `backstage/map-view.js` projects the shared X/Z transforms and footprints, handles picking, drag, pan and zoom. `client/overhead-models.js` draws shared map stamps, and `backstage/symbols.js` supplies editor controls. The shell retains the editor session when switching between routes.

Each authored spawn creates a runtime resident and one controller. A resident has its own path, action progress, opportunity token and previous outcome. Residents share the clock, player, spatial index and bed wetness. Conversation locks the player to one nearby speaker while the others keep working. Trace records carry `residentId`. The `world.resident` alias and default single-resident queries remain available for plaza callers.

## Town playtests

Each record in `map.testStarts` has a stable ID, display name, X/Z and heading. `/play?map=<mapId>&start=<startId>` constructs a fresh saved world and sets the runtime player pose. Restart preserves that URL. Save validation checks bounds, local ID uniqueness, clearance from open water and obstruction by rotated props. The navigation system checks clearance again at launch. The authored default player pose stays on disk.

`client/town-map.js` builds the pauseable atlas from the saved placements, terrain, current resident poses and start points. Play and Backstage use `client/overhead-models.js` for the same overhead symbols. Repeated static scene props share geometry within a Play instance. Models with mutable wetness or actor joints get separate instances.


## Local Play preferences

`client/settings.js` validates and persists the player preferences under `agent-crossing.play-settings.v1` in browser local storage. Play applies them to the running scene and pauses simulation steps while its settings dialog is open. Render scale changes the WebGL drawing buffer relative to CSS size. The HUD stays at native size.

`client/first-person.js` supplies a perspective camera at the avatar’s eye height and maps movement through the current look heading. Both cameras feed the same player commands, collision rules, proximity checks and dialogue. The town lens uses a north-facing bend in `client/town-horizon.js`. First person uses a radial bend outside a 12 m flat area, making the landscape stable while looking around. Colour, normals, shadow depth and culling share the live curvature parameters.

`client/audio.js` synthesizes short footfalls, water droplets and a test chime. A master gain controls every voice. Each Play scene creates its audio context after a user gesture and closes it on teardown. Run `node tests/desktop-audio.js` against the local host to measure the output with Chrome’s Web Audio analyser.


## Day and night

The world owns a day clock in `sim/day-clock.js`. It derives local minutes since midnight from elapsed simulation seconds, an anchor minute and a speed multiplier. Scrubbing sets a new anchor. Changing speed anchors at the current minute. Movement, action timers and water animation continue to use ordinary simulation seconds. The default is noon at 60×. Settings and the atlas pause time, and explicit time edits preview immediately. A new Play instance reads the selected start minute and rate from local preferences. Existing preferences acquire the clock defaults automatically.

`client/daylight.js` interpolates sky, fog, ground bounce and directional light colours across a repeating 24-hour palette. It moves the shadow-casting light along sun and moon arcs. Both camera projections sample the same procedural cloud and star mask. `client/building-clock.js` sets window emission from the night transition and drives the four town-hall clock faces from the simulation clock. The Backstage asset inspector retains its fixed preview lighting.

Play owns the optional lighting effects. Cottage interiors bake light transfer from their permanent shell and reweight the probe atlas from the live day palette. Soft sun shadows select the raw directional depth map for receiver-dependent filtering. The AO prepass follows the same horizon as the main camera; its composite is excluded from the mirrored view. Outdoor volumetric lighting uses the scene depth and sun shadow texture to integrate light along the camera rays. Each option releases its render targets or probe texture when disabled. [Lighting options and GPU measurements](lighting-options.md)

## Persistent games and shared actions

The Games library uses `GET/POST /api/slots` and `GET/PUT /api/slots/<id>`. The host resolves the authored template and arrival, retains its source project revision, embeds model recipes and creates an independent world. Slot updates accept a snapshot and the last loaded revision. The host restores the proposed snapshot against the frozen project before writing. Each slot has its own checksum, lock, flushed staging file and atomic rename. An unreadable slot appears separately in the library. [Host composition](../app/game-api.js) · [Slot storage](../content/slots.js)

The Play dock opens Interact, Pockets, Places and Journal. Interact and Pockets read the actions the world offers at the player's location. Places sends a walk request for the selected destination. Journal reads the player's collection and social records, orders and receipts. The Debug menu retains the Notebook’s actor selector and exposes the world trace. [Activities and destinations](../client/player-activities.js) · [Pockets and journal](../client/player-pocketbook.js) · [Debug menu](../client/field-guide.js)

The player interface, Debug menu and resident runner submit the full offered action record. Extra fields distinguish an item instance, recipe, buyer or target. The world validates location, range and eligibility at execution. Gardening has a timed claim on the bed. Commerce, ownership changes, donations and civic transactions commit transfers and their outcome together. Invitations give controllers a fresh bounded decision opportunity. Manual movement and player auto-walk use the same clearance and route rules as resident routes. [World](../sim/world.js) · [Resident contract](../residents/index.js)

`world.snapshot()` records the completed tick. `restoreWorld(project, snapshot)` restores claims, routes, actor locations and the clock. The application attaches fresh controllers to the restored residents. The living subsystem owns definitions, owned instances, finite resources, growth, catches, the merchant ledger and social records. The town subsystem owns room contents, seating, outfits, public works, travel and recruitment. Navigation is rebuilt from the map and current fixtures. Renderers derive their geometry from logical state. The played calendar advances independently of lighting-test scrubs. [Living activities](../sim/living.js) · [Town activities](../sim/town.js) · [Snapshot validation](../sim/world-snapshot.js)
