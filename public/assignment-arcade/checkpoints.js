// Checkpoints live in the same local save as the game. Acknowledgements are
// separate so an older in-flight save cannot resurrect or discard an upload.
export function levelUploader(student, storageKey) {
  let latest, running=false, retry, delay=1000;
  async function flush() {
    if(running || !latest || !navigator.onLine)return;
    running=true;
    try {
      const ackKey=storageKey()+':ack';
      const acknowledged=new Set(JSON.parse(localStorage.getItem(ackKey)||'[]'));
      for(const [id,record] of Object.entries(latest.checkpoints||{})){
        if(acknowledged.has(id))continue;
        const response=await fetch(`/api/assignments/${student.assignmentId}/students/${student.id}/level`,{
          method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+student.key},
          body:JSON.stringify({...record,attemptId:student.sharedAttemptId || latest.attemptId}),
          signal:AbortSignal.timeout(15000),
        });
        if(!response.ok)throw Error('Level upload returned '+response.status);
        acknowledged.add(id);localStorage.setItem(ackKey,JSON.stringify([...acknowledged]));
      }
      delay=1000;
      if(Object.keys(latest.checkpoints||{}).some(id=>!acknowledged.has(id)))queueMicrotask(flush);
    }catch(error){
      console.warn('Saved Arcade level locally.',error.message);
      clearTimeout(retry);retry=setTimeout(flush,delay);delay=Math.min(60000,delay*2);
    }finally{running=false;}
  }
  window.addEventListener('online',flush);
  return state=>{latest=state;void flush();};
}
