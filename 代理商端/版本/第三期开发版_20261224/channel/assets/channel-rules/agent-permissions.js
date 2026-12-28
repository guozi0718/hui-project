// 同一份按钮目录用于公司合同、代理角色、页面入口及最终提交（v0.5 跨端统一权限树，permissionVersion = 3）。
export const AGENT_PERMISSION_GROUPS = [
  ['客户管理', [
    ['代理商档案', [['AGENT_PROFILE_VIEW', '查看代理商档案'], ['AGENT_ADDRESS_MANAGE', '收货地址维护']]],
    ['学校客户管理', [['SCHOOL_VIEW', '查看学校客户'], ['SCHOOL_APPLICATION_VIEW', '申请记录及详情'], ['SCHOOL_RELATION_APPLY', '申请已有学校合作'], ['SCHOOL_ENTRY_APPLY', '申请学校入库'], ['SCHOOL_APPLICATION_WITHDRAW', '撤回申请'], ['SCHOOL_CUSTOMER_UPDATE', '编辑客户'], ['SCHOOL_CUSTOMER_DELETE', '删除客户并解除合作']]],
    ['学校合同管理', [['SCHOOL_CONTRACT_VIEW', '查看合同列表'], ['SCHOOL_CONTRACT_CREATE', '新增学校合同'], ['SCHOOL_CONTRACT_UPDATE', '编辑合同'], ['SCHOOL_CONTRACT_DELETE', '删除合同'], ['SCHOOL_CONTRACT_PERMISSION_VIEW', '查看合同权限'], ['SCHOOL_CONTRACT_PERMISSION', '设置合同权限'], ['SCHOOL_CONTRACT_DESCRIPTION', '编辑合同角色描述']]],
    ['学校账号管理', [['SCHOOL_ACCOUNT_VIEW', '查看账号及详情'], ['SCHOOL_ACCOUNT_CREATE', '添加学校'], ['SCHOOL_ACCOUNT_UPDATE', '编辑学校账号'], ['SCHOOL_ACCOUNT_ATTENDANCE', '考勤设置'], ['SCHOOL_ACCOUNT_PASSWORD', '重置密码'], ['SCHOOL_ACCOUNT_DELETE', '删除学校账号'], ['SCHOOL_MORAL_CARD_PKG', '德育点评卡套餐']]],
    ['模拟登录', [['SIMULATE_LOGIN', '模拟登录学校账号']]],
  ]],
  ['校务管理', [
    ['家校通知', [['SCHOOL_NOTICE_VIEW', '查看通知列表'], ['SCHOOL_NOTICE_SEND', '代发通知'], ['SCHOOL_NOTICE_PREVIEW', '预览通知'], ['SCHOOL_NOTICE_UPDATE', '编辑通知']]],
    ['学校反馈', [['SCHOOL_FEEDBACK_VIEW', '查看学校反馈及详情'], ['SCHOOL_FEEDBACK_REPLY', '回复学校反馈']]],
    ['问题反馈', [['AGENT_FEEDBACK_VIEW', '查看问题反馈及详情'], ['AGENT_FEEDBACK_CREATE', '新增反馈'], ['AGENT_FEEDBACK_FOLLOWUP', '追问']]],
  ]],
  ['智能校徽', [
    ['校徽活动配置', [['BADGE_ACTIVITY_VIEW', '查看活动配置'], ['BADGE_ACTIVITY_UPDATE', '编辑活动设置'], ['BADGE_PACKAGE_CREATE', '新增套餐'], ['BADGE_PACKAGE_UPDATE', '修改套餐'], ['BADGE_PACKAGE_DELETE', '删除套餐']]],
    ['办理统计', [['BADGE_STATS_VIEW', '查看办理统计及批次详情'], ['BADGE_STATS_EXPORT', '导出统计'], ['BADGE_ORDER_CONFIRM', '确认下单'], ['BADGE_BATCH_EXPORT', '批次明细导出'], ['BADGE_BATCH_SHIP', '批次发货']]],
    ['办理明细', [['BADGE_RECORD_VIEW', '查看办理明细及详情'], ['BADGE_RECORD_EXPORT', '导出办理明细'], ['BADGE_RECORD_CANCEL', '取消办理'], ['BADGE_REFUND_APPLY', '申请退款'], ['BADGE_REFUND_WITHDRAW', '撤回退款申请'], ['BADGE_PHOTO_VIEW', '查看证件照'], ['BADGE_VECTOR_DOWNLOAD', '下载矢量文件']]],
    ['退款流水', [['REFUND_FLOW_VIEW', '查看退款流水及详情'], ['REFUND_FLOW_EXPORT', '导出退款流水']]],
    ['产品与价格', [['PRODUCT_PRICE_VIEW', '查看产品与价格'], ['PRODUCT_PRICE_UPDATE', '编辑参考报价与备注']]],
  ]],
  ['德育点评卡', [
    ['产品与价格', [['MC_PRICE_VIEW', '查看产品与价格']]],
    ['办理统计', [['MC_STAT_VIEW', '查看办理统计及详情'], ['MC_STAT_PAY', '支付'], ['MC_STAT_CONFIRM', '确认生产'], ['MC_STAT_CANCEL', '取消／退款'], ['MC_STAT_EXPORT', '明细导出'], ['MC_STAT_SHIP', '发货']]],
    ['办理明细', [['MC_ORDER_VIEW', '查看办理明细及详情'], ['MC_ORDER_EXPORT', '导出'], ['MC_ORDER_CANCEL', '待支付／待生产取消与部分退款'], ['MC_REFUND_APPLY', '申请退款']]],
    ['退款单', [['MC_REFUND_VIEW', '查看'], ['MC_REFUND_EXPORT', '导出']]],
    ['退款申请', [['MC_REFUND_APPLY_VIEW', '查看退款申请及详情'], ['MC_REFUND_WITHDRAW', '撤回'], ['MC_REFUND_APPLY_EXPORT', '导出']]],
  ]],
  ['设备管理', [
    ['校徽管理', [['BADGE_DEVICE_VIEW', '查看校徽']]],
    ['考勤设备', [['ATTENDANCE_DEVICE_VIEW', '查看设备'], ['DEVICE_CONFIG', '配置设备'], ['DEVICE_VIDEO_VIEW', '视频预览']]],
  ]],
  ['财务管理', [
    ['钱包明细', [['SETTLEMENT_VIEW', '查看钱包明细及关联单据'], ['WALLET_RECHARGE', '钱包充值'], ['WALLET_OFFLINE_APP_OP', '线下充值撤回／重新申请'], ['SETTLEMENT_EXPORT', '导出钱包明细']]],
    ['提现申请', [['WITHDRAWAL_VIEW', '查看提现申请及详情'], ['WITHDRAWAL_CREATE', '申请提现'], ['WITHDRAWAL_WITHDRAW', '撤回提现申请'], ['WITHDRAWAL_EXPORT', '导出提现申请']]],
    ['收款账户', [['PAYEE_ACCOUNT_VIEW', '查看收款账户'], ['PAYEE_ACCOUNT_CREATE', '新增收款账户'], ['PAYEE_ACCOUNT_DELETE', '删除收款账户']]],
  ]],
  ['系统设置', [
    ['角色管理', [['TEAM_ROLE_VIEW', '查看角色及权限'], ['TEAM_ROLE_CREATE', '添加角色'], ['TEAM_ROLE_UPDATE', '设置角色权限'], ['TEAM_ROLE_DELETE', '删除角色']]],
    ['账号管理', [['TEAM_ACCOUNT_VIEW', '查看账号'], ['TEAM_ACCOUNT_CREATE', '添加账号'], ['TEAM_ACCOUNT_UPDATE', '编辑账号'], ['TEAM_ACCOUNT_PASSWORD', '重置密码'], ['TEAM_ACCOUNT_TOGGLE', '启用／停用'], ['TEAM_ACCOUNT_DELETE', '删除账号']]],
    ['操作日志', [['OPERATION_LOG_VIEW', '查看操作日志'], ['OPERATION_LOG_EXPORT', '导出操作日志']]],
  ]],
];
export const AGENT_CONTRACT_PERMISSIONS = AGENT_PERMISSION_GROUPS.flatMap(([, pages]) => pages.flatMap(([, leaves]) => leaves.map(([id, name]) => ({ id, name }))));
// 批次发货（智能校徽 BADGE_BATCH_SHIP 与德育点评卡 MC_STAT_SHIP）默认关闭，由平台明确勾选后授权。
export const AGENT_DEFAULT_PERMISSION_IDS = AGENT_CONTRACT_PERMISSIONS.map(item => item.id).filter(id => !['BADGE_BATCH_SHIP', 'MC_STAT_SHIP'].includes(id));

