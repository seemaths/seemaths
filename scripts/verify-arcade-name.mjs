import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const browser=await chromium.launch({channel:'chrome'});
try {
  const page=await browser.newPage({serviceWorkers:'block'});
  const origin=process.env.PROOF_ORIGIN || 'http://127.0.0.1:19474';
  await page.route(origin+'/name-test',route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><link rel="stylesheet" href="/arcade-player/style.css"><link rel="stylesheet" href="/assignment-arcade/style.css"><body class="assignment-arcade">'}));
  await page.goto(origin+'/name-test');
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:720});
    const names=await page.evaluate(async()=>{
      const {loadArt}=await import('/assignment-arcade/skin-art.js');
      const {illustratedSkins}=await import('/assignment-arcade/skins.js');
      const results=[];
      for(const skin of [...Object.keys(illustratedSkins),'shrek','street-fighter']){
        const a=(await loadArt(skin)).animations;
        const id=a.availableCharacters.reduce((x,y)=>a.characters[x].name.length>a.characters[y].name.length?x:y);
        a.selectCharacter(id);
        const fight=a.fighterCelebration('correct',{duration:3000});
        const box=fight.box,img=box.querySelector('img'),motion=box.getAnimations()[0];
        motion.pause();
        await img.decode();
        const caption=getComputedStyle(box,'::after'),name=a.characters[id].name;
        if(img.dataset.failed || caption.content!==JSON.stringify(name) || caption.textAlign!=='center' ||
           Math.abs(parseFloat(caption.width)-img.width)>1 || box.scrollWidth>box.clientWidth+1)throw Error(skin+' '+name+' '+caption.content+' '+caption.width+' '+img.width);
        motion.currentTime=1500;
        if(Math.abs(box.getBoundingClientRect().x+box.offsetWidth/2-innerWidth/2)>1)throw Error('Motion '+skin);
        motion.finish();
        if(!await fight.finished || box.isConnected)throw Error('Cleanup '+skin);
        results.push(name);
      }
      return results;
    });
    assert(names.length>2);
    console.log(width,names.length,'skins passed');
  }
} finally {await browser.close();}
