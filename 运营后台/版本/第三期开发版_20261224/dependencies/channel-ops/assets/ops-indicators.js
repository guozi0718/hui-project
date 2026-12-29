import {
  COHORTS, DATA_AS_OF_DATE, DEFAULT_CUSTOM_RANGE, PERIODS, STUDENT_TYPE_ORDER,
  buildDashboard, gradeOptions, rate, validateCustomRange,
} from './ops-indicators-data.js?v=20261123-ops-indicators';

import { S } from './channel-store.js?v=20261123-customer-owner-filter-r2';

// 指标计算沿用校务管理原型/年级班级运营指标；这里仅适配运管后台的导航和控件。
const DEFAULT = Object.freeze({ period: '30d', agent: 'all', school: 'all', grade: 'all', studentType: 'all', ...DEFAULT_CUSTOM_RANGE });
// Explicit bindings for the imported demonstration data. New schools have no invented metrics.
const DEMO_SCHOOL_IDS = Object.freeze({ '阳光实验学校': 'school-qianjiang', '曲水一中': 'school-ningbo-experimental', '满城小学': 'school-binjiang' });
const scopedSchools = filters => S.schools.filter(s => !s.deleted && (filters.agent === 'all' || (filters.agent === 'direct' ? !s.currentAgentId && (s.channelRelation === '公司直营' || !!s.ownershipConfirmedAt) : s.currentAgentId === filters.agent)));
function scopedCohorts(filters) {
  const schools = scopedSchools(filters);
  return COHORTS.flatMap(row => {
    const school = schools.find(s => s.id === DEMO_SCHOOL_IDS[row.school]);
    return school ? [{ ...row, school: school.name, schoolId: school.id }] : [];
  });
}
function dashboardFor(filters) {
  const cohorts = scopedCohorts(filters).filter(row => filters.school === 'all' || row.schoolId === filters.school), school = scopedSchools(filters).find(s => s.id === filters.school);
  return buildDashboard({ ...filters, school: filters.school === 'all' ? 'all' : school?.name || '__missing__', cohorts });
}
function gradesFor(filters) {
  const school = scopedSchools(filters).find(s => s.id === filters.school);
  return gradeOptions(filters.school === 'all' ? 'all' : school?.name || '__missing__', scopedCohorts(filters));
}
const fmt = value => new Intl.NumberFormat('zh-CN').format(value ?? 0);
const fmtNum = value => new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value ?? 0);
const pct = value => value == null ? '—' : `${Number(value).toFixed(1)}%`;
const E = esc;
let draft = { ...DEFAULT }, applied = { ...DEFAULT }, rangeOpen = false, rangeError = '';
let activeTab = 'badge';
const MC_DEFAULT = Object.freeze({ period: '30d', agent: 'all', school: 'all', medium: 'all', ...DEFAULT_CUSTOM_RANGE });
let mcDraft = { ...MC_DEFAULT }, mcApplied = { ...MC_DEFAULT }, mcRangeOpen = false, mcRangeError = '';
let claimLayer = null, selectedSchool = '', selectedClass = null;

// 德育点评卡运营指标演示基线数据（按渠道、学校、卡片类型与周期实时联动计算）
const MC_SCHOOL_SEEDS = Object.freeze([
  {
    schoolKey: '市实验一小', schoolId: 'school-qianjiang', mode: 'agent', agentName: '杭州启航教育',
    qr: { orders30: 6, made30: 2600, paid30: 2600, amt30: 2808, ref30: 150, refAmt30: 162, used30: 1920, students30: 842, points30: 5460, chTeacher: 910, chParent: 620, chCabinet: 390, stWait: 1120, stUsed: 2480, stDisabled: 64, stVoid: 150, lifePaid: 3814, lifeAmt: 4119.12, lifeRef: 150, lifeRefAmt: 162 },
    rfid: { orders30: 4, made30: 1400, paid30: 1400, amt30: 4410, ref30: 100, refAmt30: 315, used30: 1060, students30: 520, points30: 3290, chTeacher: 430, chParent: 260, chCabinet: 370, stWait: 580, stUsed: 1520, stDisabled: 40, stVoid: 100, lifePaid: 2240, lifeAmt: 7056, lifeRef: 100, lifeRefAmt: 315 },
  },
  {
    schoolKey: '曲水一中', schoolId: 'school-ningbo-experimental', mode: 'agent', agentName: '杭州启航教育',
    qr: { orders30: 5, made30: 2100, paid30: 2100, amt30: 2268, ref30: 120, refAmt30: 129.6, used30: 1540, students30: 690, points30: 4310, chTeacher: 720, chParent: 510, chCabinet: 310, stWait: 890, stUsed: 1960, stDisabled: 52, stVoid: 120, lifePaid: 3022, lifeAmt: 3263.76, lifeRef: 120, lifeRefAmt: 129.6 },
    rfid: { orders30: 3, made30: 1100, paid30: 1100, amt30: 3465, ref30: 80, refAmt30: 252, used30: 820, students30: 410, points30: 2580, chTeacher: 310, chParent: 220, chCabinet: 290, stWait: 460, stUsed: 1180, stDisabled: 30, stVoid: 80, lifePaid: 1750, lifeAmt: 5512.5, lifeRef: 80, lifeRefAmt: 252 },
  },
  {
    schoolKey: '满城小学', schoolId: 'school-binjiang', mode: 'direct', agentName: '公司直营',
    qr: { orders30: 4, made30: 1800, paid30: 1800, amt30: 0, ref30: 60, refAmt30: 0, used30: 1380, students30: 615, points30: 3920, chTeacher: 650, chParent: 470, chCabinet: 260, stWait: 740, stUsed: 1760, stDisabled: 38, stVoid: 60, lifePaid: 2598, lifeAmt: 0, lifeRef: 60, lifeRefAmt: 0 },
    rfid: { orders30: 2, made30: 900, paid30: 900, amt30: 0, ref30: 40, refAmt30: 0, used30: 690, students30: 335, points30: 2140, chTeacher: 260, chParent: 185, chCabinet: 245, stWait: 390, stUsed: 960, stDisabled: 22, stVoid: 40, lifePaid: 1412, lifeAmt: 0, lifeRef: 40, lifeRefAmt: 0 },
  },
]);

function mcPeriodFactor(f) {
  if (f.period === 'today') return 0.08;
  if (f.period === '7d') return 0.32;
  if (f.period === 'custom' && f.startDate && f.endDate) {
    const days = Math.max(1, Math.round((new Date(f.endDate) - new Date(f.startDate)) / 86400000) + 1);
    return Math.min(3.5, Math.max(0.08, days / 30));
  }
  return 1;
}

function mcSelectField(label, key, options) {
  return `<label class="oi-field"><span>${E(label)}</span><select class="sel" data-oi-mc-field="${key}" aria-label="${E(label)}">${options.map(([value, text]) => `<option value="${E(value)}" ${String(mcDraft[key]) === String(value) ? 'selected' : ''}>${E(text)}</option>`).join('')}</select></label>`;
}

