(()=>{
const SB_URL='https://khmelwrjhaxqjdeksdju.supabase.co';
const SB_KEY='sb_publishable_bIxdVhesmI0QPDUT5o4xGg_YpOVQ3yI';
const sb=supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:false}});
const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
const pad=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const DAY=[
  {th:'อาทิตย์',short:'อา.',main:'#f05b65',ink:'#ad2330',soft:'#fdebed'},
  {th:'จันทร์',short:'จ.',main:'#d59b00',ink:'#725200',soft:'#fff5cf'},
  {th:'อังคาร',short:'อ.',main:'#df6d9f',ink:'#95284e',soft:'#fbe6ef'},
  {th:'พุธ',short:'พ.',main:'#4da875',ink:'#17643c',soft:'#e8f6ee'},
  {th:'พฤหัส',short:'พฤ.',main:'#ed852a',ink:'#90500f',soft:'#fff0df'},
  {th:'ศุกร์',short:'ศ.',main:'#4779d8',ink:'#2855a0',soft:'#eaf1ff'},
  {th:'เสาร์',short:'ส.',main:'#8664d2',ink:'#663caa',soft:'#f0ebfb'}
];
let state={year:0,month:0,items:[],settings:[]};
let editId=null,kind='hm_large',busy=false;
let liveChannel=null,liveReloadTimer=null,reconcileTimer=null;
const month=$('#month'), weeks=$('#weeks'), itemModal=$('#itemModal'), settingsModal=$('#settingsModal');

function toast(t){const x=$('#toast');x.textContent=t;x.classList.add('on');setTimeout(()=>x.classList.remove('on'),1700)}
function setStatus(t,cls=''){const x=$('#status');x.textContent=t;x.className='status '+cls}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function api(action,payload={}){
  const {data,error}=await sb.rpc('nlg_schedule_api',{p_code:'',p_action:action,p_payload:payload});
  if(error) throw error;
  return data;
}
function queueLiveReload(delay=180){
  clearTimeout(liveReloadTimer);
  liveReloadTimer=setTimeout(()=>{
    if(busy){queueLiveReload(350);return}
    load(state.year,state.month);
  },delay);
}
function announceLiveChange(scope='month'){
  if(!liveChannel)return;
  liveChannel.send({
    type:'broadcast',
    event:'data_changed',
    payload:{scope,month:month.value,at:Date.now()}
  }).catch(()=>{});
}
function setupLiveSync(){
  if(liveChannel)return;
  liveChannel=sb
    .channel('nlg-hm-live-v1',{config:{broadcast:{self:false}}})
    .on('broadcast',{event:'data_changed'},({payload})=>{
      if(payload?.scope==='settings'||payload?.month===month.value) queueLiveReload();
    })
    .subscribe();

  window.addEventListener('online',()=>queueLiveReload(80));
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden) queueLiveReload(80);
  });

  reconcileTimer=setInterval(()=>{
    if(!document.hidden&&!busy) queueLiveReload(0);
  },30000);
}
function anchorFor(d){let x=new Date(d);x.setDate(x.getDate()+((7-x.getDay())%7));return x}
function buildWeeks(y,m){
  const first=new Date(y,m,1),last=new Date(y,m+1,0);let a=anchorFor(first),out=[];
  for(;;){let s=new Date(a);s.setDate(a.getDate()-6);out.push({start:s,anchor:new Date(a)});if(a>=last)break;a.setDate(a.getDate()+7)}
  return out
}
function weekIndex(date,ws){const a=iso(anchorFor(parse(date)));return ws.findIndex(w=>iso(w.anchor)===a)}
function rangeText(w){return `${w.start.toLocaleDateString('th-TH',{day:'numeric',month:'short'})} – ${w.anchor.toLocaleDateString('th-TH',{day:'numeric',month:'short'})}`}
function monthName(y,m){return new Date(y,m,1).toLocaleDateString('th-TH',{month:'long',year:'numeric'})}
function englishMonth(y,m){return new Date(y,m,1).toLocaleDateString('en-US',{month:'long',year:'numeric'})}

