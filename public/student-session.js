import {sharedStudentIdentity,bindStudentAttempt,ensureStudentAttempt,nextStudentRevision} from './student-identity.js?v=1';
import { getAttempt } from '/runtime/seemaths-attempts.js';
import { questionOutcomes, mergeQuestionOutcomes } from './progress-outcomes.js?v=2';

const parameters = new URLSearchParams(location.search);
const creatorPreview = parameters.get('creator') === '1' && window.parent !== window;
const prefix = creatorPreview ? 'seemaths.assignments.creator.v1.' : 'seemaths.assignments.student.v1.';
const identityScope = id => creatorPreview ? 'creator:' + id : id;
const uuid = /^[a-f0-9-]{36}$/i;
const displayNumber = n => String(n).padStart(2, '0');
let badge, messageTimer, pendingMessage;
function notice(text) {
  let message = document.querySelector('.seemaths-student-message');
  if (!message) { message = document.createElement('p'); message.className = 'seemaths-student-message'; message.setAttribute('role', 'status'); document.body.append(message); }
  message.textContent = text; message.hidden = false;
  clearTimeout(messageTimer); messageTimer = setTimeout(() => message.hidden = true, 4500);
}
function read(id) { try { return JSON.parse(localStorage.getItem(prefix + id) || sessionStorage.getItem(prefix + id)); } catch { return null; } }
export function saveStudentSession(session) {
  try {
    const previous=JSON.parse(localStorage.getItem(prefix+session.assignmentId) || 'null');
    if(previous?.key===session.key){
      const tracking=session.tracking ||= {};
      for(const [index,old] of Object.entries(previous.tracking || {})){
        const detail=tracking[index] ||= {};
        detail.checks=Math.max(detail.checks || 0,old.checks || 0);
        detail.helped=Boolean(detail.helped || old.helped);detail.skipped=Boolean(detail.skipped || old.skipped);
      }
      if (session.recipe?.mode !== 'exam') {
        session.answers=mergeQuestionOutcomes(previous.answers || previous.pending?.answers,session.answers || session.pending?.answers);
        session.trackedSeconds=Math.max(session.trackedSeconds || 0,previous.trackedSeconds || 0);
        session.activeSeconds=Math.max(session.activeSeconds || 0,previous.activeSeconds || 0);
      } else if (previous.completedAt && !session.completedAt) {
        return true;
      }
    }
    const value=JSON.stringify(session);localStorage.setItem(prefix+session.assignmentId,value);sessionStorage.setItem(prefix+session.assignmentId,value);return true;
  } catch { return false; }
}

