// 复制自校务管理原型/年级班级运营指标/src/analytics/dashboardData.js（2026-11-23）。
// 运管端页面复用原演示口径与样例数据；正式数据服务尚未接入。
export const PERIODS = Object.freeze([
  { value: "today", label: "今日", attendanceFactor: 0.94, participantFactor: 0.38, badgeUseFactor: 0.32, expectedSessions: 2, checkinRateFactor: 0.92 },
  { value: "7d", label: "近 7 天", attendanceFactor: 0.98, participantFactor: 0.84, badgeUseFactor: 0.79, expectedSessions: 10, checkinRateFactor: 0.96 },
  { value: "30d", label: "近 30 天", attendanceFactor: 1, participantFactor: 1, badgeUseFactor: 1, expectedSessions: 40, checkinRateFactor: 1 },
  { value: "custom", label: "自定义" },
]);

export const DATA_AS_OF_DATE = "2026-10-10";
export const DEFAULT_CUSTOM_RANGE = Object.freeze({ startDate: "2026-09-11", endDate: DATA_AS_OF_DATE });
export const MAX_CUSTOM_RANGE_DAYS = 366;

const BADGE_UNIT_PRICE = 30;

function computePaidFromRows(rows, periodScale = 1, isLifetime = false) {
  const totalBadges = rows.reduce((sum, r) => sum + Math.round(((r.enabled || 0) + (r.refunded || 0)) * 0.62 * periodScale), 0);
  // 筛选周期内全部订单中已退款的校徽数（用于计算有效付费）
  const cohortRefundedBadges = rows.reduce((sum, r) => sum + Math.min(Math.round(((r.enabled || 0) + (r.refunded || 0)) * 0.62 * periodScale), Math.round((r.refunded || 0) * 1.6 * periodScale)), 0);
  // 有效付费保持原公式：周期内全部订单付费总数 − 周期内全部订单中退款的校徽数
  const validBadges = Math.max(0, totalBadges - cohortRefundedBadges);
  // 周期内「已退款」按退款时间统计（含往期订单在本周期退款的部分，不限原订单是否在当前周期）
  const crossPeriodRefunds = isLifetime || !totalBadges ? 0 : Math.max(1, Math.round(cohortRefundedBadges * 0.25));
  const refundedBadges = cohortRefundedBadges + crossPeriodRefunds;
  const totalAmount = totalBadges * BADGE_UNIT_PRICE;
  const cohortRefundedAmount = cohortRefundedBadges * BADGE_UNIT_PRICE;
  const refundedAmount = refundedBadges * BADGE_UNIT_PRICE;
  const validAmount = Math.max(0, totalAmount - cohortRefundedAmount);
  return {
    paidBadgeTotal: totalBadges,
    paidBadgeRefunded: refundedBadges,
    paidBadgeValid: validBadges,
    paidAmountTotal: totalAmount,
    paidAmountRefunded: refundedAmount,
    paidAmountValid: validAmount,
  };
}

export const CLAIM_STATUS = Object.freeze({
  pendingReview: "待审核",
  pending: "待认领",
  claimed: "已认领",
});

export function resolveClaimStatus({ source, reviewStatus, claimedParentCount = 0 }) {
  if (source === "家长添加") {
    return reviewStatus === "审核通过" ? CLAIM_STATUS.claimed : CLAIM_STATUS.pendingReview;
  }
  return claimedParentCount > 0 ? CLAIM_STATUS.claimed : CLAIM_STATUS.pending;
}

