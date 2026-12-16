import { Channel as C, S as DB, M, Rules as R, uid } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import * as T from './channel-agent-team.js?v=20261123-contract-pages-permissions';

// 对齐运营后台「学校账号 → 德育积分卡套餐」v3 规范（代理商端按合作学校维护，去掉价格字段，实时联动德育积分卡模拟学校提单）
const PKG_STORAGE_KEY = 'zxh_phase2_moral_card_packages_v3';
const LEGACY_PKG_KEY = 'zxh_phase2_moral_card_packages_v2';
const SCHEMA_VERSION = 3;
const E = esc;
const STANDARD_GRADES = ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '初一', '初二', '初三', '高一', '高二', '高三'];

function makeCardSvgDataUri(title, category, accent = '#165dff') {
  const badge = category === 'RFID积分卡' ? 'RFID · 13.56MHz' : 'QR · 扫码点评';
  const bg2 = category === 'RFID积分卡' ? '#e8f3ff' : '#e8ffea';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="162" viewBox="0 0 256 162">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>
    <rect x="3" y="3" width="250" height="156" rx="14" fill="url(#g)" stroke="${accent}" stroke-width="2.5"/>
    <rect x="16" y="16" width="88" height="22" rx="11" fill="${accent}" opacity="0.12"/>
    <text x="60" y="31" font-family="Microsoft YaHei, sans-serif" font-size="10.5" font-weight="700" fill="${accent}" text-anchor="middle">${badge}</text>
    <text x="20" y="72" font-family="Microsoft YaHei, sans-serif" font-size="15" font-weight="700" fill="#1d2129">${String(title || '德育积分卡').slice(0, 11)}</text>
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
  return !!p && !p.deleted && R.Product.inferProductType(p.category, p.productType) === '德育积分卡类';
}

function normalizePkgFiles(pkg, schoolLabel, modelName) {
  pkg.files ||= {};
  if (!pkg.files.vector) {
    if (pkg.files.front || pkg.files.back) {
      pkg.files.vector = {
        name: `${schoolLabel || '学校'}_${modelName || '德育积分卡'}_正反面矢量版式_85.5x54mm.pdf`,
        size: '1.62 MB',
      };
    } else {
      pkg.files.vector = null;
    }
  }
  delete pkg.files.front;
  delete pkg.files.back;
}