// v0.5 新增且默认开启的权限集合（不含 MC_STAT_SHIP）
export const V05_DEFAULT_ADDED_PERMISSION_IDS = [
  'AGENT_PROFILE_VIEW', 'AGENT_ADDRESS_MANAGE', 'SCHOOL_MORAL_CARD_PKG',
  'MC_PRICE_VIEW',
  'MC_STAT_VIEW', 'MC_STAT_PAY', 'MC_STAT_CONFIRM', 'MC_STAT_CANCEL', 'MC_STAT_EXPORT',
  'MC_ORDER_VIEW', 'MC_ORDER_EXPORT', 'MC_ORDER_CANCEL', 'MC_REFUND_APPLY',
  'MC_REFUND_VIEW', 'MC_REFUND_EXPORT',
  'MC_REFUND_APPLY_VIEW', 'MC_REFUND_WITHDRAW', 'MC_REFUND_APPLY_EXPORT',
  'SETTLEMENT_VIEW', 'WALLET_RECHARGE', 'WALLET_OFFLINE_APP_OP', 'SETTLEMENT_EXPORT',
];

const legacy = {
  SCHOOL_VIEW: ['SCHOOL_VIEW', 'SCHOOL_APPLICATION_VIEW', 'SCHOOL_APPLICATION_WITHDRAW', 'SCHOOL_CONTRACT_VIEW', 'SCHOOL_CONTRACT_PERMISSION_VIEW', 'SCHOOL_ACCOUNT_VIEW', 'PRODUCT_PRICE_VIEW', 'PRODUCT_PRICE_UPDATE'],
  SCHOOL_CUSTOMER_EDIT: ['SCHOOL_CUSTOMER_UPDATE', 'SCHOOL_CUSTOMER_DELETE'],
  SCHOOL_CONTRACT_MANAGE: ['SCHOOL_CONTRACT_CREATE', 'SCHOOL_CONTRACT_UPDATE', 'SCHOOL_CONTRACT_DELETE', 'SCHOOL_CONTRACT_PERMISSION', 'SCHOOL_CONTRACT_DESCRIPTION'],
  SCHOOL_ACCOUNT_OPEN: ['SCHOOL_ACCOUNT_CREATE', 'SCHOOL_ACCOUNT_UPDATE', 'SCHOOL_ACCOUNT_ATTENDANCE', 'SCHOOL_ACCOUNT_PASSWORD', 'SCHOOL_ACCOUNT_DELETE'],
  BADGE_ACTIVITY_CONFIG: ['BADGE_ACTIVITY_VIEW', 'BADGE_ACTIVITY_UPDATE', 'BADGE_PACKAGE_CREATE', 'BADGE_PACKAGE_UPDATE', 'BADGE_PACKAGE_DELETE'],
  BADGE_STATS_VIEW: ['BADGE_STATS_VIEW', 'BADGE_STATS_EXPORT'], BADGE_RECORD_VIEW: ['BADGE_RECORD_VIEW', 'BADGE_RECORD_EXPORT'], REFUND_FLOW_VIEW: ['REFUND_FLOW_VIEW', 'REFUND_FLOW_EXPORT'],
  DEVICE_VIEW: ['BADGE_DEVICE_VIEW', 'ATTENDANCE_DEVICE_VIEW', 'DEVICE_VIDEO_VIEW'],
  TEAM_ROLE_MANAGE: ['TEAM_ROLE_VIEW', 'TEAM_ROLE_CREATE', 'TEAM_ROLE_UPDATE', 'TEAM_ROLE_DELETE'],
  TEAM_ACCOUNT_MANAGE: ['TEAM_ACCOUNT_VIEW', 'TEAM_ACCOUNT_CREATE', 'TEAM_ACCOUNT_UPDATE', 'TEAM_ACCOUNT_PASSWORD', 'TEAM_ACCOUNT_TOGGLE', 'TEAM_ACCOUNT_DELETE'],
  MORAL_PKG_VIEW: ['SCHOOL_MORAL_CARD_PKG'],
  MORAL_PKG_UPDATE: ['SCHOOL_MORAL_CARD_PKG'],
  MC_STAT_ORDER: ['MC_STAT_PAY', 'MC_STAT_CONFIRM', 'MC_STAT_CANCEL'],
  WALLET_VIEW: ['SETTLEMENT_VIEW'],
};
// 同事代理商端新增能力只进入目录，不扩展旧合并权限的映射。
export const AGENT_PERMISSION_DEPENDENCIES = Object.fromEntries(AGENT_PERMISSION_GROUPS.flatMap(([, pages]) => pages.flatMap(([, leaves]) => leaves.slice(1).map(([id]) => [id, leaves[0][0]]))));
Object.assign(AGENT_PERMISSION_DEPENDENCIES, { SCHOOL_APPLICATION_WITHDRAW: 'SCHOOL_APPLICATION_VIEW', BADGE_REFUND_APPLY: 'BADGE_RECORD_VIEW', BADGE_ACTIVITY_VIEW: 'SCHOOL_ACCOUNT_VIEW', SCHOOL_CONTRACT_PERMISSION: 'SCHOOL_CONTRACT_PERMISSION_VIEW', SCHOOL_CONTRACT_DESCRIPTION: 'SCHOOL_CONTRACT_PERMISSION_VIEW' });

