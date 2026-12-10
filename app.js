const KEY='harkan-v1';
const colors=['#e99b73','#86a98c','#a38bc0','#d0ae55','#75a8ad','#d48091','#8c9cc2','#9baf69'];
let state=load();let photoUrl='';let toastTimer;let pendingItems=[];let pendingDiscount=0;let ocrWorker=null;

function load(){
 try{const saved=JSON.parse(localStorage.getItem(KEY));if(!saved)return{people:[],items:[],discount:0};saved.people=(saved.people||[]).map(p=>({...p,discount:Number(p.discount)||0}));saved.items=(saved.items||[]).map(i=>({...i,people:Array.isArray(i.people)?i.people:[]}));return{people:saved.people,items:saved.items,discount:Number(saved.discount)||0}}catch{return{people:[],items:[],discount:0}}
}
function save(){localStorage.setItem(KEY,JSON.stringify(state));render()}
function money(n){return '฿'+(Number(n||0)/100).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2})}
function toCents(n){return Math.max(0,Math.round((Number(n)||0)*100))}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function render(){
 const peopleList=document.getElementById('peopleList');
 peopleList.innerHTML=state.people.map((p,i)=>`<span class="person-chip"><i class="person-dot" style="--chip:${colors[i%colors.length]}"></i>${escapeHtml(p.name)}<button class="delete-person" data-person-del="${p.id}" title="ลบคน">×</button></span>`).join('');
 document.getElementById('peopleCount').textContent=`${state.people.length} คน`;
 document.getElementById('itemCount').textContent=`${state.items.length} รายการ`;
 document.getElementById('itemsList').innerHTML=state.items.map(item=>`<div class="item-entry"><div class="item-line"><span class="item-name">${escapeHtml(item.name)}</span><span class="item-actions"><b class="item-price">${money(toCents(item.price))}</b><button class="delete-item" data-item-del="${item.id}" title="ลบรายการ">×</button></span></div><div class="assignments">${state.people.length?state.people.map(p=>`<button class="assign-chip ${item.people.includes(p.id)?'selected':''}" data-assign="${item.id}" data-person="${p.id}">${escapeHtml(p.name)}</button>`).join(''):'<span class="no-people">เพิ่มชื่อเพื่อนก่อน แล้วเลือกคนที่แชร์เมนูนี้</span>'}</div></div>`).join('');
 document.getElementById('discountInput').value=state.discount||'';
 calculate();
}

function allocateCents(totalCents,weights){
 const ids=Object.keys(weights);const weightTotal=ids.reduce((sum,id)=>sum+weights[id],0);const out=Object.fromEntries(ids.map(id=>[id,0]));
 if(!ids.length||!weightTotal||!totalCents)return out;
 const parts=ids.map(id=>{const exact=totalCents*weights[id]/weightTotal;const floor=Math.floor(exact);out[id]=floor;return{id,remainder:exact-floor}});
 let left=totalCents-Object.values(out).reduce((a,b)=>a+b,0);parts.sort((a,b)=>b.remainder-a.remainder);for(let i=0;i<left;i++)out[parts[i%parts.length].id]++;
 return out;
}
function calculate(){
 const gross=Object.fromEntries(state.people.map(p=>[p.id,0]));
 for(const item of state.items){const chosen=state.people.filter(p=>item.people.includes(p.id));if(!chosen.length)continue;const cents=toCents(item.price);const base=Math.floor(cents/chosen.length),remainder=cents%chosen.length;chosen.forEach((p,i)=>gross[p.id]+=base+(i<remainder?1:0))}
 const subtotal=Object.values(gross).reduce((a,b)=>a+b,0);const billDiscount=Math.min(toCents(state.discount),subtotal);const billCuts=allocateCents(billDiscount,gross);const personalCuts={};const totals={};
 for(const p of state.people){const afterBill=Math.max(0,gross[p.id]-billCuts[p.id]);personalCuts[p.id]=Math.min(toCents(p.discount),afterBill);totals[p.id]=afterBill-personalCuts[p.id]}
 const summary=document.getElementById('summary');
 if(!state.people.length||!state.items.length){summary.innerHTML='<div class="empty-state"><span>✳</span><b>เพิ่มคนและสแกนบิลเพื่อเริ่มหาร</b><small>ตรวจรายการจากรูป แล้วแตะเลือกคนที่แชร์แต่ละเมนู</small></div>'}
 else summary.innerHTML=state.people.map(p=>{const items=state.items.filter(i=>i.people.includes(p.id));const names=items.length?items.map(i=>escapeHtml(i.name)).join(' · '):'ยังไม่ได้เลือกรายการ';return `<div class="summary-person"><div class="summary-person-top"><span class="summary-person-name">${escapeHtml(p.name)}</span><b class="summary-net">${money(totals[p.id])}</b></div><small class="summary-items">${names}</small><div class="summary-math"><span>ก่อนลด <b>${money(gross[p.id])}</b></span><span>ลดรวม <b>${money(billCuts[p.id]+personalCuts[p.id])}</b></span></div><label class="personal-discount"><span>ส่วนลดส่วนตัว</span><span class="personal-input"><span>฿</span><input type="number" min="0" step="0.01" value="${Number(p.discount)||''}" placeholder="0" data-person-discount="${p.id}"></span></label></div>`}).join('');
 const totalNet=Object.values(totals).reduce((a,b)=>a+b,0);document.getElementById('grandTotal').textContent=money(totalNet);
 const copy=document.getElementById('copyBtn');copy.disabled=!state.people.length||!state.items.length;
}