function computeMoralCardDashboard(filters) {
  const schools = scopedSchools(filters);
  const factor = mcPeriodFactor(filters);
  const sum = {
    orders: 0, made: 0, madeQr: 0, madeRfid: 0, used: 0, students: 0, points: 0,
    paidQty: 0, paidAmt: 0, refQty: 0, refAmt: 0, validQty: 0, validAmt: 0,
    chTeacher: 0, chParent: 0, chCabinet: 0,
    stWait: 0, stUsed: 0, stDisabled: 0, stVoid: 0,
    lifePaid: 0, lifeAmt: 0, lifeRef: 0, lifeRefAmt: 0, lifeValid: 0, lifeValidAmt: 0,
    schoolCount: 0, schoolRows: [],
  };

  // 全平台累计（不受筛选条件和周期影响）
  MC_SCHOOL_SEEDS.forEach(seed => {
    ['qr', 'rfid'].forEach(k => {
      const b = seed[k];
      sum.lifePaid += b.lifePaid;
      sum.lifeAmt += b.lifeAmt;
      sum.lifeRef += b.lifeRef;
      sum.lifeRefAmt += b.lifeRefAmt;
    });
  });
  sum.lifeValid = Math.max(0, sum.lifePaid - sum.lifeRef);
  sum.lifeValidAmt = Number(Math.max(0, sum.lifeAmt - sum.lifeRefAmt).toFixed(2));
  sum.lifeAmt = Number(sum.lifeAmt.toFixed(2));
  sum.lifeRefAmt = Number(sum.lifeRefAmt.toFixed(2));

  const matchedSeeds = MC_SCHOOL_SEEDS.filter(seed => {
    const sc = schools.find(s => s.id === seed.schoolId);
    if (!sc) return false;
    if (filters.school !== 'all' && sc.id !== filters.school) return false;
    return true;
  });

  matchedSeeds.forEach(seed => {
    const sc = schools.find(s => s.id === seed.schoolId);
    const sName = sc ? sc.name : seed.schoolKey;
    const medKeys = filters.medium === 'QR' ? ['qr'] : filters.medium === 'RFID' ? ['rfid'] : ['qr', 'rfid'];
    const row = { school: sName, orders: 0, made: 0, used: 0, students: 0, points: 0, paidQty: 0, paidAmt: 0, refQty: 0, refAmt: 0, validQty: 0, validAmt: 0, stWait: 0, stUsed: 0, stDisabled: 0, stVoid: 0 };
    medKeys.forEach(k => {
      const b = seed[k];
      const o = Math.max(1, Math.round(b.orders30 * factor));
      const m = Math.round(b.made30 * factor);
      const u = Math.round(b.used30 * factor);
      const stu = Math.round(b.students30 * Math.min(1.2, Math.sqrt(factor)));
      const pts = Math.round(b.points30 * factor);
      const pq = Math.round(b.paid30 * factor);
      const pa = Number((b.amt30 * factor).toFixed(2));
      const rq = Math.round(b.ref30 * factor);
      const ra = Number((b.refAmt30 * factor).toFixed(2));
      row.orders += o; row.made += m; row.used += u; row.students += stu; row.points += pts;
      row.paidQty += pq; row.paidAmt += pa; row.refQty += rq; row.refAmt += ra;
      row.stWait += b.stWait; row.stUsed += b.stUsed; row.stDisabled += b.stDisabled; row.stVoid += b.stVoid;
      if (k === 'qr') sum.madeQr += m; else sum.madeRfid += m;
      sum.chTeacher += Math.round(b.chTeacher * factor);
      sum.chParent += Math.round(b.chParent * factor);
      sum.chCabinet += Math.round(b.chCabinet * factor);
    });
    row.validQty = Math.max(0, row.paidQty - row.refQty);
    row.validAmt = Number(Math.max(0, row.paidAmt - row.refAmt).toFixed(2));
    row.paidAmt = Number(row.paidAmt.toFixed(2));
    row.refAmt = Number(row.refAmt.toFixed(2));
    sum.orders += row.orders; sum.made += row.made; sum.used += row.used;
    sum.students += row.students; sum.points += row.points;
    sum.paidQty += row.paidQty; sum.paidAmt += row.paidAmt;
    sum.refQty += row.refQty; sum.refAmt += row.refAmt;
    sum.stWait += row.stWait; sum.stUsed += row.stUsed;
    sum.stDisabled += row.stDisabled; sum.stVoid += row.stVoid;
    sum.schoolRows.push(row);
  });

  sum.schoolCount = matchedSeeds.length;
  sum.paidAmt = Number(sum.paidAmt.toFixed(2));
  sum.refAmt = Number(sum.refAmt.toFixed(2));
  sum.validQty = Math.max(0, sum.paidQty - sum.refQty);
  sum.validAmt = Number(Math.max(0, sum.paidAmt - sum.refAmt).toFixed(2));
  sum.totalCards = sum.stWait + sum.stUsed + sum.stDisabled + sum.stVoid;
  sum.deliveredCards = sum.stWait + sum.stUsed + sum.stDisabled;
  sum.useRate = sum.deliveredCards > 0 ? Number(((sum.stUsed / sum.deliveredCards) * 100).toFixed(1)) : null;
  sum.chTotal = sum.chTeacher + sum.chParent + sum.chCabinet;
  return sum;
}

function renderTabBar() {
  return `<div class="oi-tabs" role="tablist" aria-label="运营指标产品维度">
    <button type="button" role="tab" aria-selected="${activeTab === 'badge'}" class="oi-tab ${activeTab === 'badge' ? 'on' : ''}" data-oi="tab:badge">智能校徽</button>
    <button type="button" role="tab" aria-selected="${activeTab === 'moralCard'}" class="oi-tab ${activeTab === 'moralCard' ? 'on' : ''}" data-oi="tab:moralCard">德育点评卡</button>
  </div>`;
}

