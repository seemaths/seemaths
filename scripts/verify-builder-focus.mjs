import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser=await chromium.launch({executablePath:process.env.PROOF_CHROMIUM});
const origin=process.env.PROOF_ORIGIN || 'http://127.0.0.1:8793';
const gray=locator=>locator.evaluate(node=>{
  for(let element=node;element;element=element.parentElement){
    if(getComputedStyle(element).filter.includes('grayscale(1)'))return true;
  }
  return false;
});
const symbolAppearance=tile=>tile.locator('.topic-symbol').evaluate(symbol=>{
  const filters=[];
  for(let node=symbol;node;node=node.parentElement){
    const {filter,opacity}=getComputedStyle(node);
    if(filter!=='none' || opacity!=='1')filters.push({filter,opacity});
  }
  return {color:getComputedStyle(symbol).backgroundColor,filters};
});
try {
  for(const viewport of [{width:1280,height:650},{width:390,height:640}]){
    const context=await browser.newContext({viewport,reducedMotion:'reduce'});
    const page=await context.newPage();
    await page.goto(origin);
    const form=page.locator('#activity-form'), close=page.getByRole('button',{name:'Reset exercise builder'});
    const topic=page.locator('[data-topic=algebra]'), mode=page.locator('[data-mode=practice]');
    const brand=page.locator('.brand'), actions=page.locator('#finish-step');
    const geometry=page.locator('[data-topic=geometry]'), other=page.locator('[data-topic=number]');
    const step=idx=>page.locator(`[data-builder-step="${idx}"]`);
    const completed=async idx=>{
      const green=await step(idx).evaluate(node=>getComputedStyle(node).getPropertyValue('--stepper-green').trim());
      assert.match(green,/^#[0-9a-f]{6}$/i);
      const rgb='rgb('+green.slice(1).match(/../g).map(v=>parseInt(v,16)).join(', ')+')';
      assert.equal(await gray(step(idx)),false);
      assert.equal(await step(idx).evaluate(node=>getComputedStyle(node).color),rgb);
      assert.equal(await step(idx).locator('.stepper-icon').evaluate(node=>getComputedStyle(node).backgroundColor),rgb);
      if(idx<3)assert.equal(await step(idx+1).evaluate(node=>getComputedStyle(node,'::before').backgroundColor),rgb);
    };
    const originalTopic=await symbolAppearance(topic),originalGeometry=await symbolAppearance(geometry);
    const verifySelection=async()=>{
      assert.deepEqual(await symbolAppearance(topic),originalTopic);
      assert.deepEqual(await symbolAppearance(geometry),originalGeometry);
      assert.equal(await gray(other),true);
    };
    await page.evaluate(async()=>{
      sessionStorage.setItem('focus-proof-preference','saved');
      const open=indexedDB.open('seemaths-attempts',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('attempts',{keyPath:'id'});
      await new Promise((resolve,reject)=>{
        open.onerror=()=>reject(open.error);
        open.onsuccess=()=>{
          const db=open.result,tx=db.transaction('attempts','readwrite');
          tx.objectStore('attempts').put({id:'focus-proof-saved-attempt'});
          tx.oncomplete=()=>{db.close();resolve();};
        };
      });
    });
    assert.equal(await gray(brand),false);
    await topic.click();
    assert.equal(await gray(brand),true);
    assert.deepEqual(await symbolAppearance(topic),originalTopic);
    assert.equal(await gray(geometry),true);
    assert.equal(await gray(mode),false);
    await completed(0);
    await close.click();
    assert.equal(await gray(brand),false);
    await topic.click();
    await geometry.click();
    await verifySelection();
    const typeButtons=page.locator('[data-mode]');
    const widths=()=>typeButtons.evaluateAll(buttons=>buttons.map(b=>b.getBoundingClientRect().width));
    const initialWidths=await widths();
    assert.ok(Math.max(...initialWidths)-Math.min(...initialWidths)<1);
    for(const type of ['exam','workbook','solutions','practice']){
      const chosen=page.locator(`[data-mode="${type}"]`);
      await chosen.click();
      assert.deepEqual(await widths(),initialWidths);
      assert.equal(await gray(chosen),false);
      assert.equal(await chosen.getAttribute('aria-pressed'),'true');
      const alternatives=page.locator('[data-mode][aria-pressed=false]');
      assert.equal(await alternatives.count(),3);
      for(const inactive of await alternatives.all()){
        assert.equal(await gray(inactive),true);
        assert.equal(await inactive.isDisabled(),true);
      }
      if(type==='exam'){
        await page.locator('[data-minutes="15"]').click();
        assert.equal(await gray(page.locator('[data-minutes="15"]')),false);
      }
      if(type!=='practice'){
        await close.click();await topic.click();await geometry.click();
        assert.equal(await page.locator('[data-mode]:enabled').count(),4);
      }
    }
    console.log('Exercise type widths before and after all four selections',initialWidths);
    await completed(0);await completed(1);
    await verifySelection();
    await actions.scrollIntoViewIfNeeded();
    if(viewport.width===390)assert.ok(await actions.evaluate(node=>node.getBoundingClientRect().bottom+scrollY>innerHeight));
    for(const button of await actions.locator('button').all()){
      assert.equal(await gray(button),false);
      assert.equal(await button.isEnabled(),true);
    }
    assert.equal(await gray(page.locator('#player-setting')),false);
    assert.equal(await gray(page.locator('#order-setting')),false);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const count=page.getByRole('slider',{name:'Number of questions'});
    assert.equal(await count.getAttribute('min'),'0');
    assert.equal(await count.getAttribute('max'),'20');
    assert.equal(await count.inputValue(),'10');
    const [left,right]=await actions.locator('button').evaluateAll(buttons=>buttons.map(button=>button.getBoundingClientRect().toJSON()));
    assert.ok(Math.abs(left.width-right.width)<1);
    assert.ok(Math.abs(left.x+right.right-viewport.width)<2);
    await count.fill('0');
    for(const button of await actions.locator('button').all())assert.equal(await button.isDisabled(),true);
    await count.fill('1');
    for(const button of await actions.locator('button').all())assert.equal(await button.isEnabled(),true);
    assert.equal(await page.locator('#count-value').textContent(),'1');
    await count.fill('20');
    assert.equal(await page.locator('#count-value').textContent(),'20');
    const title=page.getByRole('textbox',{name:'Exercise title'});
    assert.match(await title.inputValue(),/^Algebra, Geometry questions on /);
    await title.fill('Questions for practice');
    const settings=await page.locator('.settings-grid > :visible').evaluateAll(nodes=>
      nodes.map(node=>{const {left,right,top,bottom}=node.getBoundingClientRect();return {left,right,top,bottom};}));
    for(let i=1;i<settings.length;i++){
      if(viewport.width===390)assert.ok(settings[i].top>=settings[i-1].bottom);
      else{
        assert.ok(settings[i].left>=settings[i-1].right);
        assert.ok(Math.abs(settings[i].bottom-settings[i-1].bottom)<2);
      }
    }
    const focusStyle=await title.evaluate(input=>{
      const css=getComputedStyle(input);
      return [css.borderTopWidth,css.borderTopColor,css.outlineStyle,css.boxShadow,css.backgroundColor];
    });
    assert.deepEqual(focusStyle,['2px','rgb(7, 126, 120)','none','none','rgb(231, 245, 235)']);
    await page.locator('[name=player][value=arcade]').check();
    await page.locator('[name=questionOrder][value=any]').check();
    assert.equal(await gray(actions),false);
    await verifySelection();
    if(viewport.width===1280){
      const created=page.waitForResponse(r=>r.request().method()==='POST' && r.url().endsWith('/api/assignments'));
      await page.locator('#copy-link').click();
      const response=await created;assert.equal(response.status(),201);
      const exercise=await response.json();
      assert.equal(exercise.recipe.questionOrder,'any');
      assert.equal(exercise.title,'Questions for practice');
      await page.locator('.exercise-share.is-ready').waitFor();
      await verifySelection();
      for(let i=0;i<4;i++)await completed(i);
      for(const field of ['player','questionOrder']){
        assert.equal(await gray(page.locator(`[name="${field}"]:checked + span`)),false);
        assert.equal(await gray(page.locator(`[name="${field}"]:not(:checked) + span`)),true);
        assert.equal(await page.locator(`[name="${field}"]:checked`).evaluate(node=>getComputedStyle(node).opacity),'0');
      }
      assert.equal(await gray(mode),false);
      assert.equal(await gray(page.locator('#count-range')),false);
      assert.equal(await gray(page.locator('#exercise-share-url')),false);
      await close.click();
      assert.equal(await page.evaluate(id=>JSON.parse(localStorage.getItem('seemaths.assignments.managed.v1')).some(a=>a.id===id),exercise.id),true);
      console.log('Created and retained exercise',exercise.reference);
    }else await close.click();
    assert.equal(await form.getAttribute('data-step'),'topic');
    assert.equal(await page.locator('.builder-stepper .is-complete').count(),0);
    assert.equal(await page.locator('[aria-current=step]').innerText(),'1\nChoose a topic');
    assert.equal(await page.locator('[aria-pressed=true][data-topic],[aria-pressed=true][data-mode]').count(),0);
    assert.equal(await page.locator('#mode-step,#settings-step,#finish-step').evaluateAll(nodes=>nodes.every(n=>n.hidden)),true);
    assert.equal(await gray(brand),false);
    assert.equal(await gray(topic),false);
    assert.equal(await gray(other),false);
    assert.deepEqual(await symbolAppearance(geometry),originalGeometry);
    assert.equal(await page.locator('[name=player]:checked').inputValue(),'standard');
    assert.equal(await page.locator('[name=questionOrder]:checked').inputValue(),'sequential');
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('focus-proof-preference')),'saved');
    assert.ok(await page.evaluate(()=>new Promise(resolve=>{
      const open=indexedDB.open('seemaths-attempts',1);
      open.onsuccess=()=>{
        const db=open.result,request=db.transaction('attempts').objectStore('attempts').get('focus-proof-saved-attempt');
        request.onsuccess=()=>{db.close();resolve(Boolean(request.result));};
      };
    })));
    await page.locator('[data-topic=geometry]').click();await page.locator('[data-mode=exam]').click();
    assert.equal(await page.locator('#duration-setting').isVisible(),true);
    assert.equal(await gray(brand),true);
    await close.click();
    await topic.click();await mode.click();
    if(viewport.width<=800){
      await page.waitForFunction(()=>{
        const root=document.scrollingElement;
        return Math.abs(root.scrollHeight-root.clientHeight-root.scrollTop)<=1;
      });
    }
    await page.locator('#count-range').fill('2');
    await page.locator('#open-activity').click();
    await page.locator('.paper-question:not([hidden]) .paper-prompt').first().waitFor();
    console.log('Verified focus, reset, second selection and playable Self Study',viewport);
    await context.close();
  }
}finally{await browser.close();}
