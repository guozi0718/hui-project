// 全部匹配学校先按可申请状态分组，再分页；组内保留基础库原顺序。
export function schoolCooperationSearch(schools, applications, agentId, keyword, relationError, requestedPage = 1) {
  const query = String(keyword || '').trim().toLowerCase();
  const pending = new Set(applications.filter(x => !x.deleted && x.agentId === agentId && x.status === 'PENDING').map(x => x.schoolId));
  const rows = query ? schools.filter(s => !s.deleted && [s.name, s.creditCode].some(value => String(value || '').toLowerCase().includes(query)))
    .map(school => {
      const own = school.currentAgentId === agentId, waiting = pending.has(school.id);
      const problem = own || waiting ? '' : relationError(school) || '';
      const canApply = !own && !waiting && !problem;
      return { school, canApply, reason: own ? '已合作' : waiting ? '合作申请待审核' : problem.replace('；可仅新建学校', '') || '可申请' };
    }).sort((a, b) => Number(b.canApply) - Number(a.canApply)) : [];
  const total = rows.length, pages = Math.max(1, Math.ceil(total / 10));
  const page = Math.max(1, Math.min(Math.floor(Number(requestedPage)) || 1, pages));
  return { total, pages, page, rows: rows.slice((page - 1) * 10, page * 10) };
}
