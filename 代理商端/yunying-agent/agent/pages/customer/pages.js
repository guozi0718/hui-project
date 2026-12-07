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

/* =========================================================
   代理商管理（PRD v1.0 落地，2026-11-10）
   范围：代理商档案 / 两级代理 / 审批流 / 合同关联 / 区域+非区域授权 /
        开户 / 名下教育局与学校 / 结算信息登记 / 状态流转 / 操作日志
   显示：仅代理商模式（nav.js 菜单项 modes:['agent']）；直营目录不注册本组页面。
   ========================================================= */
/* PRD-C1：合同类型枚举新增「代理商合同」（本文件为代理商模式副本，不影响直营） */
OPTS['合同类型']=[...OPTS['合同类型'],'代理商合同'];

const AG=['阳光教育科技代理','华东教育装备代理','星辰智慧教育科技','启元校园服务代理','云帆教育信息化','博睿校园科技'];
const AG_LVL=['一级代理','二级代理'];
const AG_ST=[['待审核','o'],['已驳回','p'],['待签约','b'],['合作中','g'],['已暂停','gr'],['已终止','gr']];
const AG_LINE=['智能考勤','控辍保学','德育评价'];

/* ---- 弹窗：驳回 / 暂停 / 终止 / 资质预览 / 开户成功 ---- */
D.agentReject={t:'驳回审批',f:[TX('代理商','星辰智慧教育科技'),TA('驳回原因：',200,{req:1})],foot:[['取消','close'],['确认驳回','submit','red']]};
D.agentPause={t:'暂停代理商',html:()=>`<div class="info">提交后进入审批；审批通过期间该代理商登录账号将被冻结。</div><div class="frm narrow">${fr(TX('代理商','阳光教育科技代理'))}${fr(TA('暂停原因：',200,{req:1}))}</div>`,foot:[['取消','close'],['提交审批','submit','pri']]};
D.agentTerminate={t:'终止代理商',w:2,html:()=>`<div class="warnbar">终止后系统将自动停用其登录账号并回收全部授权，未结算分润标记「终止待清算」。</div><div class="frm narrow">${fr(TX('代理商','阳光教育科技代理'))}${fr(TA('终止原因：',200,{req:1}))}${fr(RD('名下教育局/学校处理：',['移交平台直营','转移至其他代理商'],{req:1}))}${fr(RD('名下二级代理处理：',['升级为平台直属一级','转挂其他一级代理'],{req:1}))}</div>`,foot:[['取消','close'],['提交审批','submit','red']]};
D.agentQualView={t:'资质预览',html:()=>`<div style="text-align:center"><div class="thumb" style="width:340px;height:220px;margin:4px auto 10px"></div><p style="color:var(--t2);font-size:12px">营业执照-阳光教育科技代理.jpg</p></div>`,foot:[['下载','toast:原型：下载未执行'],['关闭','close','pri']]};
D.agentOpenOk={t:'开户成功',html:()=>`<dl class="kv"><dt>代理商</dt><dd>阳光教育科技代理</dd><dt>登录账号</dt><dd>dl_yangguang01　${lk('复制','toast:已复制（原型）')}</dd><dt>初始密码</dt><dd>Yg26-xd84　${lk('复制','toast:已复制（原型）')}</dd></dl><div class="info">请立即妥善保存：初始密码仅本次明文展示，关闭后不再显示。</div>`,foot:[['完成','close','pri']]};

