import test from 'node:test';
import assert from 'node:assert/strict';
import {creditElement, giphySkin, illustratedSkins, imageSources} from '../../public/assignment-arcade/skins.js';
import {campaignFromRecipe, progressAttempt} from '../../public/assignment-arcade/campaign.js';
import {freshState, stageIndex, selectStage, chooseType, present, answer, help, validateState} from '../../public/assignment-arcade/engine.js';

const recipe = (count,min,max) => ({player:'arcade',mode:'practice',count,levelMin:min,levelMax:max,
  stages:Array.from({length:count},()=>({quode:'number-decimal_order',title:'Decimal order'}))});

for (const [count,min,max] of [[1,3,3],[5,1,3],[8,2,4]]) {
  test(`${count} stages progress through exactly difficulties ${min}–${max}, then bonus`,()=>{
    const r=recipe(count,min,max), campaign=campaignFromRecipe(r,'test'),state=freshState(campaign);
    const clear=type=>{for(let n=0;n<5;n++){present(state,type,{answer:'1'},`${state.events.length}`);answer(state,true,'1');}};
    assert.equal(new Set(campaign.exercises.map(e=>e.id)).size,count);
    for(let stage=0;stage<count;stage++){
      assert.equal(stageIndex(state),stage);
      for(let level=0;level<=max-min;level++){
        clear(stage);
        const last=state.events.filter(e=>e.type==='level-completed').at(-1);
        assert.equal(last.level,min+level);
        assert.equal(state.exercises[stage].cleared,level+1);
      }
    }
    assert.equal(stageIndex(state),-1);
    assert.equal(progressAttempt(state,r).result,undefined,'bonus still needs completing');
    for(let i=0;i<count;i++)clear(chooseType(state));
    assert.equal(state.bonus.done,true);
    assert.equal(progressAttempt(state,r).result.answers.length,count);
    assert.equal(validateState(structuredClone(state),campaign).levelCount,max-min+1);
  });
}

test('Help resets the streak and progress reports help without raw answers',()=>{
  const r=recipe(1,2,4),state=freshState(campaignFromRecipe(r,'help'));
  present(state,0,{answer:'secret'},'first');answer(state,true,'secret');
  present(state,0,{answer:'secret'},'second');help(state);answer(state,true,'secret');
  assert.equal(state.exercises[0].streak,0);
  const snapshot=progressAttempt(state,r);
  assert.equal(snapshot.tracking[0].helped,true);
  assert.equal(JSON.stringify(snapshot).includes('secret'),false);
});

test('visual variations with the same wording remain distinct, and finite banks can repeat', async()=>{
  const {createQuestionQueue}=await import('../../public/assignment-arcade/questions.js');
  const campaign=campaignFromRecipe(recipe(1,1,1),'finite'),state=freshState(campaign);
  const variations=[1,2,3].map(value=>({question:'Read this diagram.',answer:String(value),portableQuestion:{quode:'number-decimal_order',data:{value}}}));
  const queue=createQuestionQueue({getState:()=>state,campaign,fetchBatch:async()=>variations,save:async()=>{}});
  const fingerprints=new Set();
  for(let i=0;i<4;i++){
    const item=await queue.take(0,0);fingerprints.add(item.fingerprint);state.seen.push(item.fingerprint);
  }
  assert.equal(fingerprints.size,3);
});

test('switching stages preserves unfinished attempts across saves',()=>{
  const campaign=campaignFromRecipe(recipe(2,2,3),'stage-choice');
  let state=freshState(campaign);
  present(state,1,{answer:'3'},'second');
  const secondId=state.active.id;
  answer(state,false,'2');
  selectStage(state,0);
  assert.equal(state.active,null);
  present(state,0,{answer:'4'},'first');
  const firstId=state.active.id;
  help(state);
  state=validateState(JSON.parse(JSON.stringify(state)),campaign);
  selectStage(state,1);
  assert.equal(state.active.id,secondId);
  assert.equal(answer(state,true,'3').independent,false);
  selectStage(state,0);
  assert.equal(state.active.id,firstId);
  assert.equal(state.active.help,true);
  assert.equal(answer(state,true,'4').independent,false);
  assert.deepEqual(state.exercises.slice(0,2).map(e=>e.stats.attempted),[1,1]);
  assert.equal(state.coins,0);
});

