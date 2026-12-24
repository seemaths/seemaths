import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const origin = process.argv[2] || 'http://127.0.0.1:8140';
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', console.error);
  await page.route(origin + '/expression-check', route => route.fulfill({
    contentType:'text/html',
    body:`<!doctype html><body><input type="hidden" id="answer">
      <script type="module">
        import {mountMathInput, keypadSymbols} from '/runtime/math-input.js';
        import {answersEquivalent} from '/runtime/questionnaire-answer.js';
        const input = document.querySelector('#answer');
        input.dataset.expectedAnswer = '(54*36)-(14*27)-(28*21/2)+(pi*13*13/2)';
        input.after(mountMathInput(input,{arithmetic:true}).element);
        window.grade = () => answersEquivalent(input.dataset.expectedAnswer, input.value);
        window.keys = keypadSymbols('(9*5)-(2*3)', true).map(k=>k.label);
      </script>`
  }));
  await page.goto(origin + '/expression-check');
  await page.locator('math-field').click();
  const keys = await page.evaluate(()=>window.keys);
  for (const key of '+−×÷()') assert.ok(keys.includes(key), key);
  for (const key of '(54×36)−(14×27)−(28×21÷2)+(π×13×13÷2)') {
    await page.locator('.compact-math-keypad').getByText(key,{exact:true}).click();
  }
  console.log(await page.locator('#answer').inputValue());
  assert.equal(await page.evaluate(()=>window.grade()), true);
  await page.keyboard.type('+1');
  assert.equal(await page.evaluate(()=>window.grade()), false);
} finally {
  await browser.close();
}
