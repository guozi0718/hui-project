// 删除统一使用确认时的合同状态及具体合同引用，不按客户是否已开户判断。
export function accountContractId(account, contracts = []) {
  if (account.contractId !== undefined && account.contractId !== null && String(account.contractId).trim()) return String(account.contractId);
  const legacy = account.contract;
  if (legacy === undefined || legacy === null || String(legacy).trim() === '') return '';
  const index = Number(legacy);
  return Number.isInteger(index) && index >= 0 ? String(contracts[index]?.id || '') : String(legacy);
}

export function contractDeletionProblem(contract, contracts = [], accounts = []) {
  if (!contract || contract.deleted) return '合同不存在或已删除';
  if (contract.status === 'VOID') return '';
  return accounts.some(account => !account.deleted && accountContractId(account, contracts) === String(contract.id))
    ? '合同已关联账号，不能删除' : '';
}
