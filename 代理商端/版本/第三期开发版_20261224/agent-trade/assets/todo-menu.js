/* 顶栏待办抽屉（运管端 admin-trade、代理商端 agent-trade 使用；口径见 docs/design.md 16.3）
   待办与消息分开两个入口：铃铛只放消息，待办图标放需要处理的事项——顶栏始终可见，不受侧栏折叠、收起与滚动影响；侧栏角标保留作菜单内就近提示，同源
   图标右上角为待处理总数（超过 99 显示 99+，为 0 不显示）；点开从右侧滑出「待办」抽屉（宽 420px，带遮罩，与消息通知抽屉同形态）：
   页签「待处理 / 我已处理」，类别筛选；待处理逐条列出，按开始等待的时间从早到晚排，超时的标红色「已超时」、临近超时的标橙色「即将超时」（悬浮显示超时标准）；
   同事认领中的标灰色「某某 处理中」；我已处理为本人近 7 天处理过的事项
   点一条即关闭抽屉并拉起该事项的处理抽屉（审核 / 打款）；处理完成后处理抽屉底部提供「下一条待办」（todoJustDone + todoNextBtn，只在刚处理完时出现；todoNext 跳过同事正在处理的）
   用法：页面顶栏放 <button class="tdo-btn" aria-label="待办">，调用
   todoSetup({items:()=>[待处理], done:()=>[已处理], cats:[{v:'类型',n:'名称'}], open:item=>{拉起处理抽屉}})，数据变化后调用 todoRender()
   事项：{id, type 类型, who, obj, amt, t, overdue, soon, tip 超时标签悬浮说明, flag 进展标签（绿，表示事项已有进展）, busy 同事处理中标签（软认领）, noNext 不参与「下一条待办」（处理入口不是处理抽屉的事项，如确认下单弹窗）, result}；已等待时长由 tdoWait(t) 计算（trade-data.js） */