async function load(y,m){
  state.year=y;state.month=m;month.value=`${y}-${pad(m+1)}`;
  setStatus('กำลังโหลด...');
  try{
    const data=await api('load_month',{month:month.value});
    state.items=(data?.items||[]).map(x=>({...x,event_date:String(x.event_date).slice(0,10)}));
    state.settings=data?.settings||[];
    setStatus('บันทึกบน Supabase','ok');
    await migrateLocalIfNeeded();
    render();
  }catch(e){console.error(e);setStatus('เชื่อมต่อไม่ได้','err');toast('โหลดข้อมูลไม่สำเร็จ')}
}
async function loadMonthFromInput(){
  const now=new Date(),v=month.value||`${now.getFullYear()}-${pad(now.getMonth()+1)}`;
  const [y,m]=v.split('-').map(Number);await load(y,m-1)
}
async function migrateLocalIfNeeded(){
  if(localStorage.getItem('nlg_db_migrated_v5')) return;
  if(state.items.length){localStorage.setItem('nlg_db_migrated_v5','1');return}
  const candidates=[];
  for(let i=0;i<localStorage.length;i++){
    const k=localStorage.key(i)||'';
    if(k.includes(month.value) && k.toLowerCase().includes('nlg')) candidates.push(k);
  }
  let old=[];
  for(const k of candidates){
    try{
      const o=JSON.parse(localStorage.getItem(k));
      if(Array.isArray(o?.items)) old.push(...o.items);
    }catch(e){}
  }
  const usable=old.filter(x=>x && (x.kind==='hm_large'||x.kind==='hm_small'||x.kind==='special') && (x.event_date||x.date));
  if(!usable.length){localStorage.setItem('nlg_db_migrated_v5','1');return}
  setStatus('กำลังย้ายข้อมูลเดิม...');
  for(const x of usable){
    await api('save_item',{
      event_date:x.event_date||x.date,kind:x.kind,
      speaker:x.speaker||'',product:x.product||'',bring:x.bring||'',title:x.title||''
    });
  }
  localStorage.setItem('nlg_db_migrated_v5','1');
  const data=await api('load_month',{month:month.value});state.items=data.items||[];state.settings=data.settings||state.settings;
  toast(`ย้ายข้อมูลเดิม ${usable.length} รายการแล้ว`);
}

function render(){
  $('#monthTitle').textContent=monthName(state.year,state.month);
  $('#legend').innerHTML=DAY.map(d=>`<span class="pill" style="background:${d.soft};color:${d.ink}">${d.th}</span>`).join('');
  const ws=buildWeeks(state.year,state.month),groups=[];
  ws.forEach((w,i)=>{
    const items=state.items.filter(x=>weekIndex(x.event_date,ws)===i).sort((a,b)=>a.event_date.localeCompare(b.event_date));
    if(items.length) groups.push({w,i,items});
  });
  if(!groups.length){weeks.innerHTML=`<div class="empty"><b>เดือนนี้ยังไม่มีตาราง</b>กด “เพิ่มวัน” แล้วเลือกวันที่ได้เลย</div>`;return}
  weeks.innerHTML=groups.map(g=>weekHTML(g.w,g.i,g.items)).join('');
}
function weekHTML(w,i,items){
  const by={};items.forEach(x=>(by[x.event_date]??=[]).push(x));
  const cards=Object.keys(by).sort().flatMap(d=>by[d].map(x=>cardHTML(x))).join('');
  return `<section class="week"><div class="weekhead"><b>Week ${i+1}</b><span>${rangeText(w)}</span></div><div class="days">${cards}</div></section>`
}
function cardHTML(x){
  const d=parse(x.event_date),dc=DAY[d.getDay()];
  const head=`<div class="daytop" style="background:${dc.soft}"><div class="dayidentity"><i class="marker" style="background:${dc.main}"></i><div><div class="dow" style="color:${dc.ink}">${dc.th}</div><div class="datebig">${d.getDate()} ${d.toLocaleDateString('th-TH',{month:'long'})}</div></div></div><div class="tools"><button type="button" class="iconbtn" data-edit="${x.id}" aria-label="แก้ไขตาราง ${dc.th} ${d.getDate()}">✎</button></div></div>`;
  if(x.kind==='special') return `<article class="daycard">${head}<div class="special"><div class="specialtitle" style="background:${dc.soft};color:${dc.ink}">${esc(x.title||'Special Event')}</div></div></article>`;
  const speakers=NLGParts.speaker(x.speaker);
  let rows=hmrow('PRODUCT',x.product)+hmrow('SPEAKER 1',speakers[0])+hmrow('SPEAKER 2',speakers[1]);
  rows+=`<div class="hm-crew${NLGParts.missing(x.speaker)?' is-missing':''}">${NLGParts.speakerStatus(x.speaker)}</div>`;
  if(x.kind==='hm_large'){
    const brings=NLGParts.bring(x.bring);
    rows+=hmrow('เครื่อง',brings[0])+hmrow('อุปกรณ์สาธิต',brings[1]);
  }
  const sets=state.settings.map(s=>`<div class="setline"><b>${esc(s.label)}</b><span>${esc(s.value)}</span></div>`).join('');
  return `<article class="daycard">${head}<div class="body"><div class="hmrows">${rows||'<div class="label">ไม่มีรายละเอียด HM</div>'}</div><div class="setbox"><div class="settitle">SET • DEFAULT</div>${sets}</div></div></article>`
}
function hmrow(label,value){const empty=!String(value??'').trim(),attention=empty&&(label.startsWith('SPEAKER')||label==='เครื่อง'||label==='อุปกรณ์สาธิต');return `<div class="hmrow${attention?' is-missing':''}"><div class="label">${label}</div><div class="value">${empty?(label==='PRODUCT'?'ยังไม่ระบุ':'ยังไม่มีคนลง'):esc(value)}</div></div>`}

