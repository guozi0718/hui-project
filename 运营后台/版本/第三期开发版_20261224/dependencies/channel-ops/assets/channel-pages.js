import { Channel as C, S as DB, M, Rules as R, uid, stamp, day, touched, splitRegion, schoolRegion, levelProducts, isProductSelectable } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import './channel-persistence.js?v=20261123-customer-owner-filter-r2';
import * as Continuity from './channel-continuity.js?v=20261123-contract-pages-permissions';
import * as Opening from './channel-agent-opening.js?v=20261123-customer-owner-filter-r2';
import * as Transfer from './channel-school-transfer.js?v=20261123-contract-pages-permissions';
import { accessFor as transferAccessFor, saveFiling as saveAgentFiling, removeFiling as removeAgentFiling } from './channel-agent-service.js?v=20261123-contract-pages-permissions';
import { parseDelimitedText, readSchoolImportFile } from './school-import-file.js?v=20261124-school-import-sheet1';

import { responsibleRegionState } from './channel-rules/responsible-region-picker.js?v=20261123-customer-owner-filter-r2';

// 运管页面沿用现版页面注册、表格、弹窗、提示及日志。
const E = esc, clone = structuredClone;
const options = (items) => items.map(item => typeof item === 'string' ? [item, item] : item);
const b = (label, action, primary = false) => `<button type="button" class="btn ${primary ? 'pri' : ''}" data-ch="${E(action)}">${E(label)}</button>`;
const a = (label, action, danger = false) => `<button type="button" class="lk ${danger ? 'red' : ''}" data-ch="${E(action)}">${E(label)}</button>`;
const input = (key, value = '', extra = '') => `<input class="ipt" data-cf="${key}" value="${E(value ?? '')}" ${extra}>`;
const select = (key, items, value = '', empty = '请选择', extra = '') => `<select class="sel" data-cf="${key}" ${extra}>${empty === null ? '' : `<option value=""${String(empty).startsWith('请选择') ? ' disabled hidden' : ''}${value === '' || value == null ? ' selected' : ''}>${empty}</option>`}${options(items).map(([id, name, disabled]) => `<option value="${E(id)}" ${String(id) === String(value) ? 'selected' : ''}${disabled ? ' disabled' : ''}>${E(name)}</option>`).join('')}</select>`;
const field = (label, content, required = false, help = null) => `<div class="fr"><label class="${required ? 'req' : ''}">${E(label)}${help ? `<span class="ch-field-help"><button type="button" class="ch-help-trigger" aria-label="${E(label)}说明" aria-describedby="${E(help.id)}"><span aria-hidden="true">ⓘ</span></button><span id="${E(help.id)}" class="ch-field-tooltip" role="tooltip">${E(help.text)}</span></span>` : ''}</label><div class="ctl">${content}</div></div>`;
const f = (label, key, value, max = 50, required = true, extra = '', help = null) => field(label, input(key, value, `maxlength="${max}" ${extra}`), required, help);
const note = (text) => `<p class="tip ch-note">${E(text)}</p>`;
const purchaseBlockingNote = () => '<p class="tip ch-note ch-purchase-block-warning">如果校徽套餐内没有一款可购买的校徽，家长在办理时将会进行拦截</p>';
const section = (title, html) => `<div class="grp-t">${E(title)}</div>${html}`;
const checks = (key, items, values = [], disabled = []) => `<div class="ch-checks">${options(items).map(([id, label]) => `<label class="chk"><input type="checkbox" data-cset="${key}" value="${E(id)}" ${values.includes(id) ? 'checked' : ''} ${disabled.includes(id) ? 'disabled' : ''}>${E(label)}</label>`).join('')}</div>`;
const statusLabel = value => ({ ENABLED: '启用', DISABLED: '停用', PENDING: '待审核', APPROVED: '已通过', REJECTED: '已驳回', CUSTOMER_OPENED: '客户已开户', NORMAL: '正常' })[value] || value;
const status = value => tag(statusLabel(value), ['启用', 'ENABLED', 'NORMAL', 'APPROVED', '已通过', '已授权'].includes(value) ? 'g' : 'gr');
let agentActionMenu = null, agentActionTrigger = null;
function closeAgentActionMenu(restoreFocus = false) {
  agentActionMenu?.remove(); agentActionMenu = null;
  if (agentActionTrigger) {
    agentActionTrigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && agentActionTrigger.isConnected) agentActionTrigger.focus();
  }
  agentActionTrigger = null;
}
function toggleAgentActionMenu(trigger) {
  if (agentActionTrigger === trigger) return closeAgentActionMenu(true);
  closeAgentActionMenu();
  if (trigger.hasAttribute('data-school-more')) {
    const index = Number(trigger.dataset.schoolMore), school = M.school[index];
    if (!school || school.deleted) return toast('学校账号已删除或不存在，请刷新列表');
    const canTransfer = school.masterSchoolId && C.accountFor(school.masterSchoolId) && C.schoolById(school.masterSchoolId)?.currentAgentId;
    return showRowActionMenu(trigger, school.name,
      `<button type="button" role="menuitem" data-school-action="resetPassword:school:${index}">重置密码</button>`
      + `<button type="button" role="menuitem" class="danger" data-school-action="delete:school:${index}">删除</button>`
      + (canTransfer ? `<button type="button" role="menuitem" data-ch="schoolTransfer:${E(school.masterSchoolId)}">变更代理商</button>` : ''));
  }
  const agent = get('agents', trigger.dataset.agentMore);
  if (!agent || agent.deleted) return toast('代理商账号已删除或不存在，请刷新列表');
  const actions = [
    ['重置密码', 'agentPassword:' + agent.id],
    ['删除', 'agentDelete:' + agent.id]
  ];
  showRowActionMenu(trigger, agent.agentName, actions.map(([label, action]) => `<button type="button" role="menuitem" class="${action.startsWith('agentDelete:') ? 'danger' : ''}" data-ch="${E(action)}">${E(label)}</button>`).join(''));
}
function showRowActionMenu(trigger, name, html) {
  const menu = document.createElement('div');
  menu.className = 'ch-agent-more-menu'; menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', `${name}的更多操作`);
  menu.innerHTML = html;
  document.body.append(menu);
  const rect = trigger.getBoundingClientRect(), width = menu.offsetWidth, height = menu.offsetHeight;
  menu.style.left = `${Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12))}px`;
  menu.style.top = `${rect.bottom + height + 8 > window.innerHeight ? Math.max(12, rect.top - height - 4) : rect.bottom + 4}px`;
  agentActionMenu = menu; agentActionTrigger = trigger;
  trigger.setAttribute('aria-expanded', 'true');
  menu.querySelector('button')?.focus({ preventScroll: true });
}
const get = (type, id) => DB[type].find(x => x.id === id);
const levelName = id => get('levels', id)?.name || '—';
const suggestedLevelName = id => id ? levelName(id) : '未指定';
const formatProductLabel = p => p ? (R.Product.formatProductDisplayName ? R.Product.formatProductDisplayName(p) : p.modelName) : '历史型号';
const productName = id => formatProductLabel(get('products', id));
const toolbarLeft = buttonsHtml => buttonsHtml ? `<div class="ch-table-toolbar" style="display:flex;align-items:center;justify-content:flex-start;gap:8px;margin:0 0 12px">${buttonsHtml}</div>` : '';
const customerName = id => C.customerById(id)?.name || '—';
const money = value => value === '' || value == null ? '待完善' : Number.isFinite(Number(value)) ? `¥${Number(value).toFixed(2)}` : '待完善';
const types = Object.entries(R.Contract.CONTRACT_TYPE_LABELS);
const qState = {};
let dialog = null, tabSchool = 'library', tabAgent = 'APPROVED';
const q = () => qState[state.active] ||= { values: {}, page: 1 };
const agentFormRoot = () => layer || document.querySelector(`[data-channel-page="${state.active}"] .ch-form`);
function read(root = agentFormRoot()) {
  const result = {};
  root?.querySelectorAll('[data-cf]').forEach(el => { result[el.dataset.cf] = el.type === 'checkbox' ? el.checked : el.value; });
  root?.querySelectorAll('[data-cset]').forEach(el => { result[el.dataset.cset] ||= []; if (el.checked) result[el.dataset.cset].push(el.value); });
  return result;
}
function pull() {
  if (dialog?.draft) {
    Object.assign(dialog.draft, read());
    if (dialog.kind === 'schoolTransferFiling') dialog.draft.people = (dialog.draft.people || []).map((person, i) => ({ name: dialog.draft['personName' + i] ?? person.name, phone: dialog.draft['personPhone' + i] ?? person.phone }));
  }
  return dialog?.draft;
}
function open(title, html, buttons = [['取消', 'close'], ['保存', 'save', true]], wide = true) {
  modal(title, `<div class="ch-form frm">${html}</div>`, [['关闭', 'close']], 2);
  layer.querySelector('.dlg').classList.add('ch-dialog');
  if (wide) layer.querySelector('.dlg').classList.add('ch-wide');
  const visibleButtons = document.body.classList.contains('ch-invite-preview') ? buttons.filter(([, action]) => action !== 'close') : buttons;
  layer.querySelector('.df').innerHTML = visibleButtons.map(([label, action, primary]) => b(label, action, primary)).join('');
  layer.querySelector('.x').removeAttribute('data-do'); layer.querySelector('.x').dataset.ch = 'close';
}
function fail(errors) { const messages = Object.values(errors || {}).filter(Boolean); if (!messages.length) return false; error(messages.join('；')); return true; }
function done(text = '保存成功（本地演示）', persisted = false) { if (!persisted && C.persist?.() === false) return error('保存未完成，请重新打开页面后重试；本次未覆盖其他窗口数据'); dialog = null; closeLayer(); render(); toast(text); }
function finishAgentForm(text = '保存成功（本地演示）', persisted = true) {
  if (state.active !== 'agentForm') return done(text, persisted);
  if (!persisted && C.persist?.() === false) return error('保存未完成，请重新打开页面后重试；本次未覆盖其他窗口数据');
  dialog = null; closeLayer(); openPage('agentManagement'); toast(text);
}
function confirm(title, html, callback, cancel, options = {}) {
  const previous = dialog;
  const current = dialog = { kind: 'confirm', confirm: callback, cancel: cancel || (() => { dialog = previous; closeLayer(); }) };
  open(title, html, [[options.cancelLabel || '取消', 'confirmCancel'], [options.confirmLabel || '确认', 'confirmCommit', true]]);
  if (options.priceImpact) layer?.querySelector('.dlg')?.classList.add('ch-price-impact-dialog');
  if (options.confirmDisabled) {
    const button = layer?.querySelector('[data-ch="confirmCommit"]');
    if (button) button.disabled = true;
  }
  if (options.dismissFirst) {
    // 退出提醒先结束自身的弹窗生命周期，再导航；不能依赖页面重绘清除body下的遮罩。
    const mask = layer;
    const dismiss = next => () => {
      if (dialog !== current) return;
      dialog = null; mask?.remove(); if (layer === mask) layer = null;
      return next?.();
    };
    current.confirm = dismiss(callback); current.cancel = dismiss(cancel);
  }
}
function table(cols, rows, emptyLabel = '暂无匹配数据') { return `<div class="ch-table ch-columns-${cols.length}">${gridTable(cols, rows.length ? rows : [cols.map((_, i) => i === 0 ? `<span class="tip">${E(emptyLabel)}</span>` : '')])}</div>`; }
function listing(cols, rows) {
  const p = q(); p.page = Math.max(1, Math.min(p.page, Math.ceil(rows.length / 10) || 1));
  return table(cols, rows.slice((p.page - 1) * 10, p.page * 10)) + `<div class="ch-pager">共 ${rows.length} 条 ${b('上一页', 'prev')} <span>${p.page} / ${Math.ceil(rows.length / 10) || 1}</span> ${b('下一页', 'next')}</div>`;
}
const filterField = (label, html) => `<div class="fi"><label>${E(label)}</label><div class="ctl">${html}</div></div>`;
function filters(fields) { return `<div class="filters ch-filters">${fields.map(([label, html]) => filterField(label, html)).join('')}<div class="ch-filter-actions">${b('查询', 'query', true)}${b('重置', 'reset')}</div></div>`; }
const contains = (values, keyword) => !keyword || values.some(v => String(v || '').toLowerCase().includes(keyword.toLowerCase()));
const head = (title, actions = '') => `<div class="ph"><h2>${E(title)}</h2><div class="ch-actions">${actions}</div></div>`;
function regions(prefix, parts = [], depth = 3, unlimited = false, selected = []) {
  const G = window.ZxhRegions;
  const labels = ['省份', '城市', '区县'];
  return `<div class="region-fields ch-regions" data-cr="${prefix}" data-depth="${depth}"${unlimited ? ' data-unlimited="true"' : ''}>${[0, 1, 2].slice(0, depth).map(i => {
    const nodes = i === 0 ? G.data : i === 1 ? G.cities(parts[0]) : G.counties(parts[0], parts[1]);
    const items = nodes.map(node => {
      const added = prefix === 'pick' && i === depth - 1 && responsibleRegionState(G, [...parts.slice(0, i), node.name], depth, selected).duplicate;
      return [node.name, node.name + (added ? '（已添加）' : ''), added];
    });
    return select(`${prefix}${i}`, items, parts[i] || '', unlimited ? `${labels[i]}（不限）` : labels[i], i > 0 && !parts[i - 1] ? 'disabled' : '');
  }).join('')}</div>`;
}
function hydrateRegion(data, prefix = 'r') { return [0, 1, 2].map(i => data[prefix + i] || ''); }
function responsibleRegionDepth(d) { return Number(d.regionDepth || splitRegion(d.actualRegions?.[0]).length || 2); }
function responsibleRegionContent(d) {
  const depth = responsibleRegionDepth(d), parts = hydrateRegion(d, 'pick');
  const state = responsibleRegionState(window.ZxhRegions, parts, depth, d.actualRegions);
  return `<div class="ch-region-edit">${regions('pick', parts, depth, false, d.actualRegions)}<button type="button" class="btn" data-ch="regionAdd"${state.canAdd ? '' : ' disabled'}>添加区域</button><span class="tip ch-region-status" role="status">${state.duplicate ? '该区域已添加' : ''}</span></div><div class="ch-chips">${(d.actualRegions || []).map((r, i) => `<span>${E(r)} ${a('×', 'regionRemove:' + i)}</span>`).join('')}</div>`;
}
function regionEditor(d) {
  return field('区域层级', select('regionDepth', [[1, '省级'], [2, '市级'], [3, '区县级']], responsibleRegionDepth(d), null), true)
    + field('实际负责区域', `<div data-responsible-region-control>${responsibleRegionContent(d)}</div>`, true)
    + note('可以同时添加省级、市级和区县级区域；同一地区不能重复添加。');
}
function refreshResponsibleRegionEditor(focusKey) {
  const control = agentFormRoot()?.querySelector('[data-responsible-region-control]');
  if (!control) return;
  control.innerHTML = responsibleRegionContent(dialog.draft);
  if (focusKey) control.querySelector(`[data-cf="${focusKey}"]`)?.focus({ preventScroll: true });
}
function changeResponsibleRegionDepth(nextDepth) {
  const d = pull();
  if (![1, 2, 3].includes(nextDepth)) return redrawDialog();
  Object.assign(d, { regionDepth: nextDepth, pick0: '', pick1: '', pick2: '' });
  redrawDialog();
}

const AUTH_TREE_SPEC = [
  ['智能校徽类', [['有源', '有源校徽'], ['无源', '无源校徽'], ['其他', '其他校徽']]],
  ['德育点评卡类', [['二维码点评卡', '二维码点评卡'], ['RFID点评卡', 'RFID点评卡']]],
];
const productTypeOf = p => R.Product.inferProductType(p?.category, p?.productType);
const productCatOf = p => R.Product.normalizeMoralCategory ? R.Product.normalizeMoralCategory(p?.category) : p?.category;
const categoryOptionsForType = t => t && R.Product.CATEGORIES_BY_TYPE[t]
  ? [...R.Product.CATEGORIES_BY_TYPE[t]]
  : [...R.Product.CATEGORIES_BY_TYPE['智能校徽类'], ...R.Product.CATEGORIES_BY_TYPE['德育点评卡类']];