async function request(path, {method = 'GET', body, key} = {}) {
  const response = await fetch(path, {method, keepalive:method==='PUT', cache:'no-store', signal:AbortSignal.timeout(12000), headers:{...(body ? {'Content-Type':'application/json'} : {}),...(key ? {Authorization:`Bearer ${key}`} : {})}, ...(body ? {body:JSON.stringify(body)} : {})});
  const value = await response.json();
  if (!response.ok) { const error = new Error(typeof value.detail === 'string' ? value.detail : 'Progress sharing is unavailable.'); error.status = response.status; throw error; }
  return value;
}
function installBadge(session) {
  if (badge) badge.remove();
  badge = document.createElement('button'); badge.type = 'button'; badge.className = 'seemaths-student-id';
  const label = document.createElement('span'); label.textContent = 'Student Id';
  const number = document.createElement('strong'); number.textContent = session?.number != null ? displayNumber(session.number) : '—';
  badge.append(label, number); badge.title = session?.number != null ? 'Copy Student Id' : 'Student Id is unavailable';
  badge.setAttribute('aria-label', session?.number != null ? `Student Id ${displayNumber(session.number)}. Click to copy.` : 'Student Id unavailable');
  badge.onclick = async () => {
    if (session?.number == null) { notice(pendingMessage || 'Connect to the internet to get your Student Id.'); return; }
    const text = displayNumber(session.number);
    try { await navigator.clipboard.writeText(text); notice(`Student Id ${text} copied`); }
    catch {
      const field = document.createElement('textarea'); field.value = text; field.setAttribute('aria-label','Student Id to copy'); document.body.append(field); field.select();
      const copied = document.execCommand('copy'); field.remove(); notice(copied ? `Student Id ${text} copied` : `Your Student Id is ${text}`);
    }
  };
  function mount() { const header = document.querySelector('#game > .topbar, .paper-heading-with-layout'); if (header && !header.contains(badge)) header.append(badge); }
  mount(); const observer = new MutationObserver(mount); observer.observe(document.body, {childList:true,subtree:true});
  window.addEventListener('pagehide', () => observer.disconnect(), {once:true});
}
function recipeFromURL() {
  const arcadeSkin = parameters.get('arcadeSkin');
  return {...(parameters.get('player') === 'arcade' && arcadeSkin ? {arcadeSkin} : {}),...(parameters.has('questionOrder') ? {questionOrder:parameters.get('questionOrder')} : {}),topic:parameters.get('topic') || 'random', mode:parameters.get('mode') || 'practice', player:parameters.get('player') || 'standard', count:Number(parameters.get('count') || 10),levelMin:Number(parameters.get('levelMin') || 1),levelMax:Number(parameters.get('levelMax') || 5),minutes:Number(parameters.get('minutes') || 30), ...(parameters.has('blueprint') ? {blueprint:parameters.get('blueprint')} : {})};
}
export function draftIsLocal(student) {
  return student?.draft && !JSON.parse(sessionStorage.getItem('seemaths.draft.'+student.assignmentId) || '{}').published;
}
function examSnapshot(attempt) {
  if (!attempt?.startedAt) return null;
  const completed = Boolean(attempt.result);
  const answers = completed ? questionOutcomes(attempt) : [];
  const attempted = completed ? answers.length : (attempt.state?.answers || [])
    .filter(answer => String(answer?.value ?? '').trim()).length;
  const activeSeconds = Math.max(0, Math.min(attempt.recipe.minutes * 60,
    Math.floor(((attempt.result?.completedAt ?? Date.now()) - attempt.startedAt) / 1000)));
  return {answers, completed, activeSeconds, attemptId:attempt.id,
    exam:{startedAt:Math.floor(attempt.startedAt / 1000), attempted}};
}

export async function snapshotDraft(id,recipe) {
  const session = JSON.parse(localStorage.getItem('seemaths.assignments.creator.v1.'+id) || '{}');
  const attempt = await getAttempt(id);
  if (recipe.mode === 'exam') {
    const snapshot = examSnapshot(attempt) || {answers:[], completed:false, activeSeconds:0, attemptId:id};
    return {progress:{...snapshot, revision:1}, checkpoints:[]};
  }
  const answers = attempt ? mergeQuestionOutcomes(session.answers,questionOutcomes(attempt,{...session.tracking,...attempt.tracking})) : session.answers || [];
  const state = recipe.player==='arcade' && JSON.parse(localStorage.getItem('seemaths.arcade:'+id+':'+id) || 'null');
  return {progress:{answers,attemptId:id,revision:Math.max(1,session.revision||0),activeSeconds:Math.min(604800,Math.floor(session.trackedSeconds||0)),
    completed:Boolean(attempt?.result || (recipe.player!=='arcade' && recipe.mode==='practice' && answers.length===recipe.count && answers.every(a=>a.correct===true || a.skipped)))},
    checkpoints:Object.values(state?.checkpoints || {}).map(cp=>({...cp,attemptId:id}))};
}
const isDocument = mode => ['workbook','solutions'].includes(mode);

function openDocument(url, id, title) {
  url.searchParams.set('attempt', id);
  if (title) url.searchParams.set('title', title);
  else url.searchParams.delete('title');
  history.replaceState(null, '', url);
}

