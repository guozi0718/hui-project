/* 智小徽-学校端 1:1 离线底座 · 全量有状态 CRUD Mock 引擎（含筛选/分页/业务校验/跨模块联动/localStorage 持久化） */
(function () {
  'use strict';

  var BASE_STORE_KEY = 'zxh-school-replica-db-v1';
  var TENANT_SWITCH_KEY = 'zxh_school_active_tenant_v5';
  function resolveCanonicalTenantId(raw) {
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.resolveCanonicalSchoolId === 'function') {
      var cid = window.ZXHMoralCrossHub.resolveCanonicalSchoolId(raw);
      if (cid === 'sc-sy1x' || cid === '2094347208544206848') return cid;
    }
    var s = String(raw || '').trim();
    if (s === 'sc-sy1x' || s.indexOf('实验一小') >= 0) return 'sc-sy1x';
    return '2094347208544206848';
  }
  function getActiveTenantId() {
    try {
      return resolveCanonicalTenantId(localStorage.getItem(TENANT_SWITCH_KEY) || '2094347208544206848');
    } catch (e) {
      return '2094347208544206848';
    }
  }
  function getStoreKeyForTenant(tid) {
    return resolveCanonicalTenantId(tid || getActiveTenantId()) === 'sc-sy1x'
      ? (BASE_STORE_KEY + ':sc-sy1x')
      : BASE_STORE_KEY;
  }
  var STORE_KEY = getStoreKeyForTenant();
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

  // ---------- 持久化状态库（首次从真实快照初始化，后续所有增删改查实时持久化到 localStorage，支持按 schoolId 独立分桶硬隔离） ----------
  function buildInitialDB(optTenantId) {
    var tenantId = resolveCanonicalTenantId(optTenantId || getActiveTenantId());
    var isSy1x = (tenantId === 'sc-sy1x');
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
    var addresses = isSy1x
      ? [
          {
            id: 'ADDR-SY1X-01',
            schoolId: 'sc-sy1x',
            receiverName: '王瑶',
            receiverPhone: '13858016688',
            receiverDetailAddr: '浙江省杭州市西湖区文三路128号市实验一小德育处',
            defaulted: '1',
            _seq: 1001,
            _ver: 1
          }
        ]
      : snapRecords('POST|/api/scReceiverAddress/page');
    var schoolDetail = isSy1x
      ? {
          id: 'sc-sy1x',
          schoolId: 'sc-sy1x',
          schoolName: '市实验一小',
          province: '浙江省',
          city: '杭州市',
          district: '西湖区',
          regionText: '浙江省 / 杭州市 / 西湖区',
          operationMode: 'AGENT',
          operationModeName: '代理',
          agentId: 'agent-hangzhou-approved-demo',
          agentName: '杭州启航教育'
        }
      : Object.assign(
          { id: '2094347208544206848', schoolId: '2094347208544206848', schoolName: '曲水一中' },
          snapData('GET|/api/scReceiverAddress/schoolDetailById', { schoolName: '曲水一中' })
        );
    if (!isSy1x) {
      schoolDetail.id = '2094347208544206848';
      schoolDetail.schoolId = '2094347208544206848';
      schoolDetail.schoolName = schoolDetail.schoolName || '曲水一中';
    }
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
    var commentRecords = isSy1x
      ? [
          {
            id: 'CMT-SY1X-MAN-01',
            schoolId: 'sc-sy1x',
            schoolYear: '2026-2027学年',
            semester: '第一学期',
            studentName: '林晓乐',
            gradeName: '三年级',
            className: '2班',
            firstDimensionName: '德育',
            secondDimensionName: '公民道德与志愿服务实践素养',
            itemName: '乐于助人',
            commentType: 'PRAISE',
            starDelta: '3',
            evalMethod: 'MANUAL',
            evalMethodName: '常规点评',
            teacherName: '王瑶',
            issuerTeacherName: '王瑶',
            registrantName: '王瑶',
            registrantRole: 'TEACHER',
            registrantRoleName: '教师',
            teacherComment: '课间主动帮助同学整理散落课本与卫生角，表现优秀！',
            teacherCommentUrl: [],
            createTime: '2026-12-13 09:25:00'
          },
          {
            id: 'CMT-SY1X-MAN-02',
            schoolId: 'sc-sy1x',
            schoolYear: '2026-2027学年',
            semester: '第一学期',
            studentName: '王梓豪',
            gradeName: '三年级',
            className: '2班',
            firstDimensionName: '智育',
            secondDimensionName: '课堂学习与作业表现',
            itemName: '课堂纪律待加强',
            commentType: 'IMPROVE',
            starDelta: '1',
            evalMethod: 'MANUAL',
            evalMethodName: '常规点评',
            teacherName: '冯磊',
            issuerTeacherName: '冯磊',
            registrantName: '冯磊',
            registrantRole: 'TEACHER',
            registrantRoleName: '教师',
            teacherComment: '午读课偶有走神交谈，提醒后已及时改正。',
            teacherCommentUrl: [],
            createTime: '2026-12-12 14:40:00'
          }
        ]
      : snapRecords('POST|/api/comment/record/page');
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
        { id: '2094347208544206849', username: isSy1x ? '市实验一小' : '曲水一中', realName: '王校长', phone: '17344564564', roleId: '900001', roleName: '超级管理员', status: 'ENABLE', disabled: false, createTime: '2026-08-31 17:00:00' },
        { id: '2094349882232541185', username: 'zhao_teacher', realName: '赵老师', phone: '16734645756', roleId: '900002', roleName: '教务管理员', status: 'ENABLE', disabled: false, createTime: '2026-09-01 10:12:00' }
      ];
    }
    var userInfo = isSy1x
      ? { id: 'USR-SY1X-01', realName: '刘婧', orgName: '市实验一小', phone: '13858012345', username: '市实验一小' }
      : snapData('GET|/api/sc/user/userInfo', { realName: '王校长', orgName: '曲水一中', phone: '17344564564', username: '曲水一中' });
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
    STORE_KEY = getStoreKeyForTenant();
    try { localStorage.setItem(STORE_KEY, JSON.stringify(DB)); } catch (e) {}
    var isDefaultTenant = (getActiveTenantId() === '2094347208544206848');
    if (isDefaultTenant && !_suppressOrgPush && !(opts && opts.skipOrgPush)) {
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

﻿  // ---------- 德育点评卡（v0.5 定稿：套餐款式联动 + MP/DK 单条取消 + 执行冻结锁作废与恢复原状态 + 回收清点重置 + 跨端 localStorage 实时互通） ----------
  var SHARED_KEYS = {
    PACKAGES_V3: 'zxh_phase2_moral_card_packages_v3',
    PACKAGES_V2: 'zxh_phase2_moral_card_packages_v2',
    MINI_CARDS_V5: 'hui-project:miniapp:moral-cards:v5',
    MINI_CARDS: 'hui-project:miniapp:moral-cards:v2',
    MINI_EVALS: 'hui-project:miniapp:card-evals:v1',
    MINI_RECYCLES: 'hui-project:miniapp:card-recycle-logs:v1',
    MP_BRIDGE: 'zxh_school_mp_bridge_v5',
    AGENT_WALLET: 'zxh_phase2_agent_moral_wallet_v4',
    OPS_BIZ: 'zxh_phase2_moral_card_biz_v7'
  };

  function safeReadLsJson(k, fb) {
    try {
      var raw = localStorage.getItem(k);
      if (!raw) return fb;
      var v = JSON.parse(raw);
      return v == null ? fb : v;
    } catch (e) {
      return fb;
    }
  }
  function safeWriteLsJson(k, val) {
    try { localStorage.setItem(k, JSON.stringify(val)); } catch (e) {}
  }


  if (!window.__ZXHQrCode) {
    window.__ZXHQrCode = {
      toSvgString: function (payload, scale) {
        var sc = Math.max(2, Number(scale) || 4);
        var N = 25, pad = 2, total = (N + pad * 2) * sc;
        var grid = [];
        for (var r = 0; r < N; r++) { grid[r] = []; for (var c = 0; c < N; c++) grid[r][c] = null; }
        function placeFinder(or, oc) {
          for (var dr = -1; dr <= 7; dr++) {
            for (var dc = -1; dc <= 7; dc++) {
              var rr = or + dr, cc = oc + dc;
              if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
              var inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
              var isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
              var inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
              grid[rr][cc] = inOuter && (isBorder || inInner) ? 1 : 0;
            }
          }
        }
        placeFinder(0, 0); placeFinder(0, N - 7); placeFinder(N - 7, 0);
        for (var t = 8; t < N - 8; t++) {
          if (grid[6][t] === null) grid[6][t] = (t % 2 === 0) ? 1 : 0;
          if (grid[t][6] === null) grid[t][6] = (t % 2 === 0) ? 1 : 0;
        }
        for (var ar = -2; ar <= 2; ar++) {
          for (var ac = -2; ac <= 2; ac++) {
            var rr2 = N - 7 + ar, cc2 = N - 7 + ac;
            grid[rr2][cc2] = (Math.abs(ar) === 2 || Math.abs(ac) === 2 || (ar === 0 && ac === 0)) ? 1 : 0;
          }
        }
        var str = String(payload || 'ZXH-MPC');
        var seed = 2166136261 >>> 0;
        for (var i = 0; i < str.length; i++) {
          seed ^= str.charCodeAt(i);
          seed = Math.imul(seed, 16777619) >>> 0;
        }
        var idx = 0;
        for (var y = 0; y < N; y++) {
          for (var x = 0; x < N; x++) {
            if (grid[y][x] !== null) continue;
            var ch = str.charCodeAt(idx % str.length);
            var h = (seed ^ Math.imul(x + 11, 2654435761) ^ Math.imul(y + 23, 2246822519) ^ Math.imul(ch, 3266489917)) >>> 0;
            grid[y][x] = ((h >>> ((idx % 13) + 3)) & 1) ? 1 : 0;
            idx++;
          }
        }
        var rects = [];
        for (var ry = 0; ry < N; ry++) {
          for (var rx = 0; rx < N; rx++) {
            if (grid[ry][rx] === 1) {
              rects.push('<rect x="' + ((rx + pad) * sc) + '" y="' + ((ry + pad) * sc) + '" width="' + sc + '" height="' + sc + '"/>');
            }
          }
        }
        return '<svg xmlns="http://www.w3.org/2000/svg" width="' + total + '" height="' + total + '" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#ffffff"/><g fill="#111827">' + rects.join('') + '</g></svg>';
      },
      toSvgDataUrl: function (payload, scale) {
        return 'data:image/svg+xml;utf8,' + encodeURIComponent(this.toSvgString(payload, scale));
      }
    };
  }

  function fnv1aHex32(str, seed) {
    var h = (seed !== undefined ? seed : 0x811c9dc5) >>> 0;
    var s = String(str || '');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ('00000000' + h.toString(16).toUpperCase()).slice(-8);
  }
  function makeMoralCardUid(seedKey) {
    return 'UID-' + fnv1aHex32('UIDA|' + seedKey, 0x811c9dc5) + fnv1aHex32('UIDB|' + seedKey, 0x9e3779b9);
  }
  function makeMoralRfidHex(seedKey) {
    return 'E2801170' + fnv1aHex32('RFID1|' + seedKey, 0x27d4eb2d) + fnv1aHex32('RFID2|' + seedKey, 0x165667b1);
  }
  function makeMoralSecToken(cardUid, cardNo, cycleNo) {
    var raw = String(cardUid || '') + '|' + String(cardNo || '') + '|CYCLE:' + String(cycleNo || 1) + '|ZXH_MPC_SECRET_2026';
    return 'SIG-' + fnv1aHex32(raw, 0x811c9dc5) + fnv1aHex32('ROT|' + raw, 0x85ebca6b);
  }
  function makeStyleSampleSvg(styleTitle, medium, accent, subText) {
    var isRfid = medium === 'RFID_QR';
    var badge = isRfid ? 'RFID点评卡 · 13.56MHz' : '二维码点评卡 · 环保覆膜';
    var bgEnd = isRfid ? '#e8f1ff' : '#e6f9ef';
    var col = accent || (isRfid ? '#0052d9' : '#009848');
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="202" viewBox="0 0 320 202">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="' + bgEnd + '"/></linearGradient></defs>' +
      '<rect x="3" y="3" width="314" height="196" rx="16" fill="url(#g)" stroke="' + col + '" stroke-width="2.5"/>' +
      '<rect x="18" y="18" width="136" height="24" rx="12" fill="' + col + '" opacity="0.12"/>' +
      '<text x="86" y="34" font-family="Microsoft YaHei, sans-serif" font-size="11" font-weight="700" fill="' + col + '" text-anchor="middle">' + badge + '</text>' +
      '<text x="20" y="82" font-family="Microsoft YaHei, sans-serif" font-size="18" font-weight="700" fill="#1d2129">' + String(styleTitle || '标准点评卡').slice(0, 12) + '</text>' +
      '<text x="20" y="108" font-family="Microsoft YaHei, sans-serif" font-size="12" fill="#4e5969">' + String(subText || '规格：85.5mm × 54mm 标准圆角卡') + '</text>' +
      '<rect x="240" y="114" width="56" height="56" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>' +
      '<rect x="250" y="124" width="14" height="14" fill="' + col + '"/><rect x="272" y="124" width="14" height="14" fill="' + col + '"/>' +
      '<rect x="250" y="146" width="14" height="14" fill="' + col + '"/><rect x="272" y="146" width="14" height="14" fill="#94a3b8"/>' +
      '<text x="20" y="168" font-family="Microsoft YaHei, sans-serif" font-size="11.5" fill="#86909c">智小徽 · 校园德育点评卡定制样卡</text>' +
      '</svg>';
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  function getCurrentSchoolName() {
    return (DB && DB.schoolDetail && DB.schoolDetail.schoolName) || (DB && DB.userInfo && DB.userInfo.orgName) || (getActiveTenantId() === 'sc-sy1x' ? '市实验一小' : '曲水一中');
  }

  function getCurrentCanonicalSchoolId() {
    var raw = (DB && DB.schoolDetail && (DB.schoolDetail.schoolId || DB.schoolDetail.id || DB.schoolDetail.schoolName)) || getActiveTenantId();
    return resolveCanonicalTenantId(raw);
  }

  function resolveAnyRecordSchoolId(rec) {
    if (!rec || typeof rec !== 'object') return '';
    var raw = rec.schoolId || rec.schoolName || rec.school || '';
    if (!String(raw).trim()) return '';
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.resolveCanonicalSchoolId === 'function') {
      return window.ZXHMoralCrossHub.resolveCanonicalSchoolId(raw);
    }
    var s = String(raw).trim();
    if (s === 'sc-sy1x' || s.indexOf('市实验一小') >= 0) return 'sc-sy1x';
    if (s === '2094347208544206848' || s === 'SCH-QSYZ' || s.indexOf('曲水一中') >= 0) return '2094347208544206848';
    return s;
  }

  function getResolvedCurrentSchoolOwnership() {
    var sid = getCurrentCanonicalSchoolId();
    var sName = getCurrentSchoolName();
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.resolveSchoolOwnership === 'function') {
      var resolved = window.ZXHMoralCrossHub.resolveSchoolOwnership(sid, sName);
      if (DB && DB.schoolDetail) {
        if (DB.schoolDetail.operationMode === 'DIRECT') {
          resolved.mode = '直营';
          resolved.operationMode = 'DIRECT';
          resolved.agentId = '';
          resolved.agentName = '';
        } else if (DB.schoolDetail.regionText) {
          resolved.regionText = DB.schoolDetail.regionText;
        }
      }
      return resolved;
    }
    return {
      schoolId: sid,
      schoolName: sName,
      regionText: (DB && DB.schoolDetail && DB.schoolDetail.regionText) || (sid === 'sc-sy1x' ? '浙江省 / 杭州市 / 西湖区' : '西藏自治区 / 拉萨市 / 曲水县'),
      mode: (DB && DB.schoolDetail && DB.schoolDetail.operationMode === 'DIRECT') ? '直营' : '代理',
      operationMode: (DB && DB.schoolDetail && DB.schoolDetail.operationMode === 'DIRECT') ? 'DIRECT' : 'AGENT',
      agentId: 'agent-hangzhou-approved-demo',
      agentName: '杭州启航教育'
    };
  }

  function validateRawPositiveIntStrict(rawVal, min, max, label) {
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.validateRawPositiveInt === 'function') {
      return window.ZXHMoralCrossHub.validateRawPositiveInt(rawVal, min, max, label);
    }
    var rawStr = String(rawVal == null ? '' : rawVal);
    var trimmed = rawStr.trim();
    if (!trimmed || !/^\d+$/.test(trimmed)) {
      return { valid: false, value: NaN, message: (label || '数值') + '须为 ' + min + '～' + max + ' 的正整数' };
    }
    var n = Number(trimmed);
    if (!Number.isSafeInteger(n) || n < min || n > max) {
      return { valid: false, value: NaN, message: (label || '数值') + '须为 ' + min + '～' + max + ' 的正整数' };
    }
    return { valid: true, value: n, message: '' };
  }

  function buildBuiltinDefaultPackages(schoolName) {
    var sName = schoolName || '本校';
    return [
      {
        packageId: 'pkg-rfid-std-01',
        productId: 'product-mc-rfid-1',
        cardMedium: 'RFID_QR',
        cardMediumName: 'RFID点评卡',
        styleName: 'RFID标准点评卡',
        packageName: '【RFID标准点评卡】校园高频循环款',
        previewUrl: makeStyleSampleSvg('RFID标准点评卡', 'RFID_QR', '#0052d9', '双面哑膜 PVC + 13.56MHz 芯片 + 防伪码'),
        pdfName: sName + '_RFID标准点评卡_85.5x54mm印刷版式.pdf',
        status: 'ENABLED'
      },
      {
        packageId: 'pkg-rfid-star-02',
        productId: 'product-mc-rfid-2',
        cardMedium: 'RFID_QR',
        cardMediumName: 'RFID点评卡',
        styleName: 'RFID星光荣誉卡',
        packageName: '【RFID星光荣誉卡】珠光厚卡典藏款',
        previewUrl: makeStyleSampleSvg('RFID星光荣誉卡', 'RFID_QR', '#2b5aed', '珠光磨砂厚卡 + 芯片 + 独立防伪二维码'),
        pdfName: sName + '_RFID星光荣誉卡_85.5x54mm印刷版式.pdf',
        status: 'ENABLED'
      },
      {
        packageId: 'pkg-qr-std-01',
        productId: 'product-mc-qr-1',
        cardMedium: 'PAPER_QR',
        cardMediumName: '二维码点评卡',
        styleName: '二维码标准点评卡',
        packageName: '【二维码标准点评卡】环保覆膜标准款',
        previewUrl: makeStyleSampleSvg('二维码标准点评卡', 'PAPER_QR', '#009848', '350g 铜版纸双面覆膜 + 防伪二维码'),
        pdfName: sName + '_二维码标准点评卡_85.5x54mm印刷版式.pdf',
        status: 'ENABLED'
      },
      {
        packageId: 'pkg-qr-lite-02',
        productId: 'product-mc-qr-2',
        cardMedium: 'PAPER_QR',
        cardMediumName: '二维码点评卡',
        styleName: '二维码轻享书签卡',
        packageName: '【二维码轻享书签卡】随堂激励便携款',
        previewUrl: makeStyleSampleSvg('二维码轻享书签卡', 'PAPER_QR', '#00a870', '轻量化圆角书签卡 + 一卡一码防伪'),
        pdfName: sName + '_二维码轻享书签卡_85.5x54mm印刷版式.pdf',
        status: 'ENABLED'
      }
    ];
  }

  function getEffectiveSchoolPackageConfig() {
    var schoolName = getCurrentSchoolName();
    var store = safeReadLsJson(SHARED_KEYS.PACKAGES_V3, null) || safeReadLsJson(SHARED_KEYS.PACKAGES_V2, null);
    var matched = null;
    if (store && typeof store === 'object') {
      if (store['SCHOOL_NAME:' + schoolName]) matched = store['SCHOOL_NAME:' + schoolName];
      else {
        var keys = Object.keys(store);
        for (var i = 0; i < keys.length; i++) {
          var item = store[keys[i]];
          if (item && typeof item === 'object' && (item.ownerName === schoolName || item.ownerName === '市实验一小')) {
            matched = item;
            if (item.ownerName === schoolName) break;
          }
        }
      }
    }
    var builtins = buildBuiltinDefaultPackages(schoolName);
    var pkgs = [];
    if (matched && Array.isArray(matched.packages) && matched.packages.length) {
      matched.packages.forEach(function (p, idx) {
        var catStr = String(p.category || p.cardMediumName || '');
        var isRfid = catStr.indexOf('RFID') >= 0 || p.cardMedium === 'RFID_QR';
        var med = isRfid ? 'RFID_QR' : 'PAPER_QR';
        var styleNm = String(p.modelName || p.styleName || (isRfid ? 'RFID标准点评卡' : '二维码标准点评卡')).replace(/积分卡/g, '点评卡');
        var pkgNm = String(p.name || p.packageName || ('【' + styleNm + '】德育点评卡')).replace(/积分卡/g, '点评卡');
        pkgs.push({
          packageId: String(p.packageId || ('pkg-ext-' + idx)),
          productId: String(p.productId || ''),
          cardMedium: med,
          cardMediumName: isRfid ? 'RFID点评卡' : '二维码点评卡',
          styleName: styleNm,
          packageName: pkgNm,
          previewUrl: (p.preview && p.preview.url) || p.previewUrl || makeStyleSampleSvg(styleNm, med),
          pdfName: (p.files && p.files.vector && p.files.vector.name) || p.pdfName || (schoolName + '_' + styleNm + '_正反面矢量版式_85.5x54mm.pdf'),
          status: p.disabled || p.status === 'DISABLED' ? 'DISABLED' : 'ENABLED'
        });
      });
    }
    if (!pkgs.some(function (x) { return x.cardMedium === 'RFID_QR' && x.status === 'ENABLED'; })) {
      pkgs.push(builtins[0]);
    }
    if (!pkgs.some(function (x) { return x.cardMedium === 'PAPER_QR' && x.status === 'ENABLED'; })) {
      pkgs.push(builtins[2]);
    }
    if (pkgs.length < 3) {
      builtins.forEach(function (bp) {
        if (!pkgs.some(function (ep) { return ep.packageId === bp.packageId || ep.styleName === bp.styleName; })) {
          pkgs.push(bp);
        }
      });
    }
    var sim = (DB && DB._moralSimFlags) || {};
    var startDay = Number(sim.overrideStartDay || (matched && matched.startDay) || 1);
    var endDay = Number(sim.overrideEndDay || (matched && matched.endDay) || 28);
    var paidMin = Number(sim.overridePaidMin || (matched && matched.paidMin) || 300);
    var paidDefault = Number(sim.overridePaidDefault || (matched && matched.paidDefault) || 500);
    var paidMax = Number((matched && matched.paidMax) || 100000);
    if (paidDefault < paidMin) paidDefault = paidMin;
    var rfidFreeLimit = (matched && matched.rfidFreeLimit !== undefined && matched.rfidFreeLimit !== null && Number.isFinite(Number(matched.rfidFreeLimit))) ? Number(matched.rfidFreeLimit) : 100;
    var qrFreeLimit = (matched && matched.qrFreeLimit !== undefined && matched.qrFreeLimit !== null && Number.isFinite(Number(matched.qrFreeLimit))) ? Number(matched.qrFreeLimit) : 100;
    var enabled = sim.schoolDisabled ? false : (matched && matched.enabled !== undefined ? Boolean(matched.enabled) : true);
    return {
      enabled: enabled,
      startDay: startDay,
      endDay: endDay,
      paidMin: paidMin,
      paidDefault: paidDefault,
      paidMax: paidMax,
      rfidFreeLimit: rfidFreeLimit,
      qrFreeLimit: qrFreeLimit,
      packages: pkgs
    };
  }

  function calcRemainingFreeQuota() {
    var cfg = getEffectiveSchoolPackageConfig();
    var usedRfid = 0, usedQr = 0;
    (DB.moralCardMpBatches || []).forEach(function (mp) {
      (mp.dkList || []).forEach(function (dk) {
        if (dk.dkStatus === 'CANCELED') return;
        var fq = Number(dk.freeQty || 0);
        if (dk.cardMedium === 'RFID_QR') usedRfid += fq;
        else usedQr += fq;
      });
    });
    return {
      rfidRemaining: Math.max(0, cfg.rfidFreeLimit - usedRfid),
      qrRemaining: Math.max(0, cfg.qrFreeLimit - usedQr)
    };
  }

  function findDimensionNodes(firstId, secondId) {
    var tree = DB.moralDimensionTree || [];
    var d1 = null, d2 = null;
    for (var i = 0; i < tree.length; i++) {
      var top = tree[i];
      if (String(top.id) === String(firstId)) d1 = top;
      var ch = top.children || [];
      for (var j = 0; j < ch.length; j++) {
        if (String(ch[j].id) === String(secondId || firstId)) {
          d2 = ch[j];
          if (!d1) d1 = top;
        }
      }
    }
    return { d1: d1, d2: d2 };
  }

  function resolveMoralDimensionInfo(dimId, optFirstId) {
    var tree = DB.moralDimensionTree || [];
    var target = String(dimId || '');
    for (var i = 0; i < tree.length; i++) {
      var d1 = tree[i];
      if (String(d1.id) === target && !optFirstId) {
        var defChild = (d1.children && d1.children[0]) || null;
        return {
          firstDimensionId: String(d1.id),
          firstDimensionName: d1.dimensionName,
          secondDimensionId: defChild ? String(defChild.id) : '',
          secondDimensionName: defChild ? defChild.dimensionName : '',
          dimensionText: d1.dimensionName + (defChild ? ('-' + defChild.dimensionName) : '')
        };
      }
      var ch = d1.children || [];
      for (var j = 0; j < ch.length; j++) {
        var d2 = ch[j];
        if (String(d2.id) === target) {
          return {
            firstDimensionId: String(d1.id),
            firstDimensionName: d1.dimensionName,
            secondDimensionId: String(d2.id),
            secondDimensionName: d2.dimensionName,
            dimensionText: d1.dimensionName + '-' + d2.dimensionName
          };
        }
      }
    }
    return { firstDimensionId: '', firstDimensionName: '', secondDimensionId: '', secondDimensionName: '', dimensionText: '' };
  }

  function findGeneralPraiseItemForSecondDim(secondDimId) {
    if (!secondDimId) return null;
    return (DB.moralItems || []).find(function (it) {
      return it.commentType === 'PRAISE' &&
        Boolean(it.isGeneral) &&
        String(it.dimensionId) === String(secondDimId) &&
        Number(it.enabled !== undefined ? it.enabled : 1) !== 0;
    }) || null;
  }

  function inspectCardOrTemplateEvalValidity(obj) {
    if (!obj) return { valid: false, reason: '关联评价内容已删除', latestFirstDimName: '', latestSecondDimName: '', latestItemName: '' };
    var nodes = findDimensionNodes(obj.firstDimensionId, obj.secondDimensionId);
    if (!nodes.d1 || !nodes.d2) {
      return {
        valid: false,
        reason: '关联评价内容已删除',
        latestFirstDimName: obj.firstDimensionName || '--',
        latestSecondDimName: obj.secondDimensionName || '--',
        latestItemName: obj.itemName || '通用'
      };
    }
    var isGeneralCard = Boolean(obj.isGeneralCard) || !String(obj.itemId || '').trim();
    if (isGeneralCard) {
      var genItem = findGeneralPraiseItemForSecondDim(nodes.d2.id);
      if (!genItem) {
        return {
          valid: false,
          reason: '当前维度未配置通用表扬项',
          generalMissing: true,
          latestFirstDimName: nodes.d1.dimensionName,
          latestSecondDimName: nodes.d2.dimensionName,
          latestItemName: '通用（未配置通用表扬项）'
        };
      }
      return {
        valid: true,
        reason: '',
        isGeneralCard: true,
        latestFirstDimName: nodes.d1.dimensionName,
        latestSecondDimName: nodes.d2.dimensionName,
        latestItemName: genItem.itemName
      };
    }
    var specItem = (DB.moralItems || []).find(function (it) {
      return String(it.id) === String(obj.itemId) && it.commentType === 'PRAISE';
    });
    if (!specItem) {
      return {
        valid: false,
        reason: '关联评价内容已删除',
        specifiedDeleted: true,
        latestFirstDimName: nodes.d1.dimensionName,
        latestSecondDimName: nodes.d2.dimensionName,
        latestItemName: (obj.itemName || '--') + '（已删除）'
      };
    }
    return {
      valid: true,
      reason: '',
      isGeneralCard: false,
      latestFirstDimName: nodes.d1.dimensionName,
      latestSecondDimName: nodes.d2.dimensionName,
      latestItemName: specItem.itemName
    };
  }

  function buildMoralCardQrPayload(card) {
    var c = card || {};
    var ev = inspectCardOrTemplateEvalValidity(c);
    return {
      ver: 'ZXH-MPC-V05',
      cardType: c.cardMedium === 'PAPER_QR' ? '二维码点评卡' : 'RFID点评卡',
      styleName: c.styleName || '',
      cardName: c.cardTemplateName || '',
      firstDimension: ev.latestFirstDimName || c.firstDimensionName || '',
      secondDimension: ev.latestSecondDimName || c.secondDimensionName || '',
      itemName: c.isGeneralCard ? ('通用（' + (ev.latestItemName || '按二级维度通用项') + '）') : (ev.latestItemName || c.itemName || ''),
      score: '+' + String(c.scoreValue || 0),
      cardNo: c.cardNo || '',
      cardUid: c.cardUid || '',
      secToken: c.secToken || '',
      cycleCount: c.cycleCount || 1
    };
  }

  function cardStatusLabel(st) {
    if (st === 'UNUSED') return '待使用';
    if (st === 'USED') return '已使用';
    if (st === 'VOID') return '已作废';
    return '待使用';
  }

  function dkStatusLabel(st) {
    var m = {
      WAIT_ORDER: '待下单',
      WAIT_PRODUCE: '待生产',
      PRODUCING: '生产中',
      SHIPPED: '已发货',
      RECEIVED: '已收货',
      CANCELED: '已取消'
    };
    return m[st] || '待下单';
  }

  function resolveUnifiedSchoolCode(schoolName, schoolId) {
    var s = String(schoolName || '').trim();
    var map = {
      '市实验一小': '1001',
      '曲水一中': '1002',
      '杭州市采荷第二小学': '1003',
      '城南外国语': '1004',
      '运河实验学校': '1005',
      '启明中学': '1006',
      '市实验二小': '1007',
      '滨江实验中学': '1008'
    };
    if (map[s]) return map[s];
    if (String(schoolId || '') === 'sc-sy1x') return '1001';
    if (String(schoolId || '') === 'sc-qsyz') return '1002';
    var h = 0;
    var src = s || String(schoolId || '1002');
    for (var i = 0; i < src.length; i++) h = (h * 31 + src.charCodeAt(i)) % 7000;
    return String(2000 + h);
  }

  function createPhysicalCardsForDk(tpl, mpNo, mcNo, dkNo, count, createdTime, customCardNos) {
    if (!Array.isArray(DB.moralCardInstances)) DB.moralCardInstances = [];
    if (!DB.moralCardSeq || typeof DB.moralCardSeq !== 'object') {
      DB.moralCardSeq = {};
    }
    var isRfid = tpl.cardMedium === 'RFID_QR';
    var curSid = getCurrentCanonicalSchoolId();
    var schoolCode = resolveUnifiedSchoolCode(getCurrentSchoolName(), curSid);
    var dtRaw = String(createdTime || nowStr()).replace(/\D/g, '');
    var yymmdd = dtRaw.length >= 8 ? dtRaw.slice(2, 8) : '261214';
    var typeCode = isRfid ? '1' : '2';
    var seqKey = yymmdd + '_' + schoolCode + '_' + typeCode;
    var out = [];
    for (var i = 0; i < count; i++) {
      var cardNo;
      if (Array.isArray(customCardNos) && customCardNos[i]) {
        cardNo = String(customCardNos[i]);
      } else {
        DB.moralCardSeq[seqKey] = (Number(DB.moralCardSeq[seqKey]) || 0) + 1;
        cardNo = 'DP' + yymmdd + schoolCode + typeCode + String(DB.moralCardSeq[seqKey]).padStart(5, '0');
      }
      var uidSeed = mpNo + '|' + dkNo + '|' + cardNo + '|' + tpl.id;
      var cardUid = makeMoralCardUid(uidSeed);
      var inst = {
        id: 'CARD-' + cardNo,
        schoolId: curSid,
        schoolName: getCurrentSchoolName(),
        cardNo: cardNo,
        cardUid: cardUid,
        secToken: makeMoralSecToken(cardUid, cardNo, 1),
        rfidChipNo: isRfid ? makeMoralRfidHex(uidSeed) : '--',
        mpNo: mpNo,
        mcNo: mcNo || '',
        dkNo: dkNo || '',
        templateId: tpl.id,
        cardTemplateName: tpl.cardTemplateName,
        cardMedium: tpl.cardMedium,
        cardMediumName: isRfid ? 'RFID点评卡' : '二维码点评卡',
        packageId: tpl.packageId || '',
        styleName: tpl.styleName || (isRfid ? 'RFID标准点评卡' : '二维码标准点评卡'),
        firstDimensionId: tpl.firstDimensionId,
        firstDimensionName: tpl.firstDimensionName,
        secondDimensionId: tpl.secondDimensionId,
        secondDimensionName: tpl.secondDimensionName,
        dimensionText: tpl.dimensionText,
        isGeneralCard: Boolean(tpl.isGeneralCard) || !String(tpl.itemId || '').trim(),
        itemId: String(tpl.itemId || ''),
        itemName: tpl.isGeneralCard || !tpl.itemId ? '通用' : tpl.itemName,
        scoreValue: Number(tpl.scoreValue) || 5,
        status: 'UNUSED',
        statusName: '待使用',
        prevStatusBeforeVoid: '',
        voidReason: '',
        activeVoidRecordId: '',
        recycledPendingReset: false,
        lastRecycleTime: '',
        lastRecycleOperator: '',
        recycleSnapshotStatus: '',
        cycleCount: 1,
        totalUsedTimes: 0,
        lastStudentName: '',
        lastGradeName: '',
        lastClassName: '',
        lastUsedTime: '',
        madeTime: createdTime || nowStr(),
        createdTime: createdTime || nowStr()
      };
      DB.moralCardInstances.push(inst);
      out.push(inst);
    }
    return out;
  }

  function recalcMpBatchAggregates(mp) {
    if (!mp) return;
    var dks = Array.isArray(mp.dkList) ? mp.dkList : [];
    var activeDks = dks.filter(function (d) { return d.dkStatus !== 'CANCELED'; });
    var tplSet = {};
    var sumCnt = 0;
    activeDks.forEach(function (d) {
      tplSet[String(d.templateId || d.dkNo)] = true;
      sumCnt += Number(d.count || 0);
    });
    mp.validTypeCount = Object.keys(tplSet).length;
    mp.validTotalCount = sumCnt;
    if (dks.length > 0 && activeDks.length === 0) {
      mp.mpStatus = 'CANCELED';
      mp.mpStatusName = '已取消';
    } else {
      mp.mpStatusName = dkStatusLabel(mp.mpStatus);
    }
    // 7天自动确认收货检测（签收满 7 天自动转为已收货，人工与自动先完成者生效）
    if (mp.mpStatus === 'SHIPPED' && mp.signedTime) {
      var signedMs = Date.parse(String(mp.signedTime).replace(' ', 'T'));
      if (!isNaN(signedMs) && (Date.now() - signedMs >= 7 * 86400000)) {
        var autoTs = new Date(signedMs + 7 * 86400000);
        var p2 = function (n) { return String(n).padStart(2, '0'); };
        var autoStr = autoTs.getFullYear() + '-' + p2(autoTs.getMonth() + 1) + '-' + p2(autoTs.getDate()) + ' ' + p2(autoTs.getHours()) + ':' + p2(autoTs.getMinutes()) + ':' + p2(autoTs.getSeconds());
        mp.mpStatus = 'RECEIVED';
        mp.mpStatusName = '已收货';
        mp.receiveTime = autoStr;
        mp.receiveMode = 'AUTO_7D';
        activeDks.forEach(function (d) {
          if (d.dkStatus === 'SHIPPED') {
            d.dkStatus = 'RECEIVED';
            d.dkStatusName = '已收货';
          }
        });
        if (Array.isArray(mp.timeline) && !mp.timeline.some(function (tl) { return String(tl.title || '').indexOf('收货') >= 0; })) {
          mp.timeline.unshift({ time: autoStr, title: '物流签收满 7 天，系统已自动完成确认收货' });
        }
      }
    }
  }

  function recalcMoralCardStats() {
    var tpls = DB.moralCardTemplates || [];
    var insts = DB.moralCardInstances || [];
    var mps = DB.moralCardMpBatches || [];
    mps.forEach(recalcMpBatchAggregates);
    tpls.forEach(function (t) {
      var tid = String(t.id);
      var myCards = insts.filter(function (c) { return String(c.templateId) === tid; });
      t.unusedCount = myCards.filter(function (c) { return c.status === 'UNUSED'; }).length;
      t.usedCount = myCards.filter(function (c) { return c.status === 'USED'; }).length;
      t.voidCount = myCards.filter(function (c) { return c.status === 'VOID'; }).length;
      t.madeCount = t.unusedCount + t.usedCount + t.voidCount;
      t.deliveredCount = t.madeCount;
      var pendingSum = 0;
      mps.forEach(function (mp) {
        (mp.dkList || []).forEach(function (dk) {
          if (String(dk.templateId) === tid) {
            if (dk.dkStatus === 'WAIT_ORDER' || dk.dkStatus === 'WAIT_PRODUCE' || dk.dkStatus === 'PRODUCING') {
              pendingSum += Number(dk.count || 0);
            }
          }
        });
      });
      t.pendingMakeCount = pendingSum;
      t.generatedCount = t.madeCount + pendingSum;
      t.everSubmitted = (t.madeCount > 0 || pendingSum > 0);
      var ev = inspectCardOrTemplateEvalValidity(t);
      t.evalContentValid = ev.valid;
      t.evalInvalidReason = ev.reason || '';
      t.generalItemMissing = Boolean(ev.generalMissing);
      t.specifiedItemDeleted = Boolean(ev.specifiedDeleted);
      t.firstDimensionName = ev.latestFirstDimName || t.firstDimensionName;
      t.secondDimensionName = ev.latestSecondDimName || t.secondDimensionName;
      t.dimensionText = (t.firstDimensionName || '') + (t.secondDimensionName ? ('-' + t.secondDimensionName) : '');
      if (!t.isGeneralCard && t.itemId && ev.valid && ev.latestItemName) {
        t.itemName = ev.latestItemName;
      }
    });
  }

  // 检查指定 DK 是否存在待审核的 MCA 售后退款申请（本端模拟 + ZXHMoralCrossHub 统一财务底座 + 跨端实时读取）
  function hasPendingMcaForDk(dk) {
    if (!dk) return false;
    if (dk.hasPendingMca) return true;
    var dkNo = String(dk.dkNo || '');
    if (!dkNo) return false;
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.readFinHub === 'function') {
      var fin = window.ZXHMoralCrossHub.readFinHub();
      if (fin && Array.isArray(fin.mcaList)) {
        var finHit = fin.mcaList.some(function (m) {
          return String(m.dkNo || m.orderNo || '') === dkNo && (m.status === 'PENDING' || m.status === '待审核');
        });
        if (finHit) return true;
      }
    }
    var stores = [safeReadLsJson(SHARED_KEYS.OPS_BIZ, null), safeReadLsJson(SHARED_KEYS.AGENT_WALLET, null)];
    for (var i = 0; i < stores.length; i++) {
      var st = stores[i];
      if (st && Array.isArray(st.refundAudits)) {
        var hit = st.refundAudits.some(function (ra) {
          return String(ra.orderNo || '') === dkNo && String(ra.status || '') === '待审核';
        });
        if (hit) return true;
      }
    }
    return false;
  }

  // 将学校端 MP/DK 状态通过 ZXHMoralCrossHub 零顺序依赖持久化至统一跨端底座（严禁硬编码假代理商或固定死单价）
  function mirrorMpBatchesToCrossEnd(actionMeta) {
    try {
      var ownership = getResolvedCurrentSchoolOwnership();
      var curSid = ownership.schoolId;
      var schoolName = ownership.schoolName;
      var payload = {
        schemaVersion: 5,
        schoolId: curSid,
        schoolName: schoolName,
        updatedAt: nowStr(),
        lastAction: actionMeta || null,
        mpBatches: deepClone(DB.moralCardMpBatches || [])
      };
      safeWriteLsJson(SHARED_KEYS.MP_BRIDGE, payload);

      if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.upsertSchoolMpToHub === 'function') {
        if (actionMeta && actionMeta.mpNo) {
          var targetMp = (DB.moralCardMpBatches || []).find(function (m) { return String(m.mpNo) === String(actionMeta.mpNo); });
          if (targetMp) {
            window.ZXHMoralCrossHub.upsertSchoolMpToHub(targetMp, ownership, actionMeta);
          }
        } else {
          (DB.moralCardMpBatches || []).forEach(function (mpItem) {
            window.ZXHMoralCrossHub.upsertSchoolMpToHub(mpItem, ownership, actionMeta || { type: 'SYNC_MP' });
          });
        }
      }
    } catch (e) {}
  }

  // 与小程序双端实时共享本校卡片台账（带 schoolId 硬隔离）及回收重置完成标记（RESET_DONE）
  function pushCardStateToMiniapp(cardsToSync, resetCardNos, resetMeta) {
    try {
      var curSid = getCurrentCanonicalSchoolId();
      var schoolName = getCurrentSchoolName();
      var miniList = safeReadLsJson(SHARED_KEYS.MINI_CARDS_V5, null) || safeReadLsJson(SHARED_KEYS.MINI_CARDS, null);
      if (!Array.isArray(miniList)) miniList = [];
      (cardsToSync || []).forEach(function (c) {
        var ev = inspectCardOrTemplateEvalValidity(c);
        var miniSt = c.status === 'VOID' ? 'void' : (c.status === 'USED' ? 'used' : 'unused');
        var exist = miniList.find(function (mc) { return String(mc.cardNo) === String(c.cardNo); });
        var dimKeyMap = { '德育': 'moral', '智育': 'intel', '体育': 'sport', '美育': 'art', '劳动': 'labor', '劳育': 'labor' };
        var dKey = dimKeyMap[c.firstDimensionName] || 'moral';
        if (exist) {
          var existSid = resolveAnyRecordSchoolId(exist);
          if (existSid && existSid !== curSid) return;
          exist.schoolId = curSid;
          exist.school = schoolName;
          exist.schoolName = schoolName;
          exist.status = miniSt;
          exist.cycleCount = c.cycleCount || 1;
          exist.secToken = c.secToken;
          exist.recycledPendingReset = Boolean(c.recycledPendingReset);
          exist.contentDeleted = Boolean(!ev.valid && !ev.generalMissing);
          exist.genericItemMissing = Boolean(ev.generalMissing);
          if (miniSt === 'void') {
            exist.voidReason = c.voidReason || '学校后台冻结作废';
            exist.prevStatusBeforeVoid = c.prevStatusBeforeVoid || 'UNUSED';
          } else {
            delete exist.voidReason;
          }
          if (miniSt === 'unused') {
            delete exist.usedInfo;
          }
        } else {
          miniList.push({
            cardNo: c.cardNo,
            cardUid: c.cardUid,
            secToken: c.secToken,
            cardType: c.cardMedium === 'RFID_QR' ? 'RFID点评卡' : '二维码点评卡',
            cardName: c.cardTemplateName,
            schoolId: curSid,
            school: schoolName,
            schoolName: schoolName,
            mpNo: c.mpNo || '',
            mcNo: c.mcNo || '',
            dimKey: dKey,
            dimName: c.firstDimensionName || '德育',
            secondDimName: c.secondDimensionName || '道德品质',
            fixedItem: c.isGeneralCard ? '' : (c.itemName || ''),
            score: Number(c.scoreValue) || 5,
            status: miniSt,
            cycleCount: c.cycleCount || 1,
            recycledPendingReset: Boolean(c.recycledPendingReset),
            contentDeleted: Boolean(!ev.valid && !ev.generalMissing),
            genericItemMissing: Boolean(ev.generalMissing)
          });
        }
      });
      safeWriteLsJson(SHARED_KEYS.MINI_CARDS_V5, miniList);
      safeWriteLsJson(SHARED_KEYS.MINI_CARDS, miniList);

      if (Array.isArray(resetCardNos) && resetCardNos.length) {
        if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.markRecycleResetDoneInSharedStore === 'function') {
          window.ZXHMoralCrossHub.markRecycleResetDoneInSharedStore({
            schoolId: curSid,
            cardNos: resetCardNos,
            recycleIds: (resetMeta && resetMeta.recycleIds) || [],
            resetBatchNo: (resetMeta && resetMeta.resetBatchNo) || '',
            operator: (resetMeta && resetMeta.operator) || '刘婧',
            resetTime: (resetMeta && resetMeta.resetTime) || nowStr()
          });
        } else {
          var rSet = {};
          resetCardNos.forEach(function (no) { rSet[String(no)] = true; });
          var rLogs = safeReadLsJson(SHARED_KEYS.MINI_RECYCLES, null);
          if (Array.isArray(rLogs)) {
            var rChanged = false;
            var ts = (resetMeta && resetMeta.resetTime) || nowStr();
            rLogs.forEach(function (lg) {
              if (!lg || !rSet[String(lg.cardNo)]) return;
              var lgSid = resolveAnyRecordSchoolId(lg);
              if (lgSid && lgSid !== curSid) return;
              if (!lg.resetDone || lg.resetStatus !== 'RESET_DONE') {
                lg.resetDone = true;
                lg.resetStatus = 'RESET_DONE';
                lg.statusText = '学校已清点重置';
                lg.resetTime = ts;
                rChanged = true;
              }
            });
            if (rChanged) safeWriteLsJson(SHARED_KEYS.MINI_RECYCLES, rLogs);
          }
        }
      }
    } catch (e) {}
  }

  function syncCrossEndMoralCardState() {
    if (!DB || !Array.isArray(DB.moralCardInstances)) return;
    var dirty = false;
    var curSid = getCurrentCanonicalSchoolId();
    var newlyProducedCards = [];

    // 0. 从 ZXHMoralCrossHub.readMpHub() 反向同步渠道侧推进的 MP/DK 状态（待生产 / 生产中［自动按 MC 为本校生成带 schoolId 的实卡实例］/ 已发货 / 已收货 / 已取消）
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.readMpHub === 'function') {
      var mpHub = window.ZXHMoralCrossHub.readMpHub();
      if (mpHub && Array.isArray(mpHub.mpBatches)) {
        mpHub.mpBatches.forEach(function (hubMp) {
          if (!hubMp || !hubMp.mpNo) return;
          var hubSid = resolveAnyRecordSchoolId(hubMp);
          if (hubSid !== curSid) return;
          var localMp = (DB.moralCardMpBatches || []).find(function (m) { return String(m.mpNo) === String(hubMp.mpNo); });
          if (!localMp) return;
          var hubDks = Array.isArray(hubMp.dkList) ? hubMp.dkList : [];
          hubDks.forEach(function (hDk) {
            var lDk = (localMp.dkList || []).find(function (d) { return String(d.dkNo) === String(hDk.dkNo); });
            if (!lDk) return;
            var nextSt = window.ZXHMoralCrossHub.normStatusCode(hDk.dkStatus || hDk.status || lDk.dkStatus);
            if (nextSt && nextSt !== lDk.dkStatus) {
              lDk.dkStatus = nextSt;
              lDk.dkStatusName = dkStatusLabel(nextSt);
              dirty = true;
            }
            if (hDk.paidSubmitted !== undefined && Boolean(hDk.paidSubmitted) !== Boolean(lDk.paidSubmitted)) {
              lDk.paidSubmitted = Boolean(hDk.paidSubmitted);
              dirty = true;
            }
            var effMcNo = hDk.mcNo || hubMp.mcNo || localMp.mcNo || '';
            if (effMcNo && lDk.mcNo !== effMcNo) {
              lDk.mcNo = effMcNo;
              dirty = true;
            }
            if ((nextSt === 'PRODUCING' || nextSt === 'SHIPPED' || nextSt === 'RECEIVED') && effMcNo) {
              var hasCardsForDk = (DB.moralCardInstances || []).some(function (c) { return String(c.dkNo) === String(lDk.dkNo); });
              if (!hasCardsForDk) {
                var tplHit = (DB.moralCardTemplates || []).find(function (t) { return String(t.id) === String(lDk.templateId); }) || lDk;
                var genSampleCnt = Math.min(Math.max(1, Number(lDk.count) || 6), 12);
                var madeNow = createPhysicalCardsForDk(tplHit, localMp.mpNo, effMcNo, lDk.dkNo, genSampleCnt, nowStr());
                madeNow.forEach(function (mcInst) { newlyProducedCards.push(mcInst); });
                dirty = true;
              }
            }
          });
          if (hubMp.mcNo && localMp.mcNo !== hubMp.mcNo) { localMp.mcNo = hubMp.mcNo; dirty = true; }
          if (hubMp.shipTargetType && localMp.shipTargetType !== hubMp.shipTargetType) { localMp.shipTargetType = hubMp.shipTargetType; dirty = true; }
          if (hubMp.carrier && localMp.carrier !== hubMp.carrier) { localMp.carrier = hubMp.carrier; dirty = true; }
          if (hubMp.trackingNo && localMp.trackingNo !== hubMp.trackingNo) { localMp.trackingNo = hubMp.trackingNo; dirty = true; }
          if (hubMp.shipTime && localMp.shipTime !== hubMp.shipTime) { localMp.shipTime = hubMp.shipTime; dirty = true; }
          if (hubMp.signedTime && localMp.signedTime !== hubMp.signedTime) { localMp.signedTime = hubMp.signedTime; dirty = true; }
          if (hubMp.receiveTime && localMp.receiveTime !== hubMp.receiveTime) { localMp.receiveTime = hubMp.receiveTime; dirty = true; }
          var nextMpSt = window.ZXHMoralCrossHub.normStatusCode(hubMp.mpStatus || localMp.mpStatus);
          if (nextMpSt && nextMpSt !== localMp.mpStatus) {
            localMp.mpStatus = nextMpSt;
            localMp.mpStatusName = dkStatusLabel(nextMpSt);
            dirty = true;
          }
          if (Array.isArray(hubMp.timeline) && hubMp.timeline.length > (localMp.timeline ? localMp.timeline.length : 0)) {
            localMp.timeline = deepClone(hubMp.timeline);
            dirty = true;
          }
          recalcMpBatchAggregates(localMp);
        });
      }
    }
    if (newlyProducedCards.length) {
      pushCardStateToMiniapp(newlyProducedCards);
    }

    // 1. 同步小程序卡片状态变更（严格核验 schoolId === curSid 且 localCard 真实存在于当前学校台账中！）
    var miniCards = safeReadLsJson(SHARED_KEYS.MINI_CARDS_V5, null) || safeReadLsJson(SHARED_KEYS.MINI_CARDS, null);
    if (Array.isArray(miniCards) && miniCards.length) {
      miniCards.forEach(function (mc) {
        if (!mc || !mc.cardNo) return;
        var mcSid = resolveAnyRecordSchoolId(mc);
        if (mcSid !== curSid) return;
        var localCard = DB.moralCardInstances.find(function (c) { return String(c.cardNo) === String(mc.cardNo); });
        if (!localCard) return;
        if (mc.status === 'used' && localCard.status === 'UNUSED' && Number(mc.cycleCount || 1) === Number(localCard.cycleCount || 1)) {
          localCard.status = 'USED';
          localCard.statusName = '已使用';
          if (mc.usedInfo) {
            localCard.lastStudentName = mc.usedInfo.studentName || localCard.lastStudentName;
            localCard.lastClassName = mc.usedInfo.clsName || localCard.lastClassName;
            localCard.lastUsedTime = mc.usedInfo.usedAt || nowStr();
          }
          dirty = true;
        }
      });
    }

    // 2. 同步小程序教师提交的待清点回收记录（严格要求：未重置 RESET_DONE + schoolId === curSid + localCard 真实存在于本校台账；严禁自动伪造未知实卡！）
    if (!Array.isArray(DB.moralCardRecyclePending)) DB.moralCardRecyclePending = [];
    if (!DB._syncedMiniRecycleIds || typeof DB._syncedMiniRecycleIds !== 'object') DB._syncedMiniRecycleIds = {};
    var miniRecycles = safeReadLsJson(SHARED_KEYS.MINI_RECYCLES, null);
    if (Array.isArray(miniRecycles) && miniRecycles.length) {
      miniRecycles.forEach(function (lg) {
        if (!lg || !lg.cardNo) return;
        if (lg.resetDone || lg.resetStatus === 'RESET_DONE' || String(lg.statusText || '').indexOf('已清点') >= 0) return;
        var lgSid = resolveAnyRecordSchoolId(lg);
        if (lgSid !== curSid) return;
        var localCard = DB.moralCardInstances.find(function (c) { return String(c.cardNo) === String(lg.cardNo); });
        if (!localCard) return;
        if (lg.cycleCount !== undefined && Number(lg.cycleCount) < Number(localCard.cycleCount || 1)) return;
        var lid = String(lg.id || (lg.cardNo + '|C' + (lg.cycleCount || localCard.cycleCount || 1) + '|' + (lg.timeText || '')));
        if (DB._syncedMiniRecycleIds[lid]) return;
        DB._syncedMiniRecycleIds[lid] = true;
        if (!localCard.recycledPendingReset && !DB.moralCardRecyclePending.some(function (p) { return String(p.cardNo) === String(localCard.cardNo); })) {
          var rTime = /^\d{4}-\d{2}-\d{2}/.test(String(lg.timeText || '')) ? lg.timeText : nowStr();
          var snapMap = { '待使用': 'UNUSED', '已使用': 'USED', '已作废': 'VOID', 'UNUSED': 'UNUSED', 'USED': 'USED', 'VOID': 'VOID' };
          var snapSt = snapMap[String(lg.snapshotCardStatus || '')] || localCard.status || 'USED';
          var opClean = String(lg.operator || '王瑶').replace(/（教师端）$/, '');
          localCard.recycledPendingReset = true;
          localCard.lastRecycleTime = rTime;
          localCard.lastRecycleOperator = opClean + '（教师端）';
          localCard.recycleSnapshotStatus = snapSt;
          DB.moralCardRecyclePending.unshift({
            id: 'RCY-MINI-' + nextId(),
            miniLogId: String(lg.id || lid),
            cardNo: localCard.cardNo,
            templateId: localCard.templateId,
            cardTemplateName: localCard.cardTemplateName,
            cardMedium: localCard.cardMedium,
            cardMediumName: localCard.cardMediumName,
            styleName: localCard.styleName,
            mpNo: localCard.mpNo || '--',
            scoreValue: localCard.scoreValue,
            recycleSnapshotStatus: snapSt,
            recycleSnapshotStatusName: cardStatusLabel(snapSt),
            recycleOperator: opClean + '（教师端）',
            recycleSource: 'MINIAPP',
            recycleTime: rTime
          });
          dirty = true;
        }
      });
    }

    // 3. 同步小程序扫码评价记录与老师撤回联动（严格核验 schoolId === curSid 且 localCard 真实存在于当前学校台账中！）
    if (!Array.isArray(DB.moralCardUsageRecords)) DB.moralCardUsageRecords = [];
    if (!Array.isArray(DB.commentRecords)) DB.commentRecords = [];
    if (!DB._syncedMiniEvalMap || typeof DB._syncedMiniEvalMap !== 'object') DB._syncedMiniEvalMap = {};

    var rawMiniEvals = localStorage.getItem(SHARED_KEYS.MINI_EVALS);
    if (rawMiniEvals !== null) {
      var miniEvals = safeReadLsJson(SHARED_KEYS.MINI_EVALS, []);
      if (Array.isArray(miniEvals)) {
        var liveEvalIds = {};
        miniEvals.forEach(function (ev) {
          if (!ev || !ev.id) return;
          var evSid = resolveAnyRecordSchoolId(ev);
          if (evSid !== curSid) return;
          var localCard = DB.moralCardInstances.find(function (c) { return String(c.cardNo) === String(ev.cardNo); });
          if (!localCard) return;

          var eid = String(ev.id);
          var isRevoked = Boolean(ev.revoked || ev.status === 'REVOKED');
          if (!isRevoked) liveEvalIds[eid] = ev;

          if (!DB._syncedMiniEvalMap[eid]) {
            var clsParts = String(ev.clsName || '三年级-2班').split('-');
            var gName = (clsParts[0] || '三年级').replace(/^(\d)年级$/, function (_, n) {
              return ['', '一年级', '二年级', '三年级', '四年级', '五年级', '六年级'][Number(n)] || (n + '年级');
            });
            var cName = clsParts[1] || '2班';
            var d1Name = localCard.firstDimensionName || String(ev.dimFullText || ((ev.dimName || '德育') + '-' + (ev.secondDimName || '道德品质'))).split('-')[0] || '德育';
            var d2Name = localCard.secondDimensionName || String(ev.dimFullText || '').split('-').slice(1).join('-') || ev.secondDimName || '道德品质';
            var uTime = /^\d{4}-\d{2}-\d{2}/.test(String(ev.timeText || '')) ? ev.timeText : ((ev.date || todayStr()) + ' 14:30:00');
            var regRole = ev.registrantRole === 'parent' ? 'PARENT' : 'TEACHER';
            var regRoleName = regRole === 'PARENT' ? '家长' : '教师';
            var regName = ev.registrantName || (regRole === 'PARENT' ? (ev.studentName + '家长') : (ev.teacherName || '王瑶'));
            if (localCard.status === 'UNUSED' && Number(ev.cardCycle || 1) === Number(localCard.cycleCount || 1)) {
              localCard.status = 'USED';
              localCard.statusName = '已使用';
              localCard.lastStudentName = ev.studentName;
              localCard.lastGradeName = gName;
              localCard.lastClassName = cName;
              localCard.lastUsedTime = uTime;
            }
            var isGrace = Boolean(ev.isGraceArchive || ev.isMakeup);
            var usageId = 'USE-MINI-' + eid;
            var commentId = 'CMT-MINI-' + eid;
            DB.moralCardUsageRecords.unshift({
              id: usageId,
              schoolId: curSid,
              miniEvalId: eid,
              cardNo: String(localCard.cardNo),
              cardUid: localCard.cardUid,
              templateId: localCard.templateId,
              cardTemplateName: localCard.cardTemplateName,
              cardMedium: localCard.cardMedium,
              cardMediumName: localCard.cardMediumName,
              firstDimensionId: localCard.firstDimensionId || '',
              firstDimensionName: d1Name,
              secondDimensionId: localCard.secondDimensionId || '',
              secondDimensionName: d2Name,
              dimensionText: d1Name + '-' + d2Name,
              itemName: ev.itemName || (localCard.isGeneralCard ? '通用表扬' : localCard.itemName),
              scoreValue: Number(ev.score) || Number(localCard.scoreValue) || 5,
              studentName: ev.studentName || '学生',
              gradeId: '',
              gradeName: gName,
              classId: '',
              className: cName,
              gradeClassText: gName + cName,
              isGraceArchive: isGrace,
              archiveNote: isGrace ? '毕业/离校30天补登期归档（原班级快照）' : '',
              issuerTeacherName: ev.teacherName || '--',
              teacherName: ev.teacherName || '--',
              registrantName: regName,
              registrantRole: regRole,
              registrantRoleName: regRoleName,
              cycleNo: Number(ev.cardCycle) || Number(localCard.cycleCount) || 1,
              usedTime: uTime,
              evalStatus: isRevoked ? 'REVOKED' : 'VALID',
              evalStatusName: isRevoked ? '点评已撤销' : '有效'
            });
            if (!isRevoked) {
              DB.commentRecords.unshift({
                id: commentId,
                schoolId: curSid,
                miniEvalId: eid,
                schoolYear: isGrace ? (ev.archiveYear || '2025-2026学年') : '2026-2027学年',
                semester: isGrace ? '第二学期' : '第一学期',
                studentName: ev.studentName || '学生',
                gradeId: '',
                gradeName: gName,
                classId: '',
                className: cName,
                isGraceArchive: isGrace,
                archiveTag: isGrace ? '补登归档' : '',
                archiveNote: isGrace ? '原毕业/离校前班级历史快照，不计入新学年当前在读班级实时排行' : '',
                firstDimensionId: localCard.firstDimensionId || '',
                firstDimensionName: d1Name,
                secondDimensionId: localCard.secondDimensionId || '',
                secondDimensionName: d2Name,
                itemName: ev.itemName || (localCard.isGeneralCard ? '通用表扬' : localCard.itemName),
                commentType: 'PRAISE',
                starDelta: String(Number(ev.score) || Number(localCard.scoreValue) || 5),
                evalMethod: 'CARD_SCAN',
                evalMethodName: '德育点评卡',
                issuerTeacherName: ev.teacherName || '--',
                teacherName: ev.teacherName || '--',
                registrantName: regName,
                registrantRole: regRole,
                registrantRoleName: regRoleName,
                cardNo: String(localCard.cardNo),
                teacherComment: '德育点评卡扫码登记（卡号 ' + localCard.cardNo + ' · ' + localCard.cardTemplateName + '）',
                createTime: uTime
              });
            }
            DB._syncedMiniEvalMap[eid] = { usageId: usageId, commentId: commentId, revoked: isRevoked };
            dirty = true;
          } else if (isRevoked && !DB._syncedMiniEvalMap[eid].revoked) {
            DB._syncedMiniEvalMap[eid].revoked = true;
            var uHit = DB.moralCardUsageRecords.find(function (u) { return u.miniEvalId === eid; });
            if (uHit) {
              uHit.evalStatus = 'REVOKED';
              uHit.evalStatusName = '点评已撤销';
            }
            DB.commentRecords = DB.commentRecords.filter(function (cr) { return cr.miniEvalId !== eid; });
            dirty = true;
          }
        });

        // 检测在小程序端被教师删除（从 card-evals 数组中移除）的已同步记录：使用记录保留并标为「点评已撤销」，评价记录移除！
        Object.keys(DB._syncedMiniEvalMap).forEach(function (syncedEid) {
          var meta = DB._syncedMiniEvalMap[syncedEid];
          if (!meta || meta.revoked) return;
          if (!liveEvalIds[syncedEid]) {
            meta.revoked = true;
            var uRec = DB.moralCardUsageRecords.find(function (u) { return u.miniEvalId === syncedEid; });
            if (uRec) {
              uRec.evalStatus = 'REVOKED';
              uRec.evalStatusName = '点评已撤销';
            }
            DB.commentRecords = DB.commentRecords.filter(function (cr) { return cr.miniEvalId !== syncedEid; });
            dirty = true;
          }
        });
      }
    }

    if (dirty) {
      recalcMoralCardStats();
      persistDB({ skipOrgPush: true, skipStuEvent: true });
    }
  }

  // 三级删除前置校验（评价项或一/二级评价维度）
  function computeMoralEvalDeletePrecheck(targetType, ids) {
    var idSet = {};
    (ids || []).forEach(function (x) { if (x !== undefined && x !== null && String(x).trim()) idSet[String(x).trim()] = true; });
    var targetDimIds = {};
    var targetItems = [];
    if (targetType === 'DIMENSION') {
      (DB.moralDimensionTree || []).forEach(function (d1) {
        if (idSet[String(d1.id)]) {
          targetDimIds[String(d1.id)] = true;
          (d1.children || []).forEach(function (d2) { targetDimIds[String(d2.id)] = true; });
        } else {
          (d1.children || []).forEach(function (d2) {
            if (idSet[String(d2.id)]) targetDimIds[String(d2.id)] = true;
          });
        }
      });
      targetItems = (DB.moralItems || []).filter(function (it) {
        return targetDimIds[String(it.dimensionId)] || targetDimIds[String(it.parentId)];
      });
    } else {
      targetItems = (DB.moralItems || []).filter(function (it) { return idSet[String(it.id)]; });
    }

    var itemMap = {};
    var generalSecondDimMap = {};
    targetItems.forEach(function (it) {
      itemMap[String(it.id)] = it;
      if (it.isGeneral && it.commentType === 'PRAISE') {
        generalSecondDimMap[String(it.dimensionId)] = true;
      }
    });

    function isObjAffected(obj) {
      if (!obj) return false;
      if (targetType === 'DIMENSION') {
        if (targetDimIds[String(obj.firstDimensionId)] || targetDimIds[String(obj.secondDimensionId)] || targetDimIds[String(obj.dimensionId)]) return true;
      }
      var objItemId = String(obj.itemId || '').trim();
      if (objItemId && itemMap[objItemId]) return true;
      var isGen = Boolean(obj.isGeneralCard) || !objItemId;
      if (isGen && generalSecondDimMap[String(obj.secondDimensionId)]) return true;
      return false;
    }

    var pendingDks = [], pendingMpSet = {};
    var transitDks = [], transitMpSet = {};
    (DB.moralCardMpBatches || []).forEach(function (mp) {
      (mp.dkList || []).forEach(function (dk) {
        if (dk.dkStatus === 'CANCELED' || dk.dkStatus === 'RECEIVED') return;
        var tpl = (DB.moralCardTemplates || []).find(function (t) { return String(t.id) === String(dk.templateId); });
        if (!isObjAffected(dk) && !isObjAffected(tpl)) return;
        if (dk.dkStatus === 'WAIT_ORDER' || dk.dkStatus === 'WAIT_PRODUCE') {
          pendingDks.push(dk);
          pendingMpSet[mp.mpNo] = true;
        } else if (dk.dkStatus === 'PRODUCING' || dk.dkStatus === 'SHIPPED') {
          transitDks.push(dk);
          transitMpSet[mp.mpNo] = true;
        }
      });
    });

    if (pendingDks.length > 0) {
      var pMps = Object.keys(pendingMpSet);
      var pDks = pendingDks.map(function (d) { return d.dkNo; }).filter(Boolean);
      return {
        status: 'BLOCK_PENDING',
        canDelete: false,
        dkCount: pendingDks.length,
        dkNos: pDks,
        mpNos: pMps,
        firstMpNo: pMps[0] || '',
        message: '有 ' + pendingDks.length + ' 条关联生卡订单尚未生产（涉及订单：' + pDks.join('、') + '）'
      };
    }
    if (transitDks.length > 0) {
      var tMps = Object.keys(transitMpSet);
      var tDks = transitDks.map(function (d) { return d.dkNo; }).filter(Boolean);
      return {
        status: 'BLOCK_IN_TRANSIT',
        canDelete: false,
        dkCount: transitDks.length,
        dkNos: tDks,
        mpNos: tMps,
        firstMpNo: tMps[0] || '',
        message: '关联订单正在制作或配送中，暂不能删除（涉及订单：' + tDks.join('、') + '）'
      };
    }

    var affectedTpls = (DB.moralCardTemplates || []).filter(isObjAffected);
    var affectedCards = (DB.moralCardInstances || []).filter(function (c) {
      var tpl = (DB.moralCardTemplates || []).find(function (t) { return String(t.id) === String(c.templateId); });
      return isObjAffected(c) || isObjAffected(tpl);
    });
    var unusedCnt = affectedCards.filter(function (c) { return c.status === 'UNUSED'; }).length;

    return {
      status: 'CONFIRM_STOCK',
      canDelete: true,
      templateCount: affectedTpls.length,
      cardTotalCount: affectedCards.length,
      cardUnusedCount: unusedCnt,
      hasRelated: affectedTpls.length > 0 || affectedCards.length > 0
    };
  }

  function ensureGeneralPraiseItemsForTree() {
    var sampleIcon = [
      { originalFilename: '位图.png', url: '/smart_campus/moral_eval_dimension/SYSTEM/6a7c38c2b64393be186c4906.png' }
    ];
    (DB.moralDimensionTree || []).forEach(function (d1) {
      (d1.children || []).forEach(function (d2) {
        var hasGen = (DB.moralItems || []).some(function (it) {
          return it.commentType === 'PRAISE' && Boolean(it.isGeneral) && String(it.dimensionId) === String(d2.id);
        });
        if (!hasGen) {
          var genLabel = d2.dimensionName === '默认分组'
            ? (d1.dimensionName + '通用表扬')
            : (d2.dimensionName + '通用表扬');
          DB.moralItems.unshift({
            domain: 'https://obs.yangguangzhihui.com',
            id: 'GEN-' + String(d2.id),
            schoolId: '2094347208544206848',
            parentId: String(d1.id),
            dimensionId: String(d2.id),
            commentType: 'PRAISE',
            isGeneral: true,
            itemName: genLabel.slice(0, 12),
            iconType: 'SYSTEM',
            iconId: '2087467001929474049',
            iconUrl: sampleIcon,
            starDelta: '5',
            sortNo: '0',
            enabled: 1,
            firstDimensionName: d1.dimensionName,
            secondDimensionName: d2.dimensionName,
            dimensionName: d1.dimensionName + '-' + d2.dimensionName
          });
        }
      });
    });
  }

  function buildDefaultPhase2MoralCardSeed() {
    DB._moralSimFlags = {};
    DB._syncedMiniRecycleIds = {};
    DB._syncedMiniEvalMap = {};
    DB.moralCardSeq = { RFID_QR: 0, PAPER_QR: 0 };
    DB.moralCardTemplates = [];
    DB.moralCardMpBatches = [];
    DB.moralCardInstances = [];
    DB.moralCardUsageRecords = [];
    DB.moralCardRecyclePending = [];
    DB.moralCardResetBatches = [];
    DB.moralCardVoidRecords = [];

    // 确保所有二级维度均已预置通用表扬项
    ensureGeneralPraiseItemsForTree();

    var pkgCfg = getEffectiveSchoolPackageConfig();
    var rfidPkg1 = pkgCfg.packages.find(function (p) { return p.cardMedium === 'RFID_QR'; }) || buildBuiltinDefaultPackages()[0];
    var qrPkg1 = pkgCfg.packages.find(function (p) { return p.cardMedium === 'PAPER_QR'; }) || buildBuiltinDefaultPackages()[2];

    function findPraiseItem(dimId, prefName) {
      return (DB.moralItems || []).find(function (it) {
        return it.commentType === 'PRAISE' && !it.isGeneral && String(it.dimensionId) === String(dimId) && it.itemName === prefName;
      }) || (DB.moralItems || []).find(function (it) {
        return it.commentType === 'PRAISE' && !it.isGeneral && String(it.dimensionId) === String(dimId);
      }) || (DB.moralItems || []).find(function (it) {
        return it.commentType === 'PRAISE' && String(it.dimensionId) === String(dimId);
      }) || { id: '', itemName: '通用' };
    }

    // 若当前租户为「市实验一小 (sc-sy1x)」，构造与双端小程序 1:1 完全同源的真实卡号、模板、回收清点与历史已重置台账
    if (getCurrentCanonicalSchoolId() === 'sc-sy1x') {
      var sy1xMoral = resolveMoralDimensionInfo('2094384736773525505');
      var sy1xIntel = resolveMoralDimensionInfo('2094347221198422017');
      var sy1xSport = resolveMoralDimensionInfo('2094347221223587841');
      var sy1xLabor = resolveMoralDimensionInfo('2094347221286502401');

      function ensureSy1xPraiseItem(id, dimObj, name, delta) {
        var hit = (DB.moralItems || []).find(function (it) {
          return it.commentType === 'PRAISE' && !it.isGeneral && String(it.dimensionId) === String(dimObj.secondDimensionId) && it.itemName === name;
        });
        if (!hit) {
          hit = {
            domain: 'https://obs.yangguangzhihui.com',
            id: id,
            schoolId: 'sc-sy1x',
            parentId: dimObj.firstDimensionId,
            dimensionId: dimObj.secondDimensionId,
            commentType: 'PRAISE',
            isGeneral: false,
            itemName: name,
            iconType: 'SYSTEM',
            iconId: '2087467001929474049',
            iconUrl: [{ originalFilename: '位图.png', url: '/smart_campus/moral_eval_dimension/SYSTEM/6a7c38c2b64393be186c4906.png' }],
            starDelta: String(delta || 5),
            sortNo: '10',
            enabled: 1,
            firstDimensionName: dimObj.firstDimensionName,
            secondDimensionName: dimObj.secondDimensionName,
            dimensionName: dimObj.dimensionText
          };
          DB.moralItems.push(hit);
        }
        return hit;
      }

      var itVol = ensureSy1xPraiseItem('SY1X-IT-VOL', sy1xMoral, '积极参与志愿服务', 5);
      var itHelp = ensureSy1xPraiseItem('SY1X-IT-HELP', sy1xMoral, '乐于助人', 4);
      var itHon = ensureSy1xPraiseItem('SY1X-IT-HON', sy1xMoral, '拾金不昧', 5);
      var itCiv = ensureSy1xPraiseItem('SY1X-IT-CIV', sy1xMoral, '文明礼貌', 5);
      var itHw = ensureSy1xPraiseItem('SY1X-IT-HW', sy1xIntel, '作业优秀', 2);
      var itRead = ensureSy1xPraiseItem('SY1X-IT-READ', sy1xIntel, '朗读流利', 3);
      var itJump = ensureSy1xPraiseItem('SY1X-IT-JUMP', sy1xSport, '跳绳测试满分', 2);

      function mkSyTpl(id, name, med, dimObj, itemObj, score, everSub) {
        var pk = med === 'RFID_QR' ? rfidPkg1 : qrPkg1;
        return {
          id: id,
          schoolId: 'sc-sy1x',
          cardTemplateName: name,
          cardMedium: med,
          cardMediumName: med === 'RFID_QR' ? 'RFID点评卡' : '二维码点评卡',
          packageId: pk.packageId,
          packageName: pk.packageName,
          styleName: pk.styleName,
          stylePreviewUrl: pk.previewUrl,
          stylePdfName: pk.pdfName,
          firstDimensionId: dimObj.firstDimensionId,
          firstDimensionName: dimObj.firstDimensionName,
          secondDimensionId: dimObj.secondDimensionId,
          secondDimensionName: dimObj.secondDimensionName,
          dimensionId: dimObj.secondDimensionId,
          dimensionText: dimObj.dimensionText,
          isGeneralCard: !itemObj,
          itemId: itemObj ? String(itemObj.id) : '',
          itemName: itemObj ? itemObj.itemName : '通用',
          scoreValue: score,
          remark: '市实验一小与双小程序 1:1 同源点评卡模板',
          everSubmitted: everSub !== false,
          updatedVersion: 1,
          createdTime: '2026-12-01 09:00:00',
          creatorName: '刘婧'
        };
      }

      var stVol = mkSyTpl('TPL-SY1X-001', '志愿服务表扬卡', 'PAPER_QR', sy1xMoral, itVol, 5, true);
      var stGen = mkSyTpl('TPL-SY1X-002', '德育通用表扬卡', 'RFID_QR', sy1xMoral, null, 3, true);
      var stStudy = mkSyTpl('TPL-SY1X-003', '学习之星点评卡', 'PAPER_QR', sy1xIntel, itHw, 2, true);
      var stSport = mkSyTpl('TPL-SY1X-004', '阳光体育表扬卡', 'RFID_QR', sy1xSport, itJump, 2, true);
      var stLabor = mkSyTpl('TPL-SY1X-005', '劳动小能手卡', 'PAPER_QR', sy1xLabor, null, 2, true);
      var stHelp = mkSyTpl('TPL-SY1X-006', '互助友爱点评卡', 'PAPER_QR', sy1xMoral, itHelp, 4, true);
      var stHon = mkSyTpl('TPL-SY1X-007', '拾金不昧表扬卡', 'PAPER_QR', sy1xMoral, itHon, 5, true);
      var stRead = mkSyTpl('TPL-SY1X-008', '课堂朗读表扬卡', 'PAPER_QR', sy1xIntel, itRead, 3, true);
      var stCiv = mkSyTpl('TPL-SY1X-009', '文明礼仪点评卡', 'PAPER_QR', sy1xMoral, itCiv, 5, true);
      var stMod = mkSyTpl('TPL-SY1X-010', '德育模范点评卡', 'RFID_QR', sy1xMoral, itHelp, 5, false);

      DB.moralCardTemplates = [stVol, stGen, stStudy, stSport, stLabor, stHelp, stHon, stRead, stCiv, stMod];

      var syAddr = (DB.addresses && DB.addresses[0]) || {
        receiverName: '王瑶',
        receiverPhone: '13858016688',
        receiverDetailAddr: '浙江省杭州市西湖区文三路128号市实验一小德育处'
      };

      var c029 = createPhysicalCardsForDk(stVol, 'MP202612020100', 'MC20261203091100', 'DK202612020101', 2, '2026-12-03 14:00:00', ['DP2612101001100029', 'DP2612051001100210']);
      c029[0].cardUid = 'UID-9F2A81C0E4110029'; c029[0].secToken = 'SEC-V1-C1-29A8F1';
      c029[1].status = 'USED'; c029[1].statusName = '已使用'; c029[1].totalUsedTimes = 1;

      var c030 = createPhysicalCardsForDk(stGen, 'MP202612020100', 'MC20261203091100', 'DK202612020102', 2, '2026-12-03 14:00:00', ['DP2612101001200030', 'DP2612051001100196']);
      c030[0].cardUid = 'UID-9F2A81C0E4110030'; c030[0].secToken = 'SEC-V1-C1-30B7C2';
      // DP2612051001100196 已完成清点重置（第2轮待使用，绝不重回回收清点！）
      c030[1].cycleCount = 2; c030[1].totalUsedTimes = 1; c030[1].status = 'UNUSED'; c030[1].statusName = '待使用';

      var c031 = createPhysicalCardsForDk(stStudy, 'MP202612020100', 'MC20261203091100', 'DK202612020103', 1, '2026-12-03 14:00:00', ['DP2612101001200031']);
      c031[0].cardUid = 'UID-9F2A81C0E4110031'; c031[0].secToken = 'SEC-V1-C1-31D4E9';

      var c032 = createPhysicalCardsForDk(stSport, 'MP202612020100', 'MC20261203091100', 'DK202612020104', 1, '2026-12-03 14:00:00', ['DP2612101001100032']);
      c032[0].cardUid = 'UID-9F2A81C0E4110032'; c032[0].secToken = 'SEC-V1-C1-32E5A3';

      var c033 = createPhysicalCardsForDk(stLabor, 'MP202612020100', 'MC20261203091100', 'DK202612020105', 1, '2026-12-03 14:00:00', ['DP2612101001200033']);
      c033[0].cardUid = 'UID-9F2A81C0E4110033'; c033[0].secToken = 'SEC-V1-C1-33F1B8';

      var c035 = createPhysicalCardsForDk(stHelp, 'MP202612020100', 'MC20261203091100', 'DK202612020106', 1, '2026-12-03 14:00:00', ['DP2612101001100035']);
      c035[0].cardUid = 'UID-9F2A81C0E4110035'; c035[0].secToken = 'SEC-V1-C1-35E2A7';

      var c351 = createPhysicalCardsForDk(stHon, 'MP202612020100', 'MC20261203091100', 'DK202612020107', 1, '2026-12-03 14:00:00', ['DP2612051001100351']);
      c351[0].cardUid = 'UID-9F2A81C0E4138351'; c351[0].secToken = 'SEC-V1-C1-38351A';
      c351[0].status = 'USED'; c351[0].statusName = '已使用'; c351[0].totalUsedTimes = 1;
      c351[0].lastStudentName = '王梓豪'; c351[0].lastGradeName = '三年级'; c351[0].lastClassName = '2班'; c351[0].lastUsedTime = '2026-12-13 14:20:00';

      var c352 = createPhysicalCardsForDk(stRead, 'MP202612020100', 'MC20261203091100', 'DK202612020108', 1, '2026-12-03 14:00:00', ['DP2612051001200352']);
      c352[0].cardUid = 'UID-9F2A81C0E4138352'; c352[0].secToken = 'SEC-V1-C1-38352B';
      c352[0].status = 'USED'; c352[0].statusName = '已使用'; c352[0].totalUsedTimes = 1;
      c352[0].lastStudentName = '林晓乐'; c352[0].lastGradeName = '三年级'; c352[0].lastClassName = '2班'; c352[0].lastUsedTime = '2026-12-13 11:15:00';

      var c307 = createPhysicalCardsForDk(stCiv, 'MP202612020100', 'MC20261203091100', 'DK202612020109', 1, '2026-12-03 14:00:00', ['DP2612051001100307']);
      c307[0].cardUid = 'UID-9F2A81C0E4138307'; c307[0].secToken = 'SEC-V1-C1-38307V';
      c307[0].prevStatusBeforeVoid = 'UNUSED'; c307[0].status = 'VOID'; c307[0].statusName = '已作废';
      c307[0].voidReason = '学校后台作废登记'; c307[0].activeVoidRecordId = 'VOID-SY1X-001';

      var c399 = createPhysicalCardsForDk(stMod, 'MP202612020100', 'MC20261203091100', 'DK202612020110', 1, '2026-12-03 14:00:00', ['DP2612141001100399']);
      c399[0].cardUid = 'UID-9F2A81C0E4138399'; c399[0].secToken = 'SEC-V1-C1-38399P';

      DB.moralCardMpBatches = [
        {
          id: 'MP-SY1X-002',
          schoolId: 'sc-sy1x',
          mpNo: 'MP202612140101',
          mcNo: '',
          mpStatus: 'WAIT_ORDER',
          mpStatusName: '待下单',
          submitOperator: '刘婧',
          submitTime: '2026-12-14 11:18:05',
          shipTargetType: 'SCHOOL',
          receiverName: syAddr.receiverName,
          receiverPhone: syAddr.receiverPhone,
          receiverAddr: syAddr.receiverDetailAddr,
          timeline: [{ time: '2026-12-14 11:18:05', title: '学校提报生卡批次（MP202612140101），等待上级确认下单' }],
          dkList: [
            {
              dkNo: 'DK202612140101',
              templateId: stVol.id,
              cardTemplateName: stVol.cardTemplateName,
              cardMedium: stVol.cardMedium,
              cardMediumName: stVol.cardMediumName,
              packageId: stVol.packageId,
              packageName: stVol.packageName,
              styleName: stVol.styleName,
              stylePreviewUrl: stVol.stylePreviewUrl,
              stylePdfName: stVol.stylePdfName,
              firstDimensionId: stVol.firstDimensionId,
              firstDimensionName: stVol.firstDimensionName,
              secondDimensionId: stVol.secondDimensionId,
              secondDimensionName: stVol.secondDimensionName,
              dimensionText: stVol.dimensionText,
              isGeneralCard: false,
              itemId: stVol.itemId,
              itemName: stVol.itemName,
              scoreValue: stVol.scoreValue,
              count: 500,
              freeQty: 0,
              paidQty: 500,
              paidSubmitted: false,
              hasPendingMca: false,
              dkStatus: 'WAIT_ORDER',
              dkStatusName: '待下单'
            }
          ]
        },
        {
          id: 'MP-SY1X-001',
          schoolId: 'sc-sy1x',
          mpNo: 'MP202612020100',
          mcNo: 'MC20261203091100',
          mpStatus: 'RECEIVED',
          mpStatusName: '已收货',
          submitOperator: '刘婧',
          submitTime: '2026-12-02 09:00:00',
          shipTargetType: 'SCHOOL',
          receiverName: syAddr.receiverName,
          receiverPhone: syAddr.receiverPhone,
          receiverAddr: syAddr.receiverDetailAddr,
          carrier: '顺丰速运',
          trackingNo: 'SF1688100991102',
          shipTime: '2026-12-04 10:00:00',
          signedTime: '2026-12-05 11:00:00',
          receiveTime: '2026-12-06 09:30:00',
          timeline: [
            { time: '2026-12-06 09:30:00', title: '学校已确认收货，批次履约完结' },
            { time: '2026-12-03 09:11:00', title: '已提交工厂生产（生产批次 MC20261203091100）' }
          ],
          dkList: [
            {
              dkNo: 'DK202612020101',
              templateId: stVol.id,
              cardTemplateName: stVol.cardTemplateName,
              cardMedium: stVol.cardMedium,
              cardMediumName: stVol.cardMediumName,
              packageId: stVol.packageId,
              packageName: stVol.packageName,
              styleName: stVol.styleName,
              stylePreviewUrl: stVol.stylePreviewUrl,
              stylePdfName: stVol.stylePdfName,
              firstDimensionId: stVol.firstDimensionId,
              firstDimensionName: stVol.firstDimensionName,
              secondDimensionId: stVol.secondDimensionId,
              secondDimensionName: stVol.secondDimensionName,
              dimensionText: stVol.dimensionText,
              isGeneralCard: false,
              itemId: stVol.itemId,
              itemName: stVol.itemName,
              scoreValue: stVol.scoreValue,
              count: 12,
              freeQty: 12,
              paidQty: 0,
              paidSubmitted: true,
              hasPendingMca: false,
              dkStatus: 'RECEIVED',
              dkStatusName: '已收货'
            }
          ]
        }
      ];

      DB.moralCardResetBatches = [
        {
          id: 'RSTB-SY1X-001',
          resetBatchNo: 'RS20260705001',
          resetTime: '2026-07-05 18:00:00',
          operatorName: '刘婧',
          resetCount: 1,
          items: [
            {
              cardNo: 'DP2612051001100196',
              cardTemplateName: '德育通用表扬卡',
              cardMedium: 'RFID_QR',
              cardMediumName: 'RFID点评卡',
              mpNo: 'MP202612020100',
              recycleTime: '2026-07-05 16:45:00',
              recycleOperator: '周文（教师端）',
              beforeStatusName: '已使用',
              afterStatusName: '待使用',
              nextCycleNo: 2,
              operatorName: '刘婧',
              resetTime: '2026-07-05 18:00:00'
            }
          ]
        }
      ];

      DB.moralCardVoidRecords = [
        {
          id: 'VOID-SY1X-001',
          cardNo: 'DP2612051001100307',
          templateId: stCiv.id,
          cardTemplateName: stCiv.cardTemplateName,
          cardMedium: stCiv.cardMedium,
          cardMediumName: stCiv.cardMediumName,
          mpNo: 'MP202612020100',
          scoreValue: 5,
          prevStatus: 'UNUSED',
          prevStatusName: '待使用',
          voidReason: '学校后台作废登记',
          operatorName: '刘婧',
          voidTime: '2026-12-13 10:00:00',
          lockStatus: 'LOCKED',
          lockStatusName: '已作废',
          restoreWay: '--',
          restoreOperator: '--',
          restoreTime: '--'
        }
      ];

      // 预置 2 条与小程序一致的待清点记录（DP2612101001100035 待使用、DP2612051001100210 已使用；DP2612051001100196 已重置不再入池！）
      [
        { card: c035[0], miniId: 'rcy-seed-0', snapSt: 'UNUSED', op: '王瑶（教师端）', rTime: '2026-12-14 13:40:00' },
        { card: c029[1], miniId: 'rcy-seed-1', snapSt: 'USED', op: '王瑶（教师端）', rTime: '2026-12-14 10:20:00' }
      ].forEach(function (ps, idx) {
        ps.card.recycledPendingReset = true;
        ps.card.lastRecycleTime = ps.rTime;
        ps.card.lastRecycleOperator = ps.op;
        ps.card.recycleSnapshotStatus = ps.snapSt;
        DB._syncedMiniRecycleIds[ps.miniId] = true;
        DB.moralCardRecyclePending.push({
          id: 'RCY-SY1X-' + (idx + 1),
          miniLogId: ps.miniId,
          cardNo: ps.card.cardNo,
          templateId: ps.card.templateId,
          cardTemplateName: ps.card.cardTemplateName,
          cardMedium: ps.card.cardMedium,
          cardMediumName: ps.card.cardMediumName,
          styleName: ps.card.styleName,
          mpNo: ps.card.mpNo,
          scoreValue: ps.card.scoreValue,
          recycleSnapshotStatus: ps.snapSt,
          recycleSnapshotStatusName: cardStatusLabel(ps.snapSt),
          recycleOperator: ps.op,
          recycleSource: 'MINIAPP',
          recycleTime: ps.rTime
        });
      });

      [
        { card: c352[0], stu: '林晓乐', g: '三年级', cls: '2班', tch: '王瑶', reg: '王瑶', role: 'TEACHER', tm: '2026-12-13 11:15:00' },
        { card: c351[0], stu: '王梓豪', g: '三年级', cls: '2班', tch: '冯磊', reg: '王梓豪家长', role: 'PARENT', tm: '2026-12-13 14:20:00' }
      ].forEach(function (su, idx) {
        DB.moralCardUsageRecords.push({
          id: 'USE-SY1X-' + (idx + 1),
          schoolId: 'sc-sy1x',
          cardNo: su.card.cardNo,
          cardUid: su.card.cardUid,
          templateId: su.card.templateId,
          cardTemplateName: su.card.cardTemplateName,
          cardMedium: su.card.cardMedium,
          cardMediumName: su.card.cardMediumName,
          firstDimensionId: su.card.firstDimensionId,
          firstDimensionName: su.card.firstDimensionName,
          secondDimensionId: su.card.secondDimensionId,
          secondDimensionName: su.card.secondDimensionName,
          dimensionText: su.card.dimensionText,
          itemName: su.card.itemName,
          scoreValue: su.card.scoreValue,
          studentName: su.stu,
          gradeName: su.g,
          className: su.cls,
          gradeClassText: su.g + su.cls,
          issuerTeacherName: su.tch,
          teacherName: su.tch,
          registrantName: su.reg,
          registrantRole: su.role,
          registrantRoleName: su.role === 'PARENT' ? '家长' : '教师',
          cycleNo: 1,
          usedTime: su.tm,
          evalStatus: 'VALID',
          evalStatusName: '有效'
        });
        DB.commentRecords = (DB.commentRecords || []).filter(function (r) { return !r._fromMoralCardSeed || r.cardNo !== su.card.cardNo; });
        DB.commentRecords.unshift({
          id: 'CMT-SY1X-MC-' + (idx + 1),
          _fromMoralCardSeed: true,
          schoolId: 'sc-sy1x',
          schoolYear: '2026-2027学年',
          semester: '第一学期',
          studentName: su.stu,
          gradeName: su.g,
          className: su.cls,
          firstDimensionId: su.card.firstDimensionId,
          firstDimensionName: su.card.firstDimensionName,
          secondDimensionId: su.card.secondDimensionId,
          secondDimensionName: su.card.secondDimensionName,
          itemName: su.card.itemName,
          commentType: 'PRAISE',
          starDelta: String(su.card.scoreValue),
          evalMethod: 'CARD_SCAN',
          evalMethodName: '德育点评卡',
          issuerTeacherName: su.tch,
          teacherName: su.tch,
          registrantName: su.reg,
          registrantRole: su.role,
          registrantRoleName: su.role === 'PARENT' ? '家长' : '教师',
          cardNo: su.card.cardNo,
          teacherComment: '德育点评卡扫码登记（卡号 ' + su.card.cardNo + ' · ' + su.card.cardTemplateName + '）',
          createTime: su.tm
        });
      });

      recalcMoralCardStats();
      DB._moralCardSchemaV05 = 6;
      mirrorMpBatchesToCrossEnd({ type: 'INIT_V05_SEED' });
      return;
    }

    // 1. 构造 5 种卡片模板：覆盖指定点评项 RFID 卡、二级维度通用 RFID 卡、指定点评项二维码卡、已取消但曾提报锁定卡、从未提报可编辑/可删除卡
    var dMoral = resolveMoralDimensionInfo('2094384736773525505'); // 德育-道德品质
    var dIntel = resolveMoralDimensionInfo('2094347221198422017'); // 智育-默认分组
    var dSport = resolveMoralDimensionInfo('2094347221223587841'); // 体育-默认分组
    var dLabor = resolveMoralDimensionInfo('2094347221286502401'); // 劳动-默认分组

    var itHonest = findPraiseItem(dMoral.secondDimensionId, '拾金不昧');
    var itSpeak = findPraiseItem(dIntel.secondDimensionId, '课堂积极发言');
    var itSport = findPraiseItem(dSport.secondDimensionId, '阳光大课间表现优秀');
    var itLabor = findPraiseItem(dLabor.secondDimensionId, '值日尽职尽责');

    DB.moralCardTemplates = [
      {
        id: 'TPL-MORAL-001',
        cardTemplateName: '拾金不昧表扬卡',
        cardMedium: 'RFID_QR',
        cardMediumName: 'RFID点评卡',
        packageId: rfidPkg1.packageId,
        packageName: rfidPkg1.packageName,
        styleName: rfidPkg1.styleName,
        stylePreviewUrl: rfidPkg1.previewUrl,
        stylePdfName: rfidPkg1.pdfName,
        firstDimensionId: dMoral.firstDimensionId,
        firstDimensionName: dMoral.firstDimensionName || '德育',
        secondDimensionId: dMoral.secondDimensionId,
        secondDimensionName: dMoral.secondDimensionName || '道德品质',
        dimensionId: dMoral.secondDimensionId,
        dimensionText: dMoral.dimensionText || '德育-道德品质',
        isGeneralCard: false,
        itemId: String(itHonest.id || ''),
        itemName: itHonest.itemName || '拾金不昧',
        scoreValue: 10,
        remark: '指定具体表扬项 · 已提报核心字段锁定只读',
        everSubmitted: true,
        updatedVersion: 1,
        createdTime: '2026-12-01 09:15:00',
        creatorName: '刘婧'
      },
      {
        id: 'TPL-MORAL-002',
        cardTemplateName: '德育品行通用卡',
        cardMedium: 'RFID_QR',
        cardMediumName: 'RFID点评卡',
        packageId: rfidPkg1.packageId,
        packageName: rfidPkg1.packageName,
        styleName: rfidPkg1.styleName,
        stylePreviewUrl: rfidPkg1.previewUrl,
        stylePdfName: rfidPkg1.pdfName,
        firstDimensionId: dMoral.firstDimensionId,
        firstDimensionName: dMoral.firstDimensionName || '德育',
        secondDimensionId: dMoral.secondDimensionId,
        secondDimensionName: dMoral.secondDimensionName || '道德品质',
        dimensionId: dMoral.secondDimensionId,
        dimensionText: dMoral.dimensionText || '德育-道德品质',
        isGeneralCard: true,
        itemId: '',
        itemName: '通用',
        scoreValue: 5,
        remark: '二级维度通用卡 · 自动匹配所属二级维度预设通用表扬项',
        everSubmitted: true,
        updatedVersion: 1,
        createdTime: '2026-12-02 10:20:00',
        creatorName: '刘婧'
      },
      {
        id: 'TPL-MORAL-003',
        cardTemplateName: '课堂积极发言卡',
        cardMedium: 'PAPER_QR',
        cardMediumName: '二维码点评卡',
        packageId: qrPkg1.packageId,
        packageName: qrPkg1.packageName,
        styleName: qrPkg1.styleName,
        stylePreviewUrl: qrPkg1.previewUrl,
        stylePdfName: qrPkg1.pdfName,
        firstDimensionId: dIntel.firstDimensionId,
        firstDimensionName: dIntel.firstDimensionName || '智育',
        secondDimensionId: dIntel.secondDimensionId,
        secondDimensionName: dIntel.secondDimensionName || '默认分组',
        dimensionId: dIntel.secondDimensionId,
        dimensionText: dIntel.dimensionText || '智育-默认分组',
        isGeneralCard: false,
        itemId: String(itSpeak.id || ''),
        itemName: itSpeak.itemName || '课堂积极发言',
        scoreValue: 3,
        remark: '随堂高频发放二维码标准点评卡',
        everSubmitted: true,
        updatedVersion: 1,
        createdTime: '2026-12-03 14:10:00',
        creatorName: '赵老师'
      },
      {
        id: 'TPL-MORAL-004',
        cardTemplateName: '阳光运动健儿卡',
        cardMedium: 'PAPER_QR',
        cardMediumName: '二维码点评卡',
        packageId: qrPkg1.packageId,
        packageName: qrPkg1.packageName,
        styleName: qrPkg1.styleName,
        stylePreviewUrl: qrPkg1.previewUrl,
        stylePdfName: qrPkg1.pdfName,
        firstDimensionId: dSport.firstDimensionId,
        firstDimensionName: dSport.firstDimensionName || '体育',
        secondDimensionId: dSport.secondDimensionId,
        secondDimensionName: dSport.secondDimensionName || '默认分组',
        dimensionId: dSport.secondDimensionId,
        dimensionText: dSport.dimensionText || '体育-默认分组',
        isGeneralCard: false,
        itemId: String(itSport.id || ''),
        itemName: itSport.itemName || '阳光大课间表现优秀',
        scoreValue: 3,
        remark: '体育组大课间表扬点评卡',
        everSubmitted: true,
        updatedVersion: 1,
        createdTime: '2026-12-05 11:00:00',
        creatorName: '刘婧'
      },
      {
        id: 'TPL-MORAL-005',
        cardTemplateName: '值日模范点评卡',
        cardMedium: 'PAPER_QR',
        cardMediumName: '二维码点评卡',
        packageId: qrPkg1.packageId,
        packageName: qrPkg1.packageName,
        styleName: qrPkg1.styleName,
        stylePreviewUrl: qrPkg1.previewUrl,
        stylePdfName: qrPkg1.pdfName,
        firstDimensionId: dLabor.firstDimensionId,
        firstDimensionName: dLabor.firstDimensionName || '劳动',
        secondDimensionId: dLabor.secondDimensionId,
        secondDimensionName: dLabor.secondDimensionName || '默认分组',
        dimensionId: dLabor.secondDimensionId,
        dimensionText: dLabor.dimensionText || '劳动-默认分组',
        isGeneralCard: false,
        itemId: String(itLabor.id || ''),
        itemName: itLabor.itemName || '值日尽职尽责',
        scoreValue: 5,
        remark: '尚未提报过的新建模板（支持完整修改全部字段或删除）',
        everSubmitted: false,
        updatedVersion: 1,
        createdTime: '2026-12-14 15:30:00',
        creatorName: '刘婧'
      }
    ];

    var t1 = DB.moralCardTemplates[0];
    var t2 = DB.moralCardTemplates[1];
    var t3 = DB.moralCardTemplates[2];
    var t4 = DB.moralCardTemplates[3];

    function makeDkSnap(dkNo, tpl, cnt, st, freeQ, paidQ, extra) {
      return Object.assign({
        dkNo: dkNo,
        templateId: tpl.id,
        cardTemplateName: tpl.cardTemplateName,
        cardMedium: tpl.cardMedium,
        cardMediumName: tpl.cardMediumName,
        packageId: tpl.packageId,
        packageName: tpl.packageName,
        styleName: tpl.styleName,
        stylePreviewUrl: tpl.stylePreviewUrl,
        stylePdfName: tpl.stylePdfName,
        firstDimensionId: tpl.firstDimensionId,
        firstDimensionName: tpl.firstDimensionName,
        secondDimensionId: tpl.secondDimensionId,
        secondDimensionName: tpl.secondDimensionName,
        dimensionText: tpl.dimensionText,
        isGeneralCard: tpl.isGeneralCard,
        itemId: tpl.itemId,
        itemName: tpl.isGeneralCard ? '通用' : tpl.itemName,
        scoreValue: tpl.scoreValue,
        count: cnt,
        freeQty: freeQ || 0,
        paidQty: paidQ || 0,
        paidSubmitted: Boolean(extra && extra.paidSubmitted),
        hasPendingMca: Boolean(extra && extra.hasPendingMca),
        dkStatus: st,
        dkStatusName: dkStatusLabel(st),
        cancelReason: '',
        cancelTime: '',
        cancelOperator: ''
      }, extra || {});
    }

    // 2. 构造覆盖全生命周期的 MP 批次（含已制成实卡台账、代理商代收隐私脱敏、学校地址待收货、生产中、待生产、待下单）
    var mp1CardsA = createPhysicalCardsForDk(t1, 'MP202612020001', 'MC20261203090018', 'DK202612020001', 12, '2026-12-03 16:00:00');
    var mp1CardsB = createPhysicalCardsForDk(t2, 'MP202612020001', 'MC20261203090018', 'DK202612020002', 10, '2026-12-03 16:00:00');
    var mp2CardsA = createPhysicalCardsForDk(t3, 'MP202612050002', 'MC20261206101502', 'DK202612050003', 12, '2026-12-06 18:00:00');
    var mp3CardsA = createPhysicalCardsForDk(t4, 'MP202612090003', 'MC20261210112033', 'DK202612090004', 8, '2026-12-10 17:30:00');

    var schoolAddr = (DB.addresses && DB.addresses[0]) || {
      receiverName: '赵老师',
      receiverPhone: '13889012345',
      receiverDetailAddr: '西藏自治区拉萨市曲水县曲水一中行政楼102德育处'
    };

    DB.moralCardMpBatches = [
      {
        id: 'MP-SEED-006',
        mpNo: 'MP202612140006',
        mcNo: '',
        mpStatus: 'WAIT_ORDER',
        mpStatusName: '待下单',
        submitOperator: '刘婧',
        submitTime: '2026-12-14 11:18:05',
        shipTargetType: 'SCHOOL',
        receiverName: schoolAddr.receiverName,
        receiverPhone: schoolAddr.receiverPhone,
        receiverAddr: schoolAddr.receiverDetailAddr,
        carrier: '',
        trackingNo: '',
        shipTime: '',
        signedTime: '',
        receiveTime: '',
        timeline: [
          { time: '2026-12-14 11:18:05', title: '学校提报生卡批次（MP202612140006），等待上级确认下单' }
        ],
        dkList: [
          makeDkSnap('DK202612140008', t1, 500, 'WAIT_ORDER', 0, 500),
          makeDkSnap('DK202612140009', t3, 500, 'WAIT_ORDER', 0, 500)
        ]
      },
      {
        id: 'MP-SEED-005',
        mpNo: 'MP202612130005',
        mcNo: '',
        mpStatus: 'WAIT_PRODUCE',
        mpStatusName: '待生产',
        submitOperator: '刘婧',
        submitTime: '2026-12-13 09:42:10',
        shipTargetType: 'SCHOOL',
        receiverName: schoolAddr.receiverName,
        receiverPhone: schoolAddr.receiverPhone,
        receiverAddr: schoolAddr.receiverDetailAddr,
        carrier: '',
        trackingNo: '',
        shipTime: '',
        signedTime: '',
        receiveTime: '',
        timeline: [
          { time: '2026-12-13 14:20:00', title: '代理商已完成下单支付，进入待生产池等待排产' },
          { time: '2026-12-13 09:42:10', title: '学校提报生卡批次（MP202612130005）' }
        ],
        dkList: [
          makeDkSnap('DK202612130006', t2, 300, 'WAIT_PRODUCE', 0, 300, { paidSubmitted: true }),
          makeDkSnap('DK202612130007', t3, 400, 'WAIT_PRODUCE', 0, 400, { paidSubmitted: true })
        ]
      },
      {
        id: 'MP-SEED-004',
        mpNo: 'MP202612110004',
        mcNo: 'MC20261212083015',
        mpStatus: 'PRODUCING',
        mpStatusName: '生产中',
        submitOperator: '赵老师',
        submitTime: '2026-12-11 16:05:22',
        shipTargetType: 'SCHOOL',
        receiverName: schoolAddr.receiverName,
        receiverPhone: schoolAddr.receiverPhone,
        receiverAddr: schoolAddr.receiverDetailAddr,
        carrier: '',
        trackingNo: '',
        shipTime: '',
        signedTime: '',
        receiveTime: '',
        timeline: [
          { time: '2026-12-12 08:30:15', title: '运营后台已合批提交制卡厂生产（生产批次 MC20261212083015）' },
          { time: '2026-12-11 17:10:00', title: '上级已完成下单确认，进入待生产' },
          { time: '2026-12-11 16:05:22', title: '学校提报生卡批次（MP202612110004）' }
        ],
        dkList: [
          makeDkSnap('DK202612110005', t4, 300, 'PRODUCING', 0, 300, { paidSubmitted: true })
        ]
      },
      {
        id: 'MP-SEED-003',
        mpNo: 'MP202612090003',
        mcNo: 'MC20261210112033',
        mpStatus: 'SHIPPED',
        mpStatusName: '已发货',
        submitOperator: '刘婧',
        submitTime: '2026-12-09 10:12:00',
        shipTargetType: 'SCHOOL',
        receiverName: schoolAddr.receiverName,
        receiverPhone: schoolAddr.receiverPhone,
        receiverAddr: schoolAddr.receiverDetailAddr,
        carrier: '顺丰速运',
        trackingNo: 'SF1688920194821',
        shipTime: '2026-12-11 15:20:00',
        signedTime: nowStr().slice(0, 10) + ' 09:30:00',
        autoReceiveDays: 7,
        receiveTime: '',
        traces: [
          { time: nowStr().slice(0, 10) + ' 09:30:00', desc: '快件已在【学校收发室】签收，签收人：门卫代收（签收满 7 天将自动确认收货）' },
          { time: '2026-12-12 07:45:00', desc: '快件到达同城营业部，派件员正在派送' },
          { time: '2026-12-11 15:20:00', desc: '制卡中心已打包发出（顺丰速运 SF1688920194821），实体卡已同步激活可用' }
        ],
        timeline: [
          { time: nowStr().slice(0, 10) + ' 09:30:00', title: '物流已签收（学校直收地址，可点击「确认收货」或签收满 7 天自动收货）' },
          { time: '2026-12-11 15:20:00', title: '批次制作完成并发货（顺丰速运 SF1688920194821），实体卡已入库待使用' },
          { time: '2026-12-10 11:20:33', title: '已提交工厂生产（生产批次 MC20261210112033）' },
          { time: '2026-12-09 10:12:00', title: '学校提报生卡批次（MP202612090003）' }
        ],
        dkList: [
          makeDkSnap('DK202612090004', t4, 8, 'SHIPPED', 0, 8, { paidSubmitted: true })
        ]
      },
      {
        id: 'MP-SEED-002',
        mpNo: 'MP202612050002',
        mcNo: 'MC20261206101502',
        mpStatus: 'SHIPPED',
        mpStatusName: '已发货',
        submitOperator: '赵老师',
        submitTime: '2026-12-05 14:25:00',
        shipTargetType: 'AGENT',
        agentProxySigned: true,
        receiverName: '代理商私人姓名（后台脱敏不传输）',
        receiverPhone: '13900009999',
        receiverAddr: '代理商私人详细仓库地址（严禁向学校暴露）',
        carrier: '京东物流',
        trackingNo: 'JDVA29384756102',
        shipTime: '2026-12-07 16:40:10',
        signedTime: nowStr().slice(0, 10) + ' 11:00:00',
        receiveTime: '',
        traces: [
          { time: nowStr().slice(0, 10) + ' 11:00:00', desc: '代理商服务站已签收（代理商已代收，将由代理商线下配送至学校）' },
          { time: '2026-12-07 16:40:10', desc: '制卡中心已发出（京东物流 JDVA29384756102），寄往代理商代收点' }
        ],
        timeline: [
          { time: nowStr().slice(0, 10) + ' 11:00:00', title: '代理商已代收（由代理商统一核验并转交学校，学校无需点击确认收货）' },
          { time: '2026-12-07 16:40:10', title: '批次制作完成并发货（寄往代理商代收）' },
          { time: '2026-12-06 10:15:02', title: '已提交工厂生产（生产批次 MC20261206101502）' },
          { time: '2026-12-05 14:25:00', title: '学校提报生卡批次（MP202612050002）' }
        ],
        dkList: [
          makeDkSnap('DK202612050003', t3, 12, 'SHIPPED', 12, 0, { paidSubmitted: true })
        ]
      },
      {
        id: 'MP-SEED-001',
        mpNo: 'MP202612020001',
        mcNo: 'MC20261203090018',
        mpStatus: 'RECEIVED',
        mpStatusName: '已收货',
        submitOperator: '刘婧',
        submitTime: '2026-12-02 09:30:00',
        shipTargetType: 'SCHOOL',
        receiverName: schoolAddr.receiverName,
        receiverPhone: schoolAddr.receiverPhone,
        receiverAddr: schoolAddr.receiverDetailAddr,
        carrier: '顺丰速运',
        trackingNo: 'SF1688102938471',
        shipTime: '2026-12-04 15:20:00',
        signedTime: '2026-12-05 10:00:00',
        receiveTime: '2026-12-06 10:08:42',
        traces: [
          { time: '2026-12-06 10:08:42', desc: '学校管理员已确认收货，订单履约完结' },
          { time: '2026-12-05 10:00:00', desc: '快件已在学校收发室签收' },
          { time: '2026-12-04 15:20:00', desc: '制卡中心已发出（顺丰速运 SF1688102938471）' }
        ],
        timeline: [
          { time: '2026-12-06 10:08:42', title: '学校已确认收货，批次履约完结' },
          { time: '2026-12-04 15:20:00', title: '批次制作完成并发货（顺丰速运 SF1688102938471）' },
          { time: '2026-12-03 09:00:18', title: '已提交工厂生产（生产批次 MC20261203090018）' },
          { time: '2026-12-02 09:30:00', title: '学校提报生卡批次（MP202612020001）' }
        ],
        dkList: [
          makeDkSnap('DK202612020001', t1, 12, 'RECEIVED', 12, 0, { paidSubmitted: true }),
          makeDkSnap('DK202612020002', t2, 10, 'RECEIVED', 10, 0, { paidSubmitted: true })
        ]
      }
    ];

    // 3. 选取真实在读学生 + 毕业/离校 30 天补登期样本，构造《使用记录》《评价记录》《重置记录》《作废记录》
    var stuPool = (DB.students || []).slice(0, 12);
    function pickStu(idx, fallbackName, fallbackGrade, fallbackClass) {
      var s = stuPool[idx % Math.max(1, stuPool.length)];
      if (s && s.name) {
        return {
          id: String(s.id),
          name: s.name,
          gradeId: String(s.gradeId || ''),
          gradeName: s.gradeName || fallbackGrade,
          classId: String(s.classId || ''),
          className: s.className || fallbackClass
        };
      }
      return { id: 'STU-FB-' + idx, name: fallbackName, gradeId: '', gradeName: fallbackGrade, classId: '', className: fallbackClass };
    }

    // 3.1 历史已完成 1 批清点重置（RS20261211001，含 2 张卡进到第 2 轮待使用）
    var histResetCards = [
      { card: mp1CardsA[0], stu: pickStu(0, '温子墨', '三年级', '2班'), teacher: '王立柱', regName: '王立柱', regRole: 'TEACHER', useTime: '2026-12-07 12:18:22', rcyOp: '王瑶（教师端）', rcyTime: '2026-12-10 16:20:00', beforeSt: '已使用' },
      { card: mp2CardsA[0], stu: pickStu(1, '张克', '二年级', '1班'), teacher: '刘婧', regName: '张克家长', regRole: 'PARENT', useTime: '2026-12-08 19:42:10', rcyOp: '刘婧', rcyTime: '2026-12-10 17:05:00', beforeSt: '已使用' }
    ];
    var histBatchItems = [];
    histResetCards.forEach(function (hr, idx) {
      var c = hr.card;
      DB.moralCardUsageRecords.push({
        id: 'USE-HIST-' + (idx + 1),
        cardNo: c.cardNo,
        cardUid: c.cardUid,
        templateId: c.templateId,
        cardTemplateName: c.cardTemplateName,
        cardMedium: c.cardMedium,
        cardMediumName: c.cardMediumName,
        firstDimensionId: c.firstDimensionId,
        firstDimensionName: c.firstDimensionName,
        secondDimensionId: c.secondDimensionId,
        secondDimensionName: c.secondDimensionName,
        dimensionText: c.dimensionText,
        itemName: c.isGeneralCard ? '道德品质通用表扬' : c.itemName,
        scoreValue: c.scoreValue,
        studentId: hr.stu.id,
        studentName: hr.stu.name,
        gradeId: hr.stu.gradeId,
        gradeName: hr.stu.gradeName,
        classId: hr.stu.classId,
        className: hr.stu.className,
        gradeClassText: hr.stu.gradeName + hr.stu.className,
        issuerTeacherName: hr.teacher,
        teacherName: hr.teacher,
        registrantName: hr.regName,
        registrantRole: hr.regRole,
        registrantRoleName: hr.regRole === 'PARENT' ? '家长' : '教师',
        cycleNo: 1,
        usedTime: hr.useTime,
        evalStatus: 'VALID',
        evalStatusName: '有效'
      });
      c.cycleCount = 2;
      c.totalUsedTimes = 1;
      c.secToken = makeMoralSecToken(c.cardUid, c.cardNo, 2);
      c.status = 'UNUSED';
      c.statusName = '待使用';
      histBatchItems.push({
        cardNo: c.cardNo,
        cardTemplateName: c.cardTemplateName,
        cardMedium: c.cardMedium,
        cardMediumName: c.cardMediumName,
        mpNo: c.mpNo,
        recycleTime: hr.rcyTime,
        recycleOperator: hr.rcyOp,
        beforeStatusName: hr.beforeSt,
        afterStatusName: '待使用',
        nextCycleNo: 2,
        operatorName: '刘婧',
        resetTime: '2026-12-11 09:40:00'
      });
    });
    DB.moralCardResetBatches.push({
      id: 'RSTB-SEED-001',
      resetBatchNo: 'RS20261211001',
      resetTime: '2026-12-11 09:40:00',
      operatorName: '刘婧',
      resetCount: histBatchItems.length,
      items: histBatchItems
    });

    // 3.2 当前已使用卡片（含正常有效、已撤销点评、毕业/离校 30 天补登期归档样本！）
    var curUsedSeed = [
      { card: mp1CardsA[1], stu: pickStu(2, '周子轩', '六年级', '1班'), teacher: '刘婧', regName: '刘婧', regRole: 'TEACHER', useTime: '2026-12-13 10:15:30', revoked: false, grace: false },
      { card: mp1CardsB[0], stu: pickStu(3, '林语嫣', '三年级', '2班'), teacher: '', regName: '林语嫣家长', regRole: 'PARENT', useTime: '2026-12-13 19:24:18', revoked: false, grace: false, itemOverride: '道德品质通用表扬' },
      { card: mp2CardsA[1], stu: pickStu(4, '赵宇航', '二年级', '2班'), teacher: '赵老师', regName: '赵老师', regRole: 'TEACHER', useTime: '2026-12-13 15:50:05', revoked: true, grace: false },
      { card: mp1CardsA[2], stu: { id: 'STU-GRAD-01', name: '林晓晴', gradeId: '', gradeName: '六年级', classId: '', className: '1班' }, teacher: '王立柱', regName: '林晓晴家长', regRole: 'PARENT', useTime: '2026-12-12 20:10:15', revoked: false, grace: true, graceType: '毕业30天补登归档', schoolYear: '2025-2026学年', semester: '第二学期' },
      { card: mp2CardsA[2], stu: { id: 'STU-LEAVE-01', name: '林晓帆', gradeId: '', gradeName: '四年级', classId: '', className: '4班' }, teacher: '赵老师', regName: '林晓帆家长', regRole: 'PARENT', useTime: '2026-12-12 18:35:40', revoked: false, grace: true, graceType: '离校30天补登归档', schoolYear: '2025-2026学年', semester: '第二学期' }
    ];

    if (!Array.isArray(DB.commentRecords)) DB.commentRecords = snapRecords('POST|/api/comment/record/page');
    // 清理旧积分卡残留评价记录并为原生记录补齐标准字段
    DB.commentRecords = (DB.commentRecords || []).filter(function (r) {
      return !r._fromMoralCardSeed && String(r.teacherName || '').indexOf('积分卡核销') < 0;
    });
    DB.commentRecords.forEach(function (r) {
      if (!r.schoolYear) r.schoolYear = '2026-2027学年';
      if (!r.semester) r.semester = '第一学期';
      if (!r.evalMethod) { r.evalMethod = 'MANUAL'; r.evalMethodName = '常规点评'; }
      if (!r.registrantRole) { r.registrantRole = 'TEACHER'; r.registrantRoleName = '教师'; }
      if (!r.registrantName) r.registrantName = r.teacherName || '王立柱';
      if (!r.issuerTeacherName) r.issuerTeacherName = r.teacherName || '--';
    });

    curUsedSeed.forEach(function (cu, idx) {
      var c = cu.card;
      c.status = 'USED';
      c.statusName = '已使用';
      c.totalUsedTimes = (Number(c.totalUsedTimes) || 0) + 1;
      c.lastStudentName = cu.stu.name;
      c.lastGradeName = cu.stu.gradeName;
      c.lastClassName = cu.stu.className;
      c.lastUsedTime = cu.useTime;
      var finalItem = cu.itemOverride || (c.isGeneralCard ? '道德品质通用表扬' : c.itemName);

      DB.moralCardUsageRecords.unshift({
        id: 'USE-CUR-' + (idx + 1),
        cardNo: c.cardNo,
        cardUid: c.cardUid,
        templateId: c.templateId,
        cardTemplateName: c.cardTemplateName,
        cardMedium: c.cardMedium,
        cardMediumName: c.cardMediumName,
        firstDimensionId: c.firstDimensionId,
        firstDimensionName: c.firstDimensionName,
        secondDimensionId: c.secondDimensionId,
        secondDimensionName: c.secondDimensionName,
        dimensionText: c.dimensionText,
        itemName: finalItem,
        scoreValue: c.scoreValue,
        studentId: cu.stu.id,
        studentName: cu.stu.name,
        gradeId: cu.stu.gradeId,
        gradeName: cu.stu.gradeName,
        classId: cu.stu.classId,
        className: cu.stu.className,
        gradeClassText: cu.stu.gradeName + cu.stu.className,
        isGraceArchive: Boolean(cu.grace),
        archiveNote: cu.grace ? (cu.graceType + '（原' + cu.schoolYear + cu.stu.gradeName + cu.stu.className + '快照）') : '',
        issuerTeacherName: cu.teacher || '--',
        teacherName: cu.teacher || '--',
        registrantName: cu.regName,
        registrantRole: cu.regRole,
        registrantRoleName: cu.regRole === 'PARENT' ? '家长' : '教师',
        cycleNo: c.cycleCount,
        usedTime: cu.useTime,
        evalStatus: cu.revoked ? 'REVOKED' : 'VALID',
        evalStatusName: cu.revoked ? '点评已撤销' : '有效'
      });

      // 仅未撤销的有效记录进入《评价记录》！已撤销记录不进入《评价记录》
      if (!cu.revoked) {
        DB.commentRecords.unshift({
          id: 'CMT-SEED-MC-' + (idx + 1),
          _fromMoralCardSeed: true,
          schoolYear: cu.schoolYear || '2026-2027学年',
          semester: cu.semester || '第一学期',
          studentId: cu.stu.id,
          studentName: cu.stu.name,
          gradeId: cu.stu.gradeId,
          gradeName: cu.stu.gradeName,
          classId: cu.stu.classId,
          className: cu.stu.className,
          isGraceArchive: Boolean(cu.grace),
          archiveTag: cu.grace ? '补登归档' : '',
          archiveNote: cu.grace ? (cu.graceType + '：固定保存毕业/离校前原学年（' + cu.schoolYear + '）与原班级（' + cu.stu.gradeName + cu.stu.className + '）历史快照，不计入新学年在读班级实时排行') : '',
          firstDimensionId: c.firstDimensionId,
          firstDimensionName: c.firstDimensionName,
          secondDimensionId: c.secondDimensionId,
          secondDimensionName: c.secondDimensionName,
          itemName: finalItem,
          commentType: 'PRAISE',
          starDelta: String(c.scoreValue),
          evalMethod: 'CARD_SCAN',
          evalMethodName: '点评卡扫码',
          issuerTeacherName: cu.teacher || '--',
          teacherName: cu.teacher || '--',
          registrantName: cu.regName,
          registrantRole: cu.regRole,
          registrantRoleName: cu.regRole === 'PARENT' ? '家长' : '教师',
          cardNo: c.cardNo,
          teacherComment: '德育点评卡扫码登记（卡号：' + c.cardNo + ' · ' + c.cardTemplateName + '）' + (cu.grace ? '【' + cu.graceType + '】' : ''),
          createTime: cu.useTime
        });
      }
    });

    DB.moralCardUsageRecords.sort(function (a, b) {
      return String(b.usedTime || '').localeCompare(String(a.usedTime || ''));
    });

    // 3.3 构造作废记录（临时执行冻结锁模型：覆盖作废前=待使用锁定中、作废前=已使用锁定中、已重新启用、清点重置解锁）
    var voidCardUnused = mp1CardsA[8]; // 作废前为待使用，当前作废锁定中
    voidCardUnused.prevStatusBeforeVoid = 'UNUSED';
    voidCardUnused.status = 'VOID';
    voidCardUnused.statusName = '已作废';
    voidCardUnused.voidReason = '班主任领卡袋暂未找到，临时冻结防误扫';
    voidCardUnused.activeVoidRecordId = 'VOID-SEED-001';

    var voidCardUsed = mp1CardsB[1]; // 先已使用，后作废锁定中（验证点击「重新启用」严格恢复为“已使用”而非“待使用”！）
    voidCardUsed.status = 'USED';
    voidCardUsed.totalUsedTimes = 1;
    voidCardUsed.lastStudentName = '陈思源';
    voidCardUsed.lastGradeName = '三年级';
    voidCardUsed.lastClassName = '1班';
    voidCardUsed.lastUsedTime = '2026-12-11 16:10:00';
    voidCardUsed.prevStatusBeforeVoid = 'USED';
    voidCardUsed.status = 'VOID';
    voidCardUsed.statusName = '已作废';
    voidCardUsed.voidReason = '核销后学生暂未交回实卡，先登记作废';
    voidCardUsed.activeVoidRecordId = 'VOID-SEED-002';

    var voidCardPendingReset = mp2CardsA[8]; // 已作废且已进入回收清点池（验证清点重置直接自动解锁并轮次+1变待使用）
    voidCardPendingReset.prevStatusBeforeVoid = 'UNUSED';
    voidCardPendingReset.status = 'VOID';
    voidCardPendingReset.statusName = '已作废';
    voidCardPendingReset.voidReason = '随堂误发暂锁，已由教师收回待清点重置';
    voidCardPendingReset.activeVoidRecordId = 'VOID-SEED-003';

    var voidCardReenabled = mp3CardsA[2]; // 历史曾作废后已重新启用恢复原状态

    DB.moralCardVoidRecords = [
      {
        id: 'VOID-SEED-001',
        cardNo: voidCardUnused.cardNo,
        templateId: voidCardUnused.templateId,
        cardTemplateName: voidCardUnused.cardTemplateName,
        cardMedium: voidCardUnused.cardMedium,
        cardMediumName: voidCardUnused.cardMediumName,
        mpNo: voidCardUnused.mpNo,
        scoreValue: voidCardUnused.scoreValue,
        prevStatus: 'UNUSED',
        prevStatusName: '待使用',
        voidReason: voidCardUnused.voidReason,
        operatorName: '刘婧',
        voidTime: '2026-12-13 15:20:00',
        lockStatus: 'LOCKED',
        lockStatusName: '已作废',
        restoreWay: '--',
        restoreOperator: '--',
        restoreTime: '--'
      },
      {
        id: 'VOID-SEED-002',
        cardNo: voidCardUsed.cardNo,
        templateId: voidCardUsed.templateId,
        cardTemplateName: voidCardUsed.cardTemplateName,
        cardMedium: voidCardUsed.cardMedium,
        cardMediumName: voidCardUsed.cardMediumName,
        mpNo: voidCardUsed.mpNo,
        scoreValue: voidCardUsed.scoreValue,
        prevStatus: 'USED',
        prevStatusName: '已使用',
        voidReason: voidCardUsed.voidReason,
        operatorName: '赵老师',
        voidTime: '2026-12-13 11:05:00',
        lockStatus: 'LOCKED',
        lockStatusName: '已作废',
        restoreWay: '--',
        restoreOperator: '--',
        restoreTime: '--'
      },
      {
        id: 'VOID-SEED-003',
        cardNo: voidCardPendingReset.cardNo,
        templateId: voidCardPendingReset.templateId,
        cardTemplateName: voidCardPendingReset.cardTemplateName,
        cardMedium: voidCardPendingReset.cardMedium,
        cardMediumName: voidCardPendingReset.cardMediumName,
        mpNo: voidCardPendingReset.mpNo,
        scoreValue: voidCardPendingReset.scoreValue,
        prevStatus: 'UNUSED',
        prevStatusName: '待使用',
        voidReason: voidCardPendingReset.voidReason,
        operatorName: '刘婧',
        voidTime: '2026-12-12 16:40:00',
        lockStatus: 'LOCKED',
        lockStatusName: '已作废',
        restoreWay: '--',
        restoreOperator: '--',
        restoreTime: '--'
      },
      {
        id: 'VOID-SEED-004',
        cardNo: voidCardReenabled.cardNo,
        templateId: voidCardReenabled.templateId,
        cardTemplateName: voidCardReenabled.cardTemplateName,
        cardMedium: voidCardReenabled.cardMedium,
        cardMediumName: voidCardReenabled.cardMediumName,
        mpNo: voidCardReenabled.mpNo,
        scoreValue: voidCardReenabled.scoreValue,
        prevStatus: 'UNUSED',
        prevStatusName: '待使用',
        voidReason: '领卡清点临时锁定核对',
        operatorName: '刘婧',
        voidTime: '2026-12-11 09:10:00',
        lockStatus: 'REENABLED',
        lockStatusName: '已重新启用',
        restoreWay: '重新启用',
        restoreOperator: '刘婧',
        restoreTime: '2026-12-11 09:28:00'
      }
    ];

    // 3.4 构造《重置记录 › 回收清点》待清点池（覆盖：已使用卡、待使用卡、已作废卡 三类状态同池待清点！）
    var pendingRecycleSeeds = [
      { card: mp1CardsA[1], snapSt: 'USED', op: '王瑶（教师端）', src: 'MINIAPP', rTime: '2026-12-13 17:15:00' },
      { card: mp1CardsB[0], snapSt: 'USED', op: '王瑶（教师端）', src: 'MINIAPP', rTime: '2026-12-14 08:50:00' },
      { card: mp3CardsA[0], snapSt: 'UNUSED', op: '刘婧', src: 'SCHOOL_WEB', rTime: '2026-12-14 09:20:00' },
      { card: voidCardPendingReset, snapSt: 'VOID', op: '赵老师（教师端）', src: 'MINIAPP', rTime: '2026-12-14 10:05:00' }
    ];
    pendingRecycleSeeds.forEach(function (ps, idx) {
      var c = ps.card;
      c.recycledPendingReset = true;
      c.lastRecycleTime = ps.rTime;
      c.lastRecycleOperator = ps.op;
      c.recycleSnapshotStatus = ps.snapSt;
      DB.moralCardRecyclePending.push({
        id: 'RCY-SEED-' + (idx + 1),
        cardNo: c.cardNo,
        templateId: c.templateId,
        cardTemplateName: c.cardTemplateName,
        cardMedium: c.cardMedium,
        cardMediumName: c.cardMediumName,
        styleName: c.styleName,
        mpNo: c.mpNo,
        scoreValue: c.scoreValue,
        recycleSnapshotStatus: ps.snapSt,
        recycleSnapshotStatusName: cardStatusLabel(ps.snapSt),
        recycleOperator: ps.op,
        recycleSource: ps.src,
        recycleTime: ps.rTime
      });
    });

    recalcMoralCardStats();
    DB._moralCardSchemaV05 = 6;
    mirrorMpBatchesToCrossEnd({ type: 'INIT_V05_SEED' });
    pushCardStateToMiniapp(DB.moralCardInstances);
  }

  function ensurePhase2MoralCardData() {
    if (!Array.isArray(DB.moralDimensionTree) || !DB.moralDimensionTree.length) {
      DB.moralDimensionTree = snapData('GET|/api/scMoralEvalDimension/dimension/pureTree', []);
    }
    if (!Array.isArray(DB.moralItems)) {
      DB.moralItems = snapRecords('POST|/api/scMoralEvalDimension/commentItem/page');
    }
    if (DB._moralItemsEnrichedV1 !== 2) {
      var sampleIcon = [
        { originalFilename: '位图.png', url: '/smart_campus/moral_eval_dimension/SYSTEM/6a7c38c2b64393be186c4906.png' }
      ];
      var extraPraise = [
        { id: '2094709000000000100', dimensionId: '2094384736773525505', firstDimensionName: '德育', secondDimensionName: '道德品质', itemName: '拾金不昧', starDelta: '10' },
        { id: '2094709000000000101', dimensionId: '2094384736773525505', firstDimensionName: '德育', secondDimensionName: '道德品质', itemName: '乐于助人', starDelta: '5' },
        { id: '2094709000000000102', dimensionId: '2094347221198422017', firstDimensionName: '智育', secondDimensionName: '默认分组', itemName: '课堂积极发言', starDelta: '3' },
        { id: '2094709000000000103', dimensionId: '2094347221198422017', firstDimensionName: '智育', secondDimensionName: '默认分组', itemName: '作业书写规范', starDelta: '2' },
        { id: '2094709000000000104', dimensionId: '2094347221223587841', firstDimensionName: '体育', secondDimensionName: '默认分组', itemName: '阳光大课间表现优秀', starDelta: '3' },
        { id: '2094709000000000105', dimensionId: '2094347221261336577', firstDimensionName: '美育', secondDimensionName: '默认分组', itemName: '艺术展演风采奖', starDelta: '5' },
        { id: '2094709000000000106', dimensionId: '2094347221286502401', firstDimensionName: '劳动', secondDimensionName: '默认分组', itemName: '值日尽职尽责', starDelta: '5' },
        { id: '2094709000000000107', dimensionId: '2094347221315862530', firstDimensionName: '心育', secondDimensionName: '默认分组', itemName: '阳光互助小天使', starDelta: '5' },
        // 同名不同维度验证样本：心育-默认分组下的「拾金不昧」独立 itemId 未绑定任何卡片/DK，验证严格按 itemId 匹配不串连
        { id: '2094709000000000108', dimensionId: '2094347221315862530', firstDimensionName: '心育', secondDimensionName: '默认分组', itemName: '拾金不昧', starDelta: '5' }
      ];
      extraPraise.forEach(function (ep, idx) {
        var exists = DB.moralItems.some(function (it) {
          return it.commentType === 'PRAISE' && String(it.dimensionId) === ep.dimensionId && it.itemName === ep.itemName;
        });
        if (!exists) {
          DB.moralItems.push({
            domain: 'https://obs.yangguangzhihui.com',
            id: ep.id,
            schoolId: getCurrentCanonicalSchoolId(),
            dimensionId: ep.dimensionId,
            commentType: 'PRAISE',
            itemName: ep.itemName,
            iconType: 'SYSTEM',
            iconId: '2087467001929474049',
            iconUrl: sampleIcon,
            starDelta: ep.starDelta,
            sortNo: String(idx + 2),
            enabled: 1,
            firstDimensionName: ep.firstDimensionName,
            secondDimensionName: ep.secondDimensionName,
            dimensionName: ep.firstDimensionName + '-' + ep.secondDimensionName
          });
        }
      });
      DB._moralItemsEnrichedV1 = 2;
    }
    if (!DB._moralGeneralSeededV05) {
      ensureGeneralPraiseItemsForTree();
      DB._moralGeneralSeededV05 = 1;
    }
    if (DB._moralCardSchemaV05 !== 6 || !Array.isArray(DB.moralCardMpBatches) || !DB.moralCardMpBatches.length) {
      buildDefaultPhase2MoralCardSeed();
      persistDB({ skipOrgPush: true, skipStuEvent: true });
    }
    syncCrossEndMoralCardState();
  }

  try { ensurePhase2MoralCardData(); } catch (e) {}
  window.addEventListener('storage', function (ev) {
    if (!ev || !ev.key) return;
    var hubKeys = (window.ZXHMoralCrossHub && window.ZXHMoralCrossHub.KEYS) || {};
    if (ev.key === SHARED_KEYS.MINI_CARDS_V5 || ev.key === SHARED_KEYS.MINI_CARDS || ev.key === SHARED_KEYS.MINI_EVALS || ev.key === SHARED_KEYS.MINI_RECYCLES || ev.key === SHARED_KEYS.PACKAGES_V3 || ev.key === SHARED_KEYS.OPS_BIZ || ev.key === SHARED_KEYS.AGENT_WALLET || ev.key === hubKeys.MP_HUB || ev.key === hubKeys.FIN_HUB) {
      try {
        syncCrossEndMoralCardState();
        window.dispatchEvent(new CustomEvent('zxh-moral-card-refresh', { detail: { storageKey: ev.key } }));
      } catch (e) {}
    }
  });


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