test('offline level checkpoints survive a new uploader and retry once per cleared level', async()=>{
  const {readFile}=await import('node:fs/promises');
  const vm=await import('node:vm');
  const source=await readFile(new URL('../../public/assignment-arcade/checkpoints.js',import.meta.url),'utf8');
  const events=new Map(),requests=[];
  const storage=Object.create(null);
  Object.defineProperties(storage,{
    getItem:{value:key=>storage[key]??null},
    setItem:{value:(key,value)=>{storage[key]=value;}},
  });
  const navigator={onLine:false};
  const sandbox=vm.createContext({localStorage:storage,window:{addEventListener:(name,fn)=>events.set(name,fn)},
    navigator,AbortSignal,console,setTimeout,clearTimeout,
    fetch:async(url,request)=>{requests.push(JSON.parse(request.body));return {ok:true,status:200,json:async()=>({})};}});
  const factory=vm.runInContext(source.replaceAll('export function','function')+'\nlevelUploader',sandbox);
  const student={assignmentId:'assessment',id:'student',key:'test',sharedAttemptId:'attempt',expiresAt:Infinity};
  const start=()=>factory(student,()=> 'game',()=>{throw Error('Unexpected expiry');});
  const upload=start();
  const checkpoint={index:2,level:3,helped:true,seconds:62,activeSeconds:75,bonus:false};
  upload({active:{question:'local only'},checkpoints:{'2-3':checkpoint}});
  assert.equal(requests.length,0);
  const restored=start();
  navigator.onLine=true;
  events.get('online')();
  await new Promise(resolve=>setImmediate(resolve));
  restored({checkpoints:{'2-3':checkpoint}});
  assert.equal(requests.length,1);
  assert.deepEqual(requests[0],{...checkpoint,attemptId:'attempt'});
});

test('assigned order gates play and keeps separate level histories, saves and rewards',()=>{
  const run=order=>campaignFromRecipe({...recipe(2,2,4),questionOrder:order},order);
  const locked=freshState(run('sequential'));
  assert.throws(()=>present(locked,1,{},'locked'));
  assert.throws(()=>selectStage(locked,0,2));
  const campaign=run('any');
  let state=freshState(campaign);
  const ask=(level,correct)=>{selectStage(state,1,level);present(state,1,{},crypto.randomUUID(),level);answer(state,correct,'x');};
  ask(2,true);ask(2,true);
  selectStage(state,1,0);present(state,1,{},'unfinished',0);help(state);
  const id=state.active.id;
  for(let n=0;n<3;n++)ask(2,true);
  state=validateState(structuredClone(state),campaign);
  assert.equal(state.exercises[1].cleared,1);
  assert.deepEqual(state.exercises[1].levels.map(level=>level.done),[false,false,true]);
  assert.deepEqual(state.events.find(e=>e.type==='level-completed').streakRuns,[5]);
  assert.equal(state.rewards.length,1);
  assert.throws(()=>selectStage(state,1,2));
  selectStage(state,1,0);assert.equal(state.active.id,id);assert.equal(state.active.help,true);
  assert.equal(answer(state,true,'x').independent,false);
  assert.equal(stageIndex(state),0);
});

test('a recovered duration counts toward the total without implying Help Me history',async()=>{
  const {stageBars}=await import('../static/arcade-bars.js');
  const html=stageBars(recipe(1,4,5),{id:'test',answers:[{index:1,correct:true,levels:{4:{seconds:319,helped:null},5:{seconds:872,helped:false}}}]},s=>s);
  assert.match(html,/class="level-segment completed"[^>]+Completed/);
  assert.match(html,/class="level-segment completed"/);
  assert.match(html,/level 4\. Completed\. 5 min"/);
  assert.match(html,/>20<\/span>/);
});

test('a later level proves earlier levels were cleared, preserving recorded help',async()=>{
  const {stageBars}=await import('../static/arcade-bars.js');
  const html=stageBars(recipe(1,1,5),{id:'test',answers:[{index:1,levels:{3:{seconds:60,helped:true}}}]},String);
  const colors=[...html.matchAll(/class="level-segment ([^"]*)"/g)].map(match=>match[1]);
  assert.deepEqual(colors,['completed','completed','assisted','','']);
});

test('a managed save on a legacy exercise uploads the level and retains the overall attempt',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {runInNewContext}=await import('node:vm');
  const source=await readFile(new URL('../../public/assignment-arcade/bootstrap.js',import.meta.url),'utf8');
  const calls=[];
  const context={quodeArcadeManagedScope:'child',seemathsExerciseSearch:true,
    document:{body:{classList:{add(){}}},querySelector:()=>({removeAttribute(){}}),dispatchEvent:()=>false},
    campaignFromRecipe:()=>({exercises:[]}),localStorage:{setItem(){}},Event,draftIsLocal:()=>false,watchProgress(){},saveStudentSession(){},
    levelUploader:(student,key)=>{assert.equal(key(),'seemaths.arcade:assignment:student:child');return state=>calls.push(state.checkpoints);},
    progressAttempt:()=> 'overall',putAttempt:async a=>calls.push(a)};
  const start=runInNewContext(source.slice(source.indexOf('export async function')).replace('export ','').replace("await stylesheet('/arcade-player/style.css');",'').replace("await stylesheet('/assignment-arcade/style.css');",'').split("    await import('./app.js');")[0]+'}catch(e){throw e;}};startArcade',context);
  await start({assignmentId:'assignment',id:'student',recipe:recipe(1,1,5)});
  const checkpoints={'1-4':{index:1,level:4}};
  await context.quodeArcadeHost.save({checkpoints});
  assert.deepEqual(calls,[checkpoints,'overall']);
});

