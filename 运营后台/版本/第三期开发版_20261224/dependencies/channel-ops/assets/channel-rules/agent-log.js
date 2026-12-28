// PRD 代理账号10.4节的固定记录模板；只为新成功操作生成内容，不改写历史。
import { productChannelPrice, deriveMoralCardCoefficient, agentPolicyOverrides } from './continuity.js?v=20261118-delete-school-only';

const list = values => values.length ? values.join('、') : '无';
const number = value => value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value).toFixed(2) : '无';
const lines = values => values.filter(Boolean).join('\n');
const change = (label, before, after) => `${label}：${before}→${after}`;
const changed = (label, before, after) => before !== after ? change(label, before, after) : null;
const region = value => String(value).split(/[·\s]+/).filter(Boolean).join('／');
const ids = state => (state?.products || []).map(p => p.id);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function agentLogState(agent, { levels, products, customer, contract, accountState }) {
  const level = levels.find(l => !l.deleted && l.id === agent.levelId);
  return {
    name: agent.agentName, contact: agent.contactName, phone: agent.phone, username: agent.username,
    customer: customer?.name || '无', contract: contract?.code || contract?.id || '无',
    levelId: agent.levelId, level: level?.name || '无',
    coefficient: Number(level?.supplyPriceCoefficient),
    moralCoefficient: level ? deriveMoralCardCoefficient(level) : null,
    regions: [...(agent.actualRegions || [])].map(region),
    authorization: agentPolicyOverrides(agent, level).products ? '单独授权' : '等级默认授权',
    products: (agent.authorizedProducts || []).map(auth => {
      const p = products.find(p => p.id === auth.productId);
      return { id: auth.productId, name: `${p?.modelName || auth.productId}（${p?.modelCode || auth.productId}）`,
        channel: p && level ? productChannelPrice(p, level) : null,
        maximum: p ? Number(p.maxPrice) : null, base: p ? Number(p.supplyPrice) : null };
    }),
    status: accountState.canLogin ? '正常' : '停用', reasons: accountState.reasons.map(x => x.label),
    manualReason: agent.disableReason || agent.manualDisableReason || '',
  };
}

function authorizationChanges(before, after) {
  const oldIds = ids(before), newIds = ids(after);
  const added = after.products.filter(p => !oldIds.includes(p.id)).map(p => p.name);
  const removed = before.products.filter(p => !newIds.includes(p.id)).map(p => p.name);
  return [
    added.length ? `新增授权：${list(added)}` : null,
    removed.length ? `移除授权：${list(removed)}` : null,
  ];
}
function priceChanges(before, after) {
  const changes = after.products.flatMap(next => {
    const old = before.products.find(p => p.id === next.id);
    if (!old || old.channel === next.channel) return [];
    return [`${next.name}：${number(old.channel)}元→${number(next.channel)}元`];
  });
  return changes.length ? '渠道价：' + changes.join('\n') : null;
}
function effectiveChanged(before, after) {
  return !same([...ids(before)].sort(), [...ids(after)].sort()) || before.products.some(p => {
    const next = after.products.find(n => n.id === p.id);
    return next && (p.channel !== next.channel || p.maximum !== next.maximum);
  });
}

export function fixedAgentLog(action, before, after, extra = {}) {
  const a = after;
  if (action === '审核通过并开户' || action === '公司新增并开户') {
    const opening = [];
    if (action === '审核通过并开户') opening.push(`申请编号：${extra.applicationId}`);
    opening.push(`代理商：${a.name}`, `客户：${a.customer}`, `合同：${a.contract}`, `等级：${a.level}`,
      `负责区域：${list(a.regions)}`, `用户名：${a.username}`);
    if (action === '公司新增并开户') opening.push(extra.invitationIds?.length ? `已结束邀请：${list(extra.invitationIds)}` : null,
      extra.applicationIds?.length ? `已结束待审申请：${list(extra.applicationIds)}` : null);
    return lines(opening);
  }
  if (action === '修改基本信息') {
    const changes = [['name', '代理商名称'], ['contact', '联系人'], ['phone', '手机号']]
      .filter(([key]) => before[key] !== a[key]).map(([key, label]) => change(label, before[key], a[key]));
    return changes.length ? lines(changes) : null;
  }
  if (action === '调整等级与区域') {
    if (before.levelId === a.levelId && same([...before.regions].sort(), [...a.regions].sort())) return null;
    const added = a.regions.filter(r => !before.regions.includes(r));
    const removed = before.regions.filter(r => !a.regions.includes(r));
    return lines([before.levelId !== a.levelId ? change('等级', before.level, a.level) : null,
      added.length ? `新增区域：${list(added)}` : null,
      removed.length ? `移除区域：${list(removed)}` : null,
      changed('授权方式', before.authorization, a.authorization), ...authorizationChanges(before, a),
      changed('校徽代理系数', number(before.coefficient), number(a.coefficient)),
      changed('点评卡代理系数', number(before.moralCoefficient), number(a.moralCoefficient)),
      priceChanges(before, a)]);
  }
  if (action === '调整产品授权') {
    if (before.authorization === a.authorization && same([...ids(before)].sort(), [...ids(a)].sort())) return null;
    return lines([changed('授权方式', before.authorization, a.authorization), ...authorizationChanges(before, a)]);
  }
  if (action === '等级策略同步') {
    if (!effectiveChanged(before, a)) return null;
    return lines([`来源等级：${a.level}`,
      changed('校徽代理系数', number(before.coefficient), number(a.coefficient)),
      changed('点评卡代理系数', number(before.moralCoefficient), number(a.moralCoefficient)),
      changed('授权方式', before.authorization, a.authorization), ...authorizationChanges(before, a), priceChanges(before, a)]);
  }
  if (action === '产品定价调整') {
    const old = before.products.find(p => p.id === extra.productId), next = a.products.find(p => p.id === extra.productId);
    if (!old || !next || old.channel === next.channel && old.maximum === next.maximum) return null;
    return lines([`产品型号：${next.name}`, changed('代理拿货基准价', number(old.base) + '元', number(next.base) + '元'),
      changed('渠道价', number(old.channel) + '元', number(next.channel) + '元'),
      changed('最高销售价', number(old.maximum) + '元', number(next.maximum) + '元')]);
  }
  if (action === '手动停用') return lines([`停用原因：${a.manualReason}`, changed('账号状态', before.status, a.status)]);
  if (action === '人工启用') return a.status === '正常' ? '账号状态：停用→正常' : `仍为停用：${list(a.reasons)}`;
  if (action === '重置密码') return `用户名：${a.username}`;
  if (action === '学校关系建立') return lines([`学校：${extra.school.name}（${extra.school.creditCode || '信用代码待补全'}）`,
    `来源：${extra.source}`, `申请编号：${extra.applicationId}`]);
  if (action === '删除代理商账号') return lines([`代理商：${before.name}`, `用户名：${before.username}`, `客户：${before.customer}`,
    extra.voidedContract ? `关联合同：${extra.voidedContract.name || extra.voidedContract.id}（${extra.voidedContract.id}）已作废` : null]);
  throw new Error('不支持的固定操作记录动作：' + action);
}
