/* 智小徽-学校端 定制功能无损桥接层：常驻 iframe 复用（仅 hidden 隐藏不销毁）、年级/班级/教师/学年四菜单合并、学生管理定制保留、操作日志实时刷新、学校反馈/家校通知、顶栏待办、左下角原型目录小黄点 */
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
    'moral-card-manage': '/moralCardManage',
    'moral-card-detail': '/moralCardDetail',
    'moral-card-generate': '/moralCardGenerate',
    'moral-card-usage': '/moralCardUsage',
    'moral-card-reset': '/moralCardReset',
    'moral-card-void': '/moralCardVoid',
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

  var ROUTE_OVERLAY_MAP = [
    { match: '/operationLog', kind: 'op-log', src: 'op-log-content.html?page=op-log&content=1', expectedPage: '' },
    { match: '/gradeMgmt', kind: 'org-grades', src: 'org-pages/index.html?page=grades&embedded=1&v=p2-20261214-2', expectedPage: 'grades' },
    { match: '/classMgmt', kind: 'org-classes', src: 'org-pages/index.html?page=classes&embedded=1&v=p2-20261214-2', expectedPage: 'classes' },
    { match: '/teacherMgmt', kind: 'org-teachers', src: 'org-pages/index.html?page=teachers&embedded=1&v=p2-20261214-2', expectedPage: 'teachers' },
    { match: '/schoolyearManagement', kind: 'org-academic-years', src: 'org-pages/index.html?page=academic-years&embedded=1&v=p2-20261214-2', expectedPage: 'academic-years' }
  ];

  var ROUTE_OVERLAY_KINDS = {};
  ROUTE_OVERLAY_MAP.forEach(function (r) { ROUTE_OVERLAY_KINDS[r.kind] = r; });

  function getContentHost() {
    return document.querySelector('.t-layout__content');
  }

  var _routerHooked = false;
  function getVueRouter() {
    try {
      var el = document.getElementById('app');
      var app = el && (el.__vue_app__ || (el._vnode && el._vnode.appContext));
      var r = app && app.config && app.config.globalProperties && app.config.globalProperties.$router;
      if (r && !_routerHooked && typeof r.afterEach === 'function') {
        _routerHooked = true;
        r.afterEach(function (to) {
          if (to && to.path && to.path !== '/') {
            try { history.replaceState(history.state || {}, '', '#' + to.path); } catch (e) {}
          }
          setTimeout(function () {
            syncRouteOverlay();
            ensureDemoPop();
          }, 0);
        });
      }
      return r;
    } catch (e) { return null; }
  }

  function getCurrentRoutePath() {
    var r = getVueRouter();
    var cur = r && r.currentRoute && r.currentRoute.value;
    if (cur && cur.path && cur.path !== '/' && cur.path !== '/404') {
      return cur.path;
    }
    var rawH = (location.hash || '').replace(/^#/, '').split('?')[0] || '';
    var h = rawH.replace(/^\/?https?:\/\/[^/]+/, '');
    if (h && h.charAt(0) !== '/') h = '/' + h;
    return h || '/home';
  }

  function hideLegacyFab(iframe) {
    try {
      var doc = iframe.contentDocument;
      if (!doc || doc.getElementById('zxh-hide-fab')) return;
      var st = doc.createElement('style');
      st.id = 'zxh-hide-fab';
      st.textContent = '.fab, #demo-fab, .launcher-wrap, .standalone-launcher { display: none !important; }';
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
    document.querySelectorAll('.zxh-custom-menu-item, .zxh-custom-submenu, .zxh-custom-submenu-head').forEach(function (el) {
      el.classList.remove('t-is-active');
    });
    document.querySelectorAll('ul.t-menu.zxh-custom-active').forEach(function (ul) {
      ul.classList.remove('zxh-custom-active');
    });
    ensureDemoPop();
  }

  function showOverlay(kind, src, forceReload) {
    if (!activeKind && /(^|\/)transportSettings$/.test((location.hash || '').replace(/^#/, '').split('?')[0]) && typeof window.__zxhTransportUnsavedGuard === 'function') {
      if (window.__zxhTransportUnsavedGuard(function () { showOverlay(kind, src, forceReload); })) return;
    }
    var host = getContentHost();
    if (!host) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';

    var wasAlreadyActive = (activeKind === kind);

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
      } else if (!wasAlreadyActive) {
        hideLegacyFab(entry.iframe);
        try {
          entry.iframe.contentWindow.postMessage({ channel: 'zxh-content-v1', type: 'refresh' }, location.origin);
          entry.iframe.contentWindow.dispatchEvent(new Event('focus'));
        } catch (e) {}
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

  // 学生/年级/班级/学年数据变更实时联动：通知所有常驻 org-* iframe 立即刷新
  window.addEventListener('zxh-org-db-pushed', function () {
    ['org-grades', 'org-classes', 'org-teachers', 'org-academic-years'].forEach(function (k) {
      var ent = overlayPool[k];
      if (ent && ent.iframe && ent.iframe.contentWindow) {
        try {
          ent.iframe.contentWindow.postMessage({ channel: 'zxh-content-v1', type: 'refresh' }, location.origin);
          ent.iframe.contentWindow.dispatchEvent(new Event('focus'));
        } catch (e) {}
      }
    });
  });

  // 1. 批量导入恢复原样弹窗（提供含异常场景演示表下载） & 班级放学出口业务异常一键模拟
  window.__zxhDownloadDemoImportXlsx = function () {
    if (window.__SchoolMockDB && typeof window.__SchoolMockDB.downloadDemoImportXlsx === 'function') {
      window.__SchoolMockDB.downloadDemoImportXlsx();
      showToast('已下载含异常场景的演示导入表（可直接上传测试）');
    }
  };
  window.__zxhSimExitScenario = function (kind) {
    if (window.__SchoolMockDB && typeof window.__SchoolMockDB.simulateExitScenario === 'function') {
      var msg = window.__SchoolMockDB.simulateExitScenario(kind);
      if (msg) showToast(msg);
    }
  };
  window.__zxhSimMoralCardScenario = function (kind) {
    if (window.__SchoolMockDB && typeof window.__SchoolMockDB.simulateMoralCardScenario === 'function') {
      var msg = window.__SchoolMockDB.simulateMoralCardScenario(kind);
      if (msg) showToast(msg);
      if (typeof window.renderDemo === 'function') window.renderDemo();
    }
  };
  window.__zxhSwitchSchoolTenant = function (schoolId) {
    if (window.__SchoolMockDB && typeof window.__SchoolMockDB.switchSchoolTenant === 'function') {
      var info = window.__SchoolMockDB.switchSchoolTenant(schoolId);
      var badge = document.getElementById('zxh-active-school-pill');
      if (badge && info) badge.textContent = info.schoolName;
      var r = getVueRouter();
      if (r && r.currentRoute && r.currentRoute.value && r.currentRoute.value.path === '/dossierMgmt') {
        r.replace({ path: '/home' }).then(function () { r.replace({ path: '/dossierMgmt' }); }).catch(function () {});
      }
      if (typeof window.renderDemo === 'function') window.renderDemo();
      showToast('已切换当前学校租户：' + (info ? (info.schoolName + '（' + info.schoolId + '）') : schoolId));
    }
  };

  function resolveMatchedRouteOverlay() {
    if (!getContentHost()) return null;
    var h = getCurrentRoutePath();
    for (var i = 0; i < ROUTE_OVERLAY_MAP.length; i++) {
      var item = ROUTE_OVERLAY_MAP[i];
      if (h === item.match || h.indexOf(item.match + '/') === 0) {
        return item;
      }
    }
    return null;
  }

  // 2. 路由联动：进入操作日志 / 年级管理 / 班级管理 / 教师管理 / 学年管理时显示对应常驻 iframe，离开时仅 hidden 隐藏
  function syncRouteOverlay() {
    // 若当前正停留在显式点开的独立自定义菜单（家校通知 / 学校反馈），保持其展示直到用户切换路由菜单
    if (activeKind === 'school-feedback' || activeKind === 'family-notice') return;
    var matched = resolveMatchedRouteOverlay();
    if (matched) {
      showOverlay(matched.kind, matched.src, false);
    } else if (ROUTE_OVERLAY_KINDS[activeKind]) {
      hideAllOverlays();
    }
  }

  function ensureCustomMenuStyles() {
    if (document.getElementById('zxh-custom-menu-style')) return;
    var st = document.createElement('style');
    st.id = 'zxh-custom-menu-style';
    st.textContent =
      '.t-default-menu.t-is-collapsed .zxh-custom-submenu > .t-menu__sub{display:none!important}' +
      '.aside-menu__container ul.t-menu.zxh-custom-active .t-menu__item:not(.zxh-custom-menu-item):not(.zxh-custom-submenu-head).t-is-active,' +
      '.aside-menu__container ul.t-menu.zxh-custom-active > .t-submenu:not(.zxh-custom-submenu).t-is-opened > .t-menu__item.t-is-opened.t-is-active{' +
        'color:var(--td-text-color-primary,rgba(0,0,0,.9))!important;background:none!important}' +
      '.aside-menu__container ul.t-menu.zxh-custom-active .t-menu__item:not(.zxh-custom-menu-item):not(.zxh-custom-submenu-head).t-is-active:after{' +
        'display:none!important}' +
      '.aside-menu__container ul.t-menu.zxh-custom-active .t-submenu:not(.zxh-custom-submenu).t-is-active > .t-menu__item{' +
        'color:var(--td-text-color-primary,rgba(0,0,0,.9))!important}';
    document.head.appendChild(st);
  }

  function setSchoolAffairsOpened(opened) {
    var subLi = document.querySelector('.zxh-custom-submenu[data-submenu-key="school-affairs"]');
    if (!subLi) return;
    var head = subLi.querySelector('.zxh-custom-submenu-head');
    var arrow = subLi.querySelector('.t-fake-arrow');
    var subUl = subLi.querySelector('.t-menu__sub');
    subLi.classList.toggle('t-is-opened', !!opened);
    if (head) head.classList.toggle('t-is-opened', !!opened);
    if (arrow) arrow.classList.toggle('t-fake-arrow--active', !!opened);
    if (subUl) {
      subUl.classList.toggle('t-is-opened', !!opened);
      subUl.style.display = opened ? '' : 'none';
    }
  }

  function openCustomMenuPage(key, src) {
    if (!activeKind && /(^|\/)transportSettings$/.test((location.hash || '').replace(/^#/, '').split('?')[0]) && typeof window.__zxhTransportUnsavedGuard === 'function') {
      if (window.__zxhTransportUnsavedGuard(function () { showOverlay(key, src, false); markCustomMenu(key); })) return;
    }
    showOverlay(key, src, false);
    markCustomMenu(key);
  }

  function markCustomMenu(key) {
    document.querySelectorAll('.zxh-custom-menu-item').forEach(function (el) {
      el.classList.toggle('t-is-active', el.dataset.customKey === key);
    });
    var isNotice = (key === 'family-notice');
    document.querySelectorAll('.zxh-custom-submenu[data-submenu-key="school-affairs"]').forEach(function (subLi) {
      subLi.classList.toggle('t-is-active', isNotice);
      var head = subLi.querySelector('.zxh-custom-submenu-head');
      if (head) head.classList.toggle('t-is-active', isNotice);
    });
    if (isNotice) setSchoolAffairsOpened(true);
    var menuList = document.querySelector('.t-default-menu__inner ul.t-menu, .t-menu__content ul.t-menu, aside ul.t-menu');
    if (menuList) {
      menuList.classList.toggle('zxh-custom-active', key === 'family-notice' || key === 'school-feedback');
    }
  }

  document.addEventListener('click', function (e) {
    var inCustom = e.target && e.target.closest && e.target.closest('.zxh-custom-menu-item, .zxh-custom-submenu-head, #zxh-proto-dot, #zxh-proto-modal, #demo-fab, #demo-pop');
    if (inCustom) return;
    var navClick = e.target && e.target.closest && e.target.closest('.t-menu__item, .t-tabs__nav-item');
    if (navClick) {
      var isSubmenuHeader = !!(navClick.classList && navClick.classList.contains('t-menu__item') && navClick.parentElement && navClick.parentElement.classList && navClick.parentElement.classList.contains('t-submenu'));
      if (isSubmenuHeader) return;
      var clickedTxt = (navClick.textContent || '').trim();
      // 若在班级管理子视图（升班与毕业 / 学籍变动记录）中再次点击左侧「班级管理」菜单，自动回到班级管理主列表
      if (clickedTxt === '班级管理' && overlayPool['org-classes'] && overlayPool['org-classes'].iframe) {
        try {
          var curSearch = overlayPool['org-classes'].iframe.contentWindow.location.search || '';
          if (curSearch.indexOf('page=classes') < 0) {
            overlayPool['org-classes'].iframe.src = 'org-pages/index.html?page=classes&embedded=1&v=p2-20261214-2';
          }
        } catch (err) {}
      }
      if (activeKind === 'school-feedback' || activeKind === 'family-notice') {
        hideAllOverlays();
      }
      setTimeout(syncRouteOverlay, 15);
      setTimeout(syncRouteOverlay, 90);
    }
  }, true);

  // 3. 在真实左侧菜单「班级评价」之后依序插入一级菜单「校务管理」（下含二级菜单「家校通知」）与一级菜单「学校反馈」（设备管理在学校反馈后）
  function ensureCustomMenus() {
    ensureCustomMenuStyles();
    var menuList = document.querySelector('.t-default-menu__inner ul.t-menu, .t-menu__content ul.t-menu, aside ul.t-menu');
    if (!menuList || menuList.querySelector('.zxh-custom-menu-item')) return;
    var topItems = Array.prototype.slice.call(menuList.children);
    var classEvalLi = null, deviceLi = null;
    for (var i = 0; i < topItems.length; i++) {
      var txt = (topItems[i].textContent || '').trim();
      if (!classEvalLi && txt.indexOf('班级评价') === 0) classEvalLi = topItems[i];
      if (!deviceLi && txt.indexOf('设备管理') === 0) deviceLi = topItems[i];
    }
    var refNode = classEvalLi ? classEvalLi.nextSibling : deviceLi;

    // 3.1 一级菜单「校务管理」 -> 二级菜单「家校通知」
    var noticeSrc = 'notice/index.html?role=school&school=s1&embedded=1';
    var subLi = document.createElement('li');
    subLi.className = 't-submenu zxh-custom-submenu';
    subLi.dataset.submenuKey = 'school-affairs';
    subLi.innerHTML =
      '<div class="t-menu__item zxh-custom-submenu-head" style="cursor:pointer;">' +
        '<i class="iconfont icon-wenben"></i>' +
        '<span class="t-menu__content">校务管理</span>' +
        '<svg class="t-fake-arrow" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="margin-left:auto;">' +
          '<path d="M3.75 5.7998L7.99274 10.0425L12.2361 5.79921" stroke="black" stroke-opacity="0.9" stroke-width="1.3"></path>' +
        '</svg>' +
      '</div>' +
      '<ul class="t-menu__sub" style="--padding-left:44px;display:none;">' +
        '<li class="t-menu__item t-menu__item--plain t-submenu__item zxh-custom-menu-item" data-custom-key="family-notice" style="cursor:pointer;">' +
          '<span class="t-menu__content">家校通知</span>' +
        '</li>' +
      '</ul>';
    var subHead = subLi.querySelector('.zxh-custom-submenu-head');
    subHead.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (menuList.closest('.t-default-menu.t-is-collapsed')) {
        openCustomMenuPage('family-notice', noticeSrc);
        return;
      }
      setSchoolAffairsOpened(!subLi.classList.contains('t-is-opened'));
    });
    var noticeLi = subLi.querySelector('[data-custom-key="family-notice"]');
    noticeLi.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      openCustomMenuPage('family-notice', noticeSrc);
    });
    if (refNode && refNode.parentNode === menuList) menuList.insertBefore(subLi, refNode);
    else menuList.appendChild(subLi);

    // 3.2 一级菜单「学校反馈」
    var feedbackSrc = 'feedback/index.html?page=school-feedback&content=1';
    var feedbackLi = document.createElement('li');
    feedbackLi.className = 't-menu__item zxh-custom-menu-item';
    feedbackLi.dataset.customKey = 'school-feedback';
    feedbackLi.style.cssText = 'cursor:pointer;';
    feedbackLi.innerHTML = '<i class="iconfont icon-kefu"></i><span class="t-menu__content">学校反馈</span>';
    feedbackLi.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      openCustomMenuPage('school-feedback', feedbackSrc);
    });
    if (refNode && refNode.parentNode === menuList) menuList.insertBefore(feedbackLi, refNode);
    else menuList.appendChild(feedbackLi);

    if (activeKind === 'family-notice' || activeKind === 'school-feedback') {
      markCustomMenu(activeKind);
    }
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

  // 4. 保留顶栏原样式结构：隐藏原「曲水一中」右侧账号块，在其原位置无缝替换为「演示说明 + 待办 + 消息通知 + 刘婧老师」
  var todoMounted = false;
  function ensureTodoNotify() {
    if (!window.SchoolTodoNotify || document.getElementById('zxh-todo-holder')) return;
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
    demoBtnWrap.style.cssText = 'position:static;right:auto;top:auto;z-index:auto;display:inline-flex;align-items:center;gap:8px;';
    var curTenantName = (window.__SchoolMockDB && typeof window.__SchoolMockDB.getActiveTenant === 'function')
      ? window.__SchoolMockDB.getActiveTenant().schoolName
      : '曲水一中';
    demoBtnWrap.innerHTML = '<span id="zxh-active-school-pill" style="font-size:12.5px;font-weight:600;color:#0052d9;background:#ecf2fe;border:1px solid #bfd3fe;padding:3px 10px;border-radius:14px;">' + curTenantName + '</span><button type="button" class="module-demo-entry" onclick="toggleDemo()">演示说明</button>';
    holder.appendChild(demoBtnWrap);
    var todoInner = document.createElement('div');
    todoInner.style.cssText = 'display:inline-flex;align-items:center;';
    holder.appendChild(todoInner);
    parentBox.appendChild(holder);
    try { window.SchoolTodoNotify.mount(todoInner, ''); } catch (e) {}
  }

  // 4.5 固定于本原型顶栏的「演示说明」浮窗（按当前所在页面动态展示业务说明与必要演示操作）
  function buildTenantSwitchActs() {
    var cur = (window.__SchoolMockDB && typeof window.__SchoolMockDB.getActiveTenant === 'function')
      ? window.__SchoolMockDB.getActiveTenant().schoolId
      : '2094347208544206848';
    var qsyzCur = cur !== 'sc-sy1x';
    return '<button type="button" onclick="window.__zxhSwitchSchoolTenant(\'2094347208544206848\')">' + (qsyzCur ? '✓ ' : '') + '当前学校：曲水一中（默认）</button>' +
      '<button type="button" onclick="window.__zxhSwitchSchoolTenant(\'sc-sy1x\')">' + (!qsyzCur ? '✓ ' : '') + '切换学校：市实验一小（与小程序同校闭环）</button>';
  }

  var lastDemoKey = '';
  function getDemoSpec() {
    var h = getCurrentRoutePath();
    var tenantActs = buildTenantSwitchActs();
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
        d: '【本校三端留痕与多校硬隔离】汇聚展示当前学校在学校端、教师端、家长端的操作流水账，严格按 schoolId 隔离外校记录。\n【5 列无详情框架】列表展示「时间 / 操作人 / 操作类型 / 操作对象 / 变更内容」5 列，变更内容直接完整换行展示。\n【操作人展示规则】学校端操作人仅展示姓名；教师端与家长端展示「姓名（来源端）」。',
        acts: tenantActs
      };
    }
    if (activeKind === 'org-grades' || /(^|\/)gradeMgmt$/.test(h)) {
      return {
        key: 'org-grades',
        t: '年级管理',
        d: '【自动生成与序号规则】年级按学校启用学段与学制自动生成，标准年级序号在各学段（小学 / 初中 / 高中）内分别从 1 开始。\n【编辑维护】支持按学段、年级名称筛选与重置；支持编辑年级显示名称及启用/禁用状态，修改后与班级管理、教师管理实时联动。',
        acts: ''
      };
    }
    if (activeKind === 'org-classes' || /(^|\/)classMgmt$/.test(h)) {
      return {
        key: 'org-classes',
        t: '班级管理（第二期）',
        d: '【与学生管理主数据 100% 实时同源联动】\n• 班级管理（含新建/编辑/删除班级、在读人数统计）、升班与毕业、学籍变动记录与「学生管理」共用同一套年级、班级、学年及学生档案数据。\n【六大流转入口入学级规则全局一致】\n1. 升班与毕业按钮：同学段升班/跳级、留级、办理毕业均保持原入学级不变（毕业档案自动回写至「学生管理 → 毕业学生」）；跨学段升班按「目标学年起始年份 - (新学段内年级序号 - 1)」自动重算新入学级并回写「学生管理」。\n2. 学生管理转班 / 毕业 / 离校 / 毕业生还原 / 离校生还原：操作结果实时同步更新班级在读人数、「升班与毕业」在读名单及「班级管理 → 学籍变动记录」（完整展示变动前后入学级与跨学段重算标记）。',
        acts: ''
      };
    }
    if (activeKind === 'org-teachers' || /(^|\/)teacherMgmt$/.test(h)) {
      return {
        key: 'org-teachers',
        t: '教师管理',
        d: '【身份自动识别】集中维护教师职务、兼任职务、任教班级与班主任班级，系统根据班级关系自动标识「班主任」「任教老师」身份。\n【维护与导入导出】支持按姓名/手机号、状态、职务、关联年级/班级筛选，支持新增/编辑教师、职务设置、批量导入教师及导出 CSV。',
        acts: ''
      };
    }
    if (activeKind === 'org-academic-years' || /(^|\/)schoolyearManagement$/.test(h)) {
      return {
        key: 'org-academic-years',
        t: '学年管理',
        d: '【学年边界与自动接续】清晰展示当前学年起止日期及下一学年开始日（由当前学年结束日次日自动生成）。\n【日期调整】支持点击「调整学年日期」维护当前学年边界并实时更新学年列表。',
        acts: ''
      };
    }
    if (/(^|\/)dossierMgmt$/.test(h)) {
      return {
        key: 'dossierMgmt',
        t: '学校档案 · 收货信息（v0.5）',
        d: '【主体信息只读】当前学校名称、所在区域、运营模式（代理 / 直营）只读展示。\n【收货地址维护规则】\n1. 默认地址始终置顶排首行；首条新增自动设为默认，删除默认地址后顺位下一条补位，全部删空后无默认地址。\n2. 严格校验：收货人去首尾空格 1～20 字、手机号 11 位 1[3-9]\\d{9}、详细地址去首尾空格 1～50 字。\n3. 学校提报生卡时不校验收货地址；提交瞬间若失去维护权留在当前弹窗并提示「权限已变更，请重新查看」。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'perm_revoked_once\')">模拟：提交瞬间权限被收回</button>'
      };
    }
    if (/(^|\/)commentManagement$/.test(h)) {
      return {
        key: 'commentManagement',
        t: '评价项管理（v0.5）',
        d: '【通用表扬项与不可变 itemId 匹配】每个二级维度预设通用表扬项带「通用」标签；卡片与在途办理记录严格按不可变评价项 id 匹配（如不同维度下同名「拾金不昧」互不串连）。\n【删除三级前置复核】\n1. 存在待下单/待生产未取消办理记录（DK）：弹出「无法删除点评项」阻断并列出涉及 MP 批次号，支持一键前往《生卡记录 › 批次详情》。\n2. 存在生产中/已发货未取消办理记录（DK）：弹出「无法删除点评项」阻断。\n3. 仅存量实体卡或无关联：展示「确认删除点评项」二次确认（删除后存量实卡可登记积分置 0，历史评价与已得积分不变）。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'remove_general_praise\')">模拟：切换二级维度通用表扬项缺失/恢复</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'perm_revoked_once\')">模拟：提交瞬间权限被收回</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
      };
    }
    if (/(^|\/)commentRecord$/.test(h)) {
      return {
        key: 'commentRecord',
        t: '评价记录（常规点评 + 德育点评卡融合）',
        d: '【常规点评完整能力 + 点评卡行级只读保护】\n1. 筛选支持所在年级、所在班级、学生姓名、指标维度、点评项、点评老师、点评类型、评价来源（全部 / 常规点评 / 德育点评卡）及点评时间。\n2. 常规点评行支持勾选、批量删除、导入点评、查看图文点评与单条删除；德育点评卡行复选框禁选、提供只读「查看详情」且「删除」按钮置灰保护（仅限授权教师在教师端撤销）。\n3. 毕业/离校 30 天补登记录在班级列保留原班级快照并带只读「补登归档」标签；外校扫码记录按 schoolId 100% 硬隔离。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'miniapp_scan_and_recycle\')">模拟：小程序本校扫码登记并回收</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'miniapp_teacher_revoke\')">模拟：小程序教师撤销一条点评</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
      };
    }
    if (/(^|\/)moralCardManage$/.test(h)) {
      return {
        key: 'moralCardManage',
        t: '德育点评卡 › 卡片管理（v0.5）',
        d: '【建卡与原始数值校验】积分面值与生卡张数均原样保留用户输入并实时行内校验正整数范围（严禁静默剥离小数点篡改数值）；一旦提报过核心字段永久锁定只读。\n【生卡与批量生卡】学校端不选收货地址、不展示单价/金额/赠送额度/钱包；多款批量生卡任一行非法即阻断整批提交且不占用额度，提交成功同步写入跨端 MP/DK 同源底座。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'remove_general_praise\')">模拟：当前维度未配置通用表扬项</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'toggle_out_of_window\')">模拟：切换不在每月允许办理日期内</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'colleague_modified_tpl\')">模拟：同事抢先提报未锁定模板</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'ops_lower_min_qty\')">模拟：运营调低单款起订张数至100张</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'perm_revoked_once\')">模拟：提交瞬间权限被收回</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
      };
    }
    if (/(^|\/)moralCardDetail$/.test(h)) {
      return {
        key: 'moralCardDetail',
        t: '德育点评卡 › 卡号明细（v0.5）',
        d: '【制作完成即待使用 & 作废冻结锁】\n1. 批次投产生成生产批次号 MC 后实体卡即入库为「待使用」。\n2. 作废精确保存「作废前状态（待使用/已使用）」；直接点击「重新启用」严格还原作废前状态（原已使用恢复后仍为已使用，轮次不变）。\n3. 批量回收/作废/重新启用执行整批原子状态核验，任一卡状态变化即整批暂停提示核对。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'batch_concurrent_diff\')">模拟：批量提交瞬间有1张卡刚被扫码（整批暂停）</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'miniapp_scan_and_recycle\')">模拟：小程序本校扫码核销+教师回收</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'perm_revoked_once\')">模拟：提交瞬间权限被收回</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
      };
    }
    if (/(^|\/)moralCardGenerate$/.test(h)) {
      return {
        key: 'moralCardGenerate',
        t: '德育点评卡 › 生卡记录（v0.5）',
        d: '【外层批次 MP + 详情单条办理记录 DK 取消】\n1. 进入《批次详情》对「待下单 / 待生产」的单条 DK 执行「取消办理」（必填取消说明 1～200 字），实时联动跨端同源底座。\n2. 实时检查跨端财务底座待审核售后申请 MCA，存在待审核 MCA 时拦截取消。\n3. 寄往代理商地址批次隐藏代理商私人电话与详细地址（仅显示「代理商代收 / 代理商已代收」），学校直收已发货批次支持确认收货及签收满 7 天自动收货。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'toggle_mca_block\')">模拟：切换待生产 DK 存在待审核售后申请 MCA</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'auto_receive_7d\')">模拟：学校直收批次物流签收满 7 天自动收货</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'perm_revoked_once\')">模拟：提交瞬间权限被收回</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
      };
    }
    if (/(^|\/)moralCardUsage$/.test(h)) {
      return {
        key: 'moralCardUsage',
        t: '德育点评卡 › 使用记录（v0.5）',
        d: '【只读全量扫码审计流水 & schoolId 硬隔离】仅汇聚本校实体点评卡的扫码登记流水（外校记录 100% 隔离）；教师在小程序撤销单条点评后本表保留原记录并标为「点评已撤销」。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'miniapp_scan_and_recycle\')">模拟：小程序本校家长扫码登记</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'miniapp_teacher_revoke\')">模拟：小程序教师撤销一条点评</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
      };
    }
    if (/(^|\/)moralCardReset$/.test(h)) {
      return {
        key: 'moralCardReset',
        t: '德育点评卡 › 重置记录（v0.5）',
        d: '【回收清点双向闭环 & RESET_DONE 永久持久化】\n1. 仅拉取本校未清点（非 RESET_DONE）的回收记录（已重置如 DP2612051001100196 绝不重回待清点）。\n2. 确认重置瞬间将共享回收记录永久标为 RESET_DONE（教师小程序实时回显「学校已清点重置」），同时卡片轮次 +1 并回到「待使用」（刷新绝不重回待清点）。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'batch_concurrent_diff\')">模拟：清点重置提交瞬间1张卡刚被扫码（整批暂停）</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'miniapp_scan_and_recycle\')">模拟：小程序教师扫码回收本校卡入池</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'perm_revoked_once\')">模拟：提交瞬间权限被收回</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
      };
    }
    if (/(^|\/)moralCardVoid$/.test(h)) {
      return {
        key: 'moralCardVoid',
        t: '德育点评卡 › 作废记录（v0.5）',
        d: '【临时执行冻结锁模型】\n1. 新增作废登记精确保存每张卡的「作废前状态（待使用 / 已使用）」，不清除已有待清点回收记录。\n2. 重新启用严格恢复为各卡保存的作废前状态（原已使用卡恢复后仍为已使用，轮次不变）。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'batch_concurrent_diff\')">模拟：批量操作瞬间卡片状态并发变化</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'perm_revoked_once\')">模拟：提交瞬间权限被收回</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
      };
    }
    if (/(^|\/)equipmentMgmt$/.test(h)) {
      return {
        key: 'equipmentMgmt',
        t: '设备管理（第二期）',
        d: '【新增联动分组列】在「安装位置」左侧新增「联动分组」列（示例展示：学校大门 / 学校小门 / 学校门口）；一个联动分组可对应 1 个或多个安装位置（示例安装位置：学校大门 / 学校小门）。\n【与放学出口实时联动】具备播报/显示能力的设备（LED播放盒、接送播报音箱、电子班牌）按有效的「联动分组 - 安装位置」去重组合，生成「放学设置 → 班级放学出口设置」中的可选放学出口；无联动分组/安装位置或非播报显示设备（如摄像头、RFID读写主机）不单独生成放学出口。',
        acts: '<button type="button" onclick="window.__zxhSimExitScenario(\'reset\')">恢复默认设备与出口数据</button>'
      };
    }
    if (/(^|\/)timetableArrangements(Add|Record)?$/.test(h)) {
      return {
        key: 'timetableArrangements',
        t: '班次设置（第二期）',
        d: '【最后一段考勤时段离校时间可编辑（第二期优化）】\n• 在新增/编辑班次的「入离校标记」中，最后一段考勤时段的离校截止时间默认值保持 23:59 不变，并开放为可编辑（校验须大于离校起始时间且包含该段下课时间），便于学校按真实放学截止时间灵活调整。\n• 与到点自动放学联动：当老师未点击放学且无人打卡达标触发放学时，每个班级到达当前考勤时段的离校截止时间即自动放学，并在该班级配置的放学出口位置播报显示（处于播报时间段内时）。',
        acts: ''
      };
    }
    if (/(^|\/)transportSettings$/.test(h)) {
      return {
        key: 'transportSettings',
        t: '放学设置（第二期）',
        d: '【班级放学出口设置（支持多选 & 一步直达）】\n• 三类放学统一按班级出口位置播报显示：老师点击放学、多人打卡触发放学、考勤时段离校时间截止自动放学，均显示播报在该班对应的全部已配放学出口位置（受播报时间段控制）。\n• 出口支持多选（兼容不区分出口的学校）：支持单选/多选及一键「全选（全部出口）」；顶部全校快速配置、按年级行右侧多选下拉即选即改、点击班级卡片直出多选复选框浮层。\n• 仅看未配置或失效（快照锁定）：每次点击勾选时锁定展示当前所有待配置/失效出口的班级，选好出口后卡片不消失（便于连续多选），取消并再次勾选时刷新展示最新待配置/失效班级。\n• 未保存离开强拦截：当前页面内容有更改未保存时切换菜单/标签离开页面，弹出「内容未保存确认」强拦截弹窗（取消留在本页，确认放弃未保存更改并离开）。\n【异常场景模拟】支持模拟班级被删除、新增未配置班级、出口变更致配置失效、出口设备离线、全校无可用出口及恢复默认数据。',
        acts: '<button type="button" onclick="window.__zxhSimExitScenario(\'class_deleted\')">模拟：班级被删除</button><button type="button" onclick="window.__zxhSimExitScenario(\'class_added\')">模拟：新增未配置班级</button><button type="button" onclick="window.__zxhSimExitScenario(\'exit_invalid\')">模拟：出口变更致配置失效</button><button type="button" onclick="window.__zxhSimExitScenario(\'device_offline\')">模拟：出口设备离线</button><button type="button" onclick="window.__zxhSimExitScenario(\'no_exits\')">模拟：全校无可用出口</button><button type="button" onclick="window.__zxhSimExitScenario(\'reset\')">恢复默认数据</button>'
      };
    }
    if (/(^|\/)dismissalRecord$/.test(h)) {
      return {
        key: 'dismissalRecord',
        t: '放学记录（第二期）',
        d: '【三类数据来源】1. 教师点击放学（放学老师显示操作人快照姓名）；2. 触发放学（考勤时段下课至离校截止前识别打卡人数达标，放学老师显示 SYSTEM）；3. 自动放学（老师未点击且无人触发，到达该班当前考勤时段离校截止时间自动生成，放学老师显示 SYSTEM）。\n【优先级与唯一性】教师放学 > 触发放学 > 自动放学；同一班级在同一考勤时段内仅保留一条放学记录，不重复生成。',
        acts: ''
      };
    }
    if (/(^|\/)studentMgmt$/.test(h)) {
      return {
        key: 'studentMgmt',
        t: '学生管理（第二期）',
        d: '【与班级管理双向同源 & 六大流转动作入学级全局一致（第二期优化）】\n• 学段内恒定：禁止修改归属学年；入学级在同一学段（五年制/六年制小学、初中、高中）内为固定值。在读「转班/批量转班」（同学段含跳级）、「毕业」按钮、「离校/批量离校」按钮、「毕业学生 → 还原」（同学段）、「离校学生 → 还原」（同学段）及「班级管理 → 升班与毕业」（同学段升班/留级/毕业）一律不重算，严格保持原入学级不变（在读行「修改」按钮支持修正入学级）。\n• 跨学段自动重算：每次发生跨学段（「班级管理 → 升班与毕业」跨学段升班、「学生管理 → 转班/批量转班」跨学段转班、「毕业学生 / 离校学生 → 还原」选跨学段年级）时，统一按「当前/目标学年起始年份 - (新学段内年级序号 - 1)」自动重算新入学级并实时联动更新「班级管理」人数与「学籍变动记录」。\n【新增学生与家长添加防重校验】支持同生家长手机号防重、同名同班同学年重复确认弹窗、家长管理添加手机号防重。\n【批量导入学生信息】模板与错误数据均已拆分为独立的「年级」（B 列）与「班级」（C 列）两列。',
        acts: '<button type="button" onclick="window.__zxhDownloadDemoImportXlsx()">下载含异常演示表.xlsx</button>'
      };
    }
    return {
      key: 'route:' + h,
      t: '智小徽 · 学校端演示说明',
      d: '【当前环境】本页面为本地可交互演示环境，所有增删改与配置保存均保存在本地浏览器存储中，刷新不丢失，并实时写入「操作日志」。\n【快捷入口】左下角小黄点可随时打开「原型页面目录」快速跳转学校后台全部功能页面。',
      acts: tenantActs
    };
  }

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
      st.textContent = '#demo-pop.web{z-index:4600!important}#demo-pop.web .dp-detach{display:none!important}.table-card .search-bar .fixed-search .t-form__item{margin-bottom:0!important}.table-card .search-bar .t-space-item .t-form__item{margin-bottom:0!important}';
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
    if (id !== 'dismissal-settings' && /(^|\/)transportSettings$/.test((location.hash || '').replace(/^#/, '').split('?')[0]) && typeof window.__zxhTransportUnsavedGuard === 'function') {
      if (window.__zxhTransportUnsavedGuard(function () { navigateByMenuId(id); })) return;
    }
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
    setTimeout(syncRouteOverlay, 25);
    setTimeout(syncRouteOverlay, 100);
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
      var leafs = g.c && g.c.length ? flattenLeafs(g.c, []) : [{ id: g.id, t: n => n.t }];
      if (!g.c || !g.c.length) leafs = [{ id: g.id, t: g.t }];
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
  }, 300);
  window.addEventListener('beforeunload', function () { clearInterval(_watch); });
})();
