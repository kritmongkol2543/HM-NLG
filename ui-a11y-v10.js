/* Keyboard/focus accessibility for the existing HM-NLG bottom sheets.
   No data handling, navigation, or business rules are changed. */
(()=>{
'use strict';
const getOpen=()=>[document.getElementById('itemModal'),document.getElementById('settingsModal')].find(el=>el?.classList.contains('open'))||null;
let activeModal=null;
const previousFocus=new WeakMap();
const focusables=el=>Array.from(el.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(x=>x.getClientRects().length>0);
function syncModalFocus(){
  const next=getOpen();
  if(next===activeModal)return;
  const before=activeModal;
  activeModal=next;
  if(next){
    previousFocus.set(next,document.activeElement);
    const title=next.querySelector('h2');
    if(title){title.setAttribute('tabindex','-1');title.focus({preventScroll:true})}
  }else if(before){
    const prev=previousFocus.get(before);
    if(prev?.isConnected && typeof prev.focus==='function')prev.focus({preventScroll:true});
  }
}
new MutationObserver(syncModalFocus).observe(document.body,{attributes:true,attributeFilter:['class'],subtree:true});
document.addEventListener('keydown',e=>{
  const modal=getOpen();
  if(!modal)return;
  if(e.key==='Escape'){
    const saveButton=document.getElementById('saveItem');
    if(modal.id==='itemModal'&&saveButton?.disabled)return;
    e.preventDefault();
    (modal.id==='itemModal'?document.getElementById('cancelItem'):document.getElementById('cancelSettings'))?.click();
    return;
  }
  if(e.key!=='Tab')return;
  const nodes=focusables(modal);
  if(!nodes.length)return;
  const first=nodes[0],last=nodes[nodes.length-1],current=document.activeElement;
  if(e.shiftKey&&(current===first||!modal.contains(current)||current.matches('h2'))){e.preventDefault();last.focus();return}
  if(!e.shiftKey&&(current===last||!modal.contains(current))){e.preventDefault();first.focus()}
});
})();