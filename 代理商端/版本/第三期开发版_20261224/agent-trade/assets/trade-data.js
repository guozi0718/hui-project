/* ==================== 智能校徽交易数据层（运管端 admin-trade.html、代理商端 agent-trade.html 共用，2026-11-20） ====================
   办理主单 / 支付单 / 退款单 / 退款流水 / 物流单五表种子、状态标签映射、退款成功级联（applyRefundSuccess）与退款单创建（createRefund）
   由两端共用，保证同一张单在两端口径一致；两端各自在内存中演示、刷新恢复，跨页同步的部分见下。
   代理商退款申请（退款申请单 RA）与办理记录的直接操作（AO，退款与取消）两端跨页同步、刷新保留：存 localStorage（RA_KEY / AO_KEY），
   每次加载时按时间顺序回放到主单上（raReplay）：申请锁定所选校徽、落流转行；运管审核通过即创建退款单执行原路退款，驳回 / 撤回解锁；
   AO 记两端对办理记录的直接操作（代理商提交生产前的直接退款与取消办理；运管的发起退款、代取消、置退款关闭与回调到账；插新流水重试为后续阶段，回放逻辑保留），回放即落到主单与退款单上。
   时间：申请单内一律存「yyyy-MM-dd HH:mm:ss」（展示直接用），回放落流转行时转成种子同款「今日 HH:mm」/「MM-DD HH:mm」（toSeedT）。 */
/* =================================================================
   种子数据：办理主单 / 支付单 / 退款单 / 退款流水 四表关联
   ================================================================= */
const fmt=v=>'¥'+(v/100).toFixed(2);
/* 相对日期种子：操作日志默认「近 30 天」窗口，两条静态退款链与承运商停用的时间戳改按距今天数生成，
   跟随真实当前日期、不会随时间滑出窗口（同链各表时间戳用同一偏移天数保持自洽；单号中编码的日期段当不透明 ID、不改） */
const _p2=n=>String(n).padStart(2,'0');
const _ago=n=>{const d=new Date();d.setDate(d.getDate()-n);return d};
const agoMD=(n,hm)=>{const d=_ago(n);return _p2(d.getMonth()+1)+'-'+_p2(d.getDate())+(hm?' '+hm:'')};
const agoFull=(n,hms)=>{const d=_ago(n);return d.getFullYear()+'-'+_p2(d.getMonth()+1)+'-'+_p2(d.getDate())+' '+hms};
/* 某日之后到今天（含今天）经过的工作日数，只算周一至周五（节假日以节假日配置为准，原型不计） */
const _wdCnt=d0=>{let n=0;const e=new Date();for(const d=new Date(d0.getFullYear(),d0.getMonth(),d0.getDate()+1);d<=e;d.setDate(d.getDate()+1)){const w=d.getDay();if(w&&w<6)n++}return n};
/* 往前找最近的、到今天已经过 k 个工作日的工作日：待审核 k=1 即将超时、k=2 已超时，种子与演示不随星期几变化 */
/* 今天 h 小时前（种子里「今天刚提交、未到超时」的待审核单用） */
const agoHrFull=h=>{const d=new Date(Date.now()-h*36e5);return d.getFullYear()+'-'+_p2(d.getMonth()+1)+'-'+_p2(d.getDate())+' '+_p2(d.getHours())+':'+_p2(d.getMinutes())+':'+_p2(d.getSeconds())};
/* 今天 m 分钟前的种子时间「今日 HH:mm」，最早取今日 00:01（种子里「今天支付、次日入账」的待入账单用，不跨到昨天） */
const todayHM=m=>{const d=new Date(Math.max(Date.now()-m*6e4,new Date().setHours(0,1,0,0)));return '今日 '+_p2(d.getHours())+':'+_p2(d.getMinutes())};
const agoWdFull=(k,hms)=>{for(let i=1;i<40;i++){const d=_ago(i),w=d.getDay();if(w&&w<6&&_wdCnt(d)>=k)return agoFull(i,hms)}return agoFull(k,hms)};
/* 把「今日 HH:mm」/「MM-DD HH:mm」种子展示为 yyyy-MM-dd HH:mm:ss；种子只到分钟，秒位按单号确定性补齐 */
const fullTs=(s,seed)=>{
  if(!s)return'';
  const d=new Date(),md=_p2(d.getMonth()+1)+'-'+_p2(d.getDate());
  const ss=_p2(+String(seed||'').replace(/\D/g,'').slice(-4)%60);
  if(s.indexOf('今日')===0)return d.getFullYear()+'-'+md+' '+s.slice(3)+':'+ss;
  let y=d.getFullYear();if(s.slice(0,5)>md)y--; // 相对种子跨年时归入上一年
  return y+'-'+s+':'+ss;
};
/* 时间线（办理进度 / 物流轨迹）时间：yyyy-MM-dd HH:mm，与家长端记录详情的流转行同格式；
   不带秒——流转展示不需要秒级精度，需要秒的审计字段（支付 / 生产 / 到校 / 收货等）仍用 fullTs */
const flowTs=s=>{
  if(!s)return'';
  const d=new Date(),md=_p2(d.getMonth()+1)+'-'+_p2(d.getDate());
  if(s.indexOf('今日')===0)return d.getFullYear()+'-'+md+' '+s.slice(3);
  let y=d.getFullYear();if(s.slice(0,5)>md)y--;
  return y+'-'+s;
};
/* 订单批次号：FH + 确认下单日期 yyyyMMdd + 8 位随机数字，共 18 位（与办理记录编号同构）。
   fhNo 的 md 传该批次确认下单（prodAt）的日期种子，批次号的日期段随之生成，与办理统计列表的确认下单时间一致 */
