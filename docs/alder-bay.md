# Alder Bay

Alder Bay is the default playable town and the main content playground. Its 112 × 96 m footprint is 10,752 m², or 19.2 times the area of Garden Plaza. The sizing convention is the *New Horizons* town-map grid of seven by six 16 × 16-tile acres. For this project one reference tile equals one world metre. Water, banks and buildings occupy part of that footprint. [Acre dimensions and the New Horizons map](https://nookipedia.com/wiki/Acre#In_New_Horizons).

[Play Alder Bay](http://127.0.0.1:4173/play?map=alder-bay) · [Edit Alder Bay](http://127.0.0.1:4173/backstage?map=alder-bay)

![Town atlas with eight named test starts](evidence/alder-bay-map.png)

## Test starts

Press **M** in Play to pause, find the player and residents, or restart at a numbered district. **Esc** returns to the current run. A restart rebuilds all three residents and beds from the saved map. The query parameters select the map and player start, so **R** repeats that scenario.

| Start | What to try |
| --- | --- |
| [Market Square](http://127.0.0.1:4173/play?map=alder-bay&start=market-square) | Speak to Robin beside the clock hall, dismiss the line and watch the gardener continue. Walk east past the produce stalls to Market Bridge. |
| [West End](http://127.0.0.1:4173/play?map=alder-bay&start=west-end) | Follow the cottage entrances off Main Street and around Cottage Crescent. Mill Bridge links the neighbourhood to the waterfront. |
| [North Ridge](http://127.0.0.1:4173/play?map=alder-bay&start=north-ridge) | Start on the 3.2 m lookout. Walk east along High Road, descend the ridge and cross the upper river. |
| [Pine Bluff](http://127.0.0.1:4173/play?map=alder-bay&start=pine-bluff) | Start on the 4.2 m bluff and descend south to East Bank Road. The two approaches make a repeatable slope and camera test. |
| [East Orchard](http://127.0.0.1:4173/play?map=alder-bay&start=east-orchard) | Find Ellis between the fruit rows and follow the path to the nursery bed. |
| [Kitchen Garden](http://127.0.0.1:4173/play?map=alder-bay&start=kitchen-garden) | Inspect June’s independent gardening activity. Trace entries identify the resident that observed, proposed or completed each action. |
| [Harbour Landing](http://127.0.0.1:4173/play?map=alder-bay&start=harbour-landing) | Start on the ferry pier. Walk its deck to shore and follow the stone promenade to the fish market. |
| [Foundry Field](http://127.0.0.1:4173/play?map=alder-bay&start=foundry-field) | Build and test new content on the open grass either side of Common Path. |
| [Cockle Beach](http://127.0.0.1:4173/play?map=alder-bay&start=cockle-beach) | Start on dry sand facing the harbour. Walk west into the cove until the water reaches your knees. Follow the waterline north or south around the sand banks, or walk east up the beach toward East Orchard. |

## Build sites

Foundry Field has two clear areas. The west plot covers X = −14…−5 m and Z = 14…24 m. The east plot covers X = −1…6 m over the same Z range. A larger meadow below the north ridge covers X = −44…−25 m, Z = −20…−12 m.

In Backstage select **Foundry Field → Place object here**. Pick a catalog object, set its transform and save. Select the start and choose **Play from here**. To add another test point, pan to the site, choose **Add** beside **Test starts**, then name, position and save the point. Each location belongs to its map and can be dragged, removed, undone and redone.

## Walking circuit

Main Street leads from the hall to Market Bridge. Continue east to East Bank Road, turn north up Pine Steps, then follow High Road west over Ridge Footbridge and up to the lookout. Return via Ridge Road, West End and Mill Bridge to the harbour. Walk the ferry pier out and back, use Quay Bridge to return to Orchard Road, cross Orchard Bridge and follow Orchard Aisle back to Main Street. The centreline circuit is 464.8 m. A continuous desktop keyboard walk completed it in 147.7 seconds of simulation time and returned within 0.1 m of the starting position. [Watch the full town circuit at 4× speed](evidence/alder-bay-circuit.mp4).

The town contains 93 independently editable placements and 47 terrain features. Eight cottages, five stalls, 51 trees and seven beds use catalog assets. Five bridges connect opposite banks. The ferry pier ends over water. Four slopes connect the two uplands to the street network. The buildings and stalls are exterior landmarks. The running activities are walking, conversation and gardening.

At Cockle Beach, the orchard meadow slopes west into Alder Bay. The walking limit follows the depth contour offshore, and the submerged shelf continues to the harbour channel at 1.2 m below sea level.

![Shoreline checks on the original beach and a depth section through the rebuilt cove](evidence/cockle-beach-survey.png)

## Verification

Run `npm test` to check all nine starts against the walking network and to exercise independent resident decisions, stale proposals and competition for a bed. `npm run trace -- alder-bay east-orchard` starts near Ellis and prints a resident-tagged trace. `node tests/desktop-acceptance.js` uses a disposable project to check the atlas, a new placement, undo/redo, saved start edits and relaunch.

In the warmed Market Square route, headed Chrome 158 on the Apple M4 recorded 575 frame intervals at a 1280 × 738 drawing buffer and render scale 1. The median was 16.7 ms and the 95th percentile was 17.5 ms. Re-run with `MAP_ID=alder-bay node tests/desktop-profile.js`.

[Market Square in Play](evidence/alder-bay-market.png) · [Garden Plaza regression scene](http://127.0.0.1:4173/play?map=garden-plaza)
