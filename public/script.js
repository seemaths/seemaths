(() => {
  'use strict';
  let iconSource, footer, renderCredits;
  import('./assignment-arcade/skins.js').then(({sourceFooter}) => {
    let previous;
    renderCredits = () => {
      const liveSource = mode === 'practice' && form.elements.player.value === 'arcade' ? iconSource : null;
      if (footer && previous === liveSource) return;
      previous = liveSource;
      const next = sourceFooter(undefined, {liveSource});
      if (footer) footer.replaceWith(next);
      else document.body.append(next);
      footer = next;
    };
    renderCredits();
  });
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
  let suggestedTitle = '';
  const selectedTopics = new Set();
  const subjectOrder = ['algebra','arithmetic','geometry','measurement','number','statistics'];
  const isDocument = type => ['workbook','solutions'].includes(type);
  const generateLabels = {exam:'Generate Exam', workbook:'Generate Workbook', solutions:'Generate Solution'};
  let mode = null;
  let designComplete = false, generating = false, generatedDesign = '';
  function currentTitle() {
    return $('exercise-title').value.trim() || defaultTitle();
  }
  function designKey() {
    return JSON.stringify([activityUrl(), currentTitle()]);
  }
  function updateStepper() {
    $('start-again').hidden = !document.body.classList.contains('builder-started');
    const action = generateLabels[mode] || 'Generate Exercise';
    $('open-activity').textContent = action;
    $('finish-step').setAttribute('aria-label', action);
    document.querySelector('[data-builder-step="3"]').lastElementChild.textContent = action;
    const valid = validate();
    const actionComplete = valid && generatedDesign === designKey();
    $('open-activity').disabled = generating || !valid || actionComplete;
    const active = !topic ? 0 : !mode ? 1 : !designComplete || !valid ? 2 : actionComplete ? 4 : 3;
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
    designComplete = true; updateStepper();
  });
  $('settings-step').addEventListener('change', () => {
    designComplete = true; updateStepper();
  });
  document.querySelector('.actions').addEventListener('focusin', () => {
    designComplete = true; updateStepper();
  });
  // This identifies the shared question blueprint, never a student's generated values.
  const random = new Uint32Array(2);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(random);
  else { random[0] = Date.now() >>> 0; random[1] = Math.floor(Math.random() * 0xffffffff); }
  let blueprint = [...random].map(n => n.toString(36)).join('-');
  function freshHome() {
    cancelAnimationFrame(scrollFrame);
    document.body.classList.remove('builder-started');
    $('creator-preview').hidden = true;
    previewObserver?.disconnect();
    $('preview-player').replaceChildren();
    $('preview-link-group').hidden = true;
    $('preview-share-actions').hidden = true;
    $('share-fallback').hidden = true;
    $('share-feedback').textContent = '';
    studentShareURL = '';
    form.reset();
    suggestedTitle = '';
    topic = null;
    mode = null;
    renderCredits?.();
    selectedTopics.clear();
    generating = false;
    generatedDesign = '';
    document.querySelectorAll('[data-topic]').forEach(item => { item.disabled = false; });
    designComplete = false;
    updateStepper();
    if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(random);
    else { random[0] = Date.now() >>> 0; random[1] = Math.floor(Math.random() * 0xffffffff); }
    blueprint = [...random].map(n => n.toString(36)).join('-');
    document.querySelectorAll('[data-topic],[data-mode]').forEach(button => button.setAttribute('aria-pressed', 'false'));
    for (const id of ['mode-step','settings-step','finish-step','duration-setting']) {
      $(id).hidden = true;
      $(id).classList.remove('revealed');
    }
    $('open-activity').disabled = true;
    $('activity-summary').textContent = '';
    $('status').textContent = '';
    setCountBounds();
    updateCount();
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
    if (event.target.matches('input:not([name=arcadeSkin]):not([name=player]),select')) followSelection(event.target);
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
  const countInput = () => $(isDocument(mode) ? 'document-count' : 'count-range');
  function validate(show = false) {
    for (const input of [countInput(), ...(mode === 'exam' ? [$('exam-minutes')] : [])]) {
      if (!input.checkValidity() || !input.value) {
        if (show) { input.reportValidity(); input.focus(); }
        return false;
      }
    }
    return !!topic && !!mode && countInput().valueAsNumber > 0;
  }
  function activityUrl(seed = blueprint) {
    const params = new URLSearchParams({topic, mode, count:String(bounded(countInput(),isDocument(mode) ? 25 : 10)), levelMin:'1', levelMax:'5', blueprint:'draw2_'+seed});
    if (mode === 'practice') params.set('questionOrder', form.elements.questionOrder.value);
    params.set('player', mode === 'practice' ? form.elements.player.value : 'standard');
    if (params.get('player') === 'arcade') params.set('arcadeSkin', form.elements.arcadeSkin.value);
    if (mode === 'exam') params.set('minutes', $('exam-minutes').value);
    const url = new URL('/play', location.origin);
    url.search = params.toString();
    return url.href;
  }
  function setCountBounds() {
    const range = $('count-range');
    range.min = mode === 'exam' ? '1' : '0';
    range.max = mode === 'exam' ? '99' : '20';
    $('count-min').textContent = range.min;
    $('count-max').textContent = range.max;
  }
  function updateCount() {
    const range = $('count-range');
    const fraction = (range.valueAsNumber - Number(range.min)) / (Number(range.max) - Number(range.min));
    $('count-value').value = range.value;
    $('count-value').style.left = `${fraction * 100}%`;
  }
  const skinCaption = $('skin-name');
  let onlineSkinIconRequested = false;
  function centerSkinCaption() {
    const circle = skinCaption.parentElement.getBoundingClientRect();
    if (!circle.width) return;
    const half = skinCaption.offsetWidth / 2;
    const center = circle.left + circle.width / 2;
    const viewport = document.documentElement.clientWidth;
    const safeCenter = Math.max(8 + half, Math.min(viewport - 8 - half, center));
    skinCaption.style.setProperty('--edge-shift', (safeCenter - center) + 'px');
  }
  new ResizeObserver(centerSkinCaption).observe(skinCaption);
  window.addEventListener('resize', centerSkinCaption);
  function update() {
    if (!topic || !mode) { updateStepper(); return; }
    $('duration-setting').hidden = mode !== 'exam';
    $('order-setting').hidden = mode !== 'practice';
    $('settings-step').classList.toggle('exam-settings', mode === 'exam');
    const printable = isDocument(mode);
    $('settings-step').classList.toggle('document-settings', printable);
    $('question-setting').hidden = printable;
    $('document-count-setting').hidden = !printable;
    $('document-count').disabled = !printable;
    setCountBounds();
    const title = $('exercise-title');
    if (!title.value || (!generatedDesign && title.value === suggestedTitle)) {
      suggestedTitle = defaultTitle();
      title.value = suggestedTitle;
    }
    const skins = $('arcade-skins'), selectedSkin = skins.querySelector('input:checked');
    const caption = $('skin-name');
    if (caption.parentElement !== selectedSkin.parentElement) {
      caption.textContent = selectedSkin.getAttribute('aria-label');
      selectedSkin.parentElement.append(caption);
    }
    skins.inert = mode !== 'practice' || form.elements.player.value !== 'arcade';
    renderCredits?.();
    if (!skins.inert) {
      centerSkinCaption();
      if (!onlineSkinIconRequested) {
        onlineSkinIconRequested = true;
        import('./assignment-arcade/skins/giphy/art.js').then(({loadGiphyIcon}) =>
          loadGiphyIcon(skins.querySelector('.online-skin-icon'))
        ).then(source => {
          iconSource = source;
          renderCredits?.();
        }).catch(() => {onlineSkinIconRequested = false;});
      }
    }
    $('player-setting').hidden = mode !== 'practice';
    const count = bounded(countInput(),printable ? 25 : 10);
    updateStepper();
    updateCount();
    const duration = mode === 'exam' ? ` · ${$('exam-minutes').value} minutes` : '';
    $('activity-summary').textContent = `${topic.split(',').map(t => topics[t]).join(', ')} · ${count} ${count === 1 ? 'question' : 'questions'}${duration}`;
    $('status').textContent = '';
  }
  document.querySelectorAll('[data-topic]').forEach(button => button.addEventListener('click', () => {
    const chosen = button.dataset.topic;
    if (selectedTopics.has(chosen)) selectedTopics.delete(chosen);
    else {
      if (chosen === 'random') selectedTopics.clear();
      selectedTopics.add(chosen);
    }
    document.body.classList.add('builder-started');
    topic = selectedTopics.has('random') ? 'random' : subjectOrder.filter(t => selectedTopics.has(t)).join(',') || null;
    document.querySelectorAll('[data-topic]').forEach(item => item.setAttribute('aria-pressed', String(selectedTopics.has(item.dataset.topic))));
    document.querySelectorAll('[data-topic]').forEach(item => {
      item.disabled = selectedTopics.has('random') && item.dataset.topic !== 'random';
    });
    if (!topic && !generatedDesign && !generating) { freshHome(); return; }
    reveal('mode-step'); update(); followSelection(button, $('mode-step'));
  }));
  document.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => {
    if (mode !== button.dataset.mode) {
      designComplete = false;
      if (isDocument(button.dataset.mode)) $('document-count').value = '25';
    }
    mode = button.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    reveal('settings-step'); reveal('finish-step'); update();
    if ($('creator-preview').hidden && mode === 'practice' && matchMedia('(max-width:800px)').matches) {
      scrollToPageBottom();
    } else {
      followSelection(button, document.querySelector('.settings-grid > :not([hidden])'));
    }
  }));
  function resetBuilder() {
    freshHome();
    form.querySelector('[data-topic]').focus({preventScroll:true});
  }
  $('start-again').addEventListener('click', resetBuilder);
  $('preview-done').addEventListener('click', resetBuilder);
  $('count-range').addEventListener('input', update);
  $('document-count').addEventListener('input', update);
  $('count-range').addEventListener('change', () => {
    const next = mode === 'exam' ? document.querySelector('.actions') : document.querySelector('.settings-grid fieldset:not([hidden])') || document.querySelector('.actions');
    followSelection($('count-range'), next);
  });
  $('exercise-title').addEventListener('blur', () => {
    if (!$('exercise-title').value.trim() && topic) {
      suggestedTitle = defaultTitle();
      $('exercise-title').value = suggestedTitle;
      updateStepper();
    }
  });
  $('exam-minutes').addEventListener('input', update);
  $('arcade-skins').addEventListener('change', update);
  $('arcade-skins').addEventListener('change', () => {
    const frame = $('preview-player').querySelector('iframe');
    if (!frame) return;
    if (new URL(frame.src).searchParams.get('player') === 'arcade') {
      const id = new URL(frame.src).searchParams.get('draft');
      const draft = id && JSON.parse(sessionStorage.getItem('seemaths.draft.' + id));
      if (draft && !draft.published) {
        draft.recipe.arcadeSkin = form.elements.arcadeSkin.value;
        sessionStorage.setItem('seemaths.draft.' + id, JSON.stringify(draft));
      }
      frame.contentWindow.dispatchEvent(new Event('seemaths-skin-change'));
    } else if (!generating) {
      form.requestSubmit();
    }
  });
  form.querySelectorAll('[name="player"], [name="questionOrder"]').forEach(input => input.addEventListener('change', update));
  $('exam-minutes').addEventListener('change', () => { update(); followSelection($('exam-minutes'), $('count-range')); });
  let studentShareURL = '', noticeTimeout, previewObserver;
  function configureSharing(url, title) {
    studentShareURL = url;
    $('share-fallback').hidden = true;
    $('publish-exercise').hidden = true;
    $('preview-student-link').hidden = false;
    $('share-copy').hidden = false;
    $('preview-student-link').href = url;
    $('preview-student-link').textContent = url;
    $('preview-link-group').hidden = false;
    $('share-native').hidden = typeof navigator.share !== 'function';
    const message = `${title}\n${studentShareURL}`;
    $('share-whatsapp').href = 'https://wa.me/?' + new URLSearchParams({text:message});
    $('share-email').href = 'mailto:?' + new URLSearchParams({subject:title,body:message}).toString().replaceAll('+','%20');
    $('share-gmail').href = 'https://mail.google.com/mail/?' + new URLSearchParams({view:'cm',fs:'1',su:title,body:message});
    $('share-facebook').href = 'https://www.facebook.com/sharer/sharer.php?' + new URLSearchParams({u:studentShareURL});
    $('share-linkedin').href = 'https://www.linkedin.com/sharing/share-offsite/?' + new URLSearchParams({url:studentShareURL});
    $('preview-share-actions').hidden = false;
  }
  function showShareFallback() {
    const field = $('share-fallback');
    field.value = studentShareURL;
    field.hidden = false;
    field.focus({preventScroll:true});
    field.select();
  }
  $('share-copy').addEventListener('click', async () => {
    const url = studentShareURL;
    try {
      await navigator.clipboard.writeText(url);
      if (url !== studentShareURL) return;
      $('share-feedback').textContent = 'Exercise link copied';
      clearTimeout(noticeTimeout);
      noticeTimeout = setTimeout(() => { $('share-feedback').textContent = ''; }, 4000);
    } catch {
      if (url === studentShareURL) showShareFallback();
    }
  });
  $('share-native').addEventListener('click', async () => {
    const url = studentShareURL;
    try { await navigator.share({title:$('preview-title').textContent,url}); }
    catch (error) { if (error.name !== 'AbortError' && url === studentShareURL) showShareFallback(); }
  });
  function watchPlayerReady(frame) {
    const doc = frame.contentDocument;
    if (!doc || !frame.isConnected) return;
    const check = () => {
      const paper = doc.querySelector('.paper-question:not([hidden])');
      if (!paper && !doc.querySelector('.journey, #app > h1, #game h1, .exercise-ended-overlay')) return;
      if (paper && isDocument(new URL(frame.src).searchParams.get('mode'))) $('publish-exercise').disabled = false;
      $('preview-progress').hidden = true;
      previewObserver.disconnect();
    };
    previewObserver?.disconnect();
    previewObserver = new MutationObserver(check);
    previewObserver.observe(doc.body, {childList:true, subtree:true});
    check();
  }
  async function assignmentLink(exercise, title) {
    const params = new URL(exercise).searchParams;
    const recipe = Object.fromEntries(params);
    for (const key of ['count','levelMin','levelMax','minutes']) if (key in recipe) recipe[key] = Number(recipe[key]);
    if (recipe.player === 'arcade') {
      const {selectStages} = await import('/assignment-arcade/campaign.js');
      recipe.stages = await selectStages(recipe);
    }
    const id = crypto.randomUUID();
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), n=>n.toString(16).padStart(2,'0')).join('');
    const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode('creator:'+token));
    const key = Array.from(new Uint8Array(digest), n=>n.toString(16).padStart(2,'0')).join('');
    sessionStorage.setItem('seemaths.draft.'+id, JSON.stringify({recipe,title,token,key}));
    const preview = new URL(exercise);
    preview.searchParams.set('draft',id);
    preview.searchParams.set('creator','1');
    return {previewURL:preview.href, studentURL:''};
  }
  $('publish-exercise').onclick = async () => {
    const button = $('publish-exercise'), frame = $('preview-player').querySelector('iframe');
    if (!frame || button.disabled) return;
    const id = new URL(frame.src).searchParams.get('draft');
    button.disabled = true;
    $('share-error').hidden = true;
    try {
      const draft = JSON.parse(sessionStorage.getItem('seemaths.draft.'+id));
      if (!draft) throw new Error('This draft is unavailable. Generate the exercise again to share it.');
      let state = {};
      if (!isDocument(draft.recipe.mode)) {
        const {snapshotDraft} = await import('/student-session.js?v=21');
        state = await snapshotDraft(id,draft.recipe);
      }
      const response = await fetch('/api/assignments/'+id+'/publish',{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+draft.token},body:JSON.stringify({recipe:{...draft.recipe,title:draft.title},...state})});
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not create the exercise.');
      const storageKey = 'seemaths.assignments.managed.v1';
      let existing = [];
      try { existing = JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch {}
      localStorage.setItem(storageKey, JSON.stringify([{id:data.id,key:data.managementToken,reference:data.reference,title:data.title,recipe:data.recipe,createdAt:data.createdAt,expiresAt:data.expiresAt}, ...existing.filter(a => a.id !== data.id)]));
      if (data.creatorKey) sessionStorage.setItem('seemaths.creator.key.' + data.id, data.creatorKey);
      draft.published=true;
      sessionStorage.setItem('seemaths.draft.'+id,JSON.stringify(draft));
      frame.contentWindow?.dispatchEvent(new Event('online'));
      if (!frame.isConnected) return;
      const {studentAssignmentURL} = await import('/assignment-links.js?v=3');
      configureSharing(studentAssignmentURL(data),draft.title);
      $('share-copy').click();
    } catch(error) {
      if (frame.isConnected) {
        $('share-error').textContent = error.message || 'Could not publish. Please try again.';
        $('share-error').hidden = false;
      }
    } finally { if (frame.isConnected) button.disabled = false; }
  };
  function showPreview(title, previewURL, studentURL) {
    $('preview-title').textContent = title;
    const frame = document.createElement('iframe');
    frame.title = title;
    frame.addEventListener('load', () => watchPlayerReady(frame));
    frame.src = previewURL;
    studentShareURL = studentURL || '';
    $('share-feedback').textContent='';
    $('share-fallback').hidden=true;
    const draft = new URL(previewURL).searchParams.has('draft');
    $('share-error').hidden = true;
    const printable = isDocument(new URL(previewURL).searchParams.get('mode'));
    $('publish-exercise').textContent = printable ? 'Share' : 'Share with students';
    $('publish-exercise').disabled = printable;
    $('publish-exercise').hidden = !draft;
    $('preview-student-link').hidden = true;
    $('share-copy').hidden = true;
    $('preview-link-group').hidden = !draft;
    $('preview-share-actions').hidden = true;
    if (studentURL) configureSharing(studentURL, frame.title);
    $('preview-player').replaceChildren(frame);
  }

  {
    const draftKey='seemaths.local-preview.draft';
    function saveBuilder() {
      if (!generatedDesign) {sessionStorage.removeItem(draftKey);return;}
      const frame=$('preview-player').querySelector('iframe');
      const draft={topics:[...selectedTopics], mode, blueprint, generatedDesign, designComplete, suggestedTitle,
        title:$('exercise-title').value, count:$('count-range').value, documentCount:$('document-count').value, minutes:$('exam-minutes').value,
        player:form.elements.player.value, order:form.elements.questionOrder.value, skin:form.elements.arcadeSkin.value,
        preview:frame && {url:frame.src,title:frame.title,studentURL:studentShareURL}, scroll:scrollY};
      sessionStorage.setItem(draftKey,JSON.stringify(draft));
    }
    window.addEventListener('preview-before-reload',saveBuilder);
    window.addEventListener('pagehide',saveBuilder);
    window.addEventListener('pageshow', () => {
      const draft=JSON.parse(sessionStorage.getItem(draftKey) || 'null');
      sessionStorage.removeItem(draftKey);
      if (!draft) return;
      for (const button of form.querySelectorAll('[data-topic]')) {
        if (draft.topics.includes(button.dataset.topic)) button.click();
      }
      Array.from(form.querySelectorAll('[data-mode]')).find(b=>b.dataset.mode===draft.mode)?.click();
      blueprint=draft.blueprint; generatedDesign=draft.generatedDesign;
      designComplete=draft.designComplete; suggestedTitle=draft.suggestedTitle;
      $('exercise-title').value=draft.title; $('count-range').value=draft.count; $('exam-minutes').value=draft.minutes;
      $('document-count').value=draft.documentCount ?? '25';
      if (!$('exam-minutes').value) $('exam-minutes').value='30';
      form.elements.player.value=draft.player; form.elements.questionOrder.value=draft.order;
      form.elements.arcadeSkin.value=draft.skin;
      update();
      if (draft.preview) {
        $('creator-preview').hidden=false;
        showPreview(draft.preview.title,draft.preview.url,draft.preview.studentURL);
      }
      cancelAnimationFrame(scrollFrame);
      window.scrollTo({top:draft.scroll,behavior:'instant'});
    });
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (generating || !validate(true) || generatedDesign === designKey()) return;
    const generatingBlueprint = blueprint;
    const submittedDesign = designKey(), title = currentTitle();
    const exercise = activityUrl();
    generating = true;
    updateStepper();
    $('status').textContent = '';
    try {
      if (!generatedDesign) $('preview-title').textContent = title;
      previewObserver?.disconnect();
      $('creator-preview').hidden = false;
      $('preview-progress').hidden = false;
      cancelAnimationFrame(scrollFrame);
      $('creator-preview').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
      const {previewURL, studentURL} = await assignmentLink(exercise, title);
      if (blueprint !== generatingBlueprint) return;
      generatedDesign = submittedDesign;
      generating = false;
      designComplete = true;
      updateStepper();
      showPreview(title, previewURL, studentURL);
    } catch (error) {
      if (blueprint !== generatingBlueprint) return;
      $('creator-preview').hidden = !generatedDesign;
      $('preview-progress').hidden = true;
      generating = false;
      updateStepper();
      $('status').textContent = error.message;
    }
  });
})();
