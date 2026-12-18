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
    let holdPage,releasePage,malformedHistory=false,interruptFirst=false,denyHistory=false,signIns=0
    const cursors=[]
    const calls=[]
    let reply,account,failCatalogue=false,expireOrder=false
    let revisedProducts=null,expireCatalogue=false,delivery=true
    let clockTime=Date.UTC(2026,11,17,12)
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url())
      if(url.origin==='http://127.0.0.1:9099'&&url.pathname.endsWith('accounts:signInWithPassword')){
        signIns++
        const alternate=route.request().postDataJSON().email==='second@example.test'
        return route.fulfill({json:{idToken:alternate?'synthetic-second':'synthetic',
          localId:alternate?'second-user':account,expiresIn:expireOrder||expireCatalogue?'1':'3600'}})
      }
      if(url.origin!==origin)return route.abort()
      if(url.pathname==='/api/business-shop'){
        const request=route.request().postDataJSON()
        if(request.action==='history'){
          if(route.request().headers().authorization==='Bearer synthetic-second'){
            return route.fulfill({json:{slug,synthetic:true,name:'Willow Studio',acceptingOrders:false,
              history:[],nextCursor:null}})
          }
          if(interruptFirst){
            interruptFirst=false
            assert.equal(request.cursor,null)
            return route.abort('timedout')
          }
          if(malformedHistory)return route.fulfill({contentType:'application/json',body:'{"history":['})
          if(denyHistory)return route.fulfill({status:403,json:{}})
          cursors.push(request.cursor)
          if(holdPage&&request.cursor){
            const received=holdPage
            holdPage=null
            await new Promise(resolve=>{releasePage=resolve;received()})
          }
          if(cursors.length===2)return route.fulfill({status:503,json:{}})
          const history=Array.from({length:request.cursor?1:25},(_,i)=>({
            id:(request.cursor?26:i+1).toString(16).padStart(64,'0'),total:1250,
            createdAt:1797321600000-(request.cursor?25:i)*1000,status:i?'fulfilled':'pending',
            lines:[{name:'Silk shampoo',quantity:1,price:1250}]
          }))
          return route.fulfill({json:{slug,synthetic:true,name:'Willow Studio',acceptingOrders:false,
            history,nextCursor:request.cursor?null:history.at(-1).id}})
        }
        calls.push(request)
        if(expireOrder)await page.clock.setFixedTime(clockTime+=1000)
        const id=require('node:crypto').createHash('sha256').update(JSON.stringify(['practice-user',request.key])).digest('hex')
        if(reply==='conflict'&&request.action==='checkout')return route.fulfill({status:409,json:{}})
        if(reply==='absent'||reply==='unverified'||reply==='conflict')return route.fulfill({json:{slug,synthetic:true,acceptingOrders:false,found:false,
          ...(reply!=='unverified'?{lookupId:id}:{})}})
        return reply===null?route.abort():route.fulfill({json:{slug,synthetic:true,acceptingOrders:false,
          id,status:'pending',method:'collection',total:1250,...reply}})
      }
      if(url.pathname==='/api/shop-preview'&&expireCatalogue)await page.clock.setFixedTime(clockTime+=1000)
      if(url.pathname==='/api/shop-preview'&&failCatalogue){
        failCatalogue=false
        return route.fulfill({status:503,json:{}})
      }
      if(url.pathname==='/api/shop-preview'&&url.searchParams.get('slug')===slug)
        return route.fulfill({json:{synthetic:true,slug,acceptingOrders:false,name:'Willow Studio',
          welcome:'Explore our hair care collection',headerStyle:'lagoon',delivery,products:revisedProducts??products}})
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
      await page.uncheck('#shortlisted')
      await page.getByLabel('Save Silk conditioner for comparison').check()
      await page.getByLabel('Save Hair oil for comparison').check()
      await page.locator('#compareSaved summary').click()
      const notes=page.locator('#comparisonList small')
      assert.deepEqual(await notes.allTextContents(),['Lowest in stock','£0.01 more','Sold out'])
      await page.fill('#budget','12.50')
      assert.equal(await cards.count(),2)
      assert.equal(await notes.count(),3)
      await page.evaluate(()=>document.activeElement.blur())
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      if(process.env.SHOP_SCREENSHOTS)await page.screenshot({path:'screenshots/compare-'+width+'.png',fullPage:true})
      await page.getByRole('button',{name:'View saved product Silk conditioner'}).click()
      assert.equal(await page.locator('#detailName').textContent(),'Silk conditioner')
      const minus=page.locator('#detailRemove')
      const plus=page.locator('#detailAdd')
      assert.ok(await minus.isHidden())
      await plus.click()
      await plus.click()
      assert.equal(await page.textContent('#detailQuantity'),'2 in basket · £25.02')
      assert.equal(await page.textContent('#total'),'Total £37.52')
      await minus.press('Enter')
      assert.equal(await page.textContent('#detailQuantity'),'1 in basket · £12.51')
      assert.equal(await page.textContent('#basketLink'),'Basket (2)')
      assert.ok(await page.locator('#productDetails').evaluate(el=>el.scrollWidth<=el.clientWidth))
      if(process.env.SHOP_SCREENSHOTS)await page.screenshot({path:'screenshots/quantity-'+width+'.png'})
      await minus.press('Enter')
      assert.ok(await minus.isHidden())
      assert.equal(await page.evaluate(()=>document.activeElement.id),'detailAdd')
      assert.equal(await page.textContent('#total'),'Total £12.50')
      await page.keyboard.press('Escape')
      assert.equal(await page.inputValue('#budget'),'12.50')
      assert.equal(await notes.count(),3)
      await page.getByRole('button',{name:'View saved product Hair oil'}).click()
      assert.ok(await plus.isDisabled())
      assert.ok(await minus.isHidden())
      await page.keyboard.press('Escape')
      const undo=page.getByRole('button',{name:'Undo removal'})
      await page.check('#shortlisted')
      await page.getByRole('button',{name:'Remove from saved: Silk conditioner'}).press('Enter')
      assert.equal(await page.evaluate(()=>document.activeElement.id),'undoSaveRemoval')
      assert.deepEqual(await notes.allTextContents(),['Only item in stock','Sold out'])
      assert.equal(await page.inputValue('#budget'),'12.50')
      assert.equal(await cards.count(),2)
      assert.equal(await page.textContent('#savedCount'),'Saved only (2)')
      if(process.env.SHOP_SCREENSHOTS)await page.screenshot({path:'screenshots/undo-'+width+'.png',fullPage:true})
      await undo.press('Enter')
      assert.ok(await page.locator('#compareSaved summary').evaluate(el=>el===document.activeElement))
      assert.deepEqual(await notes.allTextContents(),['Lowest in stock','£0.01 more','Sold out'])
      await page.getByRole('button',{name:'Remove from saved: Silk shampoo'}).click()
      assert.equal(await cards.count(),1)
      await page.getByRole('button',{name:'Remove from saved: Hair oil'}).click()
      assert.equal(await cards.count(),0)
      assert.equal(await page.isVisible('#compareSaved'),false)
      await undo.click()
      assert.equal(await cards.count(),1)
      assert.ok(await page.isVisible('#compareSaved'))
      await page.uncheck('#shortlisted')
      await page.getByLabel('Save Silk shampoo for comparison').check()
      await page.getByRole('button',{name:'Remove from saved: Silk shampoo'}).click()
      assert.ok(await undo.isVisible())
      await page.getByLabel('Save Silk shampoo for comparison').check()
      assert.ok(!await undo.isVisible())
      await page.getByLabel('Save Silk shampoo for comparison').uncheck()
      assert.deepEqual(await notes.allTextContents(),['Only item in stock','Sold out'])
      await page.getByLabel('Save Hair oil for comparison').uncheck()
      assert.equal(await page.isVisible('#compareSaved'),false)
      assert.equal(await notes.count(),0)
      assert.equal(await page.locator('#basketLink').textContent(),'Basket (1)')
      account='practice-user'
      calls.length=0
      await page.fill('#email','shopper@example.test')
      const submit=async response=>{
        reply=response
        await page.fill('#password','practice-only')
        await page.click('#checkout button')
        await page.waitForSelector('#checkout button:enabled',{state:'attached'})
      }
      await submit(null)
      assert.match(await page.textContent('#result'),/Order unconfirmed/)
      account='other-user'
      await submit('absent')
      assert.equal(calls.length,1)
      assert.equal(await page.textContent('#checkout button'),'Check order status')
      account='practice-user'
      for(const invalid of [{id:'f'.repeat(64)},{status:'unknown'},{status:null},{found:false},{total:1251}]){
        await submit(invalid)
        assert.equal(await page.textContent('#checkout button'),'Check order status')
        assert.equal(await page.textContent('#total'),'Total £12.50')
        assert.ok(await page.locator('#email').evaluate(el=>el.readOnly))
        assert.ok(await page.locator('.basketControls button').first().isDisabled())
      }
      if(process.env.SHOP_SCREENSHOTS){
        await page.locator('#basket').scrollIntoViewIfNeeded()
        await page.screenshot({path:'screenshots/recovery-'+width+'.png'})
      }
      failCatalogue=true
      await submit({})
      assert.match(await page.textContent('#result'),/Practice order .*pending/)
      assert.equal(await page.textContent('#total'),'Your basket is empty.')
      const retry=page.getByRole('button',{name:'Retry loading shop'})
      await retry.waitFor()
      assert.match(await page.textContent('.notice'),/practice order is recorded/)
      assert.equal(await cards.count(),0)
      assert.equal(await page.isVisible('#checkout'),false)
      if(process.env.SHOP_SCREENSHOTS){
        await retry.scrollIntoViewIfNeeded()
        await page.screenshot({path:'screenshots/retry-shop-'+width+'.png',fullPage:true})
      }
      await retry.press('Enter')
      await budget.waitFor()
      assert.ok(!await retry.isVisible())
      assert.equal(await page.evaluate(()=>document.activeElement.id),'query')
      assert.match(await page.textContent('#result'),/Practice order .*pending/)
      assert.equal(calls.length,7)
      assert.equal(calls[0].action,'checkout')
      for(const lookup of calls.slice(1))assert.deepEqual(lookup,{...calls[0],action:'checkOrder'})
      await cards.first().getByText('Add to basket').click()
      await page.fill('#email','shopper@example.test')
      await submit(null)
      await submit('unverified')
      assert.match(await page.textContent('#result'),/Order unconfirmed/)
      assert.equal(await page.textContent('#checkout button'),'Check order status')
      assert.equal(calls.at(-1).action,'checkOrder')
      await submit('absent')
      assert.match(await page.textContent('#result'),/No matching order found/)
      assert.equal(await page.textContent('#checkout button'),'Place practice order')
      assert.ok(await page.locator('.basketControls button').first().isEnabled())
      assert.equal(calls.at(-1).key,calls.at(-2).key)
      // Expired replies cannot confirm an order or authorise another checkout.
      await page.clock.setFixedTime(clockTime)
      expireOrder=true
      const beforeExpiry=calls.length
      for(const late of [{},'absent',{}]){
        await submit(late)
        assert.match(await page.textContent('#result'),/Order unconfirmed/)
        assert.equal(await page.textContent('#checkout button'),'Check order status')
        assert.equal(await page.textContent('#total'),'Total £12.50')
        assert.ok(await page.locator('.basketControls button').first().isDisabled())
      }
      if(process.env.SHOP_SCREENSHOTS)await page.locator('#basket').screenshot({path:'screenshots/expired-order-'+width+'.png'})
      expireOrder=false
      await submit({})
      assert.match(await page.textContent('#result'),/Practice order .*pending/)
      const recovered=calls.slice(beforeExpiry)
      assert.deepEqual(recovered.map(r=>r.action),['checkout','checkOrder','checkOrder','checkOrder'])
      for(const check of recovered.slice(1))assert.deepEqual(check,{...recovered[0],action:'checkOrder'})
      // A price change and an unavailable item arrive in the same catalogue refresh.
      await cards.nth(0).getByText('Add to basket').click()
      await cards.nth(1).getByText('Add to basket').click()
      await page.fill('#email','shopper@example.test')
      revisedProducts=[{...products[0],price:1400},{...products[1],inStock:false},products[2]]
      if(width===820)revisedProducts.splice(1,1)
      const beforeConflict=calls.length
      reply='conflict'
      await page.fill('#password','practice-only')
      await page.click('#checkout button')
      await page.getByText(/Remove unavailable products/).waitFor()
      const unavailable=page.locator('.basketLine').filter({hasText:'Silk conditioner'})
      assert.ok(await page.locator('#checkout button').isDisabled())
      assert.ok(await unavailable.getByRole('button',{name:'Add one Silk conditioner'}).isDisabled())
      assert.match(await unavailable.textContent(),/Unavailable/)
      assert.equal(await page.textContent('#total'),'Available items £14.00')
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await page.fill('#password','practice-only')
      await page.locator('#checkout').evaluate(form=>form.requestSubmit())
      assert.equal(await page.inputValue('#password'),'practice-only')
      await page.fill('#password','')
      assert.equal(calls.length,beforeConflict+2)
      assert.equal(calls.at(-2).action,'checkout')
      assert.deepEqual(calls.at(-1),{...calls.at(-2),action:'checkOrder'})
      if(process.env.SHOP_SCREENSHOTS)await page.locator('#basket').screenshot({path:'screenshots/stock-review-'+width+'.png'})
      await unavailable.getByRole('button',{name:'Remove all Silk conditioner'}).click()
      assert.equal(await page.textContent('#total'),'Total £14.00')
      assert.ok(await page.locator('#checkout button').isEnabled())
      assert.equal(calls.length,beforeConflict+2)
      // A catalogue response can arrive after the checkout session expires.
      // Keep the submitted method until the original receipt has been checked.
      await page.selectOption('#orderMethod','delivery')
      const beforeDelivery=calls.length
      delivery=width!==820
      revisedProducts=[{...products[0],price:1450}]
      expireCatalogue=true
      await submit('conflict')
      assert.match(await page.textContent('#result'),/Order unconfirmed/)
      assert.equal(await page.inputValue('#orderMethod'),'delivery')
      assert.ok(await page.locator('#orderMethod').isDisabled())
      assert.equal(await page.textContent('#total'),'Total £14.00')
      expireCatalogue=false
      // A failed catalogue read after verified absence must not unlock a stale basket.
      failCatalogue=true
      await submit('absent')
      await retry.waitFor()
      assert.equal(await page.textContent('#checkout button'),'Check order status')
      assert.equal(await page.inputValue('#orderMethod'),'delivery')
      assert.equal(await page.textContent('#total'),'Total £14.00')
      const beforeReload=calls.length
      await retry.click()
      await budget.waitFor()
      assert.equal(calls.length,beforeReload)
      assert.equal(await page.inputValue('#orderMethod'),'delivery')
      assert.ok(await page.locator('#orderMethod').isDisabled())
      assert.equal(await page.textContent('#checkout button'),'Check order status')
      await submit('absent')
      const attempts=calls.slice(beforeDelivery)
      assert.deepEqual(attempts.map(r=>r.action),['checkout','checkOrder','checkOrder','checkOrder'])
      assert.equal(attempts[0].method,'delivery')
      for(const check of attempts.slice(1))assert.deepEqual(check,{...attempts[0],action:'checkOrder'})
      assert.equal(await page.textContent('#total'),'Total £14.50')
      assert.equal(await page.inputValue('#orderMethod'),delivery?'delivery':'collection')
      if(!delivery)assert.match(await page.textContent('#result'),/Delivery is no longer available/)
      assert.equal(await page.textContent('#checkout button'),'Place practice order')
      if(process.env.SHOP_SCREENSHOTS)await page.locator('#basket').screenshot({path:'screenshots/delivery-review-'+width+'.png'})
      revisedProducts=null
      delivery=true
      await page.reload()
      await budget.waitFor()
      assert.equal(await page.locator('#savedCount').textContent(),'Saved only (0)')
      cursors.length=0
      interruptFirst=true
      const beforeSignIn=signIns
      await page.locator('#tracking summary').click()
      await page.fill('#lookup input[type=email]','shopper@example.test')
      await page.fill('#lookup input[type=password]','practice')
      await page.click('#lookup button')
      const orders=page.locator('#receipts > section')
      const retryHistory=page.getByRole('button',{name:'Retry order history'})
      await retryHistory.waitFor()
      assert.equal(await orders.count(),0)
      assert.equal(await page.inputValue('#lookup input[type=password]'),'')
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      if(process.env.SHOP_SCREENSHOTS)await page.locator('#tracking').screenshot({path:'screenshots/order-retry-'+width+'.png'})
      // Headers may arrive before the body times out or the connection drops.
      for(const reason of ['TimeoutError','TypeError']){
        await page.evaluate(reason=>{
          const original=window.fetch
          window.fetch=(url,options)=>{
            if(url!=='/api/business-shop'||JSON.parse(options.body).action!=='history')return original(url,options)
            window.fetch=original
            return Promise.resolve(new Response(new ReadableStream({
              start(controller){
                controller.error(reason==='TypeError'?new TypeError('Connection lost'):new DOMException('Timeout',reason))
              }
            })))
          }
        },reason)
        await retryHistory.click()
        await retryHistory.waitFor()
        assert.equal(await orders.count(),0)
        assert.equal(signIns,beforeSignIn+1)
      }
      if(process.env.SHOP_SCREENSHOTS)await page.locator('#tracking').screenshot({path:'screenshots/interrupted-body-'+width+'.png'})
      await retryHistory.click()
      await orders.first().waitFor()
      assert.equal(signIns,beforeSignIn+1)
      assert.equal(await retryHistory.count(),0)
      await page.getByText('Show outstanding orders (1)',{exact:true}).click()
      assert.equal(await orders.count(),25)
      assert.equal(await page.locator('#receipts > section:visible').count(),1)
      const older=page.getByRole('button',{name:'Show older orders'})
      await older.scrollIntoViewIfNeeded()
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      if(process.env.SHOP_SCREENSHOTS)await page.locator('#receipts').screenshot({path:'screenshots/older-'+width+'.png'})
      if(process.env.SHOP_SCREENSHOTS)await page.screenshot({path:'screenshots/history-page-'+width+'.png',fullPage:true})
      await older.click()
      await page.getByText('Retry older orders',{exact:true}).click()
      await orders.nth(25).waitFor()
      assert.equal(await orders.count(),26)
      assert.deepEqual(cursors,[null,'19'.padStart(64,'0'),'19'.padStart(64,'0')])
      assert.equal(await page.locator('#receipts > section:visible').count(),2)
      assert.equal(await older.count(),0)
      await page.getByText('Show all orders',{exact:true}).click()
      assert.equal(await page.locator('#receipts > section:visible').count(),26)
      await page.locator('#tracking summary').click()
      await orders.first().waitFor({state:'detached'})
      // Reopen before the old page is delivered. Visibility alone must not restore access.
      await page.locator('#tracking summary').click()
      await page.fill('#lookup input[type=email]','shopper@example.test')
      await page.fill('#lookup input[type=password]','practice')
      await page.click('#lookup button')
      const waiting=new Promise((resolve,reject)=>{
        const deadline=setTimeout(()=>reject(Error('Older receipt request was not sent')),10000)
        holdPage=()=>{clearTimeout(deadline);resolve()}
      })
      await older.click()
      await waiting
      await page.locator('#tracking summary').click()
      await orders.first().waitFor({state:'detached'})
      await page.locator('#tracking summary').click()
      const delivered=page.waitForResponse(response=>response.url()===origin+'/api/business-shop'&&
        response.request().postDataJSON().action==='history')
      releasePage()
      await (await delivered).finished()
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      assert.equal(await page.textContent('#receipts'),'')
      assert.equal(await page.inputValue('#lookup input[type=email]'),'')
      interruptFirst=true
      await page.fill('#lookup input[type=email]','shopper@example.test')
      await page.fill('#lookup input[type=password]','practice')
      await page.click('#lookup button')
      await retryHistory.waitFor()
      denyHistory=true
      await retryHistory.click()
      await page.getByText('Order access ended.',{exact:false}).waitFor()
      assert.equal(await retryHistory.count(),0)
      assert.equal(await orders.count(),0)
      denyHistory=false
      malformedHistory=true
      await page.fill('#lookup input[type=email]','shopper@example.test')
      await page.fill('#lookup input[type=password]','practice')
      await page.click('#lookup button')
      await page.getByText('Unable to load orders. Check your test sign-in.',{exact:true}).waitFor()
      assert.equal(await retryHistory.count(),0)
      assert.equal(await orders.count(),0)
      malformedHistory=false
      console.log(width,'passed')
    }
    // Hold an authenticated first-page retry past the session boundary.
    // A delayed success must not render old orders, and an old denial must
    // not clear the next shopper's session.
    const signIn=async email=>{
      await page.fill('#lookup input[type=email]',email)
      await page.fill('#lookup input[type=password]','practice')
      await page.click('#lookup button')
    }
    const retryFirst=page.getByRole('button',{name:'Retry order history'})
    const start=Date.UTC(2026,11,18,12)
    await page.clock.setFixedTime(start)
    for(const scenario of ['expiry','switch','old-denial']){
      interruptFirst=true
      await signIn('shopper@example.test')
      await retryFirst.waitFor()
      if(scenario==='expiry')await page.clock.setFixedTime(start+119000)
      let intercept
      const held=new Promise((resolve,reject)=>{
        const deadline=setTimeout(()=>reject(Error('First-page retry was not sent')),5000)
        intercept=route=>{clearTimeout(deadline);resolve(route)}
      })
      await page.route(origin+'/api/business-shop',intercept,{times:1})
      await retryFirst.click()
      const route=await held
      assert.equal(route.request().postDataJSON().action,'history')
      assert.equal(route.request().headers().authorization,'Bearer synthetic')
      if(scenario==='expiry'){
        // Advance wall time without firing timers, as on a suspended tab.
        await page.clock.setFixedTime(start+120000)
      }else{
        await signIn('second@example.test')
        await page.getByText('No orders at this shop yet.',{exact:true}).waitFor()
      }
      const done=page.waitForResponse(r=>r.request()===route.request())
      if(scenario==='old-denial')await route.fulfill({status:403,json:{}})
      else await route.fallback()
      const late=await done
      await late.finished()
      if(scenario!=='old-denial')assert.equal((await late.json()).history.length,25)
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      assert.equal(await page.locator('#receipts > section').count(),0)
      assert.equal(await retryFirst.count(),0)
      if(scenario==='expiry')assert.equal(await page.textContent('#receipts'),'')
      else assert.ok(await page.getByText('No orders at this shop yet.',{exact:true}).isVisible())
    }
    console.log('Shop history retry expiry and shopper changes passed')
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
