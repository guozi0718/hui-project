/* =========================================================
   【系统设置组】页面配置  pages/system/pages.js
   本组负责人只维护本文件：页面注册（P.*）与自定义渲染器（CUSTOM.*）。
   左侧导航结构改动请改 components/nav/nav.js；框架改动请改 core/。
   注意：本文件会被所有入口页加载（共享演示数据层需要完整注册表），
   但只有 系统设置 入口会渲染本组页面。
   ========================================================= */

/* ---- 系统设置 ---- */
P.personalCenter={t:'个人中心',type:'form',cls:'narrow',btnsBottom:[['保存','submit','pri'],['重置','toast:原型：表单已重置（本地）']],
 groups:[{f:[TX('用户名：','demo_ops'),PW('原密码：'),PW('新密码：'),PW('重复密码：'),TX('姓名：','郭**',{extra:lk('修改姓名','dlg:nameEdit')}),TX('手机号：','152****0010',{extra:lk('修改手机号','dlg:phoneEdit')}),TX('添加人：','admin'),TX('添加时间：','2026-09-21 15:53:13')]}]};
P.operationRoleMgmt={t:'角色管理',filters:[DR('添加时间'),I('角色名称')],fold:9,toolbar:[['添加角色','dlg:roleAdd']],
 cols:['添加时间','角色名称','角色描述','添加人'],rows:i=>[dt(i),r(['超级管理员','运营','客服','财务','测试权限'],i),r(['拥有全部权限','日常运营','处理用户反馈','对账与退款'],i),'admin'],
 ops:[['设置权限','page:operationSetPermission'],['查看权限','page:operationViewPermission'],['编辑','dlg:roleEdit'],['删除','confirm:确认删除该角色吗？','red']],total:5,noPager:1};
P.operationSetPermission={t:'权限管理',type:'perm',parent:'operationRoleMgmt',tree:()=>opsPermTree(),role:'测试权限',edit:1};
P.operationViewPermission={...P.operationSetPermission,edit:0};
P.operationUserMgmt={t:'账号管理',filters:[DR('添加时间'),I('用户名'),S('角色'),I('姓名')],toolbar:[['添加账号','dlg:userAdd']],
 cols:['序号','添加时间','用户名','角色','姓名','手机号','添加人'],rows:i=>[i+1,dt(i),'ops_'+pad(i+1),r(OPTS['角色'],i),r(NM,i),ph(i),'admin'],
 ops:[['编辑','dlg:userEdit'],['重置密码','page:operationUserReset'],['删除','confirm:确认删除该账号吗？','red']],total:17};
P.miniProgramShareConfig={t:'小程序分享配置',infoTop:'配置小程序各分享场景的标题和图片，修改后即时生效，所有学校统一使用。',
 cols:['场景名称','分享标题','分享图片','分享发起端','更新时间','更新人'],
 rows:i=>[r(['邀请家人','邀请家长注册','邀请老师注册','通用小程序分享','通用小程序分享'],i),r(['智小徽 · 邀请你加入家庭','智小徽 · 邀请您注册家长端','智小徽 · 邀请您注册教师端','智小徽 — 智能考勤与德育','智小徽 — 智能考勤与德育'],i),'<span class="thumb"></span>',r(['家长小程序端','教师小程序端','教师小程序端','教师小程序端','家长小程序端'],i),dt(i,31).replace('2026-10-','2026-08-'),'admin'],
 ops:[['编辑','dlg:shareEdit']],total:5,noPager:1};
P.holidaysConfig={t:'节假日配置',infoTop:'通过接口自动获取年度节假日，运营确认后发布给学校；发布后仍可调整未来日期并重新发布。',filters:[S('年份'),S('状态',{opts:['待发布','已发布']})],fold:9,
 cols:['年份','数据来源','状态','法定节假日天数','法定补班天数','最后更新时间','发布时间','发布人'],rows:i=>[2026-i,'节假日接口',tag('已发布'),r([33,32],i),r([8,6],i),dt(i+20),dt(i+20),'admin'],
 ops:[['查看详情','page:holidaysConfigDetail'],['重新获取','confirm:确认重新从接口获取该年度节假日数据吗？获取后需重新发布。']],total:2,noPager:1};