export const COHORTS = Object.freeze([
  { school: "阳光实验学校", grade: "一年级", studentType: "走读生", enrolled: 320, claimed: 302, claimRequired: 260, pendingClaim: 18, attendanceIncluded: 290, attendanceParticipants: 268, enabledDuringPeriod: 254, badgeUsers: 220, pending: 20, enabled: 236, disabled: 14, recovery: 4, refunded: 3, pendingOver7: 5, enabledNoAttendance: 18 },
  { school: "阳光实验学校", grade: "二年级", studentType: "走读生", enrolled: 300, claimed: 282, claimRequired: 240, pendingClaim: 18, attendanceIncluded: 276, attendanceParticipants: 260, enabledDuringPeriod: 245, badgeUsers: 218, pending: 14, enabled: 230, disabled: 18, recovery: 5, refunded: 4, pendingOver7: 4, enabledNoAttendance: 12 },
  { school: "阳光实验学校", grade: "七年级", studentType: "住宿生", enrolled: 290, claimed: 275, claimRequired: 230, pendingClaim: 15, attendanceIncluded: 282, attendanceParticipants: 270, enabledDuringPeriod: 265, badgeUsers: 240, pending: 9, enabled: 254, disabled: 16, recovery: 6, refunded: 4, pendingOver7: 3, enabledNoAttendance: 10 },
  { school: "阳光实验学校", grade: "八年级", studentType: "半寄宿生", enrolled: 190, claimed: 175, claimRequired: 150, pendingClaim: 15, attendanceIncluded: 175, attendanceParticipants: 160, enabledDuringPeriod: 150, badgeUsers: 120, pending: 12, enabled: 140, disabled: 15, recovery: 5, refunded: 3, pendingOver7: 4, enabledNoAttendance: 20 },
  { school: "曲水一中", grade: "七年级", studentType: "走读生", enrolled: 370, claimed: 343, claimRequired: 300, pendingClaim: 27, attendanceIncluded: 342, attendanceParticipants: 322, enabledDuringPeriod: 305, badgeUsers: 268, pending: 22, enabled: 286, disabled: 20, recovery: 6, refunded: 5, pendingOver7: 6, enabledNoAttendance: 25 },
  { school: "曲水一中", grade: "八年级", studentType: "住宿生", enrolled: 320, claimed: 299, claimRequired: 260, pendingClaim: 21, attendanceIncluded: 304, attendanceParticipants: 288, enabledDuringPeriod: 280, badgeUsers: 250, pending: 15, enabled: 268, disabled: 17, recovery: 7, refunded: 5, pendingOver7: 5, enabledNoAttendance: 23 },
  { school: "曲水一中", grade: "九年级", studentType: "其他", enrolled: 64, claimed: 57, claimRequired: 52, pendingClaim: 7, attendanceIncluded: 50, attendanceParticipants: 42, enabledDuringPeriod: 43, badgeUsers: 35, pending: 6, enabled: 42, disabled: 7, recovery: 2, refunded: 2, pendingOver7: 2, enabledNoAttendance: 8 },
  { school: "满城小学", grade: "一年级", studentType: "走读生", enrolled: 380, claimed: 351, claimRequired: 310, pendingClaim: 29, attendanceIncluded: 346, attendanceParticipants: 324, enabledDuringPeriod: 306, badgeUsers: 259, pending: 16, enabled: 292, disabled: 18, recovery: 6, refunded: 4, pendingOver7: 5, enabledNoAttendance: 24 },
  { school: "满城小学", grade: "二年级", studentType: "住宿生", enrolled: 202, claimed: 188, claimRequired: 162, pendingClaim: 14, attendanceIncluded: 192, attendanceParticipants: 177, enabledDuringPeriod: 179, badgeUsers: 152, pending: 10, enabled: 168, disabled: 12, recovery: 4, refunded: 3, pendingOver7: 3, enabledNoAttendance: 18 },
  { school: "满城小学", grade: "三年级", studentType: "半寄宿生", enrolled: 50, claimed: 46, claimRequired: 40, pendingClaim: 4, attendanceIncluded: 43, attendanceParticipants: 38, enabledDuringPeriod: 40, badgeUsers: 33, pending: 2, enabled: 38, disabled: 3, recovery: 1, refunded: 1, pendingOver7: 0, enabledNoAttendance: 1 },
]);

// 全平台历史全量付费汇总（不受任何筛选条件与统计周期影响）
export const LIFETIME_PAYMENT_ALL = Object.freeze(computePaidFromRows(COHORTS, 1.45, true));
export const PAYMENT_METRICS = LIFETIME_PAYMENT_ALL;

export const STUDENT_TYPE_ORDER = Object.freeze(["走读生", "住宿生", "半寄宿生", "其他"]);

