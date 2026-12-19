import {stageBars,historyViewControl,legend,createLevelPreview,watchAssignmentProgress} from './arcade-bars.js?v=10';
import {assignmentDateParts,assignmentProgressDot} from '/assignment-display.js?v=4';
import {studentAssignmentURL} from '/assignment-links.js?v=3';
import '/assignment-library.js?v=2';
const root = document.querySelector("#app");
const reloadIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M17.65 6.35A7.95 7.95 0 0 0 12 4a8 8 0 1 0 7.75 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4z"/></svg>';
const topics = {
  random: "Mixed maths",
  algebra: "Algebra",
  arithmetic: "Arithmetic",
  geometry: "Geometry",
  measurement: "Measurement",
  number: "Number",
  statistics: "Statistics",
};
const topicLabel = value => value.split(",").map(topic => topics[topic] || topic).join(", ");
const mineKey = "seemaths.assignments.managed.v1";
const studentKey = (id) => `seemaths.assignments.student.v1.${id}`;
let config,
  toastTimer,
  storageFailed = false;
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const ref = value => String(value).padStart(4,"0");
const date = (timestamp) =>
  new Date(timestamp * 1000).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const expiryDate = (timestamp) =>
  new Date(timestamp * 1000).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
const ago = (timestamp) => {
  const seconds = Math.max(0, Math.floor(Date.now() / 1000 - timestamp));
  return seconds < 60
    ? "Just now"
    : seconds < 3600
      ? `${Math.floor(seconds / 60)} min ago`
      : `${Math.floor(seconds / 3600)} hr ago`;
};
const studentNumber = (number) => String(number).padStart(2, "0");
const questionCount = recipe => `${recipe.count} ${recipe.count === 1 ? 'question' : 'questions'}`;
const modeLabels = {practice:'Practice', exam:'Exam', workbook:'Workbook', solutions:'Solution'};
const isDocument = recipe => recipe.mode === 'workbook' || recipe.mode === 'solutions';
const modeLabel = recipe => recipe.player === 'arcade' ? 'Arcade' : modeLabels[recipe.mode];
const recipeSummary = (recipe) =>
  `${questionCount(recipe)} · ${modeLabel(recipe)} · Levels ${recipe.levelMin}–${recipe.levelMax}`;
const privateURL = (id, key) =>
  `${location.origin}/manage/${id}#key=${encodeURIComponent(key)}`;
