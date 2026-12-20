import {createLoadingProgress} from '/runtime/loading-progress.js';
import {isStudyPlayer,lastArcadeSkin,sourceFooter} from './assignment-arcade/skins.js';
const root = document.querySelector('#app');
const exerciseBase = document.documentElement.dataset.exerciseBase || '/';
const desktopArcade = document.documentElement.dataset.exercisePlayer === 'arcade';
const arcade = desktopArcade || location.hostname === 'arcade.seemaths.org' || new URLSearchParams(location.search).get('player') === 'arcade';
const pinPath = location.pathname.startsWith(exerciseBase) ? location.pathname.slice(exerciseBase.length) : '';
const pin = /^([0-9]{4})\/?$/.exec(pinPath)?.[1];
document.title = arcade ? 'Arcade · See Maths' : 'See Maths';
if (arcade) {
  const favicon = document.querySelector('link[rel="icon"]');
  favicon.type = 'image/png';
  favicon.href = '/arcade-player/favicon-32.png';
  const touchIcon = document.createElement('link');
  touchIcon.rel = 'apple-touch-icon';
  touchIcon.href = '/arcade-player/apple-touch-icon.png';
  document.head.append(touchIcon);
}

function entry(message = '') {
  root.className = 'exercise-entry';
  root.replaceChildren();
  const heading = document.createElement('h1');
  const managed = isStudyPlayer();
  const home = document.createElement(managed ? 'span' : 'a'); home.className = 'exercise-home-logo seemaths-brand';
  if (!managed) home.href = 'https://seemaths.org/';
  home.setAttribute('aria-label', managed ? 'See Maths' : 'See Maths home');
  const mark = document.createElement('img'); mark.src = '/seemaths-logo.svg'; mark.alt = '';
  const wordmark = document.createElement('span'); wordmark.textContent = 'See Maths';
  home.append(mark, wordmark); heading.append(home); root.append(heading);
  if (arcade) {
    lastArcadeSkin().then(async skin => {
      if (!skin || !heading.isConnected) return;
      const {loadArt} = await import('./assignment-arcade/skin-art.js');
      const {animations, cover, online} = await loadArt(skin);
      const profile = cover || animations.characters[animations.selectedCharacter];
      const image = profile.hero ? document.createElement('img') : animations.animationImage(animations.nextHomeBanner());
      if (profile.hero) image.src = profile.hero;
      image.className = 'exercise-hero';
      image.alt = '';
      await image.decode();
      if (!heading.isConnected) return;
      const art = document.createElement('div');
      art.className = 'exercise-hero-frame';
      art.append(image);
      heading.after(art);
      if (online === false) return;
      const footer = sourceFooter(skin, {liveSource:online ? profile : null});
      if (cover?.source) {
        const link = footer.querySelector('.credit-provider');
        if (link.matches('a')) link.href = cover.source;
        link.title = [cover.credit, cover.license, cover.changes].filter(Boolean).join(' ');
      }
      root.append(footer);
    }).catch(() => {});
  }
  const form = document.createElement('form');
  const label = document.createElement('p'); label.id = 'exercise-pin-label'; label.textContent = 'Enter your exercise PIN';
  const boxes = document.createElement('div'); boxes.className = 'exercise-pin-boxes';
  boxes.setAttribute('role', 'group'); boxes.setAttribute('aria-labelledby', label.id);
  const error = document.createElement('p'); error.id = 'exercise-entry-error'; error.setAttribute('role','alert'); error.textContent = message;
  let checking = false;
  const inputs = Array.from({length:4}, (_, index) => {
    const input = document.createElement('input');
    Object.assign(input, {id:`exercise-pin-${index + 1}`, className:'exercise-pin', type:'text', inputMode:'numeric', maxLength:1, pattern:'[0-9]', autocomplete:'off'});
    input.setAttribute('aria-label', `PIN digit ${index + 1}`);
    input.setAttribute('aria-describedby', error.id);
    input.addEventListener('input', () => {
      input.value = input.value.replace(/[^0-9]/g, '').slice(-1);
      error.textContent = '';
      if (input.value && index < 3) inputs[index + 1].focus();
      void checkPIN();
    });
    input.addEventListener('focus', () => input.select());
    input.addEventListener('keydown', event => {
      if (event.key === 'Backspace' && !input.value && index > 0) {
        event.preventDefault(); inputs[index - 1].value = ''; inputs[index - 1].focus(); error.textContent = '';
      } else if (event.key === 'ArrowLeft' && index > 0) {event.preventDefault(); inputs[index - 1].focus();}
      else if (event.key === 'ArrowRight' && index < 3) {event.preventDefault(); inputs[index + 1].focus();}
    });
    input.addEventListener('paste', event => {
      event.preventDefault();
      const digits = (event.clipboardData?.getData('text') || '').replace(/[^0-9]/g, '').slice(0,4);
      if (!digits) return;
      const start = digits.length === 4 ? 0 : index;
      for (let offset = 0; offset < digits.length && start + offset < 4; offset++) inputs[start + offset].value = digits[offset];
      error.textContent = ''; inputs[Math.min(start + digits.length, 3)].focus(); void checkPIN();
    });
    boxes.append(input); return input;
  });
  async function checkPIN() {
    if (checking || inputs.some(input => !/^[0-9]$/.test(input.value))) return;
    checking = true; form.setAttribute('aria-busy','true'); inputs.forEach(input => input.disabled = true);
    const code = inputs.map(input => input.value).join('');
    try {
      const exercise = await resolvePIN(code);
      const target = new URL(exerciseBase + code, location.origin);
      if (desktopArcade) {
        history.replaceState(null, '', target);
        await openExercise(code, exercise);
      } else {
        location.assign(target);
      }
    } catch (reason) {
      error.textContent = reason.message;
    } finally {
      checking = false; form.removeAttribute('aria-busy');
      inputs.forEach(input => {input.disabled = false; input.value = '';}); inputs[0].focus();
    }
  }
  form.append(label,boxes,error); root.append(form);
  form.addEventListener('submit', event => {event.preventDefault(); void checkPIN();});
  inputs[0].focus();
}

