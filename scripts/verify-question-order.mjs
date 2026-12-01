import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const origin=process.env.PROOF_ORIGIN || 'http://127.0.0.1:8868';
const browser=await chromium.launch({executablePath:process.env.PROOF_CHROMIUM});
try {
  for(const mode of ['arcade','practice','exam']) {
    for(const order of ['sequential','any']) {
      const context=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'});
      const page=await context.newPage();
      page.setDefaultTimeout(20000);
      await page.goto(origin);
      await page.locator('[data-topic="number"]').click();
      await page.locator(`[data-mode="${mode==='arcade'?'practice':mode}"]`).click();
      await page.locator('#count-range').fill('4');
      await page.locator('#level-min').fill('2');
      await page.locator('#level-max').fill('3');
      assert.equal(await page.locator('[name=questionOrder]:checked').inputValue(),'sequential');
      if(mode==='arcade')await page.locator('[name=player][value=arcade]').check();
      if(order==='any')await page.locator('[name=questionOrder][value=any]').check();
      const created=page.waitForResponse(r=>r.url().endsWith('/api/assignments') && r.request().method()==='POST');
      await page.locator('#copy-link').click();
      const response=await created;
      assert.equal(response.status(),201);
      const {recipe}=await response.json();
      assert.equal(recipe.questionOrder,order);
      await page.waitForSelector('.exercise-share.is-ready');
      const url=await page.locator('#exercise-share-url').textContent();
      console.log(mode,order,url);
      await page.goto(url);
      if(mode==='arcade'){
        const cards=page.locator('article.stage:not(.bonus)');
        await cards.first().waitFor();
        assert.equal(await cards.count(),4);
        assert.deepEqual(await cards.first().locator('.level-choice').allTextContents(),['2','3']);
        assert.equal(await cards.last().getByRole('button',{name:/Level 3/}).isEnabled(),order==='any');
        const card=order==='any'?cards.last():cards.first();
        await card.locator('.level-choice').nth(order==='any'?1:0).click();
        await page.locator('.arcade-question .paper-question').waitFor();
        const prompt=await page.locator('.paper-prompt').innerText();
        await page.getByRole('button',{name:'Journey'}).click();
        if(order==='any'){
          await card.locator('.level-choice').first().click();
          await page.locator('.arcade-question .paper-question').waitFor();
          await page.getByRole('button',{name:'Journey'}).click();
        }
        await page.reload();
        await card.getByRole('button',{name:order==='any'?'Level 3':'Level 2',exact:true}).click();
        await page.locator('.arcade-question .paper-question').waitFor();
        assert.equal(await page.locator('.paper-prompt').innerText(),prompt);
      }else if(mode==='practice'){
        const last=page.getByRole('button',{name:'Go to question 4',exact:true});
        await last.waitFor();
        assert.equal(await last.isEnabled(),order==='any');
        if(order==='any'){
          await last.click();
          await page.locator('.paper-question:not([hidden]) .paper-prompt').waitFor();
          assert.equal(await last.getAttribute('aria-current'),'step');
          await page.reload();
          await page.waitForSelector('.paper-dot:nth-child(4)[aria-current="step"]');
        }
      }else{
        const cards=page.locator('article.paper-question');
        await cards.first().waitFor();
        assert.equal(await cards.last().evaluate(card=>card.inert),order==='sequential');
        await cards.first().locator('input[type=radio]').first().check({force:true});
        assert.equal(await cards.nth(1).evaluate(card=>card.inert),false);
      }
      await context.close();
    }
  }
}finally{await browser.close();}
