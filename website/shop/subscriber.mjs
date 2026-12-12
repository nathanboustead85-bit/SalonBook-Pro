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
async function load(){
  if(!slug||location.origin!=='http://127.0.0.1:5000')return
  document.querySelector('.mark').textContent='B'
  title.textContent='Business shop'
  status.textContent='Checking practice shop…'
  list.replaceChildren()
  book.hidden=true
  try{
    const response=await fetch('/api/shop-preview?slug='+slug,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)})
    if(!response.ok)throw Error()
    const data=await response.json()
    if(data.synthetic!==true||data.slug!==slug||data.acceptingOrders!==false||!Array.isArray(data.products))throw Error()
    const cards=data.products.map(item=>{
      const card=document.createElement('article')
      const price=(item.price/100).toLocaleString('en-GB',{style:'currency',currency:'GBP'})
      card.append(element('h2',item.name),element('p',item.description),element('strong',price),
        element('small',item.inStock?'In stock':'Sold out'))
      return card
    })
    document.querySelector('.mark').textContent=Array.from(data.name.trim())[0]?.toUpperCase()||'B'
    title.textContent=data.name
    book.href='/book/'+slug
    book.hidden=false
    status.textContent='Isolated catalogue preview · Orders and payments disabled'
    list.replaceChildren(...cards)
    if(!cards.length)list.append(element('p','No products listed yet.'))
  }catch{status.textContent='This shop is unavailable.'}
}
window.addEventListener('pageshow',load)
