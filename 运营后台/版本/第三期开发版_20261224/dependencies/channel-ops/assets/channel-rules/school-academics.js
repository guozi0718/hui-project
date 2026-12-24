// 学段／学制沿用上期规则；历史记录不迁移，最终保存重新统计当前使用量。
export const needsSystem = stages => (stages || []).some(x => ['小学', '初中'].includes(x));
export function normalizeAcademics(draft, previousStages = draft.enabledStages || []) {
  if (!needsSystem(draft.enabledStages)) draft.schoolSystem = '';
  else if (!needsSystem(previousStages) || !draft.schoolSystem) draft.schoolSystem = '六三制';
  return draft;
}
export function academicUsage(account, source, schoolIndex, year) {
  if (!account) return [];
  return (account.grades || []).map(g => {
    if (!source || schoolIndex < 0) return { ...g };
    const classes = (source.classes || []).filter(c => c.school === schoolIndex && c.gradeId === g.id && !c.deleted).length;
    const students = new Set((source.relations || []).filter(r => r.school === schoolIndex && r.gradeId === g.id
      && Number(r.year) === Number(year) && r.state === '在读' && r.effective !== false && !r.deleted).map(r => r.studentId)).size;
    return { ...g, classes, students };
  });
}
export function academicChange(account, draft, grades, gradeSpecs) {
  const stages = draft.enabledStages || [], system = needsSystem(stages) ? draft.schoolSystem || '六三制' : '';
  const usage = grades || [], oldStages = account?.stages || [], next = gradeSpecs(stages, system || '六三制');
  const lockedStages = oldStages.flatMap(stage => {
    const rows = usage.filter(g => g.stage === stage && (g.classes > 0 || g.students > 0));
    return rows.length ? [{ stage, classes: rows.reduce((n, g) => n + Number(g.classes || 0), 0),
      students: rows.reduce((n, g) => n + Number(g.students || 0), 0), rows }] : [];
  });
  const systemStudents = usage.filter(g => [6, 7, 8, 9].includes(g.type) && g.students > 0);
  let problem = stages.length ? '' : '请选择开设学段';
  const removed = lockedStages.filter(x => !stages.includes(x.stage));
  if (!problem && removed.length) problem = '无法取消学段：' + removed.map(x => `${x.stage}有${x.classes}个未删除班级、${x.students}名在读学生`).join('；');
  const systemChanged = !!account && needsSystem(oldStages) && needsSystem(stages) && account.system !== system;
  if (!problem && systemChanged && systemStudents.length) problem = '受影响年级存在在读学生，无法切换学制：' + systemStudents.map(g => `${g.name} ${g.students}人`).join('、');
  const excludedClasses = usage.filter(g => !next.some(n => n.type === g.type) && g.classes > 0);
  if (!problem && systemChanged && excludedClasses.length) problem = '目标学制不包含仍有班级的年级：' + excludedClasses.map(g => `${g.name} ${g.classes}个班级`).join('、');
  const before = gradeSpecs(oldStages, account?.system || '六三制');
  return { problem, lockedStages, systemStudents, systemChanged,
    addedStages: stages.filter(x => !oldStages.includes(x)), removedStages: oldStages.filter(x => !stages.includes(x)),
    addedGrades: next.filter(g => !usage.some(old => old.type === g.type && old.available !== false)),
    excludedGrades: usage.filter(g => g.available !== false && !next.some(n => n.type === g.type)),
    movedGrades: next.filter(g => before.some(old => old.type === g.type && old.stage !== g.stage)), next };
}