export function normalizeAgentPermissions(ids = [], version = 1) {
  const ver = Number(version) || 1;
  const all = new Set(AGENT_CONTRACT_PERMISSIONS.map(x => x.id));
  const rawList = Array.isArray(ids) ? ids : [];
  const selected = new Set(
    rawList
      .flatMap(id => legacy[id] || [id])
      .filter(id => all.has(id) && (ver >= 2 || id !== 'BADGE_BATCH_SHIP') && (ver >= 3 || id !== 'MC_STAT_SHIP'))
  );
  // 兼容迁移：当 version < 3 时，在原有归一化结果上自动并入 v0.5 新增的默认开启 ID（不含 MC_STAT_SHIP）
  if (ver < 3 && rawList.length > 0) {
    for (const defId of V05_DEFAULT_ADDED_PERMISSION_IDS) {
      if (all.has(defId)) selected.add(defId);
    }
  } else if (ver === 3 && rawList.length > 0) {
    // v3 -> v4：恢复「德育点评卡 › 退款单」权限点并拆分办理统计细粒度动作
    if (selected.has('MC_ORDER_VIEW') || selected.has('MC_REFUND_APPLY_VIEW')) selected.add('MC_REFUND_VIEW');
    if (selected.has('MC_ORDER_EXPORT') || selected.has('MC_REFUND_APPLY_EXPORT')) selected.add('MC_REFUND_EXPORT');
  }
  for (const id of [...selected]) { const required = AGENT_PERMISSION_DEPENDENCIES[id]; if (required) selected.add(required); }
  return AGENT_CONTRACT_PERMISSIONS.map(x => x.id).filter(id => selected.has(id));
}
export function portalActionPermission(action, context = {}) {
  const [key, sub] = action.split(':');
  if (key === 'admin') return ({ roleNew: 'TEAM_ROLE_CREATE', roleEdit: 'TEAM_ROLE_UPDATE', roleView: 'TEAM_ROLE_VIEW', roleDelete: 'TEAM_ROLE_DELETE', userNew: 'TEAM_ACCOUNT_CREATE', userEdit: 'TEAM_ACCOUNT_UPDATE', userPassword: 'TEAM_ACCOUNT_PASSWORD', userToggle: 'TEAM_ACCOUNT_TOGGLE', userDelete: 'TEAM_ACCOUNT_DELETE', equipmentView: 'ATTENDANCE_DEVICE_VIEW', equipmentConfig: 'DEVICE_CONFIG', video: 'DEVICE_VIDEO_VIEW', order: 'BADGE_RECORD_VIEW' })[sub];
  if (key === 'save') return ({ portalCustomer: 'SCHOOL_CUSTOMER_UPDATE', portalFiling: context.oldId ? 'SCHOOL_CONTRACT_UPDATE' : 'SCHOOL_CONTRACT_CREATE', portalAccount: context.oldId ? 'SCHOOL_ACCOUNT_UPDATE' : 'SCHOOL_ACCOUNT_CREATE', portalPassword: 'SCHOOL_ACCOUNT_PASSWORD', portalRelation: 'SCHOOL_RELATION_APPLY', portalEntry: 'SCHOOL_ENTRY_APPLY', portalProductEdit: 'PRODUCT_PRICE_UPDATE' })[context.kind];
  return ({ applications: 'SCHOOL_APPLICATION_VIEW', applicationView: 'SCHOOL_APPLICATION_VIEW', continueEntry: 'SCHOOL_APPLICATION_VIEW', applicationNext: 'SCHOOL_APPLICATION_VIEW', schoolView: 'SCHOOL_VIEW', filingView: 'SCHOOL_CONTRACT_VIEW', withdraw: 'SCHOOL_APPLICATION_WITHDRAW', schoolSearch: 'SCHOOL_RELATION_APPLY', searchRun: 'SCHOOL_RELATION_APPLY', relationNew: 'SCHOOL_RELATION_APPLY', entryNew: 'SCHOOL_ENTRY_APPLY', customerEditSchool: 'SCHOOL_CUSTOMER_UPDATE', customerDeleteSchool: 'SCHOOL_CUSTOMER_DELETE', filingNew: 'SCHOOL_CONTRACT_CREATE', filingEdit: 'SCHOOL_CONTRACT_UPDATE', filingDelete: 'SCHOOL_CONTRACT_DELETE', filingPermissions: 'SCHOOL_CONTRACT_PERMISSION_VIEW', accountView: 'SCHOOL_ACCOUNT_VIEW', accountNew: 'SCHOOL_ACCOUNT_CREATE', accountEdit: 'SCHOOL_ACCOUNT_UPDATE', accountAttendance: 'SCHOOL_ACCOUNT_ATTENDANCE', accountPassword: 'SCHOOL_ACCOUNT_PASSWORD', accountDelete: 'SCHOOL_ACCOUNT_DELETE', activity: 'BADGE_ACTIVITY_VIEW', moralPkg: 'SCHOOL_MORAL_CARD_PKG', productView: 'PRODUCT_PRICE_VIEW', productEditAgent: 'PRODUCT_PRICE_UPDATE' })[key];
}
export function relationActionPermission(action, args = []) {
  return ({ submitRelation: 'SCHOOL_RELATION_APPLY', submitEntry: 'SCHOOL_ENTRY_APPLY', withdrawRequest: 'SCHOOL_APPLICATION_WITHDRAW', saveCustomer: 'SCHOOL_CUSTOMER_UPDATE', removeSchoolCustomer: 'SCHOOL_CUSTOMER_DELETE', saveFiling: args[1]?.id ? 'SCHOOL_CONTRACT_UPDATE' : 'SCHOOL_CONTRACT_CREATE', removeFiling: 'SCHOOL_CONTRACT_DELETE', saveAccount: args[1]?.id ? 'SCHOOL_ACCOUNT_UPDATE' : 'SCHOOL_ACCOUNT_CREATE', removeAccount: 'SCHOOL_ACCOUNT_DELETE', resetAccountPassword: 'SCHOOL_ACCOUNT_PASSWORD' })[action];
}
export function activityWritePermissions(prior = {}, next = {}) {
  const numeric = new Set(['defaultQty', 'maxQty', 'minQty', 'start', 'end', 'price']);
  const canonical = value => JSON.stringify(value, (key, item) => numeric.has(key) && item !== '' ? Number(item)
    : item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).filter(k => !k.startsWith('__')).sort().map(k => [k, item[k]])) : item);
  const settings = value => Object.fromEntries(Object.entries(value).filter(([key]) => !['packages', 'revision', 'baseRevision', 'schoolId', 'policyCycle'].includes(key)));
  const required = new Set();
  if (canonical(settings(prior)) !== canonical(settings(next))) required.add('BADGE_ACTIVITY_UPDATE');
  for (const item of next.packages || []) {
    const old = prior.packages?.find(x => x.packageId === item.packageId);
    if (!old) required.add('BADGE_PACKAGE_CREATE');
    else if (canonical(old) !== canonical(item)) required.add('BADGE_PACKAGE_UPDATE');
  }
  if (prior.packages?.some(old => !next.packages?.some(x => x.packageId === old.packageId))) required.add('BADGE_PACKAGE_DELETE');
  return [...required];
}