const SUM_FIELDS = [
  "enrolled",
  "claimed",
  "claimRequired",
  "pendingClaim",
  "attendanceIncluded",
  "attendanceParticipants",
  "presentStudents",
  "presentAttendanceTimes",
  "expectedAttendanceTimes",
  "enabledDuringPeriod",
  "badgeUsers",
  "badgeCheckins",
  "expectedCheckins",
  "pending",
  "enabled",
  "disabled",
  "recovery",
  "refunded",
  "pendingOver7",
  "enabledNoAttendance",
];

export function rate(numerator, denominator) {
  return denominator ? (numerator / denominator) * 100 : null;
}

const STANDARD_GRADE_NAMES = Object.freeze({
  初一: "七年级",
  初二: "八年级",
  初三: "九年级",
});
const STANDARD_GRADE_ORDER = Object.freeze(["一年级", "二年级", "三年级", "四年级", "五年级", "六年级", "七年级", "八年级", "九年级", "高一", "高二", "高三"]);

export function standardGradeTypeName(gradeName) {
  return STANDARD_GRADE_NAMES[gradeName] || gradeName;
}

function gradeOrderValue(gradeName) {
  const index = STANDARD_GRADE_ORDER.indexOf(standardGradeTypeName(gradeName));
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

function dateValue(date) {
  const [year, month, day] = String(date || "").split("-").map(Number);
  return year && month && day ? Date.UTC(year, month - 1, day) : Number.NaN;
}

export function customRangeDays(startDate, endDate) {
  const start = dateValue(startDate);
  const end = dateValue(endDate);
  return Number.isFinite(start) && Number.isFinite(end) && end >= start
    ? Math.floor((end - start) / 86400000) + 1
    : 0;
}

export function validateCustomRange(startDate, endDate) {
  if (!startDate || !endDate) return "请选择完整的开始日期和结束日期";
  const days = customRangeDays(startDate, endDate);
  if (!days) return "开始日期不能晚于结束日期";
  if (endDate > DATA_AS_OF_DATE) return `结束日期不能晚于数据更新时间 ${DATA_AS_OF_DATE}`;
  if (days > MAX_CUSTOM_RANGE_DAYS) return `自定义日期最长支持 ${MAX_CUSTOM_RANGE_DAYS} 个自然日`;
  return "";
}

function customPeriodConfig(startDate, endDate) {
  const days = customRangeDays(startDate, endDate) || 30;
  const firstMonthProgress = Math.min(1, Math.max(0, (days - 1) / 29));
  const extendedProgress = Math.min(1, Math.max(0, (days - 30) / 336));
  return {
    attendanceFactor: 0.94 + 0.06 * firstMonthProgress + 0.06 * extendedProgress,
    participantFactor: 0.38 + 0.62 * firstMonthProgress + 0.08 * extendedProgress,
    badgeUseFactor: 0.32 + 0.68 * firstMonthProgress + 0.12 * extendedProgress,
    expectedSessions: Math.max(2, Math.round(days * 4 / 3)),
    checkinRateFactor: 0.92 + 0.08 * firstMonthProgress + 0.03 * extendedProgress,
  };
}

function resolvePeriodConfig({ period, startDate, endDate }) {
  if (period === "custom") return customPeriodConfig(startDate, endDate);
  return PERIODS.find((item) => item.value === period) || PERIODS.find((item) => item.value === "30d");
}

function scaledRow(row, config) {
  const attendanceIncluded = Math.min(row.enrolled, Math.round(row.attendanceIncluded * config.attendanceFactor));
  const attendanceParticipants = Math.min(attendanceIncluded, Math.round(row.attendanceParticipants * config.participantFactor));
  const presentStudents = Math.min(attendanceIncluded, Math.round(attendanceParticipants * 0.96));
  const badgeUsers = Math.min(row.enabledDuringPeriod, attendanceParticipants, Math.round(row.badgeUsers * config.badgeUseFactor));
  const expectedCheckins = attendanceIncluded * config.expectedSessions;
  const expectedAttendanceTimes = attendanceIncluded * config.expectedSessions;
  const baseCheckinRate = (rate(row.badgeUsers, row.enabledDuringPeriod) ?? 0) / 100;
  const basePresentRate = (rate(attendanceParticipants, attendanceIncluded) ?? 0) / 100;
  return {
    ...row,
    attendanceIncluded,
    attendanceParticipants,
    presentStudents,
    expectedAttendanceTimes,
    presentAttendanceTimes: Math.min(expectedAttendanceTimes, Math.round(expectedAttendanceTimes * Math.min(0.97, basePresentRate * 0.95))),
    badgeUsers,
    expectedCheckins,
    badgeCheckins: Math.round(expectedCheckins * Math.min(0.98, baseCheckinRate * 0.96 * config.checkinRateFactor)),
  };
}

export function filterCohorts(filters = {}) {
  const { period = "30d", school = "all", grade = "all", studentType = "all" } = filters;
  const periodConfig = resolvePeriodConfig({ ...filters, period });
  return (filters.cohorts || COHORTS)
    .filter((row) => school === "all" || row.school === school)
    .filter((row) => grade === "all" || (school === "all" ? standardGradeTypeName(row.grade) === grade : row.grade === grade))
    .filter((row) => studentType === "all" || row.studentType === studentType)
    .map((row) => scaledRow(row, periodConfig));
}

export function aggregateRows(rows) {
  return rows.reduce((totals, row) => {
    SUM_FIELDS.forEach((field) => {
      totals[field] += row[field] || 0;
    });
    return totals;
  }, Object.fromEntries(SUM_FIELDS.map((field) => [field, 0])));
}

export function studentTypeRows(rows) {
  return STUDENT_TYPE_ORDER
    .map((studentType) => {
      const totals = aggregateRows(rows.filter((row) => row.studentType === studentType));
      return {
        studentType,
        ...totals,
        badgeUseRate: rate(totals.badgeCheckins, totals.expectedCheckins),
      };
    })
    .filter((row) => row.enrolled > 0);
}

export function gradeOptions(school = "all", cohorts = COHORTS) {
  const rows = cohorts.filter((row) => school === "all" || row.school === school);
  const names = rows.map((row) => school === "all" ? standardGradeTypeName(row.grade) : row.grade);
  return [...new Set(names)].sort((left, right) => gradeOrderValue(left) - gradeOrderValue(right) || left.localeCompare(right, "zh-CN"));
}

function distributedValue(total, count, index) {
  return Math.floor(total / count) + (index < total % count ? 1 : 0);
}

export function claimClassRows(rows) {
  return rows
    .flatMap((row) => {
      const classCount = Math.max(1, Math.ceil(row.enrolled / 48));
      return Array.from({ length: classCount }, (_, index) => {
        const enrolled = distributedValue(row.enrolled, classCount, index);
        const claimRequired = Math.min(enrolled, distributedValue(row.claimRequired, classCount, index));
        const pendingClaim = Math.min(claimRequired, distributedValue(row.pendingClaim, classCount, index));
        return {
          school: row.school,
          grade: row.grade,
          className: `（${index + 1}）班`,
          enrolled,
          claimRequired,
          claimed: claimRequired - pendingClaim,
          pendingClaim,
          claimRate: rate(claimRequired - pendingClaim, claimRequired),
        };
      });
    })
    .filter((row) => row.pendingClaim > 0)
    .sort((left, right) => right.pendingClaim - left.pendingClaim || left.school.localeCompare(right.school, "zh-CN") || left.grade.localeCompare(right.grade, "zh-CN") || left.className.localeCompare(right.className, "zh-CN"));
}

const STUDENT_SURNAMES = Object.freeze(["王", "李", "张", "刘", "陈", "杨", "黄", "赵", "周", "吴", "徐", "孙", "胡", "朱", "高", "林", "何", "郭", "马", "罗"]);
const STUDENT_GIVEN_NAMES = Object.freeze(["宇轩", "欣怡", "浩然", "子涵", "雨桐", "晨曦", "思远", "佳琪", "俊杰", "诗涵", "博文", "一诺", "明轩", "紫涵", "子睿", "可欣", "亦辰", "婉清", "天佑", "书瑶"]);

export function claimStudentRows(classRows) {
  let studentIndex = 0;
  return classRows.flatMap((row) => Array.from({ length: row.pendingClaim }, () => {
    const sequence = studentIndex++;
    return {
      id: `pending-claim-${sequence + 1}`,
      studentNo: `XS${String(20260001 + sequence)}`,
      name: `${STUDENT_SURNAMES[sequence % STUDENT_SURNAMES.length]}${STUDENT_GIVEN_NAMES[Math.floor(sequence / STUDENT_SURNAMES.length) % STUDENT_GIVEN_NAMES.length]}`,
      gender: sequence % 2 === 0 ? "男" : "女",
      school: row.school,
      grade: row.grade,
      className: row.className,
      claimStatus: CLAIM_STATUS.pending,
    };
  }));
}

export function claimSchoolRows(classRows) {
  const schools = new Map();

  classRows.forEach((row) => {
    const current = schools.get(row.school) || {
      school: row.school,
      classCount: 0,
      enrolled: 0,
      claimed: 0,
      pendingClaim: 0,
    };
    current.classCount += 1;
    current.enrolled += row.enrolled;
    current.claimed += row.claimed;
    current.pendingClaim += row.pendingClaim;
    schools.set(row.school, current);
  });

  return [...schools.values()]
    .map((row) => ({
      ...row,
      claimRate: rate(row.claimed, row.claimed + row.pendingClaim),
    }))
    .sort((left, right) => right.pendingClaim - left.pendingClaim || left.school.localeCompare(right.school, "zh-CN"));
}

export function buildDashboard(filters = {}) {
  const rows = filterCohorts(filters);
  const totals = aggregateRows(rows);
  const classRows = claimClassRows(rows);
  const studentRows = claimStudentRows(classRows);
  const totalBadges = totals.pending + totals.enabled + totals.disabled + totals.recovery + totals.refunded;
  const involvedStudents = totals.enabledDuringPeriod;
  const isSingleDay = (filters.period || "30d") === "today"
    || (filters.period === "custom" && customRangeDays(filters.startDate, filters.endDate) === 1);
  const periodKey = filters.period || "30d";
  const periodDays = periodKey === "today" ? 1 : periodKey === "7d" ? 7 : periodKey === "30d" ? 30 : Math.max(1, customRangeDays(filters.startDate, filters.endDate) || 30);
  const paymentScale = periodKey === "today" ? 0.08 : periodKey === "7d" ? 0.32 : periodKey === "30d" ? 1 : Math.min(1.4, Math.max(0.08, periodDays / 30));
  const filteredPaid = computePaidFromRows(rows, paymentScale);
  return {
    totals,
    paymentMetrics: {
      ...filteredPaid,
      lifetimePaidBadgeTotal: LIFETIME_PAYMENT_ALL.paidBadgeTotal,
      lifetimePaidBadgeRefunded: LIFETIME_PAYMENT_ALL.paidBadgeRefunded,
      lifetimePaidBadgeValid: LIFETIME_PAYMENT_ALL.paidBadgeValid,
      lifetimePaidAmountTotal: LIFETIME_PAYMENT_ALL.paidAmountTotal,
      lifetimePaidAmountRefunded: LIFETIME_PAYMENT_ALL.paidAmountRefunded,
      lifetimePaidAmountValid: LIFETIME_PAYMENT_ALL.paidAmountValid,
    },
    paymentPeriod: periodKey,
    claimMetrics: {
      requiredStudents: totals.claimRequired,
      claimedStudents: totals.claimRequired - totals.pendingClaim,
      pendingClaimStudents: totals.pendingClaim,
      claimRate: rate(totals.claimRequired - totals.pendingClaim, totals.claimRequired),
    },
    claimClassRows: classRows,
    claimStudentRows: studentRows,
    claimSchoolRows: claimSchoolRows(classRows),
    typeRows: studentTypeRows(rows),
    badgeUseRate: rate(totals.badgeCheckins, totals.expectedCheckins),
    badgeAttendanceMode: isSingleDay ? "today" : "period",
    badgeAttendanceNumerator: isSingleDay ? totals.presentStudents : totals.presentAttendanceTimes,
    badgeAttendanceDenominator: isSingleDay ? totals.attendanceIncluded : totals.expectedAttendanceTimes,
    badgeAttendanceRate: isSingleDay
      ? rate(totals.presentStudents, totals.attendanceIncluded)
      : rate(totals.presentAttendanceTimes, totals.expectedAttendanceTimes),
    badgeInventory: {
      totalBadges,
      involvedStudents,
      averageBadgesPerStudent: involvedStudents ? totalBadges / involvedStudents : 0,
    },
    badgeStatusTotal: totalBadges,
  };
}
