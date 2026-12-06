import {createSitNStudyIntegration,resetManagedState} from './sitnstudy.js';
import {freshState,canPlay,firstOpenLevel,levelDone,currentRuns,currentReportStreak,stageIndex,selectStage,chooseType,present,help,answer,event,localStore,validateState,rewardSettings} from './engine.js';
import {mountQuestionnaire} from '/runtime/questionnaire.js';
import {generateExercise} from './campaign.js';
import {createArcadeAudio} from './audio.js';
import {createQuestionQueue} from './questions.js';
import {createFlowerCelebration} from '/runtime/flower-celebration.js';
import {illustratedSkins, illustratedCatalogue, validSkin} from './skins.js';
import {createCastArt} from './skins/cast-art.js';
import {castPicker} from './skins/cast-picker.js';
function musicKey(art) {
  return art.skin === 'street-fighter' ? art.animations.selectedCharacter : art.skin;
}
const creator = window.parent !== window && new URLSearchParams(location.search).get('creator') === '1';
function currentSkin() {
  const draft = creator && window.parent.document.querySelector('#arcade-skins input:checked')?.value;
  return validSkin(draft || globalThis.seemathsArcadeSkin) ? draft || globalThis.seemathsArcadeSkin : 'street-fighter';
}
async function loadArt(skin) {
  if (Object.hasOwn(illustratedSkins,skin)) {
    const {url, characters:cast}=await illustratedCatalogue(skin);
    const characters={};
    for (const profile of cast) {
      const {id,name,poses:files}=profile;
      const assets={}, poses=[];
      for (const [i,file] of files.entries()) {
        const key=id+'-'+i, localURL=new URL(file,url).href;
        assets[key]={name,kind:'sprite',character:id,localURL,poster:localURL};
        poses.push(key);
      }
      characters[id]={...profile,hero:profile.hero && new URL(profile.hero,url).href,assets,poses,correct:poses,streak:poses.at(-1),nextLevel:poses[0],cleared:poses.at(-1)};
    }
    const animations=createCastArt(characters,url,'quode-arcade-'+skin+'-character');
    return {skin,animations,picker:{createCharacterPicker:(change,hero)=>castPicker(animations,illustratedSkins[skin],change,hero)}};
  }
  const base = skin === 'shrek' ? '/assignment-arcade/skins/shrek' : '/arcade-player';
  const [animations, picker] = await Promise.all([import(base + '/animations.js'), import(base + '/character-picker.js')]);
  return {skin, animations, picker};
}
let art = await loadArt(currentSkin());
while (creator && art.skin !== currentSkin()) art = await loadArt(currentSkin());
if (creator) window.addEventListener('seemaths-skin-change', async () => {
  const skin = currentSkin();
  if (skin === art.skin) return;
  let next;
  try { next=await loadArt(skin); }
  catch(error){if(skin===currentSkin()) message(error.message,true);return;}
  if (skin !== currentSkin() || next.animations === art.animations) return;
  // A pending question celebration completes the answer and advances the game.
  if (screen === 'map') art.animations.clearFighterAnimation();
  art = next;
  root.dataset.skin=art.skin;
  audio.setCharacter(musicKey(art));
  if (screen === 'map' && state) showMap();
  const hud = root.querySelector('.streak-hud');
  if (hud && state?.active) renderHUD(hud);
});

