// Immediate execution, like a four-function desk calculator.
function newCalculation() {
  let value = '0', left = null, operator = '', replace = true;
  const operations = {'+':(a,b)=>a+b, '−':(a,b)=>a-b, '×':(a,b)=>a*b, '÷':(a,b)=>a/b};
  const format = number => Number.isFinite(number) ? String(Number(number.toPrecision(12))) : 'Error';
  return key => {
    if (key === 'AC' || value === 'Error') {
      value = '0'; left = null; operator = ''; replace = true;
    }
    if (/^[0-9.]$/.test(key)) {
      if (replace) value = '0';
      replace = false;
      if (key === '.') { if (!value.includes('.')) value += '.'; }
      else if (value === '0') value = key;
      else if (value.replace(/\D/g,'').length < 12) value += key;
    } else if (key === '⌫') {
      value = replace ? '0' : value.slice(0,-1);
      if (!value || value === '-') value = '0';
    } else if (key === '±' || key === '%') {
      const number = Number(value);
      const base = operator === '+' || operator === '−' ? left : 1;
      value = format(key === '%' ? number / 100 * base : -number);
      replace = false;
    } else if (key in operations || key === '=') {
      if (operator && (!replace || key === '=')) value = format(operations[operator](left, Number(value)));
      operator = key === '=' || value === 'Error' ? '' : key;
      left = operator ? Number(value) : null; replace = true;
    }
    return {value, pending:operator ? left + ' ' + operator : ''};
  };
}

// The seven LCD segments are drawn locally so the readout works offline.
const paths = ['3,1 13,1 15,3 13,5 3,5 1,3','14,5 16,3 16,13 14,15 12,13 12,7',
  '14,16 16,18 16,28 14,30 12,28 12,18','3,28 12,28 14,30 12,32 3,32 1,30',
  '2,16 4,18 4,26 2,28 0,26 0,18','2,4 4,6 4,13 2,15 0,13 0,6','3,14 12,14 14,16 12,18 3,18 1,16'];