/* ---- 列表页：行操作按「状态 × 角色」动态显隐（原型以行状态演示） ---- */
P.agentManagement={t:'代理商管理',rightExport:1,
 filters:[I('代理商名称/编号'),S('代理级别',{opts:AG_LVL}),S('状态',{opts:AG_ST.map(x=>x[0])}),S('授权类型',{opts:['区域授权','非区域授权']}),RG('所属区域'),I('上级代理')],
 toolbar:[['新增代理商','page:agentAdd']],
 cols:['代理商编号','代理商名称','代理级别','上级代理','授权类型','状态','名下学校数','联系人','手机号','创建时间'],
 rows:i=>{const lv=i%3===2?1:0;const st=AG_ST[i%6];return [code('DL',i),lk(r(AG,i),'page:agentDetail'),AG_LVL[lv],lv?r(AG,i+1):'—',r(['区域授权','非区域授权'],i),tag(st[0],st[1]),lk(String(3+i),'page:agentDetail'),r(NM,i),ph(i),dt(i)]},
 ops:i=>{const st=i%6;
  if(st===0)return [['审批','page:agentApproval'],['编辑','none'],['详情','page:agentDetail']];
  if(st===1)return [['编辑','page:agentEdit'],['详情','page:agentDetail']];
  if(st===2)return [['新建合同','page:contractAdd'],['详情','page:agentDetail']];
  if(st===3)return [['详情','page:agentDetail'],['授权配置','page:agentAuthConfig'],['开户','page:agentAccountOpen'],['暂停','dlg:agentPause'],['终止','dlg:agentTerminate','red']];
  if(st===4)return [['恢复','confirm:确认恢复该代理商的合作状态吗？恢复后账号解冻。'],['终止','dlg:agentTerminate','red'],['详情','page:agentDetail']];
  return [['详情','page:agentDetail']]},total:16};

/* ---- 新增 / 编辑（冻结字段：代理级别、上级代理、信用代码——合作中/已暂停置灰，前端置灰+提交校验防绕改） ---- */
const AGENT_SETTLE_GRP={t:'结算信息（选填，进入合作前须补齐）',f:[I('分润比例（%）：',{tip:'0–100，两位小数'}),S('结算周期：',{opts:['月结','季结','半年结']}),S('账户类型：',{opts:['对公账户','对私账户']}),I('开户行：'),I('银行账号：',{tip:'数字 8–32 位，加密存储'})]};
P.agentAdd={t:'新增代理商',type:'form',parent:'agentManagement',btns:[['取消','back'],['提交审批','submit','pri']],groups:[
 {t:'基础信息',f:[I('代理商名称：',{req:1,tip:'2–50字，全局唯一'}),RD('代理级别：',AG_LVL,{req:1}),S('上级代理：',{opts:AG,tip:'代理级别为「二级代理」时必选；仅列出合作中的一级代理'}),I('统一社会信用代码：',{req:1,tip:'18位，全局唯一'}),I('法人姓名：',{req:1}),I('联系人姓名：',{req:1}),I('联系人手机号：',{req:1,tip:'11位手机号'}),I('联系邮箱：'),I('详细地址：')]},
 {t:'资质材料',f:[UP('营业执照：',{req:1,txt:'+ 上传',tip:'图片/PDF，单个≤10MB'}),UP('法人身份证（正/反面）：',{req:1,txt:'+ 上传正反面'}),UP('代理授权书：',{req:1,txt:'+ 上传',tip:'二级代理须上传上级授权书'}),UP('其他补充材料：',{txt:'+ 上传',tip:'最多5个文件'})]},
 AGENT_SETTLE_GRP]};
P.agentEdit={t:'编辑代理商',type:'form',parent:'agentManagement',btns:[['取消','back'],['重新提交审批','submit','pri']],groups:[
 {t:'基础信息',f:[I('代理商名称：',{req:1,v:'星辰智慧教育科技'}),TX('代理级别：','二级代理',{tip:'「合作中/已暂停」状态下冻结，不可修改'}),TX('上级代理：','阳光教育科技代理',{tip:'冻结字段'}),TX('统一社会信用代码：','91330100MA27XD2K8B',{tip:'冻结字段'}),I('法人姓名：',{req:1,v:'刘思远'}),I('联系人姓名：',{req:1,v:'陈雨桐'}),I('联系人手机号：',{req:1,v:'139****2210'}),I('联系邮箱：',{v:'contact@staredu.example'}),I('详细地址：',{v:'杭州市西湖区文三路 100 号'})]},
 {t:'资质材料',f:[UP('营业执照：',{req:1,txt:'重新上传',tip:'已上传 1 个文件；重新上传保留历史版本'}),UP('法人身份证（正/反面）：',{req:1,txt:'重新上传'}),UP('代理授权书：',{req:1,txt:'重新上传',tip:'二级代理须上传上级授权书'}),UP('其他补充材料：',{txt:'+ 上传'})]},
 AGENT_SETTLE_GRP]};