function setKind(k){
  kind=k;
  document.querySelectorAll('#kindSeg button').forEach(b=>{const selected=b.dataset.kind===k;b.classList.toggle('on',selected);b.setAttribute('aria-pressed',String(selected))});
  $('#hmFields').style.display=k==='special'?'none':'block';
  $('#specialFields').style.display=k==='special'?'block':'none';
  $('#bringBox').style.display=k==='hm_large'?'block':'none';
  if(k==='hm_small'){$('#bringOn').checked=false;$('#fBringMachine').value='';$('#fBringDemo').value=''}
  syncOptionBoxes();
}
function updateSpeakerCount(){
  const people=$('#speakerOn').checked?[$('#fSpeaker1').value,$('#fSpeaker2').value]:['',''];
  const missing=2-people.filter(x=>x.trim()).length;
  const el=$('#speakerCount');el.textContent=missing?'ยังขาด '+missing+' คน':'ครบ 2 คน';el.classList.toggle('is-missing',missing>0);
}
function updateBringCount(){
  const slots=$('#bringOn').checked?[$('#fBringMachine').value,$('#fBringDemo').value]:['',''];
  const left=2-slots.filter(x=>x.trim()).length;
  const el=$('#bringCount');if(!el)return;
  el.textContent=left?'ยังขาด '+left+' รายการ':'ครบ 2 รายการ';
  el.classList.toggle('is-missing',left>0);
}
function syncOptionBoxes(){
  [['speakerOn','speakerBox',['fSpeaker1','fSpeaker2']],['productOn','productBox',['fProduct']],['bringOn','bringBox',['fBringMachine','fBringDemo']]].forEach(([c,b,inputs])=>{
    const on=$('#'+c).checked;$('#'+b).classList.toggle('disabled',!on);
    inputs.forEach(id=>{$('#'+id).disabled=!on});
  });
  updateSpeakerCount();
  updateBringCount();
}
function openItem(id=null,date=null){
  editId=id;
  const x=id?state.items.find(i=>i.id===id):null;
  $('#formTitle').textContent=id?'แก้ไขวัน':'เพิ่มวัน';
  $('#deleteZone').hidden=!id;
  $('#fDate').value=x?.event_date||date||`${month.value}-01`;
  const speakers=NLGParts.speaker(x?.speaker),brings=NLGParts.bring(x?.bring);
  $('#fSpeaker1').value=speakers[0];$('#fSpeaker2').value=speakers[1];
  $('#fBringMachine').value=brings[0];$('#fBringDemo').value=brings[1];
  $('#fProduct').value=x?.product||'';$('#fTitle').value=x?.title||'';
  $('#speakerOn').checked=!!x?.speaker || !x;
  $('#productOn').checked=!!x?.product || !x;
  $('#bringOn').checked=!!x?.bring;
  setKind(x?.kind||'hm_large');
  itemModal.classList.add('open');
}
function closeItem(){itemModal.classList.remove('open');editId=null}
async function saveItem(){
  if(busy)return;
  const d=$('#fDate').value;if(!d)return toast('เลือกวันที่');
  const pd=parse(d);if(pd.getFullYear()!==state.year||pd.getMonth()!==state.month)return toast('วันที่ต้องอยู่ในเดือนที่เลือก');
  const payload={
    id:editId||undefined,event_date:d,kind,
    speaker:kind==='special'?'':($('#speakerOn').checked?NLGParts.packSpeaker([$('#fSpeaker1').value,$('#fSpeaker2').value]):''),
    product:kind==='special'?'':($('#productOn').checked?$('#fProduct').value.trim():''),
    bring:kind==='hm_large'&&$('#bringOn').checked?NLGParts.packBring([$('#fBringMachine').value,$('#fBringDemo').value]):'',
    title:kind==='special'?$('#fTitle').value.trim():''
  };
  if(kind==='special'&&!payload.title)return toast('ใส่ชื่อ Event');
  busy=true;$('#saveItem').disabled=true;setStatus('กำลังบันทึก...');
  try{
    await api('save_item',payload);announceLiveChange('month');closeItem();await load(state.year,state.month);toast('บันทึกแล้ว');
  }catch(e){console.error(e);toast('บันทึกไม่สำเร็จ');setStatus('เกิดข้อผิดพลาด','err')}
  finally{busy=false;$('#saveItem').disabled=false}
}
async function deleteItem(id){
  const x=state.items.find(i=>i.id===id);if(!x||busy)return;
  const typed=prompt('พิมพ์คำว่า delete เพื่อยืนยันการลบรายการนี้');
  if(typed===null)return;
  if(typed.trim()!=='delete'){toast('ไม่ได้ลบ: ต้องพิมพ์ delete ให้ตรง');return}
  busy=true;$('#deleteItem').disabled=true;setStatus('กำลังลบ...');
  try{
    await api('delete_item',{id});
    announceLiveChange('month');
    closeItem();
    await load(state.year,state.month);
    toast('ลบแล้ว');
  }catch(e){console.error(e);toast('ลบไม่สำเร็จ');setStatus('เกิดข้อผิดพลาด','err')}
  finally{busy=false;$('#deleteItem').disabled=false}
}