(function(){
  const css=`
.tdo-btn{width:36px;height:36px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--color-text-secondary,#5b6475);position:relative;transition:all .15s;flex-shrink:0;border:0;background:none;cursor:pointer}
.tdo-btn:hover,.tdo-btn.open{background:var(--color-neutral-bg,#f5f7fa);color:var(--color-primary,#2f6bff)}
.tdo-btn svg{width:18px;height:18px}
.tdo-n{position:absolute;top:3px;left:19px;min-width:16px;height:16px;padding:0 4px;border-radius:8px;background:#f5222d;color:#fff;font-size:10.5px;line-height:16px;text-align:center;font-variant-numeric:tabular-nums;box-shadow:0 0 0 2px #fff;pointer-events:none}
.tdo-mask{position:fixed;inset:0;z-index:101;background:rgba(0,0,0,.4);opacity:0;visibility:hidden;transition:opacity .2s,visibility 0s linear .2s}
.tdo-mask.show{opacity:1;visibility:visible;transition:opacity .2s,visibility 0s linear 0s}
.tdo-drawer{position:fixed;top:0;right:0;bottom:0;z-index:102;width:420px;max-width:92vw;display:flex;flex-direction:column;background:#fff;box-shadow:-8px 0 28px rgba(0,0,0,.12);transform:translateX(100%);transition:transform .25s cubic-bezier(.2,.8,.2,1)}
.tdo-drawer.show{transform:translateX(0)}
.tdo-hd{display:flex;align-items:center;gap:10px;padding:18px 20px 14px;border-bottom:1px solid var(--color-divider,#eef0f4);flex-shrink:0}
.tdo-hd h3{flex:1;display:flex;align-items:center;gap:8px;margin:0;font-size:15px;font-weight:600;color:var(--color-text-primary,#1f2329)}
.tdo-hd h3 svg{width:18px;height:18px;color:var(--color-primary,#2f6bff)}
.tdo-hd .x{width:28px;height:28px;display:flex;align-items:center;justify-content:center;border-radius:6px;border:0;background:none;cursor:pointer;color:var(--color-text-muted,#8a919f);font-size:18px;line-height:1}
.tdo-hd .x:hover{background:var(--color-neutral-bg,#f5f7fa);color:var(--color-text-primary,#1f2329)}
.tdo-tabs{display:flex;gap:24px;padding:0 20px;border-bottom:1px solid var(--color-divider,#eef0f4);flex-shrink:0}
.tdo-tabs button{position:relative;padding:12px 2px;border:0;background:none;font-size:13.5px;color:var(--color-text-secondary,#5b6475);cursor:pointer}
.tdo-tabs button.on{color:var(--color-primary,#2f6bff);font-weight:600}
.tdo-tabs button.on::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:2px;border-radius:2px;background:var(--color-primary,#2f6bff)}
.tdo-tabs em{font-style:normal;font-size:11px;margin-left:3px}
.tdo-flt{display:flex;gap:10px;padding:14px 20px 4px;flex-shrink:0}
.tdo-flt select{flex:1;min-width:0;height:32px;border:1px solid var(--color-input-border,#dcdfe6);border-radius:8px;padding:0 30px 0 10px;font-size:13px;font-family:inherit;color:var(--color-text-primary,#1f2329);background-color:#fff}
.tdo-tip{padding:6px 20px 4px;font-size:12px;color:var(--color-text-muted,#8a919f);flex-shrink:0}
.tdo-bd{flex:1;overflow:auto;padding:2px 0 8px}
.tdo-it{padding:12px 20px;border-top:1px solid var(--color-divider,#eef0f4);cursor:pointer}
.tdo-it:first-child{border-top:0}
.tdo-it:hover{background:var(--color-neutral-bg,#f5f7fa)}
.tdo-it .r1{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--color-text-primary,#1f2329)}
.tdo-it .tp{flex-shrink:0;font-size:11.5px;line-height:1;padding:3px 6px;border-radius:4px;background:var(--color-primary-bg,#eef3ff);color:var(--color-primary,#2f6bff)}
.tdo-it .who{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tdo-it .amt{margin-left:auto;flex-shrink:0;font-variant-numeric:tabular-nums}
.tdo-it .r2{display:flex;align-items:center;gap:8px;margin-top:5px;font-size:12px;color:var(--color-text-secondary,#5b6475)}
.tdo-it .r2 .obj{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tdo-it .r2 .wt{margin-left:auto;flex-shrink:0;color:var(--color-text-muted,#8a919f);font-variant-numeric:tabular-nums}
.tdo-it .od{flex-shrink:0;font-size:11px;line-height:1;padding:3px 5px;border-radius:4px;background:#fff1f0;color:#f5222d;border:1px solid #ffccc7}
.tdo-it .sn{flex-shrink:0;font-size:11px;line-height:1;padding:3px 5px;border-radius:4px;background:#fff7e6;color:#d46b08;border:1px solid #ffd591}
.tdo-it .bz{flex-shrink:0;font-size:11px;line-height:1;padding:3px 5px;border-radius:4px;background:var(--color-neutral-bg,#f5f7fa);color:var(--color-text-secondary,#5b6475);border:1px solid var(--color-border,#e5e7eb)}
.tdo-it .fl{flex-shrink:0;font-size:11px;line-height:1;padding:3px 5px;border-radius:4px;background:#f6ffed;color:#389e0d;border:1px solid #b7eb8f}
.tdo-it .rs{flex-shrink:0;font-size:11px;line-height:1;padding:3px 5px;border-radius:4px;background:#f6ffed;color:#389e0d;border:1px solid #b7eb8f}
.tdo-it .rs.no{background:#fff1f0;color:#f5222d;border-color:#ffccc7}
.tdo-empty{padding:72px 20px;text-align:center;font-size:13px;color:var(--color-text-muted,#8a919f)}
.tdo-empty svg{display:block;width:120px;height:84px;margin:0 auto 14px}
.tdo-ft{display:flex;align-items:center;padding:12px 20px;border-top:1px solid var(--color-divider,#eef0f4);font-size:12px;color:var(--color-text-muted,#8a919f);flex-shrink:0}
.tdo-ft b{color:#f5222d;font-weight:400;margin-left:4px}
.tdo-ft b.sn{color:#d46b08}`;
  const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
  const ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 12l2 2 4-4"/><path d="M9 17h6"/></svg>';
  const EMPTY='<svg viewBox="0 0 120 84" fill="none"><ellipse cx="60" cy="78" rx="42" ry="4" fill="#eef0f4"/><rect x="34" y="10" width="52" height="62" rx="5" fill="#f5f7fa" stroke="#dfe3ea" stroke-width="1.5"/><rect x="48" y="6" width="24" height="9" rx="3" fill="#fff" stroke="#9fb4d9" stroke-width="1.5"/><path d="M48 40l8 8 16-16" stroke="#52c41a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M46 60h28" stroke="#dfe3ea" stroke-width="2" stroke-linecap="round"/></svg>';
  let C=null,mask=null,dr=null,V={tab:'todo',cat:''};
  const btn=()=>document.querySelector('.topbar .tdo-btn');
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const wait=t=>window.tdoWait?tdoWait(t):'';
  /* 超时 / 即将超时标签的悬浮说明：用页面的即时悬浮提示 [data-tip]（后台原型设计规范「悬浮提示」，接入页需已有该组件） */
  const tipAttr=t=>t?' data-tip="'+esc(t)+'" aria-label="'+esc(t)+'"':'';
  function badge(){
    const b=btn();if(!b||!C)return;
    const n=C.items().length;let el=b.querySelector('.tdo-n');
    if(n&&!el){el=document.createElement('span');el.className='tdo-n';b.appendChild(el)}
    if(el){if(n)el.textContent=n>99?'99+':n;else el.remove()}
    b.setAttribute('aria-label',n?'待办，'+n+' 项待处理':'待办，暂无待处理');
  }
  function build(){
    mask=document.createElement('div');mask.className='tdo-mask';mask.onclick=close;
    dr=document.createElement('div');dr.className='tdo-drawer';dr.setAttribute('role','dialog');dr.setAttribute('aria-label','待办');
    document.body.appendChild(mask);document.body.appendChild(dr);
  }
  const isOpen=()=>!!(dr&&dr.classList.contains('show'));
  function row(x,done){
    return '<div class="tdo-it" onclick="todoPick(\''+x.id+'\','+(done?1:0)+')"><div class="r1"><span class="tp">'+esc(x.type)+'</span><span class="who">'+esc(x.who)+'</span><span class="amt">'+esc(x.amt)+'</span></div>'+
      '<div class="r2"><span class="obj">'+esc(x.obj)+'</span>'+(done?'<span class="rs'+(x.result==='已驳回'?' no':'')+'">'+esc(x.result)+'</span><span class="wt">'+esc(String(x.t).slice(5,16))+'</span>'
        :(x.overdue?'<span class="od"'+tipAttr(x.tip)+'>已超时</span>':x.soon?'<span class="sn"'+tipAttr(x.tip)+'>即将超时</span>':'')+(x.flag?'<span class="fl">'+esc(x.flag)+'</span>':'')+(x.busy?'<span class="bz">'+esc(x.busy)+'</span>':'')+'<span class="wt">已等待 '+esc(wait(x.t))+'</span>')+'</div></div>';
  }
  function render(){
    if(!isOpen())return;
    const todo=C.items(),done=C.done?C.done():[],src=V.tab==='todo'?todo:done,list=src.filter(x=>!V.cat||x.type===V.cat),od=todo.filter(x=>x.overdue).length,sn=todo.filter(x=>x.soon).length;
    const tab=(k,n)=>'<button class="'+(V.tab===k?'on':'')+'" onclick="todoTab(\''+k+'\')">'+n+'</button>';
    let h='<div class="tdo-hd"><h3>'+ICON+'待办</h3><button class="x" onclick="todoClose()" aria-label="关闭">×</button></div>'+
      '<div class="tdo-tabs">'+tab('todo','待处理'+(todo.length?'<em>'+todo.length+'</em>':''))+tab('done','我已处理')+'</div>'+
      /* 只有一个类别时（如代理商端只有确认下单）不显示类别筛选 */
      ((C.cats||[]).length>1?'<div class="tdo-flt"><select class="fsel" aria-label="待办类别" onchange="todoFlt(this.value)"><option value="">全部类别</option>'+C.cats.map(c=>'<option value="'+esc(c.v)+'"'+(V.cat===c.v?' selected':'')+'>'+esc(c.n)+'</option>').join('')+'</select></div>':'')+
      '<div class="tdo-tip">'+(V.tab==='todo'?'按等待时间排序，等待最久的在最前':'本人近 7 天处理过的事项')+'</div><div class="tdo-bd">';
    h+=list.length?list.map(x=>row(x,V.tab==='done')).join(''):'<div class="tdo-empty">'+EMPTY+(V.tab==='todo'?(V.cat?'该类别暂无待处理事项':'暂无待处理事项'):'近 7 天没有处理过的事项')+'</div>';
    h+='</div><div class="tdo-ft">'+(V.tab==='todo'?'共 '+todo.length+' 项待处理'+(od?'<b>· '+od+' 项已超时</b>':'')+(sn?'<b class="sn">· '+sn+' 项即将超时</b>':''):'近 7 天已处理 '+done.length+' 项')+'</div>';
    dr.innerHTML=h;
  }
  function open(){if(!dr)build();V={tab:'todo',cat:''};mask.classList.add('show');dr.classList.add('show');btn().classList.add('open');render()}
  function close(){if(dr){mask.classList.remove('show');dr.classList.remove('show');const b=btn();if(b)b.classList.remove('open')}}
  window.todoSetup=cfg=>{C=cfg;const b=btn();if(b)b.onclick=e=>{e.stopPropagation();isOpen()?close():open()};badge()};
  window.todoRender=()=>{if(C){badge();render()}};
  window.todoTab=k=>{V.tab=k;render()};
  window.todoFlt=v=>{V.cat=v;render()};
  window.todoPick=(id,done)=>{const x=(done?C.done():C.items()).find(i=>i.id===id);close();if(x)C.open(x)};
  /* 下一条待办：等待最久、且没有同事正在处理（busy）、也没有标 noNext 的那条；没有时返回 false */
  const nextItem=()=>C&&C.items().find(x=>!x.busy&&!x.noNext);
  window.todoNext=()=>{const x=nextItem();if(x)C.open(x);return !!x};
  window.todoHasNext=()=>!!nextItem();
  /* 「下一条待办」只在本人刚处理完一条、处理抽屉随即重开时出现：处理函数提交成功后先调 todoJustDone()，详情底部用 todoNextBtn() 取按钮（取一次即清）；
     从台账、通知等处打开已处理的单据不显示 */
  let justDone=false;
  window.todoJustDone=()=>{justDone=true};
  window.todoNextBtn=()=>{const on=justDone;justDone=false;return on&&nextItem()?'<button class="btn btn-primary" onclick="todoNext()">下一条待办 ›</button>':''};
  window.todoClose=close;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isOpen()&&!document.querySelector('.sel-pop')){e.stopImmediatePropagation();close()}},true);
})();
