import { lifeStations } from '../content/living.js';
import { surfaceAt } from '../content/terrain.js';
import { createNavigation, distance } from './spatial.js';

// Small, authored facilities fit the spaces between existing landmarks.
// Search nearby level ground when a Backstage edit obstructs a default point.
const plaza = {
  orchard:[-10,4],quarry:[-11,-0.6],patch:[-9,6.4],dig:[-11,7],workshop:[-4,6.4],
  kitchen:[-6.5,6.5],chest:[-2,6.5],shop:[0,6.5],meadow:[2,4.4],balloon:[4.1,7],
  museum:[2.5,7.1],mailbox:[-7.3,0.5],green:[0,2.4],
};
const bay = {
  orchard:[1.5,8.4],quarry:[-12,6],patch:[-10,7.8],dig:[-14,6],workshop:[-6.5,6.4],
  kitchen:[-9,5.4],chest:[-4,6.5],shop:[3,6.5],meadow:[4,8.5],balloon:[8.5,7],
  museum:[-1,6.5],mailbox:[-6.3,-2],green:[6.5,6],
};
function bank(map, nav, origin) {
  const spots = [];
  for (const river of map.terrain?.features.filter(f => f.kind === 'river') || []) {
    for (const side of [-1,1]) {
      const vertical = river.depth >= river.width;
      const length = vertical ? river.depth : river.width;
      for (let offset = -length/2 + 1; offset < length/2; offset += 1) {
        const water = vertical ? {x:river.x + side*(river.width/2-.3),z:river.z+offset}
          : {x:river.x+offset,z:river.z+side*(river.depth/2-.3)};
        const spot = {x:water.x + (vertical ? side*1.3 : 0), z:water.z + (vertical ? 0 : side*1.3), water};
        if (nav.clear(spot,spot) && surfaceAt(map,water.x,water.z).kind==='river') spots.push(spot);
      }
    }
  }
  return spots.sort((a,b)=>distance(a,origin)-distance(b,origin))[0];
}
export function createSites(world,project) {
  const {map} = world;
  const nav = createNavigation(map,project.assets);
  const layout = map.id === 'alder-bay' ? bay : plaza;
  const sites = [];
  const shore = bank(map,nav,map.player);
  for (const [kind,name] of Object.entries(lifeStations)) {
    const override = map.lifeStations?.[kind];
    let point;
    let bound;
    if (override?.placementId) bound = map.placements.find(p=>p.id===override.placementId);
    else if (!override && kind==='shop') bound = map.placements.find(p=>p.assetId==='market-stall');
    if (bound) point = {x:bound.x,z:bound.z,placementId:bound.id};
    else if (override) point = {...override};
    else if (kind==='stream' && shore) point=shore;
    else {
      const [x,z] = layout[kind] || [3.8,4.4];
      const candidates = [];
      for(let dx=-5;dx<=5;dx++) for(let dz=-5;dz<=5;dz++) candidates.push({x:x+dx,z:z+dz});
      point=candidates.sort((a,b)=>distance(a,{x,z})-distance(b,{x,z})).find(p=>
        nav.clear(p,p) && sites.every(s=>distance(s,p)>1.6));
    }
    if (!point) continue;
    sites.push({id:'life:'+kind,kind,name,...point,width:.65,depth:.65,rotation:0});
  }
  return sites;
}
