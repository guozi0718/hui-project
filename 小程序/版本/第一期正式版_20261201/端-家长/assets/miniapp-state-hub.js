/* 智小徽小程序统一状态中心、本地持久化、操作留痕与左下角原型页面目录小黄点（不改动手机内任何UI） */
(() => {
  'use strict';
  if (window.__ZXH_STATE_HUB_READY__) return;
  window.__ZXH_STATE_HUB_READY__ = true;

  const ROLE = window.ZXH_HELP_ROLE || (document.querySelector('#home-rl') ? 'teacher' : 'parent');
  const STATE_KEY = 'hui-project:miniapp:state-hub:v1:' + ROLE;
  const MSG_READ_KEY = 'hui-project:miniapp:msg-read:v1:' + ROLE;
  const AUDIT_KEY = 'hui-project:miniapp:audit-log:v1';
  const MAX_LOGS = 300;
  const listeners = new Set();

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const readJson = (k, fallback) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? fallback : v; } catch { return fallback; } };
  const writeJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  /* ---------- 1. 统一状态中心与操作留痕 ---------- */
  let state = readJson(STATE_KEY, { updatedAt: 0 });
  function notify() { listeners.forEach(fn => { try { fn(state); } catch {} }); }

  function getState() { return { ...state }; }
  function setState(patch) {
    state = { ...state, ...(patch || {}), updatedAt: Date.now() };
    writeJson(STATE_KEY, state);
    notify();
    return state;
  }
  function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  function getLogs() {
    const arr = readJson(AUDIT_KEY, []);
    return Array.isArray(arr) ? arr : [];
  }
  function log(moduleName, action, detail = '') {
    const logs = getLogs();
    logs.unshift({
      id: 'log-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      at: Date.now(),
      role: ROLE === 'teacher' ? '教师端' : '家长端',
      module: String(moduleName || '系统'),
      action: String(action || ''),
      detail: String(detail || '')
    });
    if (logs.length > MAX_LOGS) logs.length = MAX_LOGS;
    writeJson(AUDIT_KEY, logs);
    refreshDirectoryLogsIfOpen();
    return logs[0];
  }
  function clearLogs() {
    writeJson(AUDIT_KEY, []);
    refreshDirectoryLogsIfOpen();
  }
  function resetAll() {
    try {
      const keys = Object.keys(localStorage);
      keys.forEach(k => {
        if (k.startsWith('hui-project:miniapp:') || k.startsWith('zxh_') || k.startsWith('campus-notice-')) {
          localStorage.removeItem(k);
        }
      });
    } catch {}
    location.reload();
  }

  window.MiniappStateHub = { role: ROLE, getState, setState, subscribe, log, getLogs, clearLogs, resetAll };

  /* ---------- 2. 补齐原生消息已读态与孩子切换持久化 ---------- */
  function restoreMsgReads() {
    const readMap = readJson(MSG_READ_KEY, {});
    if (!readMap || typeof readMap !== 'object') return;
    if (readMap.__all__) {
      document.querySelectorAll('#sc-msgs .unread-dot[data-m]').forEach(el => el.remove());
    } else {
      Object.keys(readMap).forEach(k => {
        if (!readMap[k]) return;
        document.querySelectorAll('#sc-msgs .unread-dot[data-m="' + CSS.escape(k) + '"]').forEach(el => el.remove());
      });
    }
    try { window.updateMsgCnt?.(); } catch {}
  }

  function hookNativePersistence() {
    // 2a. 拦截 markRead / markAllRead，持久化原生消息红点已读状态
    if (typeof window.markRead === 'function' && !window.markRead.__hubHooked) {
      const orig = window.markRead;
      window.markRead = function (id) {
        const res = orig.apply(this, arguments);
        if (id) {
          const map = readJson(MSG_READ_KEY, {});
          map[String(id)] = true;
          writeJson(MSG_READ_KEY, map);
          log('站内消息', '标记消息已读', String(id));
        }
        return res;
      };
      window.markRead.__hubHooked = true;
    }
    if (typeof window.markAllRead === 'function' && !window.markAllRead.__hubHooked) {
      const orig = window.markAllRead;
      window.markAllRead = function () {
        const res = orig.apply(this, arguments);
        const map = readJson(MSG_READ_KEY, {});
        map.__all__ = true;
        writeJson(MSG_READ_KEY, map);
        log('站内消息', '全部已读', '清除消息列表未读红点');
        return res;
      };
      window.markAllRead.__hubHooked = true;
    }
    // 2b. 家长端切换孩子持久化
    if (ROLE === 'parent' && typeof window.pickKid === 'function' && !window.pickKid.__hubHooked) {
      const orig = window.pickKid;
      window.pickKid = function (name) {
        const res = orig.apply(this, arguments);
        if (name) {
          setState({ curKid: String(name) });
          log('个人中心', '切换学生', String(name));
        }
        return res;
      };
      window.pickKid.__hubHooked = true;
      if (state.curKid && typeof window.curKid !== 'undefined' && window.curKid !== state.curKid && typeof window.kidInfo !== 'undefined' && window.kidInfo[state.curKid]) {
        try { orig(state.curKid); } catch {}
      }
    }
    restoreMsgReads();
  }

  /* ---------- 3. 页面中文名称与业务模块分组 ---------- */
  const SCREEN_TITLES = {
    'sc-home': '首页', 'sc-msgs': '消息中心', 'sc-wxpush': '微信服务号推送示意', 'sc-me': '我的',
    'sc-switch': '切换身份/账号', 'sc-scan': '扫一扫', 'sc-profile': '个人资料', 'sc-msgset': '消息设置', 'sc-msgguide': '消息引导',
    'sc-help': '帮助与反馈', 'sc-fblist': '我的反馈', 'sc-fbdetail': '反馈详情',
    'sc-kids': '我的孩子', 'sc-addchild': '添加孩子', 'sc-child': '孩子详情', 'sc-guardians': '家人管理', 'sc-invite': '邀请家人',
    'sc-faminv-form': '发起家人邀请', 'sc-faminvite': '家人邀请卡片', 'sc-famconfirm': '确认加入家庭', 'sc-faminvalid': '邀请失效页',
    'sc-atthist': '考勤记录', 'sc-att': '考勤统计', 'sc-attclass': '班级考勤', 'sc-attcsign': '班级签到', 'sc-attstu': '学生考勤详情', 'sc-attsign': '考勤补签',
    'sc-tatt': '教师考勤', 'sc-tattfix': '考勤补卡', 'sc-tattadmin': '考勤管理', 'sc-tattdetail': '教师考勤明细',
    'sc-dismiss': '智慧放学', 'sc-dismiss-old': '放学历史记录',
    'sc-leave-tab': '请假管理', 'sc-leave': '请假审批', 'sc-newleave': '发起请假', 'sc-leavedetail': '请假详情', 'sc-leavegen': '生成请假条', 'sc-proxyleave': '代发起请假',
    'sc-eval': '综合评价', 'sc-evaldt': '评价详情', 'sc-evalrep': '评价报告', 'sc-evaldl': '导出评价', 'sc-evalpick': '选择评价对象', 'sc-evalpub': '发布评价',
    'sc-grpinfo': '小组信息', 'sc-grpmgr': '小组管理', 'sc-tevdt': '教师评价详情', 'sc-tevedit': '编辑评价', 'sc-stuev': '学生评价', 'sc-rank': '光荣榜/排行', 'sc-evalstu': '学生评价记录',
    'sc-apply': '智能校徽办理', 'sc-applydetail': '办理详情', 'sc-mine-single': '我的校徽', 'sc-reissue': '补办校徽', 'sc-preview': '校徽预览', 'sc-order': '办理订单详情', 'sc-payok': '支付成功', 'sc-face': '人脸采集',
    'sc-cf-edit': '校徽信息核正', 'sc-cf-view': '校徽信息查看',
    'sc-stumgr': '学生管理', 'sc-studetail': '学生详情', 'sc-addstu': '新增学生', 'sc-editstu': '编辑学生', 'sc-stuPend': '学生待审核', 'sc-stuaudit': '学生注册审核', 'sc-claimparents': '认领家长列表',
    'sc-tchmgr': '教师管理', 'sc-tchdetail': '教师详情', 'sc-tchduty': '职务管理', 'sc-addtch': '新增教师', 'sc-edittch': '编辑教师', 'sc-tchpend': '教师待审核', 'sc-tchaudit': '教师审核',
    'sc-visitor': '未登录首页（游客态）', 'sc-login': '登录页', 'sc-sms': '短信验证码登录', 'sc-legal': '用户协议与隐私政策', 'sc-auth': '授权登录',
    'sc-nochild': '未匹配到孩子', 'sc-reg': '注册申请', 'sc-pending': '审核中', 'sc-noauth': '无权限提示', 'sc-expired': '登录已过期', 'sc-permission-denied': '无访问权限',
    'sc-wxphones': '微信绑定手机号', 'sc-classreg': '班级注册', 'sc-regposter': '注册海报1', 'sc-regposter2': '注册海报2', 'sc-regfollow': '关注服务号引导', 'sc-regwx': '微信注册引导',
    'sc-reginvite': '注册邀请1', 'sc-reglanding': '注册落地页1', 'sc-reginvite2': '注册邀请2', 'sc-reglanding2': '注册落地页2', 'sc-reginvite3': '注册邀请3', 'sc-reglanding3': '注册落地页3'
  };
  const NOTICE_VIEW_TITLES = {
    list: '通知列表', kind: '通知模板中心', tpl: '模板预览', edit: '普通通知编辑',
    beauty: '美文通知编辑', preview: '美文预览', settings: '发布设置',
    detail: '通知详情', stats: '阅读统计', landing: '分享安全落地页', 'route-error': '通知异常页'
  };

  function classifyRoute(r) {
    if (r.screen === 'sc-notification') return '家校通知';
    if (['sc-home', 'sc-msgs', 'sc-wxpush', 'sc-me', 'sc-switch', 'sc-scan', 'sc-profile', 'sc-msgset', 'sc-msgguide'].includes(r.screen)) return '首页与基础导航';
    if (['sc-help', 'sc-fblist', 'sc-fbdetail'].includes(r.screen)) return '联系客服与客户反馈';
    if (/^sc-(att|tatt|dismiss)/.test(r.screen)) return '考勤与智慧放学';
    if (/^sc-(leave|newleave|proxyleave|eval|grp|tev|stuev|rank)/.test(r.screen)) return '请假与综合评价';
    if (/^sc-(apply|mine-single|reissue|preview|order|payok|face|cf-)/.test(r.screen)) return '智能校徽与办理';
    if (/^sc-(stu|tch|claim|kids|addchild|child|guardians|invite|fam)/.test(r.screen)) return '师生与家庭管理';
    return '登录、注册与权限';
  }

  function routeTitle(r) {
    if (r.screen === 'sc-notification') return NOTICE_VIEW_TITLES[r.view] || ('通知 · ' + (r.view || '列表'));
    return SCREEN_TITLES[r.screen] || r.file.replace(/\.html$/i, '');
  }

  /* ---------- 4. 左下角「原型页面目录」小黄点 + 居中目录弹窗 ---------- */
  let dirModal = null, activeTab = 'routes', query = '';

  function formatLogTime(ts) {
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function injectStyles() {
    if (document.getElementById('zxh-hub-style')) return;
    const style = document.createElement('style');
    style.id = 'zxh-hub-style';
    style.textContent = `
      /* 隐藏旧版杂乱的悬浮目录/演示说明按钮（仍可从目录弹窗内随时打开） */
      #demo-fab .demo-chip{display:none!important}
      .zxh-dot-btn{position:fixed;left:18px;bottom:18px;z-index:99990;width:16px;height:16px;border-radius:50%;border:2px solid rgba(255,255,255,.92);background:#F5B400;box-shadow:0 2px 10px rgba(245,180,0,.55),0 0 0 3px rgba(245,180,0,.18);cursor:pointer;padding:0;transition:transform .16s ease,box-shadow .16s ease}
      .zxh-dot-btn:hover{transform:scale(1.22);box-shadow:0 4px 14px rgba(245,180,0,.7),0 0 0 5px rgba(245,180,0,.22)}
      .zxh-dot-btn::after{content:'原型页面目录';position:absolute;left:24px;top:50%;transform:translateY(-50%) translateX(-4px);opacity:0;pointer-events:none;white-space:nowrap;background:#1f2937;color:#fff;font-size:12px;line-height:1;padding:6px 10px;border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.2);transition:opacity .15s ease,transform .15s ease}
      .zxh-dot-btn:hover::after,.zxh-dot-btn:focus-visible::after{opacity:1;transform:translateY(-50%) translateX(0)}
      .zxh-dir-mask{position:fixed;inset:0;z-index:99995;background:rgba(15,23,42,.52);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:20px}
      .zxh-dir-mask[hidden]{display:none!important}
      .zxh-dir-box{width:min(760px,94vw);max-height:84vh;background:#fff;border-radius:16px;box-shadow:0 24px 60px rgba(15,23,42,.28);display:flex;flex-direction:column;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:#1f2937}
      .zxh-dir-hd{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #eef2f6}
      .zxh-dir-hd-l{display:flex;align-items:center;gap:10px}
      .zxh-dir-hd h3{margin:0;font-size:16px;font-weight:600}
      .zxh-dir-badge{font-size:11px;padding:2px 8px;border-radius:999px;background:#eef5ff;color:#2563eb;font-weight:500}
      .zxh-dir-close{width:30px;height:30px;border:0;border-radius:8px;background:transparent;font-size:20px;color:#64748b;cursor:pointer;line-height:1}
      .zxh-dir-close:hover{background:#f1f5f9;color:#0f172a}
      .zxh-dir-bar{display:flex;align-items:center;gap:10px;padding:10px 18px;border-bottom:1px solid #f1f5f9;background:#fafbfd}
      .zxh-dir-tabs{display:flex;gap:6px}
      .zxh-dir-tab{border:0;background:#eef2f6;color:#475569;font-size:12.5px;padding:6px 12px;border-radius:8px;cursor:pointer;font-weight:500}
      .zxh-dir-tab.on{background:#2563eb;color:#fff}
      .zxh-dir-search{flex:1;min-width:140px;height:32px;border:1px solid #dbe2ea;border-radius:8px;padding:0 10px;font-size:13px;outline:none}
      .zxh-dir-search:focus{border-color:#2563eb}
      .zxh-dir-body{flex:1;overflow-y:auto;padding:14px 18px}
      .zxh-dir-grp{margin-bottom:16px}
      .zxh-dir-grp h4{margin:0 0 8px;font-size:12.5px;color:#64748b;font-weight:600;display:flex;align-items:center;gap:6px}
      .zxh-dir-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:8px}
      .zxh-dir-item{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:8px 10px;border:1px solid #e6ebf2;border-radius:10px;background:#fff;cursor:pointer;text-align:left;transition:border-color .14s,background .14s}
      .zxh-dir-item:hover{border-color:#2563eb;background:#f5f9ff}
      .zxh-dir-item b{font-size:13px;color:#1e293b;font-weight:500}
      .zxh-dir-item small{font-size:11px;color:#94a3b8}
      .zxh-log-list{display:flex;flex-direction:column;gap:8px}
      .zxh-log-row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:9px 12px;border:1px solid #edf1f7;border-radius:10px;background:#fafbfd;font-size:12.5px}
      .zxh-log-row b{color:#0f172a;font-weight:600}
      .zxh-log-row small{color:#64748b;display:block;margin-top:2px}
      .zxh-log-row time{flex:none;color:#94a3b8;font-size:11.5px}
      .zxh-dir-ft{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 18px;border-top:1px solid #eef2f6;background:#fafbfd;flex-wrap:wrap}
      .zxh-dir-ft button{border:1px solid #dbe2ea;background:#fff;color:#334155;font-size:12px;padding:6px 12px;border-radius:8px;cursor:pointer}
      .zxh-dir-ft button:hover{border-color:#2563eb;color:#2563eb}
      .zxh-dir-ft button.danger:hover{border-color:#ef4444;color:#ef4444}
    `;
    document.head.appendChild(style);
  }

  function renderDirectoryBody() {
    if (!dirModal) return;
    const body = dirModal.querySelector('.zxh-dir-body');
    const tabRoutes = dirModal.querySelector('[data-tab="routes"]');
    const tabLogs = dirModal.querySelector('[data-tab="logs"]');
    const routes = (window.ZXH_PAGE_ROUTES && window.ZXH_PAGE_ROUTES.routes) || [];
    const logs = getLogs();
    if (tabRoutes) { tabRoutes.classList.toggle('on', activeTab === 'routes'); tabRoutes.textContent = `页面目录（${routes.length}）`; }
    if (tabLogs) { tabLogs.classList.toggle('on', activeTab === 'logs'); tabLogs.textContent = `操作留痕（${logs.length}）`; }

    if (activeTab === 'logs') {
      body.innerHTML = logs.length
        ? '<div class="zxh-log-list">' + logs.map(item => `<div class="zxh-log-row"><div><b>[${esc(item.role)} · ${esc(item.module)}] ${esc(item.action)}</b>${item.detail ? `<small>${esc(item.detail)}</small>` : ''}</div><time>${esc(formatLogTime(item.at))}</time></div>`).join('') + '</div>'
        : '<div style="text-align:center;color:#94a3b8;padding:36px 0;font-size:13px">暂无操作留痕记录（执行发布通知、编辑、签字、提交反馈等操作后自动记录）</div>';
      return;
    }

    const q = query.trim().toLowerCase();
    const groups = new Map();
    const order = ['首页与基础导航', '家校通知', '联系客服与客户反馈', '考勤与智慧放学', '请假与综合评价', '智能校徽与办理', '师生与家庭管理', '登录、注册与权限'];
    order.forEach(g => groups.set(g, []));

    for (const r of routes) {
      const title = routeTitle(r);
      if (q && !title.toLowerCase().includes(q) && !r.file.toLowerCase().includes(q) && !r.screen.toLowerCase().includes(q)) continue;
      const g = classifyRoute(r);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push({ title, file: r.file, screen: r.screen, view: r.view || '' });
    }

    // 关键弹层快捷入口
    const quickModals = [
      { title: '弹窗 · 联系客服', sub: 'help → hfContact()', action: 'modal-contact' },
      { title: '表单 · 提交反馈', sub: 'fblist → feedbackSheet()', action: 'modal-feedback' }
    ].filter(x => !q || x.title.toLowerCase().includes(q));

    let html = '';
    if (quickModals.length) {
      html += `<div class="zxh-dir-grp"><h4>关键弹层快捷入口</h4><div class="zxh-dir-grid">${quickModals.map(m => `<button type="button" class="zxh-dir-item" data-quick="${esc(m.action)}"><b>${esc(m.title)}</b><small>${esc(m.sub)}</small></button>`).join('')}</div></div>`;
    }
    for (const [g, items] of groups.entries()) {
      if (!items.length) continue;
      html += `<div class="zxh-dir-grp"><h4>${esc(g)}（${items.length}）</h4><div class="zxh-dir-grid">${items.map(it => `<button type="button" class="zxh-dir-item" data-file="${esc(it.file)}" data-screen="${esc(it.screen)}" data-view="${esc(it.view)}"><b>${esc(it.title)}</b><small>${esc(it.file)}</small></button>`).join('')}</div></div>`;
    }
    body.innerHTML = html || '<div style="text-align:center;color:#94a3b8;padding:36px 0;font-size:13px">未找到匹配的页面</div>';
  }

  function refreshDirectoryLogsIfOpen() {
    if (dirModal && !dirModal.hidden && activeTab === 'logs') renderDirectoryBody();
  }

  function navigateTo(file, screen, view) {
    closeDirectory();
    if (screen === 'sc-notification' && window.NotificationMini && view) {
      try {
        window.go?.('sc-notification');
        if (view === 'list') window.NotificationMini.restoreRoute({ view: 'list' });
        else location.href = file;
        return;
      } catch {}
    }
    location.href = file;
  }

  function openDirectory() {
    if (!dirModal) {
      dirModal = document.createElement('div');
      dirModal.className = 'zxh-dir-mask';
      dirModal.hidden = true;
      const otherRoleLabel = ROLE === 'teacher' ? '切换家长端' : '切换教师端';
      const otherRolePath = ROLE === 'teacher' ? '../端-家长/home.html' : '../端-教师/home.html';
      dirModal.innerHTML = `
        <section class="zxh-dir-box" role="dialog" aria-modal="true" aria-label="原型页面目录">
          <header class="zxh-dir-hd">
            <div class="zxh-dir-hd-l">
              <h3>原型页面目录</h3>
              <span class="zxh-dir-badge">${ROLE === 'teacher' ? '教师端小程序' : '家长端小程序'}</span>
            </div>
            <button type="button" class="zxh-dir-close" aria-label="关闭">×</button>
          </header>
          <div class="zxh-dir-bar">
            <div class="zxh-dir-tabs">
              <button type="button" class="zxh-dir-tab on" data-tab="routes">页面目录</button>
              <button type="button" class="zxh-dir-tab" data-tab="logs">操作留痕</button>
            </div>
            <input type="search" class="zxh-dir-search" placeholder="搜索页面名称或文件名…">
          </div>
          <div class="zxh-dir-body"></div>
          <footer class="zxh-dir-ft">
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" data-act="open-demo">打开本页演示说明</button>
              <button type="button" data-act="switch-role" data-href="${otherRolePath}">${otherRoleLabel}</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" data-act="clear-logs">清空留痕</button>
              <button type="button" class="danger" data-act="reset-all">重置本地演示数据</button>
            </div>
          </footer>
        </section>`;
      dirModal.addEventListener('click', e => {
        if (e.target === dirModal || e.target.closest('.zxh-dir-close')) { closeDirectory(); return; }
        const tabBtn = e.target.closest('[data-tab]');
        if (tabBtn) { activeTab = tabBtn.dataset.tab; renderDirectoryBody(); return; }
        const item = e.target.closest('[data-file]');
        if (item) { navigateTo(item.dataset.file, item.dataset.screen, item.dataset.view); return; }
        const quick = e.target.closest('[data-quick]');
        if (quick) {
          closeDirectory();
          if (quick.dataset.quick === 'modal-contact') { window.go?.('sc-help'); setTimeout(() => window.hfContact?.(), 50); }
          if (quick.dataset.quick === 'modal-feedback') { window.go?.('sc-fblist'); setTimeout(() => window.feedbackSheet?.(), 50); }
          return;
        }
        const act = e.target.closest('[data-act]');
        if (act) {
          if (act.dataset.act === 'open-demo') { closeDirectory(); window.toggleDemo?.(); }
          else if (act.dataset.act === 'switch-role') { location.href = act.dataset.href; }
          else if (act.dataset.act === 'clear-logs') { clearLogs(); }
          else if (act.dataset.act === 'reset-all') { resetAll(); }
        }
      });
      dirModal.querySelector('.zxh-dir-search').addEventListener('input', e => {
        query = e.target.value;
        activeTab = 'routes';
        renderDirectoryBody();
      });
      document.body.appendChild(dirModal);
    }
    dirModal.hidden = false;
    renderDirectoryBody();
  }

  function closeDirectory() {
    if (dirModal) dirModal.hidden = true;
  }

  function mountYellowDot() {
    if (document.getElementById('zxh-dir-dot')) return;
    const dot = document.createElement('button');
    dot.id = 'zxh-dir-dot';
    dot.type = 'button';
    dot.className = 'zxh-dot-btn';
    dot.title = '原型页面目录';
    dot.setAttribute('aria-label', '原型页面目录');
    dot.addEventListener('click', openDirectory);
    document.body.appendChild(dot);
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && dirModal && !dirModal.hidden) closeDirectory();
  });

  window.addEventListener('storage', e => {
    if (e.key === STATE_KEY) { state = readJson(STATE_KEY, { updatedAt: 0 }); notify(); }
    if (e.key === MSG_READ_KEY) restoreMsgReads();
    if (e.key === AUDIT_KEY) refreshDirectoryLogsIfOpen();
  });

  function boot() {
    injectStyles();
    mountYellowDot();
    hookNativePersistence();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