const HOL=[['元旦','2026-01-01至2026-01-03','法定节假日'],['元旦调休','2026-01-04','法定补班日'],['春节调休','2026-02-14','法定补班日'],['春节','2026-02-15至2026-02-23','法定节假日'],['春节调休','2026-02-28','法定补班日'],['清明节','2026-04-04至2026-04-06','法定节假日'],['劳动节','2026-05-01至2026-05-05','法定节假日'],['劳动节调休','2026-05-09','法定补班日'],['端午节','2026-06-19至2026-06-21','法定节假日'],['国庆节调休','2026-09-20','法定补班日']];
P.holidaysConfigDetail={t:'节假日配置详情',back:1,title:'2026年节假日和补班安排',parent:'holidaysConfig',
 headRight:'<span style="color:var(--t2)">状态：'+tag('已发布')+'</span><button class="btn" data-act="confirm:确认重新获取接口数据吗？">重新获取接口数据</button>',
 cols:['节假日名称','日期','日期类型'],rows:i=>{const h=HOL[i%HOL.length];return [h[0],h[1],h[2]=='法定节假日'?tag(h[2]):tag(h[2],'o')]},ops:()=>[['--','none','gray']],total:13};
P.studentType={t:'学生类型字典',
 cols:['序号','学生类型名称','备注说明','启用状态'],
 rows:i=>{const a=[['走读生','不在学校住宿，每日按规定时间到校、离校。'],['内宿生','住宿在校内宿舍，接受宿管统一管理。'],['外宿生','住宿地点在校外，但接受学校统一管理。'],['午托生','中午留校就餐、午休或接受托管，午间不离校。'],['晚托生','放学后留校接受晚间托管，在规定时间离校。'],['午晚托','同时参加午间托管和晚间托管。'],['晚修生','参加学校晚自习，结束后按规定离校。'],['其他','无法归入以上类型的学生。']][i];const on=!(i==1||i==6);return [i+1,a[0],a[1],on?tag('启用'):tag('停用','r')]},
 ops:i=>[(i==1||i==6)?['启用','confirm:确认启用该学生类型吗？']:['停用','confirm:确认停用该学生类型吗？停用后学校端不可再选择。','red']],total:8,noPager:1};
P.carrierManagement={t:'承运商管理',cols:['承运商','编码','状态'],
 rows:i=>[r(OPTS['承运商'],i),r(['SF','ZTO','YTO','JD','EMS'],i),i==4?tag('停用','r'):tag('启用')],ops:i=>[i==4?['启用','confirm:确认启用该承运商吗？']:['停用','confirm:确认停用该承运商吗？','red']],total:5,noPager:1};
P.operationLog={t:'操作日志',compact:{ph:'操作对象单号 / 详情关键词',sels:['全部操作类型','全部操作人']},
 cols:['操作时间','操作人','操作类型','操作对象','操作详情','来源 IP'],
 rows:i=>{const t=r([['发起退款','o','RO'],['取消办理','o','SS'],['确认下单','b','PC'],['编辑学校','gr','XX']],i);return [dt(i),r(['运营-高','运营-李','家长用户'],i),tag(t[0],t[1]),lk(code(t[2],i),t[2]=='SS'?'page:transactionDetailsView':t[2]=='RO'?'drawer:refundDetail':'none'),'<span style="text-align:left;display:block">'+r(['运管全额 ¥30.00，学生：王小乐','家长取消办理','批次下单 12 单','修改学校联系人'],i)+'</span>','127.0.0.1']},total:119};
P.schoolDataSync={t:'数据同步',type:'sync'};

