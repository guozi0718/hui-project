/* =========================================================
   【客户管理组】页面配置  pages/customer/pages.js
   本组负责人只维护本文件：页面注册（P.*）与自定义渲染器（CUSTOM.*）。
   左侧导航结构改动请改 components/nav/nav.js；框架改动请改 core/。
   注意：本文件会被所有入口页加载（共享演示数据层需要完整注册表），
   但只有 客户管理 入口会渲染本组页面。
   ========================================================= */

/* ---- 客户管理 ---- */
P.customerManagement={t:'客户管理',filters:[I('客户名称'),S('客户类型'),RG('客户区域')],toolbar:[['添加','dlg:customerAdd']],
 cols:['客户编号','客户名称','客户类型','客户区域','客户负责人','联系方式'],
 rows:i=>[code('KH',i),r(['示例县教育局','示例市教育局','阳光教育科技代理','阳光实验小学'],i),r(['教育局','教育局','代理商','学校'],i),r(REG,i),r(NM,i),ph(i)],
 ops:[['编辑','dlg:customerEdit'],['删除','confirm:确认删除该客户吗？删除后不可恢复。','red']],total:14};
P.contractManagement={t:'合同管理',filters:[I('合同名称'),S('合同类型'),I('客户名称'),RG('生效区域')],toolbar:[['添加','page:contractAdd']],
 cols:['合同编号','合同名称','合同金额（万）','合同类型','客户名称','生效区域','权限范围','有效期','跟进人','手机号'],
 rows:i=>[code('HT',i),r(['智能校徽服务合同','智慧校园平台合同','校徽采购框架协议'],i),(12+i*3.5).toFixed(2),r(OPTS['合同类型'],i),r(OPTS['所属客户'],i),r(REG,i),'智能考勤、控辍保学与德育管理平台','2026-09-01 至 2027-08-31',r(NM,i+3),ph(i+5)],
 ops:[['权限管理','page:contractAuth'],['编辑','page:contractEdit'],['删除','confirm:确认删除该合同吗？','red']],total:16};
const CONTRACT_FORM=[S('所属客户',{req:1}),I('合同名称',{req:1}),S('合同类型',{req:1}),CK('权限范围',['智能考勤、控辍保学与德育管理平台'],{req:1}),RG('生效区域',{req:1}),DR('有效期',{req:1}),I('合同金额(万元)',{req:1}),S('合同到期提醒时间'),I('销售跟进人'),I('合同到期提醒手机号',{extra:lk('+增加预警接收人','toast:原型：此处会新增一行"预警接收人手机号"')})];
P.contractAdd={t:'添加合同',type:'form',parent:'contractManagement',btns:[['取消','back'],['保存','submit','pri']],groups:[{f:CONTRACT_FORM}]};
P.contractEdit={...P.contractAdd,t:'编辑合同'};
P.contractAuth={t:'权限管理',back:1,parent:'contractManagement',cols:['管理端区分','角色描述','最近修改人','最近修改时间'],
 rows:i=>[r(['学校管理端','区县教育局端','地市教育局端','省教育厅端','小程序'],i),'--','',dt(i+6)],
 ops:[['设置权限','page:contractAuthEdit'],['查看权限','page:contractAuthView'],['编辑','dlg:contractRoleEdit']],total:5,noPager:1};
const CONTRACT_PERM=['学校管理','考勤管理','控辍保学管理','德育评价','班级评价','设备管理','基础设置'].map(t=>({t,inf:1,c:['查看','新增','编辑','删除'].map(x=>({t:x}))}));
P.contractAuthEdit={t:'权限管理',type:'perm',parent:'contractManagement',tree:()=>CONTRACT_PERM,role:'学校管理端',edit:1,note:'一级模块与原系统一致；二级按钮权限原系统未展开，此处为示意'};
P.contractAuthView={...P.contractAuthEdit,edit:0};