function renderProductAuthTree({ products, selectedIds, leafAttr }) {
  const selSet = new Set(selectedIds || []);
  return `<div class="ch-auth-tree" data-auth-tree="${E(leafAttr)}">${AUTH_TREE_SPEC.map(([pType, cats]) => {
    const typeItems = products.filter(x => productTypeOf(x) === pType);
    return `<div class="ch-tree-l1" data-tree-l1="${E(pType)}">` +
      `<div class="ch-tree-hd ch-tree-hd-l1">` +
        `<button type="button" class="ch-tree-caret" data-tree-toggle aria-label="展开或收起${E(pType)}">▾</button>` +
        `<label class="chk ch-tree-l1-chk"><input type="checkbox" data-tree-check-l1="${E(pType)}"><strong>${E(pType)}</strong></label>` +
        `<span class="ch-tree-count">共 ${typeItems.length} 款</span>` +
      `</div>` +
      `<div class="ch-tree-body">${cats.map(([catKey, catLabel]) => {
        const catItems = typeItems.filter(x => productCatOf(x) === catKey);
        return `<div class="ch-tree-l2" data-tree-l2="${E(catKey)}">` +
          `<div class="ch-tree-hd ch-tree-hd-l2">` +
            `<button type="button" class="ch-tree-caret" data-tree-toggle aria-label="展开或收起${E(catLabel)}">▾</button>` +
            `<label class="chk ch-tree-l2-chk"><input type="checkbox" data-tree-check-l2="${E(catKey)}"><strong class="ch-tree-l2-title">${E(catLabel)}</strong><span class="ch-tree-l2-meta">（${catItems.length} 款）</span></label>` +
          `</div>` +
          `<div class="ch-tree-leaves ch-checks">${catItems.length ? catItems.map(item => {
            const checked = selSet.has(item.id);
            const isDisabledModel = item.status !== '启用' || item.legacyIncomplete;
            const inputAttr = leafAttr === 'strategy'
              ? `data-strategy-product="${E(item.id)}"`
              : `data-cset="authorizedProductIds" value="${E(item.id)}"`;
            return `<label class="chk ch-tree-leaf${isDisabledModel ? ' is-disabled-model' : ''}">` +
              `<input type="checkbox" data-tree-leaf="${E(item.id)}" data-leaf-enabled="${isDisabledModel ? '0' : '1'}" ${inputAttr} ${checked ? 'checked' : ''}>` +
              `<span class="ch-tree-leaf-name">${E(formatProductLabel(item))}${isDisabledModel ? ' <em class="ch-tree-stop-tag">（已停用）</em>' : ''}</span>` +
            `</label>`;
          }).join('') : '<span class="tip ch-tree-empty">暂无可授权款式</span>'}</div>` +
        `</div>`;
      }).join('')}</div>` +
    `</div>`;
  }).join('')}</div>`;
}

function syncProductAuthTreeDom(root = document) {
  root?.querySelectorAll('[data-auth-tree]').forEach(tree => {
    tree.querySelectorAll('[data-tree-l2]').forEach(l2 => {
      const box = l2.querySelector('[data-tree-check-l2]');
      const leaves = [...l2.querySelectorAll('input[data-tree-leaf]')];
      if (!box) return;
      if (!leaves.length) { box.checked = false; box.indeterminate = false; box.disabled = true; return; }
      const checkedCount = leaves.filter(x => x.checked).length;
      box.disabled = false;
      box.checked = checkedCount > 0 && checkedCount === leaves.length;
      box.indeterminate = checkedCount > 0 && checkedCount < leaves.length;
    });
    tree.querySelectorAll('[data-tree-l1]').forEach(l1 => {
      const box = l1.querySelector('[data-tree-check-l1]');
      const leaves = [...l1.querySelectorAll('input[data-tree-leaf]')];
      if (!box) return;
      if (!leaves.length) { box.checked = false; box.indeterminate = false; box.disabled = true; return; }
      const checkedCount = leaves.filter(x => x.checked).length;
      box.disabled = false;
      box.checked = checkedCount > 0 && checkedCount === leaves.length;
      box.indeterminate = checkedCount > 0 && checkedCount < leaves.length;
    });
  });
}

function productPage() {
  const v = q().values, allowedCats = categoryOptionsForType(v.filterProductType);
  const activeCat = v.category && allowedCats.includes(v.category) ? v.category : '';
  const moralRank = p => productCatOf(p) === '二维码点评卡' ? 1 : productCatOf(p) === 'RFID点评卡' ? 2 : 0;
  const rows = DB.products.filter(x => !x.deleted && (!v.filterProductType || productTypeOf(x) === v.filterProductType)
      && contains([x.modelCode], v.modelCode)
      && contains([x.modelName], v.modelName)
      && contains([x.modelCode, x.modelName], v.keyword)
      && (!activeCat || productCatOf(x) === activeCat)
      && (!v.status || x.status === v.status))
    .sort((a, b) => {
      if (productTypeOf(a) === '德育点评卡类' && productTypeOf(b) === '德育点评卡类' && moralRank(a) !== moralRank(b)) {
        return moralRank(a) - moralRank(b);
      }
      return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
        || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
        || Number(!a.modelCode) - Number(!b.modelCode)
        || String(a.modelCode || '').localeCompare(String(b.modelCode || ''))
        || String(a.id || '').localeCompare(String(b.id || ''));
    });
  return head('产品型号管理')
    + filters([
      ['产品类型', select('filterProductType', R.Product.PRODUCT_TYPES, v.filterProductType, '全部')],
      ['产品类别', select('category', allowedCats, activeCat, '全部')],
      ['型号编码', input('modelCode', v.modelCode, 'placeholder="请输入型号编码"')],
      ['型号名称', input('modelName', v.modelName, 'placeholder="请输入型号名称"')],
      ['状态', select('status', ['启用', '停用'], v.status, '全部')],
    ])
    + toolbarLeft(b('新增产品型号', 'productNew', true))
    + listing(['产品类型', '型号编码', '型号名称', '产品类别', '版本/规格', '代理拿货基准价', '最高销售价', '状态', '更新时间', '操作'], rows.map(x => [
      tag(productTypeOf(x), productTypeOf(x) === '德育点评卡类' ? 'p' : 'b'),
      E(x.modelCode || '待完善'),
      a(x.modelName, 'productDetail:' + x.id),
      E(productCatOf(x)),
      E(x.versionSpec),
      money(x.supplyPrice),
      money(x.maxPrice),
      x.legacyIncomplete ? status('待完善') : status(x.status),
      x.updatedAt,
      a(x.legacyIncomplete ? '完善型号' : '编辑型号', 'productEdit:' + x.id) + a('维护定价', 'productPrice:' + x.id) + a(x.status === '启用' ? '停用' : '启用', 'productToggle:' + x.id) + (!x.referenced ? a('删除', 'productDelete:' + x.id, true) : ''),
    ]));
}
function productDetail(id) {
  const p = get('products', id);
  if (!p) return toast('产品型号不存在，请刷新后重试');
  dialog = { kind: 'productDetail', productId: id };
  open('产品型号详情', kv([
    ['产品类型', E(productTypeOf(p))], ['型号编码', E(p.modelCode)], ['型号名称', E(p.modelName)], ['产品类别', E(p.category)], ['版本/规格', E(p.versionSpec)],
    ['代理拿货基准价', money(p.supplyPrice)], ['最高销售价', money(p.maxPrice)], ['状态', status(p.status)], ['备注', E(p.remark || '—')]
  ]), [['关闭', 'close']]);
}
function productDialog(id = '', pricing = false) {
  const old = get('products', id), d = clone(old || R.Product.EMPTY_PRODUCT_DRAFT);
  if (!old) d.status = '启用';
  d.productType = productTypeOf(d);
  d.category = productCatOf(d);
  if (!(R.Product.CATEGORIES_BY_TYPE[d.productType] || []).includes(d.category)) {
    d.category = R.Product.CATEGORIES_BY_TYPE[d.productType][0];
  }
  dialog = { kind: 'product', draft: d, old: old ? clone(old) : null, pricing, productToken: old ? JSON.stringify(old) : '' };
  renderProductDialog();
}
function renderProductDialog() {
  const { draft: d, old, pricing } = dialog;
  if (!old) d.status = '启用';
  d.productType = productTypeOf(d);
  const catChoices = R.Product.CATEGORIES_BY_TYPE[d.productType] || R.Product.CATEGORIES_BY_TYPE['智能校徽类'];
  if (!catChoices.includes(d.category)) d.category = catChoices[0];
  const isMoral = d.productType === '德育点评卡类';
  const priceLimitTip = isMoral ? '<p class="tip ch-note">德育点评卡类价格范围：0.01 ～ 9,999.99 元（最多两位小数），且最高销售价 ≥ 代理拿货基准价。</p>' : '';
  const prices = ['supplyPrice', 'maxPrice'].map((key, i) => f(['代理拿货基准价', '最高销售价'][i], key, d[key], 16, true, 'inputmode="decimal"')).join('') + priceLimitTip;
  const statusFieldHtml = !old
    ? field('状态', '<span class="ch-master-readonly">启用</span><input type="hidden" data-cf="status" value="启用">', true)
    : old.legacyIncomplete
      ? field('状态', select('status', ['启用', '停用'], d.status, null), true)
      : '';
  const lockIdentity = old && !old.legacyIncomplete ? 'disabled' : '';
  const html = pricing ? section('价格信息', prices) + note('调价前将展示影响，确认后可保存；已有套餐与订单保留原价。') : section('基本信息',
      field('产品类型', select('productType', R.Product.PRODUCT_TYPES, d.productType, null, lockIdentity), true)
    + f('型号编码', 'modelCode', d.modelCode, 32, true, lockIdentity)
    + f('型号名称', 'modelName', d.modelName, 50, true, lockIdentity)
    + field('产品类别', select('category', catChoices, d.category, null), true)
    + f('版本/规格', 'versionSpec', d.versionSpec, 100, false)
    + field('备注', `<textarea class="ipt" data-cf="remark" maxlength="200">${E(d.remark)}</textarea>`))
    + (!old || old.legacyIncomplete ? section('价格信息', prices) + statusFieldHtml : '');
  open(pricing ? '维护定价' : old ? '编辑产品型号' : '新增产品型号', html);
}
function saveProduct() {
  pull(); const editing = dialog, { old, pricing } = editing;
  if (old && !old.legacyIncomplete) {
    editing.draft.productType = productTypeOf(old);
    editing.draft.modelCode = old.modelCode;
    editing.draft.modelName = old.modelName;
  }
  const scope = pricing ? 'pricing' : old && !old.legacyIncomplete ? 'basic' : 'all';
  return submitProductSave(editing, scope);
}
async function submitProductSave(editing, scope, confirmationToken = '') {
  if (agentSaving) return;
  agentSaving = true;
  try {
    const result = await Continuity.saveProduct(editing.draft, scope, editing.productToken, confirmationToken);
    if (result.requiresConfirmation) {
      const labels = { supplyPrice: '代理拿货基准价', maxPrice: '最高销售价' };
      const conflicts = result.maximumPriceConflicts || [], blocked = result.canSave === false;
      const conflictRows = conflicts.map(x => [x.ownerType === 'LEVEL' ? '代理等级' : '代理商', E(x.ownerName), E(x.rateLabel || Number(x.newCoefficient).toFixed(2)), money(x.newChannelPrice), money(result.maxPrice)]);
      const priceRows = result.priceChanges.map(x => [E(labels[x.key]), money(x.before), money(x.after)]);
      const impactRows = result.impacts.map(x => [x.ownerType === 'LEVEL' ? '代理等级' : '代理商', E(x.ownerName), E(x.rateLabel || Number(x.newCoefficient).toFixed(2)),
        `${money(x.oldChannelPrice)} → ${money(x.newChannelPrice)}`, `${money(x.oldSaleLimit)} → ${money(x.newSaleLimit)}`]);
      confirm('价格调整影响', (result.refreshed ? note('等级、产品授权或价格已变化，请重新核对以下最新影响。') : '')
        + (conflicts.length ? section('价格冲突（处理后才能保存）', table(['对象', '名称', '等级系数', '新渠道价', '新最高销售价'], conflictRows)) : '')
        + (result.priceRelationError ? note(result.priceRelationError + '。请返回修改。') : '')
        + section('价格变化', priceRows.length ? table(['价格项', '调整前', '调整后'], priceRows) : note('价格未修改，已按当前等级与代理授权重新核对。'))
        + section('等级与代理影响', impactRows.length ? table(['对象', '名称', '等级系数', '渠道价', '最高销售价'], impactRows) : note('当前没有授权此型号的等级或代理商。'))
        + note(blocked ? `新最高销售价不能低于渠道价，共${conflicts.length}项冲突。请返回修改产品价格，或先调整相关等级的供货系数。` : '新最高销售价不低于各等级及代理商的渠道价，可以确认调价。')
        + note('渠道价统一按产品代理拿货基准价×当前等级系数计算，最高销售价统一读取产品定价。已有套餐售价及历史订单快照保留。') + purchaseBlockingNote(),
      () => submitProductSave(editing, scope, result.confirmationToken),
      () => { dialog = editing; renderProductDialog(); }, { cancelLabel: '返回修改', confirmLabel: blocked ? '存在价格冲突' : '确认调价', confirmDisabled: blocked, priceImpact: true });
      return;
    }
    if (!result.ok) return result.errors ? fail(result.errors) : error(result.message || '保存未完成，请重试');
    if (!editing.draft.id) q().page = 1;
    C.reloadSnapshot?.(); done(undefined, true);
  } finally { agentSaving = false; }
}

