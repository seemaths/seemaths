import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {planActivity} from '../dist/runtime/activity-generation.mjs';

const catalog = JSON.parse(await readFile(new URL('../dist/api/activities/js-catalog',import.meta.url)));
const subjects = [...new Set(catalog.map(m => m.id.split('-')[0]))];
function draw(topic, seed, count=99) {
  return planActivity(catalog,{topic,count,blueprint:'draw2_'+seed}).slots;
}
function cycles(slots, size) {
  for (let i=0; i<slots.length; i+=size) {
    const group = slots.slice(i,i+size);
    assert.equal(new Set(group.map(s => s.quode)).size,group.length);
  }
}
for (let seed=0; seed<100; seed++) {
  const mixed = draw('random',seed);
  cycles(mixed,catalog.length);
  assert.deepEqual(mixed.slice(0,10), draw('random',seed,10));
  for (const selected of [['arithmetic'],['algebra','statistics'],['geometry','number','algebra'],subjects]) {
    const slots = draw(selected.join(','),seed);
    for (let i=0; i<slots.length; i+=selected.length) {
      const round = slots.slice(i,i+selected.length);
      assert.ok(round.every(s => selected.includes(s.topic)));
      assert.equal(new Set(round.map(s => s.topic)).size,round.length);
    }
    for (const topic of selected) {
      cycles(slots.filter(s => s.topic===topic),catalog.filter(m => m.id.startsWith(topic+'-')).length);
    }
  }
}
console.log('Verified mixed and explicit draws across',catalog.length,'question types');