export async function prepareStudent() {
  let session, assignment, assignmentId = parameters.get('assignment');
  if (creatorPreview && parameters.has('draft')) {
    const id=parameters.get('draft'), draft=JSON.parse(sessionStorage.getItem('seemaths.draft.'+id) || 'null');
    if (!draft) throw new Error('Reopen this draft from the exercise builder.');
    if (isDocument(draft.recipe.mode)) {
      openDocument(new URL(location.href), id, draft.title);
      return null;
    }
    const recipe={...draft.recipe,questionOrder:'any'};
    const session={revision:0,...read(id),id,assignmentId:id,draft:true,key:draft.key,number:0,sharedAttemptId:id,recipe,title:draft.title,expiresAt:Math.floor(Date.now()/1000)+3*86400};
    if(recipe.player!=='arcade') await ensureStudentAttempt(id,recipe);
    const url=new URL(location.href);
    url.searchParams.set('attempt',id);url.searchParams.set('questionOrder','any');
    history.replaceState(null,'',url);
    saveStudentSession(session); installBadge(session);
    return session;
  }
  const reporting = !isDocument(parameters.get('mode'));
  if (!reporting && !assignmentId) return null;
  try {
    session = assignmentId ? read(assignmentId) : null;
    const recipe = recipeFromURL();
    if (!assignmentId && recipe.player === 'arcade') {
      const {selectStages} = await import('/assignment-arcade/campaign.js');
      recipe.stages = await selectStages(recipe);
    }
    const resolvedExercise = globalThis.seemathsResolvedExercise;
    assignment = resolvedExercise && resolvedExercise.id === assignmentId
      ? resolvedExercise
      : assignmentId && uuid.test(assignmentId)
        ? await request(`/api/assignments/${assignmentId}`)
        : await request('/api/assignments/resolve', {method:'POST',body:recipe});
    assignmentId = assignment.id;
    // Explicit exercise settings are authoritative; students cannot alter a shared recipe.
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(assignment.recipe)) if (value != null && key !== 'stages') url.searchParams.set(key, value);
    url.searchParams.set('player', assignment.recipe.player || 'standard');
    url.searchParams.set('assignment', assignmentId);
    url.searchParams.delete('teacher');
    if (isDocument(assignment.recipe.mode)) {
      openDocument(url, assignmentId, assignment.title);
      return null;
    }
    session = read(assignmentId);
    const fragment = new URLSearchParams(location.hash.slice(1));
    let restoring=false;
    if (uuid.test(fragment.get('student') || '') && /^[A-Za-z0-9_-]{43,86}$/.test(fragment.get('key') || '')) {
      const restored = await request(`/api/assignments/${assignmentId}/students/${fragment.get('student')}`, {key:fragment.get('key')});
      session = {...restored, key:fragment.get('key'), assignmentId};
      url.hash = '';restoring=true;
    }
    const previewKey = creatorPreview && sessionStorage.getItem('seemaths.creator.key.' + assignmentId);
    if (creatorPreview && !previewKey) throw new Error('Reopen the preview from the exercise builder.');
    const identity=await sharedStudentIdentity(identityScope(assignmentId),{key:previewKey || session?.key,attemptId:session?.attemptId || session?.sharedAttemptId,expiresAt:assignment.expiresAt,replace:restoring});
    if(session?.key!==identity.key) session={assignmentId,key:identity.key};
    session={...session,assignmentId,key:identity.key};
    if(!saveStudentSession(session)) throw new Error('Enable browser storage to keep your Student Id.');
    const joined = await request(`/api/assignments/${assignmentId}/join`, {method:'POST',body:{credential:session.key}});
    if (creatorPreview && joined.number !== 0) throw new Error('Creator identity unavailable.');
    if (creatorPreview) {
      assignment.recipe = {...assignment.recipe, questionOrder:'any'};
      url.searchParams.set('questionOrder','any');
    }
    session = {...session,...joined,assignmentId,title:assignment.title,recipe:assignment.recipe,expiresAt:joined.expiresAt ?? assignment.expiresAt};
    // Reserve one local attempt before either tab starts generating questions.
    session.sharedAttemptId=joined.attemptId || identity.attemptId;
    await bindStudentAttempt(identityScope(assignmentId),session.key,session.sharedAttemptId);
    if(assignment.recipe.player!=='arcade') {
      const recipe = assignment.recipe.mode === 'exam' ? {...assignment.recipe,questionOrder:'any'} : assignment.recipe;
      await ensureStudentAttempt(session.sharedAttemptId,recipe);
    }
    url.searchParams.set('attempt',session.sharedAttemptId);
    history.replaceState(null,'',url);
    if (!saveStudentSession(session)) notice('Keep this browser open: your Student Id could not be saved.');
    installBadge(session);
    return session;
  } catch (error) {
    session = assignmentId ? read(assignmentId) : null;
    // An authoritative expiry/deletion must not become untracked local play.
    // Cached, unexpired sessions still work through temporary network outages.
    if (assignmentId && [404,410].includes(error.status)) {
      localStorage.removeItem(prefix+assignmentId);
      sessionStorage.removeItem(prefix+assignmentId);
      throw error;
    }
    if (assignmentId && error.status===409) throw error;
    const expiresAt = assignment?.expiresAt ?? session?.expiresAt;
    if (expiresAt && expiresAt <= Date.now()/1000) {
      const expired = new Error('This exercise has expired. Ask for a new exercise link.');
      expired.status = 410; throw expired;
    }
    if (assignmentId && !session?.expiresAt) {
      const unavailable = new Error('Connect to the internet to check this exercise, then try again.');
      unavailable.status = 503; throw unavailable;
    }
    if (!reporting) return null;
    if (session?.id && assignment) {
      // A failed join does not make the cached session's recipe authoritative.
      session = {...session, recipe:assignment.recipe, title:assignment.title, expiresAt:assignment.expiresAt};
      saveStudentSession(session);
    }
    pendingMessage = error.message;
    installBadge(session);
    // Keep previously allocated numbers visible offline; do not invent numbers.
    if (session?.number == null) setTimeout(() => notice(error.message), 1200);
    return session?.id ? session : null;
  }
}
let unavailableExercise = false;
export function endUnavailableExercise(session, status) {
  if (unavailableExercise) return;
  unavailableExercise = true;
  session.pending = null;
  try { localStorage.removeItem(prefix + session.assignmentId); sessionStorage.removeItem(prefix + session.assignmentId); } catch {}
  const overlay = document.createElement('section');
  overlay.className = 'exercise-ended-overlay'; overlay.tabIndex = -1;
  overlay.setAttribute('role', 'alertdialog'); overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'exercise-ended-title');
  overlay.setAttribute('aria-describedby', 'exercise-ended-countdown');
  const heading = document.createElement('h1'); heading.id = 'exercise-ended-title';
  heading.textContent = status === 410 ? 'This exercise has expired.' : 'This exercise has been deleted.';
  const countdown = document.createElement('p'); countdown.id = 'exercise-ended-countdown';
  countdown.setAttribute('role', 'status'); countdown.setAttribute('aria-live', 'polite');
  overlay.append(heading, countdown);
  for (const child of document.body.children) child.inert = true;
  document.body.append(overlay); overlay.focus();
  const deadline = Date.now() + 10000;
  function tick() {
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    countdown.textContent = `Returning to PIN entry in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}…`;
    if (seconds) { setTimeout(tick, Math.min(1000, Math.max(1, deadline - Date.now()))); return; }
    const arcade = session.recipe?.player === 'arcade' || parameters.get('player') === 'arcade';
    const base = document.documentElement.dataset.exerciseBase;
    const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(location.hostname);
    const target = base || (local && arcade ? '/' + 'arcade-player/' : local ? '/?player=standard'
      : ['arcade.seemaths.org','player.seemaths.org'].includes(location.hostname) ? '/'
      : `https://${arcade ? 'arcade' : 'player'}.seemaths.org/`);
    location.replace(target);
  }
  tick();
}

