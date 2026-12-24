import { Channel as C, S, M, Rules as R, stamp } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import { agentPermissionTree, updateAgentPermissionTree } from './agent-permission-tree.js';
import * as T from './channel-agent-team.js?v=20261123-contract-pages-permissions';

export function createAdmin({ agentId, userId, setUser, B, L, show, finish, setDialog, cooperationInfo = () => [] }) {
  const U = C.ui, E = esc, I = U.input, F = U.field, Q = U.select, N = U.note;
  let dialog = null, saving = false;
  const has = id => T.allowed(agentId(), userId(), id);
  const current = () => T.member(agentId(), userId());
  const safe = fn => { try { const result = fn(); result?.catch?.(e => error(e.message)); return result; } catch (e) { error(e.message); } };
  async function commit(action, message = '保存成功（本地演示）') {
    if (saving) return;
    saving = true;
    try {
      const identity = agentId() + ':' + userId();
      const result = await C.withLatest(() => {
        if (identity !== agentId() + ':' + userId()) throw new Error('当前身份已变化，请重新打开后操作');
        action(); return { ok: true };
      });
      if (!result.ok) throw new Error(result.message);
      dialog = null; finish(message, true);
    } finally { saving = false; }
  }
  const unavailable = () => '<div class="ap-unavailable"><h3>暂无此功能权限</h3><p>请联系代理商管理员或公司运管人员。</p></div>';
  const own = rows => rows.filter(x => !x.deleted && x.agentId === agentId());
  const matches = (value, ...fields) => !value || fields.some(x => String(x || '').toLowerCase().includes(String(value).toLowerCase()));
  const passwordFields = () => U.f('新密码', 'password', '', 20, true, 'type="password" autocomplete="new-password"') + U.f('确认密码', 'confirmPassword', '', 20, true, 'type="password" autocomplete="new-password"');
  function open(kind, title, draft, html, buttons) { dialog = { kind, draft }; setDialog(dialog); show(title, html, buttons); }
  function close() { dialog = null; setDialog(null); closeLayer(); }
  function read() { Object.assign(dialog.draft, U.read()); return dialog.draft; }
  const profileKeys = ['currentPassword', 'password', 'confirmPassword'];
  const profileLabels = { currentPassword: '原密码', password: '新密码', confirmPassword: '重复密码' };
  const eye = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="eye-slash" d="m3 3 18 18"/></svg>';
  let profileDraft = null;
  function profileState() {
    const identity = agentId() + ':' + userId();
    if (profileDraft?.identity !== identity) profileDraft = { identity, currentPassword: '', password: '', confirmPassword: '', visible: {} };
    return profileDraft;
  }
  function pullProfile() {
    const d = profileState();
    document.querySelectorAll('.ap-profile-form [data-profile-password]').forEach(el => {
      if (profileKeys.includes(el.dataset.profilePassword)) d[el.dataset.profilePassword] = el.value;
    });
    return d;
  }
  function resetProfile() {
    profileDraft = null;
    document.querySelectorAll('.ap-profile-form [data-profile-password]').forEach(el => { el.value = ''; el.type = 'password'; });
    document.querySelectorAll('.ap-profile-form .password-eye').forEach(el => {
      el.setAttribute('aria-pressed', 'false');
      el.setAttribute('aria-label', '显示' + profileLabels[el.dataset.ap.split(':').at(-1)]);
    });
  }
  function profilePassword(key, editable) {
    const d = profileState(), label = profileLabels[key];
    return F(label + '：', `<span class="password-visible"><input class="ipt" type="${d.visible[key] ? 'text' : 'password'}" data-profile-password="${key}" value="${E(d[key])}" aria-label="${label}" aria-required="true" maxlength="20" autocomplete="${key === 'currentPassword' ? 'current-password' : 'new-password'}" placeholder="${key === 'confirmPassword' ? '请确认' : '请输入'}" ${editable ? '' : 'disabled'}><button type="button" class="password-eye" data-ap="admin:profileEye:${key}" aria-label="${d.visible[key] ? '隐藏' : '显示'}${label}" aria-pressed="${!!d.visible[key]}" ${editable ? '' : 'disabled'}>${eye}</button></span>`, true);
  }
  function profilePage() {
    const me = current(); if (!me) return unavailable();
    const editable = has('SCHOOL_VIEW');
    if (!editable) profileDraft = null;
    const value = text => `<span class="ap-profile-value">${E(text || '—')}</span>`;
    return '<form class="frm narrow ap-profile-form" aria-label="个人中心" novalidate>'
      + F('用户名：', value(me.username)) + profileKeys.map(key => profilePassword(key, editable)).join('')
      + F('姓名：', value(me.name) + (editable ? L('修改姓名', 'admin:profileName') : ''), true)
      + F('手机号：', value(me.phone) + (editable ? L('修改手机号', 'admin:profilePhone') : ''), true)
      + F('角色：', value(me.isOwner ? '代理商管理员' : S.agentRoles.find(x => x.id === me.roleId && !x.deleted)?.name || '角色不存在'))
      + cooperationInfo().map(([label, text]) => F(label + '：', value(String(text)))).join('')
      + (editable ? `<div class="ap-profile-actions">${B('保存', 'admin:profileSave', true)}${B('重置', 'admin:profileReset')}</div>` : '') + '</form>';
  }
  function saveProfilePassword() {
    T.requirePermission(agentId(), userId());
    const d = pullProfile(), me = current();
    for (const key of profileKeys) if (!String(d[key]).trim()) throw new Error('请输入' + profileLabels[key]);
    T.saveProfile(agentId(), userId(), { name: me.name, phone: me.phone, ...Object.fromEntries(profileKeys.map(key => [key, d[key]])) });
    resetProfile(); finish('密码修改成功（本地演示）');
  }
  function rolesPage() {
    if (!has('TEAM_ROLE_VIEW')) return unavailable();
    const v = U.values(), rows = own(S.agentRoles).filter(x => matches(v.keyword, x.name, x.description));
    return U.head('角色管理', B('添加角色', 'admin:roleNew', true)) + U.filters([['角色名称／描述', I('keyword', v.keyword)]])
      + U.listing(['添加时间', '角色名称', '角色描述', '关联账号数', '添加人', '操作'], rows.map(x => [E(x.createdAt), E(x.name), E(x.description || '—'),
        own(S.agentUsers).filter(u => u.roleId === x.id).length, E(x.createdBy), L('设置权限', 'admin:roleEdit:' + x.id) + L('查看权限', 'admin:roleView:' + x.id) + L('删除', 'admin:roleDelete:' + x.id)]));
  }
  function usersPage() {
    if (!has('TEAM_ACCOUNT_VIEW')) return unavailable();
    const v = U.values(), rows = own(S.agentUsers).filter(x => matches(v.keyword, x.username, x.name, x.phone) && (!v.roleId || x.roleId === v.roleId) && (!v.status || x.status === v.status));
    return U.head('账号管理', B('添加账号', 'admin:userNew', true)) + N('此处维护本代理商的内部协作账号，所属代理商和用户名创建后不可更换。主账号由公司运管维护。')
      + U.filters([['用户名／姓名／手机号', I('keyword', v.keyword)], ['角色', Q('roleId', own(S.agentRoles).map(x => [x.id, x.name]), v.roleId, '全部')], ['账号状态', Q('status', [['ENABLED', '启用'], ['DISABLED', '停用']], v.status, '全部')]])
      + U.listing(['添加时间', '用户名', '角色', '姓名', '手机号', '状态', '添加人', '操作'], rows.map(x => [E(x.createdAt), E(x.username), E(S.agentRoles.find(r => r.id === x.roleId)?.name || '角色不存在'), E(x.name), E(x.phone), U.status(x.status), E(x.createdBy),
        x.id === userId() ? L('个人中心', 'nav:agentPersonalCenter') : L('编辑', 'admin:userEdit:' + x.id) + L('重置密码', 'admin:userPassword:' + x.id) + L(x.status === 'ENABLED' ? '停用' : '启用', 'admin:userToggle:' + x.id) + L('删除', 'admin:userDelete:' + x.id)]));
  }
  function roleForm(id = '', view = false) {
    T.requirePermission(agentId(), userId(), view ? 'TEAM_ROLE_VIEW' : id ? 'TEAM_ROLE_UPDATE' : 'TEAM_ROLE_CREATE');
    const old = id ? own(S.agentRoles).find(x => x.id === id) : null;
    if (id && !old) throw new Error('角色不存在或不属于本代理');
    const draft = old ? { ...structuredClone(old), featureIds: R.Contract.normalizeAgentPermissions(old.featureIds, old.permissionVersion) } : { name: '', description: '', featureIds: ['SCHOOL_VIEW'] };
    const features = view ? T.contractFeatures(agentId()) : T.effectiveFeatures(agentId(), userId());
    open(view ? 'adminRead' : 'adminRole', view ? '查看角色权限' : old ? '编辑角色及权限' : '添加角色', draft,
      U.f('角色名称', 'name', draft.name, 20, true, view ? 'disabled' : '') + F('角色描述', `<textarea class="ipt" data-cf="description" maxlength="100" ${view ? 'disabled' : ''}>${E(draft.description)}</textarea>`)
      + F('功能权限', '<div class="tree school-permission-tree" data-team-tree>' + agentPermissionTree({ ids: draft.featureIds, available: features, attribute: 'data-team-feature', readonly: view }) + '</div>', true)
      + N('角色权限与公司合同授权共同生效；只能分配当前可用权限。被账号引用的角色不能删除。'), view ? [['关闭', 'admin:close']] : [['取消', 'admin:close'], ['保存', 'admin:save', true]]);
    updateAgentPermissionTree(layer.querySelector('[data-team-tree]'), 'data-team-feature');
  }
  function userForm(id = '') {
    T.requirePermission(agentId(), userId(), id ? 'TEAM_ACCOUNT_UPDATE' : 'TEAM_ACCOUNT_CREATE');
    const old = id ? own(S.agentUsers).find(x => x.id === id) : null;
    if (id && !old) throw new Error('账号不存在或不属于本代理');
    const d = old ? structuredClone(old) : { username: '', name: '', phone: '', roleId: '', password: '', confirmPassword: '' };
    open('adminUser', old ? '编辑账号' : '添加账号', d, U.f('用户名', 'username', d.username, 32, true, old ? 'disabled' : '')
      + F('角色', Q('roleId', own(S.agentRoles).map(x => [x.id, x.name]), d.roleId), true) + U.f('姓名', 'name', d.name, 20) + U.f('手机号', 'phone', d.phone, 11)
      + (old ? '' : passwordFields()) + N('密码6–20位，至少包含数字、英文和特殊字符中的两种。'), [['取消', 'admin:close'], ['保存', 'admin:save', true]]);
  }
  function badgePage() {
    if (!has('BADGE_DEVICE_VIEW')) return unavailable();
    const v = U.values(), rows = orders.filter(o => T.canSchool(agentId(), userId(), o.school)).flatMap(o => o.badges.map(b => ({ o, b })))
      .filter(({ o, b }) => matches(v.keyword, b.id, b.epc, o.student, o.parent) && (!v.school || M.school[o.school]?.id === v.school) && (!v.status || window.ZxhSupplement.badgeState(o, b) === v.status));
    const choices = M.school.filter((_, i) => T.canSchool(agentId(), userId(), i));
    return U.head('校徽管理') + U.filters([['校徽／EPC／学生／家长', I('keyword', v.keyword)], ['学校', Q('school', choices.map(x => [x.id, x.name]), v.school, '全部')], ['状态', Q('status', ['随主单推进', '待核验', '已启用', '已退款'], v.status, '全部')]])
      + U.listing(['学校名称', '校徽编号', 'EPC编号', '学生', '持有家长', '联系电话', '校徽款式', '创建时间', '状态', '操作'], rows.map(({ o, b }) => [E(M.school[o.school]?.name), E(b.id), E(b.epc), E(o.snapshot.student || o.student), E(o.parent), E(o.parentPhone || o.phone), E(o.snapshot.style), E(o.created), U.status(window.ZxhSupplement.badgeState(o, b)), has('BADGE_RECORD_VIEW') ? L('查看办理记录', 'admin:order:' + o.id) : '—']));
  }
  function equipmentPage() {
    if (!has('ATTENDANCE_DEVICE_VIEW')) return unavailable();
    const v = U.values(), rows = M.school.map((account, index) => ({ account, index })).filter(x => T.canSchool(agentId(), userId(), x.index) && matches(v.keyword, x.account.name, x.account.username));
    return U.head('考勤设备') + U.filters([['学校名称／用户名', I('keyword', v.keyword)]])
      + U.listing(['学校名称', '所在区域', '联动分组', '智能设备', '视频通道', '操作'], rows.map(({ account: a, index }) => {
        const ctx = { school: index, schoolName: a.name, index, group: '学校门口', key: a.id + '|学校门口' }, group = window.ZxhDevices.model(ctx);
        return [E(a.name), E(a.region), ctx.group, group.smart.length, group.video.length, L('查看设备', 'admin:equipmentView:' + a.id) + (has('DEVICE_CONFIG') ? L('配置', 'admin:equipmentConfig:' + a.id) : '')];
      }));
  }
  function equipment(id, config = false) {
    T.requirePermission(agentId(), userId(), config ? 'DEVICE_CONFIG' : 'ATTENDANCE_DEVICE_VIEW');
    const index = M.school.findIndex(x => x.id === id); if (!T.canSchool(agentId(), userId(), index)) throw new Error('学校不存在或不属于本代理');
    const account = M.school[index], ctx = { school: index, schoolName: account.name, index, group: '学校门口', key: id + '|学校门口' }, group = window.ZxhDevices.model(ctx);
    if (config) return open('adminDevice', '配置考勤设备', { accountId: id, cooldown: window.ZxhDevices.config.get(ctx.key) ?? 60 },
      F('学校', E(account.name)) + F('读卡防重', I('cooldown', window.ZxhDevices.config.get(ctx.key) ?? 60, 'type="number" min="0" max="99999" step="1"') + ' 秒', true)
      + N('同一校徽在冷却时间内重复识别，不会生成新的考勤记录。'), [['取消', 'admin:close'], ['保存', 'admin:save', true]]);
    open('adminRead', account.name + '／学校门口', {}, U.section('智能设备', U.table(['设备类型', '设备编号', '安装位置', '在线状态', '添加时间'], group.smart.map(x => [E(x.type), E(x.id), E(x.location), U.status(x.online ? '在线' : '离线'), E(x.created)])))
      + U.section('视频通道', U.table(['通道类型', '通道编号', '安装位置', '在线状态', '操作'], group.video.map(x => [E(x.type), E(x.id), E(x.location), U.status(x.online ? '在线' : '离线'), L('预览', 'admin:video:' + id + ':' + x.id)]))), [['关闭', 'admin:close']]);
  }
  async function save() {
    const d = structuredClone(read());
    const kind = dialog.kind;
    if (kind === 'adminRole') d.featureIds = [...layer.querySelectorAll('[data-team-feature]:checked')].filter(el => !el.disabled || el.dataset.teamFeature === 'SCHOOL_VIEW').map(el => el.dataset.teamFeature);
    return commit(() => {
      if (kind === 'adminRole') T.saveRole(agentId(), userId(), d);
      if (kind === 'adminUser') T.saveUser(agentId(), userId(), d);
      if (kind === 'adminPassword') T.userAction(agentId(), userId(), d.id, 'password', d);
      if (kind === 'adminProfile') T.saveProfile(agentId(), userId(), d);
      if (kind === 'adminDevice') {
        T.requirePermission(agentId(), userId(), 'DEVICE_CONFIG');
        const index = M.school.findIndex(x => x.id === d.accountId);
        if (!T.canSchool(agentId(), userId(), index)) throw new Error('学校归属或账号权限已变化');
        if (!/^\d{1,5}$/.test(String(d.cooldown))) throw new Error('读卡防重请输入0–99999的整数');
        window.ZxhDevices.config.set(d.accountId + '|学校门口', Number(d.cooldown));
        C.logAgent(S.agents.find(x => x.id === agentId()), '配置考勤设备', M.school[index].name + '；读卡防重' + d.cooldown + '秒');
      }
    });
  }
  function handle(action) {
    const [what, ...parts] = action.split(':'), id = parts.join(':');
    const permission = T.portalActionPermission('admin:' + action);
    if (permission) T.requirePermission(agentId(), userId(), permission);
    if (what === 'close') return close(); if (what === 'save') return save();
    if (what === 'roleNew' || what === 'roleEdit' || what === 'roleView') return roleForm(id, what === 'roleView');
    if (what === 'roleDelete') return U.confirm('删除角色', '<p>确定删除该角色？有关联账号时需先调整账号角色。</p>', () => safe(() => commit(() => T.removeRole(agentId(), userId(), id), '角色已删除')));
    if (what === 'userNew' || what === 'userEdit') return userForm(id);
    if (what === 'userPassword') return open('adminPassword', '重置账号密码', { id, password: '', confirmPassword: '' }, passwordFields(), [['取消', 'admin:close'], ['确认重置', 'admin:save', true]]);
    if (what === 'userToggle' || what === 'userDelete') return U.confirm(what === 'userDelete' ? '删除账号' : '切换账号状态', '<p>确认操作该代理商内部账号？学校账号及学校服务保持。</p>', () => safe(() => commit(() => T.userAction(agentId(), userId(), id, what === 'userDelete' ? 'delete' : 'toggle'), '账号已更新')));
    if (what === 'profileSave') return saveProfilePassword();
    if (what === 'profileReset') return resetProfile();
    if (what === 'profileEye') {
      if (!profileKeys.includes(id) || !has('SCHOOL_VIEW')) return;
      const d = pullProfile(); d.visible[id] = !d.visible[id];
      const input = document.querySelector(`.ap-profile-form [data-profile-password="${id}"]`);
      const button = document.querySelector(`.ap-profile-form [data-ap="admin:profileEye:${id}"]`);
      if (input) input.type = d.visible[id] ? 'text' : 'password';
      button?.setAttribute('aria-pressed', String(d.visible[id]));
      button?.setAttribute('aria-label', (d.visible[id] ? '隐藏' : '显示') + profileLabels[id]);
      return;
    }
    if (what === 'profileName' || what === 'profilePhone') {
      T.requirePermission(agentId(), userId());
      pullProfile();
      const me = current();
      return open('adminProfile', what === 'profileName' ? '修改姓名' : '修改手机号', { name: me.name, phone: me.phone },
        what === 'profileName' ? U.f('姓名', 'name', me.name, 20) : U.f('手机号', 'phone', me.phone, 11, true, 'type="tel" autocomplete="tel"'), [['取消', 'admin:close'], ['保存', 'admin:save', true]]);
    }
    if (what === 'order') return window.ZxhSupplement.showOrder(id);
    if (what === 'equipmentView' || what === 'equipmentConfig') return equipment(id, what === 'equipmentConfig');
    if (what === 'video') {
      T.requirePermission(agentId(), userId(), 'DEVICE_VIDEO_VIEW');
      const accountId = parts[0], index = M.school.findIndex(x => x.id === accountId);
      if (!T.canSchool(agentId(), userId(), index)) throw new Error('无权查看该学校视频通道');
      const row = window.ZxhDevices.groups.get(accountId + '|学校门口')?.video.find(x => x.id === parts.slice(1).join(':'));
      if (!row) throw new Error('视频通道不存在');
      return open('adminRead', '视频预览', {}, '<div class="empty">' + E(row.online ? '当前通道在线，演示数据未接入视频流' : '通道已离线') + '</div>', [['关闭', 'admin:close']]);
    }
  }
  window.addEventListener('click', event => {
    const el = event.target.closest('[data-ap^="admin:"]'); if (!el) return;
    event.preventDefault(); event.stopImmediatePropagation(); safe(() => handle(el.dataset.ap.slice(6)));
  }, true);
  window.addEventListener('change', event => {
    const input = event.target; if (dialog?.kind === 'adminRole' && input.closest('[data-team-tree]')) updateAgentPermissionTree(input.closest('[data-team-tree]'), 'data-team-feature', input);
  });
  window.addEventListener('input', event => {
    const el = event.target.closest('.ap-profile-form [data-profile-password]');
    if (el && profileKeys.includes(el.dataset.profilePassword)) profileState()[el.dataset.profilePassword] = el.value;
  });
  window.addEventListener('submit', event => {
    if (!event.target.matches('.ap-profile-form')) return;
    event.preventDefault(); safe(saveProfilePassword);
  });
  return { pages: [['agentPersonalCenter', '个人中心', profilePage], ['agentRoles', '角色管理', rolesPage], ['agentUsers', '账号管理', usersPage],
    ['agentBadgeDevices', '校徽管理', badgePage], ['agentAttendanceEquipment', '考勤设备', equipmentPage]],
    hasDraft: () => !!(dialog && dialog.kind !== 'adminRead' || profileDraft && profileKeys.some(key => profileDraft[key])),
    hasProfileDraft: () => !!(profileDraft && profileKeys.some(key => profileDraft[key])),
    clear: () => { dialog = null; profileDraft = null; }, current };
}
