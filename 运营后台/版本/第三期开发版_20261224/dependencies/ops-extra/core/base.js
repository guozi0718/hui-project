/* =========================================================
   【核心·基础】共享数据 / 字段工厂 / 页面注册表 / 弹窗抽屉 / 渲染工具
   本文件由单体 index.html 拆分生成（2026-11-05），请勿直接改动生成结构；
   各组功能代码在 pages/<组名>/ 目录内维护。
   ========================================================= */

const pad=(n,l=2)=>String(n).padStart(l,'0');
const r=(a,i)=>a[((i%a.length)+a.length)%a.length];
const REG=['浙江省 杭州市 西湖区','江苏省 南京市 鼓楼区','四川省 成都市 武侯区','河南省 郑州市 金水区','湖北省 武汉市 洪山区','河北省 保定市 竞秀区'];
const SCH=['示例第一中学','阳光实验小学','育才小学','启明中学','新城第二小学','明德九年一贯制学校'];
const NM=['王晓明','李佳怡','张子涵','刘思远','陈雨桐','杨浩然','赵一诺','黄梓萱','周子轩','吴欣然'];
const KID=['王小乐','李果果','张一一','刘多多','陈朵朵','杨乐乐','赵小满','黄豆豆','周星星','吴悠悠'];
const GR=['一年级(01)班','二年级(02)班','三年级(01)班','四年级(03)班','初一(01)班','初二(02)班'];
const dt=(i,b=28)=>`2026-10-${pad(Math.max(1,b-i%27))} ${pad(8+i%10)}:${pad((i*17)%60)}:${pad((i*29)%60)}`;
const dd=i=>dt(i).slice(0,10);
const ph=i=>`1${r(['38','39','58','86','77'],i)}****${pad((1234+i*371)%10000,4)}`;
const code=(p,i)=>p+'20261'+pad((28-i%20),2)+pad((i*7919+43117)%1000000,6);
const yuan=n=>'¥'+Number(n).toFixed(2);
const tag=(t,c='g')=>`<span class="tag tag-${c}">${t}</span>`;
const lk=(t,act,cls='')=>`<a class="lk ${cls}" data-act="${act}">${t}</a>`;
const sub=(a,b)=>`${a}<span class="sub2">${b}</span>`;

/* ---------- 下拉选项 ---------- */
const OPTS={'客户类型':['教育局','学校','代理商'],'合同类型':['销售合同','框架协议','试用合同'],'监管类型':['省级监管','市级监管','区县监管'],'所属客户':['示例县教育局','示例市教育局','阳光教育科技代理'],'关联合同':['智能校徽服务合同','智慧校园平台合同'],'问题类型':['功能建议','问题反馈','投诉'],'校徽类型':['别针款-方形','卡片款','挂绳款'],'开票状态':['开票中','已开票','开票失败','已换开'],'年份':['2025','2026','2027'],'学段':['小学','初中','高中','九年一贯制'],'归属教育局层级':['省级','市级','区县级'],'角色':['超级管理员','运营','客服','财务'],'交易类型':['支付','退款'],'对账结果':['相符','差异'],'服务类型':['智能校徽购买','智能校徽补办'],'订单状态':['待支付','已支付','已取消','已退款'],'办理状态':['待确认','待生产','生产中','已发货','已收货'],'在线状态':['在线','离线'],'问题分类':['智能校徽','到离校提醒','请假','家人与账号'],'年级':['一年级','二年级','三年级','初一','初二'],'班级':['1班','2班','3班'],'合同到期提醒时间':['到期前7天','到期前15天','到期前30天'],'学校':SCH,'学校名称':SCH,'承运商':['顺丰速运','中通快递','圆通速递','京东物流','EMS']};
const opts=l=>OPTS[l.replace(/[：:]/g,'')]||['选项一','选项二','选项三'];

