import {openShop,subtotal,money,escapeText as safe} from './catalogue.mjs'

const $=s=>document.querySelector(s)
const slug=location.pathname.match(/^\/shop\/([a-z0-9-]+)(?:\/index\.html|\/)?$/)?.[1]
const api=openShop(slug)
const {shop}=api
let state
const method=()=>$('input:checked').value
function illustration(p){
  const packs={
    pump:'<path d="M84 47V27H96V12H132V18H103V27H116V47Z"/><rect x="65" y="42" width="70" height="115" rx="15"/>',
    tin:'<rect x="35" y="88" width="130" height="69" rx="15"/><rect x="32" y="74" width="136" height="26" rx="8"/>',
    dropper:'<rect x="87" y="21" width="26" height="55" rx="13"/><rect x="79" y="51" width="42" height="24" rx="4"/><rect x="66" y="72" width="68" height="85" rx="13"/>',
    tube:'<path d="M58 22H142L125 144H75Z"/><rect x="75" y="140" width="50" height="18" rx="4"/>'
  }
  return `<svg viewBox="0 0 200 180" aria-hidden="true">
    <defs><linearGradient id="shade${p.id}"><stop stop-color="#003639"/><stop offset=".35" stop-color="#177c78"/><stop offset="1" stop-color="#003639"/></linearGradient></defs>
    <ellipse cx="103" cy="159" rx="62" ry="6" fill="#143e3826"/>
    <g fill="url(#shade${p.id})" stroke="#002d3044">${packs[p.shape]}</g>
    <rect x="75" y="101" width="50" height="34" rx="2" fill="#fff9e9"/>
    <text x="100" y="124" text-anchor="middle" font-size="17" font-weight="700" fill="#004344">${shop.initials}</text></svg>`
}
function total(){
  $('#total').textContent=money(subtotal(state.basket)+(method()==='Delivery'?shop.delivery:0))
}
function render(){
  $('#count').textContent='Basket ('+state.basket.reduce((n,l)=>n+l.units,0)+')'
  const displayed=state.products.filter(p=>p.visible)
  $('#products').innerHTML=displayed.map(p=>{
    const quantity=state.basket.find(l=>l.id===p.id)?.units||0
    return `<article><div class="photo">${illustration(p)}${p.offer?'<b>Offer</b>':''}</div>
      <h3>${safe(p.name)}</h3><p>${safe(p.description)}</p>
      <div class="row"><strong>${money(p.offer||p.price)} ${p.offer?`<s>${money(p.price)}</s>`:''}</strong>
      <small>${p.stock?p.stock+' in stock':'Sold out'}</small></div>
      <button data-plus="${p.id}" aria-label="Add ${safe(p.name)}" ${quantity>=p.stock?'disabled':''}>${!p.stock?'Sold out':quantity>=p.stock?'All in basket':'+ Add to basket'}</button></article>`
  }).join('')||'<p>No products listed right now.</p>'
  $('#items').innerHTML=state.basket.map(l=>`<div class="line"><div class="row"><strong>${safe(l.name)}</strong>${money(l.price*l.units)}</div>
    <button data-minus="${l.id}" aria-label="Remove one ${safe(l.name)}">−</button> ${l.units}
    <button data-plus="${l.id}" aria-label="Add one ${safe(l.name)}" ${state.products.find(p=>p.id===l.id).stock<=l.units?'disabled':''}>+</button></div>`).join('')||'<p>Your basket is empty.</p>'
  $('#checkout').hidden=!state.basket.length
  total()
  $('#orders').innerHTML=state.orders.slice().reverse().map((o,i)=>`<details ${i===0?'open':''}><summary>Practice order #${o.number} · ${o.status}</summary>
    ${o.lines.map(l=>`<div class="row"><span>${l.units} × ${safe(l.name)}</span>${money(l.units*l.price)}</div>`).join('')}
    <div class="row">${o.method}<span>${money(o.fee)}</span></div>
    <div class="row">Total<strong>${money(subtotal(o.lines)+o.fee)}</strong></div></details>`).join('')
}
function refresh(){
  try{state=api.read();render()}
  catch{
    state=null
    $('.layout').hidden=true
    $('#status').textContent='Shop unavailable. Check tab storage or open a fresh practice session.'
  }
}
$('#identity').innerHTML=`<span class="mark">${shop.initials}</span><div><small>${shop.category} · Devon</small><h1>${shop.name}</h1><p>${shop.description}</p></div>
  <button id="share">Copy shop link</button>`
$('#share').onclick=async()=>{
  const address=$('link[rel=canonical]').href
  try{await navigator.clipboard.writeText(address);$('#status').textContent='Preview address copied. This shop is not live.'}
  catch{$('#status').textContent='Preview address · '+address}
}
$('#fee').textContent=money(shop.delivery)
$('fieldset').onchange=total
document.addEventListener('click',event=>{
  const button=event.target.closest('button')
  if(!button||button.id==='share'||!state)return
  const {plus,minus}=button.dataset
  const id=Number(plus??minus)
  const scope=button.closest('#items')?'#items':'#products'
  try{
    const placed=button.id==='place'
    state=placed?api.checkout(state,method()):api.adjust(state,id,plus===undefined?-1:1)
    render()
    $('#status').textContent=placed?'Practice order placed. No payment taken.':'Basket updated.'
    const next=placed?null:$(scope+' [data-'+(plus===undefined?'minus':'plus')+'="'+id+'"]:enabled')
    ;(next||$('#basket')).focus({preventScroll:true})
  }catch{
    refresh()
    $('#status').textContent='Could not save. Review the latest basket and check tab storage.'
  }
})
window.addEventListener('pageshow',refresh)
refresh()