﻿  function appendOpLog(type, obj, detail, opts) {
    try {
      var ts = nowStr();
      var actorName = String((opts && opts.actorName) || (DB && DB.userInfo && DB.userInfo.realName) || '刘婧').replace(/老师$/, '') || '刘婧';
      var endName = (opts && opts.end) || '学校端';
      var v3List = JSON.parse(localStorage.getItem('zxh-school-oplog-v3') || '[]');
      if (!Array.isArray(v3List)) v3List = [];
      var curSidLog = (opts && opts.schoolId) ? resolveCanonicalTenantId(opts.schoolId) : getCurrentCanonicalSchoolId();
      var curSchoolNameLog = curSidLog === 'sc-sy1x' ? '市实验一小' : getCurrentSchoolName();
      v3List.unshift({
        id: 'LOG-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        schoolId: curSidLog,
        schoolName: curSchoolNameLog,
        t: ts,
        time: ts,
        actor: (opts && opts.actor) || 'sch_liu',
        actorName: actorName,
        end: endName,
        type: type,
        target: String(obj || '—'),
        object: String(obj || '—'),
        detail: String(detail || '—')
      });
      localStorage.setItem('zxh-school-oplog-v3', JSON.stringify(v3List.slice(0, 500)));

      var list = JSON.parse(localStorage.getItem('zxh-school-oplog-v2') || '[]');
      if (!Array.isArray(list)) list = [];
      list.unshift({
        id: 'LOG-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        time: ts,
        actor: actorName + '（sch_liu）',
        type: type, object: obj || '—', detail: detail || '—',
        ip: '115.236.18.40', source: 'school-web'
      });
      localStorage.setItem('zxh-school-oplog-v2', JSON.stringify(list.slice(0, 500)));
      window.dispatchEvent(new CustomEvent('zxh-oplog-updated'));
    } catch (e) {}
  }

  function autoLogWrite(method, p, b) {
    if (method === 'GET') return;
    if (/\/(page|list|query|detail|options|tree|summary|kpi|overview|trend|calendar|check|preview|export|download|dicts|stats|eligibility|rangeInfo|precheck|deletePrecheck|pendingPage|donePage)/i.test(p)) return;
    if (p.indexOf('/api/scMoralCard/') === 0 || p.indexOf('/api/scReceiverAddress/') === 0 || p.indexOf('/api/scMoralEvalDimension/') === 0) return;
    var map = [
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
      var menuSnap = Object.assign({}, snapData('GET|/api/client/sys/user/info/menus/SC', D.asyncMenu || {}), {
        DismissalSettings: true,
        MoralPointCard: true,
        MoralCardManage: true,
        MoralCardDetail: true,
        MoralCardGenerate: true,
        MoralCardUsage: true,
        MoralCardReset: true,
        MoralCardVoid: true,
        'CommentRecord-BatchDelect': true,
        'CommentRecord-BatchImport': true,
        'CommentRecord-Delete': true
      });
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
﻿    // 收货信息默认状态一致性与非法种子校准（v0.5：清理非法种子手机号、首条默认、默认置顶第一行、删默认顺延最新一条）
    function sanitizeAndSortAddresses(preferredId, deletedWasDefault) {
      if (!Array.isArray(DB.addresses)) DB.addresses = [];
      var dirtySeed = false;
      DB.addresses.forEach(function (a, idx) {
        if (!a.id || !String(a.id).trim()) { a.id = nextId(); dirtySeed = true; }
        var ph = String(a.receiverPhone || '').trim();
        if (!/^1[3-9]\d{9}$/.test(ph)) {
          a.receiverPhone = '13889012345';
          dirtySeed = true;
        }
        var nm = String(a.receiverName || '').trim();
        if (!nm || nm.length > 20) {
          a.receiverName = (nm || '赵老师').slice(0, 20);
          dirtySeed = true;
        }
        var ad = String(a.receiverDetailAddr || '').trim();
        if (!ad || ad.length > 50) {
          a.receiverDetailAddr = (ad ? '西藏自治区拉萨市曲水县曲水一中行政楼102收发室' : '学校收发室').slice(0, 50);
          dirtySeed = true;
        }
        if (!a._seq) a._seq = 1000 + idx;
        if (!a._ver) a._ver = 1;
      });
      if (DB.addresses.length === 0) return dirtySeed;

      if (preferredId !== undefined && preferredId !== null && String(preferredId).trim()) {
        var found = DB.addresses.find(function (a) { return String(a.id) === String(preferredId); });
        if (found) {
          DB.addresses.forEach(function (a) { a.defaulted = String(a.id) === String(found.id) ? '1' : '0'; });
        }
      } else {
        var curDef = DB.addresses.find(function (a) { return String(a.defaulted) === '1' || a.defaulted === true; });
        if (!curDef) {
          // 删除默认地址后自动顺延将最新一条设为默认地址
          var latest = DB.addresses.slice().sort(function (x, y) { return (Number(y._seq) || 0) - (Number(x._seq) || 0); })[0] || DB.addresses[0];
          DB.addresses.forEach(function (a) { a.defaulted = String(a.id) === String(latest.id) ? '1' : '0'; });
          dirtySeed = true;
        } else {
          var wid = String(curDef.id);
          DB.addresses.forEach(function (a) { a.defaulted = String(a.id) === wid ? '1' : '0'; });
        }
      }
      // 默认地址始终置顶排在第一行，其余按最新维护顺序排列
      DB.addresses.sort(function (a, b) {
        var da = String(a.defaulted) === '1' ? 1 : 0;
        var db = String(b.defaulted) === '1' ? 1 : 0;
        if (da !== db) return db - da;
        return (Number(b._seq) || 0) - (Number(a._seq) || 0);
      });
      return dirtySeed;
    }

    function consumeSimPermRevoked() {
      if (DB && DB._moralSimFlags && DB._moralSimFlags.permRevokedOnce) {
        DB._moralSimFlags.permRevokedOnce = false;
        persistDB({ skipOrgPush: true, skipStuEvent: true });
        return true;
      }
      return false;
    }

    if (p === '/api/scReceiverAddress/schoolDetailById') {
      var own = getResolvedCurrentSchoolOwnership();
      if (!DB.schoolDetail) DB.schoolDetail = { id: own.schoolId, schoolId: own.schoolId, schoolName: own.schoolName };
      var detailOut = Object.assign({}, DB.schoolDetail, {
        id: own.schoolId,
        schoolId: own.schoolId,
        schoolName: own.schoolName,
        regionText: own.regionText,
        operationMode: own.operationMode || (own.mode === '直营' ? 'DIRECT' : 'AGENT'),
        operationModeName: own.mode || '代理',
        agentId: own.agentId || '',
        agentName: own.agentName || ''
      });
      return ok(detailOut);
    }
    if (p === '/api/scReceiverAddress/page') {
      if (sanitizeAndSortAddresses()) persistDB({ skipOrgPush: true, skipStuEvent: true });
      return ok(paginate(DB.addresses, params));
    }
    if (p.indexOf('/api/scReceiverAddress/detailById/') === 0) {
      sanitizeAndSortAddresses();
      var addr = DB.addresses.find(function (a) { return String(a.id) === String(tailId); });
      if (!addr) return fail('地址已变更，请刷新列表后重试');
      return ok(addr);
    }
    if (p === '/api/scReceiverAddress/add' || p === '/api/scReceiverAddress/save' || p === '/api/scReceiverAddress/insert') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      sanitizeAndSortAddresses();
      var rName = String(b.receiverName || '').trim();
      var rPhone = String(b.receiverPhone || '').trim();
      var rAddr = String(b.receiverDetailAddr || '').trim();
      if (rName.length < 1 || rName.length > 20) return fail('收货人限 1～20 字');
      if (!/^1[3-9]\d{9}$/.test(rPhone)) return fail('请输入有效手机号');
      if (rAddr.length < 1 || rAddr.length > 50) return fail('地址限 1～50 字');
      var hasDefault = DB.addresses.some(function (a) { return String(a.defaulted) === '1' || a.defaulted === true; });
      var wantDefault = DB.addresses.length === 0 || !hasDefault || String(b.defaulted) === '1' || b.defaulted === true;
      var cleanPayload = Object.assign({}, b);
      if (!cleanPayload.id || !String(cleanPayload.id).trim()) delete cleanPayload.id;
      var na = Object.assign({ id: nextId(), schoolId: '2094347208544206848' }, cleanPayload, {
        receiverName: rName,
        receiverPhone: rPhone,
        receiverDetailAddr: rAddr,
        defaulted: wantDefault ? '1' : '0',
        _seq: Date.now(),
        _ver: 1,
        updateTime: nowStr()
      });
      DB.addresses.push(na);
      sanitizeAndSortAddresses(wantDefault ? na.id : null);
      persistDB();
      appendOpLog('学校档案', rName, '新增学校收货地址：' + rName + '（' + rPhone + '，' + rAddr + '）' + (na.defaulted === '1' ? '【默认地址】' : ''));
      return ok(na);
    }
    if (p === '/api/scReceiverAddress/updateById' || p === '/api/scReceiverAddress/setDefault' || p.indexOf('/api/scReceiverAddress/default') === 0) {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      sanitizeAndSortAddresses();
      var targetAddr = DB.addresses.find(function (a) { return String(a.id) === String(b.id || tailId); });
      if (!targetAddr) return fail('地址已变更，请刷新后核对');
      var isOnlySetDefault = (String(b.defaulted) === '1' || b.defaulted === true || p.indexOf('default') >= 0) && b.receiverName === undefined;
      if (!isOnlySetDefault) {
        if (b._ver !== undefined && targetAddr._ver && Number(b._ver) !== Number(targetAddr._ver)) {
          return fail('地址已变更，请核对最新内容后重新提交');
        }
        var uName = b.receiverName !== undefined ? String(b.receiverName || '').trim() : targetAddr.receiverName;
        var uPhone = b.receiverPhone !== undefined ? String(b.receiverPhone || '').trim() : targetAddr.receiverPhone;
        var uAddr = b.receiverDetailAddr !== undefined ? String(b.receiverDetailAddr || '').trim() : targetAddr.receiverDetailAddr;
        if (uName.length < 1 || uName.length > 20) return fail('收货人限 1～20 字');
        if (!/^1[3-9]\d{9}$/.test(uPhone)) return fail('请输入有效手机号');
        if (uAddr.length < 1 || uAddr.length > 50) return fail('地址限 1～50 字');
        targetAddr.receiverName = uName;
        targetAddr.receiverPhone = uPhone;
        targetAddr.receiverDetailAddr = uAddr;
        targetAddr._ver = (Number(targetAddr._ver) || 1) + 1;
        targetAddr.updateTime = nowStr();
      }
      var isSetDefault = String(b.defaulted) === '1' || b.defaulted === true || p.indexOf('default') >= 0;
      if (isSetDefault) {
        targetAddr._seq = Date.now();
      }
      sanitizeAndSortAddresses(isSetDefault ? targetAddr.id : null);
      persistDB();
      appendOpLog('学校档案', targetAddr.receiverName, isOnlySetDefault
        ? ('将收货人「' + targetAddr.receiverName + '（' + targetAddr.receiverPhone + '）」设为默认收货地址')
        : ('修改学校收货地址：' + targetAddr.receiverName + '（' + targetAddr.receiverPhone + '，' + targetAddr.receiverDetailAddr + '）'));
      return ok(targetAddr);
    }
    if (p.indexOf('/api/scReceiverAddress/deleteById/') === 0 || p === '/api/scReceiverAddress/delete') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      var delAid = tailId || b.id;
      var delObj = (DB.addresses || []).find(function (a) { return String(a.id) === String(delAid); });
      if (!delObj) return fail('地址已变更，请刷新列表');
      var wasDef = String(delObj.defaulted) === '1';
      if (wasDef) return fail('默认收货地址不可删除');
      DB.addresses = DB.addresses.filter(function (a) { return String(a.id) !== String(delAid); });
      sanitizeAndSortAddresses(null, wasDef);
      persistDB();
      var nextDef = (DB.addresses || [])[0];
      appendOpLog('学校档案', delObj.receiverName, '删除收货地址：' + delObj.receiverName + '（' + delObj.receiverPhone + '）' + (wasDef && nextDef ? ('；已自动顺延「' + nextDef.receiverName + '」为默认收货地址') : ''));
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

﻿    // ===== 9. 德育评价（只读评价记录 + 有状态评价项管理与三级删除强拦截） & 班级评价 =====
    if (p.indexOf('/api/comment/record/') === 0 || p.indexOf('/api/scMoralEvalDimension/') === 0 || p.indexOf('/api/scMoralCard/') === 0) {
      ensurePhase2MoralCardData();
    }

    function filterCommentRecordsV05(list, prm) {
      var q = prm || {};
      if (q.startDate && q.endDate && String(q.startDate).slice(0, 10) > String(q.endDate).slice(0, 10)) {
        return { error: '开始日期不能晚于结束日期', list: [] };
      }
      var selGradeObj = q.gradeId ? findGrade(q.gradeId) : null;
      var selClassObj = q.classId ? findClass(q.classId) : null;
      var dInfo = (q.dimensionId || q.secondDimensionId || q.firstDimensionId || q.parentId)
        ? resolveMoralDimensionInfo(q.secondDimensionId || q.dimensionId || q.firstDimensionId || q.parentId)
        : null;
      var isTopDimOnly = false;
      if (q.dimensionId && (DB.moralDimensionTree || []).some(function (d1) { return String(d1.id) === String(q.dimensionId); })) {
        isTopDimOnly = true;
      }

      var rows = (list || []).filter(function (r) {
        if (r.revoked || r.evalStatus === 'REVOKED') return false;
        if (q.schoolYear && String(r.schoolYear || '2026-2027学年') !== String(q.schoolYear)) return false;
        if (q.semester && String(r.semester || '') !== String(q.semester)) return false;
        if (q.gradeId) {
          var gMatch = String(r.gradeId || '') === String(q.gradeId) ||
            (selGradeObj && r.gradeName === selGradeObj.gradeName) ||
            String(r.gradeName || '') === String(q.gradeId);
          if (!gMatch) return false;
        }
        if (q.gradeName && String(r.gradeName || '') !== String(q.gradeName)) return false;
        if (q.classId) {
          var cMatch = String(r.classId || '') === String(q.classId) ||
            (selClassObj && r.className === selClassObj.className && (!selGradeObj || r.gradeName === selGradeObj.gradeName)) ||
            String(r.className || '') === String(q.classId);
          if (!cMatch) return false;
        }
        if (q.className && String(r.className || '') !== String(q.className)) return false;
        if (q.firstDimensionName && String(r.firstDimensionName || '') !== String(q.firstDimensionName)) return false;
        if (q.secondDimensionName && String(r.secondDimensionName || '') !== String(q.secondDimensionName)) return false;
        if (q.firstDimensionId) {
          var topNode = (DB.moralDimensionTree || []).find(function (d1) { return String(d1.id) === String(q.firstDimensionId); });
          if (String(r.firstDimensionId || '') !== String(q.firstDimensionId) && (!topNode || r.firstDimensionName !== topNode.dimensionName)) return false;
        }
        if (q.secondDimensionId) {
          var subInfo = resolveMoralDimensionInfo(q.secondDimensionId);
          if (String(r.secondDimensionId || '') !== String(q.secondDimensionId) && (!subInfo.secondDimensionName || r.secondDimensionName !== subInfo.secondDimensionName)) return false;
        } else if (q.dimensionId && dInfo && dInfo.firstDimensionName) {
          if (isTopDimOnly) {
            if (r.firstDimensionName !== dInfo.firstDimensionName && String(r.firstDimensionId || '') !== String(q.dimensionId)) return false;
          } else {
            if (r.secondDimensionName !== dInfo.secondDimensionName && String(r.secondDimensionId || '') !== String(q.dimensionId)) return false;
          }
        }
        if (q.commentType && String(r.commentType || '') !== String(q.commentType)) return false;
        if (q.evalMethod && String(r.evalMethod || 'MANUAL') !== String(q.evalMethod)) return false;
        if (q.registrantRole && String(r.registrantRole || 'TEACHER') !== String(q.registrantRole)) return false;
        if (q.studentName && String(r.studentName || '').toLowerCase().indexOf(String(q.studentName).trim().toLowerCase()) < 0) return false;
        if (q.itemName && String(r.itemName || '').toLowerCase().indexOf(String(q.itemName).trim().toLowerCase()) < 0) return false;
        if (q.teacherName) {
          var tKw = String(q.teacherName).trim().toLowerCase();
          var tHay = (String(r.issuerTeacherName || '') + ' ' + String(r.teacherName || '') + ' ' + String(r.registrantName || '')).toLowerCase();
          if (tHay.indexOf(tKw) < 0) return false;
        }
        if (q.startDate && String(r.createTime || '').slice(0, 10) < String(q.startDate).slice(0, 10)) return false;
        if (q.endDate && String(r.createTime || '').slice(0, 10) > String(q.endDate).slice(0, 10)) return false;
        return true;
      });
      rows.sort(function (a, b) { return String(b.createTime || '').localeCompare(String(a.createTime || '')); });
      return { error: '', list: rows };
    }

    if (p === '/api/comment/record/gradeOptions') {
      var gOpts = (DB.grades || []).map(function (g) {
        return { id: String(g.id), name: g.gradeName, gradeName: g.gradeName, label: g.gradeName, value: String(g.id) };
      });
      // 补齐历史补登期归档记录中出现但不在当前年级表的年级名
      (DB.commentRecords || []).forEach(function (r) {
        if (r.gradeName && !gOpts.some(function (g) { return g.gradeName === r.gradeName; })) {
          gOpts.push({ id: r.gradeName, name: r.gradeName, gradeName: r.gradeName, label: r.gradeName, value: r.gradeName });
        }
      });
      return ok(gOpts);
    }
    if (p === '/api/comment/record/classOptions') {
      var wantGid = params.gradeId ? String(params.gradeId) : '';
      var gMatchObj = wantGid ? findGrade(wantGid) : null;
      var cOpts = (DB.classes || []).filter(function (c) {
        if (!wantGid) return true;
        return String(c.gradeId) === wantGid || (gMatchObj && c.gradeName === gMatchObj.gradeName);
      }).map(function (c) {
        return { id: String(c.id), name: c.className, className: c.className, gradeId: String(c.gradeId), label: c.className, value: String(c.id) };
      });
      (DB.commentRecords || []).forEach(function (r) {
        if (!r.className) return;
        if (wantGid && String(r.gradeId || '') !== wantGid && (!gMatchObj || r.gradeName !== gMatchObj.gradeName) && r.gradeName !== wantGid) return;
        if (!cOpts.some(function (c) { return c.className === r.className; })) {
          cOpts.push({ id: r.className, name: r.className, className: r.className, gradeId: wantGid, label: r.className, value: r.className });
        }
      });
      return ok(cOpts);
    }
    if (p === '/api/comment/record/page') {
      var crRes = filterCommentRecordsV05(DB.commentRecords, params);
      if (crRes.error) return fail(crRes.error);
      return ok(paginate(crRes.list, params));
    }
    if (p === '/api/comment/record/export') {
      var expCr = filterCommentRecordsV05(DB.commentRecords, params);
      if (expCr.error) return fail(expCr.error);
      var crCsv = ['\uFEFF学年学期,学生,年级,班级,归档标记,一级维度,二级维度,点评项,评价方式,点评类型,分值,发卡/点评老师,登记人,登记身份,评价时间'];
      expCr.list.forEach(function (r) {
        crCsv.push([
          (r.schoolYear || '2026-2027学年') + (r.semester || ''),
          r.studentName || '--',
          r.gradeName || '--',
          r.className || '--',
          r.isGraceArchive ? (r.archiveTag || '补登归档') : '正常在读',
          r.firstDimensionName || '--',
          r.secondDimensionName || '--',
          r.itemName || '--',
          r.evalMethodName || (r.evalMethod === 'CARD_SCAN' ? '点评卡扫码' : '常规点评'),
          r.commentType === 'IMPROVE' ? '待改进' : '表扬',
          (r.commentType === 'IMPROVE' ? '-' : '+') + (r.starDelta || '0'),
          r.issuerTeacherName || r.teacherName || '--',
          r.registrantName || r.teacherName || '--',
          r.registrantRoleName || '教师',
          r.createTime || '--'
        ].map(function (cell) { return '"' + String(cell == null ? '' : cell).replace(/"/g, '""') + '"'; }).join(','));
      });
      appendOpLog('评价记录', '德育评价记录', '导出德育评价记录（共 ' + expCr.list.length + ' 条）');
      return { status: 200, body: '', blob: new Blob([crCsv.join('\r\n')], { type: 'text/csv;charset=utf-8' }), contentType: 'text/csv;charset=utf-8' };
    }
    if (p.indexOf('/api/comment/record/detailById/') === 0) {
      return ok((DB.commentRecords || []).find(function (x) { return String(x.id) === String(tailId); }) || DB.commentRecords[0] || {});
    }
    if (p.indexOf('/api/comment/record/deleteById/') === 0) {
      var targetCr = (DB.commentRecords || []).find(function (x) { return String(x.id) === String(tailId); });
      if (!targetCr) return fail('未找到该点评记录');
      if (targetCr.evalMethod === 'CARD_SCAN' || targetCr.cardNo) {
        return fail('德育点评卡扫码记录不支持在学校后台删除，请由授权教师在教师端学生点评明细中撤销');
      }
      DB.commentRecords = (DB.commentRecords || []).filter(function (x) { return String(x.id) !== String(tailId); });
      persistDB();
      appendOpLog('评价记录', targetCr.studentName || String(tailId), '删除常规点评记录：' + (targetCr.studentName || '--') + '（' + (targetCr.itemName || '--') + '）');
      return ok(true);
    }
    if (p === '/api/comment/record/batchDelete') {
      var delCrIds = Array.isArray(b) ? b : (Array.isArray(b.ids) ? b.ids : []);
      if (!delCrIds.length) return fail('请至少选择一条常规点评记录');
      var delCrSet = {};
      delCrIds.forEach(function (x) { delCrSet[String(x)] = true; });
      var hitCardScan = (DB.commentRecords || []).some(function (x) {
        return delCrSet[String(x.id)] && (x.evalMethod === 'CARD_SCAN' || x.cardNo);
      });
      if (hitCardScan) {
        return fail('所选记录中包含德育点评卡扫码记录，不支持在学校后台删除');
      }
      var beforeCnt = (DB.commentRecords || []).length;
      DB.commentRecords = (DB.commentRecords || []).filter(function (x) { return !delCrSet[String(x.id)]; });
      var removedCnt = Math.max(0, beforeCnt - DB.commentRecords.length);
      persistDB();
      appendOpLog('评价记录', '批量删除常规点评', '批量删除 ' + removedCnt + ' 条常规点评记录');
      return ok(true);
    }
    if (p === '/api/comment/record/downloadTemplate') {
      var tplCsv = '\uFEFF年级,班级,学生姓名,一级维度,二级维度,点评类型,点评项,分值,点评老师,老师评语\r\n三年级,2班,林晓乐,德育,道德品质,表扬,乐于助人,5,王立柱,主动帮助同学整理图书角\r\n';
      return { status: 200, body: '', blob: new Blob([tplCsv], { type: 'text/csv;charset=utf-8' }), contentType: 'text/csv;charset=utf-8' };
    }
    if (p === '/api/comment/record/importItem') {
      var impStu = (DB.students && DB.students[0]) || { name: '林晓乐', gradeName: '三年级', className: '2班', gradeId: '', classId: '' };
      var impRec = {
        id: 'CMT-IMP-' + nextId(),
        schoolId: getCurrentCanonicalSchoolId(),
        schoolYear: '2026-2027学年',
        semester: '第一学期',
        studentName: impStu.name || '林晓乐',
        gradeId: impStu.gradeId || '',
        gradeName: impStu.gradeName || '三年级',
        classId: impStu.classId || '',
        className: impStu.className || '2班',
        firstDimensionName: '德育',
        secondDimensionName: '道德品质',
        itemName: '乐于助人',
        commentType: 'PRAISE',
        starDelta: '5',
        evalMethod: 'MANUAL',
        evalMethodName: '常规点评',
        teacherName: ((DB.userInfo && DB.userInfo.realName) || '刘婧').replace(/老师$/, ''),
        issuerTeacherName: ((DB.userInfo && DB.userInfo.realName) || '刘婧').replace(/老师$/, ''),
        registrantName: ((DB.userInfo && DB.userInfo.realName) || '刘婧').replace(/老师$/, ''),
        registrantRole: 'TEACHER',
        registrantRoleName: '教师',
        teacherComment: '批量导入常规德育点评记录',
        teacherCommentUrl: [],
        createTime: nowStr()
      };
      DB.commentRecords.unshift(impRec);
      persistDB();
      appendOpLog('评价记录', '导入常规点评', '批量导入 1 条常规点评记录（' + impRec.studentName + ' · ' + impRec.itemName + '）');
      return ok({ successCount: 1, failCount: 0, taskId: 'IMP_CR_' + Date.now(), errorFileName: '' });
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

    // ===== 评价维度与评价项有状态 CRUD + 通用表扬项 + 三级删除前置强拦截 =====
    function rebuildMoralDimensionTreeStats(keyword, locationIds) {
      var kw = String(keyword || '').trim().toLowerCase();
      var locSet = {};
      (locationIds || []).forEach(function (id) { locSet[String(id)] = true; });
      var items = DB.moralItems || [];
      var totalP = 0, totalI = 0;
      var nodes = [];
      (DB.moralDimensionTree || []).forEach(function (d1) {
        var d1P = 0, d1I = 0;
        var childrenOut = [];
        (d1.children || []).forEach(function (d2) {
          var subItems = items.filter(function (it) { return String(it.dimensionId) === String(d2.id); });
          var pCnt = subItems.filter(function (it) { return it.commentType === 'PRAISE'; }).length;
          var iCnt = subItems.filter(function (it) { return it.commentType !== 'PRAISE'; }).length;
          d2.praiseCount = String(pCnt);
          d2.improveCount = String(iCnt);
          d2.totalCount = String(pCnt + iCnt);
          d1P += pCnt;
          d1I += iCnt;
          if (!kw || String(d2.dimensionName || '').toLowerCase().indexOf(kw) >= 0 || String(d1.dimensionName || '').toLowerCase().indexOf(kw) >= 0) {
            childrenOut.push(Object.assign({}, d2));
          }
        });
        d1.praiseCount = String(d1P);
        d1.improveCount = String(d1I);
        d1.totalCount = String(d1P + d1I);
        totalP += d1P;
        totalI += d1I;
        if (!kw || childrenOut.length > 0 || String(d1.dimensionName || '').toLowerCase().indexOf(kw) >= 0) {
          nodes.push(Object.assign({}, d1, {
            expanded: Boolean(d1.expanded || locSet[String(d1.id)] || kw),
            children: childrenOut
          }));
        }
      });
      var rootAll = {
        id: '0',
        schoolId: '2094347208544206848',
        parentId: '-1',
        dimensionName: '全部',
        dimensionLevel: '0',
        systemDefault: '0',
        sortNo: '0',
        praiseCount: String(totalP),
        improveCount: String(totalI),
        totalCount: String(totalP + totalI),
        expanded: true,
        children: []
      };
      return [rootAll].concat(nodes);
    }

    if (p === '/api/scMoralEvalDimension/dimension/pureTree') {
      rebuildMoralDimensionTreeStats('', []);
      return ok(DB.moralDimensionTree);
    }
    if (p === '/api/scMoralEvalDimension/dimension/tree') {
      return ok(rebuildMoralDimensionTreeStats(b.keyword || params.keyword, b.locationIds));
    }
    if (p === '/api/scMoralEvalDimension/dimension/list') {
      var wantLv = String(b.dimensionLevel || params.dimensionLevel || '1');
      if (wantLv === '1') return ok(DB.moralDimensionTree || []);
      var pId = String(b.parentId || params.parentId || '');
      var outLv2 = [];
      (DB.moralDimensionTree || []).forEach(function (d1) {
        if (pId && String(d1.id) !== pId) return;
        (d1.children || []).forEach(function (d2) { outLv2.push(d2); });
      });
      return ok(outLv2);
    }
    if (p === '/api/scMoralEvalDimension/dimension/add' || p === '/api/scMoralEvalDimension/dimension/update') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      var dimNm = String(b.dimensionName || '').trim();
      if (!dimNm) return fail('请输入指标名称');
      var lv = String(b.dimensionLevel || (b.parentId && String(b.parentId) !== '0' ? '2' : '1'));
      if (b.id) {
        var hitDim = null;
        (DB.moralDimensionTree || []).forEach(function (d1) {
          if (String(d1.id) === String(b.id)) {
            d1.dimensionName = dimNm;
            hitDim = d1;
            (DB.moralItems || []).forEach(function (it) {
              if (String(it.parentId) === String(d1.id) || (d1.children || []).some(function (c) { return String(c.id) === String(it.dimensionId); })) {
                it.firstDimensionName = dimNm;
                it.dimensionName = dimNm + '-' + (it.secondDimensionName || '默认分组');
              }
            });
          }
          (d1.children || []).forEach(function (d2) {
            if (String(d2.id) === String(b.id)) {
              d2.dimensionName = dimNm;
              hitDim = d2;
              (DB.moralItems || []).forEach(function (it) {
                if (String(it.dimensionId) === String(d2.id)) {
                  it.secondDimensionName = dimNm;
                  it.dimensionName = d1.dimensionName + '-' + dimNm;
                }
              });
            }
          });
        });
        if (!hitDim) return fail('未找到该评价维度');
        recalcMoralCardStats();
        persistDB();
        appendOpLog('评价项管理', dimNm, '修改评价维度名称为「' + dimNm + '」');
        return ok(hitDim);
      }
      if (lv === '1') {
        var newD1Id = nextId();
        var defD2Id = nextId();
        var newD1 = {
          id: newD1Id,
          schoolId: '2094347208544206848',
          parentId: '0',
          dimensionName: dimNm,
          dimensionLevel: '1',
          systemDefault: '0',
          sortNo: String((DB.moralDimensionTree || []).length + 1),
          expanded: true,
          children: [
            {
              id: defD2Id,
              schoolId: '2094347208544206848',
              parentId: newD1Id,
              dimensionName: '默认分组',
              dimensionLevel: '2',
              systemDefault: '1',
              sortNo: '1',
              children: []
            }
          ]
        };
        DB.moralDimensionTree.push(newD1);
        ensureGeneralPraiseItemsForTree();
        persistDB();
        appendOpLog('评价项管理', dimNm, '新增一级评价维度「' + dimNm + '」及默认二级维度通用表扬项');
        return ok(newD1);
      } else {
        var parD1 = (DB.moralDimensionTree || []).find(function (d1) { return String(d1.id) === String(b.parentId); });
        if (!parD1) return fail('请选择所属一级评价维度');
        if (!Array.isArray(parD1.children)) parD1.children = [];
        var newD2Id = nextId();
        var newD2 = {
          id: newD2Id,
          schoolId: '2094347208544206848',
          parentId: String(parD1.id),
          dimensionName: dimNm,
          dimensionLevel: '2',
          systemDefault: '0',
          sortNo: String(parD1.children.length + 1),
          children: []
        };
        parD1.children.push(newD2);
        parD1.expanded = true;
        // 自动为新二级维度预置通用表扬项
        DB.moralItems.unshift({
          domain: 'https://obs.yangguangzhihui.com',
          id: 'GEN-' + newD2Id,
          schoolId: '2094347208544206848',
          parentId: String(parD1.id),
          dimensionId: newD2Id,
          commentType: 'PRAISE',
          isGeneral: true,
          itemName: (dimNm + '通用表扬').slice(0, 12),
          iconType: 'SYSTEM',
          iconId: '2087467001929474049',
          iconUrl: [{ originalFilename: '位图.png', url: '/smart_campus/moral_eval_dimension/SYSTEM/6a7c38c2b64393be186c4906.png' }],
          starDelta: '5',
          sortNo: '0',
          enabled: 1,
          firstDimensionName: parD1.dimensionName,
          secondDimensionName: dimNm,
          dimensionName: parD1.dimensionName + '-' + dimNm
        });
        persistDB();
        appendOpLog('评价项管理', parD1.dimensionName + '-' + dimNm, '新增二级评价维度「' + dimNm + '」并自动预置通用表扬项');
        return ok(newD2);
      }
    }
    if (p === '/api/scMoralEvalDimension/dimension/move') {
      var mvId = String(b.id || '');
      var dir = b.direction === 'UP' ? -1 : 1;
      var topIdx = (DB.moralDimensionTree || []).findIndex(function (d1) { return String(d1.id) === mvId; });
      if (topIdx >= 0) {
        var nxt = topIdx + dir;
        if (nxt >= 0 && nxt < DB.moralDimensionTree.length) {
          var tmp = DB.moralDimensionTree[topIdx];
          DB.moralDimensionTree[topIdx] = DB.moralDimensionTree[nxt];
          DB.moralDimensionTree[nxt] = tmp;
        }
      } else {
        (DB.moralDimensionTree || []).forEach(function (d1) {
          var ch = d1.children || [];
          var sIdx = ch.findIndex(function (d2) { return String(d2.id) === mvId; });
          if (sIdx >= 0 && sIdx + dir >= 0 && sIdx + dir < ch.length) {
            var tmp2 = ch[sIdx];
            ch[sIdx] = ch[sIdx + dir];
            ch[sIdx + dir] = tmp2;
          }
        });
      }
      persistDB();
      return ok(true);
    }
    if (p === '/api/scMoralEvalDimension/deletePrecheck') {
      syncCrossEndMoralCardState();
      var pcType = b.targetType === 'DIMENSION' ? 'DIMENSION' : 'ITEM';
      var pcIds = Array.isArray(b.ids) ? b.ids : (b.id ? [b.id] : []);
      return ok(computeMoralEvalDeletePrecheck(pcType, pcIds));
    }
    if (p.indexOf('/api/scMoralEvalDimension/dimension/delete/') === 0) {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      syncCrossEndMoralCardState();
      var delDimId = String(tailId || b.id || '');
      var dimPre = computeMoralEvalDeletePrecheck('DIMENSION', [delDimId]);
      if (!dimPre.canDelete) {
        return { status: 200, body: JSON.stringify({ code: 'PRECHECK_BLOCKED', message: dimPre.message, data: dimPre }) };
      }
      if (!b.confirmForce && dimPre.hasRelated) {
        return { status: 200, body: JSON.stringify({ code: 'PRECHECK_CONFIRM_REQUIRED', message: '存在关联点评卡，需二次确认', data: dimPre }) };
      }
      if (b.expectedUnusedCount !== undefined && Number(b.expectedUnusedCount) !== Number(dimPre.cardUnusedCount)) {
        return { status: 200, body: JSON.stringify({ code: 'PRECHECK_CONCURRENT_CHANGED', message: '关联待使用实体卡张数已发生变化，请重新核对确认', data: dimPre }) };
      }
      var removedDimName = delDimId;
      var rmIds = {};
      DB.moralDimensionTree = (DB.moralDimensionTree || []).filter(function (d1) {
        if (String(d1.id) === delDimId) {
          removedDimName = d1.dimensionName;
          rmIds[String(d1.id)] = true;
          (d1.children || []).forEach(function (d2) { rmIds[String(d2.id)] = true; });
          return false;
        }
        d1.children = (d1.children || []).filter(function (d2) {
          if (String(d2.id) === delDimId) {
            removedDimName = d1.dimensionName + '-' + d2.dimensionName;
            rmIds[String(d2.id)] = true;
            return false;
          }
          return true;
        });
        return true;
      });
      DB.moralItems = (DB.moralItems || []).filter(function (it) {
        return !rmIds[String(it.dimensionId)] && !rmIds[String(it.parentId)];
      });
      recalcMoralCardStats();
      pushCardStateToMiniapp(DB.moralCardInstances);
      persistDB();
      appendOpLog('评价项管理', removedDimName, '删除评价维度「' + removedDimName + '」（受影响卡片模板 ' + dimPre.templateCount + ' 种，存量实体卡 ' + dimPre.cardTotalCount + ' 张）');
      return ok(true);
    }

    if (p === '/api/scMoralEvalDimension/commentItem/page') {
      var dimTarget = String(params.dimensionId || '');
      var topHit = dimTarget ? (DB.moralDimensionTree || []).find(function (d1) { return String(d1.id) === dimTarget; }) : null;
      var allowedDimIds = null;
      if (topHit) {
        allowedDimIds = {};
        allowedDimIds[String(topHit.id)] = true;
        (topHit.children || []).forEach(function (d2) { allowedDimIds[String(d2.id)] = true; });
      }
      var kwItem = String(params.itemName || params.dimensionKeyword || '').trim().toLowerCase();
      var mil = (DB.moralItems || []).filter(function (it) {
        if (params.commentType && String(it.commentType) !== String(params.commentType)) return false;
        if (params.firstDimensionId) {
          var fNode = (DB.moralDimensionTree || []).find(function (d1) { return String(d1.id) === String(params.firstDimensionId); });
          var fSubIds = {};
          if (fNode) (fNode.children || []).forEach(function (c) { fSubIds[String(c.id)] = true; });
          if (!fSubIds[String(it.dimensionId)] && String(it.parentId || '') !== String(params.firstDimensionId)) return false;
        }
        if (params.secondDimensionId && String(it.dimensionId) !== String(params.secondDimensionId)) return false;
        if (dimTarget) {
          if (allowedDimIds) {
            if (!allowedDimIds[String(it.dimensionId)] && !allowedDimIds[String(it.parentId)]) return false;
          } else if (String(it.dimensionId) !== dimTarget) {
            return false;
          }
        }
        if (kwItem && String(it.itemName || '').toLowerCase().indexOf(kwItem) < 0) return false;
        return true;
      }).map(function (it) {
        var rInfo = resolveMoralDimensionInfo(it.dimensionId);
        return Object.assign({}, it, {
          isGeneral: Boolean(it.isGeneral),
          firstDimensionName: rInfo.firstDimensionName || it.firstDimensionName || '德育',
          secondDimensionName: rInfo.secondDimensionName || it.secondDimensionName || '默认分组',
          dimensionName: (rInfo.firstDimensionName || it.firstDimensionName || '德育') + '-' + (rInfo.secondDimensionName || it.secondDimensionName || '默认分组')
        });
      });
      // 预设通用表扬项排在所属二级维度最前
      mil.sort(function (a, b) {
        var ga = a.isGeneral ? 1 : 0;
        var gb = b.isGeneral ? 1 : 0;
        if (ga !== gb) return gb - ga;
        return Number(a.sortNo || 0) - Number(b.sortNo || 0);
      });
      return ok(paginate(mil, params));
    }
    if (p === '/api/scMoralEvalDimension/commentItem/add' || p === '/api/scMoralEvalDimension/commentItem/save') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      var newItemNm = String(b.itemName || '').trim();
      if (!newItemNm) return fail('点评项名称不能为空');
      var rDimAdd = resolveMoralDimensionInfo(b.dimensionId || b.typeId);
      var wantGeneral = Boolean(b.isGeneral) && (b.commentType || 'PRAISE') === 'PRAISE';
      if (wantGeneral && findGeneralPraiseItemForSecondDim(rDimAdd.secondDimensionId)) {
        return fail('该二级维度下已存在预设通用表扬项');
      }
      var nmi = Object.assign({
        domain: 'https://obs.yangguangzhihui.com',
        id: nextId(),
        enabled: 1,
        sortNo: String(DB.moralItems.length + 1),
        starDelta: String(b.starDelta || 5),
        isGeneral: wantGeneral
      }, b, {
        itemName: newItemNm,
        dimensionId: rDimAdd.secondDimensionId || b.dimensionId,
        parentId: rDimAdd.firstDimensionId || b.parentId,
        firstDimensionName: rDimAdd.firstDimensionName || '德育',
        secondDimensionName: rDimAdd.secondDimensionName || '默认分组',
        dimensionName: rDimAdd.dimensionText || '德育-默认分组',
        iconUrl: Array.isArray(b.iconUrl) ? b.iconUrl : [{ originalFilename: '位图.png', url: '/smart_campus/moral_eval_dimension/SYSTEM/6a7c38c2b64393be186c4906.png' }]
      });
      DB.moralItems.unshift(nmi);
      recalcMoralCardStats();
      persistDB();
      appendOpLog('评价项管理', newItemNm, '新增' + (nmi.commentType === 'IMPROVE' ? '待改进' : '表扬') + '点评项「' + newItemNm + '」（' + nmi.dimensionName + '）');
      return ok(nmi);
    }
    if (p === '/api/scMoralEvalDimension/commentItem/update' || p === '/api/scMoralEvalDimension/commentItem/updateById') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      var tmi = (DB.moralItems || []).find(function (x) { return String(x.id) === String(b.id); });
      if (!tmi) return fail('未找到该点评项');
      var oldItemNm = tmi.itemName;
      var rDimUpd = resolveMoralDimensionInfo(b.dimensionId || tmi.dimensionId);
      Object.assign(tmi, b, {
        isGeneral: Boolean(tmi.isGeneral),
        dimensionId: rDimUpd.secondDimensionId || tmi.dimensionId,
        parentId: rDimUpd.firstDimensionId || tmi.parentId,
        firstDimensionName: rDimUpd.firstDimensionName || tmi.firstDimensionName,
        secondDimensionName: rDimUpd.secondDimensionName || tmi.secondDimensionName,
        dimensionName: rDimUpd.dimensionText || tmi.dimensionName,
        iconUrl: Array.isArray(b.iconUrl) ? b.iconUrl : tmi.iconUrl
      });
      recalcMoralCardStats();
      persistDB();
      appendOpLog('评价项管理', tmi.itemName, '修改点评项「' + oldItemNm + ' → ' + tmi.itemName + '」');
      return ok(tmi);
    }
    if (p === '/api/scMoralEvalDimension/commentItem/batchUpdate') {
      var updArr = Array.isArray(b.items) ? b.items : [];
      updArr.forEach(function (u) {
        var hit = (DB.moralItems || []).find(function (x) { return String(x.id) === String(u.id); });
        if (hit) {
          var rd = resolveMoralDimensionInfo(u.dimensionId || hit.dimensionId);
          hit.itemName = String(u.itemName || hit.itemName).trim();
          hit.starDelta = String(u.starDelta || hit.starDelta);
          hit.dimensionId = rd.secondDimensionId || hit.dimensionId;
          hit.firstDimensionName = rd.firstDimensionName || hit.firstDimensionName;
          hit.secondDimensionName = rd.secondDimensionName || hit.secondDimensionName;
          hit.dimensionName = rd.dimensionText || hit.dimensionName;
        }
      });
      recalcMoralCardStats();
      persistDB();
      appendOpLog('评价项管理', '批量修改点评项', '批量修改 ' + updArr.length + ' 条点评项配置');
      return ok(true);
    }
    if (p === '/api/scMoralEvalDimension/commentItem/sortTree') {
      var fId = String(b.firstDimensionId || '');
      var cType = String(b.commentType || 'PRAISE');
      var topD = (DB.moralDimensionTree || []).find(function (d1) { return String(d1.id) === fId; });
      var groups = ((topD && topD.children) || []).map(function (d2) {
        return {
          dimensionId: d2.id,
          dimensionName: d2.dimensionName,
          items: (DB.moralItems || []).filter(function (it) { return String(it.dimensionId) === String(d2.id) && String(it.commentType) === cType; })
        };
      });
      return ok(groups);
    }
    if (p === '/api/scMoralEvalDimension/commentItem/sort') {
      var sortGroups = Array.isArray(b) ? b : [];
      sortGroups.forEach(function (grp) {
        (grp.ids || []).forEach(function (id, idx) {
          var hit = (DB.moralItems || []).find(function (it) { return String(it.id) === String(id); });
          if (hit) hit.sortNo = String(idx + 1);
        });
      });
      persistDB();
      return ok(true);
    }
    if (p.indexOf('/api/scMoralEvalDimension/commentItem/delete/') === 0 || p === '/api/scMoralEvalDimension/commentItem/batchDelete') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      syncCrossEndMoralCardState();
      var delItemIds = p === '/api/scMoralEvalDimension/commentItem/batchDelete'
        ? (b.ids || (Array.isArray(b) ? b : []))
        : [tailId || b.id];
      var preRes = computeMoralEvalDeletePrecheck('ITEM', delItemIds);
      if (!preRes.canDelete) {
        return { status: 200, body: JSON.stringify({ code: 'PRECHECK_BLOCKED', message: preRes.message, data: preRes }) };
      }
      var confirmFlag = Boolean(b && b.confirmForce) || String(q.confirmForce || '') === '1';
      if (!confirmFlag && preRes.hasRelated) {
        return { status: 200, body: JSON.stringify({ code: 'PRECHECK_CONFIRM_REQUIRED', message: '存在关联点评卡，需二次确认', data: preRes }) };
      }
      var expUnused = b && b.expectedUnusedCount !== undefined ? b.expectedUnusedCount : (q.expectedUnusedCount !== undefined ? q.expectedUnusedCount : undefined);
      if (expUnused !== undefined && expUnused !== '' && Number(expUnused) !== Number(preRes.cardUnusedCount)) {
        return { status: 200, body: JSON.stringify({ code: 'PRECHECK_CONCURRENT_CHANGED', message: '关联待使用实体卡张数已发生变化，请重新核对确认', data: preRes }) };
      }
      var delSet = {};
      delItemIds.forEach(function (x) { delSet[String(x)] = true; });
      var delNames = (DB.moralItems || []).filter(function (x) { return delSet[String(x.id)]; }).map(function (x) { return x.itemName + (x.isGeneral ? '（通用）' : ''); });
      DB.moralItems = (DB.moralItems || []).filter(function (x) { return !delSet[String(x.id)]; });
      recalcMoralCardStats();
      pushCardStateToMiniapp(DB.moralCardInstances);
      persistDB();
      appendOpLog('评价项管理', delNames.join('、') || '点评项', '删除点评项：' + delNames.join('、') + (preRes.hasRelated ? ('（关联点评卡 ' + preRes.templateCount + ' 种、实体卡 ' + preRes.cardTotalCount + ' 张，其中原待使用 ' + preRes.cardUnusedCount + ' 张可登记积分已置为 0）') : ''));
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

    // ===== 9.5 德育点评卡 v0.5 六大子页面全链路 API =====
    if (p === '/api/scMoralCard/meta' || p === '/api/scMoralCard/dimensionAndItems') {
      recalcMoralCardStats();
      var pkgCfgMeta = getEffectiveSchoolPackageConfig();
      var praiseItems = (DB.moralItems || []).filter(function (it) {
        return it.commentType === 'PRAISE' && Number(it.enabled !== undefined ? it.enabled : 1) !== 0;
      });
      var styleMap = {};
      var allStyles = [];
      pkgCfgMeta.packages.forEach(function (pk) {
        if (!styleMap[pk.styleName]) {
          styleMap[pk.styleName] = true;
          allStyles.push({ label: pk.styleName + (pk.status === 'DISABLED' ? '（已停用）' : ''), value: pk.styleName, cardMedium: pk.cardMedium });
        }
      });
      (DB.moralCardTemplates || []).forEach(function (t) {
        if (t.styleName && !styleMap[t.styleName]) {
          styleMap[t.styleName] = true;
          allStyles.push({ label: t.styleName + '（历史款）', value: t.styleName, cardMedium: t.cardMedium });
        }
      });
      var allHistoryItemNames = {};
      praiseItems.forEach(function (it) { allHistoryItemNames[it.itemName] = true; });
      (DB.moralCardUsageRecords || []).forEach(function (u) { if (u.itemName) allHistoryItemNames[u.itemName] = true; });
      return ok({
        dimensions: DB.moralDimensionTree || [],
        praiseItems: praiseItems,
        packageConfig: pkgCfgMeta,
        allStyles: allStyles,
        historyItemNames: Object.keys(allHistoryItemNames),
        pendingRecycleCount: (DB.moralCardRecyclePending || []).length,
        simFlags: DB._moralSimFlags || {}
      });
    }

    // ① 卡片管理：查询、新建/修改模板、删除模板、批量生卡提报
    if (p === '/api/scMoralCard/template/page') {
      recalcMoralCardStats();
      var tplList = (DB.moralCardTemplates || []).filter(function (t) {
        if (params.cardTemplateName && String(t.cardTemplateName || '').toLowerCase().indexOf(String(params.cardTemplateName).trim().toLowerCase()) < 0) return false;
        if (params.cardMedium && String(t.cardMedium) !== String(params.cardMedium)) return false;
        if (params.styleName && String(t.styleName || '') !== String(params.styleName)) return false;
        if (params.firstDimensionId && String(t.firstDimensionId) !== String(params.firstDimensionId)) return false;
        if (params.secondDimensionId && String(t.secondDimensionId) !== String(params.secondDimensionId)) return false;
        if (params.dimensionId) {
          var did = String(params.dimensionId);
          if (String(t.firstDimensionId) !== did && String(t.secondDimensionId) !== did) return false;
        }
        if (params.itemId) {
          if (params.itemId === '__GENERAL__') {
            if (!t.isGeneralCard) return false;
          } else if (String(t.itemId) !== String(params.itemId)) return false;
        }
        if (params.itemName && String(t.itemName || '').toLowerCase().indexOf(String(params.itemName).trim().toLowerCase()) < 0) return false;
        return true;
      });
      return ok(paginate(tplList, params));
    }

    if (p === '/api/scMoralCard/template/save') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      recalcMoralCardStats();
      var tplId = String(b.id || '').trim();
      var rawRemark = String(b.remark == null ? '' : b.remark);
      var cleanRemark = rawRemark.trim() ? rawRemark.trim() : '';
      if (cleanRemark.length > 50) return fail('备注不能超过 50 字');

      if (tplId) {
        var existTpl = (DB.moralCardTemplates || []).find(function (t) { return String(t.id) === tplId; });
        if (!existTpl) return fail('未找到该点评卡模板');
        // 并发冲突：打开编辑框时未提报，保存瞬间同事已提报生卡
        if (existTpl.everSubmitted) {
          if (b.wasLockedWhenOpened === false) {
            return fail('该点评卡存在有效生卡订单或已制卡，核心信息已锁定不可编辑。');
          }
          existTpl.remark = cleanRemark;
          existTpl.updatedVersion = (Number(existTpl.updatedVersion) || 1) + 1;
          persistDB();
          appendOpLog('修改点评卡', existTpl.cardTemplateName, '修改已提报点评卡「' + existTpl.cardTemplateName + '」备注信息');
          return ok(existTpl);
        }
      }

      var medium = String(b.cardMedium || '').trim();
      if (medium !== 'RFID_QR' && medium !== 'PAPER_QR') return fail('请选择卡片类型');
      var pkgCfgSave = getEffectiveSchoolPackageConfig();
      var selPkg = pkgCfgSave.packages.find(function (pk) {
        return String(pk.packageId) === String(b.packageId) && pk.cardMedium === medium && pk.status === 'ENABLED';
      });
      if (!selPkg) return fail('请选择有效的套餐款式');

      var tplName = String(b.cardTemplateName || '').trim();
      if (tplName.length < 1 || tplName.length > 12) return fail('请输入 1～12 字的点评卡名称');
      var dupTpl = (DB.moralCardTemplates || []).find(function (t) {
        return String(t.id) !== tplId && String(t.cardTemplateName).trim() === tplName && String(t.cardMedium) === medium;
      });
      if (dupTpl) return fail('同类点评卡名称已存在');

      if (!b.firstDimensionId || !b.secondDimensionId) return fail('请选择一级维度与二级维度');
      var dimNodes = findDimensionNodes(b.firstDimensionId, b.secondDimensionId);
      if (!dimNodes.d1 || !dimNodes.d2) return fail('所选评价维度不存在或已删除，请重新选择');

      var rawItemId = String(b.itemId || '').trim();
      var isGenCard = !rawItemId;
      var finalItemName = '通用';
      if (!isGenCard) {
        var hitIt = (DB.moralItems || []).find(function (it) { return String(it.id) === rawItemId; });
        if (!hitIt) return fail('该点评项已删除，请重新选择');
        if (hitIt.commentType !== 'PRAISE') return fail('仅表扬类评价项可关联德育点评卡');
        if (String(hitIt.dimensionId) !== String(dimNodes.d2.id)) return fail('所选点评项不属于当前二级维度，请重新选择');
        finalItemName = hitIt.itemName;
      } else {
        var genIt = findGeneralPraiseItemForSecondDim(dimNodes.d2.id);
        if (!genIt) return fail('当前维度未配置通用表扬项');
      }

      var scoreRes = validateRawPositiveIntStrict(b.scoreValue, 1, 100, '面值');
      if (!scoreRes.valid) return fail('面值须为 1～100 的整数');
      var rawScore = scoreRes.value;

      var mediumLabel = medium === 'RFID_QR' ? 'RFID点评卡' : '二维码点评卡';
      var dimText = dimNodes.d1.dimensionName + '-' + dimNodes.d2.dimensionName;

      if (tplId) {
        var updTpl = (DB.moralCardTemplates || []).find(function (t) { return String(t.id) === tplId; });
        Object.assign(updTpl, {
          cardTemplateName: tplName,
          cardMedium: medium,
          cardMediumName: mediumLabel,
          packageId: selPkg.packageId,
          packageName: selPkg.packageName,
          styleName: selPkg.styleName,
          stylePreviewUrl: selPkg.previewUrl,
          stylePdfName: selPkg.pdfName,
          firstDimensionId: String(dimNodes.d1.id),
          firstDimensionName: dimNodes.d1.dimensionName,
          secondDimensionId: String(dimNodes.d2.id),
          secondDimensionName: dimNodes.d2.dimensionName,
          dimensionId: String(dimNodes.d2.id),
          dimensionText: dimText,
          isGeneralCard: isGenCard,
          itemId: isGenCard ? '' : rawItemId,
          itemName: finalItemName,
          scoreValue: rawScore,
          remark: cleanRemark,
          updatedVersion: (Number(updTpl.updatedVersion) || 1) + 1
        });
        recalcMoralCardStats();
        persistDB();
        appendOpLog('修改点评卡', updTpl.cardTemplateName, '修改点评卡模板「' + updTpl.cardTemplateName + '」（' + mediumLabel + ' · ' + selPkg.styleName + ' · ' + dimText + ' / ' + finalItemName + ' +' + rawScore + '）');
        return ok(updTpl);
      }

      var newTpl = {
        id: 'TPL-' + nextId().slice(-8),
        cardTemplateName: tplName,
        cardMedium: medium,
        cardMediumName: mediumLabel,
        packageId: selPkg.packageId,
        packageName: selPkg.packageName,
        styleName: selPkg.styleName,
        stylePreviewUrl: selPkg.previewUrl,
        stylePdfName: selPkg.pdfName,
        firstDimensionId: String(dimNodes.d1.id),
        firstDimensionName: dimNodes.d1.dimensionName,
        secondDimensionId: String(dimNodes.d2.id),
        secondDimensionName: dimNodes.d2.dimensionName,
        dimensionId: String(dimNodes.d2.id),
        dimensionText: dimText,
        isGeneralCard: isGenCard,
        itemId: isGenCard ? '' : rawItemId,
        itemName: finalItemName,
        scoreValue: rawScore,
        remark: cleanRemark,
        everSubmitted: false,
        updatedVersion: 1,
        madeCount: 0,
        pendingMakeCount: 0,
        unusedCount: 0,
        usedCount: 0,
        voidCount: 0,
        createdTime: nowStr(),
        creatorName: ((DB.userInfo && DB.userInfo.realName) || '刘婧').replace(/老师$/, '')
      };
      DB.moralCardTemplates.unshift(newTpl);
      recalcMoralCardStats();
      persistDB();
      appendOpLog('新建点评卡', newTpl.cardTemplateName, '新建点评卡模板「' + newTpl.cardTemplateName + '」（' + mediumLabel + ' · ' + selPkg.styleName + ' · ' + dimText + ' / ' + finalItemName + ' +' + rawScore + '）');
      return ok(newTpl);
    }

    if (p.indexOf('/api/scMoralCard/template/delete/') === 0) {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      recalcMoralCardStats();
      var delTid = String(tailId || b.id || '');
      var delTarget = (DB.moralCardTemplates || []).find(function (t) { return String(t.id) === delTid; });
      if (!delTarget) return fail('未找到该点评卡');
      if (delTarget.everSubmitted) return fail('该点评卡存在有效生卡订单或已制卡，核心信息已锁定不可删除。');
      DB.moralCardTemplates = DB.moralCardTemplates.filter(function (t) { return String(t.id) !== delTid; });
      persistDB();
      appendOpLog('删除点评卡', delTarget.cardTemplateName, '删除未提报的点评卡模板「' + delTarget.cardTemplateName + '」');
      return ok(true);
    }

    if (p === '/api/scMoralCard/mp/submit') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      recalcMoralCardStats();
      var pkgCfgSub = getEffectiveSchoolPackageConfig();
      if (!pkgCfgSub.enabled) return fail('本校德育点评卡办理开关已关闭，暂不可提报生卡');

      var simFlags = DB._moralSimFlags || {};
      var curDay = simFlags.outOfWindow ? 30 : new Date().getDate();
      if (curDay < pkgCfgSub.startDay || curDay > pkgCfgSub.endDay) {
        return fail('当前不在办理时间内（本月可办理日：每月 ' + pkgCfgSub.startDay + ' 日～' + pkgCfgSub.endDay + ' 日）');
      }

      var subItems = Array.isArray(b.items) ? b.items : [];
      if (!subItems.length) return fail('请至少选择 1 种有效点评卡进行生卡');
      var seenTplIds = {};
      var validatedRows = [];

      for (var si = 0; si < subItems.length; si++) {
        var rowReq = subItems[si] || {};
        var tid = String(rowReq.templateId || '');
        if (!tid || seenTplIds[tid]) return fail('同一张提报单内不可重复选入同一种点评卡');
        seenTplIds[tid] = true;

        var tpl = (DB.moralCardTemplates || []).find(function (t) { return String(t.id) === tid; });
        if (!tpl) return fail('点评卡已删除或变更，请刷新后重试');
        if (rowReq.expectedVersion !== undefined && Number(rowReq.expectedVersion) !== Number(tpl.updatedVersion || 1)) {
          return fail('提报期间同事已修改该点评卡「' + tpl.cardTemplateName + '」，请刷新核对后重新提报');
        }
        var pkgHit = pkgCfgSub.packages.find(function (pk) {
          return (String(pk.packageId) === String(tpl.packageId) || pk.styleName === tpl.styleName) && pk.cardMedium === tpl.cardMedium && pk.status === 'ENABLED';
        });
        if (!pkgHit) return fail('点评卡「' + tpl.cardTemplateName + '」关联款式「' + (tpl.styleName || '--') + '」已停用或未授权，无法提报');

        var evCheck = inspectCardOrTemplateEvalValidity(tpl);
        if (!evCheck.valid) {
          return fail('点评卡「' + tpl.cardTemplateName + '」' + (evCheck.generalMissing ? '当前维度未配置通用表扬项' : '关联评价维度或表扬项已删除') + '，无法提报');
        }

        var rawCntInput = rowReq.rawCount !== undefined ? rowReq.rawCount : rowReq.count;
        var cntCheck = validateRawPositiveIntStrict(rawCntInput, pkgCfgSub.paidMin, pkgCfgSub.paidMax, '张数');
        if (!cntCheck.valid) {
          return fail('点评卡「' + tpl.cardTemplateName + '」张数须为 ' + pkgCfgSub.paidMin + '～' + pkgCfgSub.paidMax + ' 的正整数');
        }
        var cntVal = cntCheck.value;
        validatedRows.push({ tpl: tpl, pkg: pkgHit, count: cntVal });
      }

      var tsNow = nowStr();
      var dateCompact = tsNow.slice(0, 10).replace(/-/g, '');
      var mpSeq = String((DB.moralCardMpBatches || []).length + 1).padStart(4, '0');
      var mpNo = 'MP' + dateCompact + mpSeq;
      var actorName = ((DB.userInfo && DB.userInfo.realName) || '刘婧').replace(/老师$/, '');
      var quota = calcRemainingFreeQuota();
      var rfidLeft = quota.rfidRemaining;
      var qrLeft = quota.qrRemaining;
      var dkBaseSeq = (DB.moralCardMpBatches || []).reduce(function (s, m) { return s + ((m.dkList || []).length); }, 0);

      var dkList = validatedRows.map(function (vr, idx) {
        var isRf = vr.tpl.cardMedium === 'RFID_QR';
        var freeAlloc = 0;
        if (isRf) {
          freeAlloc = Math.min(rfidLeft, vr.count);
          rfidLeft -= freeAlloc;
        } else {
          freeAlloc = Math.min(qrLeft, vr.count);
          qrLeft -= freeAlloc;
        }
        var paidAlloc = vr.count - freeAlloc;
        var dkNo = 'DK' + dateCompact + String(dkBaseSeq + idx + 1).padStart(4, '0');
        vr.tpl.everSubmitted = true;
        vr.tpl.updatedVersion = (Number(vr.tpl.updatedVersion) || 1) + 1;
        return {
          dkNo: dkNo,
          templateId: vr.tpl.id,
          cardTemplateName: vr.tpl.cardTemplateName,
          cardMedium: vr.tpl.cardMedium,
          cardMediumName: vr.tpl.cardMediumName,
          packageId: vr.pkg.packageId,
          packageName: vr.pkg.packageName,
          styleName: vr.pkg.styleName,
          stylePreviewUrl: vr.pkg.previewUrl,
          stylePdfName: vr.pkg.pdfName,
          firstDimensionId: vr.tpl.firstDimensionId,
          firstDimensionName: vr.tpl.firstDimensionName,
          secondDimensionId: vr.tpl.secondDimensionId,
          secondDimensionName: vr.tpl.secondDimensionName,
          dimensionText: vr.tpl.dimensionText,
          isGeneralCard: vr.tpl.isGeneralCard,
          itemId: vr.tpl.itemId,
          itemName: vr.tpl.isGeneralCard ? '通用' : vr.tpl.itemName,
          scoreValue: vr.tpl.scoreValue,
          count: vr.count,
          freeQty: freeAlloc,
          paidQty: paidAlloc,
          paidSubmitted: false,
          hasPendingMca: false,
          dkStatus: 'WAIT_ORDER',
          dkStatusName: '待下单',
          cancelReason: '',
          cancelTime: '',
          cancelOperator: ''
        };
      });

      var defAddr = (DB.addresses && DB.addresses[0]) || null;
      var newMp = {
        id: 'MP-' + nextId(),
        mpNo: mpNo,
        mcNo: '',
        mpStatus: 'WAIT_ORDER',
        mpStatusName: '待下单',
        submitOperator: actorName,
        submitTime: tsNow,
        shipTargetType: 'SCHOOL',
        receiverName: defAddr ? defAddr.receiverName : '',
        receiverPhone: defAddr ? defAddr.receiverPhone : '',
        receiverAddr: defAddr ? defAddr.receiverDetailAddr : '',
        carrier: '',
        trackingNo: '',
        shipTime: '',
        signedTime: '',
        receiveTime: '',
        timeline: [
          { time: tsNow, title: '学校提报生卡批次（' + mpNo + '，共 ' + dkList.length + ' 条办理记录），等待上级确认下单' }
        ],
        dkList: dkList
      };
      recalcMpBatchAggregates(newMp);
      DB.moralCardMpBatches.unshift(newMp);
      recalcMoralCardStats();
      persistDB();
      mirrorMpBatchesToCrossEnd({ type: 'SUBMIT_MP', mpNo: mpNo, operator: actorName });
      appendOpLog('提报生卡', mpNo, '提报生卡批次 ' + mpNo + '（含 ' + dkList.map(function (d) { return d.dkNo + ':' + d.cardTemplateName + d.count + '张'; }).join('、') + '，状态：待下单）');
      return ok(newMp);
    }

    // ② 生卡记录：外层 MP 批次列表、批次详情（代理商地址隐私脱敏）、单条 DK 取消办理、学校确认收货
    function sanitizeMpForSchoolView(mp) {
      recalcMpBatchAggregates(mp);
      var copy = deepClone(mp);
      if (copy.shipTargetType === 'AGENT') {
        var signed = Boolean(copy.agentProxySigned || copy.signedTime || copy.mpStatus === 'RECEIVED');
        copy.shippingDisplayMode = 'AGENT_PROXY';
        copy.shippingDisplayText = signed ? '代理商已代收' : '代理商代收';
        // 严禁向学校暴露代理商私人收货手机号与详细收货地址
        copy.receiverName = copy.shippingDisplayText;
        copy.receiverPhone = '';
        copy.receiverAddr = '';
      } else {
        copy.shippingDisplayMode = 'SCHOOL_DIRECT';
        copy.shippingDisplayText = copy.receiverName ? (copy.receiverName + '　' + copy.receiverPhone + '　' + copy.receiverAddr) : '待上级下单确认学校默认收货地址';
      }
      copy.hasMadeCards = (DB.moralCardInstances || []).some(function (c) { return String(c.mpNo) === String(copy.mpNo); });
      copy.canSchoolConfirmReceive = (copy.mpStatus === 'SHIPPED' && copy.shipTargetType === 'SCHOOL');
      if (copy.signedTime) {
        var sMs = Date.parse(String(copy.signedTime).replace(' ', 'T'));
        if (!isNaN(sMs)) {
          var aDt = new Date(sMs + 7 * 86400000);
          var p2 = function (n) { return String(n).padStart(2, '0'); };
          copy.expectedAutoReceiveTime = aDt.getFullYear() + '-' + p2(aDt.getMonth() + 1) + '-' + p2(aDt.getDate()) + ' ' + p2(aDt.getHours()) + ':' + p2(aDt.getMinutes()) + ':' + p2(aDt.getSeconds());
        }
      }
      (copy.dkList || []).forEach(function (dk) {
        dk.hasPendingMcaLive = hasPendingMcaForDk(dk);
      });
      return copy;
    }

    if (p === '/api/scMoralCard/mp/page') {
      if (params.startDate && params.endDate && String(params.startDate).slice(0, 10) > String(params.endDate).slice(0, 10)) {
        return fail('开始日期不能晚于结束日期');
      }
      recalcMoralCardStats();
      var flatDks = [];
      (DB.moralCardMpBatches || []).forEach(function (rawMp) {
        var mp = sanitizeMpForSchoolView(rawMp);
        (mp.dkList || []).forEach(function (dk) {
          if (dk.deletedBySchool) return;
          var canceledCnt = Number(dk.refundQty || dk.canceledCount || 0);
          var hasAudit = Boolean(dk.hasPendingMcaLive);
          if (params.mpStatus) {
            if (params.mpStatus === 'CANCEL_AUDITING') {
              if (!hasAudit) return;
            } else if (params.mpStatus === 'PARTIAL_CANCELED') {
              if (hasAudit || !(canceledCnt > 0 && dk.dkStatus !== 'CANCELED')) return;
            } else if (String(dk.dkStatus) !== String(params.mpStatus)) {
              return;
            }
          }
          if (params.cardTemplateName && String(dk.cardTemplateName || '').toLowerCase().indexOf(String(params.cardTemplateName).trim().toLowerCase()) < 0) return;
          if (params.dkNo && String(dk.dkNo || '').toLowerCase().indexOf(String(params.dkNo).trim().toLowerCase()) < 0) return;
          var dimTxtFilter = dk.dimensionText || ((dk.firstDimensionName || '') + '-' + (dk.secondDimensionName || ''));
          if (params.dimensionId) {
            var wantDim = String(params.dimensionId);
            if (String(dk.firstDimensionId || '') !== wantDim && String(dk.secondDimensionId || '') !== wantDim && String(dk.dimensionId || '') !== wantDim) return;
          }
          if (params.dimensionText && dimTxtFilter.toLowerCase().indexOf(String(params.dimensionText).trim().toLowerCase()) < 0) return;
          if (params.cardMedium && String(dk.cardMedium) !== String(params.cardMedium)) return;
          if (params.startDate && String(mp.submitTime || '').slice(0, 10) < String(params.startDate).slice(0, 10)) return;
          if (params.endDate && String(mp.submitTime || '').slice(0, 10) > String(params.endDate).slice(0, 10)) return;
          flatDks.push({
            id: dk.dkNo,
            dkNo: dk.dkNo,
            mpNo: mp.mpNo,
            cardTemplateName: dk.cardTemplateName || '--',
            cardMedium: dk.cardMedium,
            cardMediumName: dk.cardMediumName,
            dimensionText: dk.dimensionText || ((dk.firstDimensionName || '') + '-' + (dk.secondDimensionName || '')),
            itemName: dk.isGeneralCard ? '-' : (dk.itemName || '-'),
            scoreValue: dk.scoreValue,
            count: dk.count,
            canceledCount: canceledCnt,
            dkStatus: dk.dkStatus,
            dkStatusName: dk.dkStatus === 'WAIT_ORDER' ? '待确认' : (dk.dkStatusName || dk.dkStatus),
            submitTime: mp.submitTime,
            hasMadeCards: mp.hasMadeCards,
            shipTargetType: mp.shipTargetType,
            paidSubmitted: dk.paidSubmitted,
            hasPendingMcaLive: hasAudit,
            cancelReason: dk.cancelReason || ''
          });
        });
      });
      return ok(paginate(flatDks, params));
    }

    if (p === '/api/scMoralCard/mp/deleteDk') {
      var delDkNo = String(b.dkNo || '');
      var hitDeleted = false;
      (DB.moralCardMpBatches || []).forEach(function (mp) {
        (mp.dkList || []).forEach(function (dk) {
          if (String(dk.dkNo) === delDkNo && dk.dkStatus === 'CANCELED') {
            dk.deletedBySchool = true;
            hitDeleted = true;
          }
        });
      });
      if (!hitDeleted) return fail('仅已取消的订单支持删除');
      saveDB();
      return ok(true);
    }

    if (p.indexOf('/api/scMoralCard/mp/detail/') === 0) {
      var targetMpKey = decodeURIComponent(p.replace('/api/scMoralCard/mp/detail/', '').split('?')[0]);
      var mpHit = (DB.moralCardMpBatches || []).find(function (m) { return String(m.mpNo) === targetMpKey || String(m.id) === targetMpKey; });
      if (!mpHit) return fail('未找到该生卡提报批次');
      return ok(sanitizeMpForSchoolView(mpHit));
    }

    if (p === '/api/scMoralCard/mp/cancelDk') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      var wantMpNo = String(b.mpNo || '');
      var wantDkNo = String(b.dkNo || '');
      var cancelReason = String(b.cancelReason || '').trim();
      if (cancelReason.length < 1 || cancelReason.length > 200) return fail('请填写取消说明（限 1～200 字）');

      var mpObj = (DB.moralCardMpBatches || []).find(function (m) { return String(m.mpNo) === wantMpNo || (m.dkList || []).some(function (d) { return String(d.dkNo) === wantDkNo; }); });
      if (!mpObj) return fail('未找到对应生卡批次');
      var dkObj = (mpObj.dkList || []).find(function (d) { return String(d.dkNo) === wantDkNo; });
      if (!dkObj) return fail('未找到该条办理记录');

      if (dkObj.dkStatus === 'CANCELED') return fail('该办理记录已取消，请勿重复操作');
      if (dkObj.dkStatus === 'PRODUCING' || dkObj.dkStatus === 'SHIPPED' || dkObj.dkStatus === 'RECEIVED') {
        return { status: 200, body: JSON.stringify({ code: 'ALREADY_PRODUCING', message: '已进入生产，无法取消', data: sanitizeMpForSchoolView(mpObj) }) };
      }
      if (hasPendingMcaForDk(dkObj)) {
        return fail('该记录存在待审核售后申请，暂无法取消，请联系代理商或运营处理');
      }
      if (b.expectedDkStatus && String(b.expectedDkStatus) !== String(dkObj.dkStatus)) {
        if (b.expectedDkStatus === 'WAIT_ORDER' && dkObj.dkStatus === 'WAIT_PRODUCE') {
          return {
            status: 200,
            body: JSON.stringify({
              code: 'DK_STATUS_SHIFTED_TO_PAID',
              message: '该记录已下单，请重新确认取消',
              data: sanitizeMpForSchoolView(mpObj)
            })
          };
        }
      }

      var wasPaidWaitProduce = (dkObj.dkStatus === 'WAIT_PRODUCE' && dkObj.paidSubmitted);
      var cTime = nowStr();
      var cActor = ((DB.userInfo && DB.userInfo.realName) || '刘婧').replace(/老师$/, '');
      dkObj.dkStatus = 'CANCELED';
      dkObj.dkStatusName = '已取消';
      dkObj.freeQty = 0;
      dkObj.cancelReason = cancelReason;
      dkObj.cancelTime = cTime;
      dkObj.cancelOperator = cActor;

      recalcMpBatchAggregates(mpObj);
      if (!Array.isArray(mpObj.timeline)) mpObj.timeline = [];
      if (mpObj.mpStatus === 'CANCELED') {
        mpObj.timeline.unshift({ time: cTime, title: '学校取消最后一条有效办理记录 ' + dkObj.dkNo + '（说明：' + cancelReason + '），整批状态自动变更为「已取消」' });
      } else {
        mpObj.timeline.unshift({ time: cTime, title: '学校部分取消办理记录 ' + dkObj.dkNo + '（' + dkObj.cardTemplateName + ' ' + dkObj.count + ' 张；说明：' + cancelReason + '）' + (wasPaidWaitProduce ? '，已付款项原路退回付款钱包' : '') });
      }

      recalcMoralCardStats();
      persistDB();
      mirrorMpBatchesToCrossEnd({ type: 'CANCEL_DK', mpNo: mpObj.mpNo, dkNo: dkObj.dkNo, reason: cancelReason, operator: cActor, time: cTime });
      appendOpLog('取消办理记录', dkObj.dkNo, '在批次 ' + mpObj.mpNo + ' 中取消单条办理记录 ' + dkObj.dkNo + '（' + dkObj.cardTemplateName + '，' + dkObj.count + ' 张；取消说明：' + cancelReason + '）' + (mpObj.mpStatus === 'CANCELED' ? '【本批全部办理记录已取消】' : '【批次其余记录继续流转】'));
      return ok(sanitizeMpForSchoolView(mpObj));
    }

    if (p === '/api/scMoralCard/mp/confirmReceive') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      var rcvMpNo = String(b.mpNo || b.id || '');
      var rcvMp = (DB.moralCardMpBatches || []).find(function (m) { return String(m.mpNo) === rcvMpNo || String(m.id) === rcvMpNo; });
      if (!rcvMp) return fail('未找到该生卡批次');
      if (rcvMp.shipTargetType === 'AGENT') return fail('该批次为代理商代收，不支持由学校端点击确认收货');
      if (rcvMp.mpStatus === 'RECEIVED') return ok(sanitizeMpForSchoolView(rcvMp));
      if (rcvMp.mpStatus !== 'SHIPPED') return fail('仅「已发货」状态的学校直收批次可确认收货');

      var rTimeNow = nowStr();
      var rActor = ((DB.userInfo && DB.userInfo.realName) || '刘婧').replace(/老师$/, '');
      rcvMp.mpStatus = 'RECEIVED';
      rcvMp.mpStatusName = '已收货';
      rcvMp.receiveTime = rTimeNow;
      rcvMp.receiveMode = 'SCHOOL_MANUAL';
      (rcvMp.dkList || []).forEach(function (d) {
        if (d.dkStatus === 'SHIPPED') {
          d.dkStatus = 'RECEIVED';
          d.dkStatusName = '已收货';
        }
      });
      if (!Array.isArray(rcvMp.timeline)) rcvMp.timeline = [];
      rcvMp.timeline.unshift({ time: rTimeNow, title: '学校管理员（' + rActor + '）已确认收货，订单履约完结' });
      persistDB();
      mirrorMpBatchesToCrossEnd({ type: 'CONFIRM_RECEIVE', mpNo: rcvMp.mpNo, mcNo: rcvMp.mcNo, operator: rActor, time: rTimeNow });
      appendOpLog('确认收货', rcvMp.mpNo, '确认签收生卡批次 ' + rcvMp.mpNo + '（生产批次：' + (rcvMp.mcNo || '--') + '）');
      return ok(sanitizeMpForSchoolView(rcvMp));
    }

    // ③ 卡号明细：台账分页查询、二维码预览、单张/批量回收（整批原子状态一致性校验）
    function enrichCardForView(c) {
      var ev = inspectCardOrTemplateEvalValidity(c);
      var availScore = (c.status === 'UNUSED' && ev.valid) ? Number(c.scoreValue || 0) : 0;
      return Object.assign({}, c, {
        cardMediumName: c.cardMedium === 'RFID_QR' ? 'RFID点评卡' : '二维码点评卡',
        statusName: cardStatusLabel(c.status),
        availableScore: availScore,
        evalContentValid: ev.valid,
        evalInvalidReason: ev.reason || '',
        firstDimensionName: ev.latestFirstDimName || c.firstDimensionName,
        secondDimensionName: ev.latestSecondDimName || c.secondDimensionName,
        dimensionText: (ev.latestFirstDimName || c.firstDimensionName) + '-' + (ev.latestSecondDimName || c.secondDimensionName),
        displayItemName: c.isGeneralCard ? ('通用（' + ev.latestItemName + '）') : (ev.latestItemName || c.itemName)
      });
    }

    function verifyBatchAtomicSnapshots(cardNos, clientSnapshots, extraChecker) {
      syncCrossEndMoralCardState();
      var simDiff = DB._moralSimFlags && DB._moralSimFlags.forceNextBatchDiff;
      if (simDiff && cardNos.length > 0) {
        DB._moralSimFlags.forceNextBatchDiff = false;
        var simCard = (DB.moralCardInstances || []).find(function (c) { return String(c.cardNo) === String(cardNos[0]); });
        if (simCard && simCard.status === 'UNUSED') {
          simCard.status = 'USED';
          simCard.statusName = '已使用';
          simCard.lastStudentName = '林晓乐';
          simCard.lastGradeName = '三年级';
          simCard.lastClassName = '2班';
          simCard.lastUsedTime = nowStr();
          persistDB({ skipOrgPush: true, skipStuEvent: true });
        }
      }
      if (!Array.isArray(clientSnapshots) || !clientSnapshots.length) return { ok: true, diffs: [] };
      var snapByNo = {};
      clientSnapshots.forEach(function (s) { if (s && s.cardNo) snapByNo[String(s.cardNo)] = s; });
      var diffs = [];
      cardNos.forEach(function (no) {
        var card = (DB.moralCardInstances || []).find(function (c) { return String(c.cardNo) === String(no); });
        var snap = snapByNo[String(no)];
        if (!card) {
          diffs.push({ cardNo: no, cardTemplateName: '--', beforeText: snap ? cardStatusLabel(snap.status) : '--', afterText: '卡片不存在' });
          return;
        }
        if (!snap) return;
        var statusDiff = snap.status && String(snap.status) !== String(card.status);
        var cycleDiff = snap.cycleCount !== undefined && Number(snap.cycleCount) !== Number(card.cycleCount || 1);
        var pendingDiff = snap.recycledPendingReset !== undefined && Boolean(snap.recycledPendingReset) !== Boolean(card.recycledPendingReset);
        var customDiff = extraChecker ? extraChecker(card, snap) : '';
        if (statusDiff || cycleDiff || pendingDiff || customDiff) {
          var beforeDesc = cardStatusLabel(snap.status) + '（第' + (snap.cycleCount || 1) + '轮' + (snap.recycledPendingReset ? '·待清点' : '') + '）';
          var afterDesc = customDiff || (cardStatusLabel(card.status) + '（第' + (card.cycleCount || 1) + '轮' + (card.recycledPendingReset ? '·待清点' : '') + '）');
          diffs.push({
            cardNo: card.cardNo,
            cardTemplateName: card.cardTemplateName,
            beforeStatus: snap.status,
            afterStatus: card.status,
            beforeText: beforeDesc,
            afterText: afterDesc
          });
        }
      });
      return { ok: diffs.length === 0, diffs: diffs };
    }

    if (p === '/api/scMoralCard/instance/page') {
      if (params.startDate && params.endDate && String(params.startDate).slice(0, 10) > String(params.endDate).slice(0, 10)) {
        return fail('开始日期不能晚于结束日期');
      }
      recalcMoralCardStats();
      var baseCards = (DB.moralCardInstances || []).filter(function (c) {
        if (params.templateId && String(c.templateId) !== String(params.templateId)) return false;
        if (params.mpNo && String(c.mpNo || '').toLowerCase().indexOf(String(params.mpNo).trim().toLowerCase()) < 0) return false;
        if (params.mcNo && String(c.mcNo || '').toLowerCase().indexOf(String(params.mcNo).trim().toLowerCase()) < 0) return false;
        return true;
      });
      var summary = {
        madeTotal: baseCards.length,
        unusedTotal: baseCards.filter(function (c) { return c.status === 'UNUSED'; }).length,
        usedTotal: baseCards.filter(function (c) { return c.status === 'USED'; }).length,
        voidTotal: baseCards.filter(function (c) { return c.status === 'VOID'; }).length,
        pendingRecycleTotal: baseCards.filter(function (c) { return Boolean(c.recycledPendingReset); }).length
      };
      var filteredCards = baseCards.filter(function (c) {
        if (params.cardNo && String(c.cardNo || '').toLowerCase().indexOf(String(params.cardNo).trim().toLowerCase()) < 0) return false;
        if (params.cardTemplateName && String(c.cardTemplateName || '').toLowerCase().indexOf(String(params.cardTemplateName).trim().toLowerCase()) < 0) return false;
        if (params.cardMedium && String(c.cardMedium) !== String(params.cardMedium)) return false;
        if (params.status && String(c.status) !== String(params.status)) return false;
        if (params.recycleFilter === 'PENDING' && !c.recycledPendingReset) return false;
        if (params.recycleFilter === 'NONE' && c.recycledPendingReset) return false;
        if (params.startDate && String(c.madeTime || c.createdTime || '').slice(0, 10) < String(params.startDate).slice(0, 10)) return false;
        if (params.endDate && String(c.madeTime || c.createdTime || '').slice(0, 10) > String(params.endDate).slice(0, 10)) return false;
        return true;
      }).map(enrichCardForView);
      var pg = paginate(filteredCards, params);
      pg.summary = summary;
      return ok(pg);
    }

    if (p.indexOf('/api/scMoralCard/instance/qrcode/') === 0) {
      var qKey = decodeURIComponent(p.replace('/api/scMoralCard/instance/qrcode/', '').split('?')[0]);
      var cardInst = (DB.moralCardInstances || []).find(function (c) {
        return String(c.id) === qKey || String(c.cardNo) === qKey || String(c.cardUid) === qKey;
      });
      if (!cardInst) return fail('未找到该点评卡号');
      var enriched = enrichCardForView(cardInst);
      var payloadObj = buildMoralCardQrPayload(cardInst);
      var payloadJson = JSON.stringify(payloadObj);
      var svgDataUrl = (window.__ZXHQrCode && window.__ZXHQrCode.toSvgDataUrl)
        ? window.__ZXHQrCode.toSvgDataUrl(payloadJson, 3)
        : PLACEHOLDER;
      appendOpLog('查看二维码', cardInst.cardNo, '查看点评卡「' + cardInst.cardNo + '（' + cardInst.cardTemplateName + '）」防伪二维码');
      return ok({
        card: enriched,
        qrPayload: payloadObj,
        qrPayloadPretty: JSON.stringify(payloadObj, null, 2),
        qrPayloadRaw: payloadJson,
        qrSvgDataUrl: svgDataUrl
      });
    }

    if (p === '/api/scMoralCard/instance/recycle') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      var rcyNos = Array.isArray(b.cardNos) ? b.cardNos.map(String) : [];
      if (!rcyNos.length) return fail('请先选择需要回收的点评卡');
      if (rcyNos.length > 500) return fail('单次批量操作最多支持 500 张点评卡');
      var atomicRcy = verifyBatchAtomicSnapshots(rcyNos, b.snapshots);
      if (!atomicRcy.ok) {
        return {
          status: 200,
          body: JSON.stringify({
            code: 'BATCH_STATE_CHANGED',
            message: '有 ' + atomicRcy.diffs.length + ' 张卡状态已变化，本次未处理',
            data: { diffs: atomicRcy.diffs }
          })
        };
      }
      var rcyCards = [];
      for (var ri = 0; ri < rcyNos.length; ri++) {
        var rcHit = (DB.moralCardInstances || []).find(function (c) { return String(c.cardNo) === rcyNos[ri]; });
        if (!rcHit) return fail('未找到卡号 ' + rcyNos[ri]);
        if (rcHit.recycledPendingReset) {
          return fail('卡号 ' + rcHit.cardNo + ' 已在回收清点列表中，请勿重复回收');
        }
        rcyCards.push(rcHit);
      }
      var rcyTime = nowStr();
      var rcyActor = ((DB.userInfo && DB.userInfo.realName) || '刘婧').replace(/老师$/, '');
      if (!Array.isArray(DB.moralCardRecyclePending)) DB.moralCardRecyclePending = [];
      rcyCards.forEach(function (c) {
        // 回收转入待清点池，不改当前卡状态！
        c.recycledPendingReset = true;
        c.lastRecycleTime = rcyTime;
        c.lastRecycleOperator = rcyActor;
        c.recycleSnapshotStatus = c.status;
        DB.moralCardRecyclePending.unshift({
          id: 'RCY-' + nextId() + Math.floor(Math.random() * 90 + 10),
          cardNo: c.cardNo,
          templateId: c.templateId,
          cardTemplateName: c.cardTemplateName,
          cardMedium: c.cardMedium,
          cardMediumName: c.cardMedium === 'RFID_QR' ? 'RFID点评卡' : '二维码点评卡',
          styleName: c.styleName,
          mpNo: c.mpNo,
          scoreValue: c.scoreValue,
          recycleSnapshotStatus: c.status,
          recycleSnapshotStatusName: cardStatusLabel(c.status),
          recycleOperator: rcyActor,
          recycleSource: 'SCHOOL_WEB',
          recycleTime: rcyTime
        });
      });
      pushCardStateToMiniapp(rcyCards);
      persistDB();
      appendOpLog('回收点评卡', rcyCards.map(function (x) { return x.cardNo; }).slice(0, 3).join('、'), '实物回收 ' + rcyCards.length + ' 张点评卡转入「回收清点」待重置池（原卡状态保持不变）');
      return ok({ recycledCount: rcyCards.length });
    }

    // ④ 使用记录：只读扫码审计流水（含「点评已撤销」保留展示）与导出
    function filterUsageRecordsV05(prm) {
      var q = prm || {};
      if (q.startDate && q.endDate && String(q.startDate).slice(0, 10) > String(q.endDate).slice(0, 10)) {
        return { error: '开始日期不能晚于结束日期', list: [] };
      }
      var selG = q.gradeId ? findGrade(q.gradeId) : null;
      var selC = q.classId ? findClass(q.classId) : null;
      var list = (DB.moralCardUsageRecords || []).filter(function (u) {
        if (q.gradeId) {
          var gm = String(u.gradeId || '') === String(q.gradeId) || (selG && u.gradeName === selG.gradeName) || u.gradeName === q.gradeId;
          if (!gm) return false;
        }
        if (q.classId) {
          var cm = String(u.classId || '') === String(q.classId) || (selC && u.className === selC.className) || u.className === q.classId;
          if (!cm) return false;
        }
        if (q.studentName && String(u.studentName || '').toLowerCase().indexOf(String(q.studentName).trim().toLowerCase()) < 0) return false;
        if (q.cardNo && String(u.cardNo || '').toLowerCase().indexOf(String(q.cardNo).trim().toLowerCase()) < 0) return false;
        if (q.cardTemplateName && String(u.cardTemplateName || '').toLowerCase().indexOf(String(q.cardTemplateName).trim().toLowerCase()) < 0) return false;
        if (q.cardMedium && String(u.cardMedium) !== String(q.cardMedium)) return false;
        if (q.firstDimensionId) {
          var topD = (DB.moralDimensionTree || []).find(function (d1) { return String(d1.id) === String(q.firstDimensionId); });
          if (String(u.firstDimensionId || '') !== String(q.firstDimensionId) && (!topD || u.firstDimensionName !== topD.dimensionName)) return false;
        }
        if (q.secondDimensionId) {
          var subD = resolveMoralDimensionInfo(q.secondDimensionId);
          if (String(u.secondDimensionId || '') !== String(q.secondDimensionId) && (!subD.secondDimensionName || u.secondDimensionName !== subD.secondDimensionName)) return false;
        }
        if (q.dimensionId) {
          var udid = String(q.dimensionId);
          if (String(u.firstDimensionId) !== udid && String(u.secondDimensionId) !== udid) return false;
        }
        if (q.itemName && String(u.itemName || '').toLowerCase().indexOf(String(q.itemName).trim().toLowerCase()) < 0) return false;
        if (q.registrantRole && String(u.registrantRole || 'TEACHER') !== String(q.registrantRole)) return false;
        if (q.evalStatus && String(u.evalStatus || 'VALID') !== String(q.evalStatus)) return false;
        if (q.startDate && String(u.usedTime || '').slice(0, 10) < String(q.startDate).slice(0, 10)) return false;
        if (q.endDate && String(u.usedTime || '').slice(0, 10) > String(q.endDate).slice(0, 10)) return false;
        return true;
      }).map(function (u) {
        return Object.assign({}, u, {
          cardMediumName: u.cardMedium === 'RFID_QR' ? 'RFID点评卡' : '二维码点评卡',
          issuerTeacherName: u.issuerTeacherName || u.teacherName || '--',
          registrantName: u.registrantName || u.teacherName || '--',
          registrantRoleName: u.registrantRole === 'PARENT' ? '家长' : '教师',
          evalStatus: u.evalStatus === 'REVOKED' ? 'REVOKED' : 'VALID',
          evalStatusName: u.evalStatus === 'REVOKED' ? '点评已撤销' : '有效'
        });
      });
      list.sort(function (a, b) { return String(b.usedTime || '').localeCompare(String(a.usedTime || '')); });
      return { error: '', list: list };
    }

    if (p === '/api/scMoralCard/usage/page') {
      syncCrossEndMoralCardState();
      var uRes = filterUsageRecordsV05(params);
      if (uRes.error) return fail(uRes.error);
      return ok(paginate(uRes.list, params));
    }

    if (p === '/api/scMoralCard/usage/export') {
      syncCrossEndMoralCardState();
      var uExp = filterUsageRecordsV05(params);
      if (uExp.error) return fail(uExp.error);
      var escHtml = function (v) {
        return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      };
      var calcVisualUnits = function (txt) {
        var s = String(txt == null ? '' : txt);
        var w = 0;
        for (var i = 0; i < s.length; i++) w += (s.charCodeAt(i) > 255 ? 2 : 1);
        return w;
      };
      var headers = ['学生姓名', '年级', '班级', '点评卡名称', '卡片类型', '卡号', '一级维度', '二级维度', '点评项', '获得积分', '发卡老师', '登记人', '登记身份', '卡片轮次', '使用时间', '关联点评状态'];
      var rows = uExp.list.map(function (u) {
        return [
          u.studentName || '--',
          u.gradeName || '--',
          (u.className || '--') + (u.isGraceArchive ? '（补登归档）' : ''),
          u.cardTemplateName || '--',
          u.cardMediumName || '--',
          u.cardNo || '--',
          u.firstDimensionName || '--',
          u.secondDimensionName || '--',
          u.itemName || '--',
          '+' + (u.scoreValue || 0),
          u.issuerTeacherName || '--',
          u.registrantName || '--',
          u.registrantRoleName || '教师',
          '第' + (u.cycleNo || 1) + '轮',
          u.usedTime || '--',
          u.evalStatus === 'REVOKED' ? '点评已撤销' : '有效'
        ];
      });
      var colWidths = headers.map(function (hTitle, ci) {
        var maxUnits = calcVisualUnits(hTitle);
        rows.forEach(function (r) {
          var u = calcVisualUnits(r[ci]);
          if (u > maxUnits) maxUnits = u;
        });
        return Math.min(280, Math.max(76, Math.round((maxUnits + 4) * 8.2)));
      });
      var colgroupHtml = '<colgroup>' + colWidths.map(function (px) { return '<col width="' + px + '" style="width:' + px + 'px">'; }).join('') + '</colgroup>';
      var theadHtml = '<thead><tr style="height:32px">' + headers.map(function (hTitle) {
        return '<th style="background:#EFF5FF;color:#1F2937;font-weight:700;font-size:13px;border:1px solid #CBD5E1;text-align:center;vertical-align:middle;padding:6px 10px;white-space:nowrap">' + escHtml(hTitle) + '</th>';
      }).join('') + '</tr></thead>';
      var tbodyHtml = '<tbody>' + (rows.length ? rows.map(function (r, rIdx) {
        var bg = rIdx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
        return '<tr style="height:28px;background:' + bg + '">' + r.map(function (cell, ci) {
          var isTextFmt = (ci === 5 || ci === 14);
          var isScore = (ci === 9);
          var isRevoked = (ci === 15 && cell === '点评已撤销');
          var colorStyle = isScore ? 'color:#009848;font-weight:700;' : (isRevoked ? 'color:#D97706;font-weight:600;' : 'color:#334155;');
          var numFmt = isTextFmt ? "mso-number-format:'\\@';" : '';
          return '<td style="border:1px solid #E2E8F0;text-align:center;vertical-align:middle;padding:5px 10px;font-size:12.5px;white-space:nowrap;' + colorStyle + numFmt + '">' + escHtml(cell) + '</td>';
        }).join('') + '</tr>';
      }).join('') : '<tr><td colspan="' + headers.length + '" style="border:1px solid #E2E8F0;text-align:center;padding:18px;color:#94A3B8">暂无符合条件的使用记录</td></tr>') + '</tbody>';
      var xlsHtml = '\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>table{border-collapse:collapse;font-family:"Microsoft YaHei","PingFang SC",Arial,sans-serif;}</style></head><body><table>' + colgroupHtml + theadHtml + tbodyHtml + '</table></body></html>';
      appendOpLog('导出使用记录', '使用记录', '导出德育点评卡使用记录 Excel（共 ' + uExp.list.length + ' 条）');
      return { status: 200, body: '', blob: new Blob([xlsHtml], { type: 'application/vnd.ms-excel;charset=utf-8' }), contentType: 'application/vnd.ms-excel;charset=utf-8' };
    }

    // ⑤ 重置记录：双 Tab（回收清点 / 已重置）+ 整批原子暂停防错保护
    if (p === '/api/scMoralCard/reset/pendingPage') {
      syncCrossEndMoralCardState();
      if (params.startDate && params.endDate && String(params.startDate).slice(0, 10) > String(params.endDate).slice(0, 10)) {
        return fail('开始日期不能晚于结束日期');
      }
      var pendRows = (DB.moralCardRecyclePending || []).map(function (item) {
        var liveCard = (DB.moralCardInstances || []).find(function (c) { return String(c.cardNo) === String(item.cardNo); });
        var tpl = (DB.moralCardTemplates || []).find(function (t) {
          return (liveCard && String(t.id) === String(liveCard.cardTemplateId)) ||
            (item.cardTemplateName && t.cardTemplateName === item.cardTemplateName);
        });
        var curSt = liveCard ? liveCard.status : item.recycleSnapshotStatus;
        var dimTxt = item.dimensionText || (liveCard && liveCard.dimensionText) ||
          (tpl ? ((tpl.firstDimensionName || '') + (tpl.secondDimensionName ? ('-' + tpl.secondDimensionName) : '')) : '--');
        var itmName = item.itemName || (liveCard && liveCard.itemName) ||
          (tpl ? (tpl.isGeneralCard ? '通用表扬项' : (tpl.itemName || '--')) : '--');
        return Object.assign({}, item, {
          cardMediumName: item.cardMedium === 'RFID_QR' ? 'RFID点评卡' : '二维码点评卡',
          dimensionText: dimTxt || '--',
          itemName: itmName || '--',
          currentStatus: curSt,
          currentStatusName: cardStatusLabel(curSt),
          cycleCount: liveCard ? (liveCard.cycleCount || 1) : 1
        });
      }).filter(function (row) {
        if (params.recycleOperator && String(row.recycleOperator || '').toLowerCase().indexOf(String(params.recycleOperator).trim().toLowerCase()) < 0) return false;
        if (params.cardNo && String(row.cardNo || '').toLowerCase().indexOf(String(params.cardNo).trim().toLowerCase()) < 0) return false;
        if (params.cardTemplateName && String(row.cardTemplateName || '').toLowerCase().indexOf(String(params.cardTemplateName).trim().toLowerCase()) < 0) return false;
        if (params.cardMedium && String(row.cardMedium) !== String(params.cardMedium)) return false;
        if (params.mpNo && String(row.mpNo || '').toLowerCase().indexOf(String(params.mpNo).trim().toLowerCase()) < 0) return false;
        if (params.currentStatus && String(row.currentStatus) !== String(params.currentStatus)) return false;
        if (params.startDate && String(row.recycleTime || '').slice(0, 10) < String(params.startDate).slice(0, 10)) return false;
        if (params.endDate && String(row.recycleTime || '').slice(0, 10) > String(params.endDate).slice(0, 10)) return false;
        return true;
      });
      return ok(paginate(pendRows, params));
    }

    if (p === '/api/scMoralCard/reset/execute') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      var rstNos = Array.isArray(b.cardNos) ? b.cardNos.map(String) : [];
      if (!rstNos.length) return fail('请先勾选已回收清点需重置的点评卡');
      if (rstNos.length > 500) return fail('单次批量操作最多支持 500 张点评卡');

      var atomicRst = verifyBatchAtomicSnapshots(rstNos, b.snapshots, function (card) {
        if (!card.recycledPendingReset) return '已被其他管理员抢先完成清点重置';
        return '';
      });
      if (!atomicRst.ok) {
        var latestCards = rstNos.map(function (no) {
          var c = (DB.moralCardInstances || []).find(function (x) { return String(x.cardNo) === no; });
          return c && c.recycledPendingReset ? { cardNo: c.cardNo, status: c.status, cycleCount: c.cycleCount || 1, recycledPendingReset: true } : null;
        }).filter(Boolean);
        return {
          status: 200,
          body: JSON.stringify({
            code: 'BATCH_STATE_CHANGED',
            message: '部分记录已被其他管理员重置，请刷新后重试',
            data: {
              diffs: atomicRst.diffs,
              latestSnapshots: latestCards,
              unusedCount: latestCards.filter(function (x) { return x.status === 'UNUSED'; }).length,
              usedCount: latestCards.filter(function (x) { return x.status === 'USED'; }).length,
              voidCount: latestCards.filter(function (x) { return x.status === 'VOID'; }).length
            }
          })
        };
      }

      var targetPairs = [];
      for (var ti = 0; ti < rstNos.length; ti++) {
        var pRec = (DB.moralCardRecyclePending || []).find(function (pr) { return String(pr.cardNo) === rstNos[ti]; });
        var cInst = (DB.moralCardInstances || []).find(function (ci) { return String(ci.cardNo) === rstNos[ti]; });
        if (!pRec || !cInst || !cInst.recycledPendingReset) {
          return fail('卡号 ' + rstNos[ti] + ' 无待清点回收记录，不能直接重置');
        }
        targetPairs.push({ pend: pRec, card: cInst });
      }

      var resetTimeNow = nowStr();
      var resetActor = ((DB.userInfo && DB.userInfo.realName) || '刘婧').replace(/老师$/, '');
      var resetBatchNo = 'RS' + resetTimeNow.slice(0, 10).replace(/-/g, '') + String((DB.moralCardResetBatches || []).length + 1).padStart(3, '0');
      var batchDetailItems = [];
      var doneNoSet = {};

      targetPairs.forEach(function (pair) {
        var c = pair.card;
        var pr = pair.pend;
        var beforeStatus = c.status;
        var beforeStatusName = cardStatusLabel(beforeStatus);
        doneNoSet[String(c.cardNo)] = true;

        // 若原处于「已作废」，清点重置自动解除作废锁并在最新未恢复作废记录上写入恢复方式 = 清点重置
        if (beforeStatus === 'VOID') {
          var vRec = (DB.moralCardVoidRecords || []).find(function (vr) {
            return vr.lockStatus === 'LOCKED' && String(vr.cardNo) === String(c.cardNo);
          });
          if (vRec) {
            vRec.lockStatus = 'RESET_UNLOCKED';
            vRec.lockStatusName = '清点重置解锁';
            vRec.restoreWay = '清点重置';
            vRec.restoreOperator = resetActor;
            vRec.restoreTime = resetTimeNow;
          }
          c.prevStatusBeforeVoid = '';
          c.voidReason = '';
          c.activeVoidRecordId = '';
        }

        c.cycleCount = (Number(c.cycleCount) || 1) + 1;
        c.secToken = makeMoralSecToken(c.cardUid, c.cardNo, c.cycleCount);
        c.status = 'UNUSED';
        c.statusName = '待使用';
        c.recycledPendingReset = false;

        batchDetailItems.push({
          cardNo: c.cardNo,
          cardTemplateName: c.cardTemplateName,
          cardMedium: c.cardMedium,
          cardMediumName: c.cardMedium === 'RFID_QR' ? 'RFID点评卡' : '二维码点评卡',
          mpNo: c.mpNo,
          recycleTime: pr.recycleTime,
          recycleOperator: pr.recycleOperator,
          beforeStatus: beforeStatus,
          beforeStatusName: beforeStatusName,
          afterStatusName: '待使用',
          nextCycleNo: c.cycleCount,
          operatorName: resetActor,
          resetTime: resetTimeNow
        });
      });

      DB.moralCardRecyclePending = (DB.moralCardRecyclePending || []).filter(function (pr) {
        return !doneNoSet[String(pr.cardNo)];
      });
      if (!Array.isArray(DB.moralCardResetBatches)) DB.moralCardResetBatches = [];
      var newResetBatch = {
        id: 'RSTB-' + nextId(),
        resetBatchNo: resetBatchNo,
        resetTime: resetTimeNow,
        operatorName: resetActor,
        resetCount: batchDetailItems.length,
        items: batchDetailItems
      };
      DB.moralCardResetBatches.unshift(newResetBatch);

      var doneMiniLogIds = targetPairs.map(function (p) { return p.pend && p.pend.miniLogId; }).filter(Boolean);
      recalcMoralCardStats();
      pushCardStateToMiniapp(
        targetPairs.map(function (p) { return p.card; }),
        Object.keys(doneNoSet),
        { recycleIds: doneMiniLogIds, resetBatchNo: resetBatchNo, operator: resetActor, resetTime: resetTimeNow }
      );
      persistDB();
      appendOpLog('清点重置', resetBatchNo, '完成回收清点重置批次 ' + resetBatchNo + '：共重置 ' + batchDetailItems.length + ' 张点评卡（使用轮次+1并重新签发防伪签名，全部恢复为待使用）');
      return ok({ resetBatchNo: resetBatchNo, resetCount: batchDetailItems.length, batch: newResetBatch });
    }

    if (p === '/api/scMoralCard/reset/donePage') {
      if (params.startDate && params.endDate && String(params.startDate).slice(0, 10) > String(params.endDate).slice(0, 10)) {
        return fail('开始日期不能晚于结束日期');
      }
      var flatDone = [];
      (DB.moralCardResetBatches || []).forEach(function (rb) {
        (rb.items || []).forEach(function (it, idx) {
          var rTime = it.resetTime || rb.resetTime || '';
          var rOp = it.operatorName || rb.operatorName || '--';
          if (params.cardNo && String(it.cardNo || '').toLowerCase().indexOf(String(params.cardNo).trim().toLowerCase()) < 0) return;
          if (params.cardTemplateName && String(it.cardTemplateName || '').toLowerCase().indexOf(String(params.cardTemplateName).trim().toLowerCase()) < 0) return;
          if (params.startDate && String(rTime).slice(0, 10) < String(params.startDate).slice(0, 10)) return;
          if (params.endDate && String(rTime).slice(0, 10) > String(params.endDate).slice(0, 10)) return;
          flatDone.push({
            id: (rb.resetBatchNo || 'RS') + '_' + String(it.cardNo || idx) + '_' + idx,
            cardNo: it.cardNo,
            cardTemplateName: it.cardTemplateName || '--',
            resetTime: rTime,
            operatorName: rOp
          });
        });
      });
      return ok(paginate(flatDone, params));
    }

    // ⑥ 作废记录：临时执行冻结锁模型（保存作废前状态，重新启用严格还原作废前原状态，不加轮次、不删待清点记录）
    if (p === '/api/scMoralCard/void/page') {
      syncCrossEndMoralCardState();
      if (params.startDate && params.endDate && String(params.startDate).slice(0, 10) > String(params.endDate).slice(0, 10)) {
        return fail('开始日期不能晚于结束日期');
      }
      var vdRows = (DB.moralCardVoidRecords || []).map(function (vr) {
        var liveCard = (DB.moralCardInstances || []).find(function (c) { return String(c.cardNo) === String(vr.cardNo); });
        var curSt = liveCard ? liveCard.status : (vr.lockStatus === 'LOCKED' ? 'VOID' : vr.prevStatus);
        var canReenable = (vr.lockStatus === 'LOCKED' && curSt === 'VOID');
        return Object.assign({}, vr, {
          cardMediumName: vr.cardMedium === 'RFID_QR' ? 'RFID点评卡' : '二维码点评卡',
          currentCardStatus: curSt,
          currentCardStatusName: cardStatusLabel(curSt),
          canReenable: canReenable
        });
      }).filter(function (row) {
        if (params.cardNo && String(row.cardNo || '').toLowerCase().indexOf(String(params.cardNo).trim().toLowerCase()) < 0) return false;
        if (params.cardTemplateName && String(row.cardTemplateName || '').toLowerCase().indexOf(String(params.cardTemplateName).trim().toLowerCase()) < 0) return false;
        if (params.cardMedium && String(row.cardMedium) !== String(params.cardMedium)) return false;
        if (params.mpNo && String(row.mpNo || '').toLowerCase().indexOf(String(params.mpNo).trim().toLowerCase()) < 0) return false;
        if (params.voidReason && String(row.voidReason || '').toLowerCase().indexOf(String(params.voidReason).trim().toLowerCase()) < 0) return false;
        if (params.currentCardStatus && String(row.currentCardStatus) !== String(params.currentCardStatus)) return false;
        if (params.lockStatus && String(row.lockStatus) !== String(params.lockStatus)) return false;
        if (params.startDate && String(row.voidTime || '').slice(0, 10) < String(params.startDate).slice(0, 10)) return false;
        if (params.endDate && String(row.voidTime || '').slice(0, 10) > String(params.endDate).slice(0, 10)) return false;
        return true;
      });
      return ok(paginate(vdRows, params));
    }

    if (p === '/api/scMoralCard/void/execute') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      var rawNos = Array.isArray(b.cardNos) ? b.cardNos.map(String) : [];
      if (!rawNos.length) return fail('请选择需要作废的点评卡');
      if (rawNos.length > 500) return fail('单次批量操作最多支持 500 张点评卡');
      var vReason = String(b.voidReason || b.remark || '').trim();
      if (!vReason) return fail('请填写作废原因');

      var atomicVd = verifyBatchAtomicSnapshots(rawNos, b.snapshots);
      if (!atomicVd.ok) {
        return {
          status: 200,
          body: JSON.stringify({
            code: 'BATCH_STATE_CHANGED',
            message: '有 ' + atomicVd.diffs.length + ' 张卡状态已变化，本次未处理',
            data: { diffs: atomicVd.diffs }
          })
        };
      }

      var targetCards = [];
      for (var vi = 0; vi < rawNos.length; vi++) {
        var vc = (DB.moralCardInstances || []).find(function (c) { return String(c.cardNo) === rawNos[vi]; });
        if (!vc) return fail('未找到点评卡号 ' + rawNos[vi]);
        if (vc.status === 'VOID') return fail('卡号 ' + vc.cardNo + ' 当前已处于已作废状态，无需重复作废');
        targetCards.push(vc);
      }

      var vTime = nowStr();
      var vActor = ((DB.userInfo && DB.userInfo.realName) || '刘婧').replace(/老师$/, '');
      targetCards.forEach(function (c) {
        var prevSt = c.status === 'USED' ? 'USED' : 'UNUSED';
        var vRecId = 'VOID-' + nextId() + Math.floor(Math.random() * 90 + 10);
        c.prevStatusBeforeVoid = prevSt;
        c.status = 'VOID';
        c.statusName = '已作废';
        c.voidReason = vReason;
        c.activeVoidRecordId = vRecId;
        // 注意：绝不清除 c.recycledPendingReset 或 DB.moralCardRecyclePending 中的待清点回收记录！
        DB.moralCardVoidRecords.unshift({
          id: vRecId,
          cardNo: c.cardNo,
          templateId: c.templateId,
          cardTemplateName: c.cardTemplateName,
          cardMedium: c.cardMedium,
          cardMediumName: c.cardMedium === 'RFID_QR' ? 'RFID点评卡' : '二维码点评卡',
          mpNo: c.mpNo,
          scoreValue: c.scoreValue,
          prevStatus: prevSt,
          prevStatusName: cardStatusLabel(prevSt),
          voidReason: vReason,
          operatorName: vActor,
          voidTime: vTime,
          lockStatus: 'LOCKED',
          lockStatusName: '已作废',
          restoreWay: '--',
          restoreOperator: '--',
          restoreTime: '--'
        });
      });
      recalcMoralCardStats();
      pushCardStateToMiniapp(targetCards);
      persistDB();
      appendOpLog('作废点评卡', targetCards.map(function (c) { return c.cardNo; }).slice(0, 3).join('、'), '作废 ' + targetCards.length + ' 张点评卡（原因：' + vReason + '；已保存各卡作废前状态）');
      return ok({ voidCount: targetCards.length });
    }

    if (p === '/api/scMoralCard/void/reenable' || p === '/api/scMoralCard/void/restore') {
      if (consumeSimPermRevoked()) return fail('权限已变更，请重新查看', 'PERM_REVOKED');
      var reNos = Array.isArray(b.cardNos) ? b.cardNos.map(String) : (b.cardNo ? [String(b.cardNo)] : []);
      if (!reNos.length) return fail('请选择需要重新启用的作废点评卡');
      if (reNos.length > 500) return fail('单次批量操作最多支持 500 张点评卡');

      var atomicRe = verifyBatchAtomicSnapshots(reNos, b.snapshots);
      if (!atomicRe.ok) {
        // 若单卡刚在回收清点通过清点重置恢复使用，给出精准提示
        if (reNos.length === 1) {
          var alreadyResetRec = (DB.moralCardVoidRecords || []).find(function (vr) {
            return String(vr.cardNo) === reNos[0] && vr.lockStatus === 'RESET_UNLOCKED';
          });
          if (alreadyResetRec) return fail('该卡已通过清点重置恢复使用');
        }
        return {
          status: 200,
          body: JSON.stringify({
            code: 'BATCH_STATE_CHANGED',
            message: '有 ' + atomicRe.diffs.length + ' 张卡状态已变化，本次未处理',
            data: { diffs: atomicRe.diffs }
          })
        };
      }

      var pairsToUnlock = [];
      for (var ui = 0; ui < reNos.length; ui++) {
        var uCard = (DB.moralCardInstances || []).find(function (c) { return String(c.cardNo) === reNos[ui]; });
        if (!uCard) return fail('未找到卡号 ' + reNos[ui]);
        var activeVr = (DB.moralCardVoidRecords || []).find(function (vr) {
          return String(vr.cardNo) === reNos[ui] && vr.lockStatus === 'LOCKED';
        });
        if (!activeVr || uCard.status !== 'VOID') {
          var wasResetUnlock = (DB.moralCardVoidRecords || []).some(function (vr) {
            return String(vr.cardNo) === reNos[ui] && vr.lockStatus === 'RESET_UNLOCKED';
          });
          if (wasResetUnlock) return fail('该卡已通过清点重置恢复使用');
          return fail('卡号 ' + reNos[ui] + ' 当前不处于已作废状态，无需重复启用');
        }
        pairsToUnlock.push({ card: uCard, voidRec: activeVr });
      }

      var reTime = nowStr();
      var reActor = ((DB.userInfo && DB.userInfo.realName) || '刘婧').replace(/老师$/, '');
      var restoredUnusedCnt = 0, restoredUsedCnt = 0;

      pairsToUnlock.forEach(function (pair) {
        var c = pair.card;
        var vr = pair.voidRec;
        var targetPrev = (vr.prevStatus === 'USED' || c.prevStatusBeforeVoid === 'USED') ? 'USED' : 'UNUSED';
        if (targetPrev === 'USED') restoredUsedCnt++;
        else restoredUnusedCnt++;

        // 严格还原作废前状态，不增加 cycleCount，且不移出已有的回收清点记录！
        c.status = targetPrev;
        c.statusName = cardStatusLabel(targetPrev);
        c.prevStatusBeforeVoid = '';
        c.voidReason = '';
        c.activeVoidRecordId = '';

        vr.lockStatus = 'REENABLED';
        vr.lockStatusName = '已重新启用';
        vr.restoreWay = '重新启用';
        vr.restoreOperator = reActor;
        vr.restoreTime = reTime;
      });

      recalcMoralCardStats();
      pushCardStateToMiniapp(pairsToUnlock.map(function (x) { return x.card; }));
      persistDB();
      appendOpLog('重新启用点评卡', pairsToUnlock.map(function (x) { return x.card.cardNo; }).slice(0, 3).join('、'), '重新启用 ' + pairsToUnlock.length + ' 张点评卡（恢复为待使用 ' + restoredUnusedCnt + ' 张、恢复为已使用 ' + restoredUsedCnt + ' 张；轮次不变）');
      return ok({
        restoredCount: pairsToUnlock.length,
        restoredUnusedCount: restoredUnusedCnt,
        restoredUsedCount: restoredUsedCnt
      });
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
      var menuPerms = Object.assign({}, D.asyncMenu || {}, {
        DismissalSettings: true,
        MoralPointCard: true,
        MoralCardManage: true,
        MoralCardDetail: true,
        MoralCardGenerate: true,
        MoralCardUsage: true,
        MoralCardReset: true,
        MoralCardVoid: true,
        'CommentRecord-BatchDelect': true,
        'CommentRecord-BatchImport': true,
        'CommentRecord-Delete': true
      });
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
      Object.assign(D.asyncMenu, {
        DismissalSettings: true,
        MoralPointCard: true,
        MoralCardManage: true,
        MoralCardDetail: true,
        MoralCardGenerate: true,
        MoralCardUsage: true,
        MoralCardReset: true,
        MoralCardVoid: true,
        'CommentRecord-BatchDelect': true,
        'CommentRecord-BatchImport': true,
        'CommentRecord-Delete': true
      });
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
    getActiveTenant: function () {
      var sid = getCurrentCanonicalSchoolId();
      return { schoolId: sid, schoolName: getCurrentSchoolName() };
    },
    switchSchoolTenant: function (targetSchoolId) {
      var nextSid = resolveCanonicalTenantId(targetSchoolId);
      var prevSid = getActiveTenantId();
      if (DB) {
        try { persistDB({ skipOrgPush: true, skipStuEvent: true }); } catch (e) {}
      }
      try { localStorage.setItem(TENANT_SWITCH_KEY, nextSid); } catch (e) {}
      STORE_KEY = getStoreKeyForTenant(nextSid);
      try {
        var savedNext = localStorage.getItem(STORE_KEY);
        DB = savedNext ? JSON.parse(savedNext) : buildInitialDB(nextSid);
      } catch (e) {
        DB = buildInitialDB(nextSid);
      }
      if (!DB.schoolDetail) DB.schoolDetail = {};
      if (nextSid === 'sc-sy1x') {
        DB.schoolDetail.id = 'sc-sy1x';
        DB.schoolDetail.schoolId = 'sc-sy1x';
        DB.schoolDetail.schoolName = '市实验一小';
        if (DB.userInfo) DB.userInfo.orgName = '市实验一小';
      } else {
        DB.schoolDetail.id = '2094347208544206848';
        DB.schoolDetail.schoolId = '2094347208544206848';
        DB.schoolDetail.schoolName = DB.schoolDetail.schoolName || '曲水一中';
        if (DB.userInfo) DB.userInfo.orgName = '曲水一中';
      }
      ensurePhase2MoralCardData();
      persistDB({ skipOrgPush: nextSid !== '2094347208544206848', skipStuEvent: false });
      try {
        window.dispatchEvent(new CustomEvent('zxh-moral-card-refresh', { detail: { scenario: 'switch_tenant', prevSchoolId: prevSid, schoolId: nextSid } }));
        window.dispatchEvent(new CustomEvent('zxh-oplog-updated'));
      } catch (e) {}
      return { schoolId: nextSid, schoolName: getCurrentSchoolName() };
    },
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
﻿    simulateMoralCardScenario: function (scenario) {
      ensurePhase2MoralCardData();
      if (!DB._moralSimFlags || typeof DB._moralSimFlags !== 'object') DB._moralSimFlags = {};
      var msg = '';

      if (scenario === 'reset_demo') {
        buildDefaultPhase2MoralCardSeed();
        persistDB();
        msg = '已恢复德育点评卡默认演示数据（含套餐款式、生卡订单、回收清点池、作废记录及补登归档样本）';
      } else if (scenario === 'toggle_out_of_window') {
        DB._moralSimFlags.outOfWindow = !DB._moralSimFlags.outOfWindow;
        persistDB({ skipOrgPush: true, skipStuEvent: true });
        msg = DB._moralSimFlags.outOfWindow
          ? '已开启模拟：当前自然日处于每月允许办理日期（1～28日）之外；现在点击「生卡 / 批量生卡」提交将触发不在办理时间拦截'
          : '已恢复：当前自然日处于允许办理窗口内，可正常提报生卡';
      } else if (scenario === 'remove_general_praise') {
        // 移除「德育-道德品质」下的预设通用表扬项，用于验证未指定具体项的通用点评卡标红与拦截
        var targetSubId = '2094384736773525505';
        var hadGen = (DB.moralItems || []).some(function (it) { return it.isGeneral && String(it.dimensionId) === targetSubId; });
        if (hadGen) {
          DB.moralItems = (DB.moralItems || []).filter(function (it) { return !(it.isGeneral && String(it.dimensionId) === targetSubId); });
          recalcMoralCardStats();
          persistDB();
          msg = '已模拟：「德育-道德品质」二级维度未配置通用表扬项；新建该维度通用卡或提报「德育品行通用卡」将标红提示“当前维度未配置通用表扬项”并拦截';
        } else {
          ensureGeneralPraiseItemsForTree();
          recalcMoralCardStats();
          persistDB();
          msg = '已恢复全部二级维度的预设通用表扬项';
        }
      } else if (scenario === 'colleague_modified_tpl') {
        var tplTarget = (DB.moralCardTemplates || []).find(function (t) { return !t.everSubmitted; }) || DB.moralCardTemplates[0];
        if (tplTarget) {
          tplTarget.everSubmitted = true;
          tplTarget.updatedVersion = (Number(tplTarget.updatedVersion) || 1) + 1;
          recalcMoralCardStats();
          persistDB();
          msg = '已模拟：同事刚将「' + tplTarget.cardTemplateName + '」抢先提报生卡；正在进行的卡面编辑/删除将被拦截，仅允许修改备注';
        }
      } else if (scenario === 'ops_lower_min_qty') {
        DB._moralSimFlags.overridePaidMin = DB._moralSimFlags.overridePaidMin === 100 ? 0 : 100;
        DB._moralSimFlags.overridePaidDefault = DB._moralSimFlags.overridePaidMin === 100 ? 200 : 0;
        persistDB({ skipOrgPush: true, skipStuEvent: true });
        msg = DB._moralSimFlags.overridePaidMin === 100
          ? '已模拟：运营/代理商将本校单款单次最少起订张数调低至 100 张（默认 200 张），重新打开生卡弹窗即可按新起订量提报'
          : '已恢复：单款单次最少起订 300 张、默认 500 张';
      } else if (scenario === 'toggle_mca_block') {
        var mp5 = (DB.moralCardMpBatches || []).find(function (m) { return m.mpStatus === 'WAIT_PRODUCE'; });
        var dkTarget = mp5 && (mp5.dkList || []).find(function (d) { return d.dkStatus === 'WAIT_PRODUCE'; });
        if (dkTarget) {
          dkTarget.hasPendingMca = !dkTarget.hasPendingMca;
          persistDB({ skipOrgPush: true, skipStuEvent: true });
          msg = dkTarget.hasPendingMca
            ? ('已模拟：批次 ' + mp5.mpNo + ' 下的 ' + dkTarget.dkNo + '（' + dkTarget.cardTemplateName + '）正存在代理商发起的待审核退款申请 MCA；点击「取消办理」将拦截提示“当前记录存在待审核退款申请，暂不可取消”')
            : ('已解除 ' + dkTarget.dkNo + ' 的待审核退款申请拦截，可正常测试取消待生产已付款单（退回原代理商钱包）');
        } else {
          msg = '当前暂无处于「待生产」状态的办理记录，可先点击恢复默认演示数据';
        }
      } else if (scenario === 'auto_receive_7d') {
        var mpShip = (DB.moralCardMpBatches || []).find(function (m) { return m.mpStatus === 'SHIPPED' && m.shipTargetType === 'SCHOOL'; });
        if (mpShip) {
          var eightDaysAgo = new Date(Date.now() - 8 * 86400000);
          var p2 = function (n) { return String(n).padStart(2, '0'); };
          mpShip.signedTime = eightDaysAgo.getFullYear() + '-' + p2(eightDaysAgo.getMonth() + 1) + '-' + p2(eightDaysAgo.getDate()) + ' 09:30:00';
          recalcMpBatchAggregates(mpShip);
          persistDB({ skipOrgPush: true, skipStuEvent: true });
          msg = '已模拟：学校直收批次 ' + mpShip.mpNo + ' 物流签收已满 7 天，系统已自动完成确认收货并更新履约进度';
        } else {
          msg = '当前学校直收已发货批次均已收货，可先点击恢复默认数据再试';
        }
      } else if (scenario === 'batch_concurrent_diff') {
        DB._moralSimFlags.forceNextBatchDiff = true;
        persistDB({ skipOrgPush: true, skipStuEvent: true });
        msg = '已预置并发状态变化：下一次在「回收清点」或「卡片明细」提交批量重置/回收/作废确认时，系统将模拟其中 1 张待使用卡刚被家长扫码核销变为已使用，触发【整批暂停核对】而不静默跳过！';
      } else if (scenario === 'miniapp_scan_and_recycle') {
        var unusedC = (DB.moralCardInstances || []).find(function (c) { return c.status === 'UNUSED'; });
        if (unusedC) {
          var curSimSid = getCurrentCanonicalSchoolId();
          var curSimSName = getCurrentSchoolName();
          var miniEvals = safeReadLsJson(SHARED_KEYS.MINI_EVALS, []);
          var newEid = 'cev-sim-' + Date.now();
          miniEvals.unshift({
            id: newEid,
            cardNo: unusedC.cardNo,
            cardName: unusedC.cardTemplateName,
            schoolId: curSimSid,
            school: curSimSName,
            schoolName: curSimSName,
            studentName: '林晓乐',
            clsKey: 'c32',
            clsName: '三年级-2班',
            teacherName: '王瑶',
            dimKey: 'moral',
            dimName: unusedC.firstDimensionName,
            secondDimName: unusedC.secondDimensionName,
            dimFullText: unusedC.dimensionText,
            itemName: unusedC.isGeneralCard ? '道德品质通用表扬' : unusedC.itemName,
            score: unusedC.scoreValue,
            ledgerScore: unusedC.scoreValue,
            cardCycle: unusedC.cycleCount || 1,
            date: todayStr(),
            timeText: nowStr(),
            registrantRole: 'parent'
          });
          safeWriteLsJson(SHARED_KEYS.MINI_EVALS, miniEvals);
          var rLogs = safeReadLsJson(SHARED_KEYS.MINI_RECYCLES, []);
          rLogs.unshift({
            id: 'rcy-sim-' + Date.now(),
            schoolId: curSimSid,
            school: curSimSName,
            schoolName: curSimSName,
            cardNo: unusedC.cardNo,
            cardName: unusedC.cardTemplateName,
            cardType: unusedC.cardMediumName,
            dimFullText: unusedC.dimensionText,
            itemName: unusedC.itemName,
            score: unusedC.scoreValue,
            snapshotCardStatus: '已使用',
            statusText: '待学校清点重置',
            resetDone: false,
            resetStatus: 'PENDING_RESET',
            cycleCount: unusedC.cycleCount || 1,
            operator: '王瑶',
            timeText: nowStr()
          });
          safeWriteLsJson(SHARED_KEYS.MINI_RECYCLES, rLogs);
          syncCrossEndMoralCardState();
          msg = '已模拟小程序联动：家长扫码登记卡号 ' + unusedC.cardNo + '（林晓乐 +' + unusedC.scoreValue + ' 分）且王瑶老师已扫码回收；《使用记录》《评价记录》及《重置记录 › 回收清点》已实时同步！';
        } else {
          msg = '当前暂无待使用卡片可供模拟扫码';
        }
      } else if (scenario === 'miniapp_teacher_revoke') {
        var validUsage = (DB.moralCardUsageRecords || []).find(function (u) { return u.evalStatus !== 'REVOKED'; });
        if (validUsage) {
          validUsage.evalStatus = 'REVOKED';
          validUsage.evalStatusName = '点评已撤销';
          if (validUsage.miniEvalId) {
            var meList = safeReadLsJson(SHARED_KEYS.MINI_EVALS, []).filter(function (x) { return String(x.id) !== String(validUsage.miniEvalId); });
            safeWriteLsJson(SHARED_KEYS.MINI_EVALS, meList);
            if (DB._syncedMiniEvalMap && DB._syncedMiniEvalMap[validUsage.miniEvalId]) {
              DB._syncedMiniEvalMap[validUsage.miniEvalId].revoked = true;
            }
          }
          DB.commentRecords = (DB.commentRecords || []).filter(function (cr) {
            if (validUsage.miniEvalId && cr.miniEvalId === validUsage.miniEvalId) return false;
            if (String(cr.cardNo || '') === String(validUsage.cardNo) && String(cr.createTime || '') === String(validUsage.usedTime)) return false;
            return true;
          });
          persistDB({ skipOrgPush: true, skipStuEvent: true });
          msg = '已模拟教师在小程序撤销点评（卡号 ' + validUsage.cardNo + ' · ' + validUsage.studentName + '）：《评价记录》已移除该条记录，《使用记录》原样保留并标记为「点评已撤销」！';
        } else {
          msg = '当前暂无可模拟撤销的有效点评卡使用记录';
        }
      } else if (scenario === 'perm_revoked_once') {
        DB._moralSimFlags.permRevokedOnce = true;
        persistDB({ skipOrgPush: true, skipStuEvent: true });
        msg = '已开启单次模拟：下一次点击弹窗确认提交瞬间，系统将模拟当前账号权限刚被管理员收回，留在当前弹窗并提示“权限已变更，请重新查看”';
      }

      try { window.dispatchEvent(new CustomEvent('zxh-moral-card-refresh', { detail: { scenario: scenario, message: msg } })); } catch (e) {}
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