/* ---- 未挂菜单的历史路由页（原系统存在路由，菜单中无入口） ---- */
P.operationRoleUpdate={t:'新增角色',type:'form',legacy:1,parent:'operationRoleMgmt',btns:[['取消','back'],['保存','submit','pri']],cls:'narrow',groups:[{f:[I('角色名称：',{req:1,ph:'请输入角色名称'}),RD('状态：',['启用','禁用']),RD('角色类型：',['学校角色','食堂角色']),TA('备注：',20)]}]};
P.operationRoleDetail={...P.operationRoleUpdate,t:'角色管理详情'};
P.operatioUserUpdate={t:'新增用户',type:'form',legacy:1,parent:'operationUserMgmt',btns:[['取消','back'],['保存','submit','pri']],cls:'narrow',groups:[{f:[I('用户手机号:',{req:1,ph:'请输入用户手机号'}),I('用户姓名:',{req:1,ph:'请输入用户姓名'}),I('用户登录账号:',{req:1,ph:'请输入用户登录账号'}),PW('登录密码:',{req:1,ph:'请输入用户密码'}),PW('确认登录密码:',{req:1,ph:'请确认登录密码'}),RD('用户类型:',['学校用户','食堂用户']),TA('备注：',20)]}]};
P.operationUserDetail={...P.operatioUserUpdate,t:'用户管理详情'};
P.operationUserReset={t:'重置密码',type:'form',parent:'operationUserMgmt',btns:[['取消','back'],['确定','submit','pri']],cls:'narrow',groups:[{f:[TX('用户姓名：','李佳怡'),TX('用户手机号：','139****1605'),TX('用户登录账号：','ops_02'),PW('新密码：',{req:1,ph:'请输入用户新密码'}),PW('确认新密码：',{req:1,ph:'请确认用户新密码'})]}]};
P.operationLogDetail={t:'操作日志详情',type:'blank',legacy:1,parent:'operationLog'};

CUSTOM.sync=()=>`<div class="sec" style="border:0;padding:0"><h4 style="font-size:16px;margin-bottom:14px">数据同步</h4><div style="display:flex;align-items:center;gap:20px;padding-bottom:20px;border-bottom:1px solid var(--line)"><div style="color:var(--t2);font-size:13px;line-height:1.9">将运营端全部学校数据同步到 PM 服务（校徽项目）。<br>适用于学校数据初次同步、或增量同步失败后的对账补偿。学校若已绑定其他项目，会自动迁移到本项目。</div><button class="btn pri" style="margin-left:auto" data-act="confirm:确认批量同步所有学校数据到 PM 服务吗？">批量同步所有学校</button></div></div>`;

