/* 智小徽小程序第二期（v0.5 定稿升级版）：德育点评卡扫码登记、多卡批量清单、回收与跨端撤回/隐私同步模块（教师端 / 家长端同源共用） */
(() => {
  'use strict';
  if (window.__ZXH_MORAL_CARD_REG_READY__) return;
  window.__ZXH_MORAL_CARD_REG_READY__ = true;

  const ROLE = window.ZXH_HELP_ROLE || (document.getElementById('home-rl') ? 'teacher' : 'parent');
  const CARDS_KEY = 'hui-project:miniapp:moral-cards:v5';
  const CARDS_KEY_COMPAT = 'hui-project:miniapp:moral-cards:v2';
  const EVALS_KEY = 'hui-project:miniapp:card-evals:v1';
  const RECYCLE_LOGS_KEY = 'hui-project:miniapp:card-recycle-logs:v1';
  const UNBOUND_KIDS_KEY = 'hui-project:miniapp:unbound-kids:v1';
  const DEFAULT_SCHOOL = '市实验一小';
  const DEMO_DATE = '2026-07-06';
  const DEFAULT_ACCOUNT_ID = '138****2233';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const readJson = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? fb : v; } catch { return fb; } };
  const writeJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const resolveCanonicalSchoolId = (nameOrId) => {
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.resolveCanonicalSchoolId === 'function') {
      return window.ZXHMoralCrossHub.resolveCanonicalSchoolId(nameOrId);
    }
    const map = { '曲水一中': '2094347208544206848', '市实验一小': 'sc-sy1x', '市实验二小': 'sc-sy2x', '红旗小学': 'sc-hqxx', '第三实验小学': 'sc-sy3x' };
    return map[String(nameOrId || '').trim()] || String(nameOrId || 'sc-sy1x').trim();
  };

  /* ---------- 一级维度 + 二级维度及预设二级维度级通用表扬项字典 ---------- */
  const DIM_META = {
    moral: {
      t: '德育',
      defaultSecond: '公民道德与志愿服务实践素养',
      items: ['积极参与志愿服务', '乐于助人', '遵守纪律', '拾金不昧', '文明礼貌']
    },
    intel: {
      t: '智育',
      defaultSecond: '课堂学习与作业表现',
      items: ['入班即静', '作业优秀', '态度认真', '积极完成', '进步明显', '朗读流利']
    },
    sport: {
      t: '体育',
      defaultSecond: '阳光体育与体能锻炼',
      items: ['晨跑达标', '广播操标准', '跳绳测试满分']
    },
    art: {
      t: '美育',
      defaultSecond: '艺术审美与舞台展演',
      items: ['绘画作品优秀', '歌唱动听', '积极参与班、校级演出', '音乐感知敏锐']
    },
    labor: {
      t: '劳育',
      defaultSecond: '校园日常劳动与值日',
      items: ['值日认真', '整理图书角']
    }
  };

  /* 二级维度预设通用表扬项（通用卡自动只读绑定所属二级维度的预设通用表扬项；未配置/已删则行内标红不可计分） */
  const SECOND_DIM_GENERIC_MAP = {
    '公民道德与志愿服务实践素养': '热心公益志愿服务',
    '日常品行与纪律规范': '遵守纪律',
    '团结友爱与互助品行': '乐于助人',
    '文明礼仪与行为习惯': '文明礼貌',
    '日常品行与诚实守信': '诚实守信表现优秀',
    '课堂学习与作业表现': '课堂与作业表现优秀',
    '阳光体育与体能锻炼': '积极参与阳光体育锻炼',
    '艺术审美与舞台展演': '艺术审美表现优秀',
    '校园日常劳动与值日': '值日认真'
    /* 注：'校园文化创意实践' 故意不配置通用表扬项，用于验证「当前维度未配置通用表扬项」行内标红拦截 */
  };

  /* 演示基准日 2026-07-06 起算毕业/离校自然日差值（0 <= diffDays <= 30 为补登宽限期；> 30 置灰不可选） */
  const KID_GRAD_META = {
    '林晓晴': { statusType: '毕业', changeDate: '2026-06-30', archiveYear: '2025-2026学年', origCls: '6年级-1班', origClsKey: 'c61' },
    '林晓帆': { statusType: '离校', changeDate: '2025-11-15', archiveYear: '2025-2026学年', origCls: '4年级-4班', origClsKey: 'c44' }
  };

  /* 教师端内置毕业 / 离校学生样例（兼顾 ≤30天补登期 与 >30天超期置灰拦截） */
  const TEACHER_BUILTIN_GONE_SAMPLES = [
    { name: '陈思远', girl: false, clsKey: 'c32', clsName: '3年级-2班', statusType: '离校', changeDate: '2026-06-25', archiveYear: '2025-2026学年' },
    { name: '林晓晴', girl: true, clsKey: 'c32', clsName: '3年级-2班', origDisplayCls: '6年级-1班', statusType: '毕业', changeDate: '2026-06-30', archiveYear: '2025-2026学年', onlyWhenGradSample: true },
    { name: '张浩然', girl: false, clsKey: 'c32', clsName: '3年级-2班', statusType: '离校', changeDate: '2026-05-20', archiveYear: '2025-2026学年' },
    { name: '苏明哲', girl: false, clsKey: 'c31', clsName: '3年级-1班', statusType: '离校', changeDate: '2026-05-10', archiveYear: '2025-2026学年' }
  ];

  function parseYmdUtc(ymd) {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function calcStatusDiffDays(changeDateStr, refDateStr) {
    const refMs = parseYmdUtc(refDateStr || DEMO_DATE);
    const chgMs = parseYmdUtc(changeDateStr);
    if (refMs == null || chgMs == null) return 0;
    return Math.floor((refMs - chgMs) / 86400000);
  }

  /* ---------- 种子点评卡库（全覆盖 8 类核验、通用卡缺失项、回收未重置待使用卡、本人/他人已使用卡） ---------- */
  function seedCards() {
    return [
      {
        cardNo: 'DP2612101001100029',
        cardUid: 'UID-9F2A81C0E4110029',
        secToken: 'SEC-V1-C1-29A8F1',
        cardType: '二维码点评卡',
        cardName: '志愿服务表扬卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '公民道德与志愿服务实践素养',
        fixedItem: '积极参与志愿服务',
        score: 5,
        status: 'unused',
        recycledPendingReset: false,
        cycleCount: 1
      },
      {
        cardNo: 'DP2612101001200030',
        cardUid: 'UID-9F2A81C0E4110030',
        secToken: 'SEC-V1-C1-30B7C2',
        cardType: 'RFID 点评卡',
        cardName: '德育通用表扬卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '日常品行与纪律规范',
        fixedItem: '',
        score: 3,
        status: 'unused',
        recycledPendingReset: false,
        cycleCount: 1
      },
      {
        cardNo: 'DP2612101001200031',
        cardUid: 'UID-9F2A81C0E4110031',
        secToken: 'SEC-V1-C1-31D4E9',
        cardType: '二维码点评卡',
        cardName: '学习之星点评卡',
        school: '市实验一小',
        dimKey: 'intel',
        dimName: '智育',
        secondDimName: '课堂学习与作业表现',
        fixedItem: '作业优秀',
        score: 2,
        status: 'unused',
        recycledPendingReset: false,
        cycleCount: 1
      },
      {
        cardNo: 'DP2612101001100032',
        cardUid: 'UID-9F2A81C0E4110032',
        secToken: 'SEC-V1-C1-32E5A3',
        cardType: 'RFID 点评卡',
        cardName: '阳光体育表扬卡',
        school: '市实验一小',
        dimKey: 'sport',
        dimName: '体育',
        secondDimName: '阳光体育与体能锻炼',
        fixedItem: '跳绳测试满分',
        score: 2,
        status: 'unused',
        recycledPendingReset: false,
        cycleCount: 1
      },
      {
        cardNo: 'DP2612101001200033',
        cardUid: 'UID-9F2A81C0E4110033',
        secToken: 'SEC-V1-C1-33F1B8',
        cardType: '二维码点评卡',
        cardName: '劳动小能手卡',
        school: '市实验一小',
        dimKey: 'labor',
        dimName: '劳育',
        secondDimName: '校园日常劳动与值日',
        fixedItem: '',
        score: 2,
        status: 'unused',
        recycledPendingReset: false,
        cycleCount: 1
      },
      {
        cardNo: 'DP2612101001200034',
        cardUid: 'UID-9F2A81C0E4110034',
        secToken: 'SEC-V1-C1-34C9D4',
        cardType: '二维码点评卡',
        cardName: '文创实践通用点评卡',
        school: '市实验一小',
        dimKey: 'art',
        dimName: '美育',
        secondDimName: '校园文化创意实践',
        fixedItem: '',
        genericItemMissing: true,
        score: 3,
        status: 'unused',
        recycledPendingReset: false,
        cycleCount: 1
      },
      {
        cardNo: 'DP2612101001100035',
        cardUid: 'UID-9F2A81C0E4110035',
        secToken: 'SEC-V1-C1-35E2A7',
        cardType: '二维码点评卡',
        cardName: '互助友爱点评卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '团结友爱与互助品行',
        fixedItem: '乐于助人',
        score: 4,
        status: 'unused',
        recycledPendingReset: true,
        recycledBy: '王瑶',
        recycledAt: '今天 13:40',
        cycleCount: 1
      },
      {
        cardNo: 'DP2612101001100036',
        cardUid: 'UID-9F2A81C0E4110036',
        secToken: 'SEC-V1-C1-36A4B2',
        cardType: '二维码点评卡',
        cardName: '传统美德表扬卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '传统美德专项素养',
        fixedItem: '孝亲敬长',
        contentDeleted: true,
        score: 5,
        status: 'unused',
        recycledPendingReset: false,
        cycleCount: 1
      },
      {
        cardNo: 'DP2612051001100351',
        cardUid: 'UID-9F2A81C0E4138351',
        secToken: 'SEC-V1-C1-38351A',
        cardType: '二维码点评卡',
        cardName: '拾金不昧表扬卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '日常品行与诚实守信',
        fixedItem: '拾金不昧',
        score: 5,
        status: 'used',
        recycledPendingReset: false,
        cycleCount: 1,
        usedInfo: {
          studentName: '王梓豪',
          clsKey: 'c32',
          clsName: '3年级-2班',
          teacherName: '冯磊',
          dimFullText: '德育-日常品行与诚实守信',
          itemName: '拾金不昧',
          registrantRole: 'parent',
          cycleCount: 1,
          revoked: false,
          usedAt: '今天 14:20'
        }
      },
      {
        cardNo: 'DP2612051001200352',
        cardUid: 'UID-9F2A81C0E4138352',
        secToken: 'SEC-V1-C1-38352B',
        cardType: '二维码点评卡',
        cardName: '课堂朗读表扬卡',
        school: '市实验一小',
        dimKey: 'intel',
        dimName: '智育',
        secondDimName: '课堂学习与作业表现',
        fixedItem: '朗读流利',
        score: 3,
        status: 'used',
        recycledPendingReset: false,
        cycleCount: 1,
        usedInfo: {
          studentName: '林晓乐',
          clsKey: 'c32',
          clsName: '3年级-2班',
          teacherName: '王瑶',
          dimFullText: '智育-课堂学习与作业表现',
          itemName: '朗读流利',
          registrantRole: 'teacher',
          cycleCount: 1,
          revoked: false,
          usedAt: '今天 11:15'
        }
      },
      {
        cardNo: 'DP2612051001100307',
        cardUid: 'UID-9F2A81C0E4138307',
        secToken: 'SEC-V1-C1-38307V',
        cardType: '二维码点评卡',
        cardName: '文明礼仪点评卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '文明礼仪与行为习惯',
        fixedItem: '文明礼貌',
        score: 5,
        status: 'void',
        voidReason: '学校后台加作废冻结锁',
        recycledPendingReset: false,
        cycleCount: 1
      },
      {
        cardNo: 'DP2612141001100399',
        cardUid: 'UID-9F2A81C0E4138399',
        secToken: 'SEC-V1-C1-38399P',
        cardType: 'RFID 点评卡',
        cardName: '德育模范点评卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '团结友爱与互助品行',
        fixedItem: '乐于助人',
        score: 5,
        status: 'inactive',
        recycledPendingReset: false,
        cycleCount: 0
      },
      {
        cardNo: 'DP2612101007100018',
        cardUid: 'UID-8B1C220000000018',
        secToken: 'SEC-V1-C1-200218',
        cardType: '二维码点评卡',
        cardName: '二小志愿先锋卡',
        school: '市实验二小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '公民道德与志愿服务实践素养',
        fixedItem: '乐于助人',
        score: 5,
        status: 'unused',
        recycledPendingReset: false,
        cycleCount: 1
      },
      {
        cardNo: 'DP2612101008100012',
        cardUid: 'UID-7C3D330000000012',
        secToken: 'SEC-V1-C1-300312',
        cardType: '二维码点评卡',
        cardName: '红旗礼仪之星卡',
        school: '红旗小学',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '日常品行与纪律规范',
        fixedItem: '遵守纪律',
        score: 5,
        status: 'unused',
        recycledPendingReset: false,
        cycleCount: 1
      },
      {
        cardNo: 'DP2612109009100088',
        cardUid: 'UID-6E9F990000000088',
        secToken: 'SEC-V1-C1-900988',
        cardType: '二维码点评卡',
        cardName: '三小德育表扬卡',
        school: '第三实验小学',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '日常品行与纪律规范',
        fixedItem: '乐于助人',
        score: 5,
        status: 'unused',
        recycledPendingReset: false,
        cycleCount: 1
      }
    ];
  }

  function loadCards() {
    let list = readJson(CARDS_KEY, null);
    let changed = false;
    if (!Array.isArray(list) || !list.length) {
      list = seedCards();
      changed = true;
    } else {
      const seeds = seedCards();
      seeds.forEach(sc => {
        const hit = list.find(x => x.cardNo === sc.cardNo);
        if (!hit) {
          list.push(sc);
          changed = true;
        }
      });
    }
    list.forEach(c => {
      if (c && !c.schoolId) {
        c.schoolId = resolveCanonicalSchoolId(c.school || DEFAULT_SCHOOL);
        changed = true;
      }
    });
    if (changed) {
      writeJson(CARDS_KEY, list);
      writeJson(CARDS_KEY_COMPAT, list);
    }
    return list;
  }

  function saveCards(list) {
    writeJson(CARDS_KEY, list);
    writeJson(CARDS_KEY_COMPAT, list);
  }

  function getCard(cardNo) {
    if (!cardNo) return null;
    const list = loadCards();
    return list.find(c => c.cardNo === String(cardNo)) || null;
  }

  function loadCardEvals() {
    const arr = readJson(EVALS_KEY, []);
    if (!Array.isArray(arr)) return [];
    let changed = false;
    arr.forEach(ev => {
      if (ev && !ev.schoolId) {
        ev.schoolId = resolveCanonicalSchoolId(ev.school || DEFAULT_SCHOOL);
        changed = true;
      }
    });
    if (changed) writeJson(EVALS_KEY, arr);
    return arr;
  }

  function saveCardEvals(arr) {
    writeJson(EVALS_KEY, arr);
  }

  function loadUnboundKids() {
    const arr = readJson(UNBOUND_KIDS_KEY, []);
    return Array.isArray(arr) ? arr : [];
  }

  function saveUnboundKids(arr) {
    writeJson(UNBOUND_KIDS_KEY, [...new Set(arr)]);
  }

  function isKidMarkedUnbound(stuName) {
    if (!stuName) return false;
    return loadUnboundKids().includes(String(stuName));
  }

  function isKidCurrentlyBound(stuName) {
    if (!stuName) return false;
    if (isKidMarkedUnbound(stuName)) return false;
    if (typeof kidInfo !== 'undefined' && kidInfo) {
      return !!kidInfo[stuName];
    }
    return ['林晓乐', '林晓阳', '林晓宁', '林晓晴', '林晓帆'].includes(stuName);
  }

  /* ---------- 页面核心状态 ---------- */
  const regState = {
    accountId: DEFAULT_ACCOUNT_ID,
    from: 'sc-eval',
    listSchool: DEFAULT_SCHOOL,
    cardList: [], // [{ cardNo, scannedCycle, teacherName, inlineError }]
    landingError: '', // '' | 'forged' | 'inactive' | 'no-perm' | 'void' | 'content-deleted' | 'used'
    landingErrorMsg: '',
    landingCardNo: '',
    usedLandingCard: null,
    appendNotice: '',
    studentWarning: '',
    submitResult: null, // { studentName, clsName, isMakeup, succeeded: [], failed: [] }
    activeTeacherSchool: DEFAULT_SCHOOL,
    forceNonSchool: false,
    metaSim: '', // '' | 'content-deleted' | 'no-generic-item' | 'renamed'
    simPendingStu: false,
    simNoRegPerm: false,
    simNoScopedClass: false,
    simNoRecyclePerm: false,
    simRevokePermOnSubmit: false,
    simExpireMakeupOnSubmit: false,
    simUnbindBeforeSubmit: false,
    simStuChangedBeforeSubmit: false,
    simArchivedCycle: false,
    includeTeacherGradSample: false,
    cameraAuth: 'granted', // 'granted' | 'denied'
    cameraRecheckPass: true,
    resignedTeachers: [], // 提交瞬间已离职的发卡老师姓名列表
    extraScopeGrades: [],
    identity: ROLE === 'teacher' ? 'teacher' : 'parent',
    studentName: '',
    studentGirl: false,
    studentStatus: 0, // 0=在读, 1=已毕业(补登期), 2=已离校(补登期)
    studentStatusLabel: '',
    studentDiffDays: 0,
    clsKey: '',
    clsName: '',
    editingTchCardNo: '',
    treeFold: {},
    pickerStuQ: '',
    pickerTchQ: '',
    dirty: false,
    submitting: false,
    pendingColdStart: null // { cardNo, opts, accountId }
  };

  let cardScanMode = false;
  let cardScanAppend = false;
  let cardScanReturn = 'sc-eval';
  let recycleScanMode = false;
  let recycleEmptyPreview = false;
  let recycleQueue = [];
  let baseHomeScanDemo = null;
  let evalDetailReturnScreen = 'sc-eval';

  function getAccountId() {
    return regState.accountId || DEFAULT_ACCOUNT_ID;
  }

  function guideSeenKey() {
    return 'hui-project:miniapp:cardreg-guide-seen:v2:' + getAccountId() + ':' + ROLE;
  }

  function hasSeenScanGuide() {
    return !!readJson(guideSeenKey(), false);
  }

  function markScanGuideSeen() {
    writeJson(guideSeenKey(), true);
  }

  /* 清空未提交待登记清单与学生选择（用于退出登录、换号、手动切换教师/家长身份） */
  function clearUncommittedDraft(clearColdStart) {
    regState.cardList = [];
    regState.landingError = '';
    regState.landingErrorMsg = '';
    regState.landingCardNo = '';
    regState.usedLandingCard = null;
    regState.appendNotice = '';
    regState.studentWarning = '';
    regState.submitResult = null;
    regState.studentName = '';
    regState.studentGirl = false;
    regState.studentStatus = 0;
    regState.studentStatusLabel = '';
    regState.studentDiffDays = 0;
    regState.clsKey = '';
    regState.clsName = '';
    regState.editingTchCardNo = '';
    regState.dirty = false;
    if (clearColdStart) regState.pendingColdStart = null;
  }

  /* ---------- 格式化与评价项解析 ---------- */
  function formatFullDimension(card) {
    if (!card) return '--';
    let d1 = card.dimName || (DIM_META[card.dimKey] && DIM_META[card.dimKey].t) || '德育';
    let d2 = card.secondDimName || (DIM_META[card.dimKey] && DIM_META[card.dimKey].defaultSecond) || '默认分组';
    if (regState.metaSim === 'renamed') {
      if (d1 === '德育') d1 = '德育素养';
      if (d2 === '公民道德与志愿服务实践素养') d2 = '公益实践与志愿服务（已更名）';
      else if (d2 === '日常品行与纪律规范') d2 = '文明礼仪与行为规范（已更名）';
      else d2 = d2 + '（已更名）';
    }
    return `${d1}-${d2}`;
  }

  function resolveLatestItemName(rawName) {
    if (!rawName) return '';
    if (regState.metaSim === 'renamed') {
      const map = {
        '积极参与志愿服务': '积极参与校园志愿服务（已更名）',
        '乐于助人': '热心助人（已更名）',
        '遵守纪律': '遵守校园纪律（已更名）',
        '拾金不昧': '诚实守信与拾金不昧（已更名）',
        '文明礼貌': '文明有礼（已更名）',
        '热心公益志愿服务': '热心校园公益志愿（已更名）'
      };
      return map[rawName] || (rawName + '（已更名）');
    }
    return rawName;
  }

  /* 解析单张卡的表扬项：指定卡取 fixedItem；通用卡严格只读所属二级维度预设通用表扬项（缺失返回 ''） */
  function resolveCardPraiseItem(card) {
    if (!card) return '';
    if (card.fixedItem) return resolveLatestItemName(card.fixedItem);
    if (card.genericItemMissing || regState.metaSim === 'no-generic-item') return '';
    const preset = SECOND_DIM_GENERIC_MAP[card.secondDimName || ''] || '';
    return preset ? resolveLatestItemName(preset) : '';
  }

  function isCardEvalContentDeleted(card, opts) {
    if (!card) return true;
    if (opts && opts.contentDeleted) return true;
    if (card.contentDeleted) return true;
    if (!DIM_META[card.dimKey]) return true;
    if (regState.metaSim === 'content-deleted') return true;
    return false;
  }

  function isUsedCardRevoked(card) {
    if (!card || !card.usedInfo) return false;
    if (card.usedInfo.revoked) return true;
    const cyc = card.cycleCount || 1;
    const hit = loadCardEvals().find(r => r.cardNo === card.cardNo && (r.cardCycle || 1) === cyc);
    return !!(hit && hit.revoked);
  }

  function activeSchoolName() {
    if (ROLE === 'parent' && typeof curKid !== 'undefined' && typeof kidInfo !== 'undefined' && kidInfo[curKid]) {
      return kidInfo[curKid][4] || DEFAULT_SCHOOL;
    }
    return regState.activeTeacherSchool || DEFAULT_SCHOOL;
  }

  function firstUnusedCard(schoolName) {
    const sch = schoolName || activeSchoolName() || DEFAULT_SCHOOL;
    const queued = new Set(regState.cardList.map(x => x.cardNo));
    const list = loadCards();
    return list.find(c => c.school === sch && c.status === 'unused' && !c.contentDeleted && !c.genericItemMissing && !queued.has(c.cardNo))
      || list.find(c => c.school === sch && c.status === 'unused' && !c.contentDeleted && !c.genericItemMissing)
      || list[0];
  }

  /* ---------- 双身份严格隔离与功能权限核验 ---------- */
  function hasCardRegFeaturePerm() {
    if (regState.simNoRegPerm) return false;
    if (ROLE === 'teacher' && getTeacherScopedClasses().length === 0) return false;
    return true;
  }

  function hasCardRecycleFeaturePerm() {
    if (ROLE !== 'teacher') return false;
    return !regState.simNoRecyclePerm;
  }

  function syncFeaturePermButtons() {
    const regBtn = document.getElementById('eval-cardreg-btn');
    if (regBtn) {
      const ok = hasCardRegFeaturePerm();
      regBtn.classList.toggle('cr-entry-disabled', !ok);
      regBtn.setAttribute('aria-disabled', ok ? 'false' : 'true');
    }
    const rcyBtn = document.getElementById('eval-cardrecycle-btn');
    if (rcyBtn) {
      const ok = hasCardRecycleFeaturePerm();
      rcyBtn.classList.toggle('cr-entry-disabled', !ok);
      rcyBtn.setAttribute('aria-disabled', ok ? 'false' : 'true');
    }
  }

  function clsKeyOfName(clsName) {
    const m = String(clsName || '').match(/^(\d+)年级-(\d+)班$/);
    return m ? `c${m[1]}${m[2]}` : 'c32';
  }

  /* 当前单一身份在指定卡片学校是否有登记权（绝不跨端回退另一身份！） */
  function checkSingleRoleSchoolAccess(schoolName, opts) {
    if ((opts && opts.nonSchool) || regState.forceNonSchool) {
      return { allowed: false, kids: [] };
    }
    if (!hasCardRegFeaturePerm()) {
      return { allowed: false, kids: [] };
    }
    if (ROLE === 'teacher') {
      /* 教师端：仅核验当前登录教师在当前激活学校（市实验一小）的在职教师身份与可点评班级 */
      const curTchSchool = regState.activeTeacherSchool || DEFAULT_SCHOOL;
      const isActiveTchHere = (schoolName === curTchSchool) && (schoolName === '市实验一小' || schoolName === '红旗小学');
      const hasClasses = getTeacherScopedClasses().length > 0;
      return { allowed: isActiveTchHere && hasClasses, kids: [] };
    }
    /* 家长端：仅核验当前家长账号在该校已正式绑定成功且未解绑的孩子（不含教师身份名册） */
    const kids = getParentBoundKidsAtSchool(schoolName);
    return { allowed: kids.length > 0, kids };
  }

  function getParentBoundKidsAtSchool(schoolName) {
    const rawList = [];
    if (typeof kidInfo !== 'undefined' && kidInfo) {
      Object.entries(kidInfo).forEach(([name, info]) => {
        if (!isKidCurrentlyBound(name)) return;
        const sch = info[4] || DEFAULT_SCHOOL;
        if (sch !== schoolName) return;
        rawList.push({
          name,
          rawCls: String(info[1] || ''),
          statusFlag: Number(info[2]) || 0,
          girl: String(info[3] || '').includes('girl')
        });
      });
    } else if (schoolName === '市实验一小') {
      [
        { name: '林晓乐', rawCls: '3年级-2班', statusFlag: 0, girl: false },
        { name: '林晓阳', rawCls: '1年级-1班', statusFlag: 0, girl: false },
        { name: '林晓晴', rawCls: '6年级-1班 · 2026年6月毕业', statusFlag: 1, girl: true },
        { name: '林晓帆', rawCls: '4年级-4班 · 2025年11月离校', statusFlag: 2, girl: false }
      ].forEach(k => { if (isKidCurrentlyBound(k.name)) rawList.push(k); });
    } else if (schoolName === '市实验二小') {
      if (isKidCurrentlyBound('林晓宁')) {
        rawList.push({ name: '林晓宁', rawCls: '2年级-3班', statusFlag: 0, girl: true });
      }
    }

    return rawList.map(k => {
      const baseCls = k.rawCls.split(' · ')[0] || '3年级-2班';
      const meta = KID_GRAD_META[k.name];
      let diffDays = 0;
      let statusLabel = '在读';
      let expiredMakeup = false;
      let isMakeup = false;
      if (k.statusFlag === 1 || k.statusFlag === 2) {
        const stType = meta ? meta.statusType : (k.statusFlag === 1 ? '毕业' : '离校');
        const chgDate = meta ? meta.changeDate : (k.statusFlag === 1 ? '2026-06-30' : '2025-11-15');
        diffDays = calcStatusDiffDays(chgDate);
        if (diffDays >= 0 && diffDays <= 30) {
          isMakeup = true;
          statusLabel = stType === '毕业' ? '已毕业（补登期）' : '已离校（补登期）';
        } else {
          expiredMakeup = true;
          statusLabel = '已毕业/离校超 30 天补登期，不可继续登记';
        }
      }
      return {
        name: k.name,
        clsName: meta ? meta.origCls : baseCls,
        clsKey: meta ? meta.origClsKey : clsKeyOfName(baseCls),
        statusFlag: k.statusFlag,
        statusLabel,
        diffDays,
        isMakeup,
        expiredMakeup,
        girl: k.girl
      };
    });
  }

  /* ---------- 样式注入（100% 运行于 .phone 390×844 原生容器内，绝不改动壳层尺寸） ---------- */
  function injectStyles() {
    if (document.getElementById('zxh-cardreg-style')) return;
    const st = document.createElement('style');
    st.id = 'zxh-cardreg-style';
    st.textContent = `
      .cr-entry-disabled{opacity:.42!important;filter:grayscale(.85)}
      #sc-cardreg.show{display:flex!important;flex-direction:column!important;height:100%!important;overflow:hidden!important}
      #sc-cardreg .body,#sc-cardreg .scr{flex:1!important;min-height:0!important;overflow:hidden!important;padding:0!important;display:flex!important;flex-direction:column!important}
      #sc-cardreg #cardreg-root{flex:1!important;min-height:0!important;padding:0!important;margin:0!important;display:flex!important;flex-direction:column!important;overflow:hidden!important}
      #sc-cardreg .cr-scroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;padding:12px 14px 16px}
      #sc-cardreg .cr-scroll::-webkit-scrollbar{display:none}
      #sc-cardreg .cr-foot{flex:none;background:#fff;padding:10px 14px calc(14px + env(safe-area-inset-bottom,0px));box-shadow:0 -1px 0 #EAEDF2}
      #sc-cardreg .cr-foot-meta{display:flex;align-items:center;justify-content:space-between;font-size:12.5px;color:var(--ink-2);margin-bottom:8px}
      #sc-cardreg .cr-foot-btn{width:100%;height:42px;border-radius:21px;display:inline-flex;align-items:center;justify-content:center;font-size:15px;font-weight:600}
      #sc-cardreg .cr-card{padding:2px 15px;margin-bottom:11px}
      #sc-cardreg .cr-row{display:flex;align-items:center;min-height:45px;padding:9px 0;border-bottom:1px solid #F0F3F7;font-size:13.5px;line-height:1.45}
      #sc-cardreg .cr-row.multiline{align-items:flex-start}
      #sc-cardreg .cr-row:last-child{border-bottom:none}
      #sc-cardreg .cr-row.tap{cursor:pointer}
      #sc-cardreg .cr-row.tap:active{opacity:.72}
      #sc-cardreg .cr-lb{width:80px;color:var(--ink-2);flex-shrink:0;font-weight:500}
      #sc-cardreg .cr-val{flex:1;min-width:0;color:var(--ink);font-weight:500;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      #sc-cardreg .cr-val.wrap{display:block;white-space:normal;word-break:break-word;line-height:1.5}
      #sc-cardreg .cr-val.ph{color:var(--ink-3);font-weight:400}
      #sc-cardreg .cr-arr{margin-left:auto;color:#B6C0CE;font-size:17px;line-height:1;padding-left:4px;flex-shrink:0}
      #sc-cardreg .cr-warn-banner{display:flex;align-items:center;gap:8px;padding:10px 13px;margin-bottom:10px;border-radius:12px;background:#FFF4F0;border:1px solid #FFD8CC;color:#D94826;font-size:12.5px;font-weight:600;line-height:1.45}
      #sc-cardreg .cr-warn-ic{width:18px;height:18px;border-radius:50%;background:#E85A34;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11.5px;font-weight:700;flex-shrink:0}
      #sc-cardreg .cr-sec-bar{display:flex;align-items:center;justify-content:space-between;margin:4px 2px 8px;font-size:13px;color:var(--ink-2);font-weight:600}
      #sc-cardreg .cr-add-btn{border:1px solid var(--navy);background:#EFF5FF;color:var(--navy);border-radius:14px;padding:4px 11px;font-size:12px;font-weight:600;cursor:pointer}
      #sc-cardreg .cr-item-card{padding:12px 14px;margin-bottom:10px;border:1px solid transparent}
      #sc-cardreg .cr-item-card.has-err{border-color:#F5A396;background:#FFFCFB}
      #sc-cardreg .cr-item-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:8px;border-bottom:1px dashed #EBF0F6}
      #sc-cardreg .cr-item-nm{font-size:14px;font-weight:700;color:var(--ink);display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      #sc-cardreg .cr-item-rm{border:none;background:#F4F6FA;color:var(--ink-2);border-radius:10px;padding:3px 9px;font-size:11.5px;cursor:pointer;flex-shrink:0}
      #sc-cardreg .cr-item-kv{display:flex;align-items:flex-start;padding:5px 0;font-size:12.5px;line-height:1.45}
      #sc-cardreg .cr-item-kv .k{width:68px;color:var(--ink-3);flex-shrink:0}
      #sc-cardreg .cr-item-kv .v{flex:1;min-width:0;color:var(--ink);font-weight:500;word-break:break-word}
      #sc-cardreg .cr-inline-err{margin-top:7px;padding:6px 10px;border-radius:8px;background:#FFF1EE;color:#D9381E;font-size:12px;font-weight:600}
      #sc-cardreg .cr-sum-box{background:#fff;border-radius:14px;padding:12px 14px;margin-top:12px;box-shadow:0 2px 10px rgba(24,52,98,.06)}
      #sc-cardreg .cr-empty-wrap{padding:56px 16px 28px;text-align:center}
      #sc-cardreg .cr-empty-ic{width:64px;height:64px;border-radius:20px;background:#EAF2FD;color:var(--navy);display:flex;align-items:center;justify-content:center;margin:0 auto 14px}
      .cr-sheet-search{width:100%;height:36px;border-radius:18px;border:1px solid #E3E8F0;background:#fff;padding:0 14px;font-size:13px;outline:none;margin:0}
      .cr-sheet-search:focus{border-color:var(--navy)}
      .cr-pick-list{max-height:46vh;overflow-y:auto;margin:0 -4px;padding:0 4px}
      .cr-pick-row{display:flex;align-items:center;gap:11px;padding:11px 6px;border-bottom:1px solid #F1F4F8;cursor:pointer}
      .cr-pick-row:last-child{border-bottom:none}
      .cr-pick-row:active{background:#F7FAFF}
      .cr-pick-row.disabled{opacity:.46;cursor:not-allowed;background:#FAFBFD}
      .cr-pick-av{width:36px;height:36px;border-radius:50%;background:#EAF3FF;color:var(--navy);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13.5px;flex-shrink:0}
      .cr-pick-av.girl{background:#FFEFF4;color:#E85B88}
      .cr-pick-chk{margin-left:auto;color:var(--navy);font-weight:700;font-size:15px}
      .cr-sm-wrap{background:#F4F6FA;border-radius:14px;padding:10px;max-height:50vh;overflow-y:auto;margin-top:10px}
      .cr-sm-wrap .sm-grade{background:#fff;border-radius:14px;margin-bottom:10px;overflow:hidden;box-shadow:0 1px 4px rgba(30,70,130,.05)}
      .cr-sm-wrap .sm-grade:last-child{margin-bottom:0}
      .cr-sm-wrap .sm-grade-hd{display:flex;align-items:center;gap:8px;padding:12px 14px;cursor:pointer;user-select:none}
      .cr-sm-wrap .sm-grade-hd .arr{color:var(--ink-3);transition:transform .24s ease;font-size:10px;margin-left:auto}
      .cr-sm-wrap .sm-grade-hd .cnt{font-size:12px;color:var(--ink-3);font-variant-numeric:tabular-nums}
      .cr-sm-wrap .sm-grade.collapsed .sm-grade-hd .arr{transform:rotate(-90deg)}
      .cr-sm-wrap .sm-grade.collapsed .sm-grade-bd{display:none}
      .cr-sm-wrap .sm-cls-hd{display:flex;align-items:center;gap:8px;padding:10px 14px 10px 26px;cursor:pointer;user-select:none;border-top:1px solid #F5F6FA}
      .cr-sm-wrap .sm-cls-hd .arr{color:var(--ink-3);transition:transform .24s ease;font-size:10px;margin-left:auto}
      .cr-sm-wrap .sm-cls-hd .cnt{font-size:12px;color:var(--ink-3);font-variant-numeric:tabular-nums}
      .cr-sm-wrap .sm-cls.collapsed .sm-cls-hd .arr{transform:rotate(-90deg)}
      .cr-sm-wrap .sm-cls.collapsed .sm-cls-bd{display:none}
      .cr-sm-wrap .stu{display:flex;align-items:center;gap:10px;padding:10px 12px 10px 36px;border-top:1px solid #F5F6FA;cursor:pointer}
      .cr-sm-wrap .stu:active{background:#F7FAFF}
      .cr-sm-wrap .stu.disabled{opacity:.46;cursor:not-allowed;background:#FAFBFD}
      .cr-sm-wrap .sm-gen{display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:50%;color:#fff;font-size:9px;font-weight:600;margin-left:5px;vertical-align:middle;line-height:1}
      .cr-sm-wrap .sm-gen.male{background:#4A90D9}
      .cr-sm-wrap .sm-gen.female{background:#F06292}
      #sc-cardrecycle .rcy-card{padding:14px 15px 12px;margin-bottom:11px}
      #sc-cardrecycle .rcy-hd{display:flex;align-items:center;gap:10px}
      #sc-cardrecycle .rcy-ic{width:36px;height:36px;border-radius:11px;background:linear-gradient(150deg,#EEF5FF,#E1EEFF);color:var(--navy);display:flex;align-items:center;justify-content:center;flex-shrink:0}
      #sc-cardrecycle .rcy-meta{flex:1;min-width:0}
      #sc-cardrecycle .rcy-title{font-size:14.5px;font-weight:700;color:var(--ink);line-height:1.35}
      #sc-cardrecycle .rcy-no{font-size:12px;color:var(--ink-3);margin-top:3px;font-variant-numeric:tabular-nums}
      #sc-cardrecycle .rcy-badge{flex-shrink:0;padding:4px 10px;border-radius:999px;background:#FFF5E6;color:#D47A08;font-size:11.5px;font-weight:600;line-height:1.2}
      #sc-cardrecycle .rcy-badge.done{background:#EBF8F5;color:var(--teal)}
      #sc-cardrecycle .rcy-box{background:#F6F8FC;border-radius:10px;padding:9px 12px;margin-top:10px}
      #sc-cardrecycle .rcy-box .kv{padding:4px 0;font-size:12.5px;line-height:1.45}
      #sc-cardrecycle .rcy-box .kv .k{width:76px;color:var(--ink-3)}
      #sc-cardrecycle .rcy-box .kv .v{color:var(--ink);font-weight:500}
      #sc-cardrecycle .rcy-ft{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;padding-top:10px;border-top:1px solid #F0F3F7;font-size:12px}
      #sc-cardrecycle .rcy-op{display:inline-flex;align-items:center;gap:6px;color:var(--ink-2);font-weight:500}
      #sc-cardrecycle .rcy-av{width:21px;height:21px;border-radius:50%;background:#EAF3FF;color:var(--navy);display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:700}
      #sc-cardrecycle .rcy-tm{display:inline-flex;align-items:center;gap:4px;color:var(--ink-3);font-variant-numeric:tabular-nums}
      #rcy-scan-tray{position:absolute;left:12px;right:12px;bottom:16px;z-index:12;background:rgba(255,255,255,.97);border-radius:16px;padding:12px 14px;box-shadow:0 10px 28px rgba(14,24,42,.28);backdrop-filter:blur(8px);display:none;color:var(--ink)}
      #rcy-scan-tray.show{display:block}
      #rcy-scan-tray .rt-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
      #rcy-scan-tray .rt-hd b{font-size:13.5px;color:var(--ink)}
      #rcy-scan-tray .rt-hd span{font-size:11.5px;color:var(--ink-3)}
      #rcy-scan-tray .rt-list{max-height:124px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;margin-bottom:10px}
      #rcy-scan-tray .rt-item{display:flex;align-items:center;gap:7px;padding:7px 10px;border-radius:10px;background:#F4F7FC;font-size:12px}
      #rcy-scan-tray .rt-item .no{font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums}
      #rcy-scan-tray .rt-item .nm{color:var(--ink-2);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      #rcy-scan-tray .rt-rm{border:none;background:none;color:var(--ink-3);font-size:14px;cursor:pointer;padding:0 2px;line-height:1}
      #rcy-scan-tray .rt-btns{display:flex;gap:8px}
    `;
    document.head.appendChild(st);
  }

  /* ---------- 半屏、弹窗与相机授权引导 ---------- */
  function openHalfSheet(html) {
    if (typeof window.sheet === 'function') window.sheet(html);
    else if (typeof window.showSheet === 'function') window.showSheet(html);
    else {
      const s = document.getElementById('sheet'), m = document.getElementById('mask');
      if (s && m) { s.innerHTML = html; m.classList.add('show'); }
    }
  }

  function closeHalfSheet() {
    if (typeof window.closeSheet === 'function') window.closeSheet();
    else document.getElementById('mask')?.classList.remove('show');
  }

  function showToast(msg) {
    if (typeof window.toast === 'function') window.toast(msg);
  }

  /* 统一左对齐加粗标题弹窗（挂载在 .phone 内） */
  function confirmDialog(title, bodyText, onOk, okText, cancelText, onCancel) {
    const host = document.querySelector('.phone') || document.body;
    host.querySelectorAll('.modal-mask.cr-modal').forEach(x => x.remove());
    const m = document.createElement('div');
    m.className = 'modal-mask cr-modal';
    m.innerHTML = `<div class="modal-box">
      <div class="m-title" style="text-align:left;font-weight:700;padding:15px 20px 13px;border-bottom:1px solid #EEF0F4">${esc(title)}</div>
      <div class="m-body" style="padding:18px 20px 20px;line-height:1.65">${esc(bodyText)}</div>
      <div class="m-btns">
        <button type="button" class="m-cancel">${esc(cancelText || '取消')}</button>
        <button type="button" class="m-ok" style="color:var(--navy);font-weight:600">${esc(okText || '确认')}</button>
      </div>
    </div>`;
    host.appendChild(m);
    void m.offsetHeight;
    requestAnimationFrame(() => m.classList.add('show'));
    const close = cb => {
      m.classList.remove('show');
      setTimeout(() => { m.remove(); if (cb) cb(); }, 180);
    };
    m.querySelector('.m-cancel').onclick = () => close(onCancel);
    m.querySelector('.m-ok').onclick = () => close(onOk);
  }

  /* 相机未授权引导弹窗：提供「返回」与「去设置」（点去设置复查通过自动进入扫码页；复查未开或点返回退回原入口页） */
  function ensureCameraAuthorized(originScreen, onAuthorized) {
    const backTarget = originScreen || (typeof curScreen !== 'undefined' ? curScreen : 'sc-home');
    if (regState.cameraAuth !== 'denied') {
      onAuthorized();
      return true;
    }
    confirmDialog(
      '相机权限未开启',
      '请允许使用相机后扫码',
      () => {
        /* 模拟前往系统/微信设置返回后自动复查相机授权 */
        if (regState.cameraRecheckPass) {
          regState.cameraAuth = 'granted';
          showToast('已开启相机权限，正在进入扫码');
          onAuthorized();
        } else {
          showToast('相机权限仍未开启');
          if (typeof curScreen !== 'undefined' && curScreen !== backTarget) {
            window.go(backTarget);
          }
        }
      },
      '去设置',
      '返回',
      () => {
        if (typeof curScreen !== 'undefined' && curScreen !== backTarget) {
          window.go(backTarget);
        }
      }
    );
    return false;
  }

  /* ---------- 教师职务范围与班级学生树（含毕业/离校 ≤30天补登期 与 >30天置灰） ---------- */
  function getTeacherScopedClasses() {
    if (regState.simNoScopedClass || regState.simNoRegPerm) return [];
    const map = new Map();
    try {
      if (typeof epClsAll === 'function') {
        epClsAll().forEach(c => map.set(c.k, { k: c.k, g: c.g, n: c.n, full: c.full, head: !!c.head }));
      }
    } catch {}
    if (Array.isArray(regState.extraScopeGrades) && regState.extraScopeGrades.length && typeof SCHOOL_CLS !== 'undefined') {
      SCHOOL_CLS.forEach(c => {
        if (regState.extraScopeGrades.includes(c.g) && !map.has(c.k)) {
          map.set(c.k, { k: c.k, g: c.g, n: c.n, full: c.full, head: false });
        }
      });
    }
    if (!map.size) {
      [
        { k: 'c31', g: 3, n: 1, full: '3年级-1班', head: false },
        { k: 'c32', g: 3, n: 2, full: '3年级-2班', head: true },
        { k: 'c33', g: 3, n: 3, full: '3年级-3班', head: false }
      ].forEach(c => map.set(c.k, c));
    }
    return [...map.values()].sort((a, b) => (a.g - b.g) || (a.n - b.n));
  }

  function describeTeacherDutyScope() {
    const cls = getTeacherScopedClasses();
    if (!cls.length) return '当前职务无可点评班级';
    if (regState.extraScopeGrades.includes(2)) {
      return `班主任 + 任课老师 + 2年级组长并集（共 ${cls.length} 个班）`;
    }
    return `班主任班级 + 任教班级并集（共 ${cls.length} 个班）`;
  }

  function buildTeacherStudentRecord(name, girl, clsKey, clsName, statusType, changeDate) {
    if (!statusType) {
      return {
        name,
        girl: !!girl,
        clsKey,
        clsName,
        statusFlag: 0,
        statusLabel: '',
        diffDays: 0,
        isMakeup: false,
        expiredMakeup: false
      };
    }
    const diffDays = calcStatusDiffDays(changeDate || DEMO_DATE);
    const flag = statusType === '毕业' ? 1 : 2;
    if (diffDays >= 0 && diffDays <= 30) {
      return {
        name,
        girl: !!girl,
        clsKey,
        clsName,
        statusFlag: flag,
        statusLabel: statusType === '毕业' ? '已毕业（补登期）' : '已离校（补登期）',
        diffDays,
        isMakeup: true,
        expiredMakeup: false
      };
    }
    return {
      name,
      girl: !!girl,
      clsKey,
      clsName,
      statusFlag: flag,
      statusLabel: '已毕业/离校超 30 天补登期，不可继续登记',
      diffDays,
      isMakeup: false,
      expiredMakeup: true
    };
  }

  function getRosterStudentsOfClass(clsKey, clsFull) {
    const out = [];
    const seen = new Set();
    try {
      if (typeof attcGenStudents === 'function') {
        const raw = attcGenStudents(clsFull) || [];
        raw.forEach(s => {
          const gone = (typeof STU_GONE !== 'undefined' && STU_GONE) ? STU_GONE[s.n] : null;
          if (gone && gone.t === '删除') return;
          seen.add(s.n);
          if (gone && (gone.t === '毕业' || gone.t === '离校')) {
            const chg = gone.from || (/^\d{4}-\d{2}-\d{2}$/.test(String(gone.v || '')) ? gone.v : DEMO_DATE);
            out.push(buildTeacherStudentRecord(s.n, s.gen === 'girl', clsKey, clsFull, gone.t, chg));
          } else {
            out.push(buildTeacherStudentRecord(s.n, s.gen === 'girl', clsKey, clsFull, '', ''));
          }
        });
      }
      if (typeof STU_GONE !== 'undefined' && STU_GONE) {
        Object.entries(STU_GONE).forEach(([nm, info]) => {
          if (!seen.has(nm) && info && info.cls === clsFull && (info.t === '毕业' || info.t === '离校')) {
            seen.add(nm);
            const girl = typeof window.tevGirl === 'function' ? window.tevGirl(nm) : false;
            const chg = info.from || (/^\d{4}-\d{2}-\d{2}$/.test(String(info.v || '')) ? info.v : DEMO_DATE);
            out.push(buildTeacherStudentRecord(nm, girl, clsKey, clsFull, info.t, chg));
          }
        });
      }
    } catch {}
    if (!out.length) {
      [
        ['高子墨', false], ['李沐宸', false], ['林晓乐', false], ['王一彤', true],
        ['王梓豪', false], ['吴一诺', true], ['徐若曦', true], ['杨梓冉', true]
      ].forEach(([nm, girl]) => {
        seen.add(nm);
        out.push(buildTeacherStudentRecord(nm, girl, clsKey, clsFull, '', ''));
      });
    }
    /* 注入内置毕业 / 离校补登期与超 30 天拦截样例，无需先去学生管理改数据即可直接体验 */
    TEACHER_BUILTIN_GONE_SAMPLES.forEach(sp => {
      if (sp.onlyWhenGradSample && !regState.includeTeacherGradSample) return;
      if (sp.clsKey === clsKey && !seen.has(sp.name)) {
        seen.add(sp.name);
        out.push(buildTeacherStudentRecord(sp.name, sp.girl, sp.clsKey, sp.origDisplayCls || sp.clsName, sp.statusType, sp.changeDate));
      }
    });

    const coll = (typeof stuColl !== 'undefined' && stuColl) ? stuColl : new Intl.Collator('zh-Hans-CN');
    /* 在读与补登期内排前，超30天置灰沉底 */
    out.sort((a, b) => (Number(a.expiredMakeup) - Number(b.expiredMakeup)) || coll.compare(a.name, b.name));
    return out;
  }

  function getActiveTeachers(schoolName) {
    let list = [];
    if (schoolName === '市实验二小') {
      list = [
        { id: 'ex1', name: '赵慧敏', gender: '女', isMe: false, tag: '班主任' },
        { id: 'ex2', name: '周建华', gender: '男', isMe: false, tag: '任课教师' },
        { id: 'ex3', name: '孙晓雯', gender: '女', isMe: false, tag: '德育主任' }
      ];
    } else if (schoolName === '红旗小学') {
      list = [
        { id: 'hq1', name: '王瑶', gender: '女', isMe: true, tag: '班主任' },
        { id: 'hq2', name: '陈明远', gender: '男', isMe: false, tag: '任课教师' },
        { id: 'hq3', name: '林芳', gender: '女', isMe: false, tag: '班主任' }
      ];
    } else {
      try {
        if (typeof DS !== 'undefined' && DS && Array.isArray(DS.teachers)) {
          list = DS.teachers.filter(t => t.st === 'on').map(t => {
            const hrCls = (DS.classes || []).filter(c => c.head === t.id || (c.dep || []).includes(t.id)).map(c => c.c);
            const subCls = (DS.classes || []).filter(c => (c.sub || []).includes(t.id) && !hrCls.includes(c.c)).map(c => c.c);
            const tag = t.mainPosition || t.pos || (hrCls.length ? '班主任' : (subCls.length ? '任课教师' : '本校教师'));
            return { id: t.id, name: t.n, gender: t.g, isMe: t.n === '王瑶', tag };
          });
        }
      } catch {}
      if (!list.length) {
        list = [
          { id: 't26', name: '王瑶', gender: '女', isMe: true, tag: '班主任' },
          { id: 't10', name: '冯磊', gender: '男', isMe: false, tag: '任课教师' },
          { id: 't6', name: '王丽', gender: '女', isMe: false, tag: '任课教师' },
          { id: 't18', name: '李航', gender: '男', isMe: false, tag: '班主任' },
          { id: 't8', name: '郑凯', gender: '男', isMe: false, tag: '班主任' },
          { id: 't5', name: '孙海', gender: '男', isMe: false, tag: '班主任' }
        ];
      }
    }
    /* 过滤已离职老师；教师端固定将当前登录教师置顶并标「本人」 */
    list = list.filter(t => !regState.resignedTeachers.includes(t.name));
    list.sort((a, b) => ((ROLE === 'teacher' ? (b.isMe - a.isMe) : 0)) || a.name.localeCompare(b.name, 'zh-CN'));
    return list;
  }

  function isTeacherCurrentlyActive(tchName, schoolName) {
    if (!tchName || tchName === '--') return true;
    if (regState.resignedTeachers.includes(tchName)) return false;
    return getActiveTeachers(schoolName).some(t => t.name === tchName);
  }

  /* ---------- 点评卡回收（教师端 v0.5：三态可回收 + 严禁改状态/清积分/加轮次 + 待学校清点重置） ---------- */
  function seedRecycleLogs() {
    return [
      {
        id: 'rcy-seed-0',
        schoolId: 'sc-sy1x',
        school: '市实验一小',
        cardNo: 'DP2612101001100035',
        cardName: '互助友爱点评卡',
        cardType: '二维码点评卡',
        dimFullText: '德育-团结友爱与互助品行',
        itemName: '乐于助人',
        score: 4,
        snapshotCardStatus: '待使用',
        resetDone: false,
        resetStatus: 'PENDING_RESET',
        statusText: '待学校清点重置',
        cycleCount: 1,
        operator: '王瑶',
        timeText: '今天 13:40'
      },
      {
        id: 'rcy-seed-1',
        schoolId: 'sc-sy1x',
        school: '市实验一小',
        cardNo: 'DP2612051001100210',
        cardName: '志愿服务表扬卡',
        cardType: '二维码点评卡',
        dimFullText: '德育-公民道德与志愿服务实践素养',
        itemName: '积极参与志愿服务',
        score: 5,
        snapshotCardStatus: '已使用',
        resetDone: false,
        resetStatus: 'PENDING_RESET',
        statusText: '待学校清点重置',
        cycleCount: 1,
        operator: '王瑶',
        timeText: '今天 10:20'
      },
      {
        id: 'rcy-seed-2',
        schoolId: 'sc-sy1x',
        school: '市实验一小',
        cardNo: 'DP2612051001100196',
        cardName: '德育通用表扬卡',
        cardType: 'RFID 点评卡',
        dimFullText: '德育-日常品行与纪律规范',
        itemName: '遵守纪律',
        score: 3,
        snapshotCardStatus: '已使用',
        resetDone: true,
        resetStatus: 'RESET_DONE',
        statusText: '学校已清点重置',
        cycleCount: 1,
        operator: '周文',
        timeText: '7月5日 16:45'
      }
    ];
  }

  function loadRecycleLogs() {
    let arr = readJson(RECYCLE_LOGS_KEY, null);
    let changed = false;
    if (!Array.isArray(arr)) {
      arr = seedRecycleLogs();
      changed = true;
    } else {
      arr.forEach(it => {
        if (!it) return;
        if (!it.schoolId) {
          it.schoolId = resolveCanonicalSchoolId(it.school || DEFAULT_SCHOOL);
          it.school = it.school || DEFAULT_SCHOOL;
          changed = true;
        }
        if (it.cardNo === 'DP2612051001100196' && it.id === 'rcy-seed-2' && !it.resetDone) {
          it.resetDone = true;
          it.resetStatus = 'RESET_DONE';
          it.statusText = '学校已清点重置';
          changed = true;
        }
        if ((it.resetDone || it.resetStatus === 'RESET_DONE') && it.statusText !== '学校已清点重置') {
          it.statusText = '学校已清点重置';
          it.resetDone = true;
          it.resetStatus = 'RESET_DONE';
          changed = true;
        }
      });
    }
    if (changed) writeJson(RECYCLE_LOGS_KEY, arr);
    return arr;
  }

  function saveRecycleLogs(arr) {
    writeJson(RECYCLE_LOGS_KEY, arr);
  }

  function cardStatusCn(st) {
    if (st === 'unused') return '待使用';
    if (st === 'used') return '已使用';
    if (st === 'void') return '已作废';
    return '暂不可用';
  }

  function renderCardRecycle() {
    const root = document.getElementById('cardrecycle-root');
    if (!root) return;
    syncFeaturePermButtons();

    if (!hasCardRecycleFeaturePerm()) {
      root.innerHTML = `<div class="nocls-empty">
        <div class="ic"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></div>
        <b>暂无访问权限</b>
        <p>当前教师账号暂无点评卡回收权限</p>
        <button type="button" class="btn ghost" style="margin-top:14px;padding:8px 26px;border-radius:18px" onclick="go('sc-eval')">返回</button>
      </div>`;
      return;
    }

    const curSchId = resolveCanonicalSchoolId(activeSchoolName() || DEFAULT_SCHOOL);
    const logs = recycleEmptyPreview
      ? []
      : loadRecycleLogs().filter(it => {
          if (it.schoolId && resolveCanonicalSchoolId(it.schoolId) !== curSchId) return false;
          const isDone = Boolean(it.resetDone || it.resetStatus === 'RESET_DONE' || String(it.statusText || '').includes('已清点'));
          return !isDone;
        });
    if (!logs.length) {
      root.innerHTML = `<div class="nocls-empty">
        <div class="ic"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg></div>
        <b>暂无点评卡回收记录</b>
        <p>点击下方「扫码回收」扫描本校待使用、已使用或已作废点评卡完成回收登记</p>
      </div>`;
      return;
    }
    const cardSvg = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.2"/><path d="M7 9.5h4.5M7 13.5h3"/><path d="M15.8 9l.7 1.4 1.5.2-1.1 1.1.3 1.5-1.4-.7-1.4.7.3-1.5-1.1-1.1 1.5-.2z"/></svg>';
    const clockSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
    root.innerHTML = logs.map(it => {
      const op = it.operator || '王瑶';
      const isDone = Boolean(it.resetDone || it.resetStatus === 'RESET_DONE' || String(it.statusText || '').includes('已清点'));
      const stTxt = isDone ? '学校已清点重置' : (it.statusText || '待学校清点重置');
      const snapSt = it.snapshotCardStatus || '已使用';
      return `
      <div class="card rcy-card">
        <div class="rcy-hd">
          <div class="rcy-ic">${cardSvg}</div>
          <div class="rcy-meta">
            <div class="rcy-title">${esc(it.cardName || '德育点评卡')}</div>
            <div class="rcy-no">卡号 ${esc(it.cardNo)}</div>
          </div>
          <span class="rcy-badge${isDone ? ' done' : ''}">${esc(stTxt)}</span>
        </div>
        <div class="rcy-box">
          <div class="kv"><span class="k">回收时状态</span><span class="v">${esc(snapSt)}</span></div>
          <div class="kv"><span class="k">指标维度</span><span class="v" style="white-space:normal;word-break:break-word">${esc(it.dimFullText || '--')}</span></div>
          <div class="kv"><span class="k">点评项目</span><span class="v">${esc(it.itemName || '--')}</span></div>
          <div class="kv"><span class="k">面值</span><span class="v"><b style="color:#F79A2E">+${esc(it.score)}</b> <span style="color:#FFC53D">★</span></span></div>
        </div>
        <div class="rcy-ft">
          <span class="rcy-op"><span class="rcy-av">${esc(op.slice(0, 1))}</span>回收人：${esc(op)}</span>
          <span class="rcy-tm">${clockSvg}<span>${esc(it.timeText)}</span></span>
        </div>
      </div>`;
    }).join('');
  }

  function ensureRecycleScanTray() {
    const scScan = document.getElementById('sc-scan');
    if (!scScan) return null;
    let tray = document.getElementById('rcy-scan-tray');
    if (!tray) {
      tray = document.createElement('div');
      tray.id = 'rcy-scan-tray';
      tray.addEventListener('click', e => e.stopPropagation());
      scScan.appendChild(tray);
    }
    return tray;
  }

  function hideRecycleScanTray() {
    const tray = document.getElementById('rcy-scan-tray');
    if (tray) tray.classList.remove('show');
  }

  function renderRecycleScanTray() {
    const tray = ensureRecycleScanTray();
    if (!tray) return;
    if (!recycleScanMode) {
      tray.classList.remove('show');
      return;
    }
    tray.classList.add('show');
    const n = recycleQueue.length;
    const listHtml = n
      ? `<div class="rt-list">${recycleQueue.map(c => `
          <div class="rt-item">
            <span class="no">${esc(c.cardNo)}</span>
            <span class="nm">${esc(c.cardName)}</span>
            <span class="chip gray plain" style="font-size:10.5px;padding:1px 6px">${esc(cardStatusCn(c.status))}</span>
            <span style="color:#F79A2E;font-weight:700">+${esc(c.score)}★</span>
            <button type="button" class="rt-rm" aria-label="移除" onclick="removeRecycleQueueItem('${esc(c.cardNo)}')">✕</button>
          </div>
        `).join('')}</div>`
      : '<div style="font-size:12px;color:var(--ink-3);padding:4px 0 10px">点击取景框继续扫描本校点评卡（待使用 / 已使用 / 已作废三态均可回收）</div>';

    tray.innerHTML = `
      <div class="rt-hd">
        <b>待回收清单（已扫 ${n} 张）</b>
        <span>${n ? '可继续连扫' : '三态可回收'}</span>
      </div>
      ${listHtml}
      <div class="rt-btns">
        <button type="button" class="btn ghost" style="flex:1;padding:9px 10px;border-radius:20px;font-size:13px" onclick="cancelRecycleScan()">取消</button>
        <button type="button" class="btn pri" style="flex:2;padding:9px 10px;border-radius:20px;font-size:13px;${n ? '' : 'opacity:.45'}" onclick="confirmRecycleQueue()">${n ? `确认回收（${n}张）` : '请先扫码'}</button>
      </div>
    `;
  }

  window.removeRecycleQueueItem = function (cardNo) {
    recycleQueue = recycleQueue.filter(c => c.cardNo !== cardNo);
    renderRecycleScanTray();
  };

  window.cancelRecycleScan = function () {
    recycleScanMode = false;
    recycleQueue = [];
    hideRecycleScanTray();
    syncScanDemoByMode('home');
    renderCardRecycle();
    window.go('sc-cardrecycle');
  };

  window.openCardRecycle = function () {
    if (!hasCardRecycleFeaturePerm()) {
      showToast('暂无点评卡回收权限');
      return;
    }
    recycleScanMode = false;
    hideRecycleScanTray();
    renderCardRecycle();
    window.go('sc-cardrecycle');
  };

  window.startCardRecycleScan = function () {
    if (!hasCardRecycleFeaturePerm()) {
      showToast('暂无点评卡回收权限');
      return;
    }
    ensureCameraAuthorized('sc-cardrecycle', () => {
      cardScanMode = false;
      recycleScanMode = true;
      recycleQueue = [];
      syncScanDemoByMode('recycle');
      window.go('sc-scan');
      renderRecycleScanTray();
    });
  };

  function nextRecyclableCardNotInQueue() {
    const sch = activeSchoolName() || DEFAULT_SCHOOL;
    const queuedNos = new Set(recycleQueue.map(x => x.cardNo));
    const list = loadCards();
    return list.find(c => c.school === sch && ['used', 'unused', 'void'].includes(c.status) && !c.recycledPendingReset && !queuedNos.has(c.cardNo)) || null;
  }

  /* v0.5 回收扫码校验：放开 unused / used / void 三态可回收（含关联评价项已删卡），拦截非点评卡码、防伪失败、inactive、外校、重复与待清点未重置卡 */
  function validateRecyclableCard(card, opts) {
    opts = opts || {};
    if (!hasCardRecycleFeaturePerm()) return '暂无点评卡回收权限';
    if (opts.otherQr) return '请扫描点评卡二维码';
    if (opts.forged || !card || !card.secToken) return '二维码防伪校验未通过';
    if (card.status === 'inactive') return '该点评卡暂不可用';
    const curSchool = activeSchoolName() || DEFAULT_SCHOOL;
    if ((card.school || DEFAULT_SCHOOL) !== curSchool) return '非本校点评卡，无法回收';
    if (recycleQueue.some(x => x.cardNo === card.cardNo)) return '该卡已在清单中';
    if (card.recycledPendingReset) return '该卡已在回收清点池中，无需重复回收';
    return '';
  }

  window.scanCardIntoRecycleQueue = function (cardNo, opts) {
    opts = opts || {};
    if (opts.otherQr || opts.forged) {
      showToast(validateRecyclableCard(getCard(cardNo), opts));
      return;
    }
    const card = cardNo ? getCard(cardNo) : nextRecyclableCardNotInQueue();
    if (!card && !cardNo) {
      showToast('本校当前未回收的示例卡已全部在待回收清单中');
      return;
    }
    const err = validateRecyclableCard(card, opts);
    if (err) {
      showToast(err);
      return;
    }
    recycleQueue.push({
      cardNo: card.cardNo,
      cardName: card.cardName || '德育点评卡',
      score: Number(card.score) || 5,
      status: card.status,
      scannedCycle: card.cycleCount || 1
    });
    if (typeof curScreen === 'undefined' || curScreen !== 'sc-scan') {
      recycleScanMode = true;
      syncScanDemoByMode('recycle');
      window.go('sc-scan');
    }
    renderRecycleScanTray();
    showToast(`已扫入 ${card.cardNo}（${cardStatusCn(card.status)} · 共 ${recycleQueue.length} 张）`);
  };

  window.scanMultiCardsIntoRecycleDemo = function () {
    const sch = activeSchoolName() || DEFAULT_SCHOOL;
    /* 一次性选出「已使用 + 待使用 + 已作废」三态卡片，直观验证三态全兼容回收 */
    const all = loadCards().filter(c => c.school === sch && !c.recycledPendingReset && ['used', 'unused', 'void'].includes(c.status));
    const pickUsed = all.find(c => c.status === 'used');
    const pickUnused = all.find(c => c.status === 'unused');
    const pickVoid = all.find(c => c.status === 'void');
    const candidates = [pickUsed, pickUnused, pickVoid].filter(Boolean);
    if (!candidates.length) {
      showToast('当前无可回收卡片，请先模拟学校清点重置或重置演示数据');
      return;
    }
    recycleScanMode = true;
    recycleQueue = candidates.map(c => ({
      cardNo: c.cardNo,
      cardName: c.cardName || '德育点评卡',
      score: Number(c.score) || 5,
      status: c.status,
      scannedCycle: c.cycleCount || 1
    }));
    syncScanDemoByMode('recycle');
    if (typeof closeDemo === 'function') closeDemo();
    window.go('sc-scan');
    renderRecycleScanTray();
    showToast(`已扫入 ${recycleQueue.length} 张卡（含已使用/待使用/已作废三态）`);
  };

  /* v0.5 确认提交回收：严禁修改 card.status、严禁删除 card.usedInfo、严禁自增 cycleCount！仅置 card.recycledPendingReset = true */
  window.confirmRecycleQueue = function (opts) {
    opts = opts || {};
    if (!recycleQueue.length) {
      showToast('请先扫描需要回收的点评卡');
      return;
    }
    if (!hasCardRecycleFeaturePerm()) {
      showToast('权限已变更，请重新查看');
      return;
    }
    const batch = recycleQueue.slice();
    if (!opts.stayBeforeConfirm) {
      recycleScanMode = false;
      hideRecycleScanTray();
      syncScanDemoByMode('home');
      renderCardRecycle();
      window.go('sc-cardrecycle');
    }

    confirmDialog(
      '回收确认',
      `确认回收这 ${batch.length} 张点评卡吗？确认后将进入学校回收池。`,
      () => {
        if (!hasCardRecycleFeaturePerm()) {
          showToast('权限已变更，请重新查看');
          renderCardRecycle();
          return;
        }
        recycleScanMode = false;
        hideRecycleScanTray();
        syncScanDemoByMode('home');
        const cards = loadCards();
        const logs = loadRecycleLogs();
        const timeText = nextEvalTimeText();
        const recycledNos = [];
        const skippedReasons = [];

        batch.forEach(item => {
          const target = cards.find(c => c.cardNo === item.cardNo);
          if (!target || target.status === 'inactive') return;
          if ((target.cycleCount || 1) !== (item.scannedCycle || 1)) {
            skippedReasons.push(`${target.cardNo}：卡片已更新，请重新扫码`);
            return;
          }
          if (target.recycledPendingReset) {
            skippedReasons.push(`${target.cardNo}：该卡已在回收清点池中，无需重复回收`);
            return;
          }
          const dimFullText = formatFullDimension(target);
          const itemLabel = (target.usedInfo && target.usedInfo.itemName) || resolveCardPraiseItem(target) || (target.fixedItem || '--');
          const snapStatus = cardStatusCn(target.status);

          /* 核心红线：绝对不改 target.status，不删 target.usedInfo，不加 target.cycleCount！ */
          target.recycledPendingReset = true;
          target.recycledBy = '王瑶';
          target.recycledAt = timeText;

          recycledNos.push(target.cardNo);
          logs.unshift({
            id: 'rcy-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5),
            schoolId: resolveCanonicalSchoolId(target.schoolId || target.school || activeSchoolName() || DEFAULT_SCHOOL),
            school: target.school || activeSchoolName() || DEFAULT_SCHOOL,
            cardNo: target.cardNo,
            cardName: target.cardName || '德育点评卡',
            cardType: target.cardType || '二维码点评卡',
            dimFullText,
            itemName: itemLabel,
            score: Number(target.score) || 5,
            snapshotCardStatus: snapStatus,
            resetDone: false,
            resetStatus: 'PENDING_RESET',
            statusText: '待学校清点重置',
            cycleCount: target.cycleCount || 1,
            operator: '王瑶',
            timeText
          });
        });

        saveCards(cards);
        saveRecycleLogs(logs);
        recycleQueue = [];
        recycleEmptyPreview = false;

        try {
          if (recycledNos.length) {
            window.MiniappStateHub?.log(
              '素质评价',
              '点评卡回收（待清点）',
              `提交回收 ${recycledNos.length} 张（${recycledNos.join('、')}），生成待学校清点重置记录，原卡片状态保持不变`
            );
          }
        } catch {}

        renderCardRecycle();
        window.go('sc-cardrecycle');
        if (recycledNos.length && !skippedReasons.length) {
          showToast(`回收成功（共 ${recycledNos.length} 张），已生成待学校清点重置记录`);
        } else if (recycledNos.length && skippedReasons.length) {
          showToast(`成功回收 ${recycledNos.length} 张；${skippedReasons[0]}`);
        } else if (skippedReasons.length) {
          showToast(skippedReasons[0]);
        }
      },
      '确认'
    );
  };

  window.scanCardForRecycle = function (cardNo, opts) {
    opts = opts || {};
    const card = cardNo ? getCard(cardNo) : nextRecyclableCardNotInQueue();
    const err = validateRecyclableCard(card, opts);
    if (err) {
      showToast(err);
      return;
    }
    if (typeof curScreen !== 'undefined' && curScreen === 'sc-scan' && recycleScanMode) {
      window.scanCardIntoRecycleQueue(card.cardNo);
      return;
    }
    recycleQueue = [{
      cardNo: card.cardNo,
      cardName: card.cardName || '德育点评卡',
      score: Number(card.score) || 5,
      status: card.status,
      scannedCycle: card.cycleCount || 1
    }];
    window.confirmRecycleQueue();
  };

  window.cardRecycleEmptyToggle = function () {
    recycleEmptyPreview = !recycleEmptyPreview;
    if (typeof closeDemo === 'function') closeDemo();
    renderCardRecycle();
  };

  /* 模拟学校管理后台完成清点重置（cycleCount + 1，恢复 status = 'unused'，开启新一轮使用） */
  window.simulateSchoolResetRecycledCardsDemo = function (specificCardNo) {
    const cards = loadCards();
    const logs = loadRecycleLogs();
    const resetNos = [];
    cards.forEach(c => {
      const hit = specificCardNo ? (c.cardNo === specificCardNo) : !!c.recycledPendingReset;
      if (!hit) return;
      c.historyCycles = Array.isArray(c.historyCycles) ? c.historyCycles : [];
      if (c.usedInfo) {
        c.historyCycles.push({ cycleCount: c.cycleCount || 1, ...c.usedInfo });
      }
      c.cycleCount = (c.cycleCount || 1) + 1;
      c.status = 'unused';
      c.recycledPendingReset = false;
      delete c.usedInfo;
      resetNos.push(`${c.cardNo}(第${c.cycleCount}轮)`);
    });
    if (!resetNos.length) {
      if (typeof closeDemo === 'function') closeDemo();
      showToast('当前暂无处于「待学校清点重置」状态的点评卡，请先扫码回收');
      return;
    }
    logs.forEach(lg => {
      if ((!specificCardNo || lg.cardNo === specificCardNo) && (lg.statusText === '待学校清点重置' || !lg.resetDone)) {
        lg.statusText = '学校已清点重置';
        lg.resetDone = true;
        lg.resetStatus = 'RESET_DONE';
      }
    });
    saveCards(cards);
    saveRecycleLogs(logs);
    if (typeof closeDemo === 'function') closeDemo();
    renderCardRecycle();
    renderCardReg();
    showToast(`学校后台已完成清点重置：${resetNos.join('、')} 恢复待使用`);
  };

  /* ---------- 教师端登记成功结果态专属：「立即回收」（严格仅带入本次成功核销的卡片，绝不夹带失败卡！） ---------- */
  window.cardRegImmediateRecycle = function () {
    if (ROLE !== 'teacher') return;
    if (!hasCardRecycleFeaturePerm()) {
      showToast('权限已变更，请重新查看');
      renderCardReg();
      return;
    }
    const res = regState.submitResult;
    if (!res || !Array.isArray(res.succeeded) || !res.succeeded.length) {
      showToast('本次无登记成功的点评卡可回收');
      return;
    }
    const cards = loadCards();
    const validForRecycle = [];
    let skippedAlreadyRecycled = 0;
    /* 严格只遍历 res.succeeded，绝不触碰 res.failed！ */
    res.succeeded.forEach(sc => {
      const live = cards.find(c => c.cardNo === sc.cardNo);
      if (!live || live.status === 'inactive') return;
      if (live.recycledPendingReset) {
        skippedAlreadyRecycled++;
        return;
      }
      validForRecycle.push({
        cardNo: live.cardNo,
        cardName: live.cardName || '德育点评卡',
        score: Number(live.score) || 5,
        status: live.status,
        scannedCycle: live.cycleCount || 1
      });
    });
    if (!validForRecycle.length) {
      showToast(skippedAlreadyRecycled ? '所选卡已回收' : '当前无满足条件的待回收卡片');
      return;
    }
    recycleQueue = validForRecycle;
    window.confirmRecycleQueue({ stayBeforeConfirm: true });
  };

  /* ---------- 扫码前置核验（严格遵守 v0.5 8 条核验顺序与标准文案） ---------- */
  function verifyScannedCard(cardNo, opts) {
    opts = opts || {};
    /* ① 非点评卡二维码 */
    if (opts.otherQr || cardNo === 'OTHER_QR') {
      return { ok: false, code: 'other-qr', stayInCamera: true, msg: '请扫描点评卡二维码' };
    }

    const card = getCard(cardNo);

    /* ② 二维码防伪签名校验失败（必须在解析卡码后、查业务状态与学校归属前优先核验！） */
    if (opts.forged || opts.plainNoOnly || !card || !card.secToken || (opts.secToken && opts.secToken !== card.secToken)) {
      return { ok: false, code: 'forged', msg: '二维码防伪校验未通过', hideCardNo: true };
    }

    /* ③ 卡片尚未制作完成 (inactive) */
    if (card.status === 'inactive') {
      return { ok: false, code: 'inactive', msg: '该点评卡暂不可用', card };
    }

    /* ④ 非本校卡或当前单一身份在本校无登记权限/无正式绑定孩子（双身份严格隔离，绝不跨端自动切身份） */
    const cardSchool = card.school || DEFAULT_SCHOOL;
    if (opts.append && regState.cardList.length > 0 && regState.listSchool && cardSchool !== regState.listSchool) {
      /* 追加模式下先核验当前身份对该校是否有权：无权统一提示无权登记本校点评卡；有权但跨校提示请扫描同一学校的点评卡 */
      const accOther = checkSingleRoleSchoolAccess(cardSchool, opts);
      return {
        ok: false,
        code: 'no-perm',
        msg: accOther.allowed ? '请扫描同一学校的点评卡' : '无权登记本校点评卡',
        hideCardNo: true
      };
    }
    const access = checkSingleRoleSchoolAccess(cardSchool, opts);
    if (!access.allowed) {
      return { ok: false, code: 'no-perm', msg: '无权登记本校点评卡', hideCardNo: true };
    }

    /* ⑤ 卡片状态为 used（已登记使用） */
    if (card.status === 'used') {
      return { ok: false, code: 'used', msg: '该点评卡已登记使用', card };
    }

    /* ⑥ 卡片状态为 void（已作废冻结锁） */
    if (card.status === 'void') {
      return { ok: false, code: 'void', msg: '该点评卡已作废', card };
    }

    /* ⑦ 卡片关联的一级维度、二级维度或指定表扬项在学校后台已被删除 */
    if (isCardEvalContentDeleted(card, opts)) {
      return { ok: false, code: 'content-deleted', msg: '关联的指标维度/点评项已删除', card };
    }

    /* ⑧ 回收未重置卡（recycledPendingReset: true 且 status === 'unused'）与正常待使用卡一并放行！ */
    return { ok: true, card, school: cardSchool };
  }

  /* 扫一扫识别二维码核心入口 */
  window.scanMoralCard = function (cardNo, opts) {
    opts = opts || {};
    const fromCardRegFramework = !!(
      opts.append ||
      cardScanAppend ||
      opts.from === 'sc-cardreg' ||
      cardScanReturn === 'sc-cardreg' ||
      (typeof curScreen !== 'undefined' && curScreen === 'sc-cardreg')
    );
    const isAppend = fromCardRegFramework && regState.cardList.length > 0;
    const backTo = (opts.from === 'sc-cardreg' || fromCardRegFramework)
      ? (regState.from || 'sc-eval')
      : (opts.from || cardScanReturn || 'sc-home');

    /* 未登录拦截暂存（同账号登录返回后重验，换号丢弃） */
    if (opts.unlogged) {
      cardScanMode = false;
      regState.pendingColdStart = {
        cardNo: cardNo || 'DP2612101001100029',
        opts: { ...opts, unlogged: false, from: backTo },
        accountId: getAccountId()
      };
      window.go('sc-login');
      showToast('请先登录核验学校身份后再进行点评卡登记');
      return;
    }

    const v = verifyScannedCard(cardNo, { ...opts, append: isAppend });

    /* ① 非点评卡二维码：留在扫码相机页短提示「请扫描点评卡二维码」，原清单不变 */
    if (v.stayInCamera) {
      if (typeof curScreen === 'undefined' || curScreen !== 'sc-scan') {
        cardScanMode = true;
        cardScanAppend = fromCardRegFramework;
        cardScanReturn = fromCardRegFramework ? 'sc-cardreg' : backTo;
        syncScanDemoByMode('cardreg');
        window.go('sc-scan');
      }
      showToast(v.msg);
      return;
    }

    cardScanMode = false;
    cardScanAppend = false;

    /* 框架页内发起扫码遇到任何异常（含清单为空时首次扫码 & 已有清单时继续扫码）：
       绝不跳转全屏异常落地页，自动返回框架页保留已选学生与清单，并以 Toast 轻提示具体原因 */
    if (fromCardRegFramework && !v.ok) {
      regState.landingError = '';
      regState.landingErrorMsg = '';
      regState.usedLandingCard = null;
      regState.appendNotice = '';
      renderCardReg();
      window.go('sc-cardreg');
      showToast(v.msg);
      return;
    }

    /* 首页扫一扫等外部入口首次扫码遇到异常：进入对应标准文案结果页（不渲染空表单） */
    if (!v.ok) {
      clearUncommittedDraft(false);
      regState.from = backTo;
      regState.landingError = v.code;
      regState.landingErrorMsg = v.msg;
      regState.landingCardNo = v.hideCardNo ? '' : ((v.card && v.card.cardNo) || String(cardNo || ''));
      regState.usedLandingCard = v.code === 'used' ? v.card : null;
      renderCardReg();
      window.go('sc-cardreg');
      return;
    }

    /* 有效待使用卡（含回收未重置待使用卡）：加入待登记清单 */
    const card = v.card;
    regState.submitResult = null;
    regState.landingError = '';
    regState.landingErrorMsg = '';
    regState.usedLandingCard = null;

    if (!isAppend) {
      if (fromCardRegFramework) {
        /* 保留框架页内已提前选好的点评学生与班级，仅设置发卡学校 */
        regState.listSchool = v.school;
        regState.appendNotice = '';
      } else {
        clearUncommittedDraft(false);
        regState.from = backTo;
        regState.listSchool = v.school;
      }
    } else {
      if (regState.cardList.some(x => x.cardNo === card.cardNo)) {
        regState.appendNotice = '';
        renderCardReg();
        window.go('sc-cardreg');
        showToast('该卡已在清单中');
        return;
      }
      if (regState.cardList.length >= 20) {
        regState.appendNotice = '';
        renderCardReg();
        window.go('sc-cardreg');
        showToast('单次最多登记 20 张点评卡，请先提交当前清单');
        return;
      }
      regState.appendNotice = '';
    }

    regState.identity = ROLE === 'teacher' ? 'teacher' : 'parent';
    regState.cardList.push({
      cardNo: card.cardNo,
      scannedCycle: card.cycleCount || 1,
      teacherName: '', // 默认未选（选填），未选提交记为 --
      inlineError: ''
    });
    regState.dirty = true;
    renderCardReg();
    window.go('sc-cardreg');
    if (fromCardRegFramework) {
      showToast('已添加 1 张点评卡');
    }
  };

  /* ---------- 渲染 #sc-cardreg（异常结果页 / 已使用隐私脱敏页 / 多卡待登记清单 / 批量结算结果页） ---------- */
  function canTeacherViewStudentUsedDetail(u) {
    if (!u) return false;
    if (!hasCardRegFeaturePerm()) return false;
    const scoped = getTeacherScopedClasses();
    return scoped.some(c => c.k === u.clsKey || c.full === u.clsName);
  }

  function canParentViewStudentUsedDetail(card) {
    if (!card || !card.usedInfo) return false;
    const u = card.usedInfo;
    /* 家长端隐私保护铁律：仅当当前家长账号仍有效绑定该受评孩子、且该条点评未被老师撤回时才展示详情！
       若受评学生是他人孩子、已解绑孩子、或该条点评已被老师撤回，严禁泄露任何学生姓名/班级/老师详情！ */
    if (!isKidCurrentlyBound(u.studentName)) return false;
    if (isUsedCardRevoked(card)) return false;
    return true;
  }

  function renderUsedCardLanding(card) {
    const u = (card && card.usedInfo) || {};
    const revoked = isUsedCardRevoked(card);
    const showDetail = ROLE === 'parent'
      ? canParentViewStudentUsedDetail(card)
      : canTeacherViewStudentUsedDetail(u);

    if (!showDetail) {
      /* 严格隐私脱敏态：仅展示「该点评卡已登记使用」，绝不渲染学生姓名、班级、发卡老师等任何敏感字段 */
      return renderInvalidLanding('该点评卡已登记使用', '');
    }

    const fullDim = u.dimFullText || formatFullDimension(card);
    return `
      <div class="cr-warn-banner" style="justify-content:center;font-size:14px;padding:12px 15px">
        <span class="cr-warn-ic">!</span>
        <span>该点评卡已登记使用</span>
        ${ROLE === 'teacher' && revoked ? '<span class="chip gray plain" style="margin-left:4px">该点评已撤回</span>' : ''}
      </div>
      <div class="card cr-card">
        <div class="cr-row"><span class="cr-lb">点评学生：</span><span class="cr-val">${esc(u.studentName || '--')}</span></div>
        <div class="cr-row"><span class="cr-lb">就读班级：</span><span class="cr-val">${esc(u.clsName || '--')}</span></div>
      </div>
      <div class="card cr-card">
        <div class="cr-row"><span class="cr-lb">点评卡号：</span><span class="cr-val" style="font-variant-numeric:tabular-nums">${esc(card.cardNo)}</span></div>
        <div class="cr-row"><span class="cr-lb">发卡老师：</span><span class="cr-val">${esc(u.teacherName || '--')}</span></div>
        <div class="cr-row"><span class="cr-lb">点评类型：</span><span class="cr-val" style="color:var(--teal);font-weight:600">表扬</span></div>
        <div class="cr-row"><span class="cr-lb">奖励值：</span><span class="cr-val"><b style="color:#F79A2E;font-size:14.5px">+${esc(card.score)}</b> <span style="color:#FFC53D;font-size:15px">★</span></span></div>
        <div class="cr-row multiline"><span class="cr-lb">指标维度：</span><span class="cr-val wrap">${esc(fullDim)}</span></div>
        <div class="cr-row multiline"><span class="cr-lb">点评项目：</span><span class="cr-val wrap">${esc(u.itemName || resolveCardPraiseItem(card) || '--')}</span></div>
        ${u.usedAt ? `<div class="cr-row"><span class="cr-lb">登记时间：</span><span class="cr-val">${esc(u.usedAt)}</span></div>` : ''}
      </div>
      <button type="button" class="btn pri blk" style="margin-top:14px;border-radius:22px;padding:12px;font-size:14.5px" onclick="cardRegRescan()">继续扫码登记</button>
      <button type="button" class="btn ghost blk" style="margin-top:9px;border-radius:22px;padding:11px;font-size:14px" onclick="cardRegBack()">返回</button>
    `;
  }

  function renderSubmitResultView(res) {
    const succCnt = res.succeeded.length;
    const failCnt = res.failed.length;
    const earned = res.succeeded.reduce((s, x) => s + (Number(x.score) || 0), 0);
    const fixableCnt = res.failed.filter(x => x.fixable).length;
    const allOk = succCnt > 0 && failCnt === 0;
    const partOk = succCnt > 0 && failCnt > 0;

    let headTitle = '本次未登记成功';
    let headSub = `成功 0 张 · 失败 ${failCnt} 张（获得 0 ★）`;
    let headBg = '#FFF3F0';
    let headColor = '#D9381E';
    if (allOk) {
      headTitle = `登记成功（共 ${succCnt} 张，+${earned} ★）`;
      headSub = `${res.studentName} · ${res.clsName}${res.isMakeup ? ' · 补登归档（不计入在读实时排行）' : ''}`;
      headBg = '#EBF9F5';
      headColor = '#0E8F76';
    } else if (partOk) {
      headTitle = `部分登记成功：成功 ${succCnt} 张 / 失败 ${failCnt} 张`;
      headSub = `${res.studentName}（${res.clsName}）实际入账 +${earned} ★`;
      headBg = '#FFF7E8';
      headColor = '#C97208';
    }

    const succHtml = succCnt
      ? `<div class="cr-sec-bar"><span>已成功入账（${succCnt} 张）</span><span style="color:var(--teal)">+${earned} ★</span></div>`
        + res.succeeded.map(s => `
          <div class="card cr-item-card" style="padding:10px 13px;margin-bottom:8px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <b style="font-size:13.5px;color:var(--ink);font-variant-numeric:tabular-nums">${esc(s.cardNo)}</b>
              <span style="color:#0E8F76;font-size:13px;font-weight:700">+${esc(s.score)} ★</span>
            </div>
            <div class="muted" style="margin-top:4px;font-size:12px;line-height:1.45">${esc(s.dimFullText || (s.rec && s.rec.dimFullText) || '--')} · ${esc(s.itemName)}</div>
          </div>
        `).join('')
      : '';

    const failHtml = failCnt
      ? `<div class="cr-sec-bar" style="margin-top:10px"><span style="color:#D9381E">未成功卡片（${failCnt} 张）</span></div>`
        + res.failed.map(f => `
          <div class="card cr-item-card has-err" style="padding:10px 13px;margin-bottom:8px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <b style="font-size:13.5px;color:var(--ink)">${esc(f.cardName || '德育点评卡')}</b>
              <span class="chip red plain" style="font-size:11px">未入账</span>
            </div>
            <div class="muted" style="margin-top:3px;font-size:12px;font-variant-numeric:tabular-nums">${esc(f.cardNo)}</div>
            <div class="cr-inline-err">${esc(f.reason)}</div>
          </div>
        `).join('')
      : '';

    const canRecycle = hasCardRecycleFeaturePerm();
    const teacherRecycleBtn = (ROLE === 'teacher' && succCnt > 0)
      ? `<button type="button" class="btn pri blk${canRecycle ? '' : ' cr-entry-disabled'}" style="margin-top:12px;border-radius:22px;padding:11.5px;font-size:14.5px;background:linear-gradient(135deg,#5A6BF2,#3F51DF)" onclick="cardRegImmediateRecycle()">立即回收（仅本次成功 ${succCnt} 张）</button>`
      : '';

    const fixBtn = fixableCnt > 0
      ? `<button type="button" class="btn ghost blk" style="margin-top:9px;border-radius:22px;padding:11px;font-size:14px;border-color:var(--navy);color:var(--navy)" onclick="cardRegHandleFixableFailed()">处理失败卡（${fixableCnt}张）</button>`
      : '';

    return `
      <div class="cr-scroll">
        <div class="card" style="padding:15px 16px;margin-bottom:12px;background:${headBg};border:1px solid rgba(0,0,0,.04)">
          <div style="font-size:15px;font-weight:700;color:${headColor}">${esc(headTitle)}</div>
          <div style="font-size:12.5px;color:var(--ink-2);margin-top:5px;line-height:1.5">${esc(headSub)}</div>
        </div>
        ${succHtml}
        ${failHtml}
        ${teacherRecycleBtn}
        ${fixBtn}
        <button type="button" class="btn ${ROLE === 'teacher' && succCnt > 0 ? 'ghost' : 'pri'} blk" style="margin-top:9px;border-radius:22px;padding:11.5px;font-size:14.5px" onclick="cardRegRescan()">继续扫码登记</button>
      </div>
      <div class="cr-foot">
        <button type="button" class="btn pri cr-foot-btn" onclick="cardRegFinishResult()">${succCnt > 0 ? '完成（查看点评记录）' : '返回'}</button>
      </div>
    `;
  }

  function renderCardReg() {
    injectStyles();
    syncFeaturePermButtons();
    const root = document.getElementById('cardreg-root');
    if (!root) return;

    /* 0. 直达无登记权限（教师无权限/无可点评班级，或强制非本校无权限）统一拦截提示「暂无访问权限」并隐藏继续扫码按钮 */
    if (!hasCardRegFeaturePerm() || regState.forceNonSchool) {
      root.innerHTML = renderInvalidLanding('暂无访问权限', '', { hideRescan: true });
      return;
    }

    /* 1. 提交结算结果反馈态（全部成功 / 部分成功 / 全部失败 + 教师端专属立即回收） */
    if (regState.submitResult) {
      root.innerHTML = renderSubmitResultView(regState.submitResult);
      return;
    }

    /* 2. 首次扫码核验异常落地页 */
    if (regState.landingError) {
      if (regState.landingError === 'used' && regState.usedLandingCard) {
        root.innerHTML = renderUsedCardLanding(regState.usedLandingCard);
        return;
      }
      root.innerHTML = renderInvalidLanding(regState.landingErrorMsg || '无权登记本校点评卡', regState.landingCardNo);
      return;
    }

    /* 3. 点评卡登记框架页（空清单与有卡清单统一框架，不跳转割裂页） */
    const isParentRole = ROLE === 'parent';
    const roleText = isParentRole ? '家长' : '教师';
    const hasStu = !!regState.studentName;
    const schoolName = regState.listSchool || activeSchoolName() || DEFAULT_SCHOOL;

    let validCount = 0;
    let invalidCount = 0;
    let expectedScore = 0;

    const cardsHtml = regState.cardList.map(entry => {
      const card = getCard(entry.cardNo);
      if (!card) return '';
      const fullDim = formatFullDimension(card);
      const praiseItem = resolveCardPraiseItem(card);
      const itemValid = !isCardEvalContentDeleted(card) && card.status === 'unused';
      if (itemValid) {
        validCount++;
        expectedScore += Number(card.score) || 0;
      } else {
        invalidCount++;
      }

      const itemDisplayHtml = praiseItem
        ? `<span>${esc(praiseItem)}</span>${card.fixedItem ? '<span class="chip gray plain" style="margin-left:5px;font-size:10.5px;padding:1px 6px">指定项</span>' : '<span class="chip teal plain" style="margin-left:5px;font-size:10.5px;padding:1px 6px">维度通用项</span>'}`
        : `<span>通用表扬</span><span class="chip teal plain" style="margin-left:5px;font-size:10.5px;padding:1px 6px">维度通用项</span>`;

      const hasTch = !!entry.teacherName;
      const tchHtml = hasTch
        ? `<span style="color:var(--ink);font-weight:600">${esc(entry.teacherName)}</span>`
          + `<button type="button" style="margin-left:6px;border:none;background:#EEF2F7;color:var(--ink-2);border-radius:9px;padding:1px 7px;font-size:11px;cursor:pointer" onclick="event.stopPropagation();cardRegClearCardTch('${esc(card.cardNo)}')">清空</button>`
        : `<span style="color:var(--ink-3);font-weight:400">请选择发卡老师</span>`;

      return `
        <div class="card cr-item-card${(!itemValid || entry.inlineError) ? ' has-err' : ''}" data-reg-cardno="${esc(card.cardNo)}">
          <div class="cr-item-hd">
            <div class="cr-item-nm">
              <span>${esc(card.cardName || '德育点评卡')}</span>
              <span class="chip blue plain" style="font-size:10.5px;padding:1px 6px">${esc(card.cardType || '二维码点评卡')}</span>
              ${card.recycledPendingReset ? '<span class="chip amber plain" style="font-size:10.5px;padding:1px 6px">已回收待清点·本轮可登</span>' : ''}
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
              <b style="color:#F79A2E;font-size:14.5px">+${esc(card.score)} <span style="color:#FFC53D">★</span></b>
              <button type="button" class="cr-item-rm" onclick="cardRegRemoveItem('${esc(card.cardNo)}')">移除</button>
            </div>
          </div>
          <div style="padding-top:6px">
            <div class="cr-item-kv"><span class="k">点评卡号</span><span class="v" style="font-variant-numeric:tabular-nums">${esc(card.cardNo)} · <span style="color:var(--teal);font-weight:600">表扬</span></span></div>
            <div class="cr-item-kv"><span class="k">指标维度</span><span class="v">${esc(fullDim)}</span></div>
            <div class="cr-item-kv"><span class="k">点评项目</span><span class="v">${itemDisplayHtml}</span></div>
            <div class="cr-item-kv" style="align-items:center;cursor:pointer;padding-top:6px" onclick="cardRegTchSheet('${esc(card.cardNo)}')">
              <span class="k">发卡老师</span>
              <span class="v" style="display:flex;align-items:center">${tchHtml}<i class="cr-arr" style="font-size:15px">›</i></span>
            </div>
          </div>
          ${entry.inlineError ? `<div class="cr-inline-err">${esc(entry.inlineError)}</div>` : ''}
        </div>
      `;
    }).join('');

    const stuChipHtml = hasStu && regState.studentStatusLabel && regState.studentStatus > 0
      ? `<span class="chip amber plain" style="font-size:11px;padding:1px 7px">${esc(regState.studentStatusLabel)}</span>`
      : (hasStu ? '<span class="chip teal plain" style="font-size:11px;padding:1px 7px">在读</span>' : '');

    const canSubmit = hasStu && validCount > 0 && hasCardRegFeaturePerm() && !regState.submitting;

    root.innerHTML = `
      <div class="cr-scroll">
        ${regState.appendNotice ? `
          <div class="cr-warn-banner">
            <span class="cr-warn-ic">!</span>
            <span style="flex:1">${esc(regState.appendNotice)}</span>
            <button type="button" style="border:none;background:none;color:#D94826;font-size:14px;cursor:pointer;padding:0 2px" onclick="cardRegDismissBanner()">✕</button>
          </div>
        ` : ''}

        <div class="card cr-card">
          <div class="cr-row">
            <span class="cr-lb">您的身份：</span>
            <span class="cr-val">${esc(roleText)}</span>
          </div>
          <div class="cr-row">
            <span class="cr-lb">发卡学校：</span>
            <span class="cr-val">${esc(schoolName)}</span>
          </div>
          <div class="cr-row tap" onclick="${isParentRole ? 'cardRegKidSheet()' : 'cardRegTeacherStuSheet()'}">
            <span class="cr-lb">点评学生：</span>
            <span class="cr-val${hasStu ? '' : ' ph'}">${hasStu ? `${esc(regState.studentName)} ${stuChipHtml}` : '请选择'}<i class="cr-arr">›</i></span>
          </div>
          <div class="cr-row">
            <span class="cr-lb">就读班级：</span>
            <span class="cr-val${hasStu ? '' : ' ph'}">${hasStu ? esc(regState.clsName) : '--'}</span>
          </div>
          ${regState.studentWarning ? `<div class="cr-inline-err" style="margin:4px 0 10px">${esc(regState.studentWarning)}</div>` : ''}
        </div>

        <div class="cr-sec-bar">
          <span>待登记清单（共 ${regState.cardList.length} 张）</span>
          ${regState.cardList.length ? `<button type="button" class="cr-add-btn" onclick="cardRegAppendScan()">+ 继续扫码</button>` : ''}
        </div>

        ${regState.cardList.length ? cardsHtml : `
          <div class="card cr-item-card" style="padding:26px 16px;text-align:center">
            <div class="cr-empty-ic" style="width:48px;height:48px;border-radius:14px;margin-bottom:10px">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M6 12h12"/></svg>
            </div>
            <div style="font-size:14px;font-weight:600;color:var(--ink)">待登记清单为空</div>
            <div style="font-size:12.5px;color:var(--ink-3);margin-top:4px;line-height:1.5">请点击扫码添加德育点评卡，支持连扫多张一并登记</div>
            <button type="button" class="btn pri" style="margin-top:14px;padding:9px 26px;border-radius:20px;font-size:13.5px" onclick="cardRegAppendScan()">扫码添加点评卡</button>
          </div>
        `}
      </div>

      <div class="cr-foot">
        <div class="cr-foot-meta">
          <span>可登记 <b style="color:var(--navy)">${validCount}</b> 张${invalidCount > 0 ? ` · 无效 <b style="color:var(--cinnabar)">${invalidCount}</b> 张` : ''}</span>
          <span>预计积分 <b style="color:#F79A2E;font-size:15px">+${expectedScore} ★</b></span>
        </div>
        <button type="button" class="btn pri cr-foot-btn${canSubmit ? '' : ' cr-entry-disabled'}" onclick="cardRegSubmit()">提交登记${validCount > 1 ? `（${validCount}张）` : ''}</button>
      </div>
    `;
  }

  function renderInvalidLanding(msg, cardNo, opts) {
    const hideRescan = !!(opts && opts.hideRescan);
    return `
      <div class="cr-empty-wrap">
        <div class="cr-empty-ic">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9"/><path d="M12 8v4.5"/><path d="M12 16h.01"/>
          </svg>
        </div>
        <div style="font-size:15px;font-weight:700;color:var(--ink);line-height:1.6;max-width:276px;margin:0 auto">${esc(msg)}</div>
        ${cardNo ? `<div style="font-size:13px;color:var(--ink-3);margin-top:8px;font-variant-numeric:tabular-nums">点评卡号：${esc(cardNo)}</div>` : ''}
        ${hideRescan ? '' : '<button type="button" class="btn pri" style="margin-top:22px;padding:11px 38px;border-radius:22px;font-size:14.5px" onclick="cardRegRescan()">继续扫码登记</button>'}
        <div style="margin-top:${hideRescan ? '22px' : '10px'}"><button type="button" class="btn ghost" style="padding:9px 38px;border-radius:20px;font-size:13.5px" onclick="cardRegBack()">返回</button></div>
      </div>
    `;
  }

  window.cardRegDismissBanner = function () {
    regState.appendNotice = '';
    renderCardReg();
  };

  window.cardRegRemoveItem = function (cardNo) {
    regState.cardList = regState.cardList.filter(x => x.cardNo !== cardNo);
    regState.appendNotice = '';
    renderCardReg();
  };

  window.cardRegAppendScan = function () {
    regState.appendNotice = '';
    ensureCameraAuthorized('sc-cardreg', () => {
      recycleScanMode = false;
      hideRecycleScanTray();
      cardScanMode = true;
      cardScanAppend = true;
      cardScanReturn = 'sc-cardreg';
      syncScanDemoByMode('cardreg');
      if (ROLE === 'parent' && typeof window.scanOpen === 'function') {
        window.scanOpen('sc-cardreg', null);
      } else {
        window.go('sc-scan');
      }
    });
  };

  window.cardRegHandleFixableFailed = function () {
    const res = regState.submitResult;
    if (!res || !Array.isArray(res.failed)) return;
    const fixable = res.failed.filter(f => f.fixable);
    if (!fixable.length) return;
    regState.cardList = fixable.map(f => ({
      cardNo: f.cardNo,
      scannedCycle: f.scannedCycle || 1,
      teacherName: f.teacherName || '',
      inlineError: f.reason
    }));
    regState.submitResult = null;
    regState.dirty = true;
    renderCardReg();
  };

  window.cardRegFinishResult = function () {
    const hadSucc = !!(regState.submitResult && regState.submitResult.succeeded && regState.submitResult.succeeded.length);
    clearUncommittedDraft(false);
    if (hadSucc) {
      window.go('sc-eval');
    } else {
      window.go(regState.from || 'sc-eval');
    }
  };

  /* ---------- 双入口链路与首次使用引导 ---------- */
  function openScanCameraDirect(fromScreen, isAppend) {
    ensureCameraAuthorized(fromScreen, () => {
      recycleScanMode = false;
      hideRecycleScanTray();
      cardScanMode = true;
      cardScanAppend = !!isAppend;
      cardScanReturn = fromScreen || (typeof curScreen !== 'undefined' ? curScreen : 'sc-eval');
      syncScanDemoByMode('cardreg');
      if (ROLE === 'parent' && typeof window.scanOpen === 'function') {
        window.scanOpen(cardScanReturn, null);
      } else {
        window.go('sc-scan');
      }
    });
  }

  /* 点击引导半屏「开始扫码」：按 账号标识 + ROLE 写入已知悉，再进入相机校验 */
  window.confirmCardRegGuideAndScan = function (fromScreen) {
    markScanGuideSeen();
    closeHalfSheet();
    openScanCameraDirect(fromScreen || 'sc-eval', false);
  };

  window.resetCardRegScanGuideDemo = function () {
    try {
      Object.keys(localStorage).forEach(k => {
        if (k.startsWith('hui-project:miniapp:cardreg-guide-seen:')) localStorage.removeItem(k);
      });
    } catch {}
    if (typeof closeDemo === 'function') closeDemo();
    showToast('已重置当前账号首次扫码引导状态，点击「点评卡登记」可查看引导半屏');
  };

  window.markCardRegScanGuideSeenDemo = function () {
    markScanGuideSeen();
    if (typeof closeDemo === 'function') closeDemo();
    showToast('已标记当前账号+身份已看过引导，点击「点评卡登记」将直达相机');
  };

  /* 素质评价页「点评卡登记」入口 */
  window.startCardRegScan = function (fromScreen, skipGuide) {
    const origin = fromScreen || (typeof curScreen !== 'undefined' ? curScreen : 'sc-eval');
    if (!hasCardRegFeaturePerm()) {
      showToast('暂无点评卡登记权限');
      return;
    }
    /* 家长端与教师端点击「点评卡登记」：均直接进入空清单框架页，不拉起相机扫码，由页内点击扫码添加 */
    if (origin === 'sc-eval') {
      clearUncommittedDraft(false);
      regState.from = origin;
      regState.listSchool = activeSchoolName() || DEFAULT_SCHOOL;
      renderCardReg();
      window.go('sc-cardreg');
      return;
    }
    if (!skipGuide && origin === 'sc-eval' && !hasSeenScanGuide()) {
      openHalfSheet(
        '<h3>点评卡扫码登记</h3>'
        + '<div class="desc">请将摄像头对准德育点评卡上的二维码，扫码核验通过后即可选择学生完成登记。</div>'
        + '<button type="button" class="btn pri blk" onclick="confirmCardRegGuideAndScan(\'' + esc(origin) + '\')">开始扫码</button>'
        + '<button type="button" class="btn ghost blk" style="margin-top:9px" onclick="closeSheet()">取消</button>'
      );
      return;
    }
    openScanCameraDirect(origin, false);
  };

  window.openCardReg = function (cardNo, fromScreen) {
    if (!hasCardRegFeaturePerm()) {
      regState.from = fromScreen || 'sc-eval';
      renderCardReg();
      window.go('sc-cardreg');
      return;
    }
    if (cardNo) {
      window.scanMoralCard(cardNo, { from: fromScreen || 'sc-eval' });
      return;
    }
    regState.from = fromScreen || 'sc-eval';
    renderCardReg();
    window.go('sc-cardreg');
  };

  window.openCardRegFromEval = function () {
    window.startCardRegScan('sc-eval');
  };

  window.cardRegRescan = function () {
    const origin = (regState.from && regState.from !== 'sc-scan' && regState.from !== 'sc-cardreg') ? regState.from : 'sc-eval';
    clearUncommittedDraft(false);
    regState.from = origin;
    openScanCameraDirect('sc-cardreg', true);
  };

  window.cardRegBack = function () {
    const target = (regState.from && regState.from !== 'sc-scan' && regState.from !== 'sc-cardreg') ? regState.from : 'sc-home';
    if (!regState.submitResult && !regState.landingError && regState.cardList.length > 0) {
      confirmDialog('离开确认', '确认离开登记页吗？未提交的内容将不会保留。', () => {
        clearUncommittedDraft(false);
        window.go(target);
      }, '确认');
      return;
    }
    clearUncommittedDraft(false);
    window.go(target);
  };

  /* ---------- 选择点评学生（家长端孩子选择器 & 教师端班级学生树，支持 30 天补登宽限期与 >30 天置灰） ---------- */
  window.cardRegKidSheet = function () {
    const school = regState.listSchool || activeSchoolName() || DEFAULT_SCHOOL;
    const kids = getParentBoundKidsAtSchool(school);
    if (!kids.length) {
      openHalfSheet('<h3>选择点评学生</h3><div style="text-align:center;color:var(--ink-3);font-size:13px;padding:30px 12px">暂无本校已绑定的学生</div><button class="btn ghost blk" style="margin-top:10px" onclick="closeSheet()">取消</button>');
      return;
    }
    const statusChip = k => {
      if (k.expiredMakeup) return '<span class="chip gray plain" style="margin-left:5px;font-size:11px">超 30 天补登期</span>';
      if (k.isMakeup) return `<span class="chip amber plain" style="margin-left:5px;font-size:11px">${esc(k.statusLabel)}</span>`;
      return '<span class="chip teal plain" style="margin-left:5px;font-size:11px">在读</span>';
    };
    const rows = kids.map(k => {
      if (k.expiredMakeup) {
        return `
          <div class="cr-pick-row disabled" onclick="cardRegBlockedExpiredStu()">
            <div class="cr-pick-av${k.girl ? ' girl' : ''}">${esc(k.name.slice(-1))}</div>
            <div style="flex:1;min-width:0">
              <div style="font-size:14px;font-weight:600;color:var(--ink-2)">${esc(k.name)}${statusChip(k)}</div>
              <div class="muted" style="color:#C95038">原班级 ${esc(k.clsName)} · 已毕业/离校超 30 天补登期，不可继续登记</div>
            </div>
          </div>`;
      }
      return `
        <div class="cr-pick-row" onclick="cardRegPickStu('${esc(k.name)}','${esc(k.clsKey)}','${esc(k.clsName)}',${k.girl ? 1 : 0},${k.statusFlag || 0},'${esc(k.statusLabel)}',${k.diffDays || 0})">
          <div class="cr-pick-av${k.girl ? ' girl' : ''}">${esc(k.name.slice(-1))}</div>
          <div style="flex:1;min-width:0">
            <div style="font-size:14px;font-weight:600;color:var(--ink)">${esc(k.name)}${statusChip(k)}</div>
            <div class="muted">${esc(k.clsName)} · ${esc(school)}</div>
          </div>
          ${regState.studentName === k.name ? '<span class="cr-pick-chk">✓</span>' : ''}
        </div>`;
    }).join('');
    openHalfSheet(`<h3>选择点评学生</h3><div class="muted" style="margin:-2px 0 8px">毕业/离校 30 个自然日内可补登（归入原学年班级快照，不计入在读实时排行）</div><div class="cr-pick-list">${rows}</div><button class="btn ghost blk" style="margin-top:12px" onclick="closeSheet()">取消</button>`);
  };

  window.cardRegBlockedExpiredStu = function () {
    showToast('已毕业/离校超 30 天补登期，不可继续登记');
  };

  window.cardRegTeacherStuSheet = function () {
    regState.pickerStuQ = '';
    const scopedClasses = getTeacherScopedClasses();
    if (!Object.keys(regState.treeFold).length && scopedClasses.length) {
      const defCls = scopedClasses.find(c => c.head) || scopedClasses[0];
      scopedClasses.forEach(c => {
        regState.treeFold['g:' + c.g] = false;
        regState.treeFold['c:' + c.k] = (c.k !== defCls.k);
      });
    }
    openHalfSheet(`
      <div id="cr-sm-picker">
        <h3>选择点评学生</h3>
        <div class="muted" style="margin:-2px 0 10px">${esc(describeTeacherDutyScope())}</div>
        <div class="sm-search-row" style="margin-bottom:0">
          <input type="text" id="cr-sm-search" class="cr-sheet-search" placeholder="输入姓名搜索"
            oninput="if(!this.dataset.ime)cardRegTreeSearch(this.value)"
            oncompositionstart="this.dataset.ime=1"
            oncompositionend="delete this.dataset.ime;cardRegTreeSearch(this.value)">
        </div>
        <div class="cr-sm-wrap" id="cr-sm-tree"></div>
        <button class="btn ghost blk" style="margin-top:12px" onclick="closeSheet()">取消</button>
      </div>
    `);
    renderTeacherStuTree();
  };

  window.cardRegTreeSearch = function (val) {
    regState.pickerStuQ = String(val || '').trim();
    renderTeacherStuTree();
  };

  window.cardRegTreeToggle = function (el, foldKey) {
    const box = el.closest('.sm-grade, .sm-cls');
    if (!box) return;
    box.classList.toggle('collapsed');
    regState.treeFold[foldKey] = box.classList.contains('collapsed');
  };

  function renderTeacherStuTree() {
    const wrap = document.getElementById('cr-sm-tree');
    if (!wrap) return;
    const classes = getTeacherScopedClasses();
    const kw = regState.pickerStuQ;

    if (!classes.length) {
      wrap.innerHTML = '<div style="text-align:center;color:var(--ink-3);font-size:12.5px;padding:34px 12px">暂无可点评学生</div>';
      return;
    }

    const gradeMap = new Map();
    classes.forEach(c => {
      const gLabel = c.g + '年级';
      if (!gradeMap.has(gLabel)) gradeMap.set(gLabel, { g: c.g, gLabel, clsList: [] });
      const stus = getRosterStudentsOfClass(c.k, c.full).filter(s => !kw || s.name.includes(kw));
      if (stus.length) {
        gradeMap.get(gLabel).clsList.push({ ...c, stus });
      }
    });

    let html = '';
    for (const [, gObj] of gradeMap.entries()) {
      if (!gObj.clsList.length) continue;
      const totalStu = gObj.clsList.reduce((sum, c) => sum + c.stus.length, 0);
      const gKey = 'g:' + gObj.g;
      const gCollapsed = kw ? false : !!regState.treeFold[gKey];

      const clsHtml = gObj.clsList.map(c => {
        const cKey = 'c:' + c.k;
        const cCollapsed = kw ? false : (cKey in regState.treeFold ? regState.treeFold[cKey] : true);
        const rowsHtml = c.stus.map(s => {
          const selected = (regState.studentName === s.name && regState.clsKey === s.clsKey);
          const genBadge = `<span class="sm-gen ${s.girl ? 'female' : 'male'}">${s.girl ? '♀' : '♂'}</span>`;
          if (s.expiredMakeup) {
            return `<div class="stu disabled" onclick="cardRegBlockedExpiredStu()">
              <div class="sm-stu-av"><div class="avatar${s.girl ? ' girl' : ''}" style="width:34px;height:34px;font-size:12.5px">${esc(s.name.slice(-1))}</div></div>
              <div style="flex:1;min-width:0">
                <div class="nm" style="font-size:13px;font-weight:500">${esc(s.name)}${genBadge}<span class="chip gray plain" style="margin-left:5px;font-size:10.5px">超 30 天补登期</span></div>
                <div class="muted" style="font-size:11px;color:#C95038">已毕业/离校超 30 天补登期，不可继续登记</div>
              </div>
            </div>`;
          }
          const statusBadge = s.isMakeup
            ? `<span class="chip amber plain" style="margin-left:6px;font-size:10.5px">${esc(s.statusLabel)}</span>`
            : '';
          return `<div class="stu" onclick="cardRegPickStu('${esc(s.name)}','${esc(s.clsKey)}','${esc(s.clsName)}',${s.girl ? 1 : 0},${s.statusFlag || 0},'${esc(s.statusLabel)}',${s.diffDays || 0})">
            <div class="sm-stu-av"><div class="avatar${s.girl ? ' girl' : ''}" style="width:34px;height:34px;font-size:12.5px">${esc(s.name.slice(-1))}</div></div>
            <div style="flex:1;min-width:0"><div class="nm" style="font-size:13.5px;font-weight:500">${esc(s.name)}${genBadge}${statusBadge}</div></div>
            ${selected ? '<span class="cr-pick-chk">✓</span>' : '<span class="muted" style="margin-left:auto">›</span>'}
          </div>`;
        }).join('');

        return `<div class="sm-cls${cCollapsed ? ' collapsed' : ''}">
          <div class="sm-cls-hd" onclick="cardRegTreeToggle(this,'${esc(cKey)}')">
            <span style="font-size:13px;font-weight:600">${esc(c.full)}</span>
            <span class="cnt">${c.stus.length} 人</span>
            <span class="arr">▼</span>
          </div>
          <div class="sm-cls-bd">${rowsHtml}</div>
        </div>`;
      }).join('');

      html += `<div class="sm-grade${gCollapsed ? ' collapsed' : ''}">
        <div class="sm-grade-hd" onclick="cardRegTreeToggle(this,'${esc(gKey)}')">
          <span style="font-size:14px;font-weight:700">${esc(gObj.gLabel)}</span>
          <span class="cnt">${gObj.clsList.length} 个班 · ${totalStu} 人</span>
          <span class="arr">▼</span>
        </div>
        <div class="sm-grade-bd">${clsHtml}</div>
      </div>`;
    }

    wrap.innerHTML = html || '<div style="text-align:center;color:var(--ink-3);font-size:12.5px;padding:32px 0">未找到匹配学生</div>';
  }

  window.cardRegPickStu = function (name, clsKey, clsName, girl, statusFlag, statusLabel, diffDays, skipConfirm) {
    const isSwitchingStu = !!regState.studentName && (regState.studentName !== name || regState.clsKey !== clsKey);
    const applyPick = clearCards => {
      regState.studentName = name;
      regState.clsKey = clsKey;
      regState.clsName = clsName;
      regState.studentGirl = !!girl;
      regState.studentStatus = Number(statusFlag) || 0;
      regState.studentStatusLabel = statusLabel || '';
      regState.studentDiffDays = Number(diffDays) || 0;
      regState.studentWarning = '';
      if (clearCards) {
        regState.cardList = [];
        regState.editingTchCardNo = '';
        regState.appendNotice = '';
      }
      regState.dirty = true;
      closeHalfSheet();
      renderCardReg();
    };
    if (!skipConfirm && regState.cardList.length > 0 && isSwitchingStu) {
      confirmDialog(
        '切换点评学生',
        '确认切换点评学生吗？当前未提交的点评卡将被清空。',
        () => applyPick(true),
        '确认切换',
        '取消'
      );
      return;
    }
    applyPick(false);
  };

  /* ---------- 选择发卡老师半屏（选填：教师端当前登录教师置顶标「本人」，支持一键清空不选记为 --） ---------- */
  window.cardRegTchSheet = function (cardNo) {
    regState.editingTchCardNo = cardNo || (regState.cardList[0] && regState.cardList[0].cardNo) || '';
    regState.pickerTchQ = '';
    openHalfSheet(`
      <div id="cr-tch-sheet">
        <h3>选择发卡老师（选填）</h3>
        <input type="search" class="cr-sheet-search" style="margin:2px 0 10px;background:#F6F8FB" placeholder="搜索在职老师姓名" oninput="cardRegTchFilter(this.value)">
        <div class="cr-pick-list" id="cr-tch-list"></div>
        <button class="btn ghost blk" style="margin-top:12px" onclick="closeSheet()">取消</button>
      </div>
    `);
    renderTchSheetBody();
  };

  window.cardRegTchFilter = function (q) {
    regState.pickerTchQ = String(q || '').trim();
    renderTchSheetBody();
  };

  function renderTchSheetBody() {
    const listEl = document.getElementById('cr-tch-list');
    if (!listEl) return;
    const targetEntry = regState.cardList.find(x => x.cardNo === regState.editingTchCardNo);
    const curSelected = targetEntry ? targetEntry.teacherName : '';
    const school = regState.listSchool || activeSchoolName() || DEFAULT_SCHOOL;
    const q = regState.pickerTchQ;
    const teachers = getActiveTeachers(school).filter(t => !q || t.name.includes(q) || t.tag.includes(q));

    const tchRows = teachers.length
      ? teachers.map(t => `
          <div class="cr-pick-row" onclick="cardRegPickTch('${esc(t.name)}')">
            <div class="cr-pick-av${t.gender === '女' ? ' girl' : ''}">${esc(t.name.slice(-1))}</div>
            <div style="flex:1;min-width:0">
              <div style="font-size:14px;font-weight:600;color:var(--ink)">${esc(t.name)}${ROLE === 'teacher' && t.isMe ? ' <span class="chip blue plain" style="margin-left:4px">本人</span>' : ''}</div>
              <div class="muted">${esc(t.tag)}</div>
            </div>
            ${curSelected === t.name ? '<span class="cr-pick-chk">✓</span>' : ''}
          </div>
        `).join('')
      : '<div style="text-align:center;color:var(--ink-3);font-size:12.5px;padding:28px 0">未找到教师</div>';

    listEl.innerHTML = tchRows;
  }

  window.cardRegPickTch = function (name) {
    const entry = regState.cardList.find(x => x.cardNo === regState.editingTchCardNo);
    if (entry) {
      entry.teacherName = name || '';
      entry.inlineError = '';
    }
    regState.dirty = true;
    closeHalfSheet();
    renderCardReg();
  };

  window.cardRegClearCardTch = function (cardNo) {
    const entry = regState.cardList.find(x => x.cardNo === cardNo);
    if (entry) {
      entry.teacherName = '';
      entry.inlineError = '';
      renderCardReg();
    }
  };

  /* ---------- 提交瞬间逐卡原子校验、部分成功结算与统计隔离 ---------- */
  function nextEvalTimeText() {
    if (typeof window.evNowTxt === 'function') return window.evNowTxt();
    const evals = loadCardEvals();
    const mins = 17 * 60 + 6 + evals.length;
    const hh = String(Math.floor(mins / 60) % 24).padStart(2, '0');
    const mm = String(mins % 60).padStart(2, '0');
    return `今天 ${hh}:${mm}`;
  }

  function isPendingAuditStudent(stuName, clsName) {
    if (regState.simPendingStu) return true;
    try {
      if (typeof spData !== 'undefined' && spData && spData.reg && Array.isArray(spData.reg.pend)) {
        return spData.reg.pend.some(x => x.n === stuName && (!clsName || `${x.grade}-${x.cls}` === clsName || x.cls === clsName));
      }
    } catch {}
    return false;
  }

  window.cardRegSubmit = function () {
    if (regState.submitting) return;
    if (!regState.cardList.length) {
      showToast('请先扫描点评卡');
      return;
    }

    /* 1. 提交瞬间登记功能权限复核 */
    if (regState.simRevokePermOnSubmit || !hasCardRegFeaturePerm()) {
      regState.simRevokePermOnSubmit = false;
      regState.simNoRegPerm = true;
      regState.studentName = '';
      regState.clsName = '';
      regState.clsKey = '';
      syncFeaturePermButtons();
      renderCardReg();
      showToast('权限已变更，请重新查看');
      return;
    }

    if (!regState.studentName || !regState.clsName) {
      showToast('请选择点评学生');
      return;
    }

    const listSchool = regState.listSchool || activeSchoolName() || DEFAULT_SCHOOL;
    const access = checkSingleRoleSchoolAccess(listSchool);
    if (!access.allowed) {
      regState.landingError = 'no-perm';
      regState.landingErrorMsg = '无权登记本校点评卡';
      renderCardReg();
      showToast('无权登记本校点评卡');
      return;
    }

    /* 2. 提交瞬间学生资格、绑定状态与 30 天补登宽限期二次复核 */
    if (regState.simUnbindBeforeSubmit) {
      regState.simUnbindBeforeSubmit = false;
      if (ROLE === 'parent') {
        const unboundList = loadUnboundKids();
        if (regState.studentName && !unboundList.includes(regState.studentName)) {
          unboundList.push(regState.studentName);
          saveUnboundKids(unboundList);
        }
      }
      regState.studentName = '';
      regState.clsName = '';
      regState.clsKey = '';
      regState.studentStatus = 0;
      regState.studentStatusLabel = '';
      regState.studentDiffDays = 0;
      const unbindMsg = ROLE === 'parent' ? '您与该学生的绑定关系已失效，无法登记' : '请重新选择学生';
      regState.studentWarning = unbindMsg;
      renderCardReg();
      showToast(unbindMsg);
      return;
    }

    if (regState.simExpireMakeupOnSubmit) {
      regState.simExpireMakeupOnSubmit = false;
      regState.studentName = '';
      regState.clsName = '';
      regState.clsKey = '';
      regState.studentWarning = '该学生已超毕业/离校补登期，请重新选择';
      renderCardReg();
      showToast('该学生已超毕业/离校补登期，请重新选择');
      return;
    }

    if (ROLE === 'parent') {
      const boundKids = getParentBoundKidsAtSchool(listSchool);
      const hitKid = boundKids.find(k => k.name === regState.studentName);
      if (!hitKid) {
        regState.studentName = '';
        regState.clsName = '';
        regState.clsKey = '';
        regState.studentStatus = 0;
        regState.studentStatusLabel = '';
        regState.studentDiffDays = 0;
        regState.studentWarning = '您与该学生的绑定关系已失效，无法登记';
        renderCardReg();
        showToast('您与该学生的绑定关系已失效，无法登记');
        return;
      }
      if (hitKid.expiredMakeup) {
        regState.studentName = '';
        regState.clsName = '';
        regState.clsKey = '';
        regState.studentWarning = '该学生已超毕业/离校补登期，请重新选择';
        renderCardReg();
        showToast('该学生已超毕业/离校补登期，请重新选择');
        return;
      }
    } else {
      const scoped = getTeacherScopedClasses();
      if (!scoped.some(c => c.k === regState.clsKey || c.full === regState.clsName)) {
        regState.studentName = '';
        regState.clsName = '';
        regState.clsKey = '';
        regState.studentWarning = '请重新选择学生';
        renderCardReg();
        showToast('请重新选择学生');
        return;
      }
      /* 教师端复核学生当前是否跨过 30 天补登期 */
      const clsRoster = getRosterStudentsOfClass(regState.clsKey, regState.clsName);
      const hitStu = clsRoster.find(s => s.name === regState.studentName);
      if (hitStu && hitStu.expiredMakeup) {
        regState.studentName = '';
        regState.clsName = '';
        regState.clsKey = '';
        regState.studentWarning = '该学生已超毕业/离校补登期，请重新选择';
        renderCardReg();
        showToast('该学生已超毕业/离校补登期，请重新选择');
        return;
      }
    }

    if (isPendingAuditStudent(regState.studentName, regState.clsName)) {
      regState.simPendingStu = false;
      showToast('该学生处于注册待审核状态，尚未正式入册，无法登记');
      return;
    }

    if (regState.simStuChangedBeforeSubmit) {
      regState.simStuChangedBeforeSubmit = false;
      regState.studentStatus = 2;
      regState.studentStatusLabel = '已离校（补登期）';
      regState.studentWarning = '学生信息已变更，请核对最新学籍状态后再次点击提交';
      renderCardReg();
      showToast('学生信息已变更，请核对');
      return;
    }

    let validCnt = 0;
    let validScore = 0;
    regState.cardList.forEach(entry => {
      const c = getCard(entry.cardNo);
      if (c && !isCardEvalContentDeleted(c)) {
        validCnt++;
        validScore += Number(c.score) || 0;
      }
    });
    if (!validCnt) {
      showToast('关联的指标维度/点评项已删除');
      return;
    }

    confirmDialog(
      '提交登记确认',
      `确认将这 ${validCnt} 张点评卡（预计 +${validScore} ★）登记给「${regState.studentName}」吗？`,
      () => executeCardRegSubmit(listSchool),
      '确认提交'
    );
  };

  function executeCardRegSubmit(listSchool) {
    if (regState.submitting) return;
    regState.submitting = true;
    const cards = loadCards();
    const evals = loadCardEvals();
    const succeeded = [];
    const failed = [];
    const isMakeup = (regState.studentStatus === 1 || regState.studentStatus === 2);

    try {
      regState.cardList.forEach(entry => {
        const liveCard = cards.find(c => c.cardNo === entry.cardNo);
        if (!liveCard || liveCard.status === 'inactive') {
          failed.push({
            cardNo: entry.cardNo,
            cardName: liveCard ? liveCard.cardName : '德育点评卡',
            score: liveCard ? liveCard.score : 0,
            reason: '该点评卡暂不可用',
            fixable: false
          });
          return;
        }
        /* 轮次凭证一致性核验（如提交前学校后台刚完成清点重置 cycle+1） */
        if ((liveCard.cycleCount || 1) !== (entry.scannedCycle || 1)) {
          failed.push({
            cardNo: liveCard.cardNo,
            cardName: liveCard.cardName,
            score: liveCard.score,
            reason: '卡片已更新，请重新扫码',
            fixable: false
          });
          return;
        }
        /* 并发已被他人抢先登记 */
        if (liveCard.status === 'used') {
          failed.push({
            cardNo: liveCard.cardNo,
            cardName: liveCard.cardName,
            score: liveCard.score,
            reason: '该点评卡已登记使用',
            fixable: false
          });
          return;
        }
        /* 学校后台抢先作废 */
        if (liveCard.status === 'void') {
          failed.push({
            cardNo: liveCard.cardNo,
            cardName: liveCard.cardName,
            score: liveCard.score,
            reason: '该点评卡已作废',
            fixable: false
          });
          return;
        }
        /* 学校后台抢先删除关联维度或指定表扬项 */
        if (isCardEvalContentDeleted(liveCard)) {
          failed.push({
            cardNo: liveCard.cardNo,
            cardName: liveCard.cardName,
            score: liveCard.score,
            reason: '关联的指标维度/点评项已删除',
            fixable: false
          });
          return;
        }
        /* 二级维度未配置通用表扬项时仍允许按通用表扬正常录入计分 */
        const finalItem = resolveCardPraiseItem(liveCard) || '通用表扬';
        /* 提交瞬间所选发卡老师刚离职：仅暂停该单张卡，其余未选或选了在职老师的有效卡照常入账！ */
        if (entry.teacherName && !isTeacherCurrentlyActive(entry.teacherName, listSchool)) {
          failed.push({
            cardNo: liveCard.cardNo,
            cardName: liveCard.cardName,
            score: liveCard.score,
            teacherName: entry.teacherName,
            scannedCycle: entry.scannedCycle || 1,
            reason: '请重选或清除发卡老师（所选发卡老师已离职）',
            fixable: true
          });
          return;
        }

        /* 原子核销入账：实卡置为 used + 生成 1 条评价记录 + 学生入账 1 次（未选发卡老师严格记录为 --） */
        const timeText = nextEvalTimeText();
        const dimFullText = formatFullDimension(liveCard);
        const finalTeacher = entry.teacherName ? entry.teacherName : '--';
        const curCycle = liveCard.cycleCount || 1;

        liveCard.status = 'used';
        liveCard.usedInfo = {
          studentName: regState.studentName,
          clsKey: regState.clsKey || clsKeyOfName(regState.clsName),
          clsName: regState.clsName,
          teacherName: finalTeacher,
          dimFullText,
          itemName: finalItem,
          registrantRole: ROLE,
          registrantAccount: getAccountId(),
          cycleCount: curCycle,
          isMakeup,
          revoked: false,
          usedAt: timeText
        };

        const registrantName = ROLE === 'teacher' ? (typeof curUserName === 'function' ? curUserName() : '王瑶') : (regState.parentName || '家长');
        const rec = {
          id: 'cev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
          cardNo: liveCard.cardNo,
          relatedCardNo: liveCard.cardNo,
          evalSource: 'CARD_REG',
          evalSourceText: `点评卡登记（${registrantName}）`,
          cardName: liveCard.cardName || '德育点评卡',
          cardCycle: curCycle,
          schoolId: resolveCanonicalSchoolId(liveCard.schoolId || liveCard.school || listSchool),
          school: listSchool,
          studentName: regState.studentName,
          studentGirl: !!regState.studentGirl,
          clsKey: regState.clsKey || clsKeyOfName(regState.clsName),
          clsName: regState.clsName,
          teacherName: finalTeacher,
          dimKey: liveCard.dimKey,
          dimName: liveCard.dimName,
          secondDimName: liveCard.secondDimName || '',
          dimFullText,
          itemName: finalItem,
          score: Number(liveCard.score) || 5,
          date: DEMO_DATE,
          timeText,
          registrantRole: ROLE,
          isMakeup,
          studentStatus: regState.studentStatus,
          studentStatusLabel: regState.studentStatusLabel || '',
          archiveSchoolYear: isMakeup ? '2025-2026学年' : '',
          revoked: false,
          createdAt: Date.now()
        };

        evals.unshift(rec);
        succeeded.push({
          cardNo: liveCard.cardNo,
          cardName: liveCard.cardName || '德育点评卡',
          score: rec.score,
          dimFullText,
          itemName: finalItem,
          teacherName: finalTeacher,
          rec
        });
      });

      if (succeeded.length) {
        saveCards(cards);
        saveCardEvals(evals);
      }

      /* 同步挂载本次成功入账记录到当前端视图 */
      if (succeeded.length) {
        if (ROLE === 'teacher') {
          succeeded.slice().reverse().forEach(s => mountRecordInTeacher(s.rec));
          try {
            if (typeof applyTevFilter === 'function') applyTevFilter();
            if (typeof evMoreSync === 'function') evMoreSync();
          } catch {}
        } else {
          succeeded.slice().reverse().forEach(s => mountRecordInParent(s.rec, true));
          try {
            if (typeof kidInfo !== 'undefined' && kidInfo[regState.studentName] && typeof curKid !== 'undefined' && curKid !== regState.studentName && typeof window.idPick === 'function') {
              window.idPick(regState.studentName);
            }
            syncParentEvalView();
          } catch {}
        }

        try {
          window.MiniappStateHub?.log(
            '素质评价',
            '点评卡批量登记',
            `${regState.studentName}（${regState.clsName}${isMakeup ? '·补登归档' : ''}）成功 ${succeeded.length} 张 / 失败 ${failed.length} 张`
          );
        } catch {}
      }

      regState.submitResult = {
        studentName: regState.studentName,
        clsName: regState.clsName,
        isMakeup,
        succeeded,
        failed
      };
      regState.cardList = [];
      regState.dirty = false;
      renderCardReg();

      if (succeeded.length && !failed.length) {
        showToast(`登记成功（共 ${succeeded.length} 张）`);
      } else if (succeeded.length && failed.length) {
        showToast(`部分成功：成功 ${succeeded.length} 张，失败 ${failed.length} 张`);
      } else {
        showToast('本次未登记成功，请查看原因');
      }
    } finally {
      regState.submitting = false;
    }
  };

  /* ---------- 教师端：挂载点评记录（严格统计隔离：isMakeup 严禁计入在读班级实时排行）与软撤回 ---------- */
  const mountedTeacherIds = new Set();

  function mountRecordInTeacher(rec) {
    if (ROLE !== 'teacher' || !rec || rec.revoked || mountedTeacherIds.has(rec.id)) return;
    if ((rec.school || DEFAULT_SCHOOL) !== (regState.activeTeacherSchool || DEFAULT_SCHOOL)) return;
    const listEl = document.getElementById('ev-list');
    if (!listEl) return;
    mountedTeacherIds.add(rec.id);

    const girl = typeof window.tevGirl === 'function' ? window.tevGirl(rec.studentName) : !!rec.studentGirl;
    const dimLabel = rec.dimFullText || rec.dimName;
    const clsSub = rec.isMakeup
      ? `${rec.clsName} · ${rec.archiveSchoolYear || '原学年'}（${rec.studentStatus === 1 ? '已毕业补登' : '已离校补登'}）`
      : rec.clsName;
    const tchDisplay = rec.teacherName || '--';

    const d = document.createElement('div');
    d.className = 'card ev-rec';
    d.style.padding = '13px 14px';
    d.dataset.cardEvId = rec.id;
    d.dataset.cardno = rec.cardNo;
    d.dataset.isMakeup = rec.isMakeup ? '1' : '';
    d.dataset.n = `${rec.studentName} ${tchDisplay} ${rec.itemName} ${rec.cardNo}`;
    d.dataset.t = 'praise';
    d.dataset.dim = rec.dimKey;
    d.dataset.cls = rec.clsKey;
    d.dataset.tch = tchDisplay === '--' ? '王瑶' : tchDisplay;
    d.dataset.obj = 'stu';
    d.dataset.d = rec.date || DEMO_DATE;
    d.setAttribute('onclick', 'tevDetail(this)');
    d.innerHTML = `<div class="row">`
      + `<div class="avatar${girl ? ' girl' : ''}" onclick="event.stopPropagation();tevAvatarGo(this)">${esc(rec.studentName.slice(-1))}</div>`
      + `<div style="flex:1;min-width:0"><div style="font-size:14.5px;font-weight:700">${esc(rec.studentName)}</div><div class="muted">${esc(clsSub)}</div></div>`
      + `<span class="chip teal plain">表扬</span>`
      + `<b style="font-size:15px;color:var(--navy)">+${esc(rec.score)} <span style="color:#FFC53D">★</span></b>`
      + `</div>`
      + `<div style="background:#F7F9FB;border-radius:10px;padding:8px 12px;margin-top:10px">`
      + `<div class="kv"><span class="k">点评维度</span><span class="v">${esc(dimLabel)}</span></div>`
      + `<div class="kv"><span class="k">点评项目</span><span class="v">${esc(rec.itemName)}</span></div>`
      + `<div class="kv"><span class="k">点评老师</span><span class="v">${esc(tchDisplay)}</span></div>`
      + `</div>`
      + `<div class="muted" style="margin-top:8px">${esc(rec.timeText)}</div>`;

    listEl.prepend(d);

    /* 统计隔离铁律：补登期（isMakeup === true）记录仅归入历史学年班级快照与个人报告，绝对禁止调用 epStus / rkCountStu 污染当前在读班实时表现排行！ */
    try {
      if (!rec.isMakeup) {
        if (typeof epStus === 'function') {
          const es = epStus(rec.clsKey).find(x => x[0] === rec.studentName);
          if (es) es[2] += 1;
        }
        if (typeof rkCountStu === 'function') rkCountStu(rec.clsKey, rec.studentName, true, rec.score, 1);
        if (typeof epRender === 'function') epRender();
        if (typeof rkRender === 'function') rkRender();
      }
      if (typeof applyTevFilter === 'function') applyTevFilter();
      if (typeof evMoreSync === 'function') evMoreSync();
    } catch {}
  }

  /* 教师端软撤回（删除）某条点评卡记录的核心原子函数 */
  function softRevokeCardEvaluation(targetId, revokedByName) {
    const evals = loadCardEvals();
    const rec = evals.find(x => x.id === targetId);
    if (!rec) return { ok: false, reason: 'not-found' };
    if (rec.revoked) return { ok: false, reason: 'already-revoked', rec };

    rec.revoked = true;
    rec.revokedBy = revokedByName || '王瑶老师';
    rec.revokedAt = nextEvalTimeText();
    saveCardEvals(evals);

    /* 同步标记同轮次实体卡 usedInfo.revoked = true（绝不改变 card.status，也绝不影响已重置的新轮次卡片与新学生！） */
    const cards = loadCards();
    const card = cards.find(c => c.cardNo === rec.cardNo);
    if (card && card.usedInfo && (card.cycleCount || 1) === (rec.cardCycle || 1)) {
      card.usedInfo.revoked = true;
      saveCards(cards);
    }
    mountedTeacherIds.delete(targetId);

    try {
      window.MiniappStateHub?.log(
        '素质评价',
        '撤回点评卡点评（软撤回）',
        `撤回 ${rec.studentName} 的卡号 ${rec.cardNo}（第${rec.cardCycle || 1}轮）+${rec.score}★，实体卡状态保持「${card ? cardStatusCn(card.status) : '已使用'}」不变`
      );
    } catch {}

    return { ok: true, rec, card };
  }

  function hookTeacherDelete() {
    if (ROLE !== 'teacher') return;

    /* 优先拦截 tevDelDo（teacher.js 点击删除确认按钮的真实入口，防止在拦截时提前调用 closeSheet 或弹出“已删除”假提示！） */
    if (typeof window.tevDelDo === 'function' && !window.tevDelDo.__cardHooked) {
      const origTevDelDo = window.tevDelDo;
      window.tevDelDo = function () {
        if (regState.simDeletePermRevoked) {
          const okBtn = document.querySelector('#sheet-body .btn.red');
          if (okBtn) { okBtn.disabled = true; okBtn.style.opacity = '0.45'; okBtn.style.pointerEvents = 'none'; }
          showToast('权限已变更，请重新查看');
          return;
        }
        const cardEl = typeof tedCard !== 'undefined' ? tedCard : null;
        const targetId = (cardEl && cardEl.dataset) ? cardEl.dataset.cardEvId : '';
        const rec = targetId ? loadCardEvals().find(x => x.id === targetId) : null;
        if (regState.simArchivedCycle || (rec && rec.archivedCycle)) {
          showToast('已归档周期的评价记录不支持撤销');
          return;
        }
        if (regState.simScoreLedgerMismatch || (rec && rec.ledgerScoreMismatch)) {
          regState.simScoreLedgerMismatch = false;
          showToast('点评与积分记录不一致，请核对');
          return;
        }
        if (targetId && (!rec || rec.revoked)) {
          closeHalfSheet();
          if (cardEl) cardEl.remove();
          try { tedCard = null; window.applyTevFilter?.(); if (typeof curScreen !== 'undefined' && curScreen === 'sc-stuev') window.sevRender?.(); } catch {}
          showToast('该点评已撤销');
          return;
        }
        return origTevDelDo.apply(this, arguments);
      };
      window.tevDelDo.__cardHooked = true;
    }

    /* 增强删除确认半屏文案：明确提示扣回分值且实体卡当前状态不变 */
    if (typeof window.tevDelConfirm === 'function' && !window.tevDelConfirm.__cardHooked) {
      const origConfirm = window.tevDelConfirm;
      window.tevDelConfirm = function () {
        const cardEl = typeof tedCard !== 'undefined' ? tedCard : null;
        const evId = cardEl && cardEl.dataset ? cardEl.dataset.cardEvId : '';
        const rec = evId ? loadCardEvals().find(x => x.id === evId) : null;
        if (regState.simArchivedCycle || (rec && rec.archivedCycle)) {
          showToast('已归档周期的评价记录不支持撤销');
          return;
        }
        if (evId) {
          if (rec && rec.revoked) {
            closeHalfSheet();
            cardEl.remove();
            showToast('该点评已撤销');
            return;
          }
          openHalfSheet(
            '<h3>删除点评</h3>'
            + '<div style="font-size:13px;color:var(--ink-2);line-height:1.8;margin:6px 0 16px">删除后该条点评从两端列表移除，对应星星与统计同步扣回，且不可恢复；家长侧已推送的消息会保留并标为「该点评已被老师撤回」。</div>'
            + '<button class="btn red blk" onclick="tevDelDo()">确认</button>'
            + '<button class="btn ghost blk" style="margin-top:9px" onclick="closeSheet()">取消</button>'
          );
          return;
        }
        return origConfirm.apply(this, arguments);
      };
      window.tevDelConfirm.__cardHooked = true;
    }

    if (typeof window.tedRemoveCard === 'function' && !window.tedRemoveCard.__cardHooked) {
      const origRemove = window.tedRemoveCard;
      window.tedRemoveCard = function () {
        const cardEl = typeof tedCard !== 'undefined' ? tedCard : null;
        const targetId = (cardEl && cardEl.dataset) ? cardEl.dataset.cardEvId : '';
        if (regState.simArchivedCycle) {
          showToast('已归档周期的评价记录不支持撤销');
          return;
        }
        if (regState.simDeletePermRevoked) {
          const okBtn = document.querySelector('#sheet-body .btn.red');
          if (okBtn) { okBtn.disabled = true; okBtn.style.opacity = '0.45'; okBtn.style.pointerEvents = 'none'; }
          showToast('权限已变更，请重新查看');
          return;
        }
        if (regState.simScoreLedgerMismatch) {
          regState.simScoreLedgerMismatch = false;
          showToast('点评与积分记录不一致，请核对');
          return;
        }
        if (!targetId) {
          return origRemove.apply(this, arguments);
        }
        const evals = loadCardEvals();
        const rec = evals.find(x => x.id === targetId);
        if (rec && rec.archivedCycle) {
          showToast('已归档周期的评价记录不支持撤销');
          return;
        }
        if (rec && rec.ledgerScoreMismatch) {
          showToast('点评与积分记录不一致，请核对');
          return;
        }
        if (!rec || rec.revoked) {
          /* 已由他人先撤销：仅移除残留 DOM，严禁二次扣分！ */
          if (cardEl) cardEl.remove();
          try { tedCard = null; window.applyTevFilter?.(); if (typeof curScreen !== 'undefined' && curScreen === 'sc-stuev') window.sevRender?.(); } catch {}
          showToast('该点评已撤销');
          return;
        }

        /* 标记软撤回（绝不物理删除 EVALS_KEY 数组元素！） */
        softRevokeCardEvaluation(targetId, '王瑶老师');

        /* 若该记录为补登归档记录（isMakeup === true），当初未计入 rkCountStu/epStus，此处严禁调用 origRemove 误扣当前在读班排行！ */
        if (rec.isMakeup) {
          if (cardEl) cardEl.remove();
          try {
            tedCard = null;
            window.applyTevFilter?.();
            if (typeof curScreen !== 'undefined' && curScreen === 'sc-stuev') window.sevRender?.();
          } catch {}
          return;
        }
        return origRemove.apply(this, arguments);
      };
      window.tedRemoveCard.__cardHooked = true;
    }
  }

  /* ---------- 家长端：挂载点评记录、软撤回消息保留、解绑无权限拦截与个人评价报告同步 ---------- */
  const mountedParentIds = new Set();
  const PARENT_BASE_STATS = {
    '林晓乐': { star: 12, good: 18, bad: -6, cnt: 16 },
    '林晓阳': { star: 0, good: 0, bad: 0, cnt: 0 },
    '林晓宁': { star: 0, good: 0, bad: 0, cnt: 0 },
    '林晓晴': { star: 0, good: 0, bad: 0, cnt: 0 },
    '林晓帆': { star: 0, good: 0, bad: 0, cnt: 0 }
  };

  function tagInitialParentEvalCards() {
    if (ROLE !== 'parent') return;
    document.querySelectorAll('#ev-list .ev-rec').forEach(el => {
      if (!el.dataset.stu) el.dataset.stu = '林晓乐';
    });
  }

  /* 在 #sc-evaldt 内无损切换「暂无访问权限」结果态 vs 正常/撤回详情态 */
  function showParentEvalNoPermScreen(fromScreen) {
    const sc = document.getElementById('sc-evaldt');
    if (!sc) {
      showToast('暂无访问权限');
      return;
    }
    evalDetailReturnScreen = fromScreen || (typeof curScreen !== 'undefined' && curScreen !== 'sc-evaldt' ? curScreen : 'sc-msgs');
    const pad = sc.querySelector('.body .pad');
    if (pad) {
      Array.from(pad.children).forEach(ch => {
        if (ch.id !== 'evd-noperm-box') ch.style.display = 'none';
      });
      let box = document.getElementById('evd-noperm-box');
      if (!box) {
        box = document.createElement('div');
        box.id = 'evd-noperm-box';
        pad.appendChild(box);
      }
      box.style.display = '';
      box.innerHTML = `
        <div style="padding:68px 16px 32px;text-align:center">
          <div style="width:64px;height:64px;border-radius:20px;background:#EEF2F8;color:var(--ink-2);display:flex;align-items:center;justify-content:center;margin:0 auto 16px">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
          </div>
          <div style="font-size:16px;font-weight:700;color:var(--ink)">暂无访问权限</div>
          <button type="button" class="btn pri" style="margin-top:24px;padding:10px 42px;border-radius:22px;font-size:14.5px" onclick="parentEvalDtBack()">返回</button>
        </div>
      `;
    }
    const backBtn = sc.querySelector('.sub-hd .back');
    if (backBtn) backBtn.setAttribute('onclick', 'parentEvalDtBack()');
    window.go('sc-evaldt');
  }

  function restoreParentEvalDetailDom(fromScreen) {
    const sc = document.getElementById('sc-evaldt');
    if (!sc) return;
    if (fromScreen && fromScreen !== 'sc-evaldt') evalDetailReturnScreen = fromScreen;
    const pad = sc.querySelector('.body .pad');
    if (pad) {
      const box = document.getElementById('evd-noperm-box');
      if (box) box.style.display = 'none';
      const mainCard = pad.querySelector('.card');
      if (mainCard) mainCard.style.display = '';
    }
    const backBtn = sc.querySelector('.sub-hd .back');
    if (backBtn) backBtn.setAttribute('onclick', 'parentEvalDtBack()');
  }

  window.parentEvalDtBack = function () {
    const target = evalDetailReturnScreen || 'sc-eval';
    evalDetailReturnScreen = 'sc-eval';
    window.go(target);
  };

  function fillParentEvalDetailHeader(stuName, clsName) {
    const kInfo = (typeof kidInfo !== 'undefined' && kidInfo && kidInfo[stuName]) || [stuName ? stuName.slice(-1) : '学', clsName || '3年级-2班', 0, 'assets/avatar-boy.png'];
    const dtRow = document.querySelector('#sc-evaldt .card .row');
    if (dtRow) {
      const av = dtRow.children[0], info = dtRow.children[1];
      if (av) { av.textContent = kInfo[0]; av.style.backgroundImage = `url(${kInfo[3]})`; }
      if (info && info.children.length >= 2) {
        info.children[0].textContent = stuName;
        info.children[1].textContent = clsName || String(kInfo[1] || '').split(' · ')[0];
      }
    }
  }

  /* 打开家长端某条点评卡消息（先实时校验孩子绑定关系 -> 再判撤回态 -> 再开只读详情） */
  window.openParentCardEvalMsg = function (recId) {
    const origin = (typeof curScreen !== 'undefined' && curScreen) ? curScreen : 'sc-msgs';
    if (typeof window.markRead === 'function') window.markRead('cardev-' + recId);
    const rec = loadCardEvals().find(r => r.id === recId);
    if (!rec) {
      showParentEvalNoPermScreen(origin);
      return;
    }
    /* 1. 查看前已解除绑定：严格拦截展示「暂无访问权限」，绝不泄露学生与评价详情！ */
    if (!isKidCurrentlyBound(rec.studentName)) {
      showParentEvalNoPermScreen(origin);
      return;
    }
    /* 2. 已被老师删除（软撤回）：展示「该点评已被老师撤回」撤回结果页 + 返回按钮 */
    if (rec.revoked) {
      restoreParentEvalDetailDom(origin);
      fillParentEvalDetailHeader(rec.studentName, rec.clsName);
      if (typeof window.evRevoked === 'function') {
        window.evRevoked(rec.timeText, rec.revokedBy || '王瑶老师', rec.studentName);
      }
      return;
    }
    /* 3. 绑定有效且记录未撤回：打开正常只读详情 */
    if (typeof curKid !== 'undefined' && curKid !== rec.studentName && typeof window.idPick === 'function') {
      window.idPick(rec.studentName);
    }
    let cardEl = document.getElementById('ev-rec-' + rec.id);
    if (!cardEl) {
      mountRecordInParent(rec, false);
      cardEl = document.getElementById('ev-rec-' + rec.id);
    }
    if (cardEl && typeof window.evDetail === 'function') {
      evalDetailReturnScreen = origin;
      window.evDetail(cardEl);
    } else {
      window.go('sc-eval');
    }
  };

  function upsertParentEvalMessage(rec) {
    if (ROLE !== 'parent' || !rec) return;
    const grp = document.querySelector('#msg-grp-today .card') || document.querySelector('#sc-msgs .body .card');
    if (!grp) return;
    let row = document.getElementById('msg-cardev-' + rec.id);
    const isNew = !row;
    const hadUnread = row ? !!row.querySelector('.unread-dot') : true;
    if (!row) {
      row = document.createElement('div');
      row.className = 'lv-item';
      row.id = 'msg-cardev-' + rec.id;
      row.dataset.cat = 'eval';
      row.dataset.eval = '1';
      row.dataset.ago = '0';
      row.dataset.stu = rec.studentName;
      row.dataset.cardEvId = rec.id;
    }
    row.onclick = function () {
      window.openParentCardEvalMsg(rec.id);
    };

    const summaryText = rec.revoked
      ? '该点评已被老师撤回'
      : `${rec.dimFullText || rec.dimName} · 表扬 · ${rec.itemName} +${rec.score}★ · 点评卡${rec.teacherName && rec.teacherName !== '--' ? ' · ' + rec.teacherName : ''}`;

    row.innerHTML = `
      <div class="lv-ico pink" style="position:relative">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.8l2.2 4.4 4.8.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8-3.5-3.4 4.8-.7z"/></svg>
        ${hadUnread ? `<span class="unread-dot" data-m="cardev-${esc(rec.id)}" style="position:absolute;right:-2px;top:-2px;width:8px;height:8px;border-radius:50%;background:#F05542;border:1.5px solid #fff"></span>` : ''}
      </div>
      <div style="flex:1;min-width:0">
        <div class="t1"><span class="tt">${esc(rec.studentName)}收到素质评价点评</span><span class="lv-time">${esc(rec.timeText)}</span></div>
        <div class="t2">${esc(summaryText)}</div>
      </div>
    `;

    if (isNew) grp.prepend(row);
    try { window.applyMsgFilter?.(); } catch {}
  }

  function mountRecordInParent(rec, syncMsg) {
    if (ROLE !== 'parent' || !rec) return;
    /* 消息列表始终保留该条点评消息（即使后续已软撤回或孩子解绑，点击时再按规则走撤回态或暂无访问权限拦截） */
    if (syncMsg) upsertParentEvalMessage(rec);

    /* #ev-list 有效点评明细：严格过滤掉 rec.revoked === true 的软撤回记录！ */
    const existingEl = document.getElementById('ev-rec-' + rec.id);
    if (rec.revoked) {
      if (existingEl) existingEl.remove();
      mountedParentIds.delete(rec.id);
      return;
    }
    if (mountedParentIds.has(rec.id) && existingEl) return;
    if (typeof kidInfo !== 'undefined' && !kidInfo[rec.studentName]) return;
    const listEl = document.getElementById('ev-list');
    if (!listEl) return;
    mountedParentIds.add(rec.id);

    const kInfo = (typeof kidInfo !== 'undefined' && kidInfo[rec.studentName]) || ['乐', rec.clsName, 0, 'assets/avatar-boy.png'];
    const dimLabel = rec.dimFullText || rec.dimName;
    const tchDisplay = rec.teacherName || '--';
    const clsSub = rec.isMakeup ? `${rec.clsName} · ${rec.archiveSchoolYear || '原学年'}（补登归档）` : rec.clsName;

    const d = document.createElement('div');
    d.className = 'card ev-rec';
    d.id = 'ev-rec-' + rec.id;
    d.style.padding = '13px 14px';
    d.dataset.cardEvId = rec.id;
    d.dataset.cardno = rec.cardNo;
    d.dataset.stu = rec.studentName;
    d.dataset.clsName = clsSub;
    d.dataset.n = `${tchDisplay} ${rec.itemName} ${rec.cardNo}`;
    d.dataset.t = 'praise';
    d.dataset.dim = rec.dimKey;
    d.dataset.d = rec.date || DEMO_DATE;
    d.setAttribute('onclick', 'evDetail(this)');
    d.innerHTML = `<div class="row">`
      + `<div style="width:40px;height:40px;border-radius:50%;background:url(${esc(kInfo[3])}) center/cover no-repeat #EAF3FF;color:transparent;display:flex;align-items:center;justify-content:center;font-weight:700;flex-shrink:0">${esc(kInfo[0])}</div>`
      + `<div style="flex:1;min-width:0"><div style="font-size:14.5px;font-weight:700">${esc(rec.studentName)}</div><div class="muted">${esc(clsSub)}</div></div>`
      + `<span class="chip teal plain">表扬</span>`
      + `<b style="font-size:15px;color:var(--navy)">+${esc(rec.score)} <span style="color:#FFC53D">★</span></b>`
      + `</div>`
      + `<div style="background:#F7F9FB;border-radius:10px;padding:8px 12px;margin-top:10px">`
      + `<div class="kv"><span class="k">点评维度</span><span class="v">${esc(dimLabel)}</span></div>`
      + `<div class="kv"><span class="k">点评项目</span><span class="v">${esc(rec.itemName)}</span></div>`
      + `<div class="kv"><span class="k">点评老师</span><span class="v">${esc(tchDisplay)}</span></div>`
      + `</div>`
      + `<div class="muted" style="margin-top:8px">${esc(rec.timeText)}</div>`;

    listEl.prepend(d);
  }

  function syncAllParentEvalsFromStorage() {
    if (ROLE !== 'parent') return;
    const all = loadCardEvals();
    /* 移除已被软撤回的 DOM 卡片，更新消息摘要 */
    all.slice().reverse().forEach(rec => {
      mountRecordInParent(rec, true);
    });
    syncParentEvalView();
  }

  function syncParentEvalView() {
    if (ROLE !== 'parent') return;
    tagInitialParentEvalCards();
    const kid = (typeof curKid !== 'undefined' && curKid) ? curKid : '林晓乐';
    const kInfo = (typeof kidInfo !== 'undefined' && kidInfo[kid]) || ['乐', '3年级-2班', 0, 'assets/avatar-boy.png'];
    const hdRow = document.querySelector('#sc-eval .eval-hd .row');
    if (hdRow) {
      const av = hdRow.children[0];
      const nmWrap = hdRow.children[1]?.firstElementChild;
      if (av) {
        av.textContent = kInfo[0];
        av.style.backgroundImage = `url(${kInfo[3]})`;
      }
      if (nmWrap) {
        nmWrap.innerHTML = `${esc(kid)} <span style="font-size:12px;font-weight:400;color:rgba(255,255,255,.85)">${esc(String(kInfo[1] || '').split(' · ')[0])}</span>`;
      }
    }

    const base = PARENT_BASE_STATS[kid] || { star: 0, good: 0, bad: 0, cnt: 0 };
    /* 严格过滤 !r.revoked：被老师撤回的点评立即从星星总数、表扬分与点评次数中扣回 */
    const kidCardEvals = loadCardEvals().filter(r => r.studentName === kid && !r.revoked);
    const addScore = kidCardEvals.reduce((s, r) => s + (Number(r.score) || 0), 0);
    const statEls = document.querySelectorAll('#sc-eval .eval-stats .it b');
    if (statEls.length >= 4) {
      statEls[0].textContent = base.star + addScore;
      statEls[1].textContent = base.good + addScore;
      statEls[2].textContent = base.bad;
      statEls[3].textContent = base.cnt + kidCardEvals.length;
    }

    if (typeof window.applyEvFilter === 'function') window.applyEvFilter();
  }

  /* 个人评价报告联动：将未撤回的点评卡记录（含毕业/离校补登归档记录）同步纳入该学生的个人评价报告 */
  function hookEvaluationReport() {
    if (typeof window.repRows !== 'function' || window.repRows.__cardHooked) return;
    const origRepRows = window.repRows;
    const dimToRepKey = { moral: 'de', intel: 'zh', sport: 'ti', art: 'me', labor: 'lao' };
    window.repRows = function () {
      const baseRows = origRepRows.apply(this, arguments) || [];
      let stu = '';
      try { stu = typeof window.repName === 'function' ? window.repName() : ''; } catch {}
      if (!stu) return baseRows;
      const startD = (typeof evR !== 'undefined' && evR && evR.s) ? evR.s : '0000-00-00';
      const endD = (typeof evR !== 'undefined' && evR && evR.e) ? evR.e : '9999-99-99';
      const extra = loadCardEvals()
        .filter(r => !r.revoked && r.studentName === stu && (r.date || DEMO_DATE) >= startD && (r.date || DEMO_DATE) <= endD)
        .map(r => {
          const hm = (String(r.timeText || '').match(/(\d{2}:\d{2})/) || [])[1] || '17:06';
          return {
            d: `${r.date || DEMO_DATE} ${hm}`,
            k: dimToRepKey[r.dimKey] || 'de',
            t: `${r.itemName}（点评卡）`,
            s: Number(r.score) || 5
          };
        });
      /* 对于原本无静态演示记录的毕业/离校孩子（如林晓晴），仅展示其真实补登/历史记录 */
      if (ROLE === 'parent' && stu !== '林晓乐') {
        return extra;
      }
      return extra.concat(baseRows);
    };
    window.repRows.__cardHooked = true;
  }

  function hookParentEval() {
    if (ROLE !== 'parent') return;

    /* 修复 gradUnbindDo()：解绑林晓晴时同步持久化记录已解绑状态，以供扫码隐私脱敏与消息无权限拦截校验 */
    if (typeof window.gradUnbindDo === 'function' && !window.gradUnbindDo.__cardHooked) {
      const origUnbind = window.gradUnbindDo;
      window.gradUnbindDo = function () {
        const unbound = loadUnboundKids();
        unbound.push('林晓晴');
        saveUnboundKids(unbound);
        return origUnbind.apply(this, arguments);
      };
      window.gradUnbindDo.__cardHooked = true;
    }

    if (typeof window.applyEvFilter === 'function' && !window.applyEvFilter.__cardHooked) {
      window.applyEvFilter = function () {
        tagInitialParentEvalCards();
        const kid = (typeof curKid !== 'undefined' && curKid) ? curKid : '林晓乐';
        let shown = 0;
        document.querySelectorAll('#ev-list .ev-rec').forEach(r => {
          const evId = r.dataset.cardEvId;
          if (evId) {
            const hit = loadCardEvals().find(x => x.id === evId);
            if (hit && hit.revoked) {
              r.remove();
              return;
            }
          }
          const ok = isKidCurrentlyBound(kid)
            && (r.dataset.stu || '林晓乐') === kid
            && r.dataset.n.includes(evF.q)
            && (evF.type === 'all' || r.dataset.t === evF.type)
            && (evF.dim === 'all' || r.dataset.dim === evF.dim)
            && (!evT.s || r.dataset.d >= evT.s)
            && (!evT.e || r.dataset.d <= evT.e);
          r.style.display = ok ? '' : 'none';
          if (ok) shown++;
        });
        const emp = document.getElementById('ev-empty');
        if (emp) emp.style.display = shown ? 'none' : '';
        const fbtn = document.getElementById('ev-fbtn');
        if (fbtn) fbtn.classList.toggle('act', evF.type !== 'all' || evF.dim !== 'all');
      };
      window.applyEvFilter.__cardHooked = true;
    }

    if (typeof window.idPick === 'function' && !window.idPick.__cardHooked) {
      const origPick = window.idPick;
      window.idPick = function () {
        const res = origPick.apply(this, arguments);
        syncParentEvalView();
        return res;
      };
      window.idPick.__cardHooked = true;
    }

    /* 拦截正常点评详情（含从 #sc-msgs、#sc-wxpush 服务号推送卡片或 #sc-eval 点击进入）：先校验孩子绑定关系与撤回态 */
    if (typeof window.evDetail === 'function' && !window.evDetail.__cardHooked) {
      const origDetail = window.evDetail;
      window.evDetail = function (card) {
        const origin = (typeof curScreen !== 'undefined' && curScreen && curScreen !== 'sc-evaldt') ? curScreen : evalDetailReturnScreen;
        const stu = (card && card.dataset && card.dataset.stu) || '林晓乐';
        if (!isKidCurrentlyBound(stu)) {
          showParentEvalNoPermScreen(origin);
          return;
        }
        const evId = card && card.dataset ? card.dataset.cardEvId : '';
        if (evId) {
          const rec = loadCardEvals().find(x => x.id === evId);
          if (rec && rec.revoked) {
            restoreParentEvalDetailDom(origin);
            fillParentEvalDetailHeader(rec.studentName, rec.clsName);
            window.evRevoked(rec.timeText, rec.revokedBy || '王瑶老师', rec.studentName);
            return;
          }
        }
        restoreParentEvalDetailDom(origin);
        const res = origDetail.apply(this, arguments);
        try {
          fillParentEvalDetailHeader(stu, card?.dataset?.clsName);
        } catch {}
        return res;
      };
      window.evDetail.__cardHooked = true;
    }

    /* 拦截撤回态详情页（含 #sc-msgs 与 #sc-wxpush 静态撤回卡片）：先校验孩子绑定关系，未解绑则展示标准撤回结果态+返回按钮 */
    if (typeof window.evRevoked === 'function' && !window.evRevoked.__cardHooked) {
      const origRevoked = window.evRevoked;
      window.evRevoked = function (time, tch, stuName) {
        const origin = (typeof curScreen !== 'undefined' && curScreen && curScreen !== 'sc-evaldt') ? curScreen : evalDetailReturnScreen;
        const targetStu = stuName || '林晓乐';
        if (!isKidCurrentlyBound(targetStu)) {
          showParentEvalNoPermScreen(origin);
          return;
        }
        restoreParentEvalDetailDom(origin);
        const res = origRevoked.apply(this, [time, tch]);
        const infoBox = document.getElementById('evd-info');
        if (infoBox && !infoBox.querySelector('.cr-revoked-back')) {
          infoBox.insertAdjacentHTML(
            'beforeend',
            '<div style="font-size:13.5px;font-weight:700;color:var(--ink);margin-top:8px">该点评已被老师撤回</div>'
            + '<button type="button" class="btn ghost blk cr-revoked-back" style="margin-top:14px;border-radius:20px" onclick="parentEvalDtBack()">返回</button>'
          );
        }
        return res;
      };
      window.evRevoked.__cardHooked = true;
    }
  }

  /* ---------- 扫一扫相机联动、首页相机授权拦截、未登录续接与换号/切身份严格清空 ---------- */
  function hookScanAndLogin() {
    /* 1. 教师端首页「扫一扫」按钮相机未授权拦截（不触碰首次引导知悉状态） */
    const homeScanBtn = document.getElementById('home-scan');
    if (homeScanBtn && !homeScanBtn.__cardCamHooked) {
      homeScanBtn.addEventListener('click', ev => {
        if (regState.cameraAuth === 'denied') {
          ev.stopPropagation();
          ev.preventDefault();
          ensureCameraAuthorized('sc-home', () => {
            cardScanMode = false;
            recycleScanMode = false;
            window.go('sc-scan');
          });
        }
      }, true);
      homeScanBtn.__cardCamHooked = true;
    }

    /* 2. 家长端 scanOpen 相机未授权拦截（从首页点扫一扫直达相机，不改写引导知悉状态） */
    if (ROLE === 'parent' && typeof window.scanOpen === 'function' && !window.scanOpen.__cardCamHooked) {
      const origScanOpen = window.scanOpen;
      window.scanOpen = function (from, expect) {
        if (regState.cameraAuth === 'denied') {
          ensureCameraAuthorized(from || 'sc-home', () => origScanOpen.apply(this, [from, expect]));
          return;
        }
        return origScanOpen.apply(this, arguments);
      };
      window.scanOpen.__cardCamHooked = true;
    }

    /* 3. 相机取景页点击与返回拦截 */
    const cam = document.querySelector('#sc-scan .scan-cam');
    if (cam && !cam.__cardScanHooked) {
      cam.addEventListener('click', ev => {
        if (ev.target.closest('#rcy-scan-tray')) return;
        if (ev.target.closest('.scan-back')) {
          if (recycleScanMode) {
            ev.stopPropagation();
            ev.preventDefault();
            window.cancelRecycleScan();
            return;
          }
          if (cardScanMode) {
            ev.stopPropagation();
            ev.preventDefault();
            const ret = cardScanAppend ? 'sc-cardreg' : (cardScanReturn || 'sc-eval');
            cardScanMode = false;
            cardScanAppend = false;
            syncScanDemoByMode('home');
            window.go(ret);
          }
          return;
        }
        if (recycleScanMode) {
          ev.stopPropagation();
          ev.preventDefault();
          window.scanCardIntoRecycleQueue();
          return;
        }
        if (cardScanMode) {
          ev.stopPropagation();
          ev.preventDefault();
          const nextCard = firstUnusedCard(cardScanAppend ? regState.listSchool : undefined);
          window.scanMoralCard(nextCard ? nextCard.cardNo : 'DP2612101001100029', {
            from: cardScanReturn || 'sc-eval',
            append: cardScanAppend
          });
        }
      }, true);
      cam.__cardScanHooked = true;
    }

    /* 4. 手动切换教师 / 家长身份时：严格清空未提交待登记清单与暂存卡（切换后须重新扫码！） */
    if (typeof window.idToTeacher === 'function' && !window.idToTeacher.__cardHooked) {
      const origToTch = window.idToTeacher;
      window.idToTeacher = function () {
        clearUncommittedDraft(true);
        return origToTch.apply(this, arguments);
      };
      window.idToTeacher.__cardHooked = true;
    }
    if (typeof window.idToParent === 'function' && !window.idToParent.__cardHooked) {
      const origToPar = window.idToParent;
      window.idToParent = function () {
        clearUncommittedDraft(true);
        return origToPar.apply(this, arguments);
      };
      window.idToParent.__cardHooked = true;
    }

    /* 5. 全局路由切换钩子：退出登录清空清单、未登录同号续接 vs 换号隔离、跨页状态刷新 */
    const origGo = window.go;
    if (typeof origGo === 'function' && !origGo.__cardLoginHooked) {
      window.go = function (screen, ...rest) {
        const prevScreen = typeof curScreen !== 'undefined' ? curScreen : '';

        /* 主动退出登录跳 sc-login（非扫码触发的未登录暂存）：清空待登记清单 */
        if (screen === 'sc-login' && !regState.pendingColdStart) {
          clearUncommittedDraft(true);
        }

        /* 从登录页登录完成返回首页：同账号则重新核验刚扫的卡（不自动提交）；换了其他账号则丢弃暂存卡须重扫 */
        if (screen === 'sc-home' && regState.pendingColdStart && (prevScreen === 'sc-login' || prevScreen === 'sc-sms' || prevScreen === 'sc-auth')) {
          const pending = regState.pendingColdStart;
          regState.pendingColdStart = null;
          const r = origGo.apply(this, [screen, ...rest]);
          if (pending.accountId === getAccountId()) {
            setTimeout(() => window.scanMoralCard(pending.cardNo, pending.opts || { from: 'sc-home' }), 30);
          } else {
            clearUncommittedDraft(true);
            showToast('已切换登录账号，原暂存扫码记录已清空，请重新扫码');
          }
          return r;
        }

        if (screen === 'sc-eval') {
          syncFeaturePermButtons();
          if (ROLE === 'parent') {
            const r = origGo.apply(this, [screen, ...rest]);
            syncAllParentEvalsFromStorage();
            return r;
          }
        }

        if (screen === 'sc-msgs' && ROLE === 'parent') {
          const r = origGo.apply(this, [screen, ...rest]);
          syncAllParentEvalsFromStorage();
          return r;
        }

        if (screen === 'sc-scan') {
          if (recycleScanMode) {
            syncScanDemoByMode('recycle');
            renderRecycleScanTray();
          } else if (cardScanMode) {
            hideRecycleScanTray();
            syncScanDemoByMode('cardreg');
          } else {
            hideRecycleScanTray();
            syncScanDemoByMode('home');
          }
        } else {
          hideRecycleScanTray();
        }

        if (screen === 'sc-cardreg') {
          renderCardReg();
        }
        if (screen === 'sc-cardrecycle') {
          renderCardRecycle();
        }
        return origGo.apply(this, [screen, ...rest]);
      };
      window.go.__cardLoginHooked = true;
    }

    /* 跨标签页（同时打开教师端 + 家长端）实时监听 storage 同步撤回态与新记录 */
    window.addEventListener('storage', e => {
      if (e.key === EVALS_KEY || e.key === CARDS_KEY || e.key === UNBOUND_KIDS_KEY) {
        if (ROLE === 'parent') {
          syncAllParentEvalsFromStorage();
        } else {
          renderCardRecycle();
        }
        if (typeof curScreen !== 'undefined' && curScreen === 'sc-cardreg') renderCardReg();
      }
    });
  }

  /* ========================================================================
     右侧 ⓘ 演示说明一键触发函数集（全面对齐 v0.5 PRD，无任何旧跨身份自动跳转）
     ======================================================================== */

  /* 1. 相机未授权引导演示 */
  window.cardRegCameraDeniedDemo = function (recheckPass, triggerEntry) {
    regState.cameraAuth = 'denied';
    regState.cameraRecheckPass = recheckPass !== false;
    if (typeof closeDemo === 'function') closeDemo();
    const from = triggerEntry || ((typeof curScreen !== 'undefined' && curScreen === 'sc-home') ? 'sc-home' : 'sc-eval');
    if (from === 'sc-home') {
      window.go('sc-home');
      ensureCameraAuthorized('sc-home', () => window.go('sc-scan'));
    } else {
      window.go('sc-cardreg');
      renderCardReg();
      ensureCameraAuthorized('sc-cardreg', () => {
        recycleScanMode = false;
        hideRecycleScanTray();
        cardScanMode = true;
        cardScanAppend = true;
        cardScanReturn = 'sc-cardreg';
        syncScanDemoByMode('cardreg');
        if (ROLE === 'parent' && typeof window.scanOpen === 'function') {
          window.scanOpen('sc-cardreg', null);
        } else {
          window.go('sc-scan');
        }
      });
    }
  };

  /* 2. 无点评卡登记权限置灰与直达拦截演示 */
  window.cardRegTogglePermDemo = function (mode) {
    if (mode === 'no-perm') {
      regState.simNoRegPerm = true;
      regState.simNoScopedClass = false;
    } else if (mode === 'no-class') {
      regState.simNoRegPerm = false;
      regState.simNoScopedClass = true;
    } else if (mode === 'direct-intercept') {
      regState.simNoRegPerm = true;
      syncFeaturePermButtons();
      if (typeof closeDemo === 'function') closeDemo();
      renderCardReg();
      window.go('sc-cardreg');
      showToast('已模拟直达无权登记页：拦截提示「暂无访问权限」');
      return;
    } else {
      regState.simNoRegPerm = false;
      regState.simNoScopedClass = false;
      regState.simNoRecyclePerm = false;
      regState.simDeletePermRevoked = false;
      regState.simScoreLedgerMismatch = false;
      regState.simArchivedCycle = false;
    }
    syncFeaturePermButtons();
    if (typeof closeDemo === 'function') closeDemo();
    if (!hasCardRegFeaturePerm()) {
      window.go('sc-eval');
      showToast(mode === 'no-class'
        ? '已模拟：职务管辖范围内无任何班级，「点评卡登记」按钮已置灰'
        : '已模拟：无点评卡登记权限，「点评卡登记」按钮已置灰，点击轻提示拦截');
    } else {
      renderCardReg();
      renderCardRecycle();
      showToast('已恢复正常登记与回收权限');
    }
  };

  /* 3. 换号 / 手动切换身份清空未提交清单演示 */
  window.cardRegSwitchAccountDemo = function () {
    const nextAcc = regState.accountId === DEFAULT_ACCOUNT_ID ? '139****8899' : DEFAULT_ACCOUNT_ID;
    regState.accountId = nextAcc;
    clearUncommittedDraft(false);
    /* 若存在未登录暂存卡，换号后返回首页将自动因账号不匹配被丢弃 */
    if (regState.pendingColdStart) {
      regState.pendingColdStart = null;
    }
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    showToast(`已切换账号至 ${nextAcc}：待登记清单与引导状态已按「账号+身份」严格隔离清空，请重新扫码`);
  };

  /* 4. 职务范围合集演示（教师端） */
  window.cardRegDutyScopeDemo = function (addGrade2) {
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.extraScopeGrades = addGrade2 ? [2] : [];
    regState.treeFold = {};
    syncFeaturePermButtons();
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    showToast(addGrade2
      ? '已模拟兼任「2年级组长」：可点评学生扩展为 2年级 + 3年级任教班并集（共 6 个班）'
      : '已恢复默认职务范围（3年级-2班班主任 + 3年级-1/3班任课，共 3 个班）');
  };

  /* 5. 毕业 / 离校 ≤30天补登期 vs >30天置灰拦截演示 */
  window.cardRegMakeupPeriodDemo = function (mode) {
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.forceNonSchool = false;
    /* 确保有一张有效待登记卡在清单中，方便直接选人或提交验证 */
    if (!regState.cardList.length || regState.landingError || regState.submitResult) {
      const c = firstUnusedCard(DEFAULT_SCHOOL);
      if (c && c.status !== 'unused') {
        const cards = loadCards();
        const hit = cards.find(x => x.cardNo === 'DP2612101001100029');
        if (hit) { hit.status = 'unused'; delete hit.usedInfo; saveCards(cards); }
      }
      window.scanMoralCard('DP2612101001100029', { from: 'sc-eval' });
    } else {
      window.go('sc-cardreg');
    }

    if (typeof closeDemo === 'function') closeDemo();

    if (mode === 'day30' || mode === 'within30') {
      KID_GRAD_META['林晓晴'].changeDate = '2026-06-06'; // 距 DEMO_DATE 2026-07-06 精确第 30 天（23:59:59 内）
      const tbh = TEACHER_BUILTIN_GONE_SAMPLES.find(s => s.name === '林晓晴');
      if (tbh) tbh.changeDate = '2026-06-06';
      if (ROLE === 'parent') {
        saveUnboundKids(loadUnboundKids().filter(n => n !== '林晓晴'));
        window.cardRegPickStu('林晓晴', 'c61', '6年级-1班', 1, 1, '已毕业（补登期）', 30, true);
        showToast('已切换林晓晴至毕业第 30 天（23:59:59 内补登期有效）：提交后归入原班级快照，不计入在读排行');
      } else {
        regState.includeTeacherGradSample = true;
        window.cardRegPickStu('林晓晴', 'c61', '6年级-1班', 1, 1, '已毕业（补登期）', 30, true);
        showToast('已切换林晓晴至毕业第 30 天（23:59:59 内补登期有效）：提交后标补登归档，不计入在读排行');
      }
      return;
    }

    if (mode === 'day31' || mode === 'over30') {
      KID_GRAD_META['林晓晴'].changeDate = '2026-06-05'; // 距 DEMO_DATE 2026-07-06 精确第 31 天（00:00:00 超期）
      const tbh = TEACHER_BUILTIN_GONE_SAMPLES.find(s => s.name === '林晓晴');
      if (tbh) tbh.changeDate = '2026-06-05';
      if (regState.studentName === '林晓晴') {
        regState.studentName = '';
        regState.clsKey = '';
        regState.clsName = '';
        regState.studentStatus = 0;
        regState.studentStatusLabel = '';
        renderCardReg();
      }
      if (ROLE === 'parent') {
        saveUnboundKids(loadUnboundKids().filter(n => n !== '林晓晴'));
        window.cardRegKidSheet();
        showToast('已切换林晓晴至毕业第 31 天（00:00:00 起超期）：整行置灰不可选，提示已超 30 天补登期');
      } else {
        regState.includeTeacherGradSample = true;
        regState.treeFold = { 'g:3': false, 'c:c32': false };
        window.cardRegTeacherStuSheet();
        showToast('已切换林晓晴至毕业第 31 天（00:00:00 起超期）：整行置灰不可选，提示已超 30 天补登期');
      }
      return;
    }

    if (mode === 'expire-on-submit') {
      if (ROLE === 'parent') {
        saveUnboundKids(loadUnboundKids().filter(n => n !== '林晓晴'));
        window.cardRegPickStu('林晓晴', 'c61', '6年级-1班', 1, 1, '已毕业（补登期）', 30, true);
      } else {
        window.cardRegPickStu('陈思远', 'c32', '3年级-2班', 0, 2, '已离校（补登期）', 30, true);
      }
      regState.simExpireMakeupOnSubmit = true;
      showToast('已模拟：所选补登学生提交瞬间恰跨过第 30 天宽限期，点击「提交登记」将二次复核拦截');
    }
  };

  /* 6. 多卡批量清单 + 发卡老师提交瞬间离职单卡暂停 + 并发冲突部分成功（教师端可点「立即回收」仅带入成功卡） */
  window.cardRegBatchScenarioDemo = function (scenario) {
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.forceNonSchool = false;
    regState.metaSim = '';
    regState.resignedTeachers = [];

    /* 确保 029、030、031 三张种子卡恢复为待使用状态，保证一键演示每次100%可复现 */
    const cards = loadCards();
    ['DP2612101001100029', 'DP2612101001200030', 'DP2612101001200031'].forEach(no => {
      const c = cards.find(x => x.cardNo === no);
      if (c) {
        c.status = 'unused';
        c.recycledPendingReset = false;
        delete c.usedInfo;
      }
    });
    saveCards(cards);

    clearUncommittedDraft(false);
    regState.from = 'sc-eval';
    regState.listSchool = DEFAULT_SCHOOL;
    regState.studentName = '林晓乐';
    regState.clsKey = 'c32';
    regState.clsName = '3年级-2班';
    regState.studentGirl = false;
    regState.studentStatus = 0;
    regState.studentStatusLabel = '';

    regState.cardList = [
      { cardNo: 'DP2612101001100029', scannedCycle: (getCard('DP2612101001100029')?.cycleCount || 1), teacherName: ROLE === 'teacher' ? '王瑶' : '', inlineError: '' },
      { cardNo: 'DP2612101001200030', scannedCycle: (getCard('DP2612101001200030')?.cycleCount || 1), teacherName: '冯磊', inlineError: '' },
      { cardNo: 'DP2612101001200031', scannedCycle: (getCard('DP2612101001200031')?.cycleCount || 1), teacherName: '', inlineError: '' }
    ];
    regState.dirty = true;

    if (scenario === 'teacher-resigned') {
      /* 模拟冯磊老师在提交瞬间刚离职：选了冯磊的 030 单卡暂停，选了王瑶的 029 与未选老师的 031 照常成功入账！ */
      regState.resignedTeachers = ['冯磊'];
      if (typeof closeDemo === 'function') closeDemo();
      renderCardReg();
      window.go('sc-cardreg');
      showToast('已载入 3 张卡并模拟「冯磊」刚离职：点击「提交登记」将成功入账 2 张、仅暂停 DP2612101001200030');
      return;
    }

    if (scenario === 'partial-conflict') {
      /* 仅预挂载并发冲突（DP2612101001200030 在扫码后提交前刚被家长抢先登记），严禁自动调用提交，等待用户亲自点击「提交登记」！ */
      const latest = loadCards();
      const c30 = latest.find(x => x.cardNo === 'DP2612101001200030');
      if (c30) {
        c30.status = 'used';
        c30.usedInfo = {
          studentName: '高子墨',
          clsKey: 'c32',
          clsName: '3年级-2班',
          teacherName: '--',
          dimFullText: '德育-日常品行与纪律规范',
          itemName: '遵守纪律',
          registrantRole: 'parent',
          cycleCount: c30.cycleCount || 1,
          revoked: false,
          usedAt: '今天 17:04'
        };
        saveCards(latest);
      }
      if (typeof closeDemo === 'function') closeDemo();
      renderCardReg();
      window.go('sc-cardreg');
      showToast('已预挂载并发冲突（DP2612101001200030 已被抢先登记）：请点击页面底部「提交登记」核验部分成功结果');
      return;
    }

    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    window.go('sc-cardreg');
    showToast('已载入 3 张待登记点评卡清单（含指定卡 + 二级维度通用卡 + 选填发卡老师）');
  };

  /* 7. 二级维度未配置通用表扬项行内标红 & 维度更名兼容演示 */
  window.cardRegMetaSimDemo = function (mode) {
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.forceNonSchool = false;

    if (mode === 'no-generic-item') {
      regState.metaSim = '';
      const cards = loadCards();
      const c34 = cards.find(x => x.cardNo === 'DP2612101001200034');
      if (c34) { c34.status = 'unused'; delete c34.usedInfo; saveCards(cards); }
      window.scanMoralCard('DP2612101001200034', { from: 'sc-eval' });
      if (typeof closeDemo === 'function') closeDemo();
      showToast('已添加 1 张点评卡');
      return;
    }

    if (mode === 'content-deleted') {
      regState.metaSim = '';
      window.scanMoralCard('DP2612101001100036', { from: 'sc-eval' });
      if (typeof closeDemo === 'function') closeDemo();
      showToast('关联的指标维度/点评项已删除');
      return;
    }

    if (mode === 'renamed') {
      regState.metaSim = 'renamed';
      if (!regState.cardList.length) {
        window.scanMoralCard('DP2612101001100029', { from: 'sc-eval' });
      } else {
        renderCardReg();
      }
      if (typeof closeDemo === 'function') closeDemo();
      showToast('已模拟后台修改维度与表扬项名称（ID不变）：按最新名称回显并可正常提交');
      return;
    }

    regState.metaSim = '';
    regState.resignedTeachers = [];
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    showToast('已恢复正常评价维度配置与在职教师状态');
  };

  /* 8. 回收未重置待使用卡正常登记演示 */
  window.cardRegRecycledUnusedAllowDemo = function () {
    const cards = loadCards();
    const c35 = cards.find(x => x.cardNo === 'DP2612101001100035');
    if (c35) {
      c35.status = 'unused';
      c35.recycledPendingReset = true;
      delete c35.usedInfo;
      saveCards(cards);
    }
    if (typeof closeDemo === 'function') closeDemo();
    window.scanMoralCard('DP2612101001100035', { from: 'sc-eval' });
    showToast('已添加 1 张点评卡');
  };

  window.cardRegScoreMismatchDemo = function () {
    regState.simScoreLedgerMismatch = true;
    regState.simDeletePermRevoked = false;
    regState.simArchivedCycle = false;
    if (typeof closeDemo === 'function') closeDemo();
    window.go('sc-eval');
    showToast('已预挂载「点评与积分记录不一致」：请点击任意一条点评记录的「删除 → 确认」触发拦截');
  };

  window.cardRegDeletePermRevokeDemo = function () {
    regState.simDeletePermRevoked = true;
    regState.simScoreLedgerMismatch = false;
    regState.simArchivedCycle = false;
    if (typeof closeDemo === 'function') closeDemo();
    window.go('sc-eval');
    showToast('已预挂载「提交瞬间删除权限收回」：请点击任意点评记录的「删除 → 确认」验证按钮置灰拦截');
  };

  window.cardRegArchivedCycleDemo = function () {
    regState.simArchivedCycle = true;
    regState.simScoreLedgerMismatch = false;
    regState.simDeletePermRevoked = false;
    if (typeof closeDemo === 'function') closeDemo();
    window.go('sc-eval');
    showToast('已预挂载「已归档清零周期」只读锁定：请点击任意点评记录的「删除」触发拦截');
  };

  window.cardRegMax20Demo = function () {
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.forceNonSchool = false;
    regState.metaSim = '';
    const cards = loadCards();
    const demoNos = [];
    for (let i = 1; i <= 20; i++) {
      const no = 'DP26121010019000' + String(i).padStart(2, '0');
      demoNos.push(no);
      let c = cards.find(x => x.cardNo === no);
      if (!c) {
        c = {
          cardNo: no,
          cardName: '德育点评卡',
          cardType: '二维码点评卡',
          schoolId: resolveCanonicalSchoolId(DEFAULT_SCHOOL),
          school: DEFAULT_SCHOOL,
          dimKey: 'de',
          dimName: '德育',
          secondDimName: '文明礼仪与行为规范',
          fixedItem: '礼貌待人',
          score: 2,
          status: 'unused',
          cycleCount: 1,
          recycledPendingReset: false,
          secToken: 'SEC-DEMO20-' + String(i).padStart(2, '0')
        };
        cards.push(c);
      } else {
        c.status = 'unused';
        c.recycledPendingReset = false;
        delete c.usedInfo;
      }
    }
    const card21 = cards.find(x => x.cardNo === 'DP2612101001100029');
    if (card21) {
      card21.status = 'unused';
      card21.recycledPendingReset = false;
      delete card21.usedInfo;
    }
    saveCards(cards);
    clearUncommittedDraft(false);
    regState.from = 'sc-eval';
    regState.listSchool = DEFAULT_SCHOOL;
    regState.studentName = '林晓乐';
    regState.clsKey = 'c32';
    regState.clsName = '3年级-2班';
    regState.studentGirl = false;
    regState.cardList = demoNos.map(no => ({ cardNo: no, scannedCycle: 1, teacherName: '', inlineError: '' }));
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    window.go('sc-cardreg');
    window.scanMoralCard('DP2612101001100029', { from: 'sc-cardreg', append: true });
  };

  window.cardRegParentUnbindOnSubmitDemo = function () {
    if (ROLE !== 'parent') return;
    regState.simNoRegPerm = false;
    regState.forceNonSchool = false;
    saveUnboundKids(loadUnboundKids().filter(n => n !== '林晓乐'));
    if (!regState.cardList.length) {
      const cards = loadCards();
      const c = cards.find(x => x.cardNo === 'DP2612101001100029');
      if (c) {
        c.status = 'unused';
        c.recycledPendingReset = false;
        delete c.usedInfo;
        saveCards(cards);
      }
      regState.cardList = [{ cardNo: 'DP2612101001100029', scannedCycle: (c && c.cycleCount) || 1, teacherName: '', inlineError: '' }];
    }
    regState.submitResult = null;
    regState.landingError = '';
    regState.studentName = '林晓乐';
    regState.clsKey = 'c32';
    regState.clsName = '3年级-2班';
    regState.studentGirl = false;
    regState.studentStatus = 0;
    regState.studentStatusLabel = '';
    regState.studentDiffDays = 0;
    regState.studentWarning = '';
    regState.simUnbindBeforeSubmit = true;
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    window.go('sc-cardreg');
    showToast('已预挂载「提交前解绑」：请点击「提交登记」验证绑定关系失效拦截');
  };

  /* 9. 教师撤回点评（含已重置开启新轮次后的旧轮次撤回隔离）& 家长消息撤回态（保持绑定有效）演示 */
  window.cardRegRevokeLatestDemo = function () {
    if (ROLE === 'parent') {
      /* 保持林晓乐有效绑定态，严格与「查看前解绑」解耦，确保点击已撤回消息展示「该点评已被老师撤回」而非「暂无访问权限」 */
      saveUnboundKids(loadUnboundKids().filter(n => n !== '林晓乐'));
    }
    let evals = loadCardEvals();
    let target = evals.find(r => !r.revoked && (ROLE === 'teacher' || r.studentName === '林晓乐'));

    /* 若当前尚未生成点评卡记录，先自动为林晓乐生成 1 条真实点评卡记录再执行软撤回，确保一键可验证 */
    if (!target) {
      const cards = loadCards();
      const c = cards.find(x => x.cardNo === 'DP2612101001100032') || cards[0];
      const timeText = nextEvalTimeText();
      c.status = 'used';
      c.usedInfo = {
        studentName: '林晓乐',
        clsKey: 'c32',
        clsName: '3年级-2班',
        teacherName: '王瑶',
        dimFullText: '体育-阳光体育与体能锻炼',
        itemName: '跳绳测试满分',
        registrantRole: 'teacher',
        cycleCount: c.cycleCount || 1,
        revoked: false,
        usedAt: timeText
      };
      saveCards(cards);
      target = {
        id: 'cev-demo-' + Date.now().toString(36),
        cardNo: c.cardNo,
        cardName: c.cardName,
        cardCycle: c.cycleCount || 1,
        school: DEFAULT_SCHOOL,
        studentName: '林晓乐',
        studentGirl: false,
        clsKey: 'c32',
        clsName: '3年级-2班',
        teacherName: '王瑶',
        dimKey: c.dimKey,
        dimName: c.dimName,
        secondDimName: c.secondDimName,
        dimFullText: '体育-阳光体育与体能锻炼',
        itemName: '跳绳测试满分',
        score: Number(c.score) || 2,
        date: DEMO_DATE,
        timeText,
        registrantRole: 'teacher',
        isMakeup: false,
        revoked: false,
        createdAt: Date.now()
      };
      evals.unshift(target);
      saveCardEvals(evals);
      if (ROLE === 'teacher') mountRecordInTeacher(target);
      else mountRecordInParent(target, true);
    }

    if (ROLE === 'teacher') {
      const domCard = document.querySelector(`#ev-list .ev-rec[data-card-ev-id="${target.id}"]`);
      if (domCard && typeof window.tedRemoveCard === 'function') {
        try { tedCard = domCard; } catch {}
        window.tedRemoveCard();
      } else {
        softRevokeCardEvaluation(target.id, '王瑶老师');
      }
      if (typeof closeDemo === 'function') closeDemo();
      window.go('sc-eval');
      showToast(`已软撤回 ${target.studentName} 的点评（卡号 ${target.cardNo}）：分数已扣回，实体卡保持已使用状态不变`);
    } else {
      softRevokeCardEvaluation(target.id, '王瑶老师');
      syncAllParentEvalsFromStorage();
      if (typeof closeDemo === 'function') closeDemo();
      window.go('sc-msgs');
      showToast(`老师已撤回点评：素质评价明细与星星已扣回，消息列表保留条目并更新为「该点评已被老师撤回」`);
    }
  };

  /* 教师端专属演示：实体卡经学校清点重置（cycle+1）并由新学生登记得分后，撤回上一轮旧学生点评 → 绝不影响新轮次卡片与新学生得分 */
  window.cardRegCrossCycleRevokeIsolationDemo = function () {
    const cards = loadCards();
    const evals = loadCardEvals();
    const c = cards.find(x => x.cardNo === 'DP2612101001200031');
    if (!c) return;

    /* 第 1 轮：林晓乐登记 +2★ → 随后学校清点重置至第 2 轮 → 王一彤在第 2 轮登记 +2★ */
    const recCycle1 = {
      id: 'cev-cyc1-' + Date.now().toString(36),
      cardNo: c.cardNo,
      cardName: c.cardName,
      cardCycle: 1,
      school: DEFAULT_SCHOOL,
      studentName: '林晓乐',
      studentGirl: false,
      clsKey: 'c32',
      clsName: '3年级-2班',
      teacherName: '王瑶',
      dimKey: c.dimKey,
      dimName: c.dimName,
      secondDimName: c.secondDimName,
      dimFullText: '智育-课堂学习与作业表现',
      itemName: '作业优秀',
      score: 2,
      date: DEMO_DATE,
      timeText: '今天 16:10',
      registrantRole: 'teacher',
      isMakeup: false,
      revoked: false,
      createdAt: Date.now() - 60000
    };
    const recCycle2 = {
      id: 'cev-cyc2-' + Date.now().toString(36),
      cardNo: c.cardNo,
      cardName: c.cardName,
      cardCycle: 2,
      school: DEFAULT_SCHOOL,
      studentName: '王一彤',
      studentGirl: true,
      clsKey: 'c32',
      clsName: '3年级-2班',
      teacherName: '王瑶',
      dimKey: c.dimKey,
      dimName: c.dimName,
      secondDimName: c.secondDimName,
      dimFullText: '智育-课堂学习与作业表现',
      itemName: '作业优秀',
      score: 2,
      date: DEMO_DATE,
      timeText: '今天 16:50',
      registrantRole: 'teacher',
      isMakeup: false,
      revoked: false,
      createdAt: Date.now()
    };

    c.cycleCount = 2;
    c.status = 'used';
    c.recycledPendingReset = false;
    c.usedInfo = {
      studentName: '王一彤',
      clsKey: 'c32',
      clsName: '3年级-2班',
      teacherName: '王瑶',
      dimFullText: '智育-课堂学习与作业表现',
      itemName: '作业优秀',
      registrantRole: 'teacher',
      cycleCount: 2,
      revoked: false,
      usedAt: '今天 16:50'
    };
    saveCards(cards);

    evals.unshift(recCycle2, recCycle1);
    saveCardEvals(evals);

    if (ROLE === 'teacher') {
      mountRecordInTeacher(recCycle1);
      mountRecordInTeacher(recCycle2);
      /* 现撤回第 1 轮林晓乐的旧点评 */
      const dom1 = document.querySelector(`#ev-list .ev-rec[data-card-ev-id="${recCycle1.id}"]`);
      if (dom1 && typeof window.tedRemoveCard === 'function') {
        try { tedCard = dom1; } catch {}
        window.tedRemoveCard();
      } else {
        softRevokeCardEvaluation(recCycle1.id, '王瑶老师');
      }
      if (typeof closeDemo === 'function') closeDemo();
      window.go('sc-eval');
      showToast('已撤回第1轮林晓乐旧点评：仅扣回林晓乐2★，第2轮王一彤的新记录(+2★)与当前卡状态100%不受影响');
    }
  };

  /* 家长端演示：查看消息或微信推送前孩子已解绑 → 点击消息/推送立即拦截显示「暂无访问权限」 */
  window.parentUnbindKidBeforeMsgDemo = function (restore) {
    if (restore) {
      saveUnboundKids([]);
      syncAllParentEvalsFromStorage();
      if (typeof closeDemo === 'function') closeDemo();
      showToast('已恢复全部孩子正常绑定状态');
      return;
    }
    const unbound = loadUnboundKids();
    if (!unbound.includes('林晓乐')) unbound.push('林晓乐');
    saveUnboundKids(unbound);
    syncAllParentEvalsFromStorage();
    if (typeof closeDemo === 'function') closeDemo();
    if (typeof curScreen !== 'undefined' && curScreen !== 'sc-msgs' && curScreen !== 'sc-wxpush') {
      window.go('sc-msgs');
    }
    showToast('已模拟「林晓乐」在查看前解除绑定：点击任意素质评价消息或推送卡片将拦截展示「暂无访问权限」');
  };

  /* 重置全部点评卡与演示状态 */
  window.cardRegResetCardsDemo = function () {
    const oldEvals = loadCardEvals();
    writeJson(CARDS_KEY, seedCards());
    writeJson(EVALS_KEY, []);
    writeJson(RECYCLE_LOGS_KEY, seedRecycleLogs());
    saveUnboundKids([]);
    recycleEmptyPreview = false;
    recycleQueue = [];
    try {
      Object.keys(localStorage).forEach(k => {
        if (k.startsWith('hui-project:miniapp:cardreg-guide-seen:')) localStorage.removeItem(k);
      });
    } catch {}
    document.querySelectorAll('[data-card-ev-id]').forEach(el => el.remove());
    document.querySelectorAll('[id^="msg-cardev-"]').forEach(el => el.remove());
    if (ROLE === 'teacher') {
      oldEvals.forEach(rec => {
        if (rec.revoked || rec.isMakeup) return;
        try {
          if (typeof epStus === 'function') {
            const es = epStus(rec.clsKey).find(x => x[0] === rec.studentName);
            if (es) es[2] = Math.max(0, es[2] - 1);
          }
          if (typeof rkCountStu === 'function') rkCountStu(rec.clsKey, rec.studentName, true, rec.score, -1);
        } catch {}
      });
      mountedTeacherIds.clear();
      try { window.epRender?.(); window.rkRender?.(); window.applyTevFilter?.(); } catch {}
    } else {
      mountedParentIds.clear();
      syncParentEvalView();
      try { window.applyMsgFilter?.(); } catch {}
    }
    regState.accountId = DEFAULT_ACCOUNT_ID;
    regState.extraScopeGrades = [];
    regState.activeTeacherSchool = DEFAULT_SCHOOL;
    regState.forceNonSchool = false;
    regState.metaSim = '';
    regState.simPendingStu = false;
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.simNoRecyclePerm = false;
    regState.simRevokePermOnSubmit = false;
    regState.simExpireMakeupOnSubmit = false;
    regState.simUnbindBeforeSubmit = false;
    regState.simStuChangedBeforeSubmit = false;
    regState.simDeletePermRevoked = false;
    regState.simScoreLedgerMismatch = false;
    regState.simArchivedCycle = false;
    regState.includeTeacherGradSample = false;
    regState.cameraAuth = 'granted';
    regState.cameraRecheckPass = true;
    regState.resignedTeachers = [];
    regState.treeFold = {};
    clearUncommittedDraft(true);
    syncFeaturePermButtons();
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    renderCardRecycle();
    showToast('已重置德育点评卡 v0.5 全部演示数据与权限状态');
  };

  /* 演示专用：确保「扫码正常」按钮每次点击都自动将演示卡恢复为待使用态，避免上轮演示残留已使用态触发 Toast 拦截 */
  window.demoScanFreshCard = function (cardNo, fromScreen) {
    const cards = loadCards();
    const hit = cards.find(c => c.cardNo === cardNo);
    if (hit) {
      hit.status = 'unused';
      hit.usedInfo = null;
      hit.recycledPendingReset = false;
      saveCards(cards);
    }
    window.scanMoralCard(cardNo, { from: fromScreen || 'sc-eval' });
  };

  /* ---------- 右侧 ⓘ 演示说明配置（全面对齐 v0.5，移除旧自动切身份按钮，补齐全部核验与联动按钮） ---------- */
  function getCardRegScanActions() {
    const usedActions = ROLE === 'parent'
      ? [
          ['扫码核验 ⑤A · 已使用卡（本人绑定孩子且未撤回 → 展示详情 DP2612051001200352）', "scanMoralCard('DP2612051001200352',{from:'sc-eval'})"],
          ['扫码核验 ⑤B · 已使用卡（他人孩子/已解绑/已撤回 → 隐私脱敏仅提示「该点评卡已登记使用」DP2612051001100351）', "scanMoralCard('DP2612051001100351',{from:'sc-eval'})"]
        ]
      : [
          ['扫码核验 ⑤ · 已登记使用卡（「该点评卡已登记使用」DP2612051001100351）', "scanMoralCard('DP2612051001100351',{from:'sc-eval'})"]
        ];

    /* 双身份严格隔离验证：教师端扫仅持家长身份的二小卡 DP2612101007100018，家长端扫仅持教师身份的红旗小学卡 DP2612101008100012，均不自动切身份、直接拦截提示「无权登记本校点评卡」 */
    const dualRoleIsoCard = ROLE === 'teacher' ? 'DP2612101007100018' : 'DP2612101008100012';
    const dualRoleIsoLabel = ROLE === 'teacher'
      ? '扫码核验 ④ · 双身份严格隔离（扫仅持家长身份的二小卡 → 不切家长端，提示「无权登记本校点评卡」）'
      : '扫码核验 ④ · 双身份严格隔离（扫仅持教师身份的红旗小学卡 → 不切教师端，提示「无权登记本校点评卡」）';

    return [
      ['扫码正常 · 指定表扬项点评卡（DP2612101001100029 +5★）', "demoScanFreshCard('DP2612101001100029','sc-eval')"],
      ['扫码正常 · 二级维度预设通用表扬项点评卡（DP2612101001200030 +3★）', "demoScanFreshCard('DP2612101001200030','sc-eval')"],
      ['扫码正常 ⑧ · 教师已回收待清点未重置的待使用卡（照常完成本轮登记 DP2612101001100035）', 'cardRegRecycledUnusedAllowDemo()'],
      ['扫码核验 ① · 非点评卡二维码（相机内短提示「请扫描点评卡二维码」）', "scanMoralCard('OTHER_QR',{otherQr:true,from:'sc-eval'})"],
      ['扫码核验 ② · 二维码防伪校验未通过（仅含卡号/防伪签名失效，优先于业务状态核验）', "scanMoralCard('DP2612109009100088',{forged:true,from:'sc-eval'})"],
      ['扫码核验 ③ · 卡片尚未制作完成（「该点评卡暂不可用」DP2612141001100399）', "scanMoralCard('DP2612141001100399',{from:'sc-eval'})"],
      [dualRoleIsoLabel, `scanMoralCard('${dualRoleIsoCard}',{from:'sc-eval'})`],
      ...usedActions,
      ['扫码核验 ⑥ · 卡片已作废冻结（「该点评卡已作废」DP2612051001100307）', "scanMoralCard('DP2612051001100307',{from:'sc-eval'})"],
      ['扫码核验 ⑦ · 关联维度或指定表扬项已删（「关联的指标维度/点评项已删除」DP2612101001100036）', "cardRegMetaSimDemo('content-deleted')"],
      ['演示 · 二级维度未配置通用表扬项（DP2612101001200034 照常录入计分）', "cardRegMetaSimDemo('no-generic-item')"],
      ['演示 · 未登录扫码 → 同账号登录返回续接核验', "scanMoralCard('DP2612101001100029',{unlogged:true,from:'sc-home'})"]
    ];
  }

  function getCardRecycleScanActions() {
    return [
      ['正常扫入 · 已使用点评卡回收（DP2612051001100351，回收后保持已使用）', "scanCardIntoRecycleQueue('DP2612051001100351')"],
      ['正常扫入 · 待使用点评卡回收（DP2612101001100029，回收后保持待使用仍可登记本轮）', "scanCardIntoRecycleQueue('DP2612101001100029')"],
      ['正常扫入 · 已作废点评卡回收（三态可回收 DP2612051001100307，回收后保持已作废）', "scanCardIntoRecycleQueue('DP2612051001100307')"],
      ['正常扫入 · 关联表扬项已删卡回收（DP2612101001100036，照常可回收清点）', "scanCardIntoRecycleQueue('DP2612101001100036')"],
      ['一键连扫三态 · 批量扫入已使用+待使用+已作废 3 张卡一起回收', 'scanMultiCardsIntoRecycleDemo()'],
      ['回收拦截 · 重复回收待清点未重置卡（「该卡已在回收清点池中，无需重复回收」DP2612101001100035）', "scanCardIntoRecycleQueue('DP2612101001100035')"],
      ['回收拦截 · 非点评卡二维码（「请扫描点评卡二维码」）', "scanCardIntoRecycleQueue('',{otherQr:true})"],
      ['回收拦截 · 二维码防伪校验未通过', "scanCardIntoRecycleQueue('DP2612101001100029',{forged:true})"],
      ['回收拦截 · 尚未制作完成卡（「该点评卡暂不可用」DP2612141001100399）', "scanCardIntoRecycleQueue('DP2612141001100399')"],
      ['回收拦截 · 非本校点评卡（「非本校点评卡，无法回收」DP2612109009100088）', "scanCardIntoRecycleQueue('DP2612109009100088')"]
    ];
  }

  function syncScanDemoByMode(mode) {
    if (typeof demoInfo === 'undefined' || !demoInfo || !demoInfo['sc-scan']) return;
    if (!baseHomeScanDemo) {
      baseHomeScanDemo = {
        t: demoInfo['sc-scan'].t,
        d: demoInfo['sc-scan'].d,
        a: Array.isArray(demoInfo['sc-scan'].a) ? demoInfo['sc-scan'].a.slice() : []
      };
    }
    if (mode === 'cardreg') {
      demoInfo['sc-scan'] = {
        t: '扫一扫（德育点评卡登记 · v0.5）',
        d: '【8 类严格扫码核验顺序与双身份隔离】\n核验顺序：① 非点评卡二维码（留在相机短提示「请扫描点评卡二维码」，原清单不变）→ ② 防伪凭证核验（优先于业务状态与学校核验，失败进入结果页「二维码防伪校验未通过」）→ ③ 尚未制作完成（「该点评卡暂不可用」）→ ④ 发卡学校与单一身份核验（教师端仅核本校在职教师及登记权限，家长端仅核本校已正式绑定孩子，无权统一提示「无权登记本校点评卡」，绝不跨身份自动跳转）→ ⑤ 已使用（「该点评卡已登记使用」，家长端仅本人仍有效绑定且未撤回才展示详情，他人孩子/已解绑/已撤回严格脱敏）→ ⑥ 已作废（「该点评卡已作废」）→ ⑦ 关联维度或指定项已删（「关联的指标维度/点评项已删除」）→ ⑧ 待使用（含教师已回收待清点未重置的待使用卡）正常带入待登记清单。',
        a: getCardRegScanActions()
      };
    } else if (mode === 'recycle') {
      demoInfo['sc-scan'] = {
        t: '扫一扫（点评卡回收 · 三态可回收）',
        d: '【三态全兼容扫码回收】\n本校已交付的「待使用」「已使用」「已作废」三态实体点评卡（含关联评价项已删除的卡）均可正常扫入待回收清单。仅拦截：非点评卡二维码、防伪校验未通过、暂不可用（未制作完成）、外校卡（「非本校点评卡，无法回收」）、本批重复扫入、以及已处于待清点队列尚未被学校重置的重复回收（提示「该卡已在回收清点池中，无需重复回收」）。',
        a: getCardRecycleScanActions()
      };
    } else {
      const dualCard = ROLE === 'teacher' ? 'DP2612101007100018' : 'DP2612101008100012';
      const homeCardEntry = [
        ['【点评卡 v0.5】扫到本校待登记德育点评卡（DP2612101001100029，直达登记框架页）', "scanMoralCard('DP2612101001100029',{from:'sc-home'})"],
        ['【点评卡 v0.5】双身份严格隔离（扫另一身份学校卡 → 不自动切身份，提示「无权登记本校点评卡」）', `scanMoralCard('${dualCard}',{from:'sc-home'})`],
        ['【点评卡 v0.5】相机未授权（点「去设置」复查通过自动进扫码）', "cardRegCameraDeniedDemo(true,'sc-home')"],
        ['【点评卡 v0.5】相机未授权（复查仍未开启/点「返回」回首页）', "cardRegCameraDeniedDemo(false,'sc-home')"],
        ['【点评卡 v0.5】未登录扫码 → 登录后返回续接核验', "scanMoralCard('DP2612101001100029',{unlogged:true,from:'sc-home'})"]
      ];
      demoInfo['sc-scan'] = {
        t: baseHomeScanDemo.t,
        d: baseHomeScanDemo.d,
        a: homeCardEntry.concat(baseHomeScanDemo.a.filter(x => !String(x[0]).includes('【二期】') && !String(x[0]).includes('点评卡')))
      };
    }
    try {
      const pop = document.getElementById('demo-pop');
      if (pop && pop.classList.contains('show') && typeof window.renderDemo === 'function') window.renderDemo();
    } catch {}
  }

  function registerDemoDocs() {
    if (typeof demoInfo === 'undefined' || !demoInfo) return;

    const cardRegActions = getCardRegScanActions();
    const roleBatchExtras = ROLE === 'teacher'
      ? [
          ['预填 3 张多卡待提交清单（不自动提交）', "cardRegBatchScenarioDemo('load3')"],
          ['连扫超 20 张上限拦截（已扫 20 张再扫第 21 张提示先提交）', 'cardRegMax20Demo()'],
          ['预挂载冲突 · 家长抢先登记其中 1 张（点「提交登记」核验部分成功 + 立即回收仅带成功卡）', "cardRegBatchScenarioDemo('partial-conflict')"],
          ['预挂载冲突 · 发卡老师提交瞬间离职（点「提交登记」核验单卡暂停、其余入账）', "cardRegBatchScenarioDemo('teacher-resigned')"],
          ['毕业/离校第 30 天（23:59:59 内补登期有效，林晓晴归档原班不入在读排行）', "cardRegMakeupPeriodDemo('day30')"],
          ['毕业/离校第 31 天（00:00:00 起超期锁定，林晓晴整行置灰拦截）', "cardRegMakeupPeriodDemo('day31')"],
          ['提交瞬间 · 所选补登学生恰跨过 30 天宽限期拦截', "cardRegMakeupPeriodDemo('expire-on-submit')"],
          ['无登记权限 · 素质评价入口按钮置灰 + 点击轻提示', "cardRegTogglePermDemo('no-perm')"],
          ['无登记权限 · 直达登记页拦截提示「暂无访问权限」', "cardRegTogglePermDemo('direct-intercept')"],
          ['无可点评班级 · 职务管辖 0 个班置灰与拦截', "cardRegTogglePermDemo('no-class')"],
          ['恢复正常登记/回收/删除权限', "cardRegTogglePermDemo('restore')"],
          ['模拟兼任「2年级组长」职务范围并集（6 个班）', 'cardRegDutyScopeDemo(true)'],
          ['恢复默认职务范围（3 个班）', 'cardRegDutyScopeDemo(false)'],
          ['预挂载删除拦截 · 已归档清零周期（点「删除」拦截提示不支持撤销）', 'cardRegArchivedCycleDemo()'],
          ['预挂载删除拦截 · 点评与积分记录不一致（点「删除→确认」拦截）', 'cardRegScoreMismatchDemo()'],
          ['预挂载删除拦截 · 删除确认瞬间权限收回（点「删除→确认」置灰）', 'cardRegDeletePermRevokeDemo()'],
          ['撤回点评卡记录（软撤回扣分，实体卡状态不变，家长端消息变已撤回）', 'cardRegRevokeLatestDemo()'],
          ['实体卡重置新轮次并由新学生登记后，撤回上一轮旧点评（不影响新轮次与新学生）', 'cardRegCrossCycleRevokeIsolationDemo()']
        ]
      : [
          ['预填 3 张多卡待提交清单（不自动提交）', "cardRegBatchScenarioDemo('load3')"],
          ['连扫超 20 张上限拦截（已扫 20 张再扫第 21 张提示先提交）', 'cardRegMax20Demo()'],
          ['预挂载冲突 · 家长端提交前解绑（点「提交登记」拦截提示绑定关系已失效）', 'cardRegParentUnbindOnSubmitDemo()'],
          ['预挂载冲突 · 他人抢先登记其中 1 张（点「提交登记」核验部分成功）', "cardRegBatchScenarioDemo('partial-conflict')"],
          ['预挂载冲突 · 发卡老师提交瞬间离职（点「提交登记」核验单卡暂停）', "cardRegBatchScenarioDemo('teacher-resigned')"],
          ['毕业/离校第 30 天（23:59:59 内补登期有效，林晓晴归档原班不入在读排行）', "cardRegMakeupPeriodDemo('day30')"],
          ['毕业/离校第 31 天（00:00:00 起超期锁定，林晓晴整行置灰拦截）', "cardRegMakeupPeriodDemo('day31')"],
          ['提交瞬间 · 所选孩子恰跨过 30 天补登期拦截', "cardRegMakeupPeriodDemo('expire-on-submit')"],
          ['消息中的点评已撤回（保持绑定有效，展示「该点评已被老师撤回」）', 'cardRegRevokeLatestDemo()'],
          ['查看前解绑（点击消息或推送拦截显示「暂无访问权限」）', 'parentUnbindKidBeforeMsgDemo(false)'],
          ['恢复孩子正常绑定状态', 'parentUnbindKidBeforeMsgDemo(true)']
        ];

    demoInfo['sc-cardreg'] = {
      t: '德育点评卡登记（v0.5 定稿）',
      d: '【双入口与相机授权】\n01 首页「扫一扫」直达相机，02 素质评价「点评卡登记」直达统一登记框架页（支持先选学生再扫码或先扫码后选学生，有未提交卡片时改选其他学生弹清空确认）。相机未授权时弹窗提示「请允许使用相机后扫码」，提供「去设置」（复查通过自动进扫码）与「返回」（退回原入口页）。\n【双身份严格隔离与 8 类核验顺序】\n彻底取消跨端自动切换身份！教师端仅核验本校在职教师及登记权限，家长端仅核验本校已正式绑定孩子，无权统一提示「无权登记本校点评卡」；直达无登记权限页拦截提示「暂无访问权限」。扫码严格按 ①非点评卡码 → ②防伪签名校验 → ③暂不可用 → ④学校与单一身份权限 → ⑤已登记使用（家长端仅本人仍绑定且未撤回才展示详情，他人孩子/已解绑/已撤回严格隐私脱敏）→ ⑥已作废 → ⑦关联的指标维度/点评项已删除 → ⑧待使用（含回收未重置待使用卡正常放行）顺序执行。\n【30 天补登宽限期与统计隔离】\n毕业或离校 30 个自然日内标注「已毕业（补登期）/ 已离校（补登期）」允许补登，积分锁定归入原学年班级快照与个人报告，严禁计入新学年在读班级实时排行；超过 30 天整行置灰不可选。\n【二级维度通用表扬项、选填发卡老师、多卡部分成功与立即回收】\n通用卡优先采用所属二级维度预设通用表扬项（未配置时展示「--」且照常按卡面分值计分）；发卡老师选填（教师端本人置顶）。支持单次最多 20 张连扫批量提交与逐卡原子结算（发卡老师刚离职仅暂停该单卡，其余有效卡照常入账）；教师端结果页专属提供「立即回收」，严格仅将本次成功入账的卡片带入回收确认。',
      a: cardRegActions.concat(roleBatchExtras, [
        ['相机未授权 · 点「去设置」复查通过自动进入扫码页', "cardRegCameraDeniedDemo(true,'sc-eval')"],
        ['相机未授权 · 复查仍未开启或点「返回」退回原入口页', "cardRegCameraDeniedDemo(false,'sc-eval')"],
        ['换号隔离 · 切换登录账号清空未提交清单与暂存卡', 'cardRegSwitchAccountDemo()'],
        ['更名兼容 · 维度或表扬项改名（ID不变，按最新名称展示）', "cardRegMetaSimDemo('renamed')"],
        ['恢复正常评价配置与在职老师状态', "cardRegMetaSimDemo('')"],
        ['重置全部德育点评卡 v0.5 演示数据', 'cardRegResetCardsDemo()'],
        ['前往素质评价查看点评明细', "go('sc-eval')"]
      ])
    };

    if (ROLE === 'teacher') {
      demoInfo['sc-cardrecycle'] = {
        t: '点评卡回收（v0.5 三态可回收）',
        d: '【三态全兼容回收与禁止篡改原卡状态】\n本校已交付的「待使用」「已使用」「已作废」三态实体卡（含关联的指标维度/点评项已删除的卡）全部允许扫码加入回收清单！仅拦截：非点评卡码、防伪失败、暂不可用（未制作完成）、外校卡（「非本校点评卡，无法回收」）、本批重复扫入、以及已处于待清点队列尚未被学校端重置的重复回收（「该卡已在回收清点池中，无需重复回收」）。\n【待学校清点重置机制】\n点击确认回收仅标记该卡进入「待学校清点重置」队列并写入回收记录，严禁篡改原卡状态、严禁清空学生已得积分或历史使用记录、严禁在小程序端自增轮次！处于「已回收待清点但学校尚未重置」的待使用卡，仍允许完成本轮最后一次扫码登记；待学校管理后台执行清点重置（cycle+1）后方可恢复待使用开启下一轮。',
        a: [
          ['正常扫入 · 已使用点评卡回收（DP2612051001100351，保持已使用状态不变）', "scanCardForRecycle('DP2612051001100351')"],
          ['正常扫入 · 待使用点评卡回收（DP2612101001100029，保持待使用本轮仍可登记）', "scanCardForRecycle('DP2612101001100029')"],
          ['正常扫入 · 已作废点评卡回收（三态可回收 DP2612051001100307，保持已作废状态）', "scanCardForRecycle('DP2612051001100307')"],
          ['多张批量回收 · 一键连扫已使用+待使用+已作废 3 张卡', 'scanMultiCardsIntoRecycleDemo()'],
          ['回收拦截 · 重复回收待清点未重置卡（「该卡已在回收清点池中，无需重复回收」DP2612101001100035）', "scanCardForRecycle('DP2612101001100035')"],
          ['回收拦截 · 尚未制作完成卡（「该点评卡暂不可用」DP2612141001100399）', "scanCardForRecycle('DP2612141001100399')"],
          ['回收拦截 · 非本校点评卡（「非本校点评卡，无法回收」DP2612109009100088）', "scanCardForRecycle('DP2612109009100088')"],
          ['模拟学校管理后台 · 完成清点重置（cycle+1，恢复待使用开启新一轮）', 'simulateSchoolResetRecycledCardsDemo()'],
          ['切换预览 · 回收记录空态 / 恢复列表', 'cardRecycleEmptyToggle()'],
          ['重置全部德育点评卡 v0.5 演示数据', 'cardRegResetCardsDemo()']
        ]
      };
    }

    syncScanDemoByMode('home');

    /* 首页 01 扫一扫演示说明增补 v0.5 相机授权与双身份隔离入口 */
    if (demoInfo['sc-home'] && Array.isArray(demoInfo['sc-home'].a)) {
      const dualCard = ROLE === 'teacher' ? 'DP2612101007100018' : 'DP2612101008100012';
      const homeAdd = [
        ['【点评卡 v0.5】首页扫一扫 · 相机未授权（去设置复查通过自动进扫码）', "cardRegCameraDeniedDemo(true,'sc-home')"],
        ['【点评卡 v0.5】首页扫一扫 · 相机未授权（点返回退回首页）', "cardRegCameraDeniedDemo(false,'sc-home')"],
        ['【点评卡 v0.5】首页扫一扫 · 双身份隔离（扫另一身份校卡提示「无权登记本校点评卡」）', `scanMoralCard('${dualCard}',{from:'sc-home'})`]
      ];
      demoInfo['sc-home'].a = homeAdd.concat(demoInfo['sc-home'].a.filter(x => !String(x[0]).includes('【点评卡')));
    }

    /* 素质评价 02 演示说明增补 v0.5 全链路快捷入口 */
    if (demoInfo['sc-eval'] && Array.isArray(demoInfo['sc-eval'].a)) {
      const evalAct = [
        ['【点评卡 v0.5】打开「点评卡登记」（统一登记框架页，支持连扫录入）', "startCardRegScan('sc-eval')"],
        ['【点评卡 v0.5】相机未授权引导弹窗（去设置复查/返回登记页）', "cardRegCameraDeniedDemo(true,'sc-eval')"],
        ['【点评卡 v0.5】连扫超 20 张上限拦截', 'cardRegMax20Demo()'],
        ['【点评卡 v0.5】多卡批量清单 + 并发冲突部分成功' + (ROLE === 'teacher' ? ' + 立即回收仅带成功卡' : ''), "cardRegBatchScenarioDemo('partial-conflict')"],
        ['【点评卡 v0.5】毕业/离校 ≤30天补登期可登记（不计入在读排行）', "cardRegMakeupPeriodDemo('within30')"],
        ['【点评卡 v0.5】毕业/离校 >30天置灰不可选拦截', "cardRegMakeupPeriodDemo('over30')"]
      ];
      if (ROLE === 'teacher') {
        evalAct.push(
          ['【点评卡 v0.5】无点评卡登记权限（入口置灰 + 直达拦截「暂无访问权限」）', "cardRegTogglePermDemo('no-perm')"],
          ['【点评卡 v0.5】恢复正常登记权限', "cardRegTogglePermDemo('restore')"],
          ['【点评卡 v0.5】打开「点评卡回收」（三态可回收 + 双向同步清点状态）', 'openCardRecycle()'],
          ['【点评卡 v0.5】模拟已归档清零周期（删除点评拦截）', 'cardRegArchivedCycleDemo()'],
          ['【点评卡 v0.5】预挂载「点评与积分记录不一致」（点删除触发拦截）', 'cardRegScoreMismatchDemo()'],
          ['【点评卡 v0.5】预挂载「删除权限收回」（点删除确认置灰）', 'cardRegDeletePermRevokeDemo()'],
          ['【点评卡 v0.5】撤回点评卡记录（软撤回扣分，实体卡状态不变）', 'cardRegRevokeLatestDemo()'],
          ['【点评卡 v0.5】实体卡重置新轮次后撤回上轮旧点评（不影响新轮次与新学生）', 'cardRegCrossCycleRevokeIsolationDemo()']
        );
      } else {
        evalAct.push(
          ['【点评卡 v0.5】家长端提交前解绑拦截（提示绑定关系已失效）', 'cardRegParentUnbindOnSubmitDemo()'],
          ['【点评卡 v0.5】消息中的点评已撤回（保持绑定有效，展示「该点评已被老师撤回」）', 'cardRegRevokeLatestDemo()'],
          ['【点评卡 v0.5】查看前解绑（消息/推送拦截显示「暂无访问权限」）', 'parentUnbindKidBeforeMsgDemo(false)'],
          ['【点评卡 v0.5】恢复孩子正常绑定状态', 'parentUnbindKidBeforeMsgDemo(true)']
        );
      }
      demoInfo['sc-eval'].a = evalAct.concat(
        demoInfo['sc-eval'].a.filter(x =>
          !String(x[0]).includes('积分登记')
          && !String(x[0]).includes('点评卡')
          && !String(x[0]).includes('首次扫码引导')
        )
      );
    }

    /* 家长端 04 消息中心 & 微信服务号推送页演示说明：补齐撤回态与查看前解绑无权限拦截 */
    if (ROLE === 'parent') {
      ['sc-msgs', 'sc-wxpush', 'sc-evaldt'].forEach(scKey => {
        if (demoInfo[scKey] && Array.isArray(demoInfo[scKey].a)) {
          const msgActs = [
            ['【点评卡 v0.5】消息中的点评已撤回（保持绑定有效，展示「该点评已被老师撤回」）', 'cardRegRevokeLatestDemo()'],
            ['【点评卡 v0.5】查看前解绑（点击消息或推送拦截显示「暂无访问权限」）', 'parentUnbindKidBeforeMsgDemo(false)'],
            ['【点评卡 v0.5】恢复孩子正常绑定状态', 'parentUnbindKidBeforeMsgDemo(true)']
          ];
          demoInfo[scKey].a = msgActs.concat(demoInfo[scKey].a.filter(x => !String(x[0]).includes('【点评卡')));
        }
      });
    }
  }

  /* ---------- 启动挂载 ---------- */
  function boot() {
    injectStyles();
    syncFeaturePermButtons();
    registerDemoDocs();
    hookScanAndLogin();
    hookTeacherDelete();
    hookParentEval();
    hookEvaluationReport();

    const evals = loadCardEvals().slice().reverse();
    if (ROLE === 'teacher') {
      evals.forEach(r => {
        if (!r.revoked) mountRecordInTeacher(r);
      });
    } else {
      tagInitialParentEvalCards();
      evals.forEach(r => mountRecordInParent(r, true));
      syncParentEvalView();
    }
    window.addEventListener('storage', e => {
      if (!e || !e.key || [RECYCLE_LOGS_KEY, CARDS_KEY, CARDS_KEY_COMPAT, EVALS_KEY].includes(e.key)) {
        try {
          if (ROLE === 'teacher' && document.getElementById('sc-cardrecycle')?.classList.contains('show')) {
            renderCardRecycle();
          }
        } catch {}
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