function renderMoralCardIndicators() {
  const mc = computeMoralCardDashboard(mcApplied);
  const agentLabel = mcApplied.agent === 'all' ? '全部渠道' : mcApplied.agent === 'direct' ? '公司直营' : S.agents.find(a => a.id === mcApplied.agent)?.agentName || '代理商已删除';
  const schoolLabel = agentLabel + ' / ' + (mcApplied.school === 'all' ? '全部学校' : S.schools.find(s => s.id === mcApplied.school)?.name || '学校已删除');
  const medLabel = mcApplied.medium === 'QR' ? '二维码点评卡' : mcApplied.medium === 'RFID' ? 'RFID点评卡' : '全部卡片类型';
  const periodLabel = mcApplied.period === 'custom' ? `${mcApplied.startDate} 至 ${mcApplied.endDate}` : PERIODS.find(item => item.value === mcApplied.period)?.label || '近 30 天';
  const activePeriod = mcRangeOpen ? 'custom' : mcApplied.period;
  const statusItems = [
    ['待使用', mc.stWait, 'blue'],
    ['已使用', mc.stUsed, 'green'],
    ['已停用', mc.stDisabled, 'gray'],
    ['售前退单销毁', mc.stVoid, 'red'],
  ];
  const channelItems = [
    ['教师小程序', mc.chTeacher, 'green'],
    ['家长小程序', mc.chParent, 'blue'],
    ['积分柜', mc.chCabinet, 'orange'],
  ];
  return `<div class="ops-indicators" data-ops-indicators data-oi-tab="moralCard">
    <div class="oi-title"><div class="ph"><h2>运营指标</h2><p>按产品维度查看智能校徽与德育点评卡使用、付费及状态概览</p></div><span class="oi-update">演示数据截至 ${E(DATA_AS_OF_DATE)} 09:00</span></div>
    ${renderTabBar()}
    <section class="oi-filter"><div class="oi-filter-head"><strong>筛选范围</strong><small>作用于德育点评卡全部指标</small></div><div class="oi-filter-row oi-mc-filter-row">
      ${mcSelectField('渠道', 'agent', [['all', '全部渠道'], ['direct', '公司直营'], ...S.agents.filter(a => !a.deleted).map(a => [a.id, a.agentName])])}
      ${mcSelectField('校区 / 学校', 'school', [['all', '全部学校'], ...scopedSchools(mcDraft).map(school => [school.id, school.name])])}
      ${mcSelectField('卡片类型', 'medium', [['all', '全部类型'], ['QR', '二维码点评卡'], ['RFID', 'RFID点评卡']])}
      <div class="oi-filter-actions"><button type="button" class="btn" data-oi="mcReset">重置</button><button type="button" class="btn pri" data-oi="mcQuery">查询</button></div>
    </div></section>
    <section class="oi-block"><div class="oi-section-head"><div><h3>周期运营指标</h3><p>德育点评卡办理、使用登记与付费退款随统计周期变化</p></div><div class="oi-period-tools"><span class="oi-scope">${E(schoolLabel)} · ${E(medLabel)}</span><div class="oi-period" role="group" aria-label="点评卡统计周期">${PERIODS.map(item => `<button type="button" class="${activePeriod === item.value ? 'on' : ''}" data-oi="mcPeriod:${item.value}">${E(item.label)}</button>`).join('')}</div><button type="button" class="btn" data-oi="mcExportReport">${EXPORT_ICON_SVG}导出</button></div></div>
      ${mcRangeOpen || mcApplied.period === 'custom' ? `<div class="oi-range-wrap"><div class="oi-range"><label>开始日期<input class="ipt" type="date" data-oi-mc-field="startDate" value="${E(mcDraft.startDate)}" max="${E(mcDraft.endDate || DATA_AS_OF_DATE)}"></label><span class="oi-range-sep">至</span><label>结束日期<input class="ipt" type="date" data-oi-mc-field="endDate" value="${E(mcDraft.endDate)}" min="${E(mcDraft.startDate)}" max="${E(DATA_AS_OF_DATE)}"></label><button type="button" class="btn pri sm" data-oi="mcApplyRange">应用</button><small>最长 366 天</small>${mcRangeError ? `<span class="oi-error" role="alert">${E(mcRangeError)}</span>` : ''}</div></div>` : ''}
      <div class="oi-metrics">
        ${metric('周期办理单数', mc.orders, '单', '本期提交并进入履约的办理单', '统计周期内当前筛选范围已支付/确认进入履约的德育点评卡办理记录单数。', 'cyan')}
        ${metric('周期制卡张数', mc.made, '张', `二维码 ${fmt(mc.madeQr)} 张 · RFID ${fmt(mc.madeRfid)} 张`, '统计周期内进入生产及交付的德育点评卡总张数（含二维码点评卡与RFID点评卡）。', 'blue')}
        ${metric('周期已使用张数', mc.used, '张', `小程序 ${fmt(mc.chTeacher + mc.chParent)} · 积分柜 ${fmt(mc.chCabinet)}`, '统计周期内完成有效扫码/刷卡登记入账的点评卡张数（含重置后新一轮使用）。', 'green')}
        ${metric('卡片使用率', mc.useRate, '%', `${fmt(mc.stUsed)} / ${fmt(mc.deliveredCards)}，已交付卡片`, '当前已使用张数 ÷ 已交付卡片总张数（待使用 + 已使用 + 已停用）× 100%。', 'orange')}
        ${metric('覆盖学生人数', mc.students, '人', '本期至少获点评卡积分 1 次', '统计周期内通过德育点评卡成功获得积分的去重学生人数。', 'purple')}
        ${metric('累计发放积分', mc.points, '分', '本期有效登记入账总分值', '统计周期内点评卡成功登记入账的德育评价总分值（已扣除撤销点评）。', 'teal')}
      </div>
      <div class="oi-subcard">
        <div class="oi-subhead"><div><h4>付费点评卡</h4><p>统计当前筛选条件与周期内的付费办理、周期内退款与有效付费情况</p></div><span class="oi-scope">${E(periodLabel)} · ${E(schoolLabel)}</span></div>
        <div class="oi-pay-strip">
          ${payMetricCell('付费点评卡总数', mc.paidQty, '张', '当前筛选范围与统计周期内全部已支付订单的点评卡总张数。')}
          ${payMetricCell('付费点评卡总金额', mc.paidAmt, '元', '当前筛选范围与统计周期内全部已支付订单的点评卡实付总金额（直营学校记 ¥0）。')}
          ${payMetricCell('已退款点评卡总数', mc.refQty, '张', '当前筛选范围内、退款时间处于统计周期内的退款点评卡总张数。')}
          ${payMetricCell('已退款点评卡总金额', mc.refAmt, '元', '当前筛选范围内、退款时间处于统计周期内的退款点评卡总金额。')}
          ${payMetricCell('有效点评卡总数', mc.validQty, '张', '筛选周期内付费点评卡总数减去已退款点评卡张数。')}
          ${payMetricCell('有效点评卡总金额', mc.validAmt, '元', '筛选周期内付费点评卡总金额减去已退款点评卡金额。')}
        </div>
      </div>
    </section>
    <div class="oi-section-head oi-current"><div><h3>当前状态</h3><p>全平台累计付费、充值渠道占比与点评卡状态分布</p></div><span class="oi-scope">${E(schoolLabel)}</span></div>
    <section class="oi-block oi-lifetime-block">
      <div class="oi-subhead"><div><h4>全部累计（全平台）</h4><p>全平台历史累计付费点评卡与金额汇总</p></div><span class="oi-scope oi-scope-gray">不受筛选条件与统计周期影响</span></div>
      <div class="oi-pay-strip">
        ${payMetricCell('全部付费点评卡总数', mc.lifePaid, '张', '全平台历史累计已支付订单的全部点评卡总张数，不受筛选条件与统计周期影响。')}
        ${payMetricCell('全部付费点评卡总金额', mc.lifeAmt, '元', '全平台历史累计已支付订单的全部点评卡实付总金额，不受筛选条件与统计周期影响。')}
        ${payMetricCell('累计退款点评卡总数', mc.lifeRef, '张', '截至当前时间全平台历史累计已退款点评卡总张数，不受筛选条件与统计周期影响。')}
        ${payMetricCell('累计退款点评卡总金额', mc.lifeRefAmt, '元', '截至当前时间全平台历史累计已退款点评卡总金额，不受筛选条件与统计周期影响。')}
        ${payMetricCell('有效点评卡总数', mc.lifeValid, '张', '全平台累计付费点评卡总数减去累计退款总数，不受筛选条件与统计周期影响。')}
        ${payMetricCell('有效点评卡总金额', mc.lifeValidAmt, '元', '全平台累计付费点评卡总金额减去累计退款总金额，不受筛选条件与统计周期影响。')}
      </div>
    </section>
    <div class="oi-state-grid">
      <section class="oi-block">
        <div class="oi-subhead"><div><h4>充值渠道分布</h4><p>按点评卡登记充值渠道统计周期内使用人次与占比</p></div><strong>${fmt(mc.chTotal)} 次</strong></div>
        <div class="oi-inventory"><span>覆盖学校 <b>${fmt(mc.schoolCount)} 所</b></span><span>覆盖学生 <b>${fmt(mc.students)} 人</b></span></div>
        <div class="oi-status-track" aria-label="充值渠道占比">${channelItems.map(([label, count, tone]) => `<span class="oi-${tone}" style="width:${rate(count, mc.chTotal) ?? 0}%" title="${E(label)} ${fmt(count)} 次"></span>`).join('')}</div>
        <div class="oi-status-list">${channelItems.map(([label, count, tone]) => `<div><i class="oi-${tone}"></i><span>${E(label)}</span><strong>${fmt(count)} 次</strong><em>${pct(rate(count, mc.chTotal))}</em></div>`).join('')}</div>
      </section>
      <section class="oi-block">
        <div class="oi-subhead"><div><h4>点评卡状态分布</h4><p>按点评卡当前生命周期状态统计张数</p></div><strong>${fmt(mc.totalCards)} 张</strong></div>
        <div class="oi-inventory"><span>已交付可用 <b>${fmt(mc.deliveredCards)} 张</b></span><span>售前退单销毁 <b>${fmt(mc.stVoid)} 张</b></span></div>
        <div class="oi-status-track" aria-label="点评卡状态占比">${statusItems.map(([label, count, tone]) => `<span class="oi-${tone}" style="width:${rate(count, mc.totalCards) ?? 0}%" title="${E(label)} ${fmt(count)} 张"></span>`).join('')}</div>
        <div class="oi-status-list">${statusItems.map(([label, count, tone]) => `<div><i class="oi-${tone}"></i><span>${E(label)}</span><strong>${fmt(count)} 张</strong><em>${pct(rate(count, mc.totalCards))}</em></div>`).join('')}</div>
      </section>
    </div>
  </div>`;
}

