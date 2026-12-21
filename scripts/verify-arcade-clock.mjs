// Run against a static build or a deployed player with the real dark Arcade shell styles.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const origin = process.argv[2] || 'http://127.0.0.1:8126';
const browser = await chromium.launch({channel:'chrome'});
try {
  for (const colorScheme of ['dark','light']) {
    const page = await browser.newPage({colorScheme});
    await page.route(origin + '/clock-check', route => route.fulfill({
      contentType:'text/html',
      body:`<!doctype html>
        <link rel="stylesheet" href="/arcade-player/style.css">
        <link rel="stylesheet" href="/assignment-arcade/style.css">
        <link rel="stylesheet" href="/measurement-shared_finish_times/web/player.css">
        <body class="assignment-arcade"><main class="arcade-question questionnaire">
        <section class="paper-question paper-question-body">
        <h2>One timeline</h2><input type="hidden" id="answer"></section></main>
        <script type="module">
          import {mountClockInput} from '/runtime/clock-input.js';
          const answer = document.querySelector('#answer');
          answer.after(mountClockInput(answer,{ariaLabel:'Time',start:830}).element);
        </script>`
    }));
    await page.goto(origin + '/clock-check');
    const field = page.getByRole('textbox',{name:'Time'});
    await field.pressSequentially('10:57');
    await field.press('Backspace');
    await field.press('0');
    assert.equal(await field.inputValue(),'10:50');
    assert.equal(await page.locator('#answer').inputValue(),'10:50 pm');
    for (const property of ['color','caretColor','webkitTextFillColor']) {
      assert.equal(await field.evaluate((el,key)=>getComputedStyle(el)[key],property),'rgb(32, 56, 75)');
    }
    assert.equal(await field.evaluate(el=>getComputedStyle(el,'::placeholder').color),'rgb(82, 101, 120)');
    await page.close();
  }
} finally {
  await browser.close();
}