/* 域名配置：登录页名称与宣传能力按完整访问域名精确匹配，仅保存在本次页面会话。 */
P.domainConfig={t:'域名配置',type:'domainConfig'};
(()=>{'use strict';
 const CAPABILITIES=['智能考勤','控辍保学','智能德育'];
 const DEFAULT_CONFIG={domain:'',name:'智能考勤、控辍保学与德育管理平台',capabilities:[...CAPABILITIES],customerIds:[]};
 let sequence=4,editingId=null,deletingId=null;
 const pagination={page:1,size:10};
 const records=[
  {id:'1',domain:'demo.zhixiaohui.cn',name:'智能考勤、控辍保学与德育管理平台',capabilities:['智能考勤','控辍保学','智能德育'],customerIds:['0','1'],updatedAt:'2026-11-24 16:20:00',updatedBy:'admin'},
  {id:'2',domain:'attendance.zhixiaohui.cn',name:'智能考勤与控辍保学管理平台',capabilities:['智能考勤','控辍保学'],customerIds:['0'],updatedAt:'2026-11-24 14:35:00',updatedBy:'admin'},
  {id:'3',domain:'moral.zhixiaohui.cn',name:'智能德育管理平台',capabilities:['智能德育'],customerIds:['1','2','3'],updatedAt:'2026-11-25 09:10:00',updatedBy:'admin'}
 ];
 const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 const normalizeDomain=value=>String(value??'').trim().toLowerCase();
 const orderedCapabilities=values=>CAPABILITIES.filter(name=>values.includes(name));
 const stamp=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'});
 const findRecord=id=>records.find(item=>item.id===String(id));
 const copyConfig=config=>({...config,capabilities:[...config.capabilities],customerIds:[...(config.customerIds||[])]});
 function customerOptions(includeDeleted=false){
  const models=window.ZxhBase?.models?.customer;
  if(Array.isArray(models))return models.map((item,index)=>({id:String(index),name:item.name,code:item.id,deleted:!!item.deleted})).filter(item=>includeDeleted||!item.deleted);
  const config=P.customerManagement;
  return Array.from({length:config?.total||0},(_,index)=>{const row=config.rows(index);return {id:String(index),name:String(row[1]).replace(/<[^>]*>/g,''),code:String(row[0]),deleted:false}});
 }
 function customerNames(ids){const options=customerOptions(true);return (ids||[]).map(id=>options.find(item=>item.id===String(id))?.name).filter(Boolean)}
 function compactNames(names){return names.length<=2?names.join('、'):names.slice(0,2).join('、')+' 等 '+names.length+' 个'}
 const normalizeCustomerName=value=>String(value??'').replace(/\s+/g,'').toLowerCase();
 function validDomain(domain){
  if(!domain||domain.length>253||!domain.includes('.'))return false;
  const labels=domain.split('.');
  return labels.every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
 }
 function resolve(domain){
  const normalized=normalizeDomain(domain);
  const matched=records.find(item=>item.domain===normalized&&item.name.trim()&&item.capabilities.length);
  return {...copyConfig(matched||DEFAULT_CONFIG),domain:normalized,matched:!!matched};
 }
 const styles=`
  .dc-default{padding:14px 16px;margin:16px 0;border:1px solid var(--line);border-radius:6px;background:var(--brand-l)}
  .dc-default-title{font-weight:600;margin-bottom:5px}.dc-default-desc{font-size:12px;color:var(--t2);line-height:1.7;word-break:break-all}
  .dc-count{margin-left:auto;color:var(--t2);font-size:13px}.dc-domain-text{font-weight:600;word-break:break-all}.dc-name-cell{min-width:190px;line-height:1.6}.dc-cap-cell{min-width:220px}.dc-cap-cell .tag{margin:2px 4px 2px 0}
  .dc-customer-cell{min-width:190px;max-width:240px;line-height:1.7}.dc-customer-names{display:block;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:help}.dc-customer-empty{color:var(--t3)}
  .dc-editor .fr{align-items:flex-start;margin-bottom:20px}.dc-editor .fr>label{padding-top:7px}.dc-editor .ctl{display:block}.dc-editor .ipt{width:100%;box-sizing:border-box}
  .dc-editor .fr>.ctl>.ipt,.dc-editor .dc-multi{width:100%;max-width:420px;box-sizing:border-box}.dc-field-error{max-width:420px;margin-top:6px;color:var(--danger);font-size:13px;line-height:1.6;white-space:normal}
  .dc-multi{position:relative}.dc-multi-trigger{width:100%;min-height:34px;display:flex;align-items:center;justify-content:space-between;gap:12px;box-sizing:border-box;text-align:left;border:1px solid #dcdfe6;border-radius:4px;background:#fff;padding:7px 10px;color:var(--t1);cursor:pointer}
  .dc-multi-trigger:hover,.dc-multi-trigger:focus{border-color:var(--brand)}.dc-multi-summary{line-height:1.6}.dc-multi-arrow{color:var(--t3)}
  .dc-multi-panel{position:absolute;z-index:3;left:0;right:0;top:calc(100% + 4px);box-sizing:border-box;padding:6px;background:#fff;border:1px solid var(--line);border-radius:5px;box-shadow:0 8px 24px rgba(0,0,0,.12)}.dc-multi-panel[hidden]{display:none}
  .dc-option{display:flex;align-items:center;gap:9px;padding:9px 10px;border-radius:4px;cursor:pointer}.dc-option:hover{background:var(--brand-l)}.dc-option[hidden]{display:none}.dc-option input{width:15px;height:15px;accent-color:var(--brand);flex:none}.dc-option-code{color:var(--t3);font-size:12px;margin-left:auto}
  .dc-customer-search{width:100%;box-sizing:border-box;margin:4px 0 6px}.dc-customer-options{max-height:210px;overflow:auto}
  .dc-delete-note{padding:12px 14px;background:#fff7e8;border-radius:5px;color:#ad6800;line-height:1.8;margin-top:14px}
  @media(max-width:900px){.dc-cap-cell,.dc-customer-cell{min-width:180px}}
 `;
 function capabilityTags(capabilities){return orderedCapabilities(capabilities).map(name=>'<span class="tag tag-g">'+escapeHtml(name)+'</span>').join('')}
 function customerCell(ids){
  const names=customerNames(ids);if(!names.length)return '<span class="dc-customer-empty">未关联客户</span>';
  const text=names.join('、');return `<span class="dc-customer-names" title="${escapeHtml(text)}">${escapeHtml(text)}</span>`;
 }
 function pagerHtml(total){
  const pages=Math.max(1,Math.ceil(total/pagination.size));
  pagination.page=Math.min(Math.max(1,pagination.page),pages);
  const numbers=Array.from({length:Math.min(pages,7)},(_,index)=>{const pageNumber=index+1;return `<span class="pg ${pageNumber===pagination.page?'on':''}" data-do="dc:page:${pageNumber}">${pageNumber}</span>`}).join('');
  return `<div class="pager" data-pager="domainConfig"><span>共 ${total} 条数据</span><span class="sp"></span><select class="sel" data-dc-page-size aria-label="每页条数">${[10,20,50].map(size=>`<option value="${size}" ${size===pagination.size?'selected':''}>${size}</option>`).join('')}</select><button type="button" class="btn" data-do="dc:page:${pagination.page-1}">‹</button>${numbers}<button type="button" class="btn" data-do="dc:page:${pagination.page+1}">›</button><span>跳至</span><input class="ipt" data-dc-jump value="${pagination.page}" type="number" min="1" max="${pages}" style="width:62px"><button type="button" class="btn" data-do="dc:jump">确定</button><span>/ ${pages} 页</span></div>`;
 }
 function page(){
  const pages=Math.max(1,Math.ceil(records.length/pagination.size));
  pagination.page=Math.min(Math.max(1,pagination.page),pages);
  const start=(pagination.page-1)*pagination.size;
  const rows=records.slice(start,start+pagination.size).map(item=>`<tr data-domain-id="${item.id}"><td><span class="dc-domain-text">${escapeHtml(item.domain)}</span></td><td class="dc-name-cell">${escapeHtml(item.name)}</td><td class="dc-customer-cell">${customerCell(item.customerIds)}</td><td class="dc-cap-cell">${capabilityTags(item.capabilities)}</td><td>${escapeHtml(item.updatedAt)}</td><td>${escapeHtml(item.updatedBy)}</td><td class="op"><a class="lk" data-do="dc:edit:${item.id}">编辑</a><a class="lk red" data-do="dc:delete:${item.id}">删除</a></td></tr>`).join('');
  return `<style>${styles}</style><div class="dc-page"><section class="dc-default"><div class="dc-default-title">默认登录页配置（未匹配域名时生效）</div><div class="dc-default-desc">系统名称：${escapeHtml(DEFAULT_CONFIG.name)}<br>宣传能力：${DEFAULT_CONFIG.capabilities.join('、')}</div></section><div class="toolbar"><button class="btn pri" data-do="dc:add">新增域名配置</button><span class="dc-count">共 ${records.length} 条配置</span></div><div class="tw"><table><thead><tr><th>域名</th><th>系统名称</th><th>关联客户</th><th>产品能力宣传区</th><th>最后更新时间</th><th>更新人</th><th class="op">操作</th></tr></thead><tbody>${rows||'<tr><td colspan="7" class="empty">暂无域名配置，访问登录页时将使用默认配置</td></tr>'}</tbody></table></div>${pagerHtml(records.length)}</div>`;
 }
 function editor(id=null){
  const record=id?findRecord(id):null;
  if(id&&!record)return toast('该配置已删除，请刷新列表后重试');
  editingId=record?.id||null;
  const selected=record?orderedCapabilities(record.capabilities):[...DEFAULT_CONFIG.capabilities];
  const customers=customerOptions();
  const selectedCustomers=(record?.customerIds||[]).filter(id=>customers.some(item=>item.id===String(id)));
  const options=CAPABILITIES.map(name=>`<label class="dc-option"><input type="checkbox" data-dc-capability value="${name}" ${selected.includes(name)?'checked':''}><span>${name}</span></label>`).join('');
  const customerOptionsHtml=customers.map(item=>`<label class="dc-option dc-customer-option" data-search="${escapeHtml(normalizeCustomerName(item.name))}"><input type="checkbox" data-dc-customer value="${item.id}" ${selectedCustomers.includes(item.id)?'checked':''}><span>${escapeHtml(item.name)}</span><span class="dc-option-code">${escapeHtml(item.code)}</span></label>`).join('')||'<div class="empty">暂无可关联客户</div>';
  const customerSummary=selectedCustomers.length?'已选 '+selectedCustomers.length+' 个客户：'+compactNames(customerNames(selectedCustomers)):'请选择关联客户（可多选）';
  const body=`<div class="frm dc-editor"><div class="fr"><label class="req">域名</label><div class="ctl"><input id="dcDomain" class="ipt" data-field="dcDomain" maxlength="253" value="${escapeHtml(record?.domain||'')}" placeholder="例如：school.zhixiaohui.cn" autocomplete="off"></div></div><div class="fr"><label class="req">系统名称</label><div class="ctl"><input id="dcSystemName" class="ipt" data-field="dcSystemName" maxlength="50" value="${escapeHtml(record?.name||DEFAULT_CONFIG.name)}" placeholder="请输入登录页系统名称"></div></div><div class="fr"><label>关联客户</label><div class="ctl"><div class="dc-multi"><button type="button" class="dc-multi-trigger" data-do="dc:toggleCustomers" aria-expanded="false" aria-controls="dcCustomerPanel"><span id="dcCustomerSummary" class="dc-multi-summary">${escapeHtml(customerSummary)}</span><span class="dc-multi-arrow">▾</span></button><div id="dcCustomerPanel" class="dc-multi-panel" hidden><input id="dcCustomerSearch" class="ipt dc-customer-search" placeholder="搜索客户名称" autocomplete="off"><div class="dc-customer-options">${customerOptionsHtml}</div></div></div></div></div><div class="fr"><label class="req">产品能力宣传区</label><div class="ctl"><div class="dc-multi"><button type="button" class="dc-multi-trigger" data-do="dc:toggleCaps" aria-expanded="false" aria-controls="dcCapPanel"><span id="dcCapSummary" class="dc-multi-summary">已选 ${selected.length} 项：${selected.join('、')}</span><span class="dc-multi-arrow">▾</span></button><div id="dcCapPanel" class="dc-multi-panel" hidden>${options}</div></div></div></div></div>`;
  modal(record?'编辑域名配置':'新增域名配置',body,[['取消','close'],['保存','dc:save',true]],2);
 }
 function updateCapabilitySummary(){
  const selected=CAPABILITIES.filter(name=>layer?.querySelector(`[data-dc-capability][value="${name}"]`)?.checked);
  const summary=layer?.querySelector('#dcCapSummary');if(summary)summary.textContent=selected.length?`已选 ${selected.length} 项：${selected.join('、')}`:'已选 0 项';
  return selected;
 }
 function updateCustomerSummary(){
  const selected=layer?[...layer.querySelectorAll('[data-dc-customer]:checked')].map(input=>input.value):[];
  const names=customerNames(selected),summary=layer?.querySelector('#dcCustomerSummary');
  if(summary){summary.textContent=selected.length?'已选 '+selected.length+' 个客户：'+compactNames(names):'请选择关联客户（可多选）';summary.title=names.join('、')}
  return selected;
 }
 function clearFieldError(anchor){anchor?.closest('.ctl')?.querySelector('.dc-field-error')?.remove()}
 function clearFieldErrors(){
  layer?.querySelectorAll('.dc-field-error').forEach(item=>item.remove());
  const message=layer?.querySelector('.form-error');if(message)message.textContent='';
 }
 function fieldError(selector,message){
  const anchor=layer?.querySelector(selector),control=anchor?.closest('.ctl');if(!control)return error(message);
  clearFieldError(anchor);
  const tip=document.createElement('div');tip.className='dc-field-error';tip.setAttribute('role','alert');tip.textContent=message;control.append(tip);
  if(anchor.matches('input'))anchor.focus();tip.scrollIntoView({block:'nearest'});return false;
 }
 function save(){
  if(!window.ZxhFeatureAccess.canPage('domainConfig'))return error('暂无域名配置权限，请联系管理员');
  clearFieldErrors();
  const domain=normalizeDomain(layer?.querySelector('#dcDomain')?.value);
  const name=String(layer?.querySelector('#dcSystemName')?.value||'').trim();
  const selected=updateCapabilitySummary();
  const selectedCustomers=updateCustomerSummary();
  if(!domain)return fieldError('#dcDomain','请输入域名后再保存');
  if(!validDomain(domain))return fieldError('#dcDomain','域名格式不正确，请填写不含协议、路径和端口的有效域名，例如 school.zhixiaohui.cn');
  if(records.some(item=>item.domain===domain&&item.id!==editingId))return fieldError('#dcDomain','该域名已存在，请更换域名或编辑已有配置');
  if(!name)return fieldError('#dcSystemName','请输入登录页系统名称');
  if(name.length>50)return fieldError('#dcSystemName','系统名称最多 50 个字符，请精简后保存');
  if(!selected.length)return fieldError('#dcCapPanel','产品能力宣传区至少选择一项，请勾选后再保存');
  if(editingId){
   const record=findRecord(editingId);if(!record)return error('该配置已删除，请关闭弹窗后重试');
   Object.assign(record,{domain,name,capabilities:selected,customerIds:selectedCustomers,updatedAt:stamp(),updatedBy:'admin'});
  }else{
   records.unshift({id:String(sequence++),domain,name,capabilities:selected,customerIds:selectedCustomers,updatedAt:stamp(),updatedBy:'admin'});
   pagination.page=1;
  }
  closeLayer();render();toast('已保存（本地演示），已关联 '+selectedCustomers.length+' 个客户');
 }
 function removeConfirm(id){
  const record=findRecord(id);if(!record)return toast('该配置已删除，无需重复操作');
  deletingId=record.id;
  modal('删除域名配置',`<p>确认删除域名 <strong>${escapeHtml(record.domain)}</strong> 的配置吗？</p><div class="dc-delete-note">删除仅解除该域名的专属展示配置及客户关联关系。删除后，该域名登录页回退为默认系统名称及全部三项产品能力；不会删除客户本身，也不会删除学校、账号、订单等任何业务数据。</div>`,[['取消','close'],['确认删除','dc:deleteConfirm',true]],1);
 }
 function remove(){
  const record=findRecord(deletingId);if(!record){closeLayer();return toast('该配置已删除，无需重复操作')}
  const index=records.findIndex(item=>item.id===record.id);records.splice(index,1);deletingId=null;closeLayer();render();toast('已删除（本地演示），'+record.domain+' 将使用默认登录页配置');
 }
 CUSTOM.domainConfig=page;
 window.addEventListener('click',event=>{
  const el=event.target.closest('[data-do^="dc:"]');if(!el)return;
  event.preventDefault();event.stopImmediatePropagation();
  const [,action,id]=el.dataset.do.split(':');
  if(action==='add')return editor();
  if(action==='edit')return editor(id);
  if(action==='save')return save();
  if(action==='delete')return removeConfirm(id);
  if(action==='deleteConfirm')return remove();
  if(action==='page'){
   const target=Number(id),pages=Math.max(1,Math.ceil(records.length/pagination.size));
   if(!Number.isInteger(target)||target<1||target>pages)return;
   pagination.page=target;return render();
  }
  if(action==='jump'){
   const target=Number(document.querySelector('[data-pager="domainConfig"] [data-dc-jump]')?.value),pages=Math.max(1,Math.ceil(records.length/pagination.size));
   if(!Number.isInteger(target)||target<1||target>pages)return error('请输入有效页码');
   pagination.page=target;return render();
  }
  if(action==='toggleCaps'){
   const panel=layer?.querySelector('#dcCapPanel');if(!panel)return;
   const customerPanel=layer.querySelector('#dcCustomerPanel');if(customerPanel)customerPanel.hidden=true;
   panel.hidden=!panel.hidden;el.setAttribute('aria-expanded',String(!panel.hidden));return;
  }
  if(action==='toggleCustomers'){
   const panel=layer?.querySelector('#dcCustomerPanel');if(!panel)return;
   const capPanel=layer.querySelector('#dcCapPanel');if(capPanel)capPanel.hidden=true;
   panel.hidden=!panel.hidden;el.setAttribute('aria-expanded',String(!panel.hidden));return;
  }
 },true);
 window.addEventListener('change',event=>{
  const pageSize=event.target.closest?.('[data-dc-page-size]');
  if(pageSize){pagination.size=Number(pageSize.value);pagination.page=1;render();return}
  if(!layer)return;
  const capability=event.target.closest?.('[data-dc-capability]');
  if(capability){
   updateCapabilitySummary();clearFieldError(capability);return;
  }
  if(event.target.closest?.('[data-dc-customer]'))updateCustomerSummary();
 },true);
 window.addEventListener('input',event=>{
  if(!layer)return;
  if(event.target.matches('#dcDomain,#dcSystemName')){clearFieldError(event.target);return}
  if(event.target.id!=='dcCustomerSearch')return;
  const query=normalizeCustomerName(event.target.value);layer.querySelectorAll('.dc-customer-option').forEach(option=>option.hidden=!option.dataset.search.includes(query));
 },true);
 window.ZxhDomainConfig={resolve,normalizeDomain,validDomain,customerOptions,openEditor:editor,get records(){return records.map(copyConfig)},get defaultConfig(){return copyConfig(DEFAULT_CONFIG)}};
})();
