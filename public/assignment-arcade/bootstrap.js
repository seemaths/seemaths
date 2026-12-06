import {prefetchQuodes,arcadeAssetRoots} from '/offline-downloads.js';
import {campaignFromRecipe, progressAttempt} from './campaign.js';
import {levelUploader,managedProgressStore} from './checkpoints.js';
import {putAttempt} from '/runtime/seemaths-attempts.js';
import {draftIsLocal,watchProgress,endUnavailableExercise,saveStudentSession} from '/student-session.js?v=19';

function stylesheet(href) {
  return new Promise((resolve,reject)=>{
    const link=document.createElement('link');link.rel='stylesheet';link.href=href;
    link.onload=resolve;link.onerror=()=>reject(new Error('Arcade could not load. Please reload.'));document.head.append(link);
  });
}

export async function startArcade(student) {
  const root=document.querySelector('#app');
  try {
    if (!student?.recipe) throw new Error('Connect to the internet to open this Arcade exercise.');
    const campaign=campaignFromRecipe(student.recipe, `assignment-${student.assignmentId}`);
    if (student.title) campaign.title = student.title;
    globalThis.seemathsArcadeSkin = student.recipe.arcadeSkin;
    const storageKey=()=>`seemaths.arcade:${student.assignmentId}:${student.id}${globalThis.quodeArcadeManagedScope ? `:${globalThis.quodeArcadeManagedScope}` : ''}`;
    // Keep the existing Arcade artwork/runtime assets and its standalone game intact.
    await stylesheet('/arcade-player/style.css');
    await stylesheet('/assignment-arcade/style.css');
    document.body.classList.add('assignment-arcade');
    root.id='game';root.removeAttribute('aria-label');
    document.title=student.title || 'Arcade · See Maths';
    globalThis.quodeArcadeCampaign=campaign;
    let upload, managedStore;
    function showProgressConflict(){
      if(document.getElementById('arcade-progress-conflict'))return;
      const dialog=document.createElement('dialog');
      dialog.id='arcade-progress-conflict';
      dialog.textContent='Another Arcade window saved progress. Reopen the exercise to continue.';
      const reopen=document.createElement('button');
      reopen.textContent='Reopen exercise';
      reopen.onclick=()=>location.reload();
      dialog.addEventListener('cancel',event=>event.preventDefault());
      dialog.append(reopen);document.body.append(dialog);dialog.showModal();
    }
    globalThis.quodeArcadeHost={
      initialSeconds:student.activeSeconds || 0,
      async load(){
        if(globalThis.quodeArcadeManagedScope){
          managedStore=managedProgressStore(storageKey(),localStorage,navigator.locks,showProgressConflict);
          return managedStore.load();
        }
        return JSON.parse(localStorage.getItem(storageKey()) || 'null');
      },
      async save(state){
        if(student.sharedAttemptId) state.attemptId=student.sharedAttemptId;
        if(managedStore)await managedStore.save(state);
        else localStorage.setItem(storageKey(),JSON.stringify(state));
        if (!globalThis.seemathsExerciseSearch) {const url=new URL(location.href);url.searchParams.set('attempt',state.attemptId);history.replaceState(null,'',url);}
        // Scope is assigned during the managed handshake, before the first save.
        if (!draftIsLocal(student)) {
          upload ??= levelUploader(student,storageKey,status=>endUnavailableExercise(student,status),saveStudentSession);
          upload(state);
        }
        if(!globalThis.quodeArcadeManagedScope && student.number!==0)return;
        await putAttempt(progressAttempt(state,student.recipe));
      },
    };
    if(!document.dispatchEvent(new Event('quode-managed-host-check',{cancelable:true})) || student.number===0)watchProgress(student);
    await import('./app.js');
    globalThis.quodeArcadeDownloads=prefetchQuodes(campaign.exercises.map(exercise=>exercise.quode||exercise.id),[location.href,'/assignment-arcade/bootstrap.js','/assignment-arcade/app.js',...await arcadeAssetRoots(student.recipe.arcadeSkin),...performance.getEntriesByType('resource').map(entry=>entry.name)]).then(()=>true).catch(error=>{console.warn('Arcade downloads paused; reconnect to retry.',error);return false;});
  } catch(error) {
    const message=document.createElement('p');message.textContent=error.message;
    const retry=document.createElement('button');retry.textContent='Try again';retry.onclick=()=>location.reload();
    root.replaceChildren(message,retry);
  }
}