/* ---------- 字段工厂 ---------- */
const I=(l,o={})=>({l,type:'input',...o});
const S=(l,o={})=>({l,type:'select',...o});
const DR=(l,o={})=>({l,type:'daterange',...o});
const RG=(l,o={})=>({l,type:'region',...o});
const TA=(l,max,o={})=>({l,type:'textarea',max,...o});
const RD=(l,options,o={})=>({l,type:'radio',options,...o});
const CK=(l,options,o={})=>({l,type:'checkbox',options,...o});
const TX=(l,v,o={})=>({l,type:'text',v,...o});
const SW=(l,o={})=>({l,type:'switch',...o});
const UP=(l,o={})=>({l,type:'upload',...o});
const PW=(l,o={})=>({l,type:'password',...o});

/* =========================================================
   页面注册表（各组在 pages/<组名>/pages.js 中登记自己的页面；
   P.home 为全局共享首页注册项，跨页返回首页时使用）
   ========================================================= */
const P={};
P.home={t:'首页',type:'home'};

/* =========================================================
   自定义页面渲染器注册表（各组在 pages/<组名>/pages.js 中登记；
   通用类型 blank/perm 在 core/app.js 中登记）
   ========================================================= */
const CUSTOM={};
/* 欢迎首页渲染器（2026-11-11 起由 direct/agent 各自的 index.html 内联迁入公共层：
   模式首页文件已移除，home 页挂客户管理组入口渲染，见 app.js GROUP_DIR['首页']） */
CUSTOM.home=()=>`<div class="welcome"><svg width="460" height="300" viewBox="0 0 460 300"><ellipse cx="230" cy="270" rx="190" ry="18" fill="#eef3fb"/><rect x="110" y="60" width="240" height="160" rx="10" fill="#3b7bf6"/><rect x="122" y="72" width="216" height="136" rx="4" fill="#eaf1ff"/><rect x="140" y="150" width="16" height="40" fill="#f6a523"/><rect x="164" y="125" width="16" height="65" fill="#3b7bf6"/><rect x="188" y="140" width="16" height="50" fill="#f6a523"/><rect x="212" y="110" width="16" height="80" fill="#3b7bf6"/><rect x="246" y="100" width="76" height="8" rx="4" fill="#b9cffb"/><rect x="246" y="118" width="60" height="8" rx="4" fill="#b9cffb"/><rect x="246" y="136" width="70" height="8" rx="4" fill="#b9cffb"/><rect x="210" y="220" width="40" height="30" fill="#2f62c8"/><rect x="180" y="248" width="100" height="8" rx="4" fill="#2f62c8"/><rect x="40" y="40" width="70" height="44" rx="6" fill="#cfe0ff"/><rect x="360" y="30" width="70" height="44" rx="6" fill="#cfe0ff"/><circle cx="380" cy="200" r="22" fill="#01a239" opacity=".15"/><circle cx="70" cy="200" r="16" fill="#f6a523" opacity=".2"/></svg><h1>欢迎进入智小徽运营管理平台</h1></div>`;

/* ---- 权限树（由菜单 + 各页按钮自动生成，与原系统结构一致：模块 > 页面 > 按钮） ---- */
function pagePerms(k){const c=P[k];if(!c)return[];const s=new Set();(c.toolbar||[]).forEach(b=>s.add(b[0]));const add=o=>(o||[]).forEach(b=>{if(b[1]!=='none')s.add(b[0])});if(typeof c.ops==='function'){for(let i=0;i<4;i++)add(c.ops(i))}else add(c.ops);(c.tabs||[]).forEach(t=>{if(typeof t.ops==='function'){}else add(t.ops)});if(c.rightExport||c.compact)s.add('导出');return [...s].map(t=>({t}))}
function opsPermTree(){const m=n=>n.k?{t:n.t,c:pagePerms(n.k)}:{t:n.t,c:(n.c||[]).map(m)};return MENU.filter(x=>x.c).map(m)}

/* =========================================================
   弹窗 / 抽屉（共享注册表：跨组链接安全，统一在此维护）
   ========================================================= */