/* ---- 详情页（8 页签聚合） ---- */
P.agentDetail={t:'代理商详情',type:'agentDetail',parent:'agentManagement'};
CUSTOM.agentDetail=(k,c)=>{
 const ti=state.tabIdx[k]||0;
 const tabs=['基础信息','资质材料','关联合同','授权信息','名下客户','登录账号','结算信息','操作日志'];
 const kv=o=>`<dl class="kv">${o.map(x=>`<dt>${x[0]}</dt><dd>${x[1]}</dd>`).join('')}</dl>`;
 let h=backbar(c,`<button class="btn" data-act="page:agentEdit">编辑</button><button class="btn pri" data-act="page:agentAuthConfig">授权配置</button>`);
 h+=`<div class="sec"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><b style="font-size:15px">阳光教育科技代理</b>${tag('一级代理','b')}${tag('合作中','g')}${tag('区域授权','c')}<span style="margin-left:auto;color:var(--t3);font-size:12px">代理商编号 ${code('DL',0)} ｜ 创建时间 ${dd(20)}</span></div></div>`;
 h+=`<div class="rtabs">${tabs.map((t,i)=>`<span class="${i==ti?'on':''}" data-act="tab:${i}">${t}</span>`).join('')}</div>`;
 const bodies=[
  ()=>`<div class="sec"><h4>基础信息</h4>${kv([['代理商名称','阳光教育科技代理'],['代理级别','一级代理'],['上级代理','—'],['统一社会信用代码','91330100MA27XD2K8B'],['法人姓名','刘思远'],['联系人姓名','陈雨桐'],['联系人手机号','139****2210　'+lk('查看明文','confirm:查看明文将记录操作日志，确认查看吗？')],['联系邮箱','contact@ygedu.example'],['详细地址','杭州市西湖区文三路 100 号'],['创建时间',dt(20)]])}</div>`,
  ()=>`<div class="sec"><h4>营业执照 <span style="float:right"><button class="btn sm" data-act="toast:原型：重新上传并保留历史版本">重新上传</button></span></h4><a data-act="dlg:agentQualView"><span class="thumb"></span></a><div style="font-size:12px;color:var(--t3);margin-top:6px">营业执照-阳光教育科技代理.jpg ｜ 有效期至 2030-06-30</div></div>
   <div class="sec"><h4>法人身份证（正/反面）</h4><a data-act="dlg:agentQualView"><span class="thumb"></span></a>　<a data-act="dlg:agentQualView"><span class="thumb"></span></a></div>
   <div class="sec"><h4>代理授权书</h4><a data-act="dlg:agentQualView"><span class="thumb"></span></a><div style="font-size:12px;color:var(--t3);margin-top:6px">一级代理无需上级授权书</div></div>
   <div class="info">资质到期前 30 天站内提醒；逾期未更新的代理商自动转入「已暂停」。</div>`,
  ()=>`<div class="toolbar"><span style="color:var(--t2)">共 2 份合同 ｜ 合同生效后代理商自动进入「合作中」</span><div class="r"><button class="btn pri" data-act="page:contractAdd">新建合同</button></div></div>
   ${tableHTML(['合同编号','合同名称','合同类型','合同金额（万）','生效区域','有效期','状态'],i=>[lk(code('HT',i),'page:contractManagement'),r(['智能校徽服务合同','智慧校园平台合同'],i),'代理商合同',(20+i*8).toFixed(2),r(REG,i),'2026-09-01 至 2027-08-31',tag(i?'已到期':'生效中',i?'gr':'g')],2)}`,
  ()=>`<div class="sec"><h4>区域授权 <span style="float:right"><button class="btn sm pri" data-act="page:agentAuthConfig">配置授权</button></span></h4>${['杭州市 西湖区','杭州市 拱墅区','杭州市 滨江区'].map(t=>tag(t,'b')).join(' ')}<div style="font-size:12px;color:var(--t3);margin-top:8px">授权区域 ⊆ 合同生效区域「浙江省 杭州市（全域）」，越区提交将被拦截</div></div>
   <div class="sec"><h4>非区域授权（按业务线）</h4>${AG_LINE.slice(0,2).map(t=>tag(t,'c')).join(' ')}<div style="font-size:12px;color:var(--t3);margin-top:8px">授权范围取自合同权限范围，不受区域限制</div></div>`,
  ()=>`<div class="sec"><h4>名下教育局（1）</h4>${tableHTML(['教育局名称','编号','区域','账号状态'],i=>['示例县教育局',code('JG',i),'浙江省 杭州市 西湖区',tag('正常','g')],1)}</div>
   <div class="sec"><h4>名下学校（3）</h4>${tableHTML(['学校名称','编号','区域','开户时间'],i=>[lk(r(SCH,i),'page:schoolManagement'),code('XX',i),r(REG,i),dd(i)],3)}</div>
   <div class="info">学校/教育局归属唯一；跨代理调整需渠道主管审批并留痕。</div>`,
  ()=>`<div class="sec"><h4>登录账号</h4>${kv([['登录账号','dl_yangguang01'],['账号状态',tag('正常','g')],['开户时间',dt(8)],['最近登录','2026-11-09 18:22']])}<div style="display:flex;gap:10px;margin-top:12px"><button class="btn" data-act="page:agentAccountReset">重置密码</button><button class="btn" data-act="confirm:确认停用该代理商账号吗？停用后不可登录。" style="color:var(--warn)">停用账号</button></div><div class="info" style="margin-top:10px">代理商状态为「暂停/终止」时账号自动冻结/停用。</div></div>`,
  ()=>`<div class="sec"><h4>结算信息 <span style="float:right"><button class="btn sm pri" data-act="page:agentSettleEdit">编辑（财务）</button></span></h4>${kv([['分润比例','12.5%'],['结算周期','月结'],['账户类型','对公账户'],['开户行','招商银行杭州分行'],['银行账号','6228 **** **** 8888　'+lk('查看明文','confirm:查看明文将记录操作日志，确认查看吗？')]])}<div class="info" style="margin-top:10px">结算信息仅作登记，不参与自动结算；仅超级管理员与财务角色可编辑，其余角色脱敏展示。</div></div>`,
  ()=>tableHTML(['时间','操作人','动作','详情'],i=>[dt(i),r(['渠道专员-李明','渠道主管-赵静','财务-王芳','admin'],i),r(['提交准入审批','审批通过','配置授权','开通账号','编辑结算信息','查看明文手机号'],i),r(['提交建档资料与资质材料','准入审批通过，意见：资质齐全','新增区域授权：西湖区','开通登录账号 dl_yangguang01','分润比例 12% → 12.5%','查看联系人手机号明文'],i)],6)
 ];
 return h+bodies[ti]();
};

