/* =========================================================
   【智能校徽组】页面配置  pages/badge/pages.js
   本组负责人只维护本文件：页面注册（P.*）与自定义渲染器（CUSTOM.*）。
   左侧导航结构改动请改 components/nav/nav.js；框架改动请改 core/。
   注意：本文件会被所有入口页加载（共享演示数据层需要完整注册表），
   但只有 智能校徽 入口会渲染本组页面。
   ========================================================= */

/* ---- 智能校徽 ---- */
const statBase={filters:[RG('所在区域'),S('学校名称')],fold:9};
const sumAll='<span class="tt">汇总统计</span><span>办理人数：<b>1,486</b></span><span>办理张数：<b>1,602</b></span><span>赠送张数：<b>1,470</b></span><span>付费张数：<b>132</b></span>';
const batchCols=t=>['订单批次号','学校名称',t,'年级/班级','订单数','办理人数','办理张数','赠送张数','付费张数','付费金额','退款张数','退款金额'];
const batchRow=i=>[code('PC',i),r(SCH,i),dt(i),'全部',8+i,8+i,10+i,6,4+i,yuan((4+i)*30),i%3,yuan((i%3)*30)];
P.statisticsHandle={t:'办理统计',...statBase,tabs:[
 {n:'办理汇总',summary:sumAll,cols:['所在区域','学校名称','年级/班级','在读学生数','未办人数','办理人数','赠送张数','付费张数','人均张数','总张数'],rows:i=>{const a=60+i*37,b=20+i*9;return [r(REG,i),r(SCH,i),'全部',a,a-b,b,b-2,i*3+5,((b-2+i*3+5)/b).toFixed(2),b-2+i*3+5]},ops:[['办理详情','dlg:statDetail']],total:16},
 {n:'待确认',cols:['所在区域','学校名称','年级/班级','订单数','办理张数','赠送张数','付费张数','付费金额'],rows:i=>[r(REG,i),r(SCH,i),'全部',3+i,4+i,2,2+i,yuan((2+i)*30)],ops:[['查看','dlg:prodDetail']],total:6},
 {n:'待生产',cols:['所在区域','学校名称','年级/班级','订单数','办理张数','赠送张数','付费张数','付费金额'],rows:i=>[r(REG,i),r(SCH,i),'全部',5+i,6+i,3,3+i,yuan((3+i)*30)],ops:[['查看','dlg:prodDetail'],['确认下单','confirm:确认对该校当前待生产订单下单生产吗？确认后订单进入"生产中"。']],total:8},
 {n:'生产中',filters:[RG('所在区域'),S('学校名称'),I('订单批次号')],cols:batchCols('确认下单时间'),rows:batchRow,ops:[['明细导出','export'],['发货','dlg:ship'],['查看','dlg:prodDetail']],total:9},
 {n:'已发货',filters:[RG('所在区域'),S('学校名称'),I('订单批次号')],cols:batchCols('发货时间'),rows:batchRow,ops:[['明细导出','export'],['查看','dlg:prodDetail']],total:7},
 {n:'已收货',filters:[RG('所在区域'),S('学校名称'),I('订单批次号')],cols:batchCols('收货时间'),rows:batchRow,ops:[['明细导出','export'],['查看','dlg:prodDetail']],total:11}
]};
P.orderDetails={t:'订单明细',back:1,parent:'statisticsHandle',filters:[RG('所在区域'),S('学校名称'),S('服务类型'),S('年级'),S('班级'),I('学生姓名'),DR('下单时间'),I('订单编号'),I('家长姓名'),S('订单状态'),S('办理状态')],
 cols:['所在区域','学校名称','下单时间','服务类型','订单金额（元）','支付状态','办理状态','学生姓名','年级','班级','校徽款式','购买数量','付费数量','收货人','收货人电话','收货地址','物流单号','支付时间'],
 rows:i=>[r(REG,i),r(SCH,i),dt(i),'智能校徽购买',30*(1+i%3),tag('已支付'),tag(r(['待生产','生产中','已发货'],i),'b'),r(KID,i),r(OPTS['年级'],i),r(GR,i),'别针款-方形',1+i%3,i%3,r(NM,i),ph(i),'学校统一收货','',dt(i)],total:1552};

