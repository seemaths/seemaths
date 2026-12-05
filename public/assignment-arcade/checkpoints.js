// Each cleared level has its own durable outbox entry. Two tabs completing
// different stages offline cannot overwrite one another's pending uploads.
export function levelUploader(student, storageKey, endExercise, saveDeadline) {
  const prefix=storageKey()+':level:';
  const queued=new Set(), seen=new Set();
  let running=false, retry, stopped=false, delay=1000;
  function restore(){
    for(const key of Object.keys(localStorage)){
      if(!key.startsWith(prefix))continue;
      seen.add(key);
      if(localStorage.getItem(key)!=='saved')queued.add(key);
    }
  }
  async function flush(){
    if(stopped || running || retry || !navigator.onLine)return;
    running=true;
    try {
      for(const key of queued){
        const body=localStorage.getItem(key);
        if(body && body!=='saved'){
          const response=await fetch(`/api/assignments/${student.assignmentId}/students/${student.id}/level`,{
            method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+student.key},
            body,signal:AbortSignal.timeout(15000),
          });
          if([404,410].includes(response.status)){stopped=true;endExercise(response.status);return;}
          if(!response.ok)throw Error('Level upload returned '+response.status);
          const result=await response.json();
          if(result.expiresAt) {
            student.expiresAt=result.expiresAt;
            saveDeadline?.(student);
          }
          localStorage.setItem(key,'saved');
        }
        queued.delete(key);
      }
      delay=1000;
    }catch(error){
      console.warn('Saved Arcade level locally.',error.message);
      retry=setTimeout(()=>{retry=null;void flush();},delay);delay=Math.min(60000,delay*2);
    }finally{running=false;}
  }
  restore();
  window.addEventListener('online',()=>{clearTimeout(retry);retry=null;restore();void flush();});
  return state=>{
    if(!stopped && navigator.onLine === false && Date.now()/1000>=student.expiresAt){stopped=true;endExercise(410);return;}
    for(const [id,record] of Object.entries(state.checkpoints||{})){
      const key=prefix+id;
      if(seen.has(key))continue;
      const body=JSON.stringify({...record,attemptId:student.sharedAttemptId || state.attemptId});
      if(!localStorage.getItem(key))localStorage.setItem(key,body);
      seen.add(key);queued.add(key);
    }
    if(queued.size)void flush();
  };
}

// Each managed player remembers the snapshot it opened. The lock makes the
// comparison and write one operation across windows sharing the same profile.
export function managedProgressStore(key, storage, locks, onConflict) {
  let previous;
  return {
    load() {
      previous = storage.getItem(key);
      return JSON.parse(previous);
    },
    async save(state) {
      await locks.request(key, async () => {
        if (storage.getItem(key) !== previous) {
          onConflict();
          throw new Error('Arcade progress changed in another window. Reopen the exercise.');
        }
        const next = JSON.stringify(state);
        storage.setItem(key, next);
        previous = next;
      });
    },
  };
}