const D={
 customerAdd:{t:'新增客户',f:[S('客户类型',{req:1}),I('客户名称',{req:1}),I('客户负责人'),I('联系方式')]},
 customerEdit:{t:'编辑客户',f:[S('客户类型',{req:1}),I('客户名称',{req:1,v:'示例县教育局'}),RG('区域',{req:1}),I('客户负责人',{v:'王晓明'}),I('联系方式',{v:'138****1234'})]},
 contractRoleEdit:{t:'编辑角色',f:[TX('管理端','学校管理端'),TA('角色描述',50)]},
 qr:{t:'二维码',html:()=>`<div style="text-align:center;padding:10px 0 4px"><svg width="180" height="180" viewBox="0 0 21 21" style="background:#fff;border:1px solid var(--line);padding:8px">${qrSvg()}</svg><p style="color:var(--t3);font-size:12px;margin-top:8px">示意二维码（非真实地址）</p></div>`,foot:[['下载','toast:原型：下载未执行'],['关闭','close','pri']]},
 statDetail:{t:'办理详情-阳光实验小学',w:3,html:()=>`<div class="summary"><span class="tt">汇总统计</span><span>办理人数：<b>24</b></span><span>办理张数：<b>73</b></span><span>赠送张数：<b>23</b></span><span>付费张数：<b>50</b></span></div>
  <div class="filters"><div class="fgrid">${fi(S('年级'))}${fi(S('班级'))}</div><div class="factions"><button class="btn pri">查询</button><button class="btn">重置</button></div></div>
  ${tableHTML(['年级','班级','在读学生数','未办人数','办理人数','赠送张数','付费张数','人均张数','总张数'],i=>{const a=9+i*3,b=2+i*2;return [r(OPTS['年级'],i),r(['1班','2班','七班'],i),a,a-b,b,b-1,b*2,(3*b-1)/b>0?((3*b-1)/b).toFixed(1):0,3*b-1]},4,[['查看明细','dlg:statStudents']])}`,foot:[['关闭','close']]},
 statStudents:{t:'查看明细',w:3,html:()=>`<div style="margin-bottom:10px"><a data-act="dlg:statDetail">← 返回</a>　<span style="color:var(--t2)">当前：阳光实验小学-三年级-1班</span></div>
  <div class="summary"><span class="tt">汇总统计</span><span>办理人数：<b>6</b></span><span>办理张数：<b>24</b></span><span>赠送张数：<b>5</b></span><span>付费张数：<b>19</b></span></div>
  <div class="filters"><div class="fgrid">${fi(I('学生姓名'))}</div><div class="factions"><button class="btn pri">查询</button><button class="btn">重置</button></div></div>
  ${tableHTML(['序号','学生姓名','办理张数','赠送张数','付费张数','办理次数','最近一次下单时间'],i=>[i+1,r(KID,i),1+i%4,1,i%4,1+i%3,dt(i)],6)}`,foot:[['关闭','close']]},
 prodDetail:{t:'订单详情-阳光实验小学',w:3,html:()=>`<div class="filters"><div class="fgrid">${fi(S('年级'))}${fi(S('班级'))}${fi(I('学生姓名'))}${fi(I('家长信息'))}${fi(DR('下单时间'))}</div><div class="factions"><button class="btn pri">查询</button><button class="btn">重置</button></div></div>
  ${tableHTML(['下单时间','下单家长','年级','班级','学生姓名','家长联系电话','证件照','办理总数','赠送张数','付费张数','退款张数','退款校徽EPC编号','EPC编号（十六进制）','二维码地址'],i=>[dt(i),r(NM,i),r(OPTS['年级'],i),r(['1班','2班','七班'],i),r(KID,i),ph(i),'<span class="thumb" style="width:24px;height:30px"></span>',1+i%2,1,i%2,0,'--','1D5A'+pad(i*77777%100000000,8),'https://example.com/s/demo'+i],4)}`,foot:[['关闭','close']]},
 ship:{t:'发货',inf:1,f:[TX('订单批次',code('PC',1)),S('承运商',{req:1}),I('物流单号',{req:1}),TA('备注',100)]},
 invoiceAdd:{t:'申请开票',w:2,html:()=>`<div class="grp-t">填写开票信息</div><div class="frm">${fr(RD('发票类型',['普通发票-电子','专用发票-电子'],{req:1}))}${fr(RD('抬头类型',['个人','企业'],{req:1}))}${fr(I('抬头',{req:1}))}${fr(I('收票邮箱',{req:1}))}</div>
  <div class="grp-t">选择开票订单</div><div class="toolbar"><span style="color:var(--t2)">订单信息</span><div class="r"><button class="btn sm" data-act="toast:原型：将弹出可开票订单选择列表">选择订单</button></div></div>${tableHTML(['办理记录编号','学校','学生','实付金额','支付时间'],()=>[],0)}`},
 invoiceReissue:{t:'换开发票',inf:1,f:[TX('原申请单编号',code('FP',2)),RD('发票类型',['普通发票-电子','专用发票-电子'],{req:1}),RD('抬头类型',['个人','企业'],{req:1}),I('抬头',{req:1}),I('收票邮箱',{req:1}),TA('换开原因',100)]},
 equipConfig:{t:'配置',html:()=>`<div class="grp-t">校园考勤</div><div class="frm narrow"><div class="fr"><label>读卡防重：</label><div class="ctl"><input class="ipt" style="max-width:120px" value="60"><span>秒</span><div class="tip">同一校徽在冷却时间内重复识别，不会生成新的考勤记录。</div></div></div></div>`},
 feedback:{t:'反馈处理',w:2,html:()=>fbHTML(false),foot:[['取消','close'],['提交回复','submit','pri']]},
 feedbackDone:{t:'反馈处理',w:2,html:()=>fbHTML(true),foot:[['关闭','close']]},
 faqAdd:{t:'新增常见问题',f:[S('问题分类',{req:1}),I('问题标题',{req:1,max:30}),TA('问题答案',500,{req:1}),SW('是否启用',{on:1})]},
 faqEdit:{t:'编辑常见问题',f:[S('问题分类',{req:1}),I('问题标题',{req:1,max:30,v:'补办的新校徽多久能拿到？'}),TA('问题答案',500,{req:1,v:'一般在提交办理后 7-15 个工作日内统一寄送到校。'}),SW('是否启用',{on:1})]},
 phoneCfg:{t:'修改客服电话',w:2,html:()=>`<div class="frm narrow">${fr(TX('当前电话','400-000-0000'))}${fr(I('新电话',{req:1}))}</div><div class="grp-t">修改记录</div>${tableHTML(['修改前电话','修改后电话','修改时间','修改人'],i=>[r(['400-000-1111','400-000-0000'],i),r(['400-000-0000','400-000-0000'],i),dt(i+12),r(['admin','ops_01'],i)],2)}`},
 roleAdd:{t:'添加角色',f:[I('角色名称',{req:1}),TA('角色描述',50)]},
 roleEdit:{t:'编辑角色',f:[I('角色名称',{req:1,v:'运营'}),TA('角色描述',50,{v:'日常运营'})]},
 userAdd:{t:'添加账号',html:()=>`<div class="grp-t">基础数据</div><div class="frm narrow">${[I('用户名',{req:1}),I('姓名',{req:1}),S('角色',{req:1}),I('手机号',{req:1,tip:'请输入正确的手机号码'}),PW('密码',{req:1}),PW('重复密码',{req:1})].map(fr).join('')}</div>`},
 userEdit:{t:'编辑账号',html:()=>`<div class="grp-t">基础数据</div><div class="frm narrow">${[TX('用户名','ops_02'),I('姓名',{req:1,v:'李佳怡'}),S('角色',{req:1}),I('手机号',{req:1,v:'139****1605'})].map(fr).join('')}</div>`},
 shareEdit:{t:'编辑分享配置',f:[TX('场景名称','邀请家人'),I('分享标题',{req:1,ph:'最多20个字',max:20,v:'智小徽 · 邀请你加入家庭'}),UP('分享图片',{req:1,txt:'<span class="thumb" style="width:80px;height:64px"></span>',tip:'JPG/PNG，比例为5：4，推荐使用 500x400 或 750x600 px,不超过2MB',extra:lk('预览','toast:原型：预览分享卡片样式')}),TX('分享发起端','家长小程序端')],foot:[['取消','close'],['保存','submit','pri']]},
 packageAdd:{t:'新增套餐',inf:1,f:[I('套餐名称',{req:1}),S('校徽款式',{req:1,opts:OPTS['校徽类型']}),I('销售单价',{req:1,ph:'元'}),CK('适用年级',['全部年级','一年级','二年级','三年级','初一','初二'])]},
 nameEdit:{t:'修改姓名',inf:1,f:[TX('当前姓名','郭**'),I('新姓名',{req:1})]},
 phoneEdit:{t:'修改手机号',inf:1,f:[TX('当前手机号','152****0010'),I('新手机号',{req:1}),I('验证码',{req:1,extra:'<button class="btn sm">获取验证码</button>'})]}
};

