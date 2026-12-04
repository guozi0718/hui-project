export function applicationOutcome(app, kind = 'entry') {
  if (['待审核', 'PENDING'].includes(app.status)) return '待审核，尚未入库或建立合作关系';
  if (['已撤回', 'WITHDRAWN'].includes(app.status)) return '申请已撤回，未执行本次申请';
  if (['已驳回', 'REJECTED'].includes(app.status)) return '申请已驳回，未执行本次申请';
  if (app.status === 'INVALIDATED') return '申请已自动结束，请查看处理意见';
  if (kind === 'relation' && app.status === 'APPROVED') return '合作关系已建立；客户、合同和账号需分别办理';
  if (app.status === '已通过' && app.reviewMode === 'CREATE') return '仅入库：学校已入库，本次未建立合作关系';
  if (app.status === '已通过' && app.reviewMode === 'CREATE_LINK') return app.customerId ? '入库并建立合作：学校及学校客户已建立；合同和学校账号分别办理' : '入库并建立合作：学校已入库并与申请代理商建立合作关系；客户资料待核对';
  return '历史记录未记载具体处理方式，请联系运管核对';
}
// 后续入口按当前学校归属与权限计算；审核结果始终显示当时的事实。
export function entryNextStep(app, school, agentId, permissions, pending, customer) {
  if (app.agentId !== agentId || app.status !== '已通过') return { message: '' };
  if (!school || school.deleted) return { message: '入库学校资料不存在，请联系运管核对' };
  if (school.currentAgentId === agentId) {
    if (school.status !== '启用') return { action: 'view', label: '查看合作学校', message: '学校已停用，当前仅可查看' };
    return permissions.canEditCustomers
      ? { action: 'customer', label: customer ? '编辑学校客户' : '完善学校客户', message: '已是本代理合作学校，可继续维护客户、合同和学校账号' }
      : { action: 'view', label: '查看合作学校', message: '已是本代理合作学校；当前未授权维护客户' };
  }
  if (school.currentAgentId || ['直营', '公司直营', '代理'].includes(school.channelRelation)) return { message: '学校当前已属于其他渠道，不能再次申请合作' };
  if (school.status !== '启用') return { message: '学校已停用，暂不能申请合作' };
  if (pending) return { action: 'pending', label: '查看待审核合作申请', applicationId: pending.id, message: '已有本代理待审核合作申请，请勿重复提交' };
  if (!permissions.canApplyRelationship) return { message: '当前未授权学校合作申请，请联系运管' };
  return { action: 'relation', label: '申请该校合作', message: '仅入库不会自动建立合作，可继续提交合作申请' };
}
