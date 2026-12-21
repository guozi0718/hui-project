/* 智小徽-学校端 1:1 离线底座 · 全量有状态 CRUD Mock 引擎（含筛选/分页/业务校验/跨模块联动/localStorage 持久化） */
(function () {
  'use strict';

  var STORE_KEY = 'zxh-school-replica-db-v1';
  var D = window.__OFFLINE_DATA__ || {};
  var IMGS = D.imgs || {}, OBS = D.obs || {}, RAW_SNAPS = D.snaps || {};

  // 防止离线版本比对触发死循环 reload
  try {
    window.__offlineReload = window.location.reload.bind(window.location);
    Object.defineProperty(window.location, 'reload', { value: function () {}, configurable: true, writable: true });
  } catch (e) {}

  // 图片与媒体资源离线化
  var PLACEHOLDER = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="100%" height="100%" fill="#eef1f5"/></svg>')));
  function localImg(u) {
    if (typeof u !== 'string') return u;
    if (u.indexOf('data:') === 0 || u.indexOf('blob:') === 0) return u;
    if (IMGS[u]) return IMGS[u];
    var clean = u.split('?')[0];
    if (IMGS[clean]) return IMGS[clean];
    if (OBS[u]) return IMGS[OBS[u]] || PLACEHOLDER;
    if (/^https?:\/\//i.test(u)) return PLACEHOLDER;
    return u;
  }
  ['HTMLImageElement', 'HTMLVideoElement', 'HTMLSourceElement'].forEach(function (k) {
    var C = window[k]; if (!C) return;
    var d = Object.getOwnPropertyDescriptor(C.prototype, 'src');
    if (!d || !d.set) return;
    try {
      Object.defineProperty(C.prototype, 'src', {
        get: d.get, set: function (v) { return d.set.call(this, localImg(v)); },
        configurable: true, enumerable: d.enumerable
      });
    } catch (e) {}
  });

  // 阻止 Vue 动态追加外部 CSS <link> 或根路径 /tdesign-icon.js 造成 404
  var origCreate = document.createElement.bind(document);
  document.createElement = function (tag, opt) {
    var el = origCreate(tag, opt);
    var tLow = String(tag).toLowerCase();
    if (tLow === 'script') {
      var realSrcDesc = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src');
      var origSetAttr = el.setAttribute.bind(el);
      var rewriteScriptSrc = function (v) {
        var s = String(v || '');
        if (s === '/tdesign-icon.js' || (/\/tdesign-icon\.js(?:\?|$)/.test(s) && s.indexOf('replica/') < 0)) {
          return 'replica/tdesign-icon.js';
        }
        return s;
      };
      el.setAttribute = function (k, v) {
        if (String(k || '').toLowerCase() === 'src') v = rewriteScriptSrc(v);
        return origSetAttr(k, v);
      };
      try {
        Object.defineProperty(el, 'src', {
          set: function (v) {
            if (realSrcDesc && realSrcDesc.set) realSrcDesc.set.call(el, rewriteScriptSrc(v));
          },
          get: function () { return realSrcDesc && realSrcDesc.get ? realSrcDesc.get.call(el) : ''; },
          configurable: true
        });
      } catch (e) {}
    } else if (tLow === 'link') {
      var realHrefDesc = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, 'href');
      var realRelDesc = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, 'rel');
      var _href = '', _rel = '';
      try {
        Object.defineProperty(el, 'href', {
          set: function (v) {
            _href = String(v || '');
            if (_href.indexOf('assets/') >= 0 || _href.indexOf('replica/') >= 0 || _href.indexOf('students/') >= 0) {
              if (realHrefDesc && realHrefDesc.set) realHrefDesc.set.call(el, _href);
            }
          },
          get: function () { return _href; },
          configurable: true
        });
        Object.defineProperty(el, 'rel', {
          set: function (v) {
            _rel = String(v || '');
            if (realRelDesc && realRelDesc.set) realRelDesc.set.call(el, _rel);
          },
          get: function () { return _rel; },
          configurable: true
        });
      } catch (e) {}
    }
    return el;
  };

  // ---------- 辅助工具 ----------
  function deepClone(v) { return JSON.parse(JSON.stringify(v)); }
  function nowStr() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function todayStr() {
    var realD = nowStr().slice(0, 10);
    try {
      var curStart = DB && DB.schoolYearAdjust && DB.schoolYearAdjust.currentYear && DB.schoolYearAdjust.currentYear.startDate;
      if (curStart && /^\d{4}-\d{2}-\d{2}$/.test(String(curStart)) && String(curStart) > realD) {
        return String(curStart);
      }
    } catch (e) {}
    return realD;
  }
  function nextId() { return String(Date.now()) + String(Math.floor(Math.random() * 9000 + 1000)); }
  function ok(data, code, msg) { return { status: 200, body: JSON.stringify({ code: code || '00000', message: msg || '操作成功', data: data === undefined ? null : data }) }; }
  function fail(msg, code) { return { status: 200, body: JSON.stringify({ code: code || 'A0400', message: msg || '参数校验失败', data: null }) }; }

  function parseQuery(url) {
    var out = {};
    var idx = String(url || '').indexOf('?');
    if (idx < 0) return out;
    String(url).slice(idx + 1).split('#')[0].split('&').forEach(function (kv) {
      if (!kv) return;
      var eq = kv.indexOf('=');
      var k = decodeURIComponent(eq >= 0 ? kv.slice(0, eq) : kv);
      var v = decodeURIComponent(eq >= 0 ? kv.slice(eq + 1) : '');
      out[k] = v;
    });
    return out;
  }

  function parseBody(raw) {
    if (!raw) return {};
    if (typeof raw === 'object' && !(raw instanceof FormData)) return raw;
    if (typeof raw === 'string') {
      try { return JSON.parse(raw); } catch (e) { return {}; }
    }
    return {};
  }

  function normPath(p) {
    p = String(p || '').split('?')[0].split('#')[0];
    var i = p.indexOf('/api/');
    if (i > 0) p = p.slice(i);
    if (p.indexOf('/api/') !== 0) p = '/api' + (p.charAt(0) === '/' ? p : '/' + p);
    return p;
  }

  function extractTailId(p) {
    var segs = p.replace(/\/+$/, '').split('/');
    var last = segs[segs.length - 1] || '';
    if (/^\d{4,}$/.test(last) || /^[A-Za-z]+-\d+/.test(last)) return last;
    return null;
  }

  function snapData(key, fallback) {
    try {
      if (RAW_SNAPS[key]) {
        var parsed = JSON.parse(RAW_SNAPS[key]);
        if (parsed && parsed.data !== undefined) return deepClone(parsed.data);
      }
    } catch (e) {}
    return deepClone(fallback);
  }

  function snapRecords(key) {
    var d = snapData(key, null);
    if (!d) return [];
    if (Array.isArray(d)) return d;
    if (Array.isArray(d.records)) return d.records;
    if (Array.isArray(d.list)) return d.list;
    return [];
  }

  // ---------- 持久化状态库（首次从真实快照初始化，后续所有增删改查实时持久化到 localStorage） ----------
  function buildInitialDB() {
    var grades = snapRecords('GET|/api/scGrade/list');
    if (!grades.length) grades = snapRecords('POST|/api/scGrade/page');
    var classesFlat = snapRecords('POST|/api/scClass/list');
    if (!classesFlat.length) classesFlat = snapRecords('POST|/api/scClass/currentClassPage');
    var students = snapRecords('POST|/api/scStudent/page');
    var parents = snapRecords('POST|/api/scParent/page');
    var studentApproves = snapRecords('POST|/api/scStudent/approvePage');
    var graduates = snapRecords('POST|/api/scStudent/graduateStudentPage');
    var leaves = snapRecords('POST|/api/scStudent/leaveStudentPage');
    var teachers = snapRecords('POST|/api/scTeacher/page');
    var positions = snapRecords('POST|/api/scPosition/page');
    var addresses = snapRecords('POST|/api/scReceiverAddress/page');
    var schoolDetail = snapData('GET|/api/scReceiverAddress/schoolDetailById', { schoolName: '曲水一中' });
    var leaveOffs = snapRecords('POST|/api/leaveOff/page');
    var shifts = snapRecords('GET|/api/attendanceSchedule/shiftOptions');
    var schedules = snapRecords('POST|/api/attendanceSchedule/page');
    var specialDays = snapRecords('POST|/api/attendanceSpecialDay/page');
    var pickupSetting = snapData('GET|/api/pickupSetting/detail', {});
    var qrCodes = snapRecords('POST|/api/scFinishSchoolQrCode/getQrCodeList');
    var finishRecords = snapRecords('POST|/api/scFinishSchoolRecord/page');
    var warns = snapRecords('POST|/api/scStudentAbsentWarn/page');
    var persuades = snapRecords('POST|/api/scStudentPersuadeRecord/page');
    var warnConfig = snapData('POST|/api/scAttendanceWarnConfig/detailBySchoolId', {});
    var careList = snapRecords('POST|/api/scCareStat/page');
    var commentRecords = snapRecords('POST|/api/comment/record/page');
    var moralItems = snapRecords('POST|/api/scMoralEvalDimension/commentItem/page');
    var moralReports = snapRecords('POST|/api/scMoralEvalReport/page');
    var classEvalRecords = snapRecords('POST|/api/scClassEvalRecord/page');
    var inspectionItems = snapRecords('POST|/api/scInspectionConfig/item/list');
    if (!inspectionItems.length) inspectionItems = snapRecords('POST|/api/scInspectionConfig/item/page');
    var classEvalSetting = snapData('GET|/api/scClassEvalSetting/detail', { displayType: 'REALNAME', roles: [] });
    var dutyGroups = snapRecords('POST|/api/scDutyGroup/page');
    var roles = snapRecords('POST|/api/sys/role/rolePage');
    if (!roles.length) {
      roles = [
        { id: '900001', roleName: '超级管理员', roleDesc: '拥有学校后台全部管理权限', createTime: '2026-08-31 17:00:00', builtin: true, perms: [] },
        { id: '900002', roleName: '教务管理员', roleDesc: '负责学生、班级与考勤管理', createTime: '2026-09-01 09:00:00', builtin: false, perms: [] }
      ];
    }
    var users = snapRecords('POST|/api/client/sys/user/info/selectUserInfoPage');
    if (!users.length) {
      users = [
        { id: '2094347208544206849', username: '曲水一中', realName: '王校长', phone: '17344564564', roleId: '900001', roleName: '超级管理员', status: 'ENABLE', disabled: false, createTime: '2026-08-31 17:00:00' },
        { id: '2094349882232541185', username: 'zhao_teacher', realName: '赵老师', phone: '16734645756', roleId: '900002', roleName: '教务管理员', status: 'ENABLE', disabled: false, createTime: '2026-09-01 10:12:00' }
      ];
    }
    var userInfo = snapData('GET|/api/sc/user/userInfo', { realName: '王校长', orgName: '曲水一中', phone: '17344564564', username: '曲水一中' });
    var wxPush = snapData('GET|/api/scWxMpPushSetting/detail', { enabled: true, periods: [{ startTime: '08:00', endTime: '12:00' }, { startTime: '14:00', endTime: '23:00' }] });
    var schoolYear = snapData('GET|/api/sdSchoolYear/list', {});
    var schoolYearAdjust = snapData('GET|/api/sdSchoolYear/adjustDetail', {});
    var changeLogs = snapRecords('POST|/api/scStudentChangeLog/page');

    return {
      grades: grades,
      classes: classesFlat,
      students: students,
      parents: parents,
      studentApproves: studentApproves,
      graduates: graduates,
      leaves: leaves,
      teachers: teachers,
      positions: positions,
      addresses: addresses,
      schoolDetail: schoolDetail,
      leaveOffs: leaveOffs,
      shifts: shifts,
      schedules: schedules,
      specialDays: specialDays,
      pickupSetting: pickupSetting,
      qrCodes: qrCodes,
      finishRecords: finishRecords,
      warns: warns,
      persuades: persuades,
      warnConfig: warnConfig,
      careList: careList,
      commentRecords: commentRecords,
      moralItems: moralItems,
      moralReports: moralReports,
      classEvalRecords: classEvalRecords,
      inspectionItems: inspectionItems,
      classEvalSetting: classEvalSetting,
      dutyGroups: dutyGroups,
      roles: roles,
      users: users,
      userInfo: userInfo,
      wxPush: wxPush,
      schoolYear: schoolYear,
      schoolYearAdjust: schoolYearAdjust,
      changeLogs: changeLogs
    };
  }

  var DB;
  try {
    var saved = localStorage.getItem(STORE_KEY);
    DB = saved ? JSON.parse(saved) : buildInitialDB();
  } catch (e) {
    DB = buildInitialDB();
  }
  var _suppressOrgPush = false;
  var STAGE_STD_MAP = {
    PRIMARY: ['', '一年级', '二年级', '三年级', '四年级', '五年级', '六年级'],
    JUNIOR_HIGH: ['', '初一', '初二', '初三', '初四'],
    HIGH: ['', '高一', '高二', '高三'],
    KINDERGARTEN: ['', '小班', '中班', '大班']
  };
  function detectSchoolSystemFromGrades(grades) {
    var pri = (grades || []).filter(function (g) { return g.educationSection === 'PRIMARY'; });
    var jnr = (grades || []).filter(function (g) { return g.educationSection === 'JUNIOR_HIGH'; });
    if (pri.length === 5 && jnr.length >= 4) return '五四制';
    return '六三制';
  }
  function mapDbGradeToOrgType(g, schoolSys) {
    var sec = String(g.educationSection || '').trim();
    var no = Math.max(1, Number(g.standardNo || 1) || 1);
    if (!sec) {
      var nm = String(g.gradeName || g.name || g.gradeTypeName || '');
      if (/高[一二三]|十[一二]?年级/.test(nm)) sec = 'HIGH';
      else if (/初[一二三四]|[七八九]年级/.test(nm)) sec = 'JUNIOR_HIGH';
      else sec = 'PRIMARY';
    }
    if (schoolSys === '五四制' && sec === 'JUNIOR_HIGH') {
      if (no === 1) return { gradeTypeId: 'primary-6', stdName: '六年级', stage: '初中', order: 1, section: 'JUNIOR_HIGH' };
      return { gradeTypeId: 'junior-' + Math.min(3, no - 1), stdName: ['', '初一', '初二', '初三'][Math.min(3, no - 1)] || '初三', stage: '初中', order: no, section: 'JUNIOR_HIGH' };
    }
    if (sec === 'PRIMARY') {
      var pNo = Math.min(6, no);
      return { gradeTypeId: 'primary-' + pNo, stdName: STAGE_STD_MAP.PRIMARY[pNo] || '一年级', stage: '小学', order: pNo, section: 'PRIMARY' };
    }
    if (sec === 'JUNIOR_HIGH') {
      var jNo = Math.min(3, no);
      return { gradeTypeId: 'junior-' + jNo, stdName: STAGE_STD_MAP.JUNIOR_HIGH[jNo] || '初一', stage: '初中', order: jNo, section: 'JUNIOR_HIGH' };
    }
    var hNo = Math.min(3, no);
    return { gradeTypeId: 'senior-' + hNo, stdName: STAGE_STD_MAP.HIGH[hNo] || '高一', stage: '高中', order: hNo, section: 'HIGH' };
  }
  function detectOrgNameStyle(clsName) {
    var s = String(clsName || '').trim();
    if (/^[（(]\s*\d{1,2}\s*[）)]班$/.test(s)) return 'parentheses';
    if (/^0\d班$/.test(s)) return 'padded';
    if (/^\d{1,2}班$/.test(s)) return 'number';
    if (/^[一二三四五六七八九十]+班$/.test(s)) return 'chinese';
    return 'custom';
  }
  function parseOrgClassNumber(c, idxFallback) {
    var n1 = Number(String(c.classNo || '').replace(/\D/g, ''));
    if (Number.isInteger(n1) && n1 >= 1 && n1 <= 99) return n1;
    var m = String(c.className || c.name || '').match(/(\d{1,2})/);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 99) return Number(m[1]);
    var cnMap = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
    var cm = String(c.className || c.name || '').match(/([一二三四五六七八九十])班/);
    if (cm && cnMap[cm[1]]) return cnMap[cm[1]];
    return Math.min(99, Math.max(1, idxFallback || 1));
  }
  function normalizeOrgMasterData() {
    if (!DB) return;
    if (!Array.isArray(DB.grades)) DB.grades = [];
    if (!Array.isArray(DB.classes)) DB.classes = [];
    if (!Array.isArray(DB.students)) DB.students = [];
    if (!Array.isArray(DB.graduates)) DB.graduates = [];
    if (!Array.isArray(DB.leaves)) DB.leaves = [];
    if (!Array.isArray(DB.changeLogs)) DB.changeLogs = [];
    if (!DB.appliedPromoBatchIds || typeof DB.appliedPromoBatchIds !== 'object') DB.appliedPromoBatchIds = {};

    var gradeById = {};
    DB.grades.forEach(function (g) {
      var rawNm = String(g.gradeName || g.name || '').trim();
      if (/^\d+$/.test(rawNm) && g.gradeTypeName) {
        g.gradeName = String(g.gradeTypeName).trim();
        g.name = g.gradeName;
      } else if (!rawNm && g.gradeTypeName) {
        g.gradeName = String(g.gradeTypeName).trim();
        g.name = g.gradeName;
      } else {
        g.gradeName = rawNm;
        g.name = rawNm;
      }
      var isDis = (g.status === 'DISABLED' || g.disabled === true || g.status === 0 || g.status === '0');
      g.disabled = Boolean(isDis);
      g.status = isDis ? 'DISABLED' : 'ENABLED';
      gradeById[String(g.id)] = g;
    });

    var classById = {};
    var clsCountByGrade = {};
    DB.classes.forEach(function (c, idx) {
      var g = gradeById[String(c.gradeId)];
      if (g) c.gradeName = g.gradeName;
      var rawC = String(c.className || c.name || '').trim();
      if (/^\d+$/.test(rawC)) rawC = rawC + '班';
      c.className = rawC || ((idx + 1) + '班');
      c.name = c.className;
      if (!c.classNo) c.classNo = String(parseOrgClassNumber(c, idx + 1)).padStart(2, '0');
      var cDis = (c.status === 'DISABLED' || c.disabled === true || c.status === 0 || c.status === '0');
      c.disabled = Boolean(cDis);
      c.status = cDis ? 'DISABLED' : 'ENABLED';
      classById[String(c.id)] = c;
      clsCountByGrade[String(c.gradeId)] = (clsCountByGrade[String(c.gradeId)] || 0) + 1;
    });

    var stuCountByClass = {};
    var stuCountByGrade = {};
    DB.students.forEach(function (s) {
      var g = gradeById[String(s.gradeId)];
      var c = classById[String(s.classId)];
      if (g) {
        s.gradeName = g.gradeName;
        if (!s.educationSection && g.educationSection) s.educationSection = g.educationSection;
      }
      if (c) s.className = c.className;
      if (s.entranceYear !== undefined && s.entranceYear !== null) s.entranceYear = String(s.entranceYear).replace(/级$/, '').trim();
      stuCountByClass[String(s.classId)] = (stuCountByClass[String(s.classId)] || 0) + 1;
      stuCountByGrade[String(s.gradeId)] = (stuCountByGrade[String(s.gradeId)] || 0) + 1;
    });

    DB.classes.forEach(function (c) {
      c.studentNumber = String(stuCountByClass[String(c.id)] || 0);
    });
    DB.grades.forEach(function (g) {
      g.classNumber = String(clsCountByGrade[String(g.id)] || 0);
      g.studentNumber = String(stuCountByGrade[String(g.id)] || 0);
    });

    DB.graduates.forEach(function (gr) {
      if (!gr.studentId) gr.studentId = gr.id;
      if (gr.entranceYear) gr.entranceYear = String(gr.entranceYear).replace(/级$/, '').trim();
      var g = gradeById[String(gr.oldGradeId)];
      if (g && !gr.oldEducationSection) gr.oldEducationSection = g.educationSection || '';
    });
    DB.leaves.forEach(function (lv) {
      if (!lv.studentId) lv.studentId = lv.id;
      if (lv.entranceYear) lv.entranceYear = String(lv.entranceYear).replace(/级$/, '').trim();
      var g = gradeById[String(lv.oldGradeId)];
      if (g && !lv.oldEducationSection) lv.oldEducationSection = g.educationSection || '';
    });
  }

  function encodeOrgChunkedBase64(val) {
    var bytes = new TextEncoder().encode(JSON.stringify(val));
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return window.btoa(bin);
  }
  function writeOrgVirtualJarEntry(jar, key, val) {
    var prefix = 'yg_school_flow_v2_' + key;
    var oldCnt = Number(jar[prefix + '_count'] || 0) || 0;
    if (val === null || val === undefined) {
      for (var r = 0; r < oldCnt; r++) delete jar[prefix + '_' + r];
      delete jar[prefix + '_count'];
      return;
    }
    var b64 = encodeOrgChunkedBase64(val);
    var chunks = b64.match(/.{1,2600}/g) || [''];
    for (var i = 0; i < chunks.length; i++) jar[prefix + '_' + i] = chunks[i];
    for (var j = chunks.length; j < oldCnt; j++) delete jar[prefix + '_' + j];
    jar[prefix + '_count'] = String(chunks.length);
  }

  function syncToOrgPages(silent) {
    try {
      normalizeOrgMasterData();
      var VJAR_KEY = '__zxh_org_virtual_cookie_jar_v1__';
      var jar = {};
      try {
        var rawJar = localStorage.getItem(VJAR_KEY);
        if (rawJar) jar = JSON.parse(rawJar) || {};
      } catch (e) { jar = {}; }

      var schoolSys = detectSchoolSystemFromGrades(DB.grades);
      var schoolName = (DB.schoolDetail && DB.schoolDetail.schoolName) || (DB.userInfo && DB.userInfo.orgName) || '曲水一中';
      var curYearObj = (DB.schoolYearAdjust && DB.schoolYearAdjust.currentYear) || {};
      var activeSy = String(curYearObj.startYear || '2026').slice(0, 4) || '2026';
      var startDate = String(curYearObj.startDate || (activeSy + '-08-01'));
      var endDate = String(curYearObj.endDate || ((Number(activeSy) + 1) + '-07-31'));
      var startMD = /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate.slice(5) : '08-01';
      var isoNow = new Date().toISOString();

      var gradeTypeMapById = {};
      var enabledTypeIds = [];
      var enabledStagesSet = {};
      var orgGradesTuple = DB.grades.map(function (g) {
        var gt = mapDbGradeToOrgType(g, schoolSys);
        gradeTypeMapById[String(g.id)] = gt;
        if (enabledTypeIds.indexOf(gt.gradeTypeId) < 0) enabledTypeIds.push(gt.gradeTypeId);
        enabledStagesSet[gt.stage] = true;
        var capMax = gt.stage === '小学' ? 12 : 10;
        var clsCnt = Number(g.classNumber || 0) || 0;
        var stuCnt = Number(g.studentNumber || 0) || 0;
        return [
          String(g.id),
          gt.stdName,
          gt.gradeTypeId,
          g.leadName || '',
          clsCnt,
          stuCnt,
          clsCnt + ' / ' + capMax,
          g.disabled ? '已停用' : '已启用',
          g.remark || '',
          g.gradeName || gt.stdName
        ];
      });

      var enabledStages = ['小学', '初中', '高中'].filter(function (st) { return enabledStagesSet[st]; });
      if (!enabledStages.length) enabledStages = ['小学', '初中', '高中'];

      var schoolProfileObj = {
        id: 'school-yangguang',
        name: schoolName,
        shortName: schoolName,
        code: 'SCH-2026-001',
        status: '启用',
        enabledStages: enabledStages,
        enabledGradeTypeIds: enabledTypeIds,
        schoolSystem: schoolSys,
        stageDurations: schoolSys === '五四制' ? { '小学': 5, '初中': 4, '高中': 3 } : { '小学': 6, '初中': 3, '高中': 3 },
        updatedAt: isoNow
      };
      writeOrgVirtualJarEntry(jar, 'school_profile', schoolProfileObj);

      var yearSettingsPayload = {
        v: 1,
        u: isoNow,
        d: {
          'school-yangguang': {
            schoolId: 'school-yangguang',
            startMonthDay: startMD,
            updatedAt: isoNow,
            rules: [{ effectiveAcademicYear: '0000', startMonthDay: startMD, updatedAt: isoNow }],
            yearDateSnapshots: (function () {
              var snap = {};
              snap[activeSy] = { startDate: startDate, endDate: endDate, ruleUpdatedAt: isoNow };
              return snap;
            })()
          }
        }
      };
      writeOrgVirtualJarEntry(jar, 'school_academic_year_settings', yearSettingsPayload);

      var usedNumsByGrade = {};
      var orgClassesTuple = DB.classes.map(function (c, idx) {
        var gt = gradeTypeMapById[String(c.gradeId)] || mapDbGradeToOrgType({ gradeName: c.gradeName }, schoolSys);
        var stdGName = gt.stdName;
        if (!usedNumsByGrade[stdGName]) usedNumsByGrade[stdGName] = {};
        var cNum = parseOrgClassNumber(c, idx + 1);
        while (usedNumsByGrade[stdGName][cNum] && cNum < 99) cNum++;
        usedNumsByGrade[stdGName][cNum] = true;
        var cName = String(c.className || c.name || (cNum + '班')).trim();
        return [
          String(c.id),
          cName,
          stdGName,
          String(c.gradeId || ''),
          c.headTeacherName || c.teacherName || '',
          Number(c.capacity || 55) || 55,
          c.disabled ? '停用' : '在用',
          String(c.createTime || '2026-09-01').slice(0, 10),
          c.remark || '',
          cNum,
          c.teachingTeachers || '',
          detectOrgNameStyle(cName)
        ];
      });

      var parentsByStu = {};
      (DB.parents || []).forEach(function (pr) {
        var k = String(pr.studentId || '');
        if (!k) return;
        if (!parentsByStu[k]) parentsByStu[k] = [];
        parentsByStu[k].push({ relation: pr.relationName || pr.relation || '家长', name: pr.name || '', phone: pr.phone || '' });
      });

      var orgStudentsTuple = [];
      var orgRelationsTuple = [];
      DB.students.forEach(function (s) {
        var sid = String(s.id);
        var gt = gradeTypeMapById[String(s.gradeId)] || mapDbGradeToOrgType({ gradeName: s.gradeName, educationSection: s.educationSection }, schoolSys);
        var pArr = parentsByStu[sid] || [];
        var p0 = pArr[0] || {};
        var clsObj = DB.classes.find(function (c) { return String(c.id) === String(s.classId); });
        orgStudentsTuple.push([
          sid,
          String(s.name || ''),
          sid,
          String(s.sex) === '2' ? '女' : '男',
          gt.stdName,
          String(s.gradeId || ''),
          String(s.classId || ''),
          p0.name || '',
          p0.phone || '',
          '在读',
          '正常',
          String(s.entranceYear || ''),
          String(s.createTime || '2026-09-01').slice(0, 10),
          '新生入学',
          s.stageHistory || [],
          '',
          String(s.createTime || isoNow),
          true,
          [],
          activeSy,
          s.studentTypeName || '走读生',
          s.birthday || '',
          s.provinceName || '',
          s.cityName || '',
          s.districtName || '',
          s.address || '',
          p0.relation || '',
          pArr
        ]);
        var relYears = [activeSy];
        var wallY = nowStr().slice(0, 4);
        if (wallY && relYears.indexOf(wallY) < 0) relYears.push(wallY);
        relYears.forEach(function (ry) {
          orgRelationsTuple.push([
            'relation-school-yangguang-' + sid + '-' + ry,
            'school-yangguang',
            sid,
            ry,
            String(s.gradeId || ''),
            String(s.classId || ''),
            gt.stdName,
            (clsObj && clsObj.className) || s.className || '',
            '已完善',
            '新建学生',
            startDate,
            isoNow,
            null,
            [],
            ''
          ]);
        });
      });

      // 将离校学生以「已离校」状态同步进 org，确保班级管理在读人数与升班名单不含离校生，同时学籍变动时间线可反查姓名性别
      var activeIdsMap = {};
      DB.students.forEach(function (s) { activeIdsMap[String(s.id)] = true; });
      DB.leaves.forEach(function (lv) {
        var lvid = String(lv.studentId || lv.id);
        if (!lvid || activeIdsMap[lvid]) return;
        var gt = gradeTypeMapById[String(lv.oldGradeId)] || mapDbGradeToOrgType({ gradeName: lv.oldGradeName, educationSection: lv.oldEducationSection }, schoolSys);
        orgStudentsTuple.push([
          lvid,
          String(lv.studentName || ''),
          lvid,
          String(lv.sex) === '2' ? '女' : '男',
          gt.stdName,
          String(lv.oldGradeId || ''),
          String(lv.oldClassId || ''),
          '',
          '',
          '已离校',
          '已停用',
          String(lv.entranceYear || ''),
          String(lv.offTime || '2026-09-01').slice(0, 10),
          '新生入学',
          [],
          '已离校',
          String(lv.offTime || isoNow),
          true,
          [],
          activeSy,
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          []
        ]);
      });

      writeOrgVirtualJarEntry(jar, 'organization', {
        v: 3,
        u: isoNow,
        g: orgGradesTuple,
        c: orgClassesTuple,
        s: orgStudentsTuple
      });
      writeOrgVirtualJarEntry(jar, 'student_organization_relations', {
        v: 1,
        u: isoNow,
        d: orgRelationsTuple
      });
      localStorage.setItem(VJAR_KEY, JSON.stringify(jar));
      if (!silent) {
        try { window.dispatchEvent(new CustomEvent('zxh-org-db-pushed')); } catch (e2) {}
      }
    } catch (err) {}
  }

  function persistDB(opts) {
    normalizeOrgMasterData();
    try { localStorage.setItem(STORE_KEY, JSON.stringify(DB)); } catch (e) {}
    if (!_suppressOrgPush && !(opts && opts.skipOrgPush)) {
      syncToOrgPages(false);
    }
    if (!(opts && opts.skipStuEvent)) {
      try { window.dispatchEvent(new CustomEvent('zxh-student-db-updated')); } catch (e2) {}
    }
  }
  try { normalizeOrgMasterData(); syncToOrgPages(true); } catch (e) {}
  function buildDefaultPhase2Devices() {
    return [
      { id: 'DEV-201', deviceCategory: 'LED播放盒', deviceName: 'LED播放盒', onlineStatus: 'ONLINE', onlineStatusName: '在线', deviceCode: 'LD6755876', linkageGroupId: 'GRP-MAIN', linkageGroupName: '学校大门', installationLocation: '学校大门', softwareVersion: 'V2.4.1', lastOnlineTime: '2026-12-11 08:15:20' },
      { id: 'DEV-202', deviceCategory: '接送播报音箱', deviceName: '接送播报音箱', onlineStatus: 'ONLINE', onlineStatusName: '在线', deviceCode: 'SP8820191', linkageGroupId: 'GRP-MAIN', linkageGroupName: '学校大门', installationLocation: '学校大门', softwareVersion: 'V1.8.0', lastOnlineTime: '2026-12-11 08:15:18' },
      { id: 'DEV-203', deviceCategory: 'RFID一体式读写主机', deviceName: 'RFID一体式读写主机', onlineStatus: 'ONLINE', onlineStatusName: '在线', deviceCode: '0826AE115C17', linkageGroupId: 'GRP-MAIN', linkageGroupName: '学校大门', installationLocation: '学校大门', softwareVersion: 'V3.1.2', lastOnlineTime: '2026-12-11 08:10:05' },
      { id: 'DEV-204', deviceCategory: 'LED播放盒', deviceName: 'LED播放盒', onlineStatus: 'ONLINE', onlineStatusName: '在线', deviceCode: 'LA1261394', linkageGroupId: 'GRP-SIDE', linkageGroupName: '学校小门', installationLocation: '学校小门', softwareVersion: 'V2.4.1', lastOnlineTime: '2026-12-11 08:12:44' },
      { id: 'DEV-205', deviceCategory: '接送播报音箱', deviceName: '接送播报音箱', onlineStatus: 'ONLINE', onlineStatusName: '在线', deviceCode: 'SP8820192', linkageGroupId: 'GRP-SIDE', linkageGroupName: '学校小门', installationLocation: '学校小门', softwareVersion: 'V1.8.0', lastOnlineTime: '2026-12-11 08:12:40' },
      { id: 'DEV-206', deviceCategory: 'LED播放盒', deviceName: 'LED播放盒', onlineStatus: 'ONLINE', onlineStatusName: '在线', deviceCode: 'LD6755901', linkageGroupId: 'GRP-GATE', linkageGroupName: '学校门口', installationLocation: '学校大门', softwareVersion: 'V2.4.1', lastOnlineTime: '2026-12-11 08:16:02' },
      { id: 'DEV-207', deviceCategory: '电子班牌', deviceName: '电子班牌', onlineStatus: 'ONLINE', onlineStatusName: '在线', deviceCode: '5M52629000569458', linkageGroupId: 'GRP-GATE', linkageGroupName: '学校门口', installationLocation: '学校小门', softwareVersion: 'V4.0.3', lastOnlineTime: '2026-12-11 08:14:33' },
      { id: 'DEV-208', deviceCategory: 'RFID一体式读写主机', deviceName: 'RFID一体式读写主机', onlineStatus: 'OFFLINE', onlineStatusName: '离线', deviceCode: '0826AE114BF9', linkageGroupId: 'GRP-SIDE', linkageGroupName: '学校小门', installationLocation: '学校小门', softwareVersion: 'V3.1.0', lastOnlineTime: '2026-12-09 18:21:46' },
      { id: 'DEV-209', deviceCategory: '摄像头', deviceName: '摄像头', onlineStatus: 'ONLINE', onlineStatusName: '在线', deviceCode: '34020000001320000002', linkageGroupId: '', linkageGroupName: '', installationLocation: '学校大门', softwareVersion: 'V5.2.0', lastOnlineTime: '2026-12-11 07:55:10' }
    ];
  }
  function isBroadcastOutputDevice(dev) {
    var cat = String((dev && (dev.deviceCategory || dev.deviceName)) || '');
    return /LED|播放盒|音箱|音响|电子班牌|班牌|播报/.test(cat);
  }
  function buildAvailableDismissalExits(devices) {
    var map = {};
    var list = [];
    (devices || []).forEach(function (d) {
      if (!isBroadcastOutputDevice(d)) return;
      var grp = String(d.linkageGroupName || '').trim();
      var loc = String(d.installationLocation || '').trim();
      if (!grp || !loc || grp === '--' || loc === '--') return;
      var key = grp + '::' + loc;
      if (!map[key]) {
        map[key] = {
          exitKey: key,
          linkageGroupId: d.linkageGroupId || grp,
          linkageGroupName: grp,
          installationLocation: loc,
          label: grp + ' - ' + loc,
          deviceCount: 0,
          onlineCount: 0,
          devices: []
        };
        list.push(map[key]);
      }
      map[key].deviceCount++;
      if (d.onlineStatus === 'ONLINE') map[key].onlineCount++;
      map[key].devices.push({ id: d.id, deviceName: d.deviceName, deviceCode: d.deviceCode, onlineStatus: d.onlineStatus });
    });
    list.forEach(function (ex) {
      ex.allOffline = ex.deviceCount > 0 && ex.onlineCount === 0;
      ex.partialOffline = ex.onlineCount > 0 && ex.onlineCount < ex.deviceCount;
    });
    return list;
  }
  function getActiveGradesAndClassesForExit() {
    var activeGrades = (DB.grades || []).filter(function (g) {
      return !g.disabled && g.status !== 'DISABLED';
    });
    var result = [];
    activeGrades.forEach(function (g) {
      var rawGName = String(g.gradeName || g.name || g.gradeTypeName || '').trim();
      var gDisplay = (/^\d+$/.test(rawGName) && g.gradeTypeName) ? g.gradeTypeName : (rawGName || g.gradeTypeName || '未命名年级');
      var clsList = (DB.classes || []).filter(function (c) {
        return String(c.gradeId) === String(g.id) && !c.disabled && c.status !== 'DISABLED';
      }).map(function (c) {
        var rawCName = String(c.className || c.name || '').trim();
        var cDisplay = /^\d+$/.test(rawCName) ? (rawCName + '班') : (rawCName || '未命名班级');
        return {
          classId: String(c.id),
          className: cDisplay,
          rawClassName: rawCName,
          classNo: c.classNo || '',
          gradeId: String(g.id),
          gradeName: gDisplay
        };
      });
      if (clsList.length > 0) {
        result.push({
          gradeId: String(g.id),
          gradeName: gDisplay,
          educationSection: g.educationSection || '',
          standardNo: g.standardNo || '',
          classes: clsList
        });
      }
    });
    return result;
  }
  function normExitKeyArray(val) {
    if (Array.isArray(val)) {
      var seen = {}, out = [];
      val.forEach(function (v) {
        var s = String(v || '').trim();
        if (s && !seen[s]) { seen[s] = true; out.push(s); }
      });
      return out;
    }
    if (typeof val === 'string' && val.trim()) return [val.trim()];
    return [];
  }
  function buildDefaultClassExitBindings(gradeGroups) {
    var bindings = {};
    var snapshots = {};
    var keyLabels = {
      '学校大门::学校大门': '学校大门 - 学校大门',
      '学校小门::学校小门': '学校小门 - 学校小门',
      '学校门口::学校大门': '学校门口 - 学校大门',
      '学校门口::学校小门': '学校门口 - 学校小门'
    };
    (gradeGroups || []).forEach(function (gg) {
      gg.classes.forEach(function (cls, idx) {
        var keys;
        if (gg.gradeName === '二年级') {
          keys = ['学校小门::学校小门'];
        } else if (gg.gradeName === '三年级' || gg.gradeName === '四年级' || gg.gradeName === '五年级') {
          keys = ['学校大门::学校大门'];
        } else if (gg.gradeName === '六年级') {
          keys = [idx === 0 ? '学校门口::学校大门' : '学校门口::学校小门'];
        } else if (gg.gradeName === '初一') {
          keys = ['学校大门::学校大门'];
        } else if (gg.gradeName === '高一') {
          // 高一 1班默认演示单个班级多选绑定多个出口
          keys = ['学校大门::学校大门', '学校小门::学校小门'];
        } else {
          keys = ['学校门口::学校大门'];
        }
        bindings[cls.classId] = keys;
        snapshots[cls.classId] = keys.map(function (k) { return keyLabels[k] || k.replace('::', ' - '); }).join('、');
      });
    });
    return { bindings: bindings, snapshots: snapshots, exitKeyLabels: keyLabels };
  }
  function ensurePhase2ExitData() {
    if (!Array.isArray(DB.devices) || !DB.devices.length || !DB.devices.some(function (d) { return d.linkageGroupName !== undefined; })) {
      DB.devices = buildDefaultPhase2Devices();
    }
    if (!DB.pickupSetting || typeof DB.pickupSetting !== 'object') {
      DB.pickupSetting = snapData('GET|/api/pickupSetting/detail', {});
    }
    var gradeGroups = getActiveGradesAndClassesForExit();
    if (!DB.pickupSetting.classExitBindings || typeof DB.pickupSetting.classExitBindings !== 'object' || DB.pickupSetting._exitSchemaVersion !== 3) {
      var def = buildDefaultClassExitBindings(gradeGroups);
      DB.pickupSetting.classExitBindings = def.bindings;
      DB.pickupSetting.classExitSnapshots = def.snapshots;
      DB.pickupSetting.exitKeyLabels = def.exitKeyLabels;
      DB.pickupSetting._exitSchemaVersion = 3;
    } else {
      Object.keys(DB.pickupSetting.classExitBindings).forEach(function (cid) {
        DB.pickupSetting.classExitBindings[cid] = normExitKeyArray(DB.pickupSetting.classExitBindings[cid]);
      });
    }
    if (!DB.pickupSetting.classExitSnapshots || typeof DB.pickupSetting.classExitSnapshots !== 'object') {
      DB.pickupSetting.classExitSnapshots = {};
    }
    if (!DB.pickupSetting.exitKeyLabels || typeof DB.pickupSetting.exitKeyLabels !== 'object') {
      DB.pickupSetting.exitKeyLabels = {};
    }
    buildAvailableDismissalExits(DB.devices).forEach(function (ex) {
      DB.pickupSetting.exitKeyLabels[ex.exitKey] = ex.label;
    });
    DB.pickupSetting.fallbackExitKey = 'ALL_EXITS';
    // 自动清理已被删除班级的孤儿出口绑定（已停用班级保留底层映射不清理）
    var allExistingClassIds = {};
    (DB.classes || []).forEach(function (c) { allExistingClassIds[String(c.id)] = true; });
    Object.keys(DB.pickupSetting.classExitBindings).forEach(function (cid) {
      if (!allExistingClassIds[String(cid)]) {
        delete DB.pickupSetting.classExitBindings[cid];
        delete DB.pickupSetting.classExitSnapshots[cid];
      }
    });
  }
  try { ensurePhase2ExitData(); } catch (e) {}

  // ---------- 通用筛选 + 分页 ----------
  function filterList(list, params, rules) {
    if (!Array.isArray(list)) return [];
    var p = params || {};
    return list.filter(function (row) {
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        var val = p[r.param];
        if (val === undefined || val === null || val === '' || val === 'ALL') continue;
        if (r.type === 'eq') {
          if (String(row[r.field] == null ? '' : row[r.field]) !== String(val)) return false;
        } else if (r.type === 'bool') {
          var b = (val === true || val === 'true' || val === 1 || val === '1' || val === 'DISABLED');
          if (Boolean(row[r.field]) !== b) return false;
        } else if (r.type === 'like') {
          var fields = Array.isArray(r.field) ? r.field : [r.field];
          var hay = fields.map(function (f) { return String(row[f] == null ? '' : row[f]); }).join(' ').toLowerCase();
          if (hay.indexOf(String(val).trim().toLowerCase()) < 0) return false;
        }
      }
      return true;
    });
  }

  function paginate(list, params) {
    var p = params || {};
    var current = Math.max(1, Number(p.current || p.pageNum || p.page || 1) || 1);
    var size = Math.max(1, Number(p.size || p.pageSize || p.limit || 10) || 10);
    var total = list.length;
    var start = (current - 1) * size;
    var records = list.slice(start, start + size);
    return {
      records: records,
      list: records,
      rows: records,
      total: total,
      current: current,
      size: size,
      pageNum: current,
      pageSize: size,
      pages: Math.max(1, Math.ceil(total / size))
    };
  }

  function findGrade(idOrName) {
    return DB.grades.find(function (g) { return String(g.id) === String(idOrName) || g.gradeName === idOrName; });
  }
  function findClass(idOrName, gradeId) {
    return DB.classes.find(function (c) {
      if (String(c.id) === String(idOrName)) return true;
      if (c.className === idOrName && (!gradeId || String(c.gradeId) === String(gradeId))) return true;
      return false;
    });
  }

  function buildGroupedClassList(params) {
    var p = params || {};
    var out = [];
    DB.grades.forEach(function (g) {
      if (p.gradeId && String(g.id) !== String(p.gradeId)) return;
      var cls = DB.classes.filter(function (c) {
        if (String(c.gradeId) !== String(g.id)) return false;
        if (p.status && String(c.status || (c.disabled ? 'DISABLED' : 'NORMAL')) !== String(p.status)) return false;
        if (p.disabled !== undefined && p.disabled !== null && p.disabled !== '') {
          if (Boolean(c.disabled) !== (p.disabled === true || p.disabled === 'true' || p.disabled === 1)) return false;
        }
        var kw = (p.keyword || p.className || p.name || '').trim().toLowerCase();
        if (kw && (String(c.className || '') + ' ' + String(c.headTeacherName || '') + ' ' + String(c.classNo || '')).toLowerCase().indexOf(kw) < 0) return false;
        return true;
      });
      if (!cls.length && (p.keyword || p.className || p.status || p.disabled !== undefined && p.disabled !== '')) return;
      if (!cls.length && !p.gradeId) return;
      var stuSum = cls.reduce(function (s, c) { return s + (Number(c.studentNumber) || 0); }, 0);
      out.push({
        gradeId: g.id,
        gradeName: g.gradeName,
        educationSection: g.educationSection,
        educationSectionName: g.educationSectionName,
        gradeTypeCode: g.gradeTypeCode,
        gradeTypeName: g.gradeTypeName || g.gradeName,
        status: g.status || (g.disabled ? 'DISABLED' : 'NORMAL'),
        statusText: g.disabled ? '停用' : '启用',
        disabled: Boolean(g.disabled),
        classCount: String(cls.length),
        studentNumber: String(stuSum),
        classList: cls.map(function (c) {
          return Object.assign({}, c, {
            classId: c.id,
            status: c.status || (c.disabled ? 'DISABLED' : 'NORMAL'),
            disabled: Boolean(c.disabled)
          });
        })
      });
    });
    return out;
  }

  function calcLeaveKpi() {
    var k = { waitApproveCount: 0, leavingCount: 0, notStartCount: 0, releaseWaitConfirmCount: 0 };
    DB.leaveOffs.forEach(function (l) {
      var st = String(l.status || l.leaveStatus || '');
      if (/WAIT_APPROVE|PENDING|待审批/.test(st) || l.statusName === '待审批') k.waitApproveCount++;
      else if (/LEAVING|IN_PROGRESS|请假中/.test(st) || l.statusName === '请假中') k.leavingCount++;
      else if (/NOT_START|待开始/.test(st) || l.statusName === '待开始') k.notStartCount++;
      else if (/RELEASE_WAIT|销假待确认/.test(st) || l.statusName === '销假待确认') k.releaseWaitConfirmCount++;
    });
    return k;
  }

  function calcPositionSummary() {
    var s = { totalCount: DB.positions.length, teachingClassCount: 0, homeroomClassCount: 0, schoolCount: 0, gradeCount: 0, classCount: 0 };
    DB.positions.forEach(function (p) {
      if (p.scopeMode === 'SCHOOL' || p.scopeMode === 'ALL') s.schoolCount++;
      else if (p.scopeMode === 'GRADE') s.gradeCount++;
      else if (p.scopeMode === 'HOMEROOM_CLASS') s.homeroomClassCount++;
      else if (p.scopeMode === 'TEACHING_CLASS') s.teachingClassCount++;
      else s.classCount++;
    });
    return s;
  }

  function appendOpLog(type, obj, detail) {
    try {
      var list = JSON.parse(localStorage.getItem('zxh-school-oplog-v2') || '[]');
      list.unshift({
        id: 'LOG-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        time: nowStr(),
        actor: '刘婧老师（sch_liu）',
        type: type, object: obj || '—', detail: detail || '—',
        ip: '115.236.18.40', source: 'school-web'
      });
      localStorage.setItem('zxh-school-oplog-v2', JSON.stringify(list.slice(0, 500)));
      window.dispatchEvent(new CustomEvent('zxh-oplog-updated'));
    } catch (e) {}
  }

  function autoLogWrite(method, p, b) {
    if (method === 'GET') return;
    if (/\/(page|list|query|detail|options|tree|summary|kpi|overview|trend|calendar|check|preview|export|download|dicts|stats|eligibility|rangeInfo)/i.test(p)) return;
    var map = [
      ['/api/scReceiverAddress/', '学校档案', '更新学校收货地址信息'],
      ['/api/scGrade/', '年级管理', '更新年级名称或启停状态'],
      ['/api/scClass/', '班级管理', '维护班级信息（新增/修改/删除）'],
      // classTransferStudent 由业务处理器写入含跨学段入学级变更摘要的精细操作日志
      ['/api/scStudent/leaveSchool', '办理离校', '办理学生离校并移入离校名单'],
      ['/api/scStudent/graduateSchool', '办理毕业', '办理学生毕业并生成毕业档案'],
      ['/api/scStudent/restoreStudent', '还原学生', '将毕业/离校学生还原至在读名单'],
      ['/api/scStudent/checkStudent', '注册审核', '审核学生自主注册申请'],
      ['/api/scStudent/', '学生管理', '维护学生档案（新增/修改/删除）'],
      ['/api/scParent/', '家长管理', '维护学生家长绑定信息'],
      ['/api/scTeacher/auditTeacher', '教师审核', '审核教师注册申请'],
      ['/api/scTeacher/', '教师管理', '维护教师资料与在职状态'],
      ['/api/scPosition/', '职务管理', '维护职务配置、成员或启停状态'],
      ['/api/leaveOff/', '请假审批', '处理学生请假审批或销假确认'],
      ['/api/attendanceShift/', '班次设置', '维护考勤班次配置'],
      ['/api/attendanceSchedule/', '排班表设置', '维护考勤排班表'],
      ['/api/attendanceSpecialDay/', '特殊日期排班', '维护特殊日期排班'],
      ['/api/pickupSetting/', '放学设置', '保存放学设置与触发放学配置'],
      ['/api/scFinishSchoolQrCode/', '放学二维码', '重新生成班级放学二维码'],
      ['/api/scStudentAbsentWarn/deal', '预警处理', '处理控辍保学预警并自动生成劝返台账'],
      ['/api/scStudentPersuadeRecord/', '控辍保学台账', '维护控辍保学劝返台账'],
      ['/api/scCareStat/', '关爱管理', '维护重点学生关爱记录'],
      ['/api/comment/record/', '德育评价记录', '删除德育评价记录'],
      ['/api/scMoralEvalReport/', '评价报告', '生成或删除德育评价报告'],
      ['/api/scMoralEvalDimension/', '评价项管理', '维护德育评价指标或点评项'],
      ['/api/scInspectionConfig/', '检查项管理', '维护班级检查项或启停状态'],
      ['/api/scClassEvalRecord/', '班级评价记录', '删除班级评价记录'],
      ['/api/scClassEvalSetting/', '班级评价设置', '保存班级评价实名/匿名展示设置'],
      ['/api/sys/role/', '角色管理', '维护角色信息或功能权限树'],
      ['/api/client/sys/user/info/', '用户管理', '维护后台用户或启停状态'],
      ['/api/school/csbUser/', '用户管理', '新增或修改后台管理员账号'],
      ['/api/scDutyGroup/', '值周教师管理', '维护值周教师分组'],
      ['/api/scWxMpPushSetting/', '公众号推送设置', '保存公众号消息推送时段配置'],
      ['/api/sdSchoolYear/', '学年管理', '调整当前学年结束日期']
    ];
    for (var i = 0; i < map.length; i++) {
      if (p.indexOf(map[i][0]) === 0) {
        var objName = (b && (b.gradeName || b.className || b.name || b.studentName || b.receiverName || b.itemName || b.roleName || b.realName || b.groupName || b.shiftName || b.endDate)) || p.split('/').pop();
        appendOpLog(map[i][1], String(objName || '—'), map[i][2] + '（接口：' + p + '）');
        return;
      }
    }
  }

  // 放学记录唯一性与优先级引擎：教师放学(3) > 触发放学(2) > 自动放学(1)；同班同时段仅保留 1 条记录
  var FINISH_PRIORITY = { TEACHER: 3, TRIGGER: 2, AUTO: 1 };
  function resolvePeriodKey(finishTime) {
    var t = String(finishTime || nowStr());
    var hhmm = t.slice(11, 16) || '17:00';
    return hhmm < '13:30' ? 'P1_NOON' : (hhmm < '18:30' ? 'P2_AFTERNOON' : 'P3_EVENING');
  }
  function recordFinishSchool(payload) {
    if (!Array.isArray(DB.finishRecords)) DB.finishRecords = snapRecords('POST|/api/scFinishSchoolRecord/page');
    var src = String(payload.source || 'AUTO').toUpperCase();
    var prio = FINISH_PRIORITY[src] || 1;
    var fTime = payload.finishTime || nowStr();
    var datePart = fTime.slice(0, 10);
    var periodKey = payload.periodKey || resolvePeriodKey(fTime);
    var clsId = String(payload.classId || '');
    var uniqKey = clsId + '|' + datePart + '|' + periodKey;

    var rec = {
      id: nextId(),
      schoolId: '2094347208544206848',
      gradeId: payload.gradeId || '',
      gradeName: payload.gradeName || '',
      gradeType: payload.gradeType || null,
      classId: clsId,
      className: payload.className || '',
      finishTime: fTime,
      teacherId: src === 'TEACHER' ? (payload.teacherId || (DB.userInfo && DB.userInfo.id) || '2094347208544206849') : null,
      teacherName: src === 'TEACHER' ? String(payload.teacherName || (DB.userInfo && DB.userInfo.realName) || '王校长') : 'SYSTEM',
      delay: payload.delay || 'NO',
      delayName: (payload.delay === 'YES' || payload.delayName === '是') ? '是' : '否',
      broadcastExitKeys: (function () {
        ensurePhase2ExitData();
        var avail = buildAvailableDismissalExits(DB.devices);
        var availMap = {};
        avail.forEach(function (ex) { availMap[ex.exitKey] = ex.label; });
        var bound = normExitKeyArray((DB.pickupSetting.classExitBindings || {})[clsId]).filter(function (k) { return Boolean(availMap[k]); });
        return bound.length ? bound : avail.map(function (ex) { return ex.exitKey; });
      })(),
      _source: src,
      _priority: prio,
      _uniqKey: uniqKey
    };

    var existIdx = DB.finishRecords.findIndex(function (r) {
      var rk = r._uniqKey || (String(r.classId || '') + '|' + String(r.finishTime || '').slice(0, 10) + '|' + resolvePeriodKey(r.finishTime));
      return rk === uniqKey;
    });

    if (existIdx >= 0) {
      var old = DB.finishRecords[existIdx];
      var oldPrio = old._priority || (old.teacherName && old.teacherName !== 'SYSTEM' ? 3 : 2);
      // 教师放学 > 触发放学 > 自动放学；同级或更低优先级幂等跳过，绝不产生多条
      if (prio <= oldPrio) return { created: false, replaced: false, record: old };
      rec.id = old.id;
      DB.finishRecords[existIdx] = rec;
      persistDB();
      return { created: false, replaced: true, record: rec };
    }

    DB.finishRecords.unshift(rec);
    persistDB();
    return { created: true, replaced: false, record: rec };
  }

  // ---------- 核心有状态路由分发 ----------
  function handleStatefulAPI(method, fullUrl, rawBody) {
    var m = String(method || 'GET').toUpperCase();
    var p = normPath(fullUrl);
    var q = parseQuery(fullUrl);
    var b = parseBody(rawBody);
    var condObj = (b && typeof b.condition === 'object' && b.condition && !Array.isArray(b.condition)) ? b.condition : {};
    var params = Object.assign({}, q, condObj, b);
    var tailId = extractTailId(p);

    // ===== 1. 个人信息 & 菜单权限 & 学校档案 & 收货地址 =====
    if (p.indexOf('/menus/') >= 0) {
      var menuSnap = snapData('GET|/api/client/sys/user/info/menus/SC', D.asyncMenu || {});
      menuSnap.DismissalSettings = true;
      return ok(menuSnap);
    }
    if (p === '/api/sc/user/userInfo') return ok(DB.userInfo);
    if (p === '/api/client/sys/user/info/editUserCenter') {
      if (b.realName !== undefined) DB.userInfo.realName = String(b.realName).trim() || DB.userInfo.realName;
      if (b.phone !== undefined) {
        if (!/^1\d{10}$/.test(String(b.phone).trim())) return fail('请输入正确的11位手机号');
        DB.userInfo.phone = String(b.phone).trim();
      }
      persistDB();
      return ok(DB.userInfo);
    }
    // 收货信息默认状态一致性保障（第二期优化：默认互斥且列表非空时有且仅有一个默认）
    function ensureSingleDefaultAddress(preferredId) {
      if (!Array.isArray(DB.addresses) || DB.addresses.length === 0) return;
      DB.addresses.forEach(function (a) {
        if (!a.id || !String(a.id).trim()) a.id = nextId();
      });
      if (preferredId !== undefined && preferredId !== null && String(preferredId).trim()) {
        var found = DB.addresses.find(function (a) { return String(a.id) === String(preferredId); });
        if (found) {
          DB.addresses.forEach(function (a) { a.defaulted = String(a.id) === String(found.id) ? '1' : '0'; });
          return;
        }
      }
      var firstDef = DB.addresses.find(function (a) { return String(a.defaulted) === '1' || a.defaulted === true; });
      var winnerId = firstDef ? String(firstDef.id) : String(DB.addresses[0].id);
      DB.addresses.forEach(function (a) {
        a.defaulted = String(a.id) === winnerId ? '1' : '0';
      });
    }

    if (p === '/api/scReceiverAddress/schoolDetailById') return ok(DB.schoolDetail);
    if (p === '/api/scReceiverAddress/page') {
      ensureSingleDefaultAddress();
      return ok(paginate(DB.addresses, params));
    }
    if (p.indexOf('/api/scReceiverAddress/detailById/') === 0) {
      var addr = DB.addresses.find(function (a) { return String(a.id) === String(tailId); }) || DB.addresses[0] || {};
      return ok(addr);
    }
    if (p === '/api/scReceiverAddress/add' || p === '/api/scReceiverAddress/save' || p === '/api/scReceiverAddress/insert') {
      if (!String(b.receiverName || '').trim()) return fail('收货人不能为空');
      if (!/^1\d{10}$/.test(String(b.receiverPhone || '').trim())) return fail('请输入正确的11位收货人联系方式');
      if (!String(b.receiverDetailAddr || '').trim()) return fail('收货地址不能为空');
      var hasDefault = DB.addresses.some(function (a) { return String(a.defaulted) === '1' || a.defaulted === true; });
      var wantDefault = DB.addresses.length === 0 || !hasDefault || String(b.defaulted) === '1' || b.defaulted === true;
      var cleanPayload = Object.assign({}, b);
      if (!cleanPayload.id || !String(cleanPayload.id).trim()) delete cleanPayload.id;
      var na = Object.assign({ id: nextId(), schoolId: '2094347208544206848' }, cleanPayload, {
        receiverName: String(b.receiverName).trim(),
        receiverPhone: String(b.receiverPhone).trim(),
        receiverDetailAddr: String(b.receiverDetailAddr).trim(),
        defaulted: wantDefault ? '1' : '0'
      });
      DB.addresses.push(na);
      ensureSingleDefaultAddress(wantDefault ? na.id : null);
      persistDB();
      return ok(na);
    }
    if (p === '/api/scReceiverAddress/updateById' || p === '/api/scReceiverAddress/setDefault' || p.indexOf('/api/scReceiverAddress/default') === 0) {
      var targetAddr = DB.addresses.find(function (a) { return String(a.id) === String(b.id || tailId); });
      if (!targetAddr) return fail('未找到该收货地址');
      if (b.receiverPhone !== undefined && !/^1\d{10}$/.test(String(b.receiverPhone).trim())) return fail('请输入正确的11位手机号');
      var isSetDefault = String(b.defaulted) === '1' || b.defaulted === true || p.indexOf('default') >= 0;
      var prevDefaulted = targetAddr.defaulted;
      var patch = Object.assign({}, b);
      if (patch.defaulted === undefined || patch.defaulted === null || patch.defaulted === '') delete patch.defaulted;
      Object.assign(targetAddr, patch);
      if (!isSetDefault) targetAddr.defaulted = prevDefaulted;
      ensureSingleDefaultAddress(isSetDefault ? targetAddr.id : null);
      persistDB();
      return ok(targetAddr);
    }
    if (p.indexOf('/api/scReceiverAddress/deleteById/') === 0 || p === '/api/scReceiverAddress/delete') {
      var delAid = tailId || b.id;
      DB.addresses = DB.addresses.filter(function (a) { return String(a.id) !== String(delAid); });
      ensureSingleDefaultAddress();
      persistDB();
      return ok(true);
    }

    // ===== 学段与入学级自动推算公共引擎（第二期：跨学段升班/转班自动重算入学级） =====
    var STAGE_NAME_MAP = { KINDERGARTEN: '幼儿园', PRIMARY: '小学', JUNIOR_HIGH: '初中', HIGH: '高中' };
    function resolveGradeStageInfo(gradeOrIdOrName) {
      var g = (typeof gradeOrIdOrName === 'object' && gradeOrIdOrName)
        ? gradeOrIdOrName
        : (findGrade(gradeOrIdOrName) || {});
      var sec = String(g.educationSection || '').trim();
      var gName = String(g.gradeName || g.name || g.gradeTypeName || (typeof gradeOrIdOrName === 'string' ? gradeOrIdOrName : '') || '').trim();
      var gCode = String(g.gradeTypeCode || g.gradeType || '').trim();
      if (!sec) {
        if (/^HIGH_|高[一二三]|十[一二]?年级/.test(gCode + gName)) sec = 'HIGH';
        else if (/GRADE_[789]|初[一二三]|[七八九]年级/.test(gCode + gName)) sec = 'JUNIOR_HIGH';
        else if (/小班|中班|大班|托班|幼儿/.test(gCode + gName)) sec = 'KINDERGARTEN';
        else if (gName) sec = 'PRIMARY';
      }
      var stdNo = Number(g.standardNo || 0);
      if (!stdNo || stdNo < 1) {
        var mapNo = {
          '托班': 1, '小班': 1, '中班': 2, '大班': 3,
          '一年级': 1, '1': 1, '二年级': 2, '2': 2, '三年级': 3, '3': 3, '四年级': 4, '4': 4, '五年级': 5, '5': 5, '六年级': 6, '6': 6,
          '初一': 1, '七年级': 1, '初二': 2, '八年级': 2, '初三': 3, '九年级': 3,
          '高一': 1, '十年级': 1, '高二': 2, '十一年级': 2, '高三': 3, '十二年级': 3
        };
        stdNo = mapNo[gName] || 1;
      }
      return {
        section: sec,
        sectionName: g.educationSectionName || STAGE_NAME_MAP[sec] || '',
        standardNo: Math.max(1, stdNo)
      };
    }
    function getActiveSchoolYearStart() {
      var sy = (DB.schoolYearAdjust && DB.schoolYearAdjust.currentYear && DB.schoolYearAdjust.currentYear.startYear) || '2026';
      return Number(String(sy).slice(0, 4)) || 2026;
    }
    function calcEntranceYearForGrade(gradeOrId, schoolYearStart) {
      var syNum = Number(String(schoolYearStart || getActiveSchoolYearStart()).slice(0, 4)) || 2026;
      var info = resolveGradeStageInfo(gradeOrId);
      return String(syNum - (info.standardNo - 1));
    }
    function enrichGradeForTransfer(g) {
      var info = resolveGradeStageInfo(g);
      var label = g.name || g.gradeName || g.gradeTypeName || '';
      return Object.assign({}, g, {
        name: label,
        gradeName: g.gradeName || label,
        educationSection: info.section || g.educationSection || '',
        educationSectionName: info.sectionName || g.educationSectionName || '',
        standardNo: String(info.standardNo),
        currentSchoolYearStartYear: String(getActiveSchoolYearStart())
      });
    }

    // ===== 2. 年级管理 =====
    if (p === '/api/scGrade/page') {
      var gList = filterList(DB.grades, params, [
        { param: 'educationSection', field: 'educationSection', type: 'eq' },
        { param: 'gradeName', field: ['gradeName', 'gradeTypeName'], type: 'like' },
        { param: 'status', field: 'status', type: 'eq' }
      ]);
      return ok(paginate(gList, params));
    }
    if (p === '/api/scGrade/list' || p === '/api/scGrade/listByTeacher' || p === '/api/scStudent/gradeOptions' || p === '/api/scDutyGroup/gradeOptions' || p === '/api/leaveOff/getGradeList') {
      return ok(DB.grades.map(enrichGradeForTransfer));
    }
    if (p === '/api/scGrade/listNotDisabled') {
      return ok(DB.grades.filter(function (g) { return !g.disabled && g.status !== 'DISABLED'; }).map(enrichGradeForTransfer));
    }
    if (p === '/api/scGrade/notEmptyList') {
      return ok(DB.grades.filter(function (g) { return Number(g.classNumber) > 0; }));
    }
    if (p.indexOf('/api/scGrade/detailById/') === 0) {
      var gd = DB.grades.find(function (g) { return String(g.id) === String(tailId); }) || DB.grades[0];
      return ok(gd);
    }
    if (p === '/api/scGrade/updateById' || p === '/api/scGrade/edit' || p === '/api/scGrade/updateStatus') {
      var tg = DB.grades.find(function (g) { return String(g.id) === String(b.id || tailId); });
      if (!tg) return fail('未找到对应年级');
      if (b.gradeName !== undefined && !String(b.gradeName).trim()) return fail('年级名称不能为空');
      if (b.gradeName !== undefined) tg.gradeName = String(b.gradeName).trim();
      if (b.status !== undefined) {
        tg.status = b.status;
        tg.disabled = (b.status === 'DISABLED' || b.status === 0 || b.status === '0');
      } else if (b.disabled !== undefined) {
        tg.disabled = Boolean(b.disabled);
        tg.status = tg.disabled ? 'DISABLED' : 'NORMAL';
      }
      persistDB();
      return ok(tg);
    }

    // ===== 3. 班级管理 =====
    if (p === '/api/scClass/classList') {
      return ok(buildGroupedClassList(params));
    }
    if (p === '/api/scClass/currentClassPage') {
      var cList = filterList(DB.classes, params, [
        { param: 'gradeId', field: 'gradeId', type: 'eq' },
        { param: 'className', field: ['className', 'headTeacherName'], type: 'like' }
      ]);
      return ok(paginate(cList, params));
    }
    if (p === '/api/scClass/list' || p === '/api/scClass/listByTeacher' || p === '/api/scStudent/classOptions') {
      var cl = DB.classes;
      if (params.gradeId) cl = cl.filter(function (c) { return String(c.gradeId) === String(params.gradeId); });
      return ok(cl);
    }
    if (p === '/api/scClass/listNoDisabled') {
      var cl2 = DB.classes.filter(function (c) { return !c.disabled && c.status !== 'DISABLED'; });
      if (params.gradeId) cl2 = cl2.filter(function (c) { return String(c.gradeId) === String(params.gradeId); });
      return ok(cl2);
    }
    if (p.indexOf('/api/scClass/detailById/') === 0) {
      var cd = DB.classes.find(function (c) { return String(c.id) === String(tailId); }) || DB.classes[0];
      return ok(cd);
    }
    if (p.indexOf('/api/scClass/deleteCheck/') === 0) {
      var dc = DB.classes.find(function (c) { return String(c.id) === String(tailId); });
      var cnt = dc ? Number(dc.studentNumber || 0) : 0;
      return ok({ canDelete: cnt === 0, studentCount: cnt, message: cnt > 0 ? '该班级存在在读学生，无法直接删除' : '可删除' });
    }
    if (p === '/api/scClass/add' || p === '/api/scClass/batchAdd') {
      if (Array.isArray(b.items) || Array.isArray(b.classList)) {
        var arr = b.items || b.classList;
        arr.forEach(function (it) {
          var g = findGrade(it.gradeId) || DB.grades[0];
          DB.classes.unshift({
            id: nextId(), schoolId: '2094347208544206848', gradeId: g.id, gradeName: g.gradeName, gradeType: g.gradeTypeCode,
            className: it.className || '新班', classNo: it.classNo || '99', studentNumber: '0',
            headTeacherName: it.headTeacherName || '', status: 'NORMAL', disabled: false, createTime: nowStr()
          });
        });
        persistDB();
        return ok(true);
      }
      if (!String(b.className || '').trim()) return fail('班级名称不能为空');
      var gAdd = findGrade(b.gradeId) || DB.grades[0];
      var dupCls = DB.classes.find(function (c) { return String(c.gradeId) === String(gAdd.id) && c.className === String(b.className).trim(); });
      if (dupCls) return fail('同年级下已存在同名班级');
      var nc = {
        id: nextId(), schoolId: '2094347208544206848', gradeId: gAdd.id, gradeName: gAdd.gradeName, gradeType: gAdd.gradeTypeCode,
        className: String(b.className).trim(), classNo: String(b.classNo || '09').trim(), studentNumber: '0',
        headTeacherName: b.headTeacherName || '', teacherName: b.teacherName || '', status: 'NORMAL', disabled: false, createTime: nowStr()
      };
      DB.classes.unshift(nc);
      gAdd.classNumber = String((Number(gAdd.classNumber) || 0) + 1);
      persistDB();
      return ok(nc);
    }
    if (p === '/api/scClass/updateById' || p === '/api/scClass/edit' || p === '/api/scClass/updateStatus') {
      var tc = DB.classes.find(function (c) { return String(c.id) === String(b.id || b.classId || tailId); });
      if (!tc) return fail('未找到对应班级');
      if (b.className !== undefined && !String(b.className).trim()) return fail('班级名称不能为空');
      Object.assign(tc, b);
      if (b.status !== undefined) tc.disabled = (b.status === 'DISABLED' || b.status === 0 || b.status === '0');
      else if (b.disabled !== undefined) tc.status = b.disabled ? 'DISABLED' : 'NORMAL';
      persistDB();
      return ok(tc);
    }
    if (p.indexOf('/api/scClass/deleteById/') === 0) {
      var delC = DB.classes.find(function (c) { return String(c.id) === String(tailId); });
      if (delC && Number(delC.studentNumber || 0) > 0) return fail('该班级仍有在读学生，请先转班后再删除');
      DB.classes = DB.classes.filter(function (c) { return String(c.id) !== String(tailId); });
      if (DB.pickupSetting && DB.pickupSetting.classExitBindings) {
        delete DB.pickupSetting.classExitBindings[String(tailId)];
        if (DB.pickupSetting.classExitSnapshots) delete DB.pickupSetting.classExitSnapshots[String(tailId)];
      }
      persistDB();
      return ok(true);
    }
    if (p === '/api/scStudentChangeLog/page') {
      var logs = filterList(DB.changeLogs, params, [
        { param: 'changeType', field: 'changeType', type: 'eq' },
        { param: 'studentName', field: ['studentName', 'studentNo'], type: 'like' },
        { param: 'keyword', field: ['studentName', 'studentNo'], type: 'like' }
      ]);
      return ok(paginate(logs, params));
    }

    // ===== 4. 学生管理（在读 / 家长 / 注册审核 / 毕业 / 离校 全闭环联动） =====
    var REL_CODE_MAP = {
      FATHER: '父亲', MOTHER: '母亲', GRANDMOTHER: '奶奶', GRANDFATHER: '爷爷',
      MATERNAL_GRANDMOTHER: '外婆', MATERNAL_GRANDFATHER: '外公', OTHER: '其他'
    };
    var STU_TYPE_MAP = {
      '2095322263862640641': '走读生', '2095322263862640642': '内宿生',
      '2095322263862640643': '外宿生', '2095322263862640644': '午托生',
      '2095322263862640645': '晚托生', '2095322263862640646': '午晚托',
      '2095322263862640647': '晚修生', '2095322263862640648': '其他'
    };
    function resolveSchoolYearName(startYear) {
      var sy = String(startYear || '2026').trim();
      var num = Number(sy);
      return !isNaN(num) && num > 2000 ? (num + '-' + (num + 1) + '学年') : (sy || '2026-2027学年');
    }
    if (p === '/api/scStudent/entranceYearOptions') {
      var activeSyNum = getActiveSchoolYearStart();
      var syNum = Number(b.schoolYearStartYear || activeSyNum) || activeSyNum;
      var egObj = findGrade(b.gradeId);
      var stdNo = Math.max(1, Number((egObj && egObj.standardNo) || 1) || 1);
      var calcEnt = String(syNum - (stdNo - 1));
      var existStu = b.studentId ? DB.students.find(function (s) { return String(s.id) === String(b.studentId); }) : null;
      var defEnt = (existStu && existStu.entranceYear) ? String(existStu.entranceYear) : calcEnt;
      var existEntNum = Number(defEnt) || activeSyNum;
      var hiY = Math.max(activeSyNum, syNum, existEntNum) + 2;
      var loY = Math.min(activeSyNum, syNum, existEntNum) - 8;
      var entOpts = [];
      for (var ey = hiY; ey >= loY; ey--) entOpts.push(String(ey));
      if (entOpts.indexOf(defEnt) < 0) entOpts.unshift(defEnt);
      return ok({ defaultEntranceYear: defEnt, options: entOpts });
    }
    if (p.indexOf('/api/scStudent/listByParentRegionId/') === 0) {
      var regMap = {
        '10000': [{ regionId: '540000', regionName: '西藏自治区' }, { regionId: '330000', regionName: '浙江省' }, { regionId: '440000', regionName: '广东省' }],
        '540000': [{ regionId: '540100', regionName: '拉萨市' }],
        '540100': [{ regionId: '540124', regionName: '曲水县' }, { regionId: '540102', regionName: '城关区' }],
        '330000': [{ regionId: '330100', regionName: '杭州市' }],
        '330100': [{ regionId: '330106', regionName: '西湖区' }, { regionId: '330108', regionName: '滨江区' }],
        '440000': [{ regionId: '440100', regionName: '广州市' }],
        '440100': [{ regionId: '440106', regionName: '天河区' }]
      };
      return ok(regMap[String(tailId)] || []);
    }
    if (p === '/api/scStudent/page') {
      var sList = filterList(DB.students, params, [
        { param: 'gradeId', field: 'gradeId', type: 'eq' },
        { param: 'classId', field: 'classId', type: 'eq' },
        { param: 'name', field: ['name', 'studentNo'], type: 'like' },
        { param: 'studentName', field: ['name', 'studentNo'], type: 'like' }
      ]);
      return ok(paginate(sList, params));
    }
    if (p.indexOf('/api/scStudent/detailById/') === 0) {
      var sd = DB.students.find(function (s) { return String(s.id) === String(tailId); }) || DB.students[0] || {};
      var sParents = DB.parents.filter(function (pr) { return String(pr.studentId) === String(sd.id); });
      return ok(Object.assign({}, sd, { parentList: sParents, parents: sParents }));
    }
    if (p === '/api/scStudent/add' || p === '/api/scStudent/save') {
      var stuName = String(b.name || '').trim();
      if (!stuName) return fail('学生姓名不能为空');
      if (!b.schoolYearStartYear) return fail('请选择归属学年');
      if (!b.gradeId || !b.classId) return fail('请选择所在年级与班级');
      var rawParents = Array.isArray(b.parentList) ? b.parentList : (Array.isArray(b.parents) ? b.parents : []);
      var plist = rawParents.filter(function (pr) {
        return pr && (String(pr.phone || '').trim() || String(pr.name || '').trim() || String(pr.relation || '').trim());
      });
      var seenStuPhones = {};
      for (var spi = 0; spi < plist.length; spi++) {
        var sph = String(plist[spi].phone || '').trim();
        if (!sph) return fail('请输入家长手机号');
        if (!/^1[3-9]\d{9}$/.test(sph)) return fail('请输入正确的手机号');
        if (seenStuPhones[sph]) return fail('家长手机号不能重复');
        seenStuPhones[sph] = true;
      }
      var gObj = findGrade(b.gradeId);
      var cObj = findClass(b.classId);
      var sy = String(b.schoolYearStartYear || '2026').trim();
      var syName = b.schoolYearName || resolveSchoolYearName(sy);
      var gLabel = gObj ? gObj.gradeName : (b.gradeName || '');
      var cLabel = cObj ? cObj.className : (b.className || '');
      var sameStudents = (DB.students || []).filter(function (s) {
        return String(s.name || '').trim() === stuName &&
          String(s.schoolYearStartYear || '2026').trim() === sy &&
          String(s.gradeId) === String(b.gradeId) &&
          String(s.classId) === String(b.classId);
      });
      if (sameStudents.length > 0) {
        var sameIds = {};
        sameStudents.forEach(function (s) { sameIds[String(s.id)] = true; });
        var existStuParentPhones = {};
        (DB.parents || []).forEach(function (pr) {
          if (sameIds[String(pr.studentId)] && pr.phone) {
            existStuParentPhones[String(pr.phone).trim()] = true;
          }
        });
        var hitExistPhone = plist.some(function (pr) {
          return existStuParentPhones[String(pr.phone || '').trim()];
        });
        if (hitExistPhone) {
          return fail('已存在相同的手机号，不能重复添加');
        }
        if (!b.confirmDuplicate) {
          var dupConfirmMsg = syName + gLabel + cLabel + '已有' + stuName + '同学，确认不是重复学生吗？确认后将新增一名新同学。如是同一学生，请在该学生记录行增加家长。';
          return {
            status: 200,
            body: JSON.stringify({
              code: 'DUPLICATE_STUDENT_CONFIRM',
              message: dupConfirmMsg,
              data: {
                schoolYearStartYear: sy,
                schoolYearName: syName,
                gradeName: gLabel,
                className: cLabel,
                studentName: stuName
              }
            })
          };
        }
      }
      var cleanStuPayload = Object.assign({}, b);
      delete cleanStuPayload.confirmDuplicate;
      if (!cleanStuPayload.id || !String(cleanStuPayload.id).trim()) delete cleanStuPayload.id;
      var newStu = Object.assign({
        id: nextId(), schoolId: '2094347208544206848',
        gradeName: gLabel,
        className: cLabel,
        sex: String(b.sex || '1'), entranceYear: b.entranceYear || sy,
        createTime: nowStr()
      }, cleanStuPayload, {
        name: stuName,
        gradeName: gLabel,
        className: cLabel,
        schoolYearStartYear: sy,
        schoolYearName: syName,
        studentTypeName: b.studentTypeName || STU_TYPE_MAP[String(b.studentTypeId || '')] || ''
      });
      DB.students.unshift(newStu);
      plist.forEach(function (pr) {
        if (pr && pr.phone) {
          var relCode = pr.relation || 'OTHER';
          DB.parents.unshift({
            id: nextId(), name: String(pr.name || '家长').trim(), phone: String(pr.phone).trim(),
            studentId: newStu.id, studentName: newStu.name,
            gradeId: newStu.gradeId, classId: newStu.classId,
            gradeName: newStu.gradeName, className: newStu.className,
            studentTypeName: newStu.studentTypeName || '',
            relation: relCode, relationName: pr.relationName || REL_CODE_MAP[relCode] || relCode || '其他',
            createTime: nowStr(), status: 'NO_BINDING', statusName: '待认领'
          });
        }
      });
      persistDB();
      return ok(newStu);
    }
    if (p === '/api/scStudent/updateById' || p === '/api/scStudent/edit') {
      var ts = DB.students.find(function (s) { return String(s.id) === String(b.id || tailId); });
      if (!ts) return fail('未找到该学生');
      if (b.name !== undefined && !String(b.name).trim()) return fail('学生姓名不能为空');
      var prevFixedSy = ts.schoolYearStartYear;
      var prevFixedSyName = ts.schoolYearName;
      var prevFixedGradeId = ts.gradeId;
      var prevFixedClassId = ts.classId;
      var prevEntranceYear = String(ts.entranceYear || '').trim();
      var editPatch = Object.assign({}, b);
      // 严禁在修改学生资料时放开修改归属学年与所在年级/班级（跨班/跨年级统一走转班或升班与毕业）
      delete editPatch.schoolYearStartYear;
      delete editPatch.schoolYearName;
      delete editPatch.gradeId;
      delete editPatch.classId;
      Object.assign(ts, editPatch);
      ts.schoolYearStartYear = prevFixedSy;
      if (prevFixedSyName) ts.schoolYearName = prevFixedSyName;
      ts.gradeId = prevFixedGradeId;
      ts.classId = prevFixedClassId;
      if (ts.entranceYear !== undefined && ts.entranceYear !== null) {
        ts.entranceYear = String(ts.entranceYear).replace(/级$/, '').trim();
      }
      if (b.studentTypeId !== undefined) ts.studentTypeName = STU_TYPE_MAP[String(b.studentTypeId || '')] || ts.studentTypeName || '';
      if (ts.entranceYear && ts.entranceYear !== prevEntranceYear) {
        appendOpLog('学生管理', ts.name, '修改学生资料：入学级由 ' + (prevEntranceYear ? prevEntranceYear + '级' : '--') + ' 调整为 ' + ts.entranceYear + '级（本学段内固定保留）');
      }
      persistDB();
      return ok(ts);
    }
    if (p.indexOf('/api/scStudent/deleteById/') === 0) {
      DB.students = DB.students.filter(function (s) { return String(s.id) !== String(tailId); });
      DB.parents = DB.parents.filter(function (pr) { return String(pr.studentId) !== String(tailId); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scStudent/classTransferStudent') {
      var ids = b.students || b.studentIds || b.ids || (b.studentId ? [b.studentId] : (b.id ? [b.id] : []));
      if (!Array.isArray(ids) || !ids.length) return fail('请选择需要转班的学生');
      var tg2 = findGrade(b.targetGradeId || b.gradeId);
      var tc2 = findClass(b.targetClassId || b.classId);
      if (!tg2 || !tc2) return fail('请选择目标年级与目标班级');
      var tgtInfo = resolveGradeStageInfo(tg2);
      var tgtGradeLabel = tg2.gradeName || tg2.name || tg2.gradeTypeName || '';
      var movedNames = [];
      var logSummaries = [];
      ids.forEach(function (sid) {
        var st = DB.students.find(function (s) { return String(s.id) === String(sid); });
        if (st) {
          var oldText = (st.gradeName || '') + ' ' + (st.className || '');
          var srcGradeObj = findGrade(st.gradeId) || findGrade(st.gradeName);
          var srcInfo = resolveGradeStageInfo(srcGradeObj || { educationSection: st.educationSection, gradeName: st.gradeName });
          var oldEntrance = String(st.entranceYear || '').trim();
          var isCrossStage = Boolean(srcInfo.section && tgtInfo.section && srcInfo.section !== tgtInfo.section);
          var activeSyForTransfer = getActiveSchoolYearStart();
          var nextEntrance = isCrossStage ? calcEntranceYearForGrade(tg2, activeSyForTransfer) : oldEntrance;
          st.gradeId = tg2.id;
          st.gradeName = tgtGradeLabel;
          st.classId = tc2.id;
          st.className = tc2.className;
          st.educationSection = tgtInfo.section || st.educationSection;
          if (nextEntrance) st.entranceYear = nextEntrance;
          DB.parents.forEach(function (pr) {
            if (String(pr.studentId) === String(st.id)) {
              pr.gradeId = tg2.id;
              pr.gradeName = tgtGradeLabel;
              pr.classId = tc2.id;
              pr.className = tc2.className;
            }
          });
          var cohortNote = isCrossStage
            ? ('跨学段（' + (srcInfo.sectionName || srcInfo.section) + '→' + (tgtInfo.sectionName || tgtInfo.section) + '），入学级由' + (oldEntrance ? oldEntrance + '级' : '--') + '自动重算为' + st.entranceYear + '级')
            : ('同学段转班，入学级保持' + (st.entranceYear ? st.entranceYear + '级' : '--') + '不变');
          movedNames.push(st.name);
          logSummaries.push(st.name + '：' + oldText + ' → ' + tgtGradeLabel + ' ' + tc2.className + '（' + cohortNote + '）');
          DB.changeLogs.unshift({
            id: nextId(),
            studentId: String(st.id),
            studentName: st.name,
            gender: String(st.sex) === '2' ? '女' : '男',
            effectiveDate: todayStr(),
            beforeAcademicYear: String(activeSyForTransfer),
            afterAcademicYear: String(activeSyForTransfer),
            changeType: 'TRANSFER',
            changeTypeText: '转班',
            beforeClassText: oldText,
            afterClassText: tgtGradeLabel + ' ' + tc2.className,
            beforeEntranceYear: oldEntrance,
            afterEntranceYear: st.entranceYear,
            crossStage: isCrossStage,
            note: cohortNote,
            sourceText: '学生管理'
          });
        }
      });
      if (movedNames.length) {
        var opObj = movedNames.length === 1 ? movedNames[0] : (movedNames[0] + '等' + movedNames.length + '人');
        appendOpLog('学生转班', opObj, logSummaries.join('；'));
      }
      persistDB();
      return ok(true);
    }
    if (p.indexOf('/api/scStudent/graduateDialog/') === 0) {
      var curSyStart = getActiveSchoolYearStart();
      return ok({
        defaultSchoolYearStartYear: String(curSyStart),
        graduateYearOptions: [
          { graduateYearText: String(curSyStart + 1) + '届', optionTypeName: '当前学年', schoolYearStartYear: String(curSyStart) },
          { graduateYearText: String(curSyStart) + '届', optionTypeName: '上一学年', schoolYearStartYear: String(curSyStart - 1) }
        ]
      });
    }
    if (p === '/api/scStudent/graduateYearOptions') {
      var gYearsSet = {};
      var curSyY = getActiveSchoolYearStart();
      [String(curSyY + 1), String(curSyY), String(curSyY - 1)].forEach(function (y) { gYearsSet[y] = true; });
      (DB.graduates || []).forEach(function (g) { if (g.graduateYear) gYearsSet[String(g.graduateYear).replace('届', '')] = true; });
      return ok(Object.keys(gYearsSet).sort().reverse());
    }
    if (p === '/api/scStudent/leaveSchool') {
      var lIds = b.students || b.studentIds || b.ids || (b.studentId ? [b.studentId] : (b.id ? [b.id] : []));
      var offTime = (b.offTime || b.leaveDate || todayStr()) + (String(b.offTime || '').length <= 10 ? ' 00:00:00' : '');
      var activeSyLeave = String(getActiveSchoolYearStart());
      var leftNames = [];
      lIds.forEach(function (sid) {
        var idx = DB.students.findIndex(function (s) { return String(s.id) === String(sid); });
        if (idx >= 0) {
          var st = DB.students.splice(idx, 1)[0];
          var lSrcG = findGrade(st.gradeId) || findGrade(st.gradeName);
          var lSrcInfo = resolveGradeStageInfo(lSrcG || { educationSection: st.educationSection, gradeName: st.gradeName });
          var keptEnt = String(st.entranceYear || '').trim();
          DB.leaves.unshift({
            id: st.id, studentId: st.id, studentName: st.name, type: 'LEAVE',
            oldGradeId: st.gradeId, oldGradeName: st.gradeName, oldClassId: st.classId, oldClassName: st.className,
            oldEducationSection: lSrcInfo.section || st.educationSection || '',
            entranceYear: keptEnt || '2024', offTime: offTime, sex: st.sex || '1',
            graduateId: nextId(), graduateStatus: 'VALID',
            _studentSnap: JSON.parse(JSON.stringify(st))
          });
          leftNames.push(st.name);
          DB.changeLogs.unshift({
            id: nextId(),
            studentId: String(st.id),
            studentName: st.name,
            gender: String(st.sex) === '2' ? '女' : '男',
            effectiveDate: String(offTime).slice(0, 10) || todayStr(),
            beforeAcademicYear: activeSyLeave,
            afterAcademicYear: '',
            changeType: 'LEAVE',
            changeTypeText: '离校',
            beforeClassText: (st.gradeName || '') + ' ' + (st.className || ''),
            afterClassText: '已离校',
            beforeEntranceYear: keptEnt,
            afterEntranceYear: keptEnt,
            crossStage: false,
            note: '办理离校，保留原入学级' + (keptEnt ? keptEnt + '级' : '--') + '不变',
            sourceText: '学生管理'
          });
        }
      });
      if (leftNames.length) {
        appendOpLog('办理离校', leftNames.length === 1 ? leftNames[0] : (leftNames[0] + '等' + leftNames.length + '人'), '办理学生离校并移入离校名单（离校日期：' + String(offTime).slice(0, 10) + '，保留原入学级不变）');
      }
      persistDB();
      return ok(true);
    }
    if (p === '/api/scStudent/graduateSchool') {
      var gIds = b.students || b.studentIds || b.ids || (b.studentId ? [b.studentId] : (b.id ? [b.id] : []));
      var gy = b.graduateYear ? String(b.graduateYear).replace('届', '') : String((Number(b.schoolYearStartYear || getActiveSchoolYearStart()) || 2026) + 1);
      var activeSyGrad = String(getActiveSchoolYearStart());
      var gradNames = [];
      gIds.forEach(function (sid) {
        var idx = DB.students.findIndex(function (s) { return String(s.id) === String(sid); });
        if (idx >= 0) {
          var st = DB.students.splice(idx, 1)[0];
          var gSrcG = findGrade(st.gradeId) || findGrade(st.gradeName);
          var gSrcInfo = resolveGradeStageInfo(gSrcG || { educationSection: st.educationSection, gradeName: st.gradeName });
          var keptGradEnt = String(st.entranceYear || '').trim();
          DB.graduates.unshift({
            id: st.id, studentId: st.id, studentName: st.name, type: 'GRADUATE',
            oldGradeId: st.gradeId, oldGradeName: st.gradeName, oldClassId: st.classId, oldClassName: st.className,
            oldEducationSection: gSrcInfo.section || st.educationSection || '',
            graduateGradeName: st.gradeName, entranceYear: keptGradEnt || '2020', graduateYear: gy,
            offTime: nowStr(), createTime: nowStr(), sex: st.sex || '1',
            graduateId: nextId(), graduateStatus: 'VALID',
            _studentSnap: JSON.parse(JSON.stringify(st))
          });
          gradNames.push(st.name);
          DB.changeLogs.unshift({
            id: nextId(),
            studentId: String(st.id),
            studentName: st.name,
            gender: String(st.sex) === '2' ? '女' : '男',
            effectiveDate: todayStr(),
            beforeAcademicYear: activeSyGrad,
            afterAcademicYear: '',
            changeType: 'GRADUATE',
            changeTypeText: '毕业',
            beforeClassText: (st.gradeName || '') + ' ' + (st.className || ''),
            afterClassText: '已毕业（' + gy + '届）',
            beforeEntranceYear: keptGradEnt,
            afterEntranceYear: keptGradEnt,
            crossStage: false,
            note: '办理毕业（' + gy + '届），保留毕业前入学级' + (keptGradEnt ? keptGradEnt + '级' : '--') + '不变',
            sourceText: '学生管理'
          });
        }
      });
      if (gradNames.length) {
        appendOpLog('办理毕业', gradNames.length === 1 ? gradNames[0] : (gradNames[0] + '等' + gradNames.length + '人'), '办理学生毕业并生成 ' + gy + '届 毕业档案（保留原入学级不变）');
      }
      persistDB();
      return ok(true);
    }
    if (p === '/api/scStudent/restoreStudent') {
      var rid = String(b.studentId || b.id || b.graduateId || '');
      var isFromGrad = true;
      var gi = DB.graduates.findIndex(function (x) { return String(x.id) === rid || String(x.graduateId) === rid || String(x.studentId) === rid; });
      var rec = null;
      if (gi >= 0) {
        rec = DB.graduates.splice(gi, 1)[0];
      } else {
        var li = DB.leaves.findIndex(function (x) { return String(x.id) === rid || String(x.graduateId) === rid || String(x.studentId) === rid; });
        if (li >= 0) {
          isFromGrad = false;
          rec = DB.leaves.splice(li, 1)[0];
        }
      }
      if (!rec) return fail('未找到待还原的学生记录');
      var rTargetG = findGrade(b.gradeId || rec.oldGradeId) || DB.grades[0];
      var rTargetC = findClass(b.classId || rec.oldClassId, rTargetG && rTargetG.id) || findClass(b.classId || rec.oldClassId) || DB.classes.find(function (c) { return rTargetG && String(c.gradeId) === String(rTargetG.id); }) || DB.classes[0];
      var rTgtInfo = resolveGradeStageInfo(rTargetG);
      var rSrcGObj = findGrade(rec.oldGradeId) || findGrade(rec.graduateGradeName) || findGrade(rec.oldGradeName);
      var rSrcInfo = resolveGradeStageInfo(rSrcGObj || {
        educationSection: rec.oldEducationSection || (rec._studentSnap && rec._studentSnap.educationSection) || '',
        gradeName: rec.graduateGradeName || rec.oldGradeName || (rec._studentSnap && rec._studentSnap.gradeName) || ''
      });
      var prevEntrance = String(rec.entranceYear || (rec._studentSnap && rec._studentSnap.entranceYear) || '').trim();
      var rIsCrossStage = Boolean(rSrcInfo.section && rTgtInfo.section && rSrcInfo.section !== rTgtInfo.section);
      var finalEntrance = rIsCrossStage
        ? calcEntranceYearForGrade(rTargetG, getActiveSchoolYearStart())
        : (prevEntrance || calcEntranceYearForGrade(rTargetG, getActiveSchoolYearStart()));
      var rGradeLabel = (rTargetG && (rTargetG.gradeName || rTargetG.name || rTargetG.gradeTypeName)) || '';
      var rClassLabel = (rTargetC && rTargetC.className) || '';
      var baseSnap = rec._studentSnap || {};
      var restoredStu = Object.assign({}, baseSnap, {
        id: rec.studentId || rec.id,
        name: rec.studentName || baseSnap.name || '',
        sex: rec.sex || baseSnap.sex || '1',
        gradeId: rTargetG ? rTargetG.id : rec.oldGradeId,
        gradeName: rGradeLabel || rec.oldGradeName || '',
        classId: rTargetC ? rTargetC.id : rec.oldClassId,
        className: rClassLabel || rec.oldClassName || '',
        educationSection: rTgtInfo.section || baseSnap.educationSection || '',
        entranceYear: finalEntrance,
        studentTypeName: baseSnap.studentTypeName || '走读生',
        createTime: baseSnap.createTime || nowStr()
      });
      DB.students.unshift(restoredStu);
      DB.parents.forEach(function (pr) {
        if (String(pr.studentId) === String(restoredStu.id)) {
          pr.gradeId = restoredStu.gradeId;
          pr.gradeName = restoredStu.gradeName;
          pr.classId = restoredStu.classId;
          pr.className = restoredStu.className;
        }
      });
      var rFromLabel = (rec.graduateGradeName || rec.oldGradeName || '原年级') + (rec.oldClassName ? (' ' + rec.oldClassName) : '');
      var rCohortMsg = rIsCrossStage
        ? ('跨学段还原（' + (rSrcInfo.sectionName || rSrcInfo.section) + '→' + (rTgtInfo.sectionName || rTgtInfo.section) + '），入学级由' + (prevEntrance ? prevEntrance + '级' : '--') + '自动重算为' + finalEntrance + '级')
        : ('同学段还原，保持原入学级' + (finalEntrance ? finalEntrance + '级' : '--') + '不变');
      DB.changeLogs.unshift({
        id: nextId(),
        studentId: String(restoredStu.id),
        studentName: restoredStu.name,
        gender: String(restoredStu.sex) === '2' ? '女' : '男',
        effectiveDate: todayStr(),
        beforeAcademicYear: '',
        afterAcademicYear: String(getActiveSchoolYearStart()),
        changeType: isFromGrad ? 'REVOKE_GRADUATE' : 'RESTORE_LEAVE',
        changeTypeText: isFromGrad ? '撤销毕业' : '恢复在读',
        beforeClassText: (isFromGrad ? '已毕业（原' : '已离校（原') + rFromLabel + '）',
        afterClassText: restoredStu.gradeName + ' ' + restoredStu.className,
        beforeEntranceYear: prevEntrance,
        afterEntranceYear: finalEntrance,
        crossStage: rIsCrossStage,
        note: rCohortMsg,
        sourceText: '学生管理'
      });
      appendOpLog('还原学生', restoredStu.name, (isFromGrad ? '毕业还原' : '离校还原') + '至 ' + restoredStu.gradeName + restoredStu.className + '（' + rCohortMsg + '）');
      persistDB();
      return ok(restoredStu);
    }
    if (p === '/api/scStudent/graduateStudentPage') {
      var gl = filterList(DB.graduates, params, [
        { param: 'studentName', field: 'studentName', type: 'like' },
        { param: 'name', field: 'studentName', type: 'like' },
        { param: 'graduateYear', field: 'graduateYear', type: 'eq' }
      ]);
      return ok(paginate(gl, params));
    }
    if (p === '/api/scStudent/leaveStudentPage') {
      var ll = filterList(DB.leaves, params, [
        { param: 'studentName', field: 'studentName', type: 'like' },
        { param: 'name', field: 'studentName', type: 'like' }
      ]);
      if (params.startDate) {
        ll = ll.filter(function (x) { return String(x.offTime || '').slice(0, 10) >= String(params.startDate).slice(0, 10); });
      }
      if (params.endDate) {
        ll = ll.filter(function (x) { return String(x.offTime || '').slice(0, 10) <= String(params.endDate).slice(0, 10); });
      }
      return ok(paginate(ll, params));
    }
    if (p === '/api/scStudent/approvePage') {
      var al = filterList(DB.studentApproves, params, [
        { param: 'gradeId', field: 'gradeId', type: 'eq' },
        { param: 'classId', field: 'classId', type: 'eq' },
        { param: 'approveStatus', field: 'approveStatus', type: 'eq' },
        { param: 'name', field: 'name', type: 'like' },
        { param: 'studentName', field: 'name', type: 'like' }
      ]);
      return ok(paginate(al, params));
    }
    if (p.indexOf('/api/scStudent/detailApproveById/') === 0) {
      var apd = DB.studentApproves.find(function (x) { return String(x.id) === String(tailId); }) || DB.studentApproves[0] || {};
      return ok(apd);
    }
    if (p === '/api/scStudent/downloadStudentImportTemplate') {
      var tplBlob = buildOriginalStudentTemplateBlob();
      return { status: 200, body: '', blob: tplBlob, contentType: XLSX_MIME };
    }
    if (p.indexOf('/api/scStudent/importExcelError') === 0) {
      var errKey = p.replace('/api/scStudent/importExcelError', '').replace(/^\//, '');
      var errRows = STUDENT_IMPORT_ERROR_STORE[errKey] || STUDENT_IMPORT_ERROR_STORE.__latest__ || [];
      var errBlob = buildStudentImportXlsx(errRows, true);
      return { status: 200, body: '', blob: errBlob, contentType: XLSX_MIME };
    }
    if (p === '/api/scStudent/checkStudent') {
      var ap = DB.studentApproves.find(function (x) { return String(x.id) === String(b.id || b.studentId); });
      if (!ap) return fail('未找到审核记录');
      var isPass = (b.approveStatus === 'PASS' || b.status === 'PASS' || b.pass === true || String(b.approveStatus) === '1');
      ap.approveStatus = isPass ? 'PASS' : 'REJECT';
      ap.approveStatusName = isPass ? '已通过' : '已拒绝';
      ap.auditTime = nowStr();
      ap.auditUserName = DB.userInfo.realName || '王校长';
      if (isPass && !DB.students.some(function (s) { return String(s.id) === String(ap.id); })) {
        DB.students.unshift(Object.assign({}, ap, { createTime: nowStr() }));
      }
      persistDB();
      return ok(ap);
    }

    // ===== 家长管理 =====
    if (p === '/api/scParent/page') {
      var pList = filterList(DB.parents, params, [
        { param: 'gradeId', field: 'gradeId', type: 'eq' },
        { param: 'classId', field: 'classId', type: 'eq' },
        { param: 'studentName', field: 'studentName', type: 'like' },
        { param: 'phone', field: 'phone', type: 'like' },
        { param: 'status', field: 'status', type: 'eq' }
      ]);
      return ok(paginate(pList, params));
    }
    if (p.indexOf('/api/scParent/detailById/') === 0) {
      return ok(DB.parents.find(function (x) { return String(x.id) === String(tailId); }) || DB.parents[0] || {});
    }
    if (p === '/api/scParent/add') {
      var incomingParents = Array.isArray(b.parents) && b.parents.length
        ? b.parents
        : [{ relation: b.relation, relationName: b.relationName, name: b.name, phone: b.phone }];
      var seenAddPhones = {};
      for (var api = 0; api < incomingParents.length; api++) {
        var pItem = incomingParents[api] || {};
        var pName = String(pItem.name || '').trim();
        var pPhone = String(pItem.phone || '').trim();
        if (!pName) return fail('家长姓名不能为空');
        if (!/^1[3-9]\d{9}$/.test(pPhone)) return fail('请输入正确的手机号');
        if (seenAddPhones[pPhone]) return fail('家长手机号不能重复');
        seenAddPhones[pPhone] = true;
      }
      var stuForP = DB.students.find(function (s) { return String(s.id) === String(b.studentId); });
      var existForStu = DB.parents.filter(function (pr) { return String(pr.studentId) === String(b.studentId); });
      for (var epi = 0; epi < incomingParents.length; epi++) {
        var chkPhone = String(incomingParents[epi].phone || '').trim();
        if (existForStu.some(function (ep) { return String(ep.phone || '').trim() === chkPhone; })) {
          return fail('已存在相同的手机号，不能重复添加');
        }
      }
      if (existForStu.length + incomingParents.length > 6) return fail('每位学生最多绑定 6 位家长');
      var addedList = [];
      incomingParents.forEach(function (pItem) {
        var relCode = pItem.relation || 'OTHER';
        var np = {
          id: nextId(), name: String(pItem.name).trim(), phone: String(pItem.phone).trim(),
          studentId: b.studentId, studentName: stuForP ? stuForP.name : (b.name || b.studentName || ''),
          gradeId: stuForP ? stuForP.gradeId : b.gradeId, classId: stuForP ? stuForP.classId : b.classId,
          gradeName: stuForP ? stuForP.gradeName : '', className: stuForP ? stuForP.className : '',
          studentTypeName: stuForP ? (stuForP.studentTypeName || '') : '',
          relation: relCode, relationName: pItem.relationName || REL_CODE_MAP[relCode] || relCode || '其他',
          createTime: nowStr(), status: 'NO_BINDING', statusName: '待认领'
        };
        DB.parents.unshift(np);
        addedList.push(np);
      });
      persistDB();
      return ok(addedList.length === 1 ? addedList[0] : addedList);
    }
    if (p === '/api/scParent/updateById') {
      var tp = DB.parents.find(function (x) { return String(x.id) === String(b.id); });
      if (!tp) return fail('未找到家长记录');
      if (b.phone !== undefined) {
        var nextPh = String(b.phone).trim();
        if (!/^1[3-9]\d{9}$/.test(nextPh)) return fail('请输入正确的手机号');
        var dupPeer = DB.parents.some(function (pr) {
          return String(pr.studentId) === String(tp.studentId) &&
            String(pr.id) !== String(tp.id) &&
            String(pr.phone || '').trim() === nextPh;
        });
        if (dupPeer) return fail('已存在相同的手机号，不能重复添加');
        if (nextPh !== String(tp.phone || '').trim()) {
          tp.status = 'NO_BINDING';
          tp.statusName = '待认领';
        }
      }
      Object.assign(tp, b);
      if (b.relation) tp.relationName = REL_CODE_MAP[b.relation] || b.relationName || tp.relationName;
      persistDB();
      return ok(tp);
    }
    if (p === '/api/scParent/verifiedParent') {
      var vp = DB.parents.find(function (x) { return String(x.id) === String(b.id || b.parentId); });
      if (vp) { vp.status = 'BINDING'; vp.statusName = '已认领'; persistDB(); }
      return ok(true);
    }
    if (p.indexOf('/api/scParent/deleteById/') === 0) {
      var dp = DB.parents.find(function (x) { return String(x.id) === String(tailId); });
      if (dp) {
        var peers = DB.parents.filter(function (x) { return String(x.studentId) === String(dp.studentId); });
        if (peers.length <= 1) return fail('每位学生至少保留 1 位家长，无法删除');
        DB.parents = DB.parents.filter(function (x) { return String(x.id) !== String(tailId); });
        persistDB();
      }
      return ok(true);
    }

    // ===== 5. 教师管理 =====
    if (p === '/api/scTeacher/page') {
      var tList = filterList(DB.teachers, params, [
        { param: 'status', field: 'status', type: 'eq' },
        { param: 'auditStatus', field: 'auditStatus', type: 'eq' },
        { param: 'name', field: ['name', 'phone'], type: 'like' },
        { param: 'keyword', field: ['name', 'phone'], type: 'like' }
      ]);
      return ok(paginate(tList, params));
    }
    if (p.indexOf('/api/scTeacher/detailById/') === 0) {
      return ok(DB.teachers.find(function (t) { return String(t.id) === String(tailId); }) || DB.teachers[0] || {});
    }
    if (p === '/api/scTeacher/add' || p === '/api/scTeacher/save') {
      if (!String(b.name || '').trim()) return fail('教师姓名不能为空');
      if (!/^1\d{10}$/.test(String(b.phone || '').trim())) return fail('请输入正确的11位手机号');
      var nt = Object.assign({
        id: nextId(), schoolId: '2094347208544206848', status: 'ON_JOB', statusName: '在职',
        auditStatus: 'PASS', genderName: b.gender === 'FEMALE' ? '女' : '男', registerTime: nowStr()
      }, b);
      DB.teachers.unshift(nt);
      persistDB();
      return ok(nt);
    }
    if (p === '/api/scTeacher/updateById' || p === '/api/scTeacher/edit') {
      var tt = DB.teachers.find(function (t) { return String(t.id) === String(b.id || tailId); });
      if (!tt) return fail('未找到教师记录');
      if (b.phone !== undefined && !/^1\d{10}$/.test(String(b.phone).trim())) return fail('请输入正确的11位手机号');
      Object.assign(tt, b);
      if (b.status) tt.statusName = (b.status === 'ON_JOB' ? '在职' : '离职');
      if (b.gender) tt.genderName = (b.gender === 'FEMALE' ? '女' : '男');
      persistDB();
      return ok(tt);
    }
    if (p === '/api/scTeacher/auditTeacher') {
      var at = DB.teachers.find(function (t) { return String(t.id) === String(b.id || b.teacherId); });
      if (at) {
        var passT = (b.auditStatus === 'PASS' || b.pass === true);
        at.auditStatus = passT ? 'PASS' : 'REJECT';
        at.auditStatusName = passT ? '已通过' : '已拒绝';
        at.auditTime = nowStr();
        at.auditUserName = DB.userInfo.realName || '王校长';
        if (b.auditReason) at.auditReason = b.auditReason;
        persistDB();
      }
      return ok(true);
    }
    if (p.indexOf('/api/scTeacher/deleteById/') === 0) {
      DB.teachers = DB.teachers.filter(function (t) { return String(t.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }

    // ===== 6. 职务管理 =====
    if (p === '/api/scPosition/page') {
      var poList = filterList(DB.positions, params, [
        { param: 'name', field: 'name', type: 'like' },
        { param: 'status', field: 'status', type: 'eq' },
        { param: 'scopeMode', field: 'scopeMode', type: 'eq' }
      ]);
      return ok(paginate(poList, params));
    }
    if (p === '/api/scPosition/summary') return ok(calcPositionSummary());
    if (p.indexOf('/api/scPosition/detailById/') === 0) {
      return ok(DB.positions.find(function (x) { return String(x.id) === String(tailId); }) || DB.positions[0] || {});
    }
    if (p === '/api/scPosition/add') {
      if (!String(b.name || '').trim()) return fail('职务名称不能为空');
      var npo = Object.assign({ id: nextId(), schoolId: '2094347208544206848', status: 'ENABLE', kind: 'CUSTOM', memberCount: '0', permissionCount: String((b.permissionIds || []).length), permissionModuleNames: [] }, b);
      DB.positions.unshift(npo);
      persistDB();
      return ok(npo);
    }
    if (p === '/api/scPosition/updateById') {
      var tpo = DB.positions.find(function (x) { return String(x.id) === String(b.id); });
      if (!tpo) return fail('未找到职务');
      Object.assign(tpo, b);
      persistDB();
      return ok(tpo);
    }
    if (/^\/api\/scPosition\/[^/]+\/status$/.test(p)) {
      var pid = p.split('/')[3];
      var spo = DB.positions.find(function (x) { return String(x.id) === String(pid); });
      if (spo) { spo.status = b.status || (spo.status === 'ENABLE' ? 'DISABLE' : 'ENABLE'); persistDB(); }
      return ok(spo || true);
    }
    if (p.indexOf('/api/scPosition/deleteById/') === 0) {
      DB.positions = DB.positions.filter(function (x) { return String(x.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }

    // ===== 7. 考勤管理（请假 / 班次 / 排班 / 特殊日期 / 接送 / 放学码） =====
    if (p === '/api/leaveOff/kpi') return ok(calcLeaveKpi());
    if (p === '/api/leaveOff/page') {
      var lo = filterList(DB.leaveOffs, params, [
        { param: 'childName', field: 'childName', type: 'like' },
        { param: 'studentName', field: 'childName', type: 'like' },
        { param: 'status', field: 'status', type: 'eq' },
        { param: 'leaveType', field: 'leaveType', type: 'eq' }
      ]);
      return ok(paginate(lo, params));
    }
    if (p.indexOf('/api/leaveOff/detailById/') === 0) {
      return ok(DB.leaveOffs.find(function (x) { return String(x.id) === String(tailId); }) || DB.leaveOffs[0] || {});
    }
    if (p.indexOf('/api/leaveOff/') === 0 && /approve|audit|pass|reject|release|confirm|cancel/i.test(p)) {
      var lid = b.id || b.leaveId || tailId;
      var lvObj = DB.leaveOffs.find(function (x) { return String(x.id) === String(lid); });
      if (lvObj) {
        if (/reject|cancel/i.test(p)) { lvObj.status = 'REJECT'; lvObj.statusName = '已驳回'; }
        else if (/release|confirm/i.test(p)) { lvObj.status = 'RELEASED'; lvObj.statusName = '已销假'; lvObj.actualEndTime = nowStr(); }
        else { lvObj.status = 'LEAVING'; lvObj.statusName = '请假中'; }
        persistDB();
      }
      return ok(lvObj || true);
    }
    if (p === '/api/attendanceSchedule/shiftOptions') return ok(DB.shifts);
    if (p === '/api/attendanceShift/page') return ok(paginate(DB.shifts, params));
    if (p.indexOf('/api/attendanceShift/detailById/') === 0) {
      var shFound = DB.shifts.find(function (x) { return String(x.id) === String(tailId); }) || DB.shifts[1] || DB.shifts[0] || {};
      var shCopy = JSON.parse(JSON.stringify(shFound));
      shCopy.periods = (shCopy.periods || []).map(function (pr) {
        return Object.assign({}, pr, {
          enterStart: pr.enterStart || pr.entryWindowStart || '',
          leaveStart: pr.leaveStart || pr.exitWindowStart || '',
          entryWindowStart: pr.entryWindowStart || pr.enterStart || '',
          exitWindowStart: pr.exitWindowStart || pr.leaveStart || ''
        });
      });
      return ok(shCopy);
    }
    if (p === '/api/attendanceShift/add' || p === '/api/attendanceShift/save') {
      if (!String(b.shiftName || '').trim()) return fail('班次名称不能为空');
      var normAddPeriods = (b.periods || []).map(function (pr, idx) {
        return Object.assign({}, pr, {
          id: pr.id || nextId(),
          periodNo: String(pr.periodNo || (idx + 1)),
          entryWindowStart: pr.enterStart || pr.entryWindowStart || '',
          exitWindowStart: pr.leaveStart || pr.exitWindowStart || ''
        });
      });
      var ns = Object.assign({
        id: nextId(),
        shiftCode: 'SHIFT_' + Date.now().toString(36).toUpperCase(),
        versionStatus: 'ACTIVE',
        revisionNo: '1',
        effectiveStartDate: todayStr(),
        effectiveEndDate: '9999-12-31'
      }, b, {
        periodCount: String(normAddPeriods.length),
        periods: normAddPeriods
      });
      DB.shifts.unshift(ns);
      persistDB();
      return ok(ns);
    }
    if (p === '/api/attendanceShift/updateById') {
      var ts2 = DB.shifts.find(function (x) { return String(x.id) === String(b.id); });
      if (ts2) {
        var normUpdPeriods = (b.periods || ts2.periods || []).map(function (pr, idx) {
          return Object.assign({}, pr, {
            id: pr.id || nextId(),
            periodNo: String(pr.periodNo || (idx + 1)),
            entryWindowStart: pr.enterStart || pr.entryWindowStart || '',
            exitWindowStart: pr.leaveStart || pr.exitWindowStart || ''
          });
        });
        Object.assign(ts2, b, {
          periodCount: String(normUpdPeriods.length),
          periods: normUpdPeriods
        });
        persistDB();
      }
      return ok(ts2 || true);
    }
    if (p.indexOf('/api/attendanceShift/deleteById/') === 0) {
      DB.shifts = DB.shifts.filter(function (x) { return String(x.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/attendanceSchedule/page') return ok(paginate(DB.schedules, params));
    if (p === '/api/attendanceSchedule/add') {
      var nsc = Object.assign({ id: nextId(), createTime: nowStr() }, b);
      DB.schedules.unshift(nsc);
      persistDB();
      return ok(nsc);
    }
    if (p === '/api/attendanceSchedule/updateById') {
      var tsc = DB.schedules.find(function (x) { return String(x.id) === String(b.id); });
      if (tsc) { Object.assign(tsc, b); persistDB(); }
      return ok(tsc || true);
    }
    if (p.indexOf('/api/attendanceSchedule/deleteById/') === 0) {
      DB.schedules = DB.schedules.filter(function (x) { return String(x.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/attendanceSpecialDay/page') return ok(paginate(DB.specialDays, params));
    if (p === '/api/attendanceSpecialDay/add' || p === '/api/attendanceSpecialDay/save') {
      var nsd = Object.assign({ id: nextId(), createTime: nowStr() }, b);
      DB.specialDays.unshift(nsd);
      persistDB();
      return ok(nsd);
    }
    if (p.indexOf('/api/attendanceSpecialDay/deleteById/') === 0) {
      DB.specialDays = DB.specialDays.filter(function (x) { return String(x.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/deviceManage/getDeviceInfoList') {
      ensurePhase2ExitData();
      var devCond = Object.assign({}, params, b.condition || {});
      var devFiltered = filterList(DB.devices, devCond, [
        { param: 'deviceCode', field: ['deviceCode', 'deviceName', 'linkageGroupName', 'installationLocation'], type: 'like' }
      ]);
      return ok(paginate(devFiltered, params));
    }
    if (p === '/api/pickupSetting/exitContext') {
      ensurePhase2ExitData();
      var exits = buildAvailableDismissalExits(DB.devices);
      var gradeGroups = getActiveGradesAndClassesForExit();
      return ok({
        exits: exits,
        gradeGroups: gradeGroups,
        classExitBindings: DB.pickupSetting.classExitBindings || {},
        classExitSnapshots: DB.pickupSetting.classExitSnapshots || {},
        exitKeyLabels: DB.pickupSetting.exitKeyLabels || {},
        fallbackExitKey: 'ALL_EXITS'
      });
    }
    if (p === '/api/pickupSetting/detail') {
      ensurePhase2ExitData();
      return ok(Object.assign({}, DB.pickupSetting, {
        exits: buildAvailableDismissalExits(DB.devices),
        gradeGroups: getActiveGradesAndClassesForExit()
      }));
    }
    if (p === '/api/pickupSetting/save') {
      ensurePhase2ExitData();
      var availExits = buildAvailableDismissalExits(DB.devices);
      var exitLabelMap = {};
      availExits.forEach(function (ex) { exitLabelMap[ex.exitKey] = ex.label; });
      var nextPayload = Object.assign({}, b);
      delete nextPayload.exits;
      delete nextPayload.gradeGroups;
      var activeGroups = getActiveGradesAndClassesForExit();
      var rawSubmitted = (nextPayload.classExitBindings && typeof nextPayload.classExitBindings === 'object')
        ? nextPayload.classExitBindings
        : (DB.pickupSetting.classExitBindings || {});
      var normBindings = {};
      Object.keys(rawSubmitted).forEach(function (cid) {
        normBindings[cid] = normExitKeyArray(rawSubmitted[cid]);
      });
      if (availExits.length > 0) {
        var missingCnt = 0, invalidCnt = 0;
        activeGroups.forEach(function (gg) {
          (gg.classes || []).forEach(function (cls) {
            var arr = normBindings[cls.classId] || [];
            if (!arr.length) missingCnt++;
            else if (arr.some(function (k) { return !exitLabelMap[k]; })) invalidCnt++;
          });
        });
        if (missingCnt > 0 || invalidCnt > 0) {
          return fail('请完成全部班级的放学出口设置后再保存');
        }
      }
      var nextSnaps = Object.assign({}, DB.pickupSetting.classExitSnapshots || {});
      var nextKeyLabels = Object.assign({}, DB.pickupSetting.exitKeyLabels || {}, exitLabelMap);
      Object.keys(normBindings).forEach(function (cid) {
        var arr = normBindings[cid];
        if (arr && arr.length) {
          nextSnaps[cid] = arr.map(function (k) { return nextKeyLabels[k] || k.replace('::', ' - '); }).join('、');
        } else {
          delete nextSnaps[cid];
        }
      });
      nextPayload.classExitBindings = normBindings;
      nextPayload.classExitSnapshots = nextSnaps;
      nextPayload.exitKeyLabels = nextKeyLabels;
      nextPayload.fallbackExitKey = 'ALL_EXITS';
      nextPayload.fallbackExitSnapshot = '';
      nextPayload._exitSchemaVersion = 3;
      DB.pickupSetting = Object.assign({}, DB.pickupSetting, nextPayload);
      persistDB();
      return ok(DB.pickupSetting);
    }
    if (p === '/api/scFinishSchoolQrCode/getQrCodeList') return ok(DB.qrCodes);
    if (p === '/api/scFinishSchoolRecord/page') {
      if (!Array.isArray(DB.finishRecords)) DB.finishRecords = snapRecords('POST|/api/scFinishSchoolRecord/page');
      var cond = Object.assign({}, params, b.condition || {});
      var frList = DB.finishRecords.filter(function (r) {
        if (cond.gradeId && String(r.gradeId || '') !== String(cond.gradeId)) return false;
        if (cond.classId && String(r.classId || '') !== String(cond.classId)) return false;
        if (cond.delay && String(r.delay || '') !== String(cond.delay)) return false;
        if (cond.teacherName && String(r.teacherName || '').toLowerCase().indexOf(String(cond.teacherName).trim().toLowerCase()) < 0) return false;
        if (cond.startFinishTime && String(r.finishTime || '') < String(cond.startFinishTime)) return false;
        if (cond.endFinishTime && String(r.finishTime || '') > String(cond.endFinishTime) + (String(cond.endFinishTime).length <= 10 ? ' 23:59:59' : '')) return false;
        return true;
      });
      return ok(paginate(frList, params));
    }
    if (p === '/api/scFinishSchoolRecord/submit' || p === '/api/scFinishSchoolRecord/trigger') {
      var resFinish = recordFinishSchool(b);
      return ok(resFinish.record);
    }
    if (p === '/api/scFinishSchoolQrCode/generateQrCode') {
      DB.qrCodes.forEach(function (qItem) {
        if (!b.classIds || !b.classIds.length || b.classIds.includes(qItem.classId)) {
          qItem.updateTime = nowStr();
          qItem.hasQrCode = true;
        }
      });
      persistDB();
      return ok(true);
    }

    // ===== 8. 控辍保学（预警 -> 自动写台账 + 关爱管理） =====
    if (p === '/api/scStudentAbsentWarn/page') {
      var wl = filterList(DB.warns, params, [
        { param: 'studentName', field: ['studentName', 'studentNameSnapshot'], type: 'like' },
        { param: 'gradeId', field: 'gradeId', type: 'eq' },
        { param: 'classId', field: 'classId', type: 'eq' },
        { param: 'warnType', field: 'warnType', type: 'eq' },
        { param: 'dealStatus', field: 'dealStatus', type: 'eq' }
      ]);
      return ok(paginate(wl, params));
    }
    if (p.indexOf('/api/scStudentAbsentWarn/detailById/') === 0) {
      return ok(DB.warns.find(function (x) { return String(x.id) === String(tailId); }) || DB.warns[0] || {});
    }
    if (p === '/api/scStudentAbsentWarn/deal') {
      var wObj = DB.warns.find(function (x) { return String(x.id) === String(b.id || b.warnId); });
      if (wObj) {
        wObj.dealStatus = '1'; wObj.dealStatusName = '已处理';
        wObj.dealResult = b.persuadeResult || b.dealResult || '已沟通跟进';
        wObj.dealTime = nowStr();
        DB.persuades.unshift({
          id: nextId(), gradeName: wObj.grade || '', className: wObj.classNameSnapshot || '', classId: wObj.classId,
          studentId: wObj.studentId, studentName: wObj.studentName,
          parentName: b.parentName || '家长', parentRelation: b.parentRelation || '父亲',
          persuadeType: b.persuadeType || '1', persuadeTypeName: b.persuadeTypeName || '电话沟通',
          persuadeTime: todayStr(), persuadeReason: wObj.warnReason || '',
          persuadeResult: wObj.dealResult, persuadeUserList: DB.userInfo.realName || '王校长'
        });
        persistDB();
      }
      return ok(true);
    }
    if (p === '/api/scStudentPersuadeRecord/page') {
      var prl = filterList(DB.persuades, params, [
        { param: 'studentName', field: ['studentName', 'persuadeUserList'], type: 'like' },
        { param: 'persuadeType', field: 'persuadeType', type: 'eq' }
      ]);
      return ok(paginate(prl, params));
    }
    if (p.indexOf('/api/scStudentPersuadeRecord/detailById/') === 0) {
      return ok(DB.persuades.find(function (x) { return String(x.id) === String(tailId); }) || DB.persuades[0] || {});
    }
    if (p === '/api/scStudentPersuadeRecord/add' || p === '/api/scStudentPersuadeRecord/save') {
      var npr = Object.assign({ id: nextId(), persuadeTime: todayStr(), persuadeUserList: DB.userInfo.realName || '王校长' }, b);
      DB.persuades.unshift(npr);
      persistDB();
      return ok(npr);
    }
    if (p === '/api/scStudentPersuadeRecord/updateById') {
      var tpr = DB.persuades.find(function (x) { return String(x.id) === String(b.id); });
      if (tpr) { Object.assign(tpr, b); persistDB(); }
      return ok(tpr || true);
    }
    if (p.indexOf('/api/scStudentPersuadeRecord/deleteById/') === 0) {
      DB.persuades = DB.persuades.filter(function (x) { return String(x.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scAttendanceWarnConfig/detailBySchoolId') return ok(DB.warnConfig);
    if (p === '/api/scAttendanceWarnConfig/updateById') {
      DB.warnConfig = Object.assign({}, DB.warnConfig, b);
      persistDB();
      return ok(DB.warnConfig);
    }
    if (p === '/api/scCareStat/page') {
      var crl = filterList(DB.careList, params, [
        { param: 'studentName', field: 'studentName', type: 'like' },
        { param: 'careSource', field: 'careSource', type: 'eq' }
      ]);
      return ok(paginate(crl, params));
    }
    if (p === '/api/scCareStat/delete') {
      var cid = b.id || b.careId;
      DB.careList = DB.careList.filter(function (x) { return String(x.id) !== String(cid); });
      persistDB();
      return ok(true);
    }

    // ===== 9. 德育评价 & 班级评价 =====
    if (p === '/api/comment/record/page') {
      var cml = filterList(DB.commentRecords, params, [
        { param: 'studentName', field: ['studentName', 'itemName', 'teacherName'], type: 'like' },
        { param: 'commentType', field: 'commentType', type: 'eq' }
      ]);
      return ok(paginate(cml, params));
    }
    if (p.indexOf('/api/comment/record/detailById/') === 0) {
      return ok(DB.commentRecords.find(function (x) { return String(x.id) === String(tailId); }) || DB.commentRecords[0] || {});
    }
    if (p.indexOf('/api/comment/record/deleteById/') === 0) {
      DB.commentRecords = DB.commentRecords.filter(function (x) { return String(x.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/comment/record/batchDelete') {
      var delCids = b.ids || b.recordIds || (Array.isArray(b) ? b : []);
      DB.commentRecords = DB.commentRecords.filter(function (x) { return !delCids.includes(x.id); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scMoralEvalReport/page') return ok(paginate(DB.moralReports, params));
    if (p === '/api/scMoralEvalReport/generateReport') {
      var nrep = { id: nextId(), reportName: (DB.schoolDetail.schoolName || '曲水一中') + '素质评价报告(' + (b.startDate || todayStr()) + '至' + (b.endDate || todayStr()) + ')', status: 'SUCCESS', statusName: '成功', startTime: nowStr(), finishTime: nowStr() };
      DB.moralReports.unshift(nrep);
      persistDB();
      return ok(nrep);
    }
    if (p.indexOf('/api/scMoralEvalReport/delete/') === 0) {
      DB.moralReports = DB.moralReports.filter(function (x) { return String(x.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scMoralEvalDimension/commentItem/page') {
      var mil = filterList(DB.moralItems, params, [
        { param: 'dimensionId', field: 'dimensionId', type: 'eq' },
        { param: 'commentType', field: 'commentType', type: 'eq' },
        { param: 'itemName', field: 'itemName', type: 'like' }
      ]);
      return ok(paginate(mil, params));
    }
    if (p === '/api/scMoralEvalDimension/commentItem/add' || p === '/api/scMoralEvalDimension/commentItem/save') {
      if (!String(b.itemName || '').trim()) return fail('点评项名称不能为空');
      var nmi = Object.assign({ id: nextId(), enabled: 1, sortNo: String(DB.moralItems.length + 1), starDelta: String(b.starDelta || 5) }, b);
      DB.moralItems.unshift(nmi);
      persistDB();
      return ok(nmi);
    }
    if (p === '/api/scMoralEvalDimension/commentItem/update' || p === '/api/scMoralEvalDimension/commentItem/updateById') {
      var tmi = DB.moralItems.find(function (x) { return String(x.id) === String(b.id); });
      if (tmi) { Object.assign(tmi, b); persistDB(); }
      return ok(tmi || true);
    }
    if (p.indexOf('/api/scMoralEvalDimension/commentItem/delete/') === 0) {
      DB.moralItems = DB.moralItems.filter(function (x) { return String(x.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scMoralEvalDimension/commentItem/batchDelete') {
      var bdm = b.ids || (Array.isArray(b) ? b : []);
      DB.moralItems = DB.moralItems.filter(function (x) { return !bdm.includes(x.id); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scInspectionConfig/item/list') return ok(DB.inspectionItems);
    if (p === '/api/scInspectionConfig/item/page') {
      var inl = filterList(DB.inspectionItems, params, [
        { param: 'dimensionId', field: 'dimensionId', type: 'eq' },
        { param: 'scoreType', field: 'scoreType', type: 'eq' },
        { param: 'itemName', field: 'itemName', type: 'like' }
      ]);
      return ok(paginate(inl, params));
    }
    if (p === '/api/scInspectionConfig/item/updateStatus') {
      var tin = DB.inspectionItems.find(function (x) { return String(x.id) === String(b.id); });
      if (tin) { tin.enabled = (b.enabled !== undefined ? Number(b.enabled) : (tin.enabled ? 0 : 1)); persistDB(); }
      return ok(tin || true);
    }
    if (p.indexOf('/api/scInspectionConfig/item/delete/') === 0) {
      DB.inspectionItems = DB.inspectionItems.filter(function (x) { return String(x.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scInspectionConfig/item/batchDelete') {
      var bdi = b.ids || (Array.isArray(b) ? b : []);
      DB.inspectionItems = DB.inspectionItems.filter(function (x) { return !bdi.includes(x.id); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scClassEvalRecord/page') return ok(paginate(DB.classEvalRecords, params));
    if (p === '/api/scClassEvalRecord/delete') {
      DB.classEvalRecords = DB.classEvalRecords.filter(function (x) { return String(x.id) !== String(b.id); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scClassEvalSetting/detail') return ok(DB.classEvalSetting);
    if (p === '/api/scClassEvalSetting/save') {
      DB.classEvalSetting = Object.assign({}, DB.classEvalSetting, b);
      persistDB();
      return ok(DB.classEvalSetting);
    }

    // ===== 10. 系统设置（角色 / 用户 / 值周教师 / 公众号推送 / 学年管理） =====
    if (p === '/api/sys/role/rolePage') {
      var rl = filterList(DB.roles, params, [{ param: 'roleName', field: 'roleName', type: 'like' }]);
      return ok(paginate(rl, params));
    }
    if (p === '/api/sys/role/selectRoleDetail') {
      var rd = DB.roles.find(function (x) { return String(x.id) === String(params.id || params.roleId); }) || DB.roles[0];
      return ok(rd);
    }
    if (p === '/api/sys/role/add' || p === '/api/sys/role/addRole') {
      if (!String(b.roleName || '').trim()) return fail('角色名称不能为空');
      var nr = Object.assign({ id: nextId(), createTime: nowStr(), perms: [] }, b);
      DB.roles.unshift(nr);
      persistDB();
      return ok(nr);
    }
    if (p === '/api/sys/role/updateById' || p === '/api/sys/role/updateRole') {
      var tr = DB.roles.find(function (x) { return String(x.id) === String(b.id); });
      if (tr) { Object.assign(tr, b); persistDB(); }
      return ok(tr || true);
    }
    if (p === '/api/sys/role/updateRolePermById') {
      var prRole = DB.roles.find(function (x) { return String(x.id) === String(b.roleId || b.id); });
      if (prRole) { prRole.perms = b.menuIds || b.permIds || []; persistDB(); }
      return ok(true);
    }
    if (p.indexOf('/api/sys/role/deleteById/') === 0) {
      DB.roles = DB.roles.filter(function (x) { return String(x.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/client/sys/user/info/selectUserInfoPage') {
      var ul = filterList(DB.users, params, [
        { param: 'username', field: ['username', 'realName', 'phone'], type: 'like' },
        { param: 'realName', field: ['username', 'realName', 'phone'], type: 'like' },
        { param: 'phone', field: 'phone', type: 'like' }
      ]);
      return ok(paginate(ul, params));
    }
    if (p.indexOf('/api/client/sys/user/info/detailById/') === 0) {
      return ok(DB.users.find(function (u) { return String(u.id) === String(tailId); }) || DB.users[0] || {});
    }
    if (p === '/api/school/csbUser/add') {
      if (!String(b.realName || b.username || '').trim()) return fail('姓名与用户名不能为空');
      if (b.phone && !/^1\d{10}$/.test(String(b.phone).trim())) return fail('请输入正确的11位手机号');
      var nu = Object.assign({ id: nextId(), status: 'ENABLE', disabled: false, createTime: nowStr() }, b);
      DB.users.unshift(nu);
      persistDB();
      return ok(nu);
    }
    if (p === '/api/school/csbUser/update') {
      var tu = DB.users.find(function (u) { return String(u.id) === String(b.id); });
      if (tu) { Object.assign(tu, b); persistDB(); }
      return ok(tu || true);
    }
    if (p === '/api/client/sys/user/info/disableUserInfo') {
      var du = DB.users.find(function (u) { return String(u.id) === String(b.id || b.userId); });
      if (du) {
        var isDis = (b.disabled !== undefined ? Boolean(b.disabled) : (b.status === 'DISABLE' || !du.disabled));
        du.disabled = isDis;
        du.status = isDis ? 'DISABLE' : 'ENABLE';
        persistDB();
      }
      return ok(du || true);
    }
    if (p.indexOf('/api/client/sys/user/info/deleteById/') === 0) {
      DB.users = DB.users.filter(function (u) { return String(u.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scDutyGroup/page') {
      var dgl = filterList(DB.dutyGroups, params, [{ param: 'groupName', field: 'groupName', type: 'like' }]);
      return ok(paginate(dgl, params));
    }
    if (p.indexOf('/api/scDutyGroup/detailById/') === 0) {
      return ok(DB.dutyGroups.find(function (x) { return String(x.id) === String(tailId); }) || DB.dutyGroups[0] || {});
    }
    if (p === '/api/scDutyGroup/add' || p === '/api/scDutyGroup/save') {
      if (!String(b.groupName || '').trim()) return fail('值周分组名称不能为空');
      var ndg = Object.assign({ id: nextId(), status: 'IN_PROGRESS', createTime: nowStr(), teacherNames: b.teacherNames || ['赵老师'], gradeNames: b.gradeNames || ['一年级'] }, b);
      DB.dutyGroups.unshift(ndg);
      persistDB();
      return ok(ndg);
    }
    if (p === '/api/scDutyGroup/updateById') {
      var tdg = DB.dutyGroups.find(function (x) { return String(x.id) === String(b.id); });
      if (tdg) { Object.assign(tdg, b); persistDB(); }
      return ok(tdg || true);
    }
    if (p.indexOf('/api/scDutyGroup/deleteById/') === 0) {
      DB.dutyGroups = DB.dutyGroups.filter(function (x) { return String(x.id) !== String(tailId); });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scWxMpPushSetting/detail') return ok(DB.wxPush);
    if (p === '/api/scWxMpPushSetting/save') {
      DB.wxPush = Object.assign({}, DB.wxPush, b);
      persistDB();
      return ok(DB.wxPush);
    }
    if (p === '/api/sdSchoolYear/list') return ok(DB.schoolYear);
    if (p === '/api/sdSchoolYear/adjustDetail') return ok(DB.schoolYearAdjust);
    if (p === '/api/sdSchoolYear/adjust') {
      if (b.endDate) {
        DB.schoolYear.currentEndDate = b.endDate;
        var dt = new Date(b.endDate + 'T00:00:00');
        if (!isNaN(dt.getTime())) {
          dt.setDate(dt.getDate() + 1);
          var nsDate = dt.toISOString().slice(0, 10);
          DB.schoolYear.nextStartDate = nsDate;
          if (DB.schoolYearAdjust.currentYear) DB.schoolYearAdjust.currentYear.endDate = b.endDate;
          if (DB.schoolYearAdjust.nextYear) DB.schoolYearAdjust.nextYear.startDate = nsDate;
        }
        persistDB();
      }
      return ok(DB.schoolYear);
    }

    return null; // 未命中特定状态机，交由静态快照兜底
  }

  function keysFor(method, p) {
    var base = normPath(p);
    var normId = '/' + base.replace(/^\//, '').split('/').map(function (x) { return /^\d{6,}$/.test(x) ? '__ID__' : x; }).join('/');
    var strip = normId.indexOf('/api/') === 0 ? normId.slice(4) : normId;
    return [method.toUpperCase() + '|' + normId, method.toUpperCase() + '|' + strip, 'GET|' + normId, 'POST|' + normId, 'GET|' + strip, 'POST|' + strip];
  }

  function responseFor(method, path, postData) {
    var handled = handleStatefulAPI(method, path, postData);
    if (handled) {
      try {
        var parsed = JSON.parse(handled.body);
        if (parsed && parsed.code === '00000') autoLogWrite(String(method || 'GET').toUpperCase(), normPath(path), parseBody(postData));
      } catch (e) {}
      return handled;
    }

    var ks = keysFor(method, path);
    for (var i = 0; i < ks.length; i++) {
      if (RAW_SNAPS[ks[i]]) return { status: 200, body: RAW_SNAPS[ks[i]] };
    }
    var low = normPath(path).toLowerCase(), last = low.split('/').pop();
    if (low.indexOf('login') >= 0) return ok({ token: 'offline-token', userInfo: DB.userInfo });
    if (low.indexOf('/menus/') >= 0) {
      var menuPerms = Object.assign({}, D.asyncMenu || {}, { DismissalSettings: true });
      return ok(menuPerms);
    }
    if (/getsystemversion/.test(low)) return ok('1.0.5');
    if (/filedomain|loginconfig/.test(low)) return ok({ fileDomain: '', systemVersion: '1.0.5' });
    var pageObj = { records: [], list: [], rows: [], total: 0, current: 1, size: 20, pageNum: 1, pageSize: 20, pages: 0, data: [] };
    if (/page|query|search|stat|trend|overview|rank|total|kpi|polyline|detail|calendar|summary|homedata/.test(last)) return ok(pageObj);
    if (/dict|option|tree|list|options|records|select|year|grade|class|range|source|type|position|relation/.test(last)) return ok([]);
    return method === 'GET' ? ok([]) : ok({});
  }

  // ---------- 学生批量导入：基于原版模板的无损 .xlsx 读写与全量校验引擎 ----------
  var XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  var STUDENT_IMPORT_ERROR_STORE = {};
  var VALID_STUDENT_TYPES = ['走读生', '外宿生', '午托生', '晚托生', '午晚托', '其他'];
  var VALID_RELATIONS = ['妈妈', '爸爸', '奶奶', '爷爷', '外婆', '外公', '其他', '母亲', '父亲'];

  function normRel(r) {
    var s = String(r || '').trim();
    if (s === '母亲') return '妈妈';
    if (s === '父亲') return '爸爸';
    return s;
  }

  function xmlEsc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function colLetter(idx) {
    var s = '', n = idx + 1;
    while (n > 0) {
      var m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  var CRC32_TBL = (function () {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC32_TBL[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function u16(v) { return [v & 0xFF, (v >>> 8) & 0xFF]; }
  function u32(v) { return [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF]; }

  function buildZipStore(entries) {
    var enc = new TextEncoder();
    var localParts = [], centralParts = [], offset = 0;
    entries.forEach(function (ent) {
      var nameBytes = enc.encode(ent.name);
      var dataBytes = typeof ent.data === 'string' ? enc.encode(ent.data) : ent.data;
      var crc = crc32(dataBytes);
      var localHdr = new Uint8Array(
        [0x50, 0x4B, 0x03, 0x04].concat(
          u16(20), u16(0x0800), u16(0), u16(0), u16(0),
          u32(crc), u32(dataBytes.length), u32(dataBytes.length),
          u16(nameBytes.length), u16(0)
        )
      );
      localParts.push(localHdr, nameBytes, dataBytes);
      var centralHdr = new Uint8Array(
        [0x50, 0x4B, 0x01, 0x02].concat(
          u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0),
          u32(crc), u32(dataBytes.length), u32(dataBytes.length),
          u16(nameBytes.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset)
        )
      );
      centralParts.push(centralHdr, nameBytes);
      offset += localHdr.length + nameBytes.length + dataBytes.length;
    });
    var centralSize = centralParts.reduce(function (s, a) { return s + a.length; }, 0);
    var eocd = new Uint8Array(
      [0x50, 0x4B, 0x05, 0x06].concat(
        u16(0), u16(0), u16(entries.length), u16(entries.length),
        u32(centralSize), u32(offset), u16(0)
      )
    );
    return new Blob(localParts.concat(centralParts, [eocd]), { type: XLSX_MIME });
  }

  var DATA_COL_STYLES = [21, 21, 21, 3, 24, 21, 24, 21, 3, 24, 25, 26, 27, 25, 26, 27, 25, 26, 27, 25, 26, 27];
  var TPL_ENTRY_ORDER = [
    '[Content_Types].xml',
    '_rels/.rels',
    'docProps/app.xml',
    'docProps/core.xml',
    'docProps/custom.xml',
    'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels',
    'xl/theme/theme1.xml',
    'xl/styles.xml',
    'xl/sharedStrings.xml',
    'xl/worksheets/sheet1.xml',
    'xl/worksheets/sheet2.xml',
    'xl/worksheets/sheet3.xml'
  ];

  function normalizeBaseStylesAndNote(tpl) {
    // 1. 固定所有数据列与默认列样式水平+垂直居中（保留第2行填表说明左对齐自动换行 xf[11..13]）
    var stylesXml = tpl.files['xl/styles.xml']
      .replace(
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf>',
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      )
      .replace(
        '<xf numFmtId="0" fontId="0" fillId="2" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>',
        '<xf numFmtId="0" fontId="0" fillId="2" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      )
      .replace(
        '<xf numFmtId="0" fontId="2" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>',
        '<xf numFmtId="0" fontId="2" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
      );
    // 2. 第2行填表说明：首行独立为“填表说明：”，后续每条说明各占一行（换行展示）
    var sharedStringsXml = tpl.files['xl/sharedStrings.xml'].replace(
      '<si><t>1.标红为必填',
      '<si><t>填表说明：&#10;1.标红为必填'
    );
    // 3. 调整第2行行高以完整容纳多行填表说明，重置默认视口定位至首列 A1（确保打开即完整呈现 A列学生姓名、B列年级、C列班级），且示例行 C4 补齐居中边框样式
    var sheet1Xml = tpl.files['xl/worksheets/sheet1.xml']
      .replace('topLeftCell="C1"', 'topLeftCell="A1"')
      .replace('activeCell="L5" sqref="L5"', 'activeCell="A4" sqref="A4"')
      .replace('<row r="2" ht="67.5"', '<row r="2" ht="92"')
      .replace('<c r="C4" s="22"', '<c r="C4" s="21"');
    return { stylesXml: stylesXml, sharedStringsXml: sharedStringsXml, sheet1Xml: sheet1Xml };
  }

  function buildOriginalStudentTemplateBlob() {
    var tpl = window.__ZXH_STUDENT_TPL_BASE__;
    if (!tpl || !tpl.files) return new Blob([''], { type: XLSX_MIME });
    var norm = normalizeBaseStylesAndNote(tpl);
    var entries = TPL_ENTRY_ORDER.filter(function (nm) { return !!tpl.files[nm]; }).map(function (nm) {
      var content = tpl.files[nm];
      if (nm === 'xl/styles.xml') content = norm.stylesXml;
      else if (nm === 'xl/sharedStrings.xml') content = norm.sharedStringsXml;
      else if (nm === 'xl/worksheets/sheet1.xml') content = norm.sheet1Xml;
      return { name: nm, data: content };
    });
    return buildZipStore(entries);
  }

  function buildStudentImportXlsx(dataRows, includeErrorCol) {
    var tpl = window.__ZXH_STUDENT_TPL_BASE__;
    if (!tpl || !tpl.files) return new Blob([''], { type: XLSX_MIME });
    var rows = dataRows || [];
    var totalCols = includeErrorCol ? 23 : 22;
    var lastCol = includeErrorCol ? 'W' : 'V';
    var norm = normalizeBaseStylesAndNote(tpl);
    var stylesXml = norm.stylesXml;
    var sharedStringsXml = norm.sharedStringsXml;
    var sheet1Xml = norm.sheet1Xml;

    if (includeErrorCol) {
      stylesXml = stylesXml
        .replace('<cellXfs count="28">', '<cellXfs count="29">')
        .replace(
          '</cellXfs>',
          '<xf numFmtId="0" fontId="7" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" applyProtection="1"><alignment horizontal="center" vertical="center" wrapText="1"/><protection locked="0"/></xf></cellXfs>'
        );
      sheet1Xml = sheet1Xml
        .replace(
          '<col min="23" max="16384" width="14" style="5"/>',
          '<col min="23" max="23" width="58" style="3" customWidth="1"/><col min="24" max="16384" width="14" style="5"/>'
        )
        .replace('<c r="V1" s="10"/></row>', '<c r="V1" s="9"/><c r="W1" s="10"/></row>')
        .replace('<c r="V2" s="13"/></row>', '<c r="V2" s="12"/><c r="W2" s="13"/></row>')
        .replace(
          '<c r="V3" s="20" t="s"><v>23</v></c></row>',
          '<c r="V3" s="20" t="s"><v>23</v></c><c r="W3" s="18" t="inlineStr"><is><t>异常原因</t></is></c></row>'
        )
        .replace('<mergeCell ref="A1:V1"/><mergeCell ref="A2:V2"/>', '<mergeCell ref="A1:W1"/><mergeCell ref="A2:W2"/>')
        .replace(/spans="1:22"/g, 'spans="1:23"');
    }

    var dataRowsXml = rows.map(function (row, rIdx) {
      var rNo = 4 + rIdx;
      var cells = [];
      for (var cIdx = 0; cIdx < totalCols; cIdx++) {
        var val = row && row[cIdx] != null ? String(row[cIdx]) : '';
        var sIdx = (includeErrorCol && cIdx === 22) ? 28 : DATA_COL_STYLES[cIdx];
        var ref = colLetter(cIdx) + rNo;
        if (val !== '') {
          cells.push('<c r="' + ref + '" s="' + sIdx + '" t="inlineStr"><is><t>' + xmlEsc(val) + '</t></is></c>');
        } else {
          cells.push('<c r="' + ref + '" s="' + sIdx + '"/>');
        }
      }
      return '<row r="' + rNo + '" ht="24" customHeight="1" spans="1:' + totalCols + '">' + cells.join('') + '</row>';
    }).join('');

    var r4Start = sheet1Xml.indexOf('<row r="4"');
    var sdEnd = sheet1Xml.indexOf('</sheetData>');
    if (r4Start >= 0 && sdEnd > r4Start) {
      sheet1Xml = sheet1Xml.slice(0, r4Start) + dataRowsXml + sheet1Xml.slice(sdEnd);
    }
    var lastRowNo = Math.max(3, 3 + rows.length);
    sheet1Xml = sheet1Xml.replace(/<dimension ref="[^"]*"\/>/, '<dimension ref="A1:' + lastCol + lastRowNo + '"/>');

    var entries = TPL_ENTRY_ORDER.filter(function (nm) { return !!tpl.files[nm]; }).map(function (nm) {
      var content = tpl.files[nm];
      if (nm === 'xl/styles.xml') content = stylesXml;
      else if (nm === 'xl/sharedStrings.xml') content = sharedStringsXml;
      else if (nm === 'xl/worksheets/sheet1.xml') content = sheet1Xml;
      return { name: nm, data: content };
    });
    return buildZipStore(entries);
  }

  function colToIndex(ref) {
    var letters = String(ref || '').replace(/\d+/g, '').toUpperCase();
    var idx = 0;
    for (var i = 0; i < letters.length; i++) idx = idx * 26 + (letters.charCodeAt(i) - 64);
    return idx - 1;
  }

  function inflateRawBytes(bytes) {
    if (typeof DecompressionStream === 'undefined') return Promise.resolve(null);
    try {
      var ds = new DecompressionStream('deflate-raw');
      var w = ds.writable.getWriter();
      w.write(bytes);
      w.close();
      return new Response(ds.readable).arrayBuffer().then(function (ab) { return new Uint8Array(ab); }).catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  function parseXlsxBufferAsync(arrayBuffer) {
    var u8 = new Uint8Array(arrayBuffer);
    var dv = new DataView(arrayBuffer);
    var files = {};
    var dec = new TextDecoder('utf-8');
    var eocdPos = -1;
    for (var p = u8.length - 22; p >= Math.max(0, u8.length - 65557); p--) {
      if (dv.getUint32(p, true) === 0x06054b50) { eocdPos = p; break; }
    }
    var promises = [];
    if (eocdPos >= 0) {
      var cdCount = dv.getUint16(eocdPos + 10, true);
      var cdOff = dv.getUint32(eocdPos + 16, true);
      var ptr = cdOff;
      for (var i = 0; i < cdCount && ptr + 46 <= u8.length; i++) {
        if (dv.getUint32(ptr, true) !== 0x02014b50) break;
        var method = dv.getUint16(ptr + 10, true);
        var compSize = dv.getUint32(ptr + 20, true);
        var nameLen = dv.getUint16(ptr + 28, true);
        var extraLen = dv.getUint16(ptr + 30, true);
        var cmtLen = dv.getUint16(ptr + 32, true);
        var locOff = dv.getUint32(ptr + 42, true);
        var fname = dec.decode(u8.subarray(ptr + 46, ptr + 46 + nameLen));
        ptr += 46 + nameLen + extraLen + cmtLen;
        if (fname === 'xl/sharedStrings.xml' || fname === 'xl/worksheets/sheet1.xml') {
          var lNameLen = dv.getUint16(locOff + 26, true);
          var lExtraLen = dv.getUint16(locOff + 28, true);
          var dataStart = locOff + 30 + lNameLen + lExtraLen;
          var slice = u8.subarray(dataStart, dataStart + compSize);
          (function (nm, m, sl) {
            if (m === 0) {
              files[nm] = dec.decode(sl);
            } else if (m === 8) {
              promises.push(inflateRawBytes(sl).then(function (out) { if (out) files[nm] = dec.decode(out); }));
            }
          })(fname, method, slice);
        }
      }
    }
    return Promise.all(promises).then(function () {
      var sheetXml = files['xl/worksheets/sheet1.xml'];
      if (!sheetXml) return [];
      var parser = new DOMParser();
      var sst = [];
      if (files['xl/sharedStrings.xml']) {
        var ssDoc = parser.parseFromString(files['xl/sharedStrings.xml'], 'application/xml');
        Array.prototype.forEach.call(ssDoc.getElementsByTagName('si'), function (si) {
          var txt = Array.prototype.map.call(si.getElementsByTagName('t'), function (t) { return t.textContent || ''; }).join('');
          sst.push(txt);
        });
      }
      var doc = parser.parseFromString(sheetXml, 'application/xml');
      var rows = [];
      Array.prototype.forEach.call(doc.getElementsByTagName('row'), function (rEl) {
        var rNo = parseInt(rEl.getAttribute('r'), 10) || (rows.length + 1);
        var arr = new Array(22).fill('');
        Array.prototype.forEach.call(rEl.getElementsByTagName('c'), function (cEl) {
          var ci = colToIndex(cEl.getAttribute('r'));
          if (ci < 0 || ci >= 22) return;
          var t = cEl.getAttribute('t') || '';
          var val = '';
          if (t === 's') {
            var vEl = cEl.getElementsByTagName('v')[0];
            val = sst[parseInt(vEl && vEl.textContent, 10)] || '';
          } else if (t === 'inlineStr') {
            val = Array.prototype.map.call(cEl.getElementsByTagName('t'), function (x) { return x.textContent || ''; }).join('');
          } else {
            var vEl2 = cEl.getElementsByTagName('v')[0];
            val = vEl2 ? (vEl2.textContent || '') : '';
            if (ci === 6 && /^\d+(\.\d+)?$/.test(String(val).trim())) {
              var serial = Math.round(Number(val));
              if (serial >= 1 && serial <= 80000) {
                var dt = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
                var pad2 = function (n) { return n < 10 ? '0' + n : String(n); };
                val = dt.getUTCFullYear() + '-' + pad2(dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate());
              }
            }
          }
          arr[ci] = String(val).trim();
        });
        rows.push({ rowNo: rNo, cols: arr });
      });
      return rows;
    }).catch(function () { return []; });
  }

  function buildDemoImportRows() {
    // 优先选取系统中同时具备在读档案与关联家长记录的真实学生，确保同时命中“学生信息重复”与“同一学生家长信息重复”
    var existingStu = null, existingPar = null;
    for (var si = 0; si < (DB.students || []).length; si++) {
      var cand = DB.students[si];
      var mp = (DB.parents || []).find(function (p) { return String(p.studentId) === String(cand.id) && p.phone; });
      if (cand && cand.name && cand.gradeName && cand.className && mp) {
        existingStu = cand;
        existingPar = mp;
        break;
      }
    }
    if (!existingStu) existingStu = DB.students[0] || { name: '张家辉', gradeName: '三年级', className: '1班', sex: '1' };
    if (!existingPar) existingPar = { relationName: '爸爸', name: '张斌', phone: '15504497463' };
    var existingSex = String(existingStu.sex) === '2' ? '女' : '男';

    var activeGradeObj = (DB.grades || []).find(function (g) { return !g.disabled && g.gradeName === '三年级'; }) ||
      (DB.grades || []).find(function (g) { return !g.disabled && g.gradeName; }) ||
      DB.grades[0] || { id: '', gradeName: '三年级' };
    var gName = activeGradeObj.gradeName || '三年级';
    var gClasses = (DB.classes || []).filter(function (c) { return c.gradeName === gName; });
    var c1 = (gClasses[0] && gClasses[0].className) || '1班';
    var c2 = (gClasses[1] && gClasses[1].className) || c1;

    // 避免同一浏览器连续多次点击演示导入时因前次已落库而导致“新增条数”变为0
    var usedNames = {};
    (DB.students || []).forEach(function (s) { usedNames[s.name] = true; });
    var validNamePoolA = ['陈思语', '许嘉禾', '郑一诺', '沈知夏', '陆星辰', '宋清禾'];
    var validNamePoolB = ['苏沐阳', '顾言希', '沈奕辰', '唐泽宇', '林景行', '温子墨'];
    var pickUnused = function (pool, fallback) {
      for (var i = 0; i < pool.length; i++) { if (!usedNames[pool[i]]) return pool[i]; }
      return fallback + (DB.students ? DB.students.length : 1);
    };
    var validStuA = pickUnused(validNamePoolA, '陈思语');
    var validStuB = pickUnused(validNamePoolB, '苏沐阳');

    return [
      // 正常可导入示例1（含2位完整家长）
      [validStuA, gName, c1, '女', '202601', '走读生', '2018-05-12', '爸爸', '陈建华', '13900110001', '妈妈', '林雪', '13900110002', '', '', '', '', '', '', '', '', ''],
      // 正常可导入示例2（仅填家长1）
      [validStuB, gName, c2, '男', '202602', '午托生', '2018-08-21', '妈妈', '吴晓红', '13900110003', '', '', '', '', '', '', '', '', '', '', '', ''],
      // 错误示例1：必填项缺失与基础格式异常（姓名为空 + 班级不存在 + 性别非法 + 学生类型非法 + 出生日期非法 + 家长1姓名为空且手机号不完整）
      ['', gName, '99班', '未知', '202603', '住校生', '2019-13-45', '爸爸', '', '13800', '', '', '', '', '', '', '', '', '', '', '', ''],
      // 错误示例2：年级独立列校验异常（年级在本校不存在）
      ['王梓轩', '七年级', c1, '男', '202607', '走读生', '2018-04-10', '妈妈', '周敏', '13900110015', '', '', '', '', '', '', '', '', '', '', '', ''],
      // 错误示例3：家长2-5关系+姓名+手机号组合异常（家长2姓名为空+手机号不完整；家长3关系不在枚举内+手机号为空；家长4关系留空默认其他+手机号不完整）
      ['赵子涵', gName, c1, '男', '202604', '走读生', '2018-03-11', '爸爸', '赵强', '13900110004', '妈妈', '', '1391234', '舅舅', '孙浩', '', '', '刘芳', '139001', '', '', ''],
      // 错误示例3：同一行内多位家长手机号重复
      ['林宇辰', gName, c2, '男', '202605', '走读生', '2018-06-18', '爸爸', '林涛', '13900110009', '妈妈', '王芳', '13900110009', '', '', '', '', '', '', '', '', ''],
      // 错误示例4：学生信息必填项与系统已有学生完全一致 + 同一学生家长信息与系统已有学生家长一致
      [existingStu.name, existingStu.gradeName || gName, existingStu.className || c1, existingSex, '', '走读生', '2017-09-15', normRel(existingPar.relationName) || '爸爸', existingPar.name || '张斌', existingPar.phone || '15504497463', '', '', '', '', '', '', '', '', '', '', '', ''],
      // 错误示例5 & 错误示例6：表格内两行学生信息必填项完全一致 + 同一学生家长信息一致（两行均不可导入）
      ['周明轩', gName, c2, '男', '202606', '走读生', '2018-05-12', '爸爸', '周建国', '13900110008', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['周明轩', gName, c2, '男', '202606', '走读生', '2018-05-12', '爸爸', '周建国', '13900110008', '妈妈', '李梅', '13900110018', '', '', '', '', '', '', '', '', '']
    ];
  }

  function formatErrorFileTimestamp() {
    var d = new Date(), pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
      pad(d.getHours()) + '-' + pad(d.getMinutes()) + '-' + pad(d.getSeconds());
  }

  function isValidDateStr(s) {
    if (!s) return true;
    var m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
    if (!m) return false;
    var y = +m[1], mo = +m[2], da = +m[3];
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return false;
    var dt = new Date(y, mo - 1, da);
    return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === da;
  }

  function runStudentBatchImportValidation(rawRows, schoolYear) {
    // 严格先定位表头行（学生姓名...家长1手机号），表头及表头之前的标题行、填表说明行一律原样跳过，绝不误判为学生数据
    var list = rawRows || [];
    var headerIdx = -1;
    var headerCols = null;
    for (var hi = 0; hi < list.length; hi++) {
      var hCols = Array.isArray(list[hi]) ? list[hi] : (list[hi] && list[hi].cols) || [];
      if (String(hCols[0] || '').trim() === '学生姓名') {
        headerIdx = hi;
        headerCols = hCols;
        break;
      }
    }
    if (headerIdx >= 0 && headerCols) {
      var h1 = String(headerCols[1] || '').trim();
      var h2 = String(headerCols[2] || '').trim();
      if (h1 !== '年级' || h2 !== '班级') {
        return ok({
          successCount: 0,
          failCount: 0,
          taskId: '',
          errorMessage: '导入模板格式已更新（“年级班级”已拆分为“年级”、“班级”两列），请重新下载最新学生信息模板后导入'
        });
      }
    }
    var startIdx = headerIdx >= 0 ? (headerIdx + 1) : 0;
    var dataRows = [];
    for (var idx = startIdx; idx < list.length; idx++) {
      var r = list[idx];
      var cols = Array.isArray(r) ? r : (r && r.cols) || [];
      var rowNo = Array.isArray(r) ? (idx + 5) : (r.rowNo || (idx + 1));
      var c0 = String(cols[0] || '').trim();
      var joined = cols.slice(0, 22).join('').trim();
      if (!joined) continue;
      if (headerIdx < 0 && (c0.indexOf('导入模板') >= 0 || c0.indexOf('错误数据') >= 0 || c0.indexOf('填表说明') >= 0 || /^1[.、]标红为必填/.test(c0))) continue;
      if (c0.indexOf('（示例）') >= 0 || c0.indexOf('(示例)') >= 0) continue;
      var padded = new Array(22).fill('');
      for (var k = 0; k < 22; k++) padded[k] = String(cols[k] == null ? '' : cols[k]).trim();
      dataRows.push({ rowNo: rowNo, cols: padded });
    }

    // 若上传的是仅含标题/填表说明/示例行的空白模板，则自动注入完整覆盖各校验规则的示例数据以供原型演示与下载核验
    if (!dataRows.length) {
      dataRows = buildDemoImportRows().map(function (cols, i) { return { rowNo: i + 5, cols: cols }; });
    }

    // 预构建系统已有学生索引与家长索引
    var sysStuMap = {}; // key: grade|class|name|sex -> [student]
    (DB.students || []).forEach(function (s) {
      var sexTxt = String(s.sex) === '2' ? '女' : '男';
      var key = [s.gradeName || '', s.className || '', s.name || '', sexTxt].join('|');
      (sysStuMap[key] || (sysStuMap[key] = [])).push(s);
    });
    var sysParByStuId = {};
    (DB.parents || []).forEach(function (pr) {
      var sid = String(pr.studentId || '');
      if (!sid) return;
      (sysParByStuId[sid] || (sysParByStuId[sid] = [])).push({
        relation: normRel(pr.relationName || pr.relation || '其他') || '其他',
        name: String(pr.name || '').trim(),
        phone: String(pr.phone || '').trim()
      });
    });

    // 预构建表内所有行的学生键与家长列表（双遍索引：表格内两行互重时，双方均拦截不可导入）
    var sheetStuMap = {}; // key -> [{ rowNo, parents }]
    dataRows.forEach(function (item) {
      var c = item.cols;
      var name = c[0], grade = c[1], className = c[2], gender = c[3];
      if (!name || !grade || !className || (gender !== '男' && gender !== '女')) return;
      var ps = [];
      if (c[8] || c[9] || c[7]) ps.push({ relation: normRel(c[7]) || '其他', name: c[8], phone: c[9] });
      for (var pi = 2; pi <= 5; pi++) {
        var base = 10 + (pi - 2) * 3;
        if (c[base] || c[base + 1] || c[base + 2]) ps.push({ relation: normRel(c[base]) || '其他', name: c[base + 1], phone: c[base + 2] });
      }
      var k = [grade, className, name, gender].join('|');
      (sheetStuMap[k] || (sheetStuMap[k] = [])).push({ rowNo: item.rowNo, parents: ps });
    });

    var validRows = [];
    var errorRows = [];

    dataRows.forEach(function (item) {
      var c = item.cols;
      var reasons = [];
      var name = c[0], grade = c[1], className = c[2], gender = c[3], studentNo = c[4], studentType = c[5], birthday = c[6];
      var p1Rel = c[7], p1Name = c[8], p1Phone = c[9];

      // 1. 必填项校验（学生姓名、年级、班级、性别、家长1姓名、家长1手机号；家长关系不填默认为其他）
      if (!name) reasons.push('学生姓名不能为空');
      var gObj = null;
      if (!grade) {
        reasons.push('年级不能为空');
      } else {
        gObj = findGrade(grade);
        if (!gObj) reasons.push('年级“' + grade + '”不存在');
      }
      var cObj = null;
      if (!className) {
        reasons.push('班级不能为空');
      } else if (gObj) {
        cObj = findClass(className, gObj.id);
        if (!cObj) reasons.push('班级“' + className + '”在' + grade + '中不存在');
      }
      if (!gender) reasons.push('性别不能为空');
      else if (gender !== '男' && gender !== '女') reasons.push('性别格式错误（仅支持男/女）');

      if (!p1Name) reasons.push('家长1姓名不能为空');
      if (!p1Phone) reasons.push('家长1手机号不能为空');
      else if (!/^1[3-9]\d{9}$/.test(p1Phone)) reasons.push('家长1手机号格式错误（手机号不完整或非11位有效手机号）');

      // 2. 选填项与枚举格式校验
      if (studentType && VALID_STUDENT_TYPES.indexOf(studentType) < 0) {
        reasons.push('学生类型格式错误（仅支持走读生/外宿生/午托生/晚托生/午晚托/其他）');
      }
      if (birthday && !isValidDateStr(birthday)) {
        reasons.push('出生日期格式错误（需为有效日期，如YYYY-MM-DD）');
      }
      if (p1Rel && VALID_RELATIONS.indexOf(p1Rel) < 0) {
        reasons.push('家长1关系格式错误（仅支持妈妈/爸爸/奶奶/爷爷/外婆/外公/其他）');
      }

      // 3. 家长 2-5 组合校验（任一项非空即触发：关系留空默认其他，关系非空须合法，姓名与手机号均不可为空且手机号须为11位有效号码）
      var rowParents = [];
      if (p1Name || p1Phone || p1Rel) {
        rowParents.push({ idx: 1, relation: normRel(p1Rel) || '其他', name: p1Name, phone: p1Phone });
      }
      for (var pi = 2; pi <= 5; pi++) {
        var base = 10 + (pi - 2) * 3;
        var rel = c[base], pn = c[base + 1], ph = c[base + 2];
        if (!rel && !pn && !ph) continue;
        if (rel && VALID_RELATIONS.indexOf(rel) < 0) {
          reasons.push('家长' + pi + '关系格式错误（仅支持妈妈/爸爸/奶奶/爷爷/外婆/外公/其他）');
        }
        if (!pn) reasons.push('家长' + pi + '姓名不能为空');
        if (!ph) reasons.push('家长' + pi + '手机号不能为空');
        else if (!/^1[3-9]\d{9}$/.test(ph)) reasons.push('家长' + pi + '手机号格式错误（手机号不完整或非11位有效手机号）');
        rowParents.push({ idx: pi, relation: normRel(rel) || '其他', name: pn, phone: ph });
      }

      // 4. 同一行内多位家长手机号重复校验
      var seenInRow = {};
      rowParents.forEach(function (rp) {
        if (!rp.phone || !/^1[3-9]\d{9}$/.test(rp.phone)) return;
        if (seenInRow[rp.phone]) {
          reasons.push('同一行内家长' + seenInRow[rp.phone] + '与家长' + rp.idx + '手机号重复（' + rp.phone + '），不可导入');
        } else {
          seenInRow[rp.phone] = rp.idx;
        }
      });

      // 5. 重复校验：学生信息必填项重复 & 同一学生家长信息重复（系统已有 + 表格内其他行）
      if (name && grade && className && (gender === '男' || gender === '女')) {
        var stuKey = [grade, className, name, gender].join('|');
        var sysMatches = sysStuMap[stuKey] || [];
        if (sysMatches.length) {
          reasons.push('学生信息必填项与系统已有学生一致，不可导入');
          var sysPars = [];
          sysMatches.forEach(function (sm) { (sysParByStuId[String(sm.id)] || []).forEach(function (sp) { sysPars.push(sp); }); });
          var dupSysPar = [];
          rowParents.forEach(function (rp) {
            if (!rp.phone && !rp.name) return;
            var hit = sysPars.some(function (sp) {
              return (rp.phone && sp.phone && sp.phone === rp.phone) ||
                (sp.relation === rp.relation && sp.name && sp.name === rp.name && sp.phone === rp.phone);
            });
            var lbl = (rp.relation || '其他') + '-' + (rp.name || '') + '-' + (rp.phone || '');
            if (hit && dupSysPar.indexOf(lbl) < 0) dupSysPar.push(lbl);
          });
          if (dupSysPar.length) {
            reasons.push('同一学生的家长信息与系统已有学生家长一致（' + dupSysPar.join('、') + '），不可导入');
          }
        }
        var peerRows = (sheetStuMap[stuKey] || []).filter(function (x) { return x.rowNo !== item.rowNo; });
        if (peerRows.length) {
          reasons.push('学生信息必填项与表格内其他行数据一致，不可导入');
          var dupSheetPar = [];
          peerRows.forEach(function (prItem) {
            rowParents.forEach(function (rp) {
              if (!rp.phone && !rp.name) return;
              var hit = prItem.parents.some(function (sp) {
                return (rp.phone && sp.phone && sp.phone === rp.phone) ||
                  (sp.relation === rp.relation && sp.name && sp.name === rp.name && sp.phone === rp.phone);
              });
              var lbl2 = (rp.relation || '其他') + '-' + (rp.name || '') + '-' + (rp.phone || '');
              if (hit && dupSheetPar.indexOf(lbl2) < 0) dupSheetPar.push(lbl2);
            });
          });
          if (dupSheetPar.length) {
            reasons.push('同一学生的家长信息与表格内其他行一致（' + dupSheetPar.join('、') + '），不可导入');
          }
        }
      }

      if (reasons.length) {
        errorRows.push(c.concat([reasons.join('；')]));
      } else {
        validRows.push({
          name: name, grade: grade, className: className, gender: gender,
          studentNo: studentNo, studentType: studentType || '走读生', birthday: birthday,
          schoolYear: schoolYear,
          parents: rowParents.filter(function (rp) { return rp.name && /^1[3-9]\d{9}$/.test(rp.phone); })
        });
      }
    });

    // 将校验通过的新增学生实时写入在读学生与家长表
    if (validRows.length && window.__SchoolMockDB) {
      window.__SchoolMockDB.importStudents(validRows);
    }

    var taskId = 'IMP_' + Date.now();
    STUDENT_IMPORT_ERROR_STORE[taskId] = errorRows;
    STUDENT_IMPORT_ERROR_STORE.__latest__ = errorRows;
    var errFileName = '（' + formatErrorFileTimestamp() + '）错误数据';

    try {
      autoLogWrite('POST', '/api/scStudent/studentImport', {
        schoolYear: schoolYear,
        successCount: validRows.length,
        failCount: errorRows.length
      });
    } catch (e) {}

    return ok({
      successCount: validRows.length,
      failCount: errorRows.length,
      taskId: taskId,
      errorFileName: errFileName
    });
  }

  function handleStudentImportAsync(formData, done) {
    var file = formData && typeof formData.get === 'function' ? formData.get('file') : null;
    var schoolYear = formData && typeof formData.get === 'function' ? (formData.get('schoolYearStartYear') || '2026') : '2026';
    if (!file || typeof file.arrayBuffer !== 'function') {
      done(runStudentBatchImportValidation([], schoolYear));
      return;
    }
    var fname = String(file.name || '').toLowerCase();
    file.arrayBuffer().then(function (ab) {
      if (fname.endsWith('.csv')) {
        var txt = new TextDecoder('utf-8').decode(ab).replace(/^\uFEFF/, '');
        var lines = txt.split(/\r?\n/).filter(function (l) { return l.trim(); });
        var rows = lines.map(function (line, i) { return { rowNo: i + 1, cols: line.split(',').map(function (s) { return s.replace(/^"|"$/g, '').trim(); }) }; });
        done(runStudentBatchImportValidation(rows, schoolYear));
      } else {
        parseXlsxBufferAsync(ab).then(function (rows) {
          done(runStudentBatchImportValidation(rows, schoolYear));
        });
      }
    }).catch(function () {
      done(runStudentBatchImportValidation([], schoolYear));
    });
  }

  // ---------- FakeXHR & fetch 拦截 ----------
  function FakeXHR() {
    this._h = {}; this.readyState = 0; this.status = 0; this.statusText = '';
    this.responseText = ''; this.response = ''; this.responseURL = ''; this.responseType = '';
    this.withCredentials = false; this.timeout = 0; this.upload = {};
    this._method = 'GET'; this._url = ''; this._async = true;
    this._resCT = 'application/json; charset=utf-8';
    this.onreadystatechange = null; this.onload = null; this.onloadend = null; this.onerror = null;
    this.ontimeout = null; this.onabort = null; this.onprogress = null; this._ev = {};
  }
  FakeXHR.prototype.open = function (m, u, a) {
    this._method = String(m).toUpperCase(); this._url = String(u); this._async = a !== false;
    this.readyState = 1;
    if (this.onreadystatechange) try { this.onreadystatechange.call(this); } catch (e) {}
  };
  FakeXHR.prototype.setRequestHeader = function (k, v) { this._h[k] = v; };
  FakeXHR.prototype.getAllResponseHeaders = function () { return 'content-type: ' + (this._resCT || 'application/json; charset=utf-8') + '\r\n'; };
  FakeXHR.prototype.getResponseHeader = function (k) {
    k = String(k || '').toLowerCase();
    if (k === 'content-type') return this._resCT || 'application/json; charset=utf-8';
    if (k === 'content-length') return String((this.responseText || '').length);
    return null;
  };
  FakeXHR.prototype.abort = function () { if (this.onabort) this.onabort.call(this); };
  FakeXHR.prototype.overrideMimeType = function () {};
  FakeXHR.prototype.addEventListener = function (t, f) { (this._ev[t] || (this._ev[t] = [])).push(f); };
  FakeXHR.prototype.removeEventListener = function (t, f) { if (this._ev[t]) this._ev[t] = this._ev[t].filter(function (x) { return x !== f; }); };
  FakeXHR.prototype.send = function (body) {
    var self = this, u = this._url;
    var path = u.replace(/^https?:\/\/[^/]+/, '');
    var isApi = path.indexOf('/api/') >= 0 || path === '/api' || /^\/(?:sc|sd|attendance|client|sys|payment|school|comment|leaveOff|deviceManage|domainConfig|pickupSetting|operation|login)/.test(path);
    function deliver(r0) {
      setTimeout(function () {
        self.readyState = 4; self.status = r0.status; self.statusText = 'OK';
        self._resCT = r0.contentType || 'application/json; charset=utf-8';
        self.responseText = r0.blob ? '' : (r0.body || '');
        self.response = r0.blob ? r0.blob : (r0.body || '');
        self.responseURL = location.href;
        if (self.responseType === 'json' && !r0.blob) { try { self.response = JSON.parse(r0.body); } catch (e) {} }
        if (self.responseType === 'blob') {
          if (r0.blob) { self.response = r0.blob; }
          else { try { self.response = new Blob([r0.body], { type: 'application/json' }); } catch (e) {} }
        }
        var sz = r0.blob ? r0.blob.size : (r0.body || '').length;
        function fire(name, list) { (list || []).forEach(function (f) { try { f.call(self, { type: name, target: self, loaded: sz, total: sz }); } catch (e) {} }); }
        if (self.onreadystatechange) try { self.onreadystatechange.call(self); } catch (e) {}
        fire('readystatechange', self._ev.readystatechange);
        if (self.onload) try { self.onload.call(self); } catch (e) {}
        fire('load', self._ev.load);
        if (self.onloadend) try { self.onloadend.call(self); } catch (e) {}
        fire('loadend', self._ev.loadend);
      }, 0);
    }
    if (isApi && normPath(path) === '/api/scStudent/studentImport' && typeof FormData !== 'undefined' && body instanceof FormData) {
      handleStudentImportAsync(body, deliver);
      return;
    }
    var r0 = isApi ? responseFor(self._method, path, body) : ok({});
    deliver(r0);
  };
  FakeXHR.UNSENT = 0; FakeXHR.OPENED = 1; FakeXHR.HEADERS_RECEIVED = 2; FakeXHR.LOADING = 3; FakeXHR.DONE = 4;
  window.XMLHttpRequest = FakeXHR;

  var NativeFetch = window.fetch;
  window.fetch = function (input, init) {
    var u = (typeof input === 'string') ? input : (input && input.url) || '';
    var path = String(u).replace(/^https?:\/\/[^/]+/, '');
    if (path.indexOf('/api/') >= 0 || /^\/(?:sc|sd|attendance|client|sys|payment|school|comment|leaveOff|deviceManage|domainConfig|pickupSetting|operation|login)/.test(path)) {
      var bodyArg = init && init.body;
      if (normPath(path) === '/api/scStudent/studentImport' && typeof FormData !== 'undefined' && bodyArg instanceof FormData) {
        return new Promise(function (resolve) {
          handleStudentImportAsync(bodyArg, function (r) {
            if (window.Response) resolve(new Response(r.blob || r.body, { status: 200, headers: { 'Content-Type': r.contentType || 'application/json; charset=utf-8' } }));
            else resolve({ ok: true, status: 200, blob: function () { return Promise.resolve(r.blob || new Blob([r.body])); }, json: function () { return Promise.resolve(JSON.parse(r.body)); }, text: function () { return Promise.resolve(r.body); } });
          });
        });
      }
      var r = responseFor((init && init.method) || (input && input.method) || 'GET', path, bodyArg);
      if (window.Response) return Promise.resolve(new Response(r.blob || r.body, { status: 200, headers: { 'Content-Type': r.contentType || 'application/json; charset=utf-8' } }));
      return Promise.resolve({ ok: true, status: 200, blob: function () { return Promise.resolve(r.blob || new Blob([r.body])); }, json: function () { return Promise.resolve(JSON.parse(r.body)); }, text: function () { return Promise.resolve(r.body); } });
    }
    return NativeFetch.apply(this, arguments);
  };

  // ---------- 登录态 & 路由初始化 ----------
  try {
    localStorage.setItem('token', 'offline-token');
    localStorage.setItem('schoolVersion', '1.0.5');
    localStorage.setItem('accountFlag', 'true');
    if (D.asyncMenu && Object.keys(D.asyncMenu).length) {
      D.asyncMenu.DismissalSettings = true;
      localStorage.setItem('asyncMenu', JSON.stringify(D.asyncMenu));
    }
  } catch (e) {}

  var op = history.pushState, or = history.replaceState;
  function safeUrl(u) {
    if (u === undefined || u === null || u === '') return undefined;
    var s = String(u);
    if (s.charAt(0) === '#') return s;
    if (s.indexOf('file://') === 0) return undefined;
    if (/^https?:\/\//i.test(s)) {
      var hi = s.indexOf('#');
      if (hi >= 0) return s.slice(hi);
      try {
        var pn = new URL(s).pathname || '';
        if (pn && pn !== '/' && !/\.html$/i.test(pn) && pn.split('/').filter(Boolean).length === 1) {
          return '#' + pn;
        }
      } catch (e) {}
      return undefined;
    }
    return '#' + (s.charAt(0) === '/' ? s : '/' + s);
  }
  history.pushState = function (s, t, u) { var x = safeUrl(u); try { return x !== undefined ? op.call(history, s, t, x) : op.call(history, s, t); } catch (e) {} };
  history.replaceState = function (s, t, u) { var x = safeUrl(u); try { return x !== undefined ? or.call(history, s, t, x) : or.call(history, s, t); } catch (e) {} };

  var INITIAL_TARGET_ROUTE = '/home';
  (function () {
    var rawH = (location.hash || '').replace(/^#/, '').split('?')[0].replace(/^\/?https?:\/\/[^/]+/, '');
    if (rawH && rawH.charAt(0) === '/' && rawH !== '/' && rawH !== '/404' && !/\.html$/i.test(rawH)) {
      INITIAL_TARGET_ROUTE = rawH;
    } else {
      var initPage = new URLSearchParams(location.search).get('page');
      var pageMap = { 'students': '/studentMgmt', 'op-log': '/operationLog', 'grades': '/gradeMgmt', 'classes': '/classMgmt', 'teachers': '/teacherMgmt', 'school-year': '/schoolyearManagement', 'academic-years': '/schoolyearManagement' };
      INITIAL_TARGET_ROUTE = pageMap[initPage] || '/home';
      var targetHash = '#' + INITIAL_TARGET_ROUTE;
      try { op.call(history, {}, '', targetHash); } catch (e) { location.hash = targetHash; }
    }
  })();

  // 兜底：Vue 挂载后若落在根路径 / 或 404，自动切到初始目标路由（如 #/studentMgmt、#/gradeMgmt 或 /home）
  var _initialRouted = false;
  function ensureValidRoute() {
    try {
      var el = document.getElementById('app');
      var app = el && (el.__vue_app__ || (el._vnode && el._vnode.appContext));
      var r = app && app.config && app.config.globalProperties && app.config.globalProperties.$router;
      var cur = r && r.currentRoute && r.currentRoute.value;
      if (cur && (cur.path === '/' || cur.path === '/404' || !cur.matched || !cur.matched.length)) {
        var dest = !_initialRouted ? INITIAL_TARGET_ROUTE : '/home';
        _initialRouted = true;
        r.replace(dest).catch(function () { r.replace('/home'); });
      } else if (cur && cur.matched && cur.matched.length && !_initialRouted) {
        _initialRouted = true;
      }
    } catch (e) {}
  }
  var _tries = 0;
  var _t = setInterval(function () {
    ensureValidRoute();
    if (++_tries > 20) clearInterval(_t);
  }, 300);
  window.addEventListener('load', function () { setTimeout(ensureValidRoute, 300); });

  // 暴露给定制桥接层（用于批量导入学生直接写入真实端学生表与下载演示表）
  window.__SchoolMockDB = {
    get db() { return DB; },
    persist: persistDB,
    syncToOrgPages: syncToOrgPages,
    getChangeLogsForOrg: function () {
      return deepClone(DB.changeLogs || []);
    },
    getGraduatesForOrg: function () {
      var schoolSys = detectSchoolSystemFromGrades(DB.grades);
      return (DB.graduates || []).map(function (gr, idx) {
        var gObj = findGrade(gr.oldGradeId) || findGrade(gr.graduateGradeName) || findGrade(gr.oldGradeName);
        var gt = mapDbGradeToOrgType(gObj || { gradeName: gr.graduateGradeName || gr.oldGradeName, educationSection: gr.oldEducationSection }, schoolSys);
        var gLabel = gr.graduateGradeName || gr.oldGradeName || gt.stdName || '六年级';
        var cLabel = gr.oldClassName || '1班';
        var gy = String(gr.graduateYear || '2027').replace(/届$/, '');
        return {
          id: 'graduate-' + String(gr.studentId || gr.id),
          name: gr.studentName || '',
          studentId: String(gr.studentId || gr.id),
          gender: String(gr.sex) === '2' ? '女' : '男',
          sourceGrade: gt.stdName,
          sourceGradeDisplay: gLabel,
          sourceClass: cLabel,
          formerClass: gLabel + cLabel,
          guardian: '家长',
          phone: '',
          status: '已毕业',
          badgeStatus: '已归档',
          admissionYear: String(gr.entranceYear || ''),
          admissionDate: '',
          admissionType: '新生入学',
          graduationDate: String(gr.offTime || (gy + '-07-01')).slice(0, 10),
          graduationCohort: gy,
          certificateNo: 'BY-' + gy + String(idx + 1).padStart(4, '0'),
          note: '毕业档案已归档'
        };
      });
    },
    syncOrgGradesFromIframe: function (orgGrades) {
      if (!Array.isArray(orgGrades)) return;
      _suppressOrgPush = true;
      try {
        orgGrades.forEach(function (og) {
          var tg = DB.grades.find(function (g) { return String(g.id) === String(og.id); });
          if (!tg) return;
          var nextNm = String(og.displayName || og.name || tg.gradeName).trim();
          if (nextNm) {
            tg.gradeName = nextNm;
            tg.name = nextNm;
          }
          var dis = (og.status === '已停用' || og.status === '停用' || og.status === 'DISABLED');
          tg.disabled = dis;
          tg.status = dis ? 'DISABLED' : 'ENABLED';
          if (og.lead !== undefined) tg.leadName = og.lead;
          if (og.note !== undefined) tg.remark = og.note;
        });
        persistDB({ skipOrgPush: true });
        appendOpLog('年级管理', '年级配置', '同步更新年级显示名称或启停状态');
      } finally {
        _suppressOrgPush = false;
      }
      syncToOrgPages(true);
      try { window.dispatchEvent(new CustomEvent('zxh-pickup-exit-refresh', { detail: { scenario: 'org_grade_sync' } })); } catch (e) {}
    },
    syncOrgClassesFromIframe: function (orgClasses) {
      if (!Array.isArray(orgClasses)) return;
      _suppressOrgPush = true;
      try {
        var oldMap = {};
        (DB.classes || []).forEach(function (c) { oldMap[String(c.id)] = c; });
        var nextIds = {};
        var rebuilt = orgClasses.map(function (oc, idx) {
          var cid = String(oc.id);
          nextIds[cid] = true;
          var exist = oldMap[cid] || {};
          var gObj = DB.grades.find(function (g) { return String(g.id) === String(oc.gradeId); }) ||
            DB.grades.find(function (g) { return mapDbGradeToOrgType(g, detectSchoolSystemFromGrades(DB.grades)).stdName === oc.grade; }) ||
            DB.grades[0];
          var dis = (oc.status === '停用' || oc.status === '已停用' || oc.status === 'DISABLED');
          var cNum = Number(oc.classNumber) || parseOrgClassNumber(oc, idx + 1);
          return Object.assign({}, exist, {
            id: cid,
            schoolId: '2094347208544206848',
            gradeId: gObj ? gObj.id : oc.gradeId,
            gradeName: gObj ? gObj.gradeName : (oc.grade || ''),
            className: String(oc.name || exist.className || (cNum + '班')).trim(),
            name: String(oc.name || exist.className || (cNum + '班')).trim(),
            classNo: String(cNum).padStart(2, '0'),
            headTeacherName: oc.homeroom || '',
            teacherName: oc.homeroom || '',
            teachingTeachers: oc.teachingTeachers || exist.teachingTeachers || '',
            capacity: oc.capacity || exist.capacity || 55,
            status: dis ? 'DISABLED' : 'ENABLED',
            disabled: dis,
            createTime: exist.createTime || ((oc.createdAt || todayStr()) + ' 09:00:00'),
            remark: oc.note || ''
          });
        });
        if (DB.pickupSetting && DB.pickupSetting.classExitBindings) {
          Object.keys(DB.pickupSetting.classExitBindings).forEach(function (cid) {
            if (!nextIds[String(cid)]) {
              delete DB.pickupSetting.classExitBindings[cid];
              if (DB.pickupSetting.classExitSnapshots) delete DB.pickupSetting.classExitSnapshots[cid];
            }
          });
        }
        DB.classes = rebuilt;
        (DB.parents || []).forEach(function (pr) {
          var c = DB.classes.find(function (x) { return String(x.id) === String(pr.classId); });
          if (c) { pr.className = c.className; pr.gradeName = c.gradeName; }
        });
        persistDB({ skipOrgPush: true });
        appendOpLog('班级管理', '班级配置', '同步维护班级列表（当前共 ' + rebuilt.length + ' 个班级）');
      } finally {
        _suppressOrgPush = false;
      }
      syncToOrgPages(true);
      try { window.dispatchEvent(new CustomEvent('zxh-pickup-exit-refresh', { detail: { scenario: 'org_class_sync' } })); } catch (e) {}
    },
    syncOrgAcademicYearFromIframe: function (yearPayload) {
      if (!yearPayload || !yearPayload.startDate || !yearPayload.endDate) return;
      _suppressOrgPush = true;
      try {
        if (!DB.schoolYearAdjust) DB.schoolYearAdjust = { schoolId: '2094347208544206848', schoolName: '曲水一中' };
        var sy = String(yearPayload.academicYear || yearPayload.startDate.slice(0, 4));
        var nextSy = String((Number(sy) || 2026) + 1);
        DB.schoolYearAdjust.currentYear = Object.assign({}, DB.schoolYearAdjust.currentYear || {}, {
          startYear: sy,
          schoolYearCode: sy + '-' + nextSy,
          schoolYearName: sy + '-' + nextSy + '学年',
          startDate: yearPayload.startDate,
          endDate: yearPayload.endDate,
          status: 'CURRENT',
          statusDesc: '当前学年',
          ruleUpdateTime: nowStr()
        });
        if (yearPayload.nextStartDate && yearPayload.nextEndDate) {
          DB.schoolYearAdjust.nextYear = Object.assign({}, DB.schoolYearAdjust.nextYear || {}, {
            startYear: nextSy,
            schoolYearCode: nextSy + '-' + (Number(nextSy) + 1),
            schoolYearName: nextSy + '-' + (Number(nextSy) + 1) + '学年',
            startDate: yearPayload.nextStartDate,
            endDate: yearPayload.nextEndDate,
            status: 'NOT_STARTED',
            statusDesc: '未开始',
            ruleUpdateTime: nowStr()
          });
        }
        persistDB({ skipOrgPush: true });
        appendOpLog('学年管理', sy + '-' + nextSy + '学年', '调整当前学年日期为 ' + yearPayload.startDate + ' 至 ' + yearPayload.endDate);
      } finally {
        _suppressOrgPush = false;
      }
      syncToOrgPages(true);
    },
    applyPromotionBatchFromOrg: function (batch) {
      if (!batch || !batch.id || !Array.isArray(batch.results) || !batch.results.length) return false;
      if (!DB.appliedPromoBatchIds) DB.appliedPromoBatchIds = {};
      if (DB.appliedPromoBatchIds[String(batch.id)]) return false;
      _suppressOrgPush = true;
      try {
        var schoolSys = detectSchoolSystemFromGrades(DB.grades);
        // 若批次中自动补充了目标班级但尚未写入 DB.classes，先补齐
        if (Array.isArray(batch.targetClasses)) {
          batch.targetClasses.forEach(function (tc, idx) {
            if (!DB.classes.some(function (c) { return String(c.id) === String(tc.id); })) {
              var gMatch = DB.grades.find(function (g) { return String(g.id) === String(tc.gradeId); }) ||
                DB.grades.find(function (g) { return mapDbGradeToOrgType(g, schoolSys).stdName === tc.grade; });
              if (gMatch) {
                DB.classes.push({
                  id: String(tc.id), schoolId: '2094347208544206848', gradeId: gMatch.id, gradeName: gMatch.gradeName,
                  className: tc.name || ((idx + 1) + '班'), name: tc.name || ((idx + 1) + '班'),
                  classNo: String(parseOrgClassNumber(tc, idx + 1)).padStart(2, '0'),
                  studentNumber: '0', headTeacherName: tc.homeroom || '', status: 'ENABLED', disabled: false, createTime: nowStr()
                });
              }
            }
          });
        }
        var targetSyNum = Number(String(batch.academicYear || batch.effectiveDate || '').slice(0, 4)) || (Number(String((DB.schoolYearAdjust && DB.schoolYearAdjust.currentYear && DB.schoolYearAdjust.currentYear.startYear) || '2026')) || 2026);
        var beforeSyStr = String(targetSyNum - 1);
        var afterSyStr = String(targetSyNum);
        var effDate = String(batch.effectiveDate || todayStr()).slice(0, 10);
        var promotedCnt = 0, crossCnt = 0, repeatCnt = 0, gradCnt = 0, leaveCnt = 0;

        batch.results.forEach(function (r) {
          var sid = String(r.studentId || '');
          if (!sid || !r.result || r.result === '不做处理' || r.result === '待处理') return;
          var sIdx = DB.students.findIndex(function (s) { return String(s.id) === sid; });
          if (sIdx < 0) return;
          var st = DB.students[sIdx];
          var origGradeName = st.gradeName || r.sourceGrade || '';
          var origClassName = st.className || r.sourceClass || '';
          var origEntrance = String(st.entranceYear || r.sourceAdmissionYear || r.admissionYear || '').replace(/级$/, '').trim();
          var srcGObj = DB.grades.find(function (g) { return String(g.id) === String(st.gradeId || r.sourceGradeId); });
          var srcGt = mapDbGradeToOrgType(srcGObj || { gradeName: origGradeName, educationSection: st.educationSection }, schoolSys);

          if (r.result === '毕业') {
            DB.students.splice(sIdx, 1);
            var gyCohort = String((r.date || effDate || String(targetSyNum)).slice(0, 4));
            DB.graduates.unshift({
              id: st.id, studentId: st.id, studentName: st.name, type: 'GRADUATE',
              oldGradeId: st.gradeId, oldGradeName: origGradeName, oldClassId: st.classId, oldClassName: origClassName,
              oldEducationSection: (srcGObj && srcGObj.educationSection) || st.educationSection || srcGt.section || '',
              graduateGradeName: origGradeName, entranceYear: origEntrance || '2020', graduateYear: gyCohort,
              offTime: (r.date || effDate) + ' 09:00:00', createTime: nowStr(), sex: st.sex || '1',
              graduateId: nextId(), graduateStatus: 'VALID',
              _studentSnap: JSON.parse(JSON.stringify(st))
            });
            gradCnt++;
            DB.changeLogs.unshift({
              id: nextId(), batchId: String(batch.id),
              studentId: String(st.id), studentName: st.name, gender: String(st.sex) === '2' ? '女' : '男',
              effectiveDate: r.date || effDate,
              beforeAcademicYear: beforeSyStr, afterAcademicYear: '',
              changeType: 'GRADUATE', changeTypeText: '毕业',
              beforeClassText: origGradeName + ' ' + origClassName,
              afterClassText: '已毕业（' + gyCohort + '届）',
              beforeEntranceYear: origEntrance, afterEntranceYear: origEntrance,
              crossStage: false,
              note: '升班与毕业批次办理毕业，保留毕业前入学级' + (origEntrance ? origEntrance + '级' : '--') + '不变',
              sourceText: '升班与毕业台账'
            });
            return;
          }

          if (r.result === '转出') {
            DB.students.splice(sIdx, 1);
            DB.leaves.unshift({
              id: st.id, studentId: st.id, studentName: st.name, type: 'LEAVE',
              oldGradeId: st.gradeId, oldGradeName: origGradeName, oldClassId: st.classId, oldClassName: origClassName,
              oldEducationSection: (srcGObj && srcGObj.educationSection) || st.educationSection || srcGt.section || '',
              entranceYear: origEntrance || '2024', offTime: (r.date || effDate) + ' 00:00:00', sex: st.sex || '1',
              graduateId: nextId(), graduateStatus: 'VALID',
              _studentSnap: JSON.parse(JSON.stringify(st))
            });
            leaveCnt++;
            DB.changeLogs.unshift({
              id: nextId(), batchId: String(batch.id),
              studentId: String(st.id), studentName: st.name, gender: String(st.sex) === '2' ? '女' : '男',
              effectiveDate: r.date || effDate,
              beforeAcademicYear: beforeSyStr, afterAcademicYear: '',
              changeType: 'LEAVE', changeTypeText: '离校',
              beforeClassText: origGradeName + ' ' + origClassName,
              afterClassText: '已离校',
              beforeEntranceYear: origEntrance, afterEntranceYear: origEntrance,
              crossStage: false,
              note: '升班与毕业批次办理转出离校，保留原入学级' + (origEntrance ? origEntrance + '级' : '--') + '不变',
              sourceText: '升班与毕业台账'
            });
            return;
          }

          if (r.result === '升班' || r.result === '留级') {
            var tgtC = DB.classes.find(function (c) { return String(c.id) === String(r.targetClass); });
            var tgtG = (tgtC && DB.grades.find(function (g) { return String(g.id) === String(tgtC.gradeId); })) ||
              DB.grades.find(function (g) { return String(g.id) === String(r.targetGradeId); }) ||
              DB.grades.find(function (g) { return mapDbGradeToOrgType(g, schoolSys).gradeTypeId === r.targetGradeTypeId || mapDbGradeToOrgType(g, schoolSys).stdName === r.targetGrade; });
            if (!tgtG) return;
            var tgtGt = mapDbGradeToOrgType(tgtG, schoolSys);
            var isCross = Boolean(r.result === '升班' && srcGt.section && tgtGt.section && srcGt.section !== tgtGt.section);
            var calcNextEnt = String(targetSyNum - (Math.max(1, Number(tgtGt.order || 1)) - 1));
            var nextEnt = isCross ? String(r.afterAdmissionYear || calcNextEnt).replace(/级$/, '') : origEntrance;
            st.gradeId = tgtG.id;
            st.gradeName = tgtG.gradeName;
            if (tgtC) {
              st.classId = tgtC.id;
              st.className = tgtC.className;
            }
            st.educationSection = tgtG.educationSection || tgtGt.section || st.educationSection;
            if (nextEnt) st.entranceYear = nextEnt;
            if (isCross) {
              st.stageHistory = (st.stageHistory || []).concat([{ stage: srcGt.stage, admissionYear: origEntrance, completedAt: effDate, sourceGrade: origGradeName }]);
              crossCnt++;
            }
            if (r.result === '留级') repeatCnt++; else promotedCnt++;
            (DB.parents || []).forEach(function (pr) {
              if (String(pr.studentId) === String(st.id)) {
                pr.gradeId = st.gradeId;
                pr.gradeName = st.gradeName;
                pr.classId = st.classId;
                pr.className = st.className;
              }
            });
            var promoNote = isCross
              ? ('跨学段升班（' + srcGt.stage + '→' + tgtGt.stage + '），入学级由' + (origEntrance ? origEntrance + '级' : '--') + '自动重算为' + st.entranceYear + '级')
              : ('同学段' + r.result + '，入学级保持' + (st.entranceYear ? st.entranceYear + '级' : '--') + '不变');
            DB.changeLogs.unshift({
              id: nextId(), batchId: String(batch.id),
              studentId: String(st.id), studentName: st.name, gender: String(st.sex) === '2' ? '女' : '男',
              effectiveDate: effDate,
              beforeAcademicYear: beforeSyStr, afterAcademicYear: afterSyStr,
              changeType: r.result === '留级' ? 'REPEAT' : 'PROMOTE',
              changeTypeText: r.result,
              beforeClassText: origGradeName + ' ' + origClassName,
              afterClassText: st.gradeName + ' ' + st.className,
              beforeEntranceYear: origEntrance, afterEntranceYear: st.entranceYear,
              crossStage: isCross,
              note: promoNote,
              sourceText: '升班与毕业台账'
            });
          }
        });

        // 若生效目标学年高于当前学年，同步推进当前生效学年，确保后续在学生管理中跨学段转班/还原基准学年一致
        var curSyNow = Number(String((DB.schoolYearAdjust && DB.schoolYearAdjust.currentYear && DB.schoolYearAdjust.currentYear.startYear) || '2026')) || 2026;
        if (targetSyNum > curSyNow && DB.schoolYearAdjust && DB.schoolYearAdjust.currentYear) {
          DB.schoolYearAdjust.currentYear = Object.assign({}, DB.schoolYearAdjust.currentYear, {
            startYear: String(targetSyNum),
            schoolYearCode: targetSyNum + '-' + (targetSyNum + 1),
            schoolYearName: targetSyNum + '-' + (targetSyNum + 1) + '学年',
            startDate: targetSyNum + '-08-01',
            endDate: (targetSyNum + 1) + '-07-31'
          });
          DB.schoolYearAdjust.nextYear = Object.assign({}, DB.schoolYearAdjust.nextYear || {}, {
            startYear: String(targetSyNum + 1),
            schoolYearCode: (targetSyNum + 1) + '-' + (targetSyNum + 2),
            schoolYearName: (targetSyNum + 1) + '-' + (targetSyNum + 2) + '学年',
            startDate: (targetSyNum + 1) + '-08-01',
            endDate: (targetSyNum + 2) + '-07-31'
          });
        }

        DB.appliedPromoBatchIds[String(batch.id)] = nowStr();
        persistDB({ skipOrgPush: true });
        appendOpLog('升班与毕业', String(batch.id), '批次生效回写学生管理：升班 ' + promotedCnt + ' 人（其中跨学段重算入学级 ' + crossCnt + ' 人）、留级 ' + repeatCnt + ' 人、毕业 ' + gradCnt + ' 人' + (leaveCnt ? ('、离校 ' + leaveCnt + ' 人') : ''));
      } finally {
        _suppressOrgPush = false;
      }
      syncToOrgPages(false);
      return true;
    },
    recordFinishSchool: recordFinishSchool,
    simulateExitScenario: function (scenario) {
      ensurePhase2ExitData();
      var msg = '';
      if (scenario === 'reset') {
        var fresh = buildInitialDB();
        DB.grades = fresh.grades;
        DB.classes = fresh.classes;
        DB.devices = buildDefaultPhase2Devices();
        var gg = getActiveGradesAndClassesForExit();
        var def = buildDefaultClassExitBindings(gg);
        DB.pickupSetting.classExitBindings = def.bindings;
        DB.pickupSetting.classExitSnapshots = def.snapshots;
        DB.pickupSetting.exitKeyLabels = def.exitKeyLabels;
        DB.pickupSetting.fallbackExitKey = 'ALL_EXITS';
        DB.pickupSetting.fallbackExitSnapshot = '';
        DB.pickupSetting._exitSchemaVersion = 3;
        msg = '已恢复标准设备列表与班级放学出口初始配置';
      } else if (scenario === 'class_deleted') {
        // 模拟已配置出口的「三年级2班」在班级管理被删除
        var targetCls = (DB.classes || []).find(function (c) { return !c.disabled && c.status !== 'DISABLED' && c.gradeName === '三年级' && c.className === '2班'; }) ||
          (DB.classes || []).find(function (c) { return !c.disabled && c.status !== 'DISABLED' && DB.pickupSetting.classExitBindings[String(c.id)]; });
        if (targetCls) {
          var delLabel = (targetCls.gradeName || '') + (targetCls.className || '');
          DB.classes = DB.classes.filter(function (c) { return String(c.id) !== String(targetCls.id); });
          delete DB.pickupSetting.classExitBindings[String(targetCls.id)];
          delete DB.pickupSetting.classExitSnapshots[String(targetCls.id)];
          msg = '已模拟班级被删除：「' + delLabel + '」已从放学出口设置列表自动移除并清理历史绑定';
        } else {
          msg = '当前已无更多可模拟删除的示例班级，可先点击「恢复默认数据」';
        }
      } else if (scenario === 'class_added') {
        var g6 = (DB.grades || []).find(function (g) { return g.gradeName === '六年级' && !g.disabled; }) || DB.grades[2];
        var existNew = (DB.classes || []).some(function (c) { return String(c.gradeId) === String(g6.id) && c.className === '3班'; });
        var newCName = existNew ? ('新' + Math.floor(Math.random() * 9 + 4) + '班') : '3班';
        var newCid = 'SIM-CLS-' + Date.now();
        DB.classes.push({
          id: newCid, schoolId: '2094347208544206848', gradeId: g6.id, gradeName: g6.gradeName,
          className: newCName, name: newCName, classNo: '09', studentNumber: '0', status: 'ENABLED', disabled: false
        });
        msg = '已模拟新增班级：「' + g6.gradeName + newCName + '」自动进入待配置状态（点击底部保存将拦截并自动展开定位；重配前后台默认全部可用出口兜底播报）';
      } else if (scenario === 'exit_invalid') {
        // 模拟运营后台将「学校小门 - 学校小门」的播报/显示设备变更位置，导致原绑定该出口的二年级班级变为“配置失效”
        DB.devices.forEach(function (d) {
          if (d.linkageGroupName === '学校小门' && d.installationLocation === '学校小门' && isBroadcastOutputDevice(d)) {
            d.installationLocation = '学校北门';
          }
        });
        msg = '已模拟出口设备位置变更（学校小门→学校北门）：二年级原出口标记为“失效”（重配前后台按全部可用出口兜底播报；点击保存将拦截定位）';
      } else if (scenario === 'device_offline') {
        DB.devices.forEach(function (d) {
          if (d.linkageGroupName === '学校大门' && d.installationLocation === '学校大门' && isBroadcastOutputDevice(d)) {
            d.onlineStatus = 'OFFLINE';
            d.onlineStatusName = '离线';
          }
        });
        msg = '已模拟「学校大门 - 学校大门」播报/显示设备离线：出口绑定仍有效（非配置失效），并展示“设备离线”状态提醒';
      } else if (scenario === 'no_exits') {
        DB.devices.forEach(function (d) {
          if (isBroadcastOutputDevice(d)) {
            d.linkageGroupName = '';
          }
        });
        msg = '已模拟全校暂无可用放学出口（播报/显示设备均未分配联动分组）：放学记录照常生成，待设备配置后即可绑定出口';
      }
      persistDB();
      try { window.dispatchEvent(new CustomEvent('zxh-pickup-exit-refresh', { detail: { scenario: scenario, message: msg } })); } catch (e) {}
      return msg;
    },
    downloadDemoImportXlsx: function () {
      var blob = buildStudentImportXlsx(buildDemoImportRows(), false);
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '学生信息批量导入演示表（含多类异常）.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    },
    importStudents: function (newRecords) {
      var now = nowStr();
      (newRecords || []).forEach(function (r) {
        var g = findGrade(r.grade) || DB.grades[0];
        var c = findClass(r.className, g && g.id) || DB.classes.find(function (x) { return g && String(x.gradeId) === String(g.id); }) || DB.classes[0];
        var sid = nextId();
        DB.students.unshift({
          id: sid, name: r.name, studentNo: r.studentNo || null,
          sex: r.gender === '女' ? '2' : '1', birthday: r.birthday || null, address: null,
          schoolId: '2094347208544206848', gradeId: g ? g.id : '', gradeName: r.grade || (g ? g.gradeName : ''),
          classId: c ? c.id : '', className: r.className || (c ? c.className : ''),
          studentTypeName: r.studentType || '走读生', schoolYearStartYear: String(r.schoolYear || '2026'), entranceYear: String((Number(r.schoolYear || 2026) || 2026) - (Math.max(1, Number((g && g.standardNo) || 1) || 1) - 1)), createTime: now
        });
        (r.parents || []).slice(0, 5).forEach(function (pr) {
          DB.parents.unshift({
            id: nextId(), name: pr.name || '家长', phone: pr.phone || '',
            studentId: sid, studentName: r.name,
            gradeId: g ? g.id : '', classId: c ? c.id : '',
            gradeName: r.grade || '', className: r.className || '',
            studentTypeName: r.studentType || '走读生',
            relation: pr.relation || 'OTHER', relationName: pr.relation || '其他',
            createTime: now, status: 'NO_BINDING', statusName: '待认领'
          });
        });
      });
      persistDB();
    }
  };
})();
