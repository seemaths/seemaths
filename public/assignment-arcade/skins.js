// Only catalogue IDs resolve to local resources.
export const illustratedSkins = Object.freeze({
  'paths-of-wisdom':'Paths of Wisdom',
  'festivals-of-light':'Festivals of Light',
  barbie:'Barbie: Dream Careers',
  kpop:'KPop Demon Hunters',
  'jurassic-park':'Jurassic Park',
  scientists:'Scientists',
});

export function validSkin(id) {
  return id === 'street-fighter' || id === 'shrek' || Object.hasOwn(illustratedSkins,id);
}

const lastSkinKey = 'seemaths.arcade.lastSkin';

export async function lastArcadeSkin() {
  try {
    const skin = localStorage.getItem(lastSkinKey);
    if (validSkin(skin)) return skin;
  } catch {}
  // Pick up the previous exercise on the first launch after a player upgrade.
  try {
    const {listAttempts} = await import('/runtime/seemaths-attempts.js');
    const previous = (await listAttempts()).find(({recipe}) => recipe?.player === 'arcade' && validSkin(recipe.arcadeSkin));
    return previous?.recipe.arcadeSkin;
  } catch {}
}

export function rememberArcadeSkin(skin) {
  if (!validSkin(skin)) return;
  try { localStorage.setItem(lastSkinKey, skin); } catch {}
}

export async function illustratedCatalogue(skin) {
  if (!Object.hasOwn(illustratedSkins,skin)) throw Error('Unknown illustrated skin');
  const url = new URL('./skins/' + skin + '/catalog.json',import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw Error('Could not load ' + illustratedSkins[skin]);
  const {characters} = await response.json();
  return {url, characters};
}