P.regulatoryManagement={t:'监管账号',filters:[DR('添加时间'),RG('管辖区域'),I('监管名称'),S('监管类型'),S('所属客户')],toolbar:[['添加','page:regulatoryUserUpdate']],
 cols:['添加时间','监管编号','监管名称','监管用户名','管辖区域','所属客户'],
 rows:i=>[dt(i),code('JG',i),lk(r(['示例县教育局','示例市监管','示例区监管','示例省监管'],i),'page:regulatoryUserUpdate'),'jg_demo'+pad(i+1),r(REG,i),r(OPTS['所属客户'],i)],
 ops:[['重置密码','page:regulatoryReset'],['编辑','page:regulatoryUserUpdate'],['删除','confirm:确认删除该监管账号吗？','red']],total:12};
P.regulatoryUserUpdate={t:'添加监管账号',type:'form',parent:'regulatoryManagement',btns:[['重置','toast:原型：表单已重置（本地）'],['保存','submit','pri']],cls:'narrow',
 groups:[{f:[I('监管名称：',{req:1}),S('所属客户：',{req:1}),S('关联合同：',{req:1}),S('监管类型：',{req:1}),RG('管辖区域：',{req:1}),I('监管用户名：',{req:1}),I('联系人姓名：'),I('手机号：')]}]};
P.regulatoryReset={t:'重置密码',type:'form',parent:'regulatoryManagement',btns:[['重置','toast:原型：表单已重置（本地）'],['保存','submit','pri']],cls:'narrow',
 groups:[{f:[TX('监管名称：','示例县教育局'),TX('监管用户名：','jg_demo01'),PW('新密码：',{req:1}),PW('重复密码：',{req:1})]}]};

P.schoolManagement={t:'学校账号',filters:[DR('添加时间'),RG('归属区域'),I('学校名称'),S('所属客户')],toolbar:[['添加','page:schoolUserUpdate']],
 cols:['添加时间','学校编号','学校名称','学校用户名','所在地','归属教育局层级','家长注册二维码','教师注册二维码','校徽办理二维码'],
 rows:i=>[dt(i),code('XX',i),r(SCH,i),'school'+pad(i+1),r(REG,i),r(OPTS['归属教育局层级'],i+2),lk('查看','dlg:qr'),lk('查看','dlg:qr'),lk('查看','dlg:qr')],
 ops:[['重置密码','page:schoolUserReset'],['编辑','page:schoolUserUpdate'],['删除','confirm:确认删除该学校账号吗？','red'],['校徽活动配置','page:schoolConfig'],['考勤设置','page:schoolAttendanceConfig']],total:28};
P.schoolUserUpdate={t:'添加学校账号',type:'form',parent:'schoolManagement',btns:[['重置','toast:原型：表单已重置（本地）'],['保存','submit','pri']],
 groups:[{t:'基础信息',f:[I('学校名称：',{req:1}),S('学段：',{req:1}),I('统一社会信用代码：'),S('所属客户：',{req:1}),S('关联合同：',{req:1}),S('归属教育局层级：',{req:1}),RG('所在地：',{req:1}),I('详细地址：'),I('学校用户名：',{req:1}),I('联系人姓名：'),I('手机号：'),UP('学校LOGO：',{txt:'上传图片'})]},
  {t:'审核配置',f:[RD('是否开启学生注册审核：',['是','否']),RD('是否开启教师注册审核：',['是','否']),RD('是否开启校徽办理确认：',['是','否'])]}]};
P.schoolUserReset={t:'重置密码',type:'form',parent:'schoolManagement',btns:[['重置','toast:原型：表单已重置（本地）'],['保存','submit','pri']],cls:'narrow',
 groups:[{f:[TX('学校名称：','阳光实验小学'),TX('用户名：','school01'),PW('新密码：',{req:1}),PW('重复密码：',{req:1})]}]};
P.schoolConfig={t:'校徽活动配置',type:'schoolConfig',parent:'schoolManagement'};
P.schoolAttendanceConfig={t:'考勤设置',type:'form',parent:'schoolManagement',btnsBottom:[['重置','toast:原型：表单已重置（本地）'],['保存','submit','pri']],
 groups:[{t:'考勤抓拍设置',f:[SW('是否开启学生进出校门考勤抓拍',{on:1}),CK('抓拍内容：',['图片','视频']),CK('推送对象：',['家长','学校'])]}]};
P.simulatLogin={t:'模拟登录',type:'simulatLogin'};

