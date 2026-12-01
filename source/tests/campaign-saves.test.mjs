import test from 'node:test';
import assert from 'node:assert/strict';
import { newCampaign } from '../dist/js/engine.mjs';
import { PREFIX, ORIGINAL, activeCampaign, savedCampaigns, addCampaign, openCampaign, loadGame, saveGame, restoreGame, pack, notesBackup, readNotesBackup, campaignPrefix } from '../dist/js/storage.mjs';
function disk(){
 const values=new Map();
 return {get length(){return values.size;},key:n=>[...values.keys()][n],getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
}
test('an existing campaign keeps its journal and independent games can share a seed',()=>{
 const store=disk(),prior=newCampaign(1944),other=newCampaign(1944);
 prior.day=6;prior.sites.road.held=true;restoreGame(store,prior);
 const checkpoint=store.getItem(PREFIX+'1');
 other.campaignName='Fresh start';const next=addCampaign(store,other);
 assert.equal(store.getItem(PREFIX+'1'),checkpoint);assert.deepEqual(loadGame(store).state,other);
 assert.equal(savedCampaigns(store).length,2);
 assert.deepEqual(openCampaign(store,ORIGINAL).state,prior);
 assert.equal(activeCampaign(store),ORIGINAL);
 assert.deepEqual(openCampaign(store,next.id).state,other);
 assert.equal(next.state.day,1);assert.ok(!next.state.sites.road.held);
});
test('writes from an older tab go only to its own campaign and reject stale in-slot revisions',()=>{
 const store=disk(),first=newCampaign(4),second=newCampaign(9);
 saveGame(store,first,0,ORIGINAL);const b=addCampaign(store,second);
 first.day++;saveGame(store,first,1,ORIGINAL);assert.deepEqual(loadGame(store).state,second);
 assert.throws(()=>saveGame(store,first,1,ORIGINAL),/newer/);
 openCampaign(store,ORIGINAL);second.day=5;
 saveGame(store,second,1,b.id);assert.deepEqual(loadGame(store).state,first);
 assert.equal(loadGame(store,1944,b.id).state.day,5);
});
test('quota failure at the new checkpoint or launcher switch leaves the former campaign selected and intact',()=>{
 for(const step of [1,2]){
   const store=disk(),old=newCampaign(24);saveGame(store,old,0);
   const write=store.setItem;let n=0;store.setItem=(k,v)=>{if(++n===step)throw Error('full');write(k,v);};
   assert.throws(()=>addCampaign(store,newCampaign(92)),/full/);assert.equal(activeCampaign(store),ORIGINAL);
   assert.deepEqual(loadGame(store).state,old);assert.equal(savedCampaigns(store).length,1);
 }
});
test('separate import, interrupted selection, and corrupt checkpoints cannot replace another campaign',()=>{
 const store=disk(),old=newCampaign(52);restoreGame(store,old);
 const copied=readNotesBackup(notesBackup(old));copied.campaignName='Import';const b=addCampaign(store,copied);
 // A tab may have closed immediately after writing the new journal but before switching.
 store.removeItem(PREFIX+'active-campaign');assert.equal(activeCampaign(store),ORIGINAL);
 assert.ok(savedCampaigns(store).some(x=>x.id===b.id));
 const updated=structuredClone(copied);updated.day++;
 saveGame(store,updated,1,b.id);store.setItem(campaignPrefix(b.id)+'0','truncated');
 assert.deepEqual(openCampaign(store,b.id).state,copied);
 openCampaign(store,ORIGINAL);store.setItem(campaignPrefix(b.id)+'1','truncated');
 assert.throws(()=>openCampaign(store,b.id));assert.deepEqual(loadGame(store).state,old);
 assert.ok(savedCampaigns(store).find(a=>a.id===b.id).error);
});
test('pre-deck saves appear as the original campaign even before a first new-format commit',()=>{
 const store=disk(),prior=newCampaign(66);prior.day=3;store.setItem('foothold.fieldkit.1',pack(prior,7));
 addCampaign(store,newCampaign(99));assert.deepEqual(openCampaign(store,ORIGINAL).state,prior);
});