const DW={
 payDetail:{t:'支付单',st:tag('已完成'),secs:[['',[['支付单编号',code('PM',1)+' '+lk('复制','toast:已复制（原型）')],['办理记录编号',code('SS',1)],['学校','阳光实验小学'],['支付人','王晓明（王小乐 家长）'],['收单机构','微信支付'],['支付渠道','wechat_jsapi'],['渠道商户号','1000000000'],['金额','¥30.00'],['币种','CNY'],['支付单状态',tag('已完成')],['收单机构交易状态','SUCCESS']]],['时间',[['创建时间',dt(1)],['支付成功时间',dt(1)],['更新时间',dt(1)]]]]},
 refundDetail:{t:'退款单',st:tag('退款成功'),secs:[['',[['退款单编号',code('RO',1)],['办理记录编号',code('SS',1)+'（王小乐）'],['学校','阳光实验小学'],['退款金额','¥30.00'],['退款类型','运管全额'],['运管操作人','运营-高'],['退款说明','家长申请取消办理'],['退款单状态',tag('退款成功')],['发起时间',dt(2)],['退款成功时间',dt(2)]]]],
  table:['退款校徽明细 · 共 1 枚',['校徽编号','首枚免费','单价','EPC'],[['XH0001','是','¥30.00','1D5A0000DEMO7001']]]},
 refundTxDetail:{t:'退款流水单',st:tag('退款成功'),secs:[['',[['退款流水单编号','RTDE00'+code('',3)],['微信退款单号','50000000DEMO0001（申请受理成功时微信侧生成）'],['退款单编号',code('RO',3)],['原办理记录编号',code('SS',3)],['原支付单编号',code('PM',3)+'（原路退回目标）'],['原支付流水号','42000000DEMO0001'],['支付渠道','wechat_jsapi'],['退款金额','¥10.00'],['原订单金额','¥10.00'],['退款原因','全额退款'],['退款状态',tag('退款成功')]]],['渠道信息',[['资金账户','可用余额'],['退款渠道','原路退款'],['退款入账账户','某银行储蓄卡'],['退款币种','CNY']]],['时间',[['创建时间',dt(3)+'（本平台生成退款流水）'],['退款创建时间',dt(3)+'（微信受理退款申请）'],['退款成功时间',dt(3)]]]],
  code:'渠道退款回调原文',codeText:'{\n  "mchid": "1000000000",\n  "out_trade_no": "PM2026...",\n  "out_refund_no": "RTDE00...",\n  "refund_status": "SUCCESS",\n  "amount": { "total": 1000, "refund": 1000 }\n}'},
 reconDetail:{t:'对账明细详情',inf:1,secs:[['本地交易',[['商户订单号',code('PM',1)],['交易类型','支付'],['本地订单金额','¥30.00'],['本地交易金额','¥30.00'],['本地手续费','¥0.00']]],['渠道交易',[['渠道交易号','42000000DEMO0001'],['渠道交易金额','¥30.00'],['渠道手续费','¥0.00'],['渠道名称','微信支付']]],['对账结果',[['结果',tag('相符')]]]]}
};