function openSettings(){
  $('#settingsRows').innerHTML=state.settings.map((s,i)=>`<div class="settingrow"><input data-si="${i}" data-sf="label" aria-label="ชื่อรายการ Set แถว ${i+1}" value="${esc(s.label)}"><input data-si="${i}" data-sf="value" aria-label="ค่า Set แถว ${i+1}" value="${esc(s.value)}"></div>`).join('');
  settingsModal.classList.add('open')
}
async function saveSettings(){
  const lines=state.settings.map((_,i)=>({
    label:($(`[data-si="${i}"][data-sf="label"]`)?.value||'').trim(),
    value:($(`[data-si="${i}"][data-sf="value"]`)?.value||'').trim()
  }));
  try{await api('save_settings',{set_lines:lines});announceLiveChange('settings');state.settings=lines;settingsModal.classList.remove('open');render();toast('บันทึก Default แล้ว')}catch(e){toast('บันทึก Setting ไม่สำเร็จ')}
}

function buildExport(){
  const board=$('#exportBoard'),ws=buildWeeks(state.year,state.month);
  const groups=ws.map((w,i)=>({w,i,items:state.items.filter(x=>weekIndex(x.event_date,ws)===i).sort((a,b)=>a.event_date.localeCompare(b.event_date))})).filter(g=>g.items.length);
  const weeksHTML=groups.map(g=>{
    const cards=g.items.map(exportCard).join('');
    return `<div class="ex-week"><div class="ex-weeklabel"><b>Week ${g.i+1}</b><span>${rangeText(g.w)}</span></div><div class="ex-cards" style="grid-template-columns:repeat(${Math.min(g.items.length,5)},minmax(0,1fr))">${cards}</div></div>`
  }).join('');
  board.innerHTML=`<div class="ex-head"><h1>${englishMonth(state.year,state.month)}</h1><p>Monthly HM Overview • แสดงเฉพาะวันที่มีตาราง</p></div>${weeksHTML||'<div class="empty">No schedule</div>'}`;
}
function hmExportRow(label,value){const empty=!String(value??'').trim(),attention=empty&&(label.startsWith('SPEAKER')||label==='เครื่อง'||label==='อุปกรณ์สาธิต');return `<div class="ex-row${attention?' is-missing':''}"><strong>${label}</strong><b>${empty?(label==='PRODUCT'?'ยังไม่ระบุ':'ยังไม่มีคนลง'):esc(value)}</b></div>`}
function exportCard(x){
  const d=parse(x.event_date),dc=DAY[d.getDay()];
  const h=`<div class="ex-cardhead" style="background:${dc.soft}"><i class="marker" style="background:${dc.main}"></i><div><span style="color:${dc.ink}">${dc.th}</span><br><b>${d.getDate()} ${d.toLocaleDateString('th-TH',{month:'short'})}</b></div></div>`;
  if(x.kind==='special')return `<div class="ex-card">${h}<div class="ex-special" style="color:${dc.ink}">${esc(x.title||'Special Event')}</div></div>`;
  const people=NLGParts.speaker(x.speaker),brings=NLGParts.bring(x.bring);
  let r=hmExportRow('PRODUCT',x.product)+hmExportRow('SPEAKER 1',people[0])+hmExportRow('SPEAKER 2',people[1]);
  r+=`<div class="ex-crew${NLGParts.missing(x.speaker)?' is-missing':''}">${NLGParts.speakerStatus(x.speaker)}</div>`;
  if(x.kind==='hm_large')r+=hmExportRow('เครื่อง',brings[0])+hmExportRow('อุปกรณ์สาธิต',brings[1]);
  const s=state.settings.map(z=>`<div class="ex-setline"><span>${esc(z.label)}</span><span>${esc(z.value)}</span></div>`).join('');
  return `<div class="ex-card">${h}<div class="ex-body">${r}<div class="ex-set">${s}</div></div></div>`
}
async function exportPNG(){
  if(typeof html2canvas!=='function')return toast('ตัวสร้างภาพยังโหลดไม่เสร็จ');
  buildExport();setStatus('กำลังสร้างภาพ...');
  await new Promise(r=>setTimeout(r,80));
  try{
    const c=await html2canvas($('#exportBoard'),{backgroundColor:'#f8f8fa',scale:1.5,useCORS:true,logging:false,width:1800});
    const blob=await new Promise(r=>c.toBlob(r,'image/png',1));
    const name=`NLG-HM-${month.value}-overview.png`,file=new File([blob],name,{type:'image/png'});
    if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){
      try{await navigator.share({files:[file],title:name});return}catch(e){if(e.name==='AbortError')return}
    }
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1200);
  }catch(e){console.error(e);toast('สร้างภาพไม่สำเร็จ')}
  finally{setStatus('บันทึกบน Supabase','ok')}
}

