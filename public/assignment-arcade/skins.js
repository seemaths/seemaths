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

const sourceLinks = {
  GIPHY:'https://giphy.com/',
  'The Fighters Generation':'https://www.fightersgeneration.com/characters.html',
  Fandom:'https://www.fandom.com/',
  'Mattel Creations':'https://creations.mattel.com/',
  'ComicBook.com':'https://comicbook.com/',
  'Budge Studios':'https://budgestudios.com/en/apps/detail/barbie-dreamhouse-adventures/',
  YouTube:'https://www.youtube.com/watch?v=N50X7CrlMGU',
  'Netflix Tudum':'https://www.netflix.com/tudum/',
  'Scott Watanabe':'https://www.scottwatanabeart.com/kpop-demon-hunters',
  'Jurnal Desain':'https://newjournal.lppmunindra.ac.id/index.php/jurnal_desain/article/view/1281',
  Amblin:'https://amblin.com/',
  'Industrial Light & Magic':'https://www.ilm.com/',
  'Wikimedia Commons':'https://commons.wikimedia.org/',
};

// Local copies keep outbound credit links usable without third-party image requests.
const providerIcons = {
  'The Fighters Generation': new URL('./source-icons/fighters.ico', import.meta.url).href,
  'Fandom': new URL('./source-icons/fandom.png', import.meta.url).href,
  'Mattel Creations': new URL('./source-icons/mattel.png', import.meta.url).href,
  'ComicBook.com': new URL('./source-icons/comicbook.webp', import.meta.url).href,
  'Budge Studios': new URL('./source-icons/budge.png', import.meta.url).href,
  'YouTube': new URL('./source-icons/youtube.png', import.meta.url).href,
  'Netflix Tudum': new URL('./source-icons/netflix.ico', import.meta.url).href,
  'Scott Watanabe': new URL('./source-icons/scott.ico', import.meta.url).href,
  'Jurnal Desain': new URL('./source-icons/desain.png', import.meta.url).href,
  'Amblin': new URL('./source-icons/amblin.webp', import.meta.url).href,
  'Industrial Light & Magic': new URL('./source-icons/ilm.png', import.meta.url).href,
  'Wikimedia Commons': new URL('./source-icons/commons.png', import.meta.url).href,
};

function loadCreditStyles() {
  if (!document.querySelector('link[data-source-strip]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.dataset.sourceStrip = '';
    css.href = new URL('./source-strip.css', import.meta.url).href;
    document.head.append(css);
  }
}

// The installed player can render before the host bridge is available.
export function isStudyPlayer() {
  return document.documentElement.dataset.exercisePlayer === 'arcade' ||
    Boolean(document.querySelector('link[href^="/assignment-runtime/"]')) ||
    !document.dispatchEvent(new Event('quode-managed-host-check', {cancelable:true}));
}

export function creditElement(url) {
  if (isStudyPlayer()) return document.createElement('span');
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function providerLink(name, dark, liveSource) {
  const link = creditElement(liveSource?.source || sourceLinks[name]);
  link.className = 'credit-provider';
  if (name === 'GIPHY') {
    const mark = document.createElement('img');
    // Unmodified horizontal wordmarks from the official GIPHY attribution kit.
    mark.src = dark
      ? new URL('./skins/giphy/powered-by.png?v=wordmark', import.meta.url).href
      : new URL('./skins/giphy/powered-by-light.png', import.meta.url).href;
    mark.className = 'provider-mark';
    mark.width = 110;
    if (liveSource?.source) {
      link.title = liveSource.credit;
    }
    mark.alt = 'Powered by GIPHY';
    mark.draggable = false;
    link.append(mark);
  } else {
    const icon = document.createElement('img');
    icon.src = providerIcons[name];
    icon.width = icon.height = 16;
    icon.alt = '';
    icon.onerror = () => icon.remove();
    icon.draggable = false;
    link.append(icon, name);
  }
  return link;
}

export function providerList(skin, dark = false) {
  loadCreditStyles();
  const list = document.createElement('ul');
  list.className = 'credit-providers';
  for (const name of imageSources(skin)) {
    const item = document.createElement('li');
    item.append(providerLink(name, dark));
    list.append(item);
  }
  return list;
}

export function sourceFooter(skin, {dark = false, liveSource} = {}) {
  loadCreditStyles();
  const footer = document.createElement('footer');
  footer.className = 'image-sources';
  footer.setAttribute('aria-label', 'Image credits');
  if (!skin) {
    const copyright = document.createElement('span');
    copyright.textContent = '© See Maths';
    footer.append(copyright);
  }
  if (!dark) {
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'open-credits';
    open.setAttribute('aria-haspopup', 'dialog');
    open.textContent = 'Image Credits';
    const dialog = document.createElement('dialog');
    dialog.className = 'credits-dialog';
    const heading = document.createElement('h2');
    heading.id = 'image-credits-heading';
    heading.textContent = 'Image Credits';
    dialog.setAttribute('aria-labelledby', heading.id);
    const close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close image credits');
    close.textContent = '×';
    close.onclick = () => dialog.close();
    dialog.append(heading, close, providerList(skin));
    dialog.onclick = event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    };
    open.onclick = () => dialog.showModal();
    footer.append(open, dialog);
  }
  if (!skin || liveSource) footer.append(providerLink('GIPHY', dark, liveSource));
  return footer;
}