CUSTOM.simulatLogin=()=>`<div class="filters" style="max-width:640px"><div class="fgrid" style="grid-template-columns:1fr">${fi(I('监管或学校',{ph:'请输入用户名'}))}</div><div class="factions"><button class="btn pri" data-act="toast:原型：模拟登录未执行（实际会以该账号身份打开对应管理端）">登录</button></div></div>`;

CUSTOM.schoolConfig=(k,c)=>backbar(c,`<button class="btn" data-act="back">取消</button><button class="btn pri" data-act="submit">保存</button>`)+`<div class="frm" style="max-width:980px">
  <div class="grp-t">基础设置</div>
  <div class="fr"><label>功能开关：</label><div class="ctl"><span class="sw on" data-act="sw"></span><span>开启活动报名</span><div class="tip">设置小程序【banner】是否显示活动入口</div></div></div>
  ${fr(RD('首张校徽：',['免费','收费']))}
  <div class="fr"><label>起订数量：</label><div class="ctl"><span style="color:var(--t2)">家长购买校徽的默认展示量</span><select class="sel" style="max-width:90px"><option>1</option><option>2</option></select><span style="color:var(--t2)">单次最多购买</span><select class="sel" style="max-width:90px"><option>5</option><option>10</option></select><span style="color:var(--t2)">首次至少购买</span><select class="sel" style="max-width:90px"><option>1</option><option>2</option></select></div></div>
  <div class="fr"><label>办理时间：</label><div class="ctl"><span style="color:var(--t2)">家长办理校徽的起始时间为每月</span><select class="sel" style="max-width:90px"><option>1日</option></select><span>至</span><select class="sel" style="max-width:90px"><option>31日</option></select></div></div>
  <div class="grp-t">校徽办理信息</div>
  ${fr(CK('校徽制作内容：',['学校名称/logo','学生姓名','校徽编号','学生证件照','德育二维码']))}
  <div class="fr"><label>收集办理信息：</label><div class="ctl" style="display:block">
   <div class="sec" style="margin-bottom:8px;padding:10px 14px"><label class="chk"><input type="checkbox" checked>学生姓名</label><label class="chk"><input type="checkbox" checked>就读班级</label></div>
   <div class="sec" style="margin-bottom:8px;padding:10px 14px"><label class="chk"><input type="checkbox" checked>校徽编号</label><div style="font-size:12px;color:var(--t2);margin-top:6px">编号规则：<select class="sel" style="height:26px"><option>学校代码+入学年份+流水号</option></select>　编号效果：<b>XH2026000001</b>　适用年级：全部年级</div></div>
   <div class="sec" style="margin-bottom:0;padding:10px 14px"><label class="chk"><input type="checkbox">学生证件照</label><div style="font-size:12px;color:var(--t2);margin-top:6px">照片规格：作为校徽头像，需上传1寸、白底标准证件照　适用学生：全部学生</div></div>
  </div></div>
  <div class="grp-t">校徽套餐</div>
  <div class="toolbar"><button class="btn pri sm" data-act="dlg:packageAdd">新增套餐</button></div>
  ${tableHTML(['套餐名称','校徽样式（根据校徽制作内容展示）','校徽款式','销售单价','适用年级'],i=>['标准套餐','<span class="thumb"></span>','别针款-方形','¥30.00','全部年级'],1,[['编辑','dlg:packageAdd'],['删除','confirm:确认删除该套餐吗？','red']])}
  <div class="grp-t" style="margin-top:24px">产品信息</div>
  ${fr(I('标题名称',{ph:'智能校徽申请与补办入口'}))}${fr(I('分享标题',{ph:'智能校徽登记办理与补办'}))}${fr(UP('分享封面'))}
  <div class="fr"><label>产品详情</label><div class="ctl"><div class="rte"><div class="bar"><span>正文 ▾</span><span>默认字号 ▾</span><b>B</b><i>I</i><u>U</u><span>左对齐</span><span>居中对齐</span><span>右对齐</span><span>两端对齐</span><span>增加缩进</span><span>减少缩进</span><span>默认行高 ▾</span><span>图片</span></div><div class="ed" contenteditable="true">请输入内容..</div></div></div></div>
  ${fr(UP('产品视频',{txt:'+ 上传视频'}))}
 </div>`;
