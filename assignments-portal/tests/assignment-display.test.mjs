import test from 'node:test';
import assert from 'node:assert/strict';
import {assignmentDateParts,assignmentProgressDot} from '../../public/assignment-display.js';
process.env.TZ='Australia/Sydney';
const seconds=date=>date.getTime()/1000;
test('creation uses local 12-hour time and expiry uses the browser calendar date',()=>{
  const created=new Date(2026,10,22,0,30),expires=new Date(2026,10,29,0,30);
  assert.deepEqual(assignmentDateParts(seconds(created),seconds(expires),new Date(2026,10,26,23,59)),{created:'12:30 AM, 22 Nov',expiry:'expiring in 3 days',expiresToday:false});
  assert.deepEqual(assignmentDateParts(seconds(created),seconds(expires),new Date(2026,10,27,0,0)),{created:'12:30 AM, 22 Nov',expiry:'expiring in 2 days',expiresToday:false});
  assert.equal(expires.getTime(),new Date(2026,10,29,0,30).getTime());
});
test('same-day and past expiry labels use the fixed expiry timestamp',()=>{
  const created=seconds(new Date(2026,10,22,12,30)),expires=seconds(new Date(2026,10,29,12,30));
  assert.deepEqual(assignmentDateParts(created,expires,new Date(2026,10,28,23,0)),{created:'12:30 PM, 22 Nov',expiry:'expiring tomorrow',expiresToday:false});
  assert.deepEqual(assignmentDateParts(created,expires,new Date(2026,10,29,0,0)),{created:'12:30 PM, 22 Nov',expiry:'expiring today',expiresToday:true});
  assert.deepEqual(assignmentDateParts(created,expires,new Date(2026,10,29,12,30)),{created:'12:30 PM, 22 Nov',expiry:'expired',expiresToday:false});
});
test('daylight saving does not turn tomorrow into zero or two calendar days',()=>{
  const created=seconds(new Date(2026,9,3,15,0)),expires=seconds(new Date(2026,9,5,0,30));
  assert.deepEqual(assignmentDateParts(created,expires,new Date(2026,9,4,0,15)),{created:'3:00 PM, 3 Oct',expiry:'expiring tomorrow',expiresToday:false});
});

test('Arcade stage checks do not imply repeated attempts at one question',()=>{
  assert.deepEqual(assignmentProgressDot('arcade',{correct:true,checks:10,helped:false}),{state:'first',label:'Stage cleared'});
  assert.deepEqual(assignmentProgressDot('arcade',{correct:true,checks:10,helped:true}),{state:'helped',label:'Stage cleared with Help Me'});
  assert.deepEqual(assignmentProgressDot('standard',{correct:true,checks:2}),{state:'helped',label:'Correct after retry'});
});

test('Arcade bars retain original stage positions and distinguish missing times from zero',async()=>{
  const {stageBars}=await import('../static/arcade-bars.js');
  const recipe={levelMin:2,levelMax:3,stages:Array.from({length:5},(_,i)=>({title:'Question '+i}))};
  const render=answers=>stageBars(recipe,{id:'student',answers},String);
  assert.equal(render([]),'');
  const html=render([{index:2,checks:1},{index:3,levels:{2:{seconds:0,helped:false}}},
    {index:4,levels:{2:{seconds:15,helped:true}}},{index:5,correct:null,checks:0}]);
  assert.deepEqual([...html.matchAll(/data-stage="(\d+)"/g)].map(m=>Number(m[1])),[1,1,2,2,3,3]);
  assert.match(html,/Minutes in recorded levels">–</);
  assert.match(html,/Minutes in recorded levels">0</);
});
