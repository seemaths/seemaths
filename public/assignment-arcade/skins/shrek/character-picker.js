import {characters,availableCharacters,selectedCharacter,selectCharacter} from './animations.js';
function portrait(id){
  const image=document.createElement('img');image.alt='';image.setAttribute('aria-hidden','true');image.draggable=false;
  const pose=id==='ryu'?'stance':characters[id].poses[0];image.src=new URL(`./assets/poses/${pose}.png`,import.meta.url).href;return image;
}
export function createCharacterPicker(onChange,hero){
  hero.dataset.character=selectedCharacter;
  const trigger=document.createElement('button');trigger.type='button';trigger.className='hero-character-trigger';trigger.dataset.character=selectedCharacter;trigger.setAttribute('aria-label','Choose character');trigger.setAttribute('aria-expanded','false');
  const preview=document.createElement('button');preview.type='button';preview.className='character-preview';preview.dataset.character=selectedCharacter;preview.setAttribute('aria-label','Open character selection');
  const alternatives=availableCharacters.filter(id=>id!==selectedCharacter),pool=alternatives.length?alternatives:availableCharacters;
  preview.append(portrait(pool[Math.floor(Math.random()*pool.length)]));
  function open(){
    const artwork=[...hero.childNodes],background=hero.style.backgroundImage;
    const panel=document.createElement('section');panel.className='character-stickers';panel.setAttribute('aria-label','Shrek characters');
    const grid=document.createElement('div');grid.className='character-sticker-grid';panel.append(grid);
    function cleanup(){document.removeEventListener('keydown',escape);document.removeEventListener('pointerdown',outside);}
    function close(focus=false){cleanup();hero.classList.remove('choosing-character');hero.replaceChildren(...artwork);hero.style.backgroundImage=background;trigger.setAttribute('aria-expanded','false');if(focus)trigger.focus({preventScroll:true});}
    function outside(event){if(!hero.contains(event.target))close();}
    function escape(event){if(event.key==='Escape'){event.preventDefault();close(true);}}
    for(const id of availableCharacters){
      const button=document.createElement('button');button.type='button';button.className='character-thumbnail';button.dataset.character=id;
      button.setAttribute('aria-label',characters[id].name);button.setAttribute('aria-pressed',String(id===selectedCharacter));
      const name=document.createElement('span');name.textContent=characters[id].name;button.append(portrait(id),name);
      button.onclick=()=>{
        cleanup();selectCharacter(id);
        const url=new URL(location.href);url.searchParams.set('character',id);history.replaceState(null,'',url);
        onChange();document.querySelector('.hero-character-trigger')?.focus({preventScroll:true});
      };grid.append(button);
    }
    hero.classList.add('choosing-character');hero.style.backgroundImage='none';hero.replaceChildren(panel);trigger.setAttribute('aria-expanded','true');
    document.addEventListener('keydown',escape);document.addEventListener('pointerdown',outside);grid.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }
  trigger.onclick=open;preview.onclick=open;hero.append(trigger,preview);return hero;
}