function exportMoralCardReport() {
  const mc = computeMoralCardDashboard(mcApplied);
  if (!mc.schoolRows.length) { toast('当前筛选结果为空，无可导出记录'); return; }
  const rangeStr = mcApplied.period === 'custom'
    ? `${mcApplied.startDate}至${mcApplied.endDate}`
    : (PERIODS.find(item => item.value === mcApplied.period)?.label || '近30天');
  const cols = [
    { label: '学校名称', type: 'text', width: 22 },
    { label: '周期办理单数', type: 'int', width: 14 },
    { label: '周期制卡张数', type: 'int', width: 14 },
    { label: '周期已使用张数', type: 'int', width: 15 },
    { label: '覆盖学生人数', type: 'int', width: 14 },
    { label: '累计发放积分', type: 'int', width: 14 },
    { label: '付费张数', type: 'int', width: 12 },
    { label: '付费金额(元)', type: 'money', width: 15 },
    { label: '退款张数', type: 'int', width: 12 },
    { label: '退款金额(元)', type: 'money', width: 15 },
    { label: '有效张数', type: 'int', width: 12 },
    { label: '有效金额(元)', type: 'money', width: 15 },
  ];
  const toRow = (label, r, isSummary = false) => ({
    isSummary,
    values: [label, r.orders, r.made, r.used, r.students, r.points, r.paidQty, r.paidAmt, r.refQty, r.refAmt, r.validQty, r.validAmt],
  });
  const blob = buildXlsxBlob([{
    name: '德育点评卡运营指标',
    title: `${rangeStr}德育点评卡运营指标`,
    columns: cols,
    rows: [toRow('汇总（当前筛选范围）', mc, true), ...mc.schoolRows.map(r => toRow(r.school, r))],
  }]);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${rangeStr}德育点评卡运营指标报表.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast(`已导出 ${rangeStr}德育点评卡运营指标报表.xlsx`);
}

P.opsIndicators = { t: '运营指标', type: 'opsIndicators' };
ICON.metrics = '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>';
MENU.splice(1, 0, { k: 'opsIndicators', t: '运营指标', ic: 'metrics' });
CUSTOM.opsIndicators = renderIndicators;

