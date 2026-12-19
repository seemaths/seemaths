const roundedMinutes = seconds => Math.round(seconds / 60);
const minuteLabel = record => record?.seconds == null
  ? '<span class="missing-time">–</span>'
  : `<span>${roundedMinutes(record.seconds)}</span>`;
const duration = seconds => seconds == null ? 'Time unavailable' : roundedMinutes(seconds) + ' min';
const legend='<div class="level-legend"><span><i class="completed"></i>Completed</span><span><i class="assisted"></i>Used Help Me</span><span><i></i>No level record</span><span>Numbers show minutes</span></div>';
export {legend};

export function stageBars(recipe,student,escape,table=false){
  let totalSeconds=0, timedLevels=0, partial=false;
  const ordered = [...student.answers].sort((a,b) =>
    (a.lastPlayedAt || 0) - (b.lastPlayedAt || 0) || a.index - b.index);
  const rows=ordered.map(answer=>{
    const i=answer.index-1, stage=recipe.stages[i];
    if(!stage)return '';
    const records=Object.values(answer?.levels || {});
    const attempted=answer.lastPlayedAt || records.length || answer?.checks>0 || answer?.helped || typeof answer?.correct==='boolean';
    if(!attempted)return '';
    const seconds=records.reduce((sum,record)=>sum+(record.seconds ?? 0),0);
    const incomplete=!records.length || (answer.correct && records.length<recipe.levelMax-recipe.levelMin+1);
    const unknown=incomplete || records.some(record=>record.seconds==null);
    const minutes=unknown?'–':roundedMinutes(seconds);
    const highestCleared = answer.correct ? recipe.levelMax : Math.max(recipe.levelMin - 1, ...Object.keys(answer.levels || {}).map(Number));
    const buttons=[];
    for(let level=recipe.levelMin;level<=recipe.levelMax;level++){
      const record=answer?.levels?.[level];
      const completed = level <= highestCleared;
      const assisted = record?.helped === true;
      const status = assisted ? 'Used Help Me' : completed ? 'Completed' : 'No level record';
      const labelTime=duration(record?.seconds);
      const label=escape(`Stage ${i+1}, ${stage.title}, level ${level}. ${status}. ${labelTime}`);
      const content = table ? minuteLabel(record) : '';
      buttons.push(`<button type="button" class="level-segment ${assisted?'assisted':completed?'completed':''}" data-stage="${i}" data-level="${level}" data-student="${student.id}" title="${label}" aria-label="${label}">${content}</button>`);
    }
    if (table) {
      const timed=records.filter(record=>record.seconds!=null).length;
      totalSeconds+=seconds;
      timedLevels+=timed;
      const missing=unknown || highestCleared-recipe.levelMin+1>records.length;
      partial ||= missing;
      const subtotal=timed ? duration(seconds)+(missing?' recorded':'') : '–';
      return `<tr><th scope="row">${escape(stage.title)}</th><td><div class="stage-bar history-minutes" role="group" aria-label="Level times in minutes">${buttons.join('')}</div></td><td>${subtotal}</td></tr>`;
    }
    return `<span class="stage-item"><span class="stage-bar" role="group" aria-label="Stage ${i+1}"><span class="level-buttons">${buttons.join('')}</span><span class="stage-minutes" title="Minutes in recorded levels">${minutes}</span></span><span class="stage-title" title="${escape(stage.title)}">${escape(stage.title)}</span></span>`;
  }).join('');
  let bonus='';
  const byIndex=new Map(student.answers.map(answer=>[answer.index,answer]));
  const bonusRecords=recipe.stages.map((_,index)=>byIndex.get(index+1)?.bonusStreak);
  const bonusStarted=bonusRecords.some(Boolean) || student.completedAt ||
    recipe.stages.every((_,index)=>byIndex.get(index+1)?.correct===true);
  if(bonusStarted){
    const timed=bonusRecords.filter(record=>record?.seconds!=null);
    const seconds=timed.reduce((sum,record)=>sum+record.seconds,0);
    const segments=recipe.stages.map((stage,index)=>{
      const record=bonusRecords[index];
      const status=record?.helped?'Used Help Me':record?'Completed':'No streak record';
      const label=escape(`Bonus streak ${index+1}, ${stage.title}. ${status}. ${duration(record?.seconds)}`);
      const color=record?.helped?'assisted':record?'completed':'';
      const content = table ? minuteLabel(record) : '';
      return `<span class="bonus-segment ${color}" role="img" title="${label}" aria-label="${label}">${content}</span>`;
    }).join('');
    if(table){
      const missing=bonusRecords.some(record=>record && record.seconds==null);
      totalSeconds+=seconds;
      timedLevels+=timed.length;
      partial ||= missing;
      bonus=`<tr><th scope="row">Bonus streaks</th><td><div class="stage-bar bonus-stage-bar history-minutes" role="group" aria-label="Bonus streak times in minutes"><span class="level-buttons">${segments}</span></div></td><td>${timed.length?duration(seconds)+(missing?' recorded':''):'–'}</td></tr>`;
    }else{
      bonus=`<span class="stage-item bonus-stage-item"><span class="stage-bar bonus-stage-bar" role="group" aria-label="Bonus streaks"><span class="level-buttons">${segments}</span><span class="stage-minutes" title="Minutes in recorded bonus streaks">${timed.length?roundedMinutes(seconds):'–'}</span></span><span class="stage-title">Bonus streaks</span></span>`;
    }
  }
  if (!table) return rows+bonus;
  const total=timedLevels ? duration(totalSeconds)+(partial?' recorded':'') : '–';
  return `<table class="history-table" aria-label="Student ${student.number} question history"><thead><tr><th scope="col">Question</th><th scope="col">Level times (min)</th><th scope="col">Total time</th></tr></thead><tbody>${rows+bonus || '<tr><td colspan="3">No question activity yet</td></tr>'}</tbody><tfoot><tr><th colspan="2" scope="row">Total time</th><td>${total}</td></tr></tfoot></table>`;
}

