/* 后台消息通知抽屉（运管端 admin-trade、代理商端 agent-trade 共用；口径见 docs/design.md 第 16 章）
   点顶栏铃铛从右侧滑出（宽 420px，带遮罩），形态对齐 OliveBird 后台的消息通知抽屉，精简为：
   头部「消息通知」+ 全部已读 + 关闭；页签 未读 / 已读 / 全部消息；
   类别、时间筛选（近 7 / 30 / 180 天，保留过去 180 天）；列表；底部「N 条 · M 未读」。不做抽屉内的通知详情与通知偏好设置：
   点通知即标为已读、关闭抽屉并打开对应业务详情（与页面自身的详情抽屉不叠放）
   通知内容由页面传入的 items() 现算（trade-data.js 的 ntcAgent / ntcOps），已读状态按端存浏览器本地——现算仅为原型演示，正式实现按 design.md 16.5 在事件发生时生成通知记录
   通知项带 done（单据已处理）时视为已读，标题后显示灰色「已处理」标签（运管端超时提醒：单据处理后提醒保留、自动已读）
   抽屉只放消息；待办（实时数量）走顶栏待办入口（assets/todo-menu.js）与侧栏角标，不放进抽屉
   用法：noticeSetup({store:'本地存储键', items:()=>[...], cats:[{v:'kind 值',n:'类别名'}], open:item=>{打开详情}})；
   数据变化后调用 noticeRender() 刷新铃铛红点与已打开的抽屉 */
