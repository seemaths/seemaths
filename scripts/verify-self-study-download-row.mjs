import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';

const origin = process.env.PROOF_ORIGIN || 'http://127.0.0.1:8798';
const output = path.resolve(process.env.PROOF_OUTPUT || 'artifacts/self-study-download-row');
await mkdir(output, {recursive:true});
const browser = await chromium.launch({executablePath:process.env.PROOF_CHROMIUM});
try {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({viewport:{width, height:width === 390 ? 844 : 900}});
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.downloadCounts = [];
      new MutationObserver(() => {
        const panel = document.querySelector('.seemaths-downloads');
        if (!panel || panel.hidden) return;
        const bar = panel.querySelector('progress');
        const count = panel.querySelector('span').textContent;
        if (count !== window.downloadCounts.at(-1)?.count)
          window.downloadCounts.push({count, value:bar.value, max:bar.max});
      }).observe(document, {subtree:true, childList:true, attributes:true});
    });
    await page.goto(origin);
    await page.getByRole('button', {name:'Geometry', exact:true}).click();
    await page.getByRole('button', {name:'Practice', exact:true}).click();
    await page.locator('#count-range').fill('20');
    await page.getByRole('button', {name:'Self Study', exact:true}).click();
    const panel = page.locator('.seemaths-downloads');
    await page.waitForFunction(() => {
      const panel = document.querySelector('.seemaths-downloads');
      return panel && !panel.hidden && +panel.dataset.completed > 0;
    }, null, {timeout:90000});
    await page.screenshot({path:path.join(output, 'self-study-' + width + '.png')});
    await page.waitForFunction(() => document.documentElement.dataset.activityOffline === 'ready', null, {timeout:120000});
    const counts = await page.evaluate(() => window.downloadCounts);
    assert.ok(counts.length >= 3);
    for (const {count,value,max} of counts) assert.equal(count, value + '/' + max);
    assert.equal(await panel.isVisible(), false);
    console.log(width, counts.map(item => item.count).join(' '));
    await context.close();
  }
} finally {await browser.close();}
