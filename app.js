const KEY='harkan-v1';
const colors=['#e99b73','#86a98c','#a38bc0','#d0ae55','#75a8ad','#d48091','#8c9cc2','#9baf69'];
let state=load();let photoUrl='';let toastTimer;
function load(){try{return JSON.parse(localStorage.getItem(KEY))||{people:[],items:[],discount:0}}catch{return{people:[],items:[],discount:0}}}
function save(){localStorage.setItem(KEY,JSON.stringify(state));render()}
function money(n){return '฿'+Number(n||0).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2})}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function render(){
 const peopleList=document.getElementById('peopleList');
 peopleList.innerHTML=state.people.map((p,i)=>`<span class="person-chip"><i class="person-dot" style="--chip:${colors[i%colors.length]}"></i>${escapeHtml(p.name)}<button class="delete-person" data-person-del="${p.id}" title="ลบคน">×</button></span>`).join('');
 document.getElementById('peopleCount').textContent=`${state.people.length} คน`;
 document.getElementById('itemCount').textContent=`${state.items.length} รายการ`;
 document.getElementById('itemsList').innerHTML=state.items.map(item=>`<div class="item-entry"><div class="item-line"><span class="item-name">${escapeHtml(item.name)}</span><span class="item-actions"><b class="item-price">${money(item.price)}</b><button class="delete-item" data-item-del="${item.id}" title="ลบรายการ">×</button></span></div><div class="assignments">${state.people.length?state.people.map(p=>`<button class="assign-chip ${item.people.includes(p.id)?'selected':''}" data-assign="${item.id}" data-person="${p.id}">${escapeHtml(p.name)}</button>`).join(''):'<span class="no-people">เพิ่มชื่อเพื่อนก่อน แล้วค่อยเลือกคนที่แชร์เมนูนี้</span>'}</div></div>`).join('');
 document.getElementById('discountInput').value=state.discount||'';
 calculate();
}
function calculate(){
 const raw=Object.fromEntries(state.people.map(p=>[p.id,0]));
 for(const item of state.items){if(item.people.length){for(const id of item.people)if(raw[id]!==undefined)raw[id]+=Number(item.price)/item.people.length}}
 const subtotal=Object.values(raw).reduce((a,b)=>a+b,0);const discount=Math.min(Math.max(0,Number(state.discount)||0),subtotal);let allocated=0;const ids=state.people.map(p=>p.id);const amounts={};
 ids.forEach((id,i)=>{const cut=i===ids.length-1?discount-allocated:(subtotal?discount*raw[id]/subtotal:0);allocated+=cut;amounts[id]=Math.max(0,raw[id]-cut)});
 // Assign any floating-point rounding residue to the last person so the total matches the bill.
 if(ids.length&&subtotal){const target=subtotal-discount;amounts[ids[ids.length-1]]+=target-Object.values(amounts).reduce((a,b)=>a+b,0)}
 const summary=document.getElementById('summary');
 if(!state.people.length||!state.items.length){summary.innerHTML='<div class="empty-state"><span>✳</span><b>เพิ่มคนและรายการเพื่อเริ่มหาร</b><small>ยอดของแต่ละคนจะแสดงตรงนี้</small></div>'}
 else summary.innerHTML=state.people.map(p=>{const mine=state.items.filter(i=>i.people.includes(p.id));const count=mine.length?mine.map(i=>escapeHtml(i.name)).join(' · '):'ยังไม่ได้เลือกรายการ';return `<div class="summary-person"><span>${escapeHtml(p.name)}<small>${count}</small></span><b>${money(amounts[p.id]||0)}</b></div>`}).join('');
 document.getElementById('grandTotal').textContent=money(Math.max(0,subtotal-discount));
 const copy=document.getElementById('copyBtn');copy.disabled=!state.people.length||!state.items.length;
}
document.getElementById('personForm').addEventListener('submit',e=>{e.preventDefault();const input=document.getElementById('personName');const name=input.value.trim();if(!name)return;if(state.people.some(p=>p.name.toLowerCase()===name.toLowerCase())){showToast('มีชื่อนี้แล้ว ลองใช้ชื่ออื่นนะ');return}state.people.push({id:crypto.randomUUID(),name});input.value='';save()});
document.getElementById('itemForm').addEventListener('submit',e=>{e.preventDefault();const name=document.getElementById('itemName').value.trim();const price=Number(document.getElementById('itemPrice').value);if(!name||price<=0)return;state.items.push({id:crypto.randomUUID(),name,price,people:[]});e.target.reset();save()});
document.getElementById('discountInput').addEventListener('input',e=>{state.discount=Math.max(0,Number(e.target.value)||0);localStorage.setItem(KEY,JSON.stringify(state));calculate()});
document.addEventListener('click',e=>{const delp=e.target.closest('[data-person-del]');if(delp){const id=delp.dataset.personDel;state.people=state.people.filter(p=>p.id!==id);state.items.forEach(i=>i.people=i.people.filter(pid=>pid!==id));save();return}const deli=e.target.closest('[data-item-del]');if(deli){state.items=state.items.filter(i=>i.id!==deli.dataset.itemDel);save();return}const assign=e.target.closest('[data-assign]');if(assign){const item=state.items.find(i=>i.id===assign.dataset.assign);const id=assign.dataset.person;if(item.people.includes(id))item.people=item.people.filter(x=>x!==id);else item.people.push(id);save()}});
document.getElementById('receiptInput').addEventListener('change',e=>{const file=e.target.files[0];if(!file)return;if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=URL.createObjectURL(file);document.getElementById('receiptImg').src=photoUrl;document.getElementById('photoPreview').hidden=false});
document.getElementById('removePhoto').addEventListener('click',()=>{document.getElementById('receiptInput').value='';document.getElementById('photoPreview').hidden=true;if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=''});
document.getElementById('resetBtn').addEventListener('click',()=>{if(!state.people.length&&!state.items.length)return;state={people:[],items:[],discount:0};localStorage.removeItem(KEY);document.getElementById('removePhoto').click();save()});
document.getElementById('copyBtn').addEventListener('click',async()=>{const raw=Object.fromEntries(state.people.map(p=>[p.id,0]));state.items.forEach(i=>i.people.forEach(id=>{if(raw[id]!==undefined)raw[id]+=Number(i.price)/i.people.length}));const subtotal=Object.values(raw).reduce((a,b)=>a+b,0);const discount=Math.min(Number(state.discount)||0,subtotal);let rem=discount;const lines=state.people.map((p,i)=>{const share=raw[p.id];const cut=i===state.people.length-1?rem:(subtotal?discount*share/subtotal:0);rem-=cut;return `${p.name}: ${money(share-cut)}`});const text=`🧾 สรุปบิล\n${lines.join('\n')}\nรวมสุทธิ: ${money(subtotal-discount)}`;try{await navigator.clipboard.writeText(text);showToast('คัดลอกสรุปแล้ว ส่งในแชตได้เลย')}catch{showToast(text)}});
function showToast(msg){const el=document.getElementById('toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2400)}
render();
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{}))}
