import { Channel as C, S as DB, M } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import { encodeSnapshot, decodeSnapshot } from './snapshot-codec.js?v=20261123-customer-owner-filter-r2';

// 同一预览地址的运管窗口与邀请链接共用本地模拟快照；不接入真实服务。
const key = 'zxh-operations-v020-shared-data';
let writing = false, knownSnapshot = null, inTransaction = false, transactionLogs = [], lastFailure = null, unreadableSnapshot = false;
let resetGeneration = '', initialized = false, resetCompleted = false;
const resetChanged = '测试数据已清除，请刷新页面后继续操作；本页旧内容未保存';
const changedElsewhere = '其他窗口已更新数据，请重新打开当前页面后保存；本次未覆盖其他窗口的数据';
function snapshot() { return { version: 20, demoResetGeneration: resetGeneration, models: M, channel: DB, configs: schoolConfigs, savedAt: now(),
      business: { orders, refunds: window.ZxhRefunds?.records, invoices: window.ZxhFinance?.invoices,
        localPayments: window.ZxhFinance?.local, channelPayments: window.ZxhFinance?.channel,
        classes: window.ZxhPhase4?.classes, relations: window.ZxhPhase4?.relations, schoolYears: window.ZxhPhase4?.schoolYears,
        equipmentRows: dataFor('attendanceEquipment'), equipment: [...(window.ZxhDevices?.groups || [])], deviceConfig: [...(window.ZxhDevices?.config || [])] } }; }
