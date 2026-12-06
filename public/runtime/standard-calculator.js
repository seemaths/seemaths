import {createLevelCalculator} from './level-calculator.js';

export function installStandardCalculator(root) {
  const updateCalculator = createLevelCalculator();
  let selected;
  function sync() {
    const cards = root.querySelectorAll('.paper-sheet > :is(.paper-question,.paper-question-pending)');
    const dot = root.querySelector('.paper-dot[aria-current="step"]');
    const index = dot ? [...dot.parentElement.children].indexOf(dot) : 0;
    const card = selected?.isConnected && !selected.hidden && !selected.inert ? selected : cards[index];
    const playing = ['learn','exam'].includes(root.dataset.mode) &&
      !root.matches('.paper-answers-locked,[data-practice-complete]');
    const speaker = root.querySelector('.paper-footer .conversion-audio-fab:not([hidden])');
    const level = card?.matches('.paper-question-pending') ? null : Number(card?.dataset.level);
    updateCalculator(playing ? level : 0, '', speaker);
  }
  function select(event) {
    const card = event.target.closest('.paper-question');
    if (card) selected = card;
    else if (event.target.closest('.paper-navigation')) selected = null;
    sync();
  }
  root.addEventListener('focusin', select);
  root.addEventListener('pointerdown', select);
  new MutationObserver(sync).observe(root,{subtree:true,childList:true,attributes:true,
    attributeFilter:['hidden','inert','aria-current','class','data-mode','data-practice-complete']});
  window.addEventListener('resize',sync);
  sync();
}
