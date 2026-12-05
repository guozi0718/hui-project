import { Channel as C, S, M, stamp } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import { customersForSchool } from './channel-agent-service.js?v=20261123-contract-pages-permissions';
import { contractDeletionProblem } from './channel-rules/contract-deletion.js';

const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const customerId = row => row.customerId || M.customer[Number(row.customer)]?.id;
const schoolState = school => school ? JSON.stringify([school.id, school.currentAgentId || '', school.channelRelation || '', school.ownershipConfirmedAt || '']) : '';
const schoolsFor = customer => S.schools.filter(school => !school.deleted && (school.id === customer.schoolId || customersForSchool(school.id).some(row => row.id === customer.id)));

// 合同确认界面只保留稳定ID；客户仍保留原版本及学校归属复核。
export function prepareEntityDeletion(kind, id) {
  if (kind === 'contract') return { kind, id };
  const row = M[kind]?.find(item => item.id === id && !item.deleted);
  requireThat(row && ['customer', 'contract'].includes(kind), '记录不存在或已删除');
  return { kind, id, base: JSON.stringify(row), schools: kind === 'customer' && row.type === '学校客户' ? schoolsFor(row).map(schoolState) : [] };
}

export function removeEntity(prepared) {
  return C.withLatest(() => {
    const { kind, id } = prepared || {};
    requireThat(['customer', 'contract'].includes(kind), '删除对象无效，请重新操作');
    requireThat(C.portalMode === 'OPS' && window.ZxhFeatureAccess?.canPage(kind === 'customer' ? 'customerManagement' : 'contractManagement'), '当前账号无权删除该记录');
    const row = M[kind].find(item => item.id === id && !item.deleted);
    if (kind === 'contract') {
      requireThat(row, '合同不存在或已删除');
      requireThat(row.recordType !== 'SCHOOL_FILING', '请通过学校合同删除入口操作');
      const problem = contractDeletionProblem(row, M.contract, [...M.school, ...M.regulatory, ...S.agents]);
      requireThat(!problem, problem);
    } else {
      requireThat(row, '记录不存在或已删除');
      requireThat(JSON.stringify(row) === prepared.base, '记录已更新，请重新打开后删除');
      requireThat(!M.contract.some(contract => !contract.deleted && customerId(contract) === id) && !S.filings.some(filing => !filing.deleted && filing.customerId === id) && !C.customerUsed(id), '该客户已经存在合同或业务引用，不能删除');
      requireThat(![...M.school, ...M.regulatory].some(account => !account.deleted && customerId(account) === id), '该客户已关联账号，不能删除');
      if (row.type === '学校客户') {
        const schools = schoolsFor(row);
        requireThat(JSON.stringify(schools.map(schoolState)) === JSON.stringify(prepared.schools), '学校归属已变化，请重新打开后删除');
        requireThat(schools.length <= 1, '该客户关联多所学校，请先核对关联关系');
        for (const school of schools) {
          requireThat(customersForSchool(school.id).every(customer => customer.id === id), '学校存在其他客户记录，请先核对后删除');
          requireThat(!M.school.some(account => !account.deleted && (account.masterSchoolId === school.id || account.schoolId === school.id)), '学校已有账号，暂不可删除客户');
          requireThat(!M.contract.some(contract => !contract.deleted && contract.schoolId === school.id) && !S.filings.some(filing => !filing.deleted && filing.schoolId === school.id), '学校客户已关联合同，暂不可删除');
          const agent = S.agents.find(item => item.id === school.currentAgentId);
          Object.assign(school, { currentAgentId: '', currentAgent: '', channelRelation: '未建立', updatedAt: stamp() });
          delete school.ownershipConfirmedAt; delete school.ownershipConfirmedBy; delete school.ownershipSource;
          if (agent) C.logAgent(agent, '删除学校客户并解除合作', school.name, window.ZxhServiceSettings?.personalName || '演示运营');
        }
      }
    }
    row.deleted = true; row.updatedAt = stamp();
    logDemo(kind === 'customer' ? '删除客户' : '删除合同', row.name || row.id, '删除已保存');
    return { ok: true };
  });
}

C.prepareEntityDeletion = prepareEntityDeletion;
C.removeEntity = removeEntity;
