(() => {
  'use strict';
  if (['localhost', '127.0.0.1', '::1', '[::1]'].includes(location.hostname)) {
    document.querySelectorAll('[data-local-player]').forEach(link => {
      link.href = link.dataset.localPlayer;
    });
  }
  document.querySelectorAll('[data-local-player]').forEach(link => {
    const destination = new URL(link.href);
    destination.searchParams.set('from', 'seemaths');
    link.href = destination.href;
  });
  const $ = id => document.getElementById(id);
  const form = $('activity-form');
  // Small inline vectors and text only: no images, network requests, or animation loop.
  const doodleShapes = [
    '<path d="M12 66 38 12 70 66Z M29 66v-9h9"/>',
    '<path d="M12 60V12M8 60h62M18 48Q36 14 64 24"/>',
    '<path d="M10 40h62M40 72V8M16 16Q40 94 64 16"/>',
    '<circle cx="40" cy="40" r="27"/><path d="M40 40 60 22M40 40h27"/>',
    '<path d="m16 28 26-14 25 14v28L42 70 16 56ZM16 28l26 15 25-15M42 43v27"/>',
    '<path d="M8 42Q24 8 40 42T72 42M8 62h64"/>',
    '<path d="M12 65V15M12 65h56M22 57V43h9v14M39 57V31h9v26M56 57V20h9v37"/>',
    '<path d="M13 61 40 14l27 47ZM40 14v47M36 61v-5h4"/>'
  ];
  const doodleFormulas = ['∫ f(x) dx', 'dy/dx', 'a² + b² = c²', 'πr²', '∑ xᵢ', '√(x + y)', 'f′(x)', 'e⁰ = 1', 'sin θ', 'y = mx + b'];
  const shuffled = values => {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i],result[j]] = [result[j],result[i]];
    }
    return result;
  };
  const shapes = shuffled(doodleShapes), formulas = shuffled(doodleFormulas);
  document.querySelectorAll('.math-margin').forEach((rail,side) => {
    const count = 2 + Math.floor(Math.random() * 2);
    for (let index = 0; index < count; index++) {
      const doodle = document.createElement('span');
      doodle.className = 'margin-doodle';
      doodle.style.top = `${8 + index * (76 / count) + Math.random() * (55 / count)}%`;
      doodle.style.setProperty('--x', `${Math.round(8 + Math.random() * 84)}%`);
      doodle.style.setProperty('--size', `${Math.round(85 + Math.random() * 65)}px`);
      doodle.style.setProperty('--tilt', `${Math.round(Math.random() * 46 - 23)}deg`);
      doodle.style.color = ['#b7cbdc','#b6d6cc','#c9bfdf'][(index + side) % 3];
      const slot = Math.floor(index / 2) + side * 3;
      if ((index + side) % 2 === 0) doodle.innerHTML = `<svg viewBox="0 0 80 80" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${shapes[slot]}</svg>`;
      else {
        const formula = document.createElement('span');
        formula.textContent = formulas[slot];
        doodle.append(formula);
        doodle.classList.add('margin-formula');
        doodle.style.setProperty('--formula-scale', Math.min(0.47, 1.7 / formulas[slot].length));
      }
      rail.append(doodle);
    }
  });

  let topic = null;
  let titleEdited = false;
  const selectedTopics = new Set();
  const subjectOrder = ['algebra','arithmetic','geometry','measurement','number','statistics'];
  let mode = null;
  let designComplete = false, actionComplete = false;
  function setSetupLocked(locked) {
    form.classList.toggle('is-locked', locked);
    $('open-activity').disabled = locked || !topic || !mode;
    form.querySelectorAll('[data-topic], [data-mode], .settings-grid input, #player-setting input, #order-setting input, #duration-setting input, [data-minutes]').forEach(control => {
      const coveredByMixed = control.dataset.topic && control.dataset.topic !== 'random' && selectedTopics.has('random');
      control.disabled = locked || coveredByMixed || Boolean(mode && control.dataset.mode && control.dataset.mode !== mode);
    });
  }

  function updateStepper() {
    const active = !topic ? 0 : !mode ? 1 : !designComplete || !validate() ? 2 : actionComplete ? 4 : 3;
    form.dataset.step = ['topic','mode','design','actions','shared'][active];
    document.querySelectorAll('[data-builder-step]').forEach((step, index) => {
      const complete = index < active;
      step.classList.toggle('is-complete', complete);
      if (index === active) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
      step.querySelector('.stepper-icon').textContent = complete ? '✓' : String(index + 1);
      step.setAttribute('aria-label', `${index + 1}. ${step.lastElementChild.textContent}${complete ? ', complete' : ''}`);
    });
    const current = document.querySelector('[data-builder-step][aria-current]');
    const status = active === 4 ? 'All steps complete' : `Step ${active + 1} of 4: ${current.lastElementChild.textContent}`;
    if ($('stepper-status').textContent !== status) $('stepper-status').textContent = status;
  }
  // Defaults are valid too: reaching the actions accepts the current design.
  $('settings-step').addEventListener('input', () => {
    designComplete = true; actionComplete = false; updateStepper();
  });
  $('settings-step').addEventListener('change', () => {
    designComplete = true; actionComplete = false; updateStepper();
  });
  $('settings-step').addEventListener('click', event => {
    if (event.target.closest('[data-minutes]')) { designComplete = true; actionComplete = false; updateStepper(); }
  });
  document.querySelector('.actions').addEventListener('focusin', () => {
    designComplete = true; updateStepper();
  });
  const sharedAssignments = new Map();
  function updateCopyLabel() {
    const assignment = topic && mode ? sharedAssignments.get(activityUrl()) : null;
    $('copy-link-label').textContent = assignment ? `Exercise ${assignment.reference}` : 'Create exercise';
    updateSharing(assignment);
  }
  let sharedURL = '', sharedTitle = '', sharedManagementURL = '';
  function updateSharing(assignment) {
    sharedURL = assignment?.studentURL || '';
    sharedManagementURL = assignment ? '/manage/' + assignment.id : '';
    const link = $('exercise-share-url');
    if (sharedManagementURL) link.href = sharedManagementURL;
    else link.removeAttribute('href');
    link.title = assignment ? `View exercise ${assignment.reference} progress` : '';
    $('copy-link').title = assignment ? `View exercise ${assignment.reference} progress` : 'Create exercise';
    sharedTitle = assignment ? `See Maths · Exercise ${assignment.reference}` : '';
    $('exercise-share').classList.toggle('is-ready', Boolean(sharedURL));
    $('exercise-share').inert = !sharedURL;
    $('exercise-share').setAttribute('aria-hidden', String(!sharedURL));
    $('share-feedback').textContent = '';
    $('share-copy').classList.remove('is-copied');
    $('share-copy').setAttribute('aria-label', 'Copy link');
    $('share-copy').title = 'Copy link';
    link.textContent = sharedURL;
    if (!sharedURL) {
      for (const action of document.querySelectorAll('.exercise-share-actions a')) action.removeAttribute('href');
      return;
    }
    $('share-native').hidden = typeof navigator.share !== 'function';
    const message = `${sharedTitle}\n${sharedURL}`;
    $('share-whatsapp').href = 'https://wa.me/?' + new URLSearchParams({text:message});
    $('share-email').href = 'mailto:?' + new URLSearchParams({subject:sharedTitle,body:message}).toString().replaceAll('+','%20');
    $('share-gmail').href = 'https://mail.google.com/mail/?' + new URLSearchParams({view:'cm',fs:'1',su:sharedTitle,body:message});
    $('share-facebook').href = 'https://www.facebook.com/sharer/sharer.php?' + new URLSearchParams({u:sharedURL});
    $('share-linkedin').href = 'https://www.linkedin.com/sharing/share-offsite/?' + new URLSearchParams({url:sharedURL});
  }
  // This identifies the shared question blueprint, never a student's generated values.
  const random = new Uint32Array(2);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(random);
  else { random[0] = Date.now() >>> 0; random[1] = Math.floor(Math.random() * 0xffffffff); }
  let blueprint = [...random].map(n => n.toString(36)).join('-');
  function freshHome() {
    cancelAnimationFrame(scrollFrame);
    document.body.classList.remove('builder-started');
    form.reset();
    titleEdited = false;
    topic = null;
    mode = null;
    selectedTopics.clear();
    setSetupLocked(false);
    designComplete = false; actionComplete = false;
    updateStepper();
    if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(random);
    else { random[0] = Date.now() >>> 0; random[1] = Math.floor(Math.random() * 0xffffffff); }
    blueprint = [...random].map(n => n.toString(36)).join('-');
    document.querySelectorAll('[data-topic],[data-mode]').forEach(button => button.setAttribute('aria-pressed', 'false'));
    for (const id of ['mode-step','settings-step','finish-step','duration-setting','activity-link']) {
      $(id).hidden = true;
      $(id).classList.remove('revealed');
    }
    $('open-activity').disabled = true;
    $('copy-link').disabled = true;
    $('copy-feedback').hidden = true;
    $('copy-link-label').textContent = 'Create exercise';
    updateSharing(null);
    $('open-activity-label').textContent = 'Self study';
    $('activity-link').value = '';
    $('activity-summary').textContent = '';
    $('status').textContent = '';
    updateCount();
    document.querySelectorAll('[data-minutes]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.minutes === '30')));
    window.scrollTo({top:0, behavior:'instant'});
  }
  // pageshow also runs when Back restores this page from the browser's cache.
  window.addEventListener('pageshow', freshHome);

  const topics = {algebra:'Algebra', arithmetic:'Arithmetic', geometry:'Geometry', measurement:'Measurement', number:'Number', statistics:'Statistics', random:'Mixed'};
  function defaultTitle() {
    const now = new Date();
    const day = now.getDate();
    const suffix = new Intl.PluralRules('en', {type:'ordinal'}).select(day);
    const ordinal = {one:'st', two:'nd', few:'rd', other:'th'}[suffix];
    const subjects = topic.split(',').map(t => topics[t]).join(', ');
    return `${subjects} questions on ${day}${ordinal} ${now.toLocaleDateString('en-AU', {month:'long'})}`;
  }
  function reveal(id) {
    const section = $(id);
    if (!section.hidden) return;
    section.hidden = false;
    section.classList.add('revealed');
  }
  let scrollFrame = 0;
  function scrollToPageBottom() {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(() => {
      window.scrollTo({
        top:document.scrollingElement.scrollHeight,
        behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
      });
    });
  }
  function followSelection(selected, next = selected) {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = requestAnimationFrame(() => {
        if (!selected?.isConnected || selected.closest('[hidden]')) return;
        const viewport = window.visualViewport;
        const top = viewport?.offsetTop || 0, height = viewport?.height || innerHeight;
        const margin = 24, current = selected.getBoundingClientRect();
        const following = next && !next.closest('[hidden]') ? next.getBoundingClientRect() : current;
        const first = Math.min(current.top, following.top), last = Math.max(current.bottom, following.bottom);
        let delta = 0;
        if (last - first <= height - margin * 2) {
          if (first < top + margin) delta = first - top - margin;
          else if (last > top + height - margin) delta = last - top - height + margin;
        } else {
          // Keep the current choice visible when the next section is taller
          // than the viewport; never jump past the field being edited.
          if (current.top < top + margin || last > top + height - margin) delta = current.top - top - margin;
        }
        if (Math.abs(delta) > 2) window.scrollTo({top:Math.max(0, scrollY + delta),
          behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
      });
    });
  }
  form.addEventListener('focusin', event => {
    if (event.target.matches('input,select')) followSelection(event.target);
  });
  const keepFocusedVisible = () => {
    if (form.contains(document.activeElement) && document.activeElement.matches('input,select')) followSelection(document.activeElement);
  };
  window.visualViewport?.addEventListener('resize', keepFocusedVisible);
  window.addEventListener('resize', keepFocusedVisible);
  const cancelFollow = () => cancelAnimationFrame(scrollFrame);
  window.addEventListener('wheel', cancelFollow, {passive:true});
  window.addEventListener('touchstart', cancelFollow, {passive:true});
  function bounded(input, fallback) {
    const value = Number(input.value);
    return Number.isInteger(value) && value >= Number(input.min) && value <= Number(input.max) ? value : fallback;
  }
  function validate(show = false) {
    for (const input of [$('count-range'), ...(mode === 'exam' ? [$('exam-minutes')] : [])]) {
      if (!input.checkValidity() || !input.value) {
        if (show) { input.reportValidity(); input.focus(); }
        return false;
      }
    }
    return !!topic && !!mode && $('count-range').valueAsNumber > 0;
  }
  function activityUrl() {
    const params = new URLSearchParams({topic, mode, count:String(bounded($('count-range'),10)), levelMin:'1', levelMax:'5', blueprint});
    if (mode === 'exam' || mode === 'practice') params.set('questionOrder', form.elements.questionOrder.value);
    params.set('player', mode === 'practice' ? form.elements.player.value : 'standard');
    if (mode === 'exam') params.set('minutes', String(bounded($('exam-minutes'),30)));
    const url = new URL('/play', location.origin);
    url.search = params.toString();
    return url.href;
  }
  function updateCount() {
    const range = $('count-range');
    const fraction = (range.valueAsNumber - Number(range.min)) / (Number(range.max) - Number(range.min));
    $('count-value').value = range.value;
    $('count-value').style.left = `${fraction * 100}%`;
  }
  function update() {
    $('copy-feedback').hidden = true;
    updateCopyLabel();
    updateStepper();
    if (!topic || !mode) return;
    $('duration-setting').hidden = mode !== 'exam';
    $('order-setting').hidden = $('title-setting').hidden = !['practice','exam'].includes(mode);
    if (!titleEdited) $('exercise-title').value = defaultTitle();
    $('player-setting').hidden = mode !== 'practice';
    $('open-activity-label').textContent = 'Self study';
    $('activity-link').value = activityUrl();
    const count = bounded($('count-range'),10);
    const noQuestions = count === 0;
    $('open-activity').disabled = noQuestions;
    $('copy-link').disabled = noQuestions;
    updateCount();
    const duration = mode === 'exam' ? ` · ${bounded($('exam-minutes'),30)} minutes` : '';
    $('activity-summary').textContent = `${topic.split(',').map(t => topics[t]).join(', ')} · ${count} ${count === 1 ? 'question' : 'questions'}${duration}`;
    $('status').textContent = '';
    document.querySelectorAll('[data-minutes]').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.minutes) === Number($('exam-minutes').value))));
  }
  document.querySelectorAll('[data-topic]').forEach(button => button.addEventListener('click', () => {
    actionComplete = false;
    const chosen = button.dataset.topic;
    if (selectedTopics.has(chosen)) selectedTopics.delete(chosen);
    else {
      if (chosen === 'random') selectedTopics.clear();
      selectedTopics.add(chosen);
    }
    document.body.classList.add('builder-started');
    topic = selectedTopics.has('random') || selectedTopics.size === subjectOrder.length ? 'random' : subjectOrder.filter(t => selectedTopics.has(t)).join(',') || null;
    document.querySelectorAll('[data-topic]').forEach(item => item.setAttribute('aria-pressed', String(selectedTopics.has(item.dataset.topic))));
    setSetupLocked(false);
    $('copy-link').disabled = !topic;
    if (!topic) { freshHome(); return; }
    reveal('mode-step'); update(); followSelection(button, $('mode-step'));
  }));
  document.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => {
    if (mode !== button.dataset.mode) designComplete = false;
    actionComplete = false;
    mode = button.dataset.mode;
    setSetupLocked(false);
    document.querySelectorAll('[data-mode]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    reveal('settings-step'); reveal('finish-step'); update();
    if (mode === 'practice' && matchMedia('(max-width:800px)').matches) {
      scrollToPageBottom();
    } else {
      followSelection(button, document.querySelector('.settings-grid > :not([hidden])'));
    }
  }));
  $('close-activity-panel').addEventListener('click', () => {
    freshHome();
    form.querySelector('[data-topic]').focus({preventScroll:true});
  });
  $('count-range').addEventListener('input', update);
  $('count-range').addEventListener('change', () => {
    const next = document.querySelector('.settings-grid fieldset:not([hidden])') || document.querySelector('.actions');
    followSelection($('count-range'), next);
  });
  $('exercise-title').addEventListener('input', () => { titleEdited = true; });
  $('exercise-title').addEventListener('blur', () => {
    if (!$('exercise-title').value.trim() && topic) {
      titleEdited = false;
      $('exercise-title').value = defaultTitle();
    }
  });
  $('exam-minutes').addEventListener('input', update);
  form.querySelectorAll('[name="player"], [name="questionOrder"]').forEach(input => input.addEventListener('change', update));
  $('exam-minutes').addEventListener('change', () => followSelection($('exam-minutes'), document.querySelector('.actions')));
  document.querySelectorAll('[data-minutes]').forEach(button => button.addEventListener('click', () => { $('exam-minutes').value = button.dataset.minutes; update(); followSelection(button, document.querySelector('.actions')); }));
  $('activity-link').addEventListener('click', event => event.target.select());
  async function assignmentLink() {
    const exercise = activityUrl();
    if (!['practice', 'exam'].includes(mode)) return exercise;
    const title = $('exercise-title').value.trim() || defaultTitle();
    let assignment = sharedAssignments.get(exercise);
    if (!assignment) {
      const params = new URL(exercise).searchParams;
      const recipe = Object.fromEntries(params);
      for (const key of ['count','levelMin','levelMax','minutes']) if (key in recipe) recipe[key] = Number(recipe[key]);
      if (recipe.player === 'arcade') {
        const {selectStages} = await import('/assignment-arcade/campaign.js');
        recipe.stages = await selectStages(recipe);
      }
      const response = await fetch('/api/assignments', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({...recipe,title})});
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not create the exercise.');
      assignment = data;
      const storageKey = 'seemaths.assignments.managed.v1';
      let existing = [];
      try { existing = JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch {}
      localStorage.setItem(storageKey, JSON.stringify([{id:data.id,key:data.managementToken,reference:data.reference,title:data.title,recipe:data.recipe,createdAt:data.createdAt,expiresAt:data.expiresAt}, ...existing.filter(a => a.id !== data.id)]));
      sharedAssignments.set(exercise, assignment);
    }
    const {studentAssignmentURL}=await import('/assignment-links.js?v=2');
    assignment.studentURL = studentAssignmentURL(assignment);
    updateCopyLabel();
    return assignment.studentURL;
  }
  let copyNoticeTimer;
  function showMobileCopyNotice() {
    $('share-feedback').textContent = 'Exercise link copied';
    clearTimeout(copyNoticeTimer);
    copyNoticeTimer = setTimeout(() => { $('share-feedback').textContent = ''; }, 4000);
    scrollToPageBottom();
  }
  $('share-copy').addEventListener('click', async () => {
    if (!sharedURL) return;
    const copyingURL = sharedURL;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(copyingURL);
      if (copyingURL !== sharedURL) return;
      $('share-copy').classList.add('is-copied');
      $('share-copy').setAttribute('aria-label', 'Link copied'); $('share-copy').title = 'Link copied';
      if (matchMedia('(max-width:800px)').matches) showMobileCopyNotice();
      else $('share-feedback').textContent = 'Link copied';
    } catch {
      if (copyingURL !== sharedURL) return;
      $('activity-link').value = sharedURL; $('activity-link').hidden = false;
      $('activity-link').focus(); $('activity-link').select(); $('status').textContent = 'Copy the selected link.';
    }
  });
  $('share-native').addEventListener('click', async () => {
    if (!sharedURL || !navigator.share) return;
    try {await navigator.share({title:sharedTitle,text:sharedTitle,url:sharedURL});}
    catch (error) {if (error.name !== 'AbortError') $('status').textContent = 'Use Copy or choose another sharing option.';}
  });
  $('copy-link').addEventListener('click', async () => {
    if (sharedManagementURL) { location.assign(sharedManagementURL); return; }
    if (!validate(true)) return;
    const creatingBlueprint = blueprint;
    const button = $('copy-link'); button.disabled = true;
    setSetupLocked(true);
    $('status').textContent = ''; $('copy-feedback').hidden = true;
    let url;
    try { url = await assignmentLink(); }
    catch (error) {
      if (creatingBlueprint !== blueprint) return;
      $('status').textContent = error.message; button.disabled = false;
      setSetupLocked(false);
      return;
    }
    if (creatingBlueprint !== blueprint) return;
    button.disabled = false;
    designComplete = true; actionComplete = true; updateStepper();
    $('activity-link').value = url;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);
      if (creatingBlueprint !== blueprint) return;
      $('activity-link').hidden = true;
      $('status').textContent = '';
      if (matchMedia('(max-width:800px)').matches) showMobileCopyNotice();
      else $('copy-feedback').hidden = false;
    } catch {
      if (creatingBlueprint !== blueprint) return;
      $('activity-link').hidden = false; $('activity-link').focus(); $('activity-link').select();
      $('status').textContent = 'Copy the selected link.';
      followSelection($('activity-link'));
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!validate(true)) return;
    designComplete = true; actionComplete = true; updateStepper();
    location.assign(activityUrl());
  });
})();
