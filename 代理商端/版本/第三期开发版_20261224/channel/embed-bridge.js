/* 代理商端融合桥接（v0.5）：
   1. 在 unified-shell 常驻 iframe 中以 ?embed=1&agentPage=<key> 嵌入代理商渠道与系统设置页面
   2. 监听 zxh-shell-nav-v1 切页指令，复用同一 iframe 执行内部路由切换（不销毁重建）
   3. 隐藏原外框与遗留 .fab，将「演示代理商/使用人/清除测试数据」双向同步至外层顶栏
   4. 挂载统一「演示说明」悬浮面板（承载从业务弹窗移出的「填入标准样卡图 / 填入标准PDF / 动态权限收回验证」等快捷操作）
   5. 桥接本模块真实写操作至全局操作日志存储 zxh-unified-oplog-agent
*/
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.get('embed') !== '1') return;

  const targetPage = params.get('agentPage') || 'agentSchoolCustomer';

  try {
    sessionStorage.setItem('zxh-demo-portal', 'AGENT');
  } catch {}
  if (location.hash !== '#' + targetPage) {
    try {
      history.replaceState(null, '', location.pathname + location.search + '#' + targetPage);
    } catch {
      location.hash = '#' + targetPage;
    }
  }

  // 隐藏原外框（顶栏、左侧菜单、顶部页签、遗留悬浮目录按钮），仅保留纯净业务内容区、弹窗与抽屉
  const style = document.createElement('style');
  style.textContent = `
    html, body { background: #fff !important; min-width: 0 !important; }
    .hd, .sd, .tabs, .fab { display: none !important; }
    .main { margin-left: 0 !important; padding-top: 0 !important; min-height: 100vh !important; }
    .content { padding: 0 !important; }
    .card { border-radius: 0 !important; min-height: 100vh !important; padding: 20px 24px !important; box-shadow: none !important; }
    #demo-reset-layer, .demo-reset-mask { z-index: 9999 !important; }
    .mask { z-index: 3000 !important; }
    #demo-fab { position: fixed !important; top: auto !important; right: 20px !important; bottom: 24px !important; z-index: 2350 !important; }
    #demo-pop, .demo-pop, .demo-pop.web { top: auto !important; bottom: 68px !important; right: 16px !important; max-height: calc(100vh - 96px) !important; z-index: 2350 !important; }
    .toast { z-index: 3200 !important; }
    th.op, td.op { border-left: 1px solid #e7e9ee !important; }
    @media (max-width: 1120px) {
      .card { padding: 18px 20px !important; }
      th, td { padding: 10px 10px !important; }
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  function readActiveIdentity() {
    try {
      const idObj = JSON.parse(localStorage.getItem('zxh_phase2_active_identity_v5') || 'null');
      if (idObj && idObj.memberName) return idObj;
    } catch {}
    const memberSel = document.querySelector('[data-ap-member]');
    const actorRaw = memberSel?.selectedOptions?.[0]?.textContent?.trim() || '陈经理（管理员）';
    const actorName = actorRaw.replace(/（.*）|\(.*\)/g, '').trim() || '陈经理';
    return { memberName: actorName, username: 'agent_hz' };
  }

  // 写入全局代理商操作日志（与「系统设置 → 操作日志」实时联动）
  function pushUnifiedOpLog(type, object, detail) {
    try {
      const key = 'zxh-unified-oplog-agent';
      const list = JSON.parse(localStorage.getItem(key) || '[]');
      const nowStr = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hourCycle: 'h23'
      }).format(new Date()).replace('T', ' ');
      const ident = readActiveIdentity();
      list.unshift({
        time: nowStr,
        actorName: String(ident.memberName || '陈经理').replace(/（.*）|\(.*\)/g, '').trim() || '陈经理',
        actorUser: ident.username || 'agent_hz',
        type: String(type || '客户与账号'),
        object: String(object || '代理商业务'),
        detail: String(detail || type || '操作成功'),
        ip: '115.236.18.42'
      });
      localStorage.setItem(key, JSON.stringify(list.slice(0, 300)));
    } catch {}
  }

  function mapChannelOpType(rawType) {
    const t = String(rawType || '');
    if (/德育点评卡套餐|德育积分卡套餐/.test(t)) return '德育点评卡套餐';
    if (/产品与价格/.test(t)) return '产品与价格';
    if (/退款/.test(t)) return '申请退款';
    if (/取消办理/.test(t)) return '取消办理';
    if (/下单/.test(t)) return '确认下单';
    if (/合同/.test(t)) return '学校合同管理';
    if (/新增学校|申请学校|新建学校/.test(t)) return '新增学校客户';
    if (/编辑学校|学校客户|修改学校/.test(t)) return '编辑学校客户';
    if (/角色/.test(t)) return '角色管理';
    if (/账号|密码/.test(t)) return '账号管理';
    return t || '编辑学校客户';
  }

  // 桥接 channel 内部 logDemo 与持久化代理商日志
  let lastLoggedAgentLogCount = -1;
  function syncChannelLogsToUnified() {
    try {
      const agents = window.ZxhChannel?.state?.agents;
      if (!Array.isArray(agents)) return;
      let total = 0;
      const latest = [];
      for (const ag of agents) {
        const logs = Array.isArray(ag.logs) ? ag.logs : [];
        total += logs.length;
        if (logs.length) latest.push({ ag: ag.name || ag.agentName || '代理商', log: logs[0] });
      }
      if (lastLoggedAgentLogCount < 0) {
        lastLoggedAgentLogCount = total;
        return;
      }
      if (total > lastLoggedAgentLogCount && latest.length) {
        lastLoggedAgentLogCount = total;
        const newest = latest.sort((a, b) => String(b.log.time || '').localeCompare(String(a.log.time || '')))[0];
        if (newest?.log) {
          pushUnifiedOpLog(
            mapChannelOpType(newest.log.action || newest.log.type),
            newest.log.target || newest.ag,
            newest.log.detail || newest.log.content || newest.log.action || '更新业务数据'
          );
        }
      }
    } catch {}
  }

  function hookChannelWriteLogging() {
    if (typeof window.logDemo === 'function' && !window.logDemo.__zxhBridged) {
      const orig = window.logDemo;
      window.logDemo = function (type, obj, detail) {
        const res = orig.apply(this, arguments);
        pushUnifiedOpLog(mapChannelOpType(type), obj, detail || type);
        return res;
      };
      window.logDemo.__zxhBridged = true;
    }
    syncChannelLogsToUnified();
  }

  function extractHeaderState() {
    const agentSel = document.querySelector('[data-ap-agent]');
    const memberSel = document.querySelector('[data-ap-member]');
    if (!agentSel || !memberSel) return null;
    const agents = [...agentSel.options]
      .filter(o => !o.disabled)
      .map(o => ({ value: o.value, label: o.textContent.trim() }));
    const members = [...memberSel.options]
      .map(o => ({ value: o.value, label: o.textContent.trim() }));
    return {
      agents,
      agentId: agentSel.value,
      members,
      memberId: memberSel.value
    };
  }

  let lastPayload = '';
  function syncHeaderToParent() {
    const st = extractHeaderState();
    if (!st) return;
    const json = JSON.stringify(st);
    if (json === lastPayload) return;
    lastPayload = json;
    try {
      window.parent.postMessage({ channel: 'zxh-channel-header-v1', type: 'sync', state: st }, location.origin);
    } catch {}
  }

  const CHANNEL_TO_OUTER_PAGE = {
    agentSchoolCustomer: 'agentSchoolCustomer',
    agentSchoolContract: 'agentSchoolContract',
    agentSchoolAccount: 'agentSchoolAccount',
    simulatLogin: 'simulatLogin',
    agentProducts: 'agentProducts',
    refundTransaction: 'refundTransaction',
    agentMoralProducts: 'mcProducts',
    agentPersonalCenter: 'agentPersonalCenter',
    agentRoles: 'agentRoles',
    agentUsers: 'agentUsers',
  };
  let lastReportedRoute = '';
  function syncRouteToParent() {
    try {
      const cur = window.state?.active || '';
      const outer = CHANNEL_TO_OUTER_PAGE[cur];
      if (outer && outer !== lastReportedRoute) {
        lastReportedRoute = outer;
        window.parent.postMessage({ channel: 'zxh-content-v1', type: 'route', notice: false, params: { page: outer } }, location.origin);
      }
    } catch {}
  }

  /* ---------- 统一演示说明面板挂载 ---------- */
  function buildChannelDemoSpec() {
    const active = window.state?.active || targetPage;
    const pkgApi = window.ZxhMoralPkgDemo;
    if (active === 'agentMoralCardPackage' && pkgApi) {
      const revoked = pkgApi.isSimRevoked();
      const empty = pkgApi.isForceEmpty();
      const acts = [
        `<button type="button" onclick="channelDemoAct('fillBoth')">一键填入标准样卡图 + 印刷PDF</button>`,
        `<button type="button" onclick="channelDemoAct('fillPreview')">填入标准样卡图（85.5×54mm）</button>`,
        `<button type="button" onclick="channelDemoAct('fillPdf')">填入标准印刷PDF（正反双面矢量稿）</button>`,
        `<button type="button" onclick="channelDemoAct('toggleRevoke')">${revoked ? '恢复『德育点评卡套餐』操作权限 ✓' : '模拟平台动态收回权限（点击保存/确定触发拦截）'}</button>`,
        `<button type="button" onclick="channelDemoAct('toggleEmpty')">${empty ? '恢复套餐列表数据 ✓' : '预览 · 套餐列表空表状态'}</button>`,
      ].join('');
      const desc = '维护合作学校的德育点评卡办理开关、分类免费赠送张数上限、起订数量区间、办理时间窗口及点评卡款式套餐；保存后实时同步至学校端提单与代理商端「德育点评卡 › 办理统计/办理明细」。\n'
        + '【v0.5 关键交互与口径】1. 已彻底移除「适用年级」字段与表格列；套餐空表保留完整表头并首行合并居中展示「暂无对应数据」。2. 新增套餐款式选择采用按已授权分类分组的单选下拉框（默认空值「请选择款式」）；首次从空值选择款式直接带入默认套餐名称不弹窗，仅在已填写/修改套餐名称或已上传样卡图/印刷PDF后再切换款式时弹窗二次确认清空。3. 业务弹窗内已移除辅助填充按钮，统一迁入本演示说明面板。\n'
        + '【权限与动态回收拦截】受「客户管理 › 学校账号管理 › 德育点评卡套餐（SCHOOL_MORAL_CARD_PKG）」两级权限控制。若页面打开后权限被平台或管理员动态收回，点击保存或提交时按钮当场置灰禁用并轻提示「权限已变更，请重新查看」。';
      return { key: `ch:${active}:${pkgApi.isModalOpen() ? 'modal' : 'page'}:${revoked}:${empty}`, t: '德育点评卡套餐', d: desc, acts };
    }
    if (active === 'agentRoles') {
      return {
        key: 'ch:agentRoles',
        t: '系统设置 · 角色管理',
        d: '维护本代理商内部协作角色与功能权限树（permissionVersion = 3），与顶栏「使用人」切换及全站两级权限校验（平台合同权限 ∩ 代理商角色权限）实时联动。\n'
          + '【平台暂未开通置灰规则】未在平台代理合同中开通的功能节点（如默认关闭的「德育点评卡 › 办理统计 › 发货」与「智能校徽 › 办理统计 › 批量发货」）在权限树中置灰不可勾选，并标注「（平台暂未开通）」。\n'
          + '【基础管理员定向收信联动】拥有全部可用权限的角色成员作为本代理商基础管理员，将在顶栏消息通知中自动收到本代理商全部线下充值审核结果与点评卡退款审核结果通知（与申请人本人自动去重）。',
        acts: `<button type="button" onclick="channelDemoAct('toggleContractShip')">模拟平台合同开通/收回『办理统计 › 发货』权限</button>`
      };
    }
    if (active === 'agentUsers') {
      return {
        key: 'ch:agentUsers',
        t: '系统设置 · 账号管理',
        d: '维护本代理商内部子账号及角色绑定，新增或修改角色后可在页面顶栏「使用人」下拉框实时切换身份体验不同权限视图。\n'
          + '【预置演示账号】1. 陈经理（管理员）：代理商主账号，拥有平台合同开通的全部权限。2. 林晓雨（点评卡与财务专员）：具备德育点评卡、钱包管理、收货地址维护权限。3. 陈服务（学校服务专员）：仅具备基础查看权限，可验证无操作权限时的按钮隐藏与拦截。',
        acts: ''
      };
    }
    if (active === 'agentPersonalCenter') {
      return {
        key: 'ch:agentPersonalCenter',
        t: '系统设置 · 个人中心',
        d: '查看当前登录「使用人」账号资料、所属角色及代理合作范围，支持修改当前账号登录密码、姓名与手机号；顶栏切换「使用人」后本页实时切换对应成员档案。',
        acts: ''
      };
    }
    if (active === 'agentMoralProducts') {
      return {
        key: 'ch:agentMoralProducts',
        t: '德育点评卡 · 产品与价格',
        d: '查看平台已向当前代理商授权的德育点评卡产品款式（RFID点评卡 / 二维码点评卡）、代理商等级折扣及供货单价，受 MC_PRICE_VIEW 权限控制。',
        acts: ''
      };
    }
    if (active === 'agentSchoolAccount') {
      return {
        key: 'ch:agentSchoolAccount',
        t: '客户管理 · 学校账号管理',
        d: '管理本代理商合作学校账号，操作列首位提供「德育点评卡套餐」入口（受 SCHOOL_MORAL_CARD_PKG 权限控制），配置结果与学校端提单及代理商端德育点评卡模块实时共享。',
        acts: `<button type="button" onclick="channelDemoAct('openFirstSchoolPkg')">快捷进入首所学校「德育点评卡套餐」</button>`
      };
    }
    return {
      key: `ch:${active}`,
      t: document.querySelector('.backbar h3, .ph h2')?.textContent?.trim() || '代理商业务页面',
      d: '当前页面接入代理商真实权限模型（平台合同权限 ∩ 代理商角色权限），可通过顶栏「演示代理商 / 使用人」实时切换身份验证数据隔离与按钮级权限控制。',
      acts: ''
    };
  }

  window.channelDemoAct = function (act) {
    const pkgApi = window.ZxhMoralPkgDemo;
    if (act === 'fillPreview') pkgApi?.fillSamplePreview();
    else if (act === 'fillPdf') pkgApi?.fillSamplePdf();
    else if (act === 'fillBoth') pkgApi?.fillBothAssets();
    else if (act === 'toggleRevoke') pkgApi?.toggleSimRevoke();
    else if (act === 'toggleEmpty') pkgApi?.toggleForceEmpty();
    else if (act === 'openFirstSchoolPkg') {
      const btn = document.querySelector('[data-ap^="moralPkg:"]');
      if (btn) btn.click();
      else if (typeof window.toast === 'function') window.toast('当前列表暂无可配置套餐的合作学校或当前账号无套餐权限');
    } else if (act === 'toggleContractShip') {
      try {
        const ch = window.ZxhChannel;
        const agId = document.querySelector('[data-ap-agent]')?.value || 'agent-hangzhou';
        const contracts = ch?.state?.contracts?.filter(c => !c.deleted && c.customerType === '代理商' && c.agentId === agId) || [];
        let opened = false;
        contracts.forEach(c => {
          c.agentPermissions ||= [];
          const has = c.agentPermissions.includes('MC_STAT_SHIP');
          if (has) c.agentPermissions = c.agentPermissions.filter(x => x !== 'MC_STAT_SHIP');
          else { c.agentPermissions.push('MC_STAT_SHIP'); opened = true; }
          c.permissionVersion = 3;
        });
        ch?.persist?.();
        ch?.syncAgentPermissionMirror?.();
        if (typeof window.render === 'function') window.render();
        if (typeof window.toast === 'function') {
          window.toast(opened ? '已模拟平台合同开通「办理统计 › 发货」权限，可点击设置权限查看' : '已模拟平台合同收回「办理统计 › 发货」权限（显示平台暂未开通）');
        }
      } catch {}
    }
    if (typeof window.renderDemo === 'function' && document.getElementById('demo-pop')?.classList.contains('show')) {
      window.renderDemo();
    }
  };

  window.renderDemo = function () {
    if (typeof window.demoPanelRender !== 'function') return;
    const spec = buildChannelDemoSpec();
    window.demoPanelRender({ key: spec.key, t: spec.t, d: spec.d, acts: spec.acts, gen: '' });
  };

  function mountChannelDemoPanel() {
    if (document.getElementById('demo-fab')) return;
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '../assets/demo-panel.css?v=20261221v05';
    document.head.appendChild(css);

    const fab = document.createElement('div');
    fab.id = 'demo-fab';
    fab.innerHTML = '<button type="button" class="module-demo-entry" onclick="toggleDemo()">演示说明</button><aside id="demo-pop" class="demo-pop" aria-label="演示说明"></aside>';
    document.body.appendChild(fab);

    const js = document.createElement('script');
    js.src = '../assets/demo-panel.js?v=20261221v05';
    document.body.appendChild(js);
  }

  function notifyReady() {
    if (document.body) document.body.dataset.unifiedReady = 'true';
    mountChannelDemoPanel();
    try {
      window.parent.postMessage({ channel: 'zxh-content-v1', type: 'ready' }, location.origin);
    } catch {}
    syncHeaderToParent();
    hookChannelWriteLogging();
  }

  // 监听外层统一外壳发来的 SPA 切页指令 & 顶栏联动指令
  window.addEventListener('message', e => {
    if (e.origin !== location.origin) return;
    if (e.data?.channel === 'zxh-shell-nav-v1' && e.data?.type === 'navigate') {
      const next = e.data.target || e.data.params?.agentPage || 'agentSchoolCustomer';
      lastReportedRoute = CHANNEL_TO_OUTER_PAGE[next] || '';
      try { sessionStorage.setItem('zxh-demo-portal', 'AGENT'); } catch {}
      if (typeof window.openPage === 'function') {
        try { window.openPage(next); } catch { location.hash = '#' + next; }
      } else {
        location.hash = '#' + next;
      }
      setTimeout(() => {
        syncHeaderToParent();
        syncChannelLogsToUnified();
        if (typeof window.renderDemo === 'function' && document.getElementById('demo-pop')?.classList.contains('show')) {
          window.renderDemo();
        }
      }, 60);
      return;
    }
    if (e.data?.channel === 'zxh-agent-identity-v1') {
      const { agentId, memberId } = e.data;
      if (agentId && window.ZxhAgentPortal?.changeAgent && document.querySelector('[data-ap-agent]')?.value !== agentId) {
        window.ZxhAgentPortal.changeAgent(agentId);
      }
      if (typeof memberId === 'string' && window.ZxhAgentPortal?.changeMember && document.querySelector('[data-ap-member]')?.value !== memberId) {
        window.ZxhAgentPortal.changeMember(memberId);
      }
      setTimeout(() => { lastPayload = ''; syncHeaderToParent(); }, 80);
      return;
    }
    if (e.data?.channel !== 'zxh-channel-header-v1') return;
    const { type, value } = e.data;
    if (type === 'requestSync') {
      lastPayload = '';
      syncHeaderToParent();
    } else if (type === 'changeAgent' && window.ZxhAgentPortal?.changeAgent) {
      window.ZxhAgentPortal.changeAgent(value);
      setTimeout(() => { lastPayload = ''; syncHeaderToParent(); }, 80);
    } else if (type === 'changeMember' && window.ZxhAgentPortal?.changeMember) {
      window.ZxhAgentPortal.changeMember(value);
      setTimeout(() => { lastPayload = ''; syncHeaderToParent(); }, 80);
    } else if (type === 'openDemoReset') {
      const btn = document.querySelector('[data-demo-reset="open"]');
      if (btn) btn.click();
    }
  });

  let notified = false;
  function waitAndNotify() {
    if (notified) return;
    const card = document.querySelector('.card');
    if (card && card.innerHTML.trim().length > 0) {
      notified = true;
      notifyReady();
      const appEl = document.getElementById('app');
      if (appEl && typeof MutationObserver !== 'undefined') {
        new MutationObserver(() => {
          syncHeaderToParent();
          syncChannelLogsToUnified();
          syncRouteToParent();
          if (typeof window.renderDemo === 'function' && document.getElementById('demo-pop')?.classList.contains('show')) {
            window.renderDemo();
          }
        }).observe(appEl, { childList: true, subtree: true });
      }
      return;
    }
    setTimeout(waitAndNotify, 60);
  }

  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(waitAndNotify, 80);
  });
  window.addEventListener('load', () => {
    setTimeout(() => {
      if (!notified) {
        notified = true;
        notifyReady();
      } else {
        syncHeaderToParent();
        hookChannelWriteLogging();
      }
    }, 180);
  });
})();