(function(){
  const KEEP_DAYS=180;
  const css=`
.ntc-mask{position:fixed;inset:0;z-index:101;background:rgba(0,0,0,.4);opacity:0;visibility:hidden;transition:opacity .2s,visibility 0s linear .2s}
.ntc-mask.show{opacity:1;visibility:visible;transition:opacity .2s,visibility 0s linear 0s}
.ntc-drawer{position:fixed;top:0;right:0;bottom:0;z-index:102;width:420px;max-width:92vw;display:flex;flex-direction:column;background:#fff;box-shadow:-8px 0 28px rgba(0,0,0,.12);transform:translateX(100%);transition:transform .25s cubic-bezier(.2,.8,.2,1)}
.ntc-drawer.show{transform:translateX(0)}
.ntc-hd{display:flex;align-items:center;gap:10px;padding:18px 20px 14px;border-bottom:1px solid var(--color-divider,#eef0f4);flex-shrink:0}
.ntc-hd h3{flex:1;display:flex;align-items:center;gap:8px;margin:0;font-size:15px;font-weight:600;color:var(--color-text-primary,#1f2329)}
.ntc-hd h3 svg{width:18px;height:18px;color:var(--color-primary,#2f6bff)}
.ntc-hd .act{font-size:12px;color:var(--color-text-secondary,#5b6475);cursor:pointer;padding:5px 10px;border-radius:6px;border:0;background:none}
.ntc-hd .act:hover{background:var(--color-primary-bg,#eef3ff);color:var(--color-primary,#2f6bff)}
.ntc-hd .act:disabled{color:var(--color-text-muted,#8a919f);cursor:not-allowed;background:none}
.ntc-hd .x{width:28px;height:28px;display:flex;align-items:center;justify-content:center;border-radius:6px;border:0;background:none;cursor:pointer;color:var(--color-text-muted,#8a919f);font-size:18px;line-height:1}
.ntc-hd .x:hover{background:var(--color-neutral-bg,#f5f7fa);color:var(--color-text-primary,#1f2329)}
.ntc-tabs{display:flex;gap:24px;padding:0 20px;border-bottom:1px solid var(--color-divider,#eef0f4);flex-shrink:0}
.ntc-tabs button{position:relative;padding:12px 2px;border:0;background:none;font-size:13.5px;color:var(--color-text-secondary,#5b6475);cursor:pointer}
.ntc-tabs button.on{color:var(--color-primary,#2f6bff);font-weight:600}
.ntc-tabs button.on::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:2px;border-radius:2px;background:var(--color-primary,#2f6bff)}
.ntc-tabs em{font-style:normal;font-size:11px;margin-left:3px}
.ntc-flt{display:flex;gap:10px;padding:14px 20px 0;flex-shrink:0}
.ntc-flt select{flex:1;min-width:0;height:32px;border:1px solid var(--color-input-border,#dcdfe6);border-radius:8px;padding:0 30px 0 10px;font-size:13px;font-family:inherit;color:var(--color-text-primary,#1f2329);background-color:#fff}
.ntc-keep{display:flex;align-items:center;gap:5px;padding:10px 20px 6px;font-size:12px;color:var(--color-text-muted,#8a919f);flex-shrink:0}
.ntc-keep svg{width:13px;height:13px}
.ntc-bd{flex:1;overflow:auto;padding:2px 0 8px}
.ntc-it{position:relative;padding:12px 20px 12px 32px;border-top:1px solid var(--color-divider,#eef0f4);cursor:pointer}
.ntc-it:first-child{border-top:0}
.ntc-it:hover{background:var(--color-neutral-bg,#f5f7fa)}
.ntc-it.unread::before{content:"";position:absolute;left:16px;top:18px;width:6px;height:6px;border-radius:50%;background:var(--color-primary,#2f6bff)}
.ntc-it .t1{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--color-text-primary,#1f2329)}
.ntc-it.unread .t1{font-weight:600}
.ntc-it .sms{flex-shrink:0;padding:2px 5px;border-radius:4px;background:#f0f5ff;color:#2f6bff;font-size:10.5px;font-weight:400;line-height:1}
.ntc-it .sms.bad{background:#fff1f0;color:#f5222d}
.ntc-it .dn{flex-shrink:0;padding:2px 5px;border-radius:4px;background:var(--color-neutral-bg,#f5f7fa);color:var(--color-text-secondary,#5b6475);border:1px solid var(--color-border,#e5e7eb);font-size:10.5px;font-weight:400;line-height:1}
.ntc-it .t2{margin-top:4px;font-size:12px;line-height:1.6;color:var(--color-text-secondary,#5b6475);overflow-wrap:anywhere}
.ntc-it .t3{margin-top:4px;font-size:11.5px;color:var(--color-text-muted,#8a919f);font-variant-numeric:tabular-nums}
.ntc-empty{padding:72px 20px;text-align:center;font-size:13px;color:var(--color-text-muted,#8a919f)}
.ntc-empty svg{display:block;width:120px;height:84px;margin:0 auto 14px}
.ntc-ft{display:flex;align-items:center;padding:12px 20px;border-top:1px solid var(--color-divider,#eef0f4);font-size:12px;color:var(--color-text-muted,#8a919f);flex-shrink:0}`;
  const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
  const BELL='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 01-3.4 0"/></svg>';
  const INFO='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>';
  const EMPTY='<svg viewBox="0 0 120 84" fill="none"><ellipse cx="60" cy="78" rx="42" ry="4" fill="#eef0f4"/><path d="M22 34l38-22 38 22v36a4 4 0 01-4 4H26a4 4 0 01-4-4z" fill="#f5f7fa" stroke="#dfe3ea" stroke-width="1.5"/><rect x="36" y="24" width="48" height="32" rx="3" fill="#fff" stroke="#9fb4d9" stroke-width="1.5"/><path d="M43 34h34M43 41h34M43 48h22" stroke="#c4d0e6" stroke-width="1.5" stroke-linecap="round"/><path d="M22 34l38 26 38-26" stroke="#dfe3ea" stroke-width="1.5"/></svg>';
  let C=null,mask=null,dr=null,V={tab:'unread',cat:'',days:KEEP_DAYS};
  const readSet=()=>{try{return new Set(JSON.parse(localStorage.getItem(C.store)||'[]'))}catch(e){return new Set()}};
  /* 已读：本人读过，或单据已处理（done，自动已读） */
  const isRead=(rd,x)=>x.done||rd.has(x.id);
  const saveRead=s=>{try{localStorage.setItem(C.store,JSON.stringify([...s]))}catch(e){}};
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const bell=()=>document.querySelector('.topbar .bell');
  const within=(t,days)=>{const d=new Date(String(t).replace(' ','T'));return !isNaN(d)&&Date.now()-d.getTime()<=days*864e5};
  /* 保留期内的全部通知（超出 180 天的不再展示，也不计入未读） */
  const kept=()=>C.items().filter(x=>within(x.t,KEEP_DAYS));
  function dot(){
    const b=bell();if(!b||!C)return;
    const rd=readSet(),n=kept().filter(x=>!isRead(rd,x)).length;
    let d=b.querySelector('.bell-dot');
    if(n&&!d){d=document.createElement('span');d.className='bell-dot';b.appendChild(d)}
    if(!n&&d)d.remove();
    b.setAttribute('aria-label',n?'消息通知，'+n+' 条未读':'消息通知');
  }
  function build(){
    mask=document.createElement('div');mask.className='ntc-mask';mask.onclick=close;
    dr=document.createElement('div');dr.className='ntc-drawer';dr.setAttribute('role','dialog');dr.setAttribute('aria-label','消息通知');
    document.body.appendChild(mask);document.body.appendChild(dr);
  }
  function render(){
    if(!dr||!dr.classList.contains('show'))return;
    const all=kept(),rd=readSet(),un=all.filter(x=>!isRead(rd,x)).length;
    const list=all.filter(x=>(V.tab==='all'||(V.tab==='unread')===!isRead(rd,x))&&(!V.cat||x.kind===V.cat)&&within(x.t,V.days));
    const tab=(k,n)=>'<button class="'+(V.tab===k?'on':'')+'" onclick="noticeTab(\''+k+'\')">'+n+'</button>';
    let h='<div class="ntc-hd"><h3>'+BELL+'消息通知</h3><button class="act" onclick="noticeReadAll()"'+(un?'':' disabled')+'>全部已读</button><button class="x" onclick="noticeClose()" aria-label="关闭">×</button></div>';
    h+='<div class="ntc-tabs">'+tab('unread','未读'+(un?'<em>'+un+'</em>':''))+tab('read','已读')+tab('all','全部消息')+'</div>';
    h+='<div class="ntc-flt"><select class="fsel" aria-label="消息类别" onchange="noticeFlt(\'cat\',this.value)"><option value="">全部类别</option>'+(C.cats||[]).map(c=>'<option value="'+c.v+'"'+(V.cat===c.v?' selected':'')+'>'+esc(c.n)+'</option>').join('')+'</select>'+
      '<select class="fsel" aria-label="时间范围" onchange="noticeFlt(\'days\',+this.value)">'+[[7,'近 7 天'],[30,'近 30 天'],[KEEP_DAYS,'近 '+KEEP_DAYS+' 天']].map(o=>'<option value="'+o[0]+'"'+(V.days===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+'</select></div>';
    h+='<div class="ntc-keep">'+INFO+'系统将保留过去 '+KEEP_DAYS+' 天的消息提示</div><div class="ntc-bd">';
    h+=list.length?list.map(x=>'<div class="ntc-it'+(isRead(rd,x)?'':' unread')+'" onclick="noticeOpen(\''+x.id+'\')"><div class="t1"><span>'+esc(x.title)+'</span>'+(x.done?'<span class="dn">已处理</span>':'')+(x.sms?'<span class="sms'+(x.smsBad?' bad':'')+'">'+esc(x.sms)+'</span>':'')+'</div><div class="t2">'+esc(x.body)+'</div><div class="t3">'+esc((x.t||'').slice(0,16))+(x.who?' · 申请人 '+esc(x.who):'')+'</div></div>').join('')
      :'<div class="ntc-empty">'+EMPTY+'暂无对应的消息</div>';
    h+='</div><div class="ntc-ft">'+all.length+' 条 · '+un+' 未读</div>';
    const sc=dr.querySelector('.ntc-bd'),top=sc?sc.scrollTop:0;
    dr.innerHTML=h;
    const nb=dr.querySelector('.ntc-bd');if(nb)nb.scrollTop=top;
  }
  function open(){if(!dr)build();V={tab:'unread',cat:'',days:KEEP_DAYS};mask.classList.add('show');dr.classList.add('show');render()}
  function close(){if(dr){mask.classList.remove('show');dr.classList.remove('show')}}
  const isOpen=()=>!!(dr&&dr.classList.contains('show'));
  window.noticeSetup=cfg=>{C=cfg;const b=bell();if(b)b.onclick=e=>{e.stopPropagation();isOpen()?close():open()};dot()};
  window.noticeRender=()=>{dot();render()};
  window.noticeTab=k=>{V.tab=k;render()};
  window.noticeFlt=(k,v)=>{V[k]=v;render()};
  window.noticeReadAll=()=>{const s=readSet();kept().forEach(x=>s.add(x.id));saveRead(s);dot();render()};
  window.noticeOpen=id=>{const x=kept().find(i=>i.id===id);if(!x)return;const s=readSet();s.add(x.id);saveRead(s);close();dot();C.open(x)};
  /* 演示：清除本端已读记录，全部恢复为未读（已读状态存浏览器本地，刷新会保留） */
  window.noticeResetRead=()=>{try{localStorage.removeItem(C.store)}catch(e){}dot();render()};
  window.noticeClose=close;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isOpen()&&!document.querySelector('.sel-pop')){e.stopImmediatePropagation();close()}},true);
})();
