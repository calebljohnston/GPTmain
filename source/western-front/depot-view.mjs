import {rollScouting} from './roll-rules.mjs';
// The shop host supplies the rules-derived effect, availability and price for each item.
const depotSprites = {
  rifle:'rifle', scout:'scout', sapper:'engineer', mark:'glasses', smoke:'smoke', cache:'crate',
  medic:'medic', radio:'radio', driver:'engineer', leader:'scout', scope:'glasses', relay:'radio', atlas:'map'
};
const depotArtNames = new Set(['rifle','scout','engineer','glasses','smoke','crate','medic','radio','map','boots','helmet']);
function depotEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function depotItemArt(o) {
  if (o.kind === 'heal') return '<i class="dpMedkit"></i>';
  if (o.kind === 'ration') return '<i class="sprite crate"></i>';
  if (o.id === 'm1' || o.id === 'carbine') return '<i class="rfGunCrate sprite crate"></i><i class="rfGun '+(o.id === 'm1' ? 'longGun' : 'carbine')+'"></i>';
  if (o.id === 'halftrack') return '<i class="rfVehicle"><i class="rfTracks"></i><i class="rfCab"></i><i class="rfHood"></i><i class="rfWheel"></i></i>';
  if (o.id === 'bridge') return '<i class="rfBridge"><i></i><i></i><i></i></i>';
  if (o.id === 'colors' || o.art === 'flag') return '<i class="dpFlag"></i>';
  const sprite = depotSprites[o.id] || (depotArtNames.has(o.art) ? o.art : 'crate');
  return '<i class="sprite '+sprite+'"></i>';
}
function depotItem(o, supply) {
  const family = ['troop','weapon','tactic'].includes(o.family) ? o.family : 'service';
  const shortfall = Math.max(0, o.price - supply);
  const availability = o.reason === 'Choose a face to replace' ? 'Swap a face' : o.reason;
  const status = o.sold ? 'Purchased' : shortfall ? 'Need '+shortfall+' more' : (availability || 'Inspect');
  return `<button type="button" class="dpItem dp-${family}${o.sold?' dpSold':''}" data-do="offer" data-n="${depotEscape(o.index)}" aria-label="${depotEscape([o.title,o.tag,o.effect,o.price+' supply',status].join('. '))}">
    <span class="dpPicture" aria-hidden="true"><span class="dpProp">${depotItemArt(o)}</span></span>
    <span class="dpLabel"><small>${depotEscape(o.tag)}</small><strong>${depotEscape(o.title)}</strong><span class="dpEffect">${depotEscape(o.effect)}</span></span>
    <span class="dpItemFoot"><span class="dpPrice">${depotEscape(o.price)} supply</span><span class="dpInspect">${depotEscape(status)}</span></span>
  </button>`;
}
export function depotScreen(r, offers, page = 0) {
  const pageCount = Math.max(1, Math.ceil(offers.length / 4));
  const selectedPage = Math.max(0, Math.min(pageCount - 1, Math.floor(Number(page) || 0)));
  const slice = offers.slice(selectedPage * 4, (selectedPage + 1) * 4);
  const arsenal = r.deck?.length ?? 0;
  const price = r.shopRestock?.price ?? 1;
  const shipmentSold = offers.slice(2).every(o=>o.sold);
  const restockLabel = r.shopRestock?.used ? 'Restocked' : shipmentSold ? 'Stock sold' : 'Restock <span>· '+depotEscape(price)+' supply</span>';
  const restock = r.shopRestock ? `<button type="button" class="dpControl dpRefresh" data-do="restock" aria-label="${r.shopRestock.used?'Already restocked':shipmentSold?'Rotating stock sold':'Replace unsold rotating stock for '+depotEscape(price)+' supply'}"${r.shopRestock.used || r.supply < price || shipmentSold ? ' disabled' : ''}>${restockLabel}</button>` : '';
  const pages = pageCount > 1 ? `<nav class="dpPages" aria-label="Supply shelves"><button type="button" class="dpControl" data-do="shelfPrev" aria-label="Previous shelf"${selectedPage===0?' disabled':''}>Prev</button><span aria-live="polite">${selectedPage+1}/${pageCount}</span><button type="button" class="dpControl" data-do="shelfNext" aria-label="Next shelf"${selectedPage+1===pageCount?' disabled':''}>Next</button></nav>` : '';
  const intel=rollScouting(r);
  const first=intel[0];
  const label=intel.length>1?'Two routes ahead':first?.boss?'Boss ahead':'Next fight';
  const threat=intel.length>1?intel.map(p=>p.opening.loss).join(' or '):first?.opening.loss;
  const scout=first?'<button class="dpControl dpIntel" data-do="scouting"><small>'+label+' ▸</small><b>'+threat+' troops at risk</b></button>':'';
  const route = r.step === 4 && r.field && !r.field.route;
  return `<header class="dpHead"><div class="dpSign"><small>Position ${depotEscape(r.won ?? (r.step+1))} secured${r.lastPay?' · +'+depotEscape(r.lastPay)+' supply':''}</small><h1>Field shop</h1></div>
    ${scout}<div class="dpWallet" aria-label="${depotEscape(r.supply)} supply available"><i aria-hidden="true"></i><span>Your supply</span><b>${depotEscape(r.supply)}</b></div>
    <button type="button" class="dpControl dpMenu" data-do="menu">Menu</button></header>
    <section class="dpCounter" aria-label="Field shop merchandise"><div class="dpShelf">${slice.map(item=>depotItem(item,r.supply)).join('')}</div></section>
    <footer class="dpFoot${pages?' dpPaged':''}"><div class="dpInventory"><button type="button" class="dpControl dpRoster" data-do="roster">${r.bases?(r.mixed?'Dice workshop':'Inspect dice')+' <span>'+r.width+'</span>':'Roster <span>'+depotEscape(arsenal)+'/14</span>'}</button><span class="dpTroops">${depotEscape(r.troops)}/${depotEscape(r.max)} troops</span></div>${pages}${restock}
    <button type="button" class="dpControl dpMarch" data-do="march"><small>Keep unspent supply</small><b>${route?'Choose route':'Next position'}</b></button></footer>`;
}