function normalizeDigits(text){return text.replace(/[๐-๙]/g,d=>String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d)))}
function priceAtEnd(line){const match=normalizeDigits(line).replace(/,/g,'').match(/(?:฿|THB)?\s*(-?\d{1,6}(?:\.\d{1,2})?)\s*$/i);if(!match)return null;const value=Number(match[1]);return Number.isFinite(value)?value:null}
function parseReceipt(text){
 const items=[];let discount=0;const skip=/(ยอด(?:รวม|สุทธิ)|รวม(?:เงิน|สุทธิ|ทั้งสิ้น)?|ภาษี|ค่าบริการ|service\s*charge|service|subtotal|grand\s*total|total|vat|tax|cash|change|เงินสด|ทอน|รับเงิน|จำนวนรายการ|รายการอาหาร|ราคา|ส่วนลด|discount)/i;
 for(const raw of normalizeDigits(text).split(/\r?\n/)){const line=raw.replace(/[|¦]/g,' ').replace(/\s+/g,' ').trim();if(!line)continue;const amount=priceAtEnd(line);if(amount===null)continue;
  if(/ส่วนลด|discount/i.test(line)){if(/%\s*$/.test(line))continue;discount+=Math.abs(amount);continue}
  if(skip.test(line))continue;
  let name=line.replace(/(?:฿|THB)?\s*-?\d{1,6}(?:\.\d{1,2})?\s*$/i,'').replace(/^\s*(?:\d+[.)x×]\s*)+/i,'').replace(/\s*[x×]\s*\d+\s*$/i,'').replace(/[•·*_#-]+$/,'').trim();
  if(name.length<2||amount<=0||/^\d+$/.test(name))continue;
  items.push({id:crypto.randomUUID(),name,price:Math.abs(amount)});
 }
 return{items,discount};
}
function renderOcrItems(){
 const container=document.getElementById('ocrItems');
 container.innerHTML=pendingItems.map((item,index)=>`<div class="ocr-row" data-pending-row="${item.id}"><input aria-label="ชื่อเมนู ${index+1}" data-pending-name="${item.id}" value="${escapeHtml(item.name)}" maxlength="60"><label class="ocr-price"><span>฿</span><input aria-label="ราคาเมนู ${index+1}" data-pending-price="${item.id}" type="number" min="0.01" step="0.01" value="${Number(item.price)||''}"></label><button type="button" data-pending-remove="${item.id}" class="remove-ocr-row" aria-label="ลบเมนู">×</button></div>`).join('')||'<div class="ocr-empty">ยังอ่านชื่อเมนูและราคาไม่เจอ ลองเพิ่มรายการด้วยตัวเองด้านล่าง</div>';
 document.getElementById('ocrItemCount').textContent=`${pendingItems.length} รายการ`;
 document.getElementById('ocrDiscount').value=pendingDiscount||'';
 document.getElementById('ocrReview').hidden=false;
}
function setOcrStatus(message,kind='info'){const el=document.getElementById('ocrStatus');el.textContent=message;el.className=`ocr-status ${kind}`;el.hidden=false}
async function scanReceipt(file){
 pendingItems=[];pendingDiscount=0;document.getElementById('ocrReview').hidden=true;
 if(!window.Tesseract){setOcrStatus('โหลดตัวอ่านใบเสร็จไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง','error');return}
 setOcrStatus('กำลังเตรียมตัวอ่านใบเสร็จ… อาจใช้เวลาสักครู่','info');
 try{
  ocrWorker=await Tesseract.createWorker('tha+eng',1,{logger:m=>{if(m.status==='recognizing text')setOcrStatus(`กำลังอ่านตัวอักษร… ${Math.round((m.progress||0)*100)}%`,'info');else if(m.status==='loading language traineddata')setOcrStatus('กำลังดาวน์โหลดชุดภาษาไทยและอังกฤษครั้งแรก…','info')}});
  const result=await ocrWorker.recognize(file);const text=result.data.text||'';const parsed=parseReceipt(text);pendingItems=parsed.items;pendingDiscount=parsed.discount;
  document.getElementById('ocrRawText').textContent=text||'ไม่พบข้อความ';renderOcrItems();
  setOcrStatus(parsed.items.length?`อ่านได้ ${parsed.items.length} รายการ${parsed.discount?` และส่วนลด ${money(toCents(parsed.discount))}`:''} — ตรวจชื่อกับราคาให้ถูกก่อนนำเข้า`:'ยังแยกรายการไม่เจอ ตรวจภาพและเพิ่มรายการเองได้','success');
 }catch(error){console.error(error);setOcrStatus('อ่านใบเสร็จไม่สำเร็จ ลองใช้ภาพที่ชัดขึ้นหรือกรอกรายการเอง','error')}
 finally{if(ocrWorker){await ocrWorker.terminate().catch(()=>{});ocrWorker=null}}
}

document.getElementById('personForm').addEventListener('submit',e=>{e.preventDefault();const input=document.getElementById('personName');const name=input.value.trim();if(!name)return;if(state.people.some(p=>p.name.toLowerCase()===name.toLowerCase())){showToast('มีชื่อนี้แล้ว ลองใช้ชื่ออื่นนะ');return}state.people.push({id:crypto.randomUUID(),name,discount:0});input.value='';save()});
document.getElementById('itemForm').addEventListener('submit',e=>{e.preventDefault();const name=document.getElementById('itemName').value.trim();const price=Number(document.getElementById('itemPrice').value);if(!name||price<=0)return;state.items.push({id:crypto.randomUUID(),name,price,people:[]});e.target.reset();save()});
document.getElementById('discountInput').addEventListener('input',e=>{state.discount=Math.max(0,Number(e.target.value)||0);localStorage.setItem(KEY,JSON.stringify(state));calculate()});
document.getElementById('summary').addEventListener('change',e=>{const input=e.target.closest('[data-person-discount]');if(!input)return;const person=state.people.find(p=>p.id===input.dataset.personDiscount);if(!person)return;person.discount=Math.max(0,Number(input.value)||0);localStorage.setItem(KEY,JSON.stringify(state));calculate()});
document.addEventListener('click',e=>{
 const delp=e.target.closest('[data-person-del]');if(delp){const id=delp.dataset.personDel;state.people=state.people.filter(p=>p.id!==id);state.items.forEach(i=>i.people=i.people.filter(pid=>pid!==id));save();return}
 const deli=e.target.closest('[data-item-del]');if(deli){state.items=state.items.filter(i=>i.id!==deli.dataset.itemDel);save();return}
 const assign=e.target.closest('[data-assign]');if(assign){const item=state.items.find(i=>i.id===assign.dataset.assign);const id=assign.dataset.person;if(item.people.includes(id))item.people=item.people.filter(x=>x!==id);else item.people.push(id);save();return}
 const removePending=e.target.closest('[data-pending-remove]');if(removePending){pendingItems=pendingItems.filter(i=>i.id!==removePending.dataset.pendingRemove);renderOcrItems()}
});
document.getElementById('ocrItems').addEventListener('input',e=>{const name=e.target.closest('[data-pending-name]');const price=e.target.closest('[data-pending-price]');if(name){const item=pendingItems.find(i=>i.id===name.dataset.pendingName);if(item)item.name=name.value}if(price){const item=pendingItems.find(i=>i.id===price.dataset.pendingPrice);if(item)item.price=Math.max(0,Number(price.value)||0)}});
document.getElementById('ocrDiscount').addEventListener('input',e=>pendingDiscount=Math.max(0,Number(e.target.value)||0));
document.getElementById('importOcr').addEventListener('click',()=>{const items=pendingItems.filter(i=>i.name.trim()&&Number(i.price)>0);for(const item of items)state.items.push({id:crypto.randomUUID(),name:item.name.trim(),price:Number(item.price),people:[]});state.discount=Number(pendingDiscount)||0;document.getElementById('ocrReview').hidden=true;setOcrStatus(`เพิ่ม ${items.length} รายการแล้ว — แตะชื่อคนใต้แต่ละเมนูเพื่อแบ่งบิล`,'success');save()});
document.getElementById('discardOcr').addEventListener('click',()=>{document.getElementById('ocrReview').hidden=true;setOcrStatus('ยกเลิกผลอ่านแล้ว','info')});
document.getElementById('receiptInput').addEventListener('change',e=>{const file=e.target.files[0];if(!file)return;e.target.value='';if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=URL.createObjectURL(file);document.getElementById('receiptImg').src=photoUrl;document.getElementById('photoPreview').hidden=false;scanReceipt(file)});
document.getElementById('removePhoto').addEventListener('click',()=>{document.getElementById('receiptInput').value='';document.getElementById('photoPreview').hidden=true;document.getElementById('ocrReview').hidden=true;document.getElementById('ocrStatus').hidden=true;if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl='';pendingItems=[];pendingDiscount=0});
document.getElementById('resetBtn').addEventListener('click',()=>{if(!state.people.length&&!state.items.length)return;state={people:[],items:[],discount:0};localStorage.removeItem(KEY);document.getElementById('removePhoto').click();save()});
document.getElementById('copyBtn').addEventListener('click',async()=>{const gross=Object.fromEntries(state.people.map(p=>[p.id,0]));for(const item of state.items){const chosen=state.people.filter(p=>item.people.includes(p.id));if(chosen.length){const cents=toCents(item.price),base=Math.floor(cents/chosen.length),remainder=cents%chosen.length;chosen.forEach((p,i)=>gross[p.id]+=base+(i<remainder?1:0))}}const subtotal=Object.values(gross).reduce((a,b)=>a+b,0),billDiscount=Math.min(toCents(state.discount),subtotal),billCuts=allocateCents(billDiscount,gross);const lines=state.people.map(p=>{const personal=Math.min(toCents(p.discount),Math.max(0,gross[p.id]-billCuts[p.id]));return`${p.name}: ${money(gross[p.id])} − ลด ${money(billCuts[p.id]+personal)} = ${money(gross[p.id]-billCuts[p.id]-personal)}`});const grand=state.people.reduce((sum,p)=>sum+Math.max(0,gross[p.id]-billCuts[p.id]-Math.min(toCents(p.discount),Math.max(0,gross[p.id]-billCuts[p.id]))),0);const text=`🧾 สรุปบิล\n${lines.join('\n')}\nรวมสุทธิ: ${money(grand)}`;try{await navigator.clipboard.writeText(text);showToast('คัดลอกสรุปแล้ว ส่งในแชตได้เลย')}catch{showToast(text)}});
function showToast(msg){const el=document.getElementById('toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2400)}
render();
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{}));
