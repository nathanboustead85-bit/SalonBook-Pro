'use strict'
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const slug='test-'+'a'.repeat(32)
const origin='http://127.0.0.1:5000'
const products=['Silk shampoo','Silk conditioner','Hair oil'].map((name,i)=>({
  id:String(i),name,price:[1250,1251,900][i],picture:['pump','tube','dropper'][i],
  category:'Hair care',description:'Studio essentials',inStock:i!==2
}))
async function check(){
  const browser=await chromium.launch({executablePath:process.env.SHOP_CHROMIUM})
  try{
    const page=await browser.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(5000)
    await page.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!==origin)return route.abort()
      if(url.pathname==='/api/shop-preview'&&url.searchParams.get('slug')===slug)
        return route.fulfill({json:{synthetic:true,slug,acceptingOrders:false,name:'Willow Studio',
          welcome:'Explore our hair care collection',headerStyle:'lagoon',products}})
      const file=url.pathname==='/shop/'+slug?'subscriber.html':url.pathname.slice(6)
      if(!['subscriber.html','shop.css','subscriber.mjs','thumbnail.mjs'].includes(file))return route.abort()
      return route.fulfill({path:path.join(__dirname,'../website/shop',file)})
    })
    const budget=page.getByLabel('Max price (£)')
    const cards=page.locator('#products article')
    for(const width of [375,820,1440]){
      await page.setViewportSize({width,height:950})
      await page.goto(origin+'/shop/'+slug)
      await budget.waitFor()
      await budget.fill('£12.50')
      assert.deepEqual(await cards.locator('h2').allTextContents(),['Silk shampoo','Hair oil'])
      await page.evaluate(()=>document.activeElement.blur())
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      if(process.env.SHOP_SCREENSHOTS)await page.screenshot({path:'screenshots/shop-budget-'+width+'.png',fullPage:true})
      await page.check('#available')
      assert.equal(await cards.count(),1)
      await page.check('.saveProduct input')
      await cards.getByText('Add to basket').click()
      await budget.fill('12.49')
      assert.equal(await cards.count(),0)
      assert.equal(await page.locator('#basketLink').textContent(),'Basket (1)')
      await budget.fill('12.501')
      assert.equal(await budget.getAttribute('aria-invalid'),'true')
      assert.ok(await page.isVisible('#budgetError'))
      await budget.fill('12,5')
      assert.equal(await cards.count(),1)
      await page.fill('#query','conditioner')
      assert.equal(await cards.count(),0)
      await page.click('#resetBrowse')
      assert.equal(await budget.inputValue(),'')
      assert.equal(await cards.count(),3)
      await page.check('#shortlisted')
      assert.equal(await cards.count(),1)
      assert.equal(await page.locator('#basketLink').textContent(),'Basket (1)')
      console.log(width,'passed')
    }
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
