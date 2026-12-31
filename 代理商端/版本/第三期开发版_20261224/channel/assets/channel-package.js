import { Channel as C, S as DB, M, uid, legacyStyles, legacyProductId, isProductSelectable } from './channel-store.js?v=20261123-customer-owner-filter-r2';

import * as Continuity from './channel-continuity.js?v=20261123-contract-pages-permissions';

const product = id => DB.products.find(p => p.id === id);
function migratePackage(p) {
  if (!p.productId && legacyStyles.includes(p.style)) p.productId = legacyProductId(p.style);
  p.packageId ||= uid('package');
  if (!p.productSnapshot && p.productId) { const model = product(p.productId); p.productSnapshot = { id: p.productId, name: model?.modelName || p.style, code: model?.modelCode || '', versionSpec: model?.versionSpec || '', category: model?.category || '无源' }; }
  return p;
}
function migrateConfigs() {
  const before = JSON.stringify(schoolConfigs);
  Object.entries(schoolConfigs).forEach(([index, config]) => {
    config.schoolId = M.school[index]?.masterSchoolId; config.policyCycle ||= C.day().slice(0, 7); config.revision ||= 0;
    config.packages.forEach((p, position) => {
      // 原套餐缺少ID时按既有账号ID及原位置建立固定映射，恢复旧快照不会生成另一套套餐。
      p.packageId ||= `package-legacy-${M.school[index]?.id || index}-${position}`; migratePackage(p);
    });
  });
  return before !== JSON.stringify(schoolConfigs);
}
C.migrateActivityConfigs = migrateConfigs;
if (migrateConfigs()) C.persist?.();
function currentAgent() { const account = M.school[UX.school], school = DB.schools.find(s => s.id === account?.masterSchoolId); return C.agentFor(school); }
function choose(p, model) {
  p.productId = model?.id || ''; p.style = model ? model.legacyStyle || model.modelName : '';
  p.name = model ? '【' + model.modelName + '】智能校徽' : '';
  p.productSnapshot = model ? { id: model.id, name: model.modelName, code: model.modelCode, versionSpec: model.versionSpec, category: model.category } : null;
  p.preview = null; p.previewSource = 'CUSTOM';
  p.files = {};
}
C.packageProductState = (p, index = UX.school) => {
  const model = product(p.productId || legacyProductId(p.style));
  const account = M.school[index], school = DB.schools.find(s => s.id === account?.masterSchoolId);
  const agent = school?.currentAgentId ? C.agentFor(school) : null;
  const labels = [];
  if (!model || model.deleted) labels.push('型号不存在');
  else if (model.status !== '启用') labels.push('已停用');
  if (!school || school.deleted) labels.push('学校关联不可用');
  else if ((school.currentAgentId || school.channelRelation === '代理')
    && (!agent || agent.deleted || !(agent.authorizedProducts || []).some(auth => auth.productId === model?.id))) labels.push('未授权');
  return { disabled: labels.length > 0, label: labels.join('、') };
};
C.packageStatusLabel = (p, index = UX.school) => {
  const state = C.packageProductState(p, index);
  return state.label ? state.label.split('、').map(label => ' <span class="tag gr" data-package-product-status="'
    + (label === '未授权' ? 'unauthorized' : 'disabled') + '">' + esc(label) + '</span>').join('') : '';
};
// 办理候选与提交均读取当前状态，不能只依赖前端置灰。
C.studentPackageChoices = index => (schoolConfigs[index]?.packages || []).map(p => {
  const state = C.packageProductState(p, index);
  return { packageId: p.packageId, name: p.name, price: p.price, preview: structuredClone(p.preview),
    disabled: state.disabled, reason: state.label };
});
C.packageOrderProblem = (index, packageId) => {
  if (!C.isTransacting?.() && C.reloadSnapshot?.() === false && C.persistenceFailure?.()) return '当前资料无法读取，请刷新后重新选择套餐';
  const p = schoolConfigs[index]?.packages.find(item => item.packageId === packageId);
  if (!p) return '套餐不存在，请重新选择';
  const reason = C.accountBlock(M.school[index]); if (reason) return reason;
  if (!schoolConfigs[index]?.enabled) return '活动报名未开启';
  const state = C.packageProductState(p, index);
  return state.disabled ? state.label.includes('未授权') ? '该套餐的产品型号未授权，请选择其他套餐'
    : state.label.includes('已停用') ? '该套餐的产品型号已停用，请选择其他套餐' : '该套餐的产品型号不可用' : '';
};
C.packageStyleNote = p => p.preview?.url ? '当前学校套餐的产品样式，可单独更换。' : '请上传带当前学校名称和Logo的产品样式；图片不从产品型号带入。';
C.packageDisplay = style => {
  const p = UX.packageDraft; return p && p.style === style && product(p.productId) ? product(p.productId).modelName : '';
};
C.packageShowProfit = (index = UX.school) => !!DB.schools.find(school => school.id === M.school[index]?.masterSchoolId)?.currentAgentId;
C.packagePicker = p => {
  const choices = C.productsForSchool(UX.school), groups = ['有源', '无源', '其他'];
  const agent = currentAgent();
  const html = groups.map(category => `<div class="package-style-options"><span class="req">${category}校徽：</span>${choices.filter(p => p.category === category).map(model => {
    const range = C.priceRange(model, agent), issue = agent && (!Number.isFinite(range.min) || range.min > range.max);
    return `<label class="chk"${issue ? ' title="价格待调整"' : ''}><input type="radio" name="channel-product" data-channel-product="${esc(model.id)}" value="${esc(model.id)}" ${p.productId === model.id ? 'checked' : ''} ${issue && p.productId !== model.id ? 'disabled' : ''}>${esc(model.modelName)}</label>`;
  }).join('') || '<span class="tip">暂无可选型号</span>'}</div>`).join('');
  const model = product(p.productId);
  return html + (model && !choices.some(x => x.id === model.id) ? `<p class="tip">当前历史款式：${esc(p.style)}（${C.packageProductState(p).label || (model.legacyIncomplete ? '产品待完善' : '当前不可选择')}）；已有套餐保留，家长端不可购买；重新选择仅可选当前可用型号。</p>` : '');
};
C.packagePriceHint = p => {
  const model = product(p.productId), agent = currentAgent(); if (!model || !agent) return '';
  const range = C.priceRange(model, agent);
  if (!Number.isFinite(range.min)) return '<small>代理等级资料待完善，请联系运管；已有套餐保留原售价。</small>';
  const price = Number(p.price);
  const warning = p.price !== '' && Number.isFinite(price) && price < range.min
    ? '<small class="channel-price-warning">活动售价低于当前渠道价，继续按原售价销售可能亏损，可在此调整销售单价。</small>'
    : p.price !== '' && Number.isFinite(price) && price > range.max ? '<small class="channel-price-warning">活动仍保留原售价；修改销售单价时须符合当前销售上限。</small>' : '';
  return `<small class="channel-price-hint">渠道价 ¥${range.min.toFixed(2)}　最高销售价 ¥${range.max.toFixed(2)}</small>`
    + warning + (range.min > range.max ? '<small>当前渠道价高于产品最高销售价，新增或改价前请联系运管；已有套餐保留原售价。</small>' : '');
};
C.packageProfitCell = p => {
  const model = product(p.productId), agent = currentAgent();
  if (!model || !agent || p.price === '') return '—';
  const channelPrice = C.priceRange(model, agent).min;
  const salePrice = Number(p.price);
  if (!Number.isFinite(channelPrice) || !Number.isFinite(salePrice)) return '—';
  return `¥${(salePrice - channelPrice).toFixed(2)}`;
};
C.packageProblem = (p, index) => {
  migratePackage(p);
  const original = index == null ? null : schoolConfigs[UX.school]?.packages.find(x => x.packageId === p.packageId);
  return Continuity.packageProblem(p, original, UX.school);
};
const oldDialog = packageDialog;
packageDialog = function (index = null) {
  if (index === null) { const reason = C.accountBlock(M.school[UX.school]); if (reason) return error(reason); }
  oldDialog(index);
  if (index === null) {
    const agent = currentAgent();
    choose(UX.packageDraft, C.productsForSchool(UX.school).find(model => { const range = C.priceRange(model, agent); return !agent || Number.isFinite(range.min) && range.min <= range.max; }));
    UX.packageDraft.__renderStyle = UX.packageDraft.style;
  }
  else migratePackage(UX.packageDraft);
  renderPackage();
};
window.addEventListener('change', ev => {
  const el = ev.target; if (!el.hasAttribute('data-channel-product') || !UX.packageDraft) return;
  ev.preventDefault(); ev.stopImmediatePropagation(); packageValues(); const p = UX.packageDraft, model = product(el.value); if (p.productId === model?.id) return;
  if (!C.productsForSchool(UX.school).some(x => x.id === model?.id)) return error('该产品当前不可选择');
  renderPackage(); ask('切换款式将重置套餐名称与价格，并清空当前图片和PDF；请为当前学校重新上传适用于新款式的制作资料，是否继续？历史订单不受影响。', () => { choose(p, model); p.price = ''; p.__renderStyle = p.style; renderPackage(); }, '切换款式', renderPackage);
}, true);
const oldSave = savePackage;
savePackage = function () {
  packageValues(); const p = UX.packageDraft; if (packageFilesPending(p)) return error('文件正在读取，请稍后再保存'); const problem = C.packageProblem(p, UX.packageIndex); if (problem) return error(problem);
  const model = product(p.productId); if (model) { model.referenced = true; p.productSnapshot = { id: model.id, name: model.modelName, code: model.modelCode, category: model.category, versionSpec: model.versionSpec }; }
  return oldSave();
};
// 读取表单不代表产生修改；以打开/保存成功后的实际表单作为比较基线。
let activityBaseline = null;
function activitySnapshot() { return JSON.stringify(UX.configDraft); }
function markActivitySaved() {
  if (state.active === 'schoolConfig') saveDraft();
  activityBaseline = { accountId: M.school[UX.school]?.id, value: activitySnapshot() };
  UX.dirty = false;
}
const oldSaveDraft = saveDraft;
saveDraft = function () {
  const result = oldSaveDraft();
  if (state.active === 'schoolConfig' && activityBaseline?.accountId === M.school[UX.school]?.id) {
    UX.dirty = activitySnapshot() !== activityBaseline.value;
  }
  return result;
};
C.hasActivityChanges = () => {
  if (state.active !== 'schoolConfig') return false;
  saveDraft(); return UX.dirty;
};
const oldOpen = openPage;
openPage = function (key) {
  if (key === 'schoolConfig') {
    const index = UX.origin?.page === 'schoolManagement' ? UX.origin.index : UX.school;
    schoolConfigs[index]?.packages.forEach(migratePackage);
  }
  const result = oldOpen(key);
  if (key === 'schoolConfig' && UX.configDraft) { UX.configDraft.schoolId = M.school[UX.school]?.masterSchoolId; UX.configDraft.baseRevision = schoolConfigs[UX.school]?.revision || 0; UX.configDraft.packages.forEach(migratePackage); markActivitySaved(); }
  return result;
};
const oldConfigSave = configSave;
configSave = function () {
  const prior = schoolConfigs[UX.school], account = M.school[UX.school];
  if (!prior) { const reason = C.accountBlock(account); if (reason) return error(reason); }
  UX.configDraft.schoolId = account?.masterSchoolId;
  return oldConfigSave();
};

