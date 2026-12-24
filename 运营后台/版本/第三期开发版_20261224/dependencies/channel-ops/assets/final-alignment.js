/* 最终来源对照：功能权限、直接访问、操作权限与真实本地账号查找。正常演示默认沿用全部可见。 */
(()=>{
OPTS['校徽类型']=[...styles];
window.ZxhDelivery={configLoad:()=>true,configSave:()=>true,confirmBatch:()=>true};
const denied=new Set(),deniedActions=new Set(),Base=window.ZxhBase;
const menuOf=k=>menuKey(k),canPage=k=>k==='home'||!denied.has(menuOf(k)),canAction=k=>!deniedActions.has(k);
window.ZxhFeatureAccess={canPage,canAction,deny(k){denied.add(menuOf(k))},denyAction(k){deniedActions.add(k)},clear(){denied.clear();deniedActions.clear()}};
if(!window.ZxhDataAccess.canRegulatory)window.ZxhDataAccess.canRegulatory=i=>!!Base.models.regulatory[i]&&!Base.models.regulatory[i].deleted;
const previousSide=sideHTML;sideHTML=function(){const box=document.createElement('div');box.innerHTML=previousSide();for(const el of box.querySelectorAll('[data-act^="nav:"]'))if(!canPage(el.dataset.act.slice(4)))el.remove();for(const group of [...box.querySelectorAll('.sub')].reverse())if(!group.querySelector('[data-act^="nav:"]')){group.previousElementSibling?.remove();group.remove()}return box.innerHTML};
const previousPage=pageHTML;pageHTML=function(){if(!canPage(state.active))return '<div class="permission-empty" role="alert"><h3>暂无访问权限</h3><p>'+esc(state.active==='simulatLogin'?'无模拟登陆权限，请联系管理员':'无权访问该功能，请联系管理员')+'</p></div>';return previousPage()};
const previousOpen=openPage;openPage=function(k){if(P[k]&&!canPage(k)){closeLayer();if(!state.tabs.includes(k))state.tabs.push(k);state.active=k;render();return;}return previousOpen(k)};
const previousAction=action;action=function(name){const key=name.split(':')[0];if(!canPage(state.active))return error('暂无权限执行此操作');if((['batchConfirm','batchSave'].includes(key)&&!canAction('confirmOrder'))||(['ship','shipQuery','shipSave'].includes(key)&&!canAction('ship')))return error('暂无权限执行此操作');return previousAction(name)};
function normalize(){if(!canAction('confirmOrder'))document.querySelectorAll('[data-do^="batchConfirm:"]').forEach(x=>x.remove());if(!canAction('ship'))document.querySelectorAll('[data-do^="ship:"]').forEach(x=>x.remove())}
const previousRender=render;render=function(){previousRender();normalize()};
// 只按当前本地账号集合精准查找，支持学校、监管和代理商主账号。
simulateLogin=function(){
  const value=(vals(document).loginName||'').trim();
  if(!canPage('simulatLogin'))return error('无模拟登陆权限，请联系管理员');
  if(!value)return toast('请输入用户名');
  const channel=window.ZxhChannel;
  const matches=[
    ...Base.models.school.map((x,i)=>({x,i,kind:'学校账号',organization:x.name})),
    ...Base.models.regulatory.map((x,i)=>({x,i,kind:'监管账号',organization:x.name})),
    ...(channel?.S?.agents||[]).map((x,i)=>({x,i,kind:'代理商账号',organization:x.agentName}))
  ].filter(r=>!r.x.deleted&&String(r.x.username||'').trim().toLowerCase()===value.toLowerCase());
  if(!matches.length)return toast('账号不存在');
  if(matches.length!==1)return toast('账号不唯一，请联系管理员核对');
  const r=matches[0];
  if(r.x.disabled===true)return toast('账号已停用');
  if(r.kind==='代理商账号'){
    const accountState=channel?.agentState?.(r.x);
    if(!accountState?.canLogin)return toast(accountState?.reasons?.map(reason=>reason.label).join('；')||'账号已停用');
  }else{
    const allowed=r.kind==='学校账号'?window.ZxhDataAccess.canSchool(r.i):window.ZxhDataAccess.canRegulatory(r.i);
    if(!allowed)return toast('无数据权限，无法模拟登陆');
  }
  modal('模拟登陆 · 目标确认',kv([['用户名',esc(r.x.username)],['目标类型',r.kind],['所属组织',esc(r.organization)]])+'<div class="info">本地原型仅展示校验后的目标信息；真实系统通过授权后新开目标后台，并采用目标账号的菜单、数据和按钮权限。</div>',[['关闭','close']],1)
};
const scoped=new Set(['statisticsHandle','transactionDetails','orderDetails','payOrder','refundOrder','refundTransaction','schoolBadgeMgmt','attendanceEquipment','userFeedback']);
const oldFilter=filterInput;filterInput=function(f,q){if(!scoped.has(state.active))return oldFilter(f,q);const allowed=SCH.map((_,i)=>i).filter(i=>window.ZxhDataAccess.canSchool(i));if(f.type==='region'){const paths=allowed.map(i=>REG[i]?.split(' ')).filter(Boolean);return [0,1,2].map(n=>{const ready=Array.from({length:n},(_,j)=>q[f.l+j]).every(Boolean),items=ready?[...new Set(paths.filter(r=>r.slice(0,n).every((x,j)=>q[f.l+j]===x)).map(r=>r[n]))]:[];return sel(f.l+n,items,ready?q[f.l+n]||'':'',ready?'全部':'暂无数据').replace('<select ',ready?'<select ':'<select disabled ')}).join('')}if(f.type==='select'&&['学校名称','学校','全部学校'].includes(f.l)){const values=(f.opts||opts(f.l)).filter(name=>allowed.some(i=>SCH[i]===name));return oldFilter({...f,opts:values},q)}return oldFilter(f,q)};
const oldFiltered=filteredRows;filteredRows=function(config,rows,q){let result=oldFiltered(config,rows,q);if(['transactionDetails','orderDetails'].includes(state.active))result=result.filter(r=>{const order=orders.find(o=>o.id===plain(r.cells[0]));return !order||window.ZxhDataAccess.canSchool(order.school)});return result};
const previousTx=CUSTOM.txView;CUSTOM.txView=function(k,c){const id=plain(UX.txRow?.cells?.[0]||UX.origin?.cells?.[0]||''),o=orders.find(o=>o.id===id);if(o&&!window.ZxhDataAccess.canSchool(o.school))return backbar(c)+'<div class="empty" role="alert">无权查看该学校办理记录</div>';return previousTx(k,c)};
const permittedGroup=os=>!!os?.length&&os.every(o=>window.ZxhDataAccess.canSchool(o.school));
const previousConfirm=confirmBatch;confirmBatch=function(i){if(!canAction('confirmOrder'))return error('暂无权限执行此操作');if(!permittedGroup(UX.statsGroups?.[i]))return error('无权操作该学校订单');return previousConfirm(i)};
const previousBatchSave=saveBatch;saveBatch=function(){if(!canAction('confirmOrder'))return error('暂无权限执行此操作');if(!permittedGroup(UX.group))return error('无权操作该学校订单');return previousBatchSave()};
const previousShipping=shipping;shipping=function(i){if(!canAction('ship'))return error('暂无权限执行此操作');if(!permittedGroup(UX.statsGroups?.[i]))return error('无权操作该学校订单');return previousShipping(i)};
const previousShipSave=saveShip;saveShip=function(){if(!canAction('ship'))return error('暂无权限执行此操作');if(!permittedGroup(UX.group))return error('无权操作该学校订单');return previousShipSave()};
const previousProdView=prodView;prodView=function(i){if(!permittedGroup(UX.statsGroups?.[i]))return error('无权查看该学校订单');return previousProdView(i)};
const loadSchool=CUSTOM.schoolConfig;CUSTOM.schoolConfig=function(...args){if(window.ZxhDataAccess.canSchool(UX.school)&&window.ZxhDataAccess.schoolActive(UX.school)&&window.ZxhDelivery.configLoad()===false)return backbar({t:'校徽活动配置'})+'<div class="empty" role="alert">配置加载失败，请重试</div>';return loadSchool(...args)};
window.ZxhFinalAlignment={normalize};normalize();
})();
