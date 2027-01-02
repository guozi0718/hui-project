/* 智小徽小程序第二期（v0.5 最终定稿版）：德育点评卡扫码登记、在读学籍与发卡老师必填校验、评语编辑/删除权限闭环及跨端日志联动（教师端 / 家长端同源共用） */
(() => {
  'use strict';
  if (window.__ZXH_MORAL_CARD_REG_READY__) return;
  window.__ZXH_MORAL_CARD_REG_READY__ = true;

  const ROLE = window.ZXH_HELP_ROLE || (document.getElementById('home-rl') ? 'teacher' : 'parent');

  /* 旧历史路径平滑重定向至素质评价页（无报错、无残留 UI） */
  if (
    window.ZXH_PAGE_ENTRY === 'cardrecycle.html' ||
    location.pathname.endsWith('/cardrecycle.html') ||
    location.hash === '#sc-cardrecycle' ||
    location.hash.includes('route=cardrecycle.html')
  ) {
    try {
      if (window.ZXH_PAGE_ENTRY === 'cardrecycle.html') window.ZXH_PAGE_ENTRY = 'eval.html';
      if (location.pathname.endsWith('/cardrecycle.html')) {
        location.replace('eval.html');
        return;
      }
      if (location.hash === '#sc-cardrecycle') {
        history.replaceState(null, '', 'eval.html');
      }
    } catch {}
  }

  const CARDS_KEY = 'hui-project:miniapp:moral-cards:v5';
  const CARDS_KEY_COMPAT = 'hui-project:miniapp:moral-cards:v2';
  const EVALS_KEY = 'hui-project:miniapp:card-evals:v1';
  const RESETS_KEY = 'hui-project:miniapp:card-resets:v1';
  const RESET_SYNC_KEY = 'hui-project:miniapp:card-reset-sync:v1';
  const UNBOUND_KIDS_KEY = 'hui-project:miniapp:unbound-kids:v1';
  const SCHOOL_OPLOG_V3_KEY = 'zxh-school-oplog-v3';
  const SCHOOL_OPLOG_V2_KEY = 'zxh-school-oplog-v2';
  const CROSS_OPLOG_V5_KEY = 'zxh_moral_cross_oplog_v5';
  const OPS_OPLOG_KEY = 'zxh-unified-oplog-ops';

  const CARD_TYPES_ORDER = ['二维码点评卡', 'RFID点评卡'];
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
    const map = {
      '曲水一中': '2094347208544206848',
      '市实验一小': 'sc-sy1x',
      '市实验二小': 'sc-sy2x',
      '红旗小学': 'sc-hqxx',
      '第三实验小学': 'sc-sy3x'
    };
    return map[String(nameOrId || '').trim()] || String(nameOrId || 'sc-sy1x').trim();
  };

  function nowFullStr() {
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.nowStr === 'function') {
      return window.ZXHMoralCrossHub.nowStr();
    }
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  /* 面值校验与标准化：严格支持 1～999 正整数 */
  function validateFaceScore(rawVal) {
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.validateRawPositiveInt === 'function') {
      return window.ZXHMoralCrossHub.validateRawPositiveInt(rawVal, 1, 999, '面值');
    }
    const s = String(rawVal == null ? '' : rawVal).trim();
    if (!/^[1-9]\d*$/.test(s)) return { ok: false, value: NaN, error: '面值须为 1～999 的正整数' };
    const n = Number(s);
    if (!Number.isSafeInteger(n) || n < 1 || n > 999) return { ok: false, value: NaN, error: '面值须为 1～999 的正整数' };
    return { ok: true, value: n, error: '' };
  }

  function normalizeFaceScore(val, fallback = 5) {
    const res = validateFaceScore(val);
    if (res.ok) return res.value;
    const n = Math.round(Number(val) || fallback);
    return Math.min(999, Math.max(1, n));
  }

  /* 三态卡状态标准化：待使用(unused) / 已使用(used) / 已停用(disabled)；保留未制作完成(inactive)用于核验拦截 */
  function normalizeCardStatus(st) {
    const s = String(st || '').trim().toLowerCase();
    if (s === 'used') return 'used';
    if (s === 'disabled' || s === 'void' || s === 'stopped') return 'disabled';
    if (s === 'inactive') return 'inactive';
    return 'unused';
  }

  function cardStatusCn(st) {
    const norm = normalizeCardStatus(st);
    if (norm === 'unused') return '待使用';
    if (norm === 'used') return '已使用';
    if (norm === 'disabled') return '已停用';
    return '暂不可用';
  }

  function normalizeCardType(tp, cardNo) {
    const s = String(tp || '').trim();
    if (/RFID/i.test(s)) return 'RFID点评卡';
    if (/二维码/.test(s)) return '二维码点评卡';
    /* 19 位卡号第 13 位（索引 12）：2=二维码点评卡，1=RFID点评卡 */
    const no = String(cardNo || '');
    if (no.length === 18 && no[12] === '1') return 'RFID点评卡';
    return '二维码点评卡';
  }

  function sortCardsQrFirst(arr) {
    return arr.sort((a, b) => {
      const ra = CARD_TYPES_ORDER.indexOf(normalizeCardType(a.cardType, a.cardNo));
      const rb = CARD_TYPES_ORDER.indexOf(normalizeCardType(b.cardType, b.cardNo));
      return (ra === -1 ? 9 : ra) - (rb === -1 ? 9 : rb);
    });
  }

  /* ---------- 一级维度 + 二级维度字典 ---------- */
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

  /* ---------- 种子点评卡库（二维码点评卡排前、RFID点评卡排后；三态模型；支持未指定点评项 -- 与 1～999 面值） ---------- */
  function seedCards() {
    return [
      /* 1. 二维码点评卡（排首位） */
      {
        cardNo: 'DP02612108606753068',
        cardUid: 'UID-9F2A81C0E4120029',
        secToken: 'SEC-V1-C1-29A8F2',
        cardType: '二维码点评卡',
        cardName: '志愿服务表扬卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '公民道德与志愿服务实践素养',
        fixedItem: '积极参与志愿服务',
        score: 5,
        status: 'unused',
        cycleCount: 1
      },
      {
        cardNo: 'DP12612105370815923',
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
        cycleCount: 1
      },
      {
        cardNo: 'DP02612102770076399',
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
        cycleCount: 1
      },
      {
        cardNo: 'DP02612107000513916',
        cardUid: 'UID-9F2A81C0E4110033',
        secToken: 'SEC-V1-C1-33F1B8',
        cardType: '二维码点评卡',
        cardName: '劳动小能手卡',
        school: '市实验一小',
        dimKey: 'labor',
        dimName: '劳育',
        secondDimName: '校园日常劳动与值日',
        fixedItem: '', /* 未指定具体点评项：固定展示 -- 且正常扫码登记计分 */
        score: 2,
        status: 'unused',
        cycleCount: 1
      },
      {
        cardNo: 'DP02612108891824783',
        cardUid: 'UID-9F2A81C0E4110034',
        secToken: 'SEC-V1-C1-34C9D4',
        cardType: '二维码点评卡',
        cardName: '文创实践点评卡',
        school: '市实验一小',
        dimKey: 'art',
        dimName: '美育',
        secondDimName: '校园文化创意实践',
        fixedItem: '', /* 未指定具体点评项：固定展示 -- 且正常扫码登记计分 */
        score: 3,
        status: 'unused',
        cycleCount: 1
      },
      {
        cardNo: 'DP02612108124445583',
        cardUid: 'UID-9F2A81C0E4120037',
        secToken: 'SEC-V1-C1-37B5C3',
        cardType: '二维码点评卡',
        cardName: '感恩美德表扬卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '传统美德与感恩教育',
        fixedItem: '孝亲敬长',
        itemDeleted: true, /* 仅建卡指定的具体点评项被删：仍可正常扫码登记，点评项目显示 -- */
        dimDeleted: false,
        score: 3,
        status: 'unused',
        cycleCount: 1
      },
      {
        cardNo: 'DP02612059398130964',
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
        cardNo: 'DP02612058504471487',
        cardUid: 'UID-9F2A81C0E4120307',
        secToken: 'SEC-V1-C1-20307D',
        cardType: '二维码点评卡',
        cardName: '文明礼仪点评卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '文明礼仪与行为习惯',
        fixedItem: '文明礼貌',
        score: 5,
        status: 'disabled',
        preDisableStatus: 'unused',
        disableReason: '学校后台停用冻结',
        cycleCount: 1
      },
      {
        cardNo: 'DP12612056589148040',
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
        status: 'disabled',
        preDisableStatus: 'unused',
        disableReason: '学校后台停用冻结',
        cycleCount: 1
      },
      {
        cardNo: 'DP02612108170291255',
        cardUid: 'UID-9F2A81C0E4120036',
        secToken: 'SEC-V1-C1-36A4B2',
        cardType: '二维码点评卡',
        cardName: '传统美德表扬卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '传统美德专项素养',
        fixedItem: '孝亲敬长',
        dimDeleted: true,
        contentDeleted: true,
        score: 5,
        status: 'unused',
        cycleCount: 1
      },
      {
        cardNo: 'DP02612058897871853',
        cardUid: 'UID-9F2A81C0E4120358',
        secToken: 'SEC-V1-C1-20358R',
        cardType: '二维码点评卡',
        cardName: '五年级阅读之星卡',
        school: '市实验一小',
        dimKey: 'intel',
        dimName: '智育',
        secondDimName: '课外阅读与人文素养',
        fixedItem: '阅读打卡满勤',
        score: 5,
        status: 'used',
        cycleCount: 1,
        usedInfo: {
          studentName: '周子轩',
          clsKey: 'c51',
          clsName: '5年级-1班',
          teacherName: '郑凯',
          dimFullText: '智育-课外阅读与人文素养',
          itemName: '阅读打卡满勤',
          registrantRole: 'teacher',
          cycleCount: 1,
          revoked: false,
          usedAt: '今天 10:05'
        }
      },
      {
        cardNo: 'DP02612104157938230',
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
        cycleCount: 1
      },
      {
        cardNo: 'DP02612106004359078',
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
        cycleCount: 1
      },
      {
        cardNo: 'DP02612103105168224',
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
        cycleCount: 1
      },
      /* 2. RFID点评卡（排在二维码点评卡之后） */
      {
        cardNo: 'DP02612107605955838',
        cardUid: 'UID-9F2A81C0E4110030',
        secToken: 'SEC-V1-C1-30B7C2',
        cardType: 'RFID点评卡',
        cardName: '德育品行点评卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '日常品行与纪律规范',
        fixedItem: '', /* 未指定具体点评项：展示 -- */
        score: 3,
        status: 'unused',
        cycleCount: 1
      },
      {
        cardNo: 'DP12612103496944690',
        cardUid: 'UID-9F2A81C0E4110032',
        secToken: 'SEC-V1-C1-32E5A3',
        cardType: 'RFID点评卡',
        cardName: '阳光体育表扬卡',
        school: '市实验一小',
        dimKey: 'sport',
        dimName: '体育',
        secondDimName: '阳光体育与体能锻炼',
        fixedItem: '跳绳测试满分',
        score: 15, /* 面值 1～999 正整数示例 */
        status: 'unused',
        cycleCount: 1
      },
      {
        cardNo: 'DP12612105051858225',
        cardUid: 'UID-9F2A81C0E4110035',
        secToken: 'SEC-V1-C1-35E2A7',
        cardType: 'RFID点评卡',
        cardName: '互助友爱模范卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '团结友爱与互助品行',
        fixedItem: '乐于助人',
        score: 120, /* 面值 1～999 高分值正整数示例 */
        status: 'unused',
        cycleCount: 1
      },
      {
        cardNo: 'DP12612052285875647',
        cardUid: 'UID-9F2A81C0E4138351',
        secToken: 'SEC-V1-C1-38351A',
        cardType: 'RFID点评卡',
        cardName: '拾金不昧表扬卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '日常品行与诚实守信',
        fixedItem: '拾金不昧',
        score: 5,
        status: 'used',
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
        cardNo: 'DP12612147948230021',
        cardUid: 'UID-9F2A81C0E4138399',
        secToken: 'SEC-V1-C1-38399P',
        cardType: 'RFID点评卡',
        cardName: '德育模范点评卡',
        school: '市实验一小',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '团结友爱与互助品行',
        fixedItem: '乐于助人',
        score: 5,
        status: 'inactive',
        cycleCount: 0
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
        const hit = list.find(x => x && x.cardNo === sc.cardNo);
        if (!hit) {
          list.push(sc);
          changed = true;
        }
      });
    }
    list.forEach(c => {
      if (!c) return;
      const normSt = normalizeCardStatus(c.status);
      if (c.status !== normSt) {
        c.status = normSt;
        changed = true;
      }
      const normTp = normalizeCardType(c.cardType, c.cardNo);
      if (c.cardType !== normTp) {
        c.cardType = normTp;
        changed = true;
      }
      const normScore = normalizeFaceScore(c.score, 5);
      if (c.score !== normScore) {
        c.score = normScore;
        changed = true;
      }
      if ('genericItemMissing' in c) {
        delete c.genericItemMissing;
        changed = true;
      }
      if ('recycledPendingReset' in c) {
        delete c.recycledPendingReset;
        changed = true;
      }
      if (!c.schoolId) {
        c.schoolId = resolveCanonicalSchoolId(c.school || DEFAULT_SCHOOL);
        changed = true;
      }
      if (c.cardNo === 'DP02612108170291255' && (!c.dimDeleted || !c.contentDeleted || !c.secToken)) {
        c.dimDeleted = true;
        c.contentDeleted = true;
        c.secToken = c.secToken || 'SEC-V1-C1-36A4B2';
        changed = true;
      }
      if (c.cardNo === 'DP02612108124445583' && (!c.itemDeleted || !c.secToken)) {
        c.itemDeleted = true;
        c.dimDeleted = false;
        c.contentDeleted = false;
        c.secToken = c.secToken || 'SEC-V1-C1-37B5C3';
        changed = true;
      }
    });
    sortCardsQrFirst(list);
    if (changed) {
      writeJson(CARDS_KEY, list);
      writeJson(CARDS_KEY_COMPAT, list);
    }
    return list;
  }

  function saveCards(list) {
    sortCardsQrFirst(list);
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
      if (!ev) return;
      if (!ev.schoolId) {
        ev.schoolId = resolveCanonicalSchoolId(ev.school || DEFAULT_SCHOOL);
        changed = true;
      }
      if (!ev.sourceType) {
        ev.sourceType = '点评卡手机充值';
        changed = true;
      }
      if (!ev.itemName || ev.itemName === '通用表扬') {
        ev.itemName = '--';
        changed = true;
      }
      if (ev.comment == null) {
        ev.comment = ev.teacherComment ? String(ev.teacherComment) : '';
        changed = true;
      }
      if (!ev.registrarRole) {
        ev.registrarRole = ev.registrantRole === 'parent' ? '家长' : '教师';
        changed = true;
      }
    });
    if (changed) writeJson(EVALS_KEY, arr);
    return arr;
  }

  function saveCardEvals(arr) {
    writeJson(EVALS_KEY, arr);
  }

  function seedCardResets() {
    const sid = resolveCanonicalSchoolId(DEFAULT_SCHOOL);
    return [
      {
        id: 'rst-seed-1',
        resetBatchNo: 'RS2026122600000001',
        cardNo: 'DP02612108606753068',
        cardName: '志愿服务表扬卡',
        cardTemplateName: '志愿服务表扬卡',
        cardType: '二维码点评卡',
        schoolId: sid,
        school: DEFAULT_SCHOOL,
        schoolName: DEFAULT_SCHOOL,
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '公民道德与志愿服务实践素养',
        dimFullText: '德育-公民道德与志愿服务实践素养',
        itemName: '积极参与志愿服务',
        score: 5,
        beforeStatus: 'USED',
        beforeStatusName: '已使用',
        afterStatus: 'UNUSED',
        afterStatusName: '待使用',
        prevCycleNo: 1,
        nextCycleNo: 2,
        operatorName: '王瑶',
        operatorRole: '教师',
        sourceEnd: '教师端',
        clsKey: 'c32',
        clsName: '3年级-2班',
        resetTime: '2026-12-26 16:20:15',
        createdAt: 1798273215000
      },
      {
        id: 'rst-seed-2',
        resetBatchNo: 'RS2026122500000001',
        cardNo: 'DP02612107000513916',
        cardName: '劳动小能手卡',
        cardTemplateName: '劳动小能手卡',
        cardType: '二维码点评卡',
        schoolId: sid,
        school: DEFAULT_SCHOOL,
        schoolName: DEFAULT_SCHOOL,
        dimKey: 'labor',
        dimName: '劳育',
        secondDimName: '校园日常劳动与值日',
        dimFullText: '劳育-校园日常劳动与值日',
        itemName: '--',
        score: 2,
        beforeStatus: 'DISABLED',
        beforeStatusName: '已停用',
        afterStatus: 'UNUSED',
        afterStatusName: '待使用',
        prevCycleNo: 1,
        nextCycleNo: 2,
        operatorName: '王瑶',
        operatorRole: '教师',
        sourceEnd: '教师端',
        clsKey: '',
        clsName: '',
        resetTime: '2026-12-25 10:08:42',
        createdAt: 1798164522000
      }
    ];
  }

  function loadCardResets() {
    let arr = readJson(RESETS_KEY, null);
    if (!Array.isArray(arr)) {
      arr = seedCardResets();
      writeJson(RESETS_KEY, arr);
    }
    return arr.slice().sort((a, b) => {
      const ta = String(a && a.resetTime || '');
      const tb = String(b && b.resetTime || '');
      if (ta !== tb) return tb.localeCompare(ta);
      return (Number(b && b.createdAt) || 0) - (Number(a && a.createdAt) || 0);
    });
  }

  function saveCardResets(arr) {
    writeJson(RESETS_KEY, arr);
  }

  /* ---------- 跨端操作日志实时联动（学校端 OL-01/OL-02 + 运营后台全局操作日志 + 小程序留痕） ---------- */
  function appendCrossEndOperationLog(payload) {
    /* payload: { schoolName, schoolId, actorName, endName, type, legacyType, target, bizNo, detail, beforeVal, afterVal } */
    try {
      const ts = nowFullStr();
      const sName = payload.schoolName || activeSchoolName() || DEFAULT_SCHOOL;
      const sId = payload.schoolId || resolveCanonicalSchoolId(sName);
      const endName = payload.endName || (ROLE === 'teacher' ? '教师端' : '家长端');
      const actorName = String(payload.actorName || (ROLE === 'teacher' ? getCurrentLoginTeacherName() : getCurrentParentName())).trim();
      const ip = endName === '教师端' ? '115.236.18.66' : '115.236.18.88';
      const logId = 'LOG-MP-' + Date.now() + '-' + Math.floor(100 + Math.random() * 900);

      const entryV3 = {
        id: logId,
        schoolId: sId,
        schoolName: sName,
        orgName: sName,
        t: ts,
        time: ts,
        actor: (endName === '教师端' ? 'tea_' : 'par_') + actorName,
        actorName: actorName,
        actorSub: `${endName} ${sName}`,
        opsActorSub: `${endName} · ${sName}`,
        end: endName,
        sourceEnd: endName,
        type: payload.type,
        legacyType: payload.legacyType || '德育点评卡',
        target: payload.target,
        object: payload.target,
        bizNo: payload.bizNo || '--',
        cardNo: payload.bizNo || '',
        detail: payload.detail,
        beforeValue: payload.beforeVal || '',
        afterValue: payload.afterVal || '',
        ip: ip
      };

      const v3List = readJson(SCHOOL_OPLOG_V3_KEY, []);
      if (Array.isArray(v3List)) {
        v3List.unshift(entryV3);
        writeJson(SCHOOL_OPLOG_V3_KEY, v3List.slice(0, 500));
      }

      const v2List = readJson(SCHOOL_OPLOG_V2_KEY, []);
      if (Array.isArray(v2List)) {
        v2List.unshift({
          id: logId,
          schoolId: sId,
          schoolName: sName,
          time: ts,
          actor: `${actorName}（${endName}）`,
          actorName: actorName,
          end: endName,
          type: payload.type,
          object: payload.target,
          bizNo: payload.bizNo || '--',
          detail: payload.detail,
          ip: ip,
          source: endName === '教师端' ? 'teacher-miniapp' : 'parent-miniapp'
        });
        writeJson(SCHOOL_OPLOG_V2_KEY, v2List.slice(0, 500));
      }

      const crossList = readJson(CROSS_OPLOG_V5_KEY, []);
      if (Array.isArray(crossList)) {
        crossList.unshift(entryV3);
        writeJson(CROSS_OPLOG_V5_KEY, crossList.slice(0, 500));
      }

      const opsList = readJson(OPS_OPLOG_KEY, []);
      if (Array.isArray(opsList)) {
        opsList.unshift({
          id: logId,
          time: ts,
          actorName: actorName,
          actorSub: `${endName} · ${sName}`,
          end: endName,
          schoolId: sId,
          schoolName: sName,
          type: payload.type,
          object: payload.target,
          bizNo: payload.bizNo || '--',
          detail: payload.detail,
          ip: ip
        });
        writeJson(OPS_OPLOG_KEY, opsList.slice(0, 500));
      }

      try {
        window.dispatchEvent(new CustomEvent('zxh-oplog-updated'));
      } catch {}
    } catch {}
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

  /* ---------- 当前登录教师与家长姓名解析 ---------- */
  function getCurrentLoginTeacherName() {
    try {
      if (typeof window.epMe === 'function') {
        const nm = String(window.epMe() || '').trim();
        if (nm) return nm;
      }
      if (typeof pfData !== 'undefined' && pfData && pfData.name) {
        return String(pfData.name).trim();
      }
    } catch {}
    return '王瑶';
  }

  function getCurrentParentName() {
    return regState.parentName || '林妈妈';
  }

  /* ---------- 页面核心状态 ---------- */
  const regState = {
    accountId: DEFAULT_ACCOUNT_ID,
    parentName: '林妈妈',
    from: 'sc-eval',
    listSchool: DEFAULT_SCHOOL,
    cardList: [], // [{ cardNo, scannedCycle, teacherId, teacherName, inlineError, missingTeacher }]
    landingError: '',
    landingErrorMsg: '',
    landingCardNo: '',
    appendNotice: '',
    studentWarning: '',
    submitResult: null, // { studentName, clsName, succeeded: [], failed: [] }
    activeTeacherSchool: DEFAULT_SCHOOL,
    forceNonSchool: false,
    metaSim: '', // '' | 'content-deleted' | 'renamed'
    simPendingStu: false,
    simNoRegPerm: false,
    simNoScopedClass: false,
    simNoEnrolledKids: false,
    simSameNameStudents: false,
    simRevokePermOnSubmit: false,
    simUnbindBeforeSubmit: false,
    simNonEnrolledOnSubmit: false,
    simClassTransferOnSubmit: false,
    simClassPermRevokedOnSubmit: false,
    simDisableCardBeforeSubmit: false,
    simResetCardBeforeSubmit: false,
    simArchivedCycle: false,
    simDutyClassManagePerm: false, // 后台职务开启「编辑/删除班级点评」权限
    simDeletePermRevoked: false,
    simEditPermRevoked: false,
    simScoreLedgerMismatch: false,
    nonEnrolledStudents: [], // 实时变更为非在读的学生名单
    cameraAuth: 'granted', // 'granted' | 'denied'
    cameraRecheckPass: true,
    resignedTeachers: [], // 提交瞬间已不在职/停用的发卡老师姓名列表
    extraScopeGrades: [],
    identity: ROLE === 'teacher' ? 'teacher' : 'parent',
    studentId: '',
    studentName: '',
    studentGirl: false,
    clsKey: '',
    clsName: '',
    editingTchCardNo: '',
    editingCommentEvalId: '',
    pickerGrade: 'all',
    pickerCls: 'all',
    pickerStuQ: '',
    pickerTchQ: '',
    treeFold: {},
    dirty: false,
    submitting: false,
    pendingColdStart: null // { cardNo, opts, accountId }
  };

  /* 教师端独有：点评卡重置运行态（家长端不挂载不暴露） */
  const resetState = {
    from: 'sc-eval',
    viewMode: 'records', // 'records' | 'pending'
    pendingList: [], // [{ cardNo, scannedStatus, scannedCycle }]
    simNoResetPerm: false,
    simResetRevokePermOnSubmit: false,
    simResetOutScopeOnSubmit: false,
    submitting: false
  };

  let cardScanMode = false;
  let cardScanAppend = false;
  let cardScanReturn = 'sc-eval';
  let resetScanMode = false;
  let baseHomeScanDemo = null;
  let evalDetailReturnScreen = 'sc-eval';
  let activeParentDetailEvalId = '';

  function getAccountId() {
    return regState.accountId || DEFAULT_ACCOUNT_ID;
  }

  /* 清空未提交待登记清单与学生选择（退出登录、换号、手动切换教师/家长身份时调用） */
  function clearUncommittedDraft(clearColdStart) {
    regState.cardList = [];
    regState.landingError = '';
    regState.landingErrorMsg = '';
    regState.landingCardNo = '';
    regState.appendNotice = '';
    regState.studentWarning = '';
    regState.submitResult = null;
    regState.studentId = '';
    regState.studentName = '';
    regState.studentSchool = '';
    regState.studentGirl = false;
    regState.clsKey = '';
    regState.clsName = '';
    if (ROLE === 'parent') regState.listSchool = '';
    regState.editingTchCardNo = '';
    regState.dirty = false;
    resetState.pendingList = [];
    resetState.viewMode = 'records';
    resetScanMode = false;
    if (clearColdStart) regState.pendingColdStart = null;
  }

  /* ---------- 格式化与点评项解析（未指定具体点评项固定显示 -- 且照常登记计分） ---------- */
  function getDimensionPair(card) {
    if (!card) return { d1: '德育', d2: '日常品行与纪律规范' };
    let d1 = card.dimName || (DIM_META[card.dimKey] && DIM_META[card.dimKey].t) || '德育';
    let d2 = card.secondDimName || (DIM_META[card.dimKey] && DIM_META[card.dimKey].defaultSecond) || '日常品行与纪律规范';
    if (regState.metaSim === 'renamed') {
      if (d1 === '德育') d1 = '德育素养';
      if (d2 === '公民道德与志愿服务实践素养') d2 = '公益实践与志愿服务（已更名）';
      else if (d2 === '日常品行与纪律规范') d2 = '文明礼仪与行为规范（已更名）';
      else d2 = d2 + '（已更名）';
    }
    return { d1, d2 };
  }

  function formatFullDimension(card) {
    if (!card) return '--';
    const { d1, d2 } = getDimensionPair(card);
    return `${d1}-${d2}`;
  }

  function resolveLatestItemName(rawName) {
    const s = String(rawName || '').trim();
    if (!s || s === '--') return '--';
    if (regState.metaSim === 'renamed') {
      const map = {
        '积极参与志愿服务': '积极参与校园志愿服务（已更名）',
        '乐于助人': '热心助人（已更名）',
        '遵守纪律': '遵守校园纪律（已更名）',
        '拾金不昧': '诚实守信与拾金不昧（已更名）',
        '文明礼貌': '文明有礼（已更名）'
      };
      return map[s] || (s + '（已更名）');
    }
    return s;
  }

  /* 解析单张卡的点评项：有指定具体点评项且未被删则展示该项名称；未指定或具体点评项已删均统一返回 '--' 并照常登记计分 */
  function resolveCardPraiseItem(card) {
    if (!card) return '--';
    if (card.itemDeleted || regState.metaSim === 'item-deleted') return '--';
    const raw = String(card.fixedItem || '').trim();
    if (!raw || raw === '--' || raw === '通用表扬') return '--';
    return resolveLatestItemName(raw);
  }

  /* 仅当关联的一级或二级指标维度被删除时才拦截扫码登记；具体点评项被删允许正常登记 */
  function isCardEvalContentDeleted(card, opts) {
    if (!card) return true;
    if (card.itemDeleted && !card.dimDeleted && !card.contentDeleted && !(opts && opts.contentDeleted) && regState.metaSim !== 'content-deleted') {
      return false;
    }
    if (opts && opts.contentDeleted) return true;
    if (card.dimDeleted || card.contentDeleted) return true;
    if (!DIM_META[card.dimKey]) return true;
    if (regState.metaSim === 'content-deleted') return true;
    return false;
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
    return list.find(c => c.school === sch && c.status === 'unused' && !isCardEvalContentDeleted(c) && !queued.has(c.cardNo))
      || list.find(c => c.school === sch && c.status === 'unused' && !isCardEvalContentDeleted(c))
      || list[0];
  }

  /* ---------- 双身份严格隔离与功能权限核验 ---------- */
  function hasCardRegFeaturePerm() {
    if (regState.simNoRegPerm) return false;
    if (ROLE === 'teacher' && getTeacherScopedClasses().length === 0) return false;
    return true;
  }

  function hasCardResetFeaturePerm() {
    if (ROLE !== 'teacher') return false;
    if (resetState.simNoResetPerm) return false;
    return true;
  }

  function syncFeaturePermButtons() {
    const regBtn = document.getElementById('eval-cardreg-btn');
    if (regBtn) {
      const ok = hasCardRegFeaturePerm();
      regBtn.classList.toggle('cr-entry-disabled', !ok);
      regBtn.setAttribute('aria-disabled', ok ? 'false' : 'true');
    }
    if (ROLE === 'teacher') {
      const rstBtn = document.getElementById('eval-cardreset-btn');
      if (rstBtn) {
        const okRst = hasCardResetFeaturePerm();
        rstBtn.classList.toggle('cr-entry-disabled', !okRst);
        rstBtn.setAttribute('aria-disabled', okRst ? 'false' : 'true');
      }
    }
  }

  function clsKeyOfName(clsName) {
    const m = String(clsName || '').match(/^(\d+)年级-(\d+)班$/);
    return m ? `c${m[1]}${m[2]}` : 'c32';
  }

  /* 家长端：获取当前登录/当前切换的在读孩子信息（严格锁定，不可在登记页切换） */
  function getCurrentParentLoginKid() {
    const name = (typeof curKid !== 'undefined' && curKid) ? String(curKid) : '林晓乐';
    const info = (typeof kidInfo !== 'undefined' && kidInfo && kidInfo[name])
      ? kidInfo[name]
      : ['乐', '3年级-2班', 0, 'assets/avatar-boy.png', DEFAULT_SCHOOL];
    const school = info[4] || DEFAULT_SCHOOL;
    const rawCls = String(info[1] || '3年级-2班');
    const clsName = rawCls.split(' · ')[0] || '3年级-2班';
    const clsKey = clsKeyOfName(clsName);
    const girl = String(info[3] || '').includes('girl');
    const bound = isKidCurrentlyBound(name);
    const enrolled = !regState.simNoEnrolledKids
      && Number(info[2] || 0) === 0
      && !regState.nonEnrolledStudents.includes(name);
    return {
      studentId: `stu-${school}-${name}`,
      name,
      school,
      clsName,
      clsKey,
      girl,
      bound,
      enrolled
    };
  }

  function syncParentLockedKidToRegState() {
    if (ROLE !== 'parent') return;
    const k = getCurrentParentLoginKid();
    regState.listSchool = k.school;
    regState.studentSchool = k.school;
    if (k.bound && k.enrolled) {
      regState.studentId = k.studentId;
      regState.studentName = k.name;
      regState.clsKey = k.clsKey;
      regState.clsName = k.clsName;
      regState.studentGirl = k.girl;
    } else {
      regState.studentId = '';
      regState.studentName = '';
      regState.clsKey = '';
      regState.clsName = '';
      regState.studentGirl = false;
    }
  }

  /* 当前单一身份在指定卡片学校是否有登记权（绝不跨身份回退！） */
  function checkSingleRoleSchoolAccess(schoolName, opts) {
    if ((opts && opts.nonSchool) || regState.forceNonSchool) {
      return { allowed: false, kids: [] };
    }
    if (!hasCardRegFeaturePerm()) {
      return { allowed: false, kids: [] };
    }
    if (ROLE === 'teacher') {
      const curTchSchool = regState.activeTeacherSchool || DEFAULT_SCHOOL;
      const isActiveTchHere = (schoolName === curTchSchool) && (schoolName === '市实验一小' || schoolName === '红旗小学');
      const hasClasses = getTeacherScopedClasses().length > 0;
      return { allowed: isActiveTchHere && hasClasses, kids: [] };
    }
    /* 家长端：严格绑定当前登录/当前切换孩子所属学校，且该孩子须已正式绑定且当前「在读」 */
    const cur = getCurrentParentLoginKid();
    if (!cur || cur.school !== schoolName || !cur.bound || !cur.enrolled) {
      return { allowed: false, kids: [] };
    }
    return { allowed: true, kids: [cur] };
  }

  /* 家长端可选孩子：传 schoolName 时仅限该校已正式绑定且当前「在读」学生；不传时返回家长名下全部已正式绑定且当前「在读」学生 */
  function getParentBoundKidsAtSchool(schoolName) {
    if (regState.simNoEnrolledKids) return [];
    const rawList = [];
    if (typeof kidInfo !== 'undefined' && kidInfo) {
      Object.entries(kidInfo).forEach(([name, info]) => {
        if (!isKidCurrentlyBound(name)) return;
        const sch = info[4] || DEFAULT_SCHOOL;
        if (schoolName && sch !== schoolName) return;
        const statusFlag = Number(info[2]) || 0;
        /* 严格仅允许在读学生（statusFlag === 0），毕业/离校等非在读学生一律过滤不展示 */
        if (statusFlag !== 0) return;
        if (regState.nonEnrolledStudents.includes(name)) return;
        rawList.push({
          studentId: `stu-${sch}-${name}`,
          name,
          school: sch,
          rawCls: String(info[1] || '3年级-2班'),
          girl: String(info[3] || '').includes('girl')
        });
      });
    } else {
      const fallbackKids = [
        { name: '林晓乐', school: '市实验一小', rawCls: '3年级-2班', girl: false },
        { name: '林晓阳', school: '市实验一小', rawCls: '1年级-1班', girl: false },
        { name: '林晓宁', school: '市实验二小', rawCls: '2年级-3班', girl: true }
      ];
      fallbackKids.forEach(k => {
        if (schoolName && k.school !== schoolName) return;
        if (isKidCurrentlyBound(k.name) && !regState.nonEnrolledStudents.includes(k.name)) {
          rawList.push({ studentId: `stu-${k.school}-${k.name}`, ...k });
        }
      });
    }

    return rawList.map(k => {
      const baseCls = k.rawCls.split(' · ')[0] || '3年级-2班';
      return {
        studentId: k.studentId,
        name: k.name,
        school: k.school || schoolName || DEFAULT_SCHOOL,
        clsName: baseCls,
        clsKey: clsKeyOfName(baseCls),
        girl: k.girl
      };
    });
  }

  /* ---------- 样式注入（100% 运行于 .phone 390×844 原生容器内，贴底栏 0px 贴底、全宽 390px） ---------- */
  function injectStyles() {
    if (document.getElementById('zxh-cardreg-style')) return;
    const st = document.createElement('style');
    st.id = 'zxh-cardreg-style';
    st.textContent = `
      .cr-entry-disabled{opacity:.42!important;filter:grayscale(.85)}
      #sc-cardreg.show,#sc-cardreset.show{display:flex!important;flex-direction:column!important;height:100%!important;overflow:hidden!important}
      #sc-cardreg .body,#sc-cardreg .scr,#sc-cardreset .body,#sc-cardreset .scr{flex:1!important;min-height:0!important;overflow:hidden!important;padding:0!important;display:flex!important;flex-direction:column!important}
      #sc-cardreg #cardreg-root,#sc-cardreset #cardreset-root{flex:1!important;min-height:0!important;padding:0!important;margin:0!important;display:flex!important;flex-direction:column!important;overflow:hidden!important}
      #sc-cardreg .cr-scroll,#sc-cardreset .cr-scroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;padding:12px 14px 16px}
      #sc-cardreg .cr-scroll::-webkit-scrollbar,#sc-cardreset .cr-scroll::-webkit-scrollbar{display:none}
      #sc-cardreg .cr-foot,#sc-cardreset .cr-foot{flex:none;width:100%;box-sizing:border-box;margin:0;background:#fff;padding:10px 14px 14px;box-shadow:0 -1px 0 #EAEDF2}
      #sc-cardreg .cr-foot-meta,#sc-cardreset .cr-foot-meta{display:flex;align-items:center;justify-content:space-between;font-size:12.5px;color:var(--ink-2);margin-bottom:8px}
      #sc-cardreg .cr-foot-btn,#sc-cardreset .cr-foot-btn{width:100%;height:42px;border-radius:21px;display:inline-flex;align-items:center;justify-content:center;font-size:15px;font-weight:600}
      #sc-cardreg .cr-card,#sc-cardreset .cr-card{padding:2px 15px;margin-bottom:11px}
      #sc-cardreg .cr-row,#sc-cardreset .cr-row{display:flex;align-items:center;min-height:45px;padding:9px 0;border-bottom:1px solid #F0F3F7;font-size:13.5px;line-height:1.45}
      #sc-cardreg .cr-row.multiline,#sc-cardreset .cr-row.multiline{align-items:flex-start}
      #sc-cardreg .cr-row:last-child,#sc-cardreset .cr-row:last-child{border-bottom:none}
      #sc-cardreg .cr-row.tap,#sc-cardreset .cr-row.tap{cursor:pointer}
      #sc-cardreg .cr-row.tap:active,#sc-cardreset .cr-row.tap:active{opacity:.72}
      #sc-cardreg .cr-lb,#sc-cardreset .cr-lb{width:80px;color:var(--ink-2);flex-shrink:0;font-weight:500}
      #sc-cardreg .cr-val,#sc-cardreset .cr-val{flex:1;min-width:0;color:var(--ink);font-weight:500;display:flex;align-items:center;justify-content:flex-end;text-align:right;gap:6px;flex-wrap:wrap}
      #sc-cardreg .cr-val.wrap,#sc-cardreset .cr-val.wrap{display:block;white-space:normal;word-break:break-word;line-height:1.5;text-align:right}
      #sc-cardreg .cr-val.ph,#sc-cardreset .cr-val.ph{color:var(--ink-3);font-weight:400}
      #sc-cardreg .cr-arr,#sc-cardreset .cr-arr{color:#B6C0CE;font-size:17px;line-height:1;padding-left:2px;flex-shrink:0}
      #sc-cardreg .cr-item-kv .cr-arr,#sc-cardreset .cr-item-kv .cr-arr{margin-left:auto;padding-left:4px}
      #sc-cardreg .cr-warn-banner,#sc-cardreset .cr-warn-banner{display:flex;align-items:center;gap:8px;padding:10px 13px;margin-bottom:10px;border-radius:12px;background:#FFF4F0;border:1px solid #FFD8CC;color:#D94826;font-size:12.5px;font-weight:600;line-height:1.45}
      #sc-cardreg .cr-warn-ic,#sc-cardreset .cr-warn-ic{width:18px;height:18px;border-radius:50%;background:#E85A34;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11.5px;font-weight:700;flex-shrink:0}
      #sc-cardreg .cr-sec-bar,#sc-cardreset .cr-sec-bar{display:flex;align-items:center;justify-content:space-between;margin:4px 2px 8px;font-size:13px;color:var(--ink-2);font-weight:600}
      #sc-cardreg .cr-add-btn,#sc-cardreset .cr-add-btn{border:1px solid var(--navy);background:#EFF5FF;color:var(--navy);border-radius:14px;padding:4px 11px;font-size:12px;font-weight:600;cursor:pointer}
      #sc-cardreg .cr-item-card,#sc-cardreset .cr-item-card{padding:12px 13.5px;margin-bottom:10px;border:1.5px solid transparent;transition:border-color .18s ease,box-shadow .18s ease}
      #sc-cardreg .cr-item-card.has-err,#sc-cardreset .cr-item-card.has-err{border-color:#F05542;background:#FFFCFB;box-shadow:0 0 0 3px rgba(240,85,66,.12)}
      #sc-cardreg .cr-item-hd,#sc-cardreset .cr-item-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:8px;margin-bottom:4px;border-bottom:1px dashed #EBF0F6}
      #sc-cardreg .cr-item-nm,#sc-cardreset .cr-item-nm{font-size:14px;font-weight:700;color:var(--ink);display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
      #sc-cardreg .cr-item-rm,#sc-cardreset .cr-item-rm{border:none;background:#F4F6FA;color:var(--ink-2);border-radius:10px;padding:3px 9px;font-size:11.5px;cursor:pointer;flex-shrink:0}
      #sc-cardreg .cr-item-kv,#sc-cardreset .cr-item-kv{display:flex;align-items:flex-start;padding:4.5px 0;font-size:12.5px;line-height:1.45}
      #sc-cardreg .cr-item-kv .k,#sc-cardreset .cr-item-kv .k{width:64px;text-align:left;margin-right:10px;color:var(--ink-3);flex-shrink:0;position:relative}
      #sc-cardreg .cr-req-star,#sc-cardreset .cr-req-star{position:absolute;left:-9px;top:0;color:var(--cinnabar);font-weight:700}
      #sc-cardreg .cr-item-kv .v,#sc-cardreset .cr-item-kv .v{flex:1;min-width:0;text-align:left;color:var(--ink);font-weight:500;word-break:break-word}
      #sc-cardreg .cr-res-card{padding:11px 16px;margin-bottom:8px;border:1px solid rgba(0,0,0,.04)}
      #sc-cardreg .cr-res-card.has-err{border:1px solid #F05542;background:#FFFCFB;box-shadow:0 0 0 3px rgba(240,85,66,.12)}
      #sc-cardreg .cr-res-card .cr-item-kv .k{width:54px;text-align:left;margin-right:10px}
      #sc-cardreg .cr-inline-err,#sc-cardreset .cr-inline-err{margin-top:7px;padding:6px 10px;border-radius:8px;background:#FFF1EE;color:#D9381E;font-size:12px;font-weight:600}
      #sc-cardreg .cr-empty-wrap,#sc-cardreset .cr-empty-wrap{flex:1;padding:56px 16px 28px;text-align:center}
      #sc-cardreg .cr-empty-ic,#sc-cardreset .cr-empty-ic{width:64px;height:64px;border-radius:20px;background:#EAF2FD;color:var(--navy);display:flex;align-items:center;justify-content:center;margin:0 auto 14px}
      #sc-cardreg .cr-empty-scan-anim{width:116px;height:96px;margin:0 auto 10px;position:relative;display:flex;align-items:center;justify-content:center}
      #sc-cardreg .cr-empty-scan-anim svg{width:116px;height:96px;display:block;overflow:visible}
      #sc-cardreg .cr-scan-beam{animation:crScanBeam 2.2s ease-in-out infinite;transform-origin:center}
      @keyframes crScanBeam{0%,100%{transform:translateY(-11px);opacity:.48}50%{transform:translateY(11px);opacity:.96}}
      .cr-sheet-search{width:100%;height:36px;border-radius:18px;border:1px solid #E3E8F0;background:#fff;padding:0 14px;font-size:13px;outline:none;margin:0;box-sizing:border-box}
      .cr-sheet-search:focus{border-color:var(--navy)}
      .cr-pick-list{max-height:46vh;overflow-y:auto;margin:0 -4px;padding:0 4px}
      .cr-pick-row{display:flex;align-items:center;gap:11px;padding:11px 6px;border-bottom:1px solid #F1F4F8;cursor:pointer}
      .cr-pick-row:last-child{border-bottom:none}
      .cr-pick-row:active{background:#F7FAFF}
      .cr-pick-av{width:36px;height:36px;border-radius:50%;background:#EAF3FF;color:var(--navy);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13.5px;flex-shrink:0}
      .cr-pick-av.girl{background:#FFEFF4;color:#E85B88}
      .cr-pick-chk{margin-left:auto;color:var(--navy);font-weight:700;font-size:15px}
      .cr-tree-wrap{background:#F4F6FA;border-radius:14px;padding:8px 10px;max-height:46vh;overflow-y:auto;margin-top:10px}
      .cr-tree-grade{background:#fff;border-radius:12px;margin-bottom:8px;overflow:hidden;box-shadow:0 1px 3px rgba(30,70,130,.04)}
      .cr-tree-grade:last-child{margin-bottom:0}
      .cr-tree-grade-hd{display:flex;align-items:center;gap:7px;padding:10px 12px;cursor:pointer;font-size:13.5px;font-weight:700;color:var(--ink);user-select:none}
      .cr-tree-grade-hd:active{background:#F6F9FF}
      .cr-tree-cls-list{border-top:1px solid #F1F4F8;padding:4px 8px 6px 14px;background:#FAFBFD}
      .cr-tree-cls{background:#fff;border:1px solid #EDF1F7;border-radius:10px;margin:5px 0;overflow:hidden}
      .cr-tree-cls-hd{display:flex;align-items:center;gap:6px;padding:8.5px 10px;cursor:pointer;font-size:13px;font-weight:600;color:var(--ink);user-select:none}
      .cr-tree-cls-hd:active{background:#F5F8FE}
      .cr-tree-caret{display:inline-block;width:12px;text-align:center;color:var(--navy);font-size:11px;transition:transform .16s ease;flex-shrink:0}
      .cr-tree-stu-list{border-top:1px dashed #EEF2F7;padding:4px 8px 4px 12px;background:#fff}
      .cr-tree-stu{display:flex;align-items:center;gap:10px;padding:8px 6px;border-bottom:1px solid #F4F6FA;cursor:pointer}
      .cr-tree-stu:last-child{border-bottom:none}
      .cr-tree-stu:active{background:#F4F8FF;border-radius:8px}
      .cr-gen{display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:50%;color:#fff;font-size:9px;font-weight:600;margin-left:5px;vertical-align:middle;line-height:1}
      .cr-gen.male{background:#4A90D9}
      .cr-gen.female{background:#F06292}
      .cr-phrase-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 12px}
      .cr-phrase-chip{border:1px solid #DCE5F2;background:#F4F8FF;color:var(--navy);border-radius:12px;padding:4px 10px;font-size:11.5px;cursor:pointer}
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

  /* ---------- 教师职务范围、在读学生名册与在职教师唯一主职务 ---------- */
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

  /* 判断某班级是否属于当前登录教师本人的任教班级或担任班主任班级 */
  function isMyTeachingOrHomeroomClass(clsKey, clsFull) {
    const meName = getCurrentLoginTeacherName();
    try {
      if (typeof DS !== 'undefined' && DS && Array.isArray(DS.teachers) && Array.isArray(DS.classes)) {
        const me = DS.teachers.find(t => t.n === meName && t.st === 'on');
        if (me) {
          const targetFull = clsFull || (typeof schoolClsName === 'function' ? schoolClsName(clsKey) : '');
          const hit = DS.classes.find(c => c.c === targetFull);
          if (hit) {
            return hit.head === me.id || (Array.isArray(hit.dep) && hit.dep.includes(me.id)) || (Array.isArray(hit.sub) && hit.sub.includes(me.id));
          }
        }
      }
      if (typeof epClsAll === 'function') {
        return epClsAll().some(c => c.k === clsKey || (clsFull && c.full === clsFull));
      }
    } catch {}
    return ['c31', 'c32', 'c33'].includes(clsKey) || ['3年级-1班', '3年级-2班', '3年级-3班'].includes(clsFull);
  }

  function describeTeacherDutyScope() {
    const cls = getTeacherScopedClasses();
    if (!cls.length) return '当前职务无可点评班级';
    if (regState.extraScopeGrades.includes(2)) {
      return `班主任 + 任课教师 + 2年级组长并集（仅列在读学生，共 ${cls.length} 个班）`;
    }
    return `班主任班级 + 任教班级并集（仅列在读学生，共 ${cls.length} 个班）`;
  }

  /* 严格仅列本校已正式入册且当前学籍状态为「在读」的学生，并按后端学生 ID (studentId) 升序排列 */
  function getEnrolledStudentsOfClass(clsKey, clsFull) {
    const out = [];
    const seenIds = new Set();
    const mCls = String(clsKey || '').match(/^c(\d)(\d+)$/) || String(clsFull || '').match(/^(\d+)年级-(\d+)班$/);
    const gCode = mCls ? Number(mCls[1]) : 3;
    const cCode = mCls ? Number(mCls[2]) : 2;
    const makeStuId = (rawId, idx) => {
      if (rawId !== undefined && rawId !== null && String(rawId).trim() !== '') return String(rawId).trim();
      return `2026${String(gCode).padStart(2, '0')}${String(cCode).padStart(2, '0')}${String(idx).padStart(2, '0')}`;
    };

    try {
      if (typeof attcGenStudents === 'function') {
        const raw = attcGenStudents(clsFull) || [];
        raw.forEach((s, idx) => {
          const gone = (typeof STU_GONE !== 'undefined' && STU_GONE) ? STU_GONE[s.n] : null;
          /* 严格过滤毕业、离校、档案已删除及变更为非在读的学生 */
          if (gone && (gone.t === '删除' || gone.t === '毕业' || gone.t === '离校')) return;
          if (isPendingAuditStudent(s.n, clsFull)) return;
          const stuId = makeStuId(s.studentId || s.id, idx + 1);
          const legacyKey = `${clsKey}:${s.n}`;
          if (regState.nonEnrolledStudents.includes(stuId) || regState.nonEnrolledStudents.includes(legacyKey) || regState.nonEnrolledStudents.includes(s.n)) return;
          if (seenIds.has(stuId)) return;
          seenIds.add(stuId);
          out.push({
            studentId: stuId,
            name: s.n,
            girl: s.gen === 'girl',
            clsKey,
            clsName: clsFull
          });
        });
      }
    } catch {}

    if (!out.length) {
      [
        ['林晓乐', false], ['王梓豪', false], ['吴一诺', true], ['高子墨', false],
        ['李沐宸', false], ['王一彤', true], ['徐若曦', true], ['杨梓冉', true]
      ].forEach(([nm, girl], idx) => {
        const stuId = makeStuId('', idx + 1);
        const legacyKey = `${clsKey}:${nm}`;
        if (regState.nonEnrolledStudents.includes(stuId) || regState.nonEnrolledStudents.includes(legacyKey) || regState.nonEnrolledStudents.includes(nm)) return;
        seenIds.add(stuId);
        out.push({ studentId: stuId, name: nm, girl, clsKey, clsName: clsFull });
      });
    }

    /* 同名学生演示样例：3年级-1班与3年级-2班各有一名在读「张明轩」，按唯一学生ID去重并同时展示姓名+班级区分 */
    if (regState.simSameNameStudents && (clsKey === 'c31' || clsKey === 'c32')) {
      const sameId = makeStuId('', 0);
      const legacyKey = `${clsKey}:张明轩`;
      if (!seenIds.has(sameId) && !regState.nonEnrolledStudents.includes(sameId) && !regState.nonEnrolledStudents.includes(legacyKey) && !regState.nonEnrolledStudents.includes('张明轩')) {
        seenIds.add(sameId);
        out.push({
          studentId: sameId,
          name: '张明轩',
          girl: false,
          clsKey,
          clsName: clsFull
        });
      }
    }

    out.sort((a, b) => String(a.studentId).localeCompare(String(b.studentId), undefined, { numeric: true }));
    return out;
  }

  /* 解析教师唯一主职务（严禁拼接班级前缀，仅展示如 班主任 / 任课教师 / 德育主任 / 校长 / 年段长） */
  function resolveUniqueMainPosition(teacherObj) {
    if (!teacherObj) return '任课教师';
    try {
      if (typeof DS !== 'undefined' && DS && Array.isArray(DS.duties) && Array.isArray(teacherObj.ds)) {
        const mainRef = teacherObj.ds.find(r => r && r.main && DS.duties.some(d => d.id === r.d && d.on));
        if (mainRef) {
          const duty = DS.duties.find(d => d.id === mainRef.d);
          if (duty && duty.n) {
            return String(duty.n).replace(/\(.*\)|（.*）/g, '').trim() || '任课教师';
          }
        }
      }
      if (typeof DS !== 'undefined' && DS && Array.isArray(DS.classes)) {
        const isHr = DS.classes.some(c => c.head === teacherObj.id || (Array.isArray(c.dep) && c.dep.includes(teacherObj.id)));
        if (isHr) return '班主任';
      }
    } catch {}
    const rawPos = String(teacherObj.mainPosition || teacherObj.pos || '').trim();
    if (rawPos) {
      return rawPos.replace(/^\d+年级-?\d*班\s*/, '').split(/[、/·\s]/)[0] || '任课教师';
    }
    return '任课教师';
  }

  function getActiveTeachers(schoolName) {
    const meName = getCurrentLoginTeacherName();
    let list = [];
    if (schoolName === '市实验二小') {
      list = [
        { id: 'ex1', name: '赵慧敏', gender: '女', isMe: false, mainDuty: '班主任' },
        { id: 'ex2', name: '周建华', gender: '男', isMe: false, mainDuty: '任课教师' },
        { id: 'ex3', name: '孙晓雯', gender: '女', isMe: false, mainDuty: '德育主任' }
      ];
    } else if (schoolName === '红旗小学') {
      list = [
        { id: 'hq1', name: meName, gender: '女', isMe: true, mainDuty: '班主任' },
        { id: 'hq2', name: '陈明远', gender: '男', isMe: false, mainDuty: '任课教师' },
        { id: 'hq3', name: '林芳', gender: '女', isMe: false, mainDuty: '班主任' }
      ];
    } else {
      try {
        if (typeof DS !== 'undefined' && DS && Array.isArray(DS.teachers)) {
          list = DS.teachers.filter(t => t && t.st === 'on').map(t => ({
            id: t.id,
            name: t.n,
            gender: t.g,
            isMe: t.n === meName,
            mainDuty: resolveUniqueMainPosition(t)
          }));
        }
      } catch {}
      if (!list.length) {
        list = [
          { id: 't26', name: '王瑶', gender: '女', isMe: meName === '王瑶', mainDuty: '班主任' },
          { id: 't27', name: '周文', gender: '男', isMe: meName === '周文', mainDuty: '德育主任' },
          { id: 't10', name: '冯磊', gender: '男', isMe: meName === '冯磊', mainDuty: '任课教师' },
          { id: 't6', name: '王丽', gender: '女', isMe: meName === '王丽', mainDuty: '任课教师' },
          { id: 't18', name: '李航', gender: '男', isMe: meName === '李航', mainDuty: '班主任' },
          { id: 't8', name: '郑凯', gender: '男', isMe: meName === '郑凯', mainDuty: '班主任' }
        ];
      } else if (!list.some(t => t.name === '周文')) {
        list.push({ id: 't-zhouwen', name: '周文', gender: '男', isMe: meName === '周文', mainDuty: '德育主任' });
      }
    }
    /* 过滤已离职/停用老师；教师端固定将当前登录教师本人置顶并标记「本人」 */
    list = list.filter(t => !regState.resignedTeachers.includes(t.name));
    list.sort((a, b) => ((ROLE === 'teacher' ? (Number(b.isMe) - Number(a.isMe)) : 0)) || a.name.localeCompare(b.name, 'zh-CN'));
    return list;
  }

  function getDefaultIssuerTeacherForRole(schoolName) {
    if (ROLE !== 'teacher') return { teacherId: '', teacherName: '' };
    const activeList = getActiveTeachers(schoolName);
    const me = activeList.find(t => t.isMe) || activeList.find(t => t.name === getCurrentLoginTeacherName());
    if (me) return { teacherId: me.id, teacherName: me.name };
    return { teacherId: 't26', teacherName: getCurrentLoginTeacherName() };
  }

  function isTeacherCurrentlyActive(tchName, schoolName) {
    const clean = String(tchName || '').trim();
    if (!clean || clean === '--') return false;
    if (regState.resignedTeachers.includes(clean)) return false;
    return getActiveTeachers(schoolName).some(t => t.name === clean);
  }

  /* 兼容旧入口调用：平滑回到素质评价页 */
  window.openCardRecycle = function () {
    window.go('sc-eval');
  };

  /* ---------- 扫码前置核验（严格遵守 v0.5 核验顺序与标准文案） ---------- */
  function verifyScannedCard(cardNo, opts) {
    opts = opts || {};
    /* ① 非点评卡的其他业务二维码 */
    if (opts.otherQr || cardNo === 'OTHER_QR') {
      return { ok: false, code: 'other-qr', stayInCamera: true, msg: '请扫描点评卡二维码' };
    }

    const card = getCard(cardNo);

    /* ② 二维码防伪凭证与实卡存在性核验 */
    if (opts.forged || opts.plainNoOnly || !card || !card.secToken || (opts.secToken && opts.secToken !== card.secToken)) {
      return { ok: false, code: 'forged', msg: '二维码防伪校验未通过', hideCardNo: true };
    }

    /* ③ 实卡尚未制作完成或生产前已取消 (inactive) */
    if (card.status === 'inactive') {
      return { ok: false, code: 'inactive', msg: '该点评卡暂不可用', card };
    }

    /* ④ 发卡学校归属与当前单一身份在职/在读绑定权限核验 */
    const cardSchool = card.school || DEFAULT_SCHOOL;
    if (ROLE === 'parent') {
      const lockedKid = getCurrentParentLoginKid();
      const lockedSchool = (lockedKid && lockedKid.school) || activeSchoolName() || DEFAULT_SCHOOL;
      if (cardSchool !== lockedSchool) {
        return {
          ok: false,
          code: 'cross-school',
          msg: '无权登记本校以外的点评卡',
          hideCardNo: true
        };
      }
      if (regState.cardList.length > 0 && regState.listSchool && cardSchool !== regState.listSchool) {
        return {
          ok: false,
          code: 'cross-school',
          msg: '无权登记本校以外的点评卡',
          hideCardNo: true
        };
      }
    } else if (regState.cardList.length > 0 && regState.listSchool && cardSchool !== regState.listSchool) {
      return {
        ok: false,
        code: 'cross-school',
        msg: '请扫描同一学校的点评卡',
        hideCardNo: true
      };
    }
    const access = checkSingleRoleSchoolAccess(cardSchool, opts);
    if (!access.allowed) {
      return { ok: false, code: 'no-perm', msg: '无权登记本校点评卡', hideCardNo: true };
    }

    /* ⑤ 同卡重复扫入与单次连扫 20 张上限核验 */
    if (regState.cardList.some(x => x.cardNo === card.cardNo)) {
      return { ok: false, code: 'dup', msg: '该卡已在清单中', card };
    }
    if (regState.cardList.length >= 20) {
      return { ok: false, code: 'limit-20', msg: '单次最多登记 20 张点评卡，请先提交当前清单', card };
    }

    /* ⑥ 卡片当前状态核验（待使用 / 已使用 / 已停用） */
    const normStatus = normalizeCardStatus(card.status);
    if (normStatus === 'used') {
      return { ok: false, code: 'used', msg: '该点评卡已登记使用', card };
    }
    if (normStatus === 'disabled') {
      return { ok: false, code: 'disabled', msg: '该点评卡已停用', card };
    }

    /* ⑦ 关联的一级或二级指标维度已被删除（建卡指定的具体点评项被删不拦截，允许正常登记并显示 --） */
    if (isCardEvalContentDeleted(card, opts)) {
      return { ok: false, code: 'content-deleted', msg: '关联的指标维度已删除', card };
    }

    /* ⑧ 有效待使用卡（含已指定具体点评项与未指定具体点评项显示 -- 的卡）正常放行 */
    return { ok: true, card, school: cardSchool };
  }

  /* 扫一扫识别二维码核心入口 */
  window.scanMoralCard = function (cardNo, opts) {
    opts = opts || {};
    const fromCardRegFramework = !!(
      opts.framework ||
      opts.append ||
      cardScanAppend ||
      opts.from === 'sc-cardreg' ||
      cardScanReturn === 'sc-cardreg' ||
      (typeof curScreen !== 'undefined' && curScreen === 'sc-cardreg')
    );
    const backTo = (opts.from === 'sc-cardreg' || fromCardRegFramework)
      ? (regState.from || 'sc-eval')
      : (opts.from || cardScanReturn || 'sc-home');

    /* 未登录拦截暂存（同账号登录返回后重验不自动提交，换号丢弃） */
    if (opts.unlogged) {
      cardScanMode = false;
      regState.pendingColdStart = {
        cardNo: cardNo || 'DP02612108606753068',
        opts: { ...opts, unlogged: false, from: backTo },
        accountId: getAccountId()
      };
      window.go('sc-login');
      showToast('请先登录核验学校身份后再进行点评卡登记');
      return;
    }

    const v = verifyScannedCard(cardNo, opts);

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

    /* 扫码异常统一规则：留在/返回登记框架页（完整保留已选学生与既有待登记清单），不再跳全屏异常落地页，通过 Toast 轻提示原因 */
    if (!v.ok) {
      regState.landingError = '';
      regState.landingErrorMsg = '';
      regState.appendNotice = '';
      if (!fromCardRegFramework && regState.cardList.length === 0 && !regState.studentName) {
        regState.from = backTo;
        regState.listSchool = activeSchoolName() || DEFAULT_SCHOOL;
      }
      renderCardReg();
      window.go('sc-cardreg');
      showToast(v.msg);
      return;
    }

    /* 有效待使用卡：加入待登记清单 */
    const card = v.card;
    regState.submitResult = null;
    regState.landingError = '';
    regState.landingErrorMsg = '';
    regState.appendNotice = '';

    if (regState.cardList.length === 0) {
      if (!fromCardRegFramework) {
        clearUncommittedDraft(false);
        regState.from = backTo;
      }
      if (ROLE === 'parent') {
        syncParentLockedKidToRegState();
      }
      regState.listSchool = v.school;
    }

    const defTch = getDefaultIssuerTeacherForRole(v.school);
    regState.identity = ROLE === 'teacher' ? 'teacher' : 'parent';
    regState.cardList.push({
      cardNo: card.cardNo,
      scannedCycle: card.cycleCount || 1,
      teacherId: defTch.teacherId,
      teacherName: defTch.teacherName,
      inlineError: '',
      missingTeacher: false
    });
    regState.dirty = true;
    renderCardReg();
    window.go('sc-cardreg');
    showToast('已添加 1 张点评卡');
  };

  /* ---------- 渲染 #sc-cardreg（登记框架页 & 登记结果页） ---------- */
  function renderSubmitResultView(res) {
    const succCnt = res.succeeded.length;
    const failCnt = res.failed.length;
    const earned = res.succeeded.reduce((s, x) => s + (Number(x.score) || 0), 0);
    const fixableCnt = res.failed.filter(x => x.fixable).length;
    const allOk = succCnt > 0 && failCnt === 0;
    const partOk = succCnt > 0 && failCnt > 0;

    let headTitle = '本次未登记成功';
    let headSub = `成功 0 张 · 失败 ${failCnt} 张（0 分）`;
    let headBg = '#FFF3F0';
    let headColor = '#D9381E';
    if (allOk) {
      headTitle = `登记成功（共 ${succCnt} 张，+${earned} ★）`;
      headSub = `${res.studentName} · ${res.clsName}`;
      headBg = '#EBF9F5';
      headColor = '#0E8F76';
    } else if (partOk) {
      headTitle = `部分登记成功：成功 ${succCnt} 张 / 失败 ${failCnt} 张`;
      headSub = `${res.studentName}（${res.clsName}）实际获得 +${earned} ★`;
      headBg = '#FFF7E8';
      headColor = '#C97208';
    }

    /* 成功卡项三行结构（每行首字与顶部「登记成功」左对齐）：第1行 点评卡号 + 右侧 +N ★；第2行 指标维度；第3行 点评项目 */
    const succHtml = succCnt
      ? `<div class="cr-sec-bar"><span>已成功入账（${succCnt} 张）</span><span style="color:var(--teal)">+${earned} ★</span></div>`
        + res.succeeded.map(s => `
          <div class="card cr-item-card cr-res-card">
            <div class="cr-item-kv" style="align-items:center">
              <span class="k">点评卡号</span>
              <span class="v" style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <b style="font-size:13px;color:var(--ink);font-variant-numeric:tabular-nums">${esc(s.cardNo)}</b>
                <span style="color:#0E8F76;font-size:13px;font-weight:700;flex-shrink:0">+${esc(s.score)} ★</span>
              </span>
            </div>
            <div class="cr-item-kv"><span class="k">指标维度</span><span class="v">${esc(s.dimFullText || '--')}</span></div>
            <div class="cr-item-kv"><span class="k">点评项目</span><span class="v">${esc(s.itemName || '--')}</span></div>
          </div>
        `).join('')
      : '';

    /* 无法入账卡四行结构（参考成功卡片并对齐首字，末行增加「失败原因」完整展示对应 toast 提示文字） */
    const failHtml = failCnt
      ? `<div class="cr-sec-bar" style="margin-top:10px"><span style="color:#D9381E">无法入账卡（${failCnt} 张）</span></div>`
        + res.failed.map(f => `
          <div class="card cr-item-card cr-res-card has-err">
            <div class="cr-item-kv" style="align-items:center">
              <span class="k">点评卡号</span>
              <span class="v" style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <b style="font-size:13px;color:var(--ink);font-variant-numeric:tabular-nums">${esc(f.cardNo)}</b>
                ${Number(f.score) > 0 ? `<span style="color:var(--ink-3);font-size:13px;font-weight:700;flex-shrink:0">+${esc(f.score)} ★</span>` : ''}
              </span>
            </div>
            <div class="cr-item-kv"><span class="k">指标维度</span><span class="v">${esc(f.dimFullText || '--')}</span></div>
            <div class="cr-item-kv"><span class="k">点评项目</span><span class="v">${esc(f.itemName || '--')}</span></div>
            <div class="cr-item-kv"><span class="k">失败原因</span><span class="v" style="color:#D9381E;font-weight:600;white-space:normal;word-break:break-word">${esc(f.reason || '--')}</span></div>
          </div>
        `).join('')
      : '';

    let fixBtn = '';
    if (failCnt > 0) {
      if (fixableCnt > 0) {
        fixBtn = `<button type="button" class="btn ghost blk" style="margin-top:10px;border-radius:22px;padding:11px;font-size:14px;border-color:var(--navy);color:var(--navy)" onclick="cardRegHandleFixableFailed()">处理失败卡（${fixableCnt}张）</button>`;
      } else if (succCnt === 0) {
        fixBtn = `<button type="button" class="btn ghost blk cr-entry-disabled" style="margin-top:10px;border-radius:22px;padding:11px;font-size:14px" disabled>处理失败卡</button>`;
      }
    }

    return `
      <div class="cr-scroll">
        <div class="card" style="padding:15px 16px;margin-bottom:12px;background:${headBg};border:1px solid rgba(0,0,0,.04)">
          <div style="font-size:15px;font-weight:700;color:${headColor}">${esc(headTitle)}</div>
          <div style="font-size:12.5px;color:var(--ink-2);margin-top:5px;line-height:1.5">${esc(headSub)}</div>
        </div>
        ${succHtml}
        ${failHtml}
        ${fixBtn}
        <button type="button" class="btn ghost blk" style="margin-top:10px;border-radius:22px;padding:11.5px;font-size:14px" onclick="cardRegRescan()">继续扫码登记</button>
      </div>
      <div class="cr-foot">
        <button type="button" class="btn pri cr-foot-btn" onclick="cardRegFinishResult()">${succCnt > 0 ? '完成（查看点评记录）' : '返回'}</button>
      </div>
    `;
  }

  function renderNoPermLanding() {
    return `
      <div class="cr-empty-wrap">
        <div class="cr-empty-ic">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>
          </svg>
        </div>
        <div style="font-size:15px;font-weight:700;color:var(--ink);line-height:1.6;max-width:276px;margin:0 auto">暂无访问权限</div>
        <div style="margin-top:22px"><button type="button" class="btn ghost" style="padding:9px 38px;border-radius:20px;font-size:13.5px" onclick="go('sc-eval')">返回</button></div>
      </div>
    `;
  }

  function renderEmptyScanIllustSvg() {
    return `
      <div class="cr-empty-scan-anim" aria-hidden="true">
        <svg viewBox="0 0 116 96" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="crBgGlow" x1="18" y1="10" x2="98" y2="88" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#E7F2FF"/>
              <stop offset="100%" stop-color="#F3F8FF"/>
            </linearGradient>
            <linearGradient id="crCardBg" x1="20" y1="54" x2="96" y2="86" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#FFFFFF"/>
              <stop offset="100%" stop-color="#EEF5FF"/>
            </linearGradient>
            <linearGradient id="crPhoneBody" x1="36" y1="8" x2="78" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#2D6FE8"/>
              <stop offset="100%" stop-color="#1E52B8"/>
            </linearGradient>
            <linearGradient id="crBeamGrad" x1="42" y1="0" x2="74" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#3898FF" stop-opacity="0"/>
              <stop offset="22%" stop-color="#3898FF" stop-opacity="0.95"/>
              <stop offset="50%" stop-color="#60B3FF" stop-opacity="1"/>
              <stop offset="78%" stop-color="#3898FF" stop-opacity="0.95"/>
              <stop offset="100%" stop-color="#3898FF" stop-opacity="0"/>
            </linearGradient>
            <linearGradient id="crBeamTail" x1="58" y1="30" x2="58" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#3898FF" stop-opacity="0"/>
              <stop offset="100%" stop-color="#3898FF" stop-opacity="0.26"/>
            </linearGradient>
            <filter id="crSoftShadow" x="10" y="4" width="96" height="90" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
              <feDropShadow dx="0" dy="3" stdDeviation="3.5" flood-color="#1E52B8" flood-opacity="0.12"/>
            </filter>
          </defs>
          <ellipse cx="58" cy="52" rx="46" ry="36" fill="url(#crBgGlow)"/>
          <g filter="url(#crSoftShadow)">
            <g transform="rotate(-6 58 72)">
              <rect x="20" y="54" width="76" height="32" rx="6" fill="url(#crCardBg)" stroke="#BDD6FA" stroke-width="1.2"/>
              <rect x="20" y="54" width="76" height="7" rx="3" fill="#3B82F6" fill-opacity="0.14"/>
              <circle cx="30" cy="67" r="4.5" fill="#FFF4D6" stroke="#F7B731" stroke-width="1"/>
              <path d="M30 64.4L30.8 66.1L32.6 66.3L31.3 67.5L31.6 69.3L30 68.4L28.4 69.3L28.7 67.5L27.4 66.3L29.2 66.1L30 64.4Z" fill="#F79A2E"/>
              <rect x="38" y="64" width="22" height="3" rx="1.5" fill="#89ACE6"/>
              <rect x="38" y="70" width="16" height="2.4" rx="1.2" fill="#C4D8F7"/>
              <rect x="38" y="75.5" width="20" height="2.2" rx="1.1" fill="#D9E6FA"/>
              <rect x="69" y="61" width="19" height="19" rx="2.5" fill="#FFFFFF" stroke="#B7D1F8" stroke-width="1"/>
              <rect x="71.5" y="63.5" width="5" height="5" rx="0.8" stroke="#2563EB" stroke-width="1.2" fill="none"/>
              <rect x="73.2" y="65.2" width="1.6" height="1.6" fill="#2563EB"/>
              <rect x="80.5" y="63.5" width="5" height="5" rx="0.8" stroke="#2563EB" stroke-width="1.2" fill="none"/>
              <rect x="82.2" y="65.2" width="1.6" height="1.6" fill="#2563EB"/>
              <rect x="71.5" y="72.5" width="5" height="5" rx="0.8" stroke="#2563EB" stroke-width="1.2" fill="none"/>
              <rect x="73.2" y="74.2" width="1.6" height="1.6" fill="#2563EB"/>
              <rect x="78.2" y="70.5" width="2" height="2" rx="0.4" fill="#2563EB"/>
              <rect x="81.4" y="71.2" width="2.2" height="2.2" rx="0.4" fill="#2563EB"/>
              <rect x="78.6" y="74.2" width="2.2" height="2.2" rx="0.4" fill="#3B82F6"/>
              <rect x="82.6" y="74.8" width="2.6" height="2.6" rx="0.4" fill="#2563EB"/>
            </g>
            <g transform="rotate(8 56 36)">
              <rect x="37" y="9" width="38" height="55" rx="7" fill="url(#crPhoneBody)"/>
              <rect x="40" y="13.5" width="32" height="45" rx="4.2" fill="#F5F9FF"/>
              <rect x="51" y="10.8" width="10" height="1.8" rx="0.9" fill="#7FB0F8"/>
              <path d="M44 24V20.5C44 19.7 44.7 19 45.5 19H49M63 19H66.5C67.3 19 68 19.7 68 20.5V24M68 44V47.5C68 48.3 67.3 49 66.5 49H63M49 49H45.5C44.7 49 44 48.3 44 47.5V44" stroke="#2563EB" stroke-width="1.8" stroke-linecap="round"/>
              <rect x="48.5" y="25" width="15" height="15" rx="2" fill="#EAF2FF" stroke="#B7D2FA" stroke-width="0.9"/>
              <rect x="50.5" y="27" width="4" height="4" rx="0.6" stroke="#2D6FE8" stroke-width="1.1" fill="none"/>
              <rect x="57.5" y="27" width="4" height="4" rx="0.6" stroke="#2D6FE8" stroke-width="1.1" fill="none"/>
              <rect x="50.5" y="34" width="4" height="4" rx="0.6" stroke="#2D6FE8" stroke-width="1.1" fill="none"/>
              <rect x="57.2" y="33.8" width="2" height="2" fill="#2D6FE8"/>
              <rect x="60" y="35.8" width="2" height="2" fill="#2D6FE8"/>
              <g class="cr-scan-beam">
                <rect x="42.5" y="27.5" width="27" height="7" fill="url(#crBeamTail)"/>
                <rect x="42" y="34" width="28" height="2.2" rx="1.1" fill="url(#crBeamGrad)"/>
              </g>
            </g>
          </g>
          <circle cx="24" cy="24" r="2.2" fill="#60A5FA" fill-opacity="0.55"/>
          <circle cx="94" cy="30" r="1.8" fill="#3B82F6" fill-opacity="0.45"/>
          <circle cx="90" cy="18" r="3" fill="#BFDBFE" fill-opacity="0.7"/>
        </svg>
      </div>
    `;
  }

  function renderCardReg() {
    injectStyles();
    syncFeaturePermButtons();
    const root = document.getElementById('cardreg-root');
    if (!root) return;

    /* 0. 直达无权访问登记页：显示「暂无访问权限」及「返回」（回素质评价） */
    if (!hasCardRegFeaturePerm() || regState.forceNonSchool) {
      root.innerHTML = renderNoPermLanding();
      return;
    }

    /* 1. 提交结算结果页（全部成功 / 部分成功 / 全部失败，贴底栏 0px 全宽 390px） */
    if (regState.submitResult) {
      root.innerHTML = renderSubmitResultView(regState.submitResult);
      return;
    }

    /* 2. 点评卡登记框架页（空清单与有卡清单统一框架；家长端锁定当前登录孩子只读回显） */
    const isParentRole = ROLE === 'parent';
    if (isParentRole && !regState.studentName && !regState.studentWarning) {
      syncParentLockedKidToRegState();
    }
    const roleText = isParentRole ? '家长' : '教师';
    const hasStu = !!regState.studentName;
    const schoolName = isParentRole
      ? (regState.studentSchool || regState.listSchool || activeSchoolName() || DEFAULT_SCHOOL)
      : (regState.listSchool || activeSchoolName() || DEFAULT_SCHOOL);

    let validCount = 0;
    let totalScore = 0;

    const cardsHtml = regState.cardList.map(entry => {
      const card = getCard(entry.cardNo);
      if (!card) return '';
      const fullDim = formatFullDimension(card);
      const praiseItem = resolveCardPraiseItem(card);
      const faceScore = normalizeFaceScore(card.score, 5);
      const itemValid = !isCardEvalContentDeleted(card) && normalizeCardStatus(card.status) === 'unused';
      if (itemValid) {
        validCount++;
        totalScore += faceScore;
      }

      const hasTch = !!String(entry.teacherName || '').trim();
      const tchHtml = hasTch
        ? `<span style="color:var(--ink);font-weight:600">${esc(entry.teacherName)}</span>`
        : `<span style="color:${entry.missingTeacher ? '#D9381E' : 'var(--ink-3)'};font-weight:${entry.missingTeacher ? '600' : '400'}">请选择发卡老师</span>`;

      const hasRowErr = !itemValid || !!entry.inlineError || !!entry.missingTeacher;

      return `
        <div class="card cr-item-card${hasRowErr ? ' has-err' : ''}" data-reg-cardno="${esc(card.cardNo)}">
          <div class="cr-item-hd">
            <div class="cr-item-nm">
              <span>${esc(card.cardName || '德育点评卡')}</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
              <span class="chip teal plain">表扬</span>
              <b style="color:#F79A2E;font-size:14.5px">+${esc(faceScore)} <span style="color:#FFC53D">★</span></b>
            </div>
          </div>
          <div style="padding-top:2px">
            <div class="cr-item-kv" style="align-items:center">
              <span class="k">点评卡号</span>
              <span class="v" style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <span style="font-variant-numeric:tabular-nums">${esc(card.cardNo)}</span>
                <button type="button" class="cr-item-rm" onclick="cardRegRemoveItem('${esc(card.cardNo)}')">移除</button>
              </span>
            </div>
            <div class="cr-item-kv"><span class="k">指标维度</span><span class="v">${esc(fullDim)}</span></div>
            <div class="cr-item-kv"><span class="k">点评项目</span><span class="v">${esc(praiseItem)}</span></div>
            <div class="cr-item-kv" style="align-items:center;cursor:pointer;padding-top:6px" onclick="cardRegTchSheet('${esc(card.cardNo)}')">
              <span class="k"><span class="cr-req-star">*</span>发卡老师</span>
              <span class="v" style="display:flex;align-items:center">${tchHtml}<i class="cr-arr" style="font-size:15px">›</i></span>
            </div>
          </div>
          ${entry.missingTeacher && !entry.inlineError ? `<div class="cr-inline-err">请选择发卡老师</div>` : ''}
          ${entry.inlineError ? `<div class="cr-inline-err">${esc(entry.inlineError)}</div>` : ''}
        </div>
      `;
    }).join('');

    const stuChipHtml = hasStu ? '<span class="chip teal plain" style="font-size:11px;padding:1px 7px">在读</span>' : '';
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
            <span class="cr-lb">您的身份</span>
            <span class="cr-val">${esc(roleText)}</span>
          </div>
          <div class="cr-row">
            <span class="cr-lb">发卡学校</span>
            <span class="cr-val${schoolName === '--' ? ' ph' : ''}">${esc(schoolName)}</span>
          </div>
          ${isParentRole ? `
          <div class="cr-row">
            <span class="cr-lb">点评学生</span>
            <span class="cr-val${hasStu ? '' : ' ph'}">${hasStu ? `${esc(regState.studentName)} ${stuChipHtml}` : '--'}</span>
          </div>
          ` : `
          <div class="cr-row tap" onclick="cardRegTeacherStuSheet()">
            <span class="cr-lb">点评学生</span>
            <span class="cr-val${hasStu ? '' : ' ph'}">${hasStu ? `${esc(regState.studentName)} ${stuChipHtml}` : '请选择'}<i class="cr-arr">›</i></span>
          </div>
          `}
          <div class="cr-row">
            <span class="cr-lb">就读班级</span>
            <span class="cr-val${hasStu ? '' : ' ph'}">${hasStu ? esc(regState.clsName) : '--'}</span>
          </div>
          ${regState.studentWarning ? `<div class="cr-inline-err" style="margin:4px 0 10px">${esc(regState.studentWarning)}</div>` : ''}
        </div>

        <div class="cr-sec-bar">
          <span>待登记清单（共 ${regState.cardList.length} 张）</span>
          ${regState.cardList.length >= 1 ? `<button type="button" class="cr-add-btn" onclick="cardRegAppendScan()">+ 继续扫码</button>` : ''}
        </div>

        ${regState.cardList.length ? cardsHtml : `
          <div class="card cr-item-card" style="padding:20px 16px 22px;text-align:center">
            ${renderEmptyScanIllustSvg()}
            <div style="font-size:14px;font-weight:600;color:var(--ink)">待登记清单为空</div>
            <div style="font-size:12.5px;color:var(--ink-3);margin-top:4px;line-height:1.5">请点击扫码添加德育点评卡，单次最多连扫 20 张一并登记</div>
            <button type="button" class="btn pri" style="margin-top:14px;padding:9px 26px;border-radius:20px;font-size:13.5px" onclick="cardRegAppendScan()">扫码添加点评卡</button>
          </div>
        `}
      </div>

      <div class="cr-foot">
        <div class="cr-foot-meta">
          <span>可登记 <b style="color:var(--navy)">${validCount}</b> 张</span>
          <span>总计积分 <b style="color:#F79A2E;font-size:15px">+${totalScore} ★</b></span>
        </div>
        <button type="button" class="btn pri cr-foot-btn${canSubmit ? '' : ' cr-entry-disabled'}" onclick="cardRegSubmit()">提交登记</button>
      </div>
    `;
  }

  window.cardRegDismissBanner = function () {
    regState.appendNotice = '';
    renderCardReg();
  };

  window.cardRegRemoveItem = function (cardNo) {
    regState.cardList = regState.cardList.filter(x => x.cardNo !== cardNo);
    if (ROLE === 'parent' && regState.cardList.length === 0) {
      regState.listSchool = regState.studentSchool || '';
    }
    regState.appendNotice = '';
    renderCardReg();
  };

  window.cardRegAppendScan = function () {
    regState.appendNotice = '';
    ensureCameraAuthorized('sc-cardreg', () => {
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
      teacherId: f.teacherId || '',
      teacherName: f.teacherName || '',
      inlineError: f.reason,
      missingTeacher: false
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

  /* ---------- 入口链路（点击「点评卡登记」直进空清单框架页，不自动拉起扫码） ---------- */
  function openScanCameraDirect(fromScreen, isAppend) {
    ensureCameraAuthorized(fromScreen, () => {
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

  window.startCardRegScan = function (fromScreen) {
    const origin = fromScreen || (typeof curScreen !== 'undefined' ? curScreen : 'sc-eval');
    if (!hasCardRegFeaturePerm()) {
      showToast('暂无点评卡登记权限');
      return;
    }
    if (origin === 'sc-eval') {
      clearUncommittedDraft(false);
      regState.from = origin;
      if (ROLE === 'parent') {
        syncParentLockedKidToRegState();
      } else {
        regState.listSchool = activeSchoolName() || DEFAULT_SCHOOL;
      }
      renderCardReg();
      window.go('sc-cardreg');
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
      window.scanMoralCard(cardNo, { from: fromScreen || 'sc-eval', framework: true });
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
    if (ROLE === 'parent') {
      syncParentLockedKidToRegState();
    }
    openScanCameraDirect('sc-cardreg', true);
  };

  window.cardRegBack = function () {
    const target = (regState.from && regState.from !== 'sc-scan' && regState.from !== 'sc-cardreg') ? regState.from : 'sc-home';
    if (!regState.submitResult && regState.cardList.length > 0) {
      confirmDialog('离开确认', '确认离开登记页吗？未提交的内容将不会保留。', () => {
        clearUncommittedDraft(false);
        window.go(target);
      }, '确认');
      return;
    }
    clearUncommittedDraft(false);
    window.go(target);
  };

  /* ---------- 选择点评学生（家长端：先扫码时仅限卡所属学校在读学生；未扫码先选学生时展示名下全部在读学生并反锁本校校验） ---------- */
  window.cardRegKidSheet = function () {
    const lockedSchool = regState.cardList.length > 0 ? (regState.listSchool || activeSchoolName() || DEFAULT_SCHOOL) : '';
    const kids = getParentBoundKidsAtSchool(lockedSchool);
    if (!kids.length) {
      openHalfSheet('<h3>选择点评学生</h3><div style="text-align:center;color:var(--ink-3);font-size:13px;padding:30px 12px">暂无可登记的在读学生</div><button class="btn ghost blk" style="margin-top:10px" onclick="closeSheet()">取消</button>');
      return;
    }
    const rows = kids.map(k => `
      <div class="cr-pick-row" onclick="cardRegPickStu('${esc(k.name)}','${esc(k.clsKey)}','${esc(k.clsName)}',${k.girl ? 1 : 0},'${esc(k.studentId || '')}',false,'${esc(k.school || '')}')">
        <div class="cr-pick-av${k.girl ? ' girl' : ''}">${esc(k.name.slice(-1))}</div>
        <div style="flex:1;min-width:0">
          <div style="font-size:14px;font-weight:600;color:var(--ink)">${esc(k.name)}<span class="chip teal plain" style="margin-left:6px;font-size:11px">在读</span></div>
          <div class="muted">${esc(k.clsName)} · ${esc(k.school)}</div>
        </div>
        ${regState.studentName === k.name ? '<span class="cr-pick-chk">✓</span>' : ''}
      </div>`).join('');
    openHalfSheet(`<h3>选择点评学生</h3><div class="cr-pick-list" style="margin-top:6px">${rows}</div><button class="btn ghost blk" style="margin-top:12px" onclick="closeSheet()">取消</button>`);
  };

  /* 教师端：三级树结构（年级 → 班级 → 在读学生），默认展开「年级 → 班级」两层且收起班级下学生；支持顶部姓名实时过滤 */
  window.cardRegTeacherStuSheet = function () {
    regState.pickerStuQ = '';
    const classes = getTeacherScopedClasses();
    const fold = {};
    classes.forEach(c => {
      fold['g:' + c.g] = false; /* 默认展开年级 */
      fold['c:' + c.k] = true;  /* 默认不展开班级下的学生 */
    });
    regState.treeFold = fold;

    openHalfSheet(`
      <div id="cr-sm-picker">
        <h3>选择点评学生</h3>
        <input type="text" id="cr-sm-search" class="cr-sheet-search" style="margin-top:6px" placeholder="输入学生姓名搜索"
          oninput="if(!this.dataset.ime)cardRegTreeSearch(this.value)"
          oncompositionstart="this.dataset.ime=1"
          oncompositionend="delete this.dataset.ime;cardRegTreeSearch(this.value)">
        <div class="cr-tree-wrap" id="cr-sm-tree"></div>
        <button class="btn ghost blk" style="margin-top:12px" onclick="closeSheet()">取消</button>
      </div>
    `);
    renderTeacherStuTree();
  };

  window.cardRegToggleFold = function (foldKey) {
    if (!regState.treeFold || typeof regState.treeFold !== 'object') regState.treeFold = {};
    regState.treeFold[foldKey] = !regState.treeFold[foldKey];
    renderTeacherStuTree();
  };

  window.cardRegTreeSearch = function (val) {
    regState.pickerStuQ = String(val || '').trim();
    renderTeacherStuTree();
  };

  function highlightMatchName(name, kw) {
    const safeName = esc(name);
    if (!kw) return safeName;
    const safeKw = esc(kw);
    const idx = safeName.indexOf(safeKw);
    if (idx < 0) return safeName;
    return safeName.slice(0, idx)
      + `<mark style="background:#FFF1B8;color:var(--ink);padding:0 1px;border-radius:2px">${safeKw}</mark>`
      + safeName.slice(idx + safeKw.length);
  }

  function renderTeacherStuTree() {
    const wrap = document.getElementById('cr-sm-tree');
    if (!wrap) return;
    /* 严格按年级编号 g 升序、班级编号 n 升序 */
    const allClasses = getTeacherScopedClasses().slice().sort((a, b) => (Number(a.g) - Number(b.g)) || (Number(a.n) - Number(b.n)));
    if (!allClasses.length) {
      wrap.innerHTML = '<div style="text-align:center;color:var(--ink-3);font-size:12.5px;padding:34px 12px">暂无可点评学生</div>';
      return;
    }

    const kw = regState.pickerStuQ;
    const gradeMap = new Map();
    let totalMatched = 0;
    let totalEnrolled = 0;

    allClasses.forEach(c => {
      const enrolled = getEnrolledStudentsOfClass(c.k, c.full); /* 已按 studentId 升序 */
      totalEnrolled += enrolled.length;
      const matched = kw ? enrolled.filter(s => s.name.includes(kw)) : enrolled;
      if (kw && !matched.length) return;
      totalMatched += matched.length;
      if (!gradeMap.has(c.g)) gradeMap.set(c.g, []);
      gradeMap.get(c.g).push({ cls: c, students: matched });
    });

    if (!totalMatched) {
      wrap.innerHTML = `<div style="text-align:center;color:var(--ink-3);font-size:12.5px;padding:32px 0">${totalEnrolled > 0 ? '未找到匹配学生' : '暂无可点评学生'}</div>`;
      return;
    }

    const sortedGrades = [...gradeMap.keys()].sort((a, b) => Number(a) - Number(b));
    wrap.innerHTML = sortedGrades.map(g => {
      const clsEntries = gradeMap.get(g);
      const gKey = 'g:' + g;
      const gFolded = kw ? false : !!regState.treeFold[gKey];
      const gradeStuCnt = clsEntries.reduce((sum, item) => sum + item.students.length, 0);

      const classesHtml = gFolded ? '' : `<div class="cr-tree-cls-list">${clsEntries.map(({ cls, students }) => {
        const cKey = 'c:' + cls.k;
        const cFolded = kw ? false : (regState.treeFold[cKey] !== false);
        const stusHtml = cFolded ? '' : `<div class="cr-tree-stu-list">${students.length ? students.map(s => {
          const selected = (regState.studentName === s.name && regState.clsKey === s.clsKey);
          const genBadge = `<span class="cr-gen ${s.girl ? 'female' : 'male'}">${s.girl ? '♀' : '♂'}</span>`;
          return `
            <div class="cr-tree-stu" data-stu-id="${esc(s.studentId)}" onclick="cardRegPickStu('${esc(s.name)}','${esc(s.clsKey)}','${esc(s.clsName)}',${s.girl ? 1 : 0},'${esc(s.studentId)}')">
              <div class="avatar${s.girl ? ' girl' : ''}" style="width:32px;height:32px;font-size:12px;flex-shrink:0">${esc(s.name.slice(-1))}</div>
              <div style="flex:1;min-width:0">
                <div style="font-size:13.5px;font-weight:600;color:var(--ink)">${highlightMatchName(s.name, kw)}${genBadge}<span class="chip teal plain" style="margin-left:5px;font-size:10px;padding:1px 5px">在读</span></div>
                <div class="muted" style="font-size:11.5px;margin-top:1px">${esc(s.clsName)}</div>
              </div>
              ${selected ? '<span class="cr-pick-chk">✓</span>' : ''}
            </div>`;
        }).join('') : '<div class="muted" style="padding:10px 4px;text-align:center">本班暂无在读学生</div>'}</div>`;

        return `
          <div class="cr-tree-cls" data-cls-key="${esc(cls.k)}">
            <div class="cr-tree-cls-hd" onclick="cardRegToggleFold('${esc(cKey)}')">
              <span class="cr-tree-caret">${cFolded ? '▸' : '▾'}</span>
              <span>${esc(cls.full)}</span>
              <span class="muted" style="margin-left:auto;font-size:11.5px;font-weight:400">${students.length} 人</span>
            </div>
            ${stusHtml}
          </div>`;
      }).join('')}</div>`;

      return `
        <div class="cr-tree-grade" data-grade-code="${esc(g)}">
          <div class="cr-tree-grade-hd" onclick="cardRegToggleFold('${esc(gKey)}')">
            <span class="cr-tree-caret">${gFolded ? '▸' : '▾'}</span>
            <span>${esc(g)}年级</span>
            <span class="muted" style="margin-left:auto;font-size:12px;font-weight:400">${clsEntries.length} 个班 · ${gradeStuCnt} 人</span>
          </div>
          ${classesHtml}
        </div>`;
    }).join('');
  }

  window.cardRegPickStu = function (name, clsKey, clsName, girl, studentId, skipConfirm, stuSchool) {
    const isSwitchingStu = !!regState.studentName && (regState.studentName !== name || regState.clsKey !== clsKey);
    const applyPick = clearCards => {
      regState.studentId = studentId || `${clsKey}:${name}`;
      regState.studentName = name;
      regState.clsKey = clsKey;
      regState.clsName = clsName;
      regState.studentGirl = !!girl;
      regState.studentSchool = stuSchool || regState.studentSchool || '';
      if (ROLE === 'parent' && regState.cardList.length === 0 && stuSchool) {
        regState.listSchool = stuSchool;
      }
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
        '确认',
        '取消'
      );
      return;
    }
    applyPick(false);
  };

  /* ---------- 选择发卡老师半屏（必填：不设清空项；副标题仅展示唯一主职务；教师端本人置顶） ---------- */
  window.cardRegTchSheet = function (cardNo) {
    regState.editingTchCardNo = cardNo || (regState.cardList[0] && regState.cardList[0].cardNo) || '';
    regState.pickerTchQ = '';
    openHalfSheet(`
      <div id="cr-tch-sheet">
        <h3>选择发卡老师</h3>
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
    const teachers = getActiveTeachers(school).filter(t => !q || t.name.includes(q));

    listEl.innerHTML = teachers.length
      ? teachers.map(t => `
          <div class="cr-pick-row" onclick="cardRegPickTch('${esc(t.name)}','${esc(t.id)}')">
            <div class="cr-pick-av${t.gender === '女' ? ' girl' : ''}">${esc(t.name.slice(-1))}</div>
            <div style="flex:1;min-width:0">
              <div style="font-size:14px;font-weight:600;color:var(--ink)">${esc(t.name)}${ROLE === 'teacher' && t.isMe ? ' <span class="chip blue plain" style="margin-left:4px">本人</span>' : ''}</div>
              <div class="muted">${esc(t.mainDuty)}</div>
            </div>
            ${curSelected === t.name ? '<span class="cr-pick-chk">✓</span>' : ''}
          </div>
        `).join('')
      : '<div style="text-align:center;color:var(--ink-3);font-size:12.5px;padding:28px 0">未找到教师</div>';
  }

  window.cardRegPickTch = function (name, tchId) {
    const entry = regState.cardList.find(x => x.cardNo === regState.editingTchCardNo);
    if (entry) {
      entry.teacherName = name || '';
      entry.teacherId = tchId || '';
      entry.inlineError = '';
      entry.missingTeacher = false;
    }
    regState.dirty = true;
    closeHalfSheet();
    renderCardReg();
  };

  /* ---------- 二次确认提交与并发冲突处理 ---------- */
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

  function isStudentCurrentlyEnrolledLive(stuName, clsKey, clsName, schoolName) {
    if (regState.simNonEnrolledOnSubmit) return false;
    if (
      regState.nonEnrolledStudents.includes(stuName) ||
      regState.nonEnrolledStudents.includes(`${clsKey}:${stuName}`) ||
      (regState.studentId && regState.nonEnrolledStudents.includes(regState.studentId))
    ) return false;
    if (ROLE === 'parent') {
      if (typeof kidInfo !== 'undefined' && kidInfo && kidInfo[stuName]) {
        return Number(kidInfo[stuName][2] || 0) === 0;
      }
      return !['林晓晴', '林晓帆'].includes(stuName);
    }
    if (typeof STU_GONE !== 'undefined' && STU_GONE && STU_GONE[stuName]) {
      return false;
    }
    return true;
  }

  window.cardRegSubmit = function () {
    if (regState.submitting) return;
    if (!regState.cardList.length) {
      showToast('请先扫描点评卡');
      return;
    }

    /* 1. 提交前校验已选在读学生 */
    if (!regState.studentName || !regState.clsName) {
      showToast('请选择点评学生');
      return;
    }

    /* 2. 强制校验每张待登记卡片均已选择必填的 * 发卡老师（存在任一张未选直接拦截、高亮并滚动定位） */
    let firstMissingNo = '';
    regState.cardList.forEach(entry => {
      const missing = !String(entry.teacherName || '').trim();
      entry.missingTeacher = missing;
      if (missing && !firstMissingNo) firstMissingNo = entry.cardNo;
    });
    if (firstMissingNo) {
      renderCardReg();
      setTimeout(() => {
        const rowEl = document.querySelector(`#sc-cardreg [data-reg-cardno="${CSS.escape(firstMissingNo)}"]`);
        if (rowEl) rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 30);
      showToast('请选择发卡老师');
      return;
    }

    let validCnt = 0;
    let validScore = 0;
    regState.cardList.forEach(entry => {
      const c = getCard(entry.cardNo);
      if (c && !isCardEvalContentDeleted(c) && normalizeCardStatus(c.status) === 'unused') {
        validCnt++;
        validScore += normalizeFaceScore(c.score, 5);
      }
    });
    if (!validCnt) {
      showToast('当前清单中无有效待使用点评卡');
      return;
    }

    const listSchool = regState.listSchool || activeSchoolName() || DEFAULT_SCHOOL;

    /* 3. 弹出二次确认弹窗（严格使用「总计」，不出现「预计」） */
    confirmDialog(
      '提交登记确认',
      `确认将这 ${validCnt} 张点评卡（总计 +${validScore} ★）登记给「${regState.studentName}」吗？`,
      () => executeCardRegSubmit(listSchool),
      '确认'
    );
  };

  function executeCardRegSubmit(listSchool) {
    if (regState.submitting) return;

    /* A. 提交瞬间登记功能权限复核 */
    if (regState.simRevokePermOnSubmit || !hasCardRegFeaturePerm()) {
      regState.simRevokePermOnSubmit = false;
      regState.simNoRegPerm = true;
      regState.studentId = '';
      regState.studentName = '';
      regState.clsName = '';
      regState.clsKey = '';
      syncFeaturePermButtons();
      renderCardReg();
      showToast('权限已变更，请重新查看');
      return;
    }

    /* B. 提交瞬间家长与学生有效绑定关系复核 */
    if (regState.simUnbindBeforeSubmit) {
      regState.simUnbindBeforeSubmit = false;
      if (ROLE === 'parent') {
        const unboundList = loadUnboundKids();
        if (regState.studentName && !unboundList.includes(regState.studentName)) {
          unboundList.push(regState.studentName);
          saveUnboundKids(unboundList);
        }
      }
      regState.studentId = '';
      regState.studentName = '';
      regState.clsName = '';
      regState.clsKey = '';
      const unbindMsg = ROLE === 'parent' ? '您与该学生的绑定关系已失效，无法登记' : '权限已变更，请重新查看';
      regState.studentWarning = unbindMsg;
      renderCardReg();
      showToast(unbindMsg);
      return;
    }

    if (ROLE === 'parent' && !isKidCurrentlyBound(regState.studentName)) {
      regState.studentId = '';
      regState.studentName = '';
      regState.clsName = '';
      regState.clsKey = '';
      regState.studentWarning = '您与该学生的绑定关系已失效，无法登记';
      renderCardReg();
      showToast('您与该学生的绑定关系已失效，无法登记');
      return;
    }

    /* C. 提交瞬间学生「在读」学籍状态强校验（变更为非在读整单阻断） */
    if (!isStudentCurrentlyEnrolledLive(regState.studentName, regState.clsKey, regState.clsName, listSchool)) {
      regState.simNonEnrolledOnSubmit = false;
      regState.studentId = '';
      regState.studentName = '';
      regState.clsName = '';
      regState.clsKey = '';
      regState.studentWarning = '仅支持为在读学生登记点评卡';
      renderCardReg();
      showToast('仅支持为在读学生登记点评卡');
      return;
    }

    /* D. 提交瞬间教师班级点评权限或学生跨出权限范围核验 */
    if (regState.simClassPermRevokedOnSubmit) {
      regState.simClassPermRevokedOnSubmit = false;
      regState.studentId = '';
      regState.studentName = '';
      regState.clsName = '';
      regState.clsKey = '';
      regState.studentWarning = '权限已变更，请重新查看';
      renderCardReg();
      showToast('权限已变更，请重新查看');
      return;
    }

    if (ROLE === 'teacher') {
      const scoped = getTeacherScopedClasses();
      if (!scoped.some(c => c.k === regState.clsKey || c.full === regState.clsName)) {
        regState.studentId = '';
        regState.studentName = '';
        regState.clsName = '';
        regState.clsKey = '';
        regState.studentWarning = '权限已变更，请重新查看';
        renderCardReg();
        showToast('权限已变更，请重新查看');
        return;
      }
    }

    /* E. 在读学生在本校内转班（新班级仍在可点评/已绑定范围内）：刷新最新班级，待核对后再次提交 */
    if (regState.simClassTransferOnSubmit) {
      regState.simClassTransferOnSubmit = false;
      const nextClsName = regState.clsName === '3年级-2班' ? '3年级-3班' : '3年级-2班';
      regState.clsName = nextClsName;
      regState.clsKey = clsKeyOfName(nextClsName);
      regState.studentWarning = '学生信息已变更，请核对';
      renderCardReg();
      showToast('学生信息已变更，请核对');
      return;
    }

    if (isPendingAuditStudent(regState.studentName, regState.clsName)) {
      regState.simPendingStu = false;
      regState.studentWarning = '仅支持为在读学生登记点评卡';
      renderCardReg();
      showToast('仅支持为在读学生登记点评卡');
      return;
    }

    regState.submitting = true;
    const cards = loadCards();
    const evals = loadCardEvals();

    /* 并发预挂载触发：提交前某张卡刚被学校停用或重置 */
    if (regState.simDisableCardBeforeSubmit && regState.cardList.length) {
      regState.simDisableCardBeforeSubmit = false;
      const targetNo = regState.cardList[0].cardNo;
      const hit = cards.find(c => c.cardNo === targetNo);
      if (hit) {
        hit.preDisableStatus = hit.status || 'unused';
        hit.status = 'disabled';
        hit.disableReason = '学校后台并发停用';
        saveCards(cards);
      }
    }
    if (regState.simResetCardBeforeSubmit && regState.cardList.length) {
      regState.simResetCardBeforeSubmit = false;
      const targetNo = regState.cardList[0].cardNo;
      const hit = cards.find(c => c.cardNo === targetNo);
      if (hit) {
        hit.cycleCount = (Number(hit.cycleCount) || 1) + 1;
        hit.status = 'unused';
        saveCards(cards);
      }
    }

    const succeeded = [];
    const failed = [];
    let firstToastOverride = '';

    try {
      const activeTeacherPool = getActiveTeachers(listSchool);

      regState.cardList.forEach(entry => {
        const liveCard = cards.find(c => c.cardNo === entry.cardNo);
        const failDimText = liveCard ? formatFullDimension(liveCard) : '--';
        const failItemText = liveCard ? resolveCardPraiseItem(liveCard) : '--';
        const failFaceScore = liveCard ? normalizeFaceScore(liveCard.score, 5) : 0;

        if (!liveCard || liveCard.status === 'inactive') {
          failed.push({
            cardNo: entry.cardNo,
            cardName: liveCard ? liveCard.cardName : '德育点评卡',
            score: failFaceScore,
            dimFullText: failDimText,
            itemName: failItemText,
            reason: '该点评卡暂不可用',
            fixable: false
          });
          return;
        }

        /* 1. 所选发卡老师在职状态复核（刚离职/停用 → 单卡暂停，可重选补交） */
        const chosenTeacher = String(entry.teacherName || '').trim();
        if (!chosenTeacher || !isTeacherCurrentlyActive(chosenTeacher, listSchool)) {
          const reasonMsg = '所选发卡老师状态异常，请重新选择';
          if (!firstToastOverride) firstToastOverride = reasonMsg;
          failed.push({
            cardNo: liveCard.cardNo,
            cardName: liveCard.cardName,
            score: failFaceScore,
            dimFullText: failDimText,
            itemName: failItemText,
            teacherId: entry.teacherId || '',
            teacherName: chosenTeacher,
            scannedCycle: entry.scannedCycle || 1,
            reason: reasonMsg,
            fixable: true
          });
          return;
        }

        /* 2. 卡片使用轮次核验（提交前卡片刚被重置导致轮次凭证更新） */
        if ((liveCard.cycleCount || 1) !== (entry.scannedCycle || 1)) {
          const reasonMsg = '卡片已重置，请重新扫码';
          if (!firstToastOverride) firstToastOverride = reasonMsg;
          failed.push({
            cardNo: liveCard.cardNo,
            cardName: liveCard.cardName,
            score: failFaceScore,
            dimFullText: failDimText,
            itemName: failItemText,
            reason: reasonMsg,
            fixable: false
          });
          return;
        }

        /* 3. 并发已被他人抢先登记 */
        const normSt = normalizeCardStatus(liveCard.status);
        if (normSt === 'used') {
          failed.push({
            cardNo: liveCard.cardNo,
            cardName: liveCard.cardName,
            score: failFaceScore,
            dimFullText: failDimText,
            itemName: failItemText,
            reason: '该点评卡已登记使用',
            fixable: false
          });
          return;
        }

        /* 4. 学校后台抢先将该卡设为停用 */
        if (normSt === 'disabled') {
          const reasonMsg = `卡号 ${liveCard.cardNo} 已被学校停用`;
          if (!firstToastOverride) firstToastOverride = reasonMsg;
          failed.push({
            cardNo: liveCard.cardNo,
            cardName: liveCard.cardName,
            score: failFaceScore,
            dimFullText: failDimText,
            itemName: failItemText,
            reason: reasonMsg,
            fixable: false
          });
          return;
        }

        /* 5. 学校后台抢先删除了关联的一/二级指标维度 */
        if (isCardEvalContentDeleted(liveCard)) {
          failed.push({
            cardNo: liveCard.cardNo,
            cardName: liveCard.cardName,
            score: failFaceScore,
            dimFullText: failDimText,
            itemName: failItemText,
            reason: '关联的指标维度已删除',
            fixable: false
          });
          return;
        }

        /* 6. 原子入账：实卡置为已使用 + 生成归属点评老师(发卡老师)的评价记录 + 学生加分 + 实时写入跨端操作日志 */
        const finalItem = resolveCardPraiseItem(liveCard); /* 指定项名称 或 '--' */
        const faceScore = normalizeFaceScore(liveCard.score, 5);
        const timeText = nextEvalTimeText();
        const fullTime = nowFullStr();
        const { d1, d2 } = getDimensionPair(liveCard);
        const dimFullText = `${d1}-${d2}`;
        const tchObj = activeTeacherPool.find(t => t.name === chosenTeacher);
        const finalTeacherId = entry.teacherId || (tchObj && tchObj.id) || ('tch-' + chosenTeacher);
        const curCycle = liveCard.cycleCount || 1;
        const cardTypeNorm = normalizeCardType(liveCard.cardType, liveCard.cardNo);
        const schoolIdCanon = resolveCanonicalSchoolId(liveCard.schoolId || liveCard.school || listSchool);
        const registrarName = ROLE === 'teacher' ? getCurrentLoginTeacherName() : getCurrentParentName();
        const registrarRoleCn = ROLE === 'teacher' ? '教师' : '家长';

        liveCard.status = 'used';
        liveCard.usedInfo = {
          studentName: regState.studentName,
          clsKey: regState.clsKey || clsKeyOfName(regState.clsName),
          clsName: regState.clsName,
          teacherId: finalTeacherId,
          teacherName: chosenTeacher,
          dimFullText,
          itemName: finalItem,
          registrarName,
          registrarRole: registrarRoleCn,
          registrantRole: ROLE,
          registrantAccount: getAccountId(),
          cycleCount: curCycle,
          comment: '',
          revoked: false,
          usedAt: timeText
        };

        const rec = {
          id: 'cev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
          sourceType: '点评卡手机充值',
          evalSource: '点评卡手机充值',
          evalMethod: 'CARD_SCAN',
          cardNo: liveCard.cardNo,
          relatedCardNo: liveCard.cardNo,
          cardName: liveCard.cardName || '德育点评卡',
          cardType: cardTypeNorm,
          cardCycle: curCycle,
          schoolId: schoolIdCanon,
          school: listSchool,
          schoolName: listSchool,
          studentId: regState.studentId || `${regState.clsKey}:${regState.studentName}`,
          studentName: regState.studentName,
          studentGirl: !!regState.studentGirl,
          clsKey: regState.clsKey || clsKeyOfName(regState.clsName),
          clsName: regState.clsName,
          teacherId: finalTeacherId,
          teacherName: chosenTeacher,
          registrarName: registrarName,
          registrarRole: registrarRoleCn,
          registrantName: registrarName,
          registrantRole: ROLE,
          dimKey: liveCard.dimKey,
          dimName: d1,
          secondDimName: d2,
          dimFullText,
          itemName: finalItem,
          score: faceScore,
          ledgerScore: faceScore,
          comment: '',
          teacherComment: '',
          imgs: [],
          archivedCycle: false,
          date: DEMO_DATE,
          timeText,
          fullTime,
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
          teacherName: chosenTeacher,
          rec
        });

        /* 写入本校操作日志与运营后台操作日志（严格对齐 OL-01 / OL-02 文案模板） */
        const detailText = ROLE === 'teacher'
          ? `教师扫码为在读学生「${rec.studentName}」（${rec.clsName}）充值登记「${rec.cardName}」（${cardTypeNorm}，第${curCycle}轮），指标维度：${d1}/${d2}，点评项：${finalItem}，奖励分值：+${faceScore}，点评老师：${chosenTeacher}，老师评语：无评语`
          : `家长扫码为在读子女「${rec.studentName}」（${rec.clsName}）充值登记「${rec.cardName}」（${cardTypeNorm}，第${curCycle}轮），指标维度：${d1}/${d2}，点评项：${finalItem}，奖励分值：+${faceScore}，点评老师：${chosenTeacher}`;

        appendCrossEndOperationLog({
          schoolId: schoolIdCanon,
          schoolName: listSchool,
          actorName: registrarName,
          endName: ROLE === 'teacher' ? '教师端' : '家长端',
          type: '点评卡手机充值',
          legacyType: '德育点评卡',
          target: `点评卡：${liveCard.cardNo}`,
          bizNo: liveCard.cardNo,
          detail: detailText
        });
      });

      if (succeeded.length) {
        saveCards(cards);
        saveCardEvals(evals);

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
            '点评卡手机充值',
            `${regState.studentName}（${regState.clsName}）成功 ${succeeded.length} 张 / 失败 ${failed.length} 张`
          );
        } catch {}
      }

      regState.submitResult = {
        studentName: regState.studentName,
        clsName: regState.clsName,
        succeeded,
        failed
      };
      regState.cardList = [];
      regState.dirty = false;
      renderCardReg();

      if (succeeded.length && !failed.length) {
        showToast(`登记成功（共 ${succeeded.length} 张）`);
      } else if (succeeded.length && failed.length) {
        showToast(firstToastOverride || `部分成功：成功 ${succeeded.length} 张，失败 ${failed.length} 张`);
      } else {
        showToast(firstToastOverride || (failed[0] && failed[0].reason) || '本次未登记成功，请查看原因');
      }
    } finally {
      regState.submitting = false;
    }
  }

  /* ---------- 教师端：评价记录归属「点评老师(发卡老师)」、编辑评语(200字)与删除点评权限闭环 ---------- */
  const mountedTeacherIds = new Set();

  function syncCommentDomOnCard(cardEl, commentText) {
    if (!cardEl) return;
    const infoBox = cardEl.querySelector('.row')?.nextElementSibling;
    if (!infoBox) return;
    const clean = String(commentText || '').trim();
    let noteEl = infoBox.querySelector('.ev-note');
    if (clean) {
      if (!noteEl) {
        infoBox.insertAdjacentHTML('beforeend', '<div class="kv ev-note"><span class="k">老师评语</span><span class="v"></span></div>');
        noteEl = infoBox.querySelector('.ev-note');
      }
      if (noteEl) noteEl.querySelector('.v').textContent = clean;
    } else if (noteEl) {
      noteEl.remove();
    }
  }

  function mountRecordInTeacher(rec) {
    if (ROLE !== 'teacher' || !rec) return;
    if ((rec.school || DEFAULT_SCHOOL) !== (regState.activeTeacherSchool || DEFAULT_SCHOOL)) return;
    const listEl = document.getElementById('ev-list');
    if (!listEl) return;

    const existing = listEl.querySelector(`.ev-rec[data-card-ev-id="${CSS.escape(rec.id)}"]`);
    if (rec.revoked) {
      if (existing) existing.remove();
      mountedTeacherIds.delete(rec.id);
      return;
    }
    if (existing) {
      syncCommentDomOnCard(existing, rec.comment);
      existing.dataset.archived = rec.archivedCycle ? '1' : '';
      return;
    }
    if (mountedTeacherIds.has(rec.id)) return;
    mountedTeacherIds.add(rec.id);

    const girl = typeof window.tevGirl === 'function' ? window.tevGirl(rec.studentName) : !!rec.studentGirl;
    const dimLabel = rec.dimFullText || rec.dimName;
    const itemDisplay = rec.itemName || '--';
    const tchDisplay = rec.teacherName || getCurrentLoginTeacherName();
    const commentTxt = String(rec.comment || '').trim();

    const d = document.createElement('div');
    d.className = 'card ev-rec';
    d.style.padding = '13px 14px';
    d.dataset.cardEvId = rec.id;
    d.dataset.cardno = rec.cardNo;
    d.dataset.archived = rec.archivedCycle ? '1' : '';
    d.dataset.n = `${rec.studentName} ${tchDisplay} ${itemDisplay} ${rec.cardNo}`;
    d.dataset.t = 'praise';
    d.dataset.dim = rec.dimKey;
    d.dataset.cls = rec.clsKey;
    d.dataset.tch = tchDisplay; /* 严格归属点评老师（发卡老师） */
    d.dataset.obj = 'stu';
    d.dataset.d = rec.date || DEMO_DATE;
    d.setAttribute('onclick', 'tevDetail(this)');
    d.innerHTML = `<div class="row">`
      + `<div class="avatar${girl ? ' girl' : ''}" onclick="event.stopPropagation();tevAvatarGo(this)">${esc(rec.studentName.slice(-1))}</div>`
      + `<div style="flex:1;min-width:0"><div style="font-size:14.5px;font-weight:700">${esc(rec.studentName)}</div><div class="muted">${esc(rec.clsName)}</div></div>`
      + `<span class="chip teal plain">表扬</span>`
      + `<b style="font-size:15px;color:var(--navy)">+${esc(rec.score)} <span style="color:#FFC53D">★</span></b>`
      + `</div>`
      + `<div style="background:#F7F9FB;border-radius:10px;padding:8px 12px;margin-top:10px">`
      + `<div class="kv"><span class="k">点评维度</span><span class="v">${esc(dimLabel)}</span></div>`
      + `<div class="kv"><span class="k">点评项目</span><span class="v">${esc(itemDisplay)}</span></div>`
      + `<div class="kv"><span class="k">点评老师</span><span class="v">${esc(tchDisplay)}</span></div>`
      + (commentTxt ? `<div class="kv ev-note"><span class="k">老师评语</span><span class="v">${esc(commentTxt)}</span></div>` : '')
      + `</div>`
      + `<div class="muted" style="margin-top:8px">${esc(rec.timeText)}</div>`;

    listEl.prepend(d);

    try {
      if (typeof epStus === 'function') {
        const es = epStus(rec.clsKey).find(x => x[0] === rec.studentName);
        if (es) es[2] += 1;
      }
      if (typeof rkCountStu === 'function') rkCountStu(rec.clsKey, rec.studentName, true, rec.score, 1);
      if (typeof epRender === 'function') epRender();
      if (typeof rkRender === 'function') rkRender();
      if (typeof applyTevFilter === 'function') applyTevFilter();
      if (typeof evMoreSync === 'function') evMoreSync();
    } catch {}
  }

  /* 判定当前教师是否拥有某条评价记录的操作权限（① 点评老师/发卡老师本人；② 后台职务开启「编辑/删除班级点评」且学生属本人任教班级或班主任班级） */
  function checkTeacherEvalRecordPerm(cardEl, act) {
    if (!cardEl) return false;
    const meName = getCurrentLoginTeacherName();
    const evId = cardEl.dataset ? cardEl.dataset.cardEvId : '';
    const rec = evId ? loadCardEvals().find(x => x.id === evId) : null;
    const recordTeacher = (rec && rec.teacherName) || (cardEl.dataset && cardEl.dataset.tch) || '';
    const clsKey = (rec && rec.clsKey) || (cardEl.dataset && cardEl.dataset.cls) || '';
    const clsName = (rec && rec.clsName) || (typeof schoolClsName === 'function' ? schoolClsName(clsKey) : '');

    /* ① 该记录的「点评老师（即发卡老师）」本人 */
    if (recordTeacher && recordTeacher === meName) return true;

    /* ② 后台职务开启「编辑/删除班级点评」权限，且受评学生属于本人任教班级或班主任班级 */
    const inMyClasses = isMyTeachingOrHomeroomClass(clsKey, clsName);
    if (!inMyClasses) return false;

    if (regState.simDutyClassManagePerm) return true;
    try {
      if (typeof evPerm !== 'undefined') {
        if (act === 'edit' && (evPerm === 'edit' || evPerm === 'both')) return true;
        if (act === 'del' && evPerm === 'both') return true;
      }
      if (typeof DS !== 'undefined' && DS && typeof mePermOn === 'function') {
        if (mePermOn(act === 'edit' ? 'eva.edit' : 'eva.del', clsName)) return true;
      }
    } catch {}
    return false;
  }

  function isRecordArchivedCycle(cardEl, rec) {
    if (regState.simArchivedCycle) return true;
    if (rec && rec.archivedCycle) return true;
    if (cardEl && cardEl.dataset && cardEl.dataset.archived === '1') return true;
    return false;
  }

  /* 教师端弹出点评卡记录「编辑评语」半屏层（最多 200 字，实时同步三端 + 操作日志） */
  window.openCardEvalCommentSheet = function (recId) {
    const targetCard = typeof tedCard !== 'undefined' && tedCard ? tedCard : document.querySelector(`#ev-list .ev-rec[data-card-ev-id="${CSS.escape(recId || '')}"]`);
    const id = recId || (targetCard && targetCard.dataset && targetCard.dataset.cardEvId) || '';
    const rec = id ? loadCardEvals().find(x => x.id === id) : null;
    if (!rec || rec.revoked) {
      closeHalfSheet();
      if (targetCard) targetCard.remove();
      showToast('该点评已撤销');
      return;
    }
    if (isRecordArchivedCycle(targetCard, rec)) {
      closeHalfSheet();
      showToast('已归档周期的评价记录不支持操作');
      return;
    }
    if (!checkTeacherEvalRecordPerm(targetCard, 'edit')) {
      closeHalfSheet();
      showToast('无权操作非本人及非管辖班级的点评记录');
      return;
    }

    regState.editingCommentEvalId = rec.id;
    const curTxt = String(rec.comment || '');
    const phrases = [
      '表现积极主动，给同学们树立了良好的榜样！',
      '热心助人、文明守礼，值得肯定与表扬，继续保持！',
      '认真自律，学习与日常习惯进步明显！'
    ];

    openHalfSheet(`
      <div id="cr-comment-sheet">
        <h3>编辑评语</h3>
        <div style="background:#F6F8FC;border-radius:10px;padding:9px 12px;margin:4px 0 10px;font-size:12px;color:var(--ink-2);line-height:1.55">
          <div><b style="color:var(--ink)">${esc(rec.studentName)}</b>（${esc(rec.clsName)}） · <b style="color:#0E8F76">+${esc(rec.score)} ★</b></div>
          <div>${esc(rec.dimFullText || rec.dimName)} · ${esc(rec.itemName || '--')} · 点评老师：${esc(rec.teacherName)}</div>
          <div style="color:var(--ink-3);font-variant-numeric:tabular-nums">关联卡号：${esc(rec.cardNo)}</div>
        </div>
        <div style="border:1px solid #DCE3EE;border-radius:12px;padding:10px 12px;background:#fff">
          <textarea id="cr-edit-comment-txt" maxlength="200" rows="4" placeholder="请输入老师评语（最多 200 字，可留空）"
            style="width:100%;border:none;outline:none;resize:none;font-size:13.5px;line-height:1.65;color:var(--ink);background:transparent"
            oninput="document.getElementById('cr-edit-comment-cnt').textContent=this.value.length">${esc(curTxt)}</textarea>
          <div style="text-align:right;font-size:12px;color:var(--ink-3);margin-top:4px"><b id="cr-edit-comment-cnt" style="color:var(--teal)">${curTxt.length}</b>/200</div>
        </div>
        <div class="cr-phrase-chips">
          ${phrases.map(p => `<button type="button" class="cr-phrase-chip" onclick="cardEvalFillPhrase('${esc(p)}')">+ ${esc(p.slice(0, 12))}…</button>`).join('')}
        </div>
        <button type="button" class="btn pri blk" id="cr-save-comment-btn" onclick="saveCardEvalComment('${esc(rec.id)}')">保存修改</button>
        <button type="button" class="btn ghost blk" style="margin-top:9px" onclick="closeSheet()">取消</button>
      </div>
    `);
  };

  window.cardEvalFillPhrase = function (phrase) {
    const ta = document.getElementById('cr-edit-comment-txt');
    if (!ta) return;
    const next = (ta.value ? ta.value + ' ' + phrase : phrase).slice(0, 200);
    ta.value = next;
    const cnt = document.getElementById('cr-edit-comment-cnt');
    if (cnt) cnt.textContent = String(next.length);
  };

  window.saveCardEvalComment = function (recId) {
    const id = recId || regState.editingCommentEvalId;
    const evals = loadCardEvals();
    const rec = evals.find(x => x.id === id);
    const domCard = document.querySelector(`#ev-list .ev-rec[data-card-ev-id="${CSS.escape(id || '')}"]`);

    if (regState.simEditPermRevoked || regState.simDeletePermRevoked) {
      regState.simEditPermRevoked = false;
      regState.simDutyClassManagePerm = false;
      const btn = document.getElementById('cr-save-comment-btn');
      if (btn) { btn.disabled = true; btn.classList.add('cr-entry-disabled'); }
      try { window.evMoreSync?.(); } catch {}
      showToast('权限已变更，请重新查看');
      return;
    }
    if (!rec || rec.revoked) {
      closeHalfSheet();
      if (domCard) domCard.remove();
      try { window.applyTevFilter?.(); if (typeof curScreen !== 'undefined' && curScreen === 'sc-stuev') window.sevRender?.(); } catch {}
      showToast('该点评已撤销');
      return;
    }
    if (isRecordArchivedCycle(domCard, rec)) {
      showToast('已归档周期的评价记录不支持操作');
      return;
    }
    if (domCard && !checkTeacherEvalRecordPerm(domCard, 'edit')) {
      closeHalfSheet();
      showToast('无权操作非本人及非管辖班级的点评记录');
      return;
    }

    const ta = document.getElementById('cr-edit-comment-txt');
    const rawVal = ta ? ta.value.trim() : '';
    if (rawVal.length > 200) {
      showToast('评语内容最多 200 字');
      return;
    }

    const oldComment = String(rec.comment || '').trim();
    rec.comment = rawVal;
    rec.teacherComment = rawVal;
    rec.updatedAt = Date.now();
    saveCardEvals(evals);

    const cards = loadCards();
    const liveCard = cards.find(c => c.cardNo === rec.cardNo);
    if (liveCard && liveCard.usedInfo && (liveCard.cycleCount || 1) === (rec.cardCycle || 1)) {
      liveCard.usedInfo.comment = rawVal;
      saveCards(cards);
    }

    if (domCard) {
      syncCommentDomOnCard(domCard, rawVal);
    }
    try {
      if (typeof curScreen !== 'undefined' && curScreen === 'sc-stuev' && typeof window.sevRender === 'function') {
        window.sevRender();
      }
      if (typeof curScreen !== 'undefined' && curScreen === 'sc-tevdt' && domCard && typeof window.tevDetail === 'function') {
        window.tevDetail(domCard);
      }
    } catch {}

    const imgCnt = Array.isArray(rec.imgs) ? rec.imgs.length : 0;
    const actorName = getCurrentLoginTeacherName();
    appendCrossEndOperationLog({
      schoolId: rec.schoolId || resolveCanonicalSchoolId(rec.school || DEFAULT_SCHOOL),
      schoolName: rec.school || DEFAULT_SCHOOL,
      actorName: actorName,
      endName: '教师端',
      type: '编辑点评图文',
      legacyType: '评价记录',
      target: `评价记录：${rec.studentName}（卡号 ${rec.cardNo}）`,
      bizNo: rec.cardNo,
      beforeVal: oldComment || '无评语',
      afterVal: rawVal || '无评语',
      detail: `补充/编辑学生「${rec.studentName}」点评卡评价（卡号 ${rec.cardNo}）变更对比：老师评语由「${oldComment || '无评语'}」修改为「${rawVal || '无评语'}」，点评图片由 ${imgCnt} 张修改为 ${imgCnt} 张`
    });

    try {
      window.MiniappStateHub?.log(
        '素质评价',
        '编辑点评卡评语',
        `${rec.studentName}（卡号 ${rec.cardNo}）评语：「${oldComment || '无评语'}」→「${rawVal || '无评语'}」`
      );
    } catch {}

    closeHalfSheet();
    showToast('评语已保存并同步家长端与学校后台');
  };

  /* 教师端软撤回（删除）某条点评卡记录的核心原子函数（实体卡保持已使用状态不变） */
  function softRevokeCardEvaluation(targetId, revokedByName) {
    const evals = loadCardEvals();
    const rec = evals.find(x => x.id === targetId);
    if (!rec) return { ok: false, reason: 'not-found' };
    if (rec.revoked) return { ok: false, reason: 'already-revoked', rec };

    const actorClean = String(revokedByName || getCurrentLoginTeacherName()).replace(/老师$/, '');
    rec.revoked = true;
    rec.revokedBy = actorClean + '老师';
    rec.revokedAt = nextEvalTimeText();
    saveCardEvals(evals);

    /* 同步标记同轮次实体卡 usedInfo.revoked = true（绝不改变 card.status 已使用状态，也绝不影响已重置的新轮次卡片与新学生！） */
    const cards = loadCards();
    const card = cards.find(c => c.cardNo === rec.cardNo);
    if (card && card.usedInfo && (card.cycleCount || 1) === (rec.cardCycle || 1)) {
      card.usedInfo.revoked = true;
      saveCards(cards);
    }
    mountedTeacherIds.delete(targetId);

    appendCrossEndOperationLog({
      schoolId: rec.schoolId || resolveCanonicalSchoolId(rec.school || DEFAULT_SCHOOL),
      schoolName: rec.school || DEFAULT_SCHOOL,
      actorName: actorClean,
      endName: '教师端',
      type: '撤销点评卡评价',
      legacyType: '评价记录',
      target: `评价记录：${rec.studentName}（卡号 ${rec.cardNo}）`,
      bizNo: rec.cardNo,
      detail: `教师撤销学生「${rec.studentName}」（${rec.clsName}）点评卡评价记录（卡号 ${rec.cardNo}，第${rec.cardCycle || 1}轮），扣回积分：-${rec.score}，对应使用记录更新为「点评已撤销」`
    });

    try {
      window.MiniappStateHub?.log(
        '素质评价',
        '删除点评卡点评',
        `撤回 ${rec.studentName} 的卡号 ${rec.cardNo}（第${rec.cardCycle || 1}轮）-${rec.score}★，实体卡保持「已使用」不变`
      );
    } catch {}

    return { ok: true, rec, card };
  }

  function hookTeacherEvalActions() {
    if (ROLE !== 'teacher') return;

    /* 1. 升级 evCan：支持 ①发卡老师(点评老师)本人；②开启职务「编辑/删除班级点评」时覆盖本人任教班级与班主任班级（c31/c32/c33）；归档周期保留⋯入口以点击提示锁定 */
    if (typeof window.evCan === 'function' && !window.evCan.__cardHooked) {
      window.evCan = function (card, act) {
        if (!card) return false;
        const evId = card.dataset ? card.dataset.cardEvId : '';
        const rec = evId ? loadCardEvals().find(x => x.id === evId) : null;
        if (isRecordArchivedCycle(card, rec)) {
          /* 已归档周期记录保留点击入口，点击时精准提示「已归档周期的评价记录不支持操作」 */
          return checkTeacherEvalRecordPerm(card, act);
        }
        return checkTeacherEvalRecordPerm(card, act);
      };
      window.evCan.__cardHooked = true;
    }

    /* 2. 拦截右上角 ⋯ 操作菜单 tevMoreSheet：归档周期拦截 / 无权限拦截 / 点评卡记录拉起 200 字评语编辑半屏与删除确认 */
    if (typeof window.tevMoreSheet === 'function' && !window.tevMoreSheet.__cardHooked) {
      const origMoreSheet = window.tevMoreSheet;
      window.tevMoreSheet = function (btn) {
        const rawCard = btn && btn.closest ? btn.closest('.ev-rec') : null;
        const cardEl = (rawCard && rawCard.dataset && rawCard.dataset.si !== undefined && typeof sevMap !== 'undefined')
          ? sevMap[+rawCard.dataset.si]
          : rawCard;
        if (!cardEl) return origMoreSheet.apply(this, arguments);

        const evId = cardEl.dataset ? cardEl.dataset.cardEvId : '';
        const rec = evId ? loadCardEvals().find(x => x.id === evId) : null;

        if (isRecordArchivedCycle(cardEl, rec)) {
          showToast('已归档周期的评价记录不支持操作');
          return;
        }
        const canEdit = checkTeacherEvalRecordPerm(cardEl, 'edit');
        const canDel = checkTeacherEvalRecordPerm(cardEl, 'del');
        if (!canEdit && !canDel) {
          showToast('无权操作非本人及非管辖班级的点评记录');
          return;
        }

        if (evId) {
          try { tedCard = cardEl; tedFrom = typeof curScreen !== 'undefined' ? curScreen : 'sc-eval'; } catch {}
          openHalfSheet(
            '<div class="as-sheet">'
            + (canEdit ? `<button onclick="openCardEvalCommentSheet('${esc(evId)}')">编辑评语</button>` : '')
            + (canDel ? '<button style="color:var(--cinnabar)" onclick="tevDelConfirm()">删除点评</button>' : '')
            + '<button class="cancel" onclick="closeSheet()">取消</button></div>'
          );
          return;
        }
        return origMoreSheet.apply(this, arguments);
      };
      window.tevMoreSheet.__cardHooked = true;
    }

    /* 3. 兼容 #sc-tevedit 页面（若从详情或其他入口打开编辑页，限制点评卡评语 200 字并同步写回共享存储） */
    if (typeof window.tedOpen === 'function' && !window.tedOpen.__cardHooked) {
      const origTedOpen = window.tedOpen;
      window.tedOpen = function () {
        const cardEl = typeof tedCard !== 'undefined' ? tedCard : null;
        const evId = cardEl && cardEl.dataset ? cardEl.dataset.cardEvId : '';
        if (evId) {
          window.openCardEvalCommentSheet(evId);
          return;
        }
        const ta = document.getElementById('ted-txt');
        if (ta) ta.setAttribute('maxlength', '500');
        return origTedOpen.apply(this, arguments);
      };
      window.tedOpen.__cardHooked = true;
    }

    /* 4. 拦截删除确认弹窗 tevDelConfirm */
    if (typeof window.tevDelConfirm === 'function' && !window.tevDelConfirm.__cardHooked) {
      const origConfirm = window.tevDelConfirm;
      window.tevDelConfirm = function () {
        const cardEl = typeof tedCard !== 'undefined' ? tedCard : null;
        const evId = cardEl && cardEl.dataset ? cardEl.dataset.cardEvId : '';
        const rec = evId ? loadCardEvals().find(x => x.id === evId) : null;
        if (isRecordArchivedCycle(cardEl, rec)) {
          closeHalfSheet();
          showToast('已归档周期的评价记录不支持操作');
          return;
        }
        if (cardEl && !checkTeacherEvalRecordPerm(cardEl, 'del')) {
          closeHalfSheet();
          showToast('无权操作非本人及非管辖班级的点评记录');
          return;
        }
        if (evId) {
          if (!rec || rec.revoked) {
            closeHalfSheet();
            if (cardEl) cardEl.remove();
            showToast('该点评已撤销');
            return;
          }
          openHalfSheet(
            '<h3>删除点评</h3>'
            + '<div style="font-size:13px;color:var(--ink-2);line-height:1.8;margin:6px 0 16px">删除后该条点评从两端列表移除，对应星星与统计同步扣回，且不可恢复；家长侧已推送的消息会保留并标为「该点评已被老师撤回」。</div>'
            + '<button class="btn red blk" id="cr-del-confirm-btn" onclick="tevDelDo()">删除点评</button>'
            + '<button class="btn ghost blk" style="margin-top:9px" onclick="closeSheet()">取消</button>'
          );
          return;
        }
        return origConfirm.apply(this, arguments);
      };
      window.tevDelConfirm.__cardHooked = true;
    }

    /* 5. 拦截删除确认执行 tevDelDo & tedRemoveCard */
    if (typeof window.tevDelDo === 'function' && !window.tevDelDo.__cardHooked) {
      const origTevDelDo = window.tevDelDo;
      window.tevDelDo = function () {
        const cardEl = typeof tedCard !== 'undefined' ? tedCard : null;
        const targetId = (cardEl && cardEl.dataset) ? cardEl.dataset.cardEvId : '';
        const rec = targetId ? loadCardEvals().find(x => x.id === targetId) : null;

        if (regState.simDeletePermRevoked) {
          regState.simDeletePermRevoked = false;
          regState.simDutyClassManagePerm = false;
          const okBtn = document.getElementById('cr-del-confirm-btn') || document.querySelector('#sheet .btn.red');
          if (okBtn) { okBtn.disabled = true; okBtn.style.opacity = '0.45'; okBtn.style.pointerEvents = 'none'; }
          try { window.evMoreSync?.(); } catch {}
          showToast('权限已变更，请重新查看');
          return;
        }
        if (isRecordArchivedCycle(cardEl, rec)) {
          showToast('已归档周期的评价记录不支持操作');
          return;
        }
        if (cardEl && !checkTeacherEvalRecordPerm(cardEl, 'del')) {
          closeHalfSheet();
          showToast('无权操作非本人及非管辖班级的点评记录');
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

    if (typeof window.tedRemoveCard === 'function' && !window.tedRemoveCard.__cardHooked) {
      const origRemove = window.tedRemoveCard;
      window.tedRemoveCard = function () {
        const cardEl = typeof tedCard !== 'undefined' ? tedCard : null;
        const targetId = (cardEl && cardEl.dataset) ? cardEl.dataset.cardEvId : '';
        const rec = targetId ? loadCardEvals().find(x => x.id === targetId) : null;

        if (isRecordArchivedCycle(cardEl, rec)) {
          showToast('已归档周期的评价记录不支持操作');
          return;
        }
        if (!targetId) {
          return origRemove.apply(this, arguments);
        }
        if (!rec || rec.revoked) {
          if (cardEl) cardEl.remove();
          try { tedCard = null; window.applyTevFilter?.(); if (typeof curScreen !== 'undefined' && curScreen === 'sc-stuev') window.sevRender?.(); } catch {}
          showToast('该点评已撤销');
          return;
        }

        softRevokeCardEvaluation(targetId, getCurrentLoginTeacherName());
        return origRemove.apply(this, arguments);
      };
      window.tedRemoveCard.__cardHooked = true;
    }
  }

  function syncAllTeacherEvalsFromStorage() {
    if (ROLE !== 'teacher') return;
    const all = loadCardEvals();
    /* 更新已有卡片的评语或移除在别处被撤销的卡片 */
    document.querySelectorAll('#ev-list .ev-rec[data-card-ev-id]').forEach(el => {
      const eid = el.dataset.cardEvId;
      const hit = all.find(x => x.id === eid);
      if (!hit || hit.revoked) {
        el.remove();
        mountedTeacherIds.delete(eid);
      } else {
        syncCommentDomOnCard(el, hit.comment);
        el.dataset.archived = hit.archivedCycle ? '1' : '';
      }
    });
    all.slice().reverse().forEach(r => {
      if (!r.revoked) mountRecordInTeacher(r);
    });
    try {
      window.evMoreSync?.();
      window.applyTevFilter?.();
      if (typeof curScreen !== 'undefined' && curScreen === 'sc-stuev') window.sevRender?.();
    } catch {}
  }

  /* ---------- 家长端：挂载只读点评记录、老师编辑评语实时回显、软撤回消息保留与解绑拦截 ---------- */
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
    activeParentDetailEvalId = '';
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

  /* 打开家长端某条点评卡消息（严格按 ①先验当前绑定关系 → ②再验是否已被老师撤回 → ③有效只读详情） */
  window.openParentCardEvalMsg = function (recId) {
    const origin = (typeof curScreen !== 'undefined' && curScreen) ? curScreen : 'sc-msgs';
    if (typeof window.markRead === 'function') window.markRead('cardev-' + recId);
    const rec = loadCardEvals().find(r => r.id === recId);
    if (!rec) {
      showParentEvalNoPermScreen(origin);
      return;
    }
    if (!isKidCurrentlyBound(rec.studentName)) {
      showParentEvalNoPermScreen(origin);
      return;
    }
    activeParentDetailEvalId = rec.id;
    if (rec.revoked) {
      restoreParentEvalDetailDom(origin);
      fillParentEvalDetailHeader(rec.studentName, rec.clsName);
      if (typeof window.evRevoked === 'function') {
        window.evRevoked(rec.timeText, rec.revokedBy || ((rec.teacherName || '王瑶') + '老师'), rec.studentName);
      }
      return;
    }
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

    const itemTxt = rec.itemName || '--';
    const summaryText = rec.revoked
      ? '该点评已被老师撤回'
      : `${rec.dimFullText || rec.dimName} · 表扬 · ${itemTxt} +${rec.score}★ · ${rec.teacherName}${rec.comment ? ' · ' + rec.comment : ''}`;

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
    if (syncMsg) upsertParentEvalMessage(rec);

    const existingEl = document.getElementById('ev-rec-' + rec.id);
    if (rec.revoked) {
      if (existingEl) existingEl.remove();
      mountedParentIds.delete(rec.id);
      /* 若家长正打开该条详情，实时更新为「该点评已被老师撤回」 */
      if (typeof curScreen !== 'undefined' && curScreen === 'sc-evaldt' && activeParentDetailEvalId === rec.id && isKidCurrentlyBound(rec.studentName)) {
        restoreParentEvalDetailDom(evalDetailReturnScreen);
        fillParentEvalDetailHeader(rec.studentName, rec.clsName);
        if (typeof window.evRevoked === 'function') {
          window.evRevoked(rec.timeText, rec.revokedBy || ((rec.teacherName || '王瑶') + '老师'), rec.studentName);
        }
      }
      return;
    }

    if (existingEl) {
      /* 实时回显教师端最新补充/修改的老师评语 */
      syncCommentDomOnCard(existingEl, rec.comment);
      if (typeof curScreen !== 'undefined' && curScreen === 'sc-evaldt' && activeParentDetailEvalId === rec.id && typeof window.evDetail === 'function') {
        window.evDetail(existingEl);
      }
      return;
    }

    if (typeof kidInfo !== 'undefined' && !kidInfo[rec.studentName]) return;
    const listEl = document.getElementById('ev-list');
    if (!listEl) return;
    mountedParentIds.add(rec.id);

    const kInfo = (typeof kidInfo !== 'undefined' && kidInfo[rec.studentName]) || ['乐', rec.clsName, 0, 'assets/avatar-boy.png'];
    const dimLabel = rec.dimFullText || rec.dimName;
    const itemDisplay = rec.itemName || '--';
    const tchDisplay = rec.teacherName || '王瑶';
    const commentTxt = String(rec.comment || '').trim();

    const d = document.createElement('div');
    d.className = 'card ev-rec';
    d.id = 'ev-rec-' + rec.id;
    d.style.padding = '13px 14px';
    d.dataset.cardEvId = rec.id;
    d.dataset.cardno = rec.cardNo;
    d.dataset.stu = rec.studentName;
    d.dataset.clsName = rec.clsName;
    d.dataset.n = `${tchDisplay} ${itemDisplay} ${rec.cardNo} ${commentTxt}`;
    d.dataset.t = 'praise';
    d.dataset.dim = rec.dimKey;
    d.dataset.d = rec.date || DEMO_DATE;
    d.setAttribute('onclick', 'evDetail(this)');
    d.innerHTML = `<div class="row">`
      + `<div style="width:40px;height:40px;border-radius:50%;background:url(${esc(kInfo[3])}) center/cover no-repeat #EAF3FF;color:transparent;display:flex;align-items:center;justify-content:center;font-weight:700;flex-shrink:0">${esc(kInfo[0])}</div>`
      + `<div style="flex:1;min-width:0"><div style="font-size:14.5px;font-weight:700">${esc(rec.studentName)}</div><div class="muted">${esc(rec.clsName)}</div></div>`
      + `<span class="chip teal plain">表扬</span>`
      + `<b style="font-size:15px;color:var(--navy)">+${esc(rec.score)} <span style="color:#FFC53D">★</span></b>`
      + `</div>`
      + `<div style="background:#F7F9FB;border-radius:10px;padding:8px 12px;margin-top:10px">`
      + `<div class="kv"><span class="k">点评维度</span><span class="v">${esc(dimLabel)}</span></div>`
      + `<div class="kv"><span class="k">点评项目</span><span class="v">${esc(itemDisplay)}</span></div>`
      + `<div class="kv"><span class="k">点评老师</span><span class="v">${esc(tchDisplay)}</span></div>`
      + (commentTxt ? `<div class="kv ev-note"><span class="k">老师评语</span><span class="v">${esc(commentTxt)}</span></div>` : '')
      + `</div>`
      + `<div class="muted" style="margin-top:8px">${esc(rec.timeText)}</div>`;

    listEl.prepend(d);
  }

  function syncAllParentEvalsFromStorage() {
    if (ROLE !== 'parent') return;
    const all = loadCardEvals();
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

  /* 个人评价报告联动：将未撤回的点评卡记录（含点评项为 -- 的记录）纳入该学生的个人评价报告 */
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
          const label = (!r.itemName || r.itemName === '--') ? `${r.secondDimName || r.dimName}（--）` : r.itemName;
          return {
            d: `${r.date || DEMO_DATE} ${hm}`,
            k: dimToRepKey[r.dimKey] || 'de',
            t: `${label}（点评卡）`,
            s: Number(r.score) || 5
          };
        });
      if (ROLE === 'parent' && stu !== '林晓乐') {
        return extra;
      }
      return extra.concat(baseRows);
    };
    window.repRows.__cardHooked = true;
  }

  function hookParentEval() {
    if (ROLE !== 'parent') return;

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
            if (hit) {
              syncCommentDomOnCard(r, hit.comment);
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
        activeParentDetailEvalId = evId || '';
        if (evId) {
          const rec = loadCardEvals().find(x => x.id === evId);
          if (rec && rec.revoked) {
            restoreParentEvalDetailDom(origin);
            fillParentEvalDetailHeader(rec.studentName, rec.clsName);
            window.evRevoked(rec.timeText, rec.revokedBy || ((rec.teacherName || '王瑶') + '老师'), rec.studentName);
            return;
          }
          if (rec) syncCommentDomOnCard(card, rec.comment);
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
    const homeScanBtn = document.getElementById('home-scan');
    if (homeScanBtn && !homeScanBtn.__cardCamHooked) {
      homeScanBtn.addEventListener('click', ev => {
        if (regState.cameraAuth === 'denied') {
          ev.stopPropagation();
          ev.preventDefault();
          ensureCameraAuthorized('sc-home', () => {
            cardScanMode = false;
            window.go('sc-scan');
          });
        }
      }, true);
      homeScanBtn.__cardCamHooked = true;
    }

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

    const cam = document.querySelector('#sc-scan .scan-cam');
    if (cam && !cam.__cardScanHooked) {
      cam.addEventListener('click', ev => {
        if (ev.target.closest('.scan-back')) {
          if (ROLE === 'teacher' && resetScanMode) {
            ev.stopPropagation();
            ev.preventDefault();
            resetScanMode = false;
            syncScanDemoByMode('home');
            window.go('sc-cardreset');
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
        if (ROLE === 'teacher' && resetScanMode) {
          ev.stopPropagation();
          ev.preventDefault();
          const nextRst = firstResettableCard();
          window.scanMoralCardForReset(nextRst ? nextRst.cardNo : 'DP02612059398130964', {
            from: 'sc-cardreset'
          });
          return;
        }
        if (cardScanMode) {
          ev.stopPropagation();
          ev.preventDefault();
          const nextCard = firstUnusedCard(cardScanAppend ? regState.listSchool : undefined);
          window.scanMoralCard(nextCard ? nextCard.cardNo : 'DP02612108606753068', {
            from: cardScanReturn || 'sc-eval',
            append: cardScanAppend,
            framework: true
          });
        }
      }, true);
      cam.__cardScanHooked = true;
    }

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

    const origGo = window.go;
    if (typeof origGo === 'function' && !origGo.__cardLoginHooked) {
      window.go = function (screen, ...rest) {
        /* 任何旧路径尝试跳 sc-cardrecycle 一律平滑重定向至 sc-eval */
        if (screen === 'sc-cardrecycle') {
          screen = 'sc-eval';
        }
        const prevScreen = typeof curScreen !== 'undefined' ? curScreen : '';

        if (screen === 'sc-login' && !regState.pendingColdStart) {
          clearUncommittedDraft(true);
        }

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
          const r = origGo.apply(this, [screen, ...rest]);
          syncAllTeacherEvalsFromStorage();
          return r;
        }

        if (screen === 'sc-msgs' && ROLE === 'parent') {
          const r = origGo.apply(this, [screen, ...rest]);
          syncAllParentEvalsFromStorage();
          return r;
        }

        if (screen === 'sc-scan') {
          syncScanDemoByMode((ROLE === 'teacher' && resetScanMode) ? 'cardreset' : (cardScanMode ? 'cardreg' : 'home'));
        }

        if (screen === 'sc-cardreg') {
          renderCardReg();
        }

        if (screen === 'sc-cardreset') {
          if (ROLE !== 'teacher') {
            return origGo.apply(this, ['sc-eval', ...rest]);
          }
          renderCardReset();
        }
        return origGo.apply(this, [screen, ...rest]);
      };
      window.go.__cardLoginHooked = true;
    }

    /* 跨标签页实时同步评语修改、软撤回、卡片重置与绑定状态 */
    window.addEventListener('storage', e => {
      if (!e || !e.key || [EVALS_KEY, CARDS_KEY, CARDS_KEY_COMPAT, RESETS_KEY, RESET_SYNC_KEY, UNBOUND_KIDS_KEY].includes(e.key)) {
        if (ROLE === 'parent') {
          syncAllParentEvalsFromStorage();
        } else {
          syncAllTeacherEvalsFromStorage();
        }
        if (typeof curScreen !== 'undefined' && curScreen === 'sc-cardreg') renderCardReg();
        if (ROLE === 'teacher' && typeof curScreen !== 'undefined' && curScreen === 'sc-cardreset') renderCardReset();
      }
    });
  }

  /* ========================================================================
     教师端独有：「点评卡重置」（sc-cardreset / cardreset.html，家长端绝对不暴露）
     ======================================================================== */
  function firstResettableCard() {
    if (ROLE !== 'teacher') return null;
    const curSch = regState.activeTeacherSchool || DEFAULT_SCHOOL;
    const queued = new Set(resetState.pendingList.map(x => x.cardNo));
    const scoped = getTeacherScopedClasses();
    const list = loadCards();
    const isOk = c => {
      if (!c || (c.school || DEFAULT_SCHOOL) !== curSch || queued.has(c.cardNo)) return false;
      const st = normalizeCardStatus(c.status);
      if (st !== 'used' && st !== 'disabled') return false;
      if ((st === 'used' || c.preDisableStatus === 'used') && c.usedInfo && (c.usedInfo.clsKey || c.usedInfo.clsName)) {
        return scoped.some(sc => sc.k === c.usedInfo.clsKey || sc.full === c.usedInfo.clsName);
      }
      return true;
    };
    return list.find(isOk) || null;
  }

  function checkTeacherCardResetClassScope(card) {
    if (resetState.simResetOutScopeOnSubmit) return false;
    const st = normalizeCardStatus(card && card.status);
    if ((st === 'used' || (st === 'disabled' && card.preDisableStatus === 'used')) && card.usedInfo && (card.usedInfo.clsKey || card.usedInfo.clsName)) {
      const scoped = getTeacherScopedClasses();
      return scoped.some(c => c.k === card.usedInfo.clsKey || c.full === card.usedInfo.clsName);
    }
    return true;
  }

  function verifyResetScannedCard(cardNo, opts) {
    opts = opts || {};
    /* 0. 功能权限核验 */
    if (!hasCardResetFeaturePerm()) {
      return { ok: false, code: 'no-perm', msg: '权限已变更，请重新查看' };
    }
    /* 1. 非点评卡二维码 */
    if (opts.otherQr || cardNo === 'OTHER_QR') {
      return { ok: false, code: 'other-qr', stayInCamera: true, msg: '请扫描点评卡二维码' };
    }
    const card = getCard(cardNo);
    /* 2. 无效卡 / 防伪校验未通过 / 尚未制作完成 */
    if (opts.forged || opts.plainNoOnly || !card || !card.secToken || (opts.secToken && opts.secToken !== card.secToken) || card.status === 'inactive') {
      return { ok: false, code: 'invalid', msg: '该点评卡暂不可用' };
    }
    /* 3. 非本校卡（外校或仅家长身份关联学校） */
    const curTchSchool = regState.activeTeacherSchool || DEFAULT_SCHOOL;
    const cardSchool = card.school || DEFAULT_SCHOOL;
    const isTeacherSchoolValid = (cardSchool === curTchSchool) && (curTchSchool === '市实验一小' || curTchSchool === '红旗小学');
    if (opts.nonSchool || regState.forceNonSchool || !isTeacherSchoolValid) {
      return { ok: false, code: 'non-school', msg: '无权操作本校以外的点评卡' };
    }
    /* 4. 重复扫码已在待重置清单 */
    if (resetState.pendingList.some(x => x.cardNo === card.cardNo)) {
      return { ok: false, code: 'dup', msg: '该点评卡已在待重置清单中' };
    }
    /* 5. 待使用状态卡 */
    const normSt = normalizeCardStatus(card.status);
    if (normSt === 'unused') {
      return { ok: false, code: 'unused', msg: '该点评卡为待使用状态，无需重置' };
    }
    if (normSt !== 'used' && normSt !== 'disabled') {
      return { ok: false, code: 'invalid', msg: '该点评卡暂不可用' };
    }
    /* 6. 已使用卡归属学生所在班级不在当前教师权限班级范围内 */
    if (!checkTeacherCardResetClassScope(card)) {
      return { ok: false, code: 'out-of-class', msg: '无权重置该班级点评卡' };
    }
    return { ok: true, card, status: normSt };
  }

  function getVisibleResetRecords() {
    const curSch = regState.activeTeacherSchool || DEFAULT_SCHOOL;
    const meName = getCurrentLoginTeacherName();
    const scoped = getTeacherScopedClasses();
    return loadCardResets().filter(r => {
      if (!r || (r.school || r.schoolName || DEFAULT_SCHOOL) !== curSch) return false;
      if (r.operatorName === meName) return true;
      if (!r.clsKey && !r.clsName) return true;
      return scoped.some(c => c.k === r.clsKey || c.full === r.clsName);
    });
  }

  function renderCardReset() {
    if (ROLE !== 'teacher') return;
    injectStyles();
    syncFeaturePermButtons();
    const root = document.getElementById('cardreset-root');
    if (!root) return;
    const navTitle = document.getElementById('cardreset-nav-title');
    if (navTitle) navTitle.textContent = '点评卡重置';

    if (!hasCardResetFeaturePerm()) {
      root.innerHTML = renderNoPermLanding();
      return;
    }

    /* 子视图 B：待重置清单（支持单张或多张连续扫码） */
    if (resetState.viewMode === 'pending') {
      let validCnt = 0;
      const pendingHtml = resetState.pendingList.map(entry => {
        const card = getCard(entry.cardNo);
        if (!card) return '';
        const stNorm = normalizeCardStatus(card.status);
        const isEligible = (stNorm === 'used' || stNorm === 'disabled');
        if (isEligible) validCnt++;
        const statusCn = stNorm === 'disabled' ? '已停用' : (stNorm === 'used' ? '已使用' : '待使用');
        const chipCls = stNorm === 'disabled' ? 'red' : (stNorm === 'used' ? 'amber' : 'teal');
        const fullDim = formatFullDimension(card);
        const praiseItem = resolveCardPraiseItem(card);
        const faceScore = normalizeFaceScore(card.score, 5);

        return `
          <div class="card cr-item-card${isEligible ? '' : ' has-err'}" data-reset-cardno="${esc(card.cardNo)}">
            <div class="cr-item-hd">
              <div class="cr-item-nm"><span>${esc(card.cardName || '德育点评卡')}</span></div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
                <span class="chip ${chipCls} plain">${esc(statusCn)}</span>
                <b style="color:#F79A2E;font-size:14.5px">+${esc(faceScore)} <span style="color:#FFC53D">★</span></b>
              </div>
            </div>
            <div style="padding-top:2px">
              <div class="cr-item-kv" style="align-items:center">
                <span class="k">点评卡号</span>
                <span class="v" style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                  <span style="font-variant-numeric:tabular-nums">${esc(card.cardNo)}</span>
                  <button type="button" class="cr-item-rm" onclick="cardResetRemoveItem('${esc(card.cardNo)}')">移除</button>
                </span>
              </div>
              <div class="cr-item-kv"><span class="k">当前状态</span><span class="v">${esc(statusCn)}</span></div>
              <div class="cr-item-kv"><span class="k">指标维度</span><span class="v">${esc(fullDim)}</span></div>
              <div class="cr-item-kv"><span class="k">点评项目</span><span class="v">${esc(praiseItem)}</span></div>
            </div>
          </div>`;
      }).join('');

      const canConfirm = validCnt > 0 && hasCardResetFeaturePerm() && !resetState.submitting;
      root.innerHTML = `
        <div class="cr-scroll">
          <div class="cr-sec-bar">
            <span>待重置清单（共 ${resetState.pendingList.length} 张）</span>
            <button type="button" class="cr-add-btn" onclick="cardResetStartScan(true)">+ 继续扫码</button>
          </div>
          ${resetState.pendingList.length ? pendingHtml : `
            <div class="card cr-item-card" style="padding:28px 16px;text-align:center">
              <div style="font-size:14px;font-weight:600;color:var(--ink)">待重置清单为空</div>
              <div style="font-size:12.5px;color:var(--ink-3);margin-top:5px;line-height:1.5">请扫描本校「已使用」或「已停用」状态的点评卡</div>
              <div style="display:flex;gap:10px;justify-content:center;margin-top:14px">
                <button type="button" class="btn ghost" style="padding:8px 18px;border-radius:20px;font-size:13px" onclick="cardResetBackToList()">返回记录列表</button>
                <button type="button" class="btn pri" style="padding:8px 20px;border-radius:20px;font-size:13px" onclick="cardResetStartScan(true)">继续扫码</button>
              </div>
            </div>
          `}
        </div>
        <div class="cr-foot">
          <div class="cr-foot-meta">
            <span>待重置 <b style="color:var(--navy)">${validCnt}</b> 张</span>
            <span class="muted">重置后恢复为「待使用」</span>
          </div>
          <button type="button" class="btn pri cr-foot-btn${canConfirm ? '' : ' cr-entry-disabled'}" onclick="cardResetConfirmSubmit()">确认重置</button>
        </div>
      `;
      return;
    }

    /* 子视图 A（默认进入）：重置记录列表（倒序） + 贴底全宽固定栏按钮「卡片重置」 */
    const records = getVisibleResetRecords();
    const listHtml = records.length
      ? records.map(r => {
          const preSt = r.beforeStatusName === '已停用' || r.beforeStatus === 'DISABLED' ? '已停用' : '已使用';
          const chipCls = preSt === '已停用' ? 'red' : 'amber';
          const scoreVal = normalizeFaceScore(r.score, 5);
          return `
            <div class="card cr-item-card" data-reset-rec-id="${esc(r.id)}">
              <div class="cr-item-hd">
                <div class="cr-item-nm"><span>${esc(r.cardName || r.cardTemplateName || '德育点评卡')}</span></div>
                <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
                  <span class="chip ${chipCls} plain">${esc(preSt)}</span>
                  <b style="color:#F79A2E;font-size:14.5px">+${esc(scoreVal)} <span style="color:#FFC53D">★</span></b>
                </div>
              </div>
              <div style="padding-top:2px">
                <div class="cr-item-kv"><span class="k">点评卡号</span><span class="v" style="font-variant-numeric:tabular-nums">${esc(r.cardNo)}</span></div>
                <div class="cr-item-kv"><span class="k">指标维度</span><span class="v">${esc(r.dimFullText || '--')}</span></div>
                <div class="cr-item-kv"><span class="k">点评项目</span><span class="v">${esc(r.itemName || '--')}</span></div>
                <div class="cr-item-kv"><span class="k">重置前状态</span><span class="v">${esc(preSt)}</span></div>
                <div class="cr-item-kv"><span class="k">重置人</span><span class="v">${esc(r.operatorName || '--')}</span></div>
                <div class="cr-item-kv"><span class="k">重置时间</span><span class="v" style="font-variant-numeric:tabular-nums">${esc(r.resetTime || '--')}</span></div>
              </div>
            </div>`;
        }).join('')
      : `
        <div class="card cr-item-card" style="padding:36px 16px;text-align:center">
          <div class="cr-empty-ic" style="width:48px;height:48px;border-radius:14px;margin-bottom:10px">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
          </div>
          <div style="font-size:14px;font-weight:600;color:var(--ink)">暂无重置记录</div>
          <div style="font-size:12.5px;color:var(--ink-3);margin-top:4px;line-height:1.5">点击下方「卡片重置」扫码重置本校已使用或已停用的点评卡</div>
        </div>`;

    root.innerHTML = `
      <div class="cr-scroll">
        <div class="cr-sec-bar">
          <span>重置记录（共 ${records.length} 条）</span>
        </div>
        ${listHtml}
      </div>
      <div class="cr-foot">
        <button type="button" class="btn pri cr-foot-btn" onclick="cardResetStartScan(false)">卡片重置</button>
      </div>
    `;
  }

  if (ROLE === 'teacher') {
    window.openCardReset = function (fromScreen) {
      if (!hasCardResetFeaturePerm()) {
        showToast('权限已变更，请重新查看');
        return;
      }
      resetState.from = (fromScreen && fromScreen !== 'sc-cardreset' && fromScreen !== 'sc-scan') ? fromScreen : 'sc-eval';
      resetState.pendingList = [];
      resetState.viewMode = 'records';
      renderCardReset();
      window.go('sc-cardreset');
    };

    window.cardResetBackToList = function () {
      resetState.pendingList = [];
      resetState.viewMode = 'records';
      renderCardReset();
    };

    window.cardResetBack = function () {
      if (resetState.viewMode === 'pending') {
        if (resetState.pendingList.length > 0) {
          confirmDialog('离开确认', '确认返回重置记录列表吗？未确认重置的卡片将不会保留。', () => {
            resetState.pendingList = [];
            resetState.viewMode = 'records';
            renderCardReset();
          }, '确认');
          return;
        }
        resetState.viewMode = 'records';
        renderCardReset();
        return;
      }
      resetState.pendingList = [];
      resetState.viewMode = 'records';
      window.go(resetState.from || 'sc-eval');
    };

    window.cardResetStartScan = function (isAppend) {
      if (!hasCardResetFeaturePerm()) {
        renderCardReset();
        showToast('权限已变更，请重新查看');
        return;
      }
      if (!isAppend) {
        resetState.pendingList = [];
      }
      ensureCameraAuthorized('sc-cardreset', () => {
        cardScanMode = false;
        cardScanAppend = false;
        resetScanMode = true;
        syncScanDemoByMode('cardreset');
        window.go('sc-scan');
      });
    };

    window.scanMoralCardForReset = function (cardNo, opts) {
      opts = opts || {};
      const v = verifyResetScannedCard(cardNo, opts);

      if (v.stayInCamera) {
        if (typeof curScreen === 'undefined' || curScreen !== 'sc-scan') {
          cardScanMode = false;
          resetScanMode = true;
          syncScanDemoByMode('cardreset');
          window.go('sc-scan');
        }
        showToast(v.msg);
        return;
      }

      resetScanMode = false;

      if (!v.ok) {
        if (v.code === 'no-perm') {
          syncFeaturePermButtons();
        }
        renderCardReset();
        window.go('sc-cardreset');
        showToast(v.msg);
        return;
      }

      resetState.viewMode = 'pending';
      resetState.pendingList.push({
        cardNo: v.card.cardNo,
        scannedStatus: v.status,
        scannedCycle: v.card.cycleCount || 1
      });
      renderCardReset();
      window.go('sc-cardreset');
      showToast('已加入待重置清单');
    };

    window.cardResetRemoveItem = function (cardNo) {
      resetState.pendingList = resetState.pendingList.filter(x => x.cardNo !== cardNo);
      if (!resetState.pendingList.length) {
        resetState.viewMode = 'records';
      }
      renderCardReset();
    };

    window.cardResetConfirmSubmit = function () {
      if (resetState.submitting) return;
      if (!hasCardResetFeaturePerm()) {
        syncFeaturePermButtons();
        renderCardReset();
        showToast('权限已变更，请重新查看');
        return;
      }
      if (!resetState.pendingList.length) {
        showToast('请先扫码添加待重置的点评卡');
        return;
      }
      const cnt = resetState.pendingList.length;
      confirmDialog(
        '确认重置',
        `确认重置这 ${cnt} 张点评卡吗？重置后卡片将恢复为「待使用」，可再次登记积分。`,
        () => executeCardResetSubmit(),
        '确认'
      );
    };

    function executeCardResetSubmit() {
      if (resetState.submitting) return;

      /* 提交瞬间双重校验 1：重置功能权限 */
      if (resetState.simResetRevokePermOnSubmit || !hasCardResetFeaturePerm()) {
        resetState.simResetRevokePermOnSubmit = false;
        resetState.simNoResetPerm = true;
        syncFeaturePermButtons();
        renderCardReset();
        showToast('权限已变更，请重新查看');
        return;
      }

      const cards = loadCards();
      const curSchool = regState.activeTeacherSchool || DEFAULT_SCHOOL;
      const isTeacherSchoolValid = (curSchool === '市实验一小' || curSchool === '红旗小学') && !regState.forceNonSchool;

      /* 提交瞬间双重校验 2：逐卡复核归属学校、当前状态与权限班级 */
      for (let i = 0; i < resetState.pendingList.length; i++) {
        const entry = resetState.pendingList[i];
        const liveCard = cards.find(c => c.cardNo === entry.cardNo);
        if (!liveCard || !liveCard.secToken || liveCard.status === 'inactive') {
          showToast('该点评卡暂不可用');
          return;
        }
        if (!isTeacherSchoolValid || (liveCard.school || DEFAULT_SCHOOL) !== curSchool) {
          showToast('无权操作本校以外的点评卡');
          return;
        }
        const normSt = normalizeCardStatus(liveCard.status);
        if (normSt === 'unused') {
          renderCardReset();
          showToast('该点评卡为待使用状态，无需重置');
          return;
        }
        if (normSt !== 'used' && normSt !== 'disabled') {
          showToast('该点评卡暂不可用');
          return;
        }
        if (!checkTeacherCardResetClassScope(liveCard)) {
          resetState.simResetOutScopeOnSubmit = false;
          showToast('无权重置该班级点评卡');
          return;
        }
      }

      resetState.submitting = true;
      try {
        const resetTimeNow = nowFullStr();
        const actorName = getCurrentLoginTeacherName();
        const schoolIdCanon = resolveCanonicalSchoolId(curSchool);
        const existingResets = loadCardResets();
        const existingSyncBatches = readJson(RESET_SYNC_KEY, []);
        const resetBatchNo = 'RS' + resetTimeNow.slice(0, 10).replace(/-/g, '') + String((Array.isArray(existingSyncBatches) ? existingSyncBatches.length : 0) + existingResets.length + 1).padStart(8, '0');

        const newResetRecords = [];
        const syncBatchItems = [];

        resetState.pendingList.forEach((entry, idx) => {
          const liveCard = cards.find(c => c.cardNo === entry.cardNo);
          if (!liveCard) return;
          const normBefore = normalizeCardStatus(liveCard.status);
          const beforeCode = normBefore === 'disabled' ? 'DISABLED' : 'USED';
          const beforeName = normBefore === 'disabled' ? '已停用' : '已使用';
          const prevCycle = Number(liveCard.cycleCount) || 1;
          const nextCycle = prevCycle + 1;
          const prevClsKey = (liveCard.usedInfo && liveCard.usedInfo.clsKey) || '';
          const prevClsName = (liveCard.usedInfo && liveCard.usedInfo.clsName) || '';
          const { d1, d2 } = getDimensionPair(liveCard);
          const dimFullText = `${d1}-${d2}`;
          const itemName = resolveCardPraiseItem(liveCard);
          const faceScore = normalizeFaceScore(liveCard.score, 5);
          const cardTypeNorm = normalizeCardType(liveCard.cardType, liveCard.cardNo);

          /* 实卡恢复为待使用：轮次 +1，清空 usedInfo 与停用原因，原卡号/名称/维度/点评项目/面值完全不变 */
          liveCard.status = 'unused';
          liveCard.cycleCount = nextCycle;
          liveCard.secToken = `SEC-V1-C${nextCycle}-${liveCard.cardNo.slice(-6)}`;
          delete liveCard.usedInfo;
          delete liveCard.disableReason;
          delete liveCard.preDisableStatus;

          const recObj = {
            id: 'rst-' + Date.now().toString(36) + '-' + idx + '-' + Math.random().toString(36).slice(2, 5),
            resetBatchNo,
            cardNo: liveCard.cardNo,
            cardName: liveCard.cardName || '德育点评卡',
            cardTemplateName: liveCard.cardName || '德育点评卡',
            cardType: cardTypeNorm,
            schoolId: schoolIdCanon,
            school: curSchool,
            schoolName: curSchool,
            dimKey: liveCard.dimKey,
            dimName: d1,
            secondDimName: d2,
            dimFullText,
            itemName,
            score: faceScore,
            beforeStatus: beforeCode,
            beforeStatusName: beforeName,
            afterStatus: 'UNUSED',
            afterStatusName: '待使用',
            prevCycleNo: prevCycle,
            nextCycleNo: nextCycle,
            operatorName: actorName,
            operatorRole: '教师',
            sourceEnd: '教师端',
            clsKey: prevClsKey,
            clsName: prevClsName,
            resetTime: resetTimeNow,
            createdAt: Date.now() + idx
          };
          newResetRecords.push(recObj);

          syncBatchItems.push({
            cardNo: liveCard.cardNo,
            cardTemplateName: liveCard.cardName || '德育点评卡',
            cardMedium: cardTypeNorm === 'RFID点评卡' ? 'RFID_QR' : 'QR',
            cardMediumName: cardTypeNorm,
            dimensionText: dimFullText,
            itemName,
            scoreValue: faceScore,
            beforeStatus: beforeCode,
            beforeStatusName: beforeName,
            afterStatus: 'UNUSED',
            afterStatusName: '待使用',
            prevCycleNo: prevCycle,
            nextCycleNo: nextCycle,
            operatorName: actorName,
            resetTime: resetTimeNow
          });
        });

        saveCards(cards);
        saveCardResets(newResetRecords.concat(existingResets));

        const syncList = Array.isArray(existingSyncBatches) ? existingSyncBatches : [];
        syncList.unshift({
          id: 'RSTB-MP-' + Date.now(),
          resetBatchNo,
          schoolId: schoolIdCanon,
          schoolName: curSchool,
          resetTime: resetTimeNow,
          operatorName: actorName,
          sourceEnd: '教师端',
          resetCount: syncBatchItems.length,
          items: syncBatchItems
        });
        writeJson(RESET_SYNC_KEY, syncList.slice(0, 200));

        const targetLabel = syncBatchItems.length === 1
          ? `点评卡：${syncBatchItems[0].cardNo}`
          : `${syncBatchItems.slice(0, 3).map(x => x.cardNo).join('、')}${syncBatchItems.length > 3 ? ` 等${syncBatchItems.length}张` : ''}`;

        appendCrossEndOperationLog({
          schoolId: schoolIdCanon,
          schoolName: curSchool,
          actorName,
          endName: '教师端',
          type: '重置点评卡',
          legacyType: '德育点评卡',
          target: targetLabel,
          bizNo: resetBatchNo,
          detail: `教师端扫码重置 ${syncBatchItems.length} 张点评卡（批次号：${resetBatchNo}；状态恢复为待使用；卡片轮次 +1；原卡号与面值不变）：` +
            syncBatchItems.slice(0, 5).map(it => `${it.cardNo}（${it.beforeStatusName}→待使用，第${it.prevCycleNo}轮→第${it.nextCycleNo}轮）`).join('、')
        });

        try {
          window.MiniappStateHub?.log(
            '素质评价',
            '点评卡重置',
            `批次 ${resetBatchNo}：重置 ${syncBatchItems.length} 张点评卡恢复为待使用`
          );
        } catch {}

        resetState.pendingList = [];
        resetState.viewMode = 'records';
        renderCardReset();
        showToast(`重置成功（共 ${syncBatchItems.length} 张）`);
      } finally {
        resetState.submitting = false;
      }
    }

    /* ---------- 点评卡重置 · 演示说明一键场景函数 ---------- */
    window.demoResetScanSingle = function (mode) {
      resetState.simNoResetPerm = false;
      resetState.simResetRevokePermOnSubmit = false;
      resetState.simResetOutScopeOnSubmit = false;
      regState.forceNonSchool = false;
      syncFeaturePermButtons();
      const cards = loadCards();
      let targetNo = 'DP02612059398130964';
      if (mode === 'used') {
        targetNo = 'DP02612059398130964';
        const hit = cards.find(c => c.cardNo === targetNo);
        if (hit) {
          hit.status = 'used';
          hit.usedInfo = {
            studentName: '林晓乐',
            clsKey: 'c32',
            clsName: '3年级-2班',
            teacherName: '王瑶',
            dimFullText: '智育-课堂学习与作业表现',
            itemName: '朗读流利',
            registrantRole: 'teacher',
            cycleCount: hit.cycleCount || 1,
            revoked: false,
            usedAt: '今天 11:15'
          };
          saveCards(cards);
        }
      } else if (mode === 'disabled') {
        targetNo = 'DP02612058504471487';
        const hit = cards.find(c => c.cardNo === targetNo);
        if (hit) {
          hit.status = 'disabled';
          hit.preDisableStatus = 'unused';
          hit.disableReason = '学校后台停用冻结';
          saveCards(cards);
        }
      }
      resetState.pendingList = resetState.pendingList.filter(x => x.cardNo !== targetNo);
      if (typeof closeDemo === 'function') closeDemo();
      window.scanMoralCardForReset(targetNo, { from: 'sc-cardreset' });
    };

    window.demoResetScanBatch = function () {
      resetState.simNoResetPerm = false;
      resetState.simResetRevokePermOnSubmit = false;
      resetState.simResetOutScopeOnSubmit = false;
      regState.forceNonSchool = false;
      syncFeaturePermButtons();
      const cards = loadCards();
      const u1 = cards.find(c => c.cardNo === 'DP02612059398130964');
      if (u1) {
        u1.status = 'used';
        u1.usedInfo = { studentName: '林晓乐', clsKey: 'c32', clsName: '3年级-2班', teacherName: '王瑶', dimFullText: '智育-课堂学习与作业表现', itemName: '朗读流利', cycleCount: u1.cycleCount || 1, usedAt: '今天 11:15' };
      }
      const u2 = cards.find(c => c.cardNo === 'DP12612052285875647');
      if (u2) {
        u2.status = 'used';
        u2.usedInfo = { studentName: '王梓豪', clsKey: 'c32', clsName: '3年级-2班', teacherName: '冯磊', dimFullText: '德育-日常品行与诚实守信', itemName: '拾金不昧', cycleCount: u2.cycleCount || 1, usedAt: '今天 14:20' };
      }
      const d1 = cards.find(c => c.cardNo === 'DP02612058504471487');
      if (d1) {
        d1.status = 'disabled';
        d1.preDisableStatus = 'unused';
        d1.disableReason = '学校后台停用冻结';
      }
      saveCards(cards);
      resetState.pendingList = [
        { cardNo: 'DP02612059398130964', scannedStatus: 'used', scannedCycle: (u1 && u1.cycleCount) || 1 },
        { cardNo: 'DP02612058504471487', scannedStatus: 'disabled', scannedCycle: (d1 && d1.cycleCount) || 1 },
        { cardNo: 'DP12612052285875647', scannedStatus: 'used', scannedCycle: (u2 && u2.cycleCount) || 1 }
      ];
      resetState.viewMode = 'pending';
      if (typeof closeDemo === 'function') closeDemo();
      renderCardReset();
      window.go('sc-cardreset');
      showToast('已连扫 3 张卡片（含已使用 + 已停用）加入待重置清单，请点击「确认重置」');
    };

    window.demoResetException = function (kind) {
      if (typeof closeDemo === 'function') closeDemo();
      if (kind === 'unused') {
        resetState.simNoResetPerm = false;
        const cards = loadCards();
        const c = cards.find(x => x.cardNo === 'DP02612108606753068');
        if (c) { c.status = 'unused'; delete c.usedInfo; saveCards(cards); }
        window.scanMoralCardForReset('DP02612108606753068', { from: 'sc-cardreset' });
        return;
      }
      if (kind === 'dup') {
        window.demoResetScanSingle('used');
        window.scanMoralCardForReset('DP02612059398130964', { from: 'sc-cardreset' });
        return;
      }
      if (kind === 'non-school') {
        resetState.simNoResetPerm = false;
        window.scanMoralCardForReset('DP02612104157938230', { from: 'sc-cardreset' });
        return;
      }
      if (kind === 'out-of-class') {
        resetState.simNoResetPerm = false;
        regState.extraScopeGrades = [];
        const cards = loadCards();
        const c = cards.find(x => x.cardNo === 'DP02612058897871853');
        if (c) {
          c.status = 'used';
          c.usedInfo = { studentName: '周子轩', clsKey: 'c51', clsName: '5年级-1班', teacherName: '郑凯', dimFullText: '智育-课外阅读与人文素养', itemName: '阅读打卡满勤', cycleCount: c.cycleCount || 1, usedAt: '今天 10:05' };
          saveCards(cards);
        }
        window.scanMoralCardForReset('DP02612058897871853', { from: 'sc-cardreset' });
        return;
      }
      if (kind === 'invalid') {
        resetState.simNoResetPerm = false;
        window.scanMoralCardForReset('DP12612147948230021', { from: 'sc-cardreset' });
        return;
      }
      if (kind === 'other-qr') {
        resetState.simNoResetPerm = false;
        window.scanMoralCardForReset('OTHER_QR', { otherQr: true, from: 'sc-cardreset' });
        return;
      }
      if (kind === 'perm-revoked-submit') {
        window.demoResetScanSingle('used');
        resetState.simResetRevokePermOnSubmit = true;
        showToast('已挂载「提交前重置权限被收回」：请点击底部「确认重置 → 确认」验证拦截提示「权限已变更，请重新查看」');
        return;
      }
      if (kind === 'no-perm') {
        resetState.simNoResetPerm = true;
        syncFeaturePermButtons();
        if (typeof curScreen !== 'undefined' && curScreen === 'sc-cardreset') {
          renderCardReset();
        } else {
          window.go('sc-eval');
        }
        showToast('权限已变更，请重新查看');
        return;
      }
      if (kind === 'restore') {
        resetState.simNoResetPerm = false;
        resetState.simResetRevokePermOnSubmit = false;
        resetState.simResetOutScopeOnSubmit = false;
        regState.forceNonSchool = false;
        syncFeaturePermButtons();
        renderCardReset();
        showToast('已恢复点评卡重置正常权限');
      }
    };
  }

  /* ========================================================================
     独立「演示说明」面板场景集（严格遵循两步手动提交契约，100% 对齐 v0.5 定稿）
     ======================================================================== */

  window.demoOpenEmptyFramework = function () {
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.forceNonSchool = false;
    clearUncommittedDraft(false);
    regState.from = 'sc-eval';
    regState.listSchool = activeSchoolName() || DEFAULT_SCHOOL;
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    window.go('sc-cardreg');
    showToast('已进入空清单登记框架页（空清单态隐藏右上角添加按钮）');
  };

  /* 演示专用：确保「扫码正常」按钮每次自动复位该演示卡为待使用态，绝不自动提交 */
  window.demoScanFreshCard = function (cardNo, fromScreen) {
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.forceNonSchool = false;
    const cards = loadCards();
    const hit = cards.find(c => c.cardNo === cardNo);
    if (hit) {
      hit.status = 'unused';
      hit.usedInfo = null;
      saveCards(cards);
    }
    if (typeof closeDemo === 'function') closeDemo();
    window.scanMoralCard(cardNo, { from: fromScreen || 'sc-cardreg', framework: true });
  };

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
      showToast('已模拟直达无权登记页：展示「暂无访问权限」');
      return;
    } else {
      regState.simNoRegPerm = false;
      regState.simNoScopedClass = false;
      regState.simNoEnrolledKids = false;
      regState.forceNonSchool = false;
      regState.simRevokePermOnSubmit = false;
      regState.simUnbindBeforeSubmit = false;
      regState.simNonEnrolledOnSubmit = false;
      regState.simClassTransferOnSubmit = false;
      regState.simClassPermRevokedOnSubmit = false;
      regState.simDisableCardBeforeSubmit = false;
      regState.simResetCardBeforeSubmit = false;
      regState.simDeletePermRevoked = false;
      regState.simEditPermRevoked = false;
      regState.simScoreLedgerMismatch = false;
      regState.simArchivedCycle = false;
      regState.resignedTeachers = [];
      regState.nonEnrolledStudents = [];
      regState.metaSim = '';
      resetState.simNoResetPerm = false;
      resetState.simResetRevokePermOnSubmit = false;
      resetState.simResetOutScopeOnSubmit = false;
    }
    syncFeaturePermButtons();
    if (typeof closeDemo === 'function') closeDemo();
    if (!hasCardRegFeaturePerm()) {
      window.go('sc-eval');
      showToast(mode === 'no-class'
        ? '已模拟：无可点评班级，「点评卡登记」入口已置灰'
        : '已模拟：无登记权限，「点评卡登记」入口已置灰');
    } else {
      renderCardReg();
      try { window.evMoreSync?.(); } catch {}
      showToast('已恢复正常状态（仅清除模拟条件，不回滚已落盘记录）');
    }
  };

  window.cardRegSwitchAccountDemo = function () {
    const nextAcc = regState.accountId === DEFAULT_ACCOUNT_ID ? '139****8899' : DEFAULT_ACCOUNT_ID;
    regState.accountId = nextAcc;
    clearUncommittedDraft(true);
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    showToast(`已切换登录账号至 ${nextAcc}：未提交清单与暂存卡已严格隔离清空，请重新扫码`);
  };

  window.cardRegDutyScopeDemo = function (addGrade2) {
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.extraScopeGrades = addGrade2 ? [2] : [];
    syncFeaturePermButtons();
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    showToast(addGrade2
      ? '已模拟兼任多个职务（含2年级组长）：可点评在读学生取并集去重（共 6 个班）'
      : '已恢复默认职务范围（共 3 个班）');
  };

  window.cardRegSameNameStudentsDemo = function () {
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.simSameNameStudents = true;
    if (typeof closeDemo === 'function') closeDemo();
    window.go('sc-cardreg');
    renderCardReg();
    window.cardRegTeacherStuSheet();
    const inp = document.getElementById('cr-sm-search');
    if (inp) inp.value = '张明轩';
    window.cardRegTreeSearch('张明轩');
    showToast('已展示同名在读学生「张明轩」：同时展示姓名与所在班级以清晰区分');
  };

  window.cardRegNoEnrolledKidsDemo = function () {
    regState.simNoEnrolledKids = true;
    if (typeof closeDemo === 'function') closeDemo();
    clearUncommittedDraft(false);
    syncParentLockedKidToRegState();
    window.go('sc-cardreg');
    renderCardReg();
    showToast('已模拟当前登录孩子非在读状态：扫描点评卡将拦截提示「无权登记本校点评卡」');
  };

  /* 预填多卡待提交清单 & 提交期并发冲突预挂载开关（严格两步手动契约：绝不自动调用提交接口！） */
  window.cardRegBatchScenarioDemo = function (scenario) {
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.simNoEnrolledKids = false;
    regState.forceNonSchool = false;
    regState.metaSim = '';
    regState.resignedTeachers = [];
    regState.simRevokePermOnSubmit = false;
    regState.simUnbindBeforeSubmit = false;
    regState.simNonEnrolledOnSubmit = false;
    regState.simClassTransferOnSubmit = false;
    regState.simClassPermRevokedOnSubmit = false;
    regState.simDisableCardBeforeSubmit = false;
    regState.simResetCardBeforeSubmit = false;

    const cards = loadCards();
    ['DP02612108606753068', 'DP02612107000513916', 'DP12612103496944690'].forEach(no => {
      const c = cards.find(x => x.cardNo === no);
      if (c) {
        c.status = 'unused';
        delete c.usedInfo;
      }
    });
    saveCards(cards);

    clearUncommittedDraft(false);
    regState.from = 'sc-eval';
    regState.listSchool = DEFAULT_SCHOOL;
    regState.studentId = 'c32:林晓乐';
    regState.studentName = '林晓乐';
    regState.clsKey = 'c32';
    regState.clsName = '3年级-2班';
    regState.studentGirl = false;

    const defTch = getDefaultIssuerTeacherForRole(DEFAULT_SCHOOL);
    /* 家长端演示未选发卡老师拦截 vs 已选发卡老师并发验证 */
    const parentDefaultTch = (scenario === 'missing-teacher') ? '' : '王瑶';
    const parentDefaultTchId = (scenario === 'missing-teacher') ? '' : 't26';

    regState.cardList = [
      {
        cardNo: 'DP02612108606753068',
        scannedCycle: (getCard('DP02612108606753068')?.cycleCount || 1),
        teacherId: ROLE === 'teacher' ? defTch.teacherId : parentDefaultTchId,
        teacherName: ROLE === 'teacher' ? defTch.teacherName : parentDefaultTch,
        inlineError: '',
        missingTeacher: false
      },
      {
        cardNo: 'DP02612107000513916', /* 未指定点评项（显示 --）的二维码点评卡 */
        scannedCycle: (getCard('DP02612107000513916')?.cycleCount || 1),
        teacherId: 't10',
        teacherName: '冯磊',
        inlineError: '',
        missingTeacher: false
      },
      {
        cardNo: 'DP12612103496944690', /* RFID点评卡（+15★） */
        scannedCycle: (getCard('DP12612103496944690')?.cycleCount || 1),
        teacherId: ROLE === 'teacher' ? defTch.teacherId : (scenario === 'missing-teacher' ? '' : 't6'),
        teacherName: ROLE === 'teacher' ? defTch.teacherName : (scenario === 'missing-teacher' ? '' : '王丽'),
        inlineError: '',
        missingTeacher: false
      }
    ];
    regState.dirty = true;

    let msg = '已预填 3 张待登记清单（二维码点评卡在前、含未指定点评项 -- 卡与 RFID点评卡，请手动点击「提交登记」）';

    if (scenario === 'missing-teacher') {
      regState.cardList[2].teacherName = '';
      regState.cardList[2].teacherId = '';
      msg = '已预填待登记清单（含未选 * 发卡老师卡片）：请点击底部「提交登记」验证 Toast「请选择发卡老师」及定位高亮';
    } else if (scenario === 'teacher-resigned') {
      regState.resignedTeachers = ['冯磊'];
      msg = '已挂载冲突「发卡老师不在职（冯磊）」：请点击「提交登记」验证单卡拦截提示「所选发卡老师状态异常，请重新选择」而其余有效卡正常入账';
    } else if (scenario === 'non-enrolled') {
      regState.simNonEnrolledOnSubmit = true;
      msg = '已挂载冲突「提交时学生变更为非在读」：请点击「提交登记」验证整单阻断提示「仅支持为在读学生登记点评卡」';
    } else if (scenario === 'class-transfer') {
      regState.simClassTransferOnSubmit = true;
      msg = '已挂载冲突「在读学生本校转班」：请点击「提交登记」验证刷新班级并提示「学生信息已变更，请核对」';
    } else if (scenario === 'class-perm-revoked') {
      regState.simClassPermRevokedOnSubmit = true;
      msg = '已挂载冲突「班级权限收回」：请点击「提交登记」验证提示「权限已变更，请重新查看」';
    } else if (scenario === 'submit-perm-revoked') {
      regState.simRevokePermOnSubmit = true;
      msg = '已挂载冲突「提交瞬间登记权限被收回」：请点击「提交登记」验证提示「权限已变更，请重新查看」';
    } else if (scenario === 'partial-conflict') {
      const latest = loadCards();
      const c33 = latest.find(x => x.cardNo === 'DP02612107000513916');
      if (c33) {
        c33.status = 'used';
        c33.usedInfo = {
          studentName: '高子墨',
          clsKey: 'c32',
          clsName: '3年级-2班',
          teacherName: '李航',
          dimFullText: '劳育-校园日常劳动与值日',
          itemName: '--',
          registrantRole: ROLE === 'teacher' ? 'parent' : 'teacher',
          cycleCount: c33.cycleCount || 1,
          revoked: false,
          usedAt: '今天 17:04'
        };
        saveCards(latest);
      }
      msg = '已挂载冲突「其中 1 张卡刚被他人抢先登记」：请点击「提交登记」验证部分成功结果页';
    } else if (scenario === 'disabled-before-submit') {
      regState.simDisableCardBeforeSubmit = true;
      msg = '已挂载冲突「提交前学校后台将首张卡停用」：请点击「提交登记」验证提示「卡号 DP02612108606753068 已被学校停用」';
    } else if (scenario === 'reset-before-submit') {
      regState.simResetCardBeforeSubmit = true;
      msg = '已挂载冲突「提交前卡片被重置开启新轮次」：请点击「提交登记」验证提示「卡片已重置，请重新扫码」';
    }

    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    window.go('sc-cardreg');
    showToast(msg);
  };

  window.cardRegCrossSchoolAppendDemo = function () {
    if (!regState.cardList.length) {
      window.demoScanFreshCard('DP02612108606753068', 'sc-cardreg');
    }
    if (typeof closeDemo === 'function') closeDemo();
    window.scanMoralCard('DP02612103105168224', { from: 'sc-cardreg', append: true, framework: true });
  };

  window.cardRegDupScanDemo = function () {
    if (!regState.cardList.length) {
      window.demoScanFreshCard('DP02612108606753068', 'sc-cardreg');
    }
    const firstNo = regState.cardList[0].cardNo;
    if (typeof closeDemo === 'function') closeDemo();
    window.scanMoralCard(firstNo, { from: 'sc-cardreg', append: true, framework: true });
  };

  window.cardRegMetaSimDemo = function (mode) {
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.simNoEnrolledKids = false;
    regState.forceNonSchool = false;
    if (ROLE === 'parent') {
      saveUnboundKids(loadUnboundKids().filter(n => n !== '林晓乐'));
    }

    const targetSch = regState.listSchool || activeSchoolName() || DEFAULT_SCHOOL;
    if (regState.cardList.length >= 20 || (regState.cardList.length > 0 && regState.listSchool !== targetSch)) {
      regState.cardList = [];
      regState.listSchool = targetSch;
    }

    if (mode === 'content-deleted') {
      regState.metaSim = '';
      const cards = loadCards();
      const c36 = cards.find(c => c.cardNo === 'DP02612108170291255');
      if (c36) {
        c36.status = 'unused';
        c36.school = targetSch;
        c36.schoolId = resolveCanonicalSchoolId(targetSch);
        c36.dimDeleted = true;
        c36.contentDeleted = true;
        c36.secToken = c36.secToken || 'SEC-V1-C1-36A4B2';
        delete c36.usedInfo;
        saveCards(cards);
      }
      regState.cardList = regState.cardList.filter(x => x.cardNo !== 'DP02612108170291255');
      if (typeof closeDemo === 'function') closeDemo();
      window.scanMoralCard('DP02612108170291255', { from: 'sc-cardreg', framework: true });
      return;
    }

    if (mode === 'item-deleted') {
      regState.metaSim = '';
      const cards = loadCards();
      const c37 = cards.find(c => c.cardNo === 'DP02612108124445583');
      if (c37) {
        c37.status = 'unused';
        c37.school = targetSch;
        c37.schoolId = resolveCanonicalSchoolId(targetSch);
        c37.itemDeleted = true;
        c37.dimDeleted = false;
        c37.contentDeleted = false;
        c37.secToken = c37.secToken || 'SEC-V1-C1-37B5C3';
        delete c37.usedInfo;
        saveCards(cards);
      }
      regState.cardList = regState.cardList.filter(x => x.cardNo !== 'DP02612108124445583');
      if (typeof closeDemo === 'function') closeDemo();
      window.scanMoralCard('DP02612108124445583', { from: 'sc-cardreg', framework: true });
      return;
    }

    if (mode === 'renamed') {
      regState.metaSim = 'renamed';
      if (!regState.cardList.length) {
        window.demoScanFreshCard('DP02612108606753068', 'sc-cardreg');
      } else {
        renderCardReg();
      }
      if (typeof closeDemo === 'function') closeDemo();
      showToast('已模拟后台修改指标维度与点评项名称（ID不变）：按最新名称展示并可正常登记');
      return;
    }

    regState.metaSim = '';
    regState.resignedTeachers = [];
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    showToast('已恢复正常配置');
  };

  window.cardRegMax20Demo = function () {
    regState.simNoRegPerm = false;
    regState.simNoScopedClass = false;
    regState.forceNonSchool = false;
    regState.metaSim = '';
    const cards = loadCards();
    const demoNos = [];
    for (let i = 1; i <= 20; i++) {
      const no = 'DP02612100010012900' + String(i).padStart(2, '0');
      demoNos.push(no);
      let c = cards.find(x => x.cardNo === no);
      if (!c) {
        c = {
          cardNo: no,
          cardName: '德育点评卡',
          cardType: '二维码点评卡',
          schoolId: resolveCanonicalSchoolId(DEFAULT_SCHOOL),
          school: DEFAULT_SCHOOL,
          dimKey: 'moral',
          dimName: '德育',
          secondDimName: '文明礼仪与行为习惯',
          fixedItem: '文明礼貌',
          score: 2,
          status: 'unused',
          cycleCount: 1,
          secToken: 'SEC-DEMO20-' + String(i).padStart(2, '0')
        };
        cards.push(c);
      } else {
        c.status = 'unused';
        delete c.usedInfo;
      }
    }
    const card21 = cards.find(x => x.cardNo === 'DP02612108606753068');
    if (card21) {
      card21.status = 'unused';
      delete card21.usedInfo;
    }
    saveCards(cards);

    const defTch = getDefaultIssuerTeacherForRole(DEFAULT_SCHOOL);
    clearUncommittedDraft(false);
    regState.from = 'sc-eval';
    regState.listSchool = DEFAULT_SCHOOL;
    regState.studentId = 'c32:林晓乐';
    regState.studentName = '林晓乐';
    regState.clsKey = 'c32';
    regState.clsName = '3年级-2班';
    regState.studentGirl = false;
    regState.cardList = demoNos.map(no => ({
      cardNo: no,
      scannedCycle: 1,
      teacherId: ROLE === 'teacher' ? defTch.teacherId : 't26',
      teacherName: ROLE === 'teacher' ? defTch.teacherName : '王瑶',
      inlineError: '',
      missingTeacher: false
    }));
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    window.go('sc-cardreg');
    window.scanMoralCard('DP02612108606753068', { from: 'sc-cardreg', append: true, framework: true });
  };

  window.cardRegParentUnbindOnSubmitDemo = function () {
    if (ROLE !== 'parent') return;
    regState.simNoRegPerm = false;
    regState.simNoEnrolledKids = false;
    regState.forceNonSchool = false;
    saveUnboundKids(loadUnboundKids().filter(n => n !== '林晓乐'));
    const cards = loadCards();
    const c = cards.find(x => x.cardNo === 'DP02612108606753068');
    if (c) {
      c.status = 'unused';
      delete c.usedInfo;
      saveCards(cards);
    }
    clearUncommittedDraft(false);
    regState.listSchool = DEFAULT_SCHOOL;
    regState.studentId = 'stu-市实验一小-林晓乐';
    regState.studentName = '林晓乐';
    regState.clsKey = 'c32';
    regState.clsName = '3年级-2班';
    regState.cardList = [{
      cardNo: 'DP02612108606753068',
      scannedCycle: (c && c.cycleCount) || 1,
      teacherId: 't26',
      teacherName: '王瑶',
      inlineError: '',
      missingTeacher: false
    }];
    regState.simUnbindBeforeSubmit = true;
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    window.go('sc-cardreg');
    showToast('已挂载冲突「提交前解绑」：请点击「提交登记」验证绑定关系已失效拦截');
  };

  /* ---------- 03 学生点评明细：权限闭环、归档周期锁与跨端评语同步演示 ---------- */
  window.demoSeedProxyIssuerRecord = function (issuerType) {
    /* issuerType: 'me' (家长/同事扫码但选当前登录老师为发卡老师 -> 本人可编辑评语与删除)
       | 'other' (选其他老师如周文/冯磊为发卡老师 -> 未开职务权限时本人不可操作，点击拦截提示无权操作) */
    const meName = getCurrentLoginTeacherName();
    const chosenIssuer = issuerType === 'me' ? meName : '周文';
    const chosenIssuerId = issuerType === 'me' ? 't26' : 't27';
    const evals = loadCardEvals();
    const rec = {
      id: 'cev-perm-' + Date.now().toString(36),
      sourceType: '点评卡手机充值',
      evalSource: '点评卡手机充值',
      evalMethod: 'CARD_SCAN',
      cardNo: issuerType === 'me' ? 'DP02612108606753068' : 'DP02612107000513916',
      relatedCardNo: issuerType === 'me' ? 'DP02612108606753068' : 'DP02612107000513916',
      cardName: issuerType === 'me' ? '志愿服务表扬卡' : '劳动小能手卡',
      cardType: '二维码点评卡',
      cardCycle: 1,
      schoolId: resolveCanonicalSchoolId(DEFAULT_SCHOOL),
      school: DEFAULT_SCHOOL,
      schoolName: DEFAULT_SCHOOL,
      studentName: '林晓乐',
      studentGirl: false,
      clsKey: 'c32',
      clsName: '3年级-2班',
      teacherId: chosenIssuerId,
      teacherName: chosenIssuer,
      registrarName: '林妈妈',
      registrarRole: '家长',
      registrantName: '林妈妈',
      registrantRole: 'parent',
      dimKey: issuerType === 'me' ? 'moral' : 'labor',
      dimName: issuerType === 'me' ? '德育' : '劳育',
      secondDimName: issuerType === 'me' ? '公民道德与志愿服务实践素养' : '校园日常劳动与值日',
      dimFullText: issuerType === 'me' ? '德育-公民道德与志愿服务实践素养' : '劳育-校园日常劳动与值日',
      itemName: issuerType === 'me' ? '积极参与志愿服务' : '--',
      score: issuerType === 'me' ? 5 : 2,
      ledgerScore: issuerType === 'me' ? 5 : 2,
      comment: '',
      teacherComment: '',
      imgs: [],
      archivedCycle: false,
      date: DEMO_DATE,
      timeText: nextEvalTimeText(),
      fullTime: nowFullStr(),
      revoked: false,
      createdAt: Date.now()
    };
    evals.unshift(rec);
    saveCardEvals(evals);

    if (ROLE === 'teacher') {
      mountRecordInTeacher(rec);
      try { window.evMoreSync?.(); window.applyTevFilter?.(); } catch {}
      if (typeof closeDemo === 'function') closeDemo();
      window.go('sc-eval');
      if (issuerType === 'me') {
        showToast(`已生成家长代扫码但选「${meName}」为发卡老师的记录：记录归属本人，点击右上角「⋯」可编辑评语或删除点评`);
      } else {
        regState.simDutyClassManagePerm = false;
        try { if (typeof evPerm !== 'undefined') evPerm = ''; window.evMoreSync?.(); } catch {}
        showToast('已生成发卡老师为「周文」的记录：当前未开职务班级管理权限，已隐藏「⋯」操作入口');
      }
    }
  };

  window.demoToggleDutyClassEvalPerm = function (enable) {
    regState.simDutyClassManagePerm = !!enable;
    regState.simArchivedCycle = false;
    regState.simDeletePermRevoked = false;
    regState.simEditPermRevoked = false;
    try {
      if (typeof evPerm !== 'undefined') evPerm = enable ? 'both' : '';
      window.evMoreSync?.();
    } catch {}
    if (typeof closeDemo === 'function') closeDemo();
    window.go('sc-eval');
    showToast(enable
      ? '已开启职务「编辑/删除班级点评」权限：本人任教班级与班主任班级（3年级1/2/3班）内的他人点评均可点「⋯」编辑评语或删除'
      : '已关闭职务「编辑/删除班级点评」权限：仅本人作为点评老师（发卡老师）的记录显示「⋯」');
  };

  window.demoTriggerUnauthorizedRecordIntercept = function () {
    regState.simDutyClassManagePerm = false;
    try { if (typeof evPerm !== 'undefined') evPerm = ''; window.evMoreSync?.(); } catch {}
    if (typeof closeDemo === 'function') closeDemo();
    window.go('sc-eval');
    showToast('无权操作非本人及非管辖班级的点评记录');
  };

  window.cardRegArchivedCycleDemo = function (toggleOn) {
    regState.simArchivedCycle = toggleOn !== undefined ? !!toggleOn : !regState.simArchivedCycle;
    regState.simScoreLedgerMismatch = false;
    regState.simDeletePermRevoked = false;
    try { window.evMoreSync?.(); } catch {}
    if (typeof closeDemo === 'function') closeDemo();
    window.go('sc-eval');
    showToast(regState.simArchivedCycle
      ? '已开启「已归档清零周期」锁定：点击任意记录右上角「⋯」将拦截提示「已归档周期的评价记录不支持操作」'
      : '已解除归档周期锁定，恢复当前活跃周期');
  };

  window.cardRegScoreMismatchDemo = function () {
    regState.simScoreLedgerMismatch = true;
    regState.simDeletePermRevoked = false;
    regState.simArchivedCycle = false;
    if (typeof closeDemo === 'function') closeDemo();
    window.go('sc-eval');
    showToast('已挂载「点评与积分记录不一致」：请点击记录「⋯ → 删除点评 → 删除点评」触发拦截');
  };

  window.cardRegDeletePermRevokeDemo = function () {
    regState.simDeletePermRevoked = true;
    regState.simEditPermRevoked = true;
    regState.simScoreLedgerMismatch = false;
    regState.simArchivedCycle = false;
    if (typeof closeDemo === 'function') closeDemo();
    window.go('sc-eval');
    showToast('已挂载「确认瞬间编辑/删除权限被收回」：请在编辑评语保存或删除点评确认时验证按钮置灰与拦截提示');
  };

  window.demoSimulateAlreadyRevokedByOther = function () {
    const evals = loadCardEvals();
    let target = evals.find(r => !r.revoked);
    if (!target) {
      window.demoSeedProxyIssuerRecord('me');
      target = loadCardEvals().find(r => !r.revoked);
    }
    if (target) {
      /* 在后台静默标记已被另一位有权限老师撤销，保留当前 DOM 卡片供教师点击验证防二次扣分 */
      const latest = loadCardEvals();
      const hit = latest.find(x => x.id === target.id);
      if (hit) {
        hit.revoked = true;
        hit.revokedBy = '德育主任';
        hit.revokedAt = nextEvalTimeText();
        saveCardEvals(latest);
      }
    }
    if (typeof closeDemo === 'function') closeDemo();
    window.go('sc-eval');
    showToast('已模拟首条点评卡记录刚被其他授权教师抢先撤销：点击该记录「⋯ → 删除点评」将提示「该点评已撤销」且绝不二次扣分');
  };

  /* 家长端演示：查看老师在教师小程序补充/修改评语后的实时同步回显 */
  window.parentSyncTeacherCommentDemo = function () {
    if (ROLE !== 'parent') return;
    saveUnboundKids(loadUnboundKids().filter(n => n !== '林晓乐'));
    const evals = loadCardEvals();
    let target = evals.find(r => !r.revoked && r.studentName === '林晓乐');
    const newComment = '在校积极参加班级志愿与日常劳动，表现非常出色，特发卡表扬！（王瑶老师补充评语）';
    if (!target) {
      target = {
        id: 'cev-cmt-' + Date.now().toString(36),
        sourceType: '点评卡手机充值',
        evalSource: '点评卡手机充值',
        evalMethod: 'CARD_SCAN',
        cardNo: 'DP02612108606753068',
        relatedCardNo: 'DP02612108606753068',
        cardName: '志愿服务表扬卡',
        cardType: '二维码点评卡',
        cardCycle: 1,
        schoolId: resolveCanonicalSchoolId(DEFAULT_SCHOOL),
        school: DEFAULT_SCHOOL,
        schoolName: DEFAULT_SCHOOL,
        studentName: '林晓乐',
        studentGirl: false,
        clsKey: 'c32',
        clsName: '3年级-2班',
        teacherId: 't26',
        teacherName: '王瑶',
        registrarName: '林妈妈',
        registrarRole: '家长',
        registrantName: '林妈妈',
        registrantRole: 'parent',
        dimKey: 'moral',
        dimName: '德育',
        secondDimName: '公民道德与志愿服务实践素养',
        dimFullText: '德育-公民道德与志愿服务实践素养',
        itemName: '积极参与志愿服务',
        score: 5,
        ledgerScore: 5,
        comment: newComment,
        teacherComment: newComment,
        imgs: [],
        archivedCycle: false,
        date: DEMO_DATE,
        timeText: nextEvalTimeText(),
        fullTime: nowFullStr(),
        revoked: false,
        createdAt: Date.now()
      };
      evals.unshift(target);
    } else {
      target.comment = newComment;
      target.teacherComment = newComment;
    }
    saveCardEvals(evals);
    if (typeof curKid !== 'undefined' && curKid !== '林晓乐' && typeof window.idPick === 'function') {
      window.idPick('林晓乐');
    }
    syncAllParentEvalsFromStorage();
    if (typeof closeDemo === 'function') closeDemo();
    window.go('sc-eval');
    showToast('已同步回显点评老师最新补充的评语（点击首条卡片也可在点评详情查看）');
  };

  window.cardRegRevokeLatestDemo = function () {
    if (ROLE === 'parent') {
      saveUnboundKids(loadUnboundKids().filter(n => n !== '林晓乐'));
    }
    let evals = loadCardEvals();
    let target = evals.find(r => !r.revoked && (ROLE === 'teacher' || r.studentName === '林晓乐'));

    if (!target) {
      const cards = loadCards();
      const c = cards.find(x => x.cardNo === 'DP12612103496944690') || cards[0];
      const timeText = nextEvalTimeText();
      c.status = 'used';
      c.usedInfo = {
        studentName: '林晓乐',
        clsKey: 'c32',
        clsName: '3年级-2班',
        teacherId: 't26',
        teacherName: '王瑶',
        dimFullText: '体育-阳光体育与体能锻炼',
        itemName: '跳绳测试满分',
        registrarName: '王瑶',
        registrarRole: '教师',
        registrantRole: 'teacher',
        cycleCount: c.cycleCount || 1,
        revoked: false,
        usedAt: timeText
      };
      saveCards(cards);
      target = {
        id: 'cev-demo-' + Date.now().toString(36),
        sourceType: '点评卡手机充值',
        evalSource: '点评卡手机充值',
        evalMethod: 'CARD_SCAN',
        cardNo: c.cardNo,
        relatedCardNo: c.cardNo,
        cardName: c.cardName,
        cardType: normalizeCardType(c.cardType, c.cardNo),
        cardCycle: c.cycleCount || 1,
        schoolId: resolveCanonicalSchoolId(DEFAULT_SCHOOL),
        school: DEFAULT_SCHOOL,
        schoolName: DEFAULT_SCHOOL,
        studentName: '林晓乐',
        studentGirl: false,
        clsKey: 'c32',
        clsName: '3年级-2班',
        teacherId: 't26',
        teacherName: '王瑶',
        registrarName: '王瑶',
        registrarRole: '教师',
        registrantName: '王瑶',
        registrantRole: 'teacher',
        dimKey: c.dimKey,
        dimName: c.dimName,
        secondDimName: c.secondDimName,
        dimFullText: '体育-阳光体育与体能锻炼',
        itemName: '跳绳测试满分',
        score: normalizeFaceScore(c.score, 15),
        ledgerScore: normalizeFaceScore(c.score, 15),
        comment: '',
        teacherComment: '',
        imgs: [],
        archivedCycle: false,
        date: DEMO_DATE,
        timeText,
        fullTime: nowFullStr(),
        revoked: false,
        createdAt: Date.now()
      };
      evals.unshift(target);
      saveCardEvals(evals);
      if (ROLE === 'teacher') mountRecordInTeacher(target);
      else mountRecordInParent(target, true);
    }

    if (ROLE === 'teacher') {
      const domCard = document.querySelector(`#ev-list .ev-rec[data-card-ev-id="${CSS.escape(target.id)}"]`);
      if (domCard && typeof window.tedRemoveCard === 'function') {
        try { tedCard = domCard; } catch {}
        window.tedRemoveCard();
      } else {
        softRevokeCardEvaluation(target.id, getCurrentLoginTeacherName());
      }
      if (typeof closeDemo === 'function') closeDemo();
      window.go('sc-eval');
      showToast(`已撤销 ${target.studentName} 的点评（卡号 ${target.cardNo}）：分数已扣回，实体卡保持已使用状态不变`);
    } else {
      softRevokeCardEvaluation(target.id, target.teacherName || '王瑶');
      syncAllParentEvalsFromStorage();
      if (typeof closeDemo === 'function') closeDemo();
      window.go('sc-msgs');
      showToast('老师已撤回点评（保持孩子绑定有效）：消息列表标为「该点评已被老师撤回」，点击可查看撤回结果页');
    }
  };

  /* 实体卡经学校后台重置（cycle+1）并由新学生在新轮次登记得分后，撤销上一轮历史点评 → 绝不影响新轮次学生得分与卡片当前状态 */
  window.cardRegCrossCycleRevokeIsolationDemo = function () {
    const cards = loadCards();
    const evals = loadCardEvals();
    const c = cards.find(x => x.cardNo === 'DP02612102770076399');
    if (!c) return;

    const recCycle1 = {
      id: 'cev-cyc1-' + Date.now().toString(36),
      sourceType: '点评卡手机充值',
      evalSource: '点评卡手机充值',
      evalMethod: 'CARD_SCAN',
      cardNo: c.cardNo,
      relatedCardNo: c.cardNo,
      cardName: c.cardName,
      cardType: '二维码点评卡',
      cardCycle: 1,
      schoolId: resolveCanonicalSchoolId(DEFAULT_SCHOOL),
      school: DEFAULT_SCHOOL,
      schoolName: DEFAULT_SCHOOL,
      studentName: '林晓乐',
      studentGirl: false,
      clsKey: 'c32',
      clsName: '3年级-2班',
      teacherId: 't26',
      teacherName: '王瑶',
      registrarName: '王瑶',
      registrarRole: '教师',
      registrantName: '王瑶',
      registrantRole: 'teacher',
      dimKey: c.dimKey,
      dimName: c.dimName,
      secondDimName: c.secondDimName,
      dimFullText: '智育-课堂学习与作业表现',
      itemName: '作业优秀',
      score: 2,
      ledgerScore: 2,
      comment: '',
      teacherComment: '',
      imgs: [],
      archivedCycle: false,
      date: DEMO_DATE,
      timeText: '今天 16:10',
      fullTime: nowFullStr(),
      revoked: false,
      createdAt: Date.now() - 60000
    };
    const recCycle2 = {
      id: 'cev-cyc2-' + Date.now().toString(36),
      sourceType: '点评卡手机充值',
      evalSource: '点评卡手机充值',
      evalMethod: 'CARD_SCAN',
      cardNo: c.cardNo,
      relatedCardNo: c.cardNo,
      cardName: c.cardName,
      cardType: '二维码点评卡',
      cardCycle: 2,
      schoolId: resolveCanonicalSchoolId(DEFAULT_SCHOOL),
      school: DEFAULT_SCHOOL,
      schoolName: DEFAULT_SCHOOL,
      studentName: '王一彤',
      studentGirl: true,
      clsKey: 'c32',
      clsName: '3年级-2班',
      teacherId: 't26',
      teacherName: '王瑶',
      registrarName: '王瑶',
      registrarRole: '教师',
      registrantName: '王瑶',
      registrantRole: 'teacher',
      dimKey: c.dimKey,
      dimName: c.dimName,
      secondDimName: c.secondDimName,
      dimFullText: '智育-课堂学习与作业表现',
      itemName: '作业优秀',
      score: 2,
      ledgerScore: 2,
      comment: '',
      teacherComment: '',
      imgs: [],
      archivedCycle: false,
      date: DEMO_DATE,
      timeText: '今天 16:50',
      fullTime: nowFullStr(),
      revoked: false,
      createdAt: Date.now()
    };

    c.cycleCount = 2;
    c.status = 'used';
    c.usedInfo = {
      studentName: '王一彤',
      clsKey: 'c32',
      clsName: '3年级-2班',
      teacherId: 't26',
      teacherName: '王瑶',
      dimFullText: '智育-课堂学习与作业表现',
      itemName: '作业优秀',
      registrarName: '王瑶',
      registrarRole: '教师',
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
      const dom1 = document.querySelector(`#ev-list .ev-rec[data-card-ev-id="${CSS.escape(recCycle1.id)}"]`);
      if (dom1 && typeof window.tedRemoveCard === 'function') {
        try { tedCard = dom1; } catch {}
        window.tedRemoveCard();
      } else {
        softRevokeCardEvaluation(recCycle1.id, getCurrentLoginTeacherName());
      }
      if (typeof closeDemo === 'function') closeDemo();
      window.go('sc-eval');
      showToast('已撤回第1轮林晓乐旧点评：仅扣回林晓乐2★，第2轮王一彤的新记录(+2★)与当前卡已使用状态100%不受影响');
    }
  };

  window.parentUnbindKidBeforeMsgDemo = function (restore) {
    if (restore) {
      saveUnboundKids([]);
      regState.simNoEnrolledKids = false;
      syncAllParentEvalsFromStorage();
      if (typeof closeDemo === 'function') closeDemo();
      showToast('已恢复孩子正常绑定状态');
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
    showToast('已模拟「林晓乐」在查看前解除绑定：点击消息或访问详情将最高优先级拦截展示「暂无访问权限」');
  };

  window.cardRegResetCardsDemo = function () {
    const oldEvals = loadCardEvals();
    writeJson(CARDS_KEY, seedCards());
    writeJson(CARDS_KEY_COMPAT, seedCards());
    writeJson(EVALS_KEY, []);
    writeJson(RESETS_KEY, seedCardResets());
    writeJson(RESET_SYNC_KEY, []);
    saveUnboundKids([]);
    document.querySelectorAll('[data-card-ev-id]').forEach(el => el.remove());
    document.querySelectorAll('[id^="msg-cardev-"]').forEach(el => el.remove());
    if (ROLE === 'teacher') {
      oldEvals.forEach(rec => {
        if (rec.revoked) return;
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
    regState.simNoEnrolledKids = false;
    regState.simSameNameStudents = false;
    regState.simRevokePermOnSubmit = false;
    regState.simUnbindBeforeSubmit = false;
    regState.simNonEnrolledOnSubmit = false;
    regState.simClassTransferOnSubmit = false;
    regState.simClassPermRevokedOnSubmit = false;
    regState.simDisableCardBeforeSubmit = false;
    regState.simResetCardBeforeSubmit = false;
    regState.simDutyClassManagePerm = false;
    regState.simDeletePermRevoked = false;
    regState.simEditPermRevoked = false;
    regState.simScoreLedgerMismatch = false;
    regState.simArchivedCycle = false;
    regState.nonEnrolledStudents = [];
    regState.cameraAuth = 'granted';
    regState.cameraRecheckPass = true;
    regState.resignedTeachers = [];
    resetState.simNoResetPerm = false;
    resetState.simResetRevokePermOnSubmit = false;
    resetState.simResetOutScopeOnSubmit = false;
    clearUncommittedDraft(true);
    syncFeaturePermButtons();
    if (typeof closeDemo === 'function') closeDemo();
    renderCardReg();
    if (ROLE === 'teacher') renderCardReset();
    showToast('已重置德育点评卡演示数据与状态');
  };

  /* ---------- 右侧 ⓘ 演示说明面板配置（分场景隔离，100% 对齐 v0.5 定稿） ---------- */
  function getCardRegScanActions() {
    const dualRoleIsoCard = ROLE === 'teacher' ? 'DP02612104157938230' : 'DP02612106004359078';
    const noIdentityLabel = ROLE === 'teacher'
      ? '无本校在职身份（扫仅持家长身份的二小卡 → Toast「无权登记本校点评卡」）'
      : '外校卡拦截（扫非当前孩子所在学校卡 → Toast「无权登记本校以外的点评卡」）';

    return [
      ['空清单框架页（不自动拉起扫码，空清单隐藏右上角添加按钮）', 'demoOpenEmptyFramework()'],
      ['扫码正常 · 二维码点评卡（自动复位待使用 DP02612108606753068 +5★）', "demoScanFreshCard('DP02612108606753068','sc-cardreg')"],
      ['扫码正常 · 未指定点评项卡（显示 -- 正常登记 DP02612107000513916 +2★）', "demoScanFreshCard('DP02612107000513916','sc-cardreg')"],
      ['扫码正常 · RFID点评卡（1～999 面值示例 DP12612103496944690 +15★）', "demoScanFreshCard('DP12612103496944690','sc-cardreg')"],
      ['其他业务码（留在相机页提示「请扫描点评卡二维码」）', "scanMoralCard('OTHER_QR',{otherQr:true,from:'sc-cardreg',framework:true})"],
      ['防伪不通过（Toast「二维码防伪校验未通过」）', "scanMoralCard('DP02612103105168224',{forged:true,from:'sc-cardreg',framework:true})"],
      ['未制作完成（Toast「该点评卡暂不可用」DP12612147948230021）', "scanMoralCard('DP12612147948230021',{from:'sc-cardreg',framework:true})"],
      [noIdentityLabel, `scanMoralCard('${dualRoleIsoCard}',{from:'sc-cardreg',framework:true})`],
      ['外校卡（扫非当前学校卡 → Toast「无权登记本校以外的点评卡」）', 'cardRegCrossSchoolAppendDemo()'],
      ['同卡重复扫码（Toast「该卡已在清单中」）', 'cardRegDupScanDemo()'],
      ['连扫超 20 张上限（Toast「单次最多登记 20 张点评卡，请先提交当前清单」）', 'cardRegMax20Demo()'],
      ['已使用（Toast「该点评卡已登记使用」DP12612052285875647）', "scanMoralCard('DP12612052285875647',{from:'sc-cardreg',framework:true})"],
      ['已停用（留在框架页 Toast「该点评卡已停用」DP12612056589148040）', "scanMoralCard('DP12612056589148040',{from:'sc-cardreg',framework:true})"],
      ['关联点评项已删 → 仍可正常登记（点评项目显示 -- · DP02612108124445583）', "cardRegMetaSimDemo('item-deleted')"],
      ['关联指标维度已删（Toast「关联的指标维度已删除」DP02612108170291255）', "cardRegMetaSimDemo('content-deleted')"]
    ];
  }

  function getCardResetDemoActions() {
    if (ROLE !== 'teacher') return [];
    return [
      ['返回重置记录列表（默认展示本人有权限查看的倒序记录）', 'cardResetBackToList()'],
      ['正常扫码 · 已使用单卡（DP02612059398130964 课堂朗读表扬卡 +3★）', "demoResetScanSingle('used')"],
      ['正常扫码 · 已停用单卡（DP02612058504471487 文明礼仪点评卡 +5★）', "demoResetScanSingle('disabled')"],
      ['正常连扫 · 多卡加入待重置清单（已使用 + 已停用共 3 张）', 'demoResetScanBatch()'],
      ['异常拦截 · 待使用卡（Toast「该点评卡为待使用状态，无需重置」）', "demoResetException('unused')"],
      ['异常拦截 · 重复扫码已在清单（Toast「该点评卡已在待重置清单中」）', "demoResetException('dup')"],
      ['异常拦截 · 非本校卡（Toast「无权操作本校以外的点评卡」）', "demoResetException('non-school')"],
      ['异常拦截 · 非权限班级已使用卡（5年级-1班 → Toast「无权重置该班级点评卡」）', "demoResetException('out-of-class')"],
      ['异常拦截 · 无效卡/未制作完成（Toast「该点评卡暂不可用」）', "demoResetException('invalid')"],
      ['异常拦截 · 非点评卡二维码（Toast「请扫描点评卡二维码」）', "demoResetException('other-qr')"],
      ['异常拦截 · 提交前重置权限被收回（Toast「权限已变更，请重新查看」）', "demoResetException('perm-revoked-submit')"],
      ['异常拦截 · 无重置功能权限（Toast「权限已变更，请重新查看」）', "demoResetException('no-perm')"],
      ['恢复正常权限状态', "demoResetException('restore')"],
      ['重置全部德育点评卡演示数据', 'cardRegResetCardsDemo()']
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
    if (mode === 'cardreset' && ROLE === 'teacher') {
      demoInfo['sc-scan'] = {
        t: '扫一扫（教师端 · 点评卡重置）',
        d: '【扫码重置双重核验规则】\n仅允许扫描当前登录教师所属学校的「已使用」（且归属学生所在班级在教师权限班级范围内）或「已停用」实体点评卡，支持单张或多张连续扫码加入待重置清单；确认重置后卡片恢复为「待使用」（轮次 +1），并实时同步至重置记录、学校端卡片记录/统计及操作日志。',
        a: getCardResetDemoActions()
      };
    } else if (mode === 'cardreg') {
      demoInfo['sc-scan'] = {
        t: '扫一扫（德育点评卡登记 · v0.5）',
        d: '【框架页内扫码核验与 Toast 轻提示】\n二维码点评卡（优先）与 RFID点评卡均扫描卡面防伪二维码。核验顺序：二维码业务类型 → 登录态 → 卡片防伪凭证与实卡存在性 → 发卡学校归属与当前身份在职/在读绑定权限 → 连扫上限（20张） → 卡片当前状态（待使用 / 已使用 / 已停用） → 关联指标维度与具体点评项有效性。遇到异常自动返回登记框架页保留已选在读学生与既有清单，并以 Toast 轻提示具体原因。',
        a: getCardRegScanActions()
      };
    } else {
      const dualCard = ROLE === 'teacher' ? 'DP02612104157938230' : 'DP02612106004359078';
      const homeCardEntry = [
        ['【点评卡 v0.5】扫到本校待使用德育点评卡（DP02612108606753068，进登记框架页）', "demoScanFreshCard('DP02612108606753068','sc-home')"],
        ['【点评卡 v0.5】双身份隔离（扫另一身份校卡 → 提示「无权登记本校点评卡」）', `scanMoralCard('${dualCard}',{from:'sc-home'})`],
        ['【点评卡 v0.5】相机未授权（点「去设置」复查通过自动进扫码）', "cardRegCameraDeniedDemo(true,'sc-home')"],
        ['【点评卡 v0.5】相机未授权（复查未开/点「返回」回首页）', "cardRegCameraDeniedDemo(false,'sc-home')"],
        ['【点评卡 v0.5】未登录扫码 → 登录后返回续接核验（不自动提交）', "scanMoralCard('DP02612108606753068',{unlogged:true,from:'sc-home'})"]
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
          ['预填多卡待提交清单（默认带入当前教师本人，不自动提交）', "cardRegBatchScenarioDemo('load3')"],
          ['切换其他在职发卡老师（弹窗仅显姓名与唯一主职务）', "cardRegTchSheet()"],
          ['同名学生区分（同时展示姓名与所在班级）', 'cardRegSameNameStudentsDemo()'],
          ['兼任多个职务（可点评在读学生取并集去重）', 'cardRegDutyScopeDemo(true)'],
          ['无可点评班级（置灰与空态）', "cardRegTogglePermDemo('no-class')"],
          ['无登记权限（入口置灰 + 直达显示「暂无访问权限」）', "cardRegTogglePermDemo('direct-intercept')"],
          ['挂载冲突 · 提交时学生变更为非在读（拦截「仅支持为在读学生登记点评卡」）', "cardRegBatchScenarioDemo('non-enrolled')"],
          ['挂载冲突 · 发卡老师不在职（拦截「所选发卡老师状态异常，请重新选择」）', "cardRegBatchScenarioDemo('teacher-resigned')"],
          ['挂载冲突 · 学生本校转班（提示「学生信息已变更，请核对」）', "cardRegBatchScenarioDemo('class-transfer')"],
          ['挂载冲突 · 班级权限收回（提示「权限已变更，请重新查看」）', "cardRegBatchScenarioDemo('class-perm-revoked')"],
          ['挂载冲突 · 提交权限收回（提示「权限已变更，请重新查看」）', "cardRegBatchScenarioDemo('submit-perm-revoked')"],
          ['挂载冲突 · 家长/他人先登记其中 1 张（部分成功结果页）', "cardRegBatchScenarioDemo('partial-conflict')"],
          ['挂载冲突 · 提交前已停用（提示「卡号 XXX 已被学校停用」）', "cardRegBatchScenarioDemo('disabled-before-submit')"],
          ['挂载冲突 · 提交前已重置（提示「卡片已重置，请重新扫码」）', "cardRegBatchScenarioDemo('reset-before-submit')"]
        ]
      : [
          ['预填多卡待提交清单（未选 * 发卡老师点击提交拦截「请选择发卡老师」）', "cardRegBatchScenarioDemo('missing-teacher')"],
          ['预填多卡待提交清单（已选发卡老师，不自动提交）', "cardRegBatchScenarioDemo('load3')"],
          ['发卡老师选择与搜索（仅列在职老师姓名与唯一主职务）', "cardRegTchSheet()"],
          ['当前登录孩子非在读（拦截提示「无权登记本校点评卡」）', 'cardRegNoEnrolledKidsDemo()'],
          ['无登记权限（直达显示「暂无访问权限」）', "cardRegTogglePermDemo('direct-intercept')"],
          ['挂载冲突 · 提交前解绑（拦截「您与该学生的绑定关系已失效，无法登记」）', 'cardRegParentUnbindOnSubmitDemo()'],
          ['挂载冲突 · 提交时孩子变更为非在读（拦截「仅支持为在读学生登记点评卡」）', "cardRegBatchScenarioDemo('non-enrolled')"],
          ['挂载冲突 · 发卡老师不在职（拦截「所选发卡老师状态异常，请重新选择」）', "cardRegBatchScenarioDemo('teacher-resigned')"],
          ['挂载冲突 · 在读孩子本校转班（提示「学生信息已变更，请核对」）', "cardRegBatchScenarioDemo('class-transfer')"],
          ['挂载冲突 · 提交权限收回（提示「权限已变更，请重新查看」）', "cardRegBatchScenarioDemo('submit-perm-revoked')"],
          ['挂载冲突 · 教师/他人先登记其中 1 张（部分成功结果页）', "cardRegBatchScenarioDemo('partial-conflict')"],
          ['挂载冲突 · 提交前已停用（提示「卡号 XXX 已被学校停用」）', "cardRegBatchScenarioDemo('disabled-before-submit')"],
          ['挂载冲突 · 提交前已重置（提示「卡片已重置，请重新扫码」）', "cardRegBatchScenarioDemo('reset-before-submit')"]
        ];

    demoInfo['sc-cardreg'] = {
      t: '德育点评卡登记（v0.5 定稿）',
      d: '【三态卡模型、未指定点评项 -- 与面值 1～999】\n实体卡全局仅设「待使用 / 已使用 / 已停用」三态，卡片类型按「二维码点评卡、RFID点评卡」排序，面值支持 1～999 正整数。未指定具体点评项的卡固定展示「--」，只要关联的一/二级维度未删即可正常扫码入账。\n【锁定当前登录在读孩子 & * 发卡老师必选】\n家长端进入「点评卡登记」默认回显当前登录/当前切换的在读孩子姓名与就读班级（只读不可切换），扫码严格校验点评卡须归属该孩子所在学校（扫入外校卡含其他孩子学校卡均拦截提示「无权登记本校以外的点评卡」）。待登记卡片行「* 发卡老师」必填（默认「请选择发卡老师」，未选点击提交拦截；老师选择器仅展示姓名与唯一主职务，无清空项）。\n【贴底固定栏与二次确认】\n贴底栏固定展示「可登记 N 张　总计积分 +X ★」与「提交登记」，二次确认文案固定为「确认将这 N 张点评卡（总计 +X ★）登记给「学生名」吗？」，入账后评价记录归属所选发卡老师并实时写入跨端操作日志。',
      a: cardRegActions.concat(roleBatchExtras, [
        ['相机未授权 · 点「去设置」复查通过自动进入扫码', "cardRegCameraDeniedDemo(true,'sc-eval')"],
        ['相机未授权 · 点「返回」退回原页面', "cardRegCameraDeniedDemo(false,'sc-eval')"],
        ['换号隔离 · 切换登录账号清空未提交清单与暂存卡', 'cardRegSwitchAccountDemo()'],
        ['恢复正常（清除当前模拟条件，不回滚已落盘记录）', "cardRegTogglePermDemo('restore')"],
        ['重置全部德育点评卡演示数据', 'cardRegResetCardsDemo()'],
        ['前往素质评价查看点评记录', "go('sc-eval')"]
      ])
    };

    /* 彻底确保无旧 sc-cardrecycle 演示配置残留 */
    if ('sc-cardrecycle' in demoInfo) {
      delete demoInfo['sc-cardrecycle'];
    }

    /* 仅教师端挂载「点评卡重置」(sc-cardreset) 演示说明面板，家长端绝对不挂载 */
    if (ROLE === 'teacher') {
      demoInfo['sc-cardreset'] = {
        t: '点评卡重置（教师端专属）',
        d: '【列表页 + 连扫待重置清单 + 双重校验】\n进入页默认按倒序展示当前登录教师有权限查看的重置记录（卡号、点评卡名称、指标维度、点评项目、面值、重置前状态「已使用/已停用」、重置人、重置时间），底部固定「卡片重置」全宽按钮。\n点击「卡片重置」调起扫一扫，支持单张或多张连续扫码加入待重置清单，点击「确认重置」二次确认后卡片恢复为「待使用」（轮次 +1，清空使用学生与停用原因，保持原卡号、名称、维度、点评项目与面值不变），并实时联动学校端重置记录、卡片统计与操作日志。',
        a: getCardResetDemoActions()
      };
    } else if ('sc-cardreset' in demoInfo) {
      delete demoInfo['sc-cardreset'];
    }

    syncScanDemoByMode('home');

    /* 首页 01 扫一扫演示说明 */
    if (demoInfo['sc-home'] && Array.isArray(demoInfo['sc-home'].a)) {
      const dualCard = ROLE === 'teacher' ? 'DP02612104157938230' : 'DP02612106004359078';
      const homeAdd = [
        ['【点评卡 v0.5】首页扫一扫 · 相机未授权（去设置复查通过）', "cardRegCameraDeniedDemo(true,'sc-home')"],
        ['【点评卡 v0.5】首页扫一扫 · 相机未授权（返回回首页）', "cardRegCameraDeniedDemo(false,'sc-home')"],
        ['【点评卡 v0.5】首页扫一扫 · 登录后返回续接核验', "scanMoralCard('DP02612108606753068',{unlogged:true,from:'sc-home'})"],
        ['【点评卡 v0.5】首页扫一扫 · 双身份隔离（提示「无权登记本校点评卡」）', `scanMoralCard('${dualCard}',{from:'sc-home'})`]
      ];
      demoInfo['sc-home'].a = homeAdd.concat(demoInfo['sc-home'].a.filter(x => !String(x[0]).includes('【点评卡')));
    }

    /* 素质评价 & 学生点评明细 02/03 演示说明 */
    ['sc-eval', 'sc-stuev'].forEach(scKey => {
      if (!demoInfo[scKey] || !Array.isArray(demoInfo[scKey].a)) return;
      const evalAct = [
        ['【点评卡 v0.5】进入「点评卡登记」（空清单框架页）', "startCardRegScan('sc-eval')"]
      ];
      if (ROLE === 'teacher') {
        evalAct.push(
          ['【点评卡】进入「点评卡重置」（查看重置记录与扫码重置）', "openCardReset('sc-eval')"],
          ['【点评卡】无「点评卡重置」权限（置灰拦截「权限已变更，请重新查看」）', "demoResetException('no-perm')"],
          ['【点评卡 v0.5】发卡老师本人编辑评语(≤200字)与删除（家长/同事代登卡）', "demoSeedProxyIssuerRecord('me')"],
          ['【点评卡 v0.5】生成他人发卡记录（无职务权限时隐藏操作）', "demoSeedProxyIssuerRecord('other')"],
          ['【点评卡 v0.5】拦截演示 · 无权操作非本人及非管辖班级的点评记录', 'demoTriggerUnauthorizedRecordIntercept()'],
          ['【点评卡 v0.5】职务授权开启 · 管理任教班级与班主任班级他人点评', 'demoToggleDutyClassEvalPerm(true)'],
          ['【点评卡 v0.5】职务授权关闭 · 仅操作本人作为发卡老师的记录', 'demoToggleDutyClassEvalPerm(false)'],
          ['【点评卡 v0.5】归档周期锁定开关（点击拦截「已归档周期的评价记录不支持操作」）', 'cardRegArchivedCycleDemo()'],
          ['【点评卡 v0.5】挂载冲突 · 编辑/删除确认瞬间权限收回', 'cardRegDeletePermRevokeDemo()'],
          ['【点评卡 v0.5】挂载冲突 · 已由他人抢先撤销（防二次扣分）', 'demoSimulateAlreadyRevokedByOther()'],
          ['【点评卡 v0.5】挂载冲突 · 点评与积分记录不一致', 'cardRegScoreMismatchDemo()'],
          ['【点评卡 v0.5】重置后撤销上轮点评（实体卡保持已使用且不影响新轮次学生）', 'cardRegCrossCycleRevokeIsolationDemo()'],
          ['【点评卡 v0.5】无登记权限（入口置灰）', "cardRegTogglePermDemo('no-perm')"],
          ['【点评卡 v0.5】恢复正常状态', "cardRegTogglePermDemo('restore')"]
        );
      } else {
        evalAct.push(
          ['【点评卡 v0.5】查看老师补充/编辑评语实时同步', 'parentSyncTeacherCommentDemo()'],
          ['【点评卡 v0.5】点评已撤回（明细移除扣分，消息标「该点评已被老师撤回」）', 'cardRegRevokeLatestDemo()'],
          ['【点评卡 v0.5】查看前解绑（拦截显示「暂无访问权限」）', 'parentUnbindKidBeforeMsgDemo(false)'],
          ['【点评卡 v0.5】恢复正常绑定状态', 'parentUnbindKidBeforeMsgDemo(true)']
        );
      }
      demoInfo[scKey].a = evalAct.concat(
        demoInfo[scKey].a.filter(x =>
          !String(x[0]).includes('积分登记')
          && !String(x[0]).includes('点评卡')
          && !String(x[0]).includes('首次扫码引导')
        )
      );
    });

    /* 家长端 04 消息中心 & 推送详情演示说明（撤回态与解绑态严格互斥独立） */
    if (ROLE === 'parent') {
      ['sc-msgs', 'sc-wxpush', 'sc-evaldt'].forEach(scKey => {
        if (demoInfo[scKey] && Array.isArray(demoInfo[scKey].a)) {
          const msgActs = [
            ['【点评卡 v0.5】消息中的点评已撤回（保持绑定有效，展示「该点评已被老师撤回」）', 'cardRegRevokeLatestDemo()'],
            ['【点评卡 v0.5】查看前解绑（点击消息拦截显示「暂无访问权限」）', 'parentUnbindKidBeforeMsgDemo(false)'],
            ['【点评卡 v0.5】恢复正常绑定状态', 'parentUnbindKidBeforeMsgDemo(true)']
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
    hookTeacherEvalActions();
    hookParentEval();
    hookEvaluationReport();

    const evals = loadCardEvals().slice().reverse();
    if (ROLE === 'teacher') {
      evals.forEach(r => {
        if (!r.revoked) mountRecordInTeacher(r);
      });
      try { window.evMoreSync?.(); } catch {}
    } else {
      tagInitialParentEvalCards();
      evals.forEach(r => mountRecordInParent(r, true));
      syncParentEvalView();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
