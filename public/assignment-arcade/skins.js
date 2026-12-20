// Only catalogue IDs resolve to local resources.
export const sportsSkins = Object.freeze({
  basketball:'Basketball',
  soccer:'Soccer',
  cricket:'Cricket',
  tennis:'Tennis',
  swimming:'Swimming',
});

export const discoverySkins = Object.freeze({
  'space':'Space',
  'human-body':'Human Body',
  'women-who-led':'Women Who Led',
  'women-who-invented':'Women Who Invented',
  'wildlife-explorers':'Wildlife Explorers',
});

export const illustratedSkins = Object.freeze({
  'paths-of-wisdom':'Paths of Wisdom',
  'festivals-of-light':'Festivals of Light',
  barbie:'Barbie: Dream Careers',
  kpop:'KPop Demon Hunters',
  'jurassic-park':'Jurassic Park',
  scientists:'Scientists',
  ...sportsSkins,
  ...discoverySkins,
});

export const giphySkin = 'ninja-turtles';

export function validSkin(id) {
  return id === giphySkin || id === 'street-fighter' || id === 'shrek' || Object.hasOwn(illustratedSkins,id);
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
  const {characters, iconCredit} = await response.json();
  return {url, characters, iconCredit};
}

// Image providers only. Biographical references and media CDNs are not sources.
const providers = {
  [giphySkin]: ['GIPHY'],
  'street-fighter': ['The Fighters Generation'],
  shrek: ['GIPHY', 'Fandom'],
  barbie: ['GIPHY', 'Mattel Creations', 'ComicBook.com', 'Budge Studios', 'YouTube'],
  kpop: ['Netflix Tudum', 'Scott Watanabe', 'Jurnal Desain'],
  'jurassic-park': ['GIPHY', 'Fandom', 'Amblin', 'Industrial Light & Magic'],
};
export function imageSources(skin) {
  if (!skin) return [...new Set([...Object.values(providers).flat(), 'Wikimedia Commons'])];
  return providers[skin] ?? (validSkin(skin) ? ['Wikimedia Commons'] : []);
}

export function sourceFooter(skin) {
  const footer = document.createElement('footer');
  footer.className = 'image-sources';
  footer.setAttribute('aria-label', 'Image sources');
  const row = document.createElement('span');
  row.className = 'source-row';
  for (const name of imageSources(skin)) {
    if (name === 'GIPHY') {
      const mark = document.createElement('img');
      mark.src = new URL('./skins/giphy/powered-by.png', import.meta.url).href;
      mark.alt = 'Powered by GIPHY';
      row.append(mark);
    } else {
      const label = document.createElement('span');
      label.textContent = name;
      row.append(label);
    }
  }
  footer.append(row);
  return footer;
}
