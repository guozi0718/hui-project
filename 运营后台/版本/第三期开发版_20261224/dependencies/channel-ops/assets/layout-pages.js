/* 追加批注：统一筛选尺寸/日期范围、监管字段顺序、二级页面固定标题操作。 */
(() => {
const G=window.ZxhRegions;
const beforeFilter=filterInput;filterInput=function(f,q){if(f.type!=='region')return beforeFilter(f,q);const rows=G.data.flatMap(p=>p.children.flatMap(c=>c.children.map(a=>[p.name,c.name,a.name])));return [0,1,2].map(n=>{const ready=Array.from({length:n},(_,i)=>q[f.l+i]).every(Boolean),values=ready?[...new Set(rows.filter(parts=>parts.slice(0,n).every((x,i)=>q[f.l+i]===x)).map(parts=>parts[n]))]:[];return sel(f.l+n,values,ready?q[f.l+n]||'':'',ready?'全部':'暂无数据').replace('<select ',ready?'<select ':'<select disabled ')}).join('');};
let calendar=null;
const validDate=s=>!s||/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
function validRanges(root=document){for(const group of root.querySelectorAll('.date-range-filter')){const fields=[...group.querySelectorAll('input[data-field]')],a=fields[0].value,b=fields[1].value;if(!validDate(a)||!validDate(b))return '日期格式为YYYY-MM-DD，请输入有效日期';if(a&&b&&a>b)return '开始日期不能晚于结束日期';}return '';}
function hideCalendar(){calendar?.remove();calendar=null;}
function datePicker(group){hideCalendar();calendar=window.ZxhRangeCalendar.open(group,hideCalendar);}
function dates(root=document){for(const ctl of root.querySelectorAll('.filters .ctl,.filters.custom-dates')){if(ctl.querySelector('.date-range-filter'))continue;const inputs=[...ctl.querySelectorAll('input[type=date][data-field]')];if(inputs.length!==2||inputs.some(i=>i.parentElement!==ctl))continue;const box=document.createElement('div');box.className='date-range-filter';ctl.insertBefore(box,inputs[0]);const separator=document.createElement('span');separator.textContent='－';for(const [i,input] of inputs.entries()){input.type='text';input.placeholder='YYYY-MM-DD';input.classList.add('date-range-text');input.setAttribute('aria-label',input.dataset.field);box.append(input);if(i===0)box.append(separator);}for(const node of [...ctl.childNodes])if(node!==box&&node.nodeType===3||node.nodeType===1&&node.tagName==='SPAN'&&['至','-'].includes(node.textContent.trim()))node.remove();const button=document.createElement('button');button.type='button';button.className='date-range-open';button.innerHTML='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/></svg>';button.setAttribute('aria-label','打开日期范围');button.onclick=()=>datePicker(box);inputs.forEach(x=>x.addEventListener('click',()=>datePicker(box)));box.append(button);}}
function orderedRegulatory(card){if(state.active!=='regulatoryUserUpdate')return;const frm=card.querySelector('.frm');if(!frm)return;const order=['监管名称','所属客户','关联合同','监管类型','管辖区域','监管用户名','密码','确认密码','联系人姓名','手机号'];for(const title of order){const row=[...frm.children].find(e=>e.classList.contains('fr')&&e.querySelector(':scope > label')?.textContent===title);if(row)frm.append(row);}const note=frm.querySelector(':scope>p.tip'),password=[...frm.querySelectorAll(':scope>.fr')].find(r=>r.querySelector(':scope>label')?.textContent==='确认密码');if(note&&password)password.after(note);}
function header(card){
  if(state.active==='home')return;
  const c=P[state.active],agentForm=state.active==='agentForm',form=['contractAdd','contractEdit','schoolUserUpdate','regulatoryUserUpdate'].includes(state.active);
  if(!form&&!c?.parent)return;
  let top=document.querySelector('.content>.contract-page-header')||card.querySelector(':scope>.backbar,:scope>.ph');
  if(!top){top=document.createElement('div');const h=document.createElement('h2');h.textContent=c.title||c.t;top.append(h);}
  top.classList.add('page-sticky-header');
  let right=top.querySelector('.contract-head-actions,.r');
  if(!right){right=document.createElement('div');right.className='r';top.append(right);}
  const footer=card.querySelector(':scope>.form-actions');
  if(footer){right.append(...footer.children);footer.remove();}
  if(agentForm){
    top.classList.add('ch-agent-page-header');
    const toolbar=card.querySelector('.ch-agent-form-toolbar');
    if(toolbar){right.append(...toolbar.children);toolbar.remove();}
  }
  if(c.btnsBottom){const legacy=[...card.children].find(e=>e.tagName==='DIV'&&e.style.paddingLeft&&e.querySelector('[data-act]'));if(legacy){right.append(...legacy.children);legacy.remove();}}
  let back=top.querySelector('[data-act="back"],[aria-label="返回合同列表"],.page-back');
  if(!back){
    back=document.createElement('button');back.type='button';back.className='btn page-back';back.textContent='← 返回';
    if(form)back.dataset.do='b:cancel';else back.dataset.act='back';
    top.prepend(back);
  }else if(back.tagName!=='BUTTON'){
    const button=document.createElement('button');button.type='button';button.className='btn page-back';button.textContent='← 返回';
    for(const a of back.attributes)if(a.name.startsWith('data-'))button.setAttribute(a.name,a.value);
    back.replaceWith(button);back=button;
  }
  if(agentForm){delete back.dataset.act;delete back.dataset.do;back.dataset.ch='agentFormCancel';}
  if(top.parentElement===card||!top.isConnected)card.before(top);
}
function normalizeCascades(){for(const x of document.querySelectorAll('.filters select[data-field]')){const k=x.dataset.field;if(/区域[12]$/.test(k)){const n=+k.slice(-1),prefix=k.slice(0,-1),root=x.closest('.filters'),chosen=Array.from({length:n},(_,i)=>root.querySelector('[data-field="'+prefix+i+'"]')?.value||'');if(chosen.some(v=>!v)){x.disabled=true;x.value='';if(x.options.length!==1||x.options[0].textContent!=='暂无数据')x.innerHTML='<option value="">暂无数据</option>';}}else if(['年级','班级'].includes(k)&&x.disabled){if(x.options.length!==1||x.options[0].textContent!=='暂无数据')x.innerHTML='<option value="">暂无数据</option>';}}}
function normalize(){const card=document.querySelector('.content>.card');if(!card)return;orderedRegulatory(card);header(card);if(['regulatoryUserUpdate','schoolUserUpdate'].includes(state.active))document.querySelectorAll('.page-sticky-header .r [data-do="b:cancel"]:not(.page-back)').forEach(x=>x.remove());dates();normalizeCascades();}
const previousRender=render;render=function(){hideCalendar();previousRender();normalize()};const previousModal=modal;modal=function(...args){hideCalendar();previousModal(...args);dates(layer)};
const previousAction=action;action=function(name){if(/query/i.test(name)){const problem=validRanges(layer||document);if(problem)return error(problem);}return previousAction(name)};
document.addEventListener('click',e=>{if(calendar&&!calendar.contains(e.target)&&!e.target.closest('.date-range-filter'))hideCalendar();});window.addEventListener('scroll',e=>{if(calendar&&!calendar.contains(e.target))hideCalendar();},true);
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&calendar){e.preventDefault();e.stopImmediatePropagation();hideCalendar();}},true);
document.addEventListener('change',normalizeCascades);window.ZxhFilterDates={validDate,validRanges};normalize();
})();
