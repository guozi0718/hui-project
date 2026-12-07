/* =========================================================
   【核心·框架】状态 / 渲染引擎 / 路由 / 事件 / 启动
   本文件由单体 index.html 拆分生成（2026-11-05），请勿直接改动生成结构；
   各组功能代码在 pages/<组名>/ 目录内维护。
   ========================================================= */

/* =========================================================
   跨页路由（多页 + 双模式架构）
   模式：direct=直营 / agent=代理商（两组功能页面互为副本）
   - 本组页面：SPA 方式打开（标签页）
   - 其他组页面：跳转到「当前模式」对应组入口（hash 携带页面 key）
   - 切换模式：顶部导航，跳转到对方模式的首页（产品要求 2026-11-10）
   说明：共享演示数据层（base-rules 等）需完整 P 注册表，
   因此每个入口都会加载全部组的 pages.js，但只渲染本组页面。
   ========================================================= */
/* home 页挂客户管理组入口（2026-11-11 起模式首页文件 direct/agent/index.html 已移除，统一入口为根 index.html 门户） */
const GROUP_DIR={'客户管理':'customer','智能校徽':'badge','设备管理':'device','客服管理':'service','财务结算':'finance','系统设置':'system','首页':'customer'};
const CURRENT_GROUP=window.GROUP_KEY||'home';
/* 当前模式：由 URL 路径推断（/direct/ 或 /agent/），缺省运营平台 */
const CURRENT_MODE=(location.pathname.replace(/\\/g,'/').match(/\/(direct|agent)\//)||[])[1]||'direct';
const MODE_NAME={direct:'运营平台',agent:'代理商后台'};
/* 根路径前缀：按页面「所在目录」深度计算（兼容 /agent/ 目录形式与 /agent/index.html 文件形式） */
const ROOT_PREFIX=(()=>{const dir=location.pathname.replace(/\\/g,'/').replace(/[^/]*$/,'');const depth=dir.split('/').filter(Boolean).length;return depth<=0?'.':Array(depth).fill('..').join('/')})();
function ownerGroup(k){const leaf=menuKey(k);const p=findPath(leaf);return p?p[0]:null}
function groupOf(k){const g=ownerGroup(k);return g?(GROUP_DIR[g.t]||'home'):'home'}
/* 菜单 modes 同时约束页面目录、直接链接和运行时跳转，避免只隐藏入口仍可访问。 */
function pageInCurrentMode(k){const path=findPath(menuKey(k))||[];return path.every(n=>!n.modes||n.modes.includes(CURRENT_MODE))}
function urlFor(k,mode=CURRENT_MODE){const dir=groupOf(k);const pre='../../..'+'/'+mode;const q=new URLSearchParams(location.search).get('embed')==='1'?'?embed=1':'';return dir==='home'?pre+'/pages/customer/customer.html'+q+'#home':pre+'/pages/'+dir+'/'+dir+'.html'+q+'#'+k}
function tOf(k){return P[k]?P[k].t:((findPath(menuKey(k))||[]).slice(-1)[0]||{}).t||k}

const state={tabs:['home'],active:'home',tabIdx:{},fold:{},open:{},uq:null,uqSel:0,faqTab:0};
function backbar(c,right=''){return `<div class="backbar"><span class="bk" data-act="back">← 返回</span><span class="sep"></span><h3>${c.title||c.t}${c.legacy?' <span class="inf">未挂菜单的历史路由</span>':''}</h3><div class="r">${right}</div></div>`}

function renderList(k,c){
 let tc=c;const ti=state.tabIdx[k]||0;
 if(c.tabs)tc={...c,...c.tabs[ti]};
 let h='';
 if(c.back)h+=backbar(c,c.headRight||'');
 if(c.infoTop)h+=`<div class="info">${c.infoTop}</div>`;
 if(c.pre)h+=c.pre;
 if(c.stats)h+=`<div class="stats" style="grid-template-columns:repeat(${c.stats.length},1fr)">${c.stats.map(s=>`<div class="stat" style="--c:${s.c}"><div class="n">${s.n}</div><div class="v">${s.v}<small>${s.u}</small></div><div class="d">${s.d}</div></div>`).join('')}</div>`;
 if(c.tabs)h+=`<div class="rtabs">${c.tabs.map((t,i)=>`<span class="${i==ti?'on':''}" data-act="tab:${i}">${t.n}</span>`).join('')}</div>`;
 if(tc.compact){h+=`<div class="compact"><div class="search"><input class="ipt" placeholder="${tc.compact.ph}"></div>${tc.compact.sels.map(s=>`<select class="sel"><option>${s}</option><option>选项一</option></select>`).join('')}<select class="sel" style="width:110px"><option>近30天</option><option>近7天</option><option>近90天</option><option>自定义</option></select><button class="btn">重置</button><span style="flex:1"></span><span class="exp" data-act="export">⇱ 导出</span></div>`;if(c.warn)h+=`<div class="warnbar">${c.warn}</div>`}
 const fl=tc.filters;
 if(fl&&fl.length){
  const open=state.fold[k];const lim=c.fold||3;let cnt=0;
  const items=fl.map((f,i)=>{const w=(f.type==='region'||f.type==='daterange')?2:1;cnt+=w;return {f,show:open||cnt<=lim||i==0}});
  const needFold=items.some(x=>!x.show)||(open&&fl.length>lim);
  h+=`<div class="filters"><div class="fgrid">${items.filter(x=>x.show).map(x=>fi(x.f)).join('')}</div><div class="factions">${needFold||open?`<span class="exp" data-act="fold" style="color:var(--brand)">${open?'收起 ⌃':'展开 ⌄'}</span>`:''}<button class="btn pri" data-act="toast:原型：查询（仅本地演示）">查询</button><button class="btn">重置</button></div></div>`;
 }
 if(tc.summary)h+=`<div class="summary">${tc.summary}</div>`;
 if(tc.toolbar||c.rightExport)h+=`<div class="toolbar">${(tc.toolbar||[]).map(b=>`<button class="btn pri" data-act="${b[1]}">${b[0]}</button>`).join('')}<div class="r">${c.rightExport?'<span class="exp" data-act="export">⇱ 导出</span>':''}</div></div>`;
 const n=Math.min(tc.total||0,10);
 h+=tableHTML(tc.cols,tc.rows,n,tc.ops);
 if(!c.noPager&&tc.total)h+=pagerHTML(tc.total);
 return h;
}
function renderForm(k,c){
 let h=backbarIf(c);
 h+=`<div class="frm ${c.cls||''}" style="max-width:860px">`;
 c.groups.forEach(g=>{if(g.t)h+=`<div class="grp-t">${g.t}</div>`;h+=g.f.map(fr).join('')});
 h+='</div>';
 if(c.btnsBottom)h+=`<div style="padding-left:${c.cls?122:152}px;display:flex;gap:10px">${c.btnsBottom.map(b=>`<button class="btn ${b[2]||''}" data-act="${b[1]}">${b[0]}</button>`).join('')}</div>`;
 return h;
}
function backbarIf(c){if(!c.parent)return c.btnsBottom?'':'';return backbar(c,(c.btns||[]).map(b=>`<button class="btn ${b[2]||''}" data-act="${b[1]}">${b[0]}</button>`).join(''))}
function treeHTML(nodes,edit,lvl=0){return nodes.map(n=>{const has=n.c&&n.c.length;return `<div><div class="node">${has?`<span class="ar" data-act="tree">›</span>`:'<span class="ar"></span>'}${edit?`<label class="chk"><input type="checkbox">${n.t}</label>`:`<span>${n.t}</span>`}${n.inf?'':''}</div>${has?`<div class="kids">${treeHTML(n.c,edit,lvl+1)}</div>`:''}</div>`}).join('')}

/* ---- 通用自定义页面类型（各组共用的渲染器） ---- */
CUSTOM.blank=(k,c)=>backbar(c)+`<div class="empty">原系统该路由页面直接访问为空白（菜单中无入口，疑似历史遗留），此处仅保留占位。</div>`;

CUSTOM.perm=(k,c)=>backbar(c,c.edit?`<button class="btn" data-act="back">取消</button><button class="btn pri" data-act="submit">确定</button>`:'')+`<div style="margin-bottom:10px;color:var(--t2)">角色：${c.role}</div>${c.note?`<div class="info">${c.note}</div>`:''}<div class="tree">${treeHTML(c.tree(),c.edit)}</div>`;

/* =========================================================
   框架：标签页 / 页面渲染 / 路由
   ========================================================= */
function tabsHTML(){return state.tabs.map(k=>`<span class="tab ${k===state.active?'act':''}" data-act="tabgo:${k}">${P[k].t}${k==='home'?'':`<span class="x" data-act="tabx:${k}">✕</span>`}</span>`).join('')}
function pageHTML(){const k=state.active,c=P[k];if(!c)return '';
 if(!pageInCurrentMode(k))return '<div class="empty" role="alert">当前后台未开放该页面</div>';
 if(c.type&&CUSTOM[c.type])return CUSTOM[c.type](k,c);
 if(c.type==='form')return renderForm(k,c);
 return renderList(k,c)}
function render(){
 document.getElementById('app').innerHTML=`<div class="hd"><div class="logo"><i>Z</i>智小徽<span class="proto-tag">原型 · 演示数据</span></div><div class="mode-tabs" role="tablist">${['direct','agent'].map(m=>`<span class="${m===CURRENT_MODE?'on':''}" role="tab" data-act="mode:${m}">${MODE_NAME[m]}</span>`).join('')}</div><div class="hd-r">${MODE_NAME[CURRENT_MODE]}<div class="avatar"><b>郭</b>郭 ▾<div class="menu"><div data-act="nav:personalCenter">个人中心</div><div data-act="toast:原型：退出登录未执行">退出登录</div></div></div></div></div>
 <aside class="sd">${sideHTML()}</aside><div class="main"><div class="tabs">${tabsHTML()}</div><div class="content"><div class="card">${pageHTML()}</div></div></div>
 <div class="fab" data-act="dir">📑 原型页面目录</div>`;
 const at=document.querySelector('.tab.act');if(at)at.scrollIntoView({inline:'nearest',block:'nearest'});
}
function openPage(k){if(k===undefined||k===null||k===''){console.warn('[原型] 已拦截一次无效页面跳转（key='+k+'）',new Error().stack);return}if(!P[k])return toast('页面不存在：'+k);if(!pageInCurrentMode(k))return toast('当前后台未开放该页面');if(groupOf(k)!==CURRENT_GROUP){location.href=urlFor(k);return}if(!state.tabs.includes(k))state.tabs.push(k);state.active=k;render();window.scrollTo(0,0)}

/* ---------- 浮层 ---------- */
let layer=null;
function closeLayer(){if(layer){layer.remove();layer=null}}
function openDialog(key){const d=D[key];if(!d)return;closeLayer();const body=d.html?d.html():`<div class="frm narrow">${d.f.map(fr).join('')}</div>`;const foot=d.foot||[['取消','close'],['确认','submit','pri']];
 layer=document.createElement('div');layer.className='mask';layer.innerHTML=`<div class="dlg ${d.w?'w'+d.w:''}"><div class="dh">${d.t}${d.inf?'<span class="inf" title="原系统未打开该弹窗，字段为合理推断">字段为推断</span>':''}<span class="x" data-act="close">×</span></div><div class="db">${body}</div><div class="df">${foot.map(b=>`<button class="btn ${b[2]||''}" data-act="${b[1]}">${b[0]}</button>`).join('')}</div></div>`;document.body.appendChild(layer)}
function openDrawer(key){const d=DW[key];if(!d)return;closeLayer();
 let b=d.secs.map(s=>`<div class="sec">${s[0]?`<h4>${s[0]}</h4>`:''}<dl class="kv">${s[1].map(x=>`<dt>${x[0]}</dt><dd>${x[1]}</dd>`).join('')}</dl></div>`).join('');
 if(d.table)b+=`<div class="sec"><h4>${d.table[0]}</h4>${tableHTML(d.table[1],i=>d.table[2][i],d.table[2].length)}</div>`;
 if(d.code)b+=`<div class="sec"><h4>${d.code}</h4><div class="code">${d.codeText}</div></div>`;
 layer=document.createElement('div');layer.className='mask drawer-mask';layer.innerHTML=`<div class="drawer"><div class="dh">${d.t} ${d.st||''}${d.inf?'<span class="inf">字段为推断</span>':''}<span class="x" data-act="close">×</span></div><div class="db">${b}</div><div class="df"><button class="btn" data-act="close">关闭</button></div></div>`;document.body.appendChild(layer)}
function openConfirm(text){closeLayer();layer=document.createElement('div');layer.className='mask';layer.innerHTML=`<div class="dlg" style="width:420px"><div class="dh"><span style="color:var(--warn)">⚠</span>提示<span class="x" data-act="close">×</span></div><div class="db" style="color:var(--t2)">${text}</div><div class="df"><button class="btn" data-act="close">取消</button><button class="btn pri" data-act="submit">确定</button></div></div>`;document.body.appendChild(layer)}
function openDir(){closeLayer();const grp=[];const walk=(nodes,pre)=>nodes.forEach(n=>{if(n.modes&&!n.modes.includes(CURRENT_MODE))return;if(n.k)grp.push([pre||'首页',n.k]);if(n.c)walk(n.c,pre?pre:n.t)});walk(MENU,'');
 const by={};grp.forEach(([g,k])=>(by[g]=by[g]||[]).push(k));
 const subs=Object.keys(P).filter(k=>P[k].parent&&!P[k].legacy&&pageInCurrentMode(k));const leg=Object.keys(P).filter(k=>P[k].legacy&&pageInCurrentMode(k));
 const a=k=>`<a data-act="nav:${k}">${tOf(k)}</a>`;
 layer=document.createElement('div');layer.className='mask';layer.innerHTML=`<div class="dlg w2"><div class="dh">原型页面目录（共 ${Object.keys(P).length} 页）<span class="x" data-act="close">×</span></div><div class="db">${Object.entries(by).map(([g,ks])=>`<div class="dir-grp"><h5>菜单 · ${g}</h5>${ks.map(a).join('')}</div>`).join('')}
 <div class="dir-grp"><h5>跳转子页面（从列表按钮进入）</h5>${subs.map(k=>`<a data-act="nav:${k}">${tOf(menuKey(k))} › ${P[k]?P[k].title||P[k].t:tOf(k)}</a>`).join('')}</div>
 <div class="dir-grp"><h5>原系统存在但菜单无入口的历史路由</h5>${leg.map(a).join('')}</div>
 <div class="dir-grp"><h5>弹窗 / 抽屉</h5>${Object.keys(D).map(k=>`<a data-act="dlg:${k}">${D[k].t}${D[k].inf?'*':''}</a>`).join('')}${Object.keys(DW).map(k=>`<a data-act="drawer:${k}">${DW[k].t}（抽屉）</a>`).join('')}<div style="font-size:12px;color:var(--t3)">* 标记为原系统未打开查看、字段为推断的弹窗</div></div></div><div class="df"><button class="btn pri" data-act="close">关闭</button></div></div>`;document.body.appendChild(layer)}
let tt;function toast(m){document.querySelectorAll('.toast').forEach(x=>x.remove());const t=document.createElement('div');t.className='toast';t.innerHTML='ℹ️ '+m;document.body.appendChild(t);clearTimeout(tt);tt=setTimeout(()=>t.remove(),2200)}

/* ---------- 事件 ---------- */
document.addEventListener('click',e=>{
 if(e.target.classList&&e.target.classList.contains('mask')){closeLayer();return}
 const el=e.target.closest('[data-act]');if(!el)return;
 const act=el.dataset.act;const [a,...rest]=act.split(':');const v=rest.join(':');
 e.stopPropagation();
 switch(a){
  case 'nav':closeLayer();openPage(v);break;
  case 'page':closeLayer();openPage(v);break;
  case 'grp':{const cur=el.classList.contains('open');state.open[v]=!cur;render();break}
  case 'tabgo':if(e.target.classList.contains('x'))return;if(groupOf(v)!==CURRENT_GROUP){location.href=urlFor(v);break}state.active=v;render();break;
  case 'tabx':{const i=state.tabs.indexOf(v);state.tabs.splice(i,1);if(!state.tabs.length)state.tabs=[window.GROUP_DEFAULT||'home'];if(state.active===v)state.active=state.tabs[Math.max(0,i-1)];render();break}
  case 'tab':state.tabIdx[state.active]=+v;render();break;
  case 'fold':state.fold[state.active]=!state.fold[state.active];render();break;
  case 'dlg':openDialog(v);break;
  case 'drawer':openDrawer(v);break;
  case 'confirm':openConfirm(v);break;
  case 'toast':toast(v);break;
  case 'export':toast('原型演示：导出未执行');break;
  case 'submit':closeLayer();toast('原型演示：已拦截提交，未产生任何真实数据');break;
  case 'close':closeLayer();break;
  case 'back':{const c=P[state.active];const p=c&&c.parent?c.parent:'home';const i=state.tabs.indexOf(state.active);state.tabs.splice(i,1);openPage(typeof p==='string'?p:'userDataQuery');break}
  case 'sw':el.classList.toggle('on');break;
  case 'tree':el.classList.toggle('open');el.parentElement.nextElementSibling.classList.toggle('open');break;
  case 'faqtab':state.faqTab=+v;render();break;
  case 'faqx':{el.classList.toggle('open');el.style.transform=el.classList.contains('open')?'rotate(90deg)':'';const a2=el.parentElement.nextElementSibling;a2.style.display=a2.style.display==='none'?'block':'none';break}
  case 'uq':{const q=(document.getElementById('uqi').value||'').trim();state.uq=['王晓明','王晓红','王建国'].filter(x=>!q||x.includes(q)||/\d/.test(q));if(!state.uq.length)state.uq=['王晓明'];state.uqSel=0;state.uqTab=0;render();break}
  case 'uqr':state.uq=null;render();break;
  case 'uqs':state.uqSel=+v;state.uqTab=0;render();break;
  case 'uqt':state.uqTab=+v;render();break;
  case 'dir':openDir();break;
  case 'mode':{if(v===CURRENT_MODE)break;location.href=urlFor('home',v);break}
 }
});
document.addEventListener('submit',e=>{e.preventDefault();toast('原型演示：已拦截提交')},true);
document.addEventListener('input',e=>{const t=e.target;if(t.maxLength>0&&t.nextElementSibling){const n=t.nextElementSibling;if(/\d+\/\d+/.test(n.textContent))n.textContent=t.value.length+'/'+t.maxLength;else if(n.firstChild===null){} }if(t.tagName==='TEXTAREA'){const tip=t.parentElement.querySelector('.tip');if(tip&&/\/\d+/.test(tip.textContent))tip.textContent=t.value.length+'/'+t.maxLength}});

/* =========================================================
   启动：hash 路由 + 初始标签页
   - hash 属于本组：直接打开
   - hash 属于其他组：跳转到「当前模式」对应组入口
   ========================================================= */
function boot(def){console.info('[智小徽原型] core/app.js 版本 2026-11-25-A');if(!Object.values(MODE_NAME).some(name=>document.title.includes(name)))document.title+=' · '+MODE_NAME[CURRENT_MODE];const qTarget=new URLSearchParams(location.search).get('target')||'';const hk=decodeURIComponent(qTarget||location.hash.slice(1)),valid=hk&&P[hk]&&pageInCurrentMode(hk);if(valid&&groupOf(hk)!==CURRENT_GROUP){location.replace(urlFor(hk));return}const start=valid&&groupOf(hk)===CURRENT_GROUP?hk:def;state.tabs=[start];state.active=start;render()}
boot(window.GROUP_DEFAULT||'home');