$('#kindSeg').onclick=e=>{const b=e.target.closest('[data-kind]');if(b)setKind(b.dataset.kind)};
['fSpeaker1','fSpeaker2'].forEach(id=>$('#'+id).addEventListener('input',updateSpeakerCount));
['fBringMachine','fBringDemo'].forEach(id=>$('#'+id).addEventListener('input',updateBringCount));
['speakerOn','productOn','bringOn'].forEach(id=>$('#'+id).onchange=syncOptionBoxes);
$('#saveItem').onclick=saveItem;$('#cancelItem').onclick=closeItem;$('#deleteItem').onclick=()=>{if(editId)deleteItem(editId)};
itemModal.onclick=e=>{if(e.target===itemModal)closeItem()};
$('#settingsBtn').onclick=openSettings;$('#cancelSettings').onclick=()=>settingsModal.classList.remove('open');$('#saveSettings').onclick=saveSettings;
settingsModal.onclick=e=>{if(e.target===settingsModal)settingsModal.classList.remove('open')};
// Stable edit entrypoint for the visible month overview. Do not depend on hidden #weeks buttons.
async function editItemById(id){
  const key=String(id??'');
  if(!key)return false;
  if(busy){toast('กำลังบันทึก กรุณาลองอีกครั้ง');return false}
  let item=state.items.find(x=>String(x.id)===key);
  if(!item){
    // The overview fetches independently; refresh once if its item is newer than local state.
    await load(state.year,state.month);
    item=state.items.find(x=>String(x.id)===key);
  }
  if(!item){toast('ไม่พบรายการ กรุณารีเฟรชหน้าเว็บ');return false}
  openItem(item.id);
  return true;
}
window.NLGEditItemById=editItemById;
weeks.onclick=e=>{const ed=e.target.closest('[data-edit]');if(ed)void editItemById(ed.dataset.edit)};
$('#addTop').onclick=$('#fab').onclick=()=>openItem();
$('#prev').onclick=()=>{const d=new Date(state.year,state.month-1,1);load(d.getFullYear(),d.getMonth())};
$('#next').onclick=()=>{const d=new Date(state.year,state.month+1,1);load(d.getFullYear(),d.getMonth())};
month.onchange=loadMonthFromInput;
$('#exportBtn').onclick=exportPNG;

(async()=>{
  const now=new Date();month.value=`${now.getFullYear()}-${pad(now.getMonth()+1)}`;
  await load(now.getFullYear(),now.getMonth());
  setupLiveSync();
})();
})();
