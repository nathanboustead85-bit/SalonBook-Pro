import {openShop,subtotal,money,escapeText as safe,pathFor} from '../shop/catalogue.mjs'

// The offline dashboard models only Kody Blends. Never take owner scope from the URL.
const slug='kody-blends'
const api=openShop(slug)
const total=o=>subtotal(o.lines)+o.fee
const active=o=>['Placed','Ready'].includes(o.status)
export function pendingOrders(){
  try{return api.read().orders.filter(active).length}catch{return '—'}
}
export function shopPanel(root,section,draw){
  let state
  function show(message=''){
    try{state=api.read()}catch{
      root.textContent='Shop records unavailable. Check tab storage.'
      return
    }
    const completed=state.orders.filter(o=>o.status==='Completed')
    const inventory=section==='Inventory'
    root.innerHTML=`<p class="practice">${api.shop.name} · isolated shop · Sample records in this tab only</p>
      <a class="primary" href="${pathFor(slug)}">View my storefront ›</a>
      <button data-panel="${inventory?'Shop':'Inventory'}">${inventory?'View collection and delivery orders':'Manage products and stock'} ›</button>
      <p role="status">${safe(message)}</p>`
    if(inventory){
      root.insertAdjacentHTML('beforeend',`<button class="primary" id="addProduct">Add product</button>`+state.products.map(p=>`
        <div class="row"><span><strong>${safe(p.name)}</strong><small>${p.stock} available · ${p.visible?'Listed':'Hidden'} · ${money(p.offer||p.price)}</small></span>
          <button data-product="${p.id}">Edit</button></div>`).join(''))
      root.querySelector('#addProduct').onclick=()=>edit(null)
      root.querySelectorAll('[data-product]').forEach(b=>b.onclick=()=>edit(Number(b.dataset.product)))
    }else{
      root.insertAdjacentHTML('beforeend',`<h3>${state.orders.filter(active).length} open orders</h3>
        <p>Completed orders · ${completed.length} · ${money(completed.reduce((n,o)=>n+total(o),0))} including delivery</p>`+
        state.orders.slice().reverse().map(o=>`<article><h3>#${o.number} · ${o.method} · ${o.status}</h3>
          ${o.lines.map(l=>`<div class="row">${l.units} × ${safe(l.name)}<strong>${money(l.units*l.price)}</strong></div>`).join('')}
          <div class="row">Delivery fee<strong>${money(o.fee)}</strong></div>
          <div class="row">Total<strong>${money(total(o))}</strong></div>
          ${active(o)?`<button class="primary" data-order="${o.number}" data-next="${o.status==='Placed'?'Ready':'Completed'}">${o.status==='Placed'?'Mark ready':'Complete order'}</button>
          <button data-order="${o.number}" data-next="Cancelled">Cancel order</button>`:''}</article>`).join(''))
      root.querySelectorAll('[data-order]').forEach(b=>b.onclick=()=>{
        if(b.dataset.next==='Cancelled'&&!confirm('Cancel this practice order and return stock?'))return
        try{api.progress(state,Number(b.dataset.order),b.dataset.next)}
        catch{show('Order unavailable. Check the current status.');return}
        draw()
        show('Order updated.')
      })
    }
  }
  function edit(id){
    const product=state.products.find(p=>p.id===id)
    root.innerHTML=`<p class="practice">Sample product · Saving removes this item from the current basket. Placed orders keep their prices.</p>
      <form autocomplete="off">
        <label>Product name<input name="name" required maxlength="70" value="${safe(product?.name||'')}"></label>
        <label>Description<input name="description" maxlength="250" value="${safe(product?.description||'')}"></label>
        <label>Price (£)<input name="price" required inputmode="decimal" value="${product?(product.price/100).toFixed(2):''}"></label>
        <label>Offer (£) · optional<input name="offer" inputmode="decimal" value="${product?.offer?(product.offer/100).toFixed(2):''}"></label>
        <label>Available units<input name="stock" type="number" required min="0" max="9999" value="${product?.stock??0}"></label>
        <label>Packaging<select name="shape">${['pump','tube','tin','dropper'].map(s=>`<option ${product?.shape===s?'selected':''}>${s}</option>`).join('')}</select></label>
        <label>Storefront visibility<select name="visible"><option value="hidden">Hidden</option><option value="on" ${product?.visible?'selected':''}>Listed</option></select></label>
        <p role="alert"></p><button class="primary" type="submit">Save product</button><button type="button" data-panel="Inventory">Back</button>
      </form>`
    const form=root.querySelector('form')
    form.querySelector('input').focus()
    form.onsubmit=e=>{
      e.preventDefault()
      const data=Object.fromEntries(new FormData(form))
      const price=value=>/^\d{1,6}(\.\d{1,2})?$/.test(value)?Math.round(Number(value)*100):NaN
      const values={name:data.name.trim(),description:data.description.trim(),price:price(data.price),
        stock:Number(data.stock),offer:data.offer?price(data.offer):0,visible:data.visible==='on',shape:data.shape}
      const fail=message=>form.querySelector('[role=alert]').textContent=message
      if(!values.price||data.offer&&(!values.offer||values.offer>=values.price))return fail('Use positive GBP prices and an offer below the regular price.')
      try{api.save(state,id,values)}catch{return fail('Check product name, stock, duplicate products and available storage.')}
      show('Product saved.')
    }
  }
  show()
}
