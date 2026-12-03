import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../sim/world.js';
import { createLiving } from '../sim/living.js';
import { validateLifeKit } from '../content/living.js';
import { attachResidents } from '../residents/index.js';
import { countOf } from '../sim/pockets.js';
const project=JSON.parse(readFileSync(new URL('../content/data/project.json',import.meta.url)));
function game(mapId) {
  const world=createWorld(project,mapId);
  world.living ??=createLiving(world,project);
  return world;
}
function actorDriver(w,isResident) {
  const actor=isResident?w.resident:w.player;
  let choice;
  attachResidents(w,()=>({decide:()=>choice || {type:'wait'}}));
  const l=w.living,account=()=>l.account(actor);
  function near(kind) {
    const t=l.state.sites.find(s=>s.kind===kind);
    const box=w.navigation(actor).getBox(t.placementId);
    const point=box?w.navigation(actor).route(actor,box).at(-1):{x:t.x,z:t.z+.7};
    Object.assign(actor,point,{y:w.navigation(actor).heightAt(point)});
    if(isResident)Object.assign(w.player,point,{y:actor.y});
  }
  function act(type,filters={},expect=true) {
    const option=w.actions(actor.id).find(a=>a.type===type && Object.entries(filters).every(([k,v])=>a[k]===v));
    assert.ok(option,'Missing '+type+' '+JSON.stringify(filters));
    let result;
    if(isResident){choice=option;result=w.inviteAction(actor.id,option);choice=null;}
    else result=w.request(actor.id,option);
    assert.equal(result.ok,expect,type+' '+result.reason);
    return result;
  }
  function equip(id){const item=account().pockets.find(i=>i.definitionId===id);
    if(account().held!==item.id)act('equip',{instanceId:item.id});}
  const owns=id=>countOf(account().pockets,id);
  return {actor,l,account,near,act,equip,owns};
}
for(const map of project.maps)for(const resident of [false,true]){
  const title=map.id+' '+(resident?'resident':'player');
  test(title+' gathers, builds, sells, stores and restores an exact transaction',()=>{
    const w=game(map.id),{l,actor,account,near,act,equip,owns}=actorDriver(w,resident);
    near('orchard');equip('axe');
    for(let i=0;i<2;i++){act('chop');act('pickup',{targetId:l.state.ground.at(-1).id});}
    assert.equal(owns('wood'),2);
    near('workshop');act('learn',{recipeId:'chair'});act('craft',{recipeId:'chair'});act('craft',{recipeId:'chair'},false);
    assert.equal(owns('chair'),1);assert.equal(owns('wood'),0);
    near('shop');act('sell',{itemId:'chair'});assert.equal(account().balance,66);
    act('order',{itemId:'crop'});const price=l.state.ledger.at(-1).coins;
    let order=l.state.orders[0];act('collect',{instanceId:order.id},false);
    const saved=JSON.parse(JSON.stringify(l.snapshot()));
    l.restore(saved);w.step(10.1);act('collect',{instanceId:order.id});assert.equal(owns('crop'),1);
    assert.equal(account().balance,66+price);assert.equal(l.state.orders.length,0);
    near('kitchen');act('learn',{recipeId:'dish'});act('cook',{recipeId:'dish'});act('eat',{itemId:'dish'});
    assert.equal(account().energy,3);
    near('chest');let tool=l.equipped(actor);act('store',{instanceId:tool.id});
    assert.equal(l.equipped(actor),null);act('retrieve',{instanceId:tool.id});
    assert.deepEqual(account().pockets.find(p=>p.id===tool.id),tool);
  });
  test(title+' can obtain and donate every specimen and fulfil a favour',()=>{
    const w=game(map.id), {actor,l,near,act,equip,owns,account}=actorDriver(w,resident);
    near('shop');for(const id of ['rod','net','sling','swimwear'])act('buy',{itemId:id});
    near('stream');equip('rod');act('cast');act('hook',{},false);assert.equal(owns('fish'),0);
    act('cast');w.step(3.1);act('hook');act('reel');assert.equal(owns('fish'),1);
    equip('swimwear');act('swim');if(resident)Object.assign(w.player,{x:actor.x,z:actor.z,y:actor.y});
    act('dive');w.step(1.1);act('catch',{targetId:'life:stream'});act('surface');
    near('meadow');equip('net');act('swing');act('catch',{targetId:'life:meadow'});
    near('balloon');equip('sling');act('aim');act('shoot');act('unwrap');
    near('dig');equip('shovel');act('excavate');
    near('museum');act('identify');
    for(const id of ['fish','bug','creature','fossil','art'])act('donate',{itemId:id});
    l.trade(actor,{give:{fish:1}});act('donate',{itemId:'fish'},false);assert.equal(owns('fish'),1);
    const other=resident?w.player:w.resident;
    Object.assign(other,{x:actor.x,z:actor.z,y:actor.y});
    const offer=l.actions(other).find(a=>a.type==='request'&&a.targetId==='life:person-'+actor.id);
    assert.equal(w.request(other.id,offer).ok,true);
    act('answer');l.restore(l.snapshot());act('deliver');assert.equal(owns('apple'),0);
    assert.equal(l.state.favours.at(-1).status,'delivered');assert.equal(account().relationships[other.id],1);
  });
}
test('authoring catches dangling ingredients, template overrides and invalid quantities',()=>{
  const p=structuredClone(project);p.lifeKit={recipes:{bad:{name:'Invalid',station:'kitchen',inputs:{coal:1},output:'dish'}},stock:{net:-1}};
  p.maps[0].lifeStations={quarry:{placementId:'absent'}};
  const errors=[];validateLifeKit(p,(owner,msg)=>errors.push(msg));assert.equal(errors.length,3);
});