const fhNo=(md,tail)=>'FH'+fullTs(md+' 00:00').slice(0,10).replace(/-/g,'')+tail;
/* 确认下单时生成新批次号：日期取当天，随机段与已有批次号重复时重新生成 */
function newBatchNo(){let b;do{b=fhNo('今日',String(Math.floor(Math.random()*1e8)).padStart(8,'0'))}while(ORDERS.some(o=>o.batch===b));return b}
/* 种子批次：键为学校简写 + 该校批次的先后序号 */
const BATCH_NO={bj1:fhNo(agoMD(17),'71820364'),bj2:fhNo(agoMD(11),'26093845'),bj3:fhNo(agoMD(13),'58317206'),bj4:fhNo(agoMD(6),'90425167'),cn1:fhNo(agoMD(4),'30475182'),jh1:fhNo(agoMD(15),'21487361'),sy1:fhNo('06-15','14759032'),sy2:fhNo(agoMD(23),'83601924'),sy3:fhNo(agoMD(19),'47250891'),sy4:fhNo(agoMD(5),'62938473'),sy5:fhNo(agoMD(12),'35813624'),yh1:fhNo(agoMD(14),'39164071'),yh2:fhNo(agoMD(3),'76502912')};
const ORDERS=[
 {no:'SS2026070451170263',sc:'市实验一小',stu:'陈子昂',cls:'五(1)班',parent:'陈建国',claim:'已认领',src:'名册带出',style:'男生款',qty:1,needPhoto:true,photo:'PH-SY01-012770',vec:'VF-SY01-BOY-v3',unit:1500,total:1500,disc:0,due:1500,paid:0,payNo:'PM2026070430112087',payAt:'',deadline:'今日 14:32',status:'待支付',
  items:[{bg:'',free:false,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[['今日 14:02','提交办理','','']]},
 /* 窗内新增种子①：支付超时已取消（终态卡在默认近 30 天窗内非空） */
 {no:'SS2026080340112765',sc:'市实验一小',stu:'许安琪',cls:'二(1)班',parent:'许卫东',claim:'已认领',src:'名册带出',style:'女生款',qty:1,needPhoto:true,photo:'PH-SY01-021133',vec:'VF-SY01-GIRL-v3',unit:1500,total:1500,disc:0,due:1500,paid:0,payNo:'PM2026080319201133',payAt:'',deadline:agoMD(1,'19:50'),status:'已取消',cancelAt:agoMD(1,'19:51'),cancelType:'支付超时自动取消',
  items:[{bg:'',free:false,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(1,'19:51'),'已取消','超时未支付，已自动取消','gray'],[agoMD(1,'19:20'),'提交办理','','']]},
 {no:'SS2026070377284951',sc:'市实验一小',stu:'何雨珊',cls:'二(3)班',parent:'何志强',claim:'审核中',src:'审核中家长自填',style:'女生款',qty:1,needPhoto:true,photo:'PH-SY01-018443',vec:'VF-SY01-GIRL-v3',unit:1500,total:1500,disc:1500,due:0,paid:0,payNo:'',payAt:'',deadline:'',status:'待确认',
  items:[{bg:'1985450514678722301',free:true,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''}],refunds:[],
 /* 第一阶段隐藏：verify_* 流转事件为后续阶段，监护绑定申请提交行不落——恢复方式：在 flow 末尾重新插入 [agoMD(1,'09:10'),'监护绑定申请提交 · 身份核实中（核实通过后进入教师审核队列）','amber'] */
  flow:[[agoMD(1,'09:12'),'提交办理','首张免费，无需支付','']]},
 {no:'SS2026070163309125',sc:'城南外国语',stu:'李梓萌',cls:'一(2)班',parent:'罗美玲',claim:'核实失败',src:'审核中家长自填',style:'女生款',qty:2,needPhoto:true,photo:'PH-CN02-020981',vec:'VF-CN02-GIRL-v2',unit:1500,total:3000,disc:1500,due:1500,paid:1500,payNo:'PM2026070122408516',payAt:agoMD(3,'12:40'),deadline:agoMD(3,'13:06'),status:'待生产',
  items:[{bg:'2007358042765666101',free:true,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''},{bg:'2007358042765666102',free:false,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''}],refunds:[],
 /* 第一阶段隐藏：verify_* 流转事件为后续阶段，身份核实未通过与监护绑定申请提交两行不落（核实失败仍经认领状态列与消息承接）——恢复方式：重新插入 [agoMD(2,'16:20'),'身份核实未通过 · 订单停留，待家长与班主任沟通或取消办理','red']（行首）与 [agoMD(3,'12:34'),'监护绑定申请提交 · 身份核实中（核实通过后进入教师审核队列）','amber']（行尾） */
  flow:[[agoMD(3,'12:40'),'支付成功','实付 ¥15.00',''],[agoMD(3,'12:36'),'提交办理','','']]},
 {no:'SS2026070290417382',sc:'城南外国语',stu:'吴一诺',cls:'一(4)班',parent:'吴国栋',claim:'已认领',src:'名册带出',style:'女生款',qty:1,needPhoto:true,photo:'PH-CN02-007310',vec:'VF-CN02-GIRL-v2',unit:1500,total:1500,disc:0,due:1500,paid:1500,payNo:'PM2026070218804529',payAt:agoMD(2,'11:26'),deadline:agoMD(2,'11:52'),status:'待生产',
  items:[{bg:'2019909941813914501',free:false,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(2,'11:26'),'支付成功','实付 ¥15.00',''],[agoMD(2,'11:22'),'提交办理','','']]},
 /* 代理学校待生产种子（代理商端办理统计演示确认下单）：滨江二小 2 枚单，首枚免费 + 增办 1 枚付费 */
 {no:'SS2026071935520416',sc:'滨江二小',stu:'韩沐阳',cls:'二(2)班',parent:'韩立峰',claim:'已认领',src:'名册带出',style:'男生款',qty:2,needPhoto:false,photo:'',vec:'VF-BJ03-BOY-v1',unit:1500,total:3000,disc:1500,due:1500,paid:1500,payNo:'PM2026071935520418',payAt:todayHM(120),deadline:todayHM(98),status:'待生产',
  items:[{bg:'2034118852607731201',free:true,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''},{bg:'2034118852607731202',free:false,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[todayHM(120),'支付成功','实付 ¥15.00',''],[todayHM(124),'提交办理','','']]},
 /* 代理学校待生产种子（代理商端演示确认下单待办：最早一单待生产满 7 天才列入待办）：市实验一小首张免费单，待生产已满 7 天（约 9 天前审核通过）；上面滨江二小那单今天才待生产，不列入 */
 {no:'SS2026072147306815',sc:'市实验一小',stu:'孟子轩',cls:'三(1)班',parent:'孟庆华',claim:'已认领',src:'名册带出',style:'男生款',qty:1,needPhoto:true,photo:'PH-SY01-019276',vec:'VF-SY01-BOY-v3',unit:1500,total:1500,disc:1500,due:0,paid:0,payNo:'',payAt:'',deadline:'',status:'待生产',
  items:[{bg:'2035206617480392101',free:true,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(9,'10:20'),'审核通过','王慧（教职工）',''],[agoMD(10,'19:42'),'提交办理','首张免费，无需支付','']]},
 /* 直营学校待生产种子（运管端演示确认下单待办：直营学校最早一单待生产满 7 天才列入运管端待办）：城南外国语首张免费单，待生产已满 7 天（约 9 天前审核通过） */
 {no:'SS2026072436150927',sc:'城南外国语',stu:'邹明轩',cls:'三(2)班',parent:'邹海波',claim:'已认领',src:'名册带出',style:'男生款',qty:1,needPhoto:true,photo:'PH-CN02-021455',vec:'VF-CN02-BOY-v2',unit:1500,total:1500,disc:1500,due:0,paid:0,payNo:'',payAt:'',deadline:'',status:'待生产',
  items:[{bg:'2036410275938164101',free:true,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(9,'14:05'),'审核通过','于洛（运管）',''],[agoMD(10,'20:16'),'提交办理','首张免费，无需支付','']]},
 {no:'SS2026062812083456',sc:'城南外国语',stu:'郑凯文',cls:'四(1)班',parent:'郑丽华',claim:'已认领',src:'名册带出',style:'男生款',qty:2,needPhoto:true,photo:'PH-CN02-001204',vec:'VF-CN02-BOY-v2',unit:1500,total:3000,disc:0,due:3000,paid:3000,payNo:'PM2026062833107765',payAt:agoMD(7,'19:05'),deadline:agoMD(7,'19:31'),status:'生产中',batch:BATCH_NO.cn1,prodAt:agoMD(4,'09:00'),
  items:[{bg:'1985809663573516901',free:false,unit:1500,epc:'0B86D3F5A2C97E14',st:'随主单推进',vAt:'',rf:''},{bg:'1985809663573516902',free:false,unit:1500,epc:'0B86D3F5A2C97E15',st:'随主单推进',vAt:'',rf:'RO2026070490112358'}],refunds:['RO2026070490112358'],
  flow:[['今日 10:12','发起退款','部分退款 1 枚（徽面局部脱漆），¥15.00 将于 1–3 个工作日原路退回，退款单编号 RO2026070490112358','amber'],[agoMD(4,'09:00'),'提交生产','批次 '+BATCH_NO.cn1,''],[agoMD(7,'19:05'),'支付成功','实付 ¥30.00',''],[agoMD(7,'19:01'),'提交办理','','']]},
 /* 代理商退款申请种子①（已通过并到账）：2 枚单生产中，家长多订一枚，代理商申请退第 2 枚、运管审核通过后原路退回。
    申请、审核、退款单与到账均由退款申请回放生成（raSeed 第一条），本单种子只到「提交生产」 */
 {no:'SS2026072088412563',sc:'滨江二小',stu:'唐若溪',cls:'三(3)班',parent:'唐志明',claim:'已认领',src:'名册带出',style:'女生款',qty:2,needPhoto:false,photo:'',vec:'VF-BJ03-GIRL-v1',unit:1500,total:3000,disc:0,due:3000,paid:3000,payNo:'PM2026072061827340',payAt:agoMD(12,'20:06'),deadline:agoMD(12,'20:30'),status:'生产中',batch:BATCH_NO.bj4,prodAt:agoMD(6,'09:00'),
  items:[{bg:'2031467720958814201',free:false,unit:1500,epc:'C41B7E08D93A2F51',st:'随主单推进',vAt:'',rf:''},{bg:'2031467720958814202',free:false,unit:1500,epc:'C41B7E08D93A2F52',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(6,'09:00'),'提交生产','批次 '+BATCH_NO.bj4,''],[agoMD(12,'20:06'),'支付成功','实付 ¥30.00',''],[agoMD(12,'20:02'),'提交办理','','']]},
 /* 代理商零元回收作废申请演示种子：¥0 首枚免费单（1 枚，免支付）已提交生产，与唐若溪单同批次（BATCH_NO.bj4，EPC 同批连号）。
    提交生产前这类单走「取消办理」，提交生产后改走「申请退款」：只有一枚免费枚，申请金额恒为零元；
    运管审核通过即创建零元退款单并立即生效，生产中在关单门槛内，办理记录转已取消、首枚免费额度释放。
    与沈亦航单（含付费枚、只勾免费枚，通过后办理记录状态不变）构成对照 */
 {no:'SS2026072090536128',sc:'滨江二小',stu:'尹书瑶',cls:'一(1)班',parent:'尹国华',claim:'已认领',src:'名册带出',style:'女生款',qty:1,needPhoto:false,photo:'',vec:'VF-BJ03-GIRL-v1',unit:1500,total:1500,disc:1500,due:0,paid:0,payNo:'',payAt:'',deadline:'',status:'生产中',batch:BATCH_NO.bj4,prodAt:agoMD(6,'09:00'),
  items:[{bg:'2031502385417062101',free:true,unit:1500,epc:'C41B7E08D93A2F53',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(6,'09:00'),'提交生产','批次 '+BATCH_NO.bj4,''],[agoMD(11,'18:34'),'提交办理','首张免费，无需支付','']]},
 {no:'SS2026062940017653',sc:'市实验一小',stu:'冯诗涵',cls:'六(1)班',parent:'冯军',claim:'已认领',src:'名册带出',style:'女生款',qty:1,needPhoto:true,photo:'PH-SY01-009882',vec:'VF-SY01-GIRL-v3',unit:1500,total:1500,disc:0,due:1500,paid:1500,payNo:'PM2026062940017658',payAt:agoMD(6,'10:14'),deadline:agoMD(6,'10:40'),status:'生产中',reviewer:'王慧（教职工）',reviewedAt:agoMD(6,'15:02'),batch:BATCH_NO.sy4,prodAt:agoMD(5,'09:30'),
  items:[{bg:'1945036337349342701',free:false,unit:1500,epc:'6F1E88B24A05D9C7',st:'随主单推进',vAt:'',rf:'RO2026070218876209'}],refunds:['RO2026070218876209'],
  flow:[[agoMD(3,'15:44'),'退款转人工','渠道退款关闭（用户账户异常）· 退款单转人工处理，退款单编号 RO2026070218876209','red'],[agoMD(3,'15:30'),'发起退款','全额退款（矢量文件版式错误，无法制作），¥15.00 将于 1–3 个工作日原路退回，退款单编号 RO2026070218876209','amber'],[agoMD(5,'09:30'),'提交生产','批次 '+BATCH_NO.sy4,''],[agoMD(6,'15:02'),'审核通过','王慧（教职工）',''],[agoMD(6,'10:14'),'支付成功','实付 ¥15.00',''],[agoMD(6,'10:10'),'提交办理','','']]},
 {no:'SS2026062144560913',sc:'滨江二小',stu:'孙可欣',cls:'二(1)班',parent:'孙志成',claim:'已认领',src:'名册带出',style:'女生款',qty:1,needPhoto:false,photo:'',vec:'VF-BJ03-GIRL-v1',unit:1500,total:1500,disc:0,due:1500,paid:1500,payNo:'PM2026062147720981',payAt:agoMD(14,'08:55'),deadline:agoMD(14,'09:21'),status:'已寄出',batch:BATCH_NO.bj2,prodAt:agoMD(11,'09:00'),shipNo:'LG2026070200087',shipAt:agoMD(2,'15:40'),
  items:[{bg:'1954056484777584301',free:false,unit:1500,epc:'5F2A9C0E7B41D613',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(2,'15:40'),'已寄出','物流单 LG2026070200087（批次寄校）',''],[agoMD(11,'09:00'),'提交生产','批次 '+BATCH_NO.bj2,''],[agoMD(14,'08:55'),'支付成功','实付 ¥15.00',''],[agoMD(14,'08:51'),'提交办理','','']]},
 {no:'SS2026061520871345',sc:'滨江二小',stu:'高梓睿',cls:'三(4)班',parent:'高秀兰',claim:'已认领',src:'名册带出',style:'男生款',qty:1,needPhoto:false,photo:'',vec:'VF-BJ03-BOY-v1',unit:1500,total:1500,disc:0,due:1500,paid:1500,payNo:'PM2026061509912734',payAt:agoMD(20,'17:23'),deadline:agoMD(20,'17:49'),status:'已到校',batch:BATCH_NO.bj1,prodAt:agoMD(17,'09:00'),shipNo:'LG2026062800031',shipAt:agoMD(7,'10:10'),arrAt:agoMD(5,'09:20'),
  items:[{bg:'2009700957638425501',free:false,unit:1500,epc:'E3B10F76C92A4A0B',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(5,'09:20'),'已到校','物流妥投签收（签收即到校，级联整批主单）',''],[agoMD(7,'10:10'),'已寄出','物流单 LG2026062800031（批次寄校）',''],[agoMD(17,'09:00'),'提交生产','批次 '+BATCH_NO.bj1,''],[agoMD(20,'17:23'),'支付成功','实付 ¥15.00',''],[agoMD(20,'17:20'),'提交办理','','']]},
 /* 窗内新增种子②：全流程走完的已完成单（无照片版式校，创建到启用均在近 30 天内）。
    本次迭代改为「家长人工确认收货即完结」示例：确认收货（人工）当刻整单转已完成——「已完成」行附注仅「本次办理完成」、
    触发事实由同时刻的「家长确认收货」行承载；3 分钟后的扫码核验仅枚级启用（vAt 落校徽明细、不落主单流转行——已完结记录不再追加流转行） */
 {no:'SS2026071946102387',sc:'滨江二小',stu:'杜俊熙',cls:'四(2)班',parent:'杜春梅',claim:'已认领',src:'名册带出',style:'男生款',qty:1,needPhoto:false,photo:'',vec:'VF-BJ03-BOY-v1',unit:1500,total:1500,disc:0,due:1500,paid:1500,payNo:'PM2026071930517842',payAt:agoMD(16,'09:44'),deadline:agoMD(16,'10:06'),status:'已完成',batch:BATCH_NO.bj3,prodAt:agoMD(13,'09:00'),shipNo:'LG2026072600102',shipAt:agoMD(9,'10:20'),arrAt:agoMD(7,'09:30'),rcptAt:agoMD(6,'17:11'),rcptType:'家长人工确认',
  items:[{bg:'2022854579303172501',free:false,unit:1500,epc:'7D4A2E90F1B6C835',st:'已启用',vAt:agoMD(6,'17:15'),rf:''}],refunds:[],
  flow:[[agoMD(6,'17:11'),'已完成','本次办理完成',''],[agoMD(6,'17:11'),'家长确认收货','家长人工确认',''],[agoMD(7,'09:30'),'已到校','物流妥投签收（签收即到校，级联整批主单）',''],[agoMD(9,'10:20'),'已寄出','物流单 LG2026072600102（批次寄校）',''],[agoMD(13,'09:00'),'提交生产','批次 '+BATCH_NO.bj3,''],[agoMD(16,'09:44'),'支付成功','实付 ¥15.00',''],[agoMD(16,'09:40'),'提交办理','','']]},
 /* 到校 7 天自动确认收货种子：已到校后家长既未确认收货、也未扫码核验，到校满 7 天（动态日期恰为今日）系统自动确认收货、整单转已完成——
    确认方式落 rcptType 与「家长确认收货」行附注（「到校满 7 天自动确认」，与「家长人工确认」对称）；完结触发事实由紧邻的确认收货行承载，
    「已完成」行附注仅「本次办理完成」（与退款到账触发完结同构；家长端无独立确认收货行，同场景附注为「到校满 7 天自动确认收货，本次办理完成」）；
    徽未核验故枚状态为「待核验」（家长端仍可扫码核验启用，核验后转已启用、不回写已完结主单流转）；与杜俊熙单同批次寄校（BATCH_NO.bj3 / LG2026072600102，EPC 同批连号） */
 {no:'SS2026071952318064',sc:'滨江二小',stu:'蒋一帆',cls:'三(1)班',parent:'蒋涛',claim:'已认领',src:'名册带出',style:'男生款',qty:1,needPhoto:false,photo:'',vec:'VF-BJ03-BOY-v1',unit:1500,total:1500,disc:0,due:1500,paid:1500,payNo:'PM2026071938406125',payAt:agoMD(16,'20:12'),deadline:agoMD(16,'20:35'),status:'已完成',batch:BATCH_NO.bj3,prodAt:agoMD(13,'09:00'),shipNo:'LG2026072600102',shipAt:agoMD(9,'10:20'),arrAt:agoMD(7,'09:30'),rcptAt:'今日 09:30',rcptType:'到校满 7 天自动确认',
  items:[{bg:'2022854579303172502',free:false,unit:1500,epc:'7D4A2E90F1B6C836',st:'待核验',vAt:'',rf:''}],refunds:[],
  flow:[['今日 09:30','已完成','本次办理完成',''],['今日 09:30','家长确认收货','到校满 7 天自动确认',''],[agoMD(7,'09:30'),'已到校','物流妥投签收（签收即到校，级联整批主单）',''],[agoMD(9,'10:20'),'已寄出','物流单 LG2026072600102（批次寄校）',''],[agoMD(13,'09:00'),'提交生产','批次 '+BATCH_NO.bj3,''],[agoMD(16,'20:12'),'支付成功','实付 ¥15.00',''],[agoMD(16,'20:08'),'提交办理','','']]},
 /* 多枚逐枚启用种子：3 枚单家长逐枚扫码核验，部分启用 1/3 → 2/3，第 3 枚启用即整单转已完成（枚级终态，窗内动态日期）。
    家长未人工确认收货，三枚核验均落在到校 7 天窗内、由末枚核验完结（先于定时器），不落确认收货行、确认收货字段显示「无需确认」；
    原「首枚启用推定确认收货」口径已废止 */
 {no:'SS2026071652201473',sc:'市实验一小',stu:'周雨萱',cls:'五(3)班',parent:'周立新',claim:'已认领',src:'名册带出',style:'女生款',qty:3,needPhoto:true,photo:'PH-SY01-017265',vec:'VF-SY01-GIRL-v3',unit:1500,total:4500,disc:0,due:4500,paid:4500,payNo:'PM2026071640119253',payAt:agoMD(22,'19:22'),deadline:agoMD(22,'19:44'),status:'已完成',reviewer:'王慧（教职工）',reviewedAt:agoMD(21,'14:03'),batch:BATCH_NO.sy3,prodAt:agoMD(19,'09:00'),shipNo:'LG2026072300056',shipAt:agoMD(15,'16:40'),arrAt:agoMD(12,'09:25'),
  items:[{bg:'1965274193288010101',free:false,unit:1500,epc:'A9D42C7B08E5F131',st:'已启用',vAt:agoMD(11,'17:20'),rf:''},{bg:'1965274193288010102',free:false,unit:1500,epc:'A9D42C7B08E5F132',st:'已启用',vAt:agoMD(8,'07:35'),rf:''},{bg:'1965274193288010103',free:false,unit:1500,epc:'A9D42C7B08E5F133',st:'已启用',vAt:agoMD(6,'18:12'),rf:''}],refunds:[],
  flow:[[agoMD(6,'18:12'),'已完成','1965274193288010103 已核验启用，本次办理完成',''],[agoMD(8,'07:35'),'扫码核验启用','1965274193288010102 已核验启用 · 第 2 枚 · 部分启用 2/3',''],[agoMD(11,'17:20'),'扫码核验启用','1965274193288010101 已核验启用 · 第 1 枚 · 部分启用 1/3',''],[agoMD(12,'09:25'),'已到校','物流妥投签收（签收即到校，级联整批主单）',''],[agoMD(15,'16:40'),'已寄出','物流单 LG2026072300056（批次寄校）',''],[agoMD(19,'09:00'),'提交生产','批次 '+BATCH_NO.sy3,''],[agoMD(21,'14:03'),'审核通过','王慧（教职工）',''],[agoMD(22,'19:22'),'支付成功','实付 ¥45.00',''],[agoMD(22,'19:18'),'提交办理','','']]},
 /* 零元退款演示种子：2 枚单（首枚免费 + 增办 1 枚付费，实付 ¥15.00），已到校待发放，免费那枚徽面有瑕疵。
    单独成批生产（BATCH_NO.sy5，一个批次只对应一张物流单），整批寄校（LG2026080500184），到校在 7 天自动确认窗口内——
    确认收货字段「未确认（到校满 7 天自动确认）」预告与到校时间自洽。
    演示路径：发起退款 → 仅勾第 1 枚（免费枚）→ 确认按钮变「确认回收作废（零元）」→ 提交即创建零元退款单并立即生效
    （无退款流水、不改支付单渠道交易状态）→ 该枚作废停用、首枚免费额度释放、主单保持已到校（已到校在关单门槛外，
    且仍有 1 枚付费枚未退）。改造前此路不通：仅勾免费枚无可退金额、按钮禁用，只能连付费枚一起退——把好的那枚也退掉 */
 {no:'SS2026072265913047',sc:'市实验一小',stu:'沈亦航',cls:'二(1)班',parent:'沈建国',claim:'已认领',src:'名册带出',style:'男生款',qty:2,needPhoto:true,photo:'PH-SY01-018330',vec:'VF-SY01-BOY-v3',unit:1500,total:3000,disc:1500,due:1500,paid:1500,payNo:'PM2026072281046532',payAt:agoMD(22,'10:15'),deadline:agoMD(22,'10:41'),status:'已到校',reviewer:'王慧（教职工）',reviewedAt:agoMD(21,'14:03'),batch:BATCH_NO.sy5,prodAt:agoMD(12,'09:00'),shipNo:'LG2026080500184',shipAt:agoMD(4,'16:10'),arrAt:agoMD(2,'09:15'),
  items:[{bg:'1965274193288010104',free:true,unit:1500,epc:'3C7E91A05B2D4F61',st:'随主单推进',vAt:'',rf:''},{bg:'1965274193288010105',free:false,unit:1500,epc:'3C7E91A05B2D4F62',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(2,'09:15'),'已到校','物流妥投签收（签收即到校）',''],[agoMD(4,'16:10'),'已寄出','物流单 LG2026080500184（批次寄校）',''],[agoMD(12,'09:00'),'提交生产','批次 '+BATCH_NO.sy5,''],[agoMD(21,'14:03'),'审核通过','王慧（教职工）',''],[agoMD(22,'10:15'),'支付成功','实付 ¥15.00',''],[agoMD(22,'10:11'),'提交办理','','']]},
 {no:'SS2026061008834712',sc:'市实验一小',stu:'罗一鸣',cls:'四(3)班',parent:'罗建军',claim:'已认领',src:'名册带出',style:'男生款',qty:3,needPhoto:true,photo:'PH-SY01-006219',vec:'VF-SY01-BOY-v3',unit:1500,total:4500,disc:0,due:4500,paid:4500,payNo:'PM2026061050328816',payAt:agoMD(25,'20:31'),deadline:agoMD(25,'20:55'),status:'部分启用',reviewer:'于洛（运管）',reviewedAt:agoMD(24,'08:30'),batch:BATCH_NO.sy2,prodAt:agoMD(23,'09:00'),shipNo:'LG2026061800125',shipAt:agoMD(17,'16:20'),arrAt:agoMD(6,'09:12'),
  items:[{bg:'2005752785765592901',free:false,unit:1500,epc:'52C8E19A4D07B6ED',st:'已启用',vAt:agoMD(5,'19:06'),rf:''},{bg:'2005752785765592902',free:false,unit:1500,epc:'52C8E19A4D07B6EE',st:'已退款',vAt:'',rf:'RO2026063041220986'},{bg:'2005752785765592903',free:false,unit:1500,epc:'52C8E19A4D07B6EF',st:'随主单推进',vAt:'',rf:''}],refunds:['RO2026063041220986'],
  flow:[[agoMD(3,'09:14'),'退款到账','¥15.00 已原路退回，退款单编号 RO2026063041220986',''],[agoMD(4,'17:02'),'发起退款','部分退款 1 枚（徽面瑕疵），¥15.00 将于 1–3 个工作日原路退回，退款单编号 RO2026063041220986','amber'],[agoMD(5,'19:06'),'扫码核验启用','2005752785765592901 已核验启用 · 第 1 枚 · 部分启用 1/2',''],[agoMD(6,'09:12'),'已到校','物流妥投签收（签收即到校，级联整批主单）',''],[agoMD(17,'16:20'),'已寄出','物流单 LG2026061800125（批次寄校）',''],[agoMD(23,'09:00'),'提交生产','批次 '+BATCH_NO.sy2,''],[agoMD(24,'08:30'),'审核通过','于洛（运管）',''],[agoMD(25,'20:31'),'支付成功','实付 ¥45.00',''],[agoMD(25,'20:25'),'提交办理','','']]},
 {no:'SS2026061230518246',sc:'市实验一小',stu:'林晓乐',cls:'三(2)班',parent:'苏婉晴',claim:'已认领',src:'名册带出',style:'男生款',qty:1,needPhoto:true,photo:'PH-SY01-004120',vec:'VF-SY01-BOY-v3',unit:1500,total:1500,disc:0,due:1500,paid:1500,payNo:'PM2026061260918826',payAt:'06-12 20:15',deadline:'06-12 20:38',status:'已完成',reviewer:'王慧（教职工）',reviewedAt:'06-13 08:40',batch:BATCH_NO.sy1,prodAt:'06-15 10:00',shipNo:'LG2026061800124',shipAt:'06-18 16:20',arrAt:'06-21 09:35',
  items:[{bg:'1948841152412259101',free:false,unit:1500,epc:'52C8E19A4D07B3E1',st:'已启用',vAt:'06-21 18:05',rf:''}],refunds:[],
 /* 第一阶段隐藏：改单能力为后续阶段，「原支付单关闭」流转行随之隐藏——恢复方式：在下行 flow 的「支付成功」后重新插入 ['06-12 20:12','原支付单关闭','2 枚改 1 枚（改单换新）','gray'] */
  flow:[['06-21 18:05','已完成','1948841152412259101 已核验启用，本次办理完成',''],['06-21 09:35','已到校','物流妥投签收（签收即到校，级联整批主单）',''],['06-18 16:20','已寄出','物流单 LG2026061800124（批次寄校）',''],['06-15 10:00','提交生产','批次 '+BATCH_NO.sy1,''],['06-13 08:40','审核通过','王慧（教职工）',''],['06-12 20:15','支付成功','实付 ¥15.00',''],['06-12 20:08','提交办理','','']]},
 {no:'SS2026062655678201',sc:'城南外国语',stu:'张芷晴',cls:'五(2)班',parent:'张伟东',claim:'已认领',src:'名册带出',style:'女生款',qty:1,needPhoto:true,photo:'PH-CN02-015523',vec:'VF-CN02-GIRL-v2',unit:1500,total:1500,disc:0,due:1500,paid:0,payNo:'PM2026062671150442',payAt:'',deadline:'06-26 21:14',status:'已取消',cancelAt:'06-26 21:15',cancelType:'支付超时自动取消',
  items:[{bg:'',free:false,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[['06-26 21:15','已取消','超时未支付，已自动取消','gray'],['06-26 20:44','提交办理','','']]},
 /* 免费单家长自主取消：¥0 首枚免费单免支付直落待确认，家长提交生产前自助取消——无款可退，取消即刻生效关单
    （无退款链路、不产生退款单，与运管代取消同一路径；附注按 PRD 16.8 已取消行家长自主取消场景落「家长自主取消（提交生产前）」，
    无款可退口径由场景自明、不入附注），首枚免费额度同步释放（额度表事实、不落流转行）；
    与陈梓睿单（已付款家长自主取消、退款到账才关单）构成免费 / 付费对照 */
 {no:'SS2026062470315826',sc:'滨江二小',stu:'袁思齐',cls:'二(4)班',parent:'袁海涛',claim:'已认领',src:'名册带出',style:'男生款',qty:1,needPhoto:false,photo:'',vec:'VF-BJ03-BOY-v1',unit:1500,total:1500,disc:1500,due:0,paid:0,payNo:'',payAt:'',deadline:'',status:'已取消',cancelAt:'06-25 08:47',cancelType:'家长自主取消',
  items:[{bg:'2002160242484596201',free:true,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[['06-25 08:47','已取消','家长自主取消（提交生产前）','gray'],['06-24 19:02','提交办理','首张免费，无需支付','']]},
 {no:'SS2026062239106584',sc:'滨江二小',stu:'陈梓睿',cls:'一(2)班',parent:'陈丽',claim:'已认领',src:'名册带出',style:'男生款',qty:2,needPhoto:false,photo:'',vec:'VF-BJ03-BOY-v1',unit:1500,total:3000,disc:1500,due:1500,paid:1500,payNo:'PM2026062225873109',payAt:'06-22 12:10',deadline:'06-22 12:33',status:'已取消',cancelAt:'06-23 10:22',cancelType:'家长自主取消',
  items:[{bg:'1952042545042910601',free:true,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:'RO2026062360915237'},{bg:'1952042545042910602',free:false,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:'RO2026062360915237'}],refunds:['RO2026062360915237'],
  /* 已付款单取消：取消动作只落「发起退款」行、订单保持原状态，退款到账回调时才落「已取消」行并关单（与运管全额退款同一口径；倒序展示故已取消行在最上） */
  flow:[['06-23 10:22','已取消','全部商品退款成功 · 办理记录转已取消（家长自主取消，提交生产前发起）','gray'],['06-23 10:22','退款到账','¥15.00 已原路退回，退款单编号 RO2026062360915237',''],['06-23 10:20','发起退款','家长自主取消（提交生产前）· 全额退款 ¥15.00，将于 1–3 个工作日原路退回，退款单编号 RO2026062360915237','amber'],['06-22 12:10','支付成功','实付 ¥15.00',''],['06-22 12:05','提交办理','','']]},
 /* 第一阶段隐藏：差错单对账自愈链路为后续阶段（recon_error 不落流转记录、系统自动退回不启用），黄启铭差错单演示链整体隐藏——恢复方式：解除本单及关联支付单 PM2026061981234570、退款单 RO2026062002231847、退款流水 RT2026062009315580、两条操作日志的注释 */
 /* {no:'SS2026061947003156',sc:'滨江二小',stu:'黄启铭',cls:'五(3)班',parent:'黄志远',claim:'已认领',src:'名册带出',style:'男生款',qty:1,needPhoto:false,photo:'',vec:'VF-BJ03-BOY-v1',unit:1500,total:1500,disc:0,due:1500,paid:1500,payNo:'PM2026061981234570',payAt:'06-19 21:02',deadline:'06-19 21:01',status:'已取消',cancelAt:'06-19 21:02',cancelType:'支付超时自动取消', */
 /* items:[{bg:'',free:false,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:'RO2026062002231847'}],refunds:['RO2026062002231847'], */
 /* flow:[['06-20 09:03','退款到账','¥15.00 已自动退回，退款单编号 RO2026062002231847',''],['06-20 09:00','差错单发现','日终对账发现差错单（渠道已支付、本地已取消）· 不复活订单，自动生成退款单原路退回','red'],['06-19 21:02','差错单发现','渠道支付成功回调到达（延迟）· 订单已取消','red'],['06-19 21:02','已取消','超时未支付，已自动取消','gray'],['06-19 20:31','提交办理','','']]}, */
 {no:'SS2026061428810369',sc:'城南外国语',stu:'宋佳霖',cls:'二(2)班',parent:'宋海燕',claim:'已认领',src:'名册带出',style:'女生款',qty:1,needPhoto:true,photo:'PH-CN02-011870',vec:'VF-CN02-GIRL-v2',unit:1500,total:1500,disc:0,due:1500,paid:1500,payNo:'PM2026061462093318',payAt:'06-14 15:47',deadline:'06-14 16:12',status:'待生产',
  items:[{bg:'2020448879466794401',free:false,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:'RO2026061533018472'}],refunds:['RO2026061533018472'],
  /* 退款转线下未到账即未关单：订单保持原状态（待生产、已被取消请求冻结不再推进生产），线下退款完成或重新发起的退款到账时才转已取消——
     退款关闭不自动改办理记录状态（客服仍可对本单再次发起退款） */
  flow:[['07-01 10:30','退款转线下','无法原路退回（收款账户注销）· 退款单置退款关闭，转线下退款，退款单编号 RO2026061533018472','red'],['06-15 09:40','发起退款','家长自主取消（提交生产前）· 全额退款 ¥15.00，将于 1–3 个工作日原路退回，退款单编号 RO2026061533018472','amber'],['06-14 15:47','支付成功','实付 ¥15.00',''],['06-14 15:42','提交办理','','']]},
 /* 第二家代理商（远航智教科技有限公司，代理运河实验学校、鉴湖小学）的演示种子：运管端办理明细、办理统计、结算明细、提现审核多代理商演示用；
    两单同批寄校后完成（家长人工确认 / 到校满 7 天自动确认）、一单逐枚核验完成、一单生产中、一单待生产、一单首枚免费待确认 */
 {no:'SS2026072531208846',sc:'运河实验学校',stu:'陆子墨',cls:'二(1)班',parent:'陆建平',claim:'已认领',src:'名册带出',style:'男生款',qty:2,needPhoto:false,photo:'',vec:'VF-YH05-BOY-v1',unit:1500,total:3000,disc:1500,due:1500,paid:1500,payNo:'PM2026072531208851',payAt:agoMD(18,'20:16'),deadline:agoMD(18,'20:38'),status:'已完成',batch:BATCH_NO.yh1,prodAt:agoMD(14,'09:00'),shipNo:'LG2026080100211',shipAt:agoMD(10,'10:30'),arrAt:agoMD(8,'09:40'),rcptAt:agoMD(7,'17:30'),rcptType:'家长人工确认',
  items:[{bg:'2041638827105593301',free:true,unit:1500,epc:'A3C51E07D29B4F60',st:'已启用',vAt:agoMD(7,'17:35'),rf:''},{bg:'2041638827105593302',free:false,unit:1500,epc:'A3C51E07D29B4F61',st:'已启用',vAt:agoMD(7,'17:36'),rf:''}],refunds:[],
  flow:[[agoMD(7,'17:30'),'已完成','本次办理完成',''],[agoMD(7,'17:30'),'家长确认收货','家长人工确认',''],[agoMD(8,'09:40'),'已到校','物流妥投签收（签收即到校，级联整批主单）',''],[agoMD(10,'10:30'),'已寄出','物流单 LG2026080100211（批次寄校）',''],[agoMD(14,'09:00'),'提交生产','批次 '+BATCH_NO.yh1,''],[agoMD(18,'20:16'),'支付成功','实付 ¥15.00',''],[agoMD(18,'20:12'),'提交办理','','']]},
 {no:'SS2026072566310479',sc:'运河实验学校',stu:'方语桐',cls:'一(3)班',parent:'方晓燕',claim:'已认领',src:'名册带出',style:'女生款',qty:1,needPhoto:false,photo:'',vec:'VF-YH05-GIRL-v1',unit:1500,total:1500,disc:0,due:1500,paid:1500,payNo:'PM2026072566310482',payAt:agoMD(17,'19:05'),deadline:agoMD(17,'19:27'),status:'已完成',batch:BATCH_NO.yh1,prodAt:agoMD(14,'09:00'),shipNo:'LG2026080100211',shipAt:agoMD(10,'10:30'),arrAt:agoMD(8,'09:40'),rcptAt:agoMD(1,'09:40'),rcptType:'到校满 7 天自动确认',
  items:[{bg:'2041638827105593401',free:false,unit:1500,epc:'A3C51E07D29B4F62',st:'待核验',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(1,'09:40'),'已完成','本次办理完成',''],[agoMD(1,'09:40'),'家长确认收货','到校满 7 天自动确认',''],[agoMD(8,'09:40'),'已到校','物流妥投签收（签收即到校，级联整批主单）',''],[agoMD(10,'10:30'),'已寄出','物流单 LG2026080100211（批次寄校）',''],[agoMD(14,'09:00'),'提交生产','批次 '+BATCH_NO.yh1,''],[agoMD(17,'19:05'),'支付成功','实付 ¥15.00',''],[agoMD(17,'19:01'),'提交办理','','']]},
 {no:'SS2026080982145530',sc:'运河实验学校',stu:'钱一鸣',cls:'三(2)班',parent:'钱国良',claim:'已认领',src:'名册带出',style:'男生款',qty:1,needPhoto:false,photo:'',vec:'VF-YH05-BOY-v1',unit:1500,total:1500,disc:0,due:1500,paid:1500,payNo:'PM2026080982145536',payAt:agoMD(6,'12:48'),deadline:agoMD(6,'13:10'),status:'生产中',batch:BATCH_NO.yh2,prodAt:agoMD(3,'09:00'),
  items:[{bg:'2047720391846625101',free:false,unit:1500,epc:'B7E20C94A15D3F18',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(3,'09:00'),'提交生产','批次 '+BATCH_NO.yh2,''],[agoMD(6,'12:48'),'支付成功','实付 ¥15.00',''],[agoMD(6,'12:44'),'提交办理','','']]},
 {no:'SS2026080617729054',sc:'鉴湖小学',stu:'孔欣然',cls:'四(1)班',parent:'孔德明',claim:'已认领',src:'名册带出',style:'女生款',qty:3,needPhoto:true,photo:'PH-JH07-010452',vec:'VF-JH07-GIRL-v2',unit:1500,total:4500,disc:0,due:4500,paid:4500,payNo:'PM2026080617729061',payAt:agoMD(20,'19:36'),deadline:agoMD(20,'19:58'),status:'已完成',batch:BATCH_NO.jh1,prodAt:agoMD(15,'09:00'),shipNo:'LG2026080300158',shipAt:agoMD(11,'15:30'),arrAt:agoMD(9,'09:50'),
  items:[{bg:'2044519963027781101',free:false,unit:1500,epc:'C9184F2E6B07D3A1',st:'已启用',vAt:agoMD(9,'16:40'),rf:''},{bg:'2044519963027781102',free:false,unit:1500,epc:'C9184F2E6B07D3A2',st:'已启用',vAt:agoMD(7,'07:50'),rf:''},{bg:'2044519963027781103',free:false,unit:1500,epc:'C9184F2E6B07D3A3',st:'已启用',vAt:agoMD(4,'18:20'),rf:''}],refunds:[],
  flow:[[agoMD(4,'18:20'),'已完成','2044519963027781103 已核验启用，本次办理完成',''],[agoMD(7,'07:50'),'扫码核验启用','2044519963027781102 已核验启用 · 第 2 枚 · 部分启用 2/3',''],[agoMD(9,'16:40'),'扫码核验启用','2044519963027781101 已核验启用 · 第 1 枚 · 部分启用 1/3',''],[agoMD(9,'09:50'),'已到校','物流妥投签收（签收即到校，级联整批主单）',''],[agoMD(11,'15:30'),'已寄出','物流单 LG2026080300158（批次寄校）',''],[agoMD(15,'09:00'),'提交生产','批次 '+BATCH_NO.jh1,''],[agoMD(20,'19:36'),'支付成功','实付 ¥45.00',''],[agoMD(20,'19:32'),'提交办理','','']]},
 {no:'SS2026081045863192',sc:'鉴湖小学',stu:'姚思远',cls:'五(3)班',parent:'姚建新',claim:'已认领',src:'名册带出',style:'男生款',qty:1,needPhoto:true,photo:'PH-JH07-018306',vec:'VF-JH07-BOY-v2',unit:1500,total:1500,disc:0,due:1500,paid:1500,payNo:'PM2026081045863197',payAt:agoMD(2,'08:22'),deadline:agoMD(2,'08:44'),status:'待生产',
  items:[{bg:'2048863310927754101',free:false,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(2,'08:22'),'支付成功','实付 ¥15.00',''],[agoMD(2,'08:18'),'提交办理','','']]},
 {no:'SS2026081120486637',sc:'鉴湖小学',stu:'邵宇航',cls:'二(2)班',parent:'邵丽',claim:'已认领',src:'名册带出',style:'男生款',qty:1,needPhoto:true,photo:'PH-JH07-007719',vec:'VF-JH07-BOY-v2',unit:1500,total:1500,disc:1500,due:0,paid:0,payNo:'',payAt:'',deadline:'',status:'待确认',
  items:[{bg:'2049871236604415201',free:true,unit:1500,epc:'',st:'随主单推进',vAt:'',rf:''}],refunds:[],
  flow:[[agoMD(1,'07:56'),'提交办理','首张免费，无需支付','']]}
];
const PAYS=[
 /* 第一阶段隐藏：改单能力为后续阶段，改单旧支付单随之隐藏（「已关闭」状态由超时关单种子 PM2026080319201133 / PM2026062671150442 演示）——恢复方式：解除下行注释 */
 /* {no:'PM2026061241108733',orderNo:'SS2026061230518246',sc:'市实验一小',payer:'苏婉晴',amt:3000,st:'已取消',trade:'已关闭',prepay:'wx1220081130229…',tx:'',created:'06-12 20:08',paidAt:'',cancelAt:'06-12 20:12',updated:'06-12 20:12',remark:'家长改数量（2 枚改 1 枚）：旧单关闭、新开支付单（微信同一商户订单号不允许变更金额）'}, */
 {no:'PM2026061260918826',orderNo:'SS2026061230518246',sc:'市实验一小',payer:'苏婉晴',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx1220141530944…',tx:'4200002206202606125501330872',created:'06-12 20:14',paidAt:'06-12 20:15',cancelAt:'',updated:'06-12 20:15'},
 {no:'PM2026070430112087',orderNo:'SS2026070451170263',sc:'市实验一小',payer:'陈建国',amt:1500,st:'待支付',trade:'未支付',prepay:'wx0414023390211…',tx:'',created:'今日 14:02',paidAt:'',cancelAt:'',updated:'今日 14:02'},
 /* 窗内新增种子对应支付单：许安琪超时关闭 / 杜俊熙已完成 */
 {no:'PM2026080319201133',orderNo:'SS2026080340112765',sc:'市实验一小',payer:'许卫东',amt:1500,st:'已取消',trade:'已关闭',prepay:'wx0319200448121…',tx:'',created:agoMD(1,'19:20'),paidAt:'',cancelAt:agoMD(1,'19:51'),updated:agoMD(1,'19:51'),remark:'支付超时：渠道关单成功后本地关闭'},
 {no:'PM2026071930517842',orderNo:'SS2026071946102387',sc:'滨江二小',payer:'杜春梅',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx1909400273356…',tx:'4200002206202607193051784211',created:agoMD(16,'09:40'),paidAt:agoMD(16,'09:44'),cancelAt:'',updated:agoMD(16,'09:44')},
 {no:'PM2026071938406125',orderNo:'SS2026071952318064',sc:'滨江二小',payer:'蒋涛',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx1920081574429…',tx:'4200002206202607193840612508',created:agoMD(16,'20:08'),paidAt:agoMD(16,'20:12'),cancelAt:'',updated:agoMD(16,'20:12')},
 {no:'PM2026071640119253',orderNo:'SS2026071652201473',sc:'市实验一小',payer:'周立新',amt:4500,st:'已完成',trade:'支付成功',prepay:'wx1619180412775…',tx:'4200002206202607164011925377',created:agoMD(22,'19:18'),paidAt:agoMD(22,'19:22'),cancelAt:'',updated:agoMD(22,'19:22')},
 /* 零元退款演示单的支付单：2 枚 ¥30.00 抵扣首枚免费 ¥15.00，实付 ¥15.00。免费枚被零元退款回收时本单不动
    （无资金动作，渠道交易状态不转「转入退款」） */
 {no:'PM2026072281046532',orderNo:'SS2026072265913047',sc:'市实验一小',payer:'沈建国',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx2210110856341…',tx:'4200002206202607228104653291',created:agoMD(22,'10:11'),paidAt:agoMD(22,'10:15'),cancelAt:'',updated:agoMD(22,'10:15')},
 {no:'PM2026070122408516',orderNo:'SS2026070163309125',sc:'城南外国语',payer:'罗美玲',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx0112361208853…',tx:'4200002206202607012240851633',created:agoMD(3,'12:36'),paidAt:agoMD(3,'12:40'),cancelAt:'',updated:agoMD(3,'12:40')},
 {no:'PM2026071935520418',orderNo:'SS2026071935520416',sc:'滨江二小',payer:'韩立峰',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx0319203385512…',tx:'4200002206202607193552041833',created:todayHM(124),paidAt:todayHM(120),cancelAt:'',updated:todayHM(120)},
 {no:'PM2026070218804529',orderNo:'SS2026070290417382',sc:'城南外国语',payer:'吴国栋',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx0211220476091…',tx:'4200002206202607021880452977',created:agoMD(2,'11:22'),paidAt:agoMD(2,'11:26'),cancelAt:'',updated:agoMD(2,'11:26')},
 {no:'PM2026062833107765',orderNo:'SS2026062812083456',sc:'城南外国语',payer:'郑丽华',amt:3000,st:'已完成',trade:'转入退款',prepay:'wx2819010388120…',tx:'4200002206202606283310776529',created:agoMD(7,'19:01'),paidAt:agoMD(7,'19:05'),cancelAt:'',updated:'今日 10:12',remark:'部分退款 1 枚受理中，尚未到账，退款进度见退款单'},
 {no:'PM2026062147720981',orderNo:'SS2026062144560913',sc:'滨江二小',payer:'孙志成',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx2108512203674…',tx:'4200002206202606214772098106',created:agoMD(14,'08:51'),paidAt:agoMD(14,'08:55'),cancelAt:'',updated:agoMD(14,'08:55')},
 {no:'PM2026061509912734',orderNo:'SS2026061520871345',sc:'滨江二小',payer:'高秀兰',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx1517203309112…',tx:'4200002206202606150991273468',created:agoMD(20,'17:20'),paidAt:agoMD(20,'17:23'),cancelAt:'',updated:agoMD(20,'17:23')},
 {no:'PM2026061050328816',orderNo:'SS2026061008834712',sc:'市实验一小',payer:'罗建军',amt:4500,st:'已退款',trade:'转入退款',prepay:'wx1020251104473…',tx:'4200002206202606105032881609',created:agoMD(25,'20:25'),paidAt:agoMD(25,'20:31'),cancelAt:'',updated:agoMD(3,'09:14')},
 {no:'PM2026072061827340',orderNo:'SS2026072088412563',sc:'滨江二小',payer:'唐志明',amt:3000,st:'已完成',trade:'支付成功',prepay:'wx2020021184530…',tx:'4200002206202607206182734015',created:agoMD(12,'20:02'),paidAt:agoMD(12,'20:06'),cancelAt:'',updated:agoMD(12,'20:06')},
 {no:'PM2026062940017658',orderNo:'SS2026062940017653',sc:'市实验一小',payer:'冯军',amt:1500,st:'已完成',trade:'转入退款',prepay:'wx2910100255831…',tx:'4200002206202606294001765320',created:agoMD(6,'10:10'),paidAt:agoMD(6,'10:14'),cancelAt:'',updated:agoMD(2,'10:05'),remark:'全额退款执行中：当前流水异常，退款单转人工处理'},
 {no:'PM2026062671150442',orderNo:'SS2026062655678201',sc:'城南外国语',payer:'张伟东',amt:1500,st:'已取消',trade:'已关闭',prepay:'wx2620440917765…',tx:'',created:'06-26 20:44',paidAt:'',cancelAt:'06-26 21:15',updated:'06-26 21:15',remark:'支付超时：渠道关单成功后本地关闭'},
 {no:'PM2026062225873109',orderNo:'SS2026062239106584',sc:'滨江二小',payer:'陈丽',amt:1500,st:'已退款',trade:'转入退款',prepay:'wx2212051166301…',tx:'4200002206202606222587310955',created:'06-22 12:05',paidAt:'06-22 12:10',cancelAt:'',updated:'06-23 10:22',remark:'家长取消订单，全额退款已到账'},
 /* {no:'PM2026061981234570',orderNo:'SS2026061947003156',sc:'滨江二小',payer:'黄志远',amt:1500,st:'已退款',trade:'转入退款',prepay:'wx1920310856643…',tx:'4200002206202606198123457084',created:'06-19 20:31',paidAt:'06-19 21:02',cancelAt:'',updated:'06-20 09:03',remark:'超时关单后的异常入账（回调延迟）：不复活订单，已自动全额原路退回'}, */
 {no:'PM2026061462093318',orderNo:'SS2026061428810369',sc:'城南外国语',payer:'宋海燕',amt:1500,st:'已完成',trade:'转入退款',prepay:'wx1415420285537…',tx:'4200002206202606146209331812',created:'06-14 15:42',paidAt:'06-14 15:47',cancelAt:'',updated:'07-01 10:30',remark:'原路退回多次失败（收款账户注销），退款单已转线下处理'},
 /* 第二家代理商学校的支付单 */
 {no:'PM2026072531208851',orderNo:'SS2026072531208846',sc:'运河实验学校',payer:'陆建平',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx2520121633087…',tx:'4200002206202607253120885133',created:agoMD(18,'20:12'),paidAt:agoMD(18,'20:16'),cancelAt:'',updated:agoMD(18,'20:16')},
 {no:'PM2026072566310482',orderNo:'SS2026072566310479',sc:'运河实验学校',payer:'方晓燕',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx2519011207734…',tx:'4200002206202607256631048217',created:agoMD(17,'19:01'),paidAt:agoMD(17,'19:05'),cancelAt:'',updated:agoMD(17,'19:05')},
 {no:'PM2026080982145536',orderNo:'SS2026080982145530',sc:'运河实验学校',payer:'钱国良',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx0912440318826…',tx:'4200002206202608098214553642',created:agoMD(6,'12:44'),paidAt:agoMD(6,'12:48'),cancelAt:'',updated:agoMD(6,'12:48')},
 {no:'PM2026080617729061',orderNo:'SS2026080617729054',sc:'鉴湖小学',payer:'孔德明',amt:4500,st:'已完成',trade:'支付成功',prepay:'wx0619320574410…',tx:'4200002206202608061772906159',created:agoMD(20,'19:32'),paidAt:agoMD(20,'19:36'),cancelAt:'',updated:agoMD(20,'19:36')},
 {no:'PM2026081045863197',orderNo:'SS2026081045863192',sc:'鉴湖小学',payer:'姚建新',amt:1500,st:'已完成',trade:'支付成功',prepay:'wx1008180962251…',tx:'4200002206202608104586319704',created:agoMD(2,'08:18'),paidAt:agoMD(2,'08:22'),cancelAt:'',updated:agoMD(2,'08:22')}
];
const REFUNDS=[
 {no:'RO2026070490112358',orderNo:'SS2026062812083456',sc:'城南外国语',stu:'郑凯文',amt:1500,type:'运管部分',op:'ops_chen',note:'家长反馈其中一枚徽面局部脱漆，客服核实属实，退该枚',st:'退款中',initAt:'今日 10:12',okAt:'',
  items:[{bg:'1985809663573516902',free:false,unit:1500,epc:'0B86D3F5A2C97E15'}],txns:['RT2026070490601123']},
 {no:'RO2026063041220986',orderNo:'SS2026061008834712',sc:'市实验一小',stu:'罗一鸣',amt:1500,type:'运管部分',op:'ops_chen',note:'家长反馈其中一枚徽面瑕疵，客服核实属实，退该枚',st:'退款成功',initAt:agoMD(4,'17:02'),okAt:agoMD(3,'09:14'),
  items:[{bg:'2005752785765592902',free:false,unit:1500,epc:'52C8E19A4D07B6EE'}],txns:['RT2026063055873001']},
 {no:'RO2026070218876209',orderNo:'SS2026062940017653',sc:'市实验一小',stu:'冯诗涵',amt:1500,type:'运管全额',op:'ops_liu',note:'矢量文件版式错误无法制作，与家长电话确认全额退款；全部退款成功后办理单转已取消',st:'退款异常',initAt:agoMD(3,'15:30'),okAt:'',
  items:[{bg:'1945036337349342701',free:false,unit:1500,epc:'6F1E88B24A05D9C7'}],txns:['RT2026070271120903']},
 {no:'RO2026062360915237',orderNo:'SS2026062239106584',sc:'滨江二小',stu:'陈梓睿',amt:1500,type:'家长取消全额',op:'',note:'家长提交生产前自主取消，实付全额原路退回；退款成功后办理单转已取消，免费首枚额度同步释放',st:'退款成功',initAt:'06-23 10:20',okAt:'06-23 10:22',
  items:[{bg:'1952042545042910601',free:true,unit:1500,epc:'—'},{bg:'1952042545042910602',free:false,unit:1500,epc:'—'}],txns:['RT2026062310022856']},
 /* {no:'RO2026062002231847',orderNo:'SS2026061947003156',sc:'滨江二小',stu:'黄启铭',amt:1500,type:'系统自动退回',op:'',note:'日终对账差错单：渠道已支付、本地已取消（超时关单后回调延迟到达），自动全额原路退回',st:'退款成功',initAt:'06-20 09:00',okAt:'06-20 09:03', */
 /* items:[{bg:'—（未提交生产）',free:false,unit:1500,epc:'—'}],txns:['RT2026062009315580']}, */
 {no:'RO2026061533018472',orderNo:'SS2026061428810369',sc:'城南外国语',stu:'宋佳霖',amt:1500,type:'家长取消全额',op:'',note:'原路退回失败（收款账户注销），2026-07-01 人工判定无法原路退回，转线下退款 · 客服工单 CS-0630-118',st:'退款关闭',initAt:'06-15 09:40',okAt:'',closedAt:'07-01 10:30',
  items:[{bg:'2020448879466794401',free:false,unit:1500,epc:'—'}],txns:['RT2026061562208143']}
];
const RTXNS=[
 {no:'RT2026070490601123',wx:'50302206262026070490601123',refundNo:'RO2026070490112358',orderNo:'SS2026062812083456',payNo:'PM2026062833107765',payTx:'4200002206202606283310776529',ch:'wechat_jsapi',amt:1500,orderAmt:3000,reason:'徽面局部脱漆，运管部分退款',st:'退款中',acct:'AVAILABLE 可用余额',rchan:'ORIGINAL 原路退款',dest:'支付用户零钱',created:'今日 10:12',okAt:'',closedAt:'',fail:''},
 {no:'RT2026063055873001',wx:'50302206262026063055873001',refundNo:'RO2026063041220986',orderNo:'SS2026061008834712',payNo:'PM2026061050328816',payTx:'4200002206202606105032881609',ch:'wechat_jsapi',amt:1500,orderAmt:4500,reason:'徽面瑕疵，部分退款 1 枚',st:'退款成功',acct:'AVAILABLE 可用余额',rchan:'ORIGINAL 原路退款',dest:'支付用户零钱',created:agoMD(4,'17:02'),okAt:agoMD(3,'09:14'),closedAt:'',fail:''},
 {no:'RT2026070271120903',wx:'50302206262026070271120903',refundNo:'RO2026070218876209',orderNo:'SS2026062940017653',payNo:'PM2026062940017658',payTx:'4200002206202606294001765320',ch:'wechat_jsapi',amt:1500,orderAmt:1500,reason:'矢量文件版式错误，无法制作',st:'退款关闭',acct:'AVAILABLE 可用余额',rchan:'ORIGINAL 原路退款',dest:'—',created:agoMD(3,'15:30'),okAt:'',closedAt:agoMD(3,'15:44'),fail:'USER_ACCOUNT_ABNORMAL：退款请求受理失败，用户账户异常'},
 {no:'RT2026062310022856',wx:'50302206262026062310022856',refundNo:'RO2026062360915237',orderNo:'SS2026062239106584',payNo:'PM2026062225873109',payTx:'4200002206202606222587310955',ch:'wechat_jsapi',amt:1500,orderAmt:1500,reason:'家长取消办理，全额原路退回',st:'退款成功',acct:'AVAILABLE 可用余额',rchan:'ORIGINAL 原路退款',dest:'支付用户零钱',created:'06-23 10:20',okAt:'06-23 10:22',closedAt:'',fail:''},
 /* {no:'RT2026062009315580',wx:'50302206262026062009315580',refundNo:'RO2026062002231847',orderNo:'SS2026061947003156',payNo:'PM2026061981234570',payTx:'4200002206202606198123457084',ch:'wechat_jsapi',amt:1500,orderAmt:1500,reason:'超时关单后渠道入账，系统自动原路退回',st:'退款成功',acct:'AVAILABLE 可用余额',rchan:'ORIGINAL 原路退款',dest:'支付用户零钱',created:'06-20 09:00',okAt:'06-20 09:03',closedAt:'',fail:''}, */
 {no:'RT2026061562208143',wx:'50302206262026061562208143',refundNo:'RO2026061533018472',orderNo:'SS2026061428810369',payNo:'PM2026061462093318',payTx:'4200002206202606146209331812',ch:'wechat_jsapi',amt:1500,orderAmt:1500,reason:'家长取消办理，全额原路退回',st:'退款异常',acct:'AVAILABLE 可用余额',rchan:'ORIGINAL 原路退款',dest:'—',created:'06-15 09:40',okAt:'',closedAt:'',fail:'收款账户已注销'},
];

/* 物流单与轨迹（shipment + shipment_track，append-only 事件流，倒序展示） */
const SHIPMENTS={
 /* 第二家代理商学校的物流单 */
 'LG2026080100211':{carrier:'顺丰速运',tn:'SF1390256750126',st:'已到校',tracks:[
   [agoMD(8,'09:40'),'签收','校方对接人签收（总务处 沈老师）· 签收即到校，级联整批主单转已到校','运河实验学校'],
   [agoMD(8,'08:35'),'派件','快递员派送中：周师傅 139****6610','拱墅网点'],
   [agoMD(9,'05:10'),'在途','到达【杭州转运中心】',''],
   [agoMD(10,'10:30'),'揽收','顺丰已揽收（批次装箱 · 按班分装 4 箱）','生产基地']]},
 'LG2026080300158':{carrier:'德邦快递',tn:'DPK203300131208',st:'已到校',tracks:[
   [agoMD(9,'09:50'),'签收','校方对接人签收（教务处 金老师）· 签收即到校','鉴湖小学'],
   [agoMD(9,'08:40'),'派件','快递员派送中：陈师傅 135****2087','柯桥网点'],
   [agoMD(10,'12:15'),'在途','到达【绍兴分拨中心】',''],
   [agoMD(11,'15:30'),'揽收','德邦已揽收（批次装箱 · 按班分装 3 箱）','生产基地']]},
 'LG2026061800124':{carrier:'顺丰速运',tn:'SF1390256748821',st:'已到校',tracks:[
   ['06-21 09:35','签收','校方对接人签收（教务处 张主任）· 签收即到校，级联整批主单转已到校','市实验一小'],
   ['06-21 08:05','派件','快递员派送中：李师傅 138****2233','市区网点'],
   ['06-20 07:12','在途','到达【市转运中心】',''],
   ['06-19 03:41','在途','离开【杭州转运中心】，发往市转运中心',''],
   ['06-18 16:20','揽收','顺丰已揽收（批次装箱 · 按班分装 24 箱）','生产基地']]},
 'LG2026061800125':{carrier:'顺丰速运',tn:'SF1390256748834',st:'已到校',tracks:[
   [agoMD(6,'09:12'),'签收','校方对接人签收（教务处 张主任）· 签收即到校','市实验一小'],
   [agoMD(6,'08:30'),'派件','快递员派送中：李师傅 138****2233','市区网点'],
   [agoMD(13,'14:05'),'异常','暴雨天气派送延迟，包裹滞留【市转运中心】','市转运中心'],
   [agoMD(16,'05:20'),'在途','离开【杭州转运中心】，发往市转运中心',''],
   [agoMD(17,'16:20'),'揽收','顺丰已揽收（批次装箱 · 按班分装 12 箱）','生产基地']]},
 'LG2026062800031':{carrier:'德邦快递',tn:'DPK203300102246',st:'已到校',tracks:[
   [agoMD(5,'09:20'),'签收','校方对接人签收（王老师）· 签收即到校','滨江二小'],
   [agoMD(5,'08:12'),'派件','快递员派送中：赵师傅 137****0032','滨江网点'],
   [agoMD(6,'11:38'),'在途','到达【滨江分拨中心】',''],
   [agoMD(7,'10:10'),'揽收','德邦已揽收（批次装箱 · 按班分装 8 箱）','生产基地']]},
 'LG2026070200087':{carrier:'德邦快递',tn:'DPK203300118821',st:'已发出',tracks:[
   [agoMD(1,'21:47'),'在途','到达【滨江分拨中心】',''],
   [agoMD(1,'02:10'),'在途','离开【杭州转运中心】，发往滨江分拨中心',''],
   [agoMD(2,'15:40'),'揽收','德邦已揽收（批次装箱 · 按班分装 6 箱）','生产基地']]},
 'LG2026072300056':{carrier:'顺丰速运',tn:'SF1390256749017',st:'已到校',tracks:[
   [agoMD(12,'09:25'),'签收','校方对接人签收（教务处 张主任）· 签收即到校，级联整批主单转已到校','市实验一小'],
   [agoMD(12,'08:20'),'派件','快递员派送中：李师傅 138****2233','市区网点'],
   [agoMD(13,'06:45'),'在途','到达【市转运中心】',''],
   [agoMD(14,'04:30'),'在途','离开【杭州转运中心】，发往市转运中心',''],
   [agoMD(15,'16:40'),'揽收','顺丰已揽收（批次装箱 · 按班分装 18 箱）','生产基地']]},
 /* 沈亦航单补寄物流单（原箱漏装、单箱补寄）：单主单物流单，签收即到校、无级联 */
 'LG2026080500184':{carrier:'顺丰速运',tn:'SF1390256749802',st:'已到校',tracks:[
   [agoMD(2,'09:15'),'签收','校方对接人签收（教务处 张主任）· 签收即到校','市实验一小'],
   [agoMD(2,'08:20'),'派件','快递员派送中：李师傅 138****2233','市区网点'],
   [agoMD(3,'07:40'),'在途','到达【市转运中心】',''],
   [agoMD(4,'16:10'),'揽收','顺丰已揽收（批次装箱 · 单箱）','生产基地']]},
 'LG2026072600102':{carrier:'德邦快递',tn:'DPK203300125467',st:'已到校',tracks:[
   [agoMD(7,'09:30'),'签收','校方对接人签收（王老师）· 签收即到校','滨江二小'],
   [agoMD(7,'08:40'),'派件','快递员派送中：赵师傅 137****0032','滨江网点'],
   [agoMD(8,'03:15'),'在途','到达【滨江分拨中心】',''],
   [agoMD(9,'10:20'),'揽收','德邦已揽收（批次装箱 · 按班分装 6 箱）','生产基地']]}
};
const T_TRACK={'揽收':'gray','在途':'gray','派件':'amber','签收':'','异常':'red'};
const T_SHIP={'待发':'tag-off','已发出':'tag-cyan','已到校':'tag-on','已签收':'tag-on'};

/* =================================================================
   通用：标签映射 / 复制 / 抽屉
   ================================================================= */
const T_ORDER={'待支付':'tag-warn','待确认':'tag-blue','待生产':'tag-blue','生产中':'tag-purple','已寄出':'tag-cyan','已到校':'tag-cyan','部分启用':'tag-blue','已完成':'tag-on','已取消':'tag-off'};
const T_CLAIM={'已认领':'tag-on','审核中':'tag-warn','核实失败':'tag-danger'};
const T_PAY={'待发起':'tag-off','待支付':'tag-warn','已完成':'tag-on','已退款':'tag-purple','已取消':'tag-off'};
const T_TRADE={'未支付':'tag-warn','支付成功':'tag-on','已关闭':'tag-off','转入退款':'tag-purple'};
const T_RF={'退款中':'tag-blue','退款成功':'tag-on','退款异常':'tag-danger','退款关闭':'tag-off'};
const tag=(txt,map)=>txt?'<span class="tag '+(map[txt]||'tag-off')+'">'+txt+'</span>':'—';

/* 通用时间 / 随机号 */
const nowT=()=>{const d=new Date();return '今日 '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const nowFull=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds())};
const rnd8=()=>String(Math.floor(10000000+Math.random()*90000000));

/* 状态机口径：校徽发出前（待确认 / 待生产 / 生产中 / 已寄出）全额退款成功即驱动「转已取消」——家长自主取消与运管全额退款同一口径，
   取消动作只发起退款、退款成功才关单（PRD 6.7 状态机取消边守卫「取消成功」即含退款成功）；已到校及之后退款只改枚级状态，办理记录状态不变 */
const RF_CANCEL_STS=['待确认','待生产','生产中','已寄出'];
/* 整单退完且退款在途（全部枚已被退款单覆盖、至少一笔未到账）＝主单流转冻结：
   关单/完结判定在到账时刻按当时状态评估（applyRefundSuccess），若在途期间主单还能向前流转，判定会被翻转——
   唯一的真实竞态窗口是已寄出→已到校（包裹已在途无法召回、签收回调必然到达，原路退回要 1–3 个工作日、转线下会拉长到数周）：
   已寄出单全额退款在途期间物流签收只落物流单台账、不推进主单状态（提交生产前发起退款不会进入生产；进入生产后的退款不拦截发货，生产中→已寄出仍在关单门槛内，无需冻结），
   到账仍按发出前门槛转已取消——退款发起时被退枚已作废入黑名单，徽即便签收到校也不会发放，这次办理终究没交付，
   不该因一个签收回调把弹窗预告的「已取消」翻成「已完成」；已到校/部分启用单整单退完在途期间，确认收货完结通道整体挂起：
   满 7 天自动确认定时器挂起（见详情确认收货字段）、家长端人工确认入口同步收起（odCanRecv 同判定，仅已到校单有入口）
   （核验路径无需另设约束：被退枚发起退款即作废，核验完结的守卫天然不可达），
   完结统一由末笔退款到账驱动——单内所有徽已/将作废、班主任不会发放，家长无货可收，
   人工/自动确认都会落下失实的确认收货审计行；且该类单的完结触发事实是末笔退款到账，确认路径先触发会让同一业务事实
   因时序竞态产生两种流转记录形态（退款事件在已完结单上照落流转行，不构成冲突——「已完结记录不再追加流转行」仅限核验启用事件）。
   部分退款在途不冻结：剩余枚仍要寄送/发放/核验，主流程照常推进 */
function rfAllPending(o){
  const covered=it=>it.st==='已退款'||!!it.rf;
  return o.items.length>0&&o.items.every(covered)&&o.items.some(it=>it.st!=='已退款');
}

/* 退款成功后的状态级联（枚终态 / 免费额度 / 关单判定），由渠道回调与零元退款单两条路径共用：
   零元退款单无渠道交互、创建即成功，直接调用本函数；有金额的单由退款成功回调调用 */
function applyRefundSuccess(r,t,zero){
  const o=ORDERS.find(x=>x.no===r.orderNo);
  o.items.forEach(it=>{if(it.rf===r.no)it.st='已退款'});
  /* 支付单侧联动（PRD 16.4 状态机：全额 / 部分退款到账均转已退款；退款在途保持已完成）；
     零元退款无资金动作、不涉及支付单；改单换新场景下同一办理单可有多笔支付单，只动成功的那笔 */
  if(!zero){
    const pay=PAYS.find(x=>x.orderNo===r.orderNo&&['已完成','已退款'].includes(x.st));
    if(pay){pay.st='已退款';pay.trade='转入退款';pay.updated=t}
  }
  /* 高权限例外的级联停用作废并入退款到账行附注（PRD 16.8 节点枚举无独立「级联停用作废」事件，
     级联是本次退款到账的处置细节）；红色色标随附注保留高危强调 */
  const deactNote=r.deact&&r.deact.length?' · 高权限例外级联：已启用枚 '+r.deact.join('、')+' 停用作废并入黑名单':'';
  o.flow.unshift([t,'退款到账',(zero?'免费枚回收，无退款金额（零元退款单 '+r.no+'）':fmt(r.amt)+' 已原路退回，退款单编号 '+r.no)+deactNote,deactNote?'red':'']);
  /* 免费额度释放锚定占用它的那一行、而非整单：被退枚含免费枚即释放（该枚已作废停用，学生手上没有它，
     额度不应继续占用）；付费枚被退不影响额度。原口径「订单取消时释放」与占用锚点（badge_free_quota.order_item_id
     指向商品行）粒度不一致——已到校后免费枚被退的单不关单，额度会一直挂着。
     额度释放为额度表事实、不落流转行（PRD 16.8 节点枚举无此事件，db 设计「不入 note」同口径），
     家长端权益告知由「免费枚回收」行附注「首张免费额度已恢复」承载 */
  if(r.items.some(it=>it.free))o.freeQuota='released';
  /* 关单判定按商品行事实（全部有效行已退，跨批次累计），不看退款单类型标签；且限校徽发出前四态。
     按到账时刻状态评估之所以成立，依赖冻结口径（见 rfAllPending）：整单退完在途期间主单不再向前流转，
     发起时弹窗预告的关单走向不会被在途期间的物流签收翻转 */
  if(o.items.every(it=>it.st==='已退款')&&RF_CANCEL_STS.includes(o.status)){
    /* 关单归因按退款单发起方分流：家长取消发起的全额退款到账即家长自主取消关单 */
    /* 代理商申请、运管审核通过的退款到账关单归因「代理商申请退款关单」：退款由代理商发起、运管只做审核 */
    /* 代理商提交生产前直接发起的退款（r.direct）到账关单归因「代理商退款关单」 */
    const byParent=r.type==='家长取消全额',byAgent=!!r.ra,byAgentDirect=!!r.direct;
    o.status='已取消';o.cancelAt=t;o.cancelType=byParent?'家长自主取消':byAgent?'代理商申请退款关单':byAgentDirect?'代理商退款关单':'运管全额退款关单';
    o.flow.unshift([t,'已取消','全部商品退款成功 · 办理记录转已取消（'+(byParent?'家长自主取消，提交生产前发起':byAgent?'代理商申请退款关单':byAgentDirect?'代理商退款关单，提交生产前发起':'运管全额退款关单')+'）','gray']);
  }
  /* 到校后退款到账完结（与到校前退完转已取消构成对称边界：到校前退完＝未交付成、关单；到校后退完＝已交付、完结，退款属售后）：
     末笔到账时单内已无待启用的未退枚即转已完成——已到校态即所有校徽均已退款（避免全退单永久停留在已到校被在途统计与超窗提醒挂起），
     部分启用态即未退校徽全部启用（partrf 场景，含高权限例外把已启用枚也退完的情形）；「退款到账」与「已完成」同刻分开两行落 */
  if(['已到校','部分启用'].includes(o.status)&&o.items.every(it=>it.st==='已退款'||it.st==='已启用')){
    o.status='已完成';
    o.flow.unshift([t,'已完成','本次办理完成','']);
  }
}

/* =================================================================
   退款单创建：运管直接发起（rfmDo）与代理商申请审核通过（raEvent approve）共用
   opt：src 发起方（'运管' / '代理商'，与「全额 / 部分」拼成退款类型）、note 退款说明（即原因，入「发起退款」行附注）、
        op 运管操作人（代理商申请时为审核人）、ra 来源退款申请编号、t 时间（种子格式）、rono / rtno 指定单号（回放时沿用申请单里记下的号）、
        deact 高权限例外的已启用枚 EPC
   退款类型：只有一张退款单一次覆盖整单全部有效枚（此前没有已退款 / 在途退款枚）才记「全额」，否则「部分」；
   关单预告按「退完」的枚事实判定，不看类型标签（口径见运管端办理明细演示说明「发起退款」）
   ================================================================= */
function createRefund(o,idxs,opt){
  const t=opt.t,note=opt.note,deact=opt.deact||[];
  const prior=o.items.some(it=>it.st==='已退款'||!!it.rf);
  const type=opt.src+(!prior&&o.items.every((it,i)=>idxs.includes(i))?'全额':'部分');
  const exhausts=o.items.every((it,i)=>idxs.includes(i)||it.st==='已退款'||!!it.rf);
  const amt=idxs.reduce((s,i)=>{const it=o.items[i];return s+(it.free?0:it.unit)},0);
  const rono=opt.rono||('RO'+todayYmd()+rnd8()),rtno=opt.rtno||('RT'+todayYmd()+rnd8());   // 单号日期段取生成当天，规则见订单域数据库设计「单号规则」
  const items=idxs.map(i=>{const it=o.items[i];it.rf=rono;
    return {bg:it.bg||'—',free:it.free,unit:it.unit,epc:it.epc||'—'}});
  const pay=PAYS.find(p=>p.no===o.payNo);
  /* 零元退款单：无资金动作，不创建退款流水（渠道不受理 0 元退款）、不改支付单渠道交易状态，创建即置退款成功并立即级联 */
  const zero=amt<=0;
  const r={no:rono,orderNo:o.no,sc:o.sc,stu:o.stu,amt:amt,type:type,zero:zero,op:opt.op,note:note,
    st:zero?'退款成功':'退款中',initAt:t,okAt:zero?t:'',items:items,txns:zero?[]:[rtno],deact:deact};
  if(opt.ra)r.ra=opt.ra;
  REFUNDS.unshift(r);
  if(!zero)RTXNS.unshift({no:rtno,wx:'5030220626'+rtno.slice(2),refundNo:rono,orderNo:o.no,payNo:pay.no,payTx:pay.tx,ch:'wechat_jsapi',amt:amt,orderAmt:pay.amt,reason:note.slice(0,40),st:'退款中',acct:'AVAILABLE 可用余额',rchan:'ORIGINAL 原路退款',dest:'支付用户零钱',created:t,okAt:'',closedAt:'',fail:''});
  o.refunds.push(rono);
  /* 发起退款行附注按 PRD 16.8 写入规范生成：退款类型、枚数与原因；操作人不入附注（由退款单操作人字段与操作日志承载）。
     代理商申请审核通过的，末尾注明来源申请编号 */
  const raTail=opt.ra?' · 代理商申请 '+opt.ra+' 审核通过':'';
  o.flow.unshift([t,'发起退款',zero
    ?'零元退款单（免费枚回收作废，无退款金额），退款单编号 '+rono+raTail
    :(type.slice(-2)==='全额'?'全额退款（'+note+'）':'部分退款 '+idxs.length+' 枚（'+note+'）')+'，'+fmt(amt)+' 将于 1–3 个工作日原路退回，退款单编号 '+rono+(deact.length?' · 高权限例外：含已启用枚 '+deact.join('、'):'')+(exhausts&&RF_CANCEL_STS.includes(o.status)?' · 全部退款成功后本单将转已取消':'')+raTail,'amber']);
  if(!zero){pay.trade='转入退款';pay.updated=t}
  if(zero)applyRefundSuccess(r,t,true);
  return r;
}

/* =================================================================
   代理商与代理商退款申请（RA）
   代理商只能看到、操作其代理学校的办理记录；发起退款改为「申请退款」：提交即生成退款申请单（待审核），
   所选校徽被锁定（其他申请与运管直接退款都不可再勾选），运管端「退款审核」通过后才创建退款单、向渠道发起原路退款；
   驳回（须填原因）或代理商撤回即解锁。退款单「创建即获准执行」的口径不变——审核态落在申请单上，不落在退款单上。
   ================================================================= */
const AGENTS={AG01:{name:'瀚海智校科技有限公司',schools:['市实验一小','滨江二小']},AG02:{name:'远航智教科技有限公司',schools:['运河实验学校','鉴湖小学']}};
/* 学校档案（运管端「办理统计」用）：所在区域（省 / 市 / 区县）、学校编码（批次号 B年月-编码-序号）、各年级在读学生数（一至六年级）
   运营模式由代理关系派生：在某代理商代理学校清单内的为「代理」，其余为「直营」
   ship：学校维护的校徽收货信息（收货人、联系方式、收货地址 ≤ 50 字），确认下单时由平台核对，有误由学校修改 */
const SCHOOLS=[
 {name:'市实验一小',code:'SY01',region:['浙江省','杭州市','上城区'],grades:[212,205,218,209,214,202],ship:{name:'王慧芳',tel:'13757102386',addr:'浙江省杭州市上城区解放路128号市实验一小传达室'}},
 {name:'滨江二小',code:'BJ03',region:['浙江省','杭州市','滨江区'],grades:[168,172,165,170,158,161],ship:{name:'陈卫东',tel:'13867455120',addr:'浙江省杭州市滨江区江南大道3567号'}},
 {name:'城南外国语',code:'CN02',region:['浙江省','绍兴市','越城区'],grades:[96,102,99,94,101,97],ship:{name:'周丽萍',tel:'13906751238',addr:'浙江省绍兴市越城区城南大道2108号'}},
 {name:'运河实验学校',code:'YH05',region:['浙江省','杭州市','拱墅区'],grades:[138,141,136,0,0,0],ship:{name:'吴建平',tel:'13588013476',addr:'浙江省杭州市拱墅区湖墅南路186号'}},
 {name:'鉴湖小学',code:'JH07',region:['浙江省','绍兴市','柯桥区'],grades:[84,88,91,86,90,83],ship:{name:'孙晓燕',tel:'15805751692',addr:'浙江省绍兴市柯桥区鉴湖路451号'}}
];
const SC_GRADES=['一','二','三','四','五','六'];
/* 承运商（运管端「承运商管理」维护启停，两端发货只列启用中的） */
const CARRIERS=[
 {name:'顺丰速运',code:'SF',on:true},
 {name:'德邦快递',code:'DBKD',on:true},
 {name:'京东物流',code:'JD',on:true},
 {name:'邮政特快专递',code:'EMS',on:true},
 {name:'中通快递',code:'ZTO',on:false},
 {name:'圆通速递',code:'YTO',on:false},
 {name:'韵达快递',code:'YUNDA',on:false},
 {name:'极兔速递',code:'JT',on:false}
];
const opMode=sc=>Object.values(AGENTS).some(a=>a.schools.includes(sc))?'代理':'直营';
const opAgent=sc=>{const a=Object.values(AGENTS).find(x=>x.schools.includes(sc));return a?a.name:''};
/* 渠道价（分 / 枚）= 产品型号的代理拿货基准价 × 代理商所属代理等级的代理拿货基准价系数，四舍五入到分（运管端 PRD 2.3 代理等级策略），
   按型号与代理等级各不相同；原型未建产品定价与代理等级，演示统一取当前值，代理商端校徽套餐只读展示。
   与单价一样在下单时快照到办理记录（o.share）：运管调整基准价、等级系数或为代理商更换等级只影响此后的新订单，历史订单的应结算金额与可提现金额不变。
   代理学校的办理记录按快照拆分实付金额（按当前校徽状态现算，退款成功的校徽不计）：
   渠道价合计 = 快照渠道价 × 未退款的付费张数（首张免费不计，归平台）；应结算金额 = 实付金额 − 已退款金额 − 渠道价合计（结算给代理商）。
   退款按快照的渠道价扣减；退款中的校徽暂不扣减，退款成功后才重算 */
/* 办理记录的归属代理商（o.ag）：下单时快照学校当时的合作代理商，直营为空。运管「变更代理商」只改学校归属、不改写历史办理记录——
   变更前下的单（含变更后才支付、次日才入账的）仍记给原代理商，老单的退款扣减也扣原代理商；代理商端的数据范围与结算都按 o.ag，不按学校当前归属（运管端 PRD 2.6.9「历史数据归集」） */
ORDERS.forEach(o=>{if(o.ag===undefined)o.ag=Object.keys(AGENTS).find(k=>AGENTS[k].schools.includes(o.sc))||''});
/* 演示：学校已全部变更的代理商（AGS_KEY 的 moved，两端演示按钮写入），名下学校改为直营；须在 o.ag 快照之后执行，老单仍归原代理商。
   运管端「客户管理 · 变更代理商」不在本原型，以此代替（AGS_KEY 定义在下方，这里直接读存储） */
(()=>{let s=null;try{s=JSON.parse(localStorage.getItem('zxh_agent_settle_v1')||'null')}catch(e){}(s&&s.moved||[]).forEach(k=>{if(AGENTS[k])AGENTS[k].schools=[]})})();
const odAgentName=o=>o&&o.ag?AGENTS[o.ag].name:'';
const orderMode=o=>o&&o.ag?'代理':'直营';
/* 某代理商涉及的学校：当前代理的学校 + 有归属本代理商办理记录的学校（变更前的老学校） */
const agSchools=k=>[...new Set(AGENTS[k].schools.concat(ORDERS.filter(o=>o.ag===k).map(o=>o.sc)))];
const PLATFORM_SHARE=1000;
/* 种子订单均下单于渠道价 ¥10.00 期间：加载时补齐快照（新订单在创建时写入当时的 PLATFORM_SHARE） */
ORDERS.forEach(o=>{if(o.share==null&&o.ag)o.share=PLATFORM_SHARE});
function agentSettle(o){
  if(!o.ag)return null;
  const done=it=>it.st==='已退款'||(it.rf&&(REFUNDS.find(r=>r.no===it.rf)||{}).st==='退款成功');
  const paidIts=o.items.filter(i=>!i.free),back=o.paid?paidIts.filter(done):[];
  const refunded=back.reduce((a,i)=>a+i.unit,0),liveN=o.paid?paidIts.length-back.length:0;
  const share=Math.min(o.paid-refunded,o.share*liveN);
  return {unit:o.share,paidN:paidIts.length,backN:back.length,liveN:liveN,refunded:refunded,share:share,settle:o.paid-refunded-share};
}
const gradeOf=cls=>SC_GRADES.indexOf(String(cls||'').charAt(0));   // 「二(1)班」→ 1
const AGENT_USERS={ag_zhou:'周启航',ag_cheng:'程立恒',ag_lin:'林佳怡',ag_lu:'陆雅琴',ag_wang:'汪晓彤',ag_xu:'徐文博',ag_he:'何静',ag_tang:'唐雨薇'};   // 含已删除账号 ag_tang（见 AG_USERS_DEL，姓名为删除时的快照），姓名查表不区分在用 / 已删除；代理商账号只有删除、没有停用（同运管账号）
const agentUserName=u=>AGENT_USERS[u]?AGENT_USERS[u]+'（'+u+'）':(u||'—');
const T_RA={'待审核':'tag-warn','已通过':'tag-on','已驳回':'tag-danger','已撤回':'tag-off'};
const RA_KEY='zxh_refund_apply_v1';
const raNow=()=>nowFull();
const todayYmd=()=>nowFull().slice(0,10).replace(/-/g,'');
/* 「yyyy-MM-dd HH:mm(:ss)」→ 种子同款：当天为「今日 HH:mm」，其余「MM-DD HH:mm」 */
function toSeedT(full){
  if(!full)return '';
  return full.slice(0,10)===nowFull().slice(0,10)?'今日 '+full.slice(11,16):full.slice(5,16);
}
/* 种子申请：每次加载按距今天数生成（跟随真实日期留在默认近 30 天窗内）；页面改动只存新增单与状态补丁 */
function raSeed(){return [
 {no:'RA2026111620150873',orderNo:'SS2026072088412563',agent:'AG01',by:'ag_zhou',at:agoFull(4,'10:15:32'),bgs:['2031467720958814202'],note:'家长反馈多订了一枚，申请退其中一枚',st:'已通过',rv:'ops_liu',rvAt:agoFull(3,'15:20:47'),rvNote:'已与家长电话确认',rfNo:'RO2026072421905386',rtNo:'RT2026072421905391',rfSt:'退款成功',rfOkAt:agoFull(2,'09:30:16')},
 {no:'RA2026111614108265',orderNo:'SS2026061520871345',agent:'AG01',by:'ag_lin',at:agoFull(4,'14:10:05'),bgs:['2009700957638425501'],note:'家长表示孩子不想佩戴，申请退款',st:'已驳回',rv:'ops_chen',rvAt:agoFull(3,'10:30:58'),rvNote:'校徽已到校且无质量问题，不符合退款条件'},
 {no:'RA2026111916053372',orderNo:'SS2026062144560913',agent:'AG01',by:'ag_zhou',at:agoWdFull(1,'16:05:21'),bgs:['1954056484777584301'],note:'学生已转学，家长申请退款',st:'待审核'}
]}
function raState(){
  let s=null;try{s=JSON.parse(localStorage.getItem(RA_KEY)||'null')}catch(e){}
  return s&&Array.isArray(s.add)&&s.patch?s:{add:[],patch:{}};
}
function raList(){const s=raState();return raSeed().concat(s.add).map(a=>Object.assign({},a,s.patch[a.no]||{}))}
function raGet(no){return raList().find(a=>a.no===no)}
function raSave(fn){const s=raState();fn(s);try{localStorage.setItem(RA_KEY,JSON.stringify(s))}catch(e){}}
function raAdd(a){raSave(s=>s.add.push(a))}
function raPatch(no,p){raSave(s=>{s.patch[no]=Object.assign(s.patch[no]||{},p)})}
function raReset(){try{localStorage.removeItem(RA_KEY)}catch(e){}}
/* 申请单所选校徽与金额（按当前主单明细现算） */
const raItems=a=>{const o=ORDERS.find(x=>x.no===a.orderNo);return o?o.items.filter(it=>a.bgs.includes(it.bg)):[]};
const raAmt=a=>raItems(a).reduce((s,it)=>s+(it.free?0:it.unit),0);
/* 校徽此刻能否进入（或继续保留在）某张退款申请：未启用、未退款、无在途退款（退款关闭的可再退），且没被别的待审核申请锁定。
   代理商提交申请与运管审核通过时都按此复核（已启用枚不接受代理商申请，运管高权限例外不适用于审核） */
function raItemOk(it,selfNo){
  if(it.st==='已退款'||it.st==='已启用')return false;
  if(it.rf){const r=REFUNDS.find(x=>x.no===it.rf);if(r&&r.st!=='退款关闭')return false}
  if(it.ra&&it.ra!==selfNo)return false;
  return true;
}
function raApplyNote(o,a){
  const its=o.items.filter(it=>a.bgs.includes(it.bg)),amt=its.reduce((s,it)=>s+(it.free?0:it.unit),0);
  if(amt<=0)return '代理商申请回收作废 '+its.length+' 枚免费枚（'+a.note+'），无退款金额，待运管审核，申请编号 '+a.no;
  const full=!o.items.some(it=>it.st==='已退款'||!!it.rf)&&o.items.every(it=>a.bgs.includes(it.bg));
  return '代理商申请'+(full?'全额退款':'部分退款 '+its.length+' 枚')+'（'+a.note+'），'+fmt(amt)+'，待运管审核，申请编号 '+a.no;
}
/* 回放：把全部申请的事件（申请 / 撤回 / 驳回 / 通过 / 到账）与代理商直接操作（直接退款 / 到账 / 取消办理）按时间顺序落到主单上 */
var RAS=[];
function raReplay(){
  RAS=raList();AOS=aoList();
  const ev=[];
  RAS.forEach((a,i)=>{
    if(!ORDERS.find(o=>o.no===a.orderNo))return;
    ev.push([a.at,i,0,'apply',a]);
    if(a.st==='已撤回')ev.push([a.wdAt,i,1,'withdraw',a]);
    if(a.st==='已驳回')ev.push([a.rvAt,i,1,'reject',a]);
    if(a.st==='已通过'){ev.push([a.rvAt,i,1,'approve',a]);if(a.rfSt==='退款成功')ev.push([a.rfOkAt,i,2,'ok',a])}
  });
  AOS.forEach((a,i)=>{
    ev.push([a.at,1000+i,0,'ao-'+a.k,a]);
    if(a.k==='refund'&&a.rfSt==='退款成功')ev.push([a.rfOkAt,1000+i,1,'ao-ok',a]);
  });
  ev.sort((x,y)=>x[0]<y[0]?-1:x[0]>y[0]?1:(x[1]-y[1])||(x[2]-y[2]));
  ev.forEach(e=>e[3].indexOf('ao-')===0?aoEvent(e[3].slice(3),e[4]):raEvent(e[3],e[4]));
}
/* 退款到账回放（申请审核通过的退款与直接退款共用）：运管端模拟渠道回调后写回存储，另一端加载时据此置退款成功并级联 */
function rfOkReplay(rfNo,t){
  const r=REFUNDS.find(x=>x.no===rfNo);if(!r||r.st!=='退款中')return;
  const tx=RTXNS.find(x=>x.no===r.txns[r.txns.length-1]);
  if(tx&&tx.st==='退款中'){tx.st='退款成功';tx.okAt=t}
  r.st='退款成功';r.okAt=t;
  applyRefundSuccess(r,t,false);
}
function raEvent(k,a){
  const o=ORDERS.find(x=>x.no===a.orderNo);if(!o)return;
  const t=toSeedT(k==='apply'?a.at:k==='withdraw'?a.wdAt:k==='ok'?a.rfOkAt:a.rvAt);
  const its=o.items.filter(it=>a.bgs.includes(it.bg));
  if(k==='apply'){
    its.forEach(it=>{it.ra=a.no});
    o.ras=(o.ras||[]).concat(a.no);
    o.flow.unshift([t,'申请退款',raApplyNote(o,a),'amber']);
    return;
  }
  its.forEach(it=>{if(it.ra===a.no)delete it.ra});
  if(k==='withdraw')o.flow.unshift([t,'撤回退款申请','代理商撤回退款申请，申请编号 '+a.no,'gray']);
  else if(k==='reject')o.flow.unshift([t,'退款申请驳回','运管审核驳回（'+a.rvNote+'），申请编号 '+a.no,'gray']);
  else if(k==='approve'){
    const idxs=o.items.map((it,i)=>a.bgs.includes(it.bg)?i:-1).filter(i=>i>=0);
    const r=createRefund(o,idxs,{src:'代理商',note:a.note,op:a.rv,ra:a.no,t:t,rono:a.rfNo,rtno:a.rtNo});
    r.agentBy=a.by;
    if(a.rvNote)r.note=a.note+'；审核意见：'+a.rvNote;
  }else if(k==='ok')rfOkReplay(a.rfNo,t);
}

/* =================================================================
   办理记录的直接操作（AO）：两端对办理记录做的退款与取消（不经审核的操作），两端共用、刷新保留
   代理商端（src 'agent'）：提交生产前（待确认 / 待生产）的两种出口
   - 直接退款（有实付金额的单）：创建退款单，类型「代理商部分 / 代理商全额」，操作人记代理商账号（r.direct 标识）
   - 取消办理（¥0 单）：无款可退，确认即转已取消（取消类型「代理商代取消」）
   运管端（src 'ops'，代理学校与直营学校的单都记；代理商端只显示代理学校的单，直营学校的回放对其无影响）
   - 发起退款（含高权限例外的已启用枚 deact）、取消办理（运管代取消）
   - 退款单后续处置：插新流水重试（retry）、置退款关闭转线下（close）、渠道回调到账（ok，演示入口「模拟渠道退款回调」）；
     对象可以是种子退款单、运管或代理商发起的退款单（代理商申请审核通过的退款到账仍写回退款申请单，见 raEvent）
   存 localStorage（AO_KEY），两端加载时随退款申请一起按时间顺序回放（raReplay），另一端改动后自动刷新（见下方 storage 监听）。
   回放时复核前置条件（记录状态、所选校徽仍可退、退款单状态），不满足的跳过——两端其余演示改动只在内存、刷新恢复，可能与存储不一致。
   记录：{id, src:'agent'|'ops', k:'refund'|'cancel'|'ok'|'retry'|'close', orderNo, agent（代理商端写入时）, by（代理商账号 / 运管账号）, at, note, prev（操作时的记录状态）,
          bgs / rfNo / rtNo / deact（发起退款）, rfNo（ok / retry / close 的对象退款单）, rtNo（retry 新流水号）, rs（close 判定说明）}
   id：发起退款为退款单号，取消为 CX + 办理记录编号，到账 OK + 退款单号，重试 RTY + 新流水号，关闭 CL + 退款单号。
   旧数据兼容：代理商直接退款曾以 patch 写回 rfSt / rfOkAt 表示到账，回放时同样识别。
   ================================================================= */
const AO_KEY='zxh_agent_order_op_v1';
const AG_PREPROD=['待确认','待生产'];
function aoState(){let s=null;try{s=JSON.parse(localStorage.getItem(AO_KEY)||'null')}catch(e){}return s&&Array.isArray(s.add)&&s.patch?s:{add:[],patch:{}}}
function aoList(){const s=aoState();return s.add.map(a=>Object.assign({src:'agent'},a,s.patch[a.id]||{}))}
function aoSave(fn){const s=aoState();fn(s);try{localStorage.setItem(AO_KEY,JSON.stringify(s))}catch(e){}}
function aoAdd(a){aoSave(s=>s.add.push(a))}
function aoPatch(id,p){aoSave(s=>{s.patch[id]=Object.assign(s.patch[id]||{},p)})}
function aoReset(){try{localStorage.removeItem(AO_KEY)}catch(e){}}
var AOS=[];
/* 存储里有、本页加载后还没回放的同一张单的操作（另一端或另一个标签页刚写入）：提交前复核用 */
const aoFresh=orderNo=>aoList().find(a=>a.orderNo===orderNo&&!AOS.some(b=>b.id===a.id));
const AO_KTXT={refund:'发起退款',cancel:'取消办理',ok:'退款到账',retry:'重试退款',close:'置退款关闭'};
/* 运管端对退款单的两种后续处置（页面操作与回放共用） */
function rfRetryApply(r,t,rtno){
  const last=RTXNS.find(x=>x.no===r.txns[r.txns.length-1]);
  RTXNS.unshift(Object.assign({},last,{no:rtno,wx:'5030220626'+rtno.slice(2),reason:last.reason.replace(/（重试）$/,'')+'（重试）',st:'退款中',created:t,okAt:'',closedAt:'',fail:''}));
  r.txns.push(rtno);r.st='退款中';
  const o=ORDERS.find(x=>x.no===r.orderNo);
  o.flow.unshift([t,'退款重试','插新流水 '+rtno+'（失败凭证留痕，不覆盖），退款单编号 '+r.no,'amber']);
}
function rfCloseApply(r,t,rs){
  r.st='退款关闭';r.closedAt=t;r.note+='；'+t+' 人工判定：'+rs;
  const o=ORDERS.find(x=>x.no===r.orderNo);
  o.flow.unshift([t,'退款转线下','无法原路退回 · 退款单置退款关闭，转线下退款，退款单编号 '+r.no,'red']);
}
/* 运管发起退款时校徽能否勾选（回放复核用）：未退款、未被待审核申请锁定、无在途退款（退款关闭的可再退）；已启用枚只有高权限例外（deact 含其 EPC）才可退 */
function opsItemOk(it,deact){
  if(it.st==='已退款'||it.ra)return false;
  if(it.st==='已启用'&&!(deact||[]).includes(it.epc))return false;
  if(it.rf){const r=REFUNDS.find(x=>x.no===it.rf);if(r&&r.st!=='退款关闭')return false}
  return true;
}
/* 落一条直接操作：发起退款返回新建的退款单，取消办理返回办理记录；前置条件不满足返回 null */
function aoEvent(k,a){
  const o=ORDERS.find(x=>x.no===a.orderNo);if(!o)return null;
  const ops=a.src==='ops';
  const t=toSeedT(k==='ok'&&a.k==='refund'?a.rfOkAt:a.at);
  if(k==='ok'){rfOkReplay(a.rfNo,t);return null}
  if(k==='retry'||k==='close'){
    const r=REFUNDS.find(x=>x.no===a.rfNo);
    if(!r||r.st==='退款成功'||r.st==='退款关闭'||(k==='retry'&&r.st!=='退款异常'))return null;
    if(k==='retry')rfRetryApply(r,t,a.rtNo);else rfCloseApply(r,t,a.rs);
    return r;
  }
  if(k==='cancel'){
    if(o.paid>0||!AG_PREPROD.includes(o.status))return null;
    o.status='已取消';o.cancelAt=t;o.cancelType=ops?'运管代取消':'代理商代取消';
    if(o.items.some(it=>it.free))o.freeQuota='released';
    o.flow.unshift([t,'已取消',(ops?'运管':'代理商')+'代取消（无实付金额，无需退款）','gray']);
    return o;
  }
  /* 发起退款：代理商限提交生产前；运管限已支付、未取消的单 */
  if(ops?(o.paid<=0||o.status==='待支付'||o.status==='已取消'):!AG_PREPROD.includes(o.status))return null;
  const idxs=o.items.map((it,i)=>a.bgs.includes(it.bg)?i:-1).filter(i=>i>=0);
  const ok=i=>ops?opsItemOk(o.items[i],a.deact):raItemOk(o.items[i]);
  if(!idxs.length||idxs.length!==a.bgs.length||idxs.some(i=>!ok(i)))return null;
  const r=createRefund(o,idxs,{src:ops?'运管':'代理商',note:a.note,op:a.by,t:t,rono:a.rfNo,rtno:a.rtNo,deact:ops?(a.deact||[]):[]});
  if(!ops){r.agentBy=a.by;r.direct=true}
  return r;
}
/* 另一端改了申请单（storage 事件）：没有打开的弹窗 / 抽屉就重新加载以回放最新状态，否则等关闭后再加载
   （页面内其余演示改动本就刷新恢复，重新加载即与另一端对齐） */
var raStale=false;
function raMaybeReload(){if(raStale&&!document.querySelector('.modal.show,.drawer.show'))location.reload()}
addEventListener('storage',e=>{if(e.key===RA_KEY||e.key===AO_KEY||e.key===AGLOG_KEY||e.key===null){raStale=true;raMaybeReload()}});

/* =================================================================
   代理商提现（WD）：代理商端「提现申请」提交、撤回；运管端「提现审核」审核通过 / 驳回、确认打款
   状态：待审核 →（审核通过）待打款 / （驳回）已驳回 →（确认打款）已打款；待审核时代理商可撤回。
   实扣金额 = 提现金额 + 补税金额，提交即从结算余额中扣除（冻结），驳回 / 撤回退回。
   可提现金额 = 结算余额 − 退款预留金（不低于 0），见下方 AGS_KEY。
   补税：平台按 6% 增值税专票结算，发票税率低于 6% 的按差额补税（补税金额 = 提现金额 ×（6% − 发票税率））。
   两端跨页同步：存 localStorage（WD_KEY），种子按距今天数每次生成，页面只存新增单、状态补丁与新增账号
   ================================================================= */
const WD_TYPES=['智能校徽'];   // 提现类型：当前仅智能校徽，其他类型后续阶段增加
const T_WD={'待审核':'tag-warn','待打款':'tag-blue','已打款':'tag-on','已驳回':'tag-danger','已撤回':'tag-off'};
/* 各类型累计可结算金额（分）
   智能校徽：代理学校的办理记录支付成功次日 00:00 入账（lgInAt），= 已入账单的应结算金额合计（agentSettle，按当前校徽状态现算）+ 历史入账（演示种子以外的办理，见 lgHist）；
   入账后发生退款（含未完成单的退款与取消），退款成功后该单应结算金额重算变少，即从结算余额中扣除；结算余额可为负，可提现金额 = 结算余额 − 退款预留金，不低于 0。
   */
/* 历史入账：按代理商配置入账合计（分）与时间跨度（距今天数），由 lgHist 生成逐单入账流水，合计恰为 total */
const LG_HIST={AG01:{total:2632000,from:200,to:31},AG02:{total:1180000,from:150,to:31}};
function wdBase(tp,agent){
  agent=agent||'AG01';
  if(tp!=='智能校徽')return 0;
  const sc=AGENTS[agent].schools;
  return (LG_HIST[agent]?LG_HIST[agent].total:0)+ORDERS.filter(o=>lgOwn(o,agent)&&lgIn(o)).reduce((a,o)=>a+agentSettle(o).settle,0);
}
const WD_FULL_RATE=6,WD_RATES=[6,3,1],WD_RESERVE=200000;   // WD_RESERVE：退款预留金（分），本期统一；按代理商单独设置为后续阶段（agReserve）
/* 发票税率选项注明纳税人身份：6% 一般纳税人现代服务 / 生活服务税率；3% 小规模纳税人征收率；1% 小规模纳税人阶段性减按征收（政策到期后可能调整，正式实现由平台配置税率选项，不写死） */
const WD_RATE_TXT={6:'6%（一般纳税人）',3:'3%（小规模纳税人）',1:'1%（小规模纳税人减按）'};
const WD_KEY='zxh_agent_withdraw_v1';
const fmtK=v=>(v<0?'-':'')+'¥'+(Math.abs(v)/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const wdTax=(amt,rate)=>rate?Math.round(amt*(WD_FULL_RATE-rate)/100):0;
const wdCut=r=>r.amt+wdTax(r.amt,r.rate);
const PLAT_INV=[['开票类型','增值税专用发票'],['公司名称','阳光智园科技有限公司'],['税号','91110105MA001GMC4A'],['地址','北京市朝阳区利泽中园101号楼11层南侧'],['电话','010-57514322'],['开户银行','中国农业银行股份有限公司北京望盛园支行'],['银行账号','11231501040001529']];
const WD_ACCT_SEED=[
 {id:'A1',agent:'AG01',name:'瀚海智校科技有限公司',bank:'招商银行股份有限公司杭州高新支行',no:'571908452710201'},
 {id:'A2',agent:'AG01',name:'瀚海智校科技有限公司',bank:'中国工商银行股份有限公司杭州西湖支行',no:'1202026209900187364'},
 {id:'A3',agent:'AG02',name:'远航智教科技有限公司',bank:'中国建设银行股份有限公司杭州拱墅支行',no:'33050161722700005821'}
];
const wdF=(n)=>[{name:n}];
/* 文件对象：{name, size, k 本页上传的原文件键, pdf 版式文件（PDF / OFD）, pages 页数（多于 1 页时写）, fail 渲染失败}
   演示案例：瀚海智校 ¥3,000.00 的发票带销货清单（2 页，invList 为清单各行的含税金额，合计等于提现金额）；瀚海智校 ¥1,500.00 的发票 PDF、OFD 各一个，都无法预览；远航智教 ¥3,000.00 的发票为可预览的 OFD */
const WD_INV_LIST=[42000,36000,30000,28000,26000,34000,32000,24000,26000,22000];
function wdSeed(){return [
 {no:'WD2026102409153620',agent:'AG01',tp:'智能校徽',acct:'A1',rate:6,amt:500000,at:agoFull(27,'09:15:36'),by:'ag_zhou',st:'已打款',rv:'ops_liu',rvAt:agoFull(26,'14:02:11'),rvNote:'资料齐全，审核通过',payAt:agoFull(24,'10:30:45'),payNo:'BK2026102710304512',payBy:'ops_chen',rcpt:[{name:'电子回单_BK2026102710304512.pdf',size:186000}],files:{form:wdF('提现申请表.jpg'),inv:wdF('增值税专用发票.pdf')}},
 {no:'WD2026111111203847',agent:'AG01',tp:'智能校徽',acct:'A1',rate:1,amt:80000,at:agoFull(9,'11:20:38'),by:'ag_lin',st:'已驳回',rv:'ops_chen',rvAt:agoFull(8,'16:45:02'),rvNote:'发票项目名称只开了「服务费」，请按要求重开后重新申请',invItem:'*现代服务*服务费',files:{form:wdF('提现申请表.jpg'),inv:wdF('发票.pdf')}},
 {no:'WD2026111715084129',agent:'AG01',tp:'智能校徽',acct:'A2',rate:3,amt:300000,at:agoFull(3,'15:08:41'),by:'ag_lu',st:'待打款',rv:'ops_liu',rvAt:agoFull(2,'10:12:27'),rvNote:'资料齐全，审核通过',invList:WD_INV_LIST,files:{form:wdF('提现申请表.jpg'),inv:[{name:'增值税专用发票.pdf',pages:2}]}},
 {no:'WD2026111714260936',agent:'AG01',tp:'智能校徽',acct:'A2',rate:6,amt:150000,at:agoFull(6,'14:26:09'),by:'ag_zhou',st:'已撤回',wdAt:agoFull(6,'16:02:47'),files:{form:wdF('提现申请表.jpg'),inv:[{name:'增值税专用发票.pdf',fail:true},{name:'增值税专用发票.ofd',fail:true}]}},
 {no:'WD2026111909472215',agent:'AG01',tp:'智能校徽',acct:'A1',rate:6,amt:200000,at:agoHrFull(2),by:'ag_zhou',st:'待审核',files:{form:wdF('提现申请表.jpg'),inv:wdF('增值税专用发票.pdf')}},
 {no:'WD2026110814302261',agent:'AG02',tp:'智能校徽',acct:'A3',rate:6,amt:300000,at:agoFull(14,'14:30:22'),by:'ag_xu',st:'已打款',rv:'ops_chen',rvAt:agoFull(13,'10:05:48'),rvNote:'资料齐全，审核通过',payAt:agoFull(11,'15:20:31'),payNo:'BK2026111115203107',payBy:'ops_liu',files:{form:wdF('提现申请表.jpg'),inv:wdF('增值税专用发票.ofd')}},
 {no:'WD2026112010254418',agent:'AG02',tp:'智能校徽',acct:'A3',rate:3,amt:150000,at:agoWdFull(2,'10:25:44'),by:'ag_he',st:'待审核',files:{form:wdF('提现申请表.jpg'),inv:wdF('增值税专用发票.pdf')}}
]}
function wdState(){let s=null;try{s=JSON.parse(localStorage.getItem(WD_KEY)||'null')}catch(e){}return s&&Array.isArray(s.add)?Object.assign({patch:{},accts:[],acctDel:[],acctDelBy:{}},s):{add:[],patch:{},accts:[],acctDel:[],acctDelBy:{}}}
function wdSave(fn){const s=wdState();fn(s);try{localStorage.setItem(WD_KEY,JSON.stringify(s))}catch(e){}}
/* 本地存储里旧类型（校徽分润 / 服务补贴）的新增单统一归为当前唯一类型 */
function wdList(){const s=wdState();return wdSeed().concat(s.add).map(r=>Object.assign({},r,s.patch[r.no]||{},WD_TYPES.includes(r.tp)?{}:{tp:WD_TYPES[0]}))}
function wdPatch(no,p){wdSave(s=>{s.patch[no]=Object.assign(s.patch[no]||{},p)})}
const wdAccts=()=>WD_ACCT_SEED.concat(wdState().accts);
/* 收款账号删除为软删除（acctDel 记账号 ID）：不再出现在申请提现的账号下拉与管理列表中；历史提现单仍按 ID 回查显示当时的账户（正式实现在提交时把账户信息快照到提现单） */
const wdAcctLive=a=>!wdState().acctDel.includes(a.id);
/* 提现申请材料示意图：代理商上传的文件不跨页面保存，原型按申请数据生成提现申请表 / 增值税专票示意图（k：form | inv），两端详情的缩略图与预览共用；
   提现发票为电子发票原文件（PDF / OFD），真实产品的缩略图与预览为发票文件的版式渲染 */
const AG_TAXNO={AG01:'91330108MA2HHZX36K',AG02:'91330105MA2JYH8L4P'};
function wdDocSvg(r,k){
  const a=wdAccts().find(x=>x.id===r.acct)||{},ag=(AGENTS[r.agent||'AG01']||{}).name||'—',d=r.at.slice(0,10).split('-');
  const T=(x,y,t,o)=>'<text x="'+x+'" y="'+y+'"'+(o||'')+'>'+t+'</text>';
  if(k==='inv'){
    const net=r.invList?wdInvLines(r).reduce((a,x)=>a+x[1],0):Math.round(r.amt/(1+r.rate/100)),tax=r.amt-net,c='#a0522d';
    return '<svg viewBox="0 0 440 270" font-size="10" fill="#333" style="display:block;width:100%;height:auto;background:#fffdf8;box-shadow:0 1px 5px rgba(14,33,64,.22)">'+
      T(220,30,'增值税专用发票',' text-anchor="middle" font-size="17" font-weight="700" fill="'+c+'"')+
      '<line x1="160" y1="37" x2="280" y2="37" stroke="'+c+'"/><line x1="160" y1="40" x2="280" y2="40" stroke="'+c+'"/>'+
      T(424,58,'开票日期：'+d[0]+'年'+d[1]+'月'+d[2]+'日',' text-anchor="end"')+
      '<rect x="16" y="66" width="408" height="188" fill="none" stroke="'+c+'"/>'+
      '<line x1="16" y1="116" x2="424" y2="116" stroke="'+c+'"/><line x1="16" y1="176" x2="424" y2="176" stroke="'+c+'"/><line x1="16" y1="204" x2="424" y2="204" stroke="'+c+'"/>'+
      '<line x1="56" y1="66" x2="56" y2="116" stroke="'+c+'"/><line x1="56" y1="204" x2="56" y2="254" stroke="'+c+'"/>'+
      T(22,86,'购买方',' font-size="9" fill="'+c+'"')+T(64,84,'名称：阳光智园科技有限公司')+T(64,102,'统一社会信用代码 / 纳税人识别号：91110105MA001GMC4A')+
      T(24,134,'项目名称',' fill="'+c+'"')+T(190,134,'金额',' fill="'+c+'"')+T(270,134,'税率',' fill="'+c+'"')+T(340,134,'税额',' fill="'+c+'"')+
      T(24,156,r.invList?'（详见销货清单）':r.invItem||'*信息技术服务*技术服务费')+T(190,156,(net/100).toFixed(2))+T(270,156,r.rate+'%')+T(340,156,(tax/100).toFixed(2))+
      T(24,194,'价税合计',' fill="'+c+'"')+T(190,194,'（小写）¥'+(r.amt/100).toFixed(2),' font-weight="700"')+
      T(22,226,'销售方',' font-size="9" fill="'+c+'"')+T(64,224,'名称：'+ag)+T(64,242,'统一社会信用代码 / 纳税人识别号：'+(AG_TAXNO[r.agent||'AG01']||'—'))+
      '</svg>';
  }
  const row=(y,l,v)=>'<line x1="30" y1="'+(y+8)+'" x2="390" y2="'+(y+8)+'" stroke="#e2e5ea"/>'+T(36,y,l,' fill="#666"')+T(150,y,v);
  return '<svg viewBox="0 0 420 300" font-size="11" fill="#333" style="display:block;width:100%;height:auto;background:#fff;box-shadow:0 1px 5px rgba(14,33,64,.22)">'+
    T(210,36,'代理商提现申请表',' text-anchor="middle" font-size="16" font-weight="700"')+
    row(70,'代理商名称',ag)+row(96,'提现类型',r.tp)+row(122,'提现金额',fmtK(r.amt)+'（发票税率 '+r.rate+'%）')+
    row(148,'收款账户名称',a.name||'—')+row(174,'开户行',a.bank||'—')+row(200,'对公银行账号',a.no||'—')+row(226,'申请日期',d[0]+' 年 '+d[1]+' 月 '+d[2]+' 日')+
    T(36,266,'经办人：'+(AGENT_USERS[r.by]||'—'),' fill="#666"')+T(240,266,'单位盖章：',' fill="#666"')+
    '<circle cx="335" cy="258" r="30" fill="none" stroke="#e0383e" stroke-width="2" opacity=".85"/><text x="335" y="262" text-anchor="middle" font-size="9" fill="#e0383e" opacity=".85">'+ag.slice(0,6)+'</text>'+
    '</svg>';
}
/* 销货清单各行：[项目名称, 金额, 税额]（分），按代理学校 × 年级列出 */
function wdInvLines(r){
  const sc=(AGENTS[r.agent||'AG01']||{}).schools||['—'],gr=['一年级','二年级','三年级','四年级','五年级'];
  return (r.invList||[]).map((g,i)=>{const n=Math.round(g/(1+r.rate/100));return ['*信息技术服务*技术服务费（'+sc[i%sc.length]+' '+gr[(i>>1)%gr.length]+'）',n,g-n]});
}
/* 销货清单示意图（发票第 2 页） */
function wdInvListSvg(r){
  const ag=(AGENTS[r.agent||'AG01']||{}).name||'—',d=r.at.slice(0,10).split('-'),c='#a0522d',ls=wdInvLines(r),net=ls.reduce((a,x)=>a+x[1],0);
  const T=(x,y,t,o)=>'<text x="'+x+'" y="'+y+'"'+(o||'')+'>'+t+'</text>',y0=92,h=15,yb=y0+ls.length*h;
  return '<svg viewBox="0 0 440 '+(yb+44)+'" font-size="9" fill="#333" style="display:block;width:100%;height:auto;background:#fffdf8;box-shadow:0 1px 5px rgba(14,33,64,.22)">'+
    T(220,28,'销售货物或者提供应税劳务、服务清单',' text-anchor="middle" font-size="14" font-weight="700" fill="'+c+'"')+
    T(16,50,'购买方名称：阳光智园科技有限公司')+T(16,64,'销售方名称：'+ag)+T(424,64,'开票日期：'+d[0]+'年'+d[1]+'月'+d[2]+'日',' text-anchor="end"')+
    '<rect x="16" y="72" width="408" height="'+(yb+18-72)+'" fill="none" stroke="'+c+'"/><line x1="16" y1="'+y0+'" x2="424" y2="'+y0+'" stroke="'+c+'"/><line x1="16" y1="'+yb+'" x2="424" y2="'+yb+'" stroke="'+c+'"/>'+
    T(24,85,'序号',' fill="'+c+'"')+T(52,85,'项目名称',' fill="'+c+'"')+T(318,85,'金额',' text-anchor="end" fill="'+c+'"')+T(356,85,'税率',' text-anchor="end" fill="'+c+'"')+T(416,85,'税额',' text-anchor="end" fill="'+c+'"')+
    ls.map((x,i)=>{const y=y0+h*i+11;return T(30,y,i+1,' text-anchor="middle"')+T(52,y,x[0])+T(318,y,(x[1]/100).toFixed(2),' text-anchor="end"')+T(356,y,r.rate+'%',' text-anchor="end"')+T(416,y,(x[2]/100).toFixed(2),' text-anchor="end"')}).join('')+
    T(52,yb+12,'合计',' fill="'+c+'"')+T(318,yb+12,(net/100).toFixed(2),' text-anchor="end" font-weight="700"')+T(416,yb+12,((r.amt-net)/100).toFixed(2),' text-anchor="end" font-weight="700"')+
    T(424,yb+34,'价税合计（小写）¥'+(r.amt/100).toFixed(2),' text-anchor="end"')+
    '</svg>';
}
/* 一个文件的各页示意图：带销货清单的发票为 2 页，其余 1 页 */
function wdDocPages(r,k,f){return k==='inv'&&r.invList&&f&&f.pages>1?[wdDocSvg(r,k),wdInvListSvg(r)]:[wdDocSvg(r,k)]}
/* 申请材料缩略图：缩小显示示意图（真实产品为上传图片或电子发票首页的缩略图），文件名在格子下方；onclick(i) 返回第 i 张的点击脚本。样式见下方注入的样式 */
function wdDocThumbs(r,k,onclick,img){return docThumbs(r.files[k],wdDocSvg(r,k),onclick,img)}
/* 通用文件缩略图：files 为 [{name,pages,fail}]，svg 为首页示意图（img(f) 返回图片地址时显示原图），onclick(i) 返回点击脚本；
   多页文件右下角标「共 N 页」；渲染失败的显示格式图标（docFmtIcon）+「无法预览」，仍可点开（预览弹窗里只能下载原文件） */
/* 文件格式图标：纸张外形 + 格式色标（PDF 红、OFD 橙，其余灰），按文件扩展名取。用在显示不了缩略图的地方：渲染失败的版式文件、表单里已选未提交的版式文件 */
const DOC_FMT_C={PDF:'#e5484d',OFD:'#e8830c'};
function docFmtIcon(name){
  const m=/\.([a-z0-9]{1,4})$/i.exec(name||''),ext=m?m[1].toUpperCase():'';
  return '<svg class="doc-fmt" viewBox="0 0 40 46" role="img" aria-label="'+(ext||'文件')+'">'+
    '<path d="M11 1h16l10 10v31a3 3 0 01-3 3H11a3 3 0 01-3-3V4a3 3 0 013-3z" fill="#fff" stroke="#cdd3de" stroke-width="1.4" stroke-linejoin="round"/>'+
    '<path d="M27 1v7a3 3 0 003 3h7" fill="none" stroke="#cdd3de" stroke-width="1.4" stroke-linejoin="round"/>'+
    (ext?'<rect x="1" y="21" width="31" height="16" rx="3" fill="'+(DOC_FMT_C[ext]||'#8a93a2')+'"/>'+
      '<text x="16.5" y="32.8" text-anchor="middle" font-size="'+(ext.length>3?8.5:10.5)+'" font-weight="700" fill="#fff" font-family="-apple-system,BlinkMacSystemFont,Helvetica Neue,Arial,sans-serif">'+ext+'</text>'
      :'<path d="M14 22h17M14 29h17M14 36h10" stroke="#cdd3de" stroke-width="1.6" stroke-linecap="round"/>')+'</svg>';
}
function docThumbs(files,svg,onclick,img){
  return '<div class="up-grid">'+files.map((f,i)=>{const src=!f.fail&&img&&img(f);return '<div class="doc-it"><div class="up-box has clk doc-thumb'+(f.fail?' fail':'')+'" title="预览" onclick="'+onclick(i)+'">'+
    (f.fail?'<div class="doc">'+docFmtIcon(f.name)+'无法预览</div>':src?'<img src="'+src+'" alt="" style="width:100%;height:100%;object-fit:contain">':svg)+
    (!f.fail&&f.pages>1?'<span class="doc-pg">共 '+f.pages+' 页</span>':'')+'</div><div class="doc-nm">'+f.name+'</div></div>'}).join('')+'</div>';
}
/* ---------- 文件预览弹窗（两端共用，填充各页的 #m-file，显示与关闭由页面自己处理） ----------
   口径：PDF / OFD（提现发票、转账回单）上传后由服务端逐页渲染成图片——缩略图取首页，预览把各页纵向排开、超出高度在预览区内滚动，多页时标页码；
   渲染失败（文件损坏、加密等）时缩略图与预览都显示该文件的格式图标，只能下载原文件；图片（JPG / PNG）看原图。底部一律有「下载原文件」。
   原型：文件不跨页面保存，各页为按业务数据生成的示意图（本页刚上传的图片显示原图）；「下载原文件」对本页刚上传的文件下载原文件，其余只提示。
   o：{title 材料名称, f 文件, pages 各页 HTML, info 预览区下方的字段, url 本页上传的原文件地址, close 关闭脚本} */
var DOC_PV=null;
function docPvFill(o){
  const f=o.f,pages=f.fail?null:o.pages,n=pages?pages.length:0;
  DOC_PV={name:f.name,url:o.url||''};
  document.getElementById('mfv-hd').innerHTML=o.title+'　<span style="font-weight:400">'+f.name+'</span>'+(n>1?'<span class="fv-cnt">共 '+n+' 页</span>':'');
  document.getElementById('mfv-bd').innerHTML=(pages?'<div class="fv-pages">'+pages.map((p,i)=>'<div class="fv-pg">'+p+'</div>'+(n>1?'<div class="fv-pgn">第 '+(i+1)+' / '+n+' 页</div>':'')).join('')+'</div>'
    :'<div class="fv-stage" style="flex-direction:column;gap:12px;padding:32px 20px"><span class="fv-fic">'+docFmtIcon(f.name)+'</span>'+
      '<div style="text-align:center;line-height:1.6">该文件暂时无法预览<br><span style="font-size:12px;color:var(--color-text-muted)">请下载原文件后在本地查看</span></div></div>')+(o.info||'');
  document.getElementById('mfv-ft').innerHTML='<button class="btn" onclick="'+o.close+'">关闭</button><button class="btn'+(pages?'':' btn-primary')+'" onclick="docDl()">下载原文件</button>';
}
function docDl(){
  const d=DOC_PV;if(!d)return;
  if(d.url){const a=document.createElement('a');a.href=d.url;a.download=d.name;document.body.appendChild(a);a.click();a.remove();return}
  toast('演示原型：下载原文件 '+d.name+'（略）');
}
/* 转账回单（银行电子回单）：运管确认打款、结清（退还 / 补缴）时选传，打款后可在详情补传；JPG / PNG / PDF，单个不超过 10MB，最多 3 个，传后不可删除。
   回单为打款凭证，流水号仍必填（检索、对账、通知都用流水号）。文件不跨页面保存，原型按打款数据生成回单示意图，两端缩略图与预览共用。
   o：{at 交易时间, no 流水号, amt 分, from / to:{name, bank, no}, memo 用途} */
const RC_MAX=3,RC_SIZE=10*1024*1024;
const PLAT_BANK={name:'阳光智园科技有限公司',bank:PLAT_INV.find(x=>x[0]==='开户银行')[1],no:PLAT_INV.find(x=>x[0]==='银行账号')[1]};
function rcptSvg(o){
  const T=(x,y,t,a)=>'<text x="'+x+'" y="'+y+'"'+(a||'')+'>'+t+'</text>',c='#1f5f9e',f=o.from||{},t=o.to||{};
  const cell=(x,y,l,v)=>T(x,y,l,' fill="#666"')+T(x+52,y,v||'—');
  return '<svg viewBox="0 0 440 280" font-size="10" fill="#333" style="display:block;width:100%;height:auto;background:#fbfdff;box-shadow:0 1px 5px rgba(14,33,64,.22)">'+
    T(220,30,'网上银行电子回单',' text-anchor="middle" font-size="16" font-weight="700" fill="'+c+'"')+
    T(24,54,'交易时间：'+(o.at||'—').slice(0,19))+T(416,54,'交易流水号：'+(o.no||'—'),' text-anchor="end"')+
    '<rect x="16" y="64" width="408" height="190" fill="none" stroke="'+c+'"/><line x1="220" y1="64" x2="220" y2="148" stroke="'+c+'"/>'+
    '<line x1="16" y1="148" x2="424" y2="148" stroke="'+c+'"/><line x1="16" y1="184" x2="424" y2="184" stroke="'+c+'"/><line x1="16" y1="218" x2="424" y2="218" stroke="'+c+'"/>'+
    T(24,82,'付款人',' font-weight="700" fill="'+c+'"')+cell(24,102,'户名',f.name)+cell(24,120,'账号',f.no)+cell(24,138,'开户行',(f.bank||'').replace('股份有限公司','').slice(0,13))+
    T(228,82,'收款人',' font-weight="700" fill="'+c+'"')+cell(228,102,'户名',t.name)+cell(228,120,'账号',t.no)+cell(228,138,'开户行',(t.bank||'').replace('股份有限公司','').slice(0,13))+
    T(24,171,'金额（小写）',' fill="#666"')+T(110,171,fmtK(o.amt||0),' font-weight="700" font-size="12"')+
    T(24,206,'用途',' fill="#666"')+T(110,206,o.memo||'—')+
    T(24,240,'回单状态：交易成功',' fill="#666"')+
    '<ellipse cx="370" cy="236" rx="34" ry="14" fill="none" stroke="#e0383e" stroke-width="1.6" opacity=".85"/><text x="370" y="239.5" text-anchor="middle" font-size="8.5" fill="#e0383e" opacity=".9">电子回单专用章</text>'+
    '</svg>';
}
/* 提现单的回单数据：平台对公账户 → 代理商收款账户 */
const wdRcpt=r=>({at:r.payAt,no:r.payNo,amt:r.amt,from:PLAT_BANK,to:wdAccts().find(x=>x.id===r.acct)||{},memo:'代理商提现 '+r.no});
/* 结清的回单数据：退还为平台 → 代理商收款账户；补缴为代理商对公账户 → 平台 */
function agsRcpt(d,agent){
  const ag=wdAccts().find(x=>x.id===d.acct)||wdAccts().find(x=>(x.agent||'AG01')===agent)||{name:(AGENTS[agent]||{}).name};
  return d.kind==='退还'?{at:d.at,no:d.payNo,amt:d.amt,from:PLAT_BANK,to:ag,memo:'代理商结清退还'}:{at:d.at,no:d.payNo,amt:d.amt,from:ag,to:PLAT_BANK,memo:'代理商结清补缴'};
}
/* 校验选中的回单文件，合并进 list（{name,size,k,pdf}）：图片读成 dataURL（本页预览原图）、PDF 生成本地对象地址（本页下载原文件），都存 imgs[k]；返回错误文案或 ''，done 在图片读完后回调 */
function rcPick(fs,list,imgs,done){
  let err='';
  for(const f of fs){
    if(list.length>=RC_MAX){err='最多上传 '+RC_MAX+' 个';break}
    const isImg=/^image\/(png|jpeg)$/.test(f.type),isPdf=/\.pdf$/i.test(f.name)||f.type==='application/pdf';
    if(!isImg&&!isPdf){err='仅支持 JPG / PNG 图片或 PDF';continue}
    if(f.size>RC_SIZE){err='单个文件不能超过 10MB';continue}
    const it={name:f.name,size:f.size,k:'rc'+Date.now()+Math.random().toString(36).slice(2,6)};list.push(it);
    if(isImg){const rd=new FileReader();rd.onload=()=>{imgs[it.k]=rd.result;done&&done()};rd.readAsDataURL(f)}
    else{it.pdf=true;imgs[it.k]=URL.createObjectURL(f)}
  }
  return err;
}
(function(){const st=document.createElement('style');st.textContent=
  '.doc-it{display:flex;flex-direction:column;gap:4px;width:120px}'+
  '.up-box.doc-thumb{width:120px;height:96px;padding:8px;background:#eef0f4;border:1px solid var(--color-border,#e5e7eb);border-style:solid;overflow:hidden;align-items:flex-start;justify-content:center;cursor:pointer}'+
  '.up-box.doc-thumb:hover{border-color:var(--color-primary,#2f6bff)}'+
  '.up-box.doc-thumb>svg{width:100%!important;height:auto!important;flex-shrink:0}'+
  '.doc-nm{font-size:11px;color:var(--color-text-secondary,#5b6475);text-align:center;word-break:break-all;line-height:1.4}'+
  '.up-box.doc-thumb{position:relative}.up-box.doc-thumb.fail{align-items:center;background:#fafbfe}'+
  '.doc-pg{position:absolute;right:4px;bottom:4px;background:rgba(17,24,39,.62);color:#fff;font-size:10px;line-height:1;padding:3px 6px;border-radius:8px}'+
  /* 预览弹窗：有预览页时加宽到 720px；各页纵向排开，超出高度在预览区内滚动（下方字段与底部按钮不动） */
  '#m-file .modal-box:has(.fv-pages){width:720px!important}'+
  '.fv-pages{background:var(--color-neutral-bg,#f5f6f8);border:1px solid var(--color-border,#e5e7eb);border-radius:8px;padding:16px 12px;margin-bottom:14px;max-height:calc(84vh - 236px);min-height:160px;overflow-y:auto;display:flex;flex-direction:column;align-items:center;gap:8px}'+
  '.fv-pages:last-child{margin-bottom:0}.fv-pg{width:100%;flex-shrink:0}.fv-pg img{display:block;max-width:100%;margin:0 auto;box-shadow:0 1px 5px rgba(14,33,64,.22)}'+
  '.fv-pgn{font-size:11px;line-height:1.4;color:var(--color-text-muted,#8a93a2);flex-shrink:0;margin-bottom:8px}.fv-pgn:last-child{margin-bottom:0}'+
  '.fv-cnt{margin-left:10px;font-size:12px;font-weight:400;color:var(--color-text-muted,#8a93a2)}'+
  '.fv-fic svg{width:56px;height:64px;display:block}.up-box .doc svg.doc-fmt{width:36px;height:41px}';
  document.head.appendChild(st)})();
/* 审核备注：待打款阶段被驳回的（rj*，不覆盖原审核通过记录）显示驳回原因，否则显示审核意见 / 驳回原因 */
const wdNote=r=>r.rjAt?r.rjNote:(r.rvNote||'');
const acctTxt=a=>a?a.bank.replace(/股份有限公司/,'')+' · 尾号 '+a.no.slice(-4):'—';

/* =================================================================
   代理商操作日志（两端共用）：代理商端「系统设置 · 操作日志」只列本代理商，有该页「查看」权限的账号可见；
   运管端「操作日志」合并列出，操作人注明所属代理商。只追加，不可修改或删除。
   - 退款申请 / 提现申请的提交与撤回、收款账户的新增与删除、发起退款（直接退款）与取消办理：由申请单、直接操作与账户数据现算（同运管审核日志的补录法），恢复对应演示数据即随之复原
   - 确认下单、批次发货（开通发货权限的代理商）、角色管理、账号管理、导出数据、查看证件照、查看手机号、下载矢量文件：页面写入 AGLOG_KEY；
     代理商端的办理数据只做内存演示、刷新恢复，这几类日志保留到「清空新写入的操作日志」
   - 种子：代理学校历史批次的确认下单（代理学校的确认下单由代理商负责，见 docs/design.md 16.8；发货权限默认不开通，历史发货由平台处理、不记代理商日志），由办理记录的批次现算
   ================================================================= */
const AGLOG_KEY='zxh_agent_oplog_v2';   // 日志字段口径变了就升版本号，让各人浏览器里按旧口径写下的记录失效（v2：查看证件照的对象由证件照编号改为办理记录）
/* 代理商账号所属代理商（在用的账号）。ag_zhou 为 AG01 的基础管理员账号（平台开户时创建，不在代理商端账号管理中，见 agent-trade.html 的 AG_BASE）；
   AG01 其余账号的资料（角色、手机号等）在代理商端「系统设置 · 账号管理」维护（agent-trade.html 的 AG_ACCTS），
   那里添加、删除账号或改姓名时同步改写本表、AGENT_USERS 与 AG_USERS_DEL（页面内存，刷新恢复） */
const AG_MEMBER={ag_zhou:'AG01',ag_cheng:'AG01',ag_lin:'AG01',ag_lu:'AG01',ag_wang:'AG01',ag_xu:'AG02',ag_he:'AG02'};
const AG_IP={ag_zhou:'115.236.18.42',ag_cheng:'115.236.18.44',ag_lin:'115.236.18.57',ag_lu:'115.236.18.61',ag_wang:'115.236.18.42',ag_xu:'183.129.40.16',ag_he:'183.129.40.23'};
/* 种子日志的经办人：历史批次的确认下单固定由这几位轮流经办，不随账号增删变化 */
const AG_SEED_BY={AG01:['ag_zhou','ag_lin'],AG02:['ag_xu','ag_he']};
/* 已删除的代理商账号：只留用户名、姓名（删除时的快照）与所属代理商，历史日志仍归属原代理商；操作人筛选里有过操作记录的仍可选到（标「已删除」，排在末尾） */
const AG_USERS_DEL={ag_tang:'AG01'};
const agOfUser=u=>AG_MEMBER[u]||AG_USERS_DEL[u]||'';
/* 某账号的曾用名：取它在日志里出现过、与当前姓名不同的姓名快照（不另建改名历史表） */
const logAlias=(logs,u,cur)=>[...new Set(logs.filter(l=>l.nm&&l.nm!==cur&&String(l.actor).replace('（高权限）','')===u).map(l=>l.nm))];
/* 代理商操作类型（两端日志页的展示范围；查看证件照、查看手机号、下载矢量文件为敏感数据访问留痕，两端都展示） */
const AG_LOG_TYPES=['确认下单','批次支付','确认生产','明细导出','批次发货','取消办理','直接退款','发起退款','申请退款','撤回退款申请','提现申请','撤回提现申请','收款账户','提交充值申请','重新提交充值申请','撤回充值申请','钱包充值','关闭充值支付单','产品与价格','保存点评卡套餐','德育点评卡套餐','代理商档案','新增收货地址','编辑收货地址','删除收货地址','设为默认地址','确认收货','角色管理','账号管理','导出数据','查看证件照','查看手机号','下载矢量文件','代发通知','代发定时通知','修改通知','删除通知','删除定时通知','新增代理商客服','编辑客服','删除客服','设置默认客服','修改关联学校','提出反馈','回复反馈','反馈追问','新增学校客户','编辑学校客户','学校合同管理','考勤设备配置'];
/* 操作类型筛选的业务分组（运管端、代理商端操作日志的类型联想下拉共用）：按业务块而不是按操作方分组，两端同名的类型只列一次；
   后续阶段的类型（退款重试、渠道回调、自动退回、超时关单、新增承运商）也在分组内占位，是否展示由各端的类型白名单决定 */
const LOG_TYPE_GROUPS=[
 ['德育点评卡',['保存点评卡套餐','德育点评卡套餐','批次支付','确认生产','明细导出','直接退款','产品与价格']],
 ['订单与发货',['确认下单','批次发货','取消办理','确认收货','超时关单']],
 ['退款',['发起退款','申请退款','撤回退款申请','审核退款申请','置退款关闭','退款重试','渠道回调','自动退回']],
 ['钱包与财务结算',['提交充值申请','重新提交充值申请','撤回充值申请','钱包充值','关闭充值支付单','提现申请','撤回提现申请','审核提现申请','提现打款','代理商结算','收款账户']],
 ['代理商档案与客户',['代理商档案','新增收货地址','编辑收货地址','删除收货地址','设为默认地址','新增学校客户','编辑学校客户','学校合同管理','考勤设备配置']],
 ['家校通知',['代发通知','代发定时通知','修改通知','删除通知','删除定时通知']],
 ['客服管理',['新增代理商客服','编辑客服','删除客服','设置默认客服','修改关联学校']],
 ['用户反馈',['提出反馈','回复反馈','反馈追问']],
 ['数据导出与访问',['导出数据','查看证件照','查看手机号','下载矢量文件']],
 ['系统设置',['承运商启停','新增承运商','短信提醒设置','角色管理','账号管理']]];
/* ---------- 操作日志列表与详情（运管端、代理商端共用口径） ----------
   日志是低频备查：列表一行一条，操作对象只显示文字、不做跳转（编号用等宽字，台账名、收款账户、承运商、角色、账号、代理商等名称用正文字体），
   操作详情单行省略；点行（行末「详情」为主入口，见 assets/row-click.js）拉出日志详情抽屉，列全部字段与完整详情，编号可复制。
   想看单据现状：复制编号到对应页面搜索——不为每类对象各做一种打开方式 */
const logEsc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* 操作对象是否为编号或包含业务编号（MC/DK/MCR/MCA/WRA/WL/MP/SS/RO/RT/PM/RA/WD/FH/HT/VF/反馈编号等） */
const LOG_NO_RE=/\b((?:MC|DK|MCR|MCA|MRT|WRA|WL|WP|MP|SS|RO|RT|PM|RA|WD|FH|HT|LG|BK)\d{6,}|[PTSA][WJ]\d{6,}|VF-[A-Za-z0-9-]+)\b/;
const logExtractNo=t=>{const m=String(t||'').match(LOG_NO_RE);return m?m[1]:''};
const logIsNo=t=>/^(SS|RO|RT|PM|RA|WD|FH|MP|DK|MC|MCA|MCR|MRT|WL|WP|WRA|HT|LG|BK|[PTSA][WJ])\d|^VF-/.test(String(t||''));
function logTargetTxt(t,withCopy){
  if(!t)return '—';
  const s=String(t);
  if(logIsNo(s))return '<span class="mono">'+logEsc(s)+'</span>'+(withCopy?cp(s):'');
  const m=s.match(LOG_NO_RE);
  if(m){
    const idx=m.index,no=m[1];
    return logEsc(s.slice(0,idx))+'<span class="mono">'+logEsc(no)+'</span>'+(withCopy?cp(no):'')+logEsc(s.slice(idx+no.length));
  }
  return logEsc(s);
}
/* 列表行（两端共用）：who 为操作人单元格内容，i 为当前页内的行号（详情按行号取） */
function logRowHtml(l,i,who,tagMap){
  return '<tr><td style="white-space:nowrap;font-variant-numeric:tabular-nums">'+l.t+'</td><td style="white-space:nowrap">'+who+'</td><td style="white-space:nowrap">'+tag(l.type,tagMap)+'</td>'+
    '<td style="white-space:nowrap;max-width:240px;overflow:hidden;text-overflow:ellipsis" title="'+logEsc(l.target||'')+'">'+logTargetTxt(l.target,false)+'</td><td class="lg-dc"><div class="lg-dt" title="'+logEsc(l.detail)+'">'+logEsc(l.detail)+'</div></td>'+
    '<td><span class="mono" style="color:var(--color-text-muted)">'+logEsc(l.ip||'--')+'</span></td>'+
    '<td><button class="act row-main" onclick="openLog('+i+')">详情</button></td></tr>';
}
/* 日志详情抽屉正文（OL-02）：who 为操作人，ag 为所属代理商（仅展示所属代理商，不展示操作端/所属学校） */
function logDetailHtml(l,who,ag,tagMap){
  return kv('操作时间','<span class="mono" style="font-variant-numeric:tabular-nums">'+logEsc(l.t)+'</span>')+
    kv('操作人',who)+(ag?kv('所属代理商',logEsc(ag)):'')+
    kv('操作类型',tag(l.type,tagMap))+
    kv('操作对象',logTargetTxt(l.target,true))+
    kv('操作详情','<span class="lg-full">'+logEsc(l.detail)+'</span>')+
    kv('来源 IP',l.ip&&l.ip!=='—'&&l.ip!=='--'?'<span class="mono">'+logEsc(l.ip)+'</span>':'--');
}
(function(){const st=document.createElement('style');st.textContent=
  'td.lg-dc{max-width:0;width:100%}'+   /* 其余列按内容定宽、不换行，操作详情列吃掉余下宽度，内容超出单行省略 */
  '.lg-dt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.lg-full{display:block;background:#f8fafc;border:1px solid #eef0f4;border-radius:6px;padding:10px 12px;margin-top:2px;white-space:pre-wrap;word-break:normal;overflow-wrap:anywhere;line-height:1.75;font-size:12.5px}';
  document.head.appendChild(st)})();
/* 取某端展示范围内的类型候选（带组名 g），不在分组表里的类型归「其他」兜底，避免新增类型漏出下拉 */
function logTypeOpts(types){
  const out=[];LOG_TYPE_GROUPS.forEach(([g,ts])=>ts.forEach(t=>{if(types.includes(t))out.push({v:t,n:t,g:g})}));
  types.forEach(t=>{if(!out.some(o=>o.v===t))out.push({v:t,n:t,g:'其他'})});
  return out;
}
const AG_LOG_SEED=(function(){
  const out=[],bs={};
  ORDERS.forEach(o=>{
    const ag=o.ag;
    if(!ag||!o.batch)return;
    (bs[o.batch]=bs[o.batch]||{ag:ag,os:[]}).os.push(o);
  });
  Object.keys(bs).forEach(b=>{
    const g=bs[b],o=g.os[0],us=AG_SEED_BY[g.ag],by=us[+b.slice(-1)%us.length];
    const cards=g.os.reduce((s,x)=>s+x.items.length,0);
    if(o.prodAt)out.push({t:fullTs(o.prodAt,b),actor:by,ip:AG_IP[by],type:'确认下单',target:b,detail:o.sc+' · '+g.os.length+' 单 '+cards+' 张'+(sh=>sh?' · 收货：'+[sh.name,sh.tel,sh.addr].join(' '):'')((SCHOOLS.find(x=>x.name===o.sc)||{}).ship)});
  });
  return out;
})();
function agLogStored(){let s=null;try{s=JSON.parse(localStorage.getItem(AGLOG_KEY)||'null')}catch(e){}return Array.isArray(s)?s:[]}
/* 写入一条代理商操作日志（actor 为代理商账号；IP 为该账号的演示公网地址） */
function agLogAdd(type,target,detail,actor){
  const s=agLogStored();
  s.push({t:nowFull(),actor:actor,ip:AG_IP[actor]||'—',type:type,target:target,detail:detail});
  try{localStorage.setItem(AGLOG_KEY,JSON.stringify(s))}catch(e){}
}
function agLogReset(){try{localStorage.removeItem(AGLOG_KEY)}catch(e){}}
/* 由申请单与账户数据现算的日志 */
function agLogDerived(){
  const out=[],L=(t,actor,type,target,detail)=>{if(t&&actor)out.push({t:t,actor:actor,ip:AG_IP[actor]||'—',type:type,target:target,detail:detail})};
  raList().forEach(a=>{
    const o=ORDERS.find(x=>x.no===a.orderNo)||{},amt=raAmt(a);
    L(a.at,a.by,'申请退款',a.no,'办理记录 '+a.orderNo+' · '+(o.stu||'—')+' · '+a.bgs.length+' 枚 '+(amt>0?fmtK(amt):'零元回收作废')+'：'+a.note);
    if(a.st==='已撤回')L(a.wdAt,a.wdBy||a.by,'撤回退款申请',a.no,'办理记录 '+a.orderNo+' · '+(o.stu||'—')+' · 所选校徽解锁');
  });
  aoList().forEach(a=>{
    if(a.src==='ops'||(a.k!=='refund'&&a.k!=='cancel'))return;   // 运管的操作记在运管端日志（aoSeedLogs）
    const o=ORDERS.find(x=>x.no===a.orderNo)||{};
    if(a.k==='cancel'){L(a.at,a.by,'取消办理',a.orderNo,'代理商代取消（原状态 '+a.prev+'，无实付金额）· '+(o.stu||'—')+'：'+a.note);return}
    const r=REFUNDS.find(x=>x.no===a.rfNo),its=(o.items||[]).filter(it=>a.bgs.includes(it.bg)),amt=its.reduce((s,it)=>s+(it.free?0:it.unit),0);
    L(a.at,a.by,'发起退款',a.orderNo,(amt<=0?'零元退款（免费枚回收作废）':(r?r.type:'代理商退款')+' · '+a.bgs.length+' 枚 · '+fmt(amt))+' · 退款单 '+a.rfNo+' · '+(o.stu||'—')+'：'+a.note);
  });
  const accts=wdAccts();
  wdList().forEach(r=>{
    const ac=acctTxt(accts.find(x=>x.id===r.acct));
    L(r.at,r.by,'提现申请',r.no,r.tp+' '+fmtK(r.amt)+'（实扣 '+fmtK(wdCut(r))+'）· 发票税率 '+r.rate+'% · 收款账户 '+ac);
    if(r.st==='已撤回')L(r.wdAt,r.wdBy||r.by,'撤回提现申请',r.no,r.tp+' '+fmtK(r.amt)+' · 实扣 '+fmtK(wdCut(r))+' 退回结算余额');
  });
  const s=wdState();
  s.accts.forEach(a=>L(a.at,a.by,'收款账户',acctTxt(a),'新增 · '+a.name+' · '+a.bank+' · '+a.no));
  Object.keys(s.acctDelBy||{}).forEach(id=>{const a=accts.find(x=>x.id===id),d=s.acctDelBy[id];if(a)L(d.at,d.by,'收款账户',acctTxt(a),'删除 · '+a.name+' · '+a.bank+' · '+a.no)});
  return out;
}
/* 全部代理商操作日志（新到旧）；agent 传代理商 ID 则只返回该代理商账号的操作 */
/* 操作人筛选的演示日志：已删除账号的历史操作（删除后仍能按该账号查到）；改过名的账号（林佳怡曾用名「林佳宜」）——
   日志可带 nm 姓名快照（操作时的姓名，缺省即与当前姓名相同），列表按快照显示，候选按当前姓名显示并支持按曾用名检索 */
const AG_LOG_OFF=[{t:agoFull(16,'10:05:12'),actor:'ag_lin',nm:'林佳宜',ip:'115.236.18.57',type:'导出数据',target:'办理统计列表',detail:'CSV 2 条 · 时间范围：不限时间 · 办理统计_导出.csv'},
 {t:agoFull(12,'14:26:40'),actor:'ag_wang',ip:'115.236.18.42',type:'导出数据',target:'办理明细列表',detail:'CSV 6 单 · 时间范围：近 30 天 · 筛选：市实验一小 · 办理明细_导出.csv'},
 {t:agoFull(19,'16:08:31'),actor:'ag_tang',ip:'115.236.18.63',type:'导出数据',target:'退款单列表',detail:'CSV 2 单 · 时间范围：近 30 天 · 退款单_导出.csv'}];
function agLogs(agent){
  return AG_LOG_SEED.concat(AG_LOG_OFF,agLogStored(),agLogDerived())
    .filter(l=>!agent||agOfUser(l.actor)===agent)
    .sort((x,y)=>x.t<y.t?1:x.t>y.t?-1:0);
}

/* =================================================================
   代理商退款预留金与结清（两端共用，存 localStorage AGS_KEY，口径见 docs/design.md 16.13）
   退款预留金：结算余额中保留、不能提现的部分，用于代理学校的用户退款；本期统一 ¥2,000.00（WD_RESERVE），按代理商单独设置为后续阶段（运管端预览弹窗写入 reserve）。
     可提现金额 = 结算余额 − 退款预留金，不低于 0；预留金只冻结、不记流水。
   结清：本期不做终止合作，以「变更代理商」为界——代理商名下学校已全部变更（没有合作学校）且结算余额不为 0 时，运管端在「代理商结算明细」结清；
     该代理商的在途事项（退款中 / 退款异常的退款单、待审核的退款申请、待审核 / 待打款的提现申请、待入账的办理）全部完结才可结清，结清前代理商照常可提现；
     结清全部结算余额（含预留金）：余额为正 → 对公转账退还（结清退还，−）；为负 → 代理商对公转账补缴（代理商补缴，+）或平台直接核销（平台核销，+）。结清后结算余额归零。
   结清前支付、结清后才退款成功的，由平台承担，不记该代理商的退款扣减（agAfterDone）；
   结清后再分到学校即重新合作：新办理照常入账，结算余额从 ¥0.00 起算，预留金照常；可多次结清。
   state：{reserve:{AG01:分}, settle:{AG02:[{at, by, kind:'退还'|'补缴'|'核销', amt 分（正数）, payNo, acct, note, rcpt:[{name,size}] 转账回单, rcAt / rcBy 补传}]}, moved:['AG02'] 演示用（见 o.ag 快照处）, logs:[预留金调整日志]}
   ================================================================= */
const AGS_KEY='zxh_agent_settle_v1';
const AGS_KIND={'退还':'结清退还','补缴':'代理商补缴','核销':'平台核销'};
function agsState(){let s=null;try{s=JSON.parse(localStorage.getItem(AGS_KEY)||'null')}catch(e){}return Object.assign({reserve:{},settle:{},moved:[]},s||{})}
function agsSave(fn){const s=agsState();fn(s);try{localStorage.setItem(AGS_KEY,JSON.stringify(s))}catch(e){}}
function agsReset(){try{localStorage.removeItem(AGS_KEY)}catch(e){}}
const agReserve=a=>{const v=agsState().reserve[a||'AG01'];return v==null?WD_RESERVE:v};
/* 结清记录（按时间升序）；没有合作学校：名下学校已全部变更 */
const agSettles=a=>agsState().settle[a||'AG01']||[];
const agNoSchool=a=>!AGENTS[a||'AG01'].schools.length;
/* 可提现金额：结算余额 − 退款预留金，不低于 0 */
const agAvail=(bal,a)=>Math.max(0,bal-agReserve(a));
/* 办理记录是否计入该代理商：归属该代理商（下单时快照 o.ag，变更代理商不改写） */
const lgOwn=(o,agent)=>o.ag===agent;
/* 结清后才退款成功的（平台承担）：传退款单，所属办理在某次结清之前支付，且退款成功不早于那次结清 */
/* 退款时间多为分钟精度（「今日 HH:mm」），按分钟比较：与结清同一分钟的也算结清后 */
const agAfterDone=(r,agent)=>{
  const o=r.okAt&&ORDERS.find(x=>x.no===r.orderNo);if(!o||!o.payAt)return false;
  const p=lgTs(o.payAt,o.no+o.payAt),d=agSettles(agent).find(x=>x.at>p);
  return !!d&&lgTs(r.okAt,r.no).slice(0,16)>=d.at.slice(0,16);
};
function agsDoneNote(d,agent){
  const ac=d.acct&&wdAccts().find(x=>x.id===d.acct);
  if(d.kind==='退还')return '结清，结算余额（含退款预留金）对公转账退还'+(ac?'至 '+ac.bank+' '+ac.no.slice(-4):'')+'，转账流水号 '+d.payNo;
  if(d.kind==='补缴')return '结清，结算余额为负，代理商对公转账补缴，收款流水号 '+d.payNo;
  return '结清，结算余额为负，平台核销：'+d.note;
}
/* 结清前须完结的在途事项（运管端结清弹窗逐项检查；ords / rfs 传页面内的办理记录与退款单，wds 传提现申请列表） */
function agsPending(agent,ords,rfs,wds){
  return [
    {k:'rf',n:'在途退款',d:'退款中 / 退款异常的退款单',list:rfs.filter(r=>['退款中','退款异常'].includes(r.st)&&(ORDERS.find(o=>o.no===r.orderNo)||{}).ag===agent).map(r=>r.no)},
    {k:'ra',n:'退款申请',d:'待审核的代理商退款申请',list:raList().filter(a=>(a.agent||'AG01')===agent&&a.st==='待审核').map(a=>a.no)},
    {k:'wd',n:'提现申请',d:'待审核 / 待打款的提现申请',list:wds.filter(r=>(r.agent||'AG01')===agent&&['待审核','待打款'].includes(r.st)).map(r=>r.no)},
    {k:'in',n:'待入账',d:'今日支付、次日 00:00 入账的办理',list:lgPending(agent).map(x=>x.o.no)}
  ];
}

/* =================================================================
   结算明细（结算流水）：代理商结算余额的逐笔变动，代理商端「结算明细」与运管端「结算明细」共用
   余额池口径：提现不对应具体办理记录，流水按时间逐笔加减，每行带变动后的结算余额，末行余额 = 结算余额（已入账 − 退款扣减 − 处理中 / 已打款的实扣金额 ± 结清）；
   可提现金额 = 结算余额 − 退款预留金（不低于 0），预留金只冻结、不记流水。
   变动类型：
     办理入账（+）：办理记录支付成功次日 00:00:00 入账（不等办理完成），金额 = 入账时的应结算金额（入账前已退款的校徽不计）；
     退款扣减（−）：已入账的单退款成功（不论办理是否完成，含取消），扣回 退款金额 − 所退校徽的渠道价合计（渠道价随退款退回，由平台承担）；零元退款无资金变动不记；
     提现申请扣除（−）：提交提现即扣实扣金额（提现金额 + 补税金额），打款不再变动余额；
     提现退回（+）：驳回或撤回时退回实扣金额；
     结清退还（−）/ 代理商补缴（+）/ 平台核销（+）：没有合作学校后结清，结算余额归零（见 AGS_KEY）。
   时间一律 yyyy-MM-dd HH:mm:ss；历史入账为演示种子以外的办理（lgHist 按固定随机种子生成，没有对应的办理记录详情）
   ================================================================= */
const LG_TYPES=['办理入账','退款扣减','提现申请扣除','提现退回','结清退还','代理商补缴','平台核销'];
const LG_RANK={'办理入账':0,'退款扣减':1,'提现退回':2,'提现申请扣除':3,'结清退还':4,'代理商补缴':4,'平台核销':4};
/* 种子时间（今日 HH:mm / MM-DD HH:mm）与完整时间统一成 yyyy-MM-dd HH:mm:ss */
const lgTs=(s,seed)=>!s?'':/^\d{4}-/.test(s)?(s.length===16?s+':00':s):fullTs(s,seed);
/* 入账时间：支付成功次日 00:00:00（提交办理当天支付成功，次日归入可提现金额）；未支付与 ¥0 免支付单不入账，返回空 */
const _ymd=d=>d.getFullYear()+'-'+_p2(d.getMonth()+1)+'-'+_p2(d.getDate());
function lgInAt(o){
  if(!o.paid||!o.payAt)return '';
  const p=lgTs(o.payAt,o.no+o.payAt),d=new Date(+p.slice(0,4),+p.slice(5,7)-1,+p.slice(8,10)+1);
  return _ymd(d)+' 00:00:00';
}
/* 是否已入账（入账时间已到） */
const lgIn=o=>{const t=lgInAt(o);return !!t&&t<=nowFull()};
function lgRand(seed){let a=seed;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const LG_SUR='王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾田董袁潘蔡余叶程苏魏吕丁任姚卢姜崔钟谭陆汪范金石廖贾夏韦方白邹孟熊秦邱江尹薛段雷侯龙史陶黎贺顾毛郝龚邵万钱严武戴莫孔向汤';
const LG_GIV=['子涵','欣怡','梓轩','雨桐','浩然','思彤','一诺','宇轩','诗琪','俊杰','语嫣','博文','可馨','睿泽','若曦','嘉懿','子墨','欣妍','泽宇','梓萱','晨阳','佳怡','明轩','雨泽','心怡','皓轩','语桐','天佑','芷若','奕辰','沐晴','煜城','安然','清扬','景行','书瑶','铭泽','知夏','承宇','念安'];
var LG_HIST_CACHE={};
function lgHist(agent){
  if(LG_HIST_CACHE[agent])return LG_HIST_CACHE[agent];
  const cfg=LG_HIST[agent],out=[];
  if(cfg){
    const rnd=lgRand(20260601+Object.keys(AGENTS).indexOf(agent)*7919),sc=AGENTS[agent].schools,unit=1500,share=PLATFORM_SHARE,per=unit-share,ns=[];
    let left=cfg.total/per;
    while(left>0){const r=rnd(),n=Math.min(r<.72?1:r<.94?2:3,left);ns.push(n);left-=n}
    const span=cfg.from-cfg.to,notes={};   // 说明文字按枚数缓存：金额格式化（toLocaleString）逐行调用约占生成耗时的七成
    ns.forEach((n,i)=>{
      const day=cfg.from-Math.min(span,Math.floor((i+rnd())*span/ns.length));
      const t=agoFull(day,'00:00:00'),pay=agoFull(day+1,'').slice(0,10);
      rnd();rnd();rnd();   // 原支付时刻的随机位：保留取数，后续学生、单号不变
      const cd=_ago(day+12+Math.floor(rnd()*10));
      const no='SS'+cd.getFullYear()+_p2(cd.getMonth()+1)+_p2(cd.getDate())+String(Math.floor(rnd()*1e8)).padStart(8,'0');
      const s=sc[rnd()<.55?0:1],stu=LG_SUR[Math.floor(rnd()*LG_SUR.length)]+LG_GIV[Math.floor(rnd()*LG_GIV.length)];
      out.push({t:t,type:'办理入账',amt:n*per,sc:s,stu:stu,orderNo:no,hist:true,note:pay+' 支付，'+(notes[n]||(notes[n]='实付 '+fmtK(n*unit)+' − 渠道价合计 '+fmtK(n*share)))});
    });
  }
  return LG_HIST_CACHE[agent]=out;
}
/* 构建某代理商的结算流水（按时间升序，带变动后余额 bal）；wds 为提现申请列表（wdList） */
function settleLedger(agent,wds){
  const rows=lgHist(agent).map(x=>Object.assign({agent:agent},x));
  ORDERS.filter(o=>lgOwn(o,agent)&&lgIn(o)).forEach(o=>{
    const tin=lgInAt(o),st=agentSettle(o);
    let rAfter=0,sAfter=0;
    /* 入账之后退款成功的记退款扣减；入账前已退款成功的直接从入账金额中扣除 */
    REFUNDS.filter(r=>r.orderNo===o.no&&r.st==='退款成功'&&!r.zero&&lgTs(r.okAt,r.no)>tin).forEach(r=>{
      const its=r.items.filter(i=>!i.free),u=its.reduce((a,i)=>a+i.unit,0),sh=Math.min(u,o.share*its.length);
      rAfter+=u;sAfter+=sh;
      /* 结清后才退款成功的由平台承担：不记扣减（入账金额按退款前计） */
      if(u>sh&&!agAfterDone(r,agent))rows.push({agent:agent,t:lgTs(r.okAt,r.no),type:'退款扣减',amt:-(u-sh),sc:o.sc,stu:o.stu,orderNo:o.no,rfNo:r.no,note:'退款 '+its.length+' 枚 '+fmtK(u)+'，其中渠道价合计 '+fmtK(sh)+' 由平台承担'});
    });
    const amt=st.settle+rAfter-sAfter,back=st.refunded-rAfter;
    if(amt)rows.push({agent:agent,t:tin,type:'办理入账',amt:amt,sc:o.sc,stu:o.stu,orderNo:o.no,note:lgTs(o.payAt,o.no+o.payAt).slice(0,10)+' 支付，实付 '+fmtK(o.paid)+(back?' − 已退款 '+fmtK(back):'')+' − 渠道价合计 '+fmtK(st.share+sAfter)});
  });
  (wds||[]).filter(r=>(r.agent||'AG01')===agent).forEach(r=>{
    const tax=wdTax(r.amt,r.rate);
    rows.push({agent:agent,t:lgTs(r.at),type:'提现申请扣除',amt:-wdCut(r),wdNo:r.no,wd:r,note:'提现 '+fmtK(r.amt)+(tax?' + 补税 '+fmtK(tax):'')});
    if(r.st==='已驳回')rows.push({agent:agent,t:lgTs(r.rjAt||r.rvAt),type:'提现退回',amt:wdCut(r),wdNo:r.no,wd:r,note:'审核驳回，实扣金额退回'});
    if(r.st==='已撤回')rows.push({agent:agent,t:lgTs(r.wdAt),type:'提现退回',amt:wdCut(r),wdNo:r.no,wd:r,note:'撤回申请，实扣金额退回'});
  });
  agSettles(agent).forEach((dn,i)=>{if(dn.amt)rows.push({agent:agent,t:dn.at,type:AGS_KIND[dn.kind],amt:dn.kind==='退还'?-dn.amt:dn.amt,termNo:'—',settleIdx:i,note:agsDoneNote(dn,agent)})});
  rows.sort((a,b)=>a.t<b.t?-1:a.t>b.t?1:LG_RANK[a.type]-LG_RANK[b.type]);
  let bal=0;
  rows.forEach(x=>{bal+=x.amt;x.bal=bal;x.no=x.t+'|'+x.type+'|'+(x.rfNo||x.orderNo||x.wdNo||x.termNo)});
  return rows;
}
/* 待入账：今天支付成功、尚未到入账时间的代理学校办理记录，按当前应结算金额预计，次日 00:00 计入（当天全部退款的应结算为 0，不列） */
function lgPending(agent){
  return ORDERS.filter(o=>lgOwn(o,agent)&&lgInAt(o)&&!lgIn(o)).map(o=>({o:o,amt:agentSettle(o).settle})).filter(x=>x.amt>0);
}

/* =================================================================
   后台通知（口径见 docs/design.md 第 16 章）：原型从退款申请（RA_KEY）与提现申请（WD_KEY）的当前状态与时间推导、不单独存储，两端天然同步——仅为演示做法，正式实现按 16.5 在事件发生时生成通知记录
   代理商端：运管处理结果只通知申请人本人，不抄送其他账号（其他账号凭退款申请、提现申请页的「查看」权限在列表里看进度）；提现驳回、提现已打款两类另发短信（审核通过后代理商无需操作，只发站内通知），短信同样只发申请人
   运管端：待办走顶栏待办入口与侧栏角标，不逐条推给个人；只对超时未处理的单据发提醒（待审核超 1 个工作日、待打款超 3 个工作日，均按工作日计），时间为超时时刻，单据处理后保留并标「已处理」（done）
   通知项：{id, t 时间, title, body, by 申请人账号（代理商端）, who 申请人姓名（代理商端通知都是本人的申请，不显示，为空）, done 已处理（视为已读，显示「已处理」标签）, kind:'ra'|'wd', no}
   ================================================================= */
const ntcT=s=>(s||'').slice(0,16);
const ntcStu=a=>{const o=ORDERS.find(x=>x.no===a.orderNo);return o?o.stu+' · '+o.sc:a.orderNo};
/* viewer：当前登录的代理商账号。只取本人提交的申请的处理结果 */
function ntcAgent(agent,viewer){
  const out=[],push=(id,t,title,body,x,kind)=>{if(!t||x.by!==viewer)return;
    out.push({id:id,t:t,title:title,body:body,by:x.by,who:'',sms:'',kind:kind,no:x.no})};
  raList().filter(a=>(a.agent||'AG01')===agent).forEach(a=>{
    if(a.st==='已驳回')push('ra-rj-'+a.no,a.rvAt,'退款申请已驳回',ntcStu(a)+'｜驳回原因：'+(a.rvNote||'—')+'；所选校徽已解锁，可重新申请',a,'ra');
    if(a.st==='已通过'){
      push('ra-ok-'+a.no,a.rvAt,'退款申请已通过',ntcStu(a)+'｜'+fmt(raAmt(a))+' 将原路退回，退款单 '+(a.rfNo||'—'),a,'ra');
      if(a.rfOkAt)push('ra-paid-'+a.no,a.rfOkAt,'退款已到账',ntcStu(a)+'｜'+fmt(raAmt(a))+' 已原路退回，退款单 '+(a.rfNo||'—'),a,'ra');
    }
  });
  wdList().filter(r=>(r.agent||'AG01')===agent).forEach(r=>{
    const approved=r.rvAt&&(r.st==='待打款'||r.st==='已打款'||r.rjAt);
    if(approved)push('wd-ok-'+r.no,r.rvAt,'提现审核已通过',r.no+'｜提现 '+fmtK(r.amt)+' 已审核通过，等待平台打款至对公账户',r,'wd');
    if(r.st==='已驳回')push('wd-rj-'+r.no,r.rjAt||r.rvAt,'提现申请已驳回',r.no+'｜驳回原因：'+(r.rjNote||r.rvNote||'—')+'；实扣 '+fmtK(wdCut(r))+' 已退回结算余额',r,'wd');
    if(r.st==='已打款')push('wd-pay-'+r.no,r.payAt,'提现已打款',r.no+'｜'+fmtK(r.amt)+' 已打款至对公账户，打款流水号 '+(r.payNo||'—'),r,'wd');
  });
  return out.sort((a,b)=>a.t<b.t?1:-1);
}
/* 工作日差：起始日当天不算，之后到今天经过的工作日数（同 _wdCnt） */
const ntcWorkdays=from=>_wdCnt(new Date(from.replace(' ','T')));
const ntcHours=from=>(Date.now()-new Date(from.replace(' ','T')).getTime())/36e5;
/* 超时时刻：从 from 起（当天不算）第 n+1 个工作日的 0 点，即「超过 n 个工作日」那一刻；超时提醒在此刻生成，通知时间取它（原型只排除周末） */
function ntcOverAt(from,n){
  const d0=new Date(String(from).replace(' ','T'));let k=0;
  for(const d=new Date(d0.getFullYear(),d0.getMonth(),d0.getDate()+1);;d.setDate(d.getDate()+1)){const w=d.getDay();if(w&&w<6&&++k>n)return d.getFullYear()+'-'+_p2(d.getMonth()+1)+'-'+_p2(d.getDate())+' 00:00:00'}
}
/* 运管端超时提醒：超时那一刻生成，通知时间为超时时刻；单据之后被处理（审核、驳回、打款、代理商撤回）的提醒保留，标 done（自动已读、显示「已处理」标签）；
   处理时间早于超时时刻的从未超时，不生成提醒 */
function ntcOps(){
  const out=[],ag=x=>(AGENTS[x.agent||'AG01']||{}).name||'—',now=nowFull();
  const push=(id,from,n,doneAt,title,body,kind,no)=>{const t=ntcOverAt(from,n);if(t>now||(doneAt&&doneAt<t))return;out.push({id:id,t:t,title:title,body:body,who:'',sms:false,done:!!doneAt,kind:kind,no:no})};
  raList().forEach(a=>{if(!a.at)return;
    const done=a.st==='待审核'?'':a.st==='已撤回'?a.wdAt:a.rvAt;if(a.st!=='待审核'&&!done)return;
    push('to-ra-'+a.no,a.at,1,done,'退款申请待审核已超 1 个工作日',ag(a)+'｜'+ntcStu(a)+'，申请 '+fmt(raAmt(a))+'，提交于 '+ntcT(a.at),'ra',a.no)});
  wdList().forEach(r=>{if(!r.at)return;
    const done=r.st==='待审核'?'':r.st==='已撤回'?r.wdAt:r.rvAt;
    if(r.st==='待审核'||done)push('to-wd-'+r.no,r.at,1,done,'提现申请待审核已超 1 个工作日',ag(r)+'｜'+r.no+'，提现 '+fmtK(r.amt)+'，提交于 '+ntcT(r.at),'wd',r.no);
    /* 待打款阶段：审核通过后才有；打款或待打款阶段驳回即处理 */
    if(r.rvAt&&(r.st==='待打款'||r.st==='已打款'||r.rjAt)){const pd=r.st==='待打款'?'':(r.payAt||r.rjAt);
      if(r.st==='待打款'||pd)push('to-pay-'+r.no,r.rvAt,3,pd,'提现待打款已超 3 个工作日',ag(r)+'｜'+r.no+'，提现 '+fmtK(r.amt)+'，审核通过于 '+ntcT(r.rvAt)+'，请尽快打款','wd',r.no)}
  });
  return out.sort((a,b)=>a.t<b.t?1:-1);
}

/* =================================================================
   运管端顶栏待办（口径见 docs/design.md 16.3）：逐条列出需要运管处理的事项，按开始等待的时间从早到晚排（先来先处理）
   待审核从提交时间算起、待打款从审核通过时算起；超时（待审核超 1 个工作日、待打款超 3 个工作日，均按工作日计、起始当天不算）标「已超时」，
   临近超时（待审核已到提交后第 1 个工作日、待打款已到第 3 个工作日）标「即将超时」；tip 为标签的悬浮说明
   「我已处理」：当前运管账号近 7 天处理过的事项（审核通过 / 驳回 / 打款）
   事项：{id, kind:'ra'|'wd', no, type 类型, who 代理商, obj 对象, amt 金额文案, t 开始等待时间（已处理为处理时间）, overdue, soon, tip, result}
   ================================================================= */
const tdoAg=x=>(AGENTS[x.agent||'AG01']||{}).name||'—';
/* 已等待时长：「2 天 3 小时」「5 小时」「25 分钟」 */
function tdoWait(t){
  const m=Math.max(0,Math.floor((Date.now()-new Date(String(t).replace(' ','T')).getTime())/6e4)),d=Math.floor(m/1440),h=Math.floor(m%1440/60);
  return d?d+' 天'+(h?' '+h+' 小时':''):h?h+' 小时':Math.max(1,m)+' 分钟';
}
/* 待审核：超过 1 个工作日为已超时，已到提交后第 1 个工作日为即将超时（与待打款同一算法） */
function tdoReview(type,t){
  const n=ntcWorkdays(t);
  if(n>1)return {overdue:true,soon:false,tip:type+'超过 1 个工作日未处理（从提交时算起，提交当天不算）'};
  if(n===1)return {overdue:false,soon:true,tip:'已到提交后第 1 个工作日，下一个工作日起超时'};
  return {overdue:false,soon:false,tip:''};
}
/* 待打款：超过 3 个工作日为已超时，已到第 3 个工作日为即将超时 */
function tdoPay(t){
  const n=ntcWorkdays(t);
  if(n>3)return {overdue:true,soon:false,tip:'提现打款超过 3 个工作日未处理（从审核通过时算起）'};
  if(n===3)return {overdue:false,soon:true,tip:'已到审核通过后第 3 个工作日，下一个工作日起超时'};
  return {overdue:false,soon:false,tip:''};
}
function todoOps(){
  const out=[];
  raList().filter(a=>a.st==='待审核').forEach(a=>out.push(Object.assign({id:'ra-'+a.no,kind:'ra',no:a.no,type:'退款审核',who:tdoAg(a),obj:ntcStu(a),amt:fmt(raAmt(a)),t:a.at},tdoReview('退款审核',a.at))));
  wdList().filter(r=>r.st==='待审核').forEach(r=>out.push(Object.assign({id:'wa-'+r.no,kind:'wd',no:r.no,type:'提现审核',who:tdoAg(r),obj:r.no,amt:fmtK(r.amt),t:r.at},tdoReview('提现审核',r.at))));
  /* 提现打款：电子发票原文件随申请提交、审核时已核对，审核通过即进入待办，等待时长与超时从审核通过时算起 */
  wdList().filter(r=>r.st==='待打款').forEach(r=>out.push(Object.assign({id:'wp-'+r.no,kind:'wd',no:r.no,type:'提现打款',who:tdoAg(r),obj:r.no,amt:fmtK(r.amt),t:r.rvAt},tdoPay(r.rvAt))));
  return out.sort((a,b)=>a.t<b.t?-1:a.t>b.t?1:0);
}
function todoDoneOps(me){
  const out=[],recent=t=>t&&ntcHours(t)<=24*7;
  raList().filter(a=>a.rv===me&&recent(a.rvAt)&&['已通过','已驳回'].includes(a.st)).forEach(a=>out.push({id:'ra-'+a.no,kind:'ra',no:a.no,type:'退款审核',who:tdoAg(a),obj:ntcStu(a),amt:fmt(raAmt(a)),t:a.rvAt,result:a.st==='已通过'?'已通过':'已驳回'}));
  wdList().forEach(r=>{
    if(r.rv===me&&recent(r.rvAt))out.push({id:'wa-'+r.no,kind:'wd',no:r.no,type:'提现审核',who:tdoAg(r),obj:r.no,amt:fmtK(r.amt),t:r.rvAt,result:r.st==='已驳回'&&!r.rjAt?'已驳回':'已通过'});
    if(r.rj===me&&recent(r.rjAt))out.push({id:'wj-'+r.no,kind:'wd',no:r.no,type:'提现打款',who:tdoAg(r),obj:r.no,amt:fmtK(r.amt),t:r.rjAt,result:'已驳回'});
    if(r.payBy===me&&recent(r.payAt))out.push({id:'wp-'+r.no,kind:'wd',no:r.no,type:'提现打款',who:tdoAg(r),obj:r.no,amt:fmtK(r.amt),t:r.payAt,result:'已打款'});
  });
  return out.sort((a,b)=>a.t<b.t?1:-1);
}

/* =================================================================
   待办软认领（口径见 docs/design.md 16.3）：运管打开某条待处理事项的处理抽屉即认领，关闭抽屉或处理完成即释放，
   抽屉开着但 10 分钟无操作自动失效；只提示、不锁死（别人仍可确认后打开，提交时由既有复核兜底）
   存 localStorage（CLAIM_KEY）：{事项 id: {by 运管账号, at 毫秒时间戳}}，多个标签页之间同步；事项 id 同 todoOps（ra- / wa- / wp- + 单号），确认下单为 cf- + 学校名称
   ================================================================= */
const CLAIM_KEY='zxh_todo_claim_v1',CLAIM_TTL=10*60*1000;
function claimAll(){
  let s={};try{s=JSON.parse(localStorage.getItem(CLAIM_KEY)||'{}')||{}}catch(e){}
  const now=Date.now();Object.keys(s).forEach(k=>{if(!s[k]||now-s[k].at>CLAIM_TTL)delete s[k]});
  return s;
}
function claimSave(s){try{localStorage.setItem(CLAIM_KEY,JSON.stringify(s))}catch(e){}}
function claimSet(id,by){const s=claimAll();s[id]={by:by,at:Date.now()};claimSave(s)}
function claimRelease(id,by){const s=claimAll();if(s[id]&&(!by||s[id].by===by)){delete s[id];claimSave(s)}}
const claimOf=id=>claimAll()[id]||null;
