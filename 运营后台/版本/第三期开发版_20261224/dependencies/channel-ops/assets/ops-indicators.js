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
let claimLayer = null, selectedSchool = '', selectedClass = null;

P.opsIndicators = { t: '运营指标', type: 'opsIndicators' };
ICON.metrics = '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>';
MENU.splice(1, 0, { k: 'opsIndicators', t: '运营指标', ic: 'metrics' });
CUSTOM.opsIndicators = renderIndicators;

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
  const dashboard = dashboardFor(applied), { totals, paymentMetrics: payment, claimMetrics: claim, badgeInventory } = dashboard;
  const agentLabel = applied.agent === 'all' ? '全部渠道' : applied.agent === 'direct' ? '公司直营' : S.agents.find(a => a.id === applied.agent)?.agentName || '代理商已删除';
  const schoolLabel = agentLabel + ' / ' + (applied.school === 'all' ? '全部学校' : S.schools.find(s => s.id === applied.school)?.name || '学校已删除');
  const periodLabel = applied.period === 'custom' ? `${applied.startDate} 至 ${applied.endDate}` : PERIODS.find(item => item.value === applied.period)?.label || '近 30 天';
  const statusItems = [
    ['待核验', totals.pending, 'orange'], ['已启用', totals.enabled, 'green'], ['已停用', totals.disabled, 'gray'],
    ['校徽回收', totals.recovery, 'blue'], ['已退款', totals.refunded, 'red'],
  ];
  const activePeriod = rangeOpen ? 'custom' : applied.period;
  return `<div class="ops-indicators" data-ops-indicators>
    <div class="oi-title"><div class="ph"><h2>运营指标</h2><p>校徽使用、付费与学生认领概览</p></div><span class="oi-update">演示数据截至 ${E(DATA_AS_OF_DATE)} 09:00</span></div>
    <section class="oi-filter"><div class="oi-filter-head"><strong>筛选范围</strong><small>作用于全部指标</small></div><div class="oi-filter-row">
      ${selectField('渠道', 'agent', [['all', '全部渠道'], ['direct', '公司直营'], ...S.agents.filter(a => !a.deleted).map(a => [a.id, a.agentName])])}
      ${selectField('校区 / 学校', 'school', [['all', '全部学校'], ...scopedSchools(draft).map(school => [school.id, school.name])])}
      ${selectField('年级', 'grade', [['all', '全部年级'], ...gradesFor(draft).map(grade => [grade, grade])])}
      ${selectField('学生类型', 'studentType', [['all', '全部类型'], ...STUDENT_TYPE_ORDER.map(type => [type, type])])}
      <div class="oi-filter-actions"><button type="button" class="btn" data-oi="reset">重置</button><button type="button" class="btn pri" data-oi="query">查询</button></div>
    </div></section>
    <section class="oi-block"><div class="oi-section-head"><div><h3>周期运营指标</h3><p>校徽使用与付费校徽随统计周期变化</p></div><div class="oi-period-tools"><span class="oi-scope">${E(schoolLabel)}</span><div class="oi-period" role="group" aria-label="运营指标统计周期">${PERIODS.map(item => `<button type="button" class="${activePeriod === item.value ? 'on' : ''}" data-oi="period:${item.value}">${E(item.label)}</button>`).join('')}</div><button type="button" class="btn" data-oi="exportReport">导出</button></div></div>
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
  if (type === 'query') { rangeError = draft.period === 'custom' ? validateCustomRange(draft.startDate, draft.endDate) : ''; if (rangeError) rangeOpen = true; else applied = { ...draft }; render(); }
  else if (type === 'reset') { draft = { ...DEFAULT }; applied = { ...DEFAULT }; rangeOpen = false; rangeError = ''; render(); }
  else if (type === 'period') { draft.period = value; rangeOpen = value === 'custom'; rangeError = ''; if (value !== 'custom') applied = { ...applied, period: value }; render(); }
  else if (type === 'applyRange') { rangeError = validateCustomRange(draft.startDate, draft.endDate); if (!rangeError) applied = { ...applied, period: 'custom', startDate: draft.startDate, endDate: draft.endDate }; render(); }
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
