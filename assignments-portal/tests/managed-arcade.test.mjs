import test from 'node:test';
import assert from 'node:assert/strict';
import { campaignFromRecipe } from '../../public/assignment-arcade/campaign.js';
import { freshState, present, answer, validateState, reconcileBonusRewards } from '../../public/assignment-arcade/engine.js';
import { createSitNStudyIntegration } from '../../public/assignment-arcade/sitnstudy.js';
import { recordBonusStreaks } from '../../public/assignment-arcade/checkpoints.js';
import { stageBars } from '../static/arcade-bars.js';

const scope='a'.repeat(64);
const campaign=campaignFromRecipe({player:'arcade',mode:'practice',count:1,levelMin:3,levelMax:3,
  stages:[{quode:'number-decimal_order',title:'Decimal order'}]},'assignment-test');
const settings={version:1,rules:[{key:'assignment',min:5,max:10},{key:'bonus',min:10,max:20}]};

test('each completed bonus streak records its own checkpoint and fills its question box',()=>{
  const recipe={player:'arcade',mode:'practice',count:10,levelMin:5,levelMax:5,
    stages:Array.from({length:10},(_,index)=>({quode:'number-decimal_order',title:'Question '+(index+1)}))};
  const game=campaignFromRecipe(recipe,'bonus-checkpoints');
  const state=freshState(game);
  state.activeMillis=85000;
  state.exercises.forEach(exercise=>{exercise.cleared=1;});
  state.exercises[6].timing={bonus:{ms:65000,known:true,helped:true}};
  state.bonus.streaks[6]=4;
  recordBonusStreaks(state,5);
  assert.equal(state.checkpoints,undefined);
  present(state,6,{answer:'1'},'first');
  answer(state,true,'1');
  recordBonusStreaks(state,5);
  assert.equal(state.bonus.done,false);
  assert.deepEqual(state.checkpoints['bonus-7'],{
    index:7,level:5,bonus:true,bonusStreak:true,helped:true,seconds:65,activeSeconds:85,
  });
  state.bonus.streaks[2]=5;
  recordBonusStreaks(state,5);
  assert.equal(state.checkpoints['bonus-3'].seconds,null);
  assert.equal(Object.keys(state.checkpoints).length,2);
  const student={id:'child',number:1,answers:recipe.stages.map((_,index)=>{
    const bonusStreak=state.checkpoints['bonus-'+(index+1)];
    return {index:index+1,correct:true,...(bonusStreak?{bonusStreak}:{})};
  })};
  const bars=stageBars(recipe,student,String);
  const bonus=bars.slice(bars.indexOf('bonus-stage-item'));
  assert.equal((bonus.match(/class="bonus-segment/g)||[]).length,10);
  assert.match(bonus,/bonus-segment assisted"[^>]+title="Bonus streak 7, Question 7\. Used Help Me/);
  assert.match(bonus,/bonus-segment completed"[^>]+title="Bonus streak 3, Question 3\. Completed/);
});

test('bonus topics pay the normal level range independently, including when upgrading a save',async()=>{
  const recipe={player:'arcade',mode:'practice',count:2,levelMin:5,levelMax:5,
    stages:[{quode:'number-decimal_order',title:'Decimals'},{quode:'number-powers_of_ten',title:'Powers of ten'}]};
  const bonusCampaign=campaignFromRecipe(recipe,'bonus-topics');
  let state=freshState(bonusCampaign);
  state.exercises.forEach(exercise=>{exercise.cleared=1;});
  state.bonus.streaks=[5,3];
  state.bonus.correct=8;
  state.rewards.push({id:'bonus-topics:number-decimal_order:0:0:run:initial',coins:6});
  state.coins=6;
  state=validateState(structuredClone(state),bonusCampaign);
  const delivered=[];
  const range={key:'assignment',min:6,max:8};
  const integration=createSitNStudyIntegration({getState:()=>state,campaign:bonusCampaign,save:async()=>{},onStatus:()=>{}});
  const adapter={profileScope:scope,settings:{version:1,rules:[range]},emit:async event=>delivered.push(event)};
  integration.connect(adapter);
  await integration.flush();
  assert.equal(integration.isReady(),true);
  assert.deepEqual(state.bonus.streaks,[5,3]);
  assert.equal(state.coins,12);
  assert.equal(delivered.filter(event=>event.type==='reward-earned').length,1);
  integration.connect(adapter);
  await integration.flush();
  assert.equal(state.coins,12);
  present(state,1,{},'four');answer(state,true,'1');
  await integration.flush();
  assert.equal(state.coins,12);
  present(state,1,{},'five');assert.equal(answer(state,true,'1').cleared,true);
  await integration.flush();
  const awards=delivered.filter(event=>event.type==='reward-earned');
  assert.equal(awards.length,2);
  assert.equal(new Set(awards.map(award=>award.rewardId)).size,2);
  assert.ok(awards.every(award=>award.ruleKey==='assignment'&&award.level===5&&award.coins===6));
  assert.deepEqual(state.bonus.streaks,[5,5]);
  assert.equal(state.coins,18);
});

test('a bonus already completed under the old payout keeps its original coins',()=>{
  const state=freshState(campaign);
  state.bonus.streaks=[5];
  state.bonus.done=true;
  state.coins=10;
  state.rewards=[{id:'assignment-test:bonus',coins:10}];
  reconcileBonusRewards(validateState(state,campaign));
  assert.equal(state.rewards.length,1);
  assert.equal(state.coins,10);
});

test('managed assignments use configured ranges and durable, retryable wallet events',async()=>{
  const state=freshState(campaign), delivered=[];
  let fail=true;
  const integration=createSitNStudyIntegration({getState:()=>state,campaign,save:async()=>{},onStatus:()=>{}});
  integration.connect({profileScope:scope,settings,reportingVersion:2,reportingSince:Date.now()-1000,
    emit:async event=>{
      if(event.type==='reward-earned'&&fail)throw Error('offline');
      delivered.push(event);
    }});
  assert.equal(integration.isReady(),true);
  for(let i=0;i<5;i++){present(state,0,{},String(i));answer(state,true,'1');}
  await integration.flush();
  const reward=state.events.find(event=>event.type==='reward-earned');
  assert.equal(reward.ruleKey,'assignment');assert.equal(reward.coins,5);
  assert.equal(reward.profileScope,scope);assert.equal(reward.managed,true);
  assert.equal(state.snsDeliveredIds?.includes(reward.id),false);
  fail=false;await integration.retry();await integration.flush();
  assert.equal(delivered.filter(event=>event.id===reward.id).length,1);
  assert.equal(state.snsDeliveredIds.includes(reward.id),true);
  const resumed=[];
  const next=createSitNStudyIntegration({getState:()=>state,campaign,save:async()=>{},onStatus:()=>{}});
  next.connect({profileScope:scope,settings,emit:async event=>resumed.push(event)});
  await next.flush();
  assert.equal(resumed.filter(event=>event.id===reward.id).length,0,'reopening does not redeliver an acknowledged reward');
});

test('assignments require parent ranges and reject a different child scope',async()=>{
  const state=freshState(campaign);
  const integration=createSitNStudyIntegration({getState:()=>state,campaign,save:async()=>{},onStatus:()=>{}});
  integration.connect({profileScope:scope,settings:{version:1,rules:[]},emit:async()=>{}});
  assert.equal(integration.isReady(),false);
  integration.connect({profileScope:scope,settings,emit:async()=>{}});
  assert.equal(integration.isReady(),true);await integration.flush();
  integration.connect({profileScope:'b'.repeat(64),settings,emit:async()=>{}});
  assert.equal(integration.isReady(),false);
});

test('lost runs remain in order before a winning five, including Help Me resets',async()=>{
  const {help}=await import('../../public/assignment-arcade/engine.js');
  const state=freshState(campaign);
  const check=correct=>{present(state,0,{},crypto.randomUUID());return answer(state,correct,'2');};
  for(let i=0;i<4;i++)check(true);check(false);
  assert.deepEqual(state.exercises[0].streakRuns,[4]);
  assert.deepEqual(state.events.at(-1).streakRuns,[4]);
  for(let i=0;i<3;i++)check(true);present(state,0,{},'help');help(state);
  assert.deepEqual(state.events.at(-1).streakRuns,[4,3]);
  assert.equal(state.events.at(-1).level,3);
  answer(state,true,'2'); // helped answer does not create another failed run
  for(let i=0;i<5;i++)check(true);
  assert.deepEqual(state.exercises[0].streakRuns,[4,3,5]);
  const completed=state.events.find(e=>e.type==='level-completed');
  assert.deepEqual(completed.streakRuns,[4,3,5]);assert.equal(completed.currentStreak,0);
});

test('old assignment saves recover lost streak history from their own answer events',async()=>{
  const {validateState}=await import('../../public/assignment-arcade/engine.js');
  const state=freshState(campaign);
  const check=correct=>{present(state,0,{},crypto.randomUUID());answer(state,correct,'2');};
  for(let i=0;i<4;i++)check(true);check(false);
  for(let i=0;i<2;i++)check(true);check(false);
  for(let i=0;i<5;i++)check(true);
  delete state.exercises[0].streakRuns;delete state.bonus.streakRuns;
  for(const event of state.events)delete event.streakRuns;
  validateState(state,campaign);assert.deepEqual(state.exercises[0].streakRuns,[4,2,5]);
  validateState(state,campaign);assert.deepEqual(state.exercises[0].streakRuns,[4,2,5]);
});

test('a new level starts its own report history without dropping the preceding level failures',()=>{
  const stages={...campaign,levels:['low','medium'],levelNumbers:[2,4]};const state=freshState(stages);
  const check=correct=>{present(state,0,{},crypto.randomUUID());answer(state,correct,'2');};
  check(true);check(false);for(let i=0;i<5;i++)check(true);
  assert.deepEqual(state.events.find(e=>e.type==='level-completed').streakRuns,[1,5]);
  present(state,0,{},crypto.randomUUID());assert.deepEqual(state.events.at(-1).streakRuns,[]);assert.equal(state.events.at(-1).level,4);
  answer(state,true,'2');present(state,0,{},crypto.randomUUID());answer(state,false,'2');
  assert.deepEqual(state.events.at(-1).streakRuns,[1]);assert.deepEqual(state.exercises[0].streakRuns,[1,5,1]);
});

test('Sit-N-Study receives every failed run followed by the winning five',async()=>{
  const state=freshState(campaign),delivered=[];
  const integration=createSitNStudyIntegration({getState:()=>state,campaign,save:async()=>{},onStatus:()=>{}});
  integration.connect({profileScope:scope,settings,reportingVersion:2,reportingSince:0,emit:async event=>delivered.push(event)});
  await integration.flush();
  const check=correct=>{present(state,0,{},crypto.randomUUID());answer(state,correct,'2');};
  for(let i=0;i<4;i++)check(true);check(false);await integration.flush();
  assert.deepEqual(delivered.filter(e=>e.type==='question-answered').at(-1).streakRuns,[4]);
  for(let i=0;i<4;i++)check(true);check(false);for(let i=0;i<5;i++)check(true);await integration.flush();
  assert.deepEqual(delivered.find(e=>e.type==='level-completed').streakRuns,[4,4,5]);
  assert.equal(delivered.filter(e=>e.type==='reward-earned').length,1);
});

test('a stale managed window cannot roll back a finished level or a parent reset', async()=>{
  const {managedProgressStore}=await import('../../public/assignment-arcade/checkpoints.js');
  const map=new Map();
  const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};
  const locks={request:async(key,callback)=>{assert.equal(key,'assignment:child');return callback();}};
  const open=()=>managedProgressStore('assignment:child',storage,locks,()=>{});
  const old=open(),current=open();
  assert.equal(old.load(),null);
  assert.equal(current.load(),null);
  const completed={exercises:[{cleared:3}],managedResetId:'first'};
  await current.save(completed);
  await assert.rejects(old.save({exercises:[{cleared:2}]}),/changed in another window/);
  const reopened=open();
  assert.deepEqual(reopened.load(),completed);
  await reopened.save({exercises:[{cleared:0}],managedResetId:'next'});
  await assert.rejects(current.save(completed),/changed in another window/);
  assert.equal(open().load().managedResetId,'next');
});

test('a stage completes after all selected levels, regardless of order', () => {
  const assignment = {...campaign, questionOrder:'any', levels:['low','medium'], levelNumbers:[2,4]};
  const state = freshState(assignment);
  state.managedRewards = true;
  for (const levelIndex of [1, 0]) {
    for (let index = 0; index < 5; index++) {
      present(state, 0, {}, crypto.randomUUID(), levelIndex);
      answer(state, true, '2');
    }
  }
  const completions = state.events.filter(entry => entry.type === 'level-completed');
  assert.deepEqual(completions.map(entry => [entry.level, entry.stageCompleted]), [[4,false],[2,true]]);
  assert.deepEqual(state.events.filter(entry => entry.type === 'question-answered' && 'stageCompleted' in entry)
    .map(entry => entry.stageCompleted), [false,true]);
  assert.equal(state.events.filter(entry => entry.type === 'reward-earned').length, 2);
});