const studentURL = (id) => `${location.origin}/a/${id}`;

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    storageFailed = true;
    return false;
  }
}
function storageAvailable() {
  try {
    localStorage.setItem("seemaths.storage-check", "1");
    localStorage.removeItem("seemaths.storage-check");
    return true;
  } catch {
    return false;
  }
}
function savedAssignments() {
  const entries = read(mineKey, []);
  return Array.isArray(entries)
    ? entries.filter(
        (e) =>
          e &&
          /^[a-f0-9-]{36}$/.test(e.id) &&
          typeof e.key === "string",
      )
    : [];
}
function remember(assignment, key) {
  return write(mineKey, [
    {
      id: assignment.id,
      key,
      reference: assignment.reference,
      recipe: assignment.recipe,
      createdAt: assignment.createdAt,
      expiresAt: assignment.expiresAt,
    },
    ...savedAssignments().filter((a) => a.id !== assignment.id),
  ]);
}
function toast(message) {
  const element = document.querySelector("#toast");
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (element.hidden = true), 4000);
}
async function copy(text, message = "Link copied") {
  try {
    await navigator.clipboard.writeText(text);
    if(message) toast(message);
    return true;
  } catch {
    const dialog = document.createElement("dialog");
    dialog.innerHTML =
      '<h2>Copy this link</h2><p class="muted small">Select and copy the complete link.</p><input class="search-input" readonly aria-label="Link to copy"><div class="actions"><button class="secondary">Done</button></div>';
    dialog.querySelector("input").value = text;
    document.body.append(dialog);
    dialog.querySelector("button").onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
  if (typed) word.focus();
    dialog.querySelector("input").select();
    return false;
  }
}
function download(name, text, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const moderatorPath = "/api/assignments/moderator";
async function moderatorControls(directory) {
  if (location.hostname !== "seemaths.org" && !["localhost","127.0.0.1"].includes(location.hostname)) return false;
  const {moderator} = await api(moderatorPath + "/session").catch(() => ({moderator:false}));
  if (!directory) return moderator;
  const control = document.createElement("button");
  control.className = moderator ? "moderator avatar" : "secondary moderator";
  control.textContent = moderator ? "M" : "Moderator";
  if (moderator) {
    control.setAttribute("aria-label", "Log out as moderator");
    control.onclick = async () => {
      if (!await confirmAction("Log out?", "", false, "Log out")) return;
      try {
        await api(moderatorPath + "/logout", {method:"POST"});
        location.replace("/exercises");
      } catch (e) { toast(e.message); }
    };
  } else {
    control.onclick = () => location.assign(moderatorPath + "/login");
  }
  document.querySelector(".masthead").append(control);
  if (new URLSearchParams(location.search).get("login") === "failed") {
    history.replaceState(null,"","/exercises");
    toast("Moderator sign-in failed.");
  }
  return moderator;
}

async function confirmAction(title, description, typed, label = "Delete") {
  const dialog = document.querySelector("#confirm-dialog");
  document.querySelector("#confirm-title").textContent = title;
  document.querySelector("#confirm-description").textContent = description;
  const confirm = document.querySelector("#confirm-button");
  confirm.textContent = label;
  const word = document.querySelector("#delete-word");
  word.hidden = !typed;
  word.value = "";
  confirm.disabled = typed;
  word.oninput = () => { confirm.disabled = word.value !== "delete"; };
  dialog.returnValue = "";
  dialog.showModal();
  if (typed) word.focus();
  return new Promise((resolve) =>
    dialog.addEventListener(
      "close",
      () => resolve(dialog.returnValue === "confirm" && (!typed || word.value === "delete")),
      { once: true },
    ),
  );
}
async function api(path, { method = "GET", body, key } = {}) {
  const response = await fetch(path, {
    signal: AbortSignal.timeout(15000),
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) {
    const detail =
      typeof data.detail === "string"
        ? data.detail
        : "Check the exercise settings and try again.";
    const error = new Error(detail);
    error.status = response.status;
    throw error;
  }
  return data;
}
function errorPage(error) {
  root.innerHTML = `<section class="error-page"><p class="eyebrow">See Maths exercises</p><h1>${error.status === 410 ? "Exercise expired" : error.status === 404 ? "Exercise unavailable" : error.status === 403 ? "Private link needed" : "Could not open this page"}</h1><p class="muted">${escape(error.message)}</p><div class="actions"><a class="primary" href="/exercises">Exercises</a><button class="secondary" id="retry">Try again</button></div></section>`;
  document.querySelector("#retry").onclick = () => location.reload();
}
const shareIcon = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m-4 4 4-4 4 4M8 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-3"/></svg>`;
function shareButton(item) {
  return `<button class="get-assignment-link" type="button" data-assignment-id="${escape(item.id)}" aria-label="Share exercise ${ref(item.reference)}" aria-expanded="false" aria-controls="exercise-share-options">${shareIcon} Share</button>`;
}
function openShare(button, item) {
  const url = studentAssignmentURL(item);
  const title = item.title || topicLabel(item.recipe.topic);
  const message = `${title}\n${url}`;
  const previous = document.querySelector('#exercise-share-options');
  const toggling = previous?.anchorButton === button;
  if (previous) { previous.anchorButton.setAttribute('aria-expanded','false'); previous.hidePopover(); }
  void copy(url);
  if (toggling) return;
  previous?.remove();
  const panel = document.createElement('div');
  panel.id = 'exercise-share-options';
  panel.popover = 'auto';
  panel.anchorButton = button;
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Share exercise');
  panel.innerHTML = `<button type="button" data-share="copy" aria-label="Copy link" title="Copy link"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h4"/></svg></button>
<button type="button" hidden data-share="native" aria-label="Share" title="Share"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m-4 4 4-4 4 4M8 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-3"/></svg></button>
<a target="_blank" rel="noopener noreferrer" data-share="whatsapp" aria-label="Share on WhatsApp" title="Share on WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 11.7a8.6 8.6 0 0 1-12.8 7.5L3 20.5l1.3-4.6a8.6 8.6 0 1 1 16.2-4.2Z"/><path d="m8.3 7.3 1.5 2.4-1 1.1a8 8 0 0 0 4.2 4l1-1.1 2.5 1.3c-.4 1.8-1.7 2.2-3.2 1.6-3.9-1.5-6.4-4.4-6.8-7.1-.2-1 .5-2 1.8-2.2Z"/></svg></a>
<a data-share="email" aria-label="Share by email" title="Share by email"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg></a>
<a target="_blank" rel="noopener noreferrer" data-share="gmail" aria-label="Share with Gmail" title="Share with Gmail"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V6l8 6 8-6v13" stroke="#4285f4" stroke-width="3"/><path d="m4 6 8 6 8-6" stroke="#ea4335" stroke-width="3"/><path d="M4 12V6l3 2.3" stroke="#c5221f" stroke-width="3"/><path d="M20 12V6l-3 2.3" stroke="#fbbc04" stroke-width="3"/><path d="M20 12v7" stroke="#34a853" stroke-width="3"/></svg></a>
<a target="_blank" rel="noopener noreferrer" data-share="facebook" aria-label="Share on Facebook" title="Share on Facebook"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="M14 22v-9h3l.5-3.5H14V7.3c0-1 .3-1.7 1.8-1.7h1.9V2.5a24 24 0 0 0-2.8-.2C12.1 2.3 10 4 10 7v2.5H7V13h3v9Z"/></svg></a>
<a target="_blank" rel="noopener noreferrer" data-share="linkedin" aria-label="Share on LinkedIn" title="Share on LinkedIn"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="M5.5 8.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM4 10h3v10H4Zm5.5 0h3v1.4c.5-.9 1.5-1.6 3-1.6 3.1 0 3.5 2 3.5 4.6V20h-3v-5c0-1.2 0-2.7-1.7-2.7s-1.8 1.3-1.8 2.6V20h-3Z"/></svg></a>`;
  panel.querySelector('[data-share="copy"]').onclick = () => copy(url);
  const native = panel.querySelector('[data-share="native"]');
  native.hidden = typeof navigator.share !== 'function';
  native.onclick = async () => {
    try { await navigator.share({title, url}); }
    catch (error) { if (error.name !== 'AbortError') toast('Could not open sharing options'); }
  };
  const destinations = {
    whatsapp: 'https://wa.me/?' + new URLSearchParams({text:message}),
    email: 'mailto:?' + new URLSearchParams({subject:title,body:message}).toString().replaceAll('+','%20'),
    gmail: 'https://mail.google.com/mail/?' + new URLSearchParams({view:'cm',fs:'1',su:title,body:message}),
    facebook: 'https://www.facebook.com/sharer/sharer.php?' + new URLSearchParams({u:url}),
    linkedin: 'https://www.linkedin.com/sharing/share-offsite/?' + new URLSearchParams({url})
  };
  for (const [name, href] of Object.entries(destinations)) panel.querySelector(`[data-share="${name}"]`).href = href;
  document.body.append(panel);
  panel.showPopover({source:button});
  button.setAttribute('aria-expanded','true');
  function position() {
    if (!button.isConnected) { panel.hidePopover(); return; }
    const rect = button.getBoundingClientRect();
    panel.style.left = Math.max(6, Math.min(rect.right-panel.offsetWidth, document.documentElement.clientWidth-panel.offsetWidth-6))+'px';
    panel.style.top = (rect.top >= panel.offsetHeight+6 ? rect.top-panel.offsetHeight-6 : rect.bottom+6)+'px';
  }
  position();
  window.addEventListener('resize', position);
  window.addEventListener('scroll', position, true);
  panel.addEventListener('toggle', event => {
    if (event.newState !== 'closed') return;
    if (document.getElementById(panel.id)?.anchorButton === button || !button.isConnected) button.setAttribute('aria-expanded','false');
    window.removeEventListener('resize',position);
    window.removeEventListener('scroll',position,true);
    panel.remove();
  });
}
function listItem(item) {
  const createdAt=item.createdAt ?? item.expiresAt-(config.lifetimeDays || 5)*86400;
  const dates=assignmentDateParts(createdAt,item.expiresAt);
  return `<article class="assignment-item"><a class="assignment-number reference" href="/manage/${item.id}" aria-label="View exercise ${ref(item.reference)}">${ref(item.reference)}</a><div class="assignment-topic">${isDocument(item.recipe) ? '' : `<span class="student-count" role="img" aria-label="${item.studentCount ?? 0} student IDs created" title="${item.studentCount ?? 0} student IDs created">${item.studentCount ?? 0}</span>`}<h3 title="${escape(item.title || topicLabel(item.recipe.topic))}"><a href="/manage/${item.id}">${escape(item.title || topicLabel(item.recipe.topic))}</a></h3></div><span>${questionCount(item.recipe)}${isDocument(item.recipe) ? ` · ${modeLabel(item.recipe)}` : ''}</span><span class="assignment-dates">${dates.created} <span class="${dates.expiresToday ? 'expires-today' : ''}">(${dates.expiry})</span></span>${shareButton(item)}</article>`;
}
function searchTerm(value) {
  let term=value.trim();
  try {const url=new URL(term,location.origin);if(term.includes('/') || url.searchParams.has('assignment')) term=url.searchParams.get('assignment') || url.pathname.split('/').filter(Boolean).at(-1) || term;} catch {}
  return term.toLowerCase().replaceAll('-','');
}
async function refreshLegacyReferences() {
  const saved=savedAssignments();
  if(!saved.some(a=>String(a.reference).length!==4 || a.expiresAt<=Date.now()/1000)) return;
  try {
    const current=new Map();
    for(let offset=0;offset<saved.length;offset+=100){
      const ids=saved.slice(offset,offset+100).map(a=>a.id).join(',');
      const data=await api(`/api/assignments?ids=${encodeURIComponent(ids)}`);
      for(const item of data.assignments)current.set(item.id,item);
    }
    write(mineKey,saved.filter(a=>current.has(a.id)).map(a=>({...a,...current.get(a.id)})));
  } catch {toast('Could not update saved exercise numbers. Reopen the page to try again.');}
}
async function home() {
  document.body.classList.add('exercise-list-view');
  await refreshLegacyReferences();
  const saved=savedAssignments();
  let mine=new URLSearchParams(location.search).get('view')==='mine' && saved.length>0;
  root.innerHTML=`<h1 class="visually-hidden">Exercises</h1>
    <div class="assignment-toolbar"><button type="button" class="reload-assignments" id="reload-assignments" aria-label="Reload exercises" title="Reload exercises">${reloadIcon}</button><form id="search-form" class="assignment-search" role="search"><input class="search-input" id="query" type="search" maxlength="2048" placeholder="Exercise link, ID, reference or topic" aria-label="Search exercises"><button type="submit">Search</button></form>
    <div class="assignment-filters">${saved.length ? `<button type="button" class="mine-filter" id="mine-only" aria-pressed="${mine}"><span class="filter-tick" aria-hidden="true">✓</span>My Exercises</button>` : ''}</div></div>
    <section class="assignment-results"><h2 id="list-heading" class="visually-hidden">All Exercises</h2><p id="list-note" class="visually-hidden" hidden>Exercises created in this browser.</p><div class="assignment-list" id="results"></div><div class="actions" id="pagination"></div></section>`;
  let offset=0, requestVersion=0;
  const input=document.querySelector('#query');
  async function search() {
    const version=++requestVersion;
    const target=document.querySelector('#results');
    document.querySelector('#list-heading').textContent=mine?'My Exercises':'All Exercises';
    document.querySelector('#list-note').hidden=!mine;
    let rows=[];
    try {
      if(mine){
        const term=searchTerm(input.value);
        const matches=savedAssignments().filter(a=>[a.id,a.reference,a.title || '',topicLabel(a.recipe.topic)].some(value=>String(value).toLowerCase().replaceAll('-','').includes(term)));
        const page=matches.slice(offset,offset+25);
        if(page.length){
          const data=await api(`/api/assignments?ids=${encodeURIComponent(page.map(a=>a.id).join(','))}`);
          const current=new Map(data.assignments.map(a=>[a.id,a]));
          rows=page.filter(a=>current.has(a.id)).map(a=>({...a,...current.get(a.id)}));
          const pageIds=new Set(page.map(a=>a.id));
          write(mineKey,savedAssignments().filter(a=>!pageIds.has(a.id)||current.has(a.id)).map(a=>current.has(a.id)?{...a,...current.get(a.id)}:a));
        }
      } else rows=(await api(`/api/assignments?q=${encodeURIComponent(searchTerm(input.value))}&offset=${offset}`)).assignments;
      if(version!==requestVersion) return;
      target.innerHTML=rows.length?rows.map(a=>listItem(a)).join(''):'<p class="muted">No active exercises found.</p>';
      target.querySelectorAll('.get-assignment-link').forEach((button,index) => {
        button.onclick = () => openShare(button,rows[index]);
      });
      document.querySelector('#pagination').innerHTML=`${offset?'<button class="secondary" id="previous-page">Previous</button>':''}${rows.length===25?'<button class="secondary" id="next-page">More exercises</button>':''}`;
      document.querySelector('#previous-page')?.addEventListener('click',()=>{offset-=25;search();});
      document.querySelector('#next-page')?.addEventListener('click',()=>{offset+=25;search();});
    } catch(error){if(version!==requestVersion)return;target.innerHTML='<p class="muted">Could not load exercises. Use Search to try again.</p>';toast(error.message);}
  }
  document.querySelector('#reload-assignments').onclick=async e=>{const button=e.currentTarget;button.disabled=true;try{await search();}finally{button.disabled=false;}};
  document.querySelector('#search-form').onsubmit=e=>{e.preventDefault();offset=0;search();};
  document.querySelector('#mine-only')?.addEventListener('click',e=>{mine=!mine;e.currentTarget.setAttribute('aria-pressed',String(mine));offset=0;history.replaceState(null,'',mine?'/exercises?view=mine':'/exercises');search();});
  await search();
}

function examProgressRow(recipe, student) {
  const start = student.examStartedAt ?? student.startedAt;
  const duration = recipe.minutes * 60;
  const elapsed = Math.min(duration, Math.max(0, student.completedAt
    ? (student.examStartedAt ? student.activeSeconds : student.completedAt - start)
    : Math.floor(Date.now() / 1000) - start));
  const remaining = duration - elapsed;
  const minutes = Math.ceil(remaining / 60);
  const remainingText = minutes >= 60
    ? `${Math.floor(minutes / 60)}h ${minutes % 60}m`
    : `${minutes} min`;
  const answered = student.examAttempted ?? student.answered;
  const status = student.completedAt ? `Score ${student.correct}/${recipe.count}`
    : remaining ? `${remainingText} remaining` : 'Time ended · awaiting submission';
  return `<div class="student-progress-row exam-progress-row"><span class="student-number">${studentNumber(student.number)}</span>
    <div class="exam-progress">
      <div class="exam-progress-label"><strong>${answered}/${recipe.count} answered</strong><span>${status}</span></div>
      <progress value="${elapsed}" max="${duration}" aria-label="Exam time elapsed"></progress>
      <small>Started ${expiryDate(start)}</small>
    </div></div>`;
}

async function dashboard(id) {
  const fragment = new URLSearchParams(location.hash.slice(1)),
    stored = savedAssignments().find((a) => a.id === id),
    key = fragment.get("key") || stored?.key;
  const progressPath=`/api/assignments/${id}/manage`;
  const moderatorSession = moderatorControls(false);
  const assignment = await api(progressPath, { key });
  if (key && remember(assignment, key))
    history.replaceState(null, "", location.pathname);
  else if(key)
    toast("Browser storage is unavailable. Save your private management link.");
  history.replaceState(null,"",location.pathname);
  const arcade=assignment.recipe.player==="arcade";
  const printable = isDocument(assignment.recipe);
  const exam=assignment.recipe.mode==="exam";
  root.innerHTML = `<div class="dashboard-heading"><p class="assignment-reference-tag" aria-label="Exercise ${ref(assignment.reference)}">${ref(assignment.reference)}</p><div class="dashboard-topic"><h1>${escape(assignment.title || topicLabel(assignment.recipe.topic))}</h1>${shareButton(assignment)}</div><div class="heading-meta"><span>${questionCount(assignment.recipe)}</span><span>${modeLabels[assignment.recipe.mode]}</span>${printable ? '' : `<span>Levels ${assignment.recipe.levelMin}–${assignment.recipe.levelMax}</span>`}<span>Expires ${expiryDate(assignment.expiresAt)}</span>${printable ? '' : `<button class="quiet refresh-progress" id="refresh" aria-label="Refresh progress" title="Refresh progress">${reloadIcon}</button>`}${arcade?legend:''}</div></div>
  ${printable ? '' : `<section class="panel students-panel${arcade?' arcade-progress':''}" aria-label="Student progress"><div id="students"></div></section>
  <fieldset class="panel no-progress-panel" hidden><legend>No progress yet</legend><ul id="no-progress-students" role="list"></ul></fieldset>`}
  <div class="dashboard-footer"><div class="actions">${printable ? `<a class="secondary" href="${escape(studentAssignmentURL(assignment))}">Open ${modeLabel(assignment.recipe).toLowerCase()}</a>` : '<button class="secondary" id="export-results">Download results</button>'}<button class="danger" id="delete-assignment" hidden>Delete</button></div></div><p class="error-text" id="dashboard-error" role="alert"></p>`;
  let moderator = false;
  async function deleteAssignment() {
    if (
      !(await confirmAction(
        moderator ? "Delete exercise " + ref(assignment.reference) + "?" : "Delete this exercise?",
        moderator ? "Permanently removes this exercise and all results." :
        printable ? 'This permanently deletes the published document and disables its shared link.'
          : 'This permanently deletes the exercise and every student’s stored progress, including work in progress. Active students return to PIN entry 10 seconds after their next progress update discovers the deletion.',
        moderator,
      ))
    )
      return;
    try {
      if (moderator) {
        await api(moderatorPath + "/" + id, {method:"DELETE", body:{
          confirm:document.querySelector("#delete-word").value, reference:assignment.reference
        }});
      } else {
        await api(progressPath, {method:"DELETE", key});
      }
      write(
        mineKey,
        savedAssignments().filter((a) => a.id !== id),
      );
      location.assign("/exercises");
    } catch (e) {
      toast(e.message);
    }
  }
  const deleteButton = document.querySelector('#delete-assignment');
  moderatorSession.then(active => {
    moderator = active;
    if (active) document.querySelector(".dashboard-topic").append(deleteButton);
    deleteButton.hidden = !active && !key;
  });
  deleteButton.onclick = deleteAssignment;
  const share = document.querySelector(".get-assignment-link");
  share.onclick = () => openShare(share,assignment);
  if (printable) return;
  let latest = assignment,
    busy = false;
  const tableStudents=new Set();
  const preview=arcade ? createLevelPreview(()=>latest) : null;
  function render(data) {
    const focusedView=document.activeElement?.closest('.history-control button')?.dataset;
    latest = data;
    const withProgress = [];
    const withoutProgress = [];
    for (const student of data.students) {
      const hasProgress = exam ? Boolean(student.examStartedAt || student.completedAt) : student.answers.some(answer =>
        answer.correct === true ||
        (arcade && (Object.keys(answer.levels || {}).length > 0 || answer.bonusStreak))
      );
      (hasProgress ? withProgress : withoutProgress).push(student);
    }
    const noProgressPanel = document.querySelector(".no-progress-panel");
    noProgressPanel.hidden = withoutProgress.length === 0;
    document.querySelector("#no-progress-students").innerHTML =
      withoutProgress.map(student => `<li>${escape(student.number)}</li>`).join("");
    const students = document.querySelector("#students");
    students.closest(".students-panel").hidden = data.students.length > 0 && withProgress.length === 0;
    students.innerHTML = withProgress.length
      ? `<div class="student-progress-list">${withProgress.map(s => {
          if (arcade) {
            const table=tableStudents.has(s.id);
            return `<div class="student-progress-row"><div class="student-history-id"><span class="student-number">${studentNumber(s.number)}</span>${historyViewControl(s,table)}</div><div class="student-history-content"><div class="student-progress-dots" aria-label="Stage progress" ${table?'hidden':''}>${stageBars(data.recipe,s,escape)}</div>${table?stageBars(data.recipe,s,escape,true):''}</div></div>`;
          }
          if (exam) return examProgressRow(data.recipe, s);
          const minutes = Math.floor((s.activeSeconds || 0) / 60);
          const duration = minutes>=60 ? Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0') : minutes ? `${minutes} ${minutes === 1 ? 'min' : 'mins'}` : s.activeSeconds ? '<1 min' : '0 mins';
          return `<div class="student-progress-row"><span class="student-number">${studentNumber(s.number)}</span><div class="student-progress-dots" aria-label="Question progress">${Array.from({length:data.recipe.count},(_,index) => {
            const answer=s.answers.find(a=>a.index===index+1);
            const {state,label}=assignmentProgressDot(data.recipe.player,answer);
            return `<span class="progress-dot ${state}" role="img" aria-label="Question ${index+1}: ${label}" title="Question ${index+1}: ${label}"></span>`;
          }).join('')}</div><span class="student-time" aria-label="Time spent">${escape(duration)}</span></div>`;
        }).join('')}</div>`
      : `<div class="empty"><div class="empty-mark" aria-hidden="true">÷</div><h3>No students have started yet.</h3><p>${data.closed ? "This exercise is closed to new students." : "Share the student link. Progress will appear here as students work."}</p></div>`;
    preview?.sync();
    if (focusedView) document.querySelector(`.history-control button[data-student="${CSS.escape(focusedView.student)}"][data-view="${focusedView.view}"]`)?.focus({preventScroll:true});
  }
  async function refresh() {
    if (busy || (document.hidden && !arcade)) return;
    busy = true;
    const button = document.querySelector("#refresh"); button.disabled = true;
    try {
      const next=await api(progressPath, { key });
      if(arcade || exam){
        for(const student of latest.students){
          const index=next.students.findIndex(s=>s.id===student.id);
          if(index<0)next.students.push(student);
          else if(next.students[index].revision<student.revision)next.students[index]=student;
        }
        next.students.sort((a,b)=>a.number-b.number);
      }
      render(next);
      document.querySelector("#dashboard-error").textContent = "";
    } catch (e) {
      if ([404, 410, 403].includes(e.status)) {
        errorPage(e);
        return;
      }
      document.querySelector("#dashboard-error").textContent =
        "Showing the last saved progress. " + e.message;
    } finally {
      busy = false; button.disabled = false;
    }
  }
  render(assignment);
  if(arcade){
    document.querySelector('#students').onclick=e=>{
      const control=e.target.closest('.history-control button');
      if (control) {
        const {student,view}=control.dataset;
        if ((view==='table')!==tableStudents.has(student)) {
          if (view==='table') tableStudents.add(student);
          else tableStudents.delete(student);
          render(latest);
        }
        return;
      }
      const button=e.target.closest('.level-segment');
      if(button)preview.open(button);
    };
  }
  if (arcade || exam) {
    watchAssignmentProgress(id,student=>{
      const old=latest.students.find(s=>s.id===student.id);
      if(old && old.revision>=student.revision)return;
      render({...latest,students:[...latest.students.filter(s=>s.id!==student.id),student].sort((a,b)=>a.number-b.number)});
    },refresh);
  }
  if (exam) {
    const timer = setInterval(() => { if (!document.hidden) render(latest); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) render(latest); });
    window.addEventListener('pagehide', event => { if (!event.persisted) clearInterval(timer); });
  }
  document.querySelector("#refresh").onclick = refresh;
  document.querySelector("#export-results").onclick = () => {
    const rows = [
      [
        "Student number",
        "Answered",
        "Questions",
        "Correct",
        "Checked",
        "Completed",
      ],
      ...latest.students.map((s) => [
        s.number,
        exam ? s.examAttempted ?? s.answered : s.answered,
        latest.recipe.count,
        exam && !s.completedAt ? "" : s.correct,
        exam && !s.completedAt ? "" : s.answers.filter((a) => typeof a.correct === "boolean").length,
        s.completedAt ? "Yes" : "No",
      ]),
    ];
    download(
      `seemaths-${ref(latest.reference)}-results.csv`,
      rows.map((r) => r.join(",")).join("\n"),
      "text/csv",
    );
  };

}


try {
  config = await api("/api/config");
  const parts = location.pathname.split("/").filter(Boolean);
  if (parts[0] === "manage" && parts[1]) await dashboard(parts[1]);
  else if (parts[0] === "a" && parts[1]) location.replace(studentAssignmentURL(await api(`/api/assignments/${parts[1]}`)));
  else {
    if (parts[0] === "exercises") moderatorControls(true);
    await home();
  }
} catch (error) {
  errorPage(error);
}

window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});