/* ---- 准入审批（主管视角；本人提交的单据按钮置灰） ---- */
P.agentApproval={t:'准入审批',type:'agentApproval',parent:'agentManagement'};
CUSTOM.agentApproval=(k,c)=>backbar(c)+`
 <div class="info">提交人：渠道运营专员-李明 ｜ 提交时间：${dt(1)} ｜ 当前审批人：渠道主管</div>
 <div class="sec"><h4>建档信息（只读）</h4><dl class="kv"><dt>代理商名称</dt><dd>星辰智慧教育科技</dd><dt>代理级别</dt><dd>二级代理（上级：阳光教育科技代理）</dd><dt>统一社会信用代码</dt><dd>91330100MA27XD2K8B</dd><dt>法人姓名</dt><dd>刘思远</dd><dt>联系人</dt><dd>陈雨桐　139****2210</dd><dt>结算信息</dt><dd>分润 10% ｜ 月结 ｜ 对公账户</dd></dl></div>
 <div class="sec"><h4>资质材料</h4><a data-act="dlg:agentQualView"><span class="thumb"></span></a>　<a data-act="dlg:agentQualView"><span class="thumb"></span></a>　<a data-act="dlg:agentQualView"><span class="thumb"></span></a>　<a data-act="dlg:agentQualView"><span class="thumb"></span></a><div style="font-size:12px;color:var(--t3);margin-top:6px">营业执照 / 法人身份证（正反面）/ 上级授权书</div></div>
 <div class="sec"><h4>审批意见</h4><textarea class="ipt" rows="3" maxlength="200" placeholder="请输入审批意见（驳回时必填）"></textarea><div class="tip" style="text-align:right">0/200</div></div>
 <div style="display:flex;gap:10px;margin-top:14px"><button class="btn pri" data-act="confirm:确认通过该代理商准入？通过后进入待签约状态，待关联合同。">通 过</button><button class="btn" data-act="dlg:agentReject" style="color:var(--warn)">驳 回</button></div>
 <div class="info" style="margin-top:10px">本人提交的单据不可审批（按钮将置灰）。</div>`;