const root=document.querySelector('#game');
root.dataset.skin=art.skin;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const btn=(text,action,cls='button')=>{const n=el('button',cls,text);n.type='button';n.onclick=action;return n;};
let managedIntegration;
let state,campaign,store,questions,screen='map',busy=false,feedback,saveChain=Promise.resolve(),sent=new Set(),saved=true;
const audio=createArcadeAudio(musicKey(art));
const celebration=createFlowerCelebration({isMuted:()=>audio.muted});
let runGeneration=0;
let closeActiveHelp,renderer;
const pose = index => art.animations.stagePoses[index % art.animations.stagePoses.length];
async function goHome(){await closeActiveHelp?.();showMap();}
function clearAnswerFeedback(){celebration.cancel();audio.duckMusic(false);}
document.addEventListener('click',e=>{const button=e.target.closest('button');if(button&&!button.disabled&&!button.classList.contains('speaker'))audio.click();},true);
// A host must install this adapter before importing app.js. There is no implicit iframe detection.
const host=globalThis.quodeArcadeHost;
const managedBySitNStudy = !document.dispatchEvent(new Event('quode-managed-host-check', {cancelable:true}));
let timedQuestion, tick;
function accrueTime(){
  if(tick===undefined)return;
  const now=performance.now(),elapsed=Math.max(0,now-tick);
  state.activeMillis+=elapsed;
  timedQuestion.timing.ms+=elapsed;
  tick=now;
}
function updateClock(){
  accrueTime();
  tick=timedQuestion && !timedQuestion.resolved && !document.hidden && document.hasFocus() ? performance.now() : undefined;
}
function stopClock(){
  accrueTime();tick=undefined;timedQuestion=null;
}
function timeQuestion(a){
  if(!host)return;
  const exercise=state.exercises[a.type];
  const key=a.bonus?'bonus':a.level;
  exercise.timing ||= {};
  // Prior local questions have no measured duration. Keep that level unknown.
  exercise.timing[key] ||= {ms:0,known:!exercise.unmeasuredLevels?.includes(key),helped:false};
  a.timing=exercise.timing[key];timedQuestion=a;updateClock();
}
function recordClear(a){
  if(!a.timing)return;
  const presented=new Set(state.events.filter(e=>e.type==='question-presented' && e.module===state.exercises[a.type].id && e.level===campaign.levelNumbers[a.level] && !e.bonus).map(e=>e.questionId));
  const helped=a.timing.helped || state.events.some(e=>e.type==='help-entered' && presented.has(e.questionId));
  const index=a.type+1,level=campaign.levelNumbers[a.level];
  (state.checkpoints ||= {})[a.bonus?'bonus':index+'-'+level]={index,level,lastPlayedAt:Date.now(),bonus:a.bonus,helped,seconds:a.timing.known?Math.min(604800,Math.floor(a.timing.ms/1000)):null,activeSeconds:Math.min(604800,Math.floor(state.activeMillis/1000))};
}
async function persist(deliver=true){
  accrueTime();
  const snapshot=structuredClone(state);saved=false;status();
  const job=saveChain.catch(()=>{}).then(async()=>{
    await store.save(snapshot);saved=true;status();
    for(const e of snapshot.events){if(sent.has(e.id))continue;console.info('[QuodeArcade]',JSON.stringify(e));try{await host?.emit?.(e);sent.add(e.id);}catch{ /* The saved event ledger allows host replay and deduplication. */ }}
  });saveChain=job;
  try{await job;if(deliver)void managedIntegration?.flush();return true;}catch(error){saved=false;status();message(`Progress could not be saved: ${error.message}. Keep this tab open and retry.`,true);return false;}
}
function status(){const n=document.querySelector('#save-error');if(n)n.hidden=saved;}
function message(text,error=false){if(feedback){feedback.textContent=text;feedback.className=error?'feedback error':'feedback';}}
function shell(){
  stopClock();
  closeActiveHelp=null;
  art.animations.clearFighterAnimation();
  clearAnswerFeedback();
  renderer?.destroy();renderer=null;root.replaceChildren();
  root.dataset.screen=screen;
  const header=el('header','topbar'),brand=btn('',()=>goHome(),'brand icon-button back-home');brand.setAttribute('aria-label','Journey');brand.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5m6-6-6 6 6 6"/></svg>';
  const controls=el('div','top-controls');const coins=el('span','coin-total',`◈ ${state.coins}`);coins.setAttribute('aria-label',`${state.coins} coins`);
  const parent=btn(screen==='parent'?'↩':'⚙',async()=>{await closeActiveHelp?.();screen==='parent'?showMap():askParentPin();},'quiet icon-button');parent.setAttribute('aria-label',screen==='parent'?'Back to game':'Parent view');if(!managedBySitNStudy)controls.append(coins,parent);
  if(screen==='play'){
    header.classList.add('question-topbar');
    brand.title='Home';header.append(brand);
    if(state.active){const hud=el('section','hud streak-hud');renderHUD(hud);header.append(hud);}
  }else {header.classList.add('home-topbar');header.append(controls);}
  root.append(header);
  const main=el('main','main');root.append(main);
  const speaker=btn('',()=>{audio.toggle();if(audio.muted)celebration.silence();updateSpeaker(speaker);if(!audio.muted)audio.click();},'speaker icon-button');updateSpeaker(speaker);root.append(speaker);
  const save=btn('↻',()=>persist(),'save-error icon-button');save.id='save-error';save.setAttribute('aria-label','Save failed. Retry');save.hidden=saved;root.append(save);return main;
}
function updateSpeaker(button){button.setAttribute('aria-label',audio.muted?'Turn sound on':'Turn sound off');button.setAttribute('aria-pressed',String(!audio.muted));button.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/>${audio.muted?'<path d="m16 9 6 6m0-6-6 6"/>':'<path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>'}</svg>`;}
function askParentPin(){
  if(managedBySitNStudy)return;
  const dialog=el('dialog','pin-dialog'),form=el('form','pin-form');form.method='dialog';
  const label=el('label','','Parent PIN');label.htmlFor='parent-pin';const input=el('input','pin-input');input.id='parent-pin';input.type='password';input.inputMode='numeric';input.pattern='[0-9]{4}';input.maxLength=4;input.autocomplete='off';input.required=true;
  const cancel=btn('×',()=>dialog.close(),'icon-button pin-cancel');cancel.setAttribute('aria-label','Cancel');
  const submit=el('button','button primary','→');submit.type='submit';submit.setAttribute('aria-label','Unlock parent view');
  form.append(label,input,submit,cancel);form.onsubmit=e=>{e.preventDefault();if(input.value==='1978'){dialog.close();parents();}else{input.value='';input.setAttribute('aria-invalid','true');input.setAttribute('aria-label','Incorrect PIN. Try again');input.focus();}};
  dialog.append(form);root.append(dialog);dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();input.focus();
}
function creditLink(text, url) {
  const link=el('a','',text);
  link.href=url;
  link.target='_blank';
  link.rel='noopener noreferrer';
  return link;
}
function homeBanner(){
  const animations=art.animations, profile=animations.characters[animations.selectedCharacter];
  const box=el('div','arena home-fight-banner');
  let asset;
  if (profile.hero) {
    const image=el('img','profile-image');
    image.src=profile.hero;
    image.alt=profile.name;
    image.fetchPriority='high';
    box.append(image);
  } else {
    const id=animations.nextHomeBanner(), image=animations.animationImage(id);
    asset=animations.library[id];
    box.style.backgroundImage=`url("${animations.bannerPoster(id)}")`;
    box.style.backgroundSize='contain';
    box.style.backgroundPosition='center';
    box.style.backgroundRepeat='no-repeat';
    image.fetchPriority='high';
    image.loading='eager';
    image.addEventListener('load',()=>{box.style.backgroundImage='none';},{once:true});
    box.append(image);
  }
  art.picker.createCharacterPicker(showMap,box);
  if (art.skin === 'street-fighter') return box;

  const figure=el('figure','profile-feature'), caption=el('figcaption','profile-caption');
  const title=el('h2','',profile.name), description=el('p','',profile.description);
  const actions=el('div','profile-actions');
  let panel;
  function showDetails(button,heading,content) {
    panel?.remove();
    panel=el('section','profile-panel');
    panel.setAttribute('aria-label',heading);
    const close=btn('×',dismiss,'profile-close');
    close.setAttribute('aria-label','Close '+heading);
    function dismiss(){
      panel.remove();
      panel=null;
      for(const child of box.children) child.inert=false;
      button.focus({preventScroll:true});
    }
    for(const child of box.children) child.inert=true;
    panel.onkeydown=event=>{
      if(event.key==='Escape'){event.preventDefault();dismiss();}
    };
    panel.append(close,el('h3','',heading),...content);
    box.append(panel);
    close.focus({preventScroll:true});
  }
  const about=btn('About',()=>showDetails(about,profile.name,[el('p','',profile.about || profile.description)]),'profile-action');
  about.setAttribute('aria-label','About '+profile.name);
  const credit=btn('Image credit',()=>{
    const content=[el('p','',profile.credit || '')];
    const source=asset?.page || profile.source;
    if(source) content.push(creditLink('Image source',source));
    if(profile.license) content.push(profile.licenseURL ? creditLink(profile.license,profile.licenseURL) : el('p','',profile.license));
    if(profile.changes) content.push(el('p','',profile.changes));
    showDetails(credit,'Image credit',content);
  },'profile-action');
  actions.append(about,credit);
  caption.append(title,description,actions);
  figure.append(box,caption);
  return figure;
}
function rewardBadge(module){if(managedBySitNStudy)return null;const prefix=`${campaign.id}:${module}${module==='bonus'?'':':'}`,award=state.rewards.filter(r=>module==='bonus'?r.id===prefix:r.id.startsWith(prefix)).at(-1);if(!award)return null;const badge=el('span','stage-earned',`+${award.coins} ◈`);badge.setAttribute('aria-label',`Last level reward: ${award.coins} coins`);return badge;}
function glove(){const image=art.animations.frozenPose(art.animations.slots.cleared);image.className='level-glove';return image;}
function showMap(){runGeneration++;busy=false;screen='map';audio.setCharacter(musicKey(art));audio.setScene('arena');root.dataset.music=audio.scene;const main=shell();
  main.append(el('h1','sr-only',campaign.title),homeBanner());
  const current=stageIndex(state),journey=el('section','journey');journey.setAttribute('aria-label','Exercise journey');
  campaign.exercises.forEach((x,i)=>{const e=state.exercises[i],complete=e.cleared===campaign.levels.length,card=el('article',complete?'stage complete':'stage');card.style.setProperty('--accent',x.color);
    const rune=art.animations.animationImage(pose(i),'stage-fighter');rune.setAttribute('aria-hidden','true');card.title=x.skill;
    card.append(rune,el('h2','',x.name));const earned=rewardBadge(x.id);if(earned)card.append(earned);
    const path=el('div','level-path');
    for(let level=0;level<campaign.levels.length;level++){
      const number=campaign.levelNumbers[level],done=levelDone(e,level);
      if(state.questionOrder){
        const choice=btn(String(number),()=>play(i,level),'level-choice');
        choice.disabled=!canPlay(state,i,level);
        choice.classList.toggle('cleared',done);
        choice.setAttribute('aria-label',`Level ${number}${done?' cleared':choice.disabled?' locked':''}`);
        path.append(choice);
      }else{
        const dot=el('span',done?'cleared':'');dot.append(glove());
        dot.setAttribute('aria-label',`Level ${number}${done?' cleared':''}`);path.append(dot);
      }
    }
    card.append(path);
    if(!complete && canPlay(state,i,firstOpenLevel(e))){
      const resume=e.stats.attempted>0;
      const start=btn('▶',()=>play(i),'button primary stage-play');
      start.setAttribute('aria-label',(resume?'Continue ':'Enter ')+x.name);card.append(start);
    }else{
      const mark=el('span','stage-state',complete?'✓':'🔒');
      mark.setAttribute('aria-label',complete?'Stage complete':'Stage locked');card.append(mark);
      card.classList.toggle('locked',!complete);
    }
    journey.append(card);
  });
  const bonus=el('article',`stage bonus ${current>=0?'locked':''}`);bonus.append(art.animations.animationImage(pose(campaign.exercises.length),'bonus-fighter'),el('h2','','Final showdown'));
  const bonusEarned=rewardBadge('bonus');if(bonusEarned)bonus.append(bonusEarned);
  if(current<0&&!state.bonus.done){const start=btn('▶',()=>play(),'button primary');start.setAttribute('aria-label','Enter bonus');bonus.append(start);}else{const mark=el('span','stage-state',state.bonus.done?'🏆':'🔒');mark.setAttribute('aria-label',state.bonus.done?'Champion · bonus cleared':'Locked');bonus.append(mark);}journey.append(bonus);main.append(journey);
  feedback=el('p','feedback');feedback.setAttribute('role','status');main.append(feedback);
}
async function fetchBatch(type,level,count){
  const module=campaign.exercises[type].quode;
    const response=await generateExercise(`/api/quodes/${encodeURIComponent(module)}/exercises`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({options:{'--count':count,'--difficulty':campaign.levels[level]}})});
    const data=await response.json();if(!response.ok||!data.questions?.length)throw Error(data.detail||'Question generation failed.');
    if(data.sessionId)fetch(`/api/exercises/${encodeURIComponent(data.sessionId)}`,{method:'DELETE'}).catch(()=>{});
    return data.questions;
}
function warmQuestions(){
  if(state.bonus.done)return;
  const firstOpen=stageIndex(state);
  if(firstOpen<0){
    state.bonus.streaks.forEach((n,i)=>{if(n<5)questions.warm(i,campaign.levels.length-1);});
    return;
  }
  const type=state.active.type;
  const stage=state.exercises[type].cleared<campaign.levels.length?type:firstOpen;
  const level=stage===type && !levelDone(state.exercises[stage],state.active.level)?state.active.level:firstOpenLevel(state.exercises[stage]);
  questions.warm(stage,level);
  if(level+1<campaign.levels.length)questions.warm(stage,level+1);
  else{
    const next=state.exercises.findIndex((exercise,i)=>i!==stage&&exercise.cleared<campaign.levels.length);
    if(next>=0)questions.warm(next,firstOpenLevel(state.exercises[next]));
  }
}
async function play(stage,requestedLevel){
  if(managedBySitNStudy&&!managedIntegration?.isReady()){message('Set assignment coin ranges in the Parent Portal to play.',true);return;}
  if(busy||state.bonus.done)return;busy=true;screen='play';
  const generation=runGeneration;
  try{
    if(stage!==undefined){
      const exercise=state.exercises[stage];
      requestedLevel ??= state.active?.type===stage && !state.active.resolved ? state.active.level :
        (exercise.lastLevel!=null && canPlay(state,stage,exercise.lastLevel) ? exercise.lastLevel : firstOpenLevel(exercise));
      selectStage(state,stage,requestedLevel);
      exercise.lastLevel=requestedLevel;
    }
    if(state.active?.resolved)state.active=null;
    if(!state.active){
      const type=stage??chooseType(state),level=stageIndex(state)<0?campaign.levels.length-1:requestedLevel??firstOpenLevel(state.exercises[type]);
      if(!questions.available(type,level)){const main=shell();const loader=el('div','loading-spinner');loader.setAttribute('role','progressbar');loader.setAttribute('aria-label','Loading question');main.append(loader);}
      const result=await questions.take(type,level);
      if(generation!==runGeneration)return;
      const entryId=`${campaign.exercises[type].id}:${level}:${stageIndex(state)<0}`;
      if((level>0||type>0||stageIndex(state)<0)&&!state.events.some(e=>e.type==='level-entered'&&e.entryId===entryId)){
        const introduction=art.animations.fighterCelebration('nextLevel',{duration:1400});
        if(!await introduction.finished||generation!==runGeneration)return;
        event(state,'level-entered',{entryId});
      }
      const exercise=state.exercises[type];
      if(!state.events.some(e=>e.type==='exercise-started'&&e.module===(stageIndex(state)<0?'bonus':exercise.id)))event(state,'exercise-started',{module:stageIndex(state)<0?'bonus':exercise.id});
      present(state,type,result.question,result.fingerprint,level);
    }else if(state.managedRewards){
      const a=state.active;
      event(state,'question-presented',{questionId:a.id,module:state.exercises[a.type].id,level:campaign.levelNumbers[a.level],
        bonus:a.bonus,helped:a.help,streakRuns:currentRuns(state,a),currentStreak:currentReportStreak(state,a)});
    }
    await persist();
    if(generation!==runGeneration)return;
    renderPlay();warmQuestions();
  }catch(error){if(generation!==runGeneration)return;const main=shell();main.append(el('h1','','The arena is taking a breather'),el('p','',error.message),btn('Try again',()=>play(stage,requestedLevel)));}finally{if(generation===runGeneration)busy=false;}
}
function renderHUD(container){
  container.replaceChildren();const a=state.active,count=a.bonus?state.bonus.streaks[a.type]:levelDone(state.exercises[a.type],a.level)?5:currentReportStreak(state,a);
  container.setAttribute('role','img');container.setAttribute('aria-label',`Streak: ${count} of 5`);
  for(let i=0;i<5;i++){
    const figure=el('span',`streak-figure ${i<count?'filled':'shadow'}`);
    const portrait=art.animations.questionPose?.(a.type,state.exercises[a.type].stats.attempted,i) ?? pose(a.type);
    figure.append(art.animations.frozenPose(portrait));
    container.append(figure);
  }
}
function renderPlay(){
  art.animations.preloadCelebrations();audio.setScene('piano');root.dataset.music=audio.scene;
  const main=shell(),a=state.active,x=campaign.exercises[a.type],hud=root.querySelector('.streak-hud');
  timeQuestion(a);
  main.classList.add('play-main');main.append(el('h1','sr-only',x.name));
  const questionHost=el('section','arcade-question');main.append(questionHost);
  let lastChecked=Boolean(a.answerState?.answers?.[0]?.checked);
  const finish=async result=>{
    if(!result.correct||!questionHost.isConnected)return;
    renderer?.setLocked(true);questionHost.classList.add('arcade-answer-resolved');busy=true;audio.duckMusic(true);
    const fight=art.animations.fighterCelebration('correct',{duration:3000});
    if(!await fight.finished||!questionHost.isConnected)return;
    audio.duckMusic(false);
    if(result.cleared){
      const finish=art.animations.fighterCelebration('streak',{duration:2400});
      if(!await finish.finished||!questionHost.isConnected)return;
      state.active=null;await persist();if(!questionHost.isConnected)return;busy=false;showMap();
    }else{state.active=null;await persist();if(!questionHost.isConnected)return;busy=false;await play(a.bonus?undefined:a.type,a.level);}
  };
  questionHost.addEventListener('click',event=>{
    const button=event.target.closest('button[data-teaching-launch]');
    if(button&&!button.disabled&&!a.resolved){if(a.timing)a.timing.helped=true;help(state);renderHUD(hud);persist();}
  },true);
  renderer=mountQuestionnaire(questionHost,{
    title:x.name,questions:[a.question],layoutControls:true,search:'?mode=learn&layout=single',manageURL:false,
    initialState:a.answerState,branding:{name:'See Maths',home:'/'},
    onStateChange:snapshot=>{
      if(state.active!==a||a.resolved)return;
      a.answerState=snapshot;
      const checked=Boolean(snapshot.answers[0]?.checked),freshCheck=checked&&!lastChecked;
      lastChecked=checked;
      let result;
      if(freshCheck){accrueTime();result=answer(state,Boolean(snapshot.answers[0].correct),snapshot.answers[0].value);if(result?.correct)stopClock();if(result?.cleared)recordClear(a);renderHUD(hud);}
      persist().then(ok=>{if(ok&&result)finish(result);});
    },
  });
  // Arcade owns advancement; the shared renderer owns answers and Help Me.
  feedback=el('p','feedback');feedback.setAttribute('role','status');main.append(feedback);
}
function parents(){screen='parent';const main=shell();main.append(el('p','eyebrow','PARENT VIEW'),el('h1','','The whole journey'),el('p','subhead',`${state.coins} coins earned · ${state.rewards.length} levels rewarded`));
  const wrap=el('div','report-wrap'),table=el('table','report');const head=el('tr');['Exercise','Fresh questions','Independent correct','Independent wrong','Using help','Accuracy','Current level','Cleared','Streak'].forEach(t=>head.append(el('th','',t)));const thead=el('thead');thead.append(head);table.append(thead);const tbody=el('tbody');
  function reportRow(name,s,current,cleared,streak){const tr=el('tr'),den=s.correct+s.wrong;[name,s.attempted,s.correct,s.wrong,s.helped,den?`${Math.round(s.correct/den*100)}%`:'—',current,cleared,streak].forEach((t,i)=>tr.append(el(i?'td':'th','',String(t))));tbody.append(tr);}
  state.exercises.forEach((e,i)=>reportRow(campaign.exercises[i].skill,e.stats,e.cleared===campaign.levels.length?'Complete':campaign.levelNumbers[e.lastLevel!=null && canPlay(state,i,e.lastLevel)?e.lastLevel:firstOpenLevel(e)],`${e.cleared}/${campaign.levels.length}`,e.levels?e.levels.map(l=>l.done?"✓":l.streak+"/5").join(" · "):`${e.streak}/5`));reportRow('Bonus showdown',state.bonus.stats,state.bonus.done?'Complete':`${campaign.levelNumbers.at(-1)} only`,state.bonus.done?'Complete':`${state.bonus.streaks.filter(n=>n===5).length}/${campaign.exercises.length} types`,state.bonus.streaks.map(n=>`${n}/5`).join(' · '));table.append(tbody);wrap.append(table);main.append(wrap);
  main.append(rewardEditor());
  feedback=el('p','feedback');feedback.setAttribute('role','status');main.append(feedback);
}
function rewardEditor(){
  const section=el('section','reward-editor');section.append(el('h2','','Coins'));
  const form=el('form','reward-form'),settings=rewardSettings(state),fields=[];
  function row(label,range,type){
    const line=el('div','reward-slider-row'),track=el('div','dual-range'),low=el('output','range-value'),high=el('output','range-value');line.setAttribute('role','group');line.setAttribute('aria-label',label);line.append(el('span','range-title',label),low,track,high);
    const inputs=['min','max'].map(bound=>{
      const output=bound==='min'?low:high,input=el('input');output.value=String(range[bound]);
      input.type='range';input.min='1';input.max=String(Math.max(20,range.max));input.step='1';input.value=range[bound];input.setAttribute('aria-label',`${label} ${bound==='min'?'minimum':'maximum'} coins`);
      input.oninput=()=>{output.value=input.value;const other=inputs[bound==='min'?1:0];if(bound==='min'&&Number(input.value)>Number(other.value)||bound==='max'&&Number(input.value)<Number(other.value)){other.value=input.value;other.dispatchEvent(new Event('input'));}paint();};
      track.append(input);return input;
    });
    function paint(){const limit=Number(inputs[0].max)-1;track.style.setProperty('--low',`${(Number(inputs[0].value)-1)/limit*100}%`);track.style.setProperty('--high',`${(Number(inputs[1].value)-1)/limit*100}%`);}
    let dragging;
    function valueAt(e){const box=track.getBoundingClientRect();return Math.round(1+Math.max(0,Math.min(1,(e.clientX-box.left-9)/Math.max(1,box.width-18)))*(Number(inputs[0].max)-1));}
    function move(e){if(!dragging)return;dragging.value=String(valueAt(e));dragging.dispatchEvent(new Event('input',{bubbles:true}));}
    track.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();const value=valueAt(e),a=Number(inputs[0].value),b=Number(inputs[1].value);dragging=inputs[Math.abs(value-a)<Math.abs(value-b)||a===b&&value<a?0:1];dragging.focus({preventScroll:true});track.setPointerCapture(e.pointerId);move(e);};
    track.onpointermove=move;track.onpointerup=track.onpointercancel=()=>{dragging=null;};paint();
    form.append(line);fields.push({type,inputs});
  }
  campaign.exercises.forEach((x,i)=>row(x.name,settings.standard[i],i));row('Final bonus',settings.bonus,-1);
  const save=el('button','button primary','Save');save.type='submit';const actions=el('div','reward-actions');actions.append(save);form.append(actions);
  form.onsubmit=async e=>{e.preventDefault();const replacement=structuredClone(settings);for(const field of fields){const [min,max]=field.inputs.map(input=>Number(input.value));const range={min,max};if(field.type<0)replacement.bonus=range;else replacement.standard[field.type]=range;}
    state.rewardSettings=replacement;if(await persist()){save.textContent='✓';setTimeout(()=>{if(save.isConnected)save.textContent='Save';},1200);}
  };section.append(form);return section;
}
try{
  campaign=globalThis.quodeArcadeCampaign;
  if(!campaign?.exercises.length||!campaign.levels.length)throw Error('Open Arcade from an exercise link.');
  if(host&&(!host.load||!host.save))throw Error('Sit-and-Study must supply load() and save() before starting the game.');
  let managedAdapter;
  if(managedBySitNStudy){
    managedAdapter=await new Promise(resolve=>{
      globalThis.quodeArcadeIntegration={connect:resolve};
      window.dispatchEvent(new Event('quode-arcade-ready'));
    });
    if(!/^[a-f0-9]{64}$/.test(managedAdapter.profileScope||''))throw Error('The child profile is unavailable. Reopen Arcade to continue.');
    globalThis.quodeArcadeManagedScope=managedAdapter.profileScope;
  }
  store=host||localStore(`quode-arcade:${campaign.id}`);
  const loaded=await store.load();state=loaded?validateState(loaded,campaign):freshState(campaign);
  if(host){
    if(state.activeMillis===undefined){
      state.activeMillis=(host.initialSeconds || 0)*1000;
      if(loaded){
        for(const exercise of state.exercises){
          const level=campaign.levelNumbers[exercise.cleared];
          if(state.events.some(e=>e.type==='question-presented' && e.module===exercise.id && e.level===level && !e.bonus)){
            exercise.unmeasuredLevels=[exercise.cleared];
          }
        }
      }
    }
    const suspend=()=>{accrueTime();tick=undefined;if(timedQuestion)void persist();};
    window.addEventListener('blur',suspend);
    window.addEventListener('pagehide',suspend);
    window.addEventListener('focus',updateClock);
    document.addEventListener('visibilitychange',()=>document.hidden?suspend():updateClock());
    setInterval(()=>{if(tick!==undefined)void persist(false);},15000);
  }
  if(managedBySitNStudy){
    state.managedRewards=false;
    managedIntegration=createSitNStudyIntegration({getState:()=>state,campaign,save:persist,onStatus:({ready,error})=>{
      let status=document.querySelector('#managed-wallet-status');
      if(!status){status=el('p','feedback');status.id='managed-wallet-status';status.setAttribute('role','status');root.append(status);}
      status.textContent=error;status.hidden=ready&&!error;
    },onReset:async resetId=>{
      state=resetManagedState(state,campaign,resetId);
      state.activeMillis=(host?.initialSeconds || 0)*1000;
      questions=createQuestionQueue({getState:()=>state,campaign,fetchBatch,save:persist});
      showMap();if(!await persist(false))throw Error('Could not save assignment progress.');
    }});
    globalThis.quodeArcadeIntegration={connect:managedIntegration.connect};
    managedIntegration.connect(managedAdapter);
    window.dispatchEvent(new Event('quode-arcade-ready'));
  }
  questions=createQuestionQueue({getState:()=>state,campaign,fetchBatch,save:persist});
  // Events retained in the save can be redelivered by a host; stable IDs make delivery idempotent.
  if(!host)sent=new Set(state.events.map(e=>e.id));
  showMap();managedIntegration?.status();await persist();
}catch(error){root.replaceChildren(el('main','fatal',error.message));}