function schoolPage() {
  const v = q().values;
  const tabs = `<div class="ch-tabs">${b('学校库', 'schoolTab:library', tabSchool === 'library')}${b('入库申请', 'schoolTab:applications', tabSchool === 'applications')}</div>`;
  if (tabSchool === 'applications') {
    const rows = DB.schoolApplications.filter(x => contains([x.name, x.creditCode, x.agent], v.keyword) && (v.reviewStatus === '全部' || x.status === (v.reviewStatus || '待审核')))
      .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')) || String(a.creditCode || '').localeCompare(String(b.creditCode || '')));
    return head('学校基础库管理') + tabs + filters([['学校名称/信用代码/代理商', input('keyword', v.keyword)], ['审核状态', select('reviewStatus', ['待审核', '已通过', '已驳回', '已撤回', '全部'], v.reviewStatus || '待审核', null)]])
      + listing(['申请学校', '统一社会信用代码', '行政区域', '开设学段', '申请代理商', '证明材料', '提交时间', '审核状态', '操作'], rows.map(x => [E(x.name), E(x.creditCode || '—'), E(schoolRegion(x)), E((x.enabledStages || []).join('、')), E(get('agents', x.agentId)?.agentName || x.agent || '—'), (x.materials || []).length + '份', x.submittedAt, status(x.status), a(x.status === '待审核' ? '审核' : '查看', 'schoolReview:' + x.id)]));
  }
  const stages = v.filterStages || [];
  const channelFor = school => school.currentAgentId || (['直营', '公司直营'].includes(school.channelRelation) ? '__DIRECT__' : '__UNASSIGNED__');
  const channels = [['__DIRECT__', '公司直营'], ['__UNASSIGNED__', '未建立渠道'], ...DB.agents.filter(x => !x.deleted).map(x => [x.id, x.agentName])];
  const stageFilter = `<details class="region-multi ch-school-stage-filter"><summary aria-label="选择开设学段">${E(stages.join('、') || '请选择开设学段')}</summary><div class="region-multi-menu">${checks('filterStages', R.School.SCHOOL_STAGES, stages)}</div></details>`;
  const rows = DB.schools.filter(x => contains([x.name, x.creditCode], v.keyword) && (!v.nature || v.nature === x.nature)
    && (!stages.length || stages.some(stage => x.enabledStages.includes(stage))) && (!v.channelId || channelFor(x) === v.channelId)
    && (!v.status || x.status === v.status) && [0, 1, 2].every((i) => !v['filterRegion' + i] || [x.province, x.city, x.district][i] === v['filterRegion' + i]))
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')) || String(a.creditCode || '').localeCompare(String(b.creditCode || '')));
  return head('学校基础库管理') + tabs
    + filters([['学校名称/信用代码', input('keyword', v.keyword)], ['行政区域', regions('filterRegion', hydrateRegion(v, 'filterRegion'))], ['办学性质', select('nature', R.School.SCHOOL_NATURES, v.nature, '全部')], ['开设学段', stageFilter], ['渠道关系', select('channelId', channels, v.channelId, '全部渠道', 'data-field="学校渠道"')], ['状态', select('status', ['启用', '停用'], v.status, '全部')]])
    + toolbarLeft(b('平台新增', 'schoolNew', true) + b('批量导入', 'import:schools'))
    + listing(['学校名称', '统一社会信用代码', '行政区域', '办学性质', '开设学段/学制', '渠道关系', '状态', '更新时间', '操作'], rows.map(x => [E(x.name), E(x.creditCode || '—'), E(schoolRegion(x)), x.nature, x.enabledStages.join('、') + `<small>${E(x.schoolSystem || '—')}</small>`, E(get('agents', x.currentAgentId)?.agentName || x.channelRelation || '未建立'), status(x.status), x.updatedAt || '—', a('详情', 'schoolDetail:' + x.id) + a('编辑', 'schoolEdit:' + x.id) + a(x.status === '启用' ? '停用' : '启用', 'schoolToggle:' + x.id)]));
}
function schoolFields(d, old, showStatus = true) {
  R.Academics.normalizeAcademics(d);
  const opened = C.accountFor(d.id), academic = C.schoolAcademicState(d.id, d);
  const locks = academic.lockedStages;
  const stageFields = R.School.SCHOOL_STAGES.map(stage => {
    const lock = locks.find(x => x.stage === stage);
    const reason = lock ? `${stage}有${lock.classes}个未删除班级、${lock.students}名在读学生，不能取消` : '';
    return `<label class="chk" title="${E(reason)}"><input type="checkbox" data-cset="enabledStages" value="${E(stage)}" ${d.enabledStages.includes(stage) ? 'checked' : ''} ${lock ? 'disabled' : ''}>${E(stage)}${lock ? ' 🔒' : ''}</label>`;
  }).join('');
  return section('学校主数据', f('学校标准名称', 'name', d.name, 100)
    + f('统一社会信用代码', 'creditCode', d.creditCode, 18, true, '', { id: 'school-credit-help', text: '学校法人或机构的18位统一社会信用代码，由大写字母和数字组成；全平台唯一。可查看学校法人证书或营业执照。' })
    + field('办学性质', select('nature', R.School.SCHOOL_NATURES, d.nature, null), true)
    + field('开设学段', `<div class="ch-checks">${stageFields}</div>`, true)
    + locks.map(x => note(`${x.stage}：${x.classes}个未删除班级、${x.students}名在读学生，不能取消；空年级不限制取消。`)).join('')
    + (opened ? note('可新增学段；已毕业、已离校的历史学生不限制调整。') : '')
    + (R.Academics.needsSystem(d.enabledStages) ? field('学制', select('schoolSystem', ['六三制', '五四制'], d.schoolSystem, null, academic.systemStudents.length ? 'disabled' : ''), true)
      + (academic.systemStudents.length ? note('学制已锁定：' + academic.systemStudents.map(g => `${g.name}有${g.students}名在读学生`).join('；')) : '')
      : note(d.enabledStages.includes('高中') ? '仅开设高中，无需选择义务教育学制，高中固定3年。' : '请选择开设学段。'))
    + (d.enabledStages.length ? note('保存后可用年级：' + academic.next.map(g => `${g.stage}·${g.name}`).join('、')) : '')
    + field('行政区域', regions('r', [d.province, d.city, d.district]), true)
    + f('详细地址', 'detailAddress', d.detailAddress, 200) + f('学校办公电话', 'officePhone', d.officePhone, 20, false)
    + (showStatus ? field('状态', select('status', ['启用', '停用'], d.status, null), true) : '')
    + field('备注', `<textarea class="ipt" data-cf="remark" maxlength="200">${E(d.remark)}</textarea>`));
}
function schoolDialog(id = '') { const old = get('schools', id); dialog = { kind: 'school', old: old ? clone(old) : null, originalToken: old ? JSON.stringify(old) : '', draft: clone(old || R.School.EMPTY_SCHOOL_DRAFT) }; renderSchoolDialog(); }
function renderSchoolDialog() { open(dialog.old ? '编辑学校主数据' : '平台新增学校', schoolFields(dialog.draft, dialog.old)); }
function schoolDraft() { const d = pull(), [province, city, district] = hydrateRegion(d); return { ...d, province, city, district }; }
let schoolSaving = false;
async function saveSchool(draft = null, editor = null, confirmationToken = '') {
  if (schoolSaving) return;
  const form = editor || dialog, d = draft || schoolDraft();
  if (fail(C.validateSchool(d, form.old))) return;
  schoolSaving = true;
  try {
    const result = await Continuity.saveSchoolMaster(d, form.originalToken, confirmationToken);
    if (result.requiresConfirmation) {
      const x = result.impact, names = rows => rows.map(g => `${g.stage}·${g.name}`).join('、') || '无';
      return confirm('学校资料变更影响', kv([['学校', E(d.name)], ['关联账号', E(result.accountName)],
        ['新增学段', E(x.addedStages.join('、') || '无')], ['取消学段', E(x.removedStages.join('、') || '无')],
        ['新增或恢复年级', E(names(x.addedGrades))], ['移出可用范围', E(names(x.excludedGrades))], ['调整所属学段', E(names(x.movedGrades))]])
        + note('新增年级初始化为0班级、0学生；移出范围的空年级保留。同步账号只读资料及后续年级选择，原年级、班级、学生和历史记录保持。确认时再次检查最新使用量。'),
        () => saveSchool(d, form, result.confirmationToken), () => { dialog = form; renderSchoolDialog(); });
    }
    if (!result.ok) return error(result.message);
    C.reloadSnapshot?.(); done('学校资料已保存', true);
  } finally { schoolSaving = false; }
}
function schoolDetail(id) {
  const d = get('schools', id); dialog = { kind: 'detail' };
  const history = (d.transferHistory || []).length ? section('合作代理商变更记录', table(['变更时间', '原代理商', '接手代理商', '操作人'], d.transferHistory.map(x => [E(x.operatedAt), E(x.oldAgentName), E(x.newAgentName), E(x.operator)]))) : '';
  open('学校详情', kv([['学校名称', E(d.name)], ['统一社会信用代码', E(d.creditCode || '—')], ['办学性质', d.nature], ['开设学段', d.enabledStages.join('、')], ['学制', d.schoolSystem || '—'], ['行政区域', E(schoolRegion(d))], ['详细地址', E(d.detailAddress || '—')], ['办公电话', E(d.officePhone || '—')], ['状态', status(d.status)], ['渠道关系', E(get('agents', d.currentAgentId)?.agentName || d.channelRelation || '未建立')], ['备注', E(d.remark || '—')]]) + history, [['关闭', 'close'], ['查看学校账号', 'schoolAccount:' + id], ...(d.currentAgentId ? [['查看代理商', 'agentDetail:' + d.currentAgentId]] : [])]);
}
function schoolTransfer(id) {
  C.reloadSnapshot?.();
  const school = get('schools', id), account = C.accountFor(id);
  if (!school?.currentAgentId) return error('学校当前没有合作代理商');
  if (account && state.active !== 'schoolManagement') return error('已开户学校请在学校账号管理变更代理商');
  if (!account && state.active !== 'customerManagement') return error('未开户学校请在客户管理变更代理商');
  const customer = M.customer.find(x => !x.deleted && x.type === '学校客户' && x.schoolId === id);
  dialog = { kind: 'schoolTransfer', draft: { schoolId: id, oldAgentId: school.currentAgentId,
    newAgentId: '', contact: customer?.contact || '', phone: customer?.phone || '', contractId: '', contractMode: 'existing', filingDraft: null, accountId: account?.id || '', accountContractId: account?.contractId || '' } };
  renderSchoolTransfer();
}
function renderSchoolTransfer() {
  const d = dialog.draft, school = get('schools', d.schoolId), account = C.accountFor(d.schoolId);
  const agents = DB.agents.filter(x => !x.deleted && x.id !== d.oldAgentId && C.agentState(x).canLogin && transferAccessFor(x.id).canApplyRelationship)
    .map(x => [x.id, x.agentName]);
  const contracts = d.newAgentId ? Transfer.eligibleTransferContracts(d.schoolId, d.newAgentId) : [];
  if (d.contractMode === 'new' && d.filingDraft) d.contractId = '__new__';
  else if (!contracts.some(x => x.id === d.contractId)) d.contractId = contracts.some(x => x.id === d.accountContractId) ? d.accountContractId : '';
  const contractChoices = [...contracts.map(x => [x.id, `${x.name}（${x.recordType === 'SCHOOL_FILING' ? '代理商签约' : '公司签约'}）`]), ...(d.filingDraft ? [['__new__', `${d.filingDraft.name || '未命名合同'}（本次补全）`]] : [])];
  const contractField = account ? field('接手后使用的学校合同', select('contractId', contractChoices, d.contractId, '请选择本校有效合同') + b(d.filingDraft ? '编辑接手合同' : '补全接手合同', 'schoolTransferFiling'), true)
    + (d.contractMode === 'new' && d.filingDraft ? '' : note('可选择已有的本校有效合同，或补全由接手代理与学校签约的合同。')) : '';
  open('变更合作代理商', kv([['学校', E(school.name)], ['原代理商', E(get('agents', d.oldAgentId)?.agentName || '—')], ['学校账号', E(account?.username || '未开户')]])
    + field('接手代理商', select('newAgentId', agents, d.newAgentId, '请选择接手代理商'), true) + f('客户负责人', 'contact', d.contact, 30) + f('联系方式', 'phone', d.phone, 30) + contractField
    + note('确认后由接手代理商管理该校，原合作合同作废；历史订单保留。'), [['取消', 'close'], ['下一步', 'schoolTransferNext', true]]);
}
function schoolTransferFiling() {
  const transfer = dialog, d = pull();
  if (!d?.newAgentId) return error('请先选择接手代理商');
  if (!C.accountFor(d.schoolId)) return error('该校尚未开户，无需在转移时补全合同');
  if (!transferAccessFor(d.newAgentId).canManageContracts) return error('接手代理商当前未获学校合同维护权限');
  dialog = { kind: 'schoolTransferFiling', transfer, draft: clone(d.filingDraft || {
    code: '', name: '', type: 'PAID', startDate: day(), endDate: '', amount: '0.00', remark: '', notice: '', people: [{ name: '', phone: '' }] }) };
  renderSchoolTransferFiling();
}
function renderSchoolTransferFiling() {
  const d = dialog.draft, t = dialog.transfer.draft, school = get('schools', t.schoolId);
  const customer = M.customer.find(x => !x.deleted && x.schoolId === school.id && x.type === '学校客户');
  const agent = get('agents', t.newAgentId);
  d.people ||= [{ name: '', phone: '' }];
  open('补全接手合同', '<div class="ch-company-contract-form">'
    + field('所属客户', select('customerId', [[customer?.id || '', customer?.name || '—']], customer?.id, null, 'disabled'), true)
    + field('签约主体', select('newAgentId', [[agent.id, '代理商：' + agent.agentName]], agent.id, null, 'disabled'), true)
    + f('合同名称', 'name', d.name, 100)
    + field('合同类型', select('type', Object.entries(R.Contract.CONTRACT_TYPE_LABELS), d.type, '请选择合同类型'), true)
    + field('权限范围', '<label class="chk"><input type="checkbox" checked disabled>智能考勤、控辍保学与德育管理平台</label>', true)
    + field('生效区域', '<span class="ch-master-readonly">' + E(schoolRegion(school)) + '</span>', true)
    + field('有效期', input('startDate', d.startDate, 'type="date"') + ' 至 ' + input('endDate', d.endDate, 'type="date"'), true)
    + f('合同金额(万元)', 'amount', d.amount, 12, true, 'type="number" min="0" max="99999999.99" step="0.01" inputmode="decimal"')
    + field('备注', `<textarea class="ipt" data-cf="remark" maxlength="200">${E(d.remark || '')}</textarea>`)
    + field('合同到期提醒时间', select('notice', OPTS['合同到期提醒时间'], d.notice), true)
    + d.people.map((person, i) => '<div class="recipient">' + f('销售跟进人', 'personName' + i, person.name, 15)
      + f('合同到期提醒手机号', 'personPhone' + i, person.phone, 11)
      + (i ? b('移除', 'schoolTransferPersonRemove:' + i) : '') + '</div>').join('')
    + b('+增加预警接收人', 'schoolTransferPersonAdd') + '</div>',
    [['返回', 'schoolTransferFilingBack'], ['使用此合同', 'schoolTransferFilingUse', true]]);

}
function schoolTransferFilingBack() {
  const form = dialog, d = pull();
  form.transfer.draft.filingDraft = clone(d);
  dialog = form.transfer; renderSchoolTransfer();
}
function schoolTransferFilingUse() {
  const form = dialog, d = pull(), problem = Transfer.transferFilingProblem(d);
  if (problem) return error(problem);
  form.transfer.draft.filingDraft = { name: d.name.trim(), type: d.type,
    startDate: d.startDate, endDate: d.endDate, amount: d.amount, remark: (d.remark || '').trim(), notice: d.notice, people: clone(d.people) };
  Object.assign(form.transfer.draft, { contractMode: 'new', contractId: '__new__' });
  dialog = form.transfer; renderSchoolTransfer();
}
function schoolTransferNext() {
  const d = pull(), problem = Transfer.transferProblem(d);
  if (problem) return error(problem);
  const school = get('schools', d.schoolId), oldAgent = get('agents', d.oldAgentId), next = get('agents', d.newAgentId);
  const account = C.accountFor(school.id), previous = M.contract.find(x => x.id === account?.contractId), selected = M.contract.find(x => x.id === d.contractId);
  const nextContract = d.contractMode === 'new' ? d.filingDraft : selected;
  const transferDialog = dialog;
  confirm('确认变更合作代理商', kv([['学校', E(school.name)], ['原代理商', E(oldAgent.agentName)], ['接手代理商', E(next.agentName)],
    ['学校账号', E(account?.username || '未开户')], ...(account ? [['原学校合同', E(previous?.name || '—')], ['接手后合同', E(nextContract?.name || '—')],
      ...(d.contractMode === 'new' ? [['合同类型', E(R.Contract.CONTRACT_TYPE_LABELS[nextContract.type])],
        ['有效期', E(nextContract.startDate + ' 至 ' + nextContract.endDate)], ['金额（万元）', E(nextContract.amount)]] : [])] : [])])
    + kv([['客户负责人', E(d.contact)], ['联系方式', E(d.phone)], ...(account ? [['变更提醒', '如果更换代理商将会停止校徽活动办理与德育点评卡办理']] : [])]),
    async () => {
      const result = await Transfer.transferSchool(d);
      if (!result.ok) return error(result.message);
      C.reloadSnapshot?.(); done('合作代理商已变更', true);
    }, () => { dialog = transferDialog; renderSchoolTransfer(); }, { confirmLabel: '确认变更' });
}
function schoolInfo(s, showState = true) {
  if (!s) return note('学校资料不存在，请联系运管核对。');
  return kv([['学校标准名称', E(s.name || '—')],
    ['统一社会信用代码', E(s.creditCode || '—')], ['办学性质', E(s.nature || '—')], ['开设学段', E((s.enabledStages || []).join('、') || '—')],
    ['学制', E(R.Academics.needsSystem(s.enabledStages) ? s.schoolSystem || '—' : '不适用')], ['行政区域', E(schoolRegion(s))],
    ['详细地址', E(s.detailAddress || '—')], ['学校办公电话', E(s.officePhone || '—')], ['备注', E(s.remark || '—')],
    ...(showState ? [['学校状态', status(s.status)]] : [])]);
}
function applicationInfo(app, kind = 'entry') {
  const labels = { PENDING: '待审核', APPROVED: '已通过', REJECTED: '已驳回', WITHDRAWN: '已撤回', INVALIDATED: '已失效' };
  return kv([['申请类型', kind === 'entry' ? '新学校入库' : '已有学校合作'],
    ['客户负责人', E(app.contact || '—')], ['联系方式', E(app.phone || '—')],
    ['申请代理商', E(get('agents', app.agentId)?.agentName || app.agent || '—')], ['申请说明', E(app.note || app.remark || '—')],
    ['提交时间', E(app.submittedAt || '—')], ['审核状态', status(labels[app.status] || app.status)], ['处理时间', E(app.reviewedAt || '—')],
    ['处理人', E(app.reviewedBy || '—')], ['审核／处理意见', E(app.reviewReason || '—')]]);
}
function schoolReview(id) {
  if (C.reloadSnapshot?.() === false && C.persistenceFailure?.()) return error('读取最新申请失败，请重试');
  const application = get('schoolApplications', id);
  if (!application) return error('申请不存在，请刷新列表');
  dialog = { kind: 'schoolReview', application, draft: { mode: 'CREATE_LINK', reason: '' } };
  renderSchoolReview();
}
function renderSchoolReview() {
  const { application, draft: d } = dialog;
  open(application.status === '待审核' ? '学校入库申请审核' : '学校入库申请详情', section('提交的学校资料', schoolInfo(application, false))
    + section('申请与处理记录', applicationInfo(application))
    + field('证明材料', (application.materials || []).map((x, i) => a(x.name || x, 'schoolMaterial:' + i)).join(' ') || '未提供')
    + (application.status === '待审核' ? field('处理方式', select('mode', [['CREATE_LINK', '新建学校并建立代理关系'], ['CREATE', '仅新建学校'], ['REJECT', '驳回']], d.mode, null), true)
      + field('审核意见', `<textarea class="ipt" data-cf="reason" maxlength="200">${E(d.reason)}</textarea>`, d.mode === 'REJECT')
      : application.status === '已通过' ? note('审核结果按当时处理方式保留。查看入库学校可核对当前学校资料及渠道关系；合同和学校账号分别办理。') : ''),
    application.status === '待审核' ? [['取消', 'close'], ['确认处理', 'save', true]] : [['关闭', 'close'], ...(application.schoolId && get('schools', application.schoolId) ? [['查看入库学校', 'schoolDetail:' + application.schoolId]] : [])]);
}
function saveSchoolReview() {
  const d = pull(), id = dialog.application.id;
  return saveAgentAction(() => Continuity.reviewEntry(id, d.mode, d.reason || ''), () => done('申请已处理', true));
}

