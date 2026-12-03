import {fetchExercise} from '/runtime/exercise-generation.mjs';
import {mountQuestionnaire} from '/runtime/questionnaire.js';

const root=document.querySelector('#preview');
const params=new URLSearchParams(location.search);
const difficulty=['low','medium','verbose','high','challenge'][Number(params.get('level'))-1];
try {
  const response=await fetchExercise('/api/quodes/'+encodeURIComponent(params.get('quode'))+'/exercises',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({options:{'--count':1,'--seed':String(crypto.getRandomValues(new Uint32Array(1))[0]),'--difficulty':difficulty}}),
  });
  const {questions}=await response.json();
  if(!response.ok || !questions?.length)throw Error('Could not generate the question.');
  // The preview mounts the questionnaire directly, bypassing the Quode's player.css.
  if (questions[0].teaching?.elapsedTime) {
    const style=document.createElement('link');
    style.rel='stylesheet';
    style.href='/measurement-elapsed_time/web/teaching.css';
    document.head.append(style);
  }
  mountQuestionnaire(root,{questions,title:'Level preview',layoutControls:true,search:'?mode=learn&layout=single',manageURL:false});
} catch(error){root.textContent=error.message;}
