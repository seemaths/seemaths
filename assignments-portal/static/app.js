import {stageBars,historyViewControl,legend,createLevelPreview,watchLevels} from './arcade-bars.js?v=6';
import {assignmentDateLabel,assignmentProgressDot} from '/assignment-display.js?v=3';
import {studentAssignmentURL} from '/assignment-links.js?v=2';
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
const recipeSummary = (recipe) =>
  `${questionCount(recipe)} · ${recipe.player === 'arcade' ? 'Arcade' : recipe.mode === "exam" ? "Exam" : "Practice"} · Levels ${recipe.levelMin}–${recipe.levelMax}`;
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
function purgeExpiredSessions() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith("seemaths.assignments.student.v1.")) continue;
      const session = read(key, null);
      if (session?.expiresAt && session.expiresAt <= Date.now() / 1000)
        localStorage.removeItem(key);
    }
    write(mineKey, savedAssignments());
  } catch {
    storageFailed = true;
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
          typeof e.key === "string" &&
          e.expiresAt > Date.now() / 1000,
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
async function confirmAction(title, description, label = "Delete") {
  const dialog = document.querySelector("#confirm-dialog");
  document.querySelector("#confirm-title").textContent = title;
  document.querySelector("#confirm-description").textContent = description;
  document.querySelector("#confirm-button").textContent = label;
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) =>
    dialog.addEventListener(
      "close",
      () => resolve(dialog.returnValue === "confirm"),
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
function listItem(item) {
  const createdAt=item.createdAt ?? item.expiresAt-(config.lifetimeDays || 7)*86400;
  return `<article class="assignment-item"><a class="assignment-number reference" href="/manage/${item.id}" aria-label="View exercise ${ref(item.reference)}">${ref(item.reference)}</a><div class="assignment-topic"><span class="student-count" role="img" aria-label="${item.studentCount ?? 0} student IDs created" title="${item.studentCount ?? 0} student IDs created">${item.studentCount ?? 0}</span><h3 title="${escape(topicLabel(item.recipe.topic))}"><a href="/manage/${item.id}">${escape(topicLabel(item.recipe.topic))}</a></h3></div><span>${questionCount(item.recipe)}</span><span class="assignment-dates">${assignmentDateLabel(createdAt,item.expiresAt)}</span><button class="get-assignment-link" type="button" data-assignment-id="${item.id}" aria-label="Copy link for exercise ${ref(item.reference)}"><span>Copy link</span><span class="link-copy-icon" aria-hidden="true"><svg class="link-copy-symbol" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h4"/></svg><svg class="link-copied-tick" viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg></span><span class="link-copy-status visually-hidden" role="status" aria-live="polite"></span></button></article>`;
}
function searchTerm(value) {
  let term=value.trim();
  try {const url=new URL(term,location.origin);if(term.includes('/') || url.searchParams.has('assignment')) term=url.searchParams.get('assignment') || url.pathname.split('/').filter(Boolean).at(-1) || term;} catch {}
  return term.toLowerCase().replaceAll('-','');
}
async function refreshLegacyReferences() {
  const saved=savedAssignments();
  if(!saved.some(a=>String(a.reference).length!==4)) return;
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
        const matches=savedAssignments().filter(a=>[a.id,a.reference,topicLabel(a.recipe.topic)].some(value=>String(value).toLowerCase().replaceAll('-','').includes(term)));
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
      target.querySelectorAll('.get-assignment-link').forEach(button=>{button.onclick=async()=>{
        button.disabled=true;
        try {const item=rows.find(a=>a.id===button.dataset.assignmentId);if(await copy(studentAssignmentURL(item),null)){button.classList.add('is-copied');button.querySelector('.link-copy-status').textContent='Link copied';}}
        finally {button.disabled=false;}
      };});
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

async function dashboard(id) {
  const fragment = new URLSearchParams(location.hash.slice(1)),
    stored = savedAssignments().find((a) => a.id === id),
    key = fragment.get("key") || stored?.key;
  const progressPath=`/api/assignments/${id}/manage`;
  const assignment = await api(progressPath, { key });
  if (key && remember(assignment, key))
    history.replaceState(null, "", location.pathname);
  else if(key)
    toast("Browser storage is unavailable. Save your private management link.");
  history.replaceState(null,"",location.pathname);
  const arcade=assignment.recipe.player==="arcade";
  root.innerHTML = `<div class="dashboard-heading"><p class="assignment-reference-tag" aria-label="Exercise ${ref(assignment.reference)}">${ref(assignment.reference)}</p><div class="dashboard-topic"><h1>${escape(topicLabel(assignment.recipe.topic))}</h1><button class="secondary" id="copy-student">Copy link</button></div><div class="heading-meta"><span>${questionCount(assignment.recipe)}</span><span>${assignment.recipe.mode === "exam" ? "Exam" : "Practice"}</span><span>Levels ${assignment.recipe.levelMin}–${assignment.recipe.levelMax}</span><span>Expires ${expiryDate(assignment.expiresAt)}</span><button class="quiet refresh-progress" id="refresh" aria-label="Refresh progress" title="Refresh progress">${reloadIcon}</button>${arcade?legend:''}</div></div>
  <section class="panel students-panel${arcade?' arcade-progress':''}" aria-label="Student progress"><div id="students"></div></section>
  <div class="dashboard-footer"><div class="actions"><button class="secondary" id="export-results">Download results</button><button class="danger" id="delete-assignment">Delete</button></div></div><p class="error-text" id="dashboard-error" role="alert"></p>`;
  let latest = assignment,
    busy = false;
  const tableStudents=new Set();
  const preview=arcade ? createLevelPreview(()=>latest) : null;
  function render(data) {
    const focusedView=document.activeElement?.closest('.history-control button')?.dataset;
    latest = data;
    document.querySelector("#students").innerHTML = data.students.length
      ? `<div class="student-progress-list">${data.students.map(s => {
          if (arcade) {
            const table=tableStudents.has(s.id);
            return `<div class="student-progress-row"><div class="student-history-id"><span class="student-number">${studentNumber(s.number)}</span>${historyViewControl(s,table)}</div><div class="student-history-content"><div class="student-progress-dots" aria-label="Stage progress" ${table?'hidden':''}>${stageBars(data.recipe,s,escape)}</div>${table?stageBars(data.recipe,s,escape,true):''}</div></div>`;
          }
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
    document.querySelector("#dashboard-error").textContent = "";
  }
  async function refresh() {
    if (busy || (document.hidden && !arcade)) return;
    busy = true;
    const button = document.querySelector("#refresh"); button.disabled = true;
    try {
      const next=await api(progressPath, { key });
      if(arcade){
        for(const student of latest.students){
          const index=next.students.findIndex(s=>s.id===student.id);
          if(index<0)next.students.push(student);
          else if(next.students[index].revision<student.revision)next.students[index]=student;
        }
        next.students.sort((a,b)=>a.number-b.number);
      }
      render(next);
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
    watchLevels(id,student=>{
      const old=latest.students.find(s=>s.id===student.id);
      if(old && old.revision>=student.revision)return;
      render({...latest,students:[...latest.students.filter(s=>s.id!==student.id),student].sort((a,b)=>a.number-b.number)});
    },refresh);
  }
  if(!key) document.querySelector("#delete-assignment").hidden=true;

  document.querySelector("#refresh").onclick = refresh;
  document.querySelector("#copy-student").onclick = () => copy(studentAssignmentURL(assignment));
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
        s.answered,
        latest.recipe.count,
        s.correct,
        s.answers.filter((a) => typeof a.correct === "boolean").length,
        s.completedAt ? "Yes" : "No",
      ]),
    ];
    download(
      `seemaths-${ref(latest.reference)}-results.csv`,
      rows.map((r) => r.join(",")).join("\n"),
      "text/csv",
    );
  };
  document.querySelector("#delete-assignment").onclick = async () => {
    if (
      !(await confirmAction(
        "Delete this exercise?",
        "This permanently deletes the exercise and every student’s stored progress, including work in progress. Active students return to PIN entry 10 seconds after their next progress update discovers the deletion.",
      ))
    )
      return;
    try {
      await api(`/api/assignments/${id}/manage`, { method: "DELETE", key });
      write(
        mineKey,
        savedAssignments().filter((a) => a.id !== id),
      );
      location.assign("/exercises");
    } catch (e) {
      toast(e.message);
    }
  };
}


try {
  purgeExpiredSessions();
  config = await api("/api/config");
  const parts = location.pathname.split("/").filter(Boolean);
  if (parts[0] === "manage" && parts[1]) await dashboard(parts[1]);
  else if (parts[0] === "a" && parts[1]) location.replace(studentAssignmentURL(await api(`/api/assignments/${parts[1]}`)));
  else await home();
} catch (error) {
  errorPage(error);
}