function reportFailure(error, stage) {
  const code = stage === 'decode' ? 'READ_FAILED' : stage === 'encode' ? 'SERIALIZE_FAILED'
    : error?.name === 'QuotaExceededError' || error?.code === 22 || error?.code === 1014 ? 'STORAGE_FULL'
    : error?.name === 'SecurityError' || stage === 'read' ? 'STORAGE_UNAVAILABLE' : 'WRITE_FAILED';
  const message = ({
    READ_FAILED: '本地已保存数据无法读取，未覆盖原数据。请保留当前页面并导出备份。',
    SERIALIZE_FAILED: '当前数据转换失败，本次未保存成功。请保留当前页面后重试。',
    STORAGE_FULL: '浏览器本地保存空间已满，本次未保存成功。请先导出备份，再减少新上传的图片后重试。',
    STORAGE_UNAVAILABLE: '浏览器不允许本页面使用本地存储，本次未保存成功。请保留页面并检查浏览器存储设置。',
    WRITE_FAILED: '本地数据写入失败，本次未保存成功。请保留当前页面后重试。',
  })[code];
  const notify = lastFailure?.code !== code;
  lastFailure = { code, message };
  if (notify) toast(message);
  showRecovery();
  return false;
}
function exportSnapshot() {
  try {
    const backup = snapshot();
    if (unreadableSnapshot) backup.recovery = { unreadableStoredData: localStorage.getItem(key) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = '运营后台数据备份-' + today() + '.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch { toast('备份导出失败，请保留当前页面，不要清理浏览器数据。'); }
}
function showRecovery() {
  if (!document.createElement) return;
  let notice = document.getElementById('ch-storage-recovery');
  if (!notice) {
    notice = document.createElement('div'); notice.id = 'ch-storage-recovery'; notice.className = 'ch-storage-recovery'; notice.setAttribute('role', 'alert');
    const text = document.createElement('span'); text.dataset.storageMessage = ''; notice.appendChild(text);
    for (const [label, action] of [['导出数据备份', exportSnapshot], ['重试保存', () => {
      if (unreadableSnapshot && !restore()) return;
      if (persist()) toast('当前数据已写入本地；未完成的业务操作请重新提交。');
    }]]) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'btn'; button.textContent = label; button.addEventListener('click', action); notice.appendChild(button);
    }
    document.body.appendChild(notice);
  }
  notice.querySelector('[data-storage-message]').textContent = lastFailure.message;
}
function persist() {
  if (resetCompleted) return true;
  if (inTransaction) return true;
  if (writing) return false;
  let stage = 'read';
  try {
    writing = true;
    if (unreadableSnapshot) return reportFailure(null, 'decode');
    if (generationChanged()) return false;
    if (localStorage.getItem(key) !== knownSnapshot) {
      toast(changedElsewhere); return false;
    }
    stage = 'encode'; const encoded = encodeSnapshot(snapshot());
    stage = 'write'; localStorage.setItem(key, encoded);
    C.syncMoralCardCatalog?.();
    C.syncAgentPermissionMirror?.();
    knownSnapshot = encoded; lastFailure = null;
    document.getElementById?.('ch-storage-recovery')?.remove();
    return true;
  } catch (error) {
    return reportFailure(error, stage);
  } finally { writing = false; }
}
function restore() {
  let value, raw;
  try { raw = localStorage.getItem(key); } catch (error) { return reportFailure(error, 'read'); }
  try {
    value = decodeSnapshot(raw);
    if (raw !== null && (value?.version !== 20 || !value.models || !value.channel || !Array.isArray(value.models.school))) throw new Error('快照结构无效');
  } catch (error) { unreadableSnapshot = true; return reportFailure(error, 'decode'); }
  if (initialized && (value?.demoResetGeneration || '') !== resetGeneration) { showResetChanged(); return false; }
  resetGeneration = value?.demoResetGeneration || ''; initialized = true;
  knownSnapshot = raw; unreadableSnapshot = false;
  return restoreValue(value);
}
function restoreValue(value) {
  if (value?.version !== 20 || !value.models || !value.channel || !Array.isArray(value.models.school)) return false;
  Object.entries(M).forEach(([name, list]) => { if (Array.isArray(list) && Array.isArray(value.models[name])) list.splice(0, list.length, ...value.models[name]); });
  Object.keys(DB).forEach(name => { if (Array.isArray(value.channel[name])) DB[name].splice(0, DB[name].length, ...value.channel[name]); });
  Object.keys(schoolConfigs).forEach(index => delete schoolConfigs[index]); Object.assign(schoolConfigs, value.configs || {});
  M.school.forEach((school, index) => { SCH[index] = school.name; REG[index] = school.region; });
  const business = value.business;
  if (business) {
    if (Array.isArray(business.equipmentRows)) dataFor('attendanceEquipment').splice(0, dataFor('attendanceEquipment').length, ...business.equipmentRows);
    for (const [target, records] of [[orders, business.orders], [window.ZxhRefunds?.records, business.refunds], [window.ZxhFinance?.invoices, business.invoices],
      [window.ZxhFinance?.local, business.localPayments], [window.ZxhFinance?.channel, business.channelPayments],
      [window.ZxhPhase4?.classes, business.classes], [window.ZxhPhase4?.relations, business.relations], [window.ZxhPhase4?.schoolYears, business.schoolYears]]) {
      if (Array.isArray(target) && Array.isArray(records)) target.splice(0, target.length, ...records);
    }
    for (const [target, entries] of [[window.ZxhDevices?.groups, business.equipment], [window.ZxhDevices?.config, business.deviceConfig]]) {
      if (target && Array.isArray(entries)) { target.clear(); entries.forEach(([id, record]) => target.set(id, record)); }
    }
    C.syncFinanceOrders?.();
  }
  const moralCompleted = C.completeMoralCardCatalogSamples?.(), agentPricesNormalized = C.normalizeAgentPrices(), productsCompleted = C.completeLegacyProductSamples(), schoolsCompleted = C.completeSchoolDemoCodes(), levelPoliciesUpdated = C.removeLegacyLevelRegionScopes(), configsUpdated = C.migrateActivityConfigs?.();
  if (moralCompleted || agentPricesNormalized || productsCompleted || schoolsCompleted || levelPoliciesUpdated || configsUpdated) persist();
  else C.syncAgentPermissionMirror?.();
  return true;
}
// 开户/邀请最终提交从最新快照重读，并使用同源Web Locks串行提交。
// 只提供本地多窗口模拟，不替代生产后端的唯一约束和事务。
async function withLatest(callback) {
  let rollbackSnapshot;
  if (!globalThis.navigator?.locks?.request) return { ok: false, message: '当前环境无法安全保存，请使用本地预览地址在支持的浏览器中操作' };
  try {
    return await navigator.locks.request(key + ':agent-write', () => {
      if (resetCompleted || generationChanged()) return { ok: false, message: resetChanged };
      const raw = localStorage.getItem(key);
      if (raw !== null && !restore()) return { ok: false, message: '本地数据无法读取，未执行保存，请重新打开页面' };
      const before = rollbackSnapshot = JSON.stringify(snapshot());
      let result;
      inTransaction = true; transactionLogs = []; C.operationTimestamp = now();
      try { result = callback(); } finally { inTransaction = false; delete C.operationTimestamp; } // 锁内同步完成，不等待网络或弹窗。
      if (!result?.ok) { transactionLogs = []; restoreValue(JSON.parse(before)); return result; }
      if (!persist()) {
        const message = lastFailure?.message || '保存失败，本次未完成，请重新打开后重试';
        transactionLogs = [];
        // 失败时恢复最新已保存快照；尚无快照则恢复提交前的集合。
        if (!restore()) restoreValue(JSON.parse(before));
        return { ok: false, message };
      }
      const committedLogs = transactionLogs; transactionLogs = [];
      committedLogs.forEach(args => oldLog(...args));
      return result;
    });
  } catch (ex) {
    transactionLogs = []; if (!restore() && rollbackSnapshot) restoreValue(JSON.parse(rollbackSnapshot));
    return { ok: false, message: ex.message || '保存未完成，请重新打开后重试' };
  }
}
function showResetChanged() {
  if (document.getElementById('ch-demo-reset-changed')) return;
  const notice = document.createElement('div'); notice.id = 'ch-demo-reset-changed'; notice.className = 'ch-storage-recovery'; notice.setAttribute('role', 'alert');
  const message = document.createElement('span'); message.textContent = resetChanged; notice.append(message);
  const refresh = document.createElement('button'); refresh.type = 'button'; refresh.className = 'btn'; refresh.textContent = '刷新页面'; refresh.onclick = () => location.reload(); notice.append(refresh);
  document.body.append(notice);
}
function generationChanged() {
  const current = decodeSnapshot(localStorage.getItem(key));
  const changed = initialized && (current?.demoResetGeneration || '') !== resetGeneration;
  if (changed) showResetChanged();
  return changed;
}
// 仅供原型顶栏工具。generation与快照同一次写入，旧编辑页必须刷新后才能继续保存。
async function resetDemoData({ baseline, expectedRaw, backup }) {
  if (!navigator.locks?.request) return { ok: false, message: '当前浏览器不支持安全清理，请使用本地预览地址在 Chrome 中操作' };
  try {
    return await navigator.locks.request(key + ':agent-write', () => {
      if (resetCompleted || generationChanged()) return { ok: false, message: resetChanged };
      const raw = localStorage.getItem(key);
      if (raw !== expectedRaw) return { ok: false, message: '数据已在其他页面变化，请点击“重新核对”后再清除' };
      const value = decodeSnapshot(baseline);
      if (value?.version !== 20 || !value.models || !value.channel || !value.business || !Array.isArray(value.models.school)) throw Error('初始演示数据格式不完整，未执行清除');
      value.demoResetGeneration = crypto.randomUUID();
      const encoded = encodeSnapshot(value);
      // 备份必须成功准备并发起下载，才允许替换唯一业务快照。
      backup(raw, raw === null ? snapshot() : decodeSnapshot(raw));
      localStorage.setItem(key, encoded);
      knownSnapshot = encoded; resetGeneration = value.demoResetGeneration; resetCompleted = true;
      lastFailure = null; unreadableSnapshot = false;
      return { ok: true };
    });
  } catch (error) { return { ok: false, message: error?.name === 'QuotaExceededError' ? '备份或本地存储空间不足，未清除数据' : error.message || '清除失败，未修改当前数据' }; }
}
restore();
C.withLatest = withLatest;
C.isTransacting = () => inTransaction;
C.persist = persist;
C.reloadSnapshot = restore;
C.exportLocalSnapshot = exportSnapshot;
C.persistenceFailure = () => lastFailure ? { ...lastFailure } : null;
C.resetDemoData = resetDemoData;
const oldLog = logDemo;
logDemo = function (...args) { if (inTransaction) { transactionLogs.push(args); return; } oldLog(...args); queueMicrotask(persist); };
window.addEventListener('beforeunload', event => {
  try { if (resetCompleted || generationChanged()) return; } catch {}
  if (!document.body.classList.contains('ch-invite-preview') && !persist()) { event.preventDefault(); event.returnValue = ''; }
});
window.addEventListener('storage', event => {
  if (event.key !== key) return;
  try { if (generationChanged()) return; } catch { return; }
  // 申请状态按钮在点击时重新读快照；不覆盖运管正在编辑的表单。
  if (document.body.classList.contains('ch-invite-preview')) return;
  const readOnly = ['invitations', 'inviteView', 'audits', 'detail', 'agentDetail', 'productDetail', 'filing', 'customerView', 'contractView'].includes(C.ui?.getDialog()?.kind);
  if ((!layer || readOnly) && !window.ZxhBase.context.draft && state.active !== 'schoolConfig') { restore(); render(); }
});