function watchExamProgress(session) {
  const interval = ({15:300, 30:450}[session.recipe.minutes] || 900) * 1000;
  let timer, busy = false, rerun = false, stopped = false;
  const schedule = delay => {
    clearTimeout(timer);
    if (!stopped && !session.completedAt) timer = setTimeout(sync, delay);
  };

  async function sync() {
    if (stopped || session.completedAt || draftIsLocal(session)) return;
    if (busy) { rerun = true; return; }
    busy = true;
    clearTimeout(timer);
    try {
      const saved = read(session.assignmentId);
      if (saved?.key === session.key && (saved.completedAt || saved.revision >= session.revision)) {
        Object.assign(session, saved);
      }
      if (session.completedAt) return;
      const attempt = await getAttempt(session.sharedAttemptId);
      const snapshot = examSnapshot(attempt);
      if (!snapshot) return;
      const elapsed = snapshot.activeSeconds * 1000;
      const due = !session.examStartedAt ||
        (elapsed < session.recipe.minutes * 60000 && Math.floor(elapsed / interval) > Math.floor((session.activeSeconds || 0) * 1000 / interval));
      if (snapshot.completed || due) {
        if (navigator.onLine === false) {
          if (Date.now() / 1000 >= session.expiresAt) {
            stopped = true;
            endUnavailableExercise(session, 410);
          }
          return;
        }
        const revision = await nextStudentRevision(identityScope(session.assignmentId), session.key, session.revision,
          {expiresAt:session.expiresAt, attemptId:attempt.id});
        const result = await request(`/api/assignments/${session.assignmentId}/students/${session.id}`,
          {method:'PUT', key:session.key, body:{...snapshot, revision}});
        // Use the persisted interval and completion state from the server.
        Object.assign(session, result);
        saveStudentSession(session);
      }
      if (!snapshot.completed && !session.completedAt) {
        const next = attempt.startedAt + (Math.floor(elapsed / interval) + 1) * interval;
        if (next < attempt.deadline) schedule(Math.max(100, next - Date.now()));
      }
    } catch (error) {
      if ([404,410].includes(error.status)) {
        stopped = true;
        endUnavailableExercise(session, error.status);
      } else if ([403,409,422].includes(error.status)) {
        stopped = true;
        notice(error.message);
      } else {
        schedule(15000);
      }
    } finally {
      busy = false;
      if (rerun) { rerun = false; queueMicrotask(sync); }
    }
  }
  const onSaved = ({detail}) => {
    if (detail?.id === session.sharedAttemptId && detail.examStarted && (!session.examStartedAt || detail.completed)) sync();
  };
  window.addEventListener('seemaths:attempt-saved', onSaved);
  window.addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  sync();
}