/* =========================================================
   渲染工具
   ========================================================= */
function ctlHTML(f){
 const ph=f.ph||(f.type==='select'||f.type==='region'?'请选择':'请输入');
 switch(f.type){
  case 'input':return `<input class="ipt" placeholder="${ph}" value="${f.v||''}" ${f.max?`maxlength="${f.max}"`:''}>`+(f.max?`<span style="color:var(--t3);font-size:12px;flex:none">${(f.v||'').length}/${f.max}</span>`:'');
  case 'password':return `<input class="ipt" type="password" placeholder="${ph}">`;
  case 'select':return `<select class="sel"><option value="">${ph}</option>${(f.opts||opts(f.l)).map(o=>`<option>${o}</option>`).join('')}</select>`;
  case 'region':return ['省','市','区/县'].map((x,i)=>`<select class="sel"><option>请选择</option>${[['浙江省','江苏省','四川省','河南省'],['示例市A','示例市B'],['示例区A','示例区B']][i].map(o=>`<option>${o}</option>`).join('')}</select>`).join('');
  case 'daterange':return f.v?`<input class="ipt" value="${f.v}">`:`<input class="ipt" type="date"><span style="flex:none;color:var(--t3)">-</span><input class="ipt" type="date">`;
  case 'textarea':return `<textarea class="ipt" rows="3" maxlength="${f.max||200}" placeholder="${ph}">${f.v||''}</textarea><div class="tip" style="text-align:right">${(f.v||'').length}/${f.max||200}</div>`;
  case 'radio':{const n='r'+Math.random().toString(36).slice(2,7);return f.options.map((o,i)=>`<label class="chk"><input type="radio" name="${n}" ${i==0?'checked':''}>${o}</label>`).join('')}
  case 'checkbox':return f.options.map((o,i)=>`<label class="chk"><input type="checkbox" ${i==0?'checked':''}>${o}</label>`).join('');
  case 'switch':return `<span class="sw ${f.on?'on':''}" data-act="sw"></span>`;
  case 'upload':return `<div class="upl" data-act="toast:原型：上传未执行">${f.txt||'+ 上传'}</div>`;
  case 'text':return `<span class="txt">${f.v||''}</span>`;
 }
 return '';
}
const fi=f=>`<div class="fi ${f.type==='region'||f.type==='daterange'?'span2':''}"><label>${f.l}</label><div class="ctl">${ctlHTML(f)}</div></div>`;
const fr=f=>`<div class="fr"><label class="${f.req?'req':''}">${f.l}</label><div class="ctl">${ctlHTML(f)}${f.extra||''}${f.tip?`<div class="tip">${f.tip}</div>`:''}</div></div>`;

