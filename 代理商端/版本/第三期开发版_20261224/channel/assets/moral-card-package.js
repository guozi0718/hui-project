import { Channel as C, S as DB, M, Rules as R, uid } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import * as T from './channel-agent-team.js?v=20261123-contract-pages-permissions';

// 对齐 v0.5「学校账号管理 → 德育点评卡套餐」规范（移除适用年级，款式改为单选分组下拉，辅助模拟动作迁入演示说明）
const PKG_STORAGE_KEY = 'zxh_phase2_moral_card_packages_v3';
const LEGACY_PKG_KEY = 'zxh_phase2_moral_card_packages_v2';
const PERM_MIRROR_KEY = 'zxh_phase2_agent_perm_mirror_v5';
const SCHEMA_VERSION = 4;
const E = esc;

const LEGACY_CARD_WORD = '\u79ef\u5206\u5361';
function normCat(cat) {
  if (R?.Product?.normalizeMoralCategory) return R.Product.normalizeMoralCategory(cat);
  const s = String(cat || '').trim().replace(new RegExp(LEGACY_CARD_WORD, 'g'), '点评卡');
  return s;
}

function normCardText(str) {
  return String(str || '').replace(new RegExp(LEGACY_CARD_WORD, 'g'), '点评卡');
}

function makeCardSvgDataUri(title, category, accent = '#165dff') {
  const cat = normCat(category);
  const badge = cat === 'RFID点评卡' ? 'RFID · 13.56MHz' : 'QR · 扫码点评';
  const bg2 = cat === 'RFID点评卡' ? '#e8f3ff' : '#e8ffea';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="162" viewBox="0 0 256 162">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>
    <rect x="3" y="3" width="250" height="156" rx="14" fill="url(#g)" stroke="${accent}" stroke-width="2.5"/>
    <rect x="16" y="16" width="88" height="22" rx="11" fill="${accent}" opacity="0.12"/>
    <text x="60" y="31" font-family="Microsoft YaHei, sans-serif" font-size="10.5" font-weight="700" fill="${accent}" text-anchor="middle">${badge}</text>
    <text x="20" y="72" font-family="Microsoft YaHei, sans-serif" font-size="15" font-weight="700" fill="#1d2129">${String(normCardText(title) || '德育点评卡').slice(0, 11)}</text>
    <text x="20" y="96" font-family="Microsoft YaHei, sans-serif" font-size="11" fill="#4e5969">规格：85.5mm × 54mm 标准卡</text>
    <rect x="194" y="96" width="42" height="42" rx="6" fill="#ffffff" stroke="#cbd5e1"/>
    <rect x="202" y="104" width="10" height="10" fill="${accent}"/><rect x="218" y="104" width="10" height="10" fill="${accent}"/>
    <rect x="202" y="120" width="10" height="10" fill="${accent}"/><rect x="218" y="120" width="10" height="10" fill="#94a3b8"/>
    <text x="20" y="136" font-family="Microsoft YaHei, sans-serif" font-size="10.5" fill="#86909c">智小徽 · 校园德育评价</text>
  </svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

function productById(id) {
  return DB.products.find(p => p.id === id && !p.deleted) || null;
}

function isMoralCardModel(p) {
  return !!p && !p.deleted && R.Product.inferProductType(p.category, p.productType) === '德育点评卡类';
}

function normalizePkgFiles(pkg, schoolLabel, modelName) {
  pkg.files ||= {};
  if (!pkg.files.vector) {
    if (pkg.files.front || pkg.files.back) {
      pkg.files.vector = {
        name: `${schoolLabel || '学校'}_${normCardText(modelName) || '德育点评卡'}_正反面矢量版式_85.5x54mm.pdf`,
        size: '1.62 MB',
      };
    } else {
      pkg.files.vector = null;
    }
  } else if (pkg.files.vector.name) {
    pkg.files.vector.name = normCardText(pkg.files.vector.name);
  }
  delete pkg.files.front;
  delete pkg.files.back;
}

function defaultSeedPackagesForAgentSchool(agent, schoolObj) {
  const moralModels = DB.products.filter(isMoralCardModel);
  const authIds = new Set((agent?.authorizedProducts || []).map(a => a.productId));
  const rfid = moralModels.find(m => normCat(m.category) === 'RFID点评卡' && m.status === '启用' && (!authIds.size || authIds.has(m.id)));
  const qr = moralModels.find(m => normCat(m.category) === '二维码点评卡' && m.status === '启用' && (!authIds.size || authIds.has(m.id)));
  const chosen = [rfid, qr].filter(Boolean);
  const schoolLabel = schoolObj?.name || '合作学校';
  return chosen.map((m, idx) => {
    const cat = normCat(m.category);
    const mName = normCardText(m.modelName);
    return {
      packageId: `mcpkg-agsch-${schoolObj?.id || idx}-${idx + 1}`,
      productId: m.id,
      category: cat,
      modelName: mName,
      name: `【${mName}】德育点评卡`,
      preview: {
        name: `${schoolLabel}_${mName}_样式图.png`,
        url: makeCardSvgDataUri(mName, cat, cat === 'RFID点评卡' ? '#165dff' : '#00b42a'),
      },
      files: {
        vector: { name: `${schoolLabel}_${mName}_正反面矢量版式_85.5x54mm.pdf`, size: '1.62 MB' },
      },
    };
  });
}

function buildDefaultSchoolConfig(agent, schoolObj, key) {
  return {
    schemaV: SCHEMA_VERSION,
    ownerKey: key,
    ownerType: 'AGENT_SCHOOL',
    agentId: agent?.id || '',
    agentName: agent?.agentName || '',
    ownerId: schoolObj?.id || '',
    masterSchoolId: schoolObj?.masterSchoolId || '',
    ownerName: schoolObj?.name || '',
    enabled: true,
    rfidFreeLimit: 100,
    qrFreeLimit: 100,
    paidDefault: 500,
    paidMin: 300,
    paidMax: 100000,
    startDay: 1,
    endDay: 31,
    updatedAt: C.stamp ? C.stamp() : '2026-12-16 09:30:00',
    packages: defaultSeedPackagesForAgentSchool(agent, schoolObj),
  };
}

function migrateDraftToV4(draft, schoolObj) {
  if (!draft) return draft;
  if (!Number.isInteger(Number(draft.rfidFreeLimit))) {
    const legacy = Number.isInteger(Number(draft.freeLimit)) ? Math.floor(Number(draft.freeLimit) / 2) : 100;
    draft.rfidFreeLimit = legacy;
  }
  if (!Number.isInteger(Number(draft.qrFreeLimit))) {
    const legacy = Number.isInteger(Number(draft.freeLimit)) ? Math.floor(Number(draft.freeLimit) / 2) : 100;
    draft.qrFreeLimit = legacy;
  }
  delete draft.freeLimit;
  draft.schemaV = SCHEMA_VERSION;
  draft.masterSchoolId = schoolObj?.masterSchoolId || draft.masterSchoolId || '';
  draft.ownerName = schoolObj?.name || draft.ownerName || '';
  (draft.packages || []).forEach(p => {
    delete p.price;
    delete p.gradeMode;
    delete p.grades;
    const m = productById(p.productId);
    if (m) {
      p.category = normCat(m.category);
      p.modelName = normCardText(m.modelName);
    } else {
      p.category = normCat(p.category);
      p.modelName = normCardText(p.modelName);
    }
    if (p.name) p.name = normCardText(p.name);
    if (p.preview?.name) p.preview.name = normCardText(p.preview.name);
    normalizePkgFiles(p, schoolObj?.name, p.modelName);
  });
  return draft;
}

function loadStore() {
  let map = {};
  try {
    const rawV3 = localStorage.getItem(PKG_STORAGE_KEY);
    if (rawV3) {
      map = JSON.parse(rawV3) || {};
    } else {
      const rawV2 = localStorage.getItem(LEGACY_PKG_KEY);
      if (rawV2) map = JSON.parse(rawV2) || {};
    }
  } catch {
    map = {};
  }
  return map;
}

function saveStore(map) {
  try {
    localStorage.setItem(PKG_STORAGE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

function writeSchoolConfigToStore(store, ag, sc, draft) {
  const key = schoolKeyOf(ag?.id || '', sc);
  const copy = structuredClone(draft);
  copy.ownerKey = key;
  copy.ownerType = 'AGENT_SCHOOL';
  copy.agentId = ag?.id || '';
  copy.agentName = ag?.agentName || '';
  copy.ownerId = sc?.id || '';
  copy.masterSchoolId = sc?.masterSchoolId || '';
  copy.ownerName = sc?.name || '';
  (copy.packages || []).forEach(p => {
    delete p._autoName;
    delete p.gradeMode;
    delete p.grades;
  });
  store[key] = copy;
  if (sc?.name) store[`SCHOOL_NAME:${sc.name}`] = structuredClone(copy);
  if (sc?.masterSchoolId) store[`SCHOOL_MASTER:${sc.masterSchoolId}`] = structuredClone(copy);
}

const MC = {
  agentId: '',
  memberId: '',
  accountId: '',
  schoolIndex: -1,
  configDraft: null,
  baseline: '',
  openedUpdatedAt: '',
  uploading: false,
  fieldErrors: {},
  pkgIndex: null,
  pkgDraft: null,
  forceEmpty: false,
  simRevoked: false,
  renderedEditable: true,
};

function currentAgent() {
  return DB.agents.find(a => a.id === MC.agentId && !a.deleted) || null;
}

function currentSchoolAccount() {
  if (MC.schoolIndex >= 0 && M.school[MC.schoolIndex] && !M.school[MC.schoolIndex].deleted) {
    return M.school[MC.schoolIndex];
  }
  return M.school.find(s => s.id === MC.accountId && !s.deleted) || null;
}

function schoolKeyOf(agentId, schoolAccount) {
  return `AGENT_SCHOOL:${agentId}:${schoolAccount?.id || ''}`;
}

function hasLiveMoralPkgPerm(reload = false) {
  if (MC.simRevoked) return false;
  const portal = window.ZxhAgentPortal;
  if (portal?.mode !== 'AGENT') return true;
  if (reload) C.reloadSnapshot?.();
  const teamOk = T.allowed(MC.agentId, MC.memberId, 'SCHOOL_MORAL_CARD_PKG');
  if (!teamOk) return false;
  try {
    const mirror = JSON.parse(localStorage.getItem(PERM_MIRROR_KEY) || 'null');
    const ag = mirror?.agents?.[MC.agentId];
    if (ag) {
      if (Array.isArray(ag.contractFeatureIds) && !ag.contractFeatureIds.includes('SCHOOL_MORAL_CARD_PKG')) {
        return false;
      }
      const mKey = MC.memberId || '__owner__';
      const mem = ag.members?.[mKey];
      if (mem && Array.isArray(mem.effectiveFeatureIds) && !mem.effectiveFeatureIds.includes('SCHOOL_MORAL_CARD_PKG')) {
        return false;
      }
    }
  } catch {}
  return true;
}

function guardMoralPkgAction(triggerEl) {
  if (hasLiveMoralPkgPerm(true)) return true;
  if (triggerEl) {
    triggerEl.disabled = true;
    triggerEl.classList.add('is-perm-disabled');
    if (triggerEl.classList.contains('sw')) triggerEl.removeAttribute('data-mc-act');
  }
  document.querySelectorAll('[data-mc-act="saveConfig"],[data-mc-act="pkgAdd"],[data-mc-act^="pkgEdit:"],[data-mc-act^="pkgDelete:"],[data-do="mc:pkgSave"]').forEach(btn => {
    btn.disabled = true;
    btn.classList.add('is-perm-disabled');
  });
  toast('权限已变更，请重新查看');
  return false;
}

// 严格仅取运营后台已授权给当前代理商账号的德育点评卡款式
function candidateMoralProducts() {
  const agent = currentAgent();
  const authIds = new Set((agent?.authorizedProducts || []).map(a => a.productId));
  return DB.products.filter(p => isMoralCardModel(p) && authIds.has(p.id));
}

function pkgModelState(pkg) {
  const model = productById(pkg.productId);
  const agent = currentAgent();
  const issues = [];
  if (!model) {
    if (pkg.productId) issues.push('型号不存在');
  } else if (model.status !== '启用') {
    issues.push('已停用');
  }
  if (pkg.productId && agent && !(agent.authorizedProducts || []).some(a => a.productId === pkg.productId)) {
    issues.push('未授权');
  }
  return {
    model,
    disabled: issues.length > 0,
    issues,
    badgeHtml: issues.map(t => ` <span class="tag gr">${E(t)}</span>`).join(''),
  };
}

function isAgentIdentityReady() {
  const prof = window.ZXHMoralCrossHub?.resolveAgentProfile?.(MC.agentId);
  return Boolean(prof && prof.id && prof.agentName && prof.agentName !== '--');
}

function isSchoolOwnedByCurrentAgent(sc) {
  if (!sc || sc.deleted || !MC.agentId) return false;
  const master = DB.schools.find(s => s.id === sc.masterSchoolId);
  if (!master) return false;
  if (master.channelRelation === '公司直营' || master.channelRelation === '直营') return false;
  return master.currentAgentId === MC.agentId;
}

function pullConfigForm() {
  const root = document.querySelector('.mc-pkg-form');
  if (!root || !MC.configDraft) return;
  const d = MC.configDraft;
  const sw = root.querySelector('[data-mc-switch]');
  if (sw) d.enabled = sw.classList.contains('on');
  const readRaw = attr => {
    const el = root.querySelector(`[data-mc-field="${attr}"]`);
    if (!el) return d[attr];
    return String(el.value ?? '').trim();
  };
  d.rfidFreeLimit = readRaw('rfidFreeLimit');
  d.qrFreeLimit = readRaw('qrFreeLimit');
  d.paidDefault = readRaw('paidDefault');
  d.paidMin = readRaw('paidMin');
  d.paidMax = readRaw('paidMax');
  d.startDay = Number(root.querySelector('[data-mc-field="startDay"]')?.value || d.startDay || 1);
  d.endDay = Number(root.querySelector('[data-mc-field="endDay"]')?.value || d.endDay || 31);
}

function isDirty() {
  if (!MC.configDraft) return false;
  pullConfigForm();
  return JSON.stringify(MC.configDraft) !== MC.baseline;
}

function renderMoralPkgPage() {
  const sc = currentSchoolAccount();
  if (!sc || !MC.configDraft) {
    return `<div class="empty">请从「学校账号管理」列表操作列首位的「德育点评卡套餐」按钮进入。</div>`;
  }
  const d = MC.configDraft;
  const errs = MC.fieldErrors || {};
  const editable = isAgentIdentityReady() && isSchoolOwnedByCurrentAgent(sc) && hasLiveMoralPkgPerm(false);
  MC.renderedEditable = editable;
  const ownerDesc = `合作学校：${sc.name}`;
  const dayOptions = selected => Array.from({ length: 31 }, (_, i) => i + 1)
    .map(n => `<option value="${n}" ${Number(selected) === n ? 'selected' : ''}>${n}日</option>`).join('');

  const cols = ['套餐名称', '产品类别', '点评卡款式', '销售单价', '操作'];
  const list = MC.forceEmpty ? [] : (d.packages || []);
  const ag = currentAgent();
  const rows = list.map((p, idx) => {
    const st = pkgModelState(p);
    const cat = normCat(st.model?.category || p.category || '德育点评卡');
    const modelLabel = E(normCardText(st.model?.modelName || p.modelName || '未知款式')) + st.badgeHtml;
    let displayPrice = Number(p.price);
    if (!Number.isFinite(displayPrice) || p.price === undefined || p.price === '') {
      const range = (st.model && ag && C.priceRange) ? C.priceRange(st.model, ag) : { min: 0 };
      displayPrice = Number.isFinite(range.min) ? range.min : 0;
    }
    const priceCell = `¥${displayPrice.toFixed(2)}`;
    const ops = editable
      ? `${st.disabled ? `<button type="button" class="lk gray is-perm-disabled" disabled title="失效款式不可编辑">编辑</button>` : `<button type="button" class="lk" data-mc-act="pkgEdit:${idx}">编辑</button>`}<button type="button" class="lk red" data-mc-act="pkgDelete:${idx}">删除</button>`
      : `<span class="tip">只读</span>`;
    return [E(p.name) + st.badgeHtml, E(cat), modelLabel, priceCell, ops];
  });

  const tableHtml = rows.length
    ? gridTable(cols, rows)
    : `<div class="tw"><table><thead><tr>${cols.map((c, i) => `<th${i === cols.length - 1 ? ' class="op"' : ''}>${E(c)}</th>`).join('')}</tr></thead><tbody><tr><td colspan="${cols.length}" style="text-align:center;color:var(--t3);padding:28px 0">暂无对应数据</td></tr></tbody></table></div>`;

  const dis = editable ? '' : 'disabled';

  // 注意：.backbar 必须保持为 .card 的直接子元素，由 layout-pages.js 统一提升为单行吸顶返回栏
  return `<div class="backbar">
      <button type="button" class="btn page-back" data-mc-act="back">← 返回</button>
      <span class="sep"></span>
      <h3>德育点评卡套餐</h3>
      <span class="mc-pkg-owner-pill">${E(ownerDesc)}</span>
      <div class="r">
        <button type="button" class="btn" data-mc-act="back">取消</button>
        <button type="button" class="btn pri ${editable ? '' : 'is-perm-disabled'}" ${editable ? 'data-mc-act="saveConfig"' : 'disabled'}>保存</button>
      </div>
    </div>
    <div class="mc-pkg-page" data-mc-pkg-page="AGENT_SCHOOL">
      <div class="frm mc-pkg-form">
        <div class="grp-t">基础设置</div>
        <div class="fr">
          <label class="req">功能开关：</label>
          <div class="ctl">
            <div class="mc-ctl-line">
              <span>开启德育点评卡办理</span>
              <span class="sw ${d.enabled ? 'on' : ''}" data-mc-switch ${editable ? 'data-mc-act="toggleSwitch"' : ''} role="switch" aria-checked="${d.enabled ? 'true' : 'false'}"></span>
            </div>
          </div>
        </div>

        <div class="fr">
          <label class="req">免费赠送张数：</label>
          <div class="ctl">
            <div class="mc-ctl-line">
              <span class="mc-pkg-inline-sep">RFID点评卡免费赠送上限</span>
              <input class="ipt mc-pkg-num" type="text" inputmode="numeric" data-mc-int="zero" data-mc-field="rfidFreeLimit" value="${E(d.rfidFreeLimit ?? 100)}" ${dis}>
              <span class="mc-pkg-inline-sep">张，二维码点评卡免费赠送上限</span>
              <input class="ipt mc-pkg-num" type="text" inputmode="numeric" data-mc-int="zero" data-mc-field="qrFreeLimit" value="${E(d.qrFreeLimit ?? 100)}" ${dis}>
              <span class="mc-pkg-inline-sep">张　｜　赠送周期：<b>终身</b></span>
            </div>
            ${errs.freeLimit ? `<div class="mc-ctl-err">${E(errs.freeLimit)}</div>` : ''}
          </div>
        </div>

        <div class="fr">
          <label class="req">起订数量：</label>
          <div class="ctl">
            <div class="mc-ctl-line">
              <span class="mc-pkg-inline-sep">每种点评卡默认单次</span>
              <input class="ipt mc-pkg-num" type="text" inputmode="numeric" data-mc-int="pos" data-mc-field="paidDefault" value="${E(d.paidDefault ?? 500)}" ${dis}>
              <span class="mc-pkg-inline-sep">张，单次最少购买</span>
              <input class="ipt mc-pkg-num" type="text" inputmode="numeric" data-mc-int="pos" data-mc-field="paidMin" value="${E(d.paidMin ?? 300)}" ${dis}>
              <span class="mc-pkg-inline-sep">张，单次最多购买</span>
              <input class="ipt mc-pkg-num" type="text" inputmode="numeric" data-mc-int="pos" data-mc-field="paidMax" value="${E(d.paidMax ?? 100000)}" ${dis}>
              <span class="mc-pkg-inline-sep">张</span>
            </div>
            ${errs.moq ? `<div class="mc-ctl-err">${E(errs.moq)}</div>` : ''}
          </div>
        </div>

        <div class="fr">
          <label class="req">办理时间：</label>
          <div class="ctl">
            <div class="mc-ctl-line">
              <span class="mc-pkg-inline-sep">允许办理德育点评卡的起始时间为每月</span>
              <select class="sel mc-pkg-day-sel" data-no-combo="1" data-mc-field="startDay" ${dis}>${dayOptions(d.startDay)}</select>
              <span class="mc-pkg-inline-sep">至</span>
              <select class="sel mc-pkg-day-sel" data-no-combo="1" data-mc-field="endDay" ${dis}>${dayOptions(d.endDay)}</select>
            </div>
            ${errs.date ? `<div class="mc-ctl-err">${E(errs.date)}</div>` : ''}
          </div>
        </div>

        <div class="grp-t">点评卡套餐</div>
        ${editable ? `<div class="toolbar" style="display:flex;align-items:center;gap:12px;margin-bottom:10px">
          <button type="button" class="btn pri sm" data-mc-act="pkgAdd">新增套餐</button>
        </div>` : ''}
        ${errs.packages ? `<div class="mc-ctl-err" style="margin-bottom:8px">${E(errs.packages)}</div>` : ''}
        <div class="mc-pkg-table-wrap">${tableHtml}</div>
      </div>
    </div>`;
}

function applyChosenModelToDraft(draft, model) {
  const mName = model ? normCardText(model.modelName) : '';
  const autoName = model ? `【${mName}】德育点评卡` : '';
  draft.productId = model ? model.id : '';
  draft.category = model ? normCat(model.category) : '';
  draft.modelName = mName;
  draft.name = autoName;
  draft._autoName = autoName;
  draft.preview = null;
  draft.files = { vector: null };
}

function pullPkgModalValues() {
  const p = MC.pkgDraft;
  if (!p || !layer) return;
  const nameEl = layer.querySelector('[data-mc-pkg="name"]');
  const priceEl = layer.querySelector('[data-mc-pkg="price"]');
  if (nameEl) p.name = nameEl.value;
  if (priceEl) p.price = priceEl.value;
}

function agentPkgPriceHint(p) {
  const model = productById(p.productId);
  const ag = currentAgent();
  if (!model || !ag) return '';
  const range = C.priceRange ? C.priceRange(model, ag) : { min: Number(model.supplyPrice || 0), max: Number(model.maxPrice || 9999.99) };
  if (!Number.isFinite(range.min)) return '';
  return `<span class="channel-price-hint" style="display:block;font-size:12px;color:var(--t3);margin-top:6px">渠道价 ¥${range.min.toFixed(2)}　最高销售价 ¥${Number(range.max).toFixed(2)}</span>`;
}

function openPkgModal(editIndex = null, triggerEl = null) {
  if (!guardMoralPkgAction(triggerEl)) return;
  pullConfigForm();
  const candidates = candidateMoralProducts();
  if (editIndex === null && !candidates.length) {
    return error('当前代理商账号尚未获得任何德育点评卡类产品授权，请联系运营后台在「代理商账号 → 产品授权」中开通');
  }
  MC.pkgIndex = editIndex;
  if (editIndex === null) {
    MC.pkgDraft = {
      packageId: uid('mcpkg'),
      productId: '',
      category: '',
      modelName: '',
      name: '',
      price: '',
      _autoName: '',
      preview: null,
      files: { vector: null },
    };
  } else {
    MC.pkgDraft = structuredClone(MC.configDraft.packages[editIndex]);
    delete MC.pkgDraft.gradeMode;
    delete MC.pkgDraft.grades;
    MC.pkgDraft._autoName = '';
    const sc = currentSchoolAccount();
    const m = productById(MC.pkgDraft.productId);
    if (m) {
      MC.pkgDraft.category = normCat(m.category);
      MC.pkgDraft.modelName = normCardText(m.modelName);
      if (MC.pkgDraft.price === undefined || MC.pkgDraft.price === '') {
        const ag = currentAgent();
        const range = (ag && C.priceRange) ? C.priceRange(m, ag) : { min: 0 };
        MC.pkgDraft.price = Number.isFinite(range.min) ? range.min.toFixed(2) : '';
      }
    }
    normalizePkgFiles(MC.pkgDraft, sc?.name, MC.pkgDraft.modelName);
  }
  renderPkgModal();
}

function renderPkgModal() {
  const p = MC.pkgDraft;
  if (!p) return;
  const candidates = candidateMoralProducts();
  const st = pkgModelState(p);

  const rfidModel = candidates.find(m => normCat(m.category) === 'RFID点评卡' && m.status === '启用') || candidates.find(m => normCat(m.category) === 'RFID点评卡');
  const qrModel = candidates.find(m => normCat(m.category) === '二维码点评卡' && m.status === '启用') || candidates.find(m => normCat(m.category) === '二维码点评卡');
  const flatOpts = [
    rfidModel ? { model: rfidModel, label: 'RFID点评卡' } : null,
    qrModel ? { model: qrModel, label: '二维码点评卡' } : null,
  ].filter(Boolean).map(({ model, label }) => {
    const stopNote = model.status !== '启用' ? '（已停用）' : '';
    return `<option value="${E(model.id)}" ${p.productId === model.id ? 'selected' : ''}>${E(label + stopNote)}</option>`;
  }).join('');

  const legacyOpt = p.productId && !candidates.some(x => x.id === p.productId)
    ? `<option value="${E(p.productId)}" selected disabled>${E(normCat(st.model?.category || p.category || p.productId))}（${E(st.issues.join('、') || '未授权')}）</option>`
    : '';

  const isEditMode = MC.pkgIndex !== null;
  const autoCategory = normCat(st.model?.category || p.category || '');
  const pickerHtml = `<div class="package-style-select-row">
    <label class="req" for="mc-pkg-product-select">点评卡款式：</label>
    <select id="mc-pkg-product-select" class="sel mc-pkg-style-select" data-no-combo="1" data-mc-product-select ${isEditMode ? 'disabled' : ''}>
      <option value="" disabled hidden ${!p.productId ? 'selected' : ''}>请选择点评卡款式</option>
      ${legacyOpt}
      ${flatOpts}
    </select>
  </div>`;

  const historicalWarning = st.model && !candidates.some(x => x.id === st.model.id)
    ? `<p class="mc-ctl-err" style="margin:6px 0">当前套餐绑定款式「${E(normCardText(st.model.modelName))}」（${st.issues.join('、') || '未授权'}），不可保存。</p>`
    : '';

  const selectedCols = ['点评卡款式', '套餐名称', '销售单价（元/张）'];
  const selectedLabel = p.productId
    ? `${E(autoCategory || normCardText(st.model ? st.model.modelName : (p.modelName || '未知款式')))}${st.badgeHtml}`
    : '<span class="tip">未选择</span>';
  const selectedRow = [
    selectedLabel,
    `<input class="ipt" data-mc-pkg="name" maxlength="30" value="${E(p.name || '')}" placeholder="请输入套餐名称（1～30字）">`,
    `<div><input class="ipt" data-mc-pkg="price" inputmode="decimal" value="${E(p.price ?? '')}" placeholder="请输入销售单价">${agentPkgPriceHint(p)}</div>`,
  ];

  const previewImg = p.preview?.url
    ? `<span class="mc-pkg-card-thumb" style="width:120px;height:76px"><img src="${E(p.preview.url)}" alt="产品样式预览"></span>`
    : `<span class="mc-pkg-card-thumb" style="width:120px;height:76px;color:var(--t3);font-size:12px">待上传样式</span>`;

  const vecFile = p.files?.vector || null;
  const body = `<div class="package-original-body">
    <div class="package-section-title">选择款式</div>
    ${pickerHtml}
    ${historicalWarning}

    <div class="package-section-title">套餐信息</div>
    ${gridTable(selectedCols, [selectedRow])}

    <div class="package-preview-row">
      <span class="req">产品样式图</span>
      <div class="mc-pkg-preview-ctl">
        <div style="display:flex;align-items:flex-start;flex-wrap:wrap;gap:10px">
          ${previewImg}
          <label class="btn">${p.preview ? '更换图片' : '上传图片'}<input type="file" data-mc-upload="preview" accept=".jpg,.jpeg,.png,image/jpeg,image/png" hidden></label>
        </div>
        <div class="mc-ctl-tip">支持 JPG、JPEG、PNG 格式，单张不超过 10 MB，按 85.5mm × 54mm 预览。</div>
      </div>
    </div>

    <div class="package-section-title">制作版式</div>
    <div class="package-vector-panel">
      <p style="margin:0 0 10px">制作版式 <span class="tip">支持 PDF 格式，单份不超过 20 MB（正反面矢量合成同一份 PDF）。</span></p>
      <div class="package-vector-card">
        <div class="package-vector-title">
          <span>标准点评卡版式（85.5mm × 54mm）</span>
          <span class="package-current">必传</span>
        </div>
        <div class="package-vector-file">
          <span>${E(vecFile?.name || '暂未上传制作版式')}${vecFile?.size ? ` <small class="tip">(${E(vecFile.size)})</small>` : ''}</span>
          <span class="mc-pkg-vec-actions">
            <label class="lk">${vecFile ? '更换' : '上传'}<input type="file" data-mc-upload="pdf" accept=".pdf,application/pdf" hidden></label>
            ${vecFile ? `<button type="button" class="lk" data-mc-act="vecPreview">查看文件</button>` : ''}
          </span>
        </div>
      </div>
    </div>
  </div>`;

  modal(MC.pkgIndex === null ? '新增德育点评卡套餐' : '编辑德育点评卡套餐', body, [
    ['取消', 'mc:pkgCancel'],
    ['确定', 'mc:pkgSave', true],
  ], 2);
  const dlgEl = layer?.querySelector('.dlg');
  if (dlgEl) dlgEl.classList.add('package-original-dialog', 'mc-pkg-dialog');
  const saveBtn = layer?.querySelector('[data-do="mc:pkgSave"]');
  if (saveBtn && MC.uploading) saveBtn.disabled = true;
  const closeBtn = layer?.querySelector('.x');
  if (closeBtn) closeBtn.dataset.do = 'mc:pkgCancel';
  if (typeof window.renderDemo === 'function' && document.getElementById('demo-pop')?.classList.contains('show')) {
    window.renderDemo();
  }
}

function openSubConfirm(title, message, onConfirm, onCancel) {
  const subMask = document.createElement('div');
  subMask.className = 'mask';
  subMask.style.zIndex = '1100';
  subMask.innerHTML = `<div class="dlg" style="width:440px">
    <div class="dh"><span style="color:var(--warn)">⚠</span>${E(title)}<span class="x" data-mc-sub-cancel>×</span></div>
    <div class="db" style="color:var(--t2);line-height:1.7">${E(message)}</div>
    <div class="df">
      <button type="button" class="btn" data-mc-sub-cancel>取消</button>
      <button type="button" class="btn pri" data-mc-sub-ok>确定</button>
    </div>
  </div>`;
  subMask.addEventListener('click', ev => {
    if (ev.target === subMask || ev.target.closest('[data-mc-sub-cancel]')) {
      subMask.remove();
      onCancel?.();
      return;
    }
    if (ev.target.closest('[data-mc-sub-ok]')) {
      subMask.remove();
      onConfirm?.();
    }
  });
  document.body.appendChild(subMask);
}

function validateSinglePackage(p, ignoreIndex = null) {
  C.reloadSnapshot?.();
  if (!p.productId) return '请选择德育点评卡款式';
  const model = productById(p.productId);
  if (!model || !isMoralCardModel(model)) return '所选德育点评卡型号不存在，请重新选择';
  if (model.status !== '启用') {
    return `所选款式「${normCardText(model.modelName)}」在产品型号管理中处于停用状态，禁止提交，请更换启用款式`;
  }
  const agent = currentAgent();
  if (!agent) return '当前代理商账号不存在或已删除';
  const authorized = (agent.authorizedProducts || []).some(a => a.productId === model.id);
  if (!authorized) {
    return `所选款式「${normCardText(model.modelName)}」未向当前代理商授权，禁止提交`;
  }
  const name = String(p.name || '').trim();
  if (!name) return '请输入套餐名称';
  if (name.length > 30) return '套餐名称限30字';
  const dup = (MC.configDraft?.packages || []).some((item, idx) => idx !== ignoreIndex && String(item.name || '').trim() === name);
  if (dup) return '套餐名称已存在';

  const rawPrice = String(p.price ?? '').trim();
  if (rawPrice === '' || !/^\d+(\.\d{1,2})?$/.test(rawPrice)) {
    return '请输入有效的销售单价（非负数字，最多保留 2 位小数）';
  }
  const sale = Number(rawPrice);
  const range = C.priceRange ? C.priceRange(model, agent) : { min: Number(model.supplyPrice || 0), max: Number(model.maxPrice || 9999.99) };
  if (Number.isFinite(range.min) && sale < range.min) {
    return `销售单价（¥${sale.toFixed(2)}）不能低于渠道价（¥${range.min.toFixed(2)}）`;
  }
  if (Number.isFinite(range.max) && sale > range.max) {
    return `销售单价（¥${sale.toFixed(2)}）不能高于最高销售价（¥${range.max.toFixed(2)}）`;
  }

  if (!p.preview?.url) return '请上传产品样式图';
  if (!p.files?.vector?.name) return '请上传制作版式 PDF';
  return '';
}

function commitPkgModal(triggerEl = null) {
  if (MC.uploading) return;
  if (!guardMoralPkgAction(triggerEl)) return;
  if (!isAgentIdentityReady()) return error('代理商主体身份尚未加载就绪，暂不可提交');
  const sc = currentSchoolAccount();
  if (!isSchoolOwnedByCurrentAgent(sc)) return error('该学校已解除本代理商归属，无法保存套餐');
  pullPkgModalValues();
  const p = MC.pkgDraft;
  const problem = validateSinglePackage(p, MC.pkgIndex);
  if (problem) return error(problem);
  p.name = String(p.name).trim();
  p.price = Number(p.price || 0).toFixed(2);
  const model = productById(p.productId);
  if (model) {
    p.category = normCat(model.category);
    p.modelName = normCardText(model.modelName);
    model.referenced = true;
  }
  delete p._autoName;
  delete p.gradeMode;
  delete p.grades;
  if (MC.pkgIndex === null) MC.configDraft.packages.push(structuredClone(p));
  else MC.configDraft.packages[MC.pkgIndex] = structuredClone(p);
  delete MC.fieldErrors.packages;
  MC.pkgDraft = null;
  MC.pkgIndex = null;
  closeLayer();
  render();
  toast('套餐已暂存，点击右上角「保存」正式生效');
}

function validateAndSaveConfig(triggerEl = null) {
  if (!guardMoralPkgAction(triggerEl)) return;
  if (!isAgentIdentityReady()) return error('代理商主体身份尚未加载就绪，暂不可保存');
  pullConfigForm();
  C.reloadSnapshot?.();
  const d = MC.configDraft;
  const sc = currentSchoolAccount();
  const ag = currentAgent();
  if (!sc || !ag) return error('当前学校账号或代理商不存在');
  if (!isSchoolOwnedByCurrentAgent(sc)) {
    if (triggerEl) { triggerEl.disabled = true; triggerEl.classList.add('is-perm-disabled'); }
    return error('该学校已解除本代理商管辖归属，无法保存套餐配置');
  }

  const latestStore = loadStore();
  const curKey = schoolKeyOf(ag.id, sc);
  const latestSaved = latestStore[curKey] || (sc.name ? latestStore[`SCHOOL_NAME:${sc.name}`] : null);
  if (MC.openedUpdatedAt && latestSaved?.updatedAt && latestSaved.updatedAt !== MC.openedUpdatedAt) {
    MC.openedUpdatedAt = latestSaved.updatedAt;
    return error('套餐已更新');
  }

  MC.fieldErrors = {};
  const checkRawNonNegInt = (v, max) => {
    const raw = String(v ?? '').trim();
    if (!raw || !/^(?:0|[1-9]\d*)$/.test(raw)) return false;
    const n = Number(raw);
    return Number.isSafeInteger(n) && n >= 0 && n <= max;
  };
  const checkRawPosInt = (v, min, max) => {
    if (window.ZXHMoralCrossHub?.validateRawPositiveInt) {
      return window.ZXHMoralCrossHub.validateRawPositiveInt(v, min, max, '数量').ok;
    }
    const raw = String(v ?? '').trim();
    if (!raw || !/^[1-9]\d*$/.test(raw)) return false;
    const n = Number(raw);
    return Number.isSafeInteger(n) && n >= min && n <= max;
  };

  if (!checkRawNonNegInt(d.rfidFreeLimit, 1000000) || !checkRawNonNegInt(d.qrFreeLimit, 1000000)) {
    MC.fieldErrors.freeLimit = 'RFID点评卡与二维码点评卡免费赠送上限均须为 0～1,000,000 的整数（不可含小数、负数或非数字字符）';
  }
  if (!checkRawPosInt(d.paidDefault, 1, 10000000) || !checkRawPosInt(d.paidMin, 1, 10000000) || !checkRawPosInt(d.paidMax, 1, 10000000)) {
    MC.fieldErrors.moq = '起订数量各项均须为大于等于 1 的正整数（不可含小数、负数或非数字字符）';
  } else {
    const minN = Number(String(d.paidMin).trim());
    const defN = Number(String(d.paidDefault).trim());
    const maxN = Number(String(d.paidMax).trim());
    if (minN > maxN) {
      MC.fieldErrors.moq = '单次最少购买张数不能大于单次最多购买张数';
    } else if (defN < minN || defN > maxN) {
      MC.fieldErrors.moq = `每种点评卡默认单次张数须不少于单次最少购买数（${minN}张）且不超过单次最多购买数（${maxN}张）`;
    }
  }
  if (Number(d.startDay) > Number(d.endDay)) {
    MC.fieldErrors.date = '办理起始日期不能晚于结束日期';
  }
  if (d.enabled && !(d.packages || []).length) {
    MC.fieldErrors.packages = '开启德育点评卡办理时，请至少新增 1 个点评卡套餐';
  }
  if (Object.keys(MC.fieldErrors).length) {
    render();
    return;
  }

  d.rfidFreeLimit = Number(String(d.rfidFreeLimit).trim());
  d.qrFreeLimit = Number(String(d.qrFreeLimit).trim());
  d.paidDefault = Number(String(d.paidDefault).trim());
  d.paidMin = Number(String(d.paidMin).trim());
  d.paidMax = Number(String(d.paidMax).trim());

  for (let i = 0; i < (d.packages || []).length; i++) {
    const pkg = d.packages[i];
    delete pkg.price;
    delete pkg.gradeMode;
    delete pkg.grades;
    const problem = validateSinglePackage(pkg, i);
    if (problem) {
      MC.fieldErrors.packages = `套餐「${pkg.name || i + 1}」校验未通过：${problem}`;
      render();
      return error(MC.fieldErrors.packages);
    }
  }

  d.schemaV = SCHEMA_VERSION;
  d.updatedAt = C.stamp ? C.stamp() : (window.ZXHMoralCrossHub?.nowStr?.() || '2026-12-22 10:00:00');
  writeSchoolConfigToStore(latestStore, ag, sc, d);
  if (!saveStore(latestStore)) return error('保存失败，浏览器本地存储空间不足');
  C.persist?.();
  MC.openedUpdatedAt = d.updatedAt;
  MC.baseline = JSON.stringify(d);
  if (typeof window.logDemo === 'function') {
    window.logDemo(
      '德育点评卡套餐',
      sc.name,
      `配置德育点评卡套餐：状态=${d.enabled ? '开启' : '关闭'}；RFID免费上限=${d.rfidFreeLimit}张；二维码免费上限=${d.qrFreeLimit}张；起订数量=默认${d.paidDefault}/最少${d.paidMin}/最多${d.paidMax}张；办理窗口=每月${d.startDay}日至${d.endDay}日；有效套餐=${d.packages.length}个（${d.packages.map(x => x.name).join('、') || '无'}）`
    );
  }
  toast('德育点评卡套餐保存成功');
  render();
}

function leaveMoralPkgPage(force = false) {
  const go = () => {
    MC.configDraft = null;
    MC.pkgDraft = null;
    MC.fieldErrors = {};
    MC.forceEmpty = false;
    MC.simRevoked = false;
    closeLayer();
    openPage('agentSchoolAccount');
  };
  if (!force && isDirty()) {
    ask('存在未保存的德育点评卡套餐配置，是否放弃修改并返回学校账号列表？', go, '未保存提醒');
  } else {
    go();
  }
}

function previewVectorPdf() {
  const p = MC.pkgDraft;
  const fObj = p?.files?.vector;
  if (!fObj) return;
  const model = productById(p.productId);
  const sc = currentSchoolAccount();
  const mName = normCardText(model?.modelName || '德育点评卡');
  const cat = normCat(model?.category);
  const html = `<div class="mc-pkg-pdf-preview">
    <div style="font-size:13px;color:var(--t2);margin-bottom:6px">文件名称：<b>${E(fObj.name)}</b>　｜　规格：<b>85.5mm × 54mm（含正反双面版式）</b></div>
    <div class="mc-pkg-pdf-dual">
      <div class="mc-pkg-pdf-card">
        <div style="font-size:12px;color:#165dff;font-weight:600">${E(mName)} · 正面版式</div>
        <div style="font-size:15px;font-weight:700;color:#1d2129">${E(p.name || '德育点评卡')}</div>
        <div style="font-size:11.5px;color:#64748b">${E(sc?.name || '学校名称')} + 校徽标识 + 正面主视觉</div>
      </div>
      <div class="mc-pkg-pdf-card">
        <div style="font-size:12px;color:#00b42a;font-weight:600">${E(mName)} · 反面版式</div>
        <div style="font-size:15px;font-weight:700;color:#1d2129">85.5mm × 54mm</div>
        <div style="font-size:11.5px;color:#64748b">${cat === 'RFID点评卡' ? 'RFID感应区说明与刷卡规范' : '德育评价二维码区与扫码规范'}</div>
      </div>
    </div>
    <div class="tip">正反双面印刷矢量版式预览</div>
  </div>`;
  const subMask = document.createElement('div');
  subMask.className = 'mask';
  subMask.style.zIndex = '1100';
  subMask.innerHTML = `<div class="dlg" style="width:580px"><div class="dh">矢量文件预览<span class="x" data-mc-subclose>×</span></div><div class="db">${html}</div><div class="df"><button type="button" class="btn pri" data-mc-subclose>关闭预览</button></div></div>`;
  subMask.addEventListener('click', ev => {
    if (ev.target === subMask || ev.target.closest('[data-mc-subclose]')) subMask.remove();
  });
  document.body.appendChild(subMask);
}

// 供演示说明面板调用的快捷模拟动作（已从真实业务弹窗中移除）
function fillDemoAsset(kind) {
  if (state.active !== 'agentMoralCardPackage') return toast('请先进入「德育点评卡套餐」页面');
  if (!MC.pkgDraft) {
    openPkgModal(null);
    if (!MC.pkgDraft) return;
  }
  pullPkgModalValues();
  const candidates = candidateMoralProducts();
  if (!MC.pkgDraft.productId && candidates.length) {
    const firstEnabled = candidates.find(m => m.status === '启用') || candidates[0];
    if (firstEnabled) {
      const prevName = String(MC.pkgDraft.name || '').trim();
      MC.pkgDraft.productId = firstEnabled.id;
      MC.pkgDraft.category = normCat(firstEnabled.category);
      MC.pkgDraft.modelName = normCardText(firstEnabled.modelName);
      if (!prevName) {
        MC.pkgDraft.name = `【${MC.pkgDraft.modelName}】德育点评卡`;
        MC.pkgDraft._autoName = MC.pkgDraft.name;
      }
    }
  }
  const m = productById(MC.pkgDraft.productId);
  const sc = currentSchoolAccount();
  const mName = normCardText(m?.modelName || MC.pkgDraft.modelName || '德育点评卡');
  const cat = normCat(m?.category || MC.pkgDraft.category || 'RFID点评卡');
  if (kind === 'preview' || kind === 'both') {
    MC.pkgDraft.preview = {
      name: `${sc?.name || '学校'}_${mName}_样式图.png`,
      url: makeCardSvgDataUri(mName, cat, cat === '二维码点评卡' ? '#00b42a' : '#165dff'),
    };
  }
  if (kind === 'pdf' || kind === 'both') {
    MC.pkgDraft.files.vector = {
      name: `${sc?.name || '学校'}_${mName}_正反面矢量印刷稿_85.5x54mm.pdf`,
      size: '1.62 MB',
    };
  }
  renderPkgModal();
  toast(kind === 'preview' ? '已填入标准样卡图（演示）' : kind === 'pdf' ? '已填入标准印刷PDF（演示）' : '已填入标准样卡图与印刷PDF（演示）');
}

P.agentMoralCardPackage = { t: '德育点评卡套餐', parent: 'agentSchoolAccount', type: 'agentMoralCardPackage' };
CUSTOM.agentMoralCardPackage = () => renderMoralPkgPage();

C.openAgentSchoolMoralPkg = function (agentId, memberId, accountId) {
  C.reloadSnapshot?.();
  C.completeMoralCardCatalogSamples?.();
  const idx = M.school.findIndex(s => s.id === accountId && !s.deleted);
  const sc = idx >= 0 ? M.school[idx] : null;
  if (!sc) return error('学校账号不存在或已删除，请刷新列表');
  const master = DB.schools.find(s => s.id === sc.masterSchoolId);
  if (!master || master.currentAgentId !== agentId) return error('只能配置本代理商合作学校的德育点评卡套餐');
  if (!T.canSchool(agentId, memberId, idx)) return error('当前账号无权操作该学校');

  MC.agentId = agentId;
  MC.memberId = memberId || '';
  MC.accountId = sc.id;
  MC.schoolIndex = idx;
  MC.fieldErrors = {};
  MC.forceEmpty = false;
  MC.simRevoked = false;

  const ag = currentAgent();
  const store = loadStore();
  const key = schoolKeyOf(agentId, sc);
  const saved = store[key] || (sc.name ? store[`SCHOOL_NAME:${sc.name}`] : null);
  const draft = migrateDraftToV4(structuredClone(saved || buildDefaultSchoolConfig(ag, sc, key)), sc);
  if (!saved) {
    writeSchoolConfigToStore(store, ag, sc, draft);
    saveStore(store);
  }
  MC.openedUpdatedAt = draft.updatedAt || '';
  MC.configDraft = draft;
  MC.baseline = JSON.stringify(draft);
  closeLayer();
  openPage('agentMoralCardPackage');
};

C.hasMoralPkgChanges = () => state.active === 'agentMoralCardPackage' && isDirty();
C.clearMoralPkgDraft = () => {
  MC.configDraft = null;
  MC.pkgDraft = null;
  MC.fieldErrors = {};
  MC.forceEmpty = false;
  MC.simRevoked = false;
};

// 暴露给 channel 演示说明面板
window.ZxhMoralPkgDemo = {
  isActive: () => state.active === 'agentMoralCardPackage',
  isModalOpen: () => !!MC.pkgDraft,
  isForceEmpty: () => !!MC.forceEmpty,
  isSimRevoked: () => !!MC.simRevoked,
  fillSamplePreview: () => fillDemoAsset('preview'),
  fillSamplePdf: () => fillDemoAsset('pdf'),
  fillBothAssets: () => fillDemoAsset('both'),
  toggleForceEmpty: () => {
    if (state.active !== 'agentMoralCardPackage') return;
    pullConfigForm();
    MC.forceEmpty = !MC.forceEmpty;
    render();
    toast(MC.forceEmpty ? '已切换为空表演示态（保留表头 + 暂无对应数据）' : '已恢复套餐列表数据');
  },
  toggleSimRevoke: () => {
    if (state.active !== 'agentMoralCardPackage') return;
    MC.simRevoked = !MC.simRevoked;
    if (!MC.simRevoked) {
      render();
      if (MC.pkgDraft) renderPkgModal();
      toast('已恢复「德育点评卡套餐」操作权限');
    } else {
      toast('已模拟平台动态收回权限：请点击页面「保存 / 新增套餐 / 编辑」或弹窗「确定」验证置灰拦截');
    }
  },
};

window.addEventListener('click', ev => {
  const doBtn = ev.target.closest('[data-do^="mc:"]');
  if (doBtn) {
    ev.preventDefault();
    ev.stopImmediatePropagation();
    const act = doBtn.dataset.do.slice(3);
    if (act === 'pkgCancel') {
      MC.pkgDraft = null;
      MC.pkgIndex = null;
      closeLayer();
    } else if (act === 'pkgSave') {
      commitPkgModal(doBtn);
    }
    return;
  }

  const el = ev.target.closest('[data-mc-act]');
  if (!el) return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  if (el.disabled) return;
  const [act, arg] = el.dataset.mcAct.split(':');
  switch (act) {
    case 'back':
      leaveMoralPkgPage(false);
      break;
    case 'backForce':
      leaveMoralPkgPage(true);
      break;
    case 'toggleSwitch':
      if (!guardMoralPkgAction(el)) return;
      el.classList.toggle('on');
      el.setAttribute('aria-checked', el.classList.contains('on') ? 'true' : 'false');
      pullConfigForm();
      break;
    case 'saveConfig':
      validateAndSaveConfig(el);
      break;
    case 'pkgAdd':
      openPkgModal(null, el);
      break;
    case 'pkgEdit':
      openPkgModal(Number(arg), el);
      break;
    case 'pkgDelete': {
      if (!guardMoralPkgAction(el)) return;
      pullConfigForm();
      const idx = Number(arg);
      const target = MC.configDraft?.packages?.[idx];
      if (!target) return;
      ask(`确认删除点评卡套餐「${target.name}」吗？删除后需点击页面右上角「保存」正式生效。`, () => {
        MC.configDraft.packages.splice(idx, 1);
        render();
        toast('已移除该套餐');
      }, '删除套餐');
      break;
    }
    case 'vecPreview':
      previewVectorPdf();
      break;
  }
}, true);

window.addEventListener('change', ev => {
  const el = ev.target;
  if (el.hasAttribute('data-mc-product-select') && MC.pkgDraft) {
    ev.preventDefault();
    ev.stopImmediatePropagation();
    pullPkgModalValues();
    const p = MC.pkgDraft;
    const nextVal = el.value;
    if (nextVal === (p.productId || '')) return;
    const nextModel = nextVal ? productById(nextVal) : null;
    if (nextVal && !nextModel) return;

    const curName = String(p.name || '').trim();
    const hasCustomName = curName !== '' && curName !== String(p._autoName || '');
    const hasPreview = !!p.preview?.url;
    const hasPdf = !!p.files?.vector?.name;
    const needConfirm = hasCustomName || hasPreview || hasPdf;

    if (!needConfirm) {
      applyChosenModelToDraft(p, nextModel);
      renderPkgModal();
      return;
    }

    openSubConfirm(
      '切换款式确认',
      '确认切换款式吗？填写的内容将清空。',
      () => {
        applyChosenModelToDraft(p, nextModel);
        renderPkgModal();
      },
      () => {
        el.value = p.productId || '';
      }
    );
    return;
  }

  if (el.dataset.mcUpload && MC.pkgDraft) {
    const file = el.files?.[0];
    const uploadKind = el.dataset.mcUpload;
    el.value = '';
    if (!file) return;
    pullPkgModalValues();

    const setModalUploading = flag => {
      MC.uploading = flag;
      const saveBtn = layer?.querySelector('[data-do="mc:pkgSave"]');
      if (saveBtn) saveBtn.disabled = flag;
    };

    const verifyAndDecodeImage = srcUrl => new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        if (!img.naturalWidth || !img.naturalHeight) {
          resolve({ ok: false });
          return;
        }
        if (file.size > 1500 * 1024) {
          try {
            const maxW = 512;
            const scale = Math.min(1, maxW / img.naturalWidth);
            const cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(img.naturalWidth * scale));
            cv.height = Math.max(1, Math.round(img.naturalHeight * scale));
            const ctx2d = cv.getContext('2d');
            ctx2d.drawImage(img, 0, 0, cv.width, cv.height);
            resolve({ ok: true, persistUrl: cv.toDataURL('image/jpeg', 0.86) });
            return;
          } catch {}
        }
        resolve({ ok: true, persistUrl: srcUrl });
      };
      img.onerror = () => resolve({ ok: false });
      img.src = srcUrl;
    });

    if (uploadKind === 'preview') {
      const ext = String(file.name || '').split('.').pop().toLowerCase();
      if (file.size <= 0) return error('文件为空或已损坏，请上传有效的 JPG/PNG 图片');
      if (!['jpg', 'jpeg', 'png'].includes(ext)) return error('文件为空或已损坏，请上传有效的 JPG/PNG 图片');
      if (file.size > 10 * 1024 * 1024) return error('图片不能超过10 MB');
      setModalUploading(true);
      const validator = window.ZXHMoralCrossHub?.validateUploadFileBinary;
      Promise.resolve(validator ? validator(file, 'IMAGE') : null).then(async res => {
        if (!res || !res.ok) {
          setModalUploading(false);
          return error(file.size > 10 * 1024 * 1024 ? '图片不能超过10 MB' : '文件为空或已损坏，请上传有效的 JPG/PNG 图片');
        }
        const decoded = await verifyAndDecodeImage(res.dataUrl);
        setModalUploading(false);
        if (!decoded.ok) {
          return error('文件为空或已损坏，请上传有效的 JPG/PNG 图片');
        }
        if (!MC.pkgDraft) return;
        MC.pkgDraft.preview = {
          name: file.name,
          size: (file.size / 1024 / 1024).toFixed(2) + ' MB',
          url: decoded.persistUrl,
        };
        renderPkgModal();
      }).catch(() => {
        setModalUploading(false);
        error('文件为空或已损坏，请上传有效的 JPG/PNG 图片');
      });
    } else if (uploadKind === 'pdf') {
      const ext = String(file.name || '').split('.').pop().toLowerCase();
      if (file.size <= 0) return error('文件为空或格式无效，请上传有效的 PDF 印刷版式');
      if (ext !== 'pdf') return error('文件为空或格式无效，请上传有效的 PDF 印刷版式');
      if (file.size > 20 * 1024 * 1024) return error('PDF不能超过20 MB');
      setModalUploading(true);
      const validator = window.ZXHMoralCrossHub?.validateUploadFileBinary;
      Promise.resolve(validator ? validator(file, 'PDF') : null).then(res => {
        setModalUploading(false);
        if (!res || !res.ok) {
          return error(file.size > 20 * 1024 * 1024 ? 'PDF不能超过20 MB' : '文件为空或格式无效，请上传有效的 PDF 印刷版式');
        }
        if (!MC.pkgDraft) return;
        const mb = (file.size / 1024 / 1024).toFixed(2) + ' MB';
        MC.pkgDraft.files.vector = { name: file.name, size: mb };
        renderPkgModal();
      }).catch(() => {
        setModalUploading(false);
        error('文件为空或格式无效，请上传有效的 PDF 印刷版式');
      });
    }
  }
}, true);
