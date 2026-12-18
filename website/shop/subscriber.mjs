import {paint} from './thumbnail.mjs'
const slug=location.pathname.match(/^\/shop\/(test-[a-f0-9]{32})\/?$/)?.[1]
const status=document.querySelector('[role=status]')
const title=document.querySelector('h1')
const list=document.querySelector('#products')
const book=document.querySelector('#book')
function element(tag,value){
  const el=document.createElement(tag)
  el.textContent=value
  return el
}
// Static packaging silhouettes match the practice shops. Only text enters the label.
const shapes=new Map([
  ['pump','M84 47V27H96V12H132V18H103V27H116V47Z M80 42H120Q135 42 135 57V142Q135 157 120 157H80Q65 157 65 142V57Q65 42 80 42Z'],
  ['tube','M58 22H142L125 144H75Z M75 144H125V158H75Z'],
  ['tin','M35 98H165V144Q165 157 152 157H48Q35 157 35 144Z M32 74H168V100H32Z'],
  ['dropper','M87 54V34A13 13 0 0 1 113 34V54Z M79 51H121V75H79Z M79 72H121Q134 72 134 85V144Q134 157 121 157H79Q66 157 66 144V85Q66 72 79 72Z']
])
function illustration(shape,index,name){
  function svg(tag,attrs){
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
    for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value)
    return node
  }
  const art=svg('svg',{viewBox:'0 0 200 180','aria-hidden':'true'})
  const id='pack'+index,shade=svg('linearGradient',{id})
  for(const [offset,color] of [[0,'#003639'],[.35,'#177c78'],[1,'#003639']])
    shade.append(svg('stop',{offset,'stop-color':color}))
  const label=svg('text',{x:100,y:124,'text-anchor':'middle',fill:'#004344','font-weight':700})
  label.textContent=Array.from(name.trim())[0]?.toUpperCase()||'B'
  art.append(shade,svg('ellipse',{cx:103,cy:159,rx:62,ry:6,fill:'#143e3826'}),
    svg('path',{d:shapes.get(shape),fill:'url(#'+id+')',stroke:'#002d3044'}),
    svg('rect',{x:75,y:101,width:50,height:34,rx:2,fill:'#fff9e9'}),label)
  return art
}
function browse(products,cards,collectionTitle,openProduct){
  const featuredOnly=byId('featuredOnly')
  const featuredCount=products.filter(p=>p.featured).length
  byId('collection').hidden=!featuredCount
  byId('collectionName').textContent=collectionTitle||'Featured products'
  byId('collectionHint').textContent='Show only '+featuredCount+(featuredCount===1?' featured product':' featured products')
  const query=byId('query'),sort=byId('sort'),available=byId('available')
  const category=byId('category'),only=byId('shortlisted')
  const budget=byId('budget')
  const saved=new Set(),saveControls=new Map()
  const notice=byId('savedNotice'),undo=byId('undoSaveRemoval')
  function setSaved(item,selected){
    notice.hidden=true
    undo.onclick=null
    const {toggle,caption}=saveControls.get(item)
    toggle.checked=selected
    caption.textContent=selected?'Saved':'Save'
    if(selected)saved.add(item)
    else saved.delete(item)
    count()
    if(only.checked)update()
  }
  const names=[...new Set(products.map(p=>p.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en-GB'))
  category.replaceChildren(new Option('All categories',''),...names.map(n=>new Option(n,n)))
  byId('categoryLabel').hidden=!names.length
  const entries=products.map((p,i)=>({p,card:cards[i],text:(p.name+' '+p.description).toLowerCase()}))
  const compare=byId('compareSaved'),comparisonList=byId('comparisonList')
  function count(){
    byId('savedCount').textContent='Saved only ('+saved.size+')'
    compare.hidden=saved.size<2
    comparisonList.replaceChildren()
    if(compare.hidden){
      compare.open=false
      return
    }
    const ordered=[...saved].sort((a,b)=>Number(b.inStock)-Number(a.inStock)||a.price-b.price)
    const available=ordered.filter(item=>item.inStock)
    for(const item of ordered){
      const row=element('li','')
      const price=element('strong',pounds(item.price))
      const difference=item.inStock?item.price-available[0].price:null
      const note=!item.inStock?'Sold out':available.length===1?'Only item in stock':
        difference===0?'Lowest in stock':pounds(difference)+' more'
      const details=element('button','View product')
      details.type='button'
      details.setAttribute('aria-label','View saved product '+item.name)
      details.setAttribute('aria-haspopup','dialog')
      details.onclick=()=>openProduct(item)
      const remove=element('button','Remove from saved')
      remove.type='button'
      remove.className='unsave'
      remove.setAttribute('aria-label','Remove from saved: '+item.name)
      remove.onclick=()=>{
        setSaved(item,false)
        notice.hidden=false
        byId('removedName').textContent=item.name+' removed from saved products.'
        undo.onclick=()=>{
          setSaved(item,true)
          compare.open=true
          compare.querySelector('summary').focus()
        }
        undo.focus()
      }
      row.append(element('b',item.name),price,element('small',note),details,remove)
      comparisonList.append(row)
    }
  }
  for(const {p,card} of entries){
    const label=element('label','')
    label.className='saveProduct'
    const toggle=document.createElement('input')
    toggle.type='checkbox'
    toggle.setAttribute('aria-label','Save '+p.name+' for comparison')
    const caption=element('span','Save')
    label.append(toggle,caption)
    card.insertBefore(label,card.querySelector('button'))
    saveControls.set(p,{toggle,caption})
    toggle.onchange=()=>{
      setSaved(p,toggle.checked)
      if(only.checked)only.focus()
    }
  }
  count()
  function update(){
    const words=query.value.trim().toLowerCase().split(/\s+/)
    const raw=budget.value.trim().replace(/^£\s*/,'').replace(',','.')
    const valid=!budget.value.trim()||/^\d+(?:\.\d{0,2})?$/.test(raw)
    const [whole,fraction='']=raw.split('.')
    const limit=raw?Number(whole)*100+Number(fraction.padEnd(2,'0')):Infinity
    budget.setAttribute('aria-invalid',String(!valid))
    byId('budgetError').hidden=valid
    const visible=entries.filter(e=>valid&&e.p.price<=limit&&(!featuredOnly.checked||e.p.featured)&&(!only.checked||saved.has(e.p))&&(!category.value||e.p.category===category.value)&&(!available.checked||e.p.inStock)&&words.every(word=>e.text.includes(word)))
    if(sort.value==='default')visible.sort((a,b)=>Number(!!b.p.featured)-Number(!!a.p.featured))
    if(sort.value==='name')visible.sort((a,b)=>a.p.name.localeCompare(b.p.name,'en-GB'))
    if(sort.value==='low'||sort.value==='high'){
      const direction=sort.value==='low'?1:-1
      visible.sort((a,b)=>direction*(a.p.price-b.p.price))
    }
    list.replaceChildren(...visible.map(e=>e.card))
    byId('matches').textContent=visible.length+' of '+entries.length+' products'
    if(!valid){byId('matches').textContent='Check the maximum price.';return}
    if(!visible.length)list.append(element('p',only.checked&&!saved.size?'No saved products. Clear filters to browse this shop.':entries.length?'No matches. Try clearing the filters.':'No products listed yet.'))
  }
  function reset(){
    query.value=''
    category.value=''
    sort.value='default'
    featuredOnly.checked=false
    only.checked=false
    budget.value=''
    available.checked=false
    update()
  }
  budget.oninput=query.oninput=category.onchange=sort.onchange=available.onchange=only.onchange=featuredOnly.onchange=update
  const open=byId('openCollection')
  open.hidden=!featuredCount
  open.textContent='Explore '+(collectionTitle||'featured products')+' →'
  open.onclick=()=>{
    reset()
    featuredOnly.checked=true
    update()
    featuredOnly.focus()
    byId('collection').scrollIntoView({block:'start'})
  }
  byId('resetBrowse').onclick=()=>{reset();query.focus()}
  reset()
  byId('browse').hidden=!entries.length
}
let linkedShop=null
function openLinkedProduct(){
  if(!linkedShop||!location.hash.startsWith('#product='))return
  const id=location.hash.slice(9)
  const item=/^[a-z0-9-]{1,40}$/.test(id)&&linkedShop.products.find(p=>p.id===id)
  if(item){
    status.textContent='Isolated catalogue preview · Live orders and payments disabled'
    showProduct(linkedShop,item)
  }
  else{
    if(details.open)details.close()
    status.textContent='This product is unavailable. Browse this practice shop below. Live orders and payments disabled.'
  }
}
window.addEventListener('hashchange',event=>{
  if(new URL(event.oldURL).hash.startsWith('#product=')&&!location.hash.startsWith('#product=')){
    if(details.open)details.close()
    if(linkedShop)status.textContent='Isolated catalogue preview · Live orders and payments disabled'
  }
  openLinkedProduct()
})
let catalogueGeneration=0
const retryShop=document.getElementById('retryShop')
retryShop.onclick=()=>load(true)
async function load(retrying=false){
  const current=++catalogueGeneration
  retryShop.hidden=true
  linkedShop=null
  if(!slug||location.origin!=='http://127.0.0.1:5000')return
  document.querySelector('.mark').textContent='B'
  byId('welcome').textContent=''
  delete byId('identity').dataset.style
  byId('openCollection').hidden=true
  byId('openCollection').onclick=null
  document.title='Business shop | Boustio'
  title.textContent='Business shop'
  status.textContent='Checking practice shop…'
  byId('browse').hidden=true
  list.replaceChildren()
  addButtons.clear()
  book.hidden=true
  try{
    const response=await fetch('/api/shop-preview?slug='+slug,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)})
    if(!response.ok)throw Error()
    const data=await response.json()
    if(current!==catalogueGeneration)return
    if(data.synthetic!==true||data.slug!==slug||data.acceptingOrders!==false||!Array.isArray(data.products))throw Error()
    const cards=data.products.map((item,index)=>{
      const card=document.createElement('article')
      const price=(item.price/100).toLocaleString('en-GB',{style:'currency',currency:'GBP'})
      if(item.photo||shapes.has(item.picture)){
        const photo=element('div','')
        photo.className='photo'
        if(item.photo){
          const canvas=document.createElement('canvas')
          canvas.setAttribute('role','img')
          canvas.setAttribute('aria-label',item.name)
          paint(canvas,item.photo)
          photo.append(canvas)
        }else photo.append(illustration(item.picture,index,data.name))
        if(item.featured)photo.append(element('b','Featured'))
        card.append(photo)
      }else if(item.featured)card.append(element('strong','Featured'))
      if(item.category){
        const badge=element('span',item.category)
        badge.className='categoryTag'
        card.append(badge)
      }
      card.append(element('h2',item.name),element('p',item.description),element('strong',price),...saving(item),
        element('small',item.inStock?'In stock':'Sold out'))
      const add=element('button','Add to basket')
      addButtons.set(item,add)
      add.dataset.stock=String(item.inStock)
      add.disabled=!item.inStock||busy||checking
      add.onclick=()=>change(item,1)
      const details=element('button','View details')
      details.className='viewProduct'
      details.setAttribute('aria-label','View details for '+item.name)
      details.setAttribute('aria-haspopup','dialog')
      details.onclick=()=>showProduct(data,item)
      card.append(details,add)
      return card
    })
    document.querySelector('.mark').textContent=Array.from(data.name.trim())[0]?.toUpperCase()||'B'
    byId('welcome').textContent=data.welcome||''
    if(['lagoon','pearl'].includes(data.headerStyle)){
      byId('identity').dataset.style=data.headerStyle
      const initials=data.name.match(/[\p{L}\p{N}]+/gu)?.slice(0,2).map(word=>Array.from(word)[0]).join('')
      if(initials)document.querySelector('.mark').textContent=Array.from(initials.toUpperCase()).slice(0,2).join('')
    }
    if(data.logo){
      const logo=document.createElement('canvas')
      try{
        paint(logo,data.logo)
        document.querySelector('.mark').replaceChildren(logo)
      }catch{/* Keep the business initials if a logo cannot be displayed. */}
    }
    document.title=data.name+' | Boustio Shop'
    title.textContent=data.name
    book.href='/book/'+slug
    book.hidden=false
    status.textContent='Isolated catalogue preview · Live orders and payments disabled'
    // A status check must keep the fulfilment method sent at checkout.
    if(!checking)updateMethods(data)
    basket.hidden=false
    render()
    browse(data.products,cards,data.collectionTitle,item=>showProduct(data,item))
    linkedShop=data
    openLinkedProduct()
    if(retrying===true&&!details.open){
      if(data.products.length)byId('query').focus()
      else book.focus()
    }
  }catch{
    if(current!==catalogueGeneration)return
    status.textContent=result.textContent.startsWith('Practice order ')?
      'Your practice order is recorded. Retry to refresh products only.':'This shop is unavailable.'
    retryShop.hidden=false
    if(retrying===true)retryShop.focus()
  }
}
const byId=id=>document.getElementById(id)
const basket=byId('basket'),form=byId('checkout'),result=byId('result')
const method=byId('orderMethod')
const methodLabel=value=>value==='delivery'?'Simulated delivery':'Collection'
function updateMethods(shop,selected='collection'){
  method.replaceChildren(new Option('Collection','collection'))
  if(shop.delivery===true){
    method.add(new Option('Simulated delivery','delivery'))
    method.value=selected
  }
}
const cart=new Map(),addButtons=new Map()
function atLimit(item){
  return (cart.get(item.id)?.quantity||0)>=99||(!cart.has(item.id)&&cart.size>=20)
}
method.onchange=()=>{
  if(busy||checking)return
  key=crypto.randomUUID()
  result.textContent=''
  render()
}
const pounds=p=>'£'+(p/100).toFixed(2)
function saving(item){
  if(!Number.isSafeInteger(item.regularPrice)||item.regularPrice<=item.price)return []
  const label=element('small','Regular '+pounds(item.regularPrice)+' · Save '+pounds(item.regularPrice-item.price))
  label.className='saleSaving'
  return [label]
}
let key=crypto.randomUUID(),busy=false,checking=false,checkoutGeneration=0
const details=byId('productDetails')
const detailBody=byId('detailBody')
let detailItem=null
byId('closeDetails').onclick=()=>details.close()
details.onclose=()=>{
  if(details.open)return
  detailItem=null
  detailBody.replaceChildren()
  byId('detailShop').textContent=''
}

function showProduct(shop,item){
  detailItem=item
  byId('detailShop').textContent=shop.name
  detailBody.replaceChildren()
  if(item.photo||shapes.has(item.picture)){
    const photo=element('div','')
    photo.className='photo'
    if(item.photo){
      const canvas=document.createElement('canvas')
      canvas.setAttribute('role','img')
      canvas.setAttribute('aria-label',item.name)
      paint(canvas,item.photo)
      photo.append(canvas)
    }else photo.append(illustration(item.picture,'Detail',shop.name))
    detailBody.append(photo)
  }
  const heading=element('h2',item.name)
  heading.id='detailName'
  heading.tabIndex=-1
  const add=element('button','Add to basket')
  add.id='detailAdd'
  const actions=element('div','')
  actions.className='detailActions'
  const remove=element('button','Remove one')
  remove.type='button'
  remove.id='detailRemove'
  remove.setAttribute('aria-label','Remove one '+item.name+' from basket')
  add.onclick=()=>{
    change(item,1)
    if(add.disabled&&!remove.disabled)remove.focus()
  }
  remove.onclick=()=>{
    change(item,-1)
    if(remove.hidden&&!add.disabled)add.focus()
  }
  actions.append(add,remove)
  const quantity=element('small','')
  quantity.id='detailQuantity'
  quantity.setAttribute('aria-live','polite')
  if(item.category)detailBody.append(element('small',item.category))
  detailBody.append(heading,element('p',item.description),
    element('strong',pounds(item.price)+(item.inStock?' · In stock':' · Sold out')),
    ...saving(item),element('small',shop.delivery?'Collection or practice delivery':'Collection only'),actions,quantity)
  const copy=element('button','Copy product preview link')
  copy.type='button'
  copy.className='copyProduct'
  const notice=element('small','Local emulator only')
  notice.setAttribute('role','status')
  copy.onclick=async()=>{
    const url=location.origin+'/shop/'+slug+'#product='+item.id
    try{
      await navigator.clipboard.writeText(url)
      notice.textContent='Preview link copied · Local emulator only'
    }catch{
      if(!copy.isConnected)return
      const input=element('textarea','')
      input.rows=3;input.spellcheck=false;input.readOnly=true;input.value=url
      input.setAttribute('aria-label','Product preview address')
      notice.replaceChildren('Copy this local address manually',input)
      input.select()
    }
  }
  detailBody.append(copy,notice)
  const same=p=>Boolean(item.category&&p.category===item.category)
  const more=shop.products.filter(p=>p!==item&&p.inStock)
    .sort((a,b)=>Number(same(b))-Number(same(a))||Number(!!b.featured)-Number(!!a.featured)).slice(0,3)
  if(more.length){
    detailBody.append(element('h3','More from this shop'))
    for(const product of more){
      const link=element('button',product.name+' · '+pounds(product.price)+' ›')
      link.className='relatedProduct'
      link.onclick=()=>showProduct(shop,product)
      detailBody.append(link)
    }
  }
  updateDetail()
  if(!details.open)details.showModal()
  heading.focus({preventScroll:true})
  details.scrollTop=0
}
function updateDetail(){
  if(!detailItem)return
  const n=cart.get(detailItem.id)?.quantity||0
  const limit=atLimit(detailItem)
  byId('detailAdd').disabled=!detailItem.inStock||busy||checking||limit
  byId('detailRemove').hidden=n===0
  byId('detailRemove').disabled=!n||busy||checking
  byId('detailQuantity').textContent=(n?n+' in basket · '+pounds(n*detailItem.price):'Practice only · No payment collected')+
    (limit?' · Basket limit reached':'')
}
function change(item,delta){
  if(busy||checking)return
  const quantity=(cart.get(item.id)?.quantity||0)+delta
  if(quantity<0||quantity>99||(delta>0&&(!item.inStock||atLimit(item))))return
  if(quantity)cart.set(item.id,{item,quantity})
  else cart.delete(item.id)
  key=crypto.randomUUID()
  result.textContent=''
  render()
}
function hasUnavailableItems(){
  return Array.from(cart.values()).some(({item})=>!item.inStock)
}
function render(){
  updateDetail()
  const lines=byId('lines')
  lines.replaceChildren()
  let total=0,units=0
  for(const {item,quantity} of cart.values()){
    if(item.inStock)total+=item.price*quantity
    units+=quantity
    const line=element('div','')
    line.className='basketLine'
    const controls=element('div','')
    controls.className='basketControls'
    const index=lines.childElementCount
    function control(text,label,delta){
      const button=element('button',text)
      button.type='button'
      button.setAttribute('aria-label',label+' '+item.name)
      button.disabled=busy||checking||(delta>0&&(!item.inStock||atLimit(item)))
      button.onclick=()=>{
        const position=Array.from(controls.children).indexOf(button)
        change(item,delta)
        const target=lines.children[Math.min(index,lines.childElementCount-1)]
        if(!target){basket.focus();return}
        const next=target.querySelector('.basketControls').children[position]
        const focusTarget=next.disabled?target.querySelector('button'):next
        focusTarget.focus()
      }
      return button
    }
    controls.append(control('−','Remove one',-1),element('strong',String(quantity)),
      control('+','Add one',1),control('Remove','Remove all',-quantity))
    line.append(element('p',item.name),element('small',item.inStock?pounds(item.price)+' each · '+pounds(item.price*quantity)+' subtotal':'Unavailable · Remove to continue'),controls)
    if(quantity===99)line.append(element('small','Limit of 99 per product reached'))
    lines.append(line)
  }
  byId('basketLink').hidden=!units
  byId('basketLink').textContent='Basket ('+units+')'
  const unavailable=hasUnavailableItems()
  byId('total').textContent=unavailable?'Available items '+pounds(total):cart.size?'Total '+pounds(total):'Your basket is empty.'
  byId('reviewBasket').textContent=unavailable?'Checkout paused · Stock changed':units?units+(units===1?' item':' items')+' · '+methodLabel(method.value)+' · '+pounds(total):''
  form.hidden=!cart.size
  for(const [item,button] of addButtons){
    button.disabled=busy||checking||!item.inStock||atLimit(item)
  }
  method.disabled=busy||checking
  byId('email').readOnly=busy||checking
  form.querySelector('button').textContent=checking?'Check order status':'Place practice order'
  form.querySelector('button').disabled=busy||(!checking&&unavailable)
}
function validCredential(value){
  return typeof value==='string'&&value.length>0&&!/\s/.test(value)
}
function sessionDeadline(started,seconds){
  if(!['number','string'].includes(typeof seconds)||!/^\d+$/.test(String(seconds)))throw Error()
  const lifetime=Number(seconds)
  if(!Number.isSafeInteger(lifetime)||lifetime<1||lifetime>3600)throw Error()
  const deadline=started+lifetime*1000
  if(Date.now()>=deadline)throw Error()
  return deadline
}
async function post(url,body,headers={}){
  return fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...headers},
    body:JSON.stringify(body),credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)})
}
// Match the emulator's order document ID even when the first response is lost.
async function receiptId(uid,orderKey){
  const bytes=new TextEncoder().encode(JSON.stringify([uid,orderKey]))
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('')
}
let pendingReceipt=null
form.onsubmit=async event=>{
  event.preventDefault()
  if(busy||!cart.size||(!checking&&hasUnavailableItems())||location.origin!=='http://127.0.0.1:5000')return
  const attempt=++checkoutGeneration
  const lookupOnly=checking
  busy=true
  render()
  result.textContent='Checking practice order…'
  const password=byId('password').value
  byId('password').value=''
  try{
    const started=Date.now()
    const auth=await post('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',
      {email:byId('email').value,password,returnSecureToken:true})
    if(attempt!==checkoutGeneration)return
    if(!auth.ok){result.textContent='Check your test sign-in details.';return}
    const {idToken,localId,expiresIn}=await auth.json()
    const deadline=sessionDeadline(started,expiresIn)
    if(attempt!==checkoutGeneration)return
    if(!validCredential(idToken)||!validCredential(localId))throw Error()
    const expected=await receiptId(localId,key)
    if(attempt!==checkoutGeneration)return
    if(Date.now()>=deadline||(lookupOnly&&pendingReceipt?.id!==expected))throw Error()
    const items=Array.from(cart.values(),({item,quantity})=>({id:item.id,price:item.price,quantity}))
    if(!lookupOnly)pendingReceipt={id:expected,refresh:false}
    checking=true
    const send=action=>post('/api/business-shop',{action,slug,key,items,method:method.value},
      {Authorization:'Bearer '+idToken,'X-Boustio-Synthetic':'emulator-test'})
    let response=await send(lookupOnly?'checkOrder':'checkout')
    if(attempt!==checkoutGeneration)return
    const conflict=!lookupOnly&&response.status===409
    if(conflict){
      pendingReceipt.refresh=true
      // A conflict may be an existing receipt. Never replay checkout to find out.
      if(Date.now()>=deadline)throw Error()
      response=await send('checkOrder')
      if(attempt!==checkoutGeneration)return
    }
    if(Date.now()>=deadline)throw Error()
    if(response.status===409){result.textContent='Order details changed. Check order history before trying again.';return}
    if(!response.ok)throw Error()
    const data=await response.json()
    if(data.slug!==slug||data.synthetic!==true||data.acceptingOrders!==false)throw Error()
    if(attempt!==checkoutGeneration)return
    // A late receipt or absence must not clear the basket or unlock checkout.
    if(Date.now()>=deadline)throw Error()
    if((lookupOnly||conflict)&&data.found===false){
      if(data.lookupId!==expected||['id','method','total','status'].some(field=>Object.hasOwn(data,field)))throw Error()
      if(pendingReceipt.refresh){
        const previousMethod=method.value
        await load()
        if(attempt!==checkoutGeneration)return
        if(!linkedShop||Date.now()>=deadline)throw Error()
        updateMethods(linkedShop,previousMethod)
        const deliveryRemoved=previousMethod==='delivery'&&method.value==='collection'
        let changed=false,unavailable=false
        for(const [id,line] of cart){
          const current=linkedShop.products.find(product=>product.id===id)
          if(!current?.inStock||!Number.isSafeInteger(current.price)||current.price<=0){
            line.item={...line.item,inStock:false}
            unavailable=true
            continue
          }
          if(line.item.price!==current.price)changed=true
          line.item=current
        }
        checking=false
        result.textContent=(changed?'Prices changed. ':'Order details changed. ')+
          (deliveryRemoved?'Delivery is no longer available. Collection is selected. ':'')+
          (unavailable?'Remove unavailable products. ':'')+'Review the total, quantities and fulfilment before placing your order again.'
        return
      }
      checking=false
      result.textContent='No matching order found. Review your basket before retrying. No order was placed by this check.'
      return
    }
    if(data.method!==method.value||data.id!==expected||Object.hasOwn(data,'found')||
       !['pending','fulfilled','cancelled'].includes(data.status)||
       data.total!==items.reduce((total,line)=>total+line.price*line.quantity,0))throw Error()
    checking=false
    result.textContent='Practice order '+data.id.slice(0,8)+' · '+methodLabel(method.value)+' · '+data.status+' · '+pounds(data.total)
    cart.clear()
    key=crypto.randomUUID()
    form.reset()
    await load()
  }catch{
    if(attempt===checkoutGeneration)result.textContent=checking?
      'Order unconfirmed. Re-enter your test password to check this order without placing it again.':
      'Sign-in unavailable. No order sent.'
  }finally{if(attempt===checkoutGeneration){if(!checking)pendingReceipt=null;busy=false;render()}}
}
const tracking=byId('tracking'),lookup=byId('lookup'),receipts=byId('receipts')
let generation=0,timeout,historyDeadline=0
function historyActive(current){
  if(current!==generation||!tracking.open)return false
  if(Date.now()<historyDeadline)return true
  clearHistory()
  return false
}
// A rejection from an earlier sign-in must never reset the current view.
function acceptHistoryResponse(current,response,historyPage=false){
  if(!historyActive(current))return false
  if(response.status===401||response.status===403||(historyPage&&response.status===404)){
    clearHistory()
    receipts.textContent=response.status===404?'Order history changed. Sign in again to refresh.':'Order access ended. Sign in again to check your orders.'
    return false
  }
  if(!response.ok)throw Error()
  return true
}
const rewards=byId('myRewards')
function clearRewards(){
  rewards.hidden=true
  rewards.replaceChildren()
}
async function showRewards(current,idToken,request={action:'myRewards'}){
  const valid=()=>historyActive(current)
  if(!valid())return
  rewards.hidden=false
  rewards.textContent='Checking practice rewards…'
  try{
    const response=await post('/api/business-shop',{slug,...request},
      {Authorization:'Bearer '+idToken,'X-Boustio-Synthetic':'emulator-test'})
    if(!acceptHistoryResponse(current,response))return
    const data=await response.json()
    if(!valid())return
    if(data.slug!==slug||data.synthetic!==true||data.acceptingOrders!==false||
       typeof data.active!=='boolean'||!Number.isSafeInteger(data.revision))throw Error()
    const {active,revision,balance,reward,vipAt,earned,vip}=data
    const action=element('button',active?'Leave practice rewards':'Join practice rewards')
    action.onclick=()=>showRewards(current,idToken,{action:active?'leaveRewards':'joinRewards',revision})
    rewards.replaceChildren(element('h2','My rewards'))
    if(active){
      const heading=balance<0?'Shortfall of '+(-balance)+' points':balance+(balance===1?' point':' points')+' available'
      rewards.append(element('strong',heading+(vip?' · VIP':'')),
        element('p',earned+' attended · VIP at '+vipAt+' visits'),
        element('p',balance>=reward?'Practice reward ready · '+reward+' points':'Points needed for a reward · '+(reward-balance)),
        element('p','Leaving hides your balance. Visit and reward records stay on file.'))
    }else{
      rewards.append(element('p','See points from past and future attended visits at this business. One point per visit. No real discounts or marketing.'))
    }
    rewards.append(action)
  }catch{
    if(valid())rewards.textContent='Rewards unavailable. Sign in again to check your membership.'
  }
}
function clearHistory(){
  clearRewards()
  generation++
  clearTimeout(timeout)
  historyDeadline=0
  receipts.replaceChildren()
  lookup.reset()
  lookup.querySelector('button').disabled=false
}
tracking.ontoggle=()=>{if(!tracking.open)clearHistory()}
lookup.oninput=()=>{clearTimeout(timeout);generation++;clearRewards();receipts.replaceChildren();lookup.querySelector('button').disabled=false}
const receiptTime=value=>Number.isSafeInteger(value)&&value>0&&value<=8640000000000000
function validReceiptLine(line){
  return line&&typeof line.name==='string'&&line.name.trim().length>0&&line.name.length<=70&&
    !/[\u0000-\u001f]/.test(line.name)&&Number.isSafeInteger(line.quantity)&&line.quantity>=1&&line.quantity<=99&&
    Number.isSafeInteger(line.price)&&line.price>=1&&line.price<=99999999
}
function validReceiptReturn(order,item){
  if(!item||order.status!=='fulfilled'||!['return','refund'].includes(item.kind)||
     !['requested','approved','declined'].includes(item.status))return false
  const has=key=>Object.hasOwn(item,key)
  const since=(key,at)=>receiptTime(item[key])&&item[key]>=at
  if(!since('requestedAt',order.resolvedAt??order.readyAt??order.preparingAt??order.createdAt))return false
  if(item.status==='requested'?has('reviewedAt'):!since('reviewedAt',item.requestedAt))return false
  if(has('restockedAt')&&(item.kind!=='return'||item.status!=='approved'||!since('restockedAt',item.reviewedAt)))return false
  if(has('queuedAt')&&(item.status!=='approved'||!since('queuedAt',item.reviewedAt)))return false
  if(has('refundAttempt')&&(!has('queuedAt')||!Number.isSafeInteger(item.refundAttempt)||item.refundAttempt<1))return false
  if(has('refundStatus')||has('refundAt')){
    if(!has('queuedAt')||!['confirmed','failed','cancelled'].includes(item.refundStatus)||
       !since('refundAt',item.queuedAt))return false
  }
  if(has('retryRequestedAt')&&(!has('refundAt')||item.refundStatus==='confirmed'||
     !since('retryRequestedAt',item.refundAt)))return false
  // Legacy full-order requests have no item selection.
  if(!['quantities','selected','reason','amount'].some(has))return true
  if(!['Changed mind','Damaged','Wrong item','Other'].includes(item.reason)||
     !Array.isArray(item.quantities)||item.quantities.length!==order.lines.length||
     !Array.isArray(item.selected))return false
  let index=0,total=0
  for(const [i,line] of order.lines.entries()){
    const quantity=item.quantities[i]
    if(!Number.isSafeInteger(quantity)||quantity<0||quantity>line.quantity)return false
    if(!quantity)continue
    const part=item.selected[index++]
    if(!validReceiptLine(part)||part.quantity!==quantity||part.price!==line.price||
       part.name!==line.name||part.id!==line.id)return false
    total+=quantity*line.price
  }
  return total>0&&total===item.amount&&index===item.selected.length
}
function validOrderReceipt(order){
  if(!order||typeof order.id!=='string'||!/^[a-f0-9]{64}$/.test(order.id)||
     !['pending','fulfilled','cancelled'].includes(order.status)||
     (order.method!==undefined&&!['collection','delivery'].includes(order.method))||
     !Array.isArray(order.lines)||!order.lines.length||order.lines.length>20||
     !order.lines.every(validReceiptLine)||
     order.total!==order.lines.reduce((n,line)=>n+line.price*line.quantity,0))return false
  const {createdAt,preparingAt,readyAt,resolvedAt,payment}=order
  if(!receiptTime(createdAt)||
     (preparingAt!=null&&(!receiptTime(preparingAt)||preparingAt<createdAt))||
     (readyAt!=null&&(!receiptTime(readyAt)||preparingAt==null||readyAt<preparingAt))||
     (resolvedAt!=null&&(order.status==='pending'||!receiptTime(resolvedAt)||resolvedAt<(readyAt??preparingAt??createdAt))))return false
  if(order.returnCase!=null&&!validReceiptReturn(order,order.returnCase))return false
  if(payment===undefined)return true
  if(!payment||order.status!=='fulfilled'||!resolvedAt||payment.paid!==order.total||
     !Number.isSafeInteger(payment.refunded)||payment.refunded<0||payment.refunded>payment.paid)return false
  // Older statements may only carry the aggregate refund.
  const events=payment.history
  return events===null||(Array.isArray(events)&&events.every(e=>e&&receiptTime(e.at)&&
    Number.isSafeInteger(e.amountMinor)&&e.amountMinor>0)&&
    events.reduce((n,e)=>n+e.amountMinor,0)===payment.refunded)
}
function receiptCard(order,name,idToken,current){
  const card=document.createElement('section')
  const date=n=>new Date(n).toLocaleString('en-GB',{timeZone:'Europe/London'})+' UK'
  const lines=[name+' · Practice receipt',order.id,'Ordered '+date(order.createdAt),
    ...(order.method?[methodLabel(order.method)]:[]),
    ...(order.status==='pending'&&!order.preparingAt?['Order received']:[]),
    ...(order.preparingAt?['Preparing · '+date(order.preparingAt)]:[]),
    ...(order.readyAt?[(order.method==='delivery'?'Ready for dispatch':'Ready for collection')+' · '+date(order.readyAt)]:[]),
    ...(order.status==='pending'?[]:[order.status+(order.resolvedAt?' · '+date(order.resolvedAt):'')]),
    ...order.lines.map(line=>line.quantity+' × '+line.name+' at '+pounds(line.price)+' = '+pounds(line.quantity*line.price)),
    'Order total '+pounds(order.total)]
  const payment=order.payment
  if(payment){
    lines.push('Practice payment '+pounds(payment.paid),'Refunds '+pounds(payment.refunded))
    if(payment.refunded){
      if(payment.history)for(const entry of payment.history)lines.push('Refund · '+date(entry.at)+' · '+pounds(entry.amountMinor))
      else lines.push('Individual refund dates unavailable')
    }
    lines.push('Net paid '+pounds(payment.paid-payment.refunded))
  }else lines.push('No confirmed practice statement')
  lines.push('No payment collected · Simulation only')
  card.append(element('strong','Boustio Shop'))
  if(order.status==='pending'){
    const ready=order.method==='delivery'?'Ready for dispatch':'Ready for collection'
    const stage=element('div',order.readyAt?ready:order.preparingAt?'Preparing':'Order received')
    stage.className='orderStage'
    card.append(stage)
  }
  for(const line of lines)card.append(element('p',line))
  let progress=[]
  const save=element('button','Download receipt')
  save.onclick=()=>{
    if(!historyActive(current))return
    const a=document.createElement('a')
    a.download='boustio-'+order.id+'.txt'
    a.href=URL.createObjectURL(new Blob([lines.concat(progress).join('\\n')],{type:'text/plain;charset=utf-8'}))
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  const print=element('button','Print receipt')
  print.onclick=()=>{
    if(!historyActive(current))return
    const copy=card.cloneNode(true)
    copy.querySelectorAll('button,.returnCase').forEach(button=>button.remove())
    for(const line of progress)copy.append(element('p',line))
    copy.id='shopPrint'
    document.body.append(copy)
    try{window.print()}finally{copy.remove()}
  }
  card.append(save,print)
  if(order.status==='fulfilled'){
    const panel=element('div','')
    panel.className='returnCase'
    panel.setAttribute('aria-live','polite')
    card.append(panel)
    const show=item=>{
      const amount=item.amount??order.total
      const attempt=item.refundAttempt??1
      const events=[['Requested',item.requestedAt]]
      if(item.reviewedAt)events.push([item.status==='approved'?'Approved':'Declined',item.reviewedAt])
      if(item.queuedAt)events.push(['First refund queued',item.queuedAt])
      let state={requested:'Awaiting review',declined:'Request declined',approved:'Approved'}[item.status]||'Under review'
      if(item.queuedAt){
        const outcome={failed:'Refund failed',cancelled:'Refund cancelled',confirmed:'Refund confirmed'}[item.refundStatus]
        if(outcome&&item.refundAt)events.push([outcome+' · Attempt '+attempt,item.refundAt])
        if(item.retryRequestedAt){
          events.push(['Retry requested',item.retryRequestedAt])
          state='Retry awaiting verification'
        }else if(item.refundStatus==='confirmed'){
          const matches=payment?.history?.filter(e=>e.at===item.refundAt&&e.amountMinor===amount)
          state=matches?.length===1&&payment.refunded>=amount?'Refund reconciled':'Awaiting statement match'
        }else state=outcome||(item.refundStatus?'Under review':'Refund queued · Attempt '+attempt)
      }
      const heading=(item.kind==='return'?'Return request':'Refund request')+' · '+pounds(amount)
      const timeline=element('ol','')
      for(const [label,at] of events)timeline.append(element('li',label+' · '+date(at)))
      panel.classList.add('refundProgress')
      panel.replaceChildren(element('strong',heading),element('b',state),timeline)
      if(item.selected)panel.append(element('p',item.reason+' · '+item.selected.map(l=>l.quantity+' × '+l.name).join(', ')+' · '+pounds(item.amount)))
      panel.append(element('small','Practice review only. No refund issued here.'))
      progress=[heading,state,...Array.from(timeline.children,li=>li.textContent)]
    }
    if(order.returnCase)show(order.returnCase)
    else{
      panel.append(element('p','Choose quantities · Use zero to leave an item out. One request per order.'))
      const total=element('strong','')
      const inputs=order.lines.map(line=>{
        const label=element('label',line.name+' · '+pounds(line.price)+' each')
        const input=element('input','')
        input.type='number';input.min='0';input.max=String(line.quantity);input.value=input.max;input.required=true
        label.append(input);panel.append(label);return input
      })
      const reason=element('select','')
      reason.setAttribute('aria-label','Return reason')
      for(const value of ['Changed mind','Damaged','Wrong item','Other'])reason.add(new Option(value,value))
      panel.append(reason,total)
      const refresh=()=>{
        const sum=inputs.reduce((n,input,i)=>n+input.valueAsNumber*order.lines[i].price,0)
        const valid=inputs.every(input=>input.validity.valid)&&sum>0
        total.textContent=valid?'Requested value '+pounds(sum):'Choose a valid quantity'
        panel.querySelectorAll('button').forEach(b=>b.disabled=!valid)
      }
      inputs.forEach(input=>input.oninput=refresh)
      for(const kind of ['return','refund']){
        const button=element('button','Request '+kind)
        button.onclick=async()=>{
          if(!historyActive(current))return
          const requested={slug,id:order.id,kind,quantities:inputs.map(i=>i.valueAsNumber),reason:reason.value}
          const send=async checking=>{
            if(!historyActive(current))return
            panel.textContent=checking?'Checking request…':'Sending request…'
            try{
              const action=checking?'checkReturn':'requestReturn'
              const response=await post('/api/business-shop',{action,...requested},
                {Authorization:'Bearer '+idToken,'X-Boustio-Synthetic':'emulator-test'})
              if(!acceptHistoryResponse(current,response))return
              const data=await response.json()
              if(!historyActive(current))return
              if(data.slug!==slug||data.synthetic!==true||data.acceptingOrders!==false||
                 (checking&&(data.lookupId!==order.id||data.found!==true))||
                 !validReceiptReturn(order,data.returnCase)||data.returnCase.kind!==kind||
                 data.returnCase.reason!==requested.reason||
                 !requested.quantities.every((n,i)=>data.returnCase.quantities[i]===n))throw Error()
              show(data.returnCase)
            }catch{
              if(!historyActive(current))return
              panel.textContent=checking?'Request still unconfirmed. Check again before resubmitting.':'Check your order history again to confirm the request.'
              const check=element('button','Check request status')
              check.type='button'
              check.onclick=()=>send(true)
              panel.append(check)
            }
          }
          await send(false)
        }
        panel.append(button)
      }
      refresh()
    }
  }
  return card
}
lookup.onsubmit=async event=>{
  event.preventDefault()
  if(location.origin!=='http://127.0.0.1:5000'||!tracking.open)return
  const [email,password]=lookup.querySelectorAll('input')
  result.textContent=''
  const credentials={email:email.value,password:password.value,returnSecureToken:true}
  clearHistory()
  const current=generation
  lookup.querySelector('button').disabled=true
  receipts.textContent='Checking orders…'
  try{
    const started=Date.now()
    const auth=await post('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',credentials)
    if(!auth.ok)throw Error()
    const {idToken,expiresIn}=await auth.json()
    if(!validCredential(idToken)||current!==generation||!tracking.open)throw Error()
    historyDeadline=Math.min(sessionDeadline(started,expiresIn),Date.now()+120000)
    timeout=setTimeout(()=>{if(current===generation)clearHistory()},historyDeadline-Date.now())
    const more=element('button','Show older orders')
    const toggle=element('button','')
    const note=element('p','')
    more.type=toggle.type='button'
    const loaded=new Map()
    let cursor=null,onlyOpen=false,oldest=null,emptyEnd=false
    const active=()=>historyActive(current)
    function filter(){
      let open=0
      for(const {card,pending} of loaded.values()){
        if(pending)open++
        card.hidden=onlyOpen&&!pending
      }
      toggle.hidden=!open||open===loaded.size
      toggle.textContent=onlyOpen?'Show all orders':'Show outstanding orders ('+open+')'
      note.textContent=!loaded.size?'No orders at this shop yet.':
        emptyEnd?'No older orders to show.':cursor?loaded.size+' orders loaded'+(toggle.hidden?'': ' · Filter covers these orders only'):''
      note.hidden=!note.textContent
    }
    toggle.onclick=()=>{if(!active())return;onlyOpen=!onlyOpen;filter()}
    const unavailable=Symbol('history unavailable')
    async function page(){
      if(!active())return
      let response
      try{
        response=await post('/api/business-shop',{action:'history',slug,cursor},
          {Authorization:'Bearer '+idToken,'X-Boustio-Synthetic':'emulator-test'})
      }catch{throw unavailable}
      if(response.status===408||response.status>=500)throw unavailable
      if(!acceptHistoryResponse(current,response,true))return
      // A transport failure can interrupt the body even after HTTP 200.
      // Keep malformed JSON on the invalid receipt path.
      let raw
      try{raw=await response.text()}catch{throw unavailable}
      if(!active())return
      const data=JSON.parse(raw)
      if(data.slug!==slug||data.synthetic!==true||data.acceptingOrders!==false||
        !Array.isArray(data.history)||data.history.length>25)throw Error()
      if(!data.history.every(validOrderReceipt))throw Error()
      const next=data.nextCursor
      if(next!==null&&(typeof next!=='string'||!/^[a-f0-9]{64}$/.test(next)||
          data.history.length!==25||next!==data.history.at(-1).id))throw Error()
      const ids=new Set()
      // The Firestore cursor orders by creation time and then document ID,
      // both descending. Keep the old boundary until the whole page passes.
      let boundary=oldest
      const batch=data.history.map(order=>{
        if(loaded.has(order.id)||ids.has(order.id))throw Error()
        if(boundary&&(order.createdAt>boundary.createdAt||
           (order.createdAt===boundary.createdAt&&order.id>=boundary.id)))throw Error()
        boundary={createdAt:order.createdAt,id:order.id}
        ids.add(order.id)
        return {id:order.id,card:receiptCard(order,data.name,idToken,current),pending:order.status==='pending'}
      })
      if(!cursor)receipts.replaceChildren(toggle,note,more)
      for(const item of batch){
        loaded.set(item.id,item)
        receipts.insertBefore(item.card,note)
      }
      emptyEnd=Boolean(cursor)&&batch.length===0
      oldest=boundary
      cursor=next
      more.hidden=!cursor
      filter()
      return batch
    }
    more.onclick=async()=>{
      if(!active()||more.disabled||!cursor)return
      more.disabled=true
      more.textContent='Loading older orders…'
      try{
        const batch=await page()
        if(!active())return
        more.disabled=false
        more.textContent='Show older orders'
        const first=batch.find(item=>!item.card.hidden)?.card
        // An empty last page can leave both paging and filter controls hidden.
        const target=first||(emptyEnd?note:more.hidden?toggle:more)
        if(first||target===note)target.tabIndex=-1
        target.focus()
      }catch{
        if(active())more.textContent='Retry older orders'
      }finally{if(active())more.disabled=false}
    }
    async function firstPage(){
      if(!active())return
      receipts.textContent='Checking orders…'
      try{
        await page()
        if(active())void showRewards(current,idToken)
      }catch(error){
        if(!active())return
        if(error!==unavailable){
          receipts.textContent='Unable to load orders. Check your test sign-in.'
          return
        }
        const retry=element('button','Retry order history')
        retry.type='button'
        retry.onclick=()=>{
          if(!active()||!retry.isConnected)return
          void firstPage()
        }
        receipts.replaceChildren(element('p','Unable to load orders. You can retry without signing in again.'),retry)
      }
    }
    await firstPage()
  }catch{if(current===generation)receipts.textContent='Unable to load orders. Check your test sign-in.'}
  finally{if(current===generation)lookup.querySelector('button').disabled=false}
}
window.addEventListener('pagehide',()=>{catalogueGeneration++;linkedShop=null;details.close();checkoutGeneration++;pendingReceipt=null;busy=false;checking=false;key=crypto.randomUUID();clearHistory();tracking.open=false;form.reset();cart.clear();render();basket.hidden=true;result.textContent=''})
window.addEventListener('pageshow',load)
