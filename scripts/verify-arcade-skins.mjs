import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const origin = new URL(process.env.PROOF_ORIGIN || 'http://127.0.0.1:18953');
if (!['localhost','127.0.0.1'].includes(origin.hostname)) throw Error('Use a local assignments fixture.');
const expected = ['street-fighter','shrek','paths-of-wisdom','festivals-of-light','barbie','kpop','jurassic-park','scientists'];
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin.href);
  await page.getByRole('button',{name:'Mixed',exact:true}).click();
  await page.getByRole('button',{name:'Practice',exact:true}).click();
  await page.getByRole('radio',{name:'Arcade',exact:true}).check();
  const radios=page.locator('#arcade-skins input');
  assert.deepEqual(await radios.evaluateAll(inputs=>inputs.map(i=>i.value)),expected);
  await page.locator('#arcade-skins img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
  const title='Arcade skin verification';
  await page.getByLabel('Exercise title').fill(title);
  const frame=page.frameLocator('#preview-player iframe');
  for (const skin of expected) {
    const radio=page.locator('#arcade-skins input[value="'+skin+'"]');
    await radio.check();
    const display=await radio.getAttribute('aria-label');
    assert.equal(await page.locator('#skin-name').innerText(),display);
    if (skin!==expected[0]) {
      // Live changes must reach the existing iframe before Generate is pressed.
      await frame.locator('#game[data-skin="'+skin+'"]').waitFor();
      await frame.getByRole('button',{name:'Choose character',exact:true}).click();
      await frame.getByRole('region',{name:display+' characters'}).waitFor();
      await frame.locator('.character-thumbnail').first().click();
    }
    const response=page.waitForResponse(r=>r.url()===new URL('api/assignments',origin).href && r.request().method()==='POST');
    await page.getByRole('button',{name:'Generate Exercise',exact:true}).click();
    const assignment=await (await response).json();
    assert.equal(assignment.recipe?.arcadeSkin,skin,JSON.stringify(assignment.detail));
    assert.equal(assignment.title,title);
    await page.waitForFunction(id=>document.querySelector('#preview-player iframe')?.src.includes(id),assignment.id);
    const student=await browser.newPage({viewport:{width:1280,height:900}});
    student.on('pageerror',error=>errors.push(error.message));
    await student.goto(new URL('/'+assignment.reference+'?player=arcade',origin).href);
    const picker=student.getByRole('button',{name:'Choose character',exact:true});
    const hero=student.locator('.home-fight-banner');
    async function geometry(){
      return hero.evaluate(node=>{
        const box=node.getBoundingClientRect();
        return [box.width,box.height,document.querySelector('.journey').getBoundingClientRect().top-box.top];
      });
    }
    for (const width of [1280,390]) {
      await student.setViewportSize({width,height:900});
      const before=await geometry();
      await picker.click();
      assert.deepEqual(await geometry(),before,skin+' open at '+width);
      await student.keyboard.press('Escape');
      assert.deepEqual(await geometry(),before,skin+' dismissed at '+width);
      await picker.click();
      const characters=student.locator('.character-thumbnail');
      assert((await characters.count())>=50,skin);
      await characters.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
      const lastCharacter=await characters.last().getAttribute('aria-label');
      await characters.last().click();
      assert.deepEqual(await geometry(),before,skin+' selected at '+width);
      const profile=student.locator('.profile-feature');
      const image=profile.locator('.profile-image');
      if(!['shrek','street-fighter'].includes(skin) || await image.count()) {
        await image.evaluate(node=>node.decode());
        assert((await image.boundingBox()).height>=250);
      }
      assert.equal(await profile.locator('h2').textContent(),lastCharacter);
      assert((await profile.locator('.profile-caption p').innerText()).trim().length>12);
      await profile.getByRole('button',{name:'About '+lastCharacter}).click();
      assert.deepEqual(await geometry(),before,skin+' biography');
      await profile.locator('.profile-portrait').evaluate(node=>node.decode());
      assert((await profile.locator('.profile-reading').innerText()).length>250);
      assert((await profile.locator('.profile-references a').count())>=2);
      await profile.getByRole('button',{name:'Close '+lastCharacter}).click();
      await profile.getByRole('button',{name:'Image Credit',exact:true}).click();
      assert.match(await profile.getByRole('link',{name:'Image source'}).getAttribute('href'),/^https?:/);
      await student.keyboard.press('Escape');
      assert.equal(await profile.locator('.profile-panel').count(),0);
    }
    const art=await student.locator('.stage-fighter').evaluateAll(async imgs=>{
      await Promise.all(imgs.map(i=>i.decode()));
      return imgs.map(i=>i.dataset.animation);
    });
    assert(new Set(art).size>=5,skin);
    await student.locator('.stage-play').first().click();
    await student.locator('.paper-question').first().waitFor();
    await student.locator('.streak-hud img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
    assert.equal(await student.locator('.streak-hud img').count(),5);
    await student.close();
    console.log('Verified creator preview and shared student exercise:',display);
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
