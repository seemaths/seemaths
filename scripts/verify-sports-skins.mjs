import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {discoverySkins,illustratedSkins,sportsSkins} from '../public/assignment-arcade/skins.js';

const origin = new URL(process.env.PROOF_ORIGIN || 'http://127.0.0.1:18981');
if (!['localhost','127.0.0.1'].includes(origin.hostname)) throw Error('Use a local assignments fixture.');
const browser = await chromium.launch({channel:'chrome',headless:true});
const errors = [];
try {
  const themes = process.argv.includes("--discovery") ? discoverySkins : sportsSkins;
  for (const [skin,title] of Object.entries(themes)) {
    const context = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    try {
      const builder = await context.newPage();
      builder.on('pageerror',error=>errors.push(error.message));
      await builder.goto(origin.href);
      await builder.getByRole('button',{name:'Mixed',exact:true}).click();
      await builder.getByRole('button',{name:'Practice',exact:true}).click();
      await builder.getByRole('radio',{name:'Arcade',exact:true}).check();
      const picker = builder.locator('#arcade-skins');
      assert.equal(await picker.getByRole('radio').count(),Object.keys(illustratedSkins).length+3);
      await picker.locator('img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
      for (const width of [320,390,1280]) {
        await builder.setViewportSize({width,height:844});
        const shapes = await builder.evaluate(()=>[...document.querySelectorAll('#arcade-skins label, #open-activity')].map(node=>{
          const {left,right} = node.getBoundingClientRect();
          return {left,right};
        }));
        assert(shapes.every(shape=>shape.left>=0&&shape.right<=width),title+' builder overflows at '+width);
      }
      await picker.getByRole('radio',{name:title,exact:true}).check();
      await builder.getByRole('button',{name:'Generate Exercise',exact:true}).click();
      const frame = builder.frameLocator('#preview-player iframe');
      await frame.locator('.catalogue-cover .profile-image').evaluate(image=>image.decode());
      assert.equal(await frame.locator('.catalogue-cover h2').textContent(),title);
      const published = builder.waitForResponse(response=>response.request().method()==='PUT'&&/\/api\/assignments\/[^/]+\/publish$/.test(new URL(response.url()).pathname));
      await builder.getByRole('button',{name:'Share with students',exact:true}).click();
      const response = await published;
      const exercise = await response.json();
      assert(response.ok(),JSON.stringify(exercise.detail));
      assert.equal(exercise.recipe.arcadeSkin,skin);

      const student = await context.newPage();
      student.on('pageerror',error=>errors.push(error.message));
      const entry = new URL('/'+exercise.reference+'?player=arcade',origin);
      await student.goto(entry.href);
      const cover = student.locator('.catalogue-cover');
      await cover.locator('.profile-image').evaluate(image=>image.decode());
      assert.equal(await cover.locator('h2').textContent(),title);
      assert.equal(await cover.locator('.profile-image').getAttribute('src'),new URL('/assignment-arcade/skins/'+skin+'/icon.webp',origin).href);
      await student.getByRole('button',{name:'Image Credit',exact:true}).click();
      assert.match(await cover.getByRole('link',{name:'Image source'}).getAttribute('href'),/^https:\/\//);
      await student.keyboard.press('Escape');

      const stageArt = student.locator('.stage-fighter');
      assert(new Set(await stageArt.evaluateAll(images=>images.map(image=>image.dataset.animation))).size>=5);
      const rosterButton = student.getByRole('button',{name:'Choose character',exact:true});
      await rosterButton.click();
      const roster = student.getByRole('region',{name:title+' characters'});
      await student.keyboard.press('Escape');
      assert.equal(await roster.count(),0);
      await rosterButton.click();
      const athletes = roster.locator('.character-thumbnail');
      const count = await athletes.count();
      assert(count>=30,title+' roster is too small');
      await athletes.locator('img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
      for (const athlete of [athletes.last(),athletes.first()]) {
        const name = await athlete.getAttribute('aria-label');
        await athlete.click();
        const profile = student.locator('.catalogue-profile');
        assert.equal(await profile.locator('h2').textContent(),name);
        await profile.locator('.profile-image').evaluate(image=>image.decode());
        await profile.getByRole('button',{name:'About '+name,exact:true}).click();
        assert(await profile.getByRole('navigation',{name:'References'}).getByRole('link').count());
        await profile.getByRole('button',{name:'Close '+name,exact:true}).click();
        await student.getByRole('button',{name:'Image Credit',exact:true}).click();
        assert.match(await profile.getByRole('link',{name:'Image source'}).getAttribute('href'),/^https:\/\//);
        await student.keyboard.press('Escape');
        await rosterButton.click();
      }
      await student.keyboard.press('Escape');
      await student.locator('.stage-play').first().click();
      await student.locator('.paper-question').first().waitFor();
      await student.locator('.streak-hud img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
      assert.equal(await student.locator('[data-failed]').count(),0);
      console.log(title+': '+count+' athletes, cover and credits, sharing, and student question verified');
    } finally {
      await context.close();
    }
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
