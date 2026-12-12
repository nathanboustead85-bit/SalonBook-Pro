// Synthetic subscription fixtures only. A public URL is never an owner credential.
const shops = new Map([
  ['kody-blends', {
    id:'demo-kody-blends', name:'Kody Blends', initials:'KB', category:'Barbershop',
    description:'Precision styling and everyday care for hair and beard.',
    subscribed:true, enabled:true, delivery:350,
    products:[
      ['Matte styling clay','A textured finish with a flexible hold. 75 ml',1600,1250,6,'tin'],
      ['Cedar beard oil','Lightweight conditioning with a warm cedar scent. 30 ml',1450,0,4,'dropper'],
      ['Daily wash','A gentle cleansing shampoo for everyday use. 250 ml',1800,0,8,'pump'],
      ['Finishing cream','Smooth flyaways with a touch of shine. 100 ml',1300,0,0,'tube']
    ]
  }],
  ['demo-boustio', {
    id:'demo-boustio',name:'Boustio Demo Salon',initials:'BS',category:'Hair & Beauty',
    description:'Salon favourites for soft, glossy hair between visits.',
    subscribed:true, enabled:true, delivery:295,
    products:[
      ['Hydrating shampoo','Moisture and shine for dry hair. 250 ml',1850,0,3,'pump'],
      ['Silk repair mask','A nourishing weekly treatment. 150 ml',2400,2000,5,'tin'],
      ['Glow serum','A lightweight finish for damp or dry hair. 30 ml',1550,0,9,'dropper']
    ]
  }]
])

export const money=pence=>(pence/100).toLocaleString('en-GB',{style:'currency',currency:'GBP'})
export const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function business(slug){
  const item=shops.get(slug)
  return item?.subscribed && item.enabled ? item : null
}
export const pathFor=slug=>business(slug)?'/shop/'+slug+'/':null
export const subtotal=lines=>lines.reduce((sum,line)=>sum+line.units*line.price,0)

function check(ok){
  if(!ok)throw new Error('Invalid shop record')
}
const integer=(value,max=99999999)=>Number.isInteger(value)&&value>=0&&value<=max
const validName=name=>typeof name==='string' && name.trim().length>0 && name.length<=70
function validate(state,shop){
  check(state.business===shop.id && integer(state.revision))
  check(Array.isArray(state.products)&&state.products.length<=200)
  check(Array.isArray(state.orders)&&state.orders.length<=500)
  const ids=new Set()
  for(const p of state.products){
    check(integer(p.id)&&!ids.has(p.id)&&validName(p.name))
    ids.add(p.id)
    check(typeof p.description==='string'&&p.description.length<=250&&typeof p.visible==='boolean')
    check(integer(p.stock,9999)&&integer(p.price)&&p.price>0&&integer(p.offer)&&p.offer<p.price)
    check(['tin','dropper','tube','pump'].includes(p.shape))
  }
  function lines(items){
    check(Array.isArray(items)&&items.length<=ids.size)
    const seen=new Set()
    for(const line of items){
      check(ids.has(line.id)&&!seen.has(line.id)&&integer(line.units,9999)&&line.units>0)
      seen.add(line.id)
      check(validName(line.name)&&integer(line.price)&&line.price>0)
    }
  }
  lines(state.basket)
  state.orders.forEach((order,i)=>{
    check(order.business===shop.id&&order.number===i+1&&['Placed','Ready','Completed','Cancelled'].includes(order.status))
    check(['Collection','Delivery'].includes(order.method)&&order.fee===(order.method==='Delivery'?shop.delivery:0))
    lines(order.lines)
    check(order.lines.length>0)
  })
}

export function openShop(slug){
  const shop=business(slug)
  check(shop)
  const key='boustio.practice.shop.v1.'+shop.id
  function read(){
    const raw=sessionStorage.getItem(key)
    const state=raw===null?{
      business:shop.id, revision:0,basket:[],orders:[],
      products:shop.products.map(([name,description,price,offer,stock,shape],id)=>
        ({id,name,description,price,offer,stock,shape,visible:true}))
    }:JSON.parse(raw)
    validate(state,shop)
    return state
  }
  function change(previous,edit){
    const state=read()
    check(previous.business===shop.id && state.revision===previous.revision)
    edit(state)
    state.revision++
    validate(state,shop)
    sessionStorage.setItem(key,JSON.stringify(state))
    return state
  }
  function adjust(previous,id,delta){
    return change(previous,state=>{
      check(delta===1||delta===-1)
      const product=state.products.find(p=>p.id===id)
      const line=state.basket.find(p=>p.id===id)
      const units=(line?.units||0)+delta
      check(units>=0 && product.visible && units<=product.stock)
      if(!units)state.basket=state.basket.filter(p=>p.id!==id)
      else if(line)line.units=units
      else state.basket.push({id,units,name:product.name,price:product.offer||product.price})
    })
  }
  function checkout(previous,method){
    return change(previous,state=>{
      check(state.basket.length && ['Collection','Delivery'].includes(method))
      for(const line of state.basket){
        const product=state.products.find(p=>p.id===line.id)
        check(product.visible&&product.stock>=line.units&&line.price===(product.offer||product.price)&&line.name===product.name)
        product.stock-=line.units
      }
      state.orders.push({business:shop.id,number:state.orders.length+1,status:'Placed',
        method,fee:method==='Delivery'?shop.delivery:0,lines:state.basket})
      state.basket=[]
    })
  }
  function progress(previous,number,status){
    return change(previous,state=>{
      const order=state.orders.find(o=>o.number===number)
      check(order && (order.status==='Placed'&&['Ready','Cancelled'].includes(status) ||
        order.status==='Ready'&&['Completed','Cancelled'].includes(status)))
      if(status==='Cancelled'){
        for(const line of order.lines)state.products.find(p=>p.id===line.id).stock+=line.units
      }
      order.status=status
    })
  }
  function save(previous,id,values){
    return change(previous,state=>{
      check(!state.products.some(p=>p.id!==id&&p.name.toLowerCase()===values.name.toLowerCase()))
      if(id===null)state.products.push({...values,id:state.products.length})
      else{
        const index=state.products.findIndex(p=>p.id===id)
        check(index>=0)
        state.products[index]={...values,id}
        state.basket=state.basket.filter(line=>line.id!==id)
      }
    })
  }
  return {shop,read,adjust,checkout,progress,save}
}
