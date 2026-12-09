export function castPicker(art,title,onChange,hero,sport=false){
  const {availableCharacters,selectedCharacter,characters,selectCharacter}=art;
  const portrait=id=>{
    const image=art.frozenPose(characters[id].poses[0]);
    image.className='';
    image.draggable=false;
    return image;
  };
  hero.dataset.character=selectedCharacter;
  const trigger=document.createElement('button');trigger.type='button';trigger.className='hero-character-trigger';trigger.dataset.character=selectedCharacter;trigger.setAttribute('aria-label','Choose character');trigger.setAttribute('aria-expanded','false');
  const preview=document.createElement('button');preview.type='button';preview.className='character-preview';preview.dataset.character=selectedCharacter;preview.setAttribute('aria-label','Open character selection');
  if(sport){
    preview.classList.add('athlete-picker');
    preview.textContent='Explore athletes';
    preview.setAttribute('aria-label','Explore '+title+' athletes');
  }else{
    const alternatives=availableCharacters.filter(id=>id!==selectedCharacter);
    const pool=alternatives.length?alternatives:availableCharacters;
    preview.append(portrait(pool[Math.floor(Math.random()*pool.length)]));
  }
  const focusButton=sport ? preview : trigger;
  if(sport) preview.setAttribute('aria-expanded','false');
  function open(){
    const artwork=[...hero.childNodes],background=hero.style.backgroundImage;
    const panel=document.createElement('section');panel.className='character-stickers';panel.setAttribute('aria-label',title + (sport ? ' athletes' : ' characters'));
    if(sport){
      const header=document.createElement('header');header.className='athlete-roster-header';
      const heading=document.createElement('h3');heading.textContent=title+' athletes';
      const done=document.createElement('button');done.type='button';done.textContent='Close';
      done.onclick=()=>close(true);header.append(heading,done);panel.append(header);
    }
    const grid=document.createElement('div');grid.className='character-sticker-grid';panel.append(grid);
    function cleanup(){document.removeEventListener('keydown',escape);document.removeEventListener('pointerdown',outside);}
    function close(focus=false){cleanup();hero.classList.remove('choosing-character');hero.replaceChildren(...artwork);hero.style.backgroundImage=background;focusButton.setAttribute('aria-expanded','false');if(focus)focusButton.focus({preventScroll:true});}
    function outside(event){if(!hero.contains(event.target))close();}
    function escape(event){if(event.key==='Escape'){event.preventDefault();close(true);}}
    for(const id of availableCharacters){
      const button=document.createElement('button');button.type='button';button.className='character-thumbnail';button.dataset.character=id;
      button.setAttribute('aria-label',characters[id].name);button.setAttribute('aria-pressed',String(id===selectedCharacter));
      const name=document.createElement('span');name.textContent=characters[id].name;button.append(portrait(id),name);
      button.onclick=()=>{
        cleanup();selectCharacter(id);
        const url=new URL(location.href);url.searchParams.set('character',id);history.replaceState(null,'',url);
        onChange();document.querySelector(sport ? '.athlete-picker' : '.hero-character-trigger')?.focus({preventScroll:true});
      };grid.append(button);
    }
    hero.classList.add('choosing-character');hero.style.backgroundImage='none';hero.replaceChildren(panel);focusButton.setAttribute('aria-expanded','true');
    document.addEventListener('keydown',escape);document.addEventListener('pointerdown',outside);(sport ? panel.querySelector('header button') : grid.querySelector('[aria-pressed="true"]'))?.focus({preventScroll:true});
  }
  if(!sport){trigger.onclick=open;hero.append(trigger);}
  preview.onclick=open;hero.append(preview);return hero;
}
