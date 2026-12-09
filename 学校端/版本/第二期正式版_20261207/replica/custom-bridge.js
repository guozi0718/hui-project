/* 智小徽-学校端 定制功能无损桥接层：常驻 iframe 复用（仅 hidden 隐藏不销毁）、批量导入子页、操作日志实时刷新、学校反馈/家校通知、顶栏待办、左下角原型目录小黄点 */
(function () {
  'use strict';

  var overlayPool = {}; // { [kind]: { wrap, iframe, src } } —— 常驻不销毁
  var activeKind = '';

  var PAGE_TO_HASH = {
    'attendance-board': '/home',
    'dropout-board': '/protectingEdu',
    'morality-board': '/attendanceDataDashboard',
    'school-profile': '/dossierMgmt',
    'grades': '/gradeMgmt',
    'classes': '/classMgmt',
    'students': '/studentMgmt',
    'teachers': '/teacherMgmt',
    'positions': '/postMgmt',
    'daily-attendance': '/dailyAttendanceSheet',
    'punch-records': '/attendanceRecord',
    'class-attendance': '/classAttendanceStatistics',
    'leave': '/leaveMgmt',
    'sessions': '/timetableArrangements',
    'schedule': '/rosterSettings',
    'special-schedule': '/schedulingSpecialDates',
    'pickup': '/transportSettings',
    'dismissal-records': '/dismissalRecord',
    'dismissal-code': '/afterSchoolQRCode',
    'dropout-register': '/preventingDropoutledger',
    'dropout-warnings': '/preventingDropoutWarning',
    'warning-settings': '/warningConfig',
    'dropout-care': '/preventingDropoutCare',
    'morality-records': '/commentRecord',
    'morality-reports': '/qualityRecord',
    'morality-items': '/commentManagement',
    'class-summary': '/classEvaluationOverview',
    'class-records': '/classEvaluationRecord',
    'inspection-items': '/checkManagement',
    'class-settings': '/classEvaluationSettings',
    'devices': '/equipmentMgmt',
    'personal': '/personalCenter',
    'roles': '/operationRoleMgmt',
    'users': '/operationUserMgmt',
    'sync': '/dutyTeacherMgmt',
    'wechat': '/wechatPushSettings',
    'school-year': '/schoolyearManagement',
    'op-log': '/operationLog'
  };

  function getContentHost() {
    return document.querySelector('.t-layout__content') ||
      document.querySelector('main') ||
      document.body;
  }

  function getVueRouter() {
    try {
      var el = document.getElementById('app');
      var app = el && (el.__vue_app__ || (el._vnode && el._vnode.appContext));
      return app && app.config && app.config.globalProperties && app.config.globalProperties.$router;
    } catch (e) { return null; }
  }

  function hideLegacyFab(iframe) {
    try {
      var doc = iframe.contentDocument;
      if (!doc || doc.getElementById('zxh-hide-fab')) return;
      var st = doc.createElement('style');
      st.id = 'zxh-hide-fab';
      st.textContent = '.fab, #demo-fab { display: none !important; }';
      doc.head.appendChild(st);
    } catch (e) {}
  }

  function setWrapVisible(wrap, visible) {
    if (!wrap) return;
    wrap.hidden = !visible;
    wrap.style.display = visible ? 'flex' : 'none';
  }

  function hideAllOverlays() {
    Object.keys(overlayPool).forEach(function (k) {
      if (overlayPool[k] && overlayPool[k].wrap) setWrapVisible(overlayPool[k].wrap, false);
    });
    activeKind = '';
    document.querySelectorAll('.zxh-custom-menu-item').forEach(function (el) { el.classList.remove('t-is-active'); });
    ensureDemoPop();
  }

  function showOverlay(kind, src, forceReload) {
    var host = getContentHost();
    if (!host) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';

    // 仅隐藏其他常驻 iframe，绝不销毁
    Object.keys(overlayPool).forEach(function (k) {
      if (k !== kind && overlayPool[k] && overlayPool[k].wrap) setWrapVisible(overlayPool[k].wrap, false);
    });

    var entry = overlayPool[kind];
    if (!entry) {
      var wrap = document.createElement('div');
      wrap.className = 'zxh-persistent-overlay';
      wrap.dataset.kind = kind;
      wrap.style.cssText = 'position:absolute;inset:0;z-index:1200;background:#fff;display:flex;flex-direction:column;';
      var iframe = document.createElement('iframe');
      iframe.src = src;
      iframe.style.cssText = 'width:100%;height:100%;border:0;display:block;flex:1;background:#fff;';
      iframe.addEventListener('load', function () { hideLegacyFab(iframe); });
      wrap.appendChild(iframe);
      host.appendChild(wrap);
      entry = overlayPool[kind] = { wrap: wrap, iframe: iframe, src: src };
    } else {
      if (entry.wrap.parentNode !== host) host.appendChild(entry.wrap);
      setWrapVisible(entry.wrap, true);
      if (forceReload) {
        entry.iframe.src = src;
      } else {
        hideLegacyFab(entry.iframe);
        try { entry.iframe.contentWindow.postMessage({ channel: 'zxh-content-v1', type: 'refresh' }, location.origin); } catch (e) {}
      }
    }
    activeKind = kind;
    ensureDemoPop();
  }

  function showToast(msg) {
    var el = document.createElement('div');
    el.textContent = msg;
    el.style.cssText = 'position:fixed;top:24px;left:50%;transform:translateX(-50%);z-index:9999;background:#01a239;color:#fff;padding:10px 18px;border-radius:6px;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,.18);';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 2800);
  }

  // 操作日志写操作实时联动：通知常驻 op-log iframe 立即刷新
  window.addEventListener('zxh-oplog-updated', function () {
    var op = overlayPool['op-log'];
    if (op && op.iframe && op.iframe.contentWindow) {
      try { op.iframe.contentWindow.postMessage({ channel: 'zxh-content-v1', type: 'refresh' }, location.origin); } catch (e) {}
    }
  });

  // 1. 拦截学生管理页「批量导入学生信息」按钮 -> 打开定制的一页式批量导入子页面（复用常驻 iframe）
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn) return;
    var txt = (btn.textContent || '').replace(/\s+/g, '');
    if (txt === '批量导入学生信息' && location.hash.indexOf('studentMgmt') >= 0) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      showOverlay('batch-import', 'students/index.html?directImport=1&v=local-20261204', true);
    }
  }, true);

  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.channel === 'zxh-batch-import') {
      if (e.data.type === 'close') {
        hideAllOverlays();
      } else if (e.data.type === 'imported') {
        if (window.__SchoolMockDB && Array.isArray(e.data.records)) {
          window.__SchoolMockDB.importStudents(e.data.records);
        }
        hideAllOverlays();
        showToast(e.data.summary || '批量导入完成');
        window.dispatchEvent(new CustomEvent('zxh-oplog-updated'));
        setTimeout(function () {
          var resetBtn = Array.prototype.find.call(document.querySelectorAll('.t-layout__content button'), function (b) {
            return (b.textContent || '').trim() === '重置';
          });
          if (resetBtn) resetBtn.click();
        }, 120);
      }
    }
  });

  // 2. 路由联动：进入操作日志时显示常驻操作日志 iframe，离开时仅 hidden 隐藏
  function syncRouteOverlay() {
    var h = location.hash || '';
    if (h.indexOf('/operationLog') >= 0) {
      showOverlay('op-log', 'op-log-content.html?page=op-log&content=1', false);
    } else if (activeKind === 'op-log') {
      hideAllOverlays();
    } else if (activeKind === 'batch-import' && h.indexOf('/studentMgmt') < 0) {
      hideAllOverlays();
    }
  }

  function markCustomMenu(key) {
    document.querySelectorAll('.zxh-custom-menu-item').forEach(function (el) {
      el.classList.toggle('t-is-active', el.dataset.customKey === key);
    });
  }

  document.addEventListener('click', function (e) {
    if (!activeKind) return;
    var inCustom = e.target && e.target.closest && e.target.closest('.zxh-custom-menu-item, #zxh-proto-dot, #zxh-proto-modal, #demo-fab, #demo-pop');
    if (inCustom) return;
    var navClick = e.target && e.target.closest && e.target.closest('.t-menu__item, .t-tabs__nav-item');
    if (navClick) hideAllOverlays();
  }, true);

  // 3. 在真实左侧菜单中无痕追加「学校反馈」与「家校通知」入口（复用原生 t-menu__item 与 iconfont 图标样式）
  function ensureCustomMenus() {
    var menuList = document.querySelector('.t-default-menu__inner ul.t-menu, .t-menu__content ul.t-menu, aside ul.t-menu');
    if (!menuList || menuList.querySelector('.zxh-custom-menu-item')) return;
    var items = [
      { key: 'school-feedback', title: '学校反馈', icon: 'icon-kefu', src: 'feedback/index.html?page=school-feedback&content=1' },
      { key: 'family-notice', title: '家校通知', icon: 'icon-wenben', src: 'notice/index.html?role=school&school=s1&embedded=1' }
    ];
    items.forEach(function (it) {
      var li = document.createElement('li');
      li.className = 't-menu__item t-menu__item--plain zxh-custom-menu-item';
      li.dataset.customKey = it.key;
      li.style.cssText = 'cursor:pointer;padding-left:20px;display:flex;align-items:center;';
      li.innerHTML = '<i class="iconfont ' + it.icon + '" style="font-size:16px;margin-right:8px"></i><span class="t-menu__content">' + it.title + '</span>';
      li.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        showOverlay(it.key, it.src, false);
        markCustomMenu(it.key);
      });
      menuList.appendChild(li);
    });
  }

  // 支持 URL 显式直达 ?page=school-feedback / ?page=family-notice
  var initPageParam = new URLSearchParams(location.search).get('page');
  var initCustomOpened = false;
  function maybeOpenInitCustom() {
    if (initCustomOpened || !document.querySelector('.t-layout__content')) return;
    if (initPageParam === 'school-feedback') {
      initCustomOpened = true;
      showOverlay('school-feedback', 'feedback/index.html?page=school-feedback&content=1', false);
      markCustomMenu('school-feedback');
    } else if (initPageParam === 'family-notice') {
      initCustomOpened = true;
      showOverlay('family-notice', 'notice/index.html?role=school&school=s1&embedded=1', false);
      markCustomMenu('family-notice');
    }
  }

  // 4. 保留顶栏原样式结构：隐藏原「曲水一中」右侧账号块，在其原位置无缝替换为「待办 + 消息通知 + 刘婧老师」
  var todoMounted = false;
  function ensureTodoNotify() {
    if (todoMounted || !window.SchoolTodoNotify || document.getElementById('zxh-todo-holder')) return;
    var origRight = document.querySelector('header > section > section > div') ||
      document.querySelector('header .t-head-menu__inner > div:last-child');
    var parentBox = origRight ? origRight.parentElement : document.querySelector('header.t-layout__header, .t-head-menu__inner, header');
    if (!parentBox) return;
    todoMounted = true;
    if (origRight) origRight.style.display = 'none';
    var holder = document.createElement('div');
    holder.id = 'zxh-todo-holder';
    holder.style.cssText = 'display:inline-flex;align-items:center;gap:12px;margin-left:auto;margin-right:20px;flex-shrink:0;';
    var demoBtnWrap = document.createElement('div');
    demoBtnWrap.id = 'demo-fab';
    demoBtnWrap.style.cssText = 'position:static;right:auto;top:auto;z-index:auto;display:inline-flex;align-items:center;';
    demoBtnWrap.innerHTML = '<button type="button" class="module-demo-entry" onclick="toggleDemo()">演示说明</button>';
    holder.appendChild(demoBtnWrap);
    var todoInner = document.createElement('div');
    todoInner.style.cssText = 'display:inline-flex;align-items:center;';
    holder.appendChild(todoInner);
    parentBox.appendChild(holder);
    try { window.SchoolTodoNotify.mount(todoInner, ''); } catch (e) {}
  }

  // 4.5 恢复原「演示说明」浮窗（不展示任何网络相关异常按钮，按当前所在页面动态展示业务说明与必要演示操作）
  var lastDemoKey = '';
  function getDemoSpec() {
    var rawH = (location.hash || '').replace(/^#/, '').split('?')[0] || '/home';
    var h = rawH.replace(/^\/?https?:\/\/[^/]+/, '') || '/home';
    if (h[0] !== '/') h = '/' + h;
    if (activeKind === 'batch-import') {
      return {
        key: 'batch-import',
        t: '批量导入学生（第二期）',
        d: '【校验规则】仅依据模板标红必填项（学生姓名、年级、班级、性别、家长1姓名、家长1手机号）进行校验。\n【疑似重复与合并】同年级+同班级+同姓名+同性别归为「疑似重复」，支持人工勾选合并或拆分；合并后每位学生最多保留前 5 位家长。\n【空状态与示例】可点击下方按钮载入 14 行示例数据（覆盖疑似重复 3 组、格式异常 2 行、校验无误 4 名），也可分别切换三个 Tab 的无数据状态（表头保留，首行合并展示「暂无对应数据」）。',
        acts: '<button type="button" onclick="window.__zxhBatchDemo(\'load-demo\')">一键载入演示表格</button>' +
          '<button type="button" onclick="window.__zxhBatchDemo(\'empty-suspect\')">疑似重复 · 无数据</button>' +
          '<button type="button" onclick="window.__zxhBatchDemo(\'empty-error\')">格式异常 · 无数据</button>' +
          '<button type="button" onclick="window.__zxhBatchDemo(\'empty-ready\')">校验无误 · 无数据</button>' +
          '<button type="button" onclick="window.__zxhBatchDemo(\'restore-demo\')">恢复默认数据</button>'
      };
    }
    if (activeKind === 'school-feedback') {
      return {
        key: 'school-feedback',
        t: '学校反馈',
        d: '【处理路线】学校端、教师端、家长端反馈按学校受理模式流转：代理模式由代理商处理，直营模式由运营后台处理。\n【问答规则】学校、老师、家长来源的每条反馈仅允许一条处理回复，回复后本记录结束问答。',
        acts: ''
      };
    }
    if (activeKind === 'family-notice') {
      return {
        key: 'family-notice',
        t: '家校通知',
        d: '【通知发布】支持面向全校、年级、班级或指定学生/家长发布通知，查收方式支持只需阅读查看、需确认收到、需签字确认。\n【统计与打印】支持查看已读/未读及签收明细，支持通知预览与打印。',
        acts: ''
      };
    }
    if (activeKind === 'op-log' || /(^|\/)operationLog$/.test(h)) {
      return {
        key: 'op-log',
        t: '操作日志',
        d: '【本校三端留痕】汇聚展示本校学校 Web、教师端、家长端的家校通知与用户反馈写操作流水账（不含草稿/模板、不含「反馈追问」与通知重快照）。\n【5 列无详情框架】列表展示「时间 / 操作人 / 操作类型 / 操作对象 / 变更内容」5 列，无详情弹窗/抽屉，变更内容直接完整换行展示。\n【操作人展示规则】学校 Web 操作人仅展示姓名（不展示来源端）；教师端与家长端展示「姓名（来源端）」（如「王芳（教师端）」「赵先生（家长端）」）。',
        acts: ''
      };
    }
    if (/(^|\/)dossierMgmt$/.test(h)) {
      return {
        key: 'dossierMgmt',
        t: '学校档案（第二期）',
        d: '【收货信息默认规则（第二期优化）】\n1. 删除默认收货信息后，若列表已有其他收货信息，下一条自动变为默认收货信息；若列表已为空，后续新增的收货信息自动设为默认收货信息。\n2. 支持点击「设为默认」切换默认收货信息，默认状态互斥，列表非空时始终有且仅有 1 条默认收货信息。',
        acts: ''
      };
    }
    if (/(^|\/)transportSettings$/.test(h)) {
      return {
        key: 'transportSettings',
        t: '放学设置（第二期）',
        d: '【放学触发设置】当教师端未主动点击放学时，系统自动识别各班排班的考勤时段，在每个考勤时段的下课时间后至对应时段的离校时间截止前，同一班级学生打卡人数达到设定人数即触发该班级自动放学，形成放学记录并播报&显示接送信息。\n【播报与显示配置】支持配置播报时间段（按每天/按自定义）、音响播报内容、LED显示内容（含待机显示内容）及循环次数。',
        acts: ''
      };
    }
    if (/(^|\/)dismissalRecord$/.test(h)) {
      return {
        key: 'dismissalRecord',
        t: '放学记录（第二期）',
        d: '【三类数据来源】1. 教师点击放学（放学老师显示操作人快照姓名）；2. 触发放学（考勤时段下课至离校截止前识别打卡人数达标，放学老师显示 SYSTEM）；3. 自动放学（到达该时段离校时间自动生成，放学老师显示 SYSTEM）。\n【优先级与唯一性】教师放学 > 触发放学 > 自动放学；同一班级在同一考勤时段内仅保留一条放学记录，不重复生成。',
        acts: ''
      };
    }
    if (h === '/studentMgmt') {
      return {
        key: 'studentMgmt',
        t: '学生管理',
        d: '【分标签管理】支持在读学生、家长信息、注册审核、毕业学生、离校学生五类台账切换查询与操作。\n【批量导入（第二期）】点击页面中的「批量导入学生信息」可进入批量导入子页面；在导入子页的「演示说明」浮窗内可一键载入 12 行示例数据。',
        acts: ''
      };
    }
    return {
      key: 'route:' + h,
      t: '智小徽 · 学校端演示说明',
      d: '【当前环境】本页面为本地可交互演示环境，所有增删改与配置保存均保存在本地浏览器存储中，刷新不丢失，并实时写入「操作日志」。\n【快捷入口】左下角小黄点可随时打开「原型页面目录」快速跳转学校后台全部功能页面。',
      acts: ''
    };
  }

  window.__zxhBatchDemo = function (actionType) {
    var entry = overlayPool['batch-import'];
    if (entry && entry.iframe && entry.iframe.contentWindow) {
      try {
        entry.iframe.contentWindow.postMessage({ channel: 'zxh-batch-import', type: actionType || 'load-demo' }, location.origin);
      } catch (e) {}
    }
  };
  window.__zxhLoadBatchDemo = function () { window.__zxhBatchDemo('load-demo'); };

  window.renderDemo = function () {
    if (!window.demoPanelRender) return;
    var spec = getDemoSpec();
    lastDemoKey = spec.key;
    window.demoPanelRender({ key: spec.key, t: spec.t, d: spec.d, acts: spec.acts, gen: '' });
  };

  function ensureDemoPop() {
    if (!document.getElementById('zxh-demo-pin-style')) {
      var st = document.createElement('style');
      st.id = 'zxh-demo-pin-style';
      st.textContent = '#demo-pop.web{z-index:4600!important}#demo-pop.web .dp-detach{display:none!important}';
      document.head.appendChild(st);
    }
    if (!document.getElementById('demo-pop')) {
      var pop = document.createElement('aside');
      pop.id = 'demo-pop';
      pop.className = 'demo-pop';
      pop.setAttribute('aria-label', '演示说明');
      document.body.appendChild(pop);
    }
    var spec = getDemoSpec();
    if (spec.key !== lastDemoKey) {
      var popEl = document.getElementById('demo-pop');
      if (popEl && popEl.classList.contains('show')) {
        window.renderDemo();
      } else {
        lastDemoKey = spec.key;
      }
    }
  }

  // 5. 统一左下角「原型页面目录」小黄点入口（动态读取 UnifiedPages.menu，点击居中弹窗快速跳转）
  function navigateByMenuId(id) {
    if (id === 'school-feedback') {
      showOverlay('school-feedback', 'feedback/index.html?page=school-feedback&content=1', false);
      markCustomMenu('school-feedback');
      return;
    }
    if (id === 'family-notice') {
      showOverlay('family-notice', 'notice/index.html?role=school&school=s1&embedded=1', false);
      markCustomMenu('family-notice');
      return;
    }
    hideAllOverlays();
    var target = PAGE_TO_HASH[id] || '/home';
    var router = getVueRouter();
    if (router) {
      try { router.push(target); } catch (e) { location.hash = '#' + target; }
    } else {
      location.hash = '#' + target;
    }
    if (id === 'op-log') setTimeout(syncRouteOverlay, 80);
  }

  function flattenLeafs(nodes, out) {
    (nodes || []).forEach(function (n) {
      if (n.c && n.c.length) flattenLeafs(n.c, out);
      else out.push({ id: n.id, t: n.t });
    });
    return out;
  }

  function openProtoDirectory() {
    var existing = document.getElementById('zxh-proto-modal');
    if (existing) { existing.remove(); return; }
    var menu = (window.UnifiedPages && window.UnifiedPages.menu) || [];
    var groupsHtml = menu.map(function (g) {
      var leafs = g.c && g.c.length ? flattenLeafs(g.c, []) : [{ id: g.id, t: g.t }];
      return '<div style="margin-bottom:14px">' +
        '<div style="font-size:13px;font-weight:600;color:#14263d;margin-bottom:8px;padding-left:8px;border-left:3px solid #01a239">' + g.t + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
          leafs.map(function (it) {
            return '<button type="button" data-proto-go="' + it.id + '" style="height:30px;padding:0 12px;border:1px solid #d5dce6;border-radius:4px;background:#fff;color:#1d2129;font-size:12.5px;cursor:pointer">' + it.t + '</button>';
          }).join('') +
        '</div></div>';
    }).join('');

    var mask = document.createElement('div');
    mask.id = 'zxh-proto-modal';
    mask.style.cssText = 'position:fixed;inset:0;z-index:4500;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:20px;';
    mask.innerHTML =
      '<div role="dialog" aria-modal="true" aria-label="原型页面目录" style="width:720px;max-width:94vw;max-height:82vh;background:#fff;border-radius:8px;box-shadow:0 20px 54px rgba(15,23,42,.24);display:flex;flex-direction:column;overflow:hidden">' +
        '<div style="height:50px;padding:0 20px;border-bottom:1px solid #ebeff5;display:flex;align-items:center;justify-content:space-between;font-size:15px;font-weight:600;color:#14263d">' +
          '<span>原型页面目录（学校后台全量入口）</span>' +
          '<button type="button" data-proto-close style="width:28px;height:28px;border:0;background:transparent;font-size:20px;color:#7c8798;cursor:pointer">×</button>' +
        '</div>' +
        '<div style="flex:1;overflow-y:auto;padding:18px 20px">' + groupsHtml + '</div>' +
      '</div>';
    mask.addEventListener('click', function (ev) {
      if (ev.target === mask || ev.target.closest('[data-proto-close]')) { mask.remove(); return; }
      var btn = ev.target.closest('[data-proto-go]');
      if (btn) { mask.remove(); navigateByMenuId(btn.dataset.protoGo); }
    });
    document.body.appendChild(mask);
  }

  function ensureProtoDot() {
    if (document.getElementById('zxh-proto-dot')) return;
    var dot = document.createElement('button');
    dot.id = 'zxh-proto-dot';
    dot.type = 'button';
    dot.title = '原型页面目录';
    dot.setAttribute('aria-label', '原型页面目录');
    dot.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:950;width:14px;height:14px;padding:0;border-radius:50%;border:2px solid #fff;background:#f5a623;box-shadow:0 2px 8px rgba(245,166,35,.55);cursor:pointer;transition:transform .15s;';
    dot.onmouseenter = function () { dot.style.transform = 'scale(1.25)'; };
    dot.onmouseleave = function () { dot.style.transform = 'scale(1)'; };
    dot.onclick = openProtoDirectory;
    document.body.appendChild(dot);
  }

  window.addEventListener('hashchange', syncRouteOverlay);
  var _watch = setInterval(function () {
    ensureCustomMenus();
    ensureTodoNotify();
    ensureDemoPop();
    ensureProtoDot();
    maybeOpenInitCustom();
    syncRouteOverlay();
  }, 500);
  window.addEventListener('beforeunload', function () { clearInterval(_watch); });
})();
