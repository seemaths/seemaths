import {characters} from './fighters.js';
import {characterSelection} from '/arcade-player/character-selection.js';
export {characters};
const preferenceKey='quode-arcade-shrek-character';
let savedCharacter;try{savedCharacter=localStorage.getItem(preferenceKey);}catch{}
const selection=characterSelection(new URLSearchParams(globalThis.location?.search||''),characters,savedCharacter || 'shrek');
export const availableCharacters=selection.allowed.sort((a,b)=>characters[a].name.localeCompare(characters[b].name));
export let selectedCharacter;
export const library={},slots={},stagePoses=[],banners=[];
function shuffled(items) {
  const result = [...items];
  for (let end = result.length - 1; end > 0; end--) {
    const pick = Math.floor(Math.random() * (end + 1));
    [result[end], result[pick]] = [result[pick], result[end]];
  }
  return result;
}

function journeyPoses(lead) {
  const cast = [lead, ...shuffled(availableCharacters.filter(id => id !== lead))];
  const poses = cast.map(id => shuffled(characters[id].poses));
  const rounds = Math.max(...poses.map(list => list.length));
  const journey = [];
  for (let round = 0; round < rounds; round++) {
    for (const list of poses) journey.push(list[round % list.length]);
  }
  return journey;
}

export function selectCharacter(id){
  if(!availableCharacters.includes(id))return false;
  clearFighterAnimation();loaded.clear();preloads.clear();
  selectedCharacter=id;
  const character=characters[id];
  for(const key of Object.keys(library))delete library[key];
  // The animation gallery also previews the rest of the cast.
  for (const entry of Object.values(characters)) {
    for (const [key,asset] of Object.entries(entry.assets)) {
      library[key]={...asset,localURL:new URL(`./assets/sprites/${key}.gif`,import.meta.url).href};
    }
  }
  stagePoses.splice(0,stagePoses.length,...journeyPoses(id));
  Object.assign(slots,{home:character.poses[0],stages:[...stagePoses],correct:character.correct,streak:character.streak,nextLevel:character.nextLevel,cleared:character.cleared});
  banners.splice(0,banners.length,...character.poses);
  try{localStorage.setItem(preferenceKey,id);}catch{}
  return true;
}
export function questionPose(stage, questionNumber, marker) {
  return stagePoses[(stage + Math.max(0, questionNumber - 1) + marker) % stagePoses.length];
}
export function randomCharacter(){
  const choices=availableCharacters.filter(id=>id!==selectedCharacter);
  return choices[Math.floor(Math.random()*choices.length)]||selectedCharacter;
}
export function frozenPose(id){const image=document.createElement('img');image.className='streak-portrait';image.src=new URL(`./assets/poses/${id}.png`,import.meta.url).href;image.alt='';image.setAttribute('aria-hidden','true');image.dataset.pose=id;image.onerror=()=>{image.dataset.failed='true';image.onerror=null;image.src=new URL('/arcade-player/icon.svg',import.meta.url).href;};return image;}
let lastBanner;
export function nextHomeBanner(){
  const key=`quode-arcade-last-banner:${selectedCharacter}`;
  try{lastBanner=localStorage.getItem(key)||lastBanner;}catch{}
  const choices=banners.filter(id=>id!==lastBanner),pool=choices.length?choices:banners,id=pool[Math.floor(Math.random()*pool.length)];lastBanner=id;
  try{localStorage.setItem(key,id);}catch{}return id;
}
export function bannerPoster(id){return new URL(library[id].kind==='banner'?`./assets/banners/${id}-poster.webp`:`./assets/poses/${id}.png`,import.meta.url).href;}
const loaded=new Set(),preloads=new Map();
export function preloadCelebrations(){for(const id of new Set([...slots.correct,slots.streak,slots.nextLevel]))if(!preloads.has(id)){const image=animationImage(id);preloads.set(id,image);}}
export function animationImage(id,className=''){
  const asset=library[id],img=document.createElement('img');
  const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  img.className=`fighter-gif ${className}`;
  img.classList.toggle('still-pose',still);
  img.src=still?bannerPoster(id):asset.localURL;img.alt=asset.name;img.referrerPolicy='no-referrer';img.decoding='async';img.dataset.animation=id;img.dataset.kind=asset.kind;
  img.onload=()=>{if(!img.dataset.failed)loaded.add(id);};img.onerror=()=>{img.dataset.failed='true';img.src=new URL('/arcade-player/icon.svg',import.meta.url).href;img.onerror=null;};return img;
}
let current;
export function clearFighterAnimation(){current?.cancel();current=null;}
export function fighterCelebration(kind,{duration=2400}={}){
  clearFighterAnimation();
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return {finished:Promise.resolve(true),cancel(){}};
  const candidates=kind==='correct'?slots.correct:[slots[kind]],ready=candidates.filter(id=>loaded.has(id)),ids=ready.length?ready:candidates,id=ids[Math.floor(Math.random()*ids.length)];
  const box=document.createElement('div');box.className=`fighter-celebration fighter-${kind}`;box.setAttribute('aria-hidden','true');box.dataset.fightKind=kind;
  const image=animationImage(id);box.append(image);document.body.append(box);
  let resolve,timer,motion,settled=false;const finished=new Promise(done=>resolve=done);
  function finish(ok){if(settled)return;settled=true;clearTimeout(timer);motion?.cancel();box.remove();if(current?.box===box)current=null;resolve(ok);}
  const handle={box,finished,cancel(){finish(false);}};current=handle;
  if(kind==='correct'){
    const width=image.getBoundingClientRect().width;
    motion=image.animate([{transform:`translateX(${-width-40}px)`,opacity:1},{transform:`translateX(${innerWidth+40}px)`,opacity:1}],{duration,easing:'linear',fill:'both'});
    motion.finished.then(()=>finish(true)).catch(()=>finish(false));
  }else timer=setTimeout(()=>{
    if(kind!=='streak'){finish(true);return;}
    box.dataset.fightPhase='fade';motion=box.animate([{opacity:1},{opacity:0}],{duration:550,easing:'ease-in',fill:'both'});
    motion.finished.then(()=>finish(true)).catch(()=>finish(false));
  },duration);
  return handle;
}

selectCharacter(selection.id);