P.transactionDetails={t:'办理明细',
 stats:[{n:'待支付',v:'0',u:'单',d:'超时将自动取消',c:'#ed7b2f'},{n:'待确认 / 待生产',v:'25',u:'单',d:'含身份核实中的停留单',c:'#0052d9'},{n:'生产中',v:'1,409',u:'单',d:'家长自主取消已截止',c:'#7b5cd6'},{n:'寄出 / 到校 / 启用中',v:'6',u:'单',d:'批次寄校 · 扫码核验启用',c:'#13b0c2'},{n:'已完成 / 已取消',v:'200',u:'单',d:'含退款关单与超时取消',c:'#01a239'}],
 compact:{ph:'办理记录编号/学生/家长',sels:['全部类型','全部学校']},
 warn:'当前时间范围外另有 17 条在途 / 异常记录，<a>点击查看全部在途 / 异常记录 ›</a>',
 cols:['办理记录编号','学校','学生','款式 / 数量','应付 / 实付','记录状态','创建时间'],
 rows:i=>{const st=r([['待生产','b'],['生产中','p'],['已完成','g'],['待支付','o'],['已取消','gr']],i);const pay=i%3?30:0;return [lk(code('SS',i),'page:transactionDetailsView'),r(SCH,i),sub(r(KID,i),r(GR,i)+' · '+r(['走读生','内宿生'],i)),'【别针款-方形】智能校徽 × '+(1+i%2),sub(yuan(pay),'实付 '+yuan(pay)),tag(st[0],st[1]),dt(i)]},
 ops:i=>i%5<2||i%5==3?[['详情','page:transactionDetailsView'],['取消','confirm:确认取消该办理记录吗？已支付金额将按规则原路退回。','red']]:[['详情','page:transactionDetailsView']],total:1576};
P.transactionDetailsView={t:'办理记录',type:'txView',parent:'transactionDetails'};
P.payOrder={t:'支付单',
 stats:[{n:'待发起',v:'0',u:'笔',d:'未取得预支付标识',c:'#86909c'},{n:'待支付',v:'0',u:'笔',d:'收银台可续拉',c:'#ed7b2f'},{n:'已完成',v:'1,928',u:'笔',d:'渠道含转入退款',c:'#01a239'},{n:'已取消',v:'98',u:'笔',d:'超时关单 / 改单关闭',c:'#86909c'}],
 compact:{ph:'支付单号 / 办理记录编号 / 渠道交易号 / 支付人',sels:['全部学校']},
 cols:['支付单号','办理记录','学校','支付人','金额','支付单状态','渠道交易状态','支付成功时间'],
 rows:i=>[code('PM',i),lk(code('SS',i),'page:transactionDetailsView'),r(SCH,i),r(NM,i),yuan(i%3?30:0),tag('已完成'),tag('SUCCESS','c'),dt(i)],ops:[['详情','drawer:payDetail']],total:1588};
P.refundOrder={t:'退款单',
 stats:[{n:'退款中',v:'0',u:'单',d:'渠道受理中',c:'#0052d9'},{n:'退款异常',v:'0',u:'单',d:'内部状态 · 待人工处理',c:'#e34d59'},{n:'退款关闭',v:'0',u:'单',d:'人工判定转线下',c:'#86909c'},{n:'退款成功',v:'93',u:'单',d:'成功流水回写到账时间',c:'#01a239'}],
 compact:{ph:'退款单编号 / 办理记录编号 / 学生',sels:['全部类型']},
 cols:['退款单编号','办理记录编号','学校','退款金额','退款类型','退款枚数','退款单状态','操作人','发起时间'],
 rows:i=>[code('RO',i),sub(lk(code('SS',i),'page:transactionDetailsView'),r(KID,i)),r(SCH,i),yuan(r([0,10,30,60],i)),r(['运管全额','家长取消全额','运管部分'],i),1+i%2,tag('退款成功'),r(['运营-高','运营-李','家长'],i),dt(i)],ops:[['详情','drawer:refundDetail']],total:71};
