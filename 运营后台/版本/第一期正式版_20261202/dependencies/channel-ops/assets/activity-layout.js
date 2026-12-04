/* 校徽活动两端共用排版。仅整理展示结构，保留字段、草稿及原事件。 */
(()=>{
  const previous=CUSTOM.schoolConfig;
  CUSTOM.schoolConfig=function(...args){
    const html=previous(...args),box=document.createElement('div');
    box.innerHTML=html;
    const form=box.querySelector('.config-form');
    if(!form)return html;
    form.classList.add('activity-layout');
    box.querySelector('.backbar')?.classList.add('activity-layout-header');
    const rows=[...form.querySelectorAll(':scope>.fr')];
    const row=name=>rows.find(x=>x.querySelector(':scope>label')?.textContent===name);
    const quantity=row('起订数量')?.querySelector('.ctl');
    if(quantity){
      quantity.classList.add('activity-quantities');
      for(const [key,label] of [['defaultQty','默认展示数量'],['maxQty','单次最多购买'],['minQty','首次至少购买']]){
        const select=quantity.querySelector('[data-field="'+key+'"]');
        if(!select)continue;
        select.dataset.noCombo='1';select.setAttribute('aria-label',label);
        const item=document.createElement('label');item.className='activity-quantity-item';
        const caption=document.createElement('span');caption.textContent=label;
        item.append(caption,select);quantity.append(item);
      }
      for(const span of quantity.querySelectorAll(':scope>span'))span.remove();
    }
    const date=row('办理时间')?.querySelector('.ctl');
    if(date){
      date.classList.add('activity-date-range');
      const start=date.querySelector('[data-field="start"]'),end=date.querySelector('[data-field="end"]');
      if(start&&end){
        start.setAttribute('aria-label','每月开始日期');end.setAttribute('aria-label','每月结束日期');
        const prefix=document.createElement('span');prefix.textContent='每月';
        const separator=document.createElement('span');separator.textContent='至';
        date.replaceChildren(prefix,start,separator,end);
      }
    }
    row('功能开关')?.classList.add('activity-feature-row');
    row('校徽制作内容')?.classList.add('activity-content-row');
    const collect=form.querySelector('.collect-blocks');
    if(collect){
      for(const node of collect.querySelectorAll('.collect-detail')){
        const title=node.firstElementChild,edit=node.querySelector('.lk');
        if(edit&&title){edit.textContent='编辑';title.append(edit);}
      }
    }
    let section=null,index=0;
    for(const child of [...form.children]){
      if(child.classList.contains('grp-t')){
        section=document.createElement('section');section.className='activity-section';
        section.setAttribute('aria-labelledby','activity-section-'+(++index));
        const heading=document.createElement('h3');heading.className='activity-section-title';
        heading.id='activity-section-'+index;heading.textContent=child.textContent;
        child.replaceWith(section);section.append(heading);
      }else if(section&&!child.classList.contains('form-error'))section.append(child);
    }
    return box.innerHTML;
  };
  render();
})();
