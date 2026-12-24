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
// 代理商后台角色权限树（同步二期：学校账号德育点评卡套餐、德育点评卡菜单、财务管理钱包管理；系统设置仅保留个人中心、账号管理、角色管理、操作日志）。
const agentSystemPermTree=()=>{
 const base=opsPermTree().map(group=>{
  if(group.t==='系统设置')return {...group,c:group.c.filter(page=>['个人中心','账号管理','角色管理','操作日志'].includes(page.t))};
  if(group.t==='客户管理')return {...group,c:group.c.map(item=>item.t==='开户管理'?{...item,c:(item.c||[]).map(p=>p.t==='学校账号'?{...p,c:[{t:'德育点评卡套餐'},...(p.c||[])]}:p)}:item)};
  if(group.t==='智能校徽')return {...group,c:[{t:'产品与价格',c:[{t:'查看'},{t:'编辑'}]},...(group.c||[])]};
  if(group.t==='财务结算')return {t:'财务管理',c:[{t:'钱包管理',c:[{t:'钱包充值'},{t:'查看消费订单'},{t:'撤回充值申请'},{t:'导出'}]},{t:'结算明细',c:[{t:'详情'},{t:'导出'}]},{t:'提现申请',c:[{t:'申请提现'},{t:'撤回'},{t:'导出'}]},{t:'收款账户',c:[{t:'新增账户'},{t:'删除'}]}]};
  return group;
 });
 const badgeIdx=base.findIndex(g=>g.t==='智能校徽');
 const moralGroup={t:'德育点评卡',c:[
  {t:'产品与价格',c:[{t:'查看'}]},
  {t:'办理统计',c:[{t:'查看'},{t:'去下单'},{t:'提交生产'},{t:'明细导出'},{t:'发货'},{t:'确认收货'}]},
  {t:'办理明细',c:[{t:'查看'},{t:'取消办理'},{t:'申请退款'},{t:'导出'}]},
  {t:'退款单',c:[{t:'详情'},{t:'导出'}]},
  {t:'退款申请',c:[{t:'详情'},{t:'撤回'},{t:'导出'}]}
 ]};
 if(badgeIdx>=0)base.splice(badgeIdx+1,0,moralGroup);else base.push(moralGroup);
 return base;
};
P.operationSetPermission={t:'权限管理',type:'perm',parent:'operationRoleMgmt',tree:agentSystemPermTree,role:'测试权限',edit:1};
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
