import {illustratedSkins, illustratedCatalogue} from './skins.js';
import {createCastArt} from './skins/cast-art.js';
import {castPicker} from './skins/cast-picker.js';

export async function loadArt(skin) {
  if (Object.hasOwn(illustratedSkins,skin)) {
    const {url, characters:cast}=await illustratedCatalogue(skin);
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
    const animations=createCastArt(characters,url,'quode-arcade-'+skin+'-character');
    return {skin,animations,picker:{createCharacterPicker:(change,hero)=>castPicker(animations,illustratedSkins[skin],change,hero)}};
  }
  const base = skin === 'shrek' ? '/assignment-arcade/skins/shrek/' : '/arcade-player/';
  const [animations, picker] = await Promise.all([import(base + 'animations.js'), import(base + 'character-picker.js')]);
  return {skin, animations, picker};
}
