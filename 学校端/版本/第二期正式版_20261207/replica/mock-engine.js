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
  function todayStr() { return nowStr().slice(0, 10); }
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
  function persistDB() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(DB)); } catch (e) {}
  }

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
      ['/api/scStudent/classTransferStudent', '学生转班', '办理学生转班并写入学籍变动记录'],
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
    var params = Object.assign({}, q, b);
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
      return ok(DB.grades);
    }
    if (p === '/api/scGrade/listNotDisabled') {
      return ok(DB.grades.filter(function (g) { return !g.disabled && g.status !== 'DISABLED'; }));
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
      if (!String(b.name || '').trim()) return fail('学生姓名不能为空');
      if (!b.gradeId || !b.classId) return fail('请选择所在年级与班级');
      var gObj = findGrade(b.gradeId);
      var cObj = findClass(b.classId);
      var newStu = Object.assign({
        id: nextId(), schoolId: '2094347208544206848',
        gradeName: gObj ? gObj.gradeName : (b.gradeName || ''),
        className: cObj ? cObj.className : (b.className || ''),
        sex: String(b.sex || '1'), entranceYear: b.entranceYear || '2026',
        createTime: nowStr()
      }, b);
      DB.students.unshift(newStu);
      var plist = b.parentList || b.parents || [];
      plist.forEach(function (pr) {
        if (pr && pr.phone) {
          DB.parents.unshift({
            id: nextId(), name: pr.name || '家长', phone: pr.phone,
            studentId: newStu.id, studentName: newStu.name,
            gradeId: newStu.gradeId, classId: newStu.classId,
            gradeName: newStu.gradeName, className: newStu.className,
            studentTypeName: newStu.studentTypeName || '走读生',
            relation: pr.relation || 'OTHER', relationName: pr.relationName || pr.relation || '其他',
            createTime: nowStr(), status: 'WAIT', statusName: '待认领'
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
      Object.assign(ts, b);
      if (b.gradeId) { var gg = findGrade(b.gradeId); if (gg) ts.gradeName = gg.gradeName; }
      if (b.classId) { var cc = findClass(b.classId); if (cc) ts.className = cc.className; }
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
      var ids = b.studentIds || b.ids || (b.studentId ? [b.studentId] : (b.id ? [b.id] : []));
      var tg2 = findGrade(b.targetGradeId || b.gradeId);
      var tc2 = findClass(b.targetClassId || b.classId);
      if (!tg2 || !tc2) return fail('请选择目标年级与目标班级');
      ids.forEach(function (sid) {
        var st = DB.students.find(function (s) { return String(s.id) === String(sid); });
        if (st) {
          var oldText = (st.gradeName || '') + ' ' + (st.className || '');
          st.gradeId = tg2.id; st.gradeName = tg2.gradeName;
          st.classId = tc2.id; st.className = tc2.className;
          DB.parents.forEach(function (pr) { if (String(pr.studentId) === String(st.id)) { pr.gradeId = tg2.id; pr.gradeName = tg2.gradeName; pr.classId = tc2.id; pr.className = tc2.className; } });
          DB.changeLogs.unshift({ id: nextId(), studentId: st.id, studentName: st.name, effectiveDate: todayStr(), changeType: 'TRANSFER', changeTypeText: '转班', beforeClassText: oldText, afterClassText: tg2.gradeName + ' ' + tc2.className, sourceText: '手动转班' });
        }
      });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scStudent/leaveSchool') {
      var lIds = b.studentIds || b.ids || (b.studentId ? [b.studentId] : (b.id ? [b.id] : []));
      var offTime = (b.offTime || b.leaveDate || todayStr()) + (String(b.offTime || '').length <= 10 ? ' 00:00:00' : '');
      lIds.forEach(function (sid) {
        var idx = DB.students.findIndex(function (s) { return String(s.id) === String(sid); });
        if (idx >= 0) {
          var st = DB.students.splice(idx, 1)[0];
          DB.leaves.unshift({
            id: st.id, studentId: st.id, studentName: st.name, type: 'LEAVE',
            oldGradeId: st.gradeId, oldGradeName: st.gradeName, oldClassId: st.classId, oldClassName: st.className,
            entranceYear: st.entranceYear || '2024', offTime: offTime, sex: st.sex || '1', graduateId: nextId(), graduateStatus: 'VALID'
          });
          DB.changeLogs.unshift({ id: nextId(), studentId: st.id, studentName: st.name, effectiveDate: todayStr(), changeType: 'LEAVE', changeTypeText: '离校', beforeClassText: st.gradeName + ' ' + st.className, afterClassText: '已离校', sourceText: '办理离校' });
        }
      });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scStudent/graduateSchool') {
      var gIds = b.studentIds || b.ids || (b.studentId ? [b.studentId] : (b.id ? [b.id] : []));
      var gy = String(b.graduateYear || '2027').replace('届', '');
      gIds.forEach(function (sid) {
        var idx = DB.students.findIndex(function (s) { return String(s.id) === String(sid); });
        if (idx >= 0) {
          var st = DB.students.splice(idx, 1)[0];
          DB.graduates.unshift({
            id: st.id, studentId: st.id, studentName: st.name, type: 'GRADUATE',
            oldGradeId: st.gradeId, oldGradeName: st.gradeName, oldClassId: st.classId, oldClassName: st.className,
            graduateGradeName: st.gradeName, entranceYear: st.entranceYear || '2020', graduateYear: gy,
            offTime: nowStr(), createTime: nowStr(), sex: st.sex || '1', graduateId: nextId(), graduateStatus: 'VALID'
          });
        }
      });
      persistDB();
      return ok(true);
    }
    if (p === '/api/scStudent/restoreStudent') {
      var rid = String(b.studentId || b.id || b.graduateId || '');
      var gi = DB.graduates.findIndex(function (x) { return String(x.id) === rid || String(x.graduateId) === rid || String(x.studentId) === rid; });
      if (gi >= 0) {
        var gr = DB.graduates.splice(gi, 1)[0];
        DB.students.unshift({ id: gr.studentId || gr.id, name: gr.studentName, sex: gr.sex || '1', gradeId: gr.oldGradeId, gradeName: gr.oldGradeName, classId: gr.oldClassId, className: gr.oldClassName, entranceYear: gr.entranceYear, createTime: nowStr() });
        persistDB();
        return ok(true);
      }
      var li = DB.leaves.findIndex(function (x) { return String(x.id) === rid || String(x.graduateId) === rid || String(x.studentId) === rid; });
      if (li >= 0) {
        var lv = DB.leaves.splice(li, 1)[0];
        DB.students.unshift({ id: lv.studentId || lv.id, name: lv.studentName, sex: lv.sex || '1', gradeId: lv.oldGradeId, gradeName: lv.oldGradeName, classId: lv.oldClassId, className: lv.oldClassName, entranceYear: lv.entranceYear, createTime: nowStr() });
        persistDB();
        return ok(true);
      }
      return ok(true);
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
      if (!String(b.name || '').trim()) return fail('家长姓名不能为空');
      if (!/^1\d{10}$/.test(String(b.phone || '').trim())) return fail('请输入正确的11位手机号');
      var stuForP = DB.students.find(function (s) { return String(s.id) === String(b.studentId); });
      var existForStu = DB.parents.filter(function (pr) { return String(pr.studentId) === String(b.studentId); });
      if (existForStu.length >= 5) return fail('每位学生最多绑定 5 位家长');
      var np = {
        id: nextId(), name: String(b.name).trim(), phone: String(b.phone).trim(),
        studentId: b.studentId, studentName: stuForP ? stuForP.name : (b.studentName || ''),
        gradeId: stuForP ? stuForP.gradeId : b.gradeId, classId: stuForP ? stuForP.classId : b.classId,
        gradeName: stuForP ? stuForP.gradeName : '', className: stuForP ? stuForP.className : '',
        studentTypeName: stuForP ? (stuForP.studentTypeName || '走读生') : '走读生',
        relation: b.relation || 'OTHER', relationName: b.relationName || b.relation || '其他',
        createTime: nowStr(), status: 'WAIT', statusName: '待认领'
      };
      DB.parents.unshift(np);
      persistDB();
      return ok(np);
    }
    if (p === '/api/scParent/updateById') {
      var tp = DB.parents.find(function (x) { return String(x.id) === String(b.id); });
      if (!tp) return fail('未找到家长记录');
      if (b.phone !== undefined && !/^1\d{10}$/.test(String(b.phone).trim())) return fail('请输入正确的11位手机号');
      Object.assign(tp, b);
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
    if (p === '/api/attendanceShift/add' || p === '/api/attendanceShift/save') {
      if (!String(b.shiftName || '').trim()) return fail('班次名称不能为空');
      var ns = Object.assign({ id: nextId(), shiftCode: 'S' + Date.now().toString().slice(-4) }, b);
      DB.shifts.unshift(ns);
      persistDB();
      return ok(ns);
    }
    if (p === '/api/attendanceShift/updateById') {
      var ts2 = DB.shifts.find(function (x) { return String(x.id) === String(b.id); });
      if (ts2) { Object.assign(ts2, b); persistDB(); }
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
    if (p === '/api/pickupSetting/detail') return ok(DB.pickupSetting);
    if (p === '/api/pickupSetting/save') {
      DB.pickupSetting = Object.assign({}, DB.pickupSetting, b);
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

  // ---------- FakeXHR & fetch 拦截 ----------
  function FakeXHR() {
    this._h = {}; this.readyState = 0; this.status = 0; this.statusText = '';
    this.responseText = ''; this.response = ''; this.responseURL = ''; this.responseType = '';
    this.withCredentials = false; this.timeout = 0; this.upload = {};
    this._method = 'GET'; this._url = ''; this._async = true;
    this.onreadystatechange = null; this.onload = null; this.onloadend = null; this.onerror = null;
    this.ontimeout = null; this.onabort = null; this.onprogress = null; this._ev = {};
  }
  FakeXHR.prototype.open = function (m, u, a) {
    this._method = String(m).toUpperCase(); this._url = String(u); this._async = a !== false;
    this.readyState = 1;
    if (this.onreadystatechange) try { this.onreadystatechange.call(this); } catch (e) {}
  };
  FakeXHR.prototype.setRequestHeader = function (k, v) { this._h[k] = v; };
  FakeXHR.prototype.getAllResponseHeaders = function () { return 'content-type: application/json; charset=utf-8\r\n'; };
  FakeXHR.prototype.getResponseHeader = function (k) {
    k = String(k || '').toLowerCase();
    if (k === 'content-type') return 'application/json; charset=utf-8';
    if (k === 'content-length') return String(this.responseText.length);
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
    var r0 = isApi ? responseFor(self._method, path, body) : ok({});
    setTimeout(function () {
      self.readyState = 4; self.status = r0.status; self.statusText = 'OK';
      self.responseText = r0.body; self.response = r0.body; self.responseURL = location.href;
      if (self.responseType === 'json') { try { self.response = JSON.parse(r0.body); } catch (e) {} }
      if (self.responseType === 'blob') { try { self.response = new Blob([r0.body], { type: 'application/json' }); } catch (e) {} }
      function fire(name, list) { (list || []).forEach(function (f) { try { f.call(self, { type: name, target: self, loaded: r0.body.length, total: r0.body.length }); } catch (e) {} }); }
      if (self.onreadystatechange) try { self.onreadystatechange.call(self); } catch (e) {}
      fire('readystatechange', self._ev.readystatechange);
      if (self.onload) try { self.onload.call(self); } catch (e) {}
      fire('load', self._ev.load);
      if (self.onloadend) try { self.onloadend.call(self); } catch (e) {}
      fire('loadend', self._ev.loadend);
    }, 0);
  };
  FakeXHR.UNSENT = 0; FakeXHR.OPENED = 1; FakeXHR.HEADERS_RECEIVED = 2; FakeXHR.LOADING = 3; FakeXHR.DONE = 4;
  window.XMLHttpRequest = FakeXHR;

  var NativeFetch = window.fetch;
  window.fetch = function (input, init) {
    var u = (typeof input === 'string') ? input : (input && input.url) || '';
    var path = String(u).replace(/^https?:\/\/[^/]+/, '');
    if (path.indexOf('/api/') >= 0 || /^\/(?:sc|sd|attendance|client|sys|payment|school|comment|leaveOff|deviceManage|domainConfig|pickupSetting|operation|login)/.test(path)) {
      var r = responseFor((init && init.method) || (input && input.method) || 'GET', path, init && init.body);
      if (window.Response) return Promise.resolve(new Response(r.body, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } }));
      return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(JSON.parse(r.body)); }, text: function () { return Promise.resolve(r.body); } });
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
    return '#' + (s.charAt(0) === '/' ? s : '/' + s);
  }
  history.pushState = function (s, t, u) { var x = safeUrl(u); try { return x !== undefined ? op.call(history, s, t, x) : op.call(history, s, t); } catch (e) {} };
  history.replaceState = function (s, t, u) { var x = safeUrl(u); try { return x !== undefined ? or.call(history, s, t, x) : or.call(history, s, t); } catch (e) {} };

  if (!location.hash || location.hash === '#') {
    var initPage = new URLSearchParams(location.search).get('page');
    var pageMap = { 'students': '/studentMgmt', 'op-log': '/operationLog' };
    var targetHash = '#' + (pageMap[initPage] || '/home');
    try { history.replaceState({}, '', targetHash); } catch (e) { location.hash = targetHash; }
  }

  // 兜底：Vue 挂载后若落在根路径 / 或 404，自动切到 /home
  function ensureValidRoute() {
    try {
      var el = document.getElementById('app');
      var app = el && (el.__vue_app__ || (el._vnode && el._vnode.appContext));
      var r = app && app.config && app.config.globalProperties && app.config.globalProperties.$router;
      var cur = r && r.currentRoute && r.currentRoute.value;
      if (cur && (cur.path === '/' || cur.path === '/404' || !cur.matched || !cur.matched.length)) {
        r.replace('/home');
      }
    } catch (e) {}
  }
  var _tries = 0;
  var _t = setInterval(function () {
    ensureValidRoute();
    if (++_tries > 20) clearInterval(_t);
  }, 300);
  window.addEventListener('load', function () { setTimeout(ensureValidRoute, 300); });

  // 暴露给定制桥接层（用于批量导入学生直接写入真实端学生表）
  window.__SchoolMockDB = {
    get db() { return DB; },
    persist: persistDB,
    recordFinishSchool: recordFinishSchool,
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
          studentTypeName: r.studentType || '走读生', entranceYear: '2024', createTime: now
        });
        (r.parents || []).slice(0, 5).forEach(function (pr) {
          DB.parents.unshift({
            id: nextId(), name: pr.name || '家长', phone: pr.phone || '',
            studentId: sid, studentName: r.name,
            gradeId: g ? g.id : '', classId: c ? c.id : '',
            gradeName: r.grade || '', className: r.className || '',
            studentTypeName: r.studentType || '走读生',
            relation: pr.relation || 'OTHER', relationName: pr.relation || '其他',
            createTime: now, status: 'WAIT', statusName: '待认领'
          });
        });
      });
      persistDB();
    }
  };
})();
