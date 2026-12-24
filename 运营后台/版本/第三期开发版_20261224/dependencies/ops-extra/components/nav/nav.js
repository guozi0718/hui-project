/* =========================================================
   【公共模块】左侧导航  components/nav/nav.js
   ---------------------------------------------------------
   包含内容：
     1. ICON      菜单图标（SVG path）
     2. MENU      左侧导航菜单树（6 个分组 + 首页，与原系统一致）
     3. findPath  按页面 key 查找菜单路径
     4. menuKey   按页面 key 解析所属菜单叶子（沿 parent 链向上）
     5. sideHTML  生成侧边导航 HTML

   使用方式（任何页面只需两步）：
     <link rel="stylesheet" href="components/nav/nav.css">
     <script src="components/nav/nav.js"></script>
     然后在渲染处调用 sideHTML()，例如：
     document.getElementById('app').innerHTML =
       `<aside class="sd">${sideHTML()}</aside>...`;

   ⚠ 团队协作约定：
     - 新增/改名/调整菜单位置：只改本文件的 MENU，勿在各页面内另写导航。
     - 新增菜单叶子后，请在对应页面配置（index.html 的 P 对象）中登记同名 key。
     - sideHTML 依赖全局 state.active / state.open / P（由主页面脚本提供），
       请确保本文件在页面主脚本之前引入。
     - 注意：final-alignment.js 会按权限对 sideHTML 做二次包装过滤，
       修改 sideHTML 前请先阅读该文件。
   ========================================================= */

/* ---------- 菜单图标 ---------- */
const ICON={
 home:'<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',
 user:'<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7M17 11l2 2 4-4"/>',
 badge:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M14 10h4M14 14h4M6 16h6"/>',
 device:'<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
 service:'<path d="M4 14v-3a8 8 0 0 1 16 0v3"/><rect x="2" y="13" width="4" height="6" rx="1"/><rect x="18" y="13" width="4" height="6" rx="1"/><path d="M20 19c0 2-2 2-5 2"/>',
 finance:'<circle cx="12" cy="12" r="9"/><path d="M9 8l3 4 3-4M8.5 12.5h7M8.5 15.5h7M12 12v6"/>',
 setting:'<circle cx="12" cy="12" r="3"/><path d="M12 2l2 3 3.5-.5.5 3.5 3 2-3 2-.5 3.5L14 15l-2 3-2-3-3.5.5L6 12 3 10l3-2 .5-3.5L10 5z"/>',
 arr:'<path d="M6 9l6 6 6-6"/>'
};

/* ---------- 菜单树（与原系统一致：6 个分组 + 首页） ---------- */
/* 当前模式（与 core/app.js 推断规则一致）：菜单项支持 modes:['agent'|'direct'] 按模式差异化渲染，缺省两种模式均显示 */
const NAV_MODE=(location.pathname.replace(/\\/g,'/').match(/\/(direct|agent)\//)||[])[1]||'direct';
const MENU=[
 {k:'home',t:'首页',ic:'home'},
 {t:'客户管理',ic:'user',c:[{k:'customerManagement',t:'客户管理'},{k:'agentManagement',t:'代理商管理',modes:['agent']},{k:'contractManagement',t:'合同管理'},{t:'开户管理',c:[{k:'regulatoryManagement',t:'监管账号'},{k:'schoolManagement',t:'学校账号'}]},{k:'simulatLogin',t:'模拟登录'}]},
 {t:'智能校徽',ic:'badge',c:[{k:'statisticsHandle',t:'办理统计'},{k:'transactionDetails',t:'办理明细'},{k:'payOrder',t:'支付单'},{k:'refundOrder',t:'退款单'},{k:'refundTransaction',t:'退款流水'},{k:'invoiceManagement',t:'发票管理'}]},
 {t:'设备管理',ic:'device',c:[{k:'schoolBadgeMgmt',t:'校徽管理'},{k:'attendanceEquipment',t:'考勤设备'}]},
 {t:'客服管理',ic:'service',c:[{k:'userFeedback',t:'用户反馈'},{k:'userDataQuery',t:'用户数据查询'},{k:'freqAskQuestionsConf',t:'常见问题配置'}]},
 {t:'财务结算',ic:'finance',c:[{k:'reconciliationMgmt',t:NAV_MODE==='direct'?'交易对账':'对账管理'},{k:'shareReconciliation',t:'分润对账',modes:['direct']}]}, 
 {t:'系统设置',ic:'setting',c:[{k:'personalCenter',t:'个人中心'},{k:'operationRoleMgmt',t:'角色管理'},{k:'operationUserMgmt',t:'账号管理'},{k:'miniProgramShareConfig',t:'小程序分享配置',modes:['direct']},{k:'domainConfig',t:'域名配置',modes:['direct']},{k:'holidaysConfig',t:'节假日配置',modes:['direct']},{k:'studentType',t:'学生类型字典',modes:['direct']},{k:'carrierManagement',t:'承运商管理',modes:['direct']},{k:'operationLog',t:'操作日志'},{k:'schoolDataSync',t:'数据同步',modes:['direct']}]}
];

/* ---------- 按页面 key 查找菜单路径 ---------- */
function findPath(k,nodes=MENU,path=[]){for(const n of nodes){if(n.k===k)return [...path,n];if(n.c){const p=findPath(k,n.c,[...path,n]);if(p)return p}}return null}

/* ---------- 按页面 key 解析所属菜单叶子（沿 parent 链向上） ---------- */
function menuKey(k){let c=P[k];let g=0;while(c&&c.parent&&g++<5){k=c.parent;c=P[k]}return k}

/* ---------- 生成侧边导航 HTML ---------- */
function sideHTML(){const act=menuKey(state.active);const path=findPath(act)||[];
 const item=(n,lv)=>{if(n.modes&&!n.modes.includes(NAV_MODE))return '';if(n.k){return `<div class="mi lv${lv} ${n.k===act?'act':''}" data-act="nav:${n.k}">${lv==0?`<svg viewBox="0 0 24 24">${ICON[n.ic]}</svg>`:''}<span>${n.t}</span></div>`}
  const id=n.t+lv;const open=state.open[id]??path.includes(n);const ga=path.includes(n);
  return `<div class="mi lv${lv} ${open?'open':''} ${ga?'grp-act':''}" data-act="grp:${id}">${lv==0?`<svg viewBox="0 0 24 24">${ICON[n.ic]}</svg>`:''}<span>${n.t}</span><svg class="arr" viewBox="0 0 24 24">${ICON.arr}</svg></div><div class="sub ${open?'open':''}">${n.c.map(x=>item(x,lv+1)).join('')}</div>`};
 return MENU.map(n=>item(n,0)).join('')}
