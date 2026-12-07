export const levelCount = state => state.levelCount || 5;
export const levelNumber = (state, index) => state.levelNumbers?.[index] ?? index+1;
export const uid = () => globalThis.crypto.randomUUID();
const stats = () => ({attempted:0, correct:0, wrong:0, helped:0});
export const levelDone = (exercise,level) => exercise.levels ? exercise.levels[level].done : level < exercise.cleared;
export const firstOpenLevel = exercise => exercise.levels ? exercise.levels.findIndex(level=>!level.done) : exercise.cleared;
export function canPlay(state,type,level) {
  const exercise=state.exercises[type];
  return !!exercise && Number.isInteger(level) && level>=0 && level<levelCount(state) &&
    !levelDone(exercise,level) && (state.questionOrder!=='sequential' || type===stageIndex(state) || exercise.previouslyOpen) &&
    (state.questionOrder==='any' || level===firstOpenLevel(exercise));
}
function levelProgress(state,active) {
  const exercise=state.exercises[active.type];
  return exercise.levels?.[active.level] ?? exercise;
}
function recordRun(state,active,value) {
  if (!Number.isInteger(value) || value < 1 || value > 5) return;
  const progress=active.bonus ? state.bonus : levelProgress(state,active);
  (progress.streakRuns ||= []).push(value);
}
export function currentRuns(state,active,completed=false) {
  const history=[...(active.bonus ? state.bonus : levelProgress(state,active)).streakRuns || []];
  if (active.bonus || state.exercises[active.type].levels) return history;
  const boundary=(completed ? history.slice(0,-1) : history).lastIndexOf(5);
  return history.slice(boundary+1);
}
// Older assignment saves kept the answer ledger but omitted ended streaks.
// Reconstruct only missing histories; never replace an already recorded history.
function restoreStreakHistory(state) {
  const histories=new Map(state.exercises.map(stage=>[stage.id,[]])), bonus=[], current=new Map(), presented=new Map();
  for (const entry of state.events) {
    if (entry.type==='question-presented') {presented.set(entry.questionId,entry);continue;}
    if (!['help-entered','question-answered'].includes(entry.type)) continue;
    const detail={...presented.get(entry.questionId),...entry};
    if (!histories.has(detail.module)) continue;
    const key=(detail.bonus ? 'bonus:' : '')+detail.module;
    let streak=current.get(key)||0;
    const history=detail.bonus ? bonus : histories.get(detail.module);
    if (detail.type==='help-entered' || (detail.independent && !detail.correct)) {
      if(streak>0)history.push(streak);streak=0;
    } else if(detail.independent && detail.correct) {
      streak++;if(streak===5){history.push(5);streak=0;}
    }
    current.set(key,streak);
  }
  for(const stage of state.exercises) stage.streakRuns ||= histories.get(stage.id);
  state.bonus.streakRuns ||= bonus;
}
export function rewardSettings(state){
  const settings=state.rewardSettings??={defaultsVersion:2,standard:state.exercises.map(()=>({min:5,max:10})),bonus:{min:10,max:20}};
  // Old saves had separate per-level settings. Keep the current level's range
  // when migrating to one range per exercise; earned coins are untouched.
  settings.standard=settings.standard.map((range,i)=>Array.isArray(range)?{...range[Math.min(state.exercises[i].cleared,levelCount(state)-1)]}:range);
  if((settings.defaultsVersion||1)<2){
    settings.standard=settings.standard.map(range=>range.min===10&&range.max===30?{min:5,max:10}:range);
    if(settings.bonus.min===30&&settings.bonus.max===90)settings.bonus={min:20,max:60};
    settings.defaultsVersion=2;
  }
  return settings;
}
export function rewardRange(state,type){return rewardSettings(state).standard[type];}
function awardLevel(state,active,correctCount){
  const {type,level,bonus,id:questionId}=active;
  const exercise=state.exercises[type],range=rewardRange(state,type);
  const run=state.managedRewards?`:run:${state.managedResetId || 'initial'}`:'';
  const rewardId=`${state.campaign}:${bonus?'bonus:':''}${exercise.id}:${level}${run}`;
  if(state.rewards.some(reward=>reward.id===rewardId))return 0;
  const coins=Math.min(range.max,Math.round(range.min*correctCount/5));
  state.coins+=coins;
  state.rewards.push({id:rewardId,coins,at:new Date().toISOString()});
  event(state,'reward-earned',{rewardId,ruleKey:state.managedRuleKeys?.[type] || exercise.id,coins,questionId,
    ...(bonus?{bonus:true,module:exercise.id,level:levelNumber(state,level)}:{})});
  return coins;
}
function awardBonusTopic(state,type){
  const module=state.exercises[type].id;
  const answers=state.events.filter(entry=>entry.type==='question-answered'&&entry.bonus&&entry.module===module&&entry.independent&&entry.correct);
  return awardLevel(state,{type,level:levelCount(state)-1,bonus:true,id:answers.at(-1)?.questionId},Math.max(5,answers.length));
}
export function reconcileBonusRewards(state){
  // Completed rounds from older players have already received their finale payout.
  if(state.bonus.done)return;
  state.bonus.streaks.forEach((count,type)=>{if(count===5)awardBonusTopic(state,type);});
}
export function freshState(campaign) {
  return {schema:1,campaign:campaign.id,questionOrder:campaign.questionOrder,attemptId:uid(),createdAt:Date.now(),levelCount:campaign.levels.length,levelNumbers:campaign.levelNumbers,coins:0,rewards:[],events:[],seen:[],active:null,
    rewardSettings:{defaultsVersion:2,standard:campaign.exercises.map(()=>({min:5,max:10})),bonus:{min:10,max:20}},
    exercises:campaign.exercises.map(x=>({id:x.id,...(campaign.questionOrder==='any' ? {levels:campaign.levels.map(()=>({done:false,streak:0,streakRuns:[]}))} : {}),cleared:0,streak:0,streakRuns:[],counts:campaign.levels.map(()=>0),stats:stats()})),
    bonus:{done:false,streaks:campaign.exercises.map(()=>0),streakRuns:[],correct:0,stats:stats()}};
}
export function stageIndex(state) { return state.exercises.findIndex(x=>x.cleared<levelCount(state)); }
// Earlier saves keep their in-flight question in active until the first switch.
export function selectStage(state,type,level=firstOpenLevel(state.exercises[type])){
  if(!canPlay(state,type,level))throw Error('This level is locked or complete.');
  const active=state.active;
  if(active && !active.resolved && active.type===type && active.level===level)return;
  if(active && !active.resolved && !active.bonus)levelProgress(state,active).pausedQuestion=active;
  const exercise=levelProgress(state,{type,level});
  state.active=exercise.pausedQuestion ?? null;
  delete exercise.pausedQuestion;
}
export function chooseType(state) {
  const stage=stageIndex(state);
  if(stage>=0)return stage;
  const open=state.bonus.streaks.map((n,i)=>n<5?i:-1).filter(i=>i>=0);
  const candidates=open.filter(i=>i!==state.lastType);
  const pool=candidates.length?candidates:open;
  return pool[Math.floor(Math.random()*pool.length)];
}
export function event(state,type,payload={}) {
  const entry={id:uid(),type,at:new Date().toISOString(),campaign:state.campaign,...(state.managedRewards?{managed:true,profileScope:state.managedRewardScope,runId:state.managedResetId||'initial'}:{}),...payload};
  state.events.push(entry); return entry;
}
export function present(state,type,question,fingerprint,level=firstOpenLevel(state.exercises[type])) {
  const bonus=stageIndex(state)<0;
  if(!bonus && !canPlay(state,type,level))throw Error('This level is locked or complete.');
  state.active={id:uid(),type,level:bonus?levelCount(state)-1:level,bonus,question,first:null,help:false,resolved:false};
  state.lastType=type;state.seen.push(fingerprint);
  state.exercises[type].stats.attempted++;
  if(bonus)state.bonus.stats.attempted++;
  return event(state,'question-presented',{questionId:state.active.id,module:state.exercises[type].id,level:levelNumber(state,state.active.level),bonus,streakRuns:currentRuns(state,state.active),currentStreak:currentReportStreak(state)});
}
export function currentReportStreak(state, active=state.active) {
  return active.bonus ? Math.max(0,...state.bonus.streaks.filter(value=>value<5)) : levelProgress(state,active).streak;
}
export function help(state) {
  const a=state.active;if(!a||a.resolved||a.help)return null;
  a.help=true;state.exercises[a.type].stats.helped++;
  recordRun(state,a,a.bonus ? state.bonus.streaks[a.type] : levelProgress(state,a).streak);
  if(a.bonus){state.bonus.stats.helped++;state.bonus.streaks[a.type]=0;}
  else levelProgress(state,a).streak=0;
  return event(state,'help-entered',{questionId:a.id,module:state.exercises[a.type].id,level:levelNumber(state,a.level),bonus:a.bonus,helped:true,streakRuns:currentRuns(state,a),currentStreak:currentReportStreak(state,a)});
}
export function answer(state,correct,value) {
  const a=state.active;if(!a||a.resolved)return null;
  const exercise=state.exercises[a.type],independent=a.first===null&&!a.help;
  const progress=levelProgress(state,a);
  if(a.first===null)a.first=correct;
  if(independent){
    exercise.stats[correct?'correct':'wrong']++;
    if(a.bonus)state.bonus.stats[correct?'correct':'wrong']++;
    if(correct){
      if(a.bonus){state.bonus.correct++;state.bonus.streaks[a.type]++;}
      else {progress.streak++;exercise.counts[a.level]++;}
    }else {
      recordRun(state,a,a.bonus ? state.bonus.streaks[a.type] : progress.streak);
      if(a.bonus)state.bonus.streaks[a.type]=0;else progress.streak=0;
    }
  }
  if(correct)a.resolved=true;
  const result={correct,independent,reward:0,cleared:false};
  if(correct&&independent){
    if(a.bonus&&state.bonus.streaks[a.type]===5){
      recordRun(state,a,5);
      state.bonus.done=state.bonus.streaks.every(n=>n===5);
      result.cleared=state.bonus.done;
    }else if(!a.bonus&&progress.streak===5){
      recordRun(state,a,5);
      if(exercise.levels)progress.done=true;
      exercise.cleared++;progress.streak=0;result.cleared=true;
      result.reward=awardLevel(state,a,exercise.counts[a.level]);
    }
  }
  const streakRuns=currentRuns(state,a,result.cleared);
  const reportStreak=currentReportStreak(state,a);
  const stageCompleted=result.cleared&&(a.bonus||exercise.cleared===levelCount(state));
  event(state,'question-answered',{questionId:a.id,module:exercise.id,level:levelNumber(state,a.level),bonus:a.bonus,...(result.cleared?{stageCompleted}:{}),correct,independent,helped:a.help,streakRuns,currentStreak:reportStreak===5 ? 0 : reportStreak,value});
  if(correct&&independent&&a.bonus&&state.bonus.streaks[a.type]===5)result.reward=awardBonusTopic(state,a.type);
  if(result.cleared)event(state,'level-completed',{module:exercise.id,level:levelNumber(state,a.level),bonus:a.bonus,stageCompleted,coins:result.reward,streakRuns,currentStreak:0});
  if(stageCompleted)event(state,'exercise-ended',{module:a.bonus?'bonus':exercise.id,completed:true,streakRuns});
  return result;
}
export function localStore(key) {
  return {async load(){const raw=localStorage.getItem(key);return raw?JSON.parse(raw):null;},async save(state){localStorage.setItem(key,JSON.stringify(state));}};
}
export function validateState(state,campaign) {
  if(!state||state.schema!==1||state.campaign!==campaign.id||state.levelCount!==campaign.levels.length||state.exercises?.length!==campaign.exercises.length||!Array.isArray(state.events)||!Array.isArray(state.rewards)||!Array.isArray(state.seen)||!state.bonus)throw Error('This save is not compatible with this campaign. Your saved data has been preserved.');
  restoreStreakHistory(state);
  campaign.exercises.forEach((x,i)=>{const e=state.exercises[i];if(e.id!==x.id||!Number.isInteger(e.cleared)||e.cleared<0||e.cleared>campaign.levels.length||!Number.isInteger(e.streak)||e.streak<0||e.streak>4||e.counts?.length!==campaign.levels.length)throw Error('The saved progress is invalid. Your data has been preserved.');});
  // An older installed player may already have worked on a newly created exercise.
  if (!state.questionOrder && campaign.questionOrder) {
    state.questionOrder=campaign.questionOrder;
    for (const exercise of state.exercises) {
      if (state.questionOrder==='sequential') {
        exercise.previouslyOpen=exercise.stats.attempted>0;
        continue;
      }
      let runs=[...exercise.streakRuns];
      exercise.levels=campaign.levels.map((_,level)=>{
        const done=level<exercise.cleared;
        const length=done ? runs.indexOf(5)+1 : level===exercise.cleared ? runs.length : 0;
        const progress={done,streak:level===exercise.cleared?exercise.streak:0,streakRuns:runs.splice(0,length)};
        if(exercise.pausedQuestion?.level===level)progress.pausedQuestion=exercise.pausedQuestion;
        return progress;
      });
      delete exercise.pausedQuestion;
    }
  }
  if(state.rewardSettings){
    const settings=state.rewardSettings,valid=r=>r&&Number.isInteger(r.min)&&Number.isInteger(r.max)&&r.min>=1&&r.max>=r.min&&r.max<=9999;
    if(settings.standard?.length!==campaign.exercises.length||!settings.standard.every(range=>Array.isArray(range)?range.length===5&&range.every(valid):valid(range))||!valid(settings.bonus))throw Error('The saved coin settings are invalid. Your data has been preserved.');
  }
  return state;
}
