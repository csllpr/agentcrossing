# Baseline release acceptance

Verified in installed Google Chrome on 4 December 2026. Each desktop driver creates disposable project and slot files. Both templates were played with the keyboard, the notebook, Save & Quit and Continue. The field collection driver supplies fishing and diving gear in its test starter kit. The economy and civic drivers obtain their supplies in the starting town.

![Six browser frames showing shared watering, market pickup, fishing, diving, a completed crossing and a changed cottage](evidence/baseline-playthrough.jpg)

## Replay

With Node.js 22 or newer and desktop Chrome installed, run from the repository root.

```sh
npm ci
npm test
npm run trace
npm run acceptance
```

The acceptance command runs the browser cases sequentially, including the original Backstage replay. Set `CROSSING_CAPTURES` to a directory to retain screenshots from the activity and visual tours. Use `npm run play` to open the Games library yourself.

| Gate | Observed outcome | Driver |
| --- | --- | --- |
| Shared watering and cold saves | The player equipped a can, approached a dry bed and watered it. Independent Chrome and host launches restored a resident walking, partway through pouring, and after completion. Tool wear committed once. A three-line exchange resumed on its second line. | [Continuation](../tests/desktop-continuation.js) |
| Template and slot isolation | Two Alder Bay games and a Garden Plaza game retained independent contents. A fourth game used a revised template. Failed or conflicting writes preserved the prior slot. Unsupported or damaged files left the other games loadable. | [Continuation](../tests/desktop-continuation.js) · [Slot files](../tests/slots.test.js) · [Snapshot migration](../tests/continuation.test.js) |
| Authoring | Inspected the flower bed, changed a template name, an item price and market stock, rejected an unknown ingredient, then started a town with the revised recipe. | [Kit editor](../tests/desktop-kits.js) |
| Working for a living | In both towns the player chopped wood, picked it up, learned a chair recipe, crafted and sold a chair, bought food and cooked. A paid order survived Continue and produced a collectible parcel and receipt. | [Economy replay](../tests/desktop-life.js) |
| Collecting and town life | Hooked and reeled a fish, dived for a whelk, closed a net on a moth and donated finds. Restored a resident’s accepted errand, delivered once, and invited the resident to walk to market and make a purchase. | [Field replay](../tests/desktop-field.js) · [Neighbour replay](../tests/neighbour-playthrough.js) |
| Homes and civic works | Furnished a room, switched on its lamp, changed clothing and finish, used a seat and continued. Visited Shell Cay, recruited Rowan, collected a survey reward and crossed the completed footbridge after reload. | [Civic replay](../tests/civic-playthrough.js) |
| Presentation | Visited all 14 gathering, leisure and service facilities in each town and captured each in town view and first person. Checked both templates’ interiors, ferry destination, held tools, catch cues and river habitat in the activity replays. | [Visual tour](../tests/visual-tour.js) · [Field replay](../tests/desktop-field.js) |
| Original regressions | Played both maps, walked the original road and changed district starts. Edited and reopened authored records, interrupted a resident, changed camera and clock settings and compared daylight renders. | [Desktop regression](../tests/desktop-acceptance.js) |

## Actor parity and failure paths

The headless suite exercises the same action requests with the player and a controller-driven resident. Cases cover competing claims, ownership, pockets and tool breakage, planting and played-day growth, duplicate donations, group participation, lost property, mail, finite stock, delayed payments and deliveries. Civic scenarios cover seat contention, room privacy, ownership after relocation, route clearance and malformed saves. [Activity coverage](../tests/activity-coverage.test.js) · [Tools and conversations](../tests/shared-actions.test.js) · [Collections and economy](../tests/living.test.js) · [Town and civic scenarios](../tests/town-life.test.js)

The default trace on the committed Garden Plaza template records the conversation interruption at 0.85 seconds and the completed watering at 13.58 seconds. The local project can have a different authored spawn and therefore different timings.
