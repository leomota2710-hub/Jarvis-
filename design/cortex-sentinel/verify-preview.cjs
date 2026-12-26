/* Run separately: node design/cortex-sentinel/verify-preview.cjs.
   Requires Playwright and a Chromium executable or installed Playwright Chromium.
   No project dependencies are installed or changed by this check. */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
(async () => {
  const browser = await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}),args:process.env.CHROMIUM_NO_SANDBOX==='1'?['--no-sandbox']:[]});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1000}});
    const errors=[], external=[];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r=>{if(!r.url().startsWith('file:')) external.push(r.url())});
    await page.goto(pathToFileURL(path.join(__dirname,'preview.html')).href);
    assert.equal(await page.locator('#sentinel').isVisible(),true);
    assert.equal(await page.locator('#priority-count').textContent(),'3 exemplos');
    assert.match(await page.locator('header').textContent(),/DADOS FICTÍCIOS/);
    await page.getByRole('button',{name:'Por que está aqui?'}).first().click();
    assert.match(await page.locator('.details').textContent(),/Regra demonstrativa/);
    await page.getByRole('button',{name:'Dispensar'}).first().click();
    assert.equal(await page.locator('#priority-count').textContent(),'2 exemplos');
    await page.locator('#focus-switch').click();
    assert.equal(await page.locator('#quiet-banner').isVisible(),true);
    assert.equal(await page.locator('#focus-state').textContent(),'Silenciado');
    await page.locator('#nav-cortex').click();
    assert.equal(await page.locator('#graph .atlas-point').count(),26);
    await page.getByRole('button',{name:'Teste de acesso',exact:true}).click();
    assert.match(await page.locator('#note-detail h3').textContent(),/Teste de acesso/);
    await page.locator('#atlas-filters [data-topic="Testes"]').click();
    assert.equal(await page.locator('#graph .atlas-point').count(),5);
    assert.equal(await page.locator('#note-detail h3').textContent(),'Teste de acesso');
    await page.locator('#note-detail [data-related="DEMO-02"]').click();
    assert.equal(await page.locator('#note-detail h3').textContent(),'Política de isolamento');
    assert.equal(await page.locator('#graph .atlas-point').count(),26);
    await page.locator('#tab-knowledge').click();
    await page.locator('#query').fill('Teste de acesso');
    assert.equal(await page.locator('#notes-list .note-row').count(),1);
    await page.locator('#query').clear();
    await page.locator('#category').selectOption('Arquitetura');
    assert.equal(await page.locator('#notes-list .note-row').count(),6);
    await page.locator('#tab-knowledge').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#view-agents').isVisible(),true);
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#view-review').isVisible(),true);
    assert.equal(await page.locator('#review-summary').textContent(),'3 sugestões pendentes');
    await page.locator('#approve-all').click();
    assert.equal(await page.locator('#review-summary').textContent(),'1 sugestão pendente');
    assert.equal(await page.locator('#approve-all').isDisabled(),true);
    assert.equal(await page.getByRole('button',{name:'Revisar individualmente'}).count(),1);
    page.once('dialog',d=>d.dismiss());
    await page.getByRole('button',{name:'Revisar individualmente'}).click();
    assert.equal(await page.locator('#review-summary').textContent(),'1 sugestão pendente');
    page.once('dialog',d=>d.accept());
    await page.getByRole('button',{name:'Revisar individualmente'}).click();
    assert.equal(await page.locator('#review-summary').textContent(),'0 sugestões pendentes');
    await page.locator('#nav-sentinel').click();
    await page.locator('#reset').click();
    assert.equal(await page.locator('#priority-count').textContent(),'3 exemplos');
    assert.equal(await page.locator('#quiet-banner').isVisible(),false);
    assert.equal(await page.locator('#review-summary').textContent(),'3 sugestões pendentes');
    assert.equal(await page.evaluate(()=>localStorage.length),0);
    if(process.env.PREVIEW_SCREENSHOTS){
      await page.locator('#live').waitFor({state:'hidden',timeout:6000});
      await page.screenshot({path:path.join(process.env.PREVIEW_SCREENSHOTS,'JARVIS-Sentinel.png'),fullPage:true});
      await page.locator('#nav-cortex').click();await page.locator('#tab-map').click();
      await page.screenshot({path:path.join(process.env.PREVIEW_SCREENSHOTS,'JARVIS-Cortex.png'),fullPage:true});
      await page.locator('#tab-review').click();
      await page.screenshot({path:path.join(process.env.PREVIEW_SCREENSHOTS,'JARVIS-Cortex-Review.png'),fullPage:true});
    }
    await page.setViewportSize({width:390,height:844});
    for(const [nav,tab] of [['#nav-sentinel',null],['#nav-cortex','#tab-map'],['#nav-cortex','#tab-review'],['#nav-cortex','#tab-knowledge'],['#nav-cortex','#tab-agents']]){
      await page.locator(nav).click();if(tab)await page.locator(tab).click();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`horizontal overflow: ${nav} ${tab}`);
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log('PASS: navigation, details, dismissal, Lock In, map, filters, keyboard tabs, bulk review exclusion, individual cancel and confirm, reset, no storage/network, mobile overflow, no runtime errors.');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
