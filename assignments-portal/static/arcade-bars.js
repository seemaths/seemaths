const duration=seconds=>seconds==null?'Time unavailable':Math.floor(seconds/60)+' min '+seconds%60+' sec';
const legend='<div class="level-legend"><span><i class="independent"></i>Independent</span><span><i class="assisted"></i>Used Help Me</span><span><i></i>No level record</span><span>Numbers show minutes</span></div>';
export {legend};

export function stageBars(recipe,student,escape){
  return recipe.stages.map((stage,i)=>{
    const answer=student.answers.find(a=>a.index===i+1);
    const records=Object.values(answer?.levels || {});
    const attempted=records.length || answer?.checks>0 || answer?.helped || typeof answer?.correct==='boolean';
    if(!attempted)return '';
    const seconds=records.reduce((sum,record)=>sum+(record.seconds ?? 0),0);
    const incomplete=!records.length || (answer.correct && records.length<recipe.levelMax-recipe.levelMin+1);
    const unknown=incomplete || records.some(record=>record.seconds==null);
    if(!unknown && seconds===0)return '';
    const minutes=unknown?'–':Math.max(1,Math.floor(seconds/60));
    const buttons=[];
    for(let level=recipe.levelMin;level<=recipe.levelMax;level++){
      const record=answer?.levels?.[level];
      // A legacy independent stage clear proves every level was independent.
      const independent=record ? !record.helped : !records.length && answer?.correct===true && !answer.helped;
      const status=independent?'Independent':record?'Used Help Me':answer?.correct?'Cleared · help history unavailable':'No level record';
      const label=escape(`Stage ${i+1}, ${stage.title}, level ${level}. ${status}. ${duration(record?.seconds)}`);
      buttons.push(`<button type="button" class="level-segment ${independent?'independent':record?'assisted':''}" data-stage="${i}" data-level="${level}" data-student="${student.id}" title="${label}" aria-label="${label}"></button>`);
    }
    return `<span class="stage-bar" role="group" aria-label="Stage ${i+1}"><span class="level-buttons">${buttons.join('')}</span><span class="stage-minutes" title="Minutes in recorded levels">${minutes}</span></span>`;
  }).join('');
}

export function previewLevel(button,recipe,student){
  const stage=Number(button.dataset.stage),level=Number(button.dataset.level),code=recipe.stages[stage];
  const dialog=document.createElement('dialog');
  dialog.className='level-dialog';
  const title=document.createElement('h2');title.id='level-heading';title.textContent=code.title;
  dialog.setAttribute('aria-labelledby',title.id);
  const detail=document.createElement('p');
  const record=student.answers.find(a=>a.index===stage+1)?.levels?.[level];
  detail.textContent=`Stage ${stage+1} · Level ${level} · ${duration(record?.seconds)}`;
  const close=document.createElement('button');close.textContent='Close';close.onclick=()=>dialog.close();
  const frame=document.createElement('iframe');frame.title=code.title+' level '+level;
  frame.src='/assets/level-preview.html?'+new URLSearchParams({quode:code.quode,level});
  dialog.append(close,title,detail,frame);document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}

export function watchLevels(id,update,refresh){
  let socket,retry,delay=1000;
  function connect(){
    if(!navigator.onLine || socket)return;
    socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/assignments/'+id+'/live');
    socket.onmessage=e=>update(JSON.parse(e.data));
    socket.onopen=()=>{delay=1000;refresh();};
    socket.onclose=()=>{socket=null;clearTimeout(retry);retry=setTimeout(connect,delay);delay=Math.min(delay*2,60000);};
  }
  document.addEventListener('visibilitychange',connect);
  window.addEventListener('online',connect);window.addEventListener('pageshow',connect);
  window.addEventListener('pagehide',()=>{clearTimeout(retry);socket?.close();});connect();
}
