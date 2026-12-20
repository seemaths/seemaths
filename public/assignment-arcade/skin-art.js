import {illustratedSkins, illustratedCatalogue, giphySkin} from './skins.js';
import {createCastArt} from './skins/cast-art.js';
import {castPicker} from './skins/cast-picker.js';

export async function loadArt(skin) {
  if (skin === giphySkin) return (await import('./skins/giphy/art.js')).loadGiphyArt(skin);
  if (Object.hasOwn(illustratedSkins,skin)) {
    const {url, characters:cast, iconCredit}=await illustratedCatalogue(skin);
    const characters={};
    for (const profile of cast) {
      const {id,name,poses:files}=profile;
      const assets={}, poses=[];
      for (const [i,file] of files.entries()) {
        const key=id+'-'+i, localURL=new URL(file,url).href;
        assets[key]={name,kind:'sprite',character:id,localURL,poster:localURL};
        poses.push(key);
      }
      characters[id]={...profile,hero:profile.hero && new URL(profile.hero,url).href,assets,poses,correct:poses,streak:poses.at(-1),nextLevel:poses[0],cleared:poses.at(-1)};
    }
    const title=illustratedSkins[skin];
    const cover=iconCredit ? {...iconCredit,name:title,hero:new URL('icon.webp',url).href} : null;
    const animations=createCastArt(characters,url,'quode-arcade-'+skin+'-character',undefined,Boolean(cover));
    const art={skin,animations,cover,profileSelected:Boolean(cover && Object.hasOwn(characters,new URLSearchParams(location.search).get('character')))};
    art.picker={createCharacterPicker:(change,hero)=>castPicker(animations,title,()=>{
      art.profileSelected=true;
      change();
    },hero)};
    return art;
  }
  const base = skin === 'shrek' ? '/assignment-arcade/skins/shrek/' : '/arcade-player/';
  const [animations, picker] = await Promise.all([import(base + 'animations.js'), import(base + 'character-picker.js')]);
  return {skin, animations, picker};
}