function formatAuthorizedProductsCell(ids) {
  const grouped = { '智能校徽类': [], '德育点评卡类': [] };
  const sortedIds = [...(ids || [])].sort((a, b) => {
    const pa = get('products', a), pb = get('products', b);
    const rank = p => productCatOf(p) === '二维码点评卡' ? 1 : productCatOf(p) === 'RFID点评卡' ? 2 : 9;
    return rank(pa) - rank(pb);
  });
  sortedIds.forEach(id => {
    const p = get('products', id);
    const pt = productTypeOf(p);
    (grouped[pt] ||= []).push(E(productName(id)) + (p?.status === '停用' ? '（已停用）' : ''));
  });
  return Object.entries(grouped).filter(([, list]) => list.length)
    .map(([pt, list]) => `<div class="ch-auth-cell-group"><b>${E(pt)}：</b>${list.join('、')}</div>`)
    .join('') || '—';
}
function levelPage() {
  const v = q().values, rows = DB.levels.filter(x => contains([x.name], v.keyword) && (!v.status || x.status === v.status)).sort((a, b) => a.sortOrder - b.sortOrder || String(a.createdAt).localeCompare(String(b.createdAt)));
  return head('代理等级策略') + filters([['等级名称', input('keyword', v.keyword)], ['状态', select('status', [['ENABLED', '启用'], ['DISABLED', '停用']], v.status, '全部')]])
    + toolbarLeft(b('新增等级', 'levelNew', true))
    + listing(['等级名称', '默认产品授权', '校徽代理系数', '点评卡代理系数', '关联代理商数', '状态', '更新时间', '操作'], rows.map(x => [
      E(x.name) + `<small>${E(x.description)}</small>`,
      formatAuthorizedProductsCell(x.authorizedProductIds),
      Number(x.supplyPriceCoefficient).toFixed(2),
      R.Level.deriveMoralCardCoefficient(x).toFixed(2),
      C.linkedCount(x.id),
      status(x.status),
      x.updatedAt,
      a('编辑', 'levelEdit:' + x.id) + a(x.status === 'ENABLED' ? '停用' : '启用', 'levelToggle:' + x.id),
    ]));
}
function levelDialog(id = '') {
  const old = get('levels', id), d = clone(old || R.Level.EMPTY_AGENT_LEVEL_DRAFT);
  if (old) {
    d.supplyPriceCoefficient = Number(old.supplyPriceCoefficient).toFixed(2);
    d.moralCardCoefficient = R.Level.deriveMoralCardCoefficient(old).toFixed(2);
  } else {
    d.supplyPriceCoefficient = String(d.supplyPriceCoefficient ?? '1.00');
    d.moralCardCoefficient = String(d.moralCardCoefficient ?? '1.00');
  }
  dialog = { kind: 'level', old, draft: d };
  const products = DB.products.filter(x => !x.deleted && (isProductSelectable(x) || d.authorizedProductIds.includes(x.id)));
  const productGroups = renderProductAuthTree({ products, selectedIds: d.authorizedProductIds, leafAttr: 'level' });
  open(old ? '编辑代理等级' : '新增代理等级', section('基本信息', f('等级名称', 'name', d.name, 20) + f('等级说明', 'description', d.description, 50, false) + field('状态', select('status', [['ENABLED', '启用'], ['DISABLED', '停用']], d.status, null), true))
    + section('默认策略', field('默认产品授权', productGroups, true)
      + f('校徽代理系数', 'supplyPriceCoefficient', d.supplyPriceCoefficient, 6, true, 'inputmode="decimal" aria-describedby="level-supply-coefficient-help"')
      + '<p id="level-supply-coefficient-help" class="tip ch-note">适用于智能校徽类：渠道拿货价 ＝ 代理拿货基准价 × 校徽代理系数（范围 0.10～9.99，最多两位小数；须满足渠道拿货价 ≤ 该等级下所有代理商对应校徽套餐的最低销售单价）。</p>'
      + f('点评卡代理系数', 'moralCardCoefficient', d.moralCardCoefficient, 6, true, 'inputmode="decimal" aria-describedby="level-moral-coeff-help"')
      + '<p id="level-moral-coeff-help" class="tip ch-note">适用于德育点评卡类：渠道拿货价 ＝ 代理拿货基准价 × 点评卡代理系数（范围 0.10～9.99，最多两位小数；须满足渠道拿货价 ≤ 该等级下所有代理商对应点评卡套餐的最低销售单价）。</p>'
      + field('备注', `<textarea class="ipt" data-cf="remark" maxlength="200">${E(d.remark)}</textarea>`))
    + note('保存后所有关联代理价格统一使用最新等级策略；默认产品授权同步，单独维护的产品授权保留，实际负责区域保持。') + (old ? kv([['关联代理商数', C.linkedCount(old.id)]]) : ''));
  syncProductAuthTreeDom(layer);
}
function clearLevelPricingError() {
  const box = layer?.querySelector('.ch-level-price-conflicts');
  if (box) { box.classList.remove('ch-level-price-conflicts'); box.textContent = ''; }
}
function showLevelPricingConflicts(conflicts) {
  const box = layer?.querySelector('.form-error');
  if (!box) return;
  box.classList.add('ch-level-price-conflicts');
  const rows = conflicts.map(x => [
    `${E(x.ownerName)}<small>${x.ownerType === 'LEVEL' ? '代理等级' : '代理商'}</small>`,
    E(x.productName || '—'), `<span class="ch-level-conflict-price">${money(x.channelPrice)}</span>`,
    money(x.maxPrice), E(x.reason),
  ]);
  box.innerHTML = `<div class="ch-level-conflict-heading">价格策略冲突（共 ${conflicts.length} 项）</div>`
    + '<p class="ch-level-conflict-help">折后渠道拿货价不得高于该等级下代理商对应产品的最低套餐销售单价，请调整系数后重新保存。</p>'
    + table(['对象', '产品型号', '新渠道价', '最低销售单价', '问题'], rows);
  box.scrollIntoView({ block: 'nearest' });
}
async function submitLevelSave(draft, token) {
  if (agentSaving) return;
  agentSaving = true;
  clearLevelPricingError();
  try {
    const result = await Continuity.saveLevel(draft, token);
    if (!result?.ok) {
      if (result?.pricingConflicts?.length) return showLevelPricingConflicts(result.pricingConflicts);
      return result?.errors ? fail(result.errors) : error(result?.message || '保存未完成，请重试');
    }
    C.reloadSnapshot?.(); done(undefined, true);
  } finally { agentSaving = false; }
}
function saveLevel() {
  clearLevelPricingError();
  const d = pull(), old = dialog.old;
  if (fail(R.Level.validateAgentLevel(d, DB.levels, DB.products, old))) return;
  if (!d.authorizedProductIds.some(id => isProductSelectable(get('products', id)))) return error('至少选择一个当前启用且资料完整的型号');
  const token = old ? Continuity.levelToken(old.id) : '';
  const commit = () => submitLevelSave(d, token);
  if (!old) return commit();
  const impact = C.levelImpact(old, d);
  if (!impact.fields.length) return done('没有变更');
  const independentAgents = impact.linked.filter(agent => agent.policyOverrides?.products);
  const syncSummary = section('本次同步影响', kv([
    ['变更项', E(impact.fields.join('、'))],
    ['影响代理商', impact.linked.length],
    ['代理商名称', E(impact.linked.map(x => x.agentName).join('、') || '无')],
    ['校徽代理系数', `${Number(old.supplyPriceCoefficient).toFixed(2)} → ${Number(d.supplyPriceCoefficient).toFixed(2)}`],
    ['点评卡代理系数', `${R.Level.deriveMoralCardCoefficient(old).toFixed(2)} → ${Number(d.moralCardCoefficient).toFixed(2)}`],
    ['移除产品', E(impact.removed.map(productName).join('、') || '无')],
    ['涉及产品', E(d.authorizedProductIds.map(productName).join('、'))],
  ]));
  const independentSummary = section('单独维护产品授权的代理商', kv([['代理商数量', independentAgents.length], ['代理商名称', E(independentAgents.map(agent => agent.agentName).join('、') || '无')]])
    + note('指已单独调整产品授权、不直接使用等级默认授权的代理商。本次保留其单独设置的产品授权，价格仍统一采用新等级系数。'));
  confirm('确认同步等级策略', syncSummary + independentSummary
    + note('使用等级默认授权的代理商，其产品授权跟随本次等级调整。若代理实际失去某型号授权，其学校原套餐保留并标记“未授权”，家长端不展示该型号；已有售价及订单快照保留。')
    + purchaseBlockingNote(), commit, () => levelDialog(old.id));
}