const glyphs = {0:'abcdef',1:'bc',2:'abdeg',3:'abcdg',4:'bcfg',5:'acdfg',6:'acdefg',7:'abc',8:'abcdefg',9:'abcdfg','−':'g','-':'g'};
function digits(value) {
  if (!/^[\d.-]+$/.test(value)) return document.createTextNode(value);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg');
  let x = 0;
  for (const char of value) {
    if (char === '.') {
      const dot = document.createElementNS(ns,'rect');
      dot.setAttribute('x',x); dot.setAttribute('y',28); dot.setAttribute('width',4); dot.setAttribute('height',4);
      svg.append(dot); x += 7;
    } else {
      for (const segment of glyphs[char]) {
        const polygon = document.createElementNS(ns,'polygon');
        polygon.setAttribute('points',paths[segment.charCodeAt(0)-97]);
        polygon.setAttribute('transform','translate('+x+' 0)'); svg.append(polygon);
      }
      x += 20;
    }
  }
  svg.setAttribute('viewBox','0 0 '+x+' 33'); svg.setAttribute('width',x); svg.setAttribute('aria-hidden','true');
  return svg;
}
const labels = {'⌫':'Backspace','±':'Change sign','÷':'Divide','×':'Multiply','−':'Subtract','+':'Add','=':'Equals','AC':'All clear','%':'Percent'};
export function createLevelCalculator() {
  const host = document.createElement('div');
  host.className = 'level-calculator';
  const shadow = host.attachShadow({mode:'open'});
  const style = document.createElement('link'); style.rel = 'stylesheet';
  style.href = new URL('./level-calculator.css',import.meta.url);
  shadow.innerHTML = `<button class="toggle" aria-label="Calculator" aria-controls="panel" aria-expanded="false" title="Calculator">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="2.5" width="17" height="19" rx="3"/><path d="M7 6h10v3H7z M7 13h2m2 0h2m2 0h2M7 17h2m2 0h2m2 0h2"/></svg></button>
    <section id="panel" aria-label="Calculator" hidden><header title="Drag to move"><span class="grip" aria-hidden="true">⠿</span>Calculator<button aria-label="Close calculator">×</button></header>
    <div class="lcd"><span class="pending"></span><output aria-live="polite"></output></div><div class="keys"></div></section>`;
  shadow.prepend(style);
  const find = selector => shadow.querySelector(selector);
  const toggle = find('.toggle'), panel = find('#panel'), output = find('output'), header = find('header');
  const calculate = newCalculation();
  let stage, position, drag, speakerButton;
  function mirrorSpeaker() {
    if (!host.isConnected) return;
    const speaker = speakerButton?.isConnected ? speakerButton : document.querySelector('.speaker');
    const rect = speaker?.getBoundingClientRect();
    const glyph = speaker?.querySelector('svg')?.getBoundingClientRect();
    const geometry = rect?.width && rect.height ? {
      left: Math.max(0,document.documentElement.clientWidth - rect.right),
      bottom: Math.max(0,document.documentElement.clientHeight - rect.bottom),
      width: rect.width, height: rect.height, glyph: glyph?.width
    } : {};
    const paint = rect?.width && rect.height ? getComputedStyle(speaker) : null;
    for (const [name, property] of [['surface','backgroundColor'],['color','color'],['shadow','boxShadow']]) {
      if (paint) host.style.setProperty('--calc-'+name,paint[property]);
      else host.style.removeProperty('--calc-'+name);
    }
    for (const name of ['left','bottom','width','height','glyph']) {
      if (geometry[name] != null) host.style.setProperty('--calc-'+name, geometry[name]+'px');
      else host.style.removeProperty('--calc-'+name);
    }
  }
  function press(key) {
    const {value,pending} = calculate(key);
    output.setAttribute('aria-label',value); output.replaceChildren(digits(value));
    find('.pending').textContent = pending;
  }
  for (const key of ['AC','±','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','⌫','0','.','=']) {
    const button = document.createElement('button'); button.textContent = key;
    button.type = 'button'; button.setAttribute('aria-label',labels[key] || key);
    button.onclick = () => press(key); find('.keys').append(button);
  }
  function place(x,y) {
    position = {x:Math.max(4,Math.min(innerWidth-panel.offsetWidth-4,x)),y:Math.max(4,Math.min(innerHeight-panel.offsetHeight-4,y))};
    panel.style.left = position.x+'px'; panel.style.top = position.y+'px';
  }
  function show(open) {
    panel.hidden = !open; toggle.setAttribute('aria-expanded',String(open));
    if (open && position) place(position.x,position.y);
  }
  toggle.onclick = () => show(panel.hidden);
  find('header button').onclick = () => { show(false); toggle.focus(); };
  header.onpointerdown = event => {
    if (event.button !== 0 || event.target.closest('button')) return;
    const rect = panel.getBoundingClientRect();
    drag = {x:event.clientX-rect.left,y:event.clientY-rect.top};
    header.setPointerCapture(event.pointerId);
  };
  header.onpointermove = event => { if (drag) place(event.clientX-drag.x,event.clientY-drag.y); };
  header.onlostpointercapture = () => { drag = null; };
  window.addEventListener('resize',()=>{mirrorSpeaker(); if (position && !panel.hidden) place(position.x,position.y);});
  panel.onkeydown = event => {
    const key = ({'*':'×','/':'÷','-':'−','Backspace':'⌫','Delete':'AC','=':'='})[event.key] || event.key;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^[\d.+×÷−=%]$/.test(key) || key === 'AC' || key === '⌫') {
      event.preventDefault(); event.stopPropagation(); press(key);
    } else if (key === 'Escape') { event.stopPropagation(); show(false); toggle.focus(); }
  };
  return (level, group = '', speaker) => {
    if (level === null) { host.remove(); return; } // Wait for a pending Standard question.
    const next = [4,5].includes(level) ? group+'/'+level : null;
    if (next !== stage) {
      stage = next; show(false); position = null; panel.style.left = panel.style.top = '';
      press('AC');
    }
    if (!stage) { host.remove(); return; }
    if (!host.isConnected) document.body.append(host);
    speakerButton = speaker;
    mirrorSpeaker();
  };
}