test('returning to a question moves its labelled bar last and keeps its preview index',async()=>{
  const {stageBars}=await import('../static/arcade-bars.js');
  const {questionOutcomes,mergeQuestionOutcomes}=await import('../../public/progress-outcomes.js');
  const r=recipe(2,1,2), state=freshState(campaignFromRecipe(r,'order'));
  r.stages[0].title='First question';r.stages[1].title='Second question';
  for(const type of [0,1,0]){
    present(state,type,{},crypto.randomUUID());answer(state,true,'x');
  }
  state.events.forEach((event,index)=>{event.at=new Date(1700000000000+index).toISOString();});
  const attempt=progressAttempt(state,r);
  const answers=mergeQuestionOutcomes([],questionOutcomes(attempt,attempt.tracking));
  const html=stageBars(r,{id:'student',answers},String);
  assert.deepEqual([...html.matchAll(/class="stage-title" title="([^"]+)"/g)].map(m=>m[1]),['Second question','First question']);
  assert.match(html,/data-stage="1".*Second question.*data-stage="0".*First question/);
});

test('compact history shows level and bonus minutes inside cells, including missing times',async()=>{
  const {stageBars}=await import('../static/arcade-bars.js');
  const bars=stageBars(recipe(2,1,3),{id:'test',answers:[
    {index:1,levels:{1:{seconds:120},2:{seconds:720,helped:true}},bonusStreak:{seconds:60}}
  ]},String);
  assert.match(bars,/Completed\. 2 min"><span>2<\/span><\/button>/);
  assert.match(bars,/Used Help Me\. 12 min"><span>12<\/span><\/button>/);
  assert.match(bars,/No level record\. Time unavailable"><span class="missing-time">–<\/span>/);
  assert.match(bars,/Bonus streak 1[^>]+><span>1<\/span>/);
  assert.match(bars,/Bonus streak 2[^>]+><span class="missing-time">–<\/span>/);
});

test('history table keeps bar order and adds measured seconds before formatting totals',async()=>{
  const {stageBars}=await import('../static/arcade-bars.js');
  const r=recipe(2,1,3);
  r.stages[0].title='Long question description';
  r.stages[1].title='Another question';
  const student={id:'example',number:61,answers:[
    {index:1,lastPlayedAt:9,levels:{1:{seconds:31},2:{seconds:30,helped:true}}},
    {index:2,lastPlayedAt:7,levels:{1:{seconds:null},2:{seconds:0}}},
  ]};
  const table=stageBars(r,student,String,true);
  assert.ok(table.indexOf('Another question')<table.indexOf('Long question description'));
  assert.match(table,/level 2\. Completed\. 0 min"><span>0<\/span><\/button>/);
  assert.match(table,/level 1\. Completed\. 1 min"><span>1<\/span><\/button>/);
  assert.match(table,/level 2\. Used Help Me\. 1 min"><span>1<\/span><\/button>/);
  assert.match(table,/Time unavailable"><span class="missing-time">–<\/span><\/button>/);
  assert.match(table,/<tfoot>.*1 min recorded/);
});

test('creator credits each provider once and player credits only its own skin',()=>{
  const skins = [giphySkin, 'street-fighter', 'shrek', ...Object.keys(illustratedSkins)];
  const all = imageSources();
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual(new Set(skins.flatMap(imageSources)), new Set(all));
  assert.deepEqual(imageSources(giphySkin), ['GIPHY']);
  assert.deepEqual(imageSources('shrek'), ['GIPHY','Fandom']);
  assert.deepEqual(imageSources('basketball'), ['Wikimedia Commons']);
  assert.deepEqual(imageSources('street-fighter'), ['The Fighters Generation']);
  assert.ok(imageSources('barbie').includes('Mattel Creations'));
  assert.ok(!imageSources('kpop').includes('GIPHY'));
});

test('credits link out only in a public browser', t => {
  const previous = globalThis.document;
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  const doc = globalThis.document = Object.assign(new EventTarget(), {
    documentElement: {dataset:{}},
    querySelector: () => null,
    createElement: tag => ({tag}),
  });
  const url = 'https://example.org/';
  assert.deepEqual(creditElement(url), {tag:'a', href:url, target:'_blank', rel:'noopener noreferrer'});
  doc.documentElement.dataset.exercisePlayer = 'arcade';
  assert.deepEqual(creditElement(url), {tag:'span'});
  delete doc.documentElement.dataset.exercisePlayer;
  doc.querySelector = selector => selector.includes('/assignment-runtime/') ? {} : null;
  assert.deepEqual(creditElement(url), {tag:'span'});
  doc.querySelector = () => null;
  doc.addEventListener('quode-managed-host-check', event => event.preventDefault());
  assert.deepEqual(creditElement(url), {tag:'span'});
});
