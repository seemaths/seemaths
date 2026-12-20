import {streetProfiles} from './skins/street-profiles.js';

export const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
export const btn=(text,action,cls='button')=>{const n=el('button',cls,text);n.type='button';n.onclick=action;return n;};

function creditLink(text, url) {
  const link=el('a','',text);
  link.href=url;
  link.target='_blank';
  link.rel='noopener noreferrer';
  return link;
}
export function characterHero(art,onChange,footer){
  const animations=art.animations, id=animations.selectedCharacter;
  const fighter=animations.characters[id];
  const cover=art.cover && !art.profileSelected ? art.cover : null;
  const profile=cover || (art.skin==='street-fighter' ? {...fighter,...streetProfiles[id]} : fighter);
  const box=el('div','arena home-fight-banner');
  let asset;
  if (profile.hero) {
    const image=el('img','profile-image');
    image.src=profile.hero;
    image.alt=profile.name;
    image.fetchPriority='high';
    box.append(image);
  } else {
    const id=animations.nextHomeBanner(), image=animations.animationImage(id,'',art.online===true);
    asset=animations.library[id];
    if(art.online!==undefined)image.className='profile-image';
    if(art.online===undefined)box.style.backgroundImage=`url("${animations.bannerPoster(id)}")`;
    box.style.backgroundSize='contain';
    box.style.backgroundPosition='center';
    box.style.backgroundRepeat='no-repeat';
    image.fetchPriority='high';
    image.loading='eager';
    image.addEventListener('load',()=>{box.style.backgroundImage='none';},{once:true});
    box.append(image);
  }
  art.picker.createCharacterPicker(onChange,box);


  const figure=el('figure','profile-feature'), caption=el('figcaption','profile-caption');
  figure.dataset.skin=art.skin;
  figure.classList.toggle('catalogue-profile',Boolean(art.cover));
  figure.classList.toggle('catalogue-cover',Boolean(cover));
  const title=el('h2','',profile.name), description=el('p','',profile.description);
  const actions=el('div','profile-actions');
  let panel;
  function showDetails(button,heading,content) {
    panel?.remove();
    panel=el('section','profile-panel');
    panel.setAttribute('aria-label',heading);
    const close=btn('×',dismiss,'profile-close');
    close.setAttribute('aria-label','Close '+heading);
    function dismiss(){
      panel.remove();
      panel=null;
      for(const child of box.children) child.inert=false;
      button.focus({preventScroll:true});
    }
    for(const child of box.children) child.inert=true;
    panel.onkeydown=event=>{
      if(event.key==='Escape'){event.preventDefault();dismiss();}
    };
    const body=el('div','profile-reading');
    if(button===about){
      const portrait=animations.frozenPose(profile.poses?.[0] || 'stance');
      portrait.className='profile-portrait';
      body.append(portrait);
    }
    body.append(el('h3','',heading),...content);
    panel.append(body,close);
    box.append(panel);
    close.focus({preventScroll:true});
  }
  const about=btn('About',()=>{
    const paragraphs=profile.about.split(/\n+/).filter(Boolean).map(text=>el('p','',text));
    const references=el('nav','profile-references');
    references.setAttribute('aria-label','References');
    references.append(el('h4','','References'));
    for(const ref of profile.references || []) references.append(creditLink(ref.label,ref.url));
    showDetails(about,profile.name,[...paragraphs,references]);
  },'profile-action');
  about.setAttribute('aria-label','About '+profile.name);
  const credit=btn('Image Credit',()=>{
    const content=[];
    if(asset?.title || asset?.name) content.push(el('h4','',asset.title || asset.name));
    if(art.skin==='street-fighter'){
      content.push(el('p','',`This animation of ${profile.name} comes from The Fighters Generation’s artwork archive. Street Fighter and its characters are part of Capcom’s game series. The archive is credited here as the image source. Individual animation artists are not identified in our record.`));
      content.push(el('p','','The player keeps a local copy for playback and a still frame for previews. The gallery link below identifies the source of the scene currently on screen. Commercial reuse permission for this artwork has not been verified.'));
    } else {
      content.push(el('p','',asset?.creditDetails || asset?.credit || profile.creditDetails || profile.credit));
      if(!profile.creditDetails){
        const changes=asset?.changes || profile.changes;
        if(changes) content.push(el('p','',changes));
        if(profile.license) content.push(el('p','',profile.license));
      }
    }
    const source=asset?.page || profile.source;
    if(source) content.push(creditLink('Image source',source));
    if(profile.licenseURL) content.push(creditLink('Licence terms',profile.licenseURL));
    showDetails(credit,'Image Credit',content);
  },'profile-action');
  if(!cover && profile.about) actions.append(about);
  if (footer) {
    credit.className='source-details';
    credit.setAttribute('aria-label','Image Credit');
    credit.replaceChildren(...footer.childNodes);
    footer.append(credit);
  }
  caption.append(title);
  if(!cover && profile.description) caption.append(description);
  caption.append(actions);
  figure.append(box,caption);
  return figure;
}
