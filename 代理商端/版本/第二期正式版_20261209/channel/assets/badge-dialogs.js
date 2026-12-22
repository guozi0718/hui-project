/* 编号规则双栏弹窗与结构化照片规格；保留原编号保存协议，并实时联动二期办理统计各 Tab「明细导出」制作包编号规则。 */
(()=>{
function updateNumber(){
  if(!layer?.querySelector('.number-rule-layout'))return;
  const parts=[...layer.querySelectorAll('[data-number-part]:checked')].map(x=>x.dataset.numberPart),host=layer.querySelector('.number-combination');
  host.innerHTML=parts.length?parts.map((x,i)=>(i?'<span class="number-plus">+</span>':'')+'<span class="number-token">'+esc(x)+'</span>').join(''):'<span class="tip">请至少选择一项</span>';
}
const oldModal=modal;modal=function(title,body,buttons,wide){
  if(title!=='校徽编号配置')return oldModal(title,body,buttons,wide);
  const holder=document.createElement('div');holder.innerHTML=body;
  const stageFmt=holder.querySelector('[data-field=stageFormat]')?.outerHTML||'';
  const entryFmt=holder.querySelector('[data-field=entryFormat]')?.outerHTML||'';
  const grades=holder.querySelector('[data-field=numberGrades]')?.outerHTML||'';
  const rowsHtml=[...holder.querySelectorAll('[data-number-part]')].map(x=>{
    const part=x.dataset.numberPart,chkHtml=x.closest('label').outerHTML;
    if(part==='学段'&&stageFmt){
      return '<div class="number-field-line">'+chkHtml+'<div class="number-inline-format fi"><label class="number-inline-label">学段格式</label><div class="ctl">'+stageFmt+'</div></div></div>';
    }
    if(part==='学级'&&entryFmt){
      return '<div class="number-field-line">'+chkHtml+'<div class="number-inline-format fi"><label class="number-inline-label">学级格式</label><div class="ctl">'+entryFmt+'</div></div></div>';
    }
    return '<div class="number-field-line">'+chkHtml+'</div>';
  }).join('');
  const html='<div class="number-rule-layout"><section class="number-pane"><h3>选择字段 <small>（至少选择一项）</small></h3><div class="number-field-options">'+rowsHtml+'</div></section><section class="number-pane"><h3>编号效果</h3><div class="number-preview-row"><strong>组合字段：</strong><div class="number-combination"></div></div><div class="number-preview-row"><strong>预览效果：</strong><span id="numberEffect"></span></div><div class="number-preview-row fr"><label>适用年级：</label><div class="ctl">'+grades+'</div></div></section></div>';
  oldModal('修改编号规则',html,buttons,2);
  layer.querySelector('.dlg').classList.add('number-rule-dialog');
  updateNumber();
};
document.addEventListener('change',e=>{
  updateNumber();
  if(e.target?.dataset?.field==='number')setTimeout(()=>{saveDraft();persistBadgeNumberRule(UX.configDraft);},20);
});
function photoEditor(){saveDraft();const d=UX.configDraft,size=d.photoSize||(/2寸/.test(d.photoSpec)?'2寸':'1寸'),background=d.photoBackground||(/蓝底/.test(d.photoSpec)?'蓝底':/红底/.test(d.photoSpec)?'红底':'白底');modal('添加照片规格','<div class="photo-spec-line"><span>照片规格：作为校徽头像，需上传</span><div class="fi"><label class="photo-sr">照片尺寸</label>'+sel('photoSize',['1寸','2寸'],size,null)+'</div><div class="fi"><label class="photo-sr">照片背景</label>'+sel('photoBackground',['白底','蓝底','红底'],background,null)+'</div><span>标准证件照</span></div><div class="photo-remark-row">'+inp('photoRemark',d.photoRemark||'','maxlength="200" placeholder="备注说明" aria-label="备注说明"')+'</div><p class="photo-students">适用学生：全部年级</p>',[['取消','close'],['确定','photoSave',true]],2);layer.querySelector('.dlg').classList.add('photo-spec-dialog');}
function resolveCurrentSchoolName(){
  return (window.ZxhBase?.models?.school?.[UX.school]?.name)||(window.M?.school?.[UX.school]?.name)||(typeof SCH!=='undefined'?SCH[UX.school]:'')||'';
}
function persistBadgeNumberRule(src){
  try{
    const d=src||UX.configDraft;if(!d)return;
    const scName=resolveCurrentSchoolName();
    const parts=Array.isArray(d.numberParts)&&d.numberParts.length?[...d.numberParts]:['学级','班级名称'];
    const stageFormat=d.stageFormat||'学段带括号';
    const entryFormat=d.entryFormat||'4位+级';
    const ruleText=d.numberRule||parts.map(x=>x==='学段'?'学段（'+stageFormat+'）':x==='学级'?'入学级（'+entryFormat+'）':x).join('+');
    const entry={enabled:d.number!==false,parts,stageFormat,entryFormat,ruleText,grades:d.numberGrades||'全部年级',schoolName:scName,updatedAt:new Date().toISOString()};
    const store=JSON.parse(localStorage.getItem('zxh_badge_number_rules_v1')||'{}');
    if(scName)store[scName]=entry;
    store._latest=entry;
    localStorage.setItem('zxh_badge_number_rules_v1',JSON.stringify(store));
  }catch{}
}
function hydrateSavedBadgeRuleToConfig(target,schoolIdx){
  try{
    if(!target)return target;
    const scName=(window.ZxhBase?.models?.school?.[schoolIdx]?.name)||(window.M?.school?.[schoolIdx]?.name)||(typeof SCH!=='undefined'?SCH[schoolIdx]:'')||'';
    const store=JSON.parse(localStorage.getItem('zxh_badge_number_rules_v1')||'{}');
    const hit=(scName&&store[scName])||store._latest;
    if(!hit)return target;
    target.number=hit.enabled!==false;
    if(Array.isArray(hit.parts)&&hit.parts.length)target.numberParts=[...hit.parts];
    if(hit.stageFormat)target.stageFormat=hit.stageFormat;
    if(hit.entryFormat)target.entryFormat=hit.entryFormat;
    if(hit.grades)target.numberGrades=hit.grades;
    if(hit.ruleText)target.numberRule=hit.ruleText;
  }catch{}
  return target;
}
if(typeof newConfig==='function'){
  const prevNewCfg=newConfig;
  newConfig=function(...args){
    const cfg=prevNewCfg.apply(this,args);
    return hydrateSavedBadgeRuleToConfig(cfg,UX?.school);
  };
}
window.addEventListener('click',e=>{
  const el=e.target.closest('[data-do]');if(!el)return;
  const act=el.dataset.do||'';
  if(act==='p:numberSave'||act==='numberSave'||act==='configSave'){
    setTimeout(()=>persistBadgeNumberRule(UX.configDraft),30);
  }else if(act==='configBack'){
    setTimeout(()=>{
      const saved=(typeof schoolConfigs!=='undefined'&&schoolConfigs?.[UX.school])||(typeof newConfig==='function'?newConfig():null);
      if(saved)persistBadgeNumberRule(saved);
    },30);
  }
},true);
const beforeAction=action;
action=function(name){
  if(name==='photoEdit')return photoEditor();
  if(name==='photoSave'){const v=vals();if(!['1寸','2寸'].includes(v.photoSize))return error('请选择规定的照片尺寸');if(!['白底','蓝底','红底'].includes(v.photoBackground))return error('请选择规定的照片背景');if((v.photoRemark||'').length>200)return error('备注说明最多200字');Object.assign(UX.configDraft,{photoSize:v.photoSize,photoBackground:v.photoBackground,photoRemark:v.photoRemark||'',photoSpec:'作为校徽头像，需上传'+v.photoSize+'、'+v.photoBackground+'标准证件照'+(v.photoRemark?'；'+v.photoRemark:'')});UX.dirty=true;closeLayer();render();return;}
  const res=beforeAction(name);
  if(name==='numberSave'||name==='configSave')setTimeout(()=>persistBadgeNumberRule(UX.configDraft),20);
  return res;
};
window.ZxhBadgeDialogs={updateNumber,persistBadgeNumberRule,hydrateSavedBadgeRuleToConfig};
})();