export function historyViewControl(student, table) {
  const options=[['bars','Bars','M3 9h3v5H3z M8 5h3v9H8z M13 2h3v12h-3z'],['table','Table','M2 3h15v12H2z M2 7h15 M2 11h15 M8 3v12']];
  const buttons=options.map(([view,name,path])=>{
    const label=`${name} view for student ${student.number}`;
    return `<button type="button" data-view="${view}" data-student="${student.id}" aria-label="${label}" title="${name} view" aria-pressed="${table === (view==='table')}"><svg viewBox="0 0 19 17" aria-hidden="true"><path d="${path}" /></svg></button>`;
  });
  return `<div class="history-control" role="group" aria-label="Student ${student.number} history view">${buttons.join('')}</div>`;
}

export function watchAssignmentProgress(id,update,refresh){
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

export function createLevelPreview(getAssignment){
  const dashboard=document.querySelector('#dashboard-scroll');
  const divider=document.createElement('div');
  divider.className='preview-divider';
  divider.tabIndex=0;
  divider.setAttribute('role','separator');
  divider.setAttribute('aria-label','Resize dashboard and question preview');
  divider.setAttribute('aria-orientation','horizontal');
  divider.setAttribute('aria-controls','dashboard-scroll teacher-preview');
  divider.setAttribute('aria-valuemin','20');
  divider.setAttribute('aria-valuemax','80');

  const pane=document.createElement('section');
  pane.id='teacher-preview';
  pane.setAttribute('aria-labelledby','preview-title');
  pane.innerHTML=`<header class="preview-toolbar">
    <div class="preview-caption"><h2 id="preview-title"></h2><p class="preview-detail"></p></div>
    <div class="preview-levels"></div>
    <button class="preview-close" type="button" aria-label="Close question preview" title="Close question preview"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 6 12 12m0-12L6 18"/></svg></button>
  </header><div class="loading" role="progressbar" aria-label="Loading question"><span></span></div>`;
  const levels=pane.querySelector('.preview-levels'),loader=pane.querySelector('.loading');
  let selection,topButton,frame,motion,closing=false,share=50;

  function stopMotion(){
    motion?.cancel();
    motion=null;
  }
  function slide(start,end,done){
    stopMotion();
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){done();return;}
    const animation=document.body.animate([{gridTemplateRows:start},{gridTemplateRows:end}],
      {duration:240,easing:'cubic-bezier(.22,.75,.25,1)',fill:'both'});
    motion=animation;
    animation.finished.then(()=>{
      if(motion!==animation)return;
      stopMotion();done();
    },()=>{});
  }
  function collapsedRows(){
    return document.body.clientHeight+'px '+divider.offsetHeight+'px 0px';
  }
  function revealFrame(){
    loader.hidden=true;
    frame.removeAttribute('aria-hidden');
  }
  window.addEventListener('message',event=>{
    if(frame && event.origin===location.origin && event.source===frame.contentWindow &&
       event.data?.type==='teacher-preview-ready')revealFrame();
  });

  function resize(value){
    const bounds=topButton?.getBoundingClientRect();
    const keepVisible=bounds && bounds.top>=0 && bounds.bottom<=dashboard.clientHeight+1;
    share=Math.max(20,Math.min(80,Math.round(value)));
    document.body.style.setProperty('--dashboard-share',share+'%');
    divider.setAttribute('aria-valuenow',String(share));
    divider.setAttribute('aria-valuetext',share+' percent dashboard');
    if(keepVisible)topButton.scrollIntoView({block:'nearest'});
  }
  divider.onpointerdown=e=>{
    if(e.button!==0)return;
    if(closing)return;
    stopMotion();divider.setPointerCapture(e.pointerId);
    document.body.classList.add('resizing-preview');
  };
  divider.onpointermove=e=>{
    if(divider.hasPointerCapture(e.pointerId))resize(100*e.clientY/document.body.clientHeight);
  };
  divider.onlostpointercapture=()=>document.body.classList.remove('resizing-preview');
  divider.onkeydown=e=>{
    const values={ArrowUp:share-5,ArrowDown:share+5,Home:20,End:80};
    if(!closing && Object.hasOwn(values,e.key)){e.preventDefault();stopMotion();resize(values[e.key]);}
  };

  function sync(){
    if(!selection)return;
    const {stage,level,studentId}=selection;
    const selector=`button[data-stage="${stage}"][data-level="${level}"][data-student="${CSS.escape(studentId)}"]`;
    topButton?.removeAttribute('aria-current');
    topButton=Array.from(dashboard.querySelectorAll(selector)).find(button=>!button.closest('[hidden]'));
    if(!topButton){close();return;}
    topButton.setAttribute('aria-current','true');
    const mirror=dashboard.querySelector('.stage-bar '+selector).closest('.stage-bar').cloneNode(true);
    mirror.querySelector(`[data-level="${level}"]`).setAttribute('aria-current','true');
    const focusedLevel=levels.contains(document.activeElement) && document.activeElement.dataset.level;
    levels.replaceChildren(mirror);
    if(focusedLevel)levels.querySelector(`[data-level="${focusedLevel}"]`)?.focus({preventScroll:true});
    const {recipe,students}=getAssignment();
    const student=students.find(s=>s.id===studentId),code=recipe.stages[stage];
    const record=student.answers.find(a=>a.index===stage+1)?.levels?.[level];
    pane.querySelector('h2').textContent=code.title;
    pane.querySelector('.preview-detail').textContent=`Student ${String(student.number).padStart(2,'0')} · Question ${stage+1} · Level ${level} · ${duration(record?.seconds)}`;
  }
  function open(button){
    const {stage,level,student}=button.dataset;
    const entering=!selection || closing;
    let start;
    if(closing){
      start=getComputedStyle(document.body).gridTemplateRows;
      stopMotion();closing=false;pane.inert=false;
    }else if(!selection){
      const scroll=window.scrollY;
      document.body.append(divider,pane);
      document.body.classList.add('with-level-preview');
      resize(50);dashboard.scrollTop=scroll;
      start=collapsedRows();
    }
    selection={stage:Number(stage),level:Number(level),studentId:student};
    sync();
    topButton.scrollIntoView({block:'nearest'});
    const code=getAssignment().recipe.stages[stage];
    loader.hidden=false;
    loader.setAttribute('aria-label','Loading '+code.title+', level '+level);
    frame?.remove();
    const next=document.createElement('iframe');
    frame=next;
    frame.setAttribute('aria-hidden','true');
    frame.title=code.title+' · Level '+level;
    frame.src='/assets/level-preview.html?'+new URLSearchParams({quode:code.quode,level});
    frame.onload=()=>{
      if(frame===next && !next.contentDocument?.querySelector('#preview'))revealFrame();
    };
    pane.append(frame);
    if(entering)slide(start,getComputedStyle(document.body).gridTemplateRows,()=>{
      topButton?.scrollIntoView({block:'nearest'});
    });
  }
  function close(){
    if(!selection || closing)return;
    closing=true;pane.inert=true;
    slide(getComputedStyle(document.body).gridTemplateRows,collapsedRows(),()=>{
      const scroll=dashboard.scrollTop;
      topButton?.removeAttribute('aria-current');
      selection=null;closing=false;pane.inert=false;
      frame?.remove();frame=null;
      pane.remove();divider.remove();
      document.body.classList.remove('with-level-preview','resizing-preview');
      document.body.style.removeProperty('--dashboard-share');
      window.scrollTo(0,scroll);
      topButton?.focus({preventScroll:true});
    });
  }
  levels.onclick=e=>{const button=e.target.closest('.level-segment');if(button)open(button);};
  pane.querySelector('.preview-close').onclick=close;
  return {open,sync};
}
