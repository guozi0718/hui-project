import { Channel as C, S as DB, M, Rules as R, uid } from './channel-store.js?v=20261123-customer-owner-filter-r2';

const PKG_STORAGE_KEY = 'zxh_phase2_moral_card_packages_v3';
const SCHEMA_VERSION = 8;
const LEGACY_CARD_WORD = '\u79ef\u5206\u5361';
const E = esc;
const normCatWord = cat => String(cat ?? '').replaceAll(LEGACY_CARD_WORD, '点评卡');
const isRfidCat = cat => normCatWord(cat) === 'RFID点评卡';
const isQrCat = cat => normCatWord(cat) === '二维码点评卡';
const dispMoralCat = cat => isRfidCat(cat) ? 'RFID点评卡' : isQrCat(cat) ? '二维码点评卡' : (normCatWord(cat) || '德育点评卡');
const moralCatRank = cat => isQrCat(cat) ? 1 : isRfidCat(cat) ? 2 : 9;
const formatModelDisplay = model => {
  if (!model) return '未知款式';
  if (R.Product.formatProductDisplayName) return R.Product.formatProductDisplayName(model);
  const code = String(model.modelCode ?? '').trim();
  const name = normCatWord(model.modelName).trim();
  if (!code) return name || '未知款式';
  if (!name) return code;
  return name.toUpperCase().startsWith(code.toUpperCase()) ? name : `${code} ${name}`;
};