let activitySavePending = null;
C.waitForActivitySave = () => activitySavePending;
C.commitActivity = (index, draft) => {
  if (activitySavePending) return activitySavePending;
  // 保留提交时的对象和内容，异步保存不能覆盖之后输入或另一学校的草稿。
  const editingDraft = UX.configDraft, submitted = JSON.stringify(draft);
  activitySavePending = (async () => {
    const accountId = M.school[index]?.id, actor = window.ZxhAgentPortal;
    const identity = actor?.mode === 'AGENT' ? { agentId: actor.agentId, userId: actor.memberId } : null;
    const result = await Continuity.saveActivity(accountId, draft, identity);
    if (!result.ok) { error(result.message); return result; }
    if (UX.school === index && UX.configDraft === editingDraft) {
      if (state.active === 'schoolConfig') saveDraft();
      if (activitySnapshot() === submitted) {
        UX.configDraft = { ...result.config, baseRevision: result.config.revision };
        if (state.active === 'schoolConfig') render();
        markActivitySaved();
      } else {
        // 提交后又有编辑：更新版本基线，保留新输入和未保存提醒。
        UX.configDraft.baseRevision = result.config.revision;
        activityBaseline = { accountId, value: JSON.stringify({ ...result.config, baseRevision: result.config.revision }) };
        UX.dirty = true;
      }
    }
    toast('保存成功（本地演示）'); return result;
  })().finally(() => { activitySavePending = null; });
  return activitySavePending;
};

// 运管端返回沿用原确认文案，也等待保存完成后再检查真实变更。
const oldActivityAction = action;
action = function (name) {
  if (name !== 'configBack' || state.active !== 'schoolConfig') return oldActivityAction(name);
  return (async () => {
    await C.waitForActivitySave();
    if (state.active !== 'schoolConfig') return;
    C.hasActivityChanges(); return oldActivityAction(name);
  })();
};
