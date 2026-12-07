/* yunying-agent 嵌入桥接：
   1. 隐藏内层顶栏/侧边栏/页签/遗留悬浮目录(.fab)
   2. 监听 zxh-shell-nav-v1 切页指令，复用常驻 iframe 内部调用 openPage(target)
   3. 为设备管理（读卡防重配置）与系统设置（个人姓名/角色管理/账号管理）提供 localStorage 快照持久化，
      并将真实写操作实时写入全局操作日志存储 zxh-unified-oplog-agent
*/
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  const isEmbed = params.get('embed') === '1' || window.parent !== window;
  if (isEmbed) {
    const style = document.createElement('style');
    style.textContent = [
      'body.zxh-embed .hd, body.zxh-embed .sd, body.zxh-embed .tabs, body.zxh-embed .fab { display:none !important; }',
      'body.zxh-embed .main { margin-left:0 !important; padding-top:0 !important; min-height:100vh !important; }',
      'body.zxh-embed .content { padding:16px 20px 28px !important; }',
      'body.zxh-embed .content > .card { margin:0 !important; border-radius:8px !important; }'
    ].join('\n');
    document.head.appendChild(style);
    document.body.classList.add('zxh-embed');
  }

  const STATE_KEY = 'zxh-yunying-agent-state-v1';
  const OPLOG_KEY = 'zxh-unified-oplog-agent';

  function nowCn() {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hourCycle: 'h23'
    }).format(new Date()).replace('T', ' ');
  }

  function pushUnifiedOpLog(type, object, detail) {
    try {
      const list = JSON.parse(localStorage.getItem(OPLOG_KEY) || '[]');
      list.unshift({
        time: nowCn(),
        actorName: '林晓雨',
        actorUser: 'ag_lin',
        type: String(type || '账号管理'),
        object: String(object || '系统设置'),
        detail: String(detail || type || '保存成功'),
        ip: '115.236.18.42'
      });
      localStorage.setItem(OPLOG_KEY, JSON.stringify(list.slice(0, 300)));
    } catch {}
  }

  function readState() {
    try { return JSON.parse(localStorage.getItem(STATE_KEY) || '{}') || {}; } catch { return {}; }
  }

  function writeState(patch) {
    try {
      const cur = readState();
      const next = { ...cur, ...patch, updatedAt: nowCn() };
      localStorage.setItem(STATE_KEY, JSON.stringify(next));
    } catch {}
  }

  function saveSystemModels() {
    const M = window.ZxhBase?.models;
    if (!M) return;
    const patch = {};
    if (Array.isArray(M.role)) patch.roles = M.role;
    if (Array.isArray(M.user)) patch.users = M.user;
    writeState(patch);
  }

  function restorePersistedState() {
    const st = readState();
    let changed = false;
    // 1. 恢复考勤设备读卡防重配置
    if (st.deviceConfig && window.ZxhDevices?.config) {
      for (const [k, v] of Object.entries(st.deviceConfig)) {
        window.ZxhDevices.config.set(k, v);
      }
    }
    // 2. 恢复角色管理与账号管理数据
    const M = window.ZxhBase?.models;
    if (M) {
      if (Array.isArray(st.roles) && st.roles.length && Array.isArray(M.role)) {
        M.role.length = 0;
        st.roles.forEach(item => M.role.push(item));
        changed = true;
      }
      if (Array.isArray(st.users) && st.users.length && Array.isArray(M.user)) {
        M.user.length = 0;
        st.users.forEach(item => M.user.push(item));
        changed = true;
      }
    }
    if (changed && typeof window.syncModelViews === 'function') {
      try { window.syncModelViews(); } catch {}
    }
    if (changed && typeof window.render === 'function') {
      try { window.render(); } catch {}
    }
  }

  function hookWritePersistence() {
    // Hook 1: 考勤设备读卡防重配置保存
    if (window.ZxhDevices?.service && !window.ZxhDevices.service.__zxhHooked) {
      const origSave = window.ZxhDevices.service.save;
      window.ZxhDevices.service.save = function (ctx, n) {
        const ok = origSave ? origSave.apply(this, arguments) : true;
        if (ok === false) return false;
        const cfgObj = {};
        for (const [k, v] of window.ZxhDevices.config.entries()) cfgObj[k] = v;
        cfgObj[ctx.key] = n;
        writeState({ deviceConfig: cfgObj });
        pushUnifiedOpLog('考勤设备配置', (ctx.schoolName || '学校') + ' - ' + (ctx.group || '考勤组'), '修改读卡防重时间：' + n + ' 秒');
        return ok;
      };
      window.ZxhDevices.service.__zxhHooked = true;
    }

    // Hook 2: 个人中心修改姓名保存
    if (window.ZxhAdminService && !window.ZxhAdminService.__zxhHooked) {
      const origSaveName = window.ZxhAdminService.saveName;
      window.ZxhAdminService.saveName = function (val) {
        const ok = origSaveName ? origSaveName.apply(this, arguments) : true;
        if (ok === false) return false;
        writeState({ personalName: val });
        pushUnifiedOpLog('账号管理', '个人中心', '修改个人姓名为「' + val + '」');
        return ok;
      };
      window.ZxhAdminService.__zxhHooked = true;
    }

    // Hook 3: 通用写操作日志 logDemo（角色管理/账号管理等新增、编辑、删除、重置密码、权限保存）
    if (typeof window.logDemo === 'function' && !window.logDemo.__zxhHooked) {
      const origLog = window.logDemo;
      window.logDemo = function (type, obj, detail) {
        const res = origLog.apply(this, arguments);
        saveSystemModels();
        const tStr = String(type || '');
        const mapped = /角色|权限/.test(tStr) ? '角色管理'
          : /用户|账号|密码/.test(tStr) ? '账号管理'
          : /设备|考勤/.test(tStr) ? '考勤设备配置'
          : (tStr || '账号管理');
        pushUnifiedOpLog(mapped, obj || mapped, detail || (tStr + '：' + (obj || '')));
        return res;
      };
      window.logDemo.__zxhHooked = true;
    }
  }

  // 监听统一外壳发来的同源 SPA 内部切页指令
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.data?.channel !== 'zxh-shell-nav-v1') return;
    if (e.data.type === 'navigate' && e.data.target) {
      const target = e.data.target;
      if (typeof window.openPage === 'function') {
        try { window.openPage(target); } catch {}
      }
      // 同步可能由其他页签修改后的持久化状态
      restorePersistedState();
    }
  });

  document.body.setAttribute('data-unified-ready', 'true');
  window.UnifiedContent = {
    requestLeave(fn) { if (typeof fn === 'function') fn(); }
  };

  function notifyReady() {
    restorePersistedState();
    hookWritePersistence();
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ channel: 'zxh-content-v1', type: 'ready' }, location.origin);
      } catch {}
    }
  }
  notifyReady();
  window.addEventListener('load', notifyReady);
})();