function defaultSeedPackagesForAgentSchool(agent, schoolObj) {
  const moralModels = DB.products.filter(isMoralCardModel);
  const authIds = new Set((agent?.authorizedProducts || []).map(a => a.productId));
  const rfid = moralModels.find(m => m.category === 'RFID积分卡' && m.status === '启用' && (!authIds.size || authIds.has(m.id)));
  const qr = moralModels.find(m => m.category === '二维码积分卡' && m.status === '启用' && (!authIds.size || authIds.has(m.id)));
  const chosen = [rfid, qr].filter(Boolean);
  const schoolLabel = schoolObj?.name || '合作学校';
  return chosen.map((m, idx) => ({
    packageId: `mcpkg-agsch-${schoolObj?.id || idx}-${idx + 1}`,
    productId: m.id,
    category: m.category,
    modelName: m.modelName,
    name: `【${m.modelName}】德育积分卡`,
    preview: {
      name: `${schoolLabel}_${m.modelName}_样式图.png`,
      url: makeCardSvgDataUri(m.modelName, m.category, m.category === 'RFID积分卡' ? '#165dff' : '#00b42a'),
    },
    files: {
      vector: { name: `${schoolLabel}_${m.modelName}_正反面矢量版式_85.5x54mm.pdf`, size: '1.62 MB' },
    },
    gradeMode: '全部',
    grades: ['全部年级'],
  }));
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

function migrateDraftToV3(draft, schoolObj) {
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
    const m = productById(p.productId);
    if (m) {
      p.category = m.category;
      p.modelName = m.modelName;
    }
    normalizePkgFiles(p, schoolObj?.name, m?.modelName);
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
  fieldErrors: {},
  pkgIndex: null,
  pkgDraft: null,
  forceEmpty: false,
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

function canEditMoralPkg() {
  const portal = window.ZxhAgentPortal;
  if (portal?.mode !== 'AGENT') return true;
  return T.allowed(MC.agentId, MC.memberId, 'MORAL_PKG_UPDATE')
    || T.allowed(MC.agentId, MC.memberId, 'BADGE_ACTIVITY_UPDATE')
    || !MC.memberId;
}

function gradeChoicesForSchool() {
  const sc = currentSchoolAccount();
  if (sc && window.ZxhBase?.gradeSpecs) {
    return window.ZxhBase.gradeSpecs(sc.stages || ['小学'], sc.system || '六三制').map(g => g.name);
  }
  return [...STANDARD_GRADES];
}

// 严格仅取运营后台已授权给当前代理商账号的德育积分卡款式
function candidateMoralProducts() {
  const agent = currentAgent();
  const authIds = new Set((agent?.authorizedProducts || []).map(a => a.productId));
  return DB.products.filter(p => isMoralCardModel(p) && authIds.has(p.id));
}

function pkgModelState(pkg) {
  const model = productById(pkg.productId);
  const agent = currentAgent();
  const issues = [];
  if (!model) issues.push('型号不存在');
  else if (model.status !== '启用') issues.push('已停用');
  if (agent && !(agent.authorizedProducts || []).some(a => a.productId === pkg.productId)) {
    issues.push('未授权');
  }
  return {
    model,
    disabled: issues.length > 0,
    issues,
    badgeHtml: issues.map(t => ` <span class="tag gr">${E(t)}</span>`).join(''),
  };
}

function sanitizeIntegerString(raw, allowZero = false) {
  const digits = String(raw ?? '').replace(/[^\d]/g, '');
  if (!digits) return '';
  const trimmed = digits.replace(/^0+/, '');
  if (!trimmed) return allowZero ? '0' : '';
  return trimmed;
}

function pullConfigForm() {
  const root = document.querySelector('.mc-pkg-form');
  if (!root || !MC.configDraft) return;
  const d = MC.configDraft;
  const sw = root.querySelector('[data-mc-switch]');
  if (sw) d.enabled = sw.classList.contains('on');
  const readInt = (attr, allowZero = false) => {
    const el = root.querySelector(`[data-mc-field="${attr}"]`);
    if (!el) return d[attr];
    const clean = sanitizeIntegerString(el.value, allowZero);
    return clean === '' ? '' : Number(clean);
  };
  d.rfidFreeLimit = readInt('rfidFreeLimit', true);
  d.qrFreeLimit = readInt('qrFreeLimit', true);
  d.paidDefault = readInt('paidDefault', false);
  d.paidMin = readInt('paidMin', false);
  d.paidMax = readInt('paidMax', false);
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
    return `<div class="empty">请从「学校账号管理」列表操作列首位的「德育积分卡套餐」按钮进入。</div>`;
  }
  const d = MC.configDraft;
  const errs = MC.fieldErrors || {};
  const editable = canEditMoralPkg();
  const ownerDesc = `合作学校：${sc.name}`;
  const dayOptions = selected => Array.from({ length: 31 }, (_, i) => i + 1)
    .map(n => `<option value="${n}" ${Number(selected) === n ? 'selected' : ''}>${n}日</option>`).join('');

  // 对齐运营后台「学校账号 → 德育积分卡套餐」列表结构，按代理商端规则去掉价格字段
  const cols = ['套餐名称', '产品样式', '产品类别', '积分卡款式', '适用年级', '操作'];
  const list = MC.forceEmpty ? [] : (d.packages || []);
  const rows = list.map((p, idx) => {
    const st = pkgModelState(p);
    const cat = st.model?.category || p.category || '德育积分卡';
    const modelLabel = E(st.model?.modelName || p.modelName || '未知款式') + st.badgeHtml;
    const thumbHtml = p.preview?.url
      ? `<span class="mc-pkg-card-thumb"><img src="${E(p.preview.url)}" alt="${E(p.name)}"></span>`
      : `<span class="tip">未上传</span>`;
    const gradeText = p.gradeMode === '全部' || (p.grades || []).includes('全部年级')
      ? '全部年级'
      : E((p.grades || []).join('、') || '--');
    const ops = editable
      ? `<button type="button" class="lk" data-mc-act="pkgEdit:${idx}">编辑</button><button type="button" class="lk red" data-mc-act="pkgDelete:${idx}">删除</button>`
      : `<span class="tip">只读</span>`;
    return [E(p.name), thumbHtml, E(cat), modelLabel, gradeText, ops];
  });

  const tableHtml = rows.length
    ? gridTable(cols, rows)
    : `<div class="tw"><table><thead><tr>${cols.map(c => `<th>${E(c)}</th>`).join('')}</tr></thead><tbody><tr><td colspan="${cols.length}" style="text-align:center;color:var(--t3);padding:28px 0">暂无对应数据</td></tr></tbody></table></div>`;

  const dis = editable ? '' : 'disabled';

  // 注意：.backbar 必须保持为 .card 的直接子元素，由 layout-pages.js 统一提升为单行吸顶返回栏，杜绝重复返回栏
  return `<div class="backbar">
      <button type="button" class="btn page-back" data-mc-act="back">← 返回</button>
      <span class="sep"></span>
      <h3>德育积分卡套餐</h3>
      <span class="mc-pkg-owner-pill">${E(ownerDesc)}</span>
      <div class="r">
        <button type="button" class="btn" data-mc-act="back">取消</button>
        ${editable ? `<button type="button" class="btn pri" data-mc-act="saveConfig">保存</button>` : ''}
      </div>
    </div>
    <div class="mc-pkg-page" data-mc-pkg-page="AGENT_SCHOOL">
      <div class="frm mc-pkg-form">
        <div class="grp-t">基础设置</div>
        <div class="fr">
          <label class="req">功能开关：</label>
          <div class="ctl">
            <div class="mc-ctl-line">
              <span>开启德育积分卡办理</span>
              <span class="sw ${d.enabled ? 'on' : ''}" data-mc-switch ${editable ? 'data-mc-act="toggleSwitch"' : ''} role="switch" aria-checked="${d.enabled ? 'true' : 'false'}"></span>
            </div>
            <div class="mc-ctl-tip">关闭后不可新发起德育积分卡采购或申领，已进入生产的批次不受影响</div>
          </div>
        </div>

        <div class="fr">
          <label class="req">免费赠送张数：</label>
          <div class="ctl">
            <div class="mc-ctl-line">
              <span class="mc-pkg-inline-sep">RFID积分卡免费赠送上限</span>
              <input class="ipt mc-pkg-num" type="text" inputmode="numeric" data-mc-int="zero" data-mc-field="rfidFreeLimit" value="${E(d.rfidFreeLimit ?? 100)}" ${dis}>
              <span class="mc-pkg-inline-sep">张，二维码积分卡免费赠送上限</span>
              <input class="ipt mc-pkg-num" type="text" inputmode="numeric" data-mc-int="zero" data-mc-field="qrFreeLimit" value="${E(d.qrFreeLimit ?? 100)}" ${dis}>
              <span class="mc-pkg-inline-sep">张（填0表示无免费赠送）</span>
            </div>
            ${errs.freeLimit ? `<div class="mc-ctl-err">${E(errs.freeLimit)}</div>` : ''}
          </div>
        </div>

        <div class="fr">
          <label class="req">起订数量：</label>
          <div class="ctl">
            <div class="mc-ctl-line">
              <span class="mc-pkg-inline-sep">每种积分卡默认单次</span>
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
              <span class="mc-pkg-inline-sep">允许办理德育积分卡的起始时间为每月</span>
              <select class="sel mc-pkg-day-sel" data-no-combo="1" data-mc-field="startDay" ${dis}>${dayOptions(d.startDay)}</select>
              <span class="mc-pkg-inline-sep">至</span>
              <select class="sel mc-pkg-day-sel" data-no-combo="1" data-mc-field="endDay" ${dis}>${dayOptions(d.endDay)}</select>
            </div>
            ${errs.date ? `<div class="mc-ctl-err">${E(errs.date)}</div>` : ''}
          </div>
        </div>

        <div class="grp-t">积分卡套餐</div>
        ${editable ? `<div class="toolbar" style="display:flex;align-items:center;gap:12px;margin-bottom:10px">
          <button type="button" class="btn pri sm" data-mc-act="pkgAdd">新增套餐</button>
        </div>` : ''}
        ${errs.packages ? `<div class="mc-ctl-err" style="margin-bottom:8px">${E(errs.packages)}</div>` : ''}
        <div class="mc-pkg-table-wrap">${tableHtml}</div>
      </div>
    </div>`;
}

function applyChosenModelToDraft(draft, model) {
  draft.productId = model ? model.id : '';
  draft.category = model ? model.category : '';
  draft.modelName = model ? model.modelName : '';
  draft.name = model ? `【${model.modelName}】德育积分卡` : '';
  draft.preview = null;
  draft.files = { vector: null };
}

function pullPkgModalValues() {
  const p = MC.pkgDraft;
  if (!p || !layer) return;
  const nameEl = layer.querySelector('[data-mc-pkg="name"]');
  if (nameEl) p.name = nameEl.value;
  const gm = layer.querySelector('[name="mc-pkg-grade-mode"]:checked')?.value || p.gradeMode || '全部';
  p.gradeMode = gm;
  if (gm === '全部') {
    p.grades = ['全部年级'];
  } else {
    p.grades = [...layer.querySelectorAll('[data-mc-grade]:checked')].map(el => el.dataset.mcGrade);
  }
}

function openPkgModal(editIndex = null) {
  if (!canEditMoralPkg()) return error('当前账号未授权编辑德育积分卡套餐');
  pullConfigForm();
  const candidates = candidateMoralProducts();
  if (editIndex === null && !candidates.length) {
    return error('当前代理商账号尚未获得任何德育积分卡类产品授权，请联系运营后台在「代理商账号 → 产品授权」中开通');
  }
  MC.pkgIndex = editIndex;
  if (editIndex === null) {
    const firstEnabled = candidates.find(m => m.status === '启用') || candidates[0];
    MC.pkgDraft = {
      packageId: uid('mcpkg'),
      productId: '',
      category: '',
      modelName: '',
      name: '',
      preview: null,
      files: { vector: null },
      gradeMode: '全部',
      grades: ['全部年级'],
    };
    applyChosenModelToDraft(MC.pkgDraft, firstEnabled);
  } else {
    MC.pkgDraft = structuredClone(MC.configDraft.packages[editIndex]);
    delete MC.pkgDraft.price;
    const sc = currentSchoolAccount();
    const m = productById(MC.pkgDraft.productId);
    if (m) {
      MC.pkgDraft.category = m.category;
      MC.pkgDraft.modelName = m.modelName;
    }
    normalizePkgFiles(MC.pkgDraft, sc?.name, m?.modelName);
    MC.pkgDraft.gradeMode ||= (MC.pkgDraft.grades || []).includes('全部年级') ? '全部' : '部分';
  }
  renderPkgModal();
}

function renderPkgModal() {
  const p = MC.pkgDraft;
  if (!p) return;
  const candidates = candidateMoralProducts();
  const groups = ['RFID积分卡', '二维码积分卡'];
  const pickerHtml = groups.map(cat => {
    const items = candidates.filter(m => m.category === cat);
    return `<div class="package-style-options"><span class="req">${E(cat)}：</span>${
      items.length ? items.map(m => {
        const stopBadge = m.status !== '启用' ? ' <span class="tag gr">已停用</span>' : '';
        return `<label class="chk"><input type="radio" name="mc-pkg-product" data-mc-product="${E(m.id)}" value="${E(m.id)}" ${p.productId === m.id ? 'checked' : ''}>${E(m.modelName)}${stopBadge}</label>`;
      }).join('') : '<span class="tip">暂无可选款式</span>'
    }</div>`;
  }).join('');

  const st = pkgModelState(p);
  const historicalWarning = st.model && !candidates.some(x => x.id === st.model.id)
    ? `<p class="mc-ctl-err" style="margin:6px 0">当前套餐绑定历史款式「${E(st.model.modelName)}」（${st.issues.join('、') || '未授权'}），提交保存将被拦截，请重新选择有效款式。</p>`
    : '';

  // 代理商端学校账号德育积分卡套餐：已选款式表仅保留「积分卡款式」「套餐名称」，去掉价格字段
  const selectedCols = ['积分卡款式', '套餐名称'];
  const selectedRow = [
    `${E(st.model ? st.model.modelName : (p.modelName || '未选择'))}${st.badgeHtml}`,
    `<input class="ipt" data-mc-pkg="name" maxlength="30" value="${E(p.name || '')}" placeholder="请输入套餐名称（1-30字）">`,
  ];

  const previewImg = p.preview?.url
    ? `<span class="mc-pkg-card-thumb" style="width:120px;height:76px"><img src="${E(p.preview.url)}" alt="产品样式预览"></span>`
    : `<span class="mc-pkg-card-thumb" style="width:120px;height:76px;color:var(--t3);font-size:12px">待上传样式</span>`;

  const vecFile = p.files?.vector || null;
  const grades = gradeChoicesForSchool();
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
          <label class="btn">${p.preview ? '更换图片' : '上传图片'}<input type="file" data-mc-upload="preview" accept="image/jpeg,image/png" hidden></label>
          <button type="button" class="btn" data-mc-act="fillSamplePreview">使用标准样卡图</button>
        </div>
        <div class="mc-ctl-tip">支持 JPG、PNG 格式，单张不超过 5MB；建议按 85.5mm:54mm 比例上传带学校/品牌标识的积分卡样式图。</div>
      </div>
    </div>

    <div class="package-section-title">矢量文件</div>
    <div class="package-vector-panel">
      <p style="margin:0 0 10px">矢量文件 <span class="tip">请上传积分卡印刷制作 PDF，单文件不超过 20MB。</span></p>
      <div class="package-vector-card">
        <div class="package-vector-title">
          <span>标准积分卡版式（85.5mm × 54mm）</span>
          <span class="package-current">当前必传</span>
          <span class="mc-pkg-vector-meta">版面要求：同一 PDF 文件内需包含正面与反面印刷版式内容</span>
        </div>
        <div class="package-vector-file">
          <span>${E(vecFile?.name || '暂未上传矢量文件')}${vecFile?.size ? ` <small class="tip">(${E(vecFile.size)})</small>` : ''}</span>
          <span class="mc-pkg-vec-actions">
            <button type="button" class="lk mc-demo-lk" data-mc-act="fillSamplePdf">填入标准PDF</button>
            <label class="lk">${vecFile ? '更换' : '上传'}<input type="file" data-mc-upload="pdf" accept=".pdf,application/pdf" hidden></label>
            ${vecFile ? `<button type="button" class="lk" data-mc-act="vecPreview">查看文件</button>` : ''}
          </span>
        </div>
      </div>
    </div>

    <div class="package-grade-mode">
      <span class="req">适用年级：</span>
      ${['全部', '部分'].map(m => `<label class="chk"><input type="radio" name="mc-pkg-grade-mode" value="${m}" data-mc-grade-mode ${p.gradeMode === m ? 'checked' : ''}>${m}</label>`).join('')}
    </div>
    ${p.gradeMode === '部分' ? `<div class="package-grade-options">${
      grades.map(g => `<label class="chk"><input type="checkbox" data-mc-grade="${E(g)}" ${(p.grades || []).includes(g) ? 'checked' : ''}>${E(g)}</label>`).join('')
    }</div>` : ''}
  </div>`;

  modal(MC.pkgIndex === null ? '新增德育积分卡套餐' : '编辑德育积分卡套餐', body, [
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
  if (!p.productId) return '请选择德育积分卡款式';
  const model = productById(p.productId);
  if (!model || !isMoralCardModel(model)) return '所选德育积分卡型号不存在，请重新选择';
  if (model.status !== '启用') {
    return `所选款式「${model.modelName}」在产品型号管理中处于停用状态，禁止提交，请更换启用款式`;
  }
  const agent = currentAgent();
  if (!agent) return '当前代理商账号不存在或已删除';
  const authorized = (agent.authorizedProducts || []).some(a => a.productId === model.id);
  if (!authorized) {
    return `所选款式「${model.modelName}」未向当前代理商授权，禁止提交`;
  }
  const name = String(p.name || '').trim();
  if (!name) return '请输入套餐名称';
  if (name.length > 30) return '套餐名称不能超过 30 个字符';
  const dup = (MC.configDraft?.packages || []).some((item, idx) => idx !== ignoreIndex && String(item.name || '').trim() === name);
  if (dup) return `套餐名称「${name}」已存在，请勿重复`;

  if (!p.preview?.url) return '请上传产品样式图';
  if (!p.files?.vector?.name) return '请上传包含正反面版式的 PDF 矢量文件';
  if (p.gradeMode === '部分' && !(p.grades || []).length) return '请至少勾选 1 个适用年级';
  return '';
}

function commitPkgModal() {
  pullPkgModalValues();
  const p = MC.pkgDraft;
  const problem = validateSinglePackage(p, MC.pkgIndex);
  if (problem) return error(problem);
  p.name = String(p.name).trim();
  const model = productById(p.productId);
  if (model) {
    p.category = model.category;
    p.modelName = model.modelName;
    model.referenced = true;
  }
  delete p.price;
  if (MC.pkgIndex === null) MC.configDraft.packages.push(structuredClone(p));
  else MC.configDraft.packages[MC.pkgIndex] = structuredClone(p);
  delete MC.fieldErrors.packages;
  MC.pkgDraft = null;
  MC.pkgIndex = null;
  closeLayer();
  render();
  toast('套餐已暂存，点击右上角「保存」正式生效');
}

function validateAndSaveConfig() {
  if (!canEditMoralPkg()) return error('当前账号未授权编辑德育积分卡套餐');
  pullConfigForm();
  C.reloadSnapshot?.();
  const d = MC.configDraft;
  const sc = currentSchoolAccount();
  const ag = currentAgent();
  if (!sc || !ag) return error('当前学校账号或代理商不存在');

  MC.fieldErrors = {};
  const isInt = (v, min, max) => v !== '' && Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max;

  if (!isInt(d.rfidFreeLimit, 0, 1000000) || !isInt(d.qrFreeLimit, 0, 1000000)) {
    MC.fieldErrors.freeLimit = 'RFID积分卡与二维码积分卡免费赠送上限均须填写大于等于 0 的整数';
  }
  if (!isInt(d.paidDefault, 1, 10000000) || !isInt(d.paidMin, 1, 10000000) || !isInt(d.paidMax, 1, 10000000)) {
    MC.fieldErrors.moq = '起订数量各项均须填写大于等于 1 的整数';
  } else if (Number(d.paidMin) > Number(d.paidMax)) {
    MC.fieldErrors.moq = '单次最少购买张数不能大于单次最多购买张数';
  } else if (Number(d.paidDefault) < Number(d.paidMin) || Number(d.paidDefault) > Number(d.paidMax)) {
    MC.fieldErrors.moq = `每种积分卡默认单次张数须不少于单次最少购买数（${d.paidMin}张）且不超过单次最多购买数（${d.paidMax}张）`;
  }
  if (Number(d.startDay) > Number(d.endDay)) {
    MC.fieldErrors.date = '办理起始日期不能晚于结束日期';
  }
  if (d.enabled && !(d.packages || []).length) {
    MC.fieldErrors.packages = '开启德育积分卡办理时，请至少新增 1 个积分卡套餐';
  }
  if (Object.keys(MC.fieldErrors).length) {
    render();
    return;
  }

  for (let i = 0; i < (d.packages || []).length; i++) {
    const pkg = d.packages[i];
    delete pkg.price;
    const problem = validateSinglePackage(pkg, i);
    if (problem) {
      MC.fieldErrors.packages = `套餐「${pkg.name || i + 1}」校验未通过：${problem}`;
      render();
      return error(MC.fieldErrors.packages);
    }
  }

  d.schemaV = SCHEMA_VERSION;
  d.updatedAt = C.stamp ? C.stamp() : '2026-12-16 10:00:00';
  const store = loadStore();
  writeSchoolConfigToStore(store, ag, sc, d);
  if (!saveStore(store)) return error('保存失败，浏览器本地存储空间不足');
  C.persist?.();
  MC.baseline = JSON.stringify(d);
  if (typeof window.logDemo === 'function') {
    window.logDemo(
      '德育积分卡套餐',
      sc.name,
      `配置德育积分卡套餐：状态=${d.enabled ? '开启' : '关闭'}；RFID免费上限=${d.rfidFreeLimit}张；二维码免费上限=${d.qrFreeLimit}张；起订数量=默认${d.paidDefault}/最少${d.paidMin}/最多${d.paidMax}张；办理窗口=每月${d.startDay}日至${d.endDay}日；有效套餐=${d.packages.length}个（${d.packages.map(x => x.name).join('、') || '无'}）`
    );
  }
  toast('德育积分卡套餐保存成功');
  render();
}

function leaveMoralPkgPage(force = false) {
  const go = () => {
    MC.configDraft = null;
    MC.pkgDraft = null;
    MC.fieldErrors = {};
    MC.forceEmpty = false;
    closeLayer();
    openPage('agentSchoolAccount');
  };
  if (!force && isDirty()) {
    ask('存在未保存的德育积分卡套餐配置，是否放弃修改并返回学校账号列表？', go, '未保存提醒');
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
  const html = `<div class="mc-pkg-pdf-preview">
    <div style="font-size:13px;color:var(--t2);margin-bottom:6px">文件名称：<b>${E(fObj.name)}</b>　｜　规格：<b>85.5mm × 54mm（含正反双面版式）</b></div>
    <div class="mc-pkg-pdf-dual">
      <div class="mc-pkg-pdf-card">
        <div style="font-size:12px;color:#165dff;font-weight:600">${E(model?.modelName || '德育积分卡')} · 正面版式</div>
        <div style="font-size:15px;font-weight:700;color:#1d2129">${E(p.name || '德育积分卡')}</div>
        <div style="font-size:11.5px;color:#64748b">${E(sc?.name || '学校名称')} + 校徽标识 + 正面主视觉</div>
      </div>
      <div class="mc-pkg-pdf-card">
        <div style="font-size:12px;color:#00b42a;font-weight:600">${E(model?.modelName || '德育积分卡')} · 反面版式</div>
        <div style="font-size:15px;font-weight:700;color:#1d2129">85.5mm × 54mm</div>
        <div style="font-size:11.5px;color:#64748b">${model?.category === 'RFID积分卡' ? 'RFID感应区说明与刷卡规范' : '德育评价二维码区与扫码规范'}</div>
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

P.agentMoralCardPackage = { t: '德育积分卡套餐', parent: 'agentSchoolAccount', type: 'agentMoralCardPackage' };
CUSTOM.agentMoralCardPackage = () => renderMoralPkgPage();

C.openAgentSchoolMoralPkg = function (agentId, memberId, accountId) {
  C.reloadSnapshot?.();
  C.completeMoralCardCatalogSamples?.();
  const idx = M.school.findIndex(s => s.id === accountId && !s.deleted);
  const sc = idx >= 0 ? M.school[idx] : null;
  if (!sc) return error('学校账号不存在或已删除，请刷新列表');
  const master = DB.schools.find(s => s.id === sc.masterSchoolId);
  if (!master || master.currentAgentId !== agentId) return error('只能配置本代理商合作学校的德育积分卡套餐');
  if (!T.canSchool(agentId, memberId, idx)) return error('当前账号无权操作该学校');

  MC.agentId = agentId;
  MC.memberId = memberId || '';
  MC.accountId = sc.id;
  MC.schoolIndex = idx;
  MC.fieldErrors = {};
  MC.forceEmpty = false;

  const ag = currentAgent();
  const store = loadStore();
  const key = schoolKeyOf(agentId, sc);
  const saved = store[key] || (sc.name ? store[`SCHOOL_NAME:${sc.name}`] : null);
  const draft = migrateDraftToV3(structuredClone(saved || buildDefaultSchoolConfig(ag, sc, key)), sc);
  if (!saved) {
    writeSchoolConfigToStore(store, ag, sc, draft);
    saveStore(store);
  }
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
      leaveMoralPkgPage(false);
      break;
    case 'backForce':
      leaveMoralPkgPage(true);
      break;
    case 'toggleSwitch':
      if (!canEditMoralPkg()) return;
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
      if (!canEditMoralPkg()) return;
      pullConfigForm();
      const idx = Number(arg);
      const target = MC.configDraft?.packages?.[idx];
      if (!target) return;
      ask(`确认删除积分卡套餐「${target.name}」吗？删除后需点击页面右上角「保存」正式生效。`, () => {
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
      const sc = currentSchoolAccount();
      MC.pkgDraft.preview = {
        name: `${sc?.name || '学校'}_${m?.modelName || '德育积分卡'}_样式图.png`,
        url: makeCardSvgDataUri(m?.modelName || '德育积分卡', m?.category || 'RFID积分卡', m?.category === '二维码积分卡' ? '#00b42a' : '#165dff'),
      };
      renderPkgModal();
      break;
    }
    case 'fillSamplePdf': {
      if (!MC.pkgDraft) return;
      pullPkgModalValues();
      const m = productById(MC.pkgDraft.productId);
      const sc = currentSchoolAccount();
      MC.pkgDraft.files.vector = {
        name: `${sc?.name || '学校'}_${m?.modelName || '德育积分卡'}_正反面矢量印刷稿_85.5x54mm.pdf`,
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
    const nextModel = productById(el.value);
    if (!nextModel || MC.pkgDraft.productId === nextModel.id) return;
    renderPkgModal();
    ask('切换积分卡款式将重置套餐名称，并清空当前样式图和 PDF 矢量文件，是否继续？', () => {
      applyChosenModelToDraft(MC.pkgDraft, nextModel);
      renderPkgModal();
    }, '切换款式', renderPkgModal);
    return;
  }
  if (el.hasAttribute('data-mc-grade-mode') && MC.pkgDraft) {
    ev.stopImmediatePropagation();
    pullPkgModalValues();
    MC.pkgDraft.gradeMode = el.value;
    MC.pkgDraft.grades = el.value === '全部' ? ['全部年级'] : [];
    renderPkgModal();
    return;
  }
  if (el.dataset.mcUpload && MC.pkgDraft) {
    const file = el.files?.[0];
    if (!file) return;
    pullPkgModalValues();
    if (el.dataset.mcUpload === 'preview') {
      if (!/^image\/(jpeg|png)$/i.test(file.type)) return error('产品样式图仅支持 JPG 或 PNG 格式');
      if (file.size > 5 * 1024 * 1024) return error('产品样式图大小不能超过 5MB');
      const reader = new FileReader();
      reader.onload = () => {
        if (!MC.pkgDraft) return;
        MC.pkgDraft.preview = { name: file.name, url: String(reader.result || '') };
        renderPkgModal();
      };
      reader.readAsDataURL(file);
    } else if (el.dataset.mcUpload === 'pdf') {
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return error('矢量文件仅支持 PDF 格式');
      if (file.size > 20 * 1024 * 1024) return error('矢量 PDF 文件不能超过 20MB');
      const mb = (file.size / 1024 / 1024).toFixed(2) + ' MB';
      MC.pkgDraft.files.vector = { name: file.name, size: mb };
      renderPkgModal();
    }
  }
}, true);

window.addEventListener('input', ev => {
  const el = ev.target;
  if (el?.dataset?.mcInt) {
    const allowZero = el.dataset.mcInt === 'zero';
    const cleaned = sanitizeIntegerString(el.value, allowZero);
    if (el.value !== cleaned) el.value = cleaned;
  }
}, true);