function agentSchoolOpening(agentId) {
  const schools = DB.schools.filter(school => school.currentAgentId === agentId)
    .map(school => ({ school, account: C.accountFor(school.id) }));
  const opened = schools.filter(row => row.account).length;
  return { schools, total: schools.length, opened, unopened: schools.length - opened };
}
function agentSchoolOpeningDetails(agentId) {
  const progress = agentSchoolOpening(agentId);
  return section('学校开户情况', kv([['合作学校', progress.total], ['已开户', progress.opened], ['未开户', progress.unopened]]))
    + '<div class="ch-agent-school-opening">' + table(['学校名称', '统一社会信用代码', '开户状态', '学校用户名', '账号状态', '操作'], progress.schools.map(({ school, account }) => {
      const reason = account ? account.disabled === true ? '学校账号已停用' : C.accountBlock(account) : '';
      return [E(school.name), E(school.creditCode || '—'), account ? tag('已开户', 'g') : status('未开户'), E(account?.username || '—'),
        account ? status(reason ? '不可用' : 'NORMAL') + (reason ? `<small>${E(reason)}</small>` : '') : '—',
        account ? a('查看学校账号', 'agentSchoolAccount:' + school.id) : '—'];
    })) + '</div>';
}
function matchesIntendedRegion(application, parts) {
  if (!parts.some(Boolean)) return true;
  return (application.intendedRegions || []).some(region => {
    const registered = splitRegion(region);
    return parts.every((part, index) => !part || registered[index] === part);
  });
}
function agentPage() {
  const v = q().values;
  const rows = DB.agents.filter(x => !x.deleted).filter(x => contains([x.agentName, customerName(x.customerId), x.contactName, x.phone], v.keyword)
    && (!v.levelId || x.levelId === v.levelId) && contains([x.actualRegions.join('、')], v.region)
    && (!v.type || C.contractById(x.contractId)?.type === v.type));
  return head('代理商账号')
    + filters([['代理商/客户/联系人/手机号', input('keyword', v.keyword)], ['代理等级', select('levelId', DB.levels.map(x => [x.id, x.name]), v.levelId, '全部')],
      ['实际负责区域', input('region', v.region)], ['合同类型', select('type', types, v.type, '全部')]])
    + toolbarLeft(b('新增代理商', 'agentNew', true))
    + listing(['代理商名称/联系人', '代理商用户名', '所属客户', '代理等级', '实际负责区域', '学校开户', '合同类型/期限', '操作'], rows.map(x => {
      const con = C.contractById(x.contractId), progress = agentSchoolOpening(x.id);
      return [a(x.agentName, 'agentDetail:' + x.id) + `<small>${E(x.contactName)}　${E(x.phone)}</small>`, E(x.username || '—'), E(customerName(x.customerId)), E(levelName(x.levelId)),
        E(x.actualRegions.join('、')), a(`已开户 ${progress.opened}／合作学校 ${progress.total}`, 'agentDetail:' + x.id),
        E(R.Contract.CONTRACT_TYPE_LABELS[con?.type] || '—') + `<small>${E(con?.startDate || '—')} 至 ${E(con?.endDate || '—')}</small>`,
        `<div class="ch-agent-row-actions">${a('修改信息', 'agentBasic:' + x.id)}${a('等级与区域', 'agentRegion:' + x.id)}${a('产品授权', 'agentStrategy:' + x.id)}<button type="button" class="lk ch-agent-more-trigger" data-agent-more="${E(x.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="更多代理商操作：${E(x.agentName)}">更多 ▾</button></div>`];
    }));
}
const availableCustomers = () => C.customers().filter(x => x.type === 'AGENT' && !DB.agents.some(agent => !agent.deleted && agent.customerId === x.id));
const agentPageFormKinds = new Set(['opening', 'agentBasic', 'agentRegion', 'agentStrategy']);
function openAgentFormPage() { closeLayer(); openPage('agentForm'); }
function opening(id = '') {
  C.reloadSnapshot?.();
  const application = get('applications', id);
  if (id && application?.status !== 'PENDING') return toast('申请已处理或客户已开户，请刷新列表');
  const d = application ? { ...clone(application), levelId: get('levels', application.suggestedLevelId)?.status === 'ENABLED' ? application.suggestedLevelId : '', actualRegions: [...application.intendedRegions], contractId: '' } : { agentName: '', customerId: '', contactName: '', phone: '', username: '', password: '', confirmPassword: '', levelId: '', actualRegions: [], contractId: '' };
  dialog = { kind: 'opening', application, draft: d }; openAgentFormPage();
}
function openingContractOptions(customerId) {
  return customerId ? C.contracts().filter(contract => contract.customerId === customerId) : [];
}
const openingContractLabel = contract => contract.name;
function openingContractContent() {
  const d = dialog.draft, cons = openingContractOptions(d.customerId);
  if (d.contractId && !cons.some(x => x.id === d.contractId)) d.contractId = '';
  return cons;
}
function refreshOpeningContracts(el) {
  if (dialog?.kind !== 'opening') return false;
  pull();
  if (C.reloadSnapshot?.() === false && C.persistenceFailure?.()) return false;
  if (dialog.application) {
    const latest = get('applications', dialog.application.id);
    if (latest?.status !== 'PENDING') { done('申请已处理或不存在，列表已更新', true); return false; }
    dialog.application = latest;
  }
  const cons = openingContractContent();
  // 保留正在被点击的 select，让本次默认交互直接展开最新选项。
  el.replaceChildren(new Option('请选择关联合同', ''), ...cons.map(x => new Option(openingContractLabel(x), x.id)));
  el.value = dialog.draft.contractId;
  return true;
}
function refreshOpeningContractPicker(ev) {
  const el = ev.target;
  if (dialog?.kind !== 'opening' || el?.dataset?.cf !== 'contractId' || !agentFormRoot()?.contains(el)) return;
  if (ev.type === 'pointerdown' && ev.button !== 0) return;
  if (ev.type === 'keydown' && (ev.repeat || !['ArrowDown', 'ArrowUp', 'Enter', ' ', 'F4'].includes(ev.key))) return;
  if (!refreshOpeningContracts(el)) ev.preventDefault();
}
window.addEventListener('pointerdown', refreshOpeningContractPicker, true);
window.addEventListener('keydown', refreshOpeningContractPicker, true);
function openingFormContent() {
  const { draft: d, application } = dialog;
  const editing = dialog.kind === 'agentBasic', locked = editing ? 'disabled' : '';
  const cons = editing ? [C.contractById(d.contractId)].filter(Boolean) : openingContractContent();
  const customers = editing ? [[d.customerId, customerName(d.customerId)]] : availableCustomers().map(x => [x.id, x.name]);
  const levels = DB.levels.filter(x => editing ? x.id === d.levelId : x.status === 'ENABLED');
  let regionFields = regionEditor(d);
  if (editing) {
    const box = document.createElement('div'); box.innerHTML = regionFields;
    box.querySelectorAll('input,select,button,textarea').forEach(el => { el.disabled = true; el.removeAttribute('data-ch'); });
    regionFields = box.innerHTML;
  }
  return section('代理身份与客户', field('所属客户', select('customerId', customers, d.customerId, '请选择代理商客户', application || editing ? 'disabled' : ''), true)
    + (d.customerId ? field('代理商名称', input('agentName', d.agentName, 'maxlength="50"') + note('请使用营业执照名称进行填写，以防影响提现功能。'), true) : ''))
    + section('合同与等级', field('关联合同', '<div class="ch-opening-contract-picker">' + select('contractId', cons.map(x => [x.id, openingContractLabel(x)]), d.contractId, '请选择关联合同', locked) + '</div>', true)
      + (application ? note('申请建议等级：' + suggestedLevelName(application.suggestedLevelId) + (application.suggestedLevelId && get('levels', application.suggestedLevelId)?.status !== 'ENABLED' ? '（已停用，请选择启用的最终等级）' : '；最终以本次审核选择为准。')) : '')
      + field('代理等级', select('levelId', levels.map(x => [x.id, x.name]), d.levelId, '请选择', locked), true)
      + regionFields)
    + section('联系人和登录账号', f('联系人', 'contactName', d.contactName, 20) + f('手机号', 'phone', d.phone, 11) + f('用户名', 'username', d.username, 32, true, application || editing ? 'disabled' : '')
      + (!application ? f('密码', 'password', editing ? '' : d.password, 64, true, editing ? 'type="password" disabled placeholder="已设置"' : 'type="password" autocomplete="new-password"') + f('确认密码', 'confirmPassword', editing ? '' : d.confirmPassword, 64, true, editing ? 'type="password" disabled placeholder="已设置"' : 'type="password" autocomplete="new-password"') : note('沿用申请人已设置的用户名和密码。')))
    + note(editing ? '客户、合同及用户名不可修改；等级与区域、密码请通过对应操作调整。' : '开户完整继承等级策略；客户、合同及用户名开户后锁定。');
}
function renderOpening() {
  if (state.active === 'agentForm') return render();
  const application = dialog.application;
  open(application ? '审核并开通代理商' : '新增代理商并开户', openingFormContent(), [['取消', 'close'], ...(application ? [['驳回', 'rejectAgent']] : []), [application ? '审核通过并开户' : '保存并开户', 'save', true]]);
}
let agentSaving = false;
async function saveAgentAction(action, complete = () => finishAgentForm(undefined, true)) {
  if (agentSaving) return;
  agentSaving = true;
  try {
    const result = await action();
    if (!result?.ok) {
      if (dialog?.kind === 'opening' && result?.errors?.levelId) { dialog.draft.levelId = ''; renderOpening(); }
      if (result?.errors) fail(result.errors); else error(result?.message || '保存未完成，请重试');
      return;
    }
    C.reloadSnapshot?.();
    complete(result);
  } finally { agentSaving = false; }
}
function saveOpening() {
  const d = pull(), applicationId = dialog.application?.id || '';
  return saveAgentAction(() => Opening.openAgent(d, applicationId), () => { tabAgent = 'APPROVED'; finishAgentForm('代理商已开户', true); });
}
function rejectAgent() {
  const application = dialog.application; dialog = { kind: 'reject', application, draft: { reason: '' } };
  open('驳回代理申请', field('驳回原因', `<textarea class="ipt" data-cf="reason" maxlength="200"></textarea>`, true));
}
function inviteNew() {
  dialog = { kind: 'invite', draft: { customerId: '', contactName: '', phone: '', suggestedLevelId: '', expiresAt: R.Contract.beijingDate(new Date(Date.now() + 7 * 86400000)) } }; const d = dialog.draft;
  open('邀请代理商入驻', field('所属客户', select('customerId', availableCustomers().filter(x => !C.activeInvitations().some(inv => inv.customerId === x.id && ['PENDING', 'SUBMITTED'].includes(inv.status))).map(x => [x.id, x.name])), true) + f('邀请联系人', 'contactName', '', 20) + f('手机号', 'phone', '', 11) + field('建议代理等级', select('suggestedLevelId', DB.levels.filter(x => x.status === 'ENABLED').map(x => [x.id, x.name]), '', '请选择（选填）') + note('可不选，审核开户时确定。')) + f('链接有效期', 'expiresAt', d.expiresAt, 10, true, `type="date" min="${day()}"`) + note('邀请无需合同；申请提交后由运管审核并关联合同开户。'), [['取消', 'close'], ['生成邀请', 'save', true]]);
}
function fillInvitationContact() {
  const d = dialog.draft, customer = C.customers().find(x => x.id === d.customerId);
  d.contactName = String(customer?.contactName ?? '');
  d.phone = String(customer?.phone ?? '');
  for (const key of ['contactName', 'phone']) {
    const el = layer.querySelector(`[data-cf="${key}"]`);
    if (el) el.value = d[key];
  }
}
const inviteLink = inv => `${location.href.split('#')[0]}#agentInvite=${encodeURIComponent(inv.id)}`;
function invitationRows() {
  dialog = { kind: 'invitations' };
  open('历史邀请记录', table(['客户', '联系人', '建议等级', '有效期', '状态', '操作'], C.activeInvitations().map(x => [E(customerName(x.customerId)), E(x.contactName) + '<br>' + E(x.phone), E(suggestedLevelName(x.suggestedLevelId)), x.expiresAt, R.Agent.invitationStatusLabel(x.status), a('查看', 'inviteView:' + x.id)])), [['关闭', 'close']]);
}
function inviteView(id) {
  const inv = get('invitations', id); dialog = { kind: 'inviteView', invitation: inv };
  open('历史邀请详情', kv([['客户', E(customerName(inv.customerId))], ['联系人', E(inv.contactName)], ['手机号', E(inv.phone)], ['建议等级', E(suggestedLevelName(inv.suggestedLevelId))], ['有效期', E(inv.expiresAt)], ['状态', R.Agent.invitationStatusLabel(inv.status)]]) + note('邀请入驻已下线，历史记录仅供查看。'), [['关闭', 'close']]);
}
function inviteFill(id) {
  const inv = C.activeInvitations().find(x => x.id === id); if (!inv || inv.status !== 'PENDING') return toast('邀请已提交、过期或撤销，请联系运管');
  dialog = { kind: 'inviteApplication', invitation: inv, draft: { agentName: customerName(inv.customerId), contactName: inv.contactName, phone: inv.phone, username: '', password: '', confirmPassword: '', actualRegions: [], explanation: '' } }; renderInviteFill();
}
function renderInviteFill() {
  const d = dialog.draft, inv = dialog.invitation;
  open('代理商入驻申请（本地预览）', kv([['所属客户', E(customerName(inv.customerId))], ['建议代理等级', E(inv.suggestedLevelId ? suggestedLevelName(inv.suggestedLevelId) : '未指定，审核时确定')]]) + f('代理商名称', 'agentName', d.agentName, 50) + regionEditor(d) + f('用户名', 'username', d.username, 32) + f('密码', 'password', d.password, 64, true, 'type="password"') + f('确认密码', 'confirmPassword', d.confirmPassword, 64, true, 'type="password"') + f('联系人', 'contactName', d.contactName, 20) + f('手机号', 'phone', d.phone, 11) + field('申请说明', `<textarea class="ipt" data-cf="explanation" maxlength="200">${E(d.explanation)}</textarea>`), [['取消', 'close'], ['提交申请', 'save', true]]);
}
function saveInviteApplication() {
  const d = pull(), invitationId = dialog.invitation.id;
  return saveAgentAction(() => Opening.submitApplication(invitationId, d), result => {
    const app = get('applications', result.applicationId);
    tabAgent = 'PENDING'; done('已提交，进入运管待审核', true);
    if (location.hash.startsWith('#agentInvite=')) {
      dialog = { kind: 'publicResult' };
      open('申请已提交', `<p>你的代理商入驻申请已提交，请等待运管审核。</p>${kv([['代理商名称', E(app.agentName)], ['提交时间', app.submittedAt], ['申请状态', '待审核']])}`, [['刷新申请状态', 'publicStatus:' + invitationId]]);
    }
  });
}
function auditRows() { dialog = { kind: 'audits' }; open('审核记录', table(['代理商', '审核结果', '审核意见', '审核人', '时间'], DB.audits.map(x => [E(x.agentName), E(x.result || x.status || '—'), E(x.opinion || x.reason || '—'), E(x.operator || x.reviewedBy || '演示运营'), E(x.operatedAt || x.reviewedAt || '—')])), [['关闭', 'close']]); }

