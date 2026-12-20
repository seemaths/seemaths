import {characterSelection} from '/arcade-player/character-selection.js';

export function createCastArt(characters, base, preferenceKey, onSelection, randomStart = false, {online = false} = {}) {
  let preferredCharacter;
  if (!randomStart) {
    try{preferredCharacter=localStorage.getItem(preferenceKey);}catch{}
    preferredCharacter ||= Object.keys(characters)[0];
  }
  const selection=characterSelection(new URLSearchParams(online?'':globalThis.location?.search||''),characters,online?Object.keys(characters)[0]:preferredCharacter);
  const availableCharacters=online?selection.allowed:selection.allowed.sort((a,b)=>characters[a].name.localeCompare(characters[b].name));
  let selectedCharacter;
  const library={},slots={},stagePoses=[],banners=[];
  for (const entry of Object.values(characters)) {
    for (const [key,asset] of Object.entries(entry.assets)) {
      library[key]={...asset,localURL:asset.localURL || new URL(`assets/sprites/${key}.gif`,base).href};
    }
  }

  function shuffled(items) {
    const result = [...items];
    for (let end = result.length - 1; end > 0; end--) {
      const pick = Math.floor(Math.random() * (end + 1));
      [result[end], result[pick]] = [result[pick], result[end]];
    }
    return result;
  }

  function journeyPoses(lead) {
    const others = availableCharacters.filter(id => id !== lead);
    const cast = [lead, ...(online?others:shuffled(others))];
    const poses = cast.map(id => shuffled(characters[id].poses));
    const rounds = Math.max(...poses.map(list => list.length));
    const journey = [];
    for (let round = 0; round < rounds; round++) {
      for (const list of poses) journey.push(list[round % list.length]);
    }
    return journey;
  }

  function selectCharacter(id){
    if(!availableCharacters.includes(id))return false;
    clearFighterAnimation();loaded.clear();preloads.clear();
    selectedCharacter=id;
    const character=characters[id];
    stagePoses.splice(0,stagePoses.length,...journeyPoses(id));
    Object.assign(slots,{home:character.poses[0],stages:[...stagePoses],correct:character.correct,streak:character.streak,nextLevel:character.nextLevel,cleared:character.cleared});
    banners.splice(0,banners.length,...character.poses);
    if (!randomStart) {
      try{localStorage.setItem(preferenceKey,id);}catch{}
    }
    onSelection?.(id);
    return true;
  }
  function questionPose(stage, questionNumber, marker) {
    return stagePoses[(stage + Math.max(0, questionNumber - 1) + marker) % stagePoses.length];
  }
  function creditImage(image,asset){if(online && asset.page){image.dataset.giphySource=asset.page;image.dataset.giphyCredit=asset.credit;}return image;}
  function frozenPose(id){const image=document.createElement('img');image.className='streak-portrait';image.src=bannerPoster(id);image.alt='';image.setAttribute('aria-hidden','true');image.dataset.pose=id;creditImage(image,library[id]);image.onerror=()=>{image.dataset.failed='true';image.onerror=null;image.src=new URL('/arcade-player/icon.svg',import.meta.url).href;};return image;}
  let lastBanner;
  function nextHomeBanner(){
    if(online)return banners[0];
    const key=`${preferenceKey}-banner:${selectedCharacter}`;
    try{lastBanner=localStorage.getItem(key)||lastBanner;}catch{}
    const choices=banners.filter(id=>id!==lastBanner),pool=choices.length?choices:banners,id=pool[Math.floor(Math.random()*pool.length)];lastBanner=id;
    try{localStorage.setItem(key,id);}catch{}return id;
  }
  function bannerPoster(id){return library[id].poster || new URL(`assets/poses/${id}.png`,base).href;}
  const loaded=new Set(),preloads=new Map();
  function preloadCelebrations(){if(online)return;for(const id of new Set([...slots.correct,slots.streak,slots.nextLevel]))if(!preloads.has(id)){const image=animationImage(id);preloads.set(id,image);}}
  function animationImage(id,className='',animated=false){
    const asset=library[id],img=document.createElement('img');
    const still=(Boolean(asset.poster) && !animated) || matchMedia('(prefers-reduced-motion:reduce)').matches;
    img.className=`fighter-gif ${className}`;
    img.classList.toggle('still-pose',still);
    img.src=still?bannerPoster(id):asset.localURL;img.alt=asset.name;img.referrerPolicy='no-referrer';img.decoding='async';img.dataset.animation=id;img.dataset.kind=asset.kind;creditImage(img,asset);
    img.onload=()=>{if(!img.dataset.failed)loaded.add(id);};img.onerror=()=>{img.dataset.failed='true';img.src=new URL('/arcade-player/icon.svg',import.meta.url).href;img.onerror=null;};return img;
  }
  let current;
  function clearFighterAnimation(){current?.cancel();current=null;}
  function fighterCelebration(kind,{duration=2400}={}){
    clearFighterAnimation();
    if(matchMedia('(prefers-reduced-motion:reduce)').matches)return {finished:Promise.resolve(true),cancel(){}};
    const candidates=kind==='correct'?slots.correct:[slots[kind]],ready=candidates.filter(id=>loaded.has(id)),ids=ready.length?ready:candidates,id=ids[Math.floor(Math.random()*ids.length)];
    const box=document.createElement('div');box.className=`fighter-celebration fighter-${kind}`;box.setAttribute('aria-hidden','true');box.dataset.fightKind=kind;
    const image=animationImage(id,'',online);box.append(image);document.body.append(box);
    let resolve,timer,motion,settled=false;const finished=new Promise(done=>resolve=done);
    function finish(ok){if(settled)return;settled=true;clearTimeout(timer);motion?.cancel();box.remove();if(current?.box===box)current=null;resolve(ok);}
    const handle={box,finished,cancel(){finish(false);}};current=handle;
    if(kind==='correct'){
      box.dataset.characterName=characters[selectedCharacter].name;
      motion=box.animate([{transform:'translateX(calc(-100% - 40px))',opacity:1},{transform:`translateX(${innerWidth+40}px)`,opacity:1}],{duration,easing:'linear',fill:'both'});
      motion.finished.then(()=>finish(true)).catch(()=>finish(false));
    }else timer=setTimeout(()=>{
      if(kind!=='streak'){finish(true);return;}
      box.dataset.fightPhase='fade';motion=box.animate([{opacity:1},{opacity:0}],{duration:550,easing:'ease-in',fill:'both'});
      motion.finished.then(()=>finish(true)).catch(()=>finish(false));
    },duration);
    return handle;
  }

  selectCharacter(selection.id);
  return {
    characters, availableCharacters, get selectedCharacter(){return selectedCharacter;},
    library, slots, stagePoses, banners, selectCharacter, questionPose, frozenPose, nextHomeBanner,
    bannerPoster, preloadCelebrations, animationImage, clearFighterAnimation, fighterCelebration,
  };
}
