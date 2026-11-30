/* Dos Electronics Quotation Desk
   Supabase tables expected:
   - user_roles: user_id, role, active (or status)
   - app_records: collection, record_id, data
   - dos_quotations: id, quotation_number, customer_id, customer_snapshot,
     quotation_data, created_by, created_at, updated_at
*/
'use strict';

const SUPABASE_URL = 'https://vxukuuyglinpsrnlfvor.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_egqYq3Sx4QzqsTVPu2sgiA_hc-evDm6';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = id => document.getElementById(id);
let currentUser = null;
let customers = [];
let editingId = null;
let editingNumber = '';
let designMode = 'template';

function money(n){return '₹'+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});}
function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function msg(id,text,isError=false){const el=$(id);if(el){el.textContent=text||'';el.style.color=isError?'#c0392b':'#168052';}}
function refreshTemplateOptions(selectedValue){
  const select=$('templateSelect');
  const builtins=[['classic','01 · Classic Corporate'],['modern','02 · Modern Blue'],['minimal','03 · Minimal White'],['bold','04 · Bold Navy'],['elegant','05 · Elegant Gold'],['technical','06 · Technical Grid'],['compact','07 · Compact Business'],['fresh','08 · Fresh Green'],['premium','09 · Premium Dark'],['simple','10 · Simple Formal']];
  select.innerHTML=builtins.map(([v,t])=>`<option value="${v}">${t}</option>`).join('');
  select.value=selectedValue||'classic';if(!select.value)select.value='classic';
}
async function login(event){
  event.preventDefault();msg('loginMessage','Signing in…');
  const email=$('email').value.trim(),password=$('password').value;
  const {data,error}=await db.auth.signInWithPassword({email,password});
  if(error){msg('loginMessage',error.message,true);return;}
  currentUser=data.user;
  const roleResult=await db.from('user_roles').select('*').eq('user_id',currentUser.id).maybeSingle();
  if(roleResult.error){await db.auth.signOut();msg('loginMessage','Could not verify your Office Management role: '+roleResult.error.message,true);return;}
  const roleRow=roleResult.data||{};
  const role=String(roleRow.role||roleRow.user_role||'').toLowerCase();
  const active=roleRow.active===false || String(roleRow.status||'').toLowerCase()==='inactive' ? false : true;
  if(!['admin','employee'].includes(role)||!active){
    await db.auth.signOut();msg('loginMessage','Access is available only to active admin or employee accounts.',true);return;
  }
  await showApp();
}
async function restoreSession(){
  const {data}=await db.auth.getSession();
  if(!data.session)return;
  currentUser=data.session.user;
  const {data:roleRow,error}=await db.from('user_roles').select('*').eq('user_id',currentUser.id).maybeSingle();
  const role=String(roleRow?.role||roleRow?.user_role||'').toLowerCase();
  if(error||!['admin','employee'].includes(role)||roleRow?.active===false){await db.auth.signOut();return;}
  await showApp();
}
async function showApp(){
  $('loginPage').classList.add('hidden');$('app').classList.remove('hidden');
  $('signedUser').textContent=currentUser?.email||'Signed in';
  await loadCustomers();addItem();await loadHistory();
}
async function logout(){await db.auth.signOut();currentUser=null;$('app').classList.add('hidden');$('loginPage').classList.remove('hidden');}
function normalizeCustomerRows(raw){
  let list=raw;
  if(!Array.isArray(list)&&list&&typeof list==='object')list=list.customers||list.records||[];
  if(!Array.isArray(list))return [];
  return list.map((r,i)=>{const d=r.data&&typeof r.data==='object'?r.data:r;return {...d,id:d.id||r.id||d.customer_id||('customer-'+i),name:d.name||d.customerName||d.customer_name||d.company||'',phone:d.phone||d.mobile||'',email:d.email||'',gstin:d.gstin||d.gst||'',address:d.address||d.billingAddress||d.billing_address||''};}).filter(c=>c.name);
}
async function loadCustomers(){
  const {data,error}=await db.from('app_records').select('data').eq('collection','customers').eq('record_id','all').maybeSingle();
  const select=$('customerSelect');
  if(error){select.innerHTML='<option value="">Customer list unavailable</option>';msg('saveMessage','Customer loading error: '+error.message,true);return;}
  customers=normalizeCustomerRows(data?.data);
  select.innerHTML='<option value="">Select customer</option>'+customers.map(c=>`<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
  select.onchange=()=>{const c=customers.find(x=>String(x.id)===select.value);if(!c)return;$('customerName').value=c.name;$('customerPhone').value=c.phone;$('customerEmail').value=c.email;$('customerGstin').value=c.gstin;$('customerAddress').value=c.address;};
}
function addItem(item={}){
  const row=document.createElement('div');row.className='item-row';
  row.innerHTML=`<input class="item-description" placeholder="Laptop / service description" value="${escapeHtml(item.description||'')}"><input class="item-quantity" type="number" min="0" step="1" value="${Number(item.quantity??1)}"><input class="item-price" type="number" min="0" step="0.01" value="${Number(item.price||0)}"><button type="button" class="remove-item" title="Remove item">×</button>`;
  row.querySelectorAll('input').forEach(i=>i.addEventListener('input',calculate));row.querySelector('.remove-item').onclick=()=>{row.remove();if(!$('items').children.length)addItem();calculate();};
  $('items').appendChild(row);calculate();
}
function getItems(){return [...$('items').querySelectorAll('.item-row')].map(r=>({description:r.querySelector('.item-description').value.trim(),quantity:Number(r.querySelector('.item-quantity').value||0),price:Number(r.querySelector('.item-price').value||0)})).filter(x=>x.description||x.price);}
function roundMoney(n){return Math.round((Number(n)||0)*100)/100;}
function totals(){
  const items=getItems();
  const subtotal=roundMoney(items.reduce((sum,x)=>sum+x.quantity*x.price,0));
  const discount=roundMoney(Math.min(subtotal,Math.max(0,Number($('discount').value||0))));
  const taxable=roundMoney(Math.max(0,subtotal-discount));
  const gstRate=Number($('gstRate').value||0);
  const gstAmount=roundMoney(taxable*gstRate/100);
  const total=roundMoney(taxable+gstAmount);
  return {subtotal,discount,taxable,gst_rate:gstRate,gst_amount:gstAmount,total};
}
function calculate(){const t=totals();$('subtotal').textContent=money(t.subtotal);$('discountView').textContent=money(t.discount);$('gstView').textContent=money(t.gst_amount);$('grandTotal').textContent=money(t.total);}
function selectedCustomer(){
  const selected=customers.find(c=>String(c.id)===$('customerSelect').value)||{};
  return {id:selected.id||null,name:$('customerName').value.trim(),phone:$('customerPhone').value.trim(),email:$('customerEmail').value.trim(),gstin:$('customerGstin').value.trim(),address:$('customerAddress').value.trim()};
}
function collect(){
  const t=totals(),customer=selectedCustomer();
  return {customer,items:getItems(),...t,terms:$('terms').value||DEFAULT_QUOTATION_TERMS,notes:$('notes').value||DEFAULT_QUOTATION_NOTES,template:$('templateSelect').value,custom_template_id:'',design_mode:'template',custom_design_image:'',custom_design_original:'',custom_design_filename:'',date:new Date().toLocaleDateString('en-IN')};
}
function numberToWordsIndian(value){
  const n=Math.round((Number(value)||0)*100),rupees=Math.floor(n/100),paise=n%100;
  const one=['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  const tens=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
  function under1000(x){let out='';if(x>=100){out+=one[Math.floor(x/100)]+' Hundred ';x%=100;}if(x>=20){out+=tens[Math.floor(x/10)]+' ';x%=10;}if(x>0)out+=one[x]+' ';return out.trim();}
  function words(x){if(!x)return 'Zero';let out='';const parts=[[10000000,'Crore'],[100000,'Lakh'],[1000,'Thousand'],[100,'Hundred']];for(const [v,label] of parts){if(x>=v){const q=Math.floor(x/v);out+=(q<1000?under1000(q):words(q))+' '+label+' ';x%=v;}}if(x)out+=under1000(x)+' ';return out.trim();}
  let result='Indian Rupee '+words(rupees);if(paise)result+=' and '+words(paise)+' Paise';return result+' Only';
}
const COMPANY_DETAILS={name:'Doselectronics',address:'#874/1, 19TH MAIN, BANASHANKARI II STAGE, BANGALORE, Karnataka 560070',gstin:'29ABPPC7860A1ZM',logo:'https://books.zoho.in/ZFInvoiceLogo.zbfs?logo_id=8c93b66b863c15ee8c11730ecaa6501c',signature:'https://books.zoho.in/Templates_Signature_1239589000000015160.zbfs?organization_id=60020262592&last_modified_time=1681203907569'};
const DEFAULT_QUOTATION_NOTES='Looking forward for your business.';
const DEFAULT_QUOTATION_TERMS='Warranty : Based on manufacturer\nReg no :  29ABPPC7860A1ZM\nPayment : 100% against delivery\nDelivery : Subject to availability';
function fillPaper(d,number='DRAFT'){
  const paper=$('quotationPaper');paper.className='paper '+(d.template||'classic');
  const t=totalsFromData(d);
  const rows=(d.items||[]).map((it,i)=>`<tr><td>${i+1}</td><td>${escapeHtml(it.description)}</td><td>${escapeHtml(it.quantity)}</td><td>${money(it.price)}</td><td>${money(roundMoney(Number(it.quantity||0)*Number(it.price||0)))}</td></tr>`).join('');
  const terms=d.terms||DEFAULT_QUOTATION_TERMS,notes=d.notes||DEFAULT_QUOTATION_NOTES;
  paper.innerHTML=`<div class="paper-head"><div class="paper-company"><img class="paper-logo" src="${COMPANY_DETAILS.logo}" alt="Doselectronics logo"><div><div class="paper-brand">${escapeHtml(COMPANY_DETAILS.name)}</div><div class="paper-sub">${escapeHtml(COMPANY_DETAILS.address)}</div><div class="paper-sub"><b>GSTIN:</b> ${escapeHtml(COMPANY_DETAILS.gstin)}</div></div></div><div class="paper-title">QUOTATION</div></div>
  <div class="paper-meta"><span><b>Quotation No:</b> ${escapeHtml(number)}</span><span><b>Date:</b> ${escapeHtml(d.date||new Date().toLocaleDateString('en-IN'))}</span></div>
  <div class="paper-customer"><b>To:</b><br><b>${escapeHtml(d.customer?.name)}</b><br>${escapeHtml(d.customer?.address)}<br>${d.customer?.phone?'Phone: '+escapeHtml(d.customer.phone)+'<br>':''}${d.customer?.email?'Email: '+escapeHtml(d.customer.email)+'<br>':''}${d.customer?.gstin?'GSTIN: '+escapeHtml(d.customer.gstin):''}</div>
  <table><thead><tr><th>#</th><th>Description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="paper-total"><div><span>Subtotal</span><b>${money(t.subtotal)}</b></div><div><span>Discount</span><b>${money(t.discount)}</b></div><div><span>Taxable Amount</span><b>${money(t.taxable)}</b></div><div><span>GST (${escapeHtml(t.gst_rate)}%)</span><b>${money(t.gst_amount)}</b></div><div class="grand"><span>Grand total</span><b>${money(t.total)}</b></div></div>
  <div class="paper-words"><b>Total In Words:</b> ${escapeHtml(numberToWordsIndian(t.total))}</div>
  <div class="paper-terms"><b>Notes</b><br>${escapeHtml(notes).replace(/\n/g,'<br>')}<br><br><b>Terms &amp; Conditions</b><br>${escapeHtml(terms).replace(/\n/g,'<br>')}</div>
  <div class="paper-sign"><img class="paper-signature" src="${COMPANY_DETAILS.signature}" alt="Signature"><br>For <b>${escapeHtml(COMPANY_DETAILS.name)}</b><br><br><span>Authorized Signature</span></div>`;
}
function totalsFromData(d){
  const subtotal=roundMoney(d.subtotal??(d.items||[]).reduce((sum,x)=>sum+Number(x.quantity||0)*Number(x.price||0),0));
  const discount=roundMoney(Math.min(subtotal,Math.max(0,Number(d.discount||0))));
  const taxable=roundMoney(Math.max(0,subtotal-discount));
  const gst_rate=Number(d.gst_rate||0);
  const gst_amount=roundMoney(taxable*gst_rate/100);
  return {subtotal,discount,taxable,gst_rate,gst_amount,total:roundMoney(taxable+gst_amount)};
}

function preview() {
  const d = collect();

  if (!d.customer.name) {
    alert('Please select or enter a customer name.');
    return;
  }

  if (!d.items.length) {
    alert('Please add at least one quotation item.');
    return;
  }

  // Show saved EST number, or indicate it will be assigned on saving
  const number = editingNumber || 'EST (Auto-generated on Save)';

  fillPaper(d, number);
  $('previewModal').classList.remove('hidden');
}

async function save(){
  const d=collect();if(!d.customer.name){msg('saveMessage','Please select or enter a customer name.',true);return;}if(!d.items.length){msg('saveMessage','Please add at least one item.',true);return;}
  const button=$('saveBtn');button.disabled=true;msg('saveMessage','Saving quotation…');
  const payload={customer_id:d.customer.id,customer_snapshot:d.customer,quotation_data:d,created_by:currentUser.id,updated_at:new Date().toISOString()};
  let result;
  if(editingId){delete payload.created_by;result=await db.from('dos_quotations').update(payload).eq('id',editingId).select().single();}
  else result=await db.from('dos_quotations').insert(payload).select().single();
  button.disabled=false;
  if(result.error){msg('saveMessage','Save failed: '+result.error.message,true);return;}
  editingId=result.data?.id||editingId;editingNumber=result.data?.quotation_number||editingNumber||'Saved';
  msg('saveMessage','Quotation saved successfully. Number: '+editingNumber);
  await loadHistory();
}
async function loadHistory(){
  const body=$('historyRows');if(!body)return;body.innerHTML='<tr><td colspan="5">Loading…</td></tr>';
  const {data,error}=await db.from('dos_quotations').select('*').order('created_at',{ascending:false});
  if(error){body.innerHTML=`<tr><td colspan="5">Could not load history: ${escapeHtml(error.message)}</td></tr>`;return;}
  renderHistory(data||[]);
}
function renderHistory(rows){
  const body=$('historyRows');const q=($('historySearch')?.value||'').toLowerCase();
  const filtered=rows.filter(r=>{const d=r.quotation_data||{};return [r.quotation_number,d.customer?.name].join(' ').toLowerCase().includes(q);});
  body.innerHTML=filtered.length?filtered.map(r=>{const d=r.quotation_data||{};return `<tr><td>${escapeHtml(r.quotation_number||'—')}</td><td>${escapeHtml(r.created_at?new Date(r.created_at).toLocaleDateString('en-IN'):'')}</td><td>${escapeHtml(r.customer_snapshot?.name||d.customer?.name||'')}</td><td>${money(d.total)}</td><td><button class="action-btn" data-edit="${escapeHtml(r.id)}">Edit</button><button class="action-btn" data-view="${escapeHtml(r.id)}">View</button><button class="action-btn delete" data-delete="${escapeHtml(r.id)}">Delete</button></td></tr>`;}).join(''):'<tr><td colspan="5">No quotations found.</td></tr>';
  body.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editQuotation(b.dataset.edit,rows));
  body.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>viewQuotation(b.dataset.view,rows));
  body.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>deleteQuotation(b.dataset.delete));
}
function applyQuotationData(d){
  $('customerSelect').value=d.customer?.id?String(d.customer.id):'';
  $('customerName').value=d.customer?.name||'';$('customerPhone').value=d.customer?.phone||'';$('customerEmail').value=d.customer?.email||'';$('customerGstin').value=d.customer?.gstin||'';$('customerAddress').value=d.customer?.address||'';
  $('items').innerHTML='';(d.items||[]).forEach(addItem);if(!$('items').children.length)addItem();
  $('gstRate').value=String(d.gst_rate??18);$('discount').value=Number(d.discount||0);$('terms').value=d.terms||'';$('notes').value=d.notes||'';
  designMode='template';
  refreshTemplateOptions(d.template||'classic');updateDesignStatus();
  calculate();
}
async function editQuotation(id,rows){
  const r=rows.find(x=>String(x.id)===String(id));if(!r)return;editingId=r.id;editingNumber=r.quotation_number||'';applyQuotationData(r.quotation_data||{});showPage('create');msg('saveMessage','Editing '+editingNumber);
}
function viewQuotation(id,rows){const r=rows.find(x=>String(x.id)===String(id));if(!r)return;const d=r.quotation_data||{};fillPaper(d,r.quotation_number||'');$('previewModal').classList.remove('hidden');}
async function deleteQuotation(id){
  if(!confirm('Delete this quotation?'))return;const {error}=await db.from('dos_quotations').delete().eq('id',id);
  if(error){alert('Delete failed: '+error.message);return;}if(editingId===id){editingId=null;editingNumber='';}await loadHistory();
}
function showPage(page){
  const create=page==='create';$('createPage').classList.toggle('hidden',!create);$('historyPage').classList.toggle('hidden',create);
  $('pageTitle').textContent=create?(editingId?'Edit quotation':'Create quotation'):'Quotation history';
  document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
  if(!create)loadHistory();
}
function updateDesignStatus(){
  const status=$('designModeStatus');if(status)status.textContent='Active: Built-in quotation design.';
  const note=$('customDesignStatus');if(note)note.textContent='Select one of the 10 built-in quotation designs.';
}
function resetForm(){
  editingId=null;editingNumber='';$('customerSelect').value='';['customerName','customerPhone','customerEmail','customerGstin','customerAddress','notes'].forEach(id=>$(id).value='');
  $('items').innerHTML='';addItem();$('gstRate').value='18';$('discount').value='0';$('terms').value='1. Prices are valid for 7 days.\n2. Delivery as per mutual confirmation.\n3. Payment terms as agreed.';
  designMode='template';refreshTemplateOptions('classic');updateDesignStatus();calculate();msg('saveMessage','');
}
document.addEventListener('DOMContentLoaded',()=>{
  $('loginForm').addEventListener('submit',login);$('logoutBtn').addEventListener('click',logout);
  $('addItem').addEventListener('click',()=>addItem());$('discount').addEventListener('input',calculate);$('gstRate').addEventListener('change',calculate);
  $('previewBtn').addEventListener('click',preview);$('saveBtn').addEventListener('click',save);
  $('closePreview').addEventListener('click',()=>$('previewModal').classList.add('hidden'));
  $('printBtn').addEventListener('click',()=>window.print());
  $('templateSelect').addEventListener('change',()=>{designMode='template';updateDesignStatus();});
  $('historySearch').addEventListener('input',loadHistory);
  document.querySelectorAll('.nav').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.page)));
  refreshTemplateOptions('classic');updateDesignStatus();restoreSession();
});