function headHTML(cols){
 const grp=cols.some(c=>typeof c==='object');
 if(!grp)return `<tr>${cols.map(c=>`<th>${c}</th>`).join('')}`;
 let a='<tr>',b='<tr>';
 cols.forEach(c=>{if(typeof c==='object'){a+=`<th colspan="${c.c.length}">${c.g}</th>`;b+=c.c.map(x=>`<th>${x}</th>`).join('')}else a+=`<th rowspan="2">${c}</th>`});
 return a+'</tr>'+b;
}
function tableHTML(cols,rowFn,n,ops){
 const hasOp=!!ops;
 let h=`<div class="tw"><table><thead>${headHTML(cols)}${hasOp?`<th class="op" ${cols.some(c=>typeof c==='object')?'':''}>操作</th>`:''}</tr></thead><tbody>`;
 if(!n)h+=`<tr><td colspan="99" class="empty">暂无数据</td></tr>`;
 for(let i=0;i<n;i++){
  const cells=rowFn(i);const o=typeof ops==='function'?ops(i):ops;
  h+='<tr>'+cells.map(c=>`<td>${c}</td>`).join('')+(hasOp?`<td class="op">${o.map(b=>b[1]==='none'?`<span class="lk gray">${b[0]}</span>`:lk(b[0],b[1],b[2]||'')).join('')}</td>`:'')+'</tr>';
 }
 return h+'</tbody></table></div>';
}
function pagerHTML(total){const pages=Math.max(1,Math.ceil(total/10));let s='';for(let i=1;i<=Math.min(5,pages);i++)s+=`<span class="pg ${i==1?'on':''}">${i}</span>`;if(pages>6)s+=`<span>…</span><span class="pg">${pages}</span>`;return `<div class="pager"><span>共 ${total} 条数据</span><span class="sp"></span><select class="sel" style="width:96px"><option>10 条/页</option><option>20 条/页</option><option>50 条/页</option></select><span class="pg">‹</span>${s}<span class="pg">›</span><span>跳至</span><input class="ipt jump" value="1"><span>/ ${pages} 页</span></div>`}
function qrSvg(){let s='';let seed=7;for(let y=0;y<21;y++)for(let x=0;x<21;x++){seed=(seed*9301+49297)%233280;const fin=(x<7&&y<7)||(x>13&&y<7)||(x<7&&y>13);const on=fin?((x%6==0||y%6==0||(x%20>1&&x%20<5&&y%20>1&&y%20<5))&&!(x>13&&(x==14&&y<7?false:false))):seed/233280>.55;if(fin){const lx=x>13?x-14:x,ly=y>13?y-14:y;const v=(lx==0||lx==6||ly==0||ly==6)||(lx>1&&lx<5&&ly>1&&ly<5);if(v)s+=`<rect x="${x}" y="${y}" width="1" height="1"/>`}else if(on)s+=`<rect x="${x}" y="${y}" width="1" height="1"/>`}return s}
function fbHTML(done){return `<div class="sec"><div style="display:flex;align-items:center;gap:12px"><b style="font-size:15px">王晓明</b><span style="color:var(--t3)">138****1234</span><a style="margin-left:auto" data-act="page:userDataQuery">查看用户完整信息 →</a></div>
 <dl class="kv" style="margin-top:12px"><dt>本次反馈关联孩子</dt><dd>王小乐　三年级(01)班</dd><dt>所在学校</dt><dd>阳光实验小学</dd><dt>所在区域</dt><dd>浙江省 杭州市 西湖区</dd></dl></div>
 <div class="sec"><h4>反馈内容 <span style="color:var(--t3);font-weight:400;font-size:12px;margin-left:8px">${dt(3)}</span></h4><dl class="kv"><dt>反馈类型：</dt><dd>功能建议</dd><dt>反馈内容：</dt><dd>希望增加到校推送提醒</dd><dt>图片附件</dt><dd><span class="thumb"></span> <span class="thumb"></span></dd></dl></div>
 <div class="sec"><h4>回复内容 ${done?`<span style="color:var(--t3);font-weight:400;font-size:12px;margin-left:8px">${dt(2)}</span>`:''}</h4>${done?'<p>您好，已收到您的建议，我们会尽快评估。</p><p style="color:var(--t3);font-size:12px;margin-top:6px">回复人：客服-小王</p>':`<textarea class="ipt" rows="4" maxlength="500" placeholder="请输入回复内容"></textarea><div class="tip" style="text-align:right;font-size:12px;color:var(--t3)">0/500</div>`}</div>`}

/* =========================================================
   权限/数据访问全局对象 · 默认实现（防加载时序竞态）
   - 部分增强脚本（finance 等）在渲染期读取这两个对象，
   但它们的正式定义在 final-alignment.js / doc-alignment.js 中，
   加载顺序靠后；早期触发渲染（如 config-review 调 render）会读到 undefined。
   - 此处先给“默认放行”实现；正式文件加载后整体覆盖，行为不变。
   ========================================================= */
window.ZxhFeatureAccess=window.ZxhFeatureAccess||{canPage:()=>true,canAction:()=>true,deny(){},denyAction(){},clear(){}};
window.ZxhDataAccess=window.ZxhDataAccess||{canSchool:()=>true,canRegulatory:()=>true,schoolActive:()=>true};