let selectedAgentId = '', agentLogPage = 1;
try { selectedAgentId = sessionStorage.getItem('zxh-agent-detail-id') || ''; } catch {}
function agentDetail(id) {
  C.reloadSnapshot?.();
  if (C.portalMode === 'AGENT' || window.ZxhFeatureAccess?.canPage?.('agentManagement') === false) return toast('无权查看代理商详情');
  const agent = get('agents', id);
  if (!agent || agent.deleted) return toast('代理商账号已删除或不存在，请刷新列表');
  selectedAgentId = id; agentLogPage = 1;
  try { sessionStorage.setItem('zxh-agent-detail-id', id); } catch {}
  dialog = null; closeLayer(); openPage('agentDetail'); window.scrollTo(0, 0);
}
function agentDetailPage() {
  if (C.portalMode === 'AGENT' || window.ZxhFeatureAccess?.canPage?.('agentManagement') === false) return '<div class="empty" role="alert">无权查看代理商详情</div>';
  const x = get('agents', selectedAgentId);
  if (!x || x.deleted) return '<div class="empty" role="alert">代理商账号已删除或不存在，请返回列表重新选择。</div>';
  return '<div class="ch-form frm ch-agent-detail">' + agentDetailContent(x) + '</div>';
}
function agentDetailContent(x) {
  const customer = C.customers().find(c => c.id === x.customerId), con = C.contractById(x.contractId);
  return section('基本信息', kv([['代理商名称', E(x.agentName)], ['联系人', E(x.contactName)], ['手机号', E(x.phone)]]))
    + section('客户关系', kv([['所属客户', E(customer?.name || '—')]])) + b('查看客户', 'customerView:' + x.customerId)
    + section('合同信息（只读）', kv([['合同编号', E(con?.code || '—')], ['合同名称', E(con?.name || '—')], ['合同类型', R.Contract.CONTRACT_TYPE_LABELS[con?.type] || '—'], ['有效期', E((con?.startDate || '—') + ' 至 ' + (con?.endDate || '—'))]])) + b('查看合同', 'contractView:' + x.contractId)
    + section('等级与区域', kv([['代理等级', E(levelName(x.levelId))], ['实际负责区域', E(x.actualRegions.join('、'))]]))
    + agentSchoolOpeningDetails(x.id)
    + section('产品授权与价格', kv([
      ['价格计算', '智能校徽按校徽代理系数计算，德育点评卡按点评卡代理系数计算'],
      ['校徽代理系数', get('levels', x.levelId) ? Number(get('levels', x.levelId).supplyPriceCoefficient).toFixed(2) : '等级待完善'],
      ['点评卡代理系数', get('levels', x.levelId) ? R.Level.deriveMoralCardCoefficient(get('levels', x.levelId)).toFixed(2) : '等级待完善'],
    ]))
    + '<div class="ch-price-ref-table">' + table(['产品类型', '产品类别', '产品型号', '代理系数', '渠道价', '最高销售价'], [...(x.authorizedProducts || [])].sort((a, b) => {
      const pa = get('products', a.productId), pb = get('products', b.productId);
      const rank = p => productCatOf(p) === '二维码点评卡' ? 1 : productCatOf(p) === 'RFID点评卡' ? 2 : 0;
      if (productTypeOf(pa) === '德育点评卡类' && productTypeOf(pb) === '德育点评卡类') return rank(pa) - rank(pb);
      return 0;
    }).map(auth => {
      const p = get('products', auth.productId), range = p ? C.priceRange(p, x) : null, lvl = get('levels', x.levelId);
      const isMoral = productTypeOf(p) === '德育点评卡类';
      const rateCell = lvl ? (isMoral ? R.Level.deriveMoralCardCoefficient(lvl).toFixed(2) : Number(lvl.supplyPriceCoefficient).toFixed(2)) : '等级待完善';
      return [tag(productTypeOf(p), isMoral ? 'p' : 'b'), E(productCatOf(p) || '—'), E(productName(auth.productId)) + (p?.status === '停用' ? '（已停用）' : ''), rateCell, range ? money(range.min) : '—', range ? money(range.max) : '—'];
    })) + '</div>'
    + section('操作记录', agentLogs(x));
}
function agentLogs(agent) {
  const logs = [...(agent.logs || [])].sort((a, b) => String(b.operatedAt || '').localeCompare(String(a.operatedAt || '')));
  const pages = Math.max(1, Math.ceil(logs.length / 10));
  agentLogPage = Math.max(1, Math.min(agentLogPage, pages));
  return '<div data-agent-logs>' + table(['动作', '内容', '操作人', '时间'], logs.slice((agentLogPage - 1) * 10, agentLogPage * 10)
    .map(l => [E(l.action), `<div class="ch-agent-log-detail">${E(l.detail)}</div>`, E(l.operator), E(l.operatedAt)]), '暂无操作记录')
    + `<div class="ch-pager">共 ${logs.length} 条，每页10条 <button type="button" class="btn" data-ch="agentLogPrev" ${agentLogPage === 1 ? 'disabled' : ''}>上一页</button><span>${agentLogPage} / ${pages}</span><button type="button" class="btn" data-ch="agentLogNext" ${agentLogPage === pages ? 'disabled' : ''}>下一页</button></div></div>`;
}
function turnAgentLogs(step) {
  const agent = get('agents', selectedAgentId), root = document.querySelector('[data-agent-logs]');
  if (!root || !agent || agent.deleted || state.active !== 'agentDetail' || C.portalMode === 'AGENT' || window.ZxhFeatureAccess?.canPage?.('agentManagement') === false) return;
  agentLogPage += step; root.outerHTML = agentLogs(agent);
}
function deleteAgent(id) {
  C.reloadSnapshot?.();
  const agent = get('agents', id), impact = Opening.deletionImpact(id);
  if (!agent || agent.deleted) return toast(impact.message);
  const summary = kv([['代理商名称', E(agent.agentName)], ['用户名', E(agent.username)], ['所属客户', E(customerName(agent.customerId))]]);
  if (!impact.ok) {
    dialog = { kind: 'agentDeleteBlocked', agent };
    return open('暂不能删除代理商账号', summary + table(['关联内容', '数量', '示例'], impact.blockers.map(x => [E(x.label), x.count, E(x.examples.join('、') || '—')]))
      + note(impact.message), [['关闭', 'close']]);
  }
  const contractSummary = impact.contract ? kv([['关联合同', E(impact.contract.name || '—') + '（' + E(impact.contract.code || impact.contract.id) + '）'], ['合同处理', impact.contract.status === 'VOID' ? '已作废，保持原状态' : '删除账号时同步作废']]) : '';
  confirm('删除代理商账号', summary + contractSummary + '<p>确认删除该代理商账号？删除后不能登录，也不再出现在账号列表和代理商选择中。' + (impact.contract ? '当前关联合同将同步作废，' : '') + '客户档案、合同资料及操作记录保留；如需再次合作，请关联新的可用合同重新开户。</p>',
    () => saveAgentAction(() => Opening.removeAgent(id, impact.confirmationToken), result => done(result.message, true)));
  layer.querySelector('[data-ch="confirmCommit"]')?.classList.add('dgr');
  layer.querySelector('[data-ch="confirmCommit"]')?.classList.remove('pri');
}
function agentEdit(id, kind) {
  const agent = get('agents', id); if (!agent || agent.deleted) return toast('代理商账号已删除或不存在，请刷新列表'); dialog = { kind, agent, draft: clone(agent) };
  if (['agentBasic', 'agentRegion', 'agentStrategy'].includes(kind)) return openAgentFormPage();
  if (kind === 'agentPassword') { dialog.draft = { password: '', confirmPassword: '' }; return open('重置密码', kv([['用户名', E(agent.username)]]) + f('新密码', 'password', '', 64, true, 'type="password"') + f('确认密码', 'confirmPassword', '', 64, true, 'type="password"') + note('密码至少8位。操作记录仅保留重置动作，不记录明文密码。')); }
}
function agentBasicContent() {
  return openingFormContent();
}
function agentRegionContent() {
  const d = dialog.draft;
  return section('等级与区域', field('代理等级', select('levelId', DB.levels.filter(x => !x.deleted && (x.status === 'ENABLED' || x.id === dialog.agent.levelId)).map(x => [x.id, x.name + (x.status === 'DISABLED' ? '（已停用）' : '')]), d.levelId), true)
    + regionEditor(d)) + note('更换等级后，全部授权型号的渠道价自动按新等级系数计算，最高销售价统一读取产品。保存前展示变化，确认后生效；已有套餐及订单保留原价。');
}
function renderAgentRegion() {
  if (state.active === 'agentForm') return render();
  open('调整等级与实际负责区域', agentRegionContent());
}
function agentStrategyContent() {
  const { draft: d, agent } = dialog;
  const lvl = get('levels', agent.levelId);
  const products = DB.products
    .filter(x => !x.deleted && (isProductSelectable(x) || d.authorizedProducts.some(p => p.productId === x.id)))
    .sort((a, b) => {
      const rank = p => productCatOf(p) === '二维码点评卡' ? 1 : productCatOf(p) === 'RFID点评卡' ? 2 : 0;
      if (productTypeOf(a) === '德育点评卡类' && productTypeOf(b) === '德育点评卡类') return rank(a) - rank(b);
      return 0;
    });
  const selectedIds = (d.authorizedProducts || []).map(x => x.productId);
  queueMicrotask(() => syncProductAuthTreeDom(agentFormRoot()));
  return section('当前代理等级与系数', kv([
      ['所属代理等级', E(levelName(agent.levelId))],
      ['校徽代理系数', lvl ? Number(lvl.supplyPriceCoefficient).toFixed(2) : '等级待完善'],
      ['点评卡代理系数', lvl ? R.Level.deriveMoralCardCoefficient(lvl).toFixed(2) : '等级待完善'],
    ]))
    + section('产品授权',
      field('授权产品', renderProductAuthTree({ products, selectedIds, leafAttr: 'strategy' }) + note('渠道拿货价按当前代理等级系数自动折算（须满足 ¥0.01 ≤ 折后渠道拿货价 ≤ 型号最高销售价），越界型号将直接阻断保存；已有套餐售价和历史订单快照保留。'), true))
    + section('渠道定价参考', '<div class="ch-price-ref-table ch-price-ref-7">' + table(['产品类型', '产品类别', '产品型号', '代理系数', '代理拿货基准价', '渠道价', '最高销售价'], products.map(p => {
      const range = C.priceRange(p, agent);
      const isMoral = productTypeOf(p) === '德育点评卡类';
      const coeffStr = lvl ? (isMoral ? R.Level.deriveMoralCardCoefficient(lvl).toFixed(2) : Number(lvl.supplyPriceCoefficient).toFixed(2)) : '等级待完善';
      return [tag(productTypeOf(p), isMoral ? 'p' : 'b'), E(productCatOf(p)), E(p.modelName) + (p.status !== '启用' ? '（已停用）' : ''), coeffStr, money(p.supplyPrice), Number.isFinite(range.min) ? money(range.min) : '等级待完善', money(range.max)];
    })) + '</div>');
}
function renderStrategy() {
  if (state.active === 'agentForm') return render();
  open('调整代理商产品授权', agentStrategyContent());
}
function strategyPull() {
  const d = pull();
  d.authorizedProducts = [...agentFormRoot().querySelectorAll('[data-strategy-product]:checked')].map(el => ({ productId: el.dataset.strategyProduct }));
  return d;
}
function agentFormPage() {
  if (!dialog || !agentPageFormKinds.has(dialog.kind)) {
    queueMicrotask(() => { if (state.active === 'agentForm') openPage('agentManagement'); });
    return head('代理商维护') + '<div class="empty">表单已结束，正在返回代理商列表……</div>';
  }
  const contents = {
    opening: openingFormContent,
    agentBasic: agentBasicContent,
    agentRegion: agentRegionContent,
    agentStrategy: agentStrategyContent,
  };
  const saveLabel = dialog.kind === 'opening' ? (dialog.application ? '审核通过并开户' : '保存并开户') : '保存';
  const actions = b('取消', 'agentFormCancel')
    + (dialog.kind === 'opening' && dialog.application ? b('驳回', 'rejectAgent') : '')
    + b(saveLabel, 'agentFormSave', true);
  return `<div class="ch-agent-form-toolbar">${actions}</div>`
    + `<div class="ch-form frm ch-agent-page-form${dialog.kind === 'agentStrategy' ? ' ch-agent-strategy-form' : ''}">${contents[dialog.kind]()}<div class="form-error" role="alert"></div></div>`;
}
function saveAgentEdit() {
  const { agent, kind } = dialog, d = kind === 'agentStrategy' ? strategyPull() : pull();
  if (kind === 'agentBasic') {
    return saveAgentAction(() => Opening.updateBasic(agent.id, d));
  } else if (kind === 'agentPassword') {
    if (d.password.length < 8 || d.password !== d.confirmPassword) return error('密码至少8位，且两次输入一致');
    return confirm('确认重置密码', `<p>确认重置 ${E(agent.username)} 的密码？</p>`, () => saveAgentAction(() => Opening.resetPassword(agent.id), () => done('密码重置已演示，未连接真实登录', true)));
  } else if (kind === 'agentStrategy') {
    const level = get('levels', agent.levelId);
    if (fail(R.Agent.validateAgentStrategy(d, DB.products, level))) return;
    if (d.authorizedProducts.some(auth => !isProductSelectable(get('products', auth.productId)))) return error('所选产品包含已停用或待完善型号，请取消勾选后再提交');
    const token = JSON.stringify(agent);
    return confirm('确认调整产品授权', kv([['代理商', E(agent.agentName)], ['授权产品', E(d.authorizedProducts.map(p => productName(p.productId)).join('、'))]]) + note('产品价格统一按当前等级和型号定价计算。移除授权后，学校原套餐保留并标记“未授权”，家长端不显示该校徽；已有售价及历史订单保持。') + purchaseBlockingNote(),
      () => saveAgentAction(() => Continuity.saveAgentPolicy(agent.id, d, kind, token), () => finishAgentForm(undefined, true)), () => agentEdit(agent.id, 'agentStrategy'));
  } else if (kind === 'agentRegion') {
    const level = get('levels', d.levelId);
    if (!level) return error('请选择代理等级');
    const regionError = R.Agent.validateResponsibleRegions(d.actualRegions, (region, depth) => window.ZxhRegions.valid(region, depth));
    if (regionError) return error(regionError);
    if (level.status !== 'ENABLED' && level.id !== agent.levelId) return error('不能更换为停用等级');
    const token = JSON.stringify(agent), selectedLevelToken = JSON.stringify(level);
    let preview;
    try { preview = Continuity.agentLevelPreview(agent.id, d); } catch (ex) { return error(ex.message); }
    const changing = level.id !== agent.levelId;
    const impactTable = changing ? table(['产品型号', '授权变化', '渠道价', '最高销售价'], preview.impacts.map(x => [E(x.productName), E(x.authorization), `${x.oldChannelPrice == null ? '未授权' : money(x.oldChannelPrice)} → ${x.newChannelPrice == null ? '未授权' : money(x.newChannelPrice)}`, `${x.oldSaleLimit == null ? '未授权' : money(x.oldSaleLimit)} → ${x.newSaleLimit == null ? '未授权' : money(x.newSaleLimit)}`])) : '';
    return confirm('确认调整等级与区域', kv([['原等级', E(levelName(agent.levelId))], ['新等级', E(level.name)], ['新区域', E(d.actualRegions.join('、'))]]) + impactTable
      + note('更换等级后，全部授权型号自动采用新等级系数；单独维护的产品授权保留，默认授权跟随所选等级。若代理实际失去某型号授权，其学校原套餐保留并标记“未授权”，家长端不显示该校徽。最高销售价取产品定价，已有套餐售价及历史订单保持。') + (changing ? purchaseBlockingNote() : ''),
      () => saveAgentAction(() => Continuity.saveAgentPolicy(agent.id, d, kind, token, selectedLevelToken, changing ? preview.confirmationToken : ''), () => finishAgentForm(undefined, true)), () => { dialog = { kind, agent, draft: d }; renderAgentRegion(); });
  }
  done();
}

