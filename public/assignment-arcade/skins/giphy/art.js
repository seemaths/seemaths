import {giphyKey} from './key.js';
import {createCastArt} from '../cast-art.js';
import {castPicker} from '../cast-picker.js';

const title = 'Teenage Mutant Ninja Turtles';
const fallback = '/arcade-player/icon.svg';
const logo = new URL('./powered-by.png', import.meta.url).href;

function mediaURL(value) {
  if (!value) return null;
  let url;
  try {url = new URL(value);} catch {return null;}
  return url.protocol === 'https:' && (url.hostname === 'giphy.com' || url.hostname.endsWith('.giphy.com')) ? value : null;
}

function profiles(results) {
  return Object.fromEntries(results.flatMap((gif, index) => {
    const poster = mediaURL(gif.images?.fixed_height_still?.url);
    const animated = mediaURL(gif.images?.downsized?.url);
    if (!poster || !animated) return [];
    const id = 'result-' + index;
    const name = gif.title || title;
    const source = mediaURL(gif.url);
    const credit = gif.user?.display_name || gif.username || gif.source_tld || 'GIPHY';
    return [[id, {id, name, description: title, credit, source,
      assets:{[id]:{name, kind:'sprite', character:id, localURL:animated, poster, credit, page:source}},
      poses:[id], correct:[id], streak:id, nextLevel:id, cleared:id}]];
  }));
}

export async function loadGiphyArt(skin) {
  let cast = {};
  try {
    const url = new URL('https://api.giphy.com/v1/gifs/search');
    url.search = new URLSearchParams({api_key:giphyKey,q:'@tmnt',rating:'g',limit:'30',lang:'en'});
    const response = await fetch(url, {cache:'no-store', credentials:'omit', signal:AbortSignal.timeout(6000)});
    if (response.ok) cast = profiles((await response.json()).data);
  } catch { /* Maths remains available without an Internet connection. */ }
  const online = Object.keys(cast).length > 0;
  if (!online) {
    const id = 'offline';
    cast[id] = {id, name:title, description:'Connect to the internet for live artwork.',
      assets:{[id]:{name:title, kind:'sprite', character:id, localURL:fallback, poster:fallback}},
      poses:[id], correct:[id], streak:id, nextLevel:id, cleared:id};
  }
  const animations = createCastArt(cast, location.href, '', undefined, true, {online:true});
  return {skin, online, animations, picker:{createCharacterPicker(change, hero) {
    if (online) castPicker(animations, title, change, hero, {online:true});
    return hero;
  }}};
}

export function giphyAttribution(root) {
  const footer = document.createElement('aside');
  footer.className = 'giphy-attribution';
  footer.setAttribute('aria-label','GIF image credits');
  const mark = document.createElement('img');
  mark.src = logo;
  mark.alt = 'Powered by GIPHY';
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Image credits';
  const sources = document.createElement('span');
  details.append(summary, sources);
  footer.append(mark, details);
  let previous = '';
  function update() {
    const credits = new Map([...root.querySelectorAll('img[data-giphy-source]:not([data-failed])')]
      .map(image => [image.dataset.giphySource, [image.dataset.giphyCredit, image.alt || image.title]]));
    const signature = JSON.stringify([...credits]);
    if (signature === previous && footer.isConnected) return;
    previous = signature;
    footer.hidden = credits.size === 0;
    const creators = [...new Set(Array.from(credits.values(), ([creator]) => creator))];
    summary.textContent = creators.length===1 ? creators[0] + ' · Image credits' : 'Image credits';
    sources.replaceChildren(...Array.from(credits, ([href, [creator, name]]) => {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = name ? `${name} · ${creator}` : creator;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return link;
    }));
    if (!footer.isConnected) root.append(footer);
  }
  const observer = new MutationObserver(update);
  observer.observe(root, {childList:true,subtree:true,attributes:true,attributeFilter:['data-failed']});
  update();
  return () => {observer.disconnect();footer.remove();};
}
