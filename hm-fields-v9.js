/* HM-NLG two-slot field codec. Uses the existing text columns in nlg_schedule_api.
   Old plain-text rows remain readable. No data is rewritten until the user saves a row. */
(()=>{
'use strict';
const PREFIX='NLG2:';
const clean=value=>String(value??'').trim();
function decode(raw,type){
  const text=clean(raw);
  if(!text)return ['',''];
  if(text.startsWith(PREFIX)){
    try{
      const saved=JSON.parse(text.slice(PREFIX.length));
      if(Array.isArray(saved)&&saved.length===2&&saved.every(x=>typeof x==='string'))return saved.map(clean);
    }catch(e){}
    return [text,''];
  }
  const parts=text.split(/\s+(?:\+|&|และ)\s+/u);
  if(type==='speaker'){
    return parts.length===2&&parts.every(Boolean)?parts.map(clean):[text,''];
  }
  if(parts.length>2)return [text,''];
  const result=['',''];
  let classified=false;
  for(const part of parts){
    const device=/(?:\(\s*เครื่อง\s*\)|（\s*เครื่อง\s*）)\s*$/u.test(part);
    const demo=/(?:\(\s*(?:อุปกรณ์สาธิต|สาธิต)\s*\)|（\s*(?:อุปกรณ์สาธิต|สาธิต)\s*）)\s*$/u.test(part);
    const name=clean(part.replace(/\s*[\(（]\s*(?:เครื่อง|อุปกรณ์สาธิต|สาธิต)\s*[\)）]\s*$/u,''));
    if(device){result[0]=name;classified=true}
    else if(demo){result[1]=name;classified=true}
  }
  if(classified){
    for(const part of parts){
      if(/[\(（]\s*(?:เครื่อง|อุปกรณ์สาธิต|สาธิต)\s*[\)）]\s*$/u.test(part))continue;
      const free=result.findIndex(v=>!v);
      if(free!==-1)result[free]=clean(part);
    }
    return result;
  }
  return parts.length===2?parts.map(clean):[text,''];
}
function encode(values){
  const pair=[clean(values?.[0]),clean(values?.[1])];
  return pair.some(Boolean)?PREFIX+JSON.stringify(pair):'';
}
function speaker(raw){return decode(raw,'speaker')}
function bring(raw){return decode(raw,'bring')}
function missing(raw){return 2-speaker(raw).filter(Boolean).length}
function speakerStatus(raw){const left=missing(raw);return left?'ยังขาด '+left+' คน':'ครบ 2 คน'}
window.NLGParts=Object.freeze({speaker,bring,packSpeaker:encode,packBring:encode,missing,speakerStatus});
})();