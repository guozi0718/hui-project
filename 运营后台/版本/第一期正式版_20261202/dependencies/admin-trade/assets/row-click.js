/* 单据列表整行可点（运管端 admin-trade、代理商端 agent-trade 使用；规范见 docs/admin-prototype-design-spec.md「表格」）
   用法：行内的「详情 / 审核 / 打款」主入口按钮加 class="row-main"，所在行即整行可点——悬浮浅蓝底 + 手形指针，点行等同点该按钮；
   不需要改 <tr>（样式用 :has 识别）。没有 row-main 的行（如历史入账、空态行）不受影响。
   不触发的情形：点在行内的按钮、链接、输入控件上（单号链接、退款、取消、撤回等照常执行自己的操作）；正在拖选文字（如复制单号）。 */
(function(){
  const st=document.createElement('style');
  st.textContent='tbody tr:has(.row-main){cursor:pointer}tbody tr:has(.row-main):hover{background:#f3f7ff}';
  document.head.appendChild(st);
  document.addEventListener('click',e=>{
    const tr=e.target.closest('tbody tr');if(!tr)return;
    const main=tr.querySelector('.row-main');if(!main)return;
    if(e.target.closest('button,a,input,select,textarea,label'))return;
    const sel=window.getSelection&&window.getSelection();
    if(sel&&String(sel).trim()&&tr.contains(sel.anchorNode))return;
    main.click();
  });
})();
