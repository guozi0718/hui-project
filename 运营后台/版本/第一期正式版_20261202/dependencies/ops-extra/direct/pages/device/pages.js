/* =========================================================
   【设备管理组】页面配置  pages/device/pages.js
   本组负责人只维护本文件：页面注册（P.*）与自定义渲染器（CUSTOM.*）。
   左侧导航结构改动请改 components/nav/nav.js；框架改动请改 core/。
   注意：本文件会被所有入口页加载（共享演示数据层需要完整注册表），
   但只有 设备管理 入口会渲染本组页面。
   ========================================================= */

/* ---- 设备管理 ---- */
P.schoolBadgeMgmt={t:'校徽管理',filters:[S('状态',{opts:['待核验','已激活','已挂失','已注销']}),I('校徽编号',{ph:'请输入校徽编号'}),S('校徽类型'),I('佩戴学生',{ph:'请输入学生姓名'}),I('持有家长',{ph:'请输入家长姓名'}),S('学校')],rightExport:1,
 cols:['学校名称','epc编号','校徽类型','佩戴学生','持有家长','联系电话','绑定日期','激活日期','创建人','创建时间','状态'],
 rows:i=>[r(SCH,i),'1D5A'+pad((i*99991)%1000000000000,12).toUpperCase(),'别针款-方形',r(KID,i),r(NM,i),ph(i),dd(i),i%3?dd(i):'--','系统',dt(i),i%3?tag('已激活'):tag('待核验','o')],total:2255};
// 当前直营学校模型未提供代理商归属字段；原型按学校循环下标每 3 所学校中 1 所代理商学校演示。
// 设备记录可重复引用同一学校，演示归属须绑定学校下标而非设备行号，避免同校归属不一致。
// 代理商名称取初始客户数据中的代理商，避免后续演示模型扩展导致同校归属漂移。
const ATTENDANCE_AGENT_NAME=Array.from({length:P.customerManagement.total},(_,n)=>P.customerManagement.rows(n)).find(row=>row[2]==='代理商')?.[1]||'阳光教育科技代理';
const attendanceOwnership=i=>(i%SCH.length)%3===2?ATTENDANCE_AGENT_NAME:'直营';
P.attendanceEquipment={t:'考勤设备',filters:[RG('区域'),S('学校名称')],fold:9,
 cols:['区域','学校名称','联动分组','智能设备','视频通道','归属关系'],rows:i=>[r(REG,i),r(SCH,i),r(['学校门口','东门','西门'],i),2+i%3,i%2,attendanceOwnership(i)],
 ops:[['查看设备','page:attendanceEquipmentDetail'],['配置','dlg:equipConfig']],total:8};
P.attendanceEquipmentDetail={t:'查看设备',back:1,title:'阳光实验小学/学校门口',parent:'attendanceEquipment',
 pre:'<div class="ltabs"><span class="on">智能设备</span><span>视频通道</span></div><div class="devcards"><div>RFID一体式读写主机<b>1 / 1</b></div><div>RFID分离式读写主机<b>0 / 0</b></div><div>LED播放盒<b>1 / 1</b></div><div>公式盒<b>0 / 0</b></div><div>电子班牌<b>1 / 1</b></div></div>',
 filters:[I('设备编号：'),S('在线状态：',{opts:['在线','离线']})],fold:9,
 cols:['设备类型','设备编号','安装位置','在线状态','添加时间'],rows:i=>[r(['RFID一体式读写主机','LED播放盒','电子班牌'],i),'08DEMO'+pad(i*4711%1000000,6),r(['学生出入口','门卫室','一楼大厅'],i),i%3?tag('在线'):tag('离线','gr'),dt(i)],total:3,noPager:1};
