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
const pct = value => value == null ? '—' : `${Number(value).toFixed(1)}%`;
const E = esc;
let draft = { ...DEFAULT }, applied = { ...DEFAULT }, rangeOpen = false, rangeError = '';
let claimLayer = null, selectedSchool = '', selectedClass = null;

P.opsIndicators = { t: '运营指标', type: 'opsIndicators' };
ICON.metrics = '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>';
MENU.splice(1, 0, { k: 'opsIndicators', t: '运营指标', ic: 'metrics' });
CUSTOM.opsIndicators = renderIndicators;

function selectField(label, key, options) {
  return `<label class="oi-field"><span>${E(label)}</span><select class="sel" data-oi-field="${key}" ${key === 'agent' && options.length - 1 > 10 ? 'data-field="渠道"' : ''} aria-label="${E(label)}">${options.map(([value, text]) => `<option value="${E(value)}" ${String(draft[key]) === String(value) ? 'selected' : ''}>${E(text)}</option>`).join('')}</select></label>`;
}
function metric(label, value, unit, detail, definition, tone) {
  return `<div class="oi-metric oi-${tone}" title="${E(definition)}"><div class="oi-metric-label"><i></i>${E(label)} <span class="oi-help" aria-label="${E(definition)}">ⓘ</span></div><div class="oi-metric-value"><strong>${unit === '%' ? value == null ? '—' : Number(value).toFixed(1) : fmt(value)}</strong><small>${value == null && unit === '%' ? '' : E(unit)}</small></div><p>${E(detail)}</p></div>`;
}
function summaryValue(label, value, unit, definition, action = '') {
  return `<div class="oi-summary-value" title="${E(definition)}"><span>${E(label)} <span class="oi-help">ⓘ</span></span><div>${action ? `<button type="button" class="oi-value-link" data-oi="${action}">${fmt(value)} ${E(unit)} ›</button>` : `<strong>${unit === '%' ? pct(value) : fmt(value) + ' ' + E(unit)}</strong>`}</div></div>`;
}
function paidCard(label, total, refunded, valid, unit, definition) {
  const fmtVal = v => unit === '元' ? `¥${fmt(v)}` : `${fmt(v)} ${E(unit)}`;
  return `<div class="oi-paid-card" title="${E(definition)}">
    <div class="oi-paid-label">${E(label)} <span class="oi-help" aria-label="${E(definition)}">ⓘ</span></div>
    <div class="oi-paid-main">${fmtVal(total)}</div>
    <div class="oi-paid-split">
      <span class="oi-paid-ref">已退款 <b>${fmtVal(refunded)}</b></span>
      <span class="oi-paid-sep">｜</span>
      <span class="oi-paid-ok">有效付费 <b>${fmtVal(valid)}</b></span>
    </div>
  </div>`;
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
        ${metric('应考勤人数', totals.attendanceIncluded, '人', '本期至少有 1 个应考勤时段', '统计周期内至少存在 1 个应考勤时段的去重学生数。', 'cyan')}
        ${metric('参与考勤人数', totals.attendanceParticipants, '人', '本期至少产生 1 次考勤记录', '统计周期内至少产生 1 次有效考勤记录的去重学生数。', 'green')}
        ${metric('校徽使用人数', totals.badgeUsers, '人', '本期至少使用校徽打卡 1 次', '统计周期内至少使用校徽完成 1 次有效打卡的去重学生数。', 'purple')}
        ${metric('校徽使用人次', totals.badgeCheckins, '次', '本期有效校徽打卡记录数', '统计周期内通过校徽完成的有效打卡记录累计数。', 'blue')}
        ${metric('校徽使用率', dashboard.badgeUseRate, '%', `${fmt(totals.badgeCheckins)} / ${fmt(totals.expectedCheckins)}，应打卡次数`, '校徽使用人次 ÷ 应打卡次数 × 100%。', 'orange')}
        ${metric(
          '校徽考勤率',
          dashboard.badgeAttendanceRate,
          '%',
          dashboard.badgeAttendanceMode === 'today'
            ? `${fmt(dashboard.badgeAttendanceNumerator)} / ${fmt(dashboard.badgeAttendanceDenominator)}，出勤人数 / 总在读学生数`
            : `${fmt(dashboard.badgeAttendanceNumerator)} / ${fmt(dashboard.badgeAttendanceDenominator)}，出勤人次 / 应出勤人次`,
          '当前筛选条件（含时间）下的校徽考勤率。计算规则：当所选时间为单日（今日或自定义单日）时，按「出勤人数 ÷ 总在读学生数 × 100%」计算；当所选时间为多日（近7天、近30天或自定义多日）时，按「出勤人次 ÷ 应出勤人次 × 100%」计算。',
          'teal'
        )}
      </div>
      <div class="oi-subcard">
        <div class="oi-subhead"><div><h4>付费校徽</h4><p>区分「当前筛选与周期」与「全平台历史累计（不受筛选影响）」，均拆解总数 = 已退款 + 有效付费</p></div></div>
        <div class="oi-paid-groups">
          <div class="oi-paid-group">
            <div class="oi-paid-group-hd"><strong>当前筛选与周期</strong><span class="oi-scope">${E(periodLabel)} · ${E(schoolLabel)}</span></div>
            <div class="oi-paid-grid">
              ${paidCard('付费校徽总数', payment.paidBadgeTotal, payment.paidBadgeRefunded, payment.paidBadgeValid, '个', '当前筛选条件（含时间）下付款办理的付费校徽总数。其中：「已退款」统计该批付款办理校徽中截至目前已退款的校徽数量；「有效付费」统计该批付款办理校徽中截至目前未退款的有效办理数量。恒满足公式：付费校徽总数 − 已退款校徽数 = 有效付费校徽数。')}
              ${paidCard('付费总金额', payment.paidAmountTotal, payment.paidAmountRefunded, payment.paidAmountValid, '元', '当前筛选条件（含时间）下付款办理的订单实付总金额（单位：元）。其中：「已退款」统计该批付款办理订单中截至目前已退款的总金额；「有效付费」统计该批付款办理订单中截至目前未退款的有效实付金额。恒满足公式：付费总金额 − 已退款金额 = 有效付费金额。')}
            </div>
          </div>
          <div class="oi-paid-group oi-paid-group-all">
            <div class="oi-paid-group-hd"><strong>全部累计（全平台）</strong><span class="oi-scope oi-scope-gray">不受筛选条件与统计周期影响</span></div>
            <div class="oi-paid-grid">
              ${paidCard('全部付费校徽总数', payment.lifetimePaidBadgeTotal, payment.lifetimePaidBadgeRefunded, payment.lifetimePaidBadgeValid, '个', '全平台历史累计付款办理的全部付费校徽总数，不受当前筛选条件（含时间）影响。其中：「已退款」统计截至目前全平台累计已退款的校徽数量；「有效付费」统计截至目前未退款的有效付费校徽数量。恒满足公式：全部付费校徽总数 − 累计已退款校徽数 = 全部有效付费校徽数。')}
              ${paidCard('全部付费总金额', payment.lifetimePaidAmountTotal, payment.lifetimePaidAmountRefunded, payment.lifetimePaidAmountValid, '元', '全平台历史累计付款办理订单的实付总金额（单位：元），不受当前筛选条件（含时间）影响。其中：「已退款」统计截至目前全平台累计已退款的总金额；「有效付费」统计截至目前未退款的有效付费总金额。恒满足公式：全部付费总金额 − 累计已退款金额 = 全部有效付费金额。')}
            </div>
          </div>
        </div>
      </div>
    </section>
    <div class="oi-section-head oi-current"><div><h3>当前状态</h3><p>学生认领和校徽状态分布不受统计周期控制</p></div><span class="oi-scope">${E(schoolLabel)}</span></div>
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

function buildExcelXml(sheets) {
  const styles = `<Styles>
    <Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/><Font ss:FontName="Microsoft YaHei" ss:Size="10" ss:Color="#1F2329"/></Style>
    <Style ss:ID="hd"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/><Font ss:FontName="Microsoft YaHei" ss:Size="10" ss:Bold="1" ss:Color="#1F2329"/><Interior ss:Color="#F2F5FA" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D0D7E2"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D0D7E2"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E8EF"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E8EF"/></Borders></Style>
    <Style ss:ID="sum_str"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/><Font ss:FontName="Microsoft YaHei" ss:Size="10" ss:Bold="1" ss:Color="#016A26"/><Interior ss:Color="#F2FBF3" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBEBD0"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E8EF"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E8EF"/></Borders></Style>
    <Style ss:ID="sum_int"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Microsoft YaHei" ss:Size="10" ss:Bold="1" ss:Color="#016A26"/><Interior ss:Color="#F2FBF3" ss:Pattern="Solid"/><NumberFormat ss:Format="#,##0"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBEBD0"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E8EF"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E8EF"/></Borders></Style>
    <Style ss:ID="sum_amt"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Microsoft YaHei" ss:Size="10" ss:Bold="1" ss:Color="#016A26"/><Interior ss:Color="#F2FBF3" ss:Pattern="Solid"/><NumberFormat ss:Format="#,##0.00"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBEBD0"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E8EF"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E8EF"/></Borders></Style>
    <Style ss:ID="sum_pct"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Microsoft YaHei" ss:Size="10" ss:Bold="1" ss:Color="#016A26"/><Interior ss:Color="#F2FBF3" ss:Pattern="Solid"/><NumberFormat ss:Format="0.00%"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBEBD0"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E8EF"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E8EF"/></Borders></Style>
    <Style ss:ID="sum_dec"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Microsoft YaHei" ss:Size="10" ss:Bold="1" ss:Color="#016A26"/><Interior ss:Color="#F2FBF3" ss:Pattern="Solid"/><NumberFormat ss:Format="0.0"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBEBD0"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E8EF"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E8EF"/></Borders></Style>
    <Style ss:ID="cell_str"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/><Font ss:FontName="Microsoft YaHei" ss:Size="10" ss:Color="#1F2329"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/></Borders></Style>
    <Style ss:ID="cell_int"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Microsoft YaHei" ss:Size="10" ss:Color="#1F2329"/><NumberFormat ss:Format="#,##0"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/></Borders></Style>
    <Style ss:ID="cell_amt"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Microsoft YaHei" ss:Size="10" ss:Color="#1F2329"/><NumberFormat ss:Format="#,##0.00"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/></Borders></Style>
    <Style ss:ID="cell_pct"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Microsoft YaHei" ss:Size="10" ss:Color="#1F2329"/><NumberFormat ss:Format="0.00%"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/></Borders></Style>
    <Style ss:ID="cell_dec"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Microsoft YaHei" ss:Size="10" ss:Color="#1F2329"/><NumberFormat ss:Format="0.0"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#EEF0F4"/></Borders></Style>
  </Styles>`;

  const sheetXml = sheets.map(({ name, columns, rows }) => {
    const colDefs = columns.map(c => `<Column ss:AutoFitWidth="0" ss:Width="${c.width}"/>`).join('');
    const headerRow = `<Row ss:Height="28">${columns.map(c => `<Cell ss:StyleID="hd"><Data ss:Type="String">${xmlEsc(c.label)}</Data></Cell>`).join('')}</Row>`;
    const dataRows = rows.map(row => {
      const prefix = row.isSummary ? 'sum_' : 'cell_';
      const cells = columns.map((c, idx) => {
        const val = row.values[idx];
        const isNum = c.type !== 'str' && val != null && Number.isFinite(Number(val));
        const styleId = prefix + (isNum ? c.type : 'str');
        const dataType = isNum ? 'Number' : 'String';
        const text = isNum ? String(Number(val)) : (val == null ? '—' : String(val));
        return `<Cell ss:StyleID="${styleId}"><Data ss:Type="${dataType}">${xmlEsc(text)}</Data></Cell>`;
      }).join('');
      return `<Row ss:Height="24">${cells}</Row>`;
    }).join('');
    return `<Worksheet ss:Name="${xmlEsc(name)}"><Table>${colDefs}${headerRow}${dataRows}</Table></Worksheet>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>\r\n<?mso-application progid="Excel.Sheet"?>\r\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${styles}${sheetXml}</Workbook>`;
}

function exportOpsReport() {
  const periodLabel = applied.period === 'custom'
    ? `${applied.startDate} 至 ${applied.endDate}`
    : PERIODS.find(item => item.value === applied.period)?.label || '近 30 天';
  const columns = [
    { label: '统计维度 / 学校名称', width: 155, type: 'str' },
    { label: '统计周期', width: 130, type: 'str' },
    { label: '应考勤人数', width: 92, type: 'int' },
    { label: '参与考勤人数', width: 98, type: 'int' },
    { label: '校徽使用人数', width: 98, type: 'int' },
    { label: '校徽使用人次', width: 98, type: 'int' },
    { label: '校徽使用率', width: 92, type: 'pct' },
    { label: '校徽考勤率', width: 92, type: 'pct' },
    { label: '筛选-付费校徽总数', width: 118, type: 'int' },
    { label: '筛选-已退款校徽数', width: 118, type: 'int' },
    { label: '筛选-有效付费校徽数', width: 124, type: 'int' },
    { label: '筛选-付费总金额（元）', width: 132, type: 'amt' },
    { label: '筛选-已退款金额（元）', width: 132, type: 'amt' },
    { label: '筛选-有效付费金额（元）', width: 138, type: 'amt' },
    { label: '全量-全部付费校徽总数', width: 132, type: 'int' },
    { label: '全量-累计已退款校徽数', width: 132, type: 'int' },
    { label: '全量-有效付费校徽数', width: 126, type: 'int' },
    { label: '全量-全部付费总金额（元）', width: 146, type: 'amt' },
    { label: '全量-累计已退款金额（元）', width: 146, type: 'amt' },
    { label: '全量-有效付费金额（元）', width: 140, type: 'amt' },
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
  const toRatio = v => v == null ? null : Number(v) / 100;
  const toRow = (label, d, isSummary = false) => {
    const { totals: t, paymentMetrics: p, claimMetrics: c, badgeInventory: b } = d;
    return {
      isSummary,
      values: [
        label, periodLabel,
        t.attendanceIncluded, t.attendanceParticipants, t.badgeUsers, t.badgeCheckins, toRatio(d.badgeUseRate), toRatio(d.badgeAttendanceRate),
        p.paidBadgeTotal, p.paidBadgeRefunded, p.paidBadgeValid,
        p.paidAmountTotal, p.paidAmountRefunded, p.paidAmountValid,
        p.lifetimePaidBadgeTotal, p.lifetimePaidBadgeRefunded, p.lifetimePaidBadgeValid,
        p.lifetimePaidAmountTotal, p.lifetimePaidAmountRefunded, p.lifetimePaidAmountValid,
        c.claimedStudents, c.pendingClaimStudents, toRatio(c.claimRate),
        b.totalBadges, b.involvedStudents, Number(b.averageBadgesPerStudent.toFixed(1)),
        t.pending, t.enabled, t.disabled, t.recovery, t.refunded,
      ],
    };
  };

  const summaryDash = dashboardFor(applied);
  // 按「学校账号」菜单的创建顺序排列学校
  const schoolsOrdered = scopedSchools(applied)
    .map((s, idx) => ({ s, idx }))
    .filter(({ s }) => applied.school === 'all' || s.id === applied.school)
    .sort((a, b) => String(a.s.createdAt || '').localeCompare(String(b.s.createdAt || '')) || a.idx - b.idx)
    .map(({ s }) => s);

  const schoolEntries = schoolsOrdered.map(s => ({ s, d: dashboardFor({ ...applied, school: s.id }) }));
  const sheet1Rows = [
    toRow('汇总（当前筛选范围）', summaryDash, true),
    ...schoolEntries.map(({ s, d }) => toRow(s.name, d)),
  ];

  // Sheet2：仅保留当前筛选与周期「有效付费校徽数不为 0」的所有学校（全部列保留）
  const paidEntries = schoolEntries.filter(({ d }) => (d.paymentMetrics?.paidBadgeValid || 0) > 0);
  const paidSchoolIds = new Set(paidEntries.map(({ s }) => s.id));
  const paidCohorts = scopedCohorts(applied).filter(row => paidSchoolIds.has(row.schoolId));
  const paidSummaryDash = buildDashboard({ ...applied, school: 'all', cohorts: paidCohorts });
  const sheet2Rows = [
    toRow('汇总（有效付费学校）', paidSummaryDash, true),
    ...paidEntries.map(({ s, d }) => toRow(s.name, d)),
  ];

  const xml = buildExcelXml([
    { name: '全部学校指标', columns, rows: sheet1Rows },
    { name: '有效付费学校明细', columns, rows: sheet2Rows },
  ]);
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
  const url = URL.createObjectURL(new Blob(['\ufeff' + xml], { type: 'application/vnd.ms-excel;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = `运营指标报表-${date}.xls`; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`已导出双 Sheet 报表（Sheet1 含 ${schoolsOrdered.length} 所学校，Sheet2 含 ${paidEntries.length} 所有效付费学校）`);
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