function filingPage() {
  const v = q().values, rows = DB.filings.filter(x => !x.deleted && contains([x.name, x.code, get('schools', x.schoolId)?.name, get('agents', x.agentId)?.agentName], v.keyword) && (!v.type || x.type === v.type) && (!v.status || R.Contract.getContractState(x, day()).code === v.status));
  return head('学校合同备案') + filters([['合同/学校/代理商', input('keyword', v.keyword)], ['合同类型', select('type', types, v.type, '全部')], ['合同状态', select('status', [['ACTIVE', '有效'], ['EXPIRED', '已到期'], ['UPCOMING', '未生效'], ['DISABLED', '已停用']], v.status, '全部')]])
    + listing(['备案编号', '合同名称', '学校客户', '代理商', '合同类型', '合同有效期', '状态', '备案时间', '操作'], rows.map(x => [x.code, E(x.name), E(customerName(x.customerId)), E(get('agents', x.agentId)?.agentName || '—'), R.Contract.CONTRACT_TYPE_LABELS[x.type], x.startDate + ' 至 ' + x.endDate, R.Contract.getContractState(x, day()).label, x.filedAt, a('查看备案', 'filingView:' + x.id)]));
}
function filingView(id) {
  const d = get('filings', id); dialog = { kind: 'filing', filing: d };
  open('学校合同备案详情', kv([['备案编号', E(d.code)], ['合同名称', E(d.name)], ['学校', E(get('schools', d.schoolId)?.name || '—')], ['学校客户', E(customerName(d.customerId))], ['签约代理商', E(get('agents', d.agentId)?.agentName || '—')], ['合同类型', R.Contract.CONTRACT_TYPE_LABELS[d.type]], ['有效期', d.startDate + ' 至 ' + d.endDate], ['金额（万元）', E(d.amount)], ['状态', C.contractStateLabel(d)], ['备案时间', d.filedAt], ['备注', E(d.remark || '—')]]) + note('代理商自行与学校签约，运管仅备案查看，不设审核。'), [['关闭', 'close']]);
}
function filingDelete(id) {
  let deleting = false;
  confirm('删除学校合同', '<p>确定删除该合同？作废合同可删除；正常合同已关联账号时不能删除。</p>', async () => {
    if (deleting) return; deleting = true;
    try {
      const result = await C.withLatest(() => {
        const current = get('filings', id);
        if (!current || current.deleted) return { ok: false, message: '合同不存在或已删除' };
        removeAgentFiling(current.agentId, id, window.ZxhServiceSettings?.personalName || '演示运营');
        return { ok: true };
      });
      if (!result.ok) return error(result.message);
      C.reloadSnapshot?.(); done('合同已删除', true);
    } catch (ex) { error(ex.message || '删除失败，请重试'); }
    finally { deleting = false; }
  }, undefined, { confirmLabel: '确定' });
}
function filingEdit(id) {
  const filing = get('filings', id);
  if (!filing || filing.deleted || filing.status === 'VOID') return error('合同不存在或已作废');
  dialog = { kind: 'filingEdit', filingId: id, draft: clone(filing) };
  const compatible = M.contract.find(row => row.id === id);
  dialog.draft.notice ??= compatible?.notice || '';
  dialog.draft.people ??= clone(compatible?.people || []);
  if (!dialog.draft.people.length) dialog.draft.people.push({ name: '', phone: '' });
  closeLayer(); openPage('schoolContractEdit');
}
function collectFilingPeople(d) {
  d.people = d.people.map((person, index) => ({ name: d['personName' + index] ?? person.name, phone: d['personPhone' + index] ?? person.phone }));
  Object.keys(d).filter(key => /^person(Name|Phone)\d+$/.test(key)).forEach(key => delete d[key]);
}
function changeFilingPeople(removeIndex = null) {
  if (dialog?.kind !== 'filingEdit') return;
  const d = pull(); collectFilingPeople(d);
  if (removeIndex === null) {
    if (d.people.length >= 3) return error('最多3组预警接收人');
    d.people.push({ name: '', phone: '' });
  } else if (removeIndex > 0 && removeIndex < d.people.length) d.people.splice(removeIndex, 1);
  render();
}
function renderFilingEdit() {
  if (dialog?.kind !== 'filingEdit') return note('请从合同管理进入编辑页面。') + b('返回列表', 'filingEditCancel');
  const d = dialog.draft;
  return `<div class="page-sticky-header">${b('← 返回', 'filingEditCancel')}<h2>编辑学校合同</h2><div class="r">${b('取消', 'filingEditCancel')}${b('保存', 'filingSave', true)}</div></div><div class="ch-form frm">` + field('客户', `<span class="ch-master-readonly">${E(customerName(d.customerId))}</span>`)
    + field('学校', `<span class="ch-master-readonly">${E(get('schools', d.schoolId)?.name || '—')}</span>`)
    + field('签约代理商', `<span class="ch-master-readonly">${E(get('agents', d.agentId)?.agentName || '—')}</span>`)
    + field('合同编号', `<span class="ch-master-readonly">${E(d.code || '—')}</span>`) + f('合同名称', 'name', d.name, 100)
    + field('合同类型', select('type', Object.entries(R.Contract.CONTRACT_TYPE_LABELS), d.type, null), true)
    + field('开始日期', input('startDate', d.startDate, `type="date" ${M.school.some(account => !account.deleted && account.contractId === d.id) ? 'disabled' : ''}`), true)
    + field('结束日期', input('endDate', d.endDate, 'type="date"'), true)
    + f('合同金额（万元）', 'amount', d.amount, 12, true, 'inputmode="decimal"')
    + field('备注', `<textarea class="ipt" data-cf="remark" maxlength="200">${E(d.remark || '')}</textarea>`)
    + field('合同到期提醒时间', select('notice', OPTS['合同到期提醒时间'], d.notice), true)
    + d.people.map((person, index) => f('销售跟进人', 'personName' + index, person.name, 15)
      + f('合同到期提醒手机号', 'personPhone' + index, person.phone, 11)
      + (index ? b('移除', 'filingPersonRemove:' + index) : '')).join('')
    + b('+增加预警接收人', 'filingPersonAdd') + '<div class="form-error" role="alert"></div></div>';
}
async function filingSave() {
  const d = pull();
  collectFilingPeople(d);
  try {
    const result = await C.withLatest(() => {
      const current = get('filings', d.id);
      if (!current || current.deleted || current.status === 'VOID' || current.agentId !== d.agentId) return { ok: false, message: '合同已变化，请重新打开' };
      saveAgentFiling(d.agentId, d, window.ZxhServiceSettings?.personalName || '演示运营');
      return { ok: true };
    });
    if (!result.ok) return error(result.message);
    C.reloadSnapshot?.(); dialog = null; closeLayer(); openPage('contractManagement'); toast('合同已保存');
  } catch (ex) { error(ex.message || '保存失败，请重试'); }
}
function localFile(file) {
  if (!file?.url) return toast('此为演示附件名称，未连接真实文件服务');
  const href = new URL(file.url, location.href); if (!['blob:', 'data:', 'http:', 'https:'].includes(href.protocol)) return;
  window.open(href.href, '_blank', 'noopener');
}
function download(name, content, mime = 'text/csv;charset=utf-8') { const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['\ufeff', content], { type: mime })); link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000); }
const importFields = {
  products: [['modelCode', '型号编码'], ['modelName', '型号名称'], ['category', '产品类别'], ['versionSpec', '版本规格'], ['supplyPrice', '代理拿货基准价'], ['maxPrice', '最高销售价'], ['status', '状态'], ['remark', '备注']],
  schools: [['name', '学校标准名称'], ['creditCode', '统一社会信用代码'], ['nature', '办学性质'], ['enabledStages', '开设学段'], ['schoolSystem', '学制'], ['province', '省'], ['city', '市'], ['district', '区县'], ['detailAddress', '详细地址'], ['officePhone', '办公电话'], ['remark', '备注']],
};
function importDialog(kind) {
  dialog = { kind: 'import', collection: kind, draft: { csv: '' } };
  open('批量导入学校信息',
    field('下载模板', '<a class="ch-import-template" href="资料/模板/学校基础库导入模板.xlsx" download>学校基础库导入模板.xlsx</a>')
    + field('上传文件', b('上传', 'importChoose', true)
      + '<input type="file" data-ch-file="schoolImport" aria-label="上传学校文件" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>'
      + '<p class="ch-import-hint">只能上传xlsx文件，且不超过10M</p><p class="ch-import-filename" role="status" aria-live="polite"></p>'),
    [['取消', 'close'], ['导入', 'importCheck', true]], false);
  layer.querySelector('.dlg').classList.add('ch-school-import-dialog');
}
const parseCSV = parseDelimitedText;
function importCheck() {
  if (dialog.fileRead) return error('文件正在读取，请稍后校验');
  if (!dialog.draft.csv) return error('请先上传文件');
  const kind = dialog.collection; pull(); let lines;
  try { lines = parseCSV(dialog.draft.csv.replace(/^\uFEFF/, '')); } catch (ex) { return error(ex.message); }
  if (lines.length < 2) return error('请提供表头及至少一条数据');
  const headers = lines.shift().map(x=>x.trim()), fields = importFields[kind]; if (headers.length !== fields.length || new Set(headers).size !== headers.length || fields.some(([, label]) => !headers.includes(label))) return error('表头不匹配或重复，请使用下载模板中的完整表头');
  const virtual = clone(DB[kind]), result = lines.map((cells, i) => {
    const row = Object.fromEntries(fields.map(([key, label]) => [key, (cells[headers.indexOf(label)] || '').trim()])); let next, errors;
    if (kind === 'products') { next = { ...R.Product.EMPTY_PRODUCT_DRAFT, ...row, id: uid('product-import') }; errors = R.Product.validateProductModel(next, virtual); }
    else { next = { ...R.School.EMPTY_SCHOOL_DRAFT, ...row, id: uid('school-import'), enabledStages: row.enabledStages.split(/[|、]/).filter(Boolean), source: '平台导入', status: '启用' }; errors = R.School.validateSchoolMaster(next, virtual); if (!window.ZxhRegions.valid([next.province, next.city, next.district].join(' '), 3)) errors.region = '行政区域无效'; }
    const reason = Object.values(errors).join('；'); if (!reason) virtual.push(next); return { row: i + 2, next, reason };
  });
  dialog.result = result;
  open('导入校验结果', `<p>校验可导入 ${result.filter(x => !x.reason).length} 条，失败 ${result.filter(x => x.reason).length} 条。</p>${table(['行号', '名称', '结果/失败原因'], result.map(x => [x.row, E(x.next.name || x.next.modelName), x.reason ? E(x.reason) : '可导入']))}`, [['取消', 'close'], ['导入有效数据', 'importCommit', true]]);
}
function importCommit() {
  const { collection: kind, result } = dialog, valid = result.filter(x => !x.reason); if (!valid.length) return error('没有可导入数据');
  // 提交时用当前集合重新查重，避免校验后重复写入。
  let success = 0; const failures = [];
  valid.forEach(x => { const errors = kind === 'schools' ? C.validateSchool(x.next, null) : R.Product.validateProductModel(x.next, DB.products); if (Object.keys(errors).length) { failures.push({ ...x, reason: Object.values(errors).join('；') }); return; } if (kind === 'schools') C.saveSchool(x.next, '平台导入'); else DB.products.push(touched({ ...x.next, createdAt: stamp(), createdBy: '演示运营' })); success++; });
  dialog = { kind: 'importResult' }; open('导入结果', `<p>成功 ${success} 条，失败 ${result.filter(x => x.reason).length + failures.length} 条。</p>${table(['行号', '失败原因'], [...result.filter(x => x.reason), ...failures].map(x => [x.row, E(x.reason)]))}`, [['关闭', 'refresh']]); logDemo('批量导入', kind, `${success}条成功`);
}

function redrawDialog() {
  if (dialog.kind === 'opening') renderOpening(); else if (dialog.kind === 'inviteApplication') renderInviteFill(); else if (dialog.kind === 'agentRegion') renderAgentRegion(); else if (dialog.kind === 'agentStrategy') renderStrategy(); else if (dialog.kind === 'school') renderSchoolDialog(); else if (dialog.kind === 'schoolTransfer') renderSchoolTransfer();
}
function save() {
  if (dialog.kind === 'product') return saveProduct(); if (dialog.kind === 'school') return saveSchool(); if (dialog.kind === 'schoolReview') return saveSchoolReview(); if (dialog.kind === 'level') return saveLevel(); if (dialog.kind === 'opening') return saveOpening();
  if (['agentBasic', 'agentRegion', 'agentStrategy', 'agentPassword'].includes(dialog.kind)) return saveAgentEdit();
  if (dialog.kind === 'inviteApplication' || dialog.kind === 'invite') return error('邀请入驻已下线');
  if (dialog.kind === 'reject') {
    const d = pull(), id = dialog.application.id;
    return saveAgentAction(() => Opening.rejectApplication(id, d.reason), () => done('已驳回', true));
  }
}
function handle(action) {
  if (C.portalMode === 'AGENT' && !['query', 'reset', 'prev', 'next', 'close', 'confirmCommit', 'confirmCancel'].includes(action)) return toast('该操作需要切换至运管端');
  const [what, ...rest] = action.split(':'), id = rest.join(':');
  switch (what) {
    case 'close': if (dialog?.restoreOnClose) return dialog.cancel(); dialog = null; closeLayer(); return;
    case 'agentFormCancel': dialog = null; closeLayer(); return openPage('agentManagement');
    case 'agentFormSave': return save();
    case 'refresh': return done('列表已更新');
    case 'save': return save();
    case 'query': {
      const root = document.querySelector('.ch-filters'), problem = window.ZxhFilterDates?.validRanges(root);
      if (problem) return error(problem);
      q().values = read(root); q().page = 1; return render();
    }
    case 'reset': qState[state.active] = { values: {}, page: 1 }; return render();
    case 'prev': q().page--; return render(); case 'next': q().page++; return render();
    case 'agentLogPrev': return turnAgentLogs(-1); case 'agentLogNext': return turnAgentLogs(1);
    case 'confirmCommit': { if (dialog?.kind !== 'confirm') return; const cb = dialog.confirm; return cb(); }
    case 'confirmCancel': { if (dialog?.kind !== 'confirm') return; const cb = dialog.cancel; return cb(); }
    case 'productDetail': return productDetail(id); case 'productNew': return productDialog(); case 'productEdit': return productDialog(id); case 'productPrice': return productDialog(id, true);

    case 'productToggle': { const p = get('products', id); if (p.status === '停用' && (p.legacyIncomplete || Object.keys(R.Product.validateProductModel(p, DB.products)).length)) return toast('请先完善型号编码、名称、类别及两项价格'); return confirm(p.status === '启用' ? '停用产品型号' : '启用产品型号', `<p>${E(p.modelName)}：${p.status === '启用' ? '停用后禁止新授权和新套餐；已有套餐标记“已停用”，学生办理时置灰不可选择。已生成订单继续使用原快照。' : '启用后可用于新授权及新套餐。'}</p>${p.status === '启用' ? purchaseBlockingNote() : ''}`, () => { p.status = p.status === '启用' ? '停用' : '启用'; Object.assign(p, touched(p)); C.syncMoralCardCatalogMirror?.(); logDemo('型号启停', p.modelName, p.status); done(); }); }
    case 'productDelete': {
      const p = get('products', id);
      if (!p || p.deleted) return toast('产品型号不存在或已删除');
      const usedByLevel = DB.levels.some(l => !l.deleted && (l.authorizedProductIds || []).includes(p.id));
      const usedByAgent = DB.agents.some(ag => !ag.deleted && (ag.authorizedProducts || []).some(au => au.productId === p.id));
      if (p.referenced || usedByLevel || usedByAgent) {
        return error(`型号「${p.modelName}」已被代理等级、代理商授权或业务记录引用，禁止删除，请使用「停用」`);
      }
      return confirm('删除产品型号', `<p>确认删除未被引用的新建型号「${E(p.modelName)}（${E(p.modelCode)}）」吗？删除后不可恢复。</p>`, () => {
        const idx = DB.products.findIndex(item => item.id === p.id);
        if (idx > -1) DB.products.splice(idx, 1);
        C.syncMoralCardCatalogMirror?.();
        logDemo('删除产品型号', p.modelName, `型号编码：${p.modelCode}`);
        done('产品型号已删除');
      });
    }
    case 'schoolTab': tabSchool = id; qState[state.active] = { values: {}, page: 1 }; return render();
    case 'schoolNew': return schoolDialog(); case 'schoolEdit': return schoolDialog(id); case 'schoolDetail': return schoolDetail(id); case 'schoolReview': return schoolReview(id);
    case 'schoolTransfer': return schoolTransfer(id); case 'schoolTransferNext': return schoolTransferNext();
    case 'schoolTransferPersonAdd': {
      const d = pull(); if (d.people.length >= 3) return error('最多3组预警接收人');
      d.people.push({ name: '', phone: '' }); return renderSchoolTransferFiling();
    }
    case 'schoolTransferPersonRemove': {
      const d = pull(); if (+id > 0 && +id < d.people.length) d.people.splice(+id, 1);
      return renderSchoolTransferFiling();
    }
    case 'schoolTransferFiling': return schoolTransferFiling(); case 'schoolTransferFilingBack': return schoolTransferFilingBack(); case 'schoolTransferFilingUse': return schoolTransferFilingUse();
    case 'schoolToggle': { const s = get('schools', id); return confirm('学校启停确认', `<p>${E(s.name)}：${s.status === '启用' ? '停用后不能新增客户关系、代理关系、合同、账号或校徽活动，历史业务保持。' : '恢复新增业务能力。'}</p>`, () => { s.status = s.status === '启用' ? '停用' : '启用'; Object.assign(s, touched(s)); logDemo('学校启停', s.name, s.status); done(); }); }
    case 'schoolAccount': { const s = C.accountFor(id); closeLayer(); openPage('schoolManagement'); if (!s) toast('该学校尚未开户'); return; }
    case 'schoolMaterial': return localFile(dialog.application.materials[Number(id)]);
    case 'levelNew': return levelDialog(); case 'levelEdit': return levelDialog(id);
    case 'levelToggle': { const level = get('levels', id); return confirm('等级启停确认', `<p>${E(level.name)}：${level.status === 'ENABLED' ? '停用后不再出现在新邀请、录入及审核选择器中；已有代理保留等级。' : '启用后可用于新代理。'}</p>`, () => { level.status = level.status === 'ENABLED' ? 'DISABLED' : 'ENABLED'; Object.assign(level, touched(level)); C.syncMoralCardCatalogMirror?.(); logDemo('等级启停', level.name, statusLabel(level.status)); done(); }); }
    case 'agentTab': return;
    case 'agentNew': return opening(); case 'agentReview': return opening(id); case 'rejectAgent': return rejectAgent();
    case 'invitations': return invitationRows(); case 'audits': return auditRows(); case 'inviteNew': return error('邀请入驻已下线'); case 'inviteView': return inviteView(id); case 'inviteFill': return error('邀请入驻已下线');
    case 'inviteCopy': { const inv = get('invitations', id); navigator.clipboard?.writeText(inviteLink(inv)).then(() => toast('邀请链接已复制')).catch(() => { inviteView(id); toast('请从链接框手动复制'); }); if (!navigator.clipboard) { inviteView(id); toast('请从链接框手动复制'); } return; }
    case 'publicStatus': { C.reloadSnapshot?.(); const inv = get('invitations', id), app = get('applications', inv?.applicationId); dialog = { kind: 'publicResult' }; return open('申请状态', kv([['代理商名称', E(app?.agentName || '—')], ['申请状态', app ? statusLabel(app.status) : R.Agent.invitationStatusLabel(inv?.status || 'INVALIDATED')]]), [['刷新申请状态', 'publicStatus:' + id]]); }
    case 'inviteResend': return saveAgentAction(() => Opening.updateInvitation(id, 'resend'), () => { invitationRows(); toast('已记录重新发送（本地演示）'); });
    case 'inviteRevoke': return confirm('撤销邀请', '<p>撤销后原链接不可继续填写。</p>', () => saveAgentAction(() => Opening.updateInvitation(id, 'revoke'), () => invitationRows()));
    case 'inviteAgain': return error('邀请入驻已下线');
    case 'agentDelete': return deleteAgent(id);
    case 'agentDetail': return agentDetail(id);
    case 'agentSchoolAccount': {
      const school = get('schools', id), account = C.accountFor(id);
      if (state.active !== 'agentDetail' || school?.currentAgentId !== selectedAgentId) return toast('学校不属于当前代理商，请重新查看');
      if (!account) return toast('该学校尚未开户或账号已删除，请重新查看');
      const index = M.school.indexOf(account);
      dialog = null; closeLayer(); openPage('schoolManagement');
      return window.ZxhAccountViews.open('school', index);
    }
    case 'agentBasic': case 'agentRegion': case 'agentStrategy': case 'agentPassword': return agentEdit(id, what);
    case 'moralPkgAgent': return toast('代理商账号不再单独配置德育点评卡套餐，请在「学校账号」中配置');
    case 'moralPkgSchool': return C.openMoralPkg?.('SCHOOL', Number(id));
    case 'regionAdd': {
      const d = pull(), depth = responsibleRegionDepth(d), parts = hydrateRegion(d, 'pick').slice(0, depth);
      const state = responsibleRegionState(window.ZxhRegions, parts, depth, d.actualRegions);
      if (!state.complete) return error('请选择完整有效区域');
      if (state.duplicate) return error('该区域已添加，请勿重复添加');
      d.actualRegions.push(parts.join('·'));
      refreshResponsibleRegionEditor('pick' + (depth - 1)); return;
    }
    case 'regionRemove': pull().actualRegions.splice(Number(id), 1); return refreshResponsibleRegionEditor();
    case 'gotoCustomers': closeLayer(); return openPage('customerManagement');
    case 'customerView': return C.showCustomer?.(id);
    case 'contractView': return C.showContract?.(id);
    case 'filingView': return filingView(id);
    case 'filingEdit': return filingEdit(id);
    case 'filingDelete': return filingDelete(id);
    case 'filingEditCancel': dialog = null; closeLayer(); return openPage('contractManagement');
    case 'filingPersonAdd': return changeFilingPeople();
    case 'filingPersonRemove': return changeFilingPeople(Number(id));
    case 'filingSave': return filingSave();
    case 'template': if (id !== 'schools') return; return importDialog(id);
    case 'importChoose': return layer?.querySelector('[data-ch-file="schoolImport"]')?.click();
    case 'import': if (id !== 'schools') return; return importDialog(id); case 'importCheck': return importCheck(); case 'importCommit': return importCommit();
  }
}
window.addEventListener('click', ev => {
  const treeToggle = ev.target.closest('[data-tree-toggle]');
  if (treeToggle) {
    ev.preventDefault(); ev.stopImmediatePropagation();
    const node = treeToggle.closest('[data-tree-l2],[data-tree-l1]');
    if (node) {
      const collapsed = node.classList.toggle('is-collapsed');
      treeToggle.textContent = collapsed ? '▸' : '▾';
    }
    return;
  }
  const schoolAction = ev.target.closest('[data-school-action]');
  if (schoolAction) {
    ev.preventDefault(); ev.stopImmediatePropagation();
    const action = schoolAction.dataset.schoolAction;
    closeAgentActionMenu();
    const button = document.createElement('button'); button.type = 'button'; button.dataset.do = 'b:' + action;
    button.hidden = true; document.body.append(button); button.click(); button.remove(); return;
  }
  const more = ev.target.closest('[data-agent-more],[data-school-more]');
  if (more) { ev.preventDefault(); ev.stopImmediatePropagation(); return toggleAgentActionMenu(more); }
  if (agentActionMenu && !agentActionMenu.contains(ev.target)) closeAgentActionMenu();
  if (ev.target === layer && dialog?.restoreOnClose) { ev.preventDefault(); ev.stopImmediatePropagation(); return dialog.cancel(); }
  const el = ev.target.closest('[data-ch]'); if (!el || el.dataset.ch.startsWith('agentPermission:') || el.dataset.ch === 'permissionSave') return; ev.preventDefault(); ev.stopImmediatePropagation(); closeAgentActionMenu(); handle(el.dataset.ch); }, true);