// Save only the public PIN lookup. Student credentials and expiry checks stay in student-session.
async function resolvePIN(code) {
  const key = 'seemaths.pin.' + code;
  let response;
  try {
    response = await fetch('/api/assignments/' + code, {cache:'no-store', signal:AbortSignal.timeout(12000)});
  } catch { /* Previously opened exercises can resume through an outage. */ }
  if (response?.ok) {
    const {id, reference, title, recipe, expiresAt} = await response.json();
    const exercise = {id, reference, title, recipe, expiresAt};
    try { localStorage.setItem(key, JSON.stringify(exercise)); } catch {}
    return exercise;
  }
  if (response && response.status < 500) {
    try { localStorage.removeItem(key); } catch {}
    throw Error([404,410].includes(response.status) ? 'Exercise Not Found' : 'Could not open this exercise.');
  }
  let cached;
  try { cached = JSON.parse(localStorage.getItem(key)); } catch {}
  if (cached?.reference === code && cached.expiresAt > Date.now()/1000) return cached;
  throw Error('Connect to the internet and try again.');
}

async function openExercise(pin, validatedExercise) {
  root.className = 'questionnaire paper-loading'; root.replaceChildren(createLoadingProgress('Loading exercise'));
  root.setAttribute('aria-busy', 'true');
  try {
    const exercise = validatedExercise || await resolvePIN(pin);
    const expected = exercise.recipe.player === 'arcade' ? 'arcade.seemaths.org' : 'player.seemaths.org';
    if ((location.hostname === 'seemaths.org' || location.hostname.endsWith('.seemaths.org')) && location.hostname !== expected) {
      location.replace(`https://${expected}/${pin}${location.hash}`); return;
    }
    const url = new URL(location.href);
    for (const [key,value] of Object.entries(exercise.recipe)) if (key !== 'stages' && value != null) url.searchParams.set(key,value);
    url.searchParams.set('assignment', exercise.id);
    globalThis.seemathsExercisePath = exerciseBase + pin;
    globalThis.seemathsResolvedExercise = exercise;
    history.replaceState(null, '', url);
    root.className = ''; root.textContent = '';
    await import('/student-player.js?v=22');
  } catch (error) {
    entry(error.name === 'TimeoutError' || error instanceof TypeError ? 'Connect to the internet and try again.' : error.message);
  } finally {root.removeAttribute('aria-busy');}
}
if (desktopArcade) {
  // A restored exercise URL is navigation history, not a PIN entered this session.
  history.replaceState(null, '', exerciseBase);
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.replace(exerciseBase);
  });
  entry();
} else if (pin) {
  await openExercise(pin);
} else {
  entry();
}