const EXPORT_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px"><path d="M9.5 2.5h4V6.5"/><path d="M7.5 8.5L13.5 2.5"/><path d="M13.5 9.5v3a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3"/></svg>';
const INFO_ICON_SVG = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.5" stroke="currentColor" stroke-width="1.25"/><path d="M8 7.2v4M8 4.9h.01" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
function infoTip(label, definition) {
  return `<span class="oi-tip"><button type="button" class="oi-tip-btn" aria-label="${E(label)}指标口径">${INFO_ICON_SVG}</button><span role="tooltip" class="oi-tip-pop"><strong>${E(label)}</strong><span>${E(definition)}</span></span></span>`;
}
function selectField(label, key, options) {
  return `<label class="oi-field"><span>${E(label)}</span><select class="sel" data-oi-field="${key}" ${key === 'agent' && options.length - 1 > 10 ? 'data-field="渠道"' : ''} aria-label="${E(label)}">${options.map(([value, text]) => `<option value="${E(value)}" ${String(draft[key]) === String(value) ? 'selected' : ''}>${E(text)}</option>`).join('')}</select></label>`;
}
function metric(label, value, unit, detail, definition, tone) {
  return `<div class="oi-metric oi-${tone}"><div class="oi-metric-label"><i></i><span>${E(label)}</span>${infoTip(label, definition)}</div><div class="oi-metric-value"><strong>${unit === '%' ? value == null ? '—' : Number(value).toFixed(1) : fmt(value)}</strong><small>${value == null && unit === '%' ? '' : E(unit)}</small></div><p>${E(detail)}</p></div>`;
}
function summaryValue(label, value, unit, definition, action = '') {
  return `<div class="oi-summary-value"><span class="oi-label-tip"><span>${E(label)}</span>${infoTip(label, definition)}</span><div>${action ? `<button type="button" class="oi-value-link" data-oi="${action}">${fmt(value)} ${E(unit)} ›</button>` : `<strong>${unit === '%' ? pct(value) : fmt(value) + ' ' + E(unit)}</strong>`}</div></div>`;
}
function payMetricCell(label, value, unit, definition) {
  return `<div class="oi-pay-cell"><span class="oi-pay-label"><span>${E(label)}</span>${infoTip(label, definition)}</span><div class="oi-pay-val"><strong>${fmtNum(value)}</strong><small>${E(unit)}</small></div></div>`;
}
function renderIndicators() {
  if (activeTab === 'moralCard') return renderMoralCardIndicators();
  const dashboard = dashboardFor(applied), { totals, paymentMetrics: payment, claimMetrics: claim, badgeInventory } = dashboard;
  const agentLabel = applied.agent === 'all' ? '全部渠道' : applied.agent === 'direct' ? '公司直营' : S.agents.find(a => a.id === applied.agent)?.agentName || '代理商已删除';
  const schoolLabel = agentLabel + ' / ' + (applied.school === 'all' ? '全部学校' : S.schools.find(s => s.id === applied.school)?.name || '学校已删除');
  const periodLabel = applied.period === 'custom' ? `${applied.startDate} 至 ${applied.endDate}` : PERIODS.find(item => item.value === applied.period)?.label || '近 30 天';
  const statusItems = [
    ['待核验', totals.pending, 'orange'], ['已启用', totals.enabled, 'green'], ['已停用', totals.disabled, 'gray'],
    ['校徽回收', totals.recovery, 'blue'], ['已退款', totals.refunded, 'red'],
  ];
  const activePeriod = rangeOpen ? 'custom' : applied.period;
  return `<div class="ops-indicators" data-ops-indicators data-oi-tab="badge">
    <div class="oi-title"><div class="ph"><h2>运营指标</h2><p>按产品维度查看智能校徽与德育点评卡使用、付费及状态概览</p></div><span class="oi-update">演示数据截至 ${E(DATA_AS_OF_DATE)} 09:00</span></div>
    ${renderTabBar()}
    <section class="oi-filter"><div class="oi-filter-head"><strong>筛选范围</strong><small>作用于全部指标</small></div><div class="oi-filter-row">
      ${selectField('渠道', 'agent', [['all', '全部渠道'], ['direct', '公司直营'], ...S.agents.filter(a => !a.deleted).map(a => [a.id, a.agentName])])}
      ${selectField('校区 / 学校', 'school', [['all', '全部学校'], ...scopedSchools(draft).map(school => [school.id, school.name])])}
      ${selectField('年级', 'grade', [['all', '全部年级'], ...gradesFor(draft).map(grade => [grade, grade])])}
      ${selectField('学生类型', 'studentType', [['all', '全部类型'], ...STUDENT_TYPE_ORDER.map(type => [type, type])])}
      <div class="oi-filter-actions"><button type="button" class="btn" data-oi="reset">重置</button><button type="button" class="btn pri" data-oi="query">查询</button></div>
    </div></section>
    <section class="oi-block"><div class="oi-section-head"><div><h3>周期运营指标</h3><p>校徽使用与付费校徽随统计周期变化</p></div><div class="oi-period-tools"><span class="oi-scope">${E(schoolLabel)}</span><div class="oi-period" role="group" aria-label="运营指标统计周期">${PERIODS.map(item => `<button type="button" class="${activePeriod === item.value ? 'on' : ''}" data-oi="period:${item.value}">${E(item.label)}</button>`).join('')}</div><button type="button" class="btn" data-oi="exportReport">${EXPORT_ICON_SVG}导出</button></div></div>
      ${rangeOpen || applied.period === 'custom' ? `<div class="oi-range-wrap"><div class="oi-range"><label>开始日期<input class="ipt" type="date" data-oi-field="startDate" value="${E(draft.startDate)}" max="${E(draft.endDate || DATA_AS_OF_DATE)}"></label><span class="oi-range-sep">至</span><label>结束日期<input class="ipt" type="date" data-oi-field="endDate" value="${E(draft.endDate)}" min="${E(draft.startDate)}" max="${E(DATA_AS_OF_DATE)}"></label><button type="button" class="btn pri sm" data-oi="applyRange">应用</button><small>最长 366 天；单日按人数，多日按人次</small>${rangeError ? `<span class="oi-error" role="alert">${E(rangeError)}</span>` : ''}</div></div>` : ''}
      <div class="oi-metrics">
        ${metric('应考勤人数', totals.attendanceIncluded, '人', '本期至少有 1 个应考勤时段', '统计周期内至少存在 1 个应考勤时段的去重学生数；学生仅在组织关系和考勤安排生效后的日期计入。', 'cyan')}
        ${metric('参与考勤人数', totals.attendanceParticipants, '人', '本期至少产生 1 次考勤记录', '统计周期内至少产生 1 次有效考勤记录的去重学生数。', 'green')}
        ${metric('校徽使用人数', totals.badgeUsers, '人', '本期至少使用校徽打卡 1 次', '统计周期内至少使用校徽完成 1 次有效打卡的去重学生数。', 'purple')}
        ${metric('校徽使用人次', totals.badgeCheckins, '次', '本期有效校徽打卡记录数', '统计周期内通过校徽完成的有效打卡记录累计数；同一学生多次打卡会累计。', 'blue')}
        ${metric('校徽使用率', dashboard.badgeUseRate, '%', `${fmt(totals.badgeCheckins)} / ${fmt(totals.expectedCheckins)}，应打卡次数`, '校徽使用人次 ÷ 考勤范围内应打卡次数 × 100%；应打卡次数按学生实际进入考勤范围后的有效考勤时段计算。', 'orange')}
        ${metric(
          '出勤率',
          dashboard.badgeAttendanceRate,
          '%',
          dashboard.badgeAttendanceMode === 'today'
            ? `${fmt(dashboard.badgeAttendanceNumerator)} / ${fmt(dashboard.badgeAttendanceDenominator)}，出勤人数 / 应出勤人数`
            : `${fmt(dashboard.badgeAttendanceNumerator)} / ${fmt(dashboard.badgeAttendanceDenominator)}，出勤人次 / 应出勤人次`,
          '出勤人（次）数 ÷ 考勤范围内应出勤人（次）数 × 100%',
          'teal'
        )}
      </div>
      <div class="oi-subcard">
        <div class="oi-subhead"><div><h4>付费校徽</h4><p>统计当前筛选条件与周期内的付费办理、周期内退款与有效付费情况</p></div><span class="oi-scope">${E(periodLabel)} · ${E(schoolLabel)}</span></div>
        <div class="oi-pay-strip">
          ${payMetricCell('付费校徽总数', payment.paidBadgeTotal, '个', '当前筛选范围与统计周期内全部已支付订单中的付费校徽总张数（不含首枚免费赠送校徽）。')}
          ${payMetricCell('付费校徽总金额', payment.paidAmountTotal, '元', '当前筛选范围与统计周期内全部已支付订单中的付费校徽实付总金额（单位：元）。')}
          ${payMetricCell('已退款校徽总数', payment.paidBadgeRefunded, '个', '当前筛选范围内、退款时间处于当前统计周期内的所有退款校徽总张数（不限制原办理订单是否属于当前统计周期）。')}
          ${payMetricCell('已退款校徽总金额', payment.paidAmountRefunded, '元', '当前筛选范围内、退款时间处于当前统计周期内的所有退款校徽总金额（不限制原办理订单是否属于当前统计周期）。')}
          ${payMetricCell('有效校徽总数', payment.paidBadgeValid, '个', '筛选周期内全部订单中付费校徽总数减去该批订单中已退款的校徽张数。')}
          ${payMetricCell('有效校徽总金额', payment.paidAmountValid, '元', '筛选周期内全部订单中付费校徽总金额减去该批订单中已退款校徽的金额。')}
        </div>
      </div>
    </section>
    <div class="oi-section-head oi-current"><div><h3>当前状态</h3><p>全平台累计付费、学生认领和校徽状态分布不受统计周期控制</p></div><span class="oi-scope">${E(schoolLabel)}</span></div>
    <section class="oi-block oi-lifetime-block">
      <div class="oi-subhead"><div><h4>全部累计（全平台）</h4><p>全平台历史累计付费校徽与金额汇总</p></div><span class="oi-scope oi-scope-gray">不受筛选条件与统计周期影响</span></div>
      <div class="oi-pay-strip">
        ${payMetricCell('全部付费校徽总数', payment.lifetimePaidBadgeTotal, '个', '全平台历史累计已支付办理订单中的全部付费校徽总张数（不含首枚免费赠送校徽），不受筛选条件与统计周期影响。')}
        ${payMetricCell('全部付费校徽总金额', payment.lifetimePaidAmountTotal, '元', '全平台历史累计已支付办理订单中的全部付费校徽实付总金额（单位：元），不受筛选条件与统计周期影响。')}
        ${payMetricCell('已退款校徽总数', payment.lifetimePaidBadgeRefunded, '个', '截至当前时间全平台历史累计已退款的付费校徽总张数，不受筛选条件与统计周期影响。')}
        ${payMetricCell('已退款校徽总金额', payment.lifetimePaidAmountRefunded, '元', '截至当前时间全平台历史累计已退款的付费校徽总金额（单位：元），不受筛选条件与统计周期影响。')}
        ${payMetricCell('有效校徽总数', payment.lifetimePaidBadgeValid, '个', '全平台全部付费校徽总数减去全平台累计已退款校徽总数，不受筛选条件与统计周期影响。')}
        ${payMetricCell('有效校徽总金额', payment.lifetimePaidAmountValid, '元', '全平台全部付费校徽总金额减去全平台累计已退款校徽总金额，不受筛选条件与统计周期影响。')}
      </div>
    </section>
    <div class="oi-state-grid"><section class="oi-block"><div class="oi-subhead"><div><h4>学生认领</h4><p>至少一位家长认领即计为已认领</p></div></div><div class="oi-claim-grid">
      ${summaryValue('已完成认领', claim.claimedStudents, '人', '至少有一位家长完成认领的去重学生数。')}
      ${summaryValue('当前待认领', claim.pendingClaimStudents, '人', '当前尚无任何家长完成认领的去重学生数。', claim.pendingClaimStudents ? 'claimOpen' : '')}
      ${summaryValue('认领完成率', claim.claimRate, '%', '已完成认领学生数 ÷ 应认领学生数 × 100%。')}
    </div></section><section class="oi-block"><div class="oi-subhead"><div><h4>校徽状态分布</h4><p>按校徽当前状态统计张数</p></div><strong>${fmt(badgeInventory.totalBadges)} 张</strong></div><div class="oi-inventory"><span>涉及学生 <b>${fmt(badgeInventory.involvedStudents)} 人</b></span><span>平均校徽张数 <b>${badgeInventory.averageBadgesPerStudent.toFixed(1)} 张/人</b></span></div><div class="oi-status-track" aria-label="校徽状态占比">${statusItems.map(([label, count, tone]) => `<span class="oi-${tone}" style="width:${rate(count, dashboard.badgeStatusTotal) ?? 0}%" title="${E(label)} ${fmt(count)} 张"></span>`).join('')}</div><div class="oi-status-list">${statusItems.map(([label, count, tone]) => `<div><i class="oi-${tone}"></i><span>${E(label)}</span><strong>${fmt(count)} 张</strong><em>${pct(rate(count, dashboard.badgeStatusTotal))}</em></div>`).join('')}</div></section></div>
  </div>`;
}

