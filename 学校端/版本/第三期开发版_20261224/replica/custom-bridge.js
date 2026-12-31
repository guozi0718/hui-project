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
    'class-exit-settings': '/classExitSettings',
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
    'moral-card-type': '/moralCardManage',
    'moral-card-detail': '/moralCardDetail',
    'moral-card-stats': '/moralCardDetail',
    'moral-card-usage': '/moralCardUsage',
    'moral-card-records': '/moralCardUsage',
    'moral-card-generate': '/moralCardManage?tab=orders',
    'moral-card-reset': '/moralCardUsage?tab=reset',
    'moral-card-void': '/moralCardUsage?tab=toggle',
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
    { match: '/operationLog', kind: 'op-log', src: 'op-log-content.html?page=op-log&content=1&v=p2-20261226-v05', expectedPage: '' },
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
            try { history.replaceState(history.state || {}, '', '#' + (to.fullPath || to.path)); } catch (e) {}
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
    var _curH = (location.hash || '').replace(/^#/, '').split('?')[0];
    if (!activeKind && /(^|\/)transportSettings$/.test(_curH) && typeof window.__zxhTransportUnsavedGuard === 'function') {
      if (window.__zxhTransportUnsavedGuard(function () { showOverlay(kind, src, forceReload); })) return;
    }
    if (!activeKind && /(^|\/)classExitSettings$/.test(_curH) && typeof window.__zxhClassExitUnsavedGuard === 'function') {
      if (window.__zxhClassExitUnsavedGuard(function () { showOverlay(kind, src, forceReload); })) return;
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
    var _curH = (location.hash || '').replace(/^#/, '').split('?')[0];
    if (!activeKind && /(^|\/)transportSettings$/.test(_curH) && typeof window.__zxhTransportUnsavedGuard === 'function') {
      if (window.__zxhTransportUnsavedGuard(function () { showOverlay(key, src, false); markCustomMenu(key); })) return;
    }
    if (!activeKind && /(^|\/)classExitSettings$/.test(_curH) && typeof window.__zxhClassExitUnsavedGuard === 'function') {
      if (window.__zxhClassExitUnsavedGuard(function () { showOverlay(key, src, false); markCustomMenu(key); })) return;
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
        t: '操作日志（OL-01 / OL-02 标准审计版）',
        d: '【本校三端留痕与多校硬隔离】实时汇聚当前学校在学校端、教师端、家长端的全部生效写操作与导出日志，严格按 schoolId 隔离外校记录。\n【OL-01 标准 7 列与 5 项筛选】支持关键词、分组可搜索操作类型、按「学校账号 / 教师账号 / 家长账号」分组的操作人、默认近 30 天时间筛选及右对齐导出 UTF-8 BOM CSV；操作人列采用主行姓名 + 副行「学校端/教师端/家长端 {学校名}」展示。\n【OL-02 右侧 640px 详情抽屉】点击任意行或「详情」滑出 640px 抽屉（仅右上角 × 关闭），支持 DP/DK 业务单号一键复制与浅灰圆角框完整流水/变更对比。',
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
        t: '学校档案 · 收货信息',
        d: '【主体信息只读】当前学校名称、所在区域、运营模式（代理 / 直营）只读展示。\n【默认地址保护规则】\n1. 默认收货地址固定置顶首行；默认地址不可直接删除（「删除」按钮置灰），需先将其他地址设为默认后方可删除。\n2. 严格校验：收货人去首尾空格 1～20 字、手机号 11 位 1[3-9]\\d{9}、详细地址去首尾空格 1～50 字。\n3. 学校端发起生成点评卡时不校验收货地址；提交瞬间若失去维护权留在当前弹窗并提示「权限已变更，请重新查看」。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'perm_revoked_once\')">模拟：提交瞬间权限被收回</button>'
      };
    }
    if (/(^|\/)commentManagement$/.test(h)) {
      return {
        key: 'commentManagement',
        t: '评价项管理',
        d: '【不可变唯一 ID 精确核验】\n1. 删除一/二级指标维度时，弹窗提示关联该维度的点评卡将无法正常使用（如登记积分、兑换商品）；扫码登记时拦截提示「关联的指标维度已删除」。\n2. 删除单个指定点评项后，关联点评卡仍可正常登记积分（点评项目展示为 --），历史评价与学生已得积分永久保留不变。\n【删除三级前置复核】\n1. 存在待确认/待生产未取消制卡订单（DK）：弹出纯阻断框并支持一键「前往制卡订单」。\n2. 存在生产中/已发货未取消制卡订单（DK）：弹出纯阻断框拦截。\n3. 无在途阻断订单（无关联或仅存量实卡）：弹出删除确认弹窗确认。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'perm_revoked_once\')">模拟：提交瞬间权限被收回</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
      };
    }
    if (/(^|\/)commentRecord$/.test(h)) {
      return {
        key: 'commentRecord',
        t: '评价记录（三类评价来源统一承载）',
        d: '【三类标准评价来源】筛选与列表统一为「教师点评」「点评卡手机充值」「点评卡积分柜充值」三类（全部为本校在读学生，未选具体点评项固定显示 --，点评老师均回显真实老师姓名）。\n【统一原生详情弹窗】点击「查看图文点评」采用学校端原生右对齐标题表单弹窗，点评卡充值记录展示 18 位 DP 卡号（支持复制，全站 100% 禁显任何二维码图片与地址）、登记人/身份，并实时同步回显教师小程序补充/编辑的「老师评语」与「点评图片」。\n【删除撤销联动】删除点评卡评价记录后仅扣回本次分值，实体卡保持已使用，对应使用记录自动标为「点评已撤销」。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'miniapp_phone_recharge\')">模拟：家长手机扫码充值（点评卡手机充值）</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'miniapp_teacher_edit_comment\')">模拟：教师小程序补充/编辑评语与照片同步</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'miniapp_teacher_revoke\')">模拟：教师小程序撤销一条点评卡评价</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
      };
    }
    if (/(^|\/)(moralCardManage|moralCardType|moralCardGenerate)$/.test(h)) {
      return {
        key: 'moralCardManage',
        t: '德育点评卡 › 卡片类型（卡片类型 + 制卡订单）',
        d: '【页签① 卡片类型】\n1. 二维码点评卡全站固定排首位（新建默认选中）；指定点评项选填，不选不告警且固定显示 --；面值 1～999 正整数原值保留校验。\n2. 全部关联制卡订单均已取消且有效张数为 0 时，模板自动解锁恢复可编辑/删除；点击张数或「查看卡片」直达「卡片统计」。\n3. 点击「生成点评卡」前必须先在列表中勾选至少一种点评卡类型（未勾选拦截提示「请先勾选需要生成的点评卡类型」），弹窗按二维码点评卡在前、RFID点评卡在后分组统计，全局默认付费无赠送。\n【页签② 制卡订单】\n10 列扁平订单表（订单状态 6 态：待确认 / 待生产 / 生产中 / 已发货 / 已收货 / 已取消）；仅待确认、待生产可点「取消」；物流签收后自动流转为「已收货」。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'toggle_out_of_window\')">模拟：切换不在每月允许办理日期窗口内</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'colleague_modified_tpl\')">模拟：同事提报锁定模板（取消订单后自动解锁）</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'ops_lower_min_qty\')">模拟：运营调低单款起订张数至100张</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'toggle_mca_block\')">模拟：待生产订单存在待审核售后拦截取消</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'logistics_signed_auto_received\')">模拟：已发货订单物流签收自动转已收货</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'perm_revoked_once\')">模拟：提交瞬间权限被收回</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
      };
    }
    if (/(^|\/)(moralCardDetail|moralCardStats)$/.test(h)) {
      return {
        key: 'moralCardDetail',
        t: '德育点评卡 › 卡片统计（全校单卡资产台账）',
        d: '【1 卡 1 行单卡台账 & 100% 禁显二维码】顶部 4 张汇总筛选卡（副标题固定按二维码点评卡在前、RFID点评卡在后分布展示），点击快捷筛选状态；实物收发纯线下管理，线上无任何回收/清点流程。\n【三态与停用/启用/重置硬规则】\n1. 卡片仅「待使用 / 已使用 / 已停用」三态；停用必填 1～100 字停用原因并保存停用前原状态；启用严格恢复停用前状态且轮次不变。\n2. 「已使用」与「已停用」状态均支持重置（仅「待使用」状态的重置按钮置灰，批量混选待使用卡拦截提示「仅已使用或已停用状态的点评卡支持重置」）；确认重置后轮次 +1、恢复待使用并清空使用学生与班级，并与教师端小程序「点评卡重置」实时互通。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_non_used_intercept\')">模拟：对待使用卡执行重置拦截</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'batch_concurrent_diff\')">模拟：批量提交瞬间卡片状态并发变化（乐观锁整批拦截）</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'miniapp_phone_recharge\')">模拟：家长手机扫码充值一张待使用卡</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'perm_revoked_once\')">模拟：提交瞬间权限被收回</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
      };
    }
    if (/(^|\/)(moralCardUsage|moralCardRecords|moralCardReset|moralCardVoid)$/.test(h)) {
      return {
        key: 'moralCardUsage',
        t: '德育点评卡 › 卡片记录（使用 / 停用启用 / 重置）',
        d: '【三页签只读审计流水 & 多校硬隔离】\n1. 使用记录：按轮次完整追溯每次充值流水（点评老师均为真实姓名，未选具体点评项显示 --），工具栏右侧支持导出带斑马纹、防科学计数法且列宽自适应的 .xls。\n2. 停用/启用记录：逐卡记录停用与启用的变更前后状态、停用原因（启用显示 --）、操作人与操作时间。\n3. 重置记录：精简 3 项筛选 + 5 列全居中扁平表（序号、点评卡号、点评卡名称、重置时间、操作人员）。',
        acts: tenantActs + '<button type="button" onclick="window.__zxhSimMoralCardScenario(\'miniapp_phone_recharge\')">模拟：家长手机扫码充值生成使用记录</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'miniapp_teacher_revoke\')">模拟：教师小程序撤销评价（标记点评已撤销）</button><button type="button" onclick="window.__zxhSimMoralCardScenario(\'reset_demo\')">恢复默认演示数据</button>'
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
        d: '【放学触发与播报显示设置】\n• 配置打卡触发放学人数阈值、播报时间段、音响播报内容、LED 显示内容及循环次数。\n• 「班级放学出口设置」已独立拆分为左侧菜单「放学管理 → 班级放学出口设置」（位于放学记录之前），可按校门维度渐进配置负责放学的年级与班级。\n• 未保存离开强拦截：当前页面内容有更改未保存时切换菜单/标签离开页面，弹出「内容未保存确认」强拦截弹窗。',
        acts: ''
      };
    }
    if (/(^|\/)classExitSettings$/.test(h)) {
      return {
        key: 'classExitSettings',
        t: '班级放学出口设置（独立菜单 · 按校门渐进配置）',
        d: '【按校门 / 放学出口核心维度 & 渐进披露】\n• 默认仅展示各校门概览（校门显示名称、设备助手联动分组、默认安装位置及在线状态、已配置班级数），不再一次性平铺全校班级。\n• 点击任意校门卡片或「配置班级」，右侧渐进展开配置区：按「年级 → 班级」树/折叠分组跨年级勾选该校门负责放学的班级，清晰标注已被其他校门绑定的班级，默认启用单出口归属模式（自动切换归属避免冲突），也可取消勾选兼容同班多出口播报。\n【设备助手联动分组下拉 + 仅本页展示的可编辑名称】\n• 「设备助手联动分组」支持下拉切换，「安装位置」保持默认回显；为每个联动分组/出口提供可编辑的显示名称（别称），该名称仅在本页面展示，不同步修改设备助手原分组名。\n【异常场景模拟】支持模拟班级被删除、新增未配置班级、出口变更致配置失效、出口设备离线、全校无可用出口及恢复默认数据。',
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
    var _curH = (location.hash || '').replace(/^#/, '').split('?')[0];
    if (id !== 'dismissal-settings' && id !== 'pickup' && /(^|\/)transportSettings$/.test(_curH) && typeof window.__zxhTransportUnsavedGuard === 'function') {
      if (window.__zxhTransportUnsavedGuard(function () { navigateByMenuId(id); })) return;
    }
    if (id !== 'class-exit-settings' && /(^|\/)classExitSettings$/.test(_curH) && typeof window.__zxhClassExitUnsavedGuard === 'function') {
      if (window.__zxhClassExitUnsavedGuard(function () { navigateByMenuId(id); })) return;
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
