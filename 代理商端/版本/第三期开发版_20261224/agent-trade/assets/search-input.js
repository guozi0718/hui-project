/* 关键词搜索框的查询时机（后台四端共用：admin-trade / agent-trade / school / admin）
   真实系统里关键词查询要请求服务端，不宜每敲一个字就查：
   - 停止输入 300ms 后再查（防抖，与订单域数据库设计「列表查询实现口径」一致）；按回车立即查；清空时立即查
   - 中文输入法拼写过程中（composition）不查，选完字后再计时，避免拿「zh」「zha」去过滤把列表闪成空的
   做法：在 document 捕获阶段拦下 input.search 的原生 input 事件（页面上的内联 oninput 因此不会立即执行），
   到时机后再派发一个带标记的 input 事件，交给页面原有的 oninput 处理；页面代码不用改，动态生成的搜索框同样生效。
   真实系统另需：关键词去首尾空格后与上次相同不重复请求、新请求发出时丢弃旧请求的结果（见后台原型设计规范「筛选条」）。 */
(function(){
  const DELAY=300,timers=new WeakMap();
  const isSearch=el=>!!(el&&el.matches&&el.matches('input.search'));
  function fire(el){
    clearTimeout(timers.get(el));timers.delete(el);
    const e=new Event('input',{bubbles:true});e.__searchFire=true;
    el.dispatchEvent(e);
  }
  function schedule(el,ms){clearTimeout(timers.get(el));timers.set(el,setTimeout(()=>fire(el),ms))}
  document.addEventListener('input',e=>{
    const el=e.target;
    if(!isSearch(el)||e.__searchFire)return;
    e.stopImmediatePropagation();
    if(e.isComposing)return;                 // 输入法拼写中：等 compositionend
    schedule(el,el.value?DELAY:0);           // 清空立即查，其余停顿后查
  },true);
  document.addEventListener('compositionend',e=>{if(isSearch(e.target))schedule(e.target,DELAY)},true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&isSearch(e.target)&&!e.isComposing&&e.keyCode!==229)fire(e.target);   // 回车立即查（输入法选字的回车除外）
  },true);
})();