function modalRows(dashboard) {
  const schools = dashboard.claimSchoolRows;
  const classes = selectedSchool ? dashboard.claimClassRows.filter(row => row.school === selectedSchool) : [];
  const students = dashboard.claimStudentRows.filter(row => selectedClass
    ? row.school === selectedClass.school && row.grade === selectedClass.grade && row.className === selectedClass.className
    : !selectedSchool || row.school === selectedSchool);
  return { schools, classes, students };
}
function table(headers, rows) {
  return `<div class="tw oi-table"><table><thead><tr>${headers.map(header => `<th>${E(header)}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${headers.length}">暂无数据</td></tr>`}</tbody></table></div>`;
}
function showClaimModal() {
  const dashboard = dashboardFor(applied), { schools, classes, students } = modalRows(dashboard);
  const title = selectedClass ? `${selectedClass.grade}${selectedClass.className}` : selectedSchool || '当前待认领';
  const scope = selectedClass ? `${selectedClass.school}-${selectedClass.grade}${selectedClass.className}` : selectedSchool || '全部学校';
  const body = !selectedSchool ? table(['学校', '待认领班级', '涉及在读学生', '已认领', '当前待认领', '认领率', '操作'], schools.map((row, index) => `<tr><td>${E(row.school)}</td><td>${fmt(row.classCount)} 个</td><td>${fmt(row.enrolled)} 人</td><td>${fmt(row.claimed)} 人</td><td>${fmt(row.pendingClaim)} 人</td><td>${pct(row.claimRate)}</td><td><button type="button" class="lk" data-oi="school:${index}">查看班级</button></td></tr>`))
    : !selectedClass ? table(['年级', '班级', '在读学生', '已认领', '当前待认领', '认领率', '操作'], classes.map((row, index) => `<tr><td>${E(row.grade)}</td><td>${E(row.className)}</td><td>${fmt(row.enrolled)} 人</td><td>${fmt(row.claimed)} 人</td><td>${fmt(row.pendingClaim)} 人</td><td>${pct(row.claimRate)}</td><td><button type="button" class="lk" data-oi="class:${index}">查看学生</button></td></tr>`))
    : table(['序号', '学生编号', '学生姓名', '性别', '学校', '年级', '班级', '认领状态'], students.map((row, index) => `<tr><td>${index + 1}</td><td>${E(row.studentNo)}</td><td>${E(row.name)}</td><td>${E(row.gender)}</td><td>${E(row.school)}</td><td>${E(row.grade)}</td><td>${E(row.className)}</td><td>待认领</td></tr>`));
  claimLayer?.remove();
  claimLayer = document.createElement('div'); claimLayer.className = 'mask oi-modal';
  claimLayer.innerHTML = `<div class="dlg w3" role="dialog" aria-modal="true" aria-label="${E(title)}"><div class="dh">${selectedSchool ? '<button type="button" class="btn sm" data-oi="claimBack">← 返回</button>' : ''}${E(title)}<button type="button" class="x" data-oi="claimClose" aria-label="关闭">×</button></div><div class="db"><div class="oi-modal-summary"><strong>${fmt(students.length)} 人待认领</strong><span>${selectedClass ? '当前班级' : selectedSchool ? `${classes.length} 个班级` : '全部筛选范围'}</span><div class="oi-modal-actions">${selectedSchool && !selectedClass ? '<button type="button" class="btn" data-oi="exportClasses">导出当前班级明细</button>' : ''}<button type="button" class="btn" data-oi="exportStudents">导出待认领学生</button></div></div>${body}</div><div class="df"><button type="button" class="btn" data-oi="claimClose">关闭</button></div></div>`;
  document.body.append(claimLayer);
  claimLayer.dataset.scope = scope;
}
function downloadCsv(headers, rows, filename) {
  const quote = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const csv = '\ufeff' + [headers, ...rows].map(row => row.map(quote).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportCurrent(kind) {
  const dashboard = dashboardFor(applied), { classes, students } = modalRows(dashboard);
  const scope = claimLayer?.dataset.scope || '全部学校', date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
  if (kind === 'classes') {
    downloadCsv(['学校', '年级', '班级', '在读学生数', '应认领人数', '已认领人数', '当前待认领人数', '认领完成率'], classes.map(row => [row.school, row.grade, row.className, row.enrolled, row.claimRequired, row.claimed, row.pendingClaim, pct(row.claimRate)]), `${scope}-当前班级明细-${date}.csv`);
    toast(`已导出 ${classes.length} 个班级`);
  } else {
    downloadCsv(['学生编号', '学生姓名', '性别', '学校', '年级', '班级', '认领状态'], students.map(row => [row.studentNo, row.name, row.gender, row.school, row.grade, row.className, row.claimStatus]), `${scope}-待认领学生名单-${date}.csv`);
    toast(`已导出 ${students.length} 名待认领学生`);
  }
}
function xmlEsc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* 轻量纯前端 OOXML (.xlsx) 打包器（无外部依赖，标准 STORE ZIP + Excel 2007+ 格式） */
const CRC_TBL = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TBL[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function buildZip(files) {
  const enc = new TextEncoder();
  const locals = [], centrals = [];
  let offset = 0;
  for (const f of files) {
    const nameB = enc.encode(f.name);
    const dataB = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(dataB);
    const lh = new Uint8Array(30 + nameB.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, dataB.length, true); lv.setUint32(22, dataB.length, true);
    lv.setUint16(26, nameB.length, true);
    lh.set(nameB, 30);
    locals.push(lh, dataB);

    const ch = new Uint8Array(46 + nameB.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, dataB.length, true); cv.setUint32(24, dataB.length, true);
    cv.setUint16(28, nameB.length, true); cv.setUint32(42, offset, true);
    ch.set(nameB, 46);
    centrals.push(ch);
    offset += lh.length + dataB.length;
  }
  const cdSize = centrals.reduce((s, b) => s + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  return new Blob([...locals, ...centrals, eocd], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function colRef(idx) {
  let s = '', n = idx + 1;
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function buildXlsxBlob(sheets) {
  // Style IDs: 0=default, 1=title(merged bold), 2=header, 3=sum_str, 4=sum_int, 5=sum_amt, 6=sum_pct, 7=sum_dec, 8=cell_str, 9=cell_int, 10=cell_amt, 11=cell_pct, 12=cell_dec
  const styleIdx = { sum: { str: 3, int: 4, amt: 5, pct: 6, dec: 7 }, cell: { str: 8, int: 9, amt: 10, pct: 11, dec: 12 } };
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="4">
    <numFmt numFmtId="164" formatCode="#,##0"/>
    <numFmt numFmtId="165" formatCode="#,##0.00"/>
    <numFmt numFmtId="166" formatCode="0.00%"/>
    <numFmt numFmtId="167" formatCode="0.0"/>
  </numFmts>
  <fonts count="4">
    <font><sz val="10"/><color rgb="FF1F2329"/><name val="Microsoft YaHei"/></font>
    <font><b/><sz val="12"/><color rgb="FF1F2329"/><name val="Microsoft YaHei"/></font>
    <font><b/><sz val="10"/><color rgb="FF1F2329"/><name val="Microsoft YaHei"/></font>
    <font><b/><sz val="10"/><color rgb="FF016A26"/><name val="Microsoft YaHei"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE8F5E9"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF2F5FA"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF2FBF3"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border><left style="thin"><color rgb="FFDCE2EC"/></left><right style="thin"><color rgb="FFDCE2EC"/></right><top style="thin"><color rgb="FFDCE2EC"/></top><bottom style="thin"><color rgb="FFDCE2EC"/></bottom><diagonal/></border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="13">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="3" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="165" fontId="3" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="166" fontId="3" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="167" fontId="3" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;

  const files = [
    {
      name: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    },
    {
      name: '_rels/.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: 'xl/styles.xml', data: stylesXml },
  ];

  sheets.forEach((s, si) => {
    const lastCol = colRef(s.columns.length - 1);
    const colsXml = `<cols>${s.columns.map((c, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${Math.max(10, Math.round(c.width / 6.2))}" customWidth="1"/>`).join('')}</cols>`;
    const titleCells = s.columns.map((_, idx) => idx === 0
      ? `<c r="A1" s="1" t="inlineStr"><is><t>${xmlEsc(s.title)}</t></is></c>`
      : `<c r="${colRef(idx)}1" s="1"/>`
    ).join('');
    const row1 = `<row r="1" ht="30" customHeight="1">${titleCells}</row>`;
    const row2 = `<row r="2" ht="28" customHeight="1">${s.columns.map((c, idx) => `<c r="${colRef(idx)}2" s="2" t="inlineStr"><is><t>${xmlEsc(c.label)}</t></is></c>`).join('')}</row>`;
    const dataRows = s.rows.map((row, ri) => {
      const rNo = ri + 3;
      const map = row.isSummary ? styleIdx.sum : styleIdx.cell;
      const cells = s.columns.map((c, ci) => {
        const val = row.values[ci];
        const isNum = c.type !== 'str' && val != null && Number.isFinite(Number(val));
        const st = map[isNum ? c.type : 'str'];
        const ref = `${colRef(ci)}${rNo}`;
        if (isNum) return `<c r="${ref}" s="${st}"><v>${Number(val)}</v></c>`;
        return `<c r="${ref}" s="${st}" t="inlineStr"><is><t>${xmlEsc(val == null ? '—' : String(val))}</t></is></c>`;
      }).join('');
      return `<row r="${rNo}" ht="22" customHeight="1">${cells}</row>`;
    }).join('');
    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${colsXml}<sheetData>${row1}${row2}${dataRows}</sheetData><mergeCells count="1"><mergeCell ref="A1:${lastCol}1"/></mergeCells></worksheet>`;
    files.push({ name: `xl/worksheets/sheet${si + 1}.xml`, data: sheetXml });
  });
  return buildZip(files);
}

function resolvePeriodRangeStr() {
  if (applied.period === 'custom') return `${applied.startDate}~${applied.endDate}`;
  const end = new Date(DATA_AS_OF_DATE + 'T00:00:00');
  const pad = n => String(n).padStart(2, '0');
  const fmtD = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const days = applied.period === 'today' ? 1 : applied.period === '7d' ? 7 : 30;
  const start = new Date(end.getTime() - (days - 1) * 86400000);
  return `${fmtD(start)}~${fmtD(end)}`;
}

function exportOpsReport() {
  const rangeStr = resolvePeriodRangeStr();
  const toRatio = v => v == null ? null : Number(v) / 100;

  const attColumns = [
    { label: '统计维度 / 学校名称', width: 155, type: 'str' },
    { label: '应考勤人数', width: 92, type: 'int' },
    { label: '参与考勤人数', width: 98, type: 'int' },
    { label: '校徽使用人数', width: 98, type: 'int' },
    { label: '校徽使用人次', width: 98, type: 'int' },
    { label: '校徽使用率', width: 92, type: 'pct' },
    { label: '出勤率', width: 92, type: 'pct' },
  ];
  const badgeColumns = [
    { label: '统计维度 / 学校名称', width: 155, type: 'str' },
    { label: '周期内付费校徽总数', width: 122, type: 'int' },
    { label: '周期内付费总金额（元）', width: 138, type: 'amt' },
    { label: '周期内已退款校徽数', width: 122, type: 'int' },
    { label: '周期内已退款金额（元）', width: 138, type: 'amt' },
    { label: '周期内有效付费校徽数', width: 130, type: 'int' },
    { label: '周期内有效付费金额（元）', width: 146, type: 'amt' },
    { label: '累计全部付费校徽总数', width: 134, type: 'int' },
    { label: '累计全部付费总金额（元）', width: 150, type: 'amt' },
    { label: '累计已退款校徽数', width: 122, type: 'int' },
    { label: '累计已退款金额（元）', width: 134, type: 'amt' },
    { label: '累计有效付费校徽数', width: 128, type: 'int' },
    { label: '累计有效付费金额（元）', width: 142, type: 'amt' },
    { label: '已完成认领', width: 92, type: 'int' },
    { label: '当前待认领', width: 92, type: 'int' },
    { label: '认领完成率', width: 92, type: 'pct' },
    { label: '校徽总张数', width: 92, type: 'int' },
    { label: '涉及学生数', width: 92, type: 'int' },
    { label: '平均校徽张数（张/人）', width: 132, type: 'dec' },
    { label: '待核验（张）', width: 92, type: 'int' },
    { label: '已启用（张）', width: 92, type: 'int' },
    { label: '已停用（张）', width: 92, type: 'int' },
    { label: '校徽回收（张）', width: 98, type: 'int' },
    { label: '已退款（张）', width: 92, type: 'int' },
  ];

  const toAttRow = (label, d, isSummary = false) => ({
    isSummary,
    values: [
      label,
      d.totals.attendanceIncluded, d.totals.attendanceParticipants, d.totals.badgeUsers, d.totals.badgeCheckins,
      toRatio(d.badgeUseRate), toRatio(d.badgeAttendanceRate),
    ],
  });
  const toBadgeRow = (label, d, isSummary = false) => {
    const { totals: t, paymentMetrics: p, claimMetrics: c, badgeInventory: b } = d;
    return {
      isSummary,
      values: [
        label,
        p.paidBadgeTotal, p.paidAmountTotal,
        p.paidBadgeRefunded, p.paidAmountRefunded,
        p.paidBadgeValid, p.paidAmountValid,
        p.lifetimePaidBadgeTotal, p.lifetimePaidAmountTotal,
        p.lifetimePaidBadgeRefunded, p.lifetimePaidAmountRefunded,
        p.lifetimePaidBadgeValid, p.lifetimePaidAmountValid,
        c.claimedStudents, c.pendingClaimStudents, toRatio(c.claimRate),
        b.totalBadges, b.involvedStudents, Number(b.averageBadgesPerStudent.toFixed(1)),
        t.pending, t.enabled, t.disabled, t.recovery, t.refunded,
      ],
    };
  };

  const summaryDash = dashboardFor(applied);
  const schools = scopedSchools(applied).filter(s => applied.school === 'all' || s.id === applied.school);
  if (!schools.length) { toast('当前筛选结果为空，无可导出记录'); return; }
  const entries = schools.map(s => ({ s, d: dashboardFor({ ...applied, school: s.id }) }));

  // Sheet1 按出勤率从高到低排序
  const attSorted = entries.slice().sort((a, b) => (b.d.badgeAttendanceRate ?? -1) - (a.d.badgeAttendanceRate ?? -1) || a.s.name.localeCompare(b.s.name, 'zh-CN'));
  // Sheet2 按周期内有效付费校徽数从高到低排序
  const badgeSorted = entries.slice().sort((a, b) => (b.d.paymentMetrics?.paidBadgeValid || 0) - (a.d.paymentMetrics?.paidBadgeValid || 0) || a.s.name.localeCompare(b.s.name, 'zh-CN'));

  const blob = buildXlsxBlob([
    {
      name: '周期考勤指标',
      title: `${rangeStr}周期考勤指标`,
      columns: attColumns,
      rows: [toAttRow('汇总（当前筛选范围）', summaryDash, true), ...attSorted.map(({ s, d }) => toAttRow(s.name, d))],
    },
    {
      name: '周期校徽指标',
      title: `${rangeStr}周期校徽指标`,
      columns: badgeColumns,
      rows: [toBadgeRow('汇总（当前筛选范围）', summaryDash, true), ...badgeSorted.map(({ s, d }) => toBadgeRow(s.name, d))],
    },
  ]);

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${rangeStr}周运营指标报表.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast(`已导出 ${rangeStr}周运营指标报表.xlsx（含周期考勤指标与周期校徽指标两张表）`);
}
document.addEventListener('change', event => {
  const mcKey = event.target?.dataset?.oiMcField;
  if (mcKey && state.active === 'opsIndicators') {
    mcDraft[mcKey] = event.target.value || (mcKey === 'agent' ? 'all' : '');
    if (mcKey === 'agent') { mcDraft.school = 'all'; render(); }
    return;
  }
  const key = event.target?.dataset?.oiField;
  if (!key || state.active !== 'opsIndicators') return;
  draft[key] = event.target.value || (key === 'agent' ? 'all' : '');
  if (key === 'agent') { draft.school = 'all'; draft.grade = 'all'; render(); }
  if (key === 'school') { draft.grade = 'all'; render(); }
}, true);
document.addEventListener('click', event => {
  const action = event.target.closest('[data-oi]')?.dataset.oi;
  if (!action) {
    if (claimLayer && event.target === claimLayer) { claimLayer.remove(); claimLayer = null; }
    return;
  }
  event.preventDefault(); event.stopImmediatePropagation();
  const [type, value] = action.split(':');
  if (type === 'tab') { activeTab = value === 'moralCard' ? 'moralCard' : 'badge'; render(); }
  else if (type === 'query') { rangeError = draft.period === 'custom' ? validateCustomRange(draft.startDate, draft.endDate) : ''; if (rangeError) rangeOpen = true; else applied = { ...draft }; render(); }
  else if (type === 'reset') { draft = { ...DEFAULT }; applied = { ...DEFAULT }; rangeOpen = false; rangeError = ''; render(); }
  else if (type === 'period') { draft.period = value; rangeOpen = value === 'custom'; rangeError = ''; if (value !== 'custom') applied = { ...applied, period: value }; render(); }
  else if (type === 'applyRange') { rangeError = validateCustomRange(draft.startDate, draft.endDate); if (!rangeError) applied = { ...applied, period: 'custom', startDate: draft.startDate, endDate: draft.endDate }; render(); }
  else if (type === 'mcQuery') { mcRangeError = mcDraft.period === 'custom' ? validateCustomRange(mcDraft.startDate, mcDraft.endDate) : ''; if (mcRangeError) mcRangeOpen = true; else mcApplied = { ...mcDraft }; render(); }
  else if (type === 'mcReset') { mcDraft = { ...MC_DEFAULT }; mcApplied = { ...MC_DEFAULT }; mcRangeOpen = false; mcRangeError = ''; render(); }
  else if (type === 'mcPeriod') { mcDraft.period = value; mcRangeOpen = value === 'custom'; mcRangeError = ''; if (value !== 'custom') mcApplied = { ...mcApplied, period: value }; render(); }
  else if (type === 'mcApplyRange') { mcRangeError = validateCustomRange(mcDraft.startDate, mcDraft.endDate); if (!mcRangeError) mcApplied = { ...mcApplied, period: 'custom', startDate: mcDraft.startDate, endDate: mcDraft.endDate }; render(); }
  else if (type === 'mcExportReport') exportMoralCardReport();
  else if (type === 'claimOpen') { selectedSchool = ''; selectedClass = null; showClaimModal(); }
  else if (type === 'claimClose') { claimLayer?.remove(); claimLayer = null; }
  else if (type === 'claimBack') { if (selectedClass) selectedClass = null; else selectedSchool = ''; showClaimModal(); }
  else if (type === 'school') { selectedSchool = dashboardFor(applied).claimSchoolRows[Number(value)]?.school || ''; selectedClass = null; showClaimModal(); }
  else if (type === 'class') { selectedClass = dashboardFor(applied).claimClassRows.filter(row => row.school === selectedSchool)[Number(value)] || null; showClaimModal(); }
  else if (type === 'exportStudents') exportCurrent('students');
  else if (type === 'exportClasses') exportCurrent('classes');
  else if (type === 'exportReport') exportOpsReport();
}, true);
document.addEventListener('keydown', event => { if (event.key === 'Escape' && claimLayer) { claimLayer.remove(); claimLayer = null; } }, true);