/* ---- 授权配置（区域授权 ⊆ 合同生效区域硬校验；非区域授权按业务线） ---- */
P.agentAuthConfig={t:'授权配置',type:'form',parent:'agentManagement',btns:[['取消','back'],['保存','submit','pri']],groups:[
 {t:'合同信息（只读）',f:[TX('关联合同：','智能校徽服务合同'),TX('合同生效区域：','浙江省 杭州市（全域）')]},
 {t:'区域授权',f:[CK('授权区域（仅限合同生效区域内）：',['杭州市 西湖区','杭州市 拱墅区','杭州市 滨江区','杭州市 余杭区'],{req:1,tip:'合同生效区域外的区域不可选；勾选越区区域将实时提示「所选区域超出合同生效区域」并禁止提交'})]},
 {t:'非区域授权（按业务线）',f:[CK('业务线授权：',AG_LINE,{tip:'可选范围取自合同权限范围，不受区域限制；区域授权与非区域授权至少配置一项'})]}]};

/* ---- 开户 / 重置密码 / 结算信息编辑 ---- */
P.agentAccountOpen={t:'代理商开户',type:'form',parent:'agentManagement',cls:'narrow',btns:[['取消','back'],['开 户','dlg:agentOpenOk','pri']],groups:[{f:[TX('代理商名称：','阳光教育科技代理'),I('登录账号：',{req:1,ph:'4–20位字母或数字',tip:'全局唯一（与监管/学校账号同库校验），重复将实时提示'}),PW('初始密码：',{req:1,tip:'8–20位，须包含字母和数字'}),PW('确认密码：',{req:1}),I('账号接收手机号：',{v:'139****2210',tip:'用于线下告知账号信息'})]}]};
P.agentAccountReset={t:'重置密码',type:'form',parent:'agentDetail',cls:'narrow',btns:[['重置','toast:原型：表单已重置（本地）'],['保存','submit','pri']],groups:[{f:[TX('代理商名称：','阳光教育科技代理'),TX('登录账号：','dl_yangguang01'),PW('新密码：',{req:1}),PW('重复密码：',{req:1})]}]};
P.agentSettleEdit={t:'结算信息编辑',type:'form',parent:'agentDetail',cls:'narrow',btns:[['取消','back'],['保存','confirm:修改结算信息将记录操作日志，确认保存吗？','pri']],groups:[{f:[I('分润比例（%）：',{req:1,v:'12.5',tip:'0–100，两位小数'}),S('结算周期：',{req:1,opts:['月结','季结','半年结']}),S('账户类型：',{req:1,opts:['对公账户','对私账户']}),I('开户行：',{v:'招商银行杭州分行'}),I('银行账号：',{req:1,v:'6228********8888',tip:'数字 8–32 位，加密存储'})]}]};