window.addEventListener('keydown', ev => {
  if (ev.key === 'Escape' && agentActionMenu) { ev.preventDefault(); ev.stopImmediatePropagation(); return closeAgentActionMenu(true); }
  if (ev.key === 'Escape' && dialog?.restoreOnClose) { ev.preventDefault(); ev.stopImmediatePropagation(); dialog.cancel(); }
}, true);
window.addEventListener('scroll', () => { if (agentActionMenu) closeAgentActionMenu(); }, true);
window.addEventListener('resize', () => { if (agentActionMenu) closeAgentActionMenu(); });
window.addEventListener('change', ev => {
  const el = ev.target;
  if (el.dataset.cf === 'newAgentId' && dialog?.kind === 'schoolTransfer') {
    pull(); Object.assign(dialog.draft, { contractId: '', contractMode: 'existing', filingDraft: null }); renderSchoolTransfer(); return;
  }
  if (el.dataset.cf === 'contractId' && dialog?.kind === 'schoolTransfer') {
    pull(); dialog.draft.contractMode = el.value === '__new__' ? 'new' : 'existing';
    if (el.value === '__new__' && !dialog.draft.filingDraft) return schoolTransferFiling();
    return;
  }
  if (el.dataset.cf === 'mode' && dialog?.kind === 'schoolReview') {
    pull();
    renderSchoolReview(); return;
  }
  if (el.closest('[data-cr]') && el.hasAttribute('data-cf')) {
    ev.stopImmediatePropagation(); const box = el.closest('[data-cr]'), prefix = box.dataset.cr, index = Number(el.dataset.cf.slice(-1)), values = read(box), parts = hydrateRegion(values, prefix);
    for (let i = index + 1; i < Number(box.dataset.depth); i++) parts[i] = '';
    if (prefix === 'pick' && dialog?.draft) {
      const d = pull();
      parts.forEach((value, i) => { d[prefix + i] = value; });
      refreshResponsibleRegionEditor(el.dataset.cf); return;
    }
    box.outerHTML = regions(prefix, parts, Number(box.dataset.depth), box.dataset.unlimited === 'true'); return;
  }
  if (el.dataset.cset === 'filterStages' && el.closest('.ch-school-stage-filter')) {
    const picker = el.closest('.ch-school-stage-filter');
    picker.querySelector('summary').textContent = [...picker.querySelectorAll('[data-cset="filterStages"]:checked')].map(x => x.value).join('、') || '请选择开设学段';
    return;
  }
  if (el.dataset.cf === 'productType' && dialog?.kind === 'product') {
    ev.stopImmediatePropagation(); pull();
    const choices = R.Product.CATEGORIES_BY_TYPE[dialog.draft.productType] || R.Product.CATEGORIES_BY_TYPE['智能校徽类'];
    dialog.draft.category = choices[0];
    renderProductDialog(); return;
  }
  if (el.dataset.cf === 'filterProductType' && state.active === 'productModel' && el.closest('.ch-filters')) {
    ev.stopImmediatePropagation();
    const root = el.closest('.ch-filters');
    const catSel = root?.querySelector('select[data-cf="category"]');
    if (catSel) {
      const allowed = categoryOptionsForType(el.value);
      const prevCat = catSel.value;
      const nextCat = prevCat && allowed.includes(prevCat) ? prevCat : '';
      const emptyLabel = catSel.options[0]?.value === '' ? (catSel.options[0].textContent || '请选择产品类别') : '请选择产品类别';
      catSel.innerHTML = `<option value="">${E(emptyLabel)}</option>` + allowed.map(c => `<option value="${E(c)}"${c === nextCat ? ' selected' : ''}>${E(c)}</option>`).join('');
      catSel.value = nextCat;
      window.ZxhSearchCombo?.enhance?.(root);
    }
    return;
  }
  if (el.hasAttribute('data-tree-check-l1') || el.hasAttribute('data-tree-check-l2')) {
    ev.stopImmediatePropagation();
    const scopeBox = el.hasAttribute('data-tree-check-l1') ? el.closest('[data-tree-l1]') : el.closest('[data-tree-l2]');
    const leaves = [...(scopeBox?.querySelectorAll('input[data-tree-leaf]') || [])];
    if (el.checked) {
      const enabledLeaves = leaves.filter(x => x.dataset.leafEnabled === '1');
      if (!enabledLeaves.length) {
        el.checked = false;
        syncProductAuthTreeDom(el.closest('[data-auth-tree]')?.parentElement || document);
        return error('该类别下暂无启用型号，无法勾选');
      }
      enabledLeaves.forEach(x => { x.checked = true; });
    } else {
      leaves.forEach(x => { x.checked = false; });
    }
    syncProductAuthTreeDom(el.closest('[data-auth-tree]')?.parentElement || document);
    return;
  }
  if (el.hasAttribute('data-tree-leaf')) {
    const p = get('products', el.dataset.treeLeaf);
    if (el.checked && !isProductSelectable(p)) {
      el.checked = false;
      syncProductAuthTreeDom(el.closest('[data-auth-tree]')?.parentElement || document);
      return error('已停用或待完善型号不能勾选授权');
    }
    syncProductAuthTreeDom(el.closest('[data-auth-tree]')?.parentElement || document);
    return;
  }
  if (el.hasAttribute('data-cset') && dialog?.kind === 'level') { const p = get('products', el.value); if (p?.status !== '启用') { if (el.checked) { el.checked = false; return error('已停用型号移除后不能重新选择'); } } return; }
  if (el.hasAttribute('data-strategy-product')) {
    const product = get('products', el.dataset.strategyProduct); if (el.checked && !isProductSelectable(product)) { el.checked = false; return error('已停用或待完善型号不能重新授权'); }
    return;
  }
  if (el.dataset.cf === 'regionDepth' && dialog && ['opening', 'inviteApplication', 'agentRegion'].includes(dialog.kind)) {
    ev.stopImmediatePropagation(); changeResponsibleRegionDepth(Number(el.value)); return;
  }
  if (el.hasAttribute('data-cf') && dialog && ['customerId', 'contractId', 'levelId'].includes(el.dataset.cf)) {
    pull();
    if (el.dataset.cf === 'customerId' && dialog.kind === 'opening') {
      dialog.draft.contractId = '';
      const customer = C.customerById(dialog.draft.customerId);
      dialog.draft.agentName = customer?.name || '';
      dialog.draft.contactName = customer?.contact || '';
      dialog.draft.phone = customer?.phone || '';
    }
    if (el.dataset.cf === 'customerId' && dialog.kind === 'invite') { fillInvitationContact(); return; }
    if (['opening', 'inviteApplication', 'agentRegion'].includes(dialog.kind)) redrawDialog(); return;
  }
  if (el.dataset.cset === 'enabledStages' && dialog?.kind === 'school') { const previous = [...dialog.draft.enabledStages], d = schoolDraft(); R.Academics.normalizeAcademics(d, previous); dialog.draft = d; redrawDialog(); return; }
  if (el.hasAttribute('data-ch-file')) {
    const file = el.files?.[0]; if (!file) return;
    if (el.dataset.chFile === 'schoolImport') {
      if (dialog?.kind !== 'import') return;
      const editing = dialog, ticket = Symbol('import-file'); editing.fileRead = ticket;
      editing.draft.csv = ''; delete editing.result; el.value = '';
      const filename = layer.querySelector('.ch-import-filename');
      filename.textContent = `${file.name}（读取中…）`;
      layer.querySelector('.form-error').textContent = '';
      readSchoolImportFile(file, window.XLSX).then(text => {
        if (dialog !== editing || editing.fileRead !== ticket || !filename.isConnected) return;
        editing.draft.csv = text; filename.textContent = file.name;
        layer.querySelector('.form-error').textContent = '';
      }).catch(ex => {
        if (dialog === editing && editing.fileRead === ticket && filename.isConnected) {
          filename.textContent = `${file.name}（上传失败）`; error(ex.message || '文件读取失败');
        }
      })
        .finally(() => { if (editing.fileRead === ticket) delete editing.fileRead; });
      return;
    }
    // 制作图片与PDF只在学校套餐上传；旧型号上传事件不再处理。
  }
}, true);

const pages = [['productModel', '产品型号管理', productPage], ['schoolData', '学校基础库管理', schoolPage], ['agentLevel', '代理等级策略', levelPage], ['agentManagement', '代理商账号', agentPage], ['schoolContractFiling', '学校合同备案', filingPage]];
pages.push(['schoolContractEdit', '编辑学校合同', renderFilingEdit]);
pages.forEach(([key, title, view]) => { P[key] = { t: title, type: 'channel-' + key }; CUSTOM['channel-' + key] = () => `<div class="channel-page" data-channel-page="${key}">${view()}</div>`; });
P.agentDetail = { t: '代理商详情', type: 'channel-agentDetail', parent: 'agentManagement' };
CUSTOM['channel-agentDetail'] = () => `<div class="channel-page" data-channel-page="agentDetail">${agentDetailPage()}</div>`;
P.agentForm = { t: '代理商维护', type: 'channel-agentForm', parent: 'agentManagement' };
CUSTOM['channel-agentForm'] = () => `<div class="channel-page" data-channel-page="agentForm">${agentFormPage()}</div>`;
MENU.find(x => x.t === '智能校徽')?.c.unshift({ k: 'productModel', t: '产品型号管理' });
MENU.splice(2, 0, { t: '渠道管理', ic: 'user', c: pages.slice(1, 3).map(([k, t]) => ({ k, t })) });
const customerMenu = MENU.find(x => x.t === '客户管理');
const openingMenu = customerMenu?.c.find(x => x.t === '开户管理');
openingMenu?.c.push({ k: 'agentManagement', t: '代理商账号' });
// 学校备案合同并入合同管理；旧路由保留供历史链接只读查看。
C.ui = { open, field, f, select, input, note, checks, section, confirm, read, b, a, table, getDialog: () => dialog, setDialog: value => { dialog = value; }, done, status, agentDetail, filingView, schoolTransfer,
  rowActionMenu: (trigger, name, html) => { if (agentActionTrigger === trigger) return closeAgentActionMenu(true); closeAgentActionMenu(); return showRowActionMenu(trigger, name, html); }, closeRowActionMenu: closeAgentActionMenu,
  head, filters, listing, regions, schoolFields, schoolInfo, applicationInfo, values: () => q().values,
  resetQuery: () => { qState[state.active] = { values: {}, page: 1 }; } };
function hashRoute() {
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash.startsWith('agentInvite=')) {
    openPage('agentManagement');
    dialog = { kind: 'publicResult' };
    open('邀请入驻已下线', '<p>代理商账号由运管直接新增。历史邀请链接不能继续填写或提交。</p>', [['关闭', 'close']]);
  }
  else if (['customerManagement', 'contractManagement'].includes(hash) || hash === 'agentDetail' || pages.some(([key]) => key === hash)) openPage(hash);
}
window.addEventListener('hashchange', hashRoute);
render(); hashRoute();

// 自然日跨越及窗口恢复时刷新只读状态，不打断未保存表单。
let renderedDay = day();
function refreshAccountStates() {
  renderedDay = day();
  if (window.ZxhBase.context.draft || state.active === 'schoolConfig') return;
  if (!layer) { C.reloadSnapshot?.(); render(); }
}
window.addEventListener('focus', refreshAccountStates);
window.setInterval(() => { if (day() !== renderedDay) refreshAccountStates(); }, 30000);