export function watchProgress(session) {
  if (!session?.id) return;
  if (session.recipe?.mode === 'exam') return watchExamProgress(session);
  let rerun = false;
  let busy = false, signature = '', stopped = false, lastAttempt;
  let lastTick = performance.now(), wasVisible = !document.hidden;
  let activeSeconds = Math.max(session.activeSeconds || 0, session.trackedSeconds || 0);
  const tracking = session.tracking || Object.fromEntries((session.answers || []).map(a => [a.index-1,{helped:a.helped,checks:a.checks || 0,skipped:a.skipped}]));
  function accrue() {
    const now=performance.now();
    if (wasVisible && !session.completedAt) activeSeconds+=Math.max(0,(now-lastTick)/1000);
    lastTick=now;wasVisible=!document.hidden;
    session.trackedSeconds=activeSeconds;session.tracking=tracking;
  }
  function currentIndex(target) {
    const card=target?.closest?.('.paper-question');
    const cards=[...document.querySelectorAll('#app .paper-grid > .paper-question, #app .paper-grid > .paper-question-pending')];
    if(card && cards.includes(card)) return cards.indexOf(card);
    const dot=document.querySelector('.paper-dot[aria-current="step"]');
    return dot ? Math.max(0,Number(dot.textContent)-1) : (lastAttempt?.state?.current || 0);
  }
  function interaction(event) {
    if (stopped || session.completedAt) return;
    const button=event.target.closest?.('button');
    if(!button || button.disabled) return;
    const label=(button.getAttribute('aria-label') || button.textContent).trim();
    if(!/^Help Me$|^Check answer$|^(?:Next|Previous)(?: Question)?$|^Go to question [0-9]+$|^Submit(?: exam)?$/i.test(label)) return;
    const index=currentIndex(event.target), detail=tracking[index] ||= {};
    if (/^Help Me$/i.test(label)) detail.helped=true;
    if (/^Check answer$/i.test(label)) {detail.checks=Math.min(999,(detail.checks || 0)+1);detail.skipped=false;}
    if (/^(?:Next|Previous)(?: Question)?$|^Go to question [0-9]+$/i.test(label)) {
      const destination=/^Go to question ([0-9]+)$/i.exec(label);
      if (!destination || Number(destination[1])-1!==index) {
        const answer=lastAttempt?.state?.answers?.[index];
        if (!session.recipe?.questionOrder && !answer?.correct) detail.skipped=true;
      }
    }
    accrue();saveStudentSession(session);
    if(!/^Check answer$|^Submit(?: exam)?$/i.test(label)) queueMicrotask(()=>sync(true));
  }
  async function sync(forceTime=false, leaving=false) {
    if (stopped) return;
    accrue();
    if (busy) { rerun=true; return; }
    if (!draftIsLocal(session) && navigator.onLine === false && Date.now()/1000 >= session.expiresAt) { stopped=true;endUnavailableExercise(session,410);return; }
    busy=true;
    try {
      if (!draftIsLocal(session) && Date.now()/1000 >= session.expiresAt) {
        const live=await request('/api/assignments/'+session.assignmentId);
        session.expiresAt=live.expiresAt;
        saveStudentSession(session);
      }
      const attemptId=new URLSearchParams(location.search).get('attempt') || session.sharedAttemptId;
      const attempt=attemptId && await getAttempt(attemptId);
      if(attempt) {
        lastAttempt=attempt;
        let answers=mergeQuestionOutcomes(read(session.assignmentId)?.answers,questionOutcomes(attempt,{...tracking,...attempt.tracking}));
        const completed=Boolean(attempt.result) || (attempt.recipe.player!=='arcade' && attempt.recipe.mode==='practice' && answers.length===attempt.recipe.count && answers.every(a => a.correct===true || a.skipped));
        const snapshot={answers,completed,attemptId:attempt.id,activeSeconds:Math.min(604800,Math.floor(activeSeconds))};
        const next=JSON.stringify({answers,completed,attemptId:attempt.id});
        if((next!==signature || forceTime) && !session.completedAt) {
          const timeOnly=leaving && next===signature && !session.pending;
          session.revision=await nextStudentRevision(identityScope(session.assignmentId),session.key,Math.max(session.revision || 0,session.pending?.revision || 0),{expiresAt:session.expiresAt,attemptId:attempt.id});signature=next;
          answers=mergeQuestionOutcomes(read(session.assignmentId)?.answers,answers);
          session.answers=answers;session.pending={...snapshot,...(timeOnly ? {timeOnly:true} : {}),answers,revision:session.revision};saveStudentSession(session);
        }
      }
      if(session.pending && navigator.onLine && !draftIsLocal(session)) {
        const result=await request(`/api/assignments/${session.assignmentId}/students/${session.id}`,{method:'PUT',key:session.key,body:session.pending});
        session.expiresAt=result.expiresAt ?? session.expiresAt;
        session.pending=null;session.answers=mergeQuestionOutcomes(session.answers,result.answers);session.revision=Math.max(session.revision || 0,result.revision || 0);session.updatedAt=result.updatedAt;session.completedAt=result.completedAt;session.activeSeconds=result.activeSeconds;saveStudentSession(session);
      }
    } catch(error) {
      if([404,410].includes(error.status)){stopped=true;endUnavailableExercise(session,error.status);}
      else if([403,409].includes(error.status)){stopped=true;notice(error.message);}
    } finally {busy=false;if(rerun){rerun=false;queueMicrotask(sync);}}
  }
  document.addEventListener('click',interaction,true);
  const onSaved=()=>sync();
  const onOnline=()=>sync();
  window.addEventListener('seemaths:attempt-saved',onSaved);
  window.addEventListener('online',onOnline);
  document.addEventListener('visibilitychange',()=>{if(stopped)return;accrue();saveStudentSession(session);if(document.hidden)sync(true,true);});
  window.addEventListener('pagehide',()=>{if(!stopped){accrue();saveStudentSession(session);sync(true,true);}window.removeEventListener('seemaths:attempt-saved',onSaved);window.removeEventListener('online',onOnline);document.removeEventListener('click',interaction,true);},{once:true});
  sync();
}
