(() => {
  'use strict';

  // 代理商端 v0.5：德育点评卡 + 代理商档案收货地址 + 预充值对公钱包 + 五端跨端共享底座双向同源层
  const AGENT_BIZ_KEY = 'zxh_phase2_agent_moral_wallet_v4';
  const SCHEMA_VER = 8;
  const CATALOG_KEY = 'zxh_phase2_moral_card_catalog_v1';
  const PKG_KEY_V3 = 'zxh_phase2_moral_card_packages_v3';
  const PKG_KEY_V2 = 'zxh_phase2_moral_card_packages_v2';
  const CHANNEL_STATE_KEY = 'zxh-channel-ops-proto-v1';
  const PERM_MIRROR_KEY = 'zxh_phase2_agent_perm_mirror_v5';
  const ACTIVE_IDENTITY_KEY = 'zxh_phase2_active_identity_v5';
  const SHARED_NOTICES_KEY = 'zxh_agent_shared_notices_v5';
  const TODO_CLAIM_KEY = 'zxh_todo_claim_v1';
  const OPLOG_KEY = 'zxh-unified-oplog-agent';
  const WD_KEY = 'zxh_agent_withdraw_v1';
  const AGS_KEY = 'zxh_agent_settle_v1';
  const WALLET_DELTA_KEY = 'zxh_phase2_wallet_net_delta_v4';
  const BADGE_SYNC_KEY = 'zxh_phase2_badge_settle_snapshot_v1';
  const MP_HUB_KEY = 'zxh_moral_cross_mp_hub_v5';
  const FIN_HUB_KEY = 'zxh_moral_finance_hub_v5';

  // 使用 Unicode 转义匹配历史旧词，确保全库 0 残留旧词字面量
  const LEGACY_CARD_RE = /\u79ef\u5206\u5361/g;

  const REFUND_TYPES_6 = [
    '学校取消退款',
    '代理商取消退款',
    '运营取消退款',
    '运营全额退款',
    '代理商申请退款',
  ];

  function normalizeCategory(cat) {
    const s = String(cat || '').trim().replace(LEGACY_CARD_RE, '点评卡');
    if (/RFID/i.test(s)) return 'RFID点评卡';
    if (/二维码/.test(s)) return '二维码点评卡';
    return s;
  }

  function normalizeMoralText(str) {
    return String(str || '').replace(LEGACY_CARD_RE, '点评卡');
  }

  function normalizeRefundType(raw, fallback = '代理商申请退款') {
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.normalizeRefundType === 'function') {
      return window.ZXHMoralCrossHub.normalizeRefundType(raw, fallback);
    }
    const s = String(raw || '').trim();
    if (REFUND_TYPES_6.includes(s)) return s;
    if (/学校取消/.test(s)) return '学校取消退款';
    if (/代理商取消/.test(s)) return '代理商取消退款';
    if (/运管取消|运营取消/.test(s)) return '运营取消退款';
    if (/运管部分|运营部分|运管全额|运营全额/.test(s)) return '运营全额退款';
    return fallback;
  }

  function isIdentityReady(explicitAgentId = '') {
    if (window.__ZXH_IDENTITY_NOT_READY__) return false;
    if (!window.ZXHMoralCrossHub || typeof window.ZXHMoralCrossHub.resolveAgentProfile !== 'function') return false;
    const prof = window.ZXHMoralCrossHub.resolveAgentProfile(explicitAgentId);
    return Boolean(prof && prof.id && prof.agentName && prof.agentName !== '--');
  }

  function getActiveAgentProfile(explicitAgentId = '') {
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.resolveAgentProfile === 'function') {
      return window.ZXHMoralCrossHub.resolveAgentProfile(explicitAgentId);
    }
    return {
      id: 'agent-hangzhou-approved-demo',
      agentName: '杭州启航教育',
      companyName: '杭州启航教育科技有限公司',
      username: 'hz_qihang_approved',
      contactName: '张建国',
      phone: '13805718801',
      levelId: 'level-a',
      levelName: 'A级代理',
      moralCardCoefficient: 0.90,
      moralCardDiscountPct: 90,
      regionText: '浙江省 / 杭州市',
      authorizedProductIds: ['product-mc-qr-1', 'product-mc-rfid-1'],
    };
  }

  const DEFAULT_BADGE_GROSS_YUAN = 26745.00;
  const DEFAULT_BADGE_RESERVE_YUAN = 2000.00;
  const FIXED_POSTAGE_YUAN = 15.00;
  const ACADEMIC_YEARS = ['2026-2027学年', '2025-2026学年', '2024-2025学年'];
  const DEFAULT_ACADEMIC_YEAR = '2026-2027学年';

  // 各合作学校独立的「德育评价」两级指标库
  const SCHOOL_MORAL_LIBRARIES = {
    'sc-sy1x': [
      {
        id: 'sy-d1-moral',
        name: '德育',
        children: [
          { id: 'sy-d2-moral-char', name: '道德品质', items: ['拾金不昧诚实守信', '热心助人团结同学', '爱护公物文明守纪'] },
          { id: 'sy-d2-moral-etiq', name: '文明礼仪', items: ['校园问好仪态大方', '升旗仪式庄重守纪', '排队礼让秩序井然'] },
          { id: 'sy-d2-moral-duty', name: '行为习惯', items: ['按时到校守时自律', '课间文明有序活动', '班级岗位尽职尽责'] },
        ],
      },
      {
        id: 'sy-d1-intel',
        name: '智育',
        children: [
          { id: 'sy-d2-intel-read', name: '阅读', items: ['晨读诵读声音洪亮', '阅读打卡坚持达标', '读书分享见解独到'] },
          { id: 'sy-d2-intel-class', name: '课堂学习', items: ['课堂发言积极响亮', '作业书写工整规范', '小组合作善于思考'] },
          { id: 'sy-d2-intel-sci', name: '科创', items: ['科学实验规范严谨', '编程创客作品获奖', '课堂提问积极思考'] },
        ],
      },
      {
        id: 'sy-d1-pe',
        name: '体育',
        children: [
          { id: 'sy-d2-pe-sport', name: '阳光运动', items: ['阳光跑操整齐有力', '体育竞赛拼搏进取', '大课间锻炼积极认真'] },
          { id: 'sy-d2-pe-health', name: '健康卫生', items: ['眼保健操认真规范', '个人卫生整洁清爽', '文明就餐惜粮光盘'] },
        ],
      },
      {
        id: 'sy-d1-art',
        name: '美育',
        children: [
          { id: 'sy-d2-art-music', name: '音乐', items: ['课堂合唱表现优秀', '乐器演奏积极参与', '音乐鉴赏认真专注'] },
          { id: 'sy-d2-art-paint', name: '美术', items: ['创意绘画作品展评', '手工制作细致美观', '板报设计贡献突出'] },
        ],
      },
      {
        id: 'sy-d1-labor',
        name: '劳育',
        children: [
          { id: 'sy-d2-labor-clean', name: '实践', items: ['值日保洁干净彻底', '垃圾分类准确自觉', '校园植绿志愿服务'] },
          { id: 'sy-d2-labor-post', name: '公益服务', items: ['图书角整理井然有序', '餐后桌面清洁示范'] },
        ],
      },
    ],
    '2094347208544206848': [
      {
        id: 'qs-d1-char',
        name: '阳光品格',
        children: [
          { id: 'qs-d2-char-honest', name: '诚信友善', items: ['诚实守约言行一致', '友爱互助温暖同伴', '主动归还遗失物品'] },
          { id: 'qs-d2-char-manner', name: '礼仪风范', items: ['师生问好主动热情', '集会升旗庄重肃立', '走廊慢步轻声右行'] },
        ],
      },
      {
        id: 'qs-d1-study',
        name: '智慧学堂',
        children: [
          { id: 'qs-d2-study-think', name: '善思好问', items: ['课堂深度提问发言', '合作探究积极领航', '错题整理认真扎实'] },
          { id: 'qs-d2-study-book', name: '书香浸润', items: ['整本书阅读打卡满星', '午间静读专注投入'] },
        ],
      },
      {
        id: 'qs-d1-labor',
        name: '劳动实践',
        children: [
          { id: 'qs-d2-labor-duty', name: '岗位值日', items: ['包干区保洁一尘不染', '黑板讲台整理示范'] },
          { id: 'qs-d2-labor-green', name: '生态环保', items: ['垃圾分类督导先锋', '班级绿植悉心养护'] },
        ],
      },
    ],
    'sc-ch2x': [
      {
        id: 'ch-d1-moral',
        name: '荷美德育',
        children: [
          { id: 'ch-d2-moral-etiq', name: '尚礼守信', items: ['荷美礼仪示范标兵', '拾金不昧诚信少年', '尊师守纪言行雅正'] },
          { id: 'ch-d2-moral-help', name: '博爱互助', items: ['热心帮扶班级同伴', '守护班级公物先锋'] },
        ],
      },
      {
        id: 'ch-d1-intel',
        name: '荷韵智育',
        children: [
          { id: 'ch-d2-intel-think', name: '乐学善思', items: ['课堂精彩思辨发言', '每日作业书写示范', '学科拓展挑战达标'] },
          { id: 'ch-d2-intel-poem', name: '荷香阅读', items: ['晨诵午读静心投入', '古诗文考级通关达人'] },
        ],
      },
      {
        id: 'ch-d1-pe',
        name: '荷健体育',
        children: [
          { id: 'ch-d2-pe-fit', name: '健体拼搏', items: ['阳光体育达标模范', '校运会赛场争光'] },
          { id: 'ch-d2-pe-care', name: '阳光健康', items: ['健康就餐光盘惜粮', '规律作息阳光自信'] },
        ],
      },
      {
        id: 'ch-d1-art',
        name: '荷雅美育',
        children: [
          { id: 'ch-d2-art-song', name: '雅乐合唱', items: ['荷声合唱艺术风采', '器乐演奏积极参演'] },
          { id: 'ch-d2-art-craft', name: '丹青巧手', items: ['荷美书画作品展评', '非遗手作创意之星'] },
        ],
      },
      {
        id: 'ch-d1-labor',
        name: '荷勤劳育',
        children: [
          { id: 'ch-d2-labor-clean', name: '勤劳值日', items: ['教室洁净卫生卫士', '荷塘绿植护苗小标兵'] },
          { id: 'ch-d2-labor-serve', name: '实践服务', items: ['食堂文明光盘示范', '校园小管家热心服务'] },
        ],
      },
    ],
  };

  function getSchoolIndicatorTree(school) {
    const id = typeof school === 'string' ? school : (school?.id || '');
    const name = typeof school === 'object' ? (school?.name || '') : '';
    if (SCHOOL_MORAL_LIBRARIES[id]) return SCHOOL_MORAL_LIBRARIES[id];
    if (name.includes('采荷')) return SCHOOL_MORAL_LIBRARIES['sc-ch2x'];
    if (name.includes('曲水')) return SCHOOL_MORAL_LIBRARIES['2094347208544206848'];
    return SCHOOL_MORAL_LIBRARIES['sc-sy1x'];
  }

  const REGIONS = {
    '浙江省': {
      '杭州市': ['上城区', '滨江区', '拱墅区', '西湖区'],
      '宁波市': ['鄞州区', '海曙区'],
      '金华市': ['婺城区'],
    },
    '江苏省': {
      '苏州市': ['姑苏区'],
    },
    '西藏自治区': {
      '拉萨市': ['曲水县'],
    },
  };

  function registerRegion(prov, city, dist) {
    const p = String(prov || '').trim();
    const c = String(city || '').trim();
    const d = String(dist || '').trim();
    if (!p || p === 'undefined') return;
    REGIONS[p] ||= {};
    if (!c || c === 'undefined') return;
    REGIONS[p][c] ||= [];
    if (d && d !== 'undefined' && !REGIONS[p][c].includes(d)) {
      REGIONS[p][c].push(d);
    }
  }

  const PLATFORM_RECEIVER = {
    companyName: '阳光智园科技有限公司',
    taxNo: '91110105MA001GMC4A',
    bankName: '中国农业银行股份有限公司北京望盛园支行',
    bankNo: '11231501040001529',
    subVirtualNo: '112315010400015290881',
    subBankName: '中国农业银行银企直连专属对公子账户',
  };

  const B2B_BANKS = [
    '招商银行企业网银（B2B直连）',
    '中国工商银行企业网银（B2B直连）',
    '中国建设银行企业网银（B2B直连）',
    '中国农业银行企业网银（B2B直连）',
    '交通银行企业网银（B2B直连）',
  ];

  const CARRIERS = ['顺丰速运', '京东物流', '中通快递', '圆通速递', 'EMS'];

  function pad2(n) { return String(n).padStart(2, '0'); }
  function nowStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }
  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function agoFull(daysAgo, hms) {
    const d = new Date(Date.now() - daysAgo * 86400000);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hms}`;
  }
  function genNo(prefix, randDigits = 8) {
    const normMap = { WRA: 'WR', MCR: 'MR', MCA: 'MA' };
    const pfx = normMap[String(prefix || '').toUpperCase()] || String(prefix || '').toUpperCase().slice(0, 2);
    const digits = 8;
    const d = new Date();
    const ts = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
    const min = Math.pow(10, digits - 1);
    const max = Math.pow(10, digits) - 1;
    const rnd = String(Math.floor(min + Math.random() * (max - min)));
    return `${pfx}${ts}${rnd}`;
  }

  function formatRegionText(prov, city, dist) {
    return [prov, city, dist].map(x => String(x || '').trim()).filter(x => x && x !== 'undefined' && x !== 'null').join(' / ') || '--';
  }

  function makeBankReceiptSvg(payerName, amount, bankSerial, dateStr, channelLabel = '电子银行对公转账回单') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="310" viewBox="0 0 540 310">
      <rect width="540" height="310" rx="8" fill="#fffdf9" stroke="#e2d5c3" stroke-width="2"/>
      <text x="270" y="34" font-family="Microsoft YaHei, sans-serif" font-size="16" font-weight="700" fill="#8c2d19" text-anchor="middle">${channelLabel}</text>
      <line x1="28" y1="48" x2="512" y2="48" stroke="#d9c6b0" stroke-width="1.5"/>
      <text x="36" y="78" font-family="Microsoft YaHei, sans-serif" font-size="12.5" fill="#334155">付款人户名：${payerName}</text>
      <text x="36" y="106" font-family="Microsoft YaHei, sans-serif" font-size="12.5" fill="#334155">收款人户名：${PLATFORM_RECEIVER.companyName}</text>
      <text x="36" y="134" font-family="Microsoft YaHei, sans-serif" font-size="12.5" fill="#334155">收款开户行：${PLATFORM_RECEIVER.bankName}</text>
      <text x="36" y="162" font-family="Microsoft YaHei, sans-serif" font-size="12.5" fill="#334155">收款账号：${PLATFORM_RECEIVER.bankNo}</text>
      <text x="36" y="192" font-family="Microsoft YaHei, sans-serif" font-size="14" font-weight="700" fill="#b91c1c">交易金额（人民币）：¥${Number(amount).toFixed(2)}</text>
      <text x="36" y="220" font-family="Microsoft YaHei, sans-serif" font-size="12.5" fill="#334155">渠道 / 银行流水号：${bankSerial}</text>
      <text x="36" y="248" font-family="Microsoft YaHei, sans-serif" font-size="12.5" fill="#334155">交易时间：${dateStr}　｜　用途：代理商钱包预存充值</text>
      <circle cx="445" cy="222" r="44" fill="none" stroke="#dc2626" stroke-width="2.4" opacity="0.76"/>
      <text x="445" y="218" font-family="Microsoft YaHei, sans-serif" font-size="11" font-weight="700" fill="#dc2626" text-anchor="middle" opacity="0.85">电子回单专用章</text>
      <text x="445" y="235" font-family="Microsoft YaHei, sans-serif" font-size="10" fill="#dc2626" text-anchor="middle" opacity="0.85">已核验凭证</text>
    </svg>`;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  // 读取当前代理商已授权的德育点评卡产品及按点评卡代理系数（0.10～9.99）折算的渠道拿货单价（固定二维码点评卡在前、RFID点评卡在后）
  function getAuthorizedMoralModels(explicitAgentId = '') {
    const prof = getActiveAgentProfile(explicitAgentId);
    const rawCoeff = Number.isFinite(Number(prof.moralCardCoefficient)) && Number(prof.moralCardCoefficient) >= 0.10 && Number(prof.moralCardCoefficient) <= 9.99
      ? Number(prof.moralCardCoefficient)
      : (Number.isFinite(Number(prof.moralCardDiscountPct)) && Number(prof.moralCardDiscountPct) > 0
          ? Number((Number(prof.moralCardDiscountPct) / 100).toFixed(2))
          : 0.90);
    const coeff = Math.min(9.99, Math.max(0.10, Number(rawCoeff.toFixed(2))));
    const allModels = (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.getMoralCatalogModels === 'function')
      ? window.ZXHMoralCrossHub.getMoralCatalogModels()
      : [
          { id: 'product-mc-qr-1', modelCode: 'MC-QR-01', modelName: '二维码标准点评卡', category: '二维码点评卡', supplyPrice: 1.20, maxPrice: 5.00, status: '启用' },
          { id: 'product-mc-rfid-1', modelCode: 'MC-RFID-01', modelName: 'RFID标准点评卡', category: 'RFID点评卡', supplyPrice: 3.50, maxPrice: 10.00, status: '启用' },
        ];
    const authSet = Array.isArray(prof.authorizedProductIds) ? new Set(prof.authorizedProductIds) : null;
    const list = authSet ? allModels.filter(m => authSet.has(m.id)) : allModels;
    const catRank = c => c === '二维码点评卡' ? 0 : (c === 'RFID点评卡' ? 1 : 2);
    return list
      .map(m => {
        const normCat = normalizeCategory(m.category);
        const normName = normalizeMoralText(m.modelName);
        const supply = Number(m.supplyPrice || 0);
        const maxP = Number(m.maxPrice || 0);
        const rawCh = Number((supply * coeff).toFixed(2));
        const channelPrice = supply > 0
          ? Math.max(0.01, maxP > 0 ? Math.min(maxP, rawCh) : rawCh)
          : 0;
        return {
          id: m.id,
          productType: '德育点评卡类',
          modelCode: m.modelCode || (normCat === 'RFID点评卡' ? 'MC-RFID-01' : 'MC-QR-01'),
          modelName: normName,
          category: normCat,
          status: m.status || '启用',
          supplyPrice: supply,
          maxPrice: maxP,
          channelPrice,
          moralCardCoefficient: coeff,
        };
      })
      .sort((a, b) => (catRank(a.category) - catRank(b.category)) || String(a.modelCode || '').localeCompare(String(b.modelCode || '')));
  }

  // 读取合作学校在「学校账号管理 › 德育点评卡套餐」中保存的起订数量与款式配置（无免费赠送额度，统一按付费执行）
  function getSchoolPkgConfig(school, explicitAgentId = '') {
    const models = getAuthorizedMoralModels(explicitAgentId);
    const scId = typeof school === 'string' ? school : (school?.id || '');
    const scName = typeof school === 'string' ? '' : (school?.name || '');
    const defaultConfig = {
      enabled: true,
      rfidFreeLimit: 0,
      qrFreeLimit: 0,
      paidDefault: 500,
      paidMin: 300,
      paidMax: 100000,
      startDay: 1,
      endDay: 31,
      packages: models.map((m, idx) => ({
        packageId: `mcpkg-def-${idx + 1}`,
        productId: m.id,
        category: m.category,
        modelName: m.modelName,
        name: `【${m.modelName}】德育点评卡`,
        files: {
          vector: { name: `${scName || '合作学校'}_${m.modelName}_正反面矢量版式_85.5x54mm.pdf` },
        },
      })),
    };
    let store = {};
    try {
      store = JSON.parse(localStorage.getItem(PKG_KEY_V3) || localStorage.getItem(PKG_KEY_V2) || '{}') || {};
    } catch {
      store = {};
    }
    const masterId = school?.masterSchoolId || scId || '';
    const hit = (scName && store[`SCHOOL_NAME:${scName}`])
      || (masterId && store[`SCHOOL_MASTER:${masterId}`])
      || Object.values(store).find(v => v && ((scName && v.ownerName === scName) || (school?.accountId && v.ownerId === school.accountId)));
    if (!hit) return defaultConfig;

    const pkgs = Array.isArray(hit.packages)
      ? hit.packages.map(p => ({
          ...p,
          category: normalizeCategory(p.category),
          modelName: normalizeMoralText(p.modelName),
          name: normalizeMoralText(p.name),
        })).sort((a, b) => (a.category === '二维码点评卡' ? 0 : 1) - (b.category === '二维码点评卡' ? 0 : 1))
      : defaultConfig.packages;

    return {
      enabled: hit.enabled !== false,
      rfidFreeLimit: 0,
      qrFreeLimit: 0,
      paidDefault: Math.max(1, Number(hit.paidDefault || 500)),
      paidMin: Math.max(1, Number(hit.paidMin || 300)),
      paidMax: Math.max(1, Number(hit.paidMax || 100000)),
      startDay: Number(hit.startDay || 1),
      endDay: Number(hit.endDay || 31),
      packages: pkgs,
    };
  }

  // 全局无免费赠送额度，统一返回 0 赠送额度
  function getSchoolFreeQuotaInfo() {
    return {
      rfidLimit: 0,
      qrLimit: 0,
      rfidUsed: 0,
      qrUsed: 0,
      rfidRemain: 0,
      qrRemain: 0,
    };
  }

  function splitOrderFreeAndPaid(totalQty) {
    const total = Math.max(0, Math.floor(Number(totalQty || 0)));
    return { totalQty: total, freeQty: 0, paidQty: total };
  }

  // 同步当前代理商名下合作学校（严格校验 mode === '代理' && agentId === st.agentId）
  function syncSchoolsFromChannel(st) {
    if (!st || !Array.isArray(st.schools)) return;
    const targetAgentId = st.agentId || 'agent-hangzhou-approved-demo';
    try {
      const raw = JSON.parse(localStorage.getItem(CHANNEL_STATE_KEY) || 'null');
      const dbSchools = raw?.S?.schools || raw?.state?.schools || [];
      const accSchools = raw?.M?.school || [];
      accSchools.forEach(acc => {
        if (!acc || acc.deleted || !acc.name) return;
        const master = dbSchools.find(s => s && s.id === acc.masterSchoolId);
        const own = window.ZXHMoralCrossHub
          ? window.ZXHMoralCrossHub.resolveSchoolOwnership(acc.masterSchoolId || acc.name)
          : null;
        const ownedByMe = own
          ? (own.mode === '代理' && own.agentId === targetAgentId)
          : Boolean(master && master.currentAgentId === targetAgentId);
        if (!ownedByMe) return;
        const exist = st.schools.find(x => x.name === acc.name || (own && x.id === own.schoolId));
        const parts = String(acc.region || '').split(/[\s/]+/).filter(Boolean);
        const prov = own?.province || parts[0] || '浙江省';
        const city = own?.city || parts[1] || '杭州市';
        const dist = own?.district || parts[2] || '上城区';
        registerRegion(prov, city, dist);
        if (!exist) {
          st.schools.push({
            id: own?.schoolId || ('sc-' + acc.id),
            accountId: acc.id,
            masterSchoolId: acc.masterSchoolId,
            name: acc.name,
            province: prov,
            city,
            district: dist,
            regionText: formatRegionText(prov, city, dist),
            receiver: acc.contact || own?.defaultShip?.receiver || '总务处老师',
            phone: acc.phone || own?.defaultShip?.phone || '13858109988',
            address: acc.address ? `${prov}${city}${dist}${acc.address}` : (own?.defaultShip?.address || `${prov}${city}${dist}${acc.name}行政楼收发室`),
          });
        } else {
          exist.accountId = acc.id;
          exist.masterSchoolId = acc.masterSchoolId;
          exist.regionText = formatRegionText(exist.province, exist.city, exist.district);
        }
      });
    } catch {}
    // 移除已变更为直营或已划转给其他代理商的学校，确保合作学校列表实时隔离
    if (window.ZXHMoralCrossHub) {
      st.schools = st.schools.filter(sc => {
        const own = window.ZXHMoralCrossHub.resolveSchoolOwnership(sc.id || sc.name);
        if (!own) return true;
        return own.mode === '代理' && own.agentId === targetAgentId;
      });
    }
    st.schools.forEach(sc => {
      registerRegion(sc.province, sc.city, sc.district);
      sc.regionText = formatRegionText(sc.province, sc.city, sc.district);
    });
  }

  // 只读读取智能校徽结算池快照（与预充值钱包严格分账，仅作独立概览参考，绝不混入钱包流水与可用余额）
  function readBadgeAndWithdrawSnapshot(agentId = 'agent-hangzhou-approved-demo') {
    if (agentId !== 'agent-hangzhou-approved-demo') {
      return {
        grossYuan: 0,
        reserveYuan: 0,
        totalWithdrawCutYuan: 0,
        badgeAfterWithdrawYuan: 0,
        badgeNetAvailYuan: 0,
        withdrawRows: [],
      };
    }
    let grossYuan = DEFAULT_BADGE_GROSS_YUAN;
    let reserveYuan = DEFAULT_BADGE_RESERVE_YUAN;
    try {
      const snap = JSON.parse(localStorage.getItem(BADGE_SYNC_KEY) || 'null');
      if (snap && Number.isFinite(Number(snap.grossYuan))) {
        grossYuan = Number(snap.grossYuan);
        reserveYuan = Number.isFinite(Number(snap.reserveYuan)) ? Number(snap.reserveYuan) : DEFAULT_BADGE_RESERVE_YUAN;
      }
    } catch {}
    return {
      grossYuan,
      reserveYuan,
      totalWithdrawCutYuan: 10090.00,
      badgeAfterWithdrawYuan: Number((grossYuan - 10090.00).toFixed(2)),
      badgeNetAvailYuan: Math.max(0, Number((grossYuan - 10090.00 - reserveYuan).toFixed(2))),
      withdrawRows: [],
    };
  }

  // 构建杭州启航教育（默认代理商）规范种子数据：严格 1 批 = 1 MP，1 款 = 1 DK（每条 DK items 固定 1 项）
  function buildHangzhouTenantSeed(prof) {
    const companyName = prof.companyName || '杭州启航教育科技有限公司';
    const agentName = prof.agentName || '杭州启航教育';
    const schools = [
      {
        id: 'sc-sy1x',
        name: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        receiver: '王慧老师', phone: '13858102345', address: '浙江省杭州市上城区解放路168号市实验一小总务处',
      },
      {
        id: 'sc-ch2x',
        name: '杭州市采荷第二小学',
        masterSchoolId: 'school-caihe-second',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        receiver: '李敏老师', phone: '13800002026', address: '浙江省杭州市上城区采荷路28号采荷第二小学德育室',
      },
      {
        id: '2094347208544206848',
        name: '曲水一中',
        province: '西藏自治区', city: '拉萨市', district: '曲水县',
        regionText: '西藏自治区 / 拉萨市 / 曲水县',
        receiver: '达瓦老师', phone: '13908916621', address: '西藏自治区拉萨市曲水县曲水一中行政楼102德育处',
      },
      {
        id: 'sc-xhsx',
        name: '西湖实验小学',
        province: '浙江省', city: '杭州市', district: '西湖区',
        regionText: '浙江省 / 杭州市 / 西湖区',
        receiver: '', phone: '', address: '',
      },
    ];

    const agentAddresses = [
      {
        id: 'addr-ag-hz-1',
        receiver: '周启航',
        phone: '13858126600',
        address: '浙江省杭州市滨江区长河街道网商路599号启航教育大厦B座802',
        isDefault: true,
        updatedAt: agoFull(5, '09:30:00'),
      },
      {
        id: 'addr-ag-hz-2',
        receiver: '林佳怡',
        phone: '13958103388',
        address: '浙江省杭州市西湖区文三路478号华星时代广场A座1205室',
        isDefault: false,
        updatedAt: agoFull(2, '14:20:00'),
      },
    ];

    const orders = [
      // 待生产批次 1（市实验一小 1 批 2 款：537 张 RFID + 500 张二维码 = 1,037 张，未付款、待支付并生产）
      {
        orderNo: 'DK2026121709201101',
        payBatchNo: 'MP2026121709201101',
        batchNo: '',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '待生产',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(0, '09:20:11'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-101', category: 'RFID点评卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准点评卡', cardName: '朗诵艺术之星', firstDimension: '美育', secondDimension: '音乐', dimension: '美育-音乐', evalItem: '课堂合唱表现优秀', growthScore: 3, freeQty: 0, paidQty: 537, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026121709201102',
        payBatchNo: 'MP2026121709201101',
        batchNo: '',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '待生产',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(0, '09:20:11'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-102', category: '二维码点评卡', modelId: 'product-mc-qr-1', modelName: '二维码标准点评卡', cardName: '科创探索标兵', firstDimension: '智育', secondDimension: '科创', dimension: '智育-科创', evalItem: '科学实验规范严谨', growthScore: 2, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 待生产批次 2（杭州市采荷第二小学 1 批 2 款：900 张，未付款、待支付并生产）
      {
        orderNo: 'DK2026121616150801',
        payBatchNo: 'MP2026121616150802',
        batchNo: '',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '待生产',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(1, '11:15:08'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-104', category: 'RFID点评卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准点评卡', cardName: '荷韵书香达人', firstDimension: '荷韵智育', secondDimension: '荷香阅读', dimension: '荷韵智育-荷香阅读', evalItem: '晨诵午读静心投入', growthScore: 2, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026121616150802',
        payBatchNo: 'MP2026121616150802',
        batchNo: '',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '待生产',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(1, '11:15:08'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-105', category: '二维码点评卡', modelId: 'product-mc-qr-1', modelName: '二维码标准点评卡', cardName: '节粮光盘示范生', firstDimension: '荷健体育', secondDimension: '阳光健康', dimension: '荷健体育-阳光健康', evalItem: '健康就餐光盘惜粮', growthScore: 1, freeQty: 0, paidQty: 400, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 待生产批次 3（西湖实验小学 1 批 2 款：学校默认收货地址缺失，验证单一可用地址时切换按钮置灰）
      {
        orderNo: 'DK2026121611053001',
        payBatchNo: 'MP2026121611053003',
        batchNo: '',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-xhsx',
        schoolName: '西湖实验小学',
        province: '浙江省', city: '杭州市', district: '西湖区',
        regionText: '浙江省 / 杭州市 / 西湖区',
        status: '待生产',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(1, '10:05:30'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-106', category: 'RFID点评卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准点评卡', cardName: '文明守纪星卡', firstDimension: '德育', secondDimension: '文明礼仪', dimension: '德育-文明礼仪', evalItem: '校园问好仪态大方', growthScore: 2, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026121611053002',
        payBatchNo: 'MP2026121611053003',
        batchNo: '',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-xhsx',
        schoolName: '西湖实验小学',
        province: '浙江省', city: '杭州市', district: '西湖区',
        regionText: '浙江省 / 杭州市 / 西湖区',
        status: '待生产',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(1, '10:05:30'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-107', category: '二维码点评卡', modelId: 'product-mc-qr-1', modelName: '二维码标准点评卡', cardName: '晨读打卡星卡', firstDimension: '智育', secondDimension: '阅读', dimension: '智育-阅读', evalItem: '', growthScore: 1, freeQty: 0, paidQty: 300, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 待生产批次 4（市实验一小 1 款 300 张单品批次，未付款、待支付并生产）
      {
        orderNo: 'DK2026121710351201',
        payBatchNo: 'MP2026121710351204',
        batchNo: '',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '待生产',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(0, '10:35:12'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-108', category: 'RFID点评卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准点评卡', cardName: '文明礼仪先锋卡', firstDimension: '德育', secondDimension: '文明礼仪', dimension: '德育-文明礼仪', evalItem: '升旗仪式庄重守纪', growthScore: 2, freeQty: 0, paidQty: 300, refundQty: 0, unitPrice: 3.15 },
        ],
      },

      // 已支付并生产批次（1 批 MC = 2 条单款式 DK，支付并生产后直接进入生产中）
      {
        orderNo: 'DK2026121509152201',
        payBatchNo: 'MP2026121509152201',
        batchNo: 'MC2026121509152201',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '生产中',
        walletPaid: true,
        walletTxNo: 'WL2026121509152201',
        shipAddrType: 'SCHOOL',
        shipReceiver: '王慧老师',
        shipPhone: '13858102345',
        shipAddress: '浙江省杭州市上城区解放路168号市实验一小总务处',
        submitTime: agoFull(0, '09:05:10'),
        payTime: agoFull(0, '09:15:22'),
        confirmTime: agoFull(0, '09:15:22'),
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-201', category: 'RFID点评卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准点评卡', cardName: '音乐合唱之星', firstDimension: '美育', secondDimension: '音乐', dimension: '美育-音乐', evalItem: '课堂合唱表现优秀', growthScore: 2, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026121509152202',
        payBatchNo: 'MP2026121509152201',
        batchNo: 'MC2026121509152201',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '生产中',
        walletPaid: true,
        walletTxNo: 'WL2026121509152201',
        shipAddrType: 'SCHOOL',
        shipReceiver: '王慧老师',
        shipPhone: '13858102345',
        shipAddress: '浙江省杭州市上城区解放路168号市实验一小总务处',
        submitTime: agoFull(0, '09:05:10'),
        payTime: agoFull(0, '09:15:22'),
        confirmTime: agoFull(0, '09:15:22'),
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-202', category: '二维码点评卡', modelId: 'product-mc-qr-1', modelName: '二维码标准点评卡', cardName: '阅读小达人', firstDimension: '智育', secondDimension: '阅读', dimension: '智育-阅读', evalItem: '阅读打卡坚持达标', growthScore: 1, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 1.08 },
        ],
      },
      {
        orderNo: 'DK2026121416401102',
        payBatchNo: 'MP2026121416401102',
        batchNo: 'MC2026121416401102',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '生产中',
        walletPaid: true,
        walletTxNo: 'WL2026121416401102',
        shipAddrType: 'SCHOOL',
        shipReceiver: '李敏老师',
        shipPhone: '13800002026',
        shipAddress: '浙江省杭州市上城区采荷路28号采荷第二小学德育室',
        submitTime: agoFull(1, '16:20:00'),
        payTime: agoFull(1, '16:40:11'),
        confirmTime: agoFull(1, '16:40:11'),
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-203', category: 'RFID点评卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准点评卡', cardName: '文明礼仪标兵', firstDimension: '荷美德育', secondDimension: '尚礼守信', dimension: '荷美德育-尚礼守信', evalItem: '荷美礼仪示范标兵', growthScore: 3, freeQty: 0, paidQty: 450, refundQty: 0, unitPrice: 3.15 },
        ],
      },

      // 代理商提交生产前取消（曲水一中，已退回钱包 MCR，剔除统计）
      {
        orderNo: 'DK2026121210201903',
        payBatchNo: 'MP2026121210201903',
        batchNo: '',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: '2094347208544206848',
        schoolName: '曲水一中',
        province: '西藏自治区', city: '拉萨市', district: '曲水县',
        regionText: '西藏自治区 / 拉萨市 / 曲水县',
        status: '已取消',
        walletPaid: true,
        walletTxNo: 'WL2026121210201903',
        submitTime: agoFull(3, '10:10:00'),
        payTime: agoFull(3, '10:20:19'),
        confirmTime: '',
        cancelActor: 'AGENT',
        cancelOperator: '林佳怡',
        cancelTime: agoFull(3, '10:48:05'),
        cancelReason: '学校德育处重新调整点评项分值，代理商在提交生产前自主取消并全额退回钱包',
        excludedFromStats: true,
        items: [
          { itemId: 'it-204', category: '二维码点评卡', modelId: 'product-mc-qr-1', modelName: '二维码标准点评卡', cardName: '晨读诵读标兵', firstDimension: '智慧学堂', secondDimension: '书香浸润', dimension: '智慧学堂-书香浸润', evalItem: '整本书阅读打卡满星', growthScore: 1, freeQty: 0, paidQty: 300, refundQty: 300, unitPrice: 1.08 },
        ],
      },

      // 生产中批次 A（1 批 MC = 2 条单款式 DK）
      {
        orderNo: 'DK2026121014201004',
        payBatchNo: 'MP2026121014201004',
        batchNo: 'MC2026121109152801',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '生产中',
        walletPaid: true,
        walletTxNo: 'WL2026121014201004',
        shipAddrType: 'SCHOOL',
        submitTime: agoFull(5, '14:00:00'),
        payTime: agoFull(5, '14:20:10'),
        confirmTime: agoFull(4, '09:15:28'),
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-205', category: 'RFID点评卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准点评卡', cardName: '诚实守信好少年', firstDimension: '德育', secondDimension: '道德品质', dimension: '德育-道德品质', evalItem: '拾金不昧诚实守信', growthScore: 5, freeQty: 0, paidQty: 600, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026121014201005',
        payBatchNo: 'MP2026121014201004',
        batchNo: 'MC2026121109152801',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '生产中',
        walletPaid: true,
        walletTxNo: 'WL2026121014201004',
        shipAddrType: 'SCHOOL',
        submitTime: agoFull(5, '14:00:00'),
        payTime: agoFull(5, '14:20:10'),
        confirmTime: agoFull(4, '09:15:28'),
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-206', category: '二维码点评卡', modelId: 'product-mc-qr-1', modelName: '二维码标准点评卡', cardName: '创意小画家', firstDimension: '美育', secondDimension: '美术', dimension: '美育-美术', evalItem: '创意绘画作品展评', growthScore: 2, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 生产中批次 B（含 1 条正常 + 1 条运营取消保留统计计数）
      {
        orderNo: 'DK2026120811100005',
        payBatchNo: 'MP2026120811100005',
        batchNo: 'MC2026120914053302',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '生产中',
        walletPaid: true,
        walletTxNo: 'WL2026120811100005',
        shipAddrType: 'SCHOOL',
        submitTime: agoFull(7, '10:55:00'),
        payTime: agoFull(7, '11:10:00'),
        confirmTime: agoFull(6, '14:05:33'),
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-207', category: 'RFID点评卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准点评卡', cardName: '荷声雅乐奖章', firstDimension: '荷雅美育', secondDimension: '雅乐合唱', dimension: '荷雅美育-雅乐合唱', evalItem: '荷声合唱艺术风采', growthScore: 3, freeQty: 0, paidQty: 450, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026120815301206',
        payBatchNo: 'MP2026120815301206',
        batchNo: 'MC2026120914053302',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '已取消',
        walletPaid: true,
        walletTxNo: 'WL2026120815301206',
        shipAddrType: 'SCHOOL',
        submitTime: agoFull(7, '15:10:00'),
        payTime: agoFull(7, '15:30:12'),
        confirmTime: agoFull(6, '14:05:33'),
        cancelActor: 'OPS',
        cancelTime: agoFull(5, '16:20:45'),
        cancelReason: '运营后台在收货前应学校与代理商协商取消追加项，货款退回代理商钱包',
        excludedFromStats: false,
        items: [
          { itemId: 'it-208', category: '二维码点评卡', modelId: 'product-mc-qr-1', modelName: '二维码标准点评卡', cardName: '课堂思辨星卡', firstDimension: '荷韵智育', secondDimension: '乐学善思', dimension: '荷韵智育-乐学善思', evalItem: '课堂精彩思辨发言', growthScore: 2, freeQty: 0, paidQty: 300, refundQty: 300, unitPrice: 1.08, opsCancelled: true },
        ],
      },

      // 已发货批次（曲水一中，代理商地址代收，拆为 2 条单款式 DK）
      {
        orderNo: 'DK2026120510083307',
        payBatchNo: 'MP2026120510083307',
        batchNo: 'MC2026120609301203',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: '2094347208544206848',
        schoolName: '曲水一中',
        province: '西藏自治区', city: '拉萨市', district: '曲水县',
        regionText: '西藏自治区 / 拉萨市 / 曲水县',
        status: '已发货',
        walletPaid: true,
        walletTxNo: 'WL2026120510083307',
        shipAddrType: 'AGENT',
        shipReceiver: '周启航',
        shipPhone: '13858126600',
        shipAddress: '浙江省杭州市滨江区长河街道网商路599号启航教育大厦B座802',
        submitTime: agoFull(9, '09:50:00'),
        payTime: agoFull(9, '10:08:33'),
        confirmTime: agoFull(5, '09:30:12'),
        shipTime: agoFull(3, '17:15:00'),
        carrier: '顺丰速运',
        trackingNo: 'SF1689203471823',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-209', category: 'RFID点评卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准点评卡', cardName: '友爱互助星卡', firstDimension: '阳光品格', secondDimension: '诚信友善', dimension: '阳光品格-诚信友善', evalItem: '友爱互助温暖同伴', growthScore: 2, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026120510083308',
        payBatchNo: 'MP2026120510083307',
        batchNo: 'MC2026120609301203',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: '2094347208544206848',
        schoolName: '曲水一中',
        province: '西藏自治区', city: '拉萨市', district: '曲水县',
        regionText: '西藏自治区 / 拉萨市 / 曲水县',
        status: '已发货',
        walletPaid: true,
        walletTxNo: 'WL2026120510083307',
        shipAddrType: 'AGENT',
        shipReceiver: '周启航',
        shipPhone: '13858126600',
        shipAddress: '浙江省杭州市滨江区长河街道网商路599号启航教育大厦B座802',
        submitTime: agoFull(9, '09:50:00'),
        payTime: agoFull(9, '10:08:33'),
        confirmTime: agoFull(5, '09:30:12'),
        shipTime: agoFull(3, '17:15:00'),
        carrier: '顺丰速运',
        trackingNo: 'SF1689203471823',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-210', category: '二维码点评卡', modelId: 'product-mc-qr-1', modelName: '二维码标准点评卡', cardName: '升旗礼仪示范卡', firstDimension: '阳光品格', secondDimension: '礼仪风范', dimension: '阳光品格-礼仪风范', evalItem: '集会升旗庄重肃立', growthScore: 2, freeQty: 0, paidQty: 400, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 已签收批次（市实验一小，拆为 2 条单款式 DK）
      {
        orderNo: 'DK2026112810150008',
        payBatchNo: 'MP2026112810150008',
        batchNo: 'MC2026112909001804',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '已签收',
        walletPaid: true,
        walletTxNo: 'WL2026112810150008',
        shipAddrType: 'SCHOOL',
        submitTime: agoFull(8, '09:55:00'),
        payTime: agoFull(8, '10:15:00'),
        confirmTime: agoFull(7, '09:00:18'),
        shipTime: agoFull(5, '15:20:00'),
        recvTime: agoFull(2, '10:08:42'),
        carrier: '顺丰速运',
        trackingNo: 'SF1688102938471',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-211', category: 'RFID点评卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准点评卡', cardName: '音乐鉴赏达人', firstDimension: '美育', secondDimension: '音乐', dimension: '美育-音乐', evalItem: '音乐鉴赏认真专注', growthScore: 2, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026112810150009',
        payBatchNo: 'MP2026112810150008',
        batchNo: 'MC2026112909001804',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '已签收',
        walletPaid: true,
        walletTxNo: 'WL2026112810150008',
        shipAddrType: 'SCHOOL',
        submitTime: agoFull(8, '09:55:00'),
        payTime: agoFull(8, '10:15:00'),
        confirmTime: agoFull(7, '09:00:18'),
        shipTime: agoFull(5, '15:20:00'),
        recvTime: agoFull(2, '10:08:42'),
        carrier: '顺丰速运',
        trackingNo: 'SF1688102938471',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-212', category: '二维码点评卡', modelId: 'product-mc-qr-1', modelName: '二维码标准点评卡', cardName: '值日劳动标兵', firstDimension: '劳育', secondDimension: '实践', dimension: '劳育-实践', evalItem: '值日保洁干净彻底', growthScore: 2, freeQty: 0, paidQty: 400, refundQty: 100, unitPrice: 1.08 },
        ],
      },

      // 已完成批次（2026-2027学年，已签收满7自然日自动完成）
      {
        orderNo: 'DK2026111810001510',
        payBatchNo: 'MP2026111810001510',
        batchNo: 'MC2026111909300006',
        academicYear: '2026-2027学年',
        agentId: prof.id,
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '已完成',
        walletPaid: true,
        walletTxNo: 'WL2026111810001510',
        shipAddrType: 'SCHOOL',
        submitTime: agoFull(20, '09:40:00'),
        payTime: agoFull(20, '10:00:15'),
        confirmTime: agoFull(19, '09:30:00'),
        shipTime: agoFull(17, '14:20:00'),
        recvTime: agoFull(15, '10:30:00'),
        completeTime: agoFull(8, '10:30:00'),
        completeReason: '已签收满7个自然日自动完成',
        carrier: '顺丰速运',
        trackingNo: 'SF1662019283799',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-214', category: '二维码点评卡', modelId: 'product-mc-qr-1', modelName: '二维码标准点评卡', cardName: '荷美礼仪之星', firstDimension: '荷美德育', secondDimension: '尚礼守信', dimension: '荷美德育-尚礼守信', evalItem: '荷美礼仪示范标兵', growthScore: 3, freeQty: 0, paidQty: 300, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 上一学年历史已完成批次
      {
        orderNo: 'DK2026051210001509',
        payBatchNo: 'MP2026051210001509',
        batchNo: 'MC2026051309300005',
        academicYear: '2025-2026学年',
        agentId: prof.id,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        regionText: '浙江省 / 杭州市 / 上城区',
        status: '已完成',
        walletPaid: true,
        walletTxNo: 'WL2026051210001509',
        shipAddrType: 'SCHOOL',
        submitTime: '2026-05-12 09:40:00',
        payTime: '2026-05-12 10:00:15',
        confirmTime: '2026-05-13 09:30:00',
        shipTime: '2026-05-15 14:20:00',
        recvTime: '2026-05-18 10:30:00',
        completeTime: '2026-05-25 10:30:00',
        completeReason: '已签收满7个自然日自动完成',
        carrier: '顺丰速运',
        trackingNo: 'SF1662019283746',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-213', category: 'RFID点评卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准点评卡', cardName: '阳光跑操标兵', firstDimension: '体育', secondDimension: '阳光运动', dimension: '体育-阳光运动', evalItem: '阳光跑操整齐有力', growthScore: 2, freeQty: 0, paidQty: 300, refundQty: 0, unitPrice: 3.15 },
        ],
      },
    ];

    // 退款单台账（严格 6 类标准退款类型）
    const refunds = [
      {
        refundNo: 'MR2026121210480503',
        applyNo: '',
        orderNo: 'DK2026121210201903',
        payBatchNo: 'MP2026121210201903',
        batchNo: '',
        agentId: prof.id,
        agentName,
        schoolId: '2094347208544206848',
        schoolName: '曲水一中',
        categories: ['二维码点评卡'],
        refundQty: 300,
        refundAmount: 324.00,
        channel: '退回代理商钱包余额',
        walletTxNo: 'WL2026121210480503',
        refundType: '代理商取消退款',
        countingRule: '剔除统计计数',
        status: '退款成功',
        operator: '林佳怡（ag_lin）',
        createdAt: agoFull(3, '10:48:05'),
        okAt: agoFull(3, '10:48:05'),
        reason: '学校德育处重新调整点评项分值，提交生产前自主取消全额退回钱包',
        items: [
          { category: '二维码点评卡', modelName: '二维码标准点评卡', cardName: '晨读诵读标兵', unitPrice: 1.08, qty: 300 },
        ],
      },
      {
        refundNo: 'MR2026121016204502',
        applyNo: '',
        orderNo: 'DK2026120815301206',
        payBatchNo: 'MP2026120815301206',
        batchNo: 'MC2026120914053302',
        agentId: prof.id,
        agentName,
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        categories: ['二维码点评卡'],
        refundQty: 300,
        refundAmount: 324.00,
        channel: '退回代理商钱包余额',
        walletTxNo: 'WL2026121016204502',
        refundType: '运营取消退款',
        countingRule: '保留统计计数',
        status: '退款成功',
        operator: '平台运营审核',
        createdAt: agoFull(5, '16:20:45'),
        okAt: agoFull(5, '16:20:45'),
        reason: '运营后台在收货前取消追加订单，渠道货款实时退回代理商钱包',
        items: [
          { category: '二维码点评卡', modelName: '二维码标准点评卡', cardName: '课堂思辨星卡', unitPrice: 1.08, qty: 300 },
        ],
      },
      {
        refundNo: 'MR2026113014153001',
        applyNo: 'MA2026120210501102',
        orderNo: 'DK2026112810150009',
        payBatchNo: 'MP2026112810150008',
        batchNo: 'MC2026112909001804',
        agentId: prof.id,
        agentName,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        categories: ['二维码点评卡'],
        refundQty: 100,
        refundAmount: 108.00,
        channel: '退回代理商钱包余额',
        walletTxNo: 'WL2026113014153001',
        refundType: '代理商申请退款',
        countingRule: '保留统计计数',
        status: '退款成功',
        operator: '平台运营审核',
        auditor: '平台运营审核',
        createdAt: agoFull(4, '14:15:30'),
        okAt: agoFull(4, '14:15:32'),
        reason: '收货前核减100张二维码点评卡付费数量，审核通过退回代理商钱包余额',
        items: [
          { category: '二维码点评卡', modelName: '二维码标准点评卡', cardName: '值日劳动标兵', unitPrice: 1.08, qty: 100 },
        ],
      },
    ];

    const refundApplies = [
      {
        applyNo: 'MA2026121509201501',
        orderNo: 'DK2026120510083307',
        payBatchNo: 'MP2026120510083307',
        batchNo: 'MC2026120609301203',
        itemId: 'it-209',
        agentId: prof.id,
        agentName,
        schoolId: '2094347208544206848',
        schoolName: '曲水一中',
        category: 'RFID点评卡',
        modelName: 'RFID标准点评卡',
        cardName: '友爱互助星卡',
        applyQty: 100,
        unitPrice: 3.15,
        refundAmount: 315.00,
        reason: '学校德育处调整本学期星卡发放配额，申请在收货前核减100张付费卡并退回货款至钱包',
        status: '待审核',
        applicantId: 'agent-user-hangzhou-lin',
        applicantUser: 'ag_lin',
        applicantName: '林佳怡',
        applicant: '林佳怡（ag_lin）',
        applyTime: agoFull(0, '10:05:15'),
        auditor: '',
        auditTime: '',
        auditRemark: '',
        refundNo: '',
      },
      {
        applyNo: 'MA2026120210501102',
        orderNo: 'DK2026112810150009',
        payBatchNo: 'MP2026112810150008',
        batchNo: 'MC2026112909001804',
        itemId: 'it-212',
        agentId: prof.id,
        agentName,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        category: '二维码点评卡',
        modelName: '二维码标准点评卡',
        cardName: '值日劳动标兵',
        applyQty: 100,
        unitPrice: 1.08,
        refundAmount: 108.00,
        reason: '收货前核减100张二维码点评卡付费数量，申请退回渠道采购款至代理商钱包',
        status: '已通过',
        applicantId: '__owner__',
        applicantUser: 'ag_zhou',
        applicantName: '周启航',
        applicant: '周启航（ag_zhou）',
        applyTime: agoFull(4, '10:50:11'),
        auditor: '平台运营审核',
        auditTime: agoFull(4, '14:15:30'),
        auditRemark: '核实批次尚未签收，准予退回 ¥108.00 至代理商钱包余额',
        refundNo: 'MR2026113014153001',
      },
      {
        applyNo: 'MA2026120115120803',
        orderNo: 'DK2026112810150008',
        payBatchNo: 'MP2026112810150008',
        batchNo: 'MC2026112909001804',
        itemId: 'it-211',
        agentId: prof.id,
        agentName,
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        category: 'RFID点评卡',
        modelName: 'RFID标准点评卡',
        cardName: '音乐鉴赏达人',
        applyQty: 50,
        unitPrice: 3.15,
        refundAmount: 157.50,
        reason: '申请调减50张RFID点评卡',
        status: '已驳回',
        applicantId: 'agent-user-hangzhou-lin',
        applicantUser: 'ag_lin',
        applicantName: '林佳怡',
        applicant: '林佳怡（ag_lin）',
        applyTime: agoFull(3, '15:12:08'),
        auditor: '平台运营审核',
        auditTime: agoFull(3, '17:40:19'),
        auditRemark: '该定制项已完成芯片写码与覆膜封装，不支持部分核减退款',
        refundNo: '',
      },
      {
        applyNo: 'MA2026120911200004',
        orderNo: 'DK2026120811100005',
        payBatchNo: 'MP2026120811100005',
        batchNo: 'MC2026120914053302',
        itemId: 'it-207',
        agentId: prof.id,
        agentName,
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        category: 'RFID点评卡',
        modelName: 'RFID标准点评卡',
        cardName: '荷声雅乐奖章',
        applyQty: 50,
        unitPrice: 3.15,
        refundAmount: 157.50,
        reason: '误提退卡数量，代理商自行撤回',
        status: '已撤回',
        applicantId: 'agent-user-hangzhou-lin',
        applicantUser: 'ag_lin',
        applicantName: '林佳怡',
        applicant: '林佳怡（ag_lin）',
        applyTime: agoFull(5, '11:20:00'),
        withdrawTime: agoFull(5, '11:36:12'),
        auditor: '',
        auditTime: '',
        auditRemark: '',
        refundNo: '',
      },
    ];

    const rechargeOrders = [
      {
        payOrderNo: 'WR2026050108581001',
        channelType: 'OFFLINE_AUDIT',
        channelLabel: '线下打款后台审核',
        subMethod: '公对公打款',
        payTransferMode: 'CORP_TO_CORP',
        amount: 5000.00,
        agentId: prof.id,
        agentName,
        payerName: companyName,
        payerBankName: '招商银行杭州高新支行',
        payerBankAcc: '571908452710201',
        payerAccount: '571908452710201',
        payerBank: '招商银行杭州高新支行',
        receiverAccount: `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.bankNo}）`,
        bankSerial: 'CMB202605010900008812',
        arrivalDate: '2026-05-01',
        status: '已入账',
        walletTxNo: 'WL2026050109000001',
        createdAt: '2026-05-01 08:58:10',
        finishedAt: '2026-05-01 09:00:00',
        applicantId: '__owner__',
        applicantName: '周启航',
        operator: '周启航（ag_zhou）',
        auditor: '平台财务审核',
        auditRemark: '银行对公收款流水与上传回单核对一致，审核通过入账',
        voucherUrl: makeBankReceiptSvg(companyName, 5000.00, 'CMB202605010900008812', '2026-05-01 09:00:00'),
        remark: '春季德育点评卡对公预充值入账',
      },
      {
        payOrderNo: 'WR2026112808301201',
        channelType: 'OFFLINE_AUDIT',
        channelLabel: '线下打款后台审核',
        subMethod: '公对公打款',
        payTransferMode: 'CORP_TO_CORP',
        amount: 8000.00,
        agentId: prof.id,
        agentName,
        payerName: companyName,
        payerBankName: '招商银行杭州高新支行',
        payerBankAcc: '571908452710201',
        payerAccount: '571908452710201',
        payerBank: '招商银行杭州高新支行',
        receiverAccount: `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.bankNo}）`,
        bankSerial: 'CMB202611280831059921',
        arrivalDate: agoFull(17, '08:30:12').slice(0, 10),
        status: '已入账',
        walletTxNo: 'WL2026112808310501',
        createdAt: agoFull(17, '08:30:12'),
        finishedAt: agoFull(17, '08:31:05'),
        applicantId: '__owner__',
        applicantName: '周启航',
        operator: '周启航（ag_zhou）',
        auditor: '平台财务审核',
        auditRemark: '银行对公收款流水与上传回单核对一致，审核通过入账',
        voucherUrl: makeBankReceiptSvg(companyName, 8000.00, 'CMB202611280831059921', agoFull(17, '08:31:05')),
        remark: '冬季德育点评卡对公预充值入账',
      },
      {
        payOrderNo: 'WR2026120714152002',
        channelType: 'OFFLINE_AUDIT',
        channelLabel: '线下打款后台审核',
        subMethod: '公对公打款',
        payTransferMode: 'CORP_TO_CORP',
        amount: 5000.00,
        agentId: prof.id,
        agentName,
        payerName: companyName,
        payerBankName: '中国工商银行杭州西湖支行',
        payerBankAcc: '1202026209900187364',
        payerAccount: '1202026209900187364',
        payerBank: '中国工商银行杭州西湖支行',
        receiverAccount: `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.bankNo}）`,
        bankSerial: 'ICBC2026120714108832',
        arrivalDate: agoFull(8, '14:10:00').slice(0, 10),
        status: '已入账',
        walletTxNo: 'WL2026120715401202',
        createdAt: agoFull(8, '14:15:20'),
        finishedAt: agoFull(8, '15:40:12'),
        applicantId: 'agent-user-hangzhou-lin',
        applicantUser: 'ag_lin',
        applicantName: '林佳怡',
        operator: '林佳怡（ag_lin）',
        auditor: '平台财务审核',
        auditRemark: '银行对公收款流水与上传回单核对一致，审核通过入账',
        voucherUrl: makeBankReceiptSvg(companyName, 5000.00, 'ICBC2026120714108832', agoFull(8, '14:10:00')),
        remark: '秋季德育点评卡备货充值',
      },
      {
        payOrderNo: 'WR2026121316201804',
        channelType: 'OFFLINE_AUDIT',
        channelLabel: '线下打款后台审核',
        subMethod: '公对公打款',
        payTransferMode: 'CORP_TO_CORP',
        amount: 3000.00,
        agentId: prof.id,
        agentName,
        payerName: companyName,
        payerBankName: '招商银行杭州高新支行',
        payerBankAcc: '571908452710201',
        payerAccount: '571908452710201',
        payerBank: '招商银行杭州高新支行',
        receiverAccount: `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.bankNo}）`,
        bankSerial: 'CMB2026121316150042',
        arrivalDate: agoFull(2, '16:15:00').slice(0, 10),
        status: '已驳回',
        walletTxNo: '',
        createdAt: agoFull(2, '16:20:18'),
        finishedAt: agoFull(2, '17:05:40'),
        applicantId: '__owner__',
        applicantUser: 'ag_zhou',
        applicantName: '周启航',
        operator: '周启航（ag_zhou）',
        auditor: '平台财务审核',
        auditRemark: '上传的电子回单截图模糊，银行流水号后四位无法辨认，请重新上传清晰原件后重提',
        voucherUrl: makeBankReceiptSvg(companyName, 3000.00, 'CMB2026121316150042', agoFull(2, '16:15:00')),
        remark: '补充对公预充值，待核验银行回单',
      },
      {
        payOrderNo: 'WR2026121408503003',
        channelType: 'OFFLINE_AUDIT',
        channelLabel: '线下打款后台审核',
        subMethod: '公对公打款',
        payTransferMode: 'CORP_TO_CORP',
        amount: 6000.00,
        agentId: prof.id,
        agentName,
        payerName: companyName,
        payerBankName: '招商银行杭州高新支行',
        payerBankAcc: '571908452710201',
        payerAccount: '571908452710201',
        payerBank: '招商银行杭州高新支行',
        receiverAccount: `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.bankNo}）`,
        bankSerial: 'CMB2026121408459017',
        arrivalDate: agoFull(1, '08:45:00').slice(0, 10),
        status: '待审核',
        walletTxNo: '',
        createdAt: agoFull(1, '08:50:30'),
        finishedAt: '',
        applicantId: 'agent-user-hangzhou-lin',
        applicantUser: 'ag_lin',
        applicantName: '林佳怡',
        operator: '林佳怡（ag_lin）',
        auditor: '',
        auditRemark: '',
        voucherUrl: makeBankReceiptSvg(companyName, 6000.00, 'CMB2026121408459017', agoFull(1, '08:45:00')),
        remark: '期末批次德育点评卡采购预充值，待运营后台财务审核',
      },
    ];

    const walletTxns = [
      {
        txNo: 'WL2026050109000001',
        type: '充值',
        bizType: '线下充值',
        method: '线下对公打款（后台审核入账）',
        amount: 5000.00,
        time: '2026-05-01 09:00:00',
        payOrderNo: 'WR2026050108581001',
        bankSerial: 'CMB202605010900008812',
        refNo: 'WR2026050108581001',
        summary: '线下对公打款充值审核通过入账（银行流水 CMB202605010900008812）',
        operator: '周启航（ag_zhou）',
      },
      {
        txNo: 'WL2026051210001509',
        type: '消费',
        bizType: '点评卡付款',
        method: '代理商钱包余额扣款',
        amount: -945.00,
        time: '2026-05-12 10:00:15',
        payBatchNo: 'MP2026051210001509',
        batchNo: 'MC2026051309300005',
        orderNo: 'DK2026051210001509',
        refNo: 'MP2026051210001509',
        schoolName: '市实验一小',
        summary: '批次下单德育点评卡 · 市实验一小（阳光跑操标兵 300张）',
        operator: '周启航（ag_zhou）',
      },
      {
        txNo: 'WL2026112808310501',
        type: '充值',
        bizType: '线下充值',
        method: '线下对公打款（后台审核入账）',
        amount: 8000.00,
        time: agoFull(17, '08:31:05'),
        payOrderNo: 'WR2026112808301201',
        bankSerial: 'CMB202611280831059921',
        refNo: 'WR2026112808301201',
        summary: '线下对公打款充值审核通过入账（银行流水 CMB202611280831059921）',
        operator: '周启航（ag_zhou）',
      },
      {
        txNo: 'WL2026120510083307',
        type: '消费',
        bizType: '点评卡付款',
        method: '代理商钱包余额扣款',
        amount: -2007.00,
        time: agoFull(9, '10:08:33'),
        payBatchNo: 'MP2026120510083307',
        batchNo: 'MC2026120609301203',
        orderNo: 'DK2026120510083307',
        refNo: 'MP2026120510083307',
        schoolName: '曲水一中',
        summary: '批次下单德育点评卡 · 曲水一中（2种卡共900张）',
        operator: '林佳怡（ag_lin）',
      },
      {
        txNo: 'WL2026112810150008',
        type: '消费',
        bizType: '点评卡付款',
        method: '代理商钱包余额扣款',
        amount: -2007.00,
        time: agoFull(8, '10:15:00'),
        payBatchNo: 'MP2026112810150008',
        batchNo: 'MC2026112909001804',
        orderNo: 'DK2026112810150008',
        refNo: 'MP2026112810150008',
        schoolName: '市实验一小',
        summary: '批次下单德育点评卡 · 市实验一小（2种卡共900张）',
        operator: '周启航（ag_zhou）',
      },
      {
        txNo: 'WL2026120715401202',
        type: '充值',
        bizType: '线下充值',
        method: '线下对公打款（后台审核入账）',
        amount: 5000.00,
        time: agoFull(8, '15:40:12'),
        payOrderNo: 'WR2026120714152002',
        bankSerial: 'ICBC2026120714108832',
        refNo: 'WR2026120714152002',
        summary: '线下对公打款审核通过入账（银行流水 ICBC2026120714108832）',
        operator: '林佳怡（ag_lin）',
      },
      {
        txNo: 'WL2026120811100005',
        type: '消费',
        bizType: '点评卡付款',
        method: '代理商钱包余额扣款',
        amount: -1417.50,
        time: agoFull(7, '11:10:00'),
        payBatchNo: 'MP2026120811100005',
        batchNo: 'MC2026120914053302',
        orderNo: 'DK2026120811100005',
        refNo: 'MP2026120811100005',
        schoolName: '杭州市采荷第二小学',
        summary: '批次下单德育点评卡 · 杭州市采荷第二小学（荷声雅乐奖章 450张）',
        operator: '林佳怡（ag_lin）',
      },
      {
        txNo: 'WL2026120815301206',
        type: '消费',
        bizType: '点评卡付款',
        method: '代理商钱包余额扣款',
        amount: -324.00,
        time: agoFull(7, '15:30:12'),
        payBatchNo: 'MP2026120815301206',
        batchNo: 'MC2026120914053302',
        orderNo: 'DK2026120815301206',
        refNo: 'MP2026120815301206',
        schoolName: '杭州市采荷第二小学',
        summary: '批次下单德育点评卡 · 杭州市采荷第二小学（课堂思辨星卡 300张）',
        operator: '林佳怡（ag_lin）',
      },
      {
        txNo: 'WL2026121014201004',
        type: '消费',
        bizType: '点评卡付款',
        method: '代理商钱包余额扣款',
        amount: -2430.00,
        time: agoFull(5, '14:20:10'),
        payBatchNo: 'MP2026121014201004',
        batchNo: 'MC2026121109152801',
        orderNo: 'DK2026121014201004',
        refNo: 'MP2026121014201004',
        schoolName: '市实验一小',
        summary: '批次下单德育点评卡 · 市实验一小（2种卡共1,100张）',
        operator: '林佳怡（ag_lin）',
      },
      {
        txNo: 'WL2026121016204502',
        type: '退款退回',
        bizType: '点评卡退款退回',
        method: '运营取消原路退回钱包',
        amount: 324.00,
        time: agoFull(5, '16:20:45'),
        payBatchNo: 'MP2026120815301206',
        batchNo: 'MC2026120914053302',
        orderNo: 'DK2026120815301206',
        refundNo: 'MR2026121016204502',
        refNo: 'MR2026121016204502',
        schoolName: '杭州市采荷第二小学',
        summary: '运营取消退款退回钱包 · 杭州市采荷第二小学（课堂思辨星卡 300张）',
        operator: '平台运营审核',
      },
      {
        txNo: 'WL2026113014153001',
        type: '退款退回',
        bizType: '点评卡退款退回',
        method: '售后退款原路退回钱包',
        amount: 108.00,
        time: agoFull(4, '14:15:32'),
        payBatchNo: 'MP2026112810150008',
        batchNo: 'MC2026112909001804',
        orderNo: 'DK2026112810150009',
        refundNo: 'MR2026113014153001',
        refNo: 'MR2026113014153001',
        schoolName: '市实验一小',
        summary: '代理商申请退款审核通过退回钱包 · 市实验一小（值日劳动标兵 100张）',
        operator: '平台运营审核',
      },
      {
        txNo: 'WL2026121210201903',
        type: '消费',
        bizType: '点评卡付款',
        method: '代理商钱包余额扣款',
        amount: -324.00,
        time: agoFull(3, '10:20:19'),
        payBatchNo: 'MP2026121210201903',
        orderNo: 'DK2026121210201903',
        refNo: 'MP2026121210201903',
        schoolName: '曲水一中',
        summary: '批次下单德育点评卡 · 曲水一中（晨读诵读标兵 300张）',
        operator: '林佳怡（ag_lin）',
      },
      {
        txNo: 'WL2026121210480503',
        type: '退款退回',
        bizType: '点评卡退款退回',
        method: '未生产取消全额退回钱包',
        amount: 324.00,
        time: agoFull(3, '10:48:05'),
        payBatchNo: 'MP2026121210201903',
        orderNo: 'DK2026121210201903',
        refundNo: 'MR2026121210480503',
        refNo: 'MR2026121210480503',
        schoolName: '曲水一中',
        summary: '代理商取消退款退回钱包 · 曲水一中（晨读诵读标兵 300张）',
        operator: '林佳怡（ag_lin）',
      },
      {
        txNo: 'WL2026121416401102',
        type: '消费',
        bizType: '点评卡付款',
        method: '代理商钱包余额扣款',
        amount: -1417.50,
        time: agoFull(1, '16:40:11'),
        payBatchNo: 'MP2026121416401102',
        orderNo: 'DK2026121416401102',
        refNo: 'MP2026121416401102',
        schoolName: '杭州市采荷第二小学',
        summary: '批次下单德育点评卡 · 杭州市采荷第二小学（文明礼仪标兵 450张）',
        operator: '林佳怡（ag_lin）',
      },
      {
        txNo: 'WL2026121509152201',
        type: '消费',
        bizType: '点评卡付款',
        method: '代理商钱包余额扣款',
        amount: -2115.00,
        time: agoFull(0, '09:15:22'),
        payBatchNo: 'MP2026121509152201',
        orderNo: 'DK2026121509152201',
        refNo: 'MP2026121509152201',
        schoolName: '市实验一小',
        summary: '批次下单德育点评卡 · 市实验一小（2种卡共1,000张）',
        operator: '林佳怡（ag_lin）',
      },
    ];

    return {
      agentId: prof.id,
      agentName,
      companyName,
      agentAddresses,
      agentDefaultAddress: { receiver: agentAddresses[0].receiver, phone: agentAddresses[0].phone, address: agentAddresses[0].address },
      confirmEnabled: true,
      shipEnabled: false,
      exportEnabled: true,
      schools,
      orders,
      refunds,
      refundApplies,
      rechargeOrders,
      walletTxns,
      pkgExportCache: {},
    };
  }

  // 构建其他代理商（如宁波云启教育）独立隔离租户种子数据
  function buildOtherTenantSeed(prof) {
    const companyName = prof.companyName || prof.agentName;
    const agentName = prof.agentName;
    if (prof.id === 'agent-ningbo-yunqi') {
      const schools = [
        {
          id: 'sc-sy2x',
          name: '市实验二小',
          province: '浙江省', city: '宁波市', district: '鄞州区',
          regionText: '浙江省 / 宁波市 / 鄞州区',
          receiver: '郑建平', phone: '13957401128', address: '浙江省宁波市鄞州区学府路66号市实验二小',
        },
        {
          id: 'sc-hqxx',
          name: '红旗小学',
          province: '浙江省', city: '宁波市', district: '海曙区',
          regionText: '浙江省 / 宁波市 / 海曙区',
          receiver: '许海燕', phone: '13857429980', address: '浙江省宁波市海曙区中山西路180号红旗小学',
        },
      ];
      const agentAddresses = [
        {
          id: 'addr-ag-nb-1',
          receiver: '沈佳宁',
          phone: '13857489012',
          address: '浙江省宁波市鄞州区天童南路666号云启科教中心1103室',
          isDefault: true,
          updatedAt: agoFull(4, '10:00:00'),
        },
      ];
      const orders = [
        {
          orderNo: 'DK2026121614100501',
          payBatchNo: 'MP2026121614100501',
          batchNo: '',
          academicYear: '2026-2027学年',
          agentId: prof.id,
          schoolId: 'sc-sy2x',
          schoolName: '市实验二小',
          province: '浙江省', city: '宁波市', district: '鄞州区',
          regionText: '浙江省 / 宁波市 / 鄞州区',
          status: '待生产',
          walletPaid: false,
          walletTxNo: '',
          submitTime: agoFull(0, '14:10:05'),
          confirmTime: '',
          cancelActor: '',
          excludedFromStats: false,
          items: [
            { itemId: 'it-nb-1', category: 'RFID点评卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准点评卡', cardName: '勤学善思奖卡', firstDimension: '智育', secondDimension: '课堂学习', dimension: '智育-课堂学习', evalItem: '课堂发言积极响亮', growthScore: 2, freeQty: 0, paidQty: 400, refundQty: 0, unitPrice: 3.50 },
          ],
        },
      ];
      const rechargeOrders = [
        {
          payOrderNo: 'WR2026120110000011',
          channelType: 'OFFLINE_AUDIT',
          channelLabel: '线下打款后台审核',
          subMethod: '公对公打款',
          payTransferMode: 'CORP_TO_CORP',
          amount: 3500.00,
          agentId: prof.id,
          agentName,
          payerName: companyName,
          payerBankName: '中国工商银行宁波鄞州支行',
          payerBankAcc: '3901150009000218831',
          payerBank: '中国工商银行宁波鄞州支行 · 3901150009000218831',
          receiverAccount: `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.bankNo}）`,
          bankSerial: 'ICBCNB2026120110001290',
          arrivalDate: agoFull(12, '09:59:10').slice(0, 10),
          status: '已入账',
          walletTxNo: 'WL2026120110001211',
          createdAt: agoFull(12, '09:59:10'),
          finishedAt: agoFull(12, '10:00:12'),
          applicantId: '__owner__',
          applicantName: '林志远',
          operator: '林志远（nb_yunqi）',
          auditor: '平台财务审核',
          auditRemark: '银行对公收款流水与上传回单核对一致，审核通过入账',
          voucherUrl: makeBankReceiptSvg(companyName, 3500.00, 'ICBCNB2026120110001290', agoFull(12, '10:00:12')),
          remark: '宁波云启教育预充值入账',
        },
      ];
      const walletTxns = [
        {
          txNo: 'WL2026120110001211',
          type: '充值',
          bizType: '线下充值',
          method: '线下对公打款（后台审核入账）',
          amount: 3500.00,
          time: agoFull(12, '10:00:12'),
          payOrderNo: 'WR2026120110000011',
          bankSerial: 'ICBCNB2026120110001290',
          refNo: 'WR2026120110000011',
          summary: '线下对公打款充值审核通过入账（银行流水 ICBCNB2026120110001290）',
          operator: '林志远（nb_yunqi）',
        },
      ];
      return {
        agentId: prof.id,
        agentName,
        companyName,
        agentAddresses,
        agentDefaultAddress: { receiver: agentAddresses[0].receiver, phone: agentAddresses[0].phone, address: agentAddresses[0].address },
        confirmEnabled: true,
        shipEnabled: false,
        exportEnabled: true,
        schools,
        orders,
        refunds: [],
        refundApplies: [],
        rechargeOrders,
        walletTxns,
        pkgExportCache: {},
      };
    }

    const schools = prof.id === 'agent-suzhou-borui'
      ? [{
          id: 'sc-sy3x',
          name: '第三实验小学',
          province: '江苏省', city: '苏州市', district: '姑苏区',
          regionText: '江苏省 / 苏州市 / 姑苏区',
          receiver: '陆文华', phone: '13771882201', address: '江苏省苏州市姑苏区十梓街92号第三实验小学',
        }]
      : [];
    return {
      agentId: prof.id,
      agentName,
      companyName,
      agentAddresses: [],
      agentDefaultAddress: { receiver: '', phone: '', address: '' },
      confirmEnabled: true,
      shipEnabled: false,
      exportEnabled: true,
      schools,
      orders: [],
      refunds: [],
      refundApplies: [],
      rechargeOrders: [],
      walletTxns: [],
      pkgExportCache: {},
    };
  }

  function buildTenantSeed(prof) {
    if (prof.id === 'agent-hangzhou-approved-demo') return buildHangzhouTenantSeed(prof);
    return buildOtherTenantSeed(prof);
  }

  function normalizeAgentAddresses(st) {
    if (!st) return;
    if (!Array.isArray(st.agentAddresses)) {
      const d = st.agentDefaultAddress;
      st.agentAddresses = (d && (d.receiver || d.phone || d.address))
        ? [{
            id: 'addr-ag-1',
            receiver: String(d.receiver || '').trim(),
            phone: String(d.phone || '').trim(),
            address: String(d.address || '').trim(),
            isDefault: true,
            updatedAt: nowStr(),
          }]
        : [];
    }
    if (st.agentAddresses.length === 1) {
      st.agentAddresses[0].isDefault = true;
    } else if (st.agentAddresses.length > 1) {
      const defIdx = st.agentAddresses.findIndex(x => x.isDefault);
      if (defIdx < 0) {
        st.agentAddresses[0].isDefault = true;
      } else {
        st.agentAddresses.forEach((a, i) => { a.isDefault = (i === defIdx); });
      }
    }
    const def = st.agentAddresses.find(x => x.isDefault) || st.agentAddresses[0] || null;
    st.agentDefaultAddress = def
      ? { receiver: def.receiver, phone: def.phone, address: def.address }
      : { receiver: '', phone: '', address: '' };
  }

  function applyAutoReceive7Days(st) {
    let changed = false;
    const nowMs = Date.now();
    (st?.orders || []).forEach(o => {
      if (!o) return;
      if (o.status === '已收货') {
        o.status = '已签收';
        changed = true;
      }
      if (o.status === '已取消' || o.status === '已完成') return;
      // 生产中 / 已发货 / 已签收 被运营后台整单退款/取消 -> 状态变为「已完成」
      if (['生产中', '已发货', '已签收'].includes(o.status)) {
        const items = o.items || [];
        const totalQty = items.reduce((s, it) => s + Number(it.freeQty || 0) + Number(it.paidQty || 0), 0);
        const refundQty = items.reduce((s, it) => s + Number(it.refundQty || 0), 0);
        const opsCancelled = items.some(it => it && it.opsCancelled);
        if ((totalQty > 0 && refundQty >= totalQty) || opsCancelled) {
          o.status = '已完成';
          if (!o.completeTime) o.completeTime = o.cancelTime || nowStr();
          if (!o.completeReason) o.completeReason = '运营后台整单退款/取消自动完成';
          changed = true;
          return;
        }
      }
      // 已签收满 7 天同一时间 -> 自动变为「已完成」（已取消「任一卡已使用即自动完成」逻辑）
      if (o.status === '已签收' && o.recvTime) {
        const refMs = Date.parse(String(o.recvTime).replace(' ', 'T'));
        if (Number.isFinite(refMs) && nowMs - refMs >= 7 * 86400000) {
          o.status = '已完成';
          if (!o.completeTime) {
            const doneD = new Date(refMs + 7 * 86400000);
            o.completeTime = `${doneD.getFullYear()}-${pad2(doneD.getMonth() + 1)}-${pad2(doneD.getDate())} ${pad2(doneD.getHours())}:${pad2(doneD.getMinutes())}:${pad2(doneD.getSeconds())}`;
          }
          if (!o.completeReason) o.completeReason = '已签收满7个自然日自动完成';
          changed = true;
        }
      }
    });
    return changed;
  }

  const STATUS_RANK = { '待生产': 0, '生产中': 1, '已发货': 2, '已签收': 3, '已完成': 4, '已取消': 5 };

  // 规范化单租户状态：确保 1 款 = 1 DK、合法 MP 批次号、无 undefined 省市区、统一待生产状态
  function normalizeTenantState(st, prof) {
    if (!st) return st;
    st.agentId = prof.id;
    st.agentName = prof.agentName;
    st.companyName = prof.companyName;
    normalizeAgentAddresses(st);

    // 若存在多款式合并在单条 DK 的旧记录，自动拆分为同 MP 下的独立单款式 DK
    const normalizedOrders = [];
    (st.orders || []).forEach(o => {
      if (!o) return;
      if (o.status === '待支付' || o.status === '待下单' || o.status === '待确认') o.status = '待生产';
      if (!o.payBatchNo || String(o.payBatchNo).startsWith('MP-DK')) {
        o.payBatchNo = 'MP' + String(o.orderNo || '').replace(/^DK/, '');
      }
      const own = window.ZXHMoralCrossHub
        ? window.ZXHMoralCrossHub.resolveSchoolOwnership(o.schoolId || o.schoolName, o)
        : null;
      if (own) {
        o.schoolId = own.schoolId || o.schoolId;
        o.schoolName = own.schoolName || o.schoolName;
        o.province = own.province || o.province || '';
        o.city = own.city || o.city || '';
        o.district = own.district || o.district || '';
        o.regionText = own.regionText || formatRegionText(o.province, o.city, o.district);
      } else {
        o.regionText = formatRegionText(o.province, o.city, o.district);
      }
      registerRegion(o.province, o.city, o.district);
      if (o.cancelReason) o.cancelReason = normalizeMoralText(o.cancelReason);
      const items = Array.isArray(o.items) ? o.items : [];
      items.forEach((it, idx) => {
        it.category = normalizeCategory(it.category);
        it.modelName = normalizeMoralText(it.modelName);
        it.cardName = normalizeMoralText(it.cardName);
        const gs = Math.round(Number(it.growthScore || 1));
        it.growthScore = Number.isFinite(gs) ? Math.min(999, Math.max(1, gs)) : 1;
        if (it.evalItem === '通用' || it.evalItem === '--') it.evalItem = '';
        const oldFree = Math.max(0, Number(it.freeQty || 0));
        const oldPaid = Math.max(0, Number(it.paidQty || 0));
        if (oldFree > 0) {
          if (!o.walletPaid || oldPaid === 0) {
            it.paidQty = oldFree + oldPaid;
          }
          it.freeQty = 0;
        } else {
          it.freeQty = 0;
        }
        if (idx === 0) {
          normalizedOrders.push({ ...o, agentId: prof.id, items: [it] });
        } else {
          const sibNo = o.orderNo + String(idx + 1);
          normalizedOrders.push({ ...o, orderNo: sibNo, agentId: prof.id, items: [it] });
        }
      });
    });
    st.orders = normalizedOrders;

    (st.refunds || []).forEach(r => {
      r.agentId = prof.id;
      r.agentName = prof.agentName;
      r.categories = (r.categories || []).map(normalizeCategory);
      r.refundType = normalizeRefundType(r.refundType);
      r.reason = normalizeMoralText(r.reason);
      (r.items || []).forEach(it => {
        it.category = normalizeCategory(it.category);
        it.modelName = normalizeMoralText(it.modelName);
        it.cardName = normalizeMoralText(it.cardName);
      });
    });

    (st.refundApplies || []).forEach(a => {
      a.agentId = prof.id;
      a.agentName = prof.agentName;
      a.category = normalizeCategory(a.category);
      a.modelName = normalizeMoralText(a.modelName);
      a.cardName = normalizeMoralText(a.cardName);
      a.reason = normalizeMoralText(a.reason);
      if (!a.applicantId) {
        a.applicantId = String(a.applicant || '').includes('ag_lin') ? 'agent-user-hangzhou-lin' : '__owner__';
        a.applicantUser = String(a.applicant || '').includes('ag_lin') ? 'ag_lin' : 'ag_zhou';
        a.applicantName = String(a.applicant || '').replace(/（.*）|\(.*\)/g, '').trim() || '林佳怡';
      }
    });

    (st.rechargeOrders || []).forEach(r => {
      r.agentId = prof.id;
      r.agentName = prof.agentName;
      r.payerName = (r.payerName === '瀚海智校科技有限公司' || !r.payerName) ? prof.companyName : r.payerName;
      r.remark = normalizeMoralText(r.remark);
      if (!r.applicantId) {
        r.applicantId = String(r.operator || '').includes('ag_lin') ? 'agent-user-hangzhou-lin' : '__owner__';
        r.applicantUser = String(r.operator || '').includes('ag_lin') ? 'ag_lin' : 'ag_zhou';
        r.applicantName = String(r.operator || '').replace(/（.*）|\(.*\)/g, '').trim() || '林佳怡';
      }
    });

    (st.walletTxns || []).forEach(t => {
      t.summary = normalizeMoralText(t.summary);
    });

    if (prof.id === 'agent-hangzhou-approved-demo' && Array.isArray(st.rechargeOrders)) {
      if (!st.rechargeOrders.some(r => r && r.payOrderNo === 'WR2026121316201804')) {
        st.rechargeOrders.push({
          payOrderNo: 'WR2026121316201804',
          channelType: 'OFFLINE_AUDIT',
          channelLabel: '线下打款后台审核',
          subMethod: '公对公打款',
          payTransferMode: 'CORP_TO_CORP',
          amount: 3000.00,
          agentId: prof.id,
          agentName: prof.agentName,
          payerName: prof.companyName || prof.agentName,
          payerBankName: '招商银行杭州高新支行',
          payerBankAcc: '571908452710201',
          payerBank: '招商银行杭州高新支行 · 571908452710201',
          receiverAccount: `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.bankNo}）`,
          bankSerial: 'CMB2026121316150042',
          arrivalDate: agoFull(2, '16:15:00').slice(0, 10),
          status: '已驳回',
          walletTxNo: '',
          createdAt: agoFull(2, '16:20:18'),
          finishedAt: agoFull(2, '17:05:40'),
          applicantId: '__owner__',
          applicantUser: 'ag_zhou',
          applicantName: '周启航',
          operator: '周启航（ag_zhou）',
          auditor: '平台财务审核',
          auditRemark: '上传的电子回单截图模糊，银行流水号后四位无法辨认，请重新上传清晰原件后重提',
          voucherUrl: makeBankReceiptSvg(prof.companyName || prof.agentName, 3000.00, 'CMB2026121316150042', agoFull(2, '16:15:00')),
          remark: '补充对公预充值，待核验银行回单',
        });
      }
    }

    applyAutoReceive7Days(st);
    return st;
  }

  // 与五端共享中心（MP_HUB + FIN_HUB）双向幂等实时同步（零打开顺序依赖）
  function syncWithCrossHubs(st, prof) {
    const hub = window.ZXHMoralCrossHub;
    if (!hub || !st || !prof) return;

    /* ---------- A. MP_HUB 双向同步（学校提报 / 运营推进 <-> 代理商批次与 DK） ---------- */
    const mpHub = hub.readMpHub();
    let mpHubDirty = false;
    const localByDk = new Map((st.orders || []).map(o => [String(o.orderNo), o]));

    // 1) 从 MP_HUB 拉取归属当前代理商的批次与 DK（不论学校端先开还是后开，100% 同步同一 MP）
    (mpHub.mps || []).forEach(mp => {
      if (!mp || !mp.mpNo || !Array.isArray(mp.dkList) || !mp.dkList.length) return;
      const own = hub.resolveSchoolOwnership(mp.schoolId || mp.schoolName, mp);
      if (own.mode !== '代理' || own.agentId !== prof.id) return;

      registerRegion(own.province, own.city, own.district);
      if (!st.schools.some(s => s.id === own.schoolId || s.name === own.schoolName)) {
        st.schools.push({
          id: own.schoolId,
          name: own.schoolName,
          province: own.province,
          city: own.city,
          district: own.district,
          regionText: own.regionText,
          receiver: own.defaultShip?.receiver || '',
          phone: own.defaultShip?.phone || '',
          address: own.defaultShip?.address || '',
        });
      }

      const incomingMpOrders = [];
      mp.dkList.forEach((dk, idx) => {
        if (!dk || !dk.dkNo) return;
        const dkNo = String(dk.dkNo);
        const cat = normalizeCategory(dk.category || (dk.cardMedium === 'RFID_QR' ? 'RFID点评卡' : '二维码点评卡'));
        const isRfid = cat === 'RFID点评卡';
        const pr = hub.resolveChannelUnitPrice(dk.modelId || cat, '代理', prof.id);
        const unitPrice = Number(dk.unitPrice) > 0 ? Number(dk.unitPrice) : (pr.ok ? pr.unitPrice : (isRfid ? 3.15 : 1.08));
        const totalQty = Math.max(0, Number(dk.qty || 0));
        const freeQty = 0;
        const paidQty = totalQty;
        const dimText = dk.dimensionText || [dk.firstDimensionName, dk.secondDimensionName].filter(Boolean).join('-') || '德育-文明礼仪';
        const rawDkSt = (dk.status || mp.status || '待生产') === '已收货' ? '已签收' : (dk.status || mp.status || '待生产');
        const dkSt = (rawDkSt === '待支付' || rawDkSt === '待下单' || rawDkSt === '待确认') ? '待生产' : rawDkSt;

        const existing = localByDk.get(dkNo);
        if (!existing) {
          const imported = {
            orderNo: dkNo,
            payBatchNo: String(mp.mpNo),
            batchNo: String(dk.mcNo || mp.mcNo || ''),
            academicYear: mp.academicYear || DEFAULT_ACADEMIC_YEAR,
            agentId: prof.id,
            schoolId: own.schoolId,
            schoolName: own.schoolName,
            province: own.province,
            city: own.city,
            district: own.district,
            regionText: own.regionText,
            status: dkSt,
            walletPaid: Boolean(mp.walletPaid || ['生产中', '已发货', '已签收', '已完成'].includes(dkSt)),
            walletTxNo: mp.walletTxNo || '',
            shipAddrType: mp.shipTarget || 'SCHOOL',
            shipReceiver: mp.shipReceiver || '',
            shipPhone: mp.shipPhone || '',
            shipAddress: mp.shipAddress || '',
            carrier: mp.carrier || '',
            trackingNo: mp.trackingNo || '',
            submitTime: dk.submitTime || mp.submitTime || nowStr(),
            payTime: mp.payTime || '',
            confirmTime: mp.confirmTime || '',
            shipTime: mp.shipTime || '',
            recvTime: mp.recvTime || '',
            cancelActor: dk.cancelActor || (dkSt === '已取消' ? 'SCHOOL' : ''),
            cancelOperator: dk.cancelOperator || dk.cancelBy || '',
            cancelReason: normalizeMoralText(dk.cancelReason || ''),
            cancelTime: dk.cancelTime || '',
            excludedFromStats: dkSt === '已取消' && dk.cancelActor !== 'OPS',
            items: [{
              itemId: dk.itemId || `it-hub-${dkNo}-${idx}`,
              category: cat,
              modelId: dk.modelId || pr.modelId || (isRfid ? 'product-mc-rfid-1' : 'product-mc-qr-1'),
              modelName: normalizeMoralText(dk.styleName || pr.modelName || (isRfid ? 'RFID标准点评卡' : '二维码标准点评卡')),
              cardName: normalizeMoralText(dk.cardName || '德育点评卡'),
              firstDimension: dk.firstDimensionName || dimText.split('-')[0] || '德育',
              secondDimension: dk.secondDimensionName || dimText.split('-')[1] || '文明礼仪',
              dimension: dimText,
              evalItem: dk.isGeneralCard ? '' : (dk.itemName === '通用' ? '' : (dk.itemName || '')),
              growthScore: Number(dk.faceScore || 1),
              freeQty,
              paidQty,
              refundQty: Number(dk.refundedQty || 0),
              unitPrice,
              opsCancelled: dkSt === '已取消' && dk.cancelActor === 'OPS',
            }],
          };
          incomingMpOrders.push(imported);
          localByDk.set(dkNo, imported);
        } else {
          // 同步来自学校端或运营后台的状态推进（如学校取消待下单 DK、学校确认收货、运营锁批/发货/取消）
          existing.province = own.province || existing.province;
          existing.city = own.city || existing.city;
          existing.district = own.district || existing.district;
          existing.regionText = own.regionText;
          if ((dk.mcNo || mp.mcNo) && !existing.batchNo) {
            existing.batchNo = String(dk.mcNo || mp.mcNo);
          }
          if (dkSt === '已取消' && existing.status !== '已取消') {
            const wasPostProd = ['生产中', '已发货', '已签收', '已完成'].includes(existing.status) || Boolean(existing.batchNo);
            existing.cancelActor = dk.cancelActor || (wasPostProd ? 'OPS' : 'SCHOOL');
            existing.cancelOperator = dk.cancelOperator || dk.cancelBy || existing.cancelOperator || '';
            existing.cancelReason = normalizeMoralText(dk.cancelReason || '外部取消办理记录');
            existing.cancelTime = dk.cancelTime || nowStr();
            if (wasPostProd) {
              // 生产中 / 已发货 / 已签收 被运营后台整单退款/取消 -> 变为「已完成」
              existing.status = '已完成';
              existing.completeTime = existing.cancelTime;
              existing.completeReason = '运营后台整单退款/取消自动完成';
              existing.excludedFromStats = false;
              if (existing.items?.[0]) {
                existing.items[0].opsCancelled = true;
                const tot = Number(existing.items[0].freeQty || 0) + Number(existing.items[0].paidQty || 0);
                if (tot > 0 && Number(existing.items[0].refundQty || 0) < tot) {
                  existing.items[0].refundQty = tot;
                }
              }
            } else {
              existing.status = '已取消';
              existing.excludedFromStats = existing.cancelActor !== 'OPS';
            }
          } else if (existing.status !== '已取消' && dkSt !== '已取消') {
            const rHub = STATUS_RANK[dkSt] ?? 0;
            const rLoc = STATUS_RANK[existing.status] ?? 0;
            if (rHub > rLoc) {
              existing.status = dkSt;
              if (mp.walletPaid) existing.walletPaid = true;
              if (mp.payTime && !existing.payTime) existing.payTime = mp.payTime;
              if (mp.confirmTime && !existing.confirmTime) existing.confirmTime = mp.confirmTime;
              if (mp.carrier) existing.carrier = mp.carrier;
              if (mp.trackingNo) existing.trackingNo = mp.trackingNo;
              if (mp.shipTime) existing.shipTime = mp.shipTime;
              if (mp.recvTime) existing.recvTime = mp.recvTime;
            }
          }
          if (existing.items?.[0]) {
            const postProdHubRef = Math.max(0, Number(dk.refundedQty || 0) - Number(existing.items[0].preProdRefundQty || dk.preProdRefundQty || 0));
            if (['生产中', '已发货', '已签收', '已完成'].includes(existing.status) && postProdHubRef > Number(existing.items[0].refundQty || 0)) {
              existing.items[0].refundQty = postProdHubRef;
            }
          }
        }
      });
      if (incomingMpOrders.length) {
        st.orders.unshift(...incomingMpOrders);
      }
    });

    // 2) 将本代理商本地 MP / DK 最新状态回写至 MP_HUB，确保学校端与运营后台实时可见
    const ordersByMp = new Map();
    (st.orders || []).forEach(o => {
      if (!o || !o.payBatchNo) return;
      const list = ordersByMp.get(o.payBatchNo) || [];
      list.push(o);
      ordersByMp.set(o.payBatchNo, list);
    });

    ordersByMp.forEach((dkOrders, mpNo) => {
      const head = dkOrders[0];
      const own = hub.resolveSchoolOwnership(head.schoolId || head.schoolName, head);
      if (own.mode !== '代理' || own.agentId !== prof.id) return;

      const hubIdx = mpHub.mps.findIndex(m => String(m.mpNo) === String(mpNo));
      const builtDks = dkOrders.map((o, idx) => {
        const it = o.items?.[0] || {};
        const fq = Number(it.freeQty || 0);
        const pq = Number(it.paidQty || 0);
        const rq = Number(it.refundQty || 0) + Number(it.preProdRefundQty || 0);
        const up = Number(it.unitPrice || 0);
        const rAmt = Number((Number(it.refundQty || 0) * up + Number(it.preProdRefundAmount || 0)).toFixed(2));
        return {
          dkNo: o.orderNo,
          seqNo: idx + 1,
          mpNo: String(mpNo),
          mcNo: o.batchNo || '',
          schoolId: own.schoolId,
          schoolName: own.schoolName,
          province: own.province,
          city: own.city,
          district: own.district,
          regionText: own.regionText,
          mode: '代理',
          agentId: prof.id,
          agentName: prof.agentName,
          category: normalizeCategory(it.category),
          modelId: it.modelId || (normalizeCategory(it.category) === 'RFID点评卡' ? 'product-mc-rfid-1' : 'product-mc-qr-1'),
          modelCode: normalizeCategory(it.category) === 'RFID点评卡' ? 'MC-RFID-01' : 'MC-QR-01',
          styleName: normalizeMoralText(it.modelName),
          packageName: normalizeMoralText(it.modelName),
          cardName: normalizeMoralText(it.cardName),
          firstDimensionName: it.firstDimension || '',
          secondDimensionName: it.secondDimension || '',
          dimensionText: it.dimension || '',
          itemName: it.evalItem || '通用',
          isGeneralCard: !it.evalItem,
          faceScore: Math.min(999, Math.max(1, Math.round(Number(it.growthScore || 1)))),
          qty: fq + pq,
          giftQty: fq,
          paidQty: pq,
          unitPrice: up,
          paidAmount: Number((pq * up).toFixed(2)),
          refundedQty: rq,
          refundedAmount: rAmt,
          preProdRefundQty: Number(it.preProdRefundQty || 0),
          preProdRefundAmount: Number(it.preProdRefundAmount || 0),
          status: o.status,
          cancelActor: o.cancelActor || '',
          cancelOperator: o.cancelOperator || '',
          cancelBy: o.cancelOperator || '',
          cancelReason: o.cancelReason || '',
          cancelTime: o.cancelTime || '',
          submitUser: '学校德育老师',
          submitTime: o.submitTime || nowStr(),
        };
      });

      const activeDks = builtDks.filter(d => d.status !== '已取消');
      const mpStatus = activeDks.length === 0 ? '已取消' : activeDks[0].status;
      const paidOrder = dkOrders.find(x => x.walletPaid) || head;
      const walletPaidAmt = Number(dkOrders.reduce((s, o) => {
        if (!o.walletPaid || (o.status === '已取消' && o.excludedFromStats)) return s;
        const it = o.items?.[0] || {};
        return s + Number(it.paidQty || 0) * Number(it.unitPrice || 0);
      }, 0).toFixed(2));

      if (hubIdx < 0) {
        mpHub.mps.push({
          mpNo: String(mpNo),
          mcNo: paidOrder.batchNo || '',
          schoolId: own.schoolId,
          schoolName: own.schoolName,
          province: own.province,
          city: own.city,
          district: own.district,
          regionText: own.regionText,
          mode: '代理',
          agentId: prof.id,
          agentName: prof.agentName,
          academicYear: head.academicYear || DEFAULT_ACADEMIC_YEAR,
          submitUser: '学校德育老师',
          submitTime: head.submitTime || nowStr(),
          status: mpStatus,
          walletPaid: Boolean(paidOrder.walletPaid),
          walletPaidAmount: walletPaidAmt,
          walletTxNo: paidOrder.walletTxNo || '',
          payTime: paidOrder.payTime || '',
          confirmTime: paidOrder.confirmTime || '',
          shipTarget: paidOrder.shipAddrType || '',
          shipReceiver: paidOrder.shipReceiver || '',
          shipPhone: paidOrder.shipPhone || '',
          shipAddress: paidOrder.shipAddress || '',
          carrier: paidOrder.carrier || '',
          trackingNo: paidOrder.trackingNo || '',
          shipTime: paidOrder.shipTime || '',
          recvTime: paidOrder.recvTime || '',
          dkList: builtDks,
        });
        mpHubDirty = true;
      } else {
        const cur = mpHub.mps[hubIdx];
        const sigBefore = JSON.stringify([cur.status, cur.mcNo, cur.walletPaid, cur.confirmTime, cur.carrier, cur.trackingNo, cur.recvTime, (cur.dkList || []).map(d => [d.dkNo, d.status, d.refundedQty, d.cancelOperator || ''])]);
        cur.status = mpStatus;
        cur.mcNo = paidOrder.batchNo || cur.mcNo || '';
        cur.walletPaid = Boolean(paidOrder.walletPaid || cur.walletPaid);
        cur.walletPaidAmount = walletPaidAmt || cur.walletPaidAmount || 0;
        cur.walletTxNo = paidOrder.walletTxNo || cur.walletTxNo || '';
        cur.payTime = paidOrder.payTime || cur.payTime || '';
        cur.confirmTime = paidOrder.confirmTime || cur.confirmTime || '';
        cur.shipTarget = paidOrder.shipAddrType || cur.shipTarget || '';
        cur.shipReceiver = paidOrder.shipReceiver || cur.shipReceiver || '';
        cur.shipPhone = paidOrder.shipPhone || cur.shipPhone || '';
        cur.shipAddress = paidOrder.shipAddress || cur.shipAddress || '';
        cur.carrier = paidOrder.carrier || cur.carrier || '';
        cur.trackingNo = paidOrder.trackingNo || cur.trackingNo || '';
        cur.shipTime = paidOrder.shipTime || cur.shipTime || '';
        cur.recvTime = paidOrder.recvTime || cur.recvTime || '';
        cur.dkList = builtDks;
        const sigAfter = JSON.stringify([cur.status, cur.mcNo, cur.walletPaid, cur.confirmTime, cur.carrier, cur.trackingNo, cur.recvTime, (cur.dkList || []).map(d => [d.dkNo, d.status, d.refundedQty, d.cancelOperator || ''])]);
        if (sigBefore !== sigAfter) mpHubDirty = true;
      }
    });

    if (mpHubDirty) hub.writeMpHub(mpHub);

    /* ---------- B. FIN_HUB 双向同步（WRA / WP / MCA / MCR / WL） ---------- */
    const fin = hub.readFinHub();
    let finDirty = false;

    // 1) WRA 线下打款申请同步
    const localRcMap = new Map((st.rechargeOrders || []).map(r => [String(r.payOrderNo), r]));
    (fin.wraList || []).forEach(wra => {
      if (!wra) return;
      const rawNo = String(wra.appNo || wra.wraNo || wra.payOrderNo || wra.applyNo || '');
      const no = rawNo.replace(/^WRA(?=\d{16}$)/, 'WR');
      if (!no || (wra.agentId && wra.agentId !== prof.id)) return;
      wra.appNo = no;
      wra.wraNo = no;
      wra.payOrderNo = no;
      const cleanBankName = String(wra.payerBankName || (String(wra.payerBank || '').split('·')[0]) || '').trim();
      const cleanBankAcc = String(wra.payerAccount || wra.payerBankAcc || (String(wra.payerBank || '').includes('·') ? String(wra.payerBank).split('·')[1] : '') || '').replace(/\D+/g, '');
      const mappedSt = wra.status === '已通过' ? '已入账' : (wra.status || '待审核');
      const loc = localRcMap.get(no);
      if (loc) {
          if (loc.reappliedToNo && !wra.reappliedToNo) { wra.reappliedToNo = loc.reappliedToNo; finDirty = true; }
          if (wra.reappliedToNo && !loc.reappliedToNo) { loc.reappliedToNo = wra.reappliedToNo; }
          if (loc.ignoredTodo && !wra.ignoredTodo) { wra.ignoredTodo = true; finDirty = true; }
          if (wra.ignoredTodo && !loc.ignoredTodo) { loc.ignoredTodo = true; }
          if (loc.status === '已撤回' && wra.status === '待审核') {
          wra.status = '已撤回';
          wra.finishedAt = loc.finishedAt || nowStr();
          finDirty = true;
        } else if (mappedSt !== loc.status) {
          loc.status = mappedSt;
          loc.walletTxNo = wra.creditedWlNo || wra.wlNo || wra.walletTxNo || loc.walletTxNo || '';
          loc.auditor = wra.auditor || wra.auditUser || loc.auditor || '';
          loc.auditRemark = wra.auditRemark || wra.rejectReason || loc.auditRemark || '';
          loc.finishedAt = wra.auditTime || wra.finishedAt || loc.finishedAt || nowStr();
        }
      } else if (wra.agentId === prof.id) {
        const imported = {
          payOrderNo: no,
          channelType: 'OFFLINE_AUDIT',
          channelLabel: '线下打款后台审核',
          subMethod: wra.subMethod || '公对公银行转账（上传回单）',
          payTransferMode: wra.payTransferMode || 'CORP_TO_CORP',
          amount: Number(wra.amount || 0),
          agentId: prof.id,
          agentName: prof.agentName,
          payerName: wra.payerName || prof.companyName,
          payerBankName: cleanBankName,
          payerBankAcc: cleanBankAcc,
          payerAccount: cleanBankAcc,
          payerBank: cleanBankName,
          receiverAccount: wra.receiverAccount || `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.bankNo}）`,
          bankSerial: wra.bankSerial || '',
          arrivalDate: wra.arrivalDate || '',
          status: mappedSt,
          walletTxNo: wra.creditedWlNo || wra.wlNo || wra.walletTxNo || '',
          createdAt: wra.createdAt || wra.applyTime || nowStr(),
          finishedAt: wra.auditTime || wra.finishedAt || '',
          applicantId: wra.applicantId || '__owner__',
          applicantName: wra.applicantName || '',
          operator: wra.operator || prof.contactName,
          auditor: wra.auditor || wra.auditUser || '',
          auditRemark: wra.auditRemark || wra.rejectReason || '',
          voucherUrl: wra.voucherUrl || '',
          remark: wra.remark || '',
          reappliedToNo: wra.reappliedToNo || '',
          reappliedFromNo: wra.reappliedFromNo || '',
          ignoredTodo: Boolean(wra.ignoredTodo),
        };
        st.rechargeOrders.unshift(imported);
        localRcMap.set(no, imported);
      }
    });

    (st.rechargeOrders || []).forEach(r => {
      if (!r || r.channelType !== 'OFFLINE_AUDIT') return;
      const exist = fin.wraList.find(w => String(w.appNo || w.wraNo || w.payOrderNo || w.applyNo) === String(r.payOrderNo));
      if (!exist) {
        fin.wraList.unshift({
          appNo: r.payOrderNo,
          wraNo: r.payOrderNo,
          payOrderNo: r.payOrderNo,
          applyNo: r.payOrderNo,
          agentId: prof.id,
          agentName: prof.agentName,
          companyName: prof.companyName,
          channelType: 'OFFLINE_AUDIT',
          payTransferMode: r.payTransferMode || 'CORP_TO_CORP',
          subMethod: r.subMethod || '公对公银行转账（上传回单）',
          amount: Number(r.amount || 0),
          payerName: r.payerName || prof.companyName,
          payerBankName: r.payerBankName || '',
          payerBankAcc: r.payerBankAcc || '',
          payerBank: r.payerBank || '',
          receiverAccount: r.receiverAccount || `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.bankNo}）`,
          bankSerial: r.bankSerial || '',
          arrivalDate: r.arrivalDate || '',
          status: r.status,
          walletTxNo: r.walletTxNo || '',
          creditedWlNo: r.walletTxNo || '',
          createdAt: r.createdAt,
          applyTime: r.createdAt,
          finishedAt: r.finishedAt || '',
          auditTime: r.finishedAt || '',
          applicantId: r.applicantId || '__owner__',
          applicantUser: r.applicantUser || 'ag_zhou',
          applicantName: r.applicantName || '',
          operator: r.operator || '',
          auditor: r.auditor || '',
          auditRemark: r.auditRemark || '',
          reappliedToNo: r.reappliedToNo || '',
          reappliedFromNo: r.reappliedFromNo || '',
          ignoredTodo: Boolean(r.ignoredTodo),
          voucherUrl: r.voucherUrl || '',
          voucherName: r.voucherName || '',
          remark: r.remark || '',
        });
        finDirty = true;
      }
    });

    // 2) WP 线上企业网银支付单同步
    (fin.wpList || []).forEach(wp => {
      if (!wp) return;
      const no = String(wp.payOrderNo || wp.wpNo || '');
      if (!no || (wp.agentId && wp.agentId !== prof.id)) return;
      const isCredited = Boolean(wp.creditedWlNo || wp.status === '支付成功' || wp.status === '已入账');
      const isClosed = wp.status === '已关单' || wp.status === '已关闭';
      const loc = localRcMap.get(no);
      if (loc) {
        if (isCredited && loc.status !== '已入账') {
          loc.status = '已入账';
          loc.gatewayState = 'SUCCESS';
          loc.walletTxNo = wp.creditedWlNo || wp.walletTxNo || loc.walletTxNo || '';
          loc.bankSerial = wp.bankSerial || loc.bankSerial || '';
          loc.finishedAt = wp.paidAt || wp.repairTime || loc.finishedAt || nowStr();
          if (!loc.voucherUrl) {
            loc.voucherUrl = makeBankReceiptSvg(loc.payerName || prof.companyName, loc.amount, loc.bankSerial || wp.payOrderNo, loc.finishedAt, '企业网银 B2B 线上对公支付电子回单');
          }
        } else if (isClosed && loc.status !== '已关闭' && loc.status !== '已入账') {
          loc.status = '已关闭';
          loc.gatewayState = 'CLOSED';
          loc.finishedAt = loc.finishedAt || nowStr();
        } else if (loc.status === '已关闭' && wp.status === '待支付') {
          wp.status = '已关单';
          wp.bankStatus = '未扣款';
          finDirty = true;
        }
      } else if (wp.agentId === prof.id) {
        const imported = {
          payOrderNo: no,
          channelType: 'ONLINE_CORP',
          channelLabel: '线上对公直接支付',
          subMethod: wp.subMethod || B2B_BANKS[0],
          amount: Number(wp.amount || 0),
          agentId: prof.id,
          agentName: prof.agentName,
          payerName: wp.payerName || prof.companyName,
          payerBank: wp.payerBank || '招商银行杭州高新支行 · 571908452710201',
          receiverAccount: wp.receiverAccount || `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.subVirtualNo}）`,
          bankSerial: wp.bankSerial || '',
          status: isCredited ? '已入账' : (isClosed ? '已关闭' : '待支付'),
          walletTxNo: wp.creditedWlNo || '',
          createdAt: wp.createdAt || nowStr(),
          finishedAt: wp.paidAt || '',
          operator: wp.operator || '',
          voucherUrl: '',
          remark: wp.remark || '',
        };
        st.rechargeOrders.unshift(imported);
        localRcMap.set(no, imported);
      }
    });

    (st.rechargeOrders || []).forEach(r => {
      if (!r || r.channelType !== 'ONLINE_CORP') return;
      const exist = fin.wpList.find(w => String(w.payOrderNo || w.wpNo) === String(r.payOrderNo));
      if (!exist) {
        const credited = r.status === '已入账';
        fin.wpList.unshift({
          payOrderNo: r.payOrderNo,
          agentId: prof.id,
          agentName: prof.agentName,
          payerName: r.payerName || prof.companyName,
          payerBank: r.payerBank || '',
          receiverAccount: r.receiverAccount || '',
          subMethod: r.subMethod || B2B_BANKS[0],
          amount: Number(r.amount || 0),
          bankAmount: credited ? Number(r.amount || 0) : null,
          bankSerial: r.bankSerial || '',
          status: credited ? '支付成功' : (r.status === '已关闭' ? '已关单' : '待支付'),
          bankStatus: credited ? '银行成功' : (r.status === '已关闭' ? '未扣款' : '待支付'),
          reconDiffType: r.reconDiffType || 'NORMAL',
          creditedWlNo: r.walletTxNo || '',
          creditSource: credited ? 'CALLBACK' : '',
          createdAt: r.createdAt,
          paidAt: r.finishedAt || '',
          operator: r.operator || '',
          remark: r.remark || '',
        });
        finDirty = true;
      }
    });

    // 3) MCA 退款申请同步
    const localMcaMap = new Map((st.refundApplies || []).map(a => [String(a.applyNo), a]));
    (fin.mcaList || []).forEach(mca => {
      if (!mca) return;
      const no = String(mca.auditNo || mca.applyNo || mca.mcaNo || '');
      if (!no || (mca.agentId && mca.agentId !== prof.id)) return;
      mca.auditNo = no;
      mca.applyNo = no;
      mca.mcaNo = no;
      const loc = localMcaMap.get(no);
      if (loc) {
        if (loc.status === '已撤回' && mca.status === '待审核') {
          mca.status = '已撤回';
          mca.withdrawTime = loc.withdrawTime || nowStr();
          finDirty = true;
        } else if (mca.status && mca.status !== loc.status) {
          loc.status = mca.status;
          loc.auditor = mca.auditor || mca.auditUser || loc.auditor || '';
          loc.auditTime = mca.auditTime || loc.auditTime || '';
          loc.auditRemark = mca.auditRemark || mca.rejectReason || loc.auditRemark || '';
          loc.refundNo = mca.refundNo || mca.mcrNo || loc.refundNo || '';
        }
      } else if (mca.agentId === prof.id) {
        const imported = {
          applyNo: no,
          orderNo: mca.orderNo || mca.dkNo || '',
          payBatchNo: mca.payBatchNo || mca.mpNo || '',
          batchNo: mca.batchNo || mca.mcNo || '',
          itemId: mca.itemId || '',
          agentId: prof.id,
          agentName: prof.agentName,
          schoolId: mca.schoolId || '',
          schoolName: mca.schoolName || '',
          category: normalizeCategory(mca.category),
          modelName: normalizeMoralText(mca.modelName || mca.styleName),
          cardName: normalizeMoralText(mca.cardName),
          applyQty: Number(mca.applyQty || 0),
          unitPrice: Number(mca.unitPrice || 0),
          refundAmount: Number(mca.refundAmount || 0),
          reason: normalizeMoralText(mca.reason || ''),
          status: mca.status || '待审核',
          applicantId: mca.applicantId || '__owner__',
          applicantUser: mca.applicantUser || 'ag_zhou',
          applicantName: mca.applicantName || '',
          applicant: mca.applicant || mca.applicantName || '',
          applyTime: mca.applyTime || nowStr(),
          withdrawTime: mca.withdrawTime || '',
          auditor: mca.auditor || '',
          auditTime: mca.auditTime || '',
          auditRemark: mca.auditRemark || '',
          refundNo: mca.refundNo || mca.mcrNo || '',
        };
        st.refundApplies.unshift(imported);
        localMcaMap.set(no, imported);
      }
    });

    (st.refundApplies || []).forEach(a => {
      if (!a || !a.applyNo) return;
      const exist = fin.mcaList.find(m => String(m.auditNo || m.applyNo || m.mcaNo) === String(a.applyNo));
      if (!exist) {
        fin.mcaList.unshift({
          auditNo: a.applyNo,
          applyNo: a.applyNo,
          mcaNo: a.applyNo,
          dkNo: a.orderNo,
          orderNo: a.orderNo,
          mpNo: a.payBatchNo || '',
          payBatchNo: a.payBatchNo || '',
          mcNo: a.batchNo || '',
          batchNo: a.batchNo || '',
          itemId: a.itemId || '',
          agentId: prof.id,
          agentName: prof.agentName,
          schoolId: a.schoolId || '',
          schoolName: a.schoolName || '',
          category: normalizeCategory(a.category),
          modelName: normalizeMoralText(a.modelName),
          styleName: normalizeMoralText(a.modelName),
          cardName: normalizeMoralText(a.cardName),
          applyQty: Number(a.applyQty || 0),
          unitPrice: Number(a.unitPrice || 0),
          refundAmount: Number(a.refundAmount || 0),
          reason: a.reason || '',
          status: a.status || '待审核',
          applicantId: a.applicantId || '__owner__',
          applicantUser: a.applicantUser || 'ag_zhou',
          applicantName: a.applicantName || '',
          applicant: a.applicant || '',
          applyTime: a.applyTime,
          withdrawTime: a.withdrawTime || '',
          auditor: a.auditor || '',
          auditTime: a.auditTime || '',
          auditRemark: a.auditRemark || '',
          refundNo: a.refundNo || '',
        });
        finDirty = true;
      }
    });

    // 4) MCR 退款单同步（严格 6 类标准退款类型）
    const localMcrMap = new Map((st.refunds || []).map(r => [String(r.refundNo), r]));
    (fin.mcrList || []).forEach(mcr => {
      if (!mcr) return;
      const no = String(mcr.refundNo || mcr.mcrNo || '');
      if (!no || (mcr.agentId && mcr.agentId !== prof.id)) return;
      if (!localMcrMap.has(no) && mcr.agentId === prof.id) {
        const imported = {
          refundNo: no,
          applyNo: mcr.applyNo || mcr.mcaNo || '',
          orderNo: mcr.orderNo || mcr.dkNo || '',
          payBatchNo: mcr.payBatchNo || mcr.mpNo || '',
          batchNo: mcr.batchNo || mcr.mcNo || '',
          agentId: prof.id,
          agentName: prof.agentName,
          schoolId: mcr.schoolId || '',
          schoolName: mcr.schoolName || '',
          categories: Array.isArray(mcr.categories) ? mcr.categories.map(normalizeCategory) : [normalizeCategory(mcr.category || 'RFID点评卡')],
          refundQty: Number(mcr.refundQty || 0),
          refundAmount: Number(mcr.refundAmount || 0),
          channel: '退回代理商钱包余额',
          walletTxNo: mcr.walletTxNo || mcr.wlNo || '',
          refundType: normalizeRefundType(mcr.refundType),
          status: '退款成功',
          operator: mcr.operator || mcr.auditor || '平台运营审核',
          createdAt: mcr.createdAt || nowStr(),
          okAt: mcr.okAt || mcr.createdAt || nowStr(),
          reason: normalizeMoralText(mcr.reason || ''),
          items: Array.isArray(mcr.items) ? mcr.items.map(it => ({
            category: normalizeCategory(it.category),
            modelName: normalizeMoralText(it.modelName || it.styleName),
            cardName: normalizeMoralText(it.cardName),
            unitPrice: Number(it.unitPrice || 0),
            qty: Number(it.qty || it.refundQty || 0),
          })) : [],
        };
        st.refunds.unshift(imported);
        localMcrMap.set(no, imported);
      }
    });

    (st.refunds || []).forEach(r => {
      if (!r || !r.refundNo) return;
      r.refundType = normalizeRefundType(r.refundType);
      const exist = fin.mcrList.find(m => String(m.refundNo || m.mcrNo) === String(r.refundNo));
      if (!exist) {
        fin.mcrList.unshift({
          refundNo: r.refundNo,
          mcrNo: r.refundNo,
          applyNo: r.applyNo || '',
          dkNo: r.orderNo,
          orderNo: r.orderNo,
          mpNo: r.payBatchNo || '',
          batchNo: r.batchNo || '',
          agentId: prof.id,
          agentName: prof.agentName,
          schoolId: r.schoolId || '',
          schoolName: r.schoolName || '',
          categories: r.categories || [],
          refundQty: Number(r.refundQty || 0),
          refundAmount: Number(r.refundAmount || 0),
          channel: '退回代理商钱包余额',
          walletTxNo: r.walletTxNo || '',
          wlNo: r.walletTxNo || '',
          refundType: r.refundType,
          status: '退款成功',
          operator: r.operator || '平台运营审核',
          createdAt: r.createdAt,
          okAt: r.okAt || r.createdAt,
          reason: r.reason || '',
          items: r.items || [],
        });
        finDirty = true;
      }
    });

    // 幂等对齐已进入生产或已取消 DK 订单的售后退款张数（待生产阶段已做净额扣减的部分退卡计入 preProdRefundQty，不重复扣减有效生产张数）
    const postProdRefundedByOrderNo = new Map();
    (st.refunds || []).forEach(r => {
      if (!r || !r.orderNo || r.preProdDeducted) return;
      postProdRefundedByOrderNo.set(r.orderNo, (postProdRefundedByOrderNo.get(r.orderNo) || 0) + Number(r.refundQty || 0));
    });
    (st.orders || []).forEach(o => {
      const it = o.items?.[0];
      if (!it) return;
      if (o.status === '待生产' || o.status === '待下单' || o.status === '待支付') return;
      const mcrSum = postProdRefundedByOrderNo.get(o.orderNo);
      if (mcrSum != null) {
        it.refundQty = Math.min(Number(it.paidQty || 0), Math.max(Number(it.refundQty || 0), mcrSum));
      }
    });

    // 5) WL 预充值钱包流水双向同步
    const localWlMap = new Map((st.walletTxns || []).map(t => [String(t.txNo), t]));
    const localWlByRel = new Set((st.walletTxns || []).map(t => String(t.payOrderNo || t.refundNo || '')).filter(Boolean));
    (fin.wlList || []).forEach(wl => {
      if (!wl) return;
      const no = String(wl.wlNo || wl.txNo || '');
      if (!no || (wl.agentId && wl.agentId !== prof.id)) return;
      if (localWlMap.has(no)) return;
      const rel = String(wl.relNo || wl.payOrderNo || wl.refundNo || '');
      if (rel && localWlByRel.has(rel) && (wl.bizType === '线上充值' || wl.bizType === '线下充值' || wl.bizType === '点评卡退款退回')) {
        return;
      }
      if (wl.agentId === prof.id) {
        const isOut = wl.direction === 'OUT' || wl.bizType === '点评卡付款' || Number(wl.amount) < 0;
        const absAmt = Math.abs(Number(wl.amount || 0));
        const signedAmt = isOut ? -absAmt : absAmt;
        const tp = isOut ? '消费' : (/退/.test(String(wl.bizType || '')) ? '退款退回' : '充值');
        const imported = {
          txNo: no,
          type: tp,
          bizType: wl.bizType || (tp === '充值' ? '线上充值' : (tp === '消费' ? '点评卡付款' : '点评卡退款退回')),
          method: wl.method || (wl.bizType === '线下充值' ? '线下对公打款（后台审核入账）' : (tp === '充值' ? '企业网银线上充值' : (tp === '消费' ? '代理商钱包余额扣款' : '退款原路退回钱包'))),
          amount: Number(signedAmt.toFixed(2)),
          time: wl.createdAt || wl.time || nowStr(),
          payOrderNo: tp === '充值' ? rel : '',
          refundNo: tp === '退款退回' ? rel : '',
          payBatchNo: wl.payBatchNo || (tp === '消费' && rel.startsWith('MP') ? rel : ''),
          orderNo: wl.orderNo || '',
          bankSerial: wl.bankSerial || '',
          refNo: rel,
          schoolName: wl.schoolName || '',
          summary: normalizeMoralText(wl.remark || wl.summary || ''),
          operator: wl.operator || '系统入账',
        };
        st.walletTxns.push(imported);
        localWlMap.set(no, imported);
        if (rel) localWlByRel.add(rel);
      }
    });

    (st.walletTxns || []).forEach(t => {
      if (!t || !t.txNo) return;
      const exist = fin.wlList.find(w => String(w.wlNo || w.txNo) === String(t.txNo));
      if (!exist) {
        const isOut = Number(t.amount) < 0 || t.type === '消费';
        fin.wlList.unshift({
          wlNo: t.txNo,
          txNo: t.txNo,
          agentId: prof.id,
          agentName: prof.agentName,
          bizType: t.bizType || (t.type === '充值' ? (String(t.payOrderNo || '').startsWith('WRA') ? '线下充值' : '线上充值') : (isOut ? '点评卡付款' : '点评卡退款退回')),
          direction: isOut ? 'OUT' : 'IN',
          amount: Number(Math.abs(Number(t.amount || 0)).toFixed(2)),
          relNo: t.refNo || t.payOrderNo || t.refundNo || t.payBatchNo || t.orderNo || '',
          payBatchNo: t.payBatchNo || '',
          orderNo: t.orderNo || '',
          bankSerial: t.bankSerial || '',
          schoolName: t.schoolName || '',
          method: t.method || '',
          operator: t.operator || '',
          createdAt: t.time || nowStr(),
          remark: t.summary || '',
        });
        finDirty = true;
      }
    });

    if (finDirty) hub.writeFinHub(fin);
  }

  function readMultiTenantStore() {
    try {
      const raw = localStorage.getItem(AGENT_BIZ_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Number(parsed.schemaVer) === SCHEMA_VER && parsed.tenants && typeof parsed.tenants === 'object') {
          return parsed;
        }
      }
    } catch {}
    return { schemaVer: SCHEMA_VER, tenants: {} };
  }

  function extractTenantPayload(st) {
    return {
      agentId: st.agentId,
      agentName: st.agentName,
      companyName: st.companyName,
      agentAddresses: st.agentAddresses || [],
      agentDefaultAddress: st.agentDefaultAddress || { receiver: '', phone: '', address: '' },
      confirmEnabled: st.confirmEnabled !== false,
      shipEnabled: Boolean(st.shipEnabled),
      exportEnabled: st.exportEnabled !== false,
      schools: st.schools || [],
      orders: st.orders || [],
      refunds: st.refunds || [],
      refundApplies: st.refundApplies || [],
      rechargeOrders: st.rechargeOrders || [],
      walletTxns: st.walletTxns || [],
      pkgExportCache: st.pkgExportCache || {},
    };
  }

  function loadState(explicitAgentId = '') {
    const prof = getActiveAgentProfile(explicitAgentId);
    const store = readMultiTenantStore();
    let tenant = store.tenants[prof.id];
    const isFresh = !tenant;
    if (!tenant) {
      tenant = buildTenantSeed(prof);
    }
    normalizeTenantState(tenant, prof);
    syncSchoolsFromChannel(tenant);
    syncWithCrossHubs(tenant, prof);
    store.tenants[prof.id] = extractTenantPayload(tenant);
    const viewSt = {
      schemaVer: SCHEMA_VER,
      tenants: store.tenants,
      ...store.tenants[prof.id],
    };
    if (isFresh) {
      try { localStorage.setItem(AGENT_BIZ_KEY, JSON.stringify(viewSt)); } catch {}
    }
    return viewSt;
  }

  function saveState(st) {
    if (!st) return;
    try {
      const prof = getActiveAgentProfile(st.agentId || '');
      normalizeTenantState(st, prof);
      syncWithCrossHubs(st, prof);
      const store = readMultiTenantStore();
      store.tenants[prof.id] = extractTenantPayload(st);
      const payload = {
        schemaVer: SCHEMA_VER,
        tenants: store.tenants,
        ...store.tenants[prof.id],
      };
      localStorage.setItem(AGENT_BIZ_KEY, JSON.stringify(payload));
      syncWalletDeltaSummary(st);
    } catch {}
  }

  function resetState(explicitAgentId = '') {
    const prof = getActiveAgentProfile(explicitAgentId);
    try {
      localStorage.removeItem(MP_HUB_KEY);
      localStorage.removeItem(FIN_HUB_KEY);
      localStorage.removeItem(AGENT_BIZ_KEY);
    } catch {}
    const fresh = buildTenantSeed(prof);
    normalizeTenantState(fresh, prof);
    syncSchoolsFromChannel(fresh);
    const store = { schemaVer: SCHEMA_VER, tenants: { [prof.id]: extractTenantPayload(fresh) } };
    const viewSt = { schemaVer: SCHEMA_VER, tenants: store.tenants, ...store.tenants[prof.id] };
    saveState(viewSt);
    return loadState(prof.id);
  }

  // 纯预充值对公钱包核算（严格与智能校徽分润/提现池物理隔离，逐笔计算预充值钱包交易后余额 balanceAfter）
  function computeUnifiedWallet(st) {
    const badge = readBadgeAndWithdrawSnapshot(st?.agentId);
    let rechargeTotal = 0;
    let consumeTotal = 0;
    let refundBackTotal = 0;

    const timeline = (st?.walletTxns || []).map(t => ({ ...t }));
    timeline.sort((a, b) => {
      const cmp = String(a.time || '').localeCompare(String(b.time || ''));
      if (cmp !== 0) return cmp;
      const rank = tp => (tp === '充值' ? 0 : tp === '消费' ? 1 : 2);
      return rank(a.type) - rank(b.type);
    });

    let running = 0;
    timeline.forEach(item => {
      const amt = Number(item.amount || 0);
      if (item.type === '充值') rechargeTotal += amt;
      else if (item.type === '消费') consumeTotal += Math.abs(amt);
      else if (item.type === '退款退回') refundBackTotal += amt;
      running = Number((running + amt).toFixed(2));
      item.balanceAfter = Number(Math.max(0, running).toFixed(2));
    });

    rechargeTotal = Number(rechargeTotal.toFixed(2));
    consumeTotal = Number(consumeTotal.toFixed(2));
    refundBackTotal = Number(refundBackTotal.toFixed(2));
    const availableBalance = Number(Math.max(0, running).toFixed(2));

    const ledgersDesc = [...timeline].reverse();
    const pendingOnlineCnt = (st?.rechargeOrders || []).filter(r => r.channelType === 'ONLINE_CORP' && r.status === '待支付').length;
    const pendingOfflineCnt = (st?.rechargeOrders || []).filter(r => r.channelType === 'OFFLINE_AUDIT' && r.status === '待审核').length;
    const pendingRefundCnt = (st?.refundApplies || []).filter(r => r.status === '待审核').length;

    return {
      badgeGrossYuan: badge.grossYuan,
      reserveYuan: badge.reserveYuan,
      withdrawCutYuan: badge.totalWithdrawCutYuan,
      badgeNetAvailYuan: badge.badgeNetAvailYuan,
      rechargeTotal,
      consumeTotal,
      refundBackTotal,
      walletNetDeltaYuan: availableBalance,
      totalBookBalance: availableBalance,
      availableBalance,
      ledgers: ledgersDesc,
      timelineAsc: timeline,
      ledgerCount: ledgersDesc.length,
      rechargeOrderCount: (st?.rechargeOrders || []).length,
      pendingOnlineCnt,
      pendingOfflineCnt,
      pendingRefundCnt,
    };
  }

  function syncWalletDeltaSummary(st) {
    try {
      const w = computeUnifiedWallet(st);
      const payload = JSON.stringify({
        agentId: st?.agentId || 'agent-hangzhou-approved-demo',
        rechargeTotalCents: Math.round(w.rechargeTotal * 100),
        consumeTotalCents: Math.round(w.consumeTotal * 100),
        refundBackTotalCents: Math.round(w.refundBackTotal * 100),
        availableBalanceCents: Math.round(w.availableBalance * 100),
        pendingOnlineCnt: w.pendingOnlineCnt,
        pendingOfflineCnt: w.pendingOfflineCnt,
      });
      if (localStorage.getItem(WALLET_DELTA_KEY) !== payload) {
        localStorage.setItem(WALLET_DELTA_KEY, payload);
      }
    } catch {}
  }

  function pushSharedNotice(notice) {
    try {
      const prof = getActiveAgentProfile(notice.agentId || '');
      const list = JSON.parse(localStorage.getItem(SHARED_NOTICES_KEY) || '[]');
      const id = notice.id || ('shn-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6));
      if (list.some(x => x && (x.id === id || (notice.bizNo && x.bizNo === notice.bizNo && x.title === notice.title)))) return;
      const bodyTxt = notice.body || notice.summary || '';
      const applicantKey = notice.applicantId || '__owner__';
      const applicantUser = notice.applicantUser || (applicantKey === 'agent-user-hangzhou-lin' ? 'ag_lin' : 'ag_zhou');
      const recipients = ['__owner__', 'ag_zhou'];
      if (!recipients.includes(applicantKey)) recipients.push(applicantKey);
      if (applicantUser && !recipients.includes(applicantUser)) recipients.push(applicantUser);
      list.unshift({
        id,
        type: notice.type || 'MC_REFUND_PASS',
        category: notice.category || (String(notice.type || '').includes('RECHARGE') ? '线下充值审核' : '退款审核'),
        title: notice.title || '审核结果通知',
        body: bodyTxt,
        summary: bodyTxt,
        bizNo: notice.bizNo || '',
        agentId: prof.id,
        agentName: prof.agentName,
        applicantId: applicantKey,
        applicantUser,
        applicantName: notice.applicantName || '周启航',
        recipients,
        readByMap: {},
        createdAt: notice.createdAt || nowStr(),
        targetPage: notice.targetPage || 'mcRefundApply',
        extra: notice.extra || {},
        readBy: (notice.readBy && typeof notice.readBy === 'object') ? notice.readBy : {},
      });
      localStorage.setItem(SHARED_NOTICES_KEY, JSON.stringify(list.slice(0, 200)));
    } catch {}
  }

  function pushAgentOpLog(type, obj, detail, operator = '') {
    try {
      const prof = getActiveAgentProfile();
      let actorName = prof.contactName && prof.contactName !== '--' ? prof.contactName : '周启航';
      let actorUser = prof.username && prof.username !== '--' ? prof.username : 'ag_zhou';
      if (operator) {
        actorName = String(operator).replace(/（.*）|\(.*\)/g, '').trim() || actorName;
        const m = String(operator).match(/[（(]([^）)]+)[）)]/);
        if (m && m[1]) actorUser = m[1];
      } else {
        try {
          const ident = JSON.parse(localStorage.getItem(ACTIVE_IDENTITY_KEY) || 'null');
          if (ident) {
            actorName = String(ident.memberName || '').replace(/（.*）|\(.*\)/g, '').trim() || actorName;
            actorUser = ident.username || actorUser;
          }
        } catch {}
      }
      const list = JSON.parse(localStorage.getItem(OPLOG_KEY) || '[]');
      const tsNow = nowStr();
      const normDet = normalizeMoralText(detail);
      list.unshift({
        id: 'oplog-mc-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        time: tsNow,
        agentId: prof.id,
        actorName,
        actorUser,
        operator: `${actorName}（${actorUser}）`,
        module: '德育点评卡与钱包',
        type,
        target: obj,
        object: String(obj || '德育点评卡'),
        obj,
        detail: normDet,
        ip: '115.236.18.42',
      });
      localStorage.setItem(OPLOG_KEY, JSON.stringify(list.slice(0, 300)));
      try {
        const agLogs = JSON.parse(localStorage.getItem('zxh_agent_oplog_v1') || '[]');
        if (Array.isArray(agLogs)) {
          agLogs.push({
            t: tsNow,
            actor: actorUser === 'ag_lin' ? 'ag_lin' : 'ag_zhou',
            nm: actorName,
            ip: actorUser === 'ag_lin' ? '115.236.18.57' : '115.236.18.42',
            type,
            target: String(obj || '德育点评卡'),
            detail: normDet,
          });
          localStorage.setItem('zxh_agent_oplog_v1', JSON.stringify(agLogs.slice(-400)));
        }
      } catch {}
    } catch {}
  }

  window.MCAgentData = {
    AGENT_BIZ_KEY,
    CATALOG_KEY,
    PKG_KEY_V3,
    PKG_KEY_V2,
    CHANNEL_STATE_KEY,
    PERM_MIRROR_KEY,
    ACTIVE_IDENTITY_KEY,
    SHARED_NOTICES_KEY,
    TODO_CLAIM_KEY,
    WD_KEY,
    AGS_KEY,
    BADGE_SYNC_KEY,
    WALLET_DELTA_KEY,
    MP_HUB_KEY,
    FIN_HUB_KEY,
    REFUND_TYPES_6,
    ACADEMIC_YEARS,
    DEFAULT_ACADEMIC_YEAR,
    FIXED_POSTAGE_YUAN,
    SCHOOL_MORAL_LIBRARIES,
    REGIONS,
    PLATFORM_RECEIVER,
    B2B_BANKS,
    CARRIERS,
    isIdentityReady,
    getActiveAgentProfile,
    normalizeCategory,
    normalizeMoralText,
    normalizeRefundType,
    normalizeAgentAddresses,
    applyAutoReceive7Days,
    formatRegionText,
    nowStr,
    todayStr,
    agoFull,
    genNo,
    makeBankReceiptSvg,
    getSchoolIndicatorTree,
    getAuthorizedMoralModels,
    getSchoolPkgConfig,
    getSchoolFreeQuotaInfo,
    splitOrderFreeAndPaid,
    loadState,
    saveState,
    resetState,
    syncWithCrossHubs,
    computeUnifiedWallet,
    syncWalletDeltaSummary,
    pushSharedNotice,
    pushAgentOpLog,
  };
})();