P.refundTransaction={t:'退款流水',
 stats:[{n:'待发起',v:'0',u:'笔',d:'未向渠道提交',c:'#86909c'},{n:'退款中',v:'0',u:'笔',d:'渠道已受理',c:'#0052d9'},{n:'退款成功',v:'36',u:'笔',d:'凭证已回写退款单',c:'#01a239'},{n:'退款异常',v:'0',u:'笔',d:'对齐微信 ABNORMAL',c:'#e34d59'},{n:'退款关闭',v:'0',u:'笔',d:'对齐微信 CLOSED',c:'#86909c'}],
 compact:{ph:'退款流水单编号 / 微信退款单号 / 退款单编号',sels:[]},
 cols:['退款流水单编号','微信退款单号','退款单','原支付单','渠道','金额','状态','创建时间','成功时间'],
 rows:i=>['RTDE00'+code('',i),'50000000'+pad(i*1234567%100000000,8)+'…',lk(code('RO',i),'drawer:refundDetail'),lk(code('PM',i),'drawer:payDetail'),'wechat_jsapi',yuan(r([10,30,60],i)),tag('退款成功'),dt(i),dt(i)],ops:[['详情','drawer:refundTxDetail']],total:23};
P.invoiceManagement={t:'发票管理',filters:[DR('申请日期'),S('开票状态'),I('抬头'),I('申请人')],toolbar:[['新增开票申请','dlg:invoiceAdd']],
 cols:['申请单编号','金额','关联订单数','抬头','开票类型','收票邮箱','申请人','申请时间','状态'],
 rows:i=>[code('FP',i),yuan(30*(1+i%4)),1+i%4,r(['个人','示例科技有限公司','阳光实验小学'],i),r(['普通发票-电子','专用发票-电子'],i),'demo'+(i+1)+'@example.com',r(NM,i),dt(i),tag(r(['已开票','开票中','开票失败'],i),r(['g','b','r'],i))],
 ops:[['换开','dlg:invoiceReissue'],['重新发送','confirm:确认将该发票重新发送至收票邮箱吗？']],total:9};

CUSTOM.txView=(k,c)=>backbar(c,`<a data-act="confirm:确认取消该办理记录吗？已支付金额将按规则原路退回。" style="color:var(--brand)">取消办理</a>`)+`<div style="display:grid;grid-template-columns:1fr 300px;gap:14px;align-items:start"><div>
  <div class="sec"><h4>基本信息</h4><dl class="kv"><dt>办理记录编号</dt><dd>${code('SS',1)} ${lk('复制','toast:已复制（原型）')}</dd><dt>学校</dt><dd>阳光实验小学</dd><dt>学生</dt><dd>王小乐 · 三年级(01)班</dd><dt>发起家长</dt><dd>王晓明</dd><dt>款式 / 数量</dt><dd>【别针款-方形】智能校徽 × 1</dd><dt>是否需证件照</dt><dd>无需上传</dd><dt>校徽矢量文件</dt><dd>${lk('下载','toast:原型：下载未执行')}</dd><dt>记录状态</dt><dd>${tag('待生产','b')}</dd></dl></div>
  <div class="sec"><h4>金额</h4><dl class="kv"><dt>单价（快照）</dt><dd>¥30.00</dd><dt>商品总价</dt><dd>¥30.00</dd><dt>免费抵扣金额</dt><dd>¥30.00（首枚免费·按学生计）</dd><dt>应付金额</dt><dd>¥0.00</dd><dt>实付金额</dt><dd>¥0.00</dd></dl></div>
  <div class="sec"><h4>校徽明细 <span style="color:var(--t3);font-weight:400;font-size:12px">共 1 枚</span></h4>${tableHTML(['校徽编号','款式','EPC编号','是否首枚免费','单价','状态'],i=>['XH0001','别针款-方形','1D5A0000DEMO7001','是','¥30.00',tag('待生产','b')],1)}</div></div>
  <div class="sec"><h4>办理进度</h4><div class="timeline"><div class="it"><b>提交办理</b><span>${dt(0)}</span><div style="color:var(--t3);font-size:12px">首张免费，无需支付</div></div></div></div></div>`;
