/* 通知投递的离线演示；复用消息Tab与服务号示例，不调用真实发送服务。 */
(()=>{'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let painting=false,hooked=false,guide=false;
function api(){return window.NotificationMini;}
function label(m){return ({read:'请阅读通知',confirm:'请确认收到',sign:'请签字确认'})[m.ack]||'请查看通知';}
function msgTime(ts){const d=new Date(ts),now=new Date(),hh=String(d.getHours()).padStart(2,'0'),mm=String(d.getMinutes()).padStart(2,'0'),same=d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth()&&d.getDate()===now.getDate();return (same?'今日':(d.getMonth()+1)+'月'+d.getDate()+'日')+' '+hh+':'+mm;}
function paint(){if(painting||!api())return;painting=true;try{
 const list=api().messageItems(),screen=document.getElementById('sc-msgs');
 document.getElementById('notice-message-group')?.remove();
 if(screen){
  const groups=[...screen.querySelectorAll('.msg-grp')];
  const todayGrp=groups.find(g=>(g.querySelector('.section-t')?.textContent||'').trim()==='今天')||groups[0];
  const card=todayGrp?.querySelector('.card');
  if(card){
   card.querySelectorAll('[data-notice-key]').forEach(el=>el.remove());
   const isTeacher=!!document.querySelector('#home-rl');
   const html=list.map((m,i)=>'<div class="'+(isTeacher?'todo-item':'lv-item')+'" data-cat="notice" data-ago="'+Math.max(0,Math.floor((Date.now()-m.createdAt)/86400000))+'" data-notice-key="'+esc(m.key)+'"><div class="'+(isTeacher?'t-ico':'lv-ico')+' amber">▤'+(!m.readAt?'<span class="unread-dot" data-m="notice-'+i+'"></span>':'')+'</div><div class="bd"'+(isTeacher?' style="flex:1;min-width:0"':' style="flex:1;min-width:0"')+'><div class="t1" style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span class="tt" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(m.title)+'</span><span class="lv-time" style="flex:none;font-size:11px;color:#8E96A4;font-weight:400;white-space:nowrap">'+esc(msgTime(m.createdAt))+'</span></div><div class="t2">'+esc(m.childName?m.childName+' · ':'')+esc(m.source)+' · '+label(m)+'</div></div>'+(isTeacher?'<span class="arr">›</span>':'')+'</div>').join('');
   if(html)card.insertAdjacentHTML('afterbegin',html);
  }
 }
 const push=document.querySelector('#sc-wxpush .body>div');if(push){let container=document.getElementById('notice-service-messages');if(!container){container=document.createElement('div');container.id='notice-service-messages';push.prepend(container);}container.innerHTML=list.filter(m=>m.channels.service!=='failed').map(m=>'<div class="wxp-card" data-notice-key="'+esc(m.key)+'"><h5>学校通知<i>⋯</i></h5><div class="wx-kv"><span class="k">通知标题</span><span class="v">'+esc(m.title)+'</span></div>'+(m.childName?'<div class="wx-kv"><span class="k">学生姓名</span><span class="v">'+esc(m.childName)+'</span></div>':'')+'<div class="wx-kv"><span class="k">发布来源</span><span class="v">'+esc(m.source)+'</span></div><div class="wx-kv"><span class="k">查收要求</span><span class="v">'+label(m)+'</span></div><div class="wxp-foot">查看详情 <span>›</span></div></div>').join('');}
 window.applyMsgFilter?.();window.updateMsgCnt?.();
 if(!guide){try{for(const id of ['sc-msgs','sc-wxpush']){const old=demoInfo[id]||{t:id==='sc-msgs'?'消息':'微信服务号推送',d:'',a:[]};demoInfo[id]={...old,d:old.d+'\n【通知消息】发布后按通知有效范围自动建立消息：教师按本人，家长按学生和账号分别生成；同一通知/学生/账号去重。消息Tab保留既有读态、类别、时间筛选。全部已读只清消息红点，不计通知正文阅读。点击核验当前身份与对象范围，打开正文才记已读；返回保留消息筛选。删除后家长消息列表保留条目不自动消失，点进详情隐藏正文并展示“该通知已由发布老师删除，内容不可查看”提示页。\n【服务号联动】复用服务号卡片演示。服务号发送失败、未关注或授权不足不影响发布及小程序消息，渠道分别记录结果。本地不进行真实微信发送。',a:[...(old.a||[]),['预览 · 通知消息',"NotificationMini.messageDemo('confirm')"],['预览 · 签字通知消息',"NotificationMini.messageDemo('sign')"],['预览 · 通知已删除',"NotificationMini.messageDemo('deleted')"],['预览 · 服务号发送失败',"NotificationMini.messageDemo('service-fail')"]]};}guide=true;}catch{}}
 if(!hooked){hooked=true;const all=window.markAllRead;if(all)window.markAllRead=function(){api().markMessages();all();paint();};}
 }finally{painting=false;}}
document.addEventListener('click',e=>{const row=e.target.closest('[data-notice-key]');if(!row)return;api()?.openMessage(row.dataset.noticeKey,row.closest('#sc-wxpush')?'sc-wxpush':'sc-msgs');paint();});
window.addEventListener('zxh-notice-ready',paint);window.addEventListener('zxh-notice-change',paint);window.addEventListener('storage',paint);
const observer=new MutationObserver(records=>{if(!records.some(r=>r.type==='attributes'&&r.target.classList?.contains('screen')))return;const current=document.querySelector('.screen.show')?.id;if(current==='sc-home'&&api()?.pendingShare?.()){api().verifyShare();return;}if(['sc-msgs','sc-wxpush'].includes(current))paint();});
document.querySelectorAll('.screen').forEach(el=>observer.observe(el,{attributes:true,attributeFilter:['class']}));
// Parent share login stays on the established login screen; success resumes a pending notice.
const ready=()=>{paint();};
window.addEventListener('zxh-notice-ready',ready);ready();
})();