function makeCardSvgDataUri(title, category, accent = '#165dff') {
  const badge = isRfidCat(category) ? 'RFID · 13.56MHz' : 'QR · 扫码点评';
  const bg2 = isRfidCat(category) ? '#e8f3ff' : '#e8ffea';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="162" viewBox="0 0 256 162">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>
    <rect x="3" y="3" width="250" height="156" rx="14" fill="url(#g)" stroke="${accent}" stroke-width="2.5"/>
    <rect x="16" y="16" width="88" height="22" rx="11" fill="${accent}" opacity="0.12"/>
    <text x="60" y="31" font-family="Microsoft YaHei, sans-serif" font-size="10.5" font-weight="700" fill="${accent}" text-anchor="middle">${badge}</text>
    <text x="20" y="72" font-family="Microsoft YaHei, sans-serif" font-size="15" font-weight="700" fill="#1d2129">${String(title || '德育点评卡').slice(0, 11)}</text>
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

function resolveSchoolAgent(sc) {
  if (!sc) return null;
  const master = DB.schools.find(s => s.id === sc.masterSchoolId);
  if (master?.currentAgentId) {
    return DB.agents.find(a => a.id === master.currentAgentId && !a.deleted) || null;
  }
  return null;
}

function effectiveAgentForContext() {
  if (MC.ownerType === 'AGENT') return currentOwner();
  return resolveSchoolAgent(currentOwner());
}

function normalizePkgFiles(pkg, ownerLabel, modelName) {
  pkg.files ||= {};
  if (!pkg.files.vector) {
    if (pkg.files.front || pkg.files.back) {
      pkg.files.vector = {
        name: `${ownerLabel || '通用'}_${modelName || '德育点评卡'}_正反面矢量版式_85.5x54mm.pdf`,
        size: '1.62 MB',
      };
    } else {
      pkg.files.vector = null;
    }
  }
  delete pkg.files.front;
  delete pkg.files.back;
}

function defaultSeedPackagesForOwner(ownerType, ownerObj) {
  const moralModels = DB.products.filter(isMoralCardModel);
  const qr = moralModels.find(m => isQrCat(m.category) && m.status === '启用') || moralModels.find(m => isQrCat(m.category));
  const rfid = moralModels.find(m => isRfidCat(m.category) && m.status === '启用') || moralModels.find(m => isRfidCat(m.category));
  const chosen = [];
  if (ownerType === 'AGENT') {
    const authIds = new Set((ownerObj?.authorizedProducts || []).map(a => a.productId));
    [qr, rfid].forEach(m => {
      if (m && authIds.has(m.id)) chosen.push(m);
    });
  } else {
    [qr, rfid].forEach(m => { if (m) chosen.push(m); });
  }
  const ownerLabel = ownerType === 'AGENT' ? (ownerObj?.agentName || '渠道通用') : (ownerObj?.name || '直营学校');
  return chosen.map((m, idx) => {
    let priceStr = '0.00';
    if (ownerType === 'AGENT') {
      const range = C.priceRange(m, ownerObj);
      const suggested = Number.isFinite(range.min)
        ? Math.min(Number(m.maxPrice || range.min + 3), Number((range.min + 2.5).toFixed(2)))
        : Number(m.supplyPrice || 3);
      priceStr = suggested.toFixed(2);
    }
    const catName = dispMoralCat(m.category);
    const dispLabel = formatModelDisplay(m);
    return {
      packageId: `mcpkg-${ownerType.toLowerCase()}-${ownerObj?.id || idx}-${idx + 1}`,
      productId: m.id,
      category: catName,
      modelCode: m.modelCode || '',
      modelName: m.modelName,
      name: dispLabel,
      price: '0.00',
      preview: {
        name: `${ownerLabel}_${m.modelName}_样式图.png`,
        url: makeCardSvgDataUri(m.modelName, m.category, isRfidCat(m.category) ? '#165dff' : '#00b42a'),
      },
      files: {
        vector: { name: `${ownerLabel}_${m.modelName}_正反面矢量版式_85.5x54mm.pdf`, size: '1.62 MB' },
      },
    };
  });
}

function buildDefaultConfig(ownerType, ownerObj, key) {
  return {
    schemaV: SCHEMA_VERSION,
    ownerKey: key,
    ownerType,
    ownerId: ownerObj?.id || '',
    ownerName: ownerType === 'AGENT' ? (ownerObj?.agentName || '') : (ownerObj?.name || ''),
    enabled: true,
    revision: 0,
    paidDefault: 500,
    paidMin: 300,
    paidMax: 100000,
    startDay: 1,
    endDay: 31,
    updatedAt: C.stamp ? C.stamp() : '2026-12-14 09:30:00',
    packages: defaultSeedPackagesForOwner(ownerType, ownerObj),
  };
}

function migrateConfigRecord(cfg) {
  if (!cfg || typeof cfg !== 'object') return false;
  let changed = false;
  if (cfg.schemaV !== SCHEMA_VERSION) {
    if (cfg.paidDefault === 100 && cfg.paidMin === 20 && cfg.paidMax === 5000) {
      cfg.paidDefault = 500;
      cfg.paidMin = 300;
      cfg.paidMax = 100000;
    } else {
      cfg.paidDefault = Number.isInteger(Number(cfg.paidDefault)) && Number(cfg.paidDefault) > 0 ? Number(cfg.paidDefault) : 500;
      cfg.paidMin = Number.isInteger(Number(cfg.paidMin)) && Number(cfg.paidMin) > 0 ? Number(cfg.paidMin) : 300;
      cfg.paidMax = Number.isInteger(Number(cfg.paidMax)) && Number(cfg.paidMax) > 0 ? Number(cfg.paidMax) : 100000;
    }
    delete cfg.rfidFreeLimit;
    delete cfg.qrFreeLimit;
    delete cfg.freeLimit;
    delete cfg.freeMinQty;
    cfg.packages = (cfg.packages || []).filter(p => !['product-mc-rfid-2', 'product-mc-qr-2'].includes(p.productId));
    cfg.packages.forEach(p => {
      const m = productById(p.productId);
      if (m) {
        p.category = dispMoralCat(m.category);
        p.modelName = m.modelName;
      }
      if (typeof p.name === 'string') p.name = p.name.replaceAll(LEGACY_CARD_WORD, '点评卡');
      delete p.gradeMode;
      delete p.grades;
      normalizePkgFiles(p, cfg.ownerName, m?.modelName);
    });
    cfg.packages.sort((a, b) => {
      const rank = item => isQrCat(item.category) ? 1 : isRfidCat(item.category) ? 2 : 9;
      return rank(a) - rank(b);
    });
    cfg.schemaV = SCHEMA_VERSION;
    changed = true;
  }
  return changed;
}

function loadStore() {
  let map = {};
  try {
    map = JSON.parse(localStorage.getItem(PKG_STORAGE_KEY) || '{}') || {};
  } catch {
    map = {};
  }
  let changed = false;
  Object.values(map).forEach(cfg => {
    if (migrateConfigRecord(cfg)) changed = true;
  });
  (DB.agents || []).filter(a => !a.deleted).forEach(ag => {
    const k = `AGENT:${ag.id}`;
    if (!map[k]) {
      map[k] = buildDefaultConfig('AGENT', ag, k);
      changed = true;
    }
  });
  (M.school || []).slice(0, 6).forEach((sc, idx) => {
    if (!sc || sc.deleted) return;
    const isDirect = (window.ZxhChannel?.schoolOwnershipLabel?.(sc) || '公司直营') === '公司直营';
    if (!isDirect) return;
    const k = `SCHOOL:${sc.id || idx}`;
    if (!map[k]) {
      map[k] = buildDefaultConfig('SCHOOL', sc, k);
      changed = true;
    }
  });
  if (changed) {
    try { localStorage.setItem(PKG_STORAGE_KEY, JSON.stringify(map)); } catch {}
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

const MC = {
  ownerType: 'SCHOOL',
  ownerId: '',
  schoolIndex: 0,
  baseRevision: 0,
  openedAgentId: '',
  configDraft: null,
  baseline: '',
  fieldErrors: {},
  pkgIndex: null,
  pkgDraft: null,
  forceEmpty: false,
};

function currentOwner() {
  if (MC.ownerType === 'AGENT') {
    return DB.agents.find(a => a.id === MC.ownerId && !a.deleted) || null;
  }
  return M.school[MC.schoolIndex] || null;
}

function ownerKeyOf(ownerType, ownerObj, schoolIndex = 0) {
  return ownerType === 'AGENT' ? `AGENT:${ownerObj?.id}` : `SCHOOL:${ownerObj?.id || schoolIndex}`;
}

// 代理模式：所属代理商已授权且启用的全部点评卡款式；直营模式：产品型号管理中全部启用的点评卡款式（二维码点评卡在前、RFID点评卡在后）
function candidateMoralProducts() {
  const allEnabledMoral = DB.products
    .filter(p => isMoralCardModel(p) && p.status === '启用')
    .sort((a, b) => (moralCatRank(a.category) - moralCatRank(b.category)) || String(a.modelCode || '').localeCompare(String(b.modelCode || '')));
  const agent = effectiveAgentForContext();
  if (agent) {
    const authIds = new Set((agent.authorizedProducts || []).map(a => a.productId));
    return allEnabledMoral.filter(p => authIds.has(p.id));
  }
  return allEnabledMoral;
}

function pkgModelState(pkg) {
  const model = productById(pkg.productId);
  const issues = [];
  if (!model) issues.push('型号不存在');
  else if (model.status !== '启用') issues.push('已停用');
  const agent = effectiveAgentForContext();
  if (agent) {
    const authorized = (agent.authorizedProducts || []).some(a => a.productId === pkg.productId);
    if (!authorized) issues.push('未授权');
  }
  return {
    model,
    disabled: issues.length > 0,
    issues,
    badgeHtml: issues.map(t => ` <span class="tag gr">${E(t)}</span>`).join(''),
  };
}

function agentChannelRange(model) {
  const agent = effectiveAgentForContext();
  if (!model || !agent) return { min: 0, max: Number(model?.maxPrice || 9999) };
  return C.priceRange(model, agent);
}

function formatPackageRefPrice(pkg) {
  const model = productById(pkg.productId);
  if (!model) return '--';
  const agent = effectiveAgentForContext();
  if (agent) {
    const range = agentChannelRange(model);
    return Number.isFinite(range.min) ? `¥${range.min.toFixed(2)}` : '--';
  }
  const base = Number(model.supplyPrice);
  return Number.isFinite(base) ? `¥${base.toFixed(2)}` : '--';
}

function formatChannelPrice(pkg) {
  const agent = effectiveAgentForContext();
  if (!agent) return '--';
  const model = productById(pkg.productId);
  if (!model) return '--';
  const range = agentChannelRange(model);
  return Number.isFinite(range.min) ? `¥${range.min.toFixed(2)}` : '待完善';
}

function formatMaxPrice(pkg) {
  const model = productById(pkg.productId);
  if (!model) return '--';
  if (effectiveAgentForContext()) {
    const range = agentChannelRange(model);
    if (Number.isFinite(Number(range.max))) return `¥${Number(range.max).toFixed(2)}`;
  }
  return Number.isFinite(Number(model.maxPrice)) ? `¥${Number(model.maxPrice).toFixed(2)}` : '待完善';
}

function parseStrictRawInt(raw, allowZero = false) {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: false, raw: s };
  const pattern = allowZero ? /^(0|[1-9]\d*)$/ : /^[1-9]\d*$/;
  if (!pattern.test(s)) return { ok: false, raw: s };
  const num = Number(s);
  if (!Number.isSafeInteger(num)) return { ok: false, raw: s };
  return { ok: true, value: num, raw: s };
}

function isDirty() {
  if (!MC.configDraft) return false;
  pullConfigForm();
  return JSON.stringify(MC.configDraft) !== MC.baseline;
}

function pullConfigForm() {
  const root = document.querySelector('.mc-pkg-form');
  if (!root || !MC.configDraft) return;
  const d = MC.configDraft;
  const sw = root.querySelector('[data-mc-switch]');
  if (sw) d.enabled = sw.classList.contains('on');
  const readRawIntField = (attr, allowZero = false) => {
    const el = root.querySelector(`[data-mc-field="${attr}"]`);
    if (!el) return d[attr];
    const parsed = parseStrictRawInt(el.value, allowZero);
    return parsed.ok ? parsed.value : String(el.value ?? '').trim();
  };
  d.paidDefault = readRawIntField('paidDefault', false);
  d.paidMin = readRawIntField('paidMin', false);
  d.paidMax = readRawIntField('paidMax', false);
  d.startDay = Number(root.querySelector('[data-mc-field="startDay"]')?.value || d.startDay || 1);
  d.endDay = Number(root.querySelector('[data-mc-field="endDay"]')?.value || d.endDay || 31);
}

function renderMoralPkgPage() {
  const owner = currentOwner();
  if (!owner || !MC.configDraft) {
    return `<div class="empty">请从「学校账号」列表操作列的「德育点评卡套餐」按钮进入。</div>`;
  }
  const d = MC.configDraft;
  const errs = MC.fieldErrors || {};
  const schoolAgent = resolveSchoolAgent(owner);
  const levelLabel = schoolAgent
    ? `归属代理商：${schoolAgent.agentName}`
    : '公司直营';
  const ownerDesc = `${schoolAgent ? '代理学校' : '直营学校'}：${owner.name}（${levelLabel}）`;
  const dayOptions = selected => Array.from({ length: 31 }, (_, i) => i + 1)
    .map(n => `<option value="${n}" ${Number(selected) === n ? 'selected' : ''}>${n}日</option>`).join('');

  const priceColTitle = schoolAgent ? '代理商渠道价（元/张）' : '产品基准价（元/张）';
  const cols = ['套餐名称', '产品类别', '点评卡款式', priceColTitle, '操作'];

  const list = MC.forceEmpty ? [] : (d.packages || []);
  const rows = list.map((p, idx) => {
    const st = pkgModelState(p);
    const cat = dispMoralCat(st.model?.category || p.category);
    const modelLabel = E(st.model ? formatModelDisplay(st.model) : (p.modelName || '未知款式')) + st.badgeHtml;
    const priceCell = `<div style="text-align:right;font-variant-numeric:tabular-nums;font-weight:500">${E(formatPackageRefPrice(p))}</div>`;
    const ops = `<button type="button" class="lk" data-mc-act="pkgEdit:${idx}">编辑</button>` +
      `<button type="button" class="lk red" data-mc-act="pkgDelete:${idx}">删除</button>`;
    return [E(p.name), E(cat), modelLabel, priceCell, ops];
  });

  const tableHtml = rows.length
    ? gridTable(cols, rows)
    : `<div class="tw"><table><thead><tr>${cols.map(c => `<th>${E(c)}</th>`).join('')}</tr></thead><tbody><tr><td colspan="${cols.length}" style="text-align:center;color:var(--t3);padding:28px 0">暂无对应数据</td></tr></tbody></table></div>`;

  return `<div class="backbar">
      <button type="button" class="btn page-back" data-mc-act="back">← 返回</button>
      <span class="sep"></span>
      <h3>德育点评卡套餐</h3>
      <span class="mc-pkg-owner-pill">${E(ownerDesc)}</span>
      <div class="r">
        <button type="button" class="btn" data-mc-act="back">取消</button>
        <button type="button" class="btn pri" data-mc-act="saveConfig">保存</button>
      </div>
    </div>
    <div class="mc-pkg-page" data-mc-pkg-page="${E(MC.ownerType)}">
    <div class="frm mc-pkg-form">
      <div class="grp-t">基础设置</div>
      <div class="fr">
        <label class="req">功能开关：</label>
        <div class="ctl">
          <div class="mc-ctl-line">
            <span>开启德育点评卡办理</span>
            <span class="sw ${d.enabled ? 'on' : ''}" data-mc-switch data-mc-act="toggleSwitch" role="switch" aria-checked="${d.enabled ? 'true' : 'false'}"></span>
          </div>
          <div class="mc-ctl-tip">关闭后不可新发起德育点评卡采购或申领，已进入生产的批次不受影响</div>
        </div>
      </div>

      <div class="fr">
        <label class="req">单次定制张数：</label>
        <div class="ctl">
          <div class="mc-ctl-line">
            <span class="mc-pkg-inline-sep">每种点评卡默认单次</span>
            <input class="ipt mc-pkg-num" type="text" inputmode="numeric" data-mc-int="pos" data-mc-field="paidDefault" value="${E(d.paidDefault ?? 500)}">
            <span class="mc-pkg-inline-sep">张，单次最少定制</span>
            <input class="ipt mc-pkg-num" type="text" inputmode="numeric" data-mc-int="pos" data-mc-field="paidMin" value="${E(d.paidMin ?? 300)}">
            <span class="mc-pkg-inline-sep">张，单次最多定制</span>
            <input class="ipt mc-pkg-num" type="text" inputmode="numeric" data-mc-int="pos" data-mc-field="paidMax" value="${E(d.paidMax ?? 100000)}">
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
            <select class="sel mc-pkg-day-sel" data-no-combo="1" data-mc-field="startDay">${dayOptions(d.startDay)}</select>
            <span class="mc-pkg-inline-sep">至</span>
            <select class="sel mc-pkg-day-sel" data-no-combo="1" data-mc-field="endDay">${dayOptions(d.endDay)}</select>
          </div>
          ${errs.date ? `<div class="mc-ctl-err">${E(errs.date)}</div>` : ''}
        </div>
      </div>

      <div class="grp-t">点评卡套餐</div>
      <div class="toolbar" style="display:flex;align-items:center;gap:12px;margin-bottom:10px">
        <button type="button" class="btn pri sm" data-mc-act="pkgAdd">新增套餐</button>
      </div>
      ${errs.packages ? `<div class="mc-ctl-err" style="margin-bottom:8px">${E(errs.packages)}</div>` : ''}
      <div class="mc-pkg-table-wrap">${tableHtml}</div>
    </div>
  </div>`;
}

function applyChosenModelToDraft(draft, model) {
  const catLabel = model ? dispMoralCat(model.category) : '';
  const dispLabel = model ? formatModelDisplay(model) : '';
  draft.productId = model ? model.id : '';
  draft.category = catLabel;
  draft.modelCode = model ? (model.modelCode || '') : '';
  draft.modelName = model ? model.modelName : '';
  draft.name = dispLabel;
  draft.defaultAutoName = dispLabel;
  draft.price = '0.00';
  draft.preview = null;
  draft.files = { vector: null };
}

function hasPkgFilledContent(p) {
  if (!p) return false;
  return Boolean(String(p.name || '').trim()) || Boolean(p.preview?.url) || Boolean(p.files?.vector?.name);
}

function openSubConfirm(title, message, onConfirm, onCancel, confirmText = '确定') {
  const subMask = document.createElement('div');
  subMask.className = 'mask';
  subMask.style.zIndex = '1100';
  subMask.innerHTML = `<div class="dlg" style="width:440px">
    <div class="dh"><span style="color:var(--warn)">⚠</span>${E(title)}<span class="x" data-mc-sub-cancel>×</span></div>
    <div class="db" style="color:var(--t2);line-height:1.7">${E(message)}</div>
    <div class="df">
      <button type="button" class="btn" data-mc-sub-cancel>取消</button>
      <button type="button" class="btn pri" data-mc-sub-ok>${E(confirmText)}</button>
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

function pullPkgModalValues() {
  const p = MC.pkgDraft;
  if (!p || !layer) return;
  const nameEl = layer.querySelector('[data-mc-pkg="name"]');
  const priceEl = layer.querySelector('[data-mc-pkg="price"]');
  if (nameEl) p.name = nameEl.value;
  if (priceEl) p.price = priceEl.value;
}

function priceHintHtml(p) {
  const model = productById(p.productId);
  if (!model) return '';
  if (!effectiveAgentForContext()) {
    return `<span class="channel-price-hint">最高销售价 ¥${Number(model.maxPrice || 0).toFixed(2)}</span>`;
  }
  const range = agentChannelRange(model);
  if (!Number.isFinite(range.min)) {
    return '<div class="mc-ctl-err">当前代理商等级系数待完善，请联系运管检查代理等级策略</div>';
  }
  return `<span class="channel-price-hint">渠道价 ¥${range.min.toFixed(2)}　最高销售价 ¥${Number(range.max).toFixed(2)}</span>`;
}

function openPkgModal(editIndex = null) {
  pullConfigForm();
  const candidates = candidateMoralProducts();
  if (editIndex === null && !candidates.length) {
    return error(MC.ownerType === 'AGENT'
      ? '当前代理商未获授权任何德育点评卡款式，请先在「代理商账号 → 产品授权」中授权德育点评卡类产品'
      : '产品型号管理中暂无德育点评卡款式，请先新增型号');
  }
  MC.pkgIndex = editIndex;
  if (editIndex === null) {
    MC.pkgDraft = {
      packageId: uid('mcpkg'),
      productId: '',
      category: '',
      modelCode: '',
      modelName: '',
      name: '',
      defaultAutoName: '',
      price: '0.00',
      preview: null,
      files: { vector: null },
    };
    const defaultQr = candidates.find(m => isQrCat(m.category));
    const defaultRfid = candidates.find(m => isRfidCat(m.category));
    const defaultFirst = defaultQr || defaultRfid || null;
    if (defaultFirst) {
      applyChosenModelToDraft(MC.pkgDraft, defaultFirst);
    }
  } else {
    MC.pkgDraft = structuredClone(MC.configDraft.packages[editIndex]);
    const owner = currentOwner();
    const m = productById(MC.pkgDraft.productId);
    MC.pkgDraft.defaultAutoName = m ? formatModelDisplay(m) : '';
    delete MC.pkgDraft.gradeMode;
    delete MC.pkgDraft.grades;
    normalizePkgFiles(MC.pkgDraft, owner?.name, m?.modelName);
  }
  renderPkgModal();
}

function renderPkgModal() {
  const p = MC.pkgDraft;
  if (!p) return;
  const candidates = candidateMoralProducts();
  const groups = ['二维码点评卡', 'RFID点评卡'];
  const pickerHtml = groups.map(category => {
    const items = candidates.filter(m => dispMoralCat(m.category) === category);
    const radios = items.length
      ? items.map(model => `<label class="chk"><input type="radio" name="mc-product" data-mc-product value="${E(model.id)}" ${p.productId === model.id ? 'checked' : ''}>${E(formatModelDisplay(model))}</label>`).join('')
      : '<span class="tip">暂无可选型号</span>';
    return `<div class="package-style-options"><span class="req">${E(category)}：</span>${radios}</div>`;
  }).join('');

  const st = pkgModelState(p);
  const historicalWarning = p.productId && st.model && !candidates.some(x => x.id === st.model.id)
    ? `<p class="mc-ctl-err" style="margin:6px 0">当前套餐绑定历史款式「${E(formatModelDisplay(st.model))}」（${st.issues.join('、') || '未授权'}），提交保存将被拦截，请重新选择有效款式。</p>`
    : '';

  const isAgentSchool = Boolean(effectiveAgentForContext());
  const selectedCols = ['点评卡款式', '套餐名称', isAgentSchool ? '代理商渠道价（元/张）' : '产品基准价（元/张）'];
  const refPriceTxt = p.productId ? formatPackageRefPrice(p) : '--';
  const selectedRow = [
    `${E(p.productId && st.model ? formatModelDisplay(st.model) : (p.modelName || '未选择'))}${p.productId ? st.badgeHtml : ''}`,
    `<input class="ipt" data-mc-pkg="name" value="${E(p.name || '')}" placeholder="请输入套餐名称（1-30字）">`,
    `<div style="text-align:right;font-variant-numeric:tabular-nums;font-weight:500;color:${refPriceTxt === '--' ? 'var(--t3)' : 'var(--t1)'}">${E(refPriceTxt)}</div>`,
  ];

  const previewImg = p.preview?.url
    ? `<span class="mc-pkg-card-thumb" style="width:120px;height:76px"><img src="${E(p.preview.url)}" alt="产品样式预览"></span>`
    : `<span class="mc-pkg-card-thumb" style="width:120px;height:76px;color:var(--t3);font-size:12px">待上传样式</span>`;

  const vecFile = p.files?.vector || null;
  const body = `<div class="package-original-body">
    <div class="package-section-title">选择款式</div>
    ${pickerHtml}
    ${historicalWarning}

    <div class="package-section-title">已选款式</div>
    ${gridTable(selectedCols, [selectedRow])}

    <div class="package-preview-row">
      <span class="req">产品样式图</span>
      <div class="mc-pkg-preview-ctl">
        <div style="display:flex;align-items:flex-start;flex-wrap:wrap;gap:10px">
          ${previewImg}
          <label class="btn">${p.preview ? '更换图片' : '上传图片'}<input type="file" data-mc-upload="preview" accept=".jpg,.jpeg,.png,image/jpeg,image/png" hidden></label>
        </div>
        <div class="mc-ctl-tip">支持 JPG、JPEG、PNG 格式图片，单张大小不超过 10MB，限一张；建议按 85.5mm:54mm 标准卡比例上传样式图。</div>
      </div>
    </div>

    <div class="package-section-title">矢量文件</div>
    <div class="package-vector-panel">
      <p style="margin:0 0 10px">矢量文件 <span class="tip">请上传点评卡印刷制作 PDF，单文件不超过 20MB。</span></p>
      <div class="package-vector-card">
        <div class="package-vector-title">
          <span>标准点评卡版式（85.5mm × 54mm）</span>
          <span class="package-current">当前必传</span>
          <span class="mc-pkg-vector-meta">版面要求：PDF 文件需单页包含正面与反面印刷版式内容</span>
        </div>
        <div class="package-vector-file">
          <span>${E(vecFile?.name || '暂未上传矢量文件')}${vecFile?.size ? ` <small class="tip">(${E(vecFile.size)})</small>` : ''}</span>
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
  const closeBtn = layer?.querySelector('.x');
  if (closeBtn) closeBtn.dataset.do = 'mc:pkgCancel';
}

function validateSinglePackage(p, ignoreIndex = null) {
  C.reloadSnapshot?.();
  if (!p.productId) return '请选择德育点评卡款式';
  const model = productById(p.productId);
  if (!model || !isMoralCardModel(model)) return '所选德育点评卡型号不存在，请重新选择';
  if (model.status !== '启用') {
    return `所选款式「${model.modelName}」在产品型号管理中处于停用状态，禁止提交，请更换启用款式`;
  }
  const agent = effectiveAgentForContext();
  if (agent) {
    const authorized = (agent.authorizedProducts || []).some(a => a.productId === model.id);
    if (!authorized) {
      return `所选款式「${model.modelName}」未向所属代理商授权，禁止提交`;
    }
  }
  const name = String(p.name || '').trim();
  if (!name) return '请输入套餐名称';
  if (name.length > 30) return '套餐名称不能超过 30 个字符';
  const dup = (MC.configDraft?.packages || []).some((item, idx) => idx !== ignoreIndex && String(item.name || '').trim() === name);
  if (dup) return `套餐名称「${name}」已存在，请勿重复`;

  if (MC.ownerType === 'AGENT') {
    const rawPrice = String(p.price ?? '').trim();
    if (rawPrice === '' || !/^\d+(\.\d{1,2})?$/.test(rawPrice)) {
      return '请输入有效的销售单价（非负数字，最多保留 2 位小数）';
    }
    const sale = Number(rawPrice);
    if (agent) {
      const range = agentChannelRange(model);
      if (!Number.isFinite(range.min)) return '当前代理等级价格折扣异常，无法校验渠道价';
      if (range.min < 0.01) return '当前折后渠道价不足 ¥0.01，请先调整产品基准价或代理等级折扣';
      if (range.min > range.max) return '当前渠道价高于最高销售价，请先在产品型号或代理等级策略中调整价格';
      if (sale < range.min) return `销售单价（¥${sale.toFixed(2)}）不能低于渠道价（¥${range.min.toFixed(2)}）`;
      if (Number.isFinite(range.max) && sale > range.max) {
        return `销售单价（¥${sale.toFixed(2)}）不能高于最高销售价（¥${range.max.toFixed(2)}）`;
      }
    } else {
      const maxPrice = Number(model.maxPrice);
      if (sale < 0) return '销售单价不能小于 0';
      if (Number.isFinite(maxPrice) && sale > maxPrice) {
        return `销售单价（¥${sale.toFixed(2)}）不能高于最高销售价（¥${maxPrice.toFixed(2)}）`;
      }
    }
  }
  if (!p.preview?.url) return '请上传产品样式图';
  if (!p.files?.vector?.name) return '请上传包含正反面版式的 PDF 矢量文件';
  return '';
}

function commitPkgModal() {
  pullPkgModalValues();
  const p = MC.pkgDraft;
  const problem = validateSinglePackage(p, MC.pkgIndex);
  if (problem) return error(problem);
  p.name = String(p.name).trim();
  p.price = MC.ownerType === 'AGENT' ? Number(p.price || 0).toFixed(2) : '0.00';
  if (MC.pkgIndex === null) MC.configDraft.packages.push(structuredClone(p));
  else MC.configDraft.packages[MC.pkgIndex] = structuredClone(p);
  delete MC.fieldErrors.packages;
  const model = productById(p.productId);
  if (model) {
    p.category = model.category;
    p.modelName = model.modelName;
    model.referenced = true;
  }
  MC.pkgDraft = null;
  MC.pkgIndex = null;
  closeLayer();
  render();
  toast('套餐已暂存，点击右上角「保存」生效');
}

function validateAndSaveConfig() {
  pullConfigForm();
  C.reloadSnapshot?.();
  const d = MC.configDraft;
  const owner = currentOwner();
  if (!owner) return error('当前配置归属主体不存在或已删除');

  MC.fieldErrors = {};
  const checkStrictInt = (v, min, max) => {
    const p = parseStrictRawInt(v, min === 0);
    return p.ok && p.value >= min && p.value <= max ? p.value : null;
  };
  const pDef = checkStrictInt(d.paidDefault, 1, 10000000);
  const pMin = checkStrictInt(d.paidMin, 1, 10000000);
  const pMax = checkStrictInt(d.paidMax, 1, 10000000);
  delete d.rfidFreeLimit;
  delete d.qrFreeLimit;

  if (pDef === null || pMin === null || pMax === null) {
    MC.fieldErrors.moq = '单次定制张数各项均须填写 1～10,000,000 的正整数（不支持小数或负号）';
  } else if (pMin > pMax) {
    MC.fieldErrors.moq = '单次最少定制张数不能大于单次最多定制张数';
  } else if (pDef < pMin || pDef > pMax) {
    MC.fieldErrors.moq = `每种点评卡默认单次张数须不少于单次最少定制数（${pMin}张）且不超过单次最多定制数（${pMax}张）`;
  } else {
    d.paidDefault = pDef;
    d.paidMin = pMin;
    d.paidMax = pMax;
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

  const store = loadStore();
  const key = ownerKeyOf('SCHOOL', owner, MC.schoolIndex);
  const liveAgent = resolveSchoolAgent(owner);
  const latestSaved = store[key]
    || (owner.masterSchoolId ? store[`SCHOOL_MASTER:${owner.masterSchoolId}`] : null)
    || (owner.name ? store[`SCHOOL_NAME:${owner.name}`] : null);
  if ((liveAgent?.id || '') !== MC.openedAgentId || Number(latestSaved?.revision || 0) !== Number(MC.baseRevision || 0)) {
    return error('配置已被其他人员更新或合作代理商已变更，请重新进入德育点评卡套餐后修改；本次未覆盖最新内容');
  }

  for (let i = 0; i < (d.packages || []).length; i++) {
    const pkg = d.packages[i];
    const problem = validateSinglePackage(pkg, i);
    if (problem) {
      MC.fieldErrors.packages = `套餐「${pkg.name || i + 1}」校验未通过：${problem}`;
      render();
      return error(MC.fieldErrors.packages);
    }
  }

  d.schemaV = SCHEMA_VERSION;
  d.revision = Number(latestSaved?.revision || MC.baseRevision || 0) + 1;
  d.updatedAt = C.stamp ? C.stamp() : '2026-12-14 10:00:00';
  d.ownerKey = key;
  d.ownerType = 'SCHOOL';
  d.ownerId = owner.id || '';
  d.masterSchoolId = owner.masterSchoolId || '';
  d.ownerName = owner.name;
  d.agentId = liveAgent?.id || '';
  d.agentName = liveAgent?.agentName || '';
  store[key] = structuredClone(d);
  if (owner.name) store[`SCHOOL_NAME:${owner.name}`] = structuredClone(d);
  if (owner.masterSchoolId) store[`SCHOOL_MASTER:${owner.masterSchoolId}`] = structuredClone(d);
  if (liveAgent?.id) store[`AGENT_SCHOOL:${liveAgent.id}:${owner.id}`] = structuredClone(d);
  if (!saveStore(store)) return error('保存失败，浏览器本地存储空间不足');
  C.persist?.();
  MC.baseRevision = d.revision;
  MC.baseline = JSON.stringify(d);
  if (typeof window.logDemo === 'function') {
    window.logDemo(
      '配置德育点评卡套餐',
      d.ownerName,
      `主体类型：${liveAgent ? '代理学校' : '直营学校'}；状态：${d.enabled ? '开启' : '关闭'}；单次定制张数：默认${d.paidDefault}/最少${d.paidMin}/最多${d.paidMax}张；办理时间：每月${d.startDay}日至${d.endDay}日；有效套餐：${d.packages.length}个`
    );
  }
  toast('德育点评卡套餐保存成功');
  render();
}

function leaveMoralPkgPage() {
  const targetPage = MC.ownerType === 'AGENT' ? 'agentManagement' : 'schoolManagement';
  const go = () => {
    MC.configDraft = null;
    MC.pkgDraft = null;
    MC.fieldErrors = {};
    closeLayer();
    openPage(targetPage);
  };
  if (isDirty()) {
    ask('存在未保存的德育点评卡套餐配置，是否放弃修改并返回？', go, '未保存提醒');
  } else {
    go();
  }
}

function previewVectorPdf() {
  const p = MC.pkgDraft;
  const fObj = p?.files?.vector;
  if (!fObj) return;
  const model = productById(p.productId);
  const html = `<div class="mc-pkg-pdf-preview">
    <div style="font-size:13px;color:var(--t2);margin-bottom:6px">文件名称：<b>${E(fObj.name)}</b>　｜　规格：<b>85.5mm × 54mm（含正反双面版式）</b></div>
    <div class="mc-pkg-pdf-dual">
      <div class="mc-pkg-pdf-card">
        <div style="font-size:12px;color:#165dff;font-weight:600">${E(model?.modelName || '德育点评卡')} · 正面版式</div>
        <div style="font-size:15px;font-weight:700;color:#1d2129">${E(p.name || '德育点评卡')}</div>
        <div style="font-size:11.5px;color:#64748b">学校名称 + Logo + 正面主视觉</div>
      </div>
      <div class="mc-pkg-pdf-card">
        <div style="font-size:12px;color:#00b42a;font-weight:600">${E(model?.modelName || '德育点评卡')} · 反面版式</div>
        <div style="font-size:15px;font-weight:700;color:#1d2129">85.5mm × 54mm</div>
        <div style="font-size:11.5px;color:#64748b">${isRfidCat(model?.category) ? 'RFID感应区说明与使用规范' : '德育评价二维码区与使用规范'}</div>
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

P.moralCardPackageSchool = { t: '德育点评卡套餐', parent: 'schoolManagement', type: 'moralCardPackage' };
CUSTOM.moralCardPackage = () => renderMoralPkgPage();

C.openMoralPkg = function (ownerType, idOrIndex) {
  C.reloadSnapshot?.();
  MC.forceEmpty = false;
  MC.fieldErrors = {};
  if (ownerType === 'AGENT') {
    return toast('代理商账号不再单独配置德育点评卡套餐，请在「学校账号」中配置');
  }
  const idx = Number(idOrIndex);
  const sc = M.school[idx];
  if (!sc || sc.deleted) return toast('学校账号不存在或已删除，请刷新列表');
  MC.ownerType = 'SCHOOL';
  MC.schoolIndex = idx;
  MC.ownerId = sc.id;
  const store = loadStore();
  const key = ownerKeyOf('SCHOOL', sc, idx);
  const schoolAgent = resolveSchoolAgent(sc);
  MC.openedAgentId = schoolAgent?.id || '';
  const saved = store[key]
    || (sc.masterSchoolId ? store[`SCHOOL_MASTER:${sc.masterSchoolId}`] : null)
    || (sc.name ? store[`SCHOOL_NAME:${sc.name}`] : null)
    || (schoolAgent ? store[`AGENT_SCHOOL:${schoolAgent.id}:${sc.id}`] : null);
  const fallbackCfg = buildDefaultConfig('SCHOOL', sc, key);
  MC.configDraft = structuredClone(saved || fallbackCfg);
  MC.baseRevision = Number(MC.configDraft.revision || 0);
  MC.baseline = JSON.stringify(MC.configDraft);
  closeLayer();
  openPage('moralCardPackageSchool');
};

loadStore();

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
      commitPkgModal();
    }
    return;
  }

  const el = ev.target.closest('[data-mc-act]');
  if (!el) return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  const [act, arg] = el.dataset.mcAct.split(':');
  switch (act) {
    case 'back':
      leaveMoralPkgPage();
      break;
    case 'toggleSwitch':
      el.classList.toggle('on');
      el.setAttribute('aria-checked', el.classList.contains('on') ? 'true' : 'false');
      pullConfigForm();
      break;
    case 'saveConfig':
      validateAndSaveConfig();
      break;
    case 'pkgAdd':
      openPkgModal(null);
      break;
    case 'pkgEdit':
      openPkgModal(Number(arg));
      break;
    case 'pkgDelete': {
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
    case 'fillSamplePreview': {
      if (!MC.pkgDraft) return;
      pullPkgModalValues();
      const m = productById(MC.pkgDraft.productId);
      const owner = currentOwner();
      const label = MC.ownerType === 'AGENT' ? owner?.agentName : owner?.name;
      MC.pkgDraft.preview = {
        name: `${label || '样卡'}_${m?.modelName || '德育点评卡'}_样式图.png`,
        url: makeCardSvgDataUri(m?.modelName || '德育点评卡', m?.category || 'RFID点评卡', isQrCat(m?.category) ? '#00b42a' : '#165dff'),
      };
      renderPkgModal();
      break;
    }
    case 'fillSamplePdf': {
      if (!MC.pkgDraft) return;
      pullPkgModalValues();
      const m = productById(MC.pkgDraft.productId);
      MC.pkgDraft.files.vector = {
        name: `${m?.modelName || '德育点评卡'}_正反面矢量印刷稿_85.5x54mm.pdf`,
        size: '1.62 MB',
      };
      renderPkgModal();
      break;
    }
    case 'vecPreview':
      previewVectorPdf();
      break;
  }
}, true);

window.addEventListener('change', ev => {
  const el = ev.target;
  if (el.hasAttribute('data-mc-product') && MC.pkgDraft) {
    ev.preventDefault();
    ev.stopImmediatePropagation();
    pullPkgModalValues();
    const nextId = el.value;
    const nextModel = nextId ? productById(nextId) : null;
    if (nextId && !nextModel) return;
    if ((MC.pkgDraft.productId || '') === (nextId || '')) return;
    if (!hasPkgFilledContent(MC.pkgDraft)) {
      applyChosenModelToDraft(MC.pkgDraft, nextModel);
      renderPkgModal();
      return;
    }
    renderPkgModal();
    openSubConfirm(
      '切换款式确认',
      '切换款式将清空当前已填写的套餐名称、产品样式图及矢量文件，确认切换吗？',
      () => {
        applyChosenModelToDraft(MC.pkgDraft, nextModel);
        renderPkgModal();
      },
      () => {
        renderPkgModal();
      },
      '确认切换'
    );
    return;
  }
  if (el.dataset.mcUpload && MC.pkgDraft) {
    const file = el.files?.[0];
    if (!file) return;
    pullPkgModalValues();
    const kind = el.dataset.mcUpload === 'preview' ? 'IMAGE' : 'PDF';
    const maxBytes = kind === 'IMAGE' ? 10 * 1024 * 1024 : 20 * 1024 * 1024;
    const validatePromise = window.ZXHMoralCrossHub?.validateUploadFileBinary
      ? window.ZXHMoralCrossHub.validateUploadFileBinary(file, kind)
      : Promise.resolve(
          file.size <= 0
            ? { ok: false, error: '文件内容为空（0 字节），请重新选择有效文件' }
            : file.size > maxBytes
              ? { ok: false, error: kind === 'IMAGE' ? '产品样式图大小不能超过 10MB' : '单个 PDF 矢量文件不能超过 20MB' }
              : { ok: true }
        );
    validatePromise.then(res => {
      if (!res || !res.ok) {
        el.value = '';
        return error(res?.error || '文件格式或内容校验未通过');
      }
      if (!MC.pkgDraft) return;
      if (kind === 'IMAGE') {
        const reader = new FileReader();
        reader.onload = () => {
          if (!MC.pkgDraft) return;
          MC.pkgDraft.preview = { name: file.name, url: String(reader.result || ''), size: res.sizeText || '' };
          renderPkgModal();
        };
        reader.onerror = () => {
          el.value = '';
          error('图片文件读取失败，请重试');
        };
        reader.readAsDataURL(file);
      } else {
        const mb = res.sizeText || ((file.size / (1024 * 1024)).toFixed(2) + ' MB');
        MC.pkgDraft.files.vector = { name: file.name, size: mb };
        renderPkgModal();
      }
    });
  }
}, true);

window.addEventListener('input', ev => {
  const el = ev.target;
  if (el.dataset?.mcPkg === 'price' && MC.pkgDraft) {
    MC.pkgDraft.price = el.value;
  }
}, true);

window.addEventListener('message', ev => {
  if (ev.origin !== location.origin) return;
  if (ev.data?.channel === 'zxh-demo-action-v1' && ['moralCardPackageAgent', 'moralCardPackageSchool'].includes(state.active)) {
    if (ev.data.action === 'toggleEmpty') {
      MC.forceEmpty = !MC.forceEmpty;
      render();
      toast(MC.forceEmpty ? '已切换为无数据演示状态' : '已恢复正常套餐列表数据');
    } else if (ev.data.action === 'fillSamplePreview' && MC.pkgDraft) {
      pullPkgModalValues();
      const candidates = candidateMoralProducts();
      if (!MC.pkgDraft.productId && candidates.length) {
        applyChosenModelToDraft(MC.pkgDraft, candidates.find(m => m.status === '启用') || candidates[0]);
      }
      const m = productById(MC.pkgDraft.productId);
      const owner = currentOwner();
      const label = MC.ownerType === 'AGENT' ? owner?.agentName : owner?.name;
      MC.pkgDraft.preview = {
        name: `${label || '样卡'}_${m?.modelName || '德育点评卡'}_样式图.png`,
        url: makeCardSvgDataUri(m?.modelName || '德育点评卡', m?.category || 'RFID点评卡', isQrCat(m?.category) ? '#00b42a' : '#165dff'),
      };
      renderPkgModal();
      toast('已通过演示面板填入标准样卡图');
    } else if (ev.data.action === 'fillSamplePdf' && MC.pkgDraft) {
      pullPkgModalValues();
      const candidates = candidateMoralProducts();
      if (!MC.pkgDraft.productId && candidates.length) {
        applyChosenModelToDraft(MC.pkgDraft, candidates.find(m => m.status === '启用') || candidates[0]);
      }
      const m = productById(MC.pkgDraft.productId);
      MC.pkgDraft.files.vector = {
        name: `${m?.modelName || '德育点评卡'}_正反面矢量印刷稿_85.5x54mm.pdf`,
        size: '1.62 MB',
      };
      renderPkgModal();
      toast('已通过演示面板填入标准PDF矢量文件');
    } else if (ev.data.toast) {
      error(ev.data.toast);
    }
  }
});

window.ZxhMoralCardPkg = { MC, loadStore };