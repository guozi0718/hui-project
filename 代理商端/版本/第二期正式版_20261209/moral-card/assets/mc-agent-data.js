(() => {
  'use strict';

  // 代理商端二期：德育积分卡（全面对齐运营后台德育积分卡一级菜单逻辑，仅展示当前代理商数据，不展示所属代理商/运营模式冗余字段）+ 统一钱包管理数据层
  const AGENT_BIZ_KEY = 'zxh_phase2_agent_moral_wallet_v4';
  const SCHEMA_VER = 4;
  const CATALOG_KEY = 'zxh_phase2_moral_card_catalog_v1';
  const PKG_KEY_V3 = 'zxh_phase2_moral_card_packages_v3';
  const PKG_KEY_V2 = 'zxh_phase2_moral_card_packages_v2';
  const CHANNEL_STATE_KEY = 'zxh-channel-ops-proto-v1';
  const OPLOG_KEY = 'zxh-unified-oplog-agent';
  const WD_KEY = 'zxh_agent_withdraw_v1';
  const AGS_KEY = 'zxh_agent_settle_v1';
  const WALLET_DELTA_KEY = 'zxh_phase2_wallet_net_delta_v4';
  const BADGE_SYNC_KEY = 'zxh_phase2_badge_settle_snapshot_v1';

  const DEFAULT_BADGE_GROSS_YUAN = 26745.00;
  const DEFAULT_BADGE_RESERVE_YUAN = 2000.00;
  const FIXED_POSTAGE_YUAN = 15.00;
  const ACADEMIC_YEARS = ['2026-2027学年', '2025-2026学年', '2024-2025学年'];
  const DEFAULT_ACADEMIC_YEAR = '2026-2027学年';

  // 各合作学校独立的「德育评价」两级指标库（一级维度 -> 二级维度 -> 指定点评项列表，对齐学校端德育评价指标树）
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
    'sc-bj2x': [
      {
        id: 'bj-d1-char',
        name: '阳光品格',
        children: [
          { id: 'bj-d2-char-honest', name: '诚信友善', items: ['诚实守约言行一致', '友爱互助温暖同伴', '主动归还遗失物品'] },
          { id: 'bj-d2-char-manner', name: '礼仪风范', items: ['师生问好主动热情', '集会升旗庄重肃立', '走廊慢步轻声右行'] },
        ],
      },
      {
        id: 'bj-d1-study',
        name: '智慧学堂',
        children: [
          { id: 'bj-d2-study-think', name: '善思好问', items: ['课堂深度提问发言', '合作探究积极领航', '错题整理认真扎实'] },
          { id: 'bj-d2-study-tech', name: '数字科创', items: ['人工智能编程实践', '机器人社团竞赛佳绩', '科学观察记录详实'] },
          { id: 'bj-d2-study-book', name: '书香浸润', items: ['整本书阅读打卡满星', '午间静读专注投入'] },
        ],
      },
      {
        id: 'bj-d1-sport',
        name: '活力体魄',
        children: [
          { id: 'bj-d2-sport-run', name: '阳光体锻', items: ['跳绳达标晋级之星', '校园足球拼搏协作', '队列跑操步伐铿锵'] },
          { id: 'bj-d2-sport-eye', name: '健康习惯', items: ['护眼爱眼动作标准', '桌面抽屉收纳整洁'] },
        ],
      },
      {
        id: 'bj-d1-art',
        name: '艺术审美',
        children: [
          { id: 'bj-d2-art-vocal', name: '声乐器乐', items: ['童声合唱表现优异', '器乐展演自信大方'] },
          { id: 'bj-d2-art-ink', name: '书画创意', items: ['硬笔软笔书法佳作', '校园文创设计入选'] },
        ],
      },
      {
        id: 'bj-d1-labor',
        name: '劳动实践',
        children: [
          { id: 'bj-d2-labor-duty', name: '岗位值日', items: ['包干区保洁一尘不染', '黑板讲台整理示范'] },
          { id: 'bj-d2-labor-green', name: '生态环保', items: ['垃圾分类督导先锋', '班级绿植悉心养护'] },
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
          { id: 'ch-d2-intel-poem', name: '经典诵读', items: ['荷韵晨诵领读之星', '古诗文考级通关达人'] },
        ],
      },
      {
        id: 'ch-d1-pe',
        name: '荷健体育',
        children: [
          { id: 'ch-d2-pe-fit', name: '健体拼搏', items: ['阳光体育达标模范', '校运会赛场争光'] },
          { id: 'ch-d2-pe-care', name: '身心健康', items: ['两操一课规范标兵', '规律作息阳光自信'] },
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
    if (name.includes('滨江')) return SCHOOL_MORAL_LIBRARIES['sc-bj2x'];
    return SCHOOL_MORAL_LIBRARIES['sc-sy1x'];
  }

  const REGIONS = {
    '浙江省': {
      '杭州市': ['上城区', '滨江区', '拱墅区', '西湖区'],
    },
  };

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
    const d = new Date();
    const ts = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
    const min = Math.pow(10, randDigits - 1);
    const max = Math.pow(10, randDigits) - 1;
    const rnd = String(Math.floor(min + Math.random() * (max - min)));
    return `${prefix}${ts}${rnd}`;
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

  // 读取运营后台当前代理商已授权的德育积分卡产品及渠道拿货价
  function getAuthorizedMoralModels() {
    let cat = null;
    try { cat = JSON.parse(localStorage.getItem(CATALOG_KEY) || 'null'); } catch {}
    const fallback = [
      { id: 'product-mc-rfid-1', productType: '德育积分卡类', modelCode: 'MC-RFID-01', modelName: 'RFID标准积分卡', category: 'RFID积分卡', supplyPrice: 3.50, maxPrice: 10.00, status: '启用' },
      { id: 'product-mc-qr-1', productType: '德育积分卡类', modelCode: 'MC-QR-01', modelName: '二维码标准积分卡', category: '二维码积分卡', supplyPrice: 1.20, maxPrice: 5.00, status: '启用' },
    ];
    let discount = 0.90;
    let list = fallback;
    if (cat && Array.isArray(cat.products)) {
      const moral = cat.products.filter(p => p.productType === '德育积分卡类' || ['RFID积分卡', '二维码积分卡'].includes(p.category));
      if (moral.length) list = moral;
      const ag = (cat.agents || []).find(a => a.id === 'agent-hangzhou-approved-demo') || (cat.agents || [])[0];
      if (ag) {
        const lv = (cat.levels || []).find(l => l.id === ag.levelId);
        const coef = lv?.supplyPriceCoefficient ?? ag.supplyPriceCoefficient;
        if (Number.isFinite(Number(coef)) && Number(coef) > 0) discount = Number(coef);
        if (Array.isArray(ag.authorizedProductIds) && ag.authorizedProductIds.length) {
          const authSet = new Set(ag.authorizedProductIds);
          const filtered = list.filter(p => authSet.has(p.id));
          if (filtered.length) list = filtered;
        }
      }
    }
    return list.map(m => ({
      id: m.id,
      productType: '德育积分卡类',
      modelCode: m.modelCode || (m.category === 'RFID积分卡' ? 'MC-RFID-01' : 'MC-QR-01'),
      modelName: m.modelName,
      category: m.category,
      status: m.status || '启用',
      supplyPrice: Number(m.supplyPrice || 0),
      maxPrice: Number(m.maxPrice || 0),
      channelPrice: Number((Number(m.supplyPrice || 0) * discount).toFixed(2)),
      discount,
    }));
  }

  // 读取某个合作学校在「学校账号管理 → 德育积分卡套餐」中已保存的配置（含启用状态、RFID/二维码免费上限、默认单次/最少/最多购买张数及套餐款式）
  function getSchoolPkgConfig(school) {
    const models = getAuthorizedMoralModels();
    const defaultConfig = {
      enabled: true,
      rfidFreeLimit: 100,
      qrFreeLimit: 100,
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
        name: `【${m.modelName}】德育积分卡`,
        files: {
          vector: { name: `${school?.name || '合作学校'}_${m.modelName}_正反面矢量版式_85.5x54mm.pdf` },
        },
      })),
    };
    let store = {};
    try {
      store = JSON.parse(localStorage.getItem(PKG_KEY_V3) || localStorage.getItem(PKG_KEY_V2) || '{}') || {};
    } catch {
      store = {};
    }
    const scName = school?.name || '';
    const masterId = school?.masterSchoolId || '';
    let hit = (scName && store[`SCHOOL_NAME:${scName}`])
      || (masterId && store[`SCHOOL_MASTER:${masterId}`])
      || Object.values(store).find(v => v && (v.ownerName === scName || (school?.accountId && v.ownerId === school.accountId)));
    if (!hit) return defaultConfig;

    const rfidLim = Number.isInteger(Number(hit.rfidFreeLimit))
      ? Number(hit.rfidFreeLimit)
      : (Number.isInteger(Number(hit.freeLimit)) ? Math.floor(Number(hit.freeLimit) / 2) : 100);
    const qrLim = Number.isInteger(Number(hit.qrFreeLimit))
      ? Number(hit.qrFreeLimit)
      : (Number.isInteger(Number(hit.freeLimit)) ? Math.floor(Number(hit.freeLimit) / 2) : 100);

    return {
      enabled: hit.enabled !== false,
      rfidFreeLimit: Math.max(0, rfidLim),
      qrFreeLimit: Math.max(0, qrLim),
      paidDefault: Math.max(1, Number(hit.paidDefault || 500)),
      paidMin: Math.max(1, Number(hit.paidMin || 300)),
      paidMax: Math.max(1, Number(hit.paidMax || 100000)),
      startDay: Number(hit.startDay || 1),
      endDay: Number(hit.endDay || 31),
      packages: Array.isArray(hit.packages) ? hit.packages : defaultConfig.packages,
    };
  }

  // 计算学校按产品类别已使用与剩余的免费赠送额度（确认下单前取消的订单已释放免费额度，不占用）
  function getSchoolFreeQuotaInfo(st, school, academicYear = DEFAULT_ACADEMIC_YEAR) {
    const cfg = getSchoolPkgConfig(school);
    let rfidUsed = 0, qrUsed = 0;
    (st?.orders || []).forEach(o => {
      if (o.excludedFromStats) return;
      if (o.schoolId !== school?.id && o.schoolName !== school?.name) return;
      const yr = o.academicYear || DEFAULT_ACADEMIC_YEAR;
      if (academicYear && yr !== academicYear) return;
      (o.items || []).forEach(it => {
        const f = Math.max(0, Number(it.freeQty || 0));
        if (it.category === 'RFID积分卡') rfidUsed += f;
        else if (it.category === '二维码积分卡') qrUsed += f;
      });
    });
    return {
      rfidLimit: cfg.rfidFreeLimit,
      qrLimit: cfg.qrFreeLimit,
      rfidUsed,
      qrUsed,
      rfidRemain: Math.max(0, cfg.rfidFreeLimit - rfidUsed),
      qrRemain: Math.max(0, cfg.qrFreeLimit - qrUsed),
    };
  }

  function splitOrderFreeAndPaid(totalQty, remainFree) {
    const total = Math.max(0, Math.floor(Number(totalQty || 0)));
    const free = Math.min(total, Math.max(0, Math.floor(Number(remainFree || 0))));
    const paid = Math.max(0, total - free);
    return { totalQty: total, freeQty: free, paidQty: paid };
  }

  // 同步 channel 模块中当前代理商已开户的合作学校，保证学校账号新增后模拟学校提单也能选到
  function syncSchoolsFromChannel(st) {
    if (!st || !Array.isArray(st.schools)) return;
    try {
      const raw = JSON.parse(localStorage.getItem(CHANNEL_STATE_KEY) || 'null');
      const dbSchools = raw?.S?.schools || [];
      const accSchools = raw?.M?.school || [];
      accSchools.forEach(acc => {
        if (!acc || acc.deleted || !acc.name) return;
        const master = dbSchools.find(s => s.id === acc.masterSchoolId);
        if (master && master.currentAgentId === 'agent-hangzhou-approved-demo') {
          const exist = st.schools.find(x => x.name === acc.name);
          if (!exist) {
            const parts = String(acc.region || '浙江省 杭州市 西湖区').split(/\s+/);
            const prov = parts[0] || '浙江省', city = parts[1] || '杭州市', dist = parts[2] || '西湖区';
            REGIONS[prov] ||= {};
            REGIONS[prov][city] ||= [];
            if (!REGIONS[prov][city].includes(dist)) REGIONS[prov][city].push(dist);
            st.schools.push({
              id: 'sc-' + acc.id,
              accountId: acc.id,
              masterSchoolId: acc.masterSchoolId,
              name: acc.name,
              province: prov,
              city,
              district: dist,
              receiver: acc.contact || '总务处老师',
              phone: acc.phone || '13858109988',
              address: `${prov}${city}${dist}${acc.address || acc.name + '行政楼收发室'}`,
            });
          } else {
            exist.accountId = acc.id;
            exist.masterSchoolId = acc.masterSchoolId;
          }
        }
      });
    } catch {}
  }

  // 读取智能校徽结算池与提现单快照
  function readBadgeAndWithdrawSnapshot() {
    let grossYuan = DEFAULT_BADGE_GROSS_YUAN;
    let reserveYuan = DEFAULT_BADGE_RESERVE_YUAN;
    try {
      const snap = JSON.parse(localStorage.getItem(BADGE_SYNC_KEY) || 'null');
      if (snap && Number.isFinite(Number(snap.grossYuan))) {
        grossYuan = Number(snap.grossYuan);
        reserveYuan = Number.isFinite(Number(snap.reserveYuan)) ? Number(snap.reserveYuan) : DEFAULT_BADGE_RESERVE_YUAN;
      } else {
        const ags = JSON.parse(localStorage.getItem(AGS_KEY) || 'null');
        if (ags?.reserve?.AG01 != null) reserveYuan = Number(ags.reserve.AG01) / 100;
      }
    } catch {}

    const seedWds = [
      { no: 'WD2026102409153620', agent: 'AG01', tp: '智能校徽', rate: 6, amt: 500000, at: agoFull(27, '09:15:36'), by: '周明远（ag_zhou）', st: '已打款', payNo: 'BK2026102710304512', bank: '招商银行杭州高新支行 · 尾号 0201' },
      { no: 'WD2026111111203847', agent: 'AG01', tp: '智能校徽', rate: 1, amt: 80000, at: agoFull(9, '11:20:38'), by: '林晓雨（ag_lin）', st: '已驳回', bank: '招商银行杭州高新支行 · 尾号 0201' },
      { no: 'WD2026111715084129', agent: 'AG01', tp: '智能校徽', rate: 3, amt: 300000, at: agoFull(3, '15:08:41'), by: '陆川（ag_lu）', st: '待打款', bank: '工商银行杭州西湖支行 · 尾号 7364' },
      { no: 'WD2026111714260936', agent: 'AG01', tp: '智能校徽', rate: 6, amt: 150000, at: agoFull(6, '14:26:09'), by: '周明远（ag_zhou）', st: '已撤回', bank: '工商银行杭州西湖支行 · 尾号 7364' },
      { no: 'WD2026111909472215', agent: 'AG01', tp: '智能校徽', rate: 6, amt: 200000, at: agoFull(0, '08:30:15'), by: '周明远（ag_zhou）', st: '待审核', bank: '招商银行杭州高新支行 · 尾号 0201' },
    ];
    let wdStored = { add: [], patch: {} };
    try {
      const parsed = JSON.parse(localStorage.getItem(WD_KEY) || 'null');
      if (parsed && Array.isArray(parsed.add)) wdStored = { add: parsed.add, patch: parsed.patch || {} };
    } catch {}
    const allWds = seedWds.concat(wdStored.add.filter(x => (x.agent || 'AG01') === 'AG01')).map(r => Object.assign({}, r, wdStored.patch[r.no] || {}));
    const activeWds = allWds.filter(r => ['待审核', '待打款', '已打款'].includes(r.st));
    const cutYuanOf = r => {
      const amtCents = Number(r.amt || 0);
      const rate = Number(r.rate || 6);
      const taxCents = rate ? Math.round(amtCents * (6 - rate) / 100) : 0;
      return Number(((amtCents + taxCents) / 100).toFixed(2));
    };
    const totalWithdrawCutYuan = Number(activeWds.reduce((s, r) => s + cutYuanOf(r), 0).toFixed(2));
    const badgeAfterWithdrawYuan = Number((grossYuan - totalWithdrawCutYuan).toFixed(2));
    const badgeNetAvailYuan = Math.max(0, Number((badgeAfterWithdrawYuan - reserveYuan).toFixed(2)));

    return {
      grossYuan,
      reserveYuan,
      totalWithdrawCutYuan,
      badgeAfterWithdrawYuan,
      badgeNetAvailYuan,
      withdrawRows: allWds.map(r => ({
        wdNo: r.no,
        status: r.st,
        amtYuan: Number((Number(r.amt || 0) / 100).toFixed(2)),
        cutYuan: cutYuanOf(r),
        rate: r.rate || 6,
        time: r.at,
        payNo: r.payNo || '',
        bank: r.bank || '对公基本户 · 尾号 0201',
        operator: r.by || '林晓雨（ag_lin）',
      })),
    };
  }

  function buildInitialState() {
    const schools = [
      {
        id: 'sc-sy1x',
        name: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        receiver: '王慧老师', phone: '13858102345', address: '浙江省杭州市上城区解放路168号市实验一小总务处',
      },
      {
        id: 'sc-bj2x',
        name: '滨江二小',
        province: '浙江省', city: '杭州市', district: '滨江区',
        receiver: '陈建明主任', phone: '13958167721', address: '浙江省杭州市滨江区江南大道882号滨江二小德育处',
      },
      {
        id: 'sc-ch2x',
        name: '杭州市采荷第二小学',
        masterSchoolId: 'school-caihe-second',
        province: '浙江省', city: '杭州市', district: '上城区',
        receiver: '李敏老师', phone: '13800002026', address: '浙江省杭州市上城区采荷路36号采荷第二小学行政楼102',
      },
      {
        id: 'sc-xhsx',
        name: '西湖实验小学',
        province: '浙江省', city: '杭州市', district: '西湖区',
        // 未完善学校默认收货地址（用于真实演示支付子页面选择「学校地址」时的缺省/信息不全校验提示）
        receiver: '', phone: '', address: '',
      },
    ];

    const agentDefaultAddress = {
      receiver: '周明远',
      phone: '13858126600',
      address: '浙江省杭州市滨江区长河街道网商路599号瀚海智校科技园B座802',
    };

    // 业务链路：学校一次提交（可多选多种积分卡同时提交生卡）形成一个「待支付」合并批次 -> 代理商在「待支付」点击「支付」完成选址、选邮费与钱包扣款后流转至「待生产」 -> 「确认下单」生成 MC 批次进入「生产中」
    const orders = [
      // 0-A. 待支付合并批次 1（市实验一小一次提交 3 种积分卡生卡记录）
      {
        orderNo: 'DK2026121709201101',
        payBatchNo: 'MP2026121709201101',
        batchNo: '',
        academicYear: '2026-2027学年',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '待支付',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(0, '09:20:11'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-101', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '朗诵艺术之星', firstDimension: '美育', secondDimension: '音乐', dimension: '美育-音乐', evalItem: '课堂合唱表现优秀', growthScore: 3, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026121709201102',
        payBatchNo: 'MP2026121709201101',
        batchNo: '',
        academicYear: '2026-2027学年',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '待支付',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(0, '09:20:11'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-102', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '科创探索标兵', firstDimension: '智育', secondDimension: '科创', dimension: '智育-科创', evalItem: '科学实验规范严谨', growthScore: 2, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 1.08 },
        ],
      },
      {
        orderNo: 'DK2026121709201103',
        payBatchNo: 'MP2026121709201101',
        batchNo: '',
        academicYear: '2026-2027学年',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '待支付',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(0, '09:20:11'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-103', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '护绿志愿小卫士', firstDimension: '劳育', secondDimension: '实践', dimension: '劳育-实践', evalItem: '', growthScore: 1, freeQty: 0, paidQty: 300, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 0-B. 待支付合并批次 2（杭州市采荷第二小学一次提交 2 种积分卡生卡记录）
      {
        orderNo: 'DK2026121616150801',
        payBatchNo: 'MP2026121616150802',
        batchNo: '',
        academicYear: '2026-2027学年',
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '待支付',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(1, '11:15:08'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-104', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '荷韵书香达人', firstDimension: '荷韵智育', secondDimension: '荷香阅读', dimension: '荷韵智育-荷香阅读', evalItem: '晨诵午读静心投入', growthScore: 2, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026121616150802',
        payBatchNo: 'MP2026121616150802',
        batchNo: '',
        academicYear: '2026-2027学年',
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '待支付',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(1, '11:15:08'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-105', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '节粮光盘示范生', firstDimension: '荷健体育', secondDimension: '阳光健康', dimension: '荷健体育-阳光健康', evalItem: '健康就餐光盘惜粮', growthScore: 1, freeQty: 0, paidQty: 400, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 0-C. 待支付合并批次 3（西湖实验小学一次提交 2 种积分卡生卡记录，学校默认地址暂未填写，用于校验提示）
      {
        orderNo: 'DK2026121611053001',
        payBatchNo: 'MP2026121611053003',
        batchNo: '',
        academicYear: '2026-2027学年',
        schoolId: 'sc-xhsx',
        schoolName: '西湖实验小学',
        province: '浙江省', city: '杭州市', district: '西湖区',
        status: '待支付',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(1, '10:05:30'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-106', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '文明守纪星卡', firstDimension: '德育', secondDimension: '文明礼仪', dimension: '德育-文明礼仪', evalItem: '校园问好仪态大方', growthScore: 2, freeQty: 100, paidQty: 400, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026121611053002',
        payBatchNo: 'MP2026121611053003',
        batchNo: '',
        academicYear: '2026-2027学年',
        schoolId: 'sc-xhsx',
        schoolName: '西湖实验小学',
        province: '浙江省', city: '杭州市', district: '西湖区',
        status: '待支付',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(1, '10:05:30'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-107', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '晨读打卡星卡', firstDimension: '智育', secondDimension: '阅读', dimension: '智育-阅读', evalItem: '', growthScore: 1, freeQty: 100, paidQty: 200, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 1. 待生产（代理商已完成支付，待确认下单锁批）
      {
        orderNo: 'DK2026121509152201',
        batchNo: '',
        academicYear: '2026-2027学年',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '待生产',
        walletPaid: true,
        walletTxNo: 'WL2026121509152201',
        submitTime: agoFull(0, '09:15:22'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-201', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '音乐合唱之星', firstDimension: '美育', secondDimension: '音乐', dimension: '美育-音乐', evalItem: '课堂合唱表现优秀', growthScore: 2, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
          { itemId: 'it-202', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '阅读小达人', firstDimension: '智育', secondDimension: '阅读', dimension: '智育-阅读', evalItem: '阅读打卡坚持达标', growthScore: 1, freeQty: 0, paidQty: 500, refundQty: 0, unitPrice: 1.08 },
        ],
      },
      {
        orderNo: 'DK2026121416401102',
        batchNo: '',
        academicYear: '2026-2027学年',
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '待生产',
        walletPaid: true,
        walletTxNo: 'WL2026121416401102',
        submitTime: agoFull(1, '16:40:11'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-203', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '文明礼仪标兵', firstDimension: '荷美德育', secondDimension: '尚礼守信', dimension: '荷美德育-尚礼守信', evalItem: '荷美礼仪示范标兵', growthScore: 3, freeQty: 50, paidQty: 450, refundQty: 0, unitPrice: 3.15 },
        ],
      },

      // 2. 代理商在确认下单前取消（已退回钱包并生成退款单 MCR...，且严格从办理统计数据计数中剔除 + 释放免费额度！）
      {
        orderNo: 'DK2026121210201903',
        batchNo: '',
        academicYear: '2026-2027学年',
        schoolId: 'sc-bj2x',
        schoolName: '滨江二小',
        province: '浙江省', city: '杭州市', district: '滨江区',
        status: '已取消',
        walletPaid: true,
        walletTxNo: 'WL2026121210201903',
        submitTime: agoFull(3, '10:20:19'),
        confirmTime: '',
        cancelActor: 'AGENT',
        cancelTime: agoFull(3, '10:48:05'),
        cancelReason: '学校德育处重新调整点评项分值，代理商在确认下单前自主取消并全额退回钱包（剔除办理统计计数）',
        excludedFromStats: true,
        items: [
          { itemId: 'it-204', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '晨读诵读标兵', firstDimension: '智慧学堂', secondDimension: '书香浸润', dimension: '智慧学堂-书香浸润', evalItem: '整本书阅读打卡满星', growthScore: 1, freeQty: 50, paidQty: 300, refundQty: 300, unitPrice: 1.08 },
        ],
      },

      // 3. 生产中批次 A（正常生产中，可导出制作包、申请退款、发货）
      {
        orderNo: 'DK2026121014201004',
        batchNo: 'MC2026121109152801',
        academicYear: '2026-2027学年',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '生产中',
        walletPaid: true,
        walletTxNo: 'WL2026121014201004',
        submitTime: agoFull(5, '14:20:10'),
        confirmTime: agoFull(4, '09:15:28'),
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-205', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '诚实守信好少年', firstDimension: '德育', secondDimension: '道德品质', dimension: '德育-道德品质', evalItem: '拾金不昧诚实守信', growthScore: 5, freeQty: 0, paidQty: 600, refundQty: 0, unitPrice: 3.15 },
          { itemId: 'it-206', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '创意小画家', firstDimension: '美育', secondDimension: '美术', dimension: '美育-美术', evalItem: '创意绘画作品展评', growthScore: 2, freeQty: 100, paidQty: 500, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 4. 生产中批次 B（含 1 笔正常 + 1 笔运营后台在收货前取消的订单 —— 严格保留统计张数与制作包明细！）
      {
        orderNo: 'DK2026120811100005',
        batchNo: 'MC2026120914053302',
        academicYear: '2026-2027学年',
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '生产中',
        walletPaid: true,
        walletTxNo: 'WL2026120811100005',
        submitTime: agoFull(7, '11:10:00'),
        confirmTime: agoFull(6, '14:05:33'),
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-207', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '荷声雅乐奖章', firstDimension: '荷雅美育', secondDimension: '雅乐合唱', dimension: '荷雅美育-雅乐合唱', evalItem: '荷声合唱艺术风采', growthScore: 3, freeQty: 50, paidQty: 450, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026120815301206',
        batchNo: 'MC2026120914053302',
        academicYear: '2026-2027学年',
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '已取消',
        walletPaid: true,
        walletTxNo: 'WL2026120815301206',
        submitTime: agoFull(7, '15:30:12'),
        confirmTime: agoFull(6, '14:05:33'),
        cancelActor: 'OPS',
        cancelTime: agoFull(5, '16:20:45'),
        cancelReason: '运营后台在收货前应学校与代理商协商取消追加项（后台取消不剔除统计与制作包计数，货款退回钱包）',
        excludedFromStats: false,
        items: [
          { itemId: 'it-208', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '课堂思辨星卡', firstDimension: '荷韵智育', secondDimension: '乐学善思', dimension: '荷韵智育-乐学善思', evalItem: '课堂精彩思辨发言', growthScore: 2, freeQty: 100, paidQty: 300, refundQty: 300, unitPrice: 1.08, opsCancelled: true },
        ],
      },

      // 5. 已发货批次（带承运商与物流轨迹，且含 1 笔待审核的退款申请 MCA...）
      {
        orderNo: 'DK2026120510083307',
        batchNo: 'MC2026120609301203',
        academicYear: '2026-2027学年',
        schoolId: 'sc-bj2x',
        schoolName: '滨江二小',
        province: '浙江省', city: '杭州市', district: '滨江区',
        status: '已发货',
        walletPaid: true,
        walletTxNo: 'WL2026120510083307',
        submitTime: agoFull(9, '10:08:33'),
        confirmTime: agoFull(8, '09:30:12'),
        shipTime: agoFull(6, '17:15:00'),
        carrier: '顺丰速运',
        trackingNo: 'SF1689203471823',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-209', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '友爱互助星卡', firstDimension: '阳光品格', secondDimension: '诚信友善', dimension: '阳光品格-诚信友善', evalItem: '友爱互助温暖同伴', growthScore: 2, freeQty: 100, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
          { itemId: 'it-210', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '升旗礼仪示范卡', firstDimension: '阳光品格', secondDimension: '礼仪风范', dimension: '阳光品格-礼仪风范', evalItem: '集会升旗庄重肃立', growthScore: 2, freeQty: 100, paidQty: 400, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 6. 已收货批次（含 1 笔已审核通过退回钱包的售后部分退款记录）
      {
        orderNo: 'DK2026112810150008',
        batchNo: 'MC2026112909001804',
        academicYear: '2026-2027学年',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '已收货',
        walletPaid: true,
        walletTxNo: 'WL2026112810150008',
        submitTime: agoFull(8, '10:15:00'),
        confirmTime: agoFull(7, '09:00:18'),
        shipTime: agoFull(5, '15:20:00'),
        recvTime: agoFull(2, '10:08:42'),
        carrier: '顺丰速运',
        trackingNo: 'SF1688102938471',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-211', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '音乐鉴赏达人', firstDimension: '美育', secondDimension: '音乐', dimension: '美育-音乐', evalItem: '音乐鉴赏认真专注', growthScore: 2, freeQty: 100, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
          { itemId: 'it-212', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '值日劳动标兵', firstDimension: '劳育', secondDimension: '实践', dimension: '劳育-实践', evalItem: '值日保洁干净彻底', growthScore: 2, freeQty: 0, paidQty: 400, refundQty: 100, unitPrice: 1.08 },
        ],
      },

      // 7. 上一学年历史已收货批次（用于验证「办理汇总」办理学年切换过滤）
      {
        orderNo: 'DK2026051210001509',
        batchNo: 'MC2026051309300005',
        academicYear: '2025-2026学年',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '已收货',
        walletPaid: true,
        walletTxNo: 'WL2026051210001509',
        submitTime: '2026-05-12 10:00:15',
        confirmTime: '2026-05-13 09:30:00',
        shipTime: '2026-05-15 14:20:00',
        recvTime: '2026-05-18 10:30:00',
        carrier: '顺丰速运',
        trackingNo: 'SF1662019283746',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-213', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '阳光跑操标兵', firstDimension: '体育', secondDimension: '阳光运动', dimension: '体育-阳光运动', evalItem: '阳光跑操整齐有力', growthScore: 2, freeQty: 100, paidQty: 300, refundQty: 0, unitPrice: 3.15 },
        ],
      },
    ];

    // 退款单台账（对齐运营后台德育积分卡「退款单」菜单：记录所有已退回代理商钱包的退款单据 MCR...）
    const refunds = [
      {
        refundNo: 'MCR2026121210480503',
        applyNo: '',
        orderNo: 'DK2026121210201903',
        batchNo: '',
        schoolId: 'sc-bj2x',
        schoolName: '滨江二小',
        categories: ['二维码积分卡'],
        refundQty: 300,
        refundAmount: 324.00,
        channel: '退回代理商钱包余额',
        walletTxNo: 'WL2026121210480503',
        refundType: '代理商取消全额',
        countingRule: '剔除统计计数',
        status: '退款成功',
        operator: '林晓雨（ag_lin）',
        createdAt: agoFull(3, '10:48:05'),
        okAt: agoFull(3, '10:48:05'),
        reason: '学校德育处重新调整点评项分值，确认下单前自主取消全额退回钱包',
        items: [
          { category: '二维码积分卡', modelName: '二维码标准积分卡', cardName: '晨读诵读标兵', unitPrice: 1.08, qty: 300 },
        ],
      },
      {
        refundNo: 'MCR2026121016204502',
        applyNo: '',
        orderNo: 'DK2026120815301206',
        batchNo: 'MC2026120914053302',
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        categories: ['二维码积分卡'],
        refundQty: 300,
        refundAmount: 324.00,
        channel: '退回代理商钱包余额',
        walletTxNo: 'WL2026121016204502',
        refundType: '运管全额',
        countingRule: '保留统计计数',
        status: '退款成功',
        operator: '平台运营审核',
        createdAt: agoFull(5, '16:20:45'),
        okAt: agoFull(5, '16:20:45'),
        reason: '运营后台在收货前取消追加订单，渠道货款实时退回代理商钱包（保留批次制作统计计数）',
        items: [
          { category: '二维码积分卡', modelName: '二维码标准积分卡', cardName: '课堂思辨星卡', unitPrice: 1.08, qty: 300 },
        ],
      },
      {
        refundNo: 'MCR2026113014153001',
        applyNo: 'MCA2026120210501102',
        orderNo: 'DK2026112810150008',
        batchNo: 'MC2026112909001804',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        categories: ['二维码积分卡'],
        refundQty: 100,
        refundAmount: 108.00,
        channel: '退回代理商钱包余额',
        walletTxNo: 'WL2026113014153001',
        refundType: '代理商部分',
        countingRule: '保留统计计数',
        status: '退款成功',
        operator: '平台运营审核',
        auditor: '平台运营审核',
        createdAt: agoFull(4, '14:15:30'),
        okAt: agoFull(4, '14:15:32'),
        reason: '收货前核减100张二维码积分卡付费数量，审核通过退回代理商钱包余额',
        items: [
          { category: '二维码积分卡', modelName: '二维码标准积分卡', cardName: '值日劳动标兵', unitPrice: 1.08, qty: 100 },
        ],
      },
    ];

    // 退款申请台账（对齐运营后台德育积分卡「退款审核」，代理商端对应为「退款申请」 MCA...）
    const refundApplies = [
      {
        applyNo: 'MCA2026121509201501',
        orderNo: 'DK2026120510083307',
        batchNo: 'MC2026120609301203',
        itemId: 'it-209',
        schoolId: 'sc-bj2x',
        schoolName: '滨江二小',
        category: 'RFID积分卡',
        modelName: 'RFID标准积分卡',
        cardName: '友爱互助星卡',
        applyQty: 100,
        unitPrice: 3.15,
        refundAmount: 315.00,
        reason: '学校德育处调整本学期星卡发放配额，申请在收货前核减100张付费卡并退回货款至钱包',
        status: '待审核',
        applicant: '林晓雨（ag_lin）',
        applyTime: agoFull(0, '10:05:15'),
        auditor: '',
        auditTime: '',
        auditRemark: '',
        refundNo: '',
      },
      {
        applyNo: 'MCA2026120210501102',
        orderNo: 'DK2026112810150008',
        batchNo: 'MC2026112909001804',
        itemId: 'it-212',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        category: '二维码积分卡',
        modelName: '二维码标准积分卡',
        cardName: '值日劳动标兵',
        applyQty: 100,
        unitPrice: 1.08,
        refundAmount: 108.00,
        reason: '收货前核减100张二维码积分卡付费数量，申请退回渠道采购款至代理商钱包',
        status: '已通过',
        applicant: '周明远（ag_zhou）',
        applyTime: agoFull(4, '10:50:11'),
        auditor: '平台运营审核',
        auditTime: agoFull(4, '14:15:30'),
        auditRemark: '核实批次尚未签收，准予退回 ¥108.00 至代理商钱包余额',
        refundNo: 'MCR2026113014153001',
      },
      {
        applyNo: 'MCA2026120115120803',
        orderNo: 'DK2026112810150008',
        batchNo: 'MC2026112909001804',
        itemId: 'it-211',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        category: 'RFID积分卡',
        modelName: 'RFID标准积分卡',
        cardName: '音乐鉴赏达人',
        applyQty: 50,
        unitPrice: 3.15,
        refundAmount: 157.50,
        reason: '申请调减50张RFID积分卡',
        status: '已驳回',
        applicant: '林晓雨（ag_lin）',
        applyTime: agoFull(3, '15:12:08'),
        auditor: '平台运营审核',
        auditTime: agoFull(3, '17:40:19'),
        auditRemark: '该定制项已完成芯片写码与覆膜封装，不支持部分核减退款',
        refundNo: '',
      },
      {
        applyNo: 'MCA2026120911200004',
        orderNo: 'DK2026120811100005',
        batchNo: 'MC2026120914053302',
        itemId: 'it-207',
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        category: 'RFID积分卡',
        modelName: 'RFID标准积分卡',
        cardName: '荷声雅乐奖章',
        applyQty: 50,
        unitPrice: 3.15,
        refundAmount: 157.50,
        reason: '误提退卡数量，代理商自行撤回',
        status: '已撤回',
        applicant: '林晓雨（ag_lin）',
        applyTime: agoFull(5, '11:20:00'),
        withdrawTime: agoFull(5, '11:36:12'),
        auditor: '',
        auditTime: '',
        auditRemark: '',
        refundNo: '',
      },
    ];

    // 双通道充值记录与支付单
    const rechargeOrders = [
      {
        payOrderNo: 'WP2026112808301201',
        channelType: 'ONLINE_CORP',
        channelLabel: '线上对公直接支付',
        subMethod: '招商银行企业网银（B2B直连）',
        amount: 8000.00,
        payerName: '瀚海智校科技有限公司',
        payerBank: '招商银行杭州高新支行 · 571908452710201',
        receiverAccount: `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.subVirtualNo}）`,
        bankSerial: 'B2B202611280831059921',
        status: '已入账',
        walletTxNo: 'WL2026112808310501',
        createdAt: agoFull(17, '08:30:12'),
        finishedAt: agoFull(17, '08:31:05'),
        operator: '周明远（ag_zhou）',
        voucherUrl: makeBankReceiptSvg('瀚海智校科技有限公司', 8000.00, 'B2B202611280831059921', agoFull(17, '08:31:05'), '企业网银 B2B 线上对公支付电子回单'),
        remark: '企业网银 B2B 网关回调核销实时入账',
      },
      {
        payOrderNo: 'WRA2026120714152002',
        channelType: 'OFFLINE_AUDIT',
        channelLabel: '线下打款后台审核',
        subMethod: '线下对公银行转账（上传回单）',
        amount: 5000.00,
        payerName: '瀚海智校科技有限公司',
        payerBank: '中国工商银行杭州西湖支行 · 1202026209900187364',
        receiverAccount: `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.bankNo}）`,
        bankSerial: 'ICBC2026120714108832',
        status: '已入账',
        walletTxNo: 'WL2026120715401202',
        createdAt: agoFull(8, '14:15:20'),
        finishedAt: agoFull(8, '15:40:12'),
        operator: '林晓雨（ag_lin）',
        auditor: '平台财务审核',
        auditRemark: '银行对公收款流水与上传回单核对一致，审核通过入账',
        voucherUrl: makeBankReceiptSvg('瀚海智校科技有限公司', 5000.00, 'ICBC2026120714108832', agoFull(8, '14:10:00')),
        remark: '秋季德育积分卡备货充值',
      },
      {
        payOrderNo: 'WRA2026121408503003',
        channelType: 'OFFLINE_AUDIT',
        channelLabel: '线下打款后台审核',
        subMethod: '线下对公银行转账（上传回单）',
        amount: 6000.00,
        payerName: '瀚海智校科技有限公司',
        payerBank: '招商银行杭州高新支行 · 571908452710201',
        receiverAccount: `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.bankNo}）`,
        bankSerial: 'CMB2026121408459017',
        status: '待审核',
        walletTxNo: '',
        createdAt: agoFull(1, '08:50:30'),
        finishedAt: '',
        operator: '林晓雨（ag_lin）',
        auditor: '',
        auditRemark: '',
        voucherUrl: makeBankReceiptSvg('瀚海智校科技有限公司', 6000.00, 'CMB2026121408459017', agoFull(1, '08:45:00')),
        remark: '期末批次积分卡采购预充值，待运营后台财务审核',
      },
      {
        payOrderNo: 'WP2026121510120504',
        channelType: 'ONLINE_CORP',
        channelLabel: '线上对公直接支付',
        subMethod: '专属对公虚拟子账户直连汇款',
        amount: 2000.00,
        payerName: '瀚海智校科技有限公司',
        payerBank: '招商银行杭州高新支行 · 571908452710201',
        receiverAccount: `${PLATFORM_RECEIVER.companyName}（专户 ${PLATFORM_RECEIVER.subVirtualNo}）`,
        bankSerial: '',
        status: '待支付',
        walletTxNo: '',
        createdAt: agoFull(0, '10:12:05'),
        finishedAt: '',
        operator: '林晓雨（ag_lin）',
        voucherUrl: '',
        remark: '已生成对公直连充值支付单，待企业网银复核支付',
      },
    ];

    const walletTxns = [
      {
        txNo: 'WL2026051210001509',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -945.00,
        time: '2026-05-12 10:00:15',
        batchNo: 'MC2026051309300005',
        orderNo: 'DK2026051210001509',
        refNo: 'DK2026051210001509',
        summary: '采购德育积分卡 · 市实验一小（阳光跑操标兵，免费100张，付费300张）',
        operator: '周明远（ag_zhou）',
      },
      {
        txNo: 'WL2026112808310501',
        type: '充值',
        method: '线上对公直接支付（招行B2B）',
        amount: 8000.00,
        time: agoFull(17, '08:31:05'),
        payOrderNo: 'WP2026112808301201',
        bankSerial: 'B2B202611280831059921',
        refNo: 'WP2026112808301201',
        summary: '线上对公支付单充值实时入账（银行流水 B2B202611280831059921）',
        operator: '周明远（ag_zhou）',
      },
      {
        txNo: 'WL2026112810150008',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -2007.00,
        time: agoFull(8, '10:15:00'),
        batchNo: 'MC2026112909001804',
        orderNo: 'DK2026112810150008',
        refNo: 'DK2026112810150008',
        summary: '采购德育积分卡 · 市实验一小（付费900张，赠送100张）',
        operator: '周明远（ag_zhou）',
      },
      {
        txNo: 'WL2026113014153001',
        type: '退款退回',
        method: '售后退款原路退回钱包',
        amount: 108.00,
        time: agoFull(4, '14:15:32'),
        batchNo: 'MC2026112909001804',
        orderNo: 'DK2026112810150008',
        refundNo: 'MCR2026113014153001',
        refNo: 'MCR2026113014153001',
        summary: '积分卡退款申请审核通过退回钱包 · 市实验一小（值日劳动标兵 100张）',
        operator: '平台运营审核',
      },
      {
        txNo: 'WL2026120510083307',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -2007.00,
        time: agoFull(9, '10:08:33'),
        batchNo: 'MC2026120609301203',
        orderNo: 'DK2026120510083307',
        refNo: 'DK2026120510083307',
        summary: '采购德育积分卡 · 滨江二小（付费900张，赠送200张）',
        operator: '林晓雨（ag_lin）',
      },
      {
        txNo: 'WL2026120715401202',
        type: '充值',
        method: '线下对公打款（后台审核入账）',
        amount: 5000.00,
        time: agoFull(8, '15:40:12'),
        payOrderNo: 'WRA2026120714152002',
        bankSerial: 'ICBC2026120714108832',
        refNo: 'WRA2026120714152002',
        summary: '线下对公打款审核通过入账（银行流水 ICBC2026120714108832）',
        operator: '林晓雨（ag_lin）',
      },
      {
        txNo: 'WL2026120811100005',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -1417.50,
        time: agoFull(7, '11:10:00'),
        batchNo: 'MC2026120914053302',
        orderNo: 'DK2026120811100005',
        refNo: 'DK2026120811100005',
        summary: '采购德育积分卡 · 杭州市采荷第二小学（荷声雅乐奖章，免费50张，付费450张）',
        operator: '林晓雨（ag_lin）',
      },
      {
        txNo: 'WL2026120815301206',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -324.00,
        time: agoFull(7, '15:30:12'),
        batchNo: 'MC2026120914053302',
        orderNo: 'DK2026120815301206',
        refNo: 'DK2026120815301206',
        summary: '采购德育积分卡 · 杭州市采荷第二小学（课堂思辨星卡，免费100张，付费300张）',
        operator: '林晓雨（ag_lin）',
      },
      {
        txNo: 'WL2026121014201004',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -2430.00,
        time: agoFull(5, '14:20:10'),
        batchNo: 'MC2026121109152801',
        orderNo: 'DK2026121014201004',
        refNo: 'DK2026121014201004',
        summary: '采购德育积分卡 · 市实验一小（付费1100张，赠送100张）',
        operator: '林晓雨（ag_lin）',
      },
      {
        txNo: 'WL2026121016204502',
        type: '退款退回',
        method: '后台取消原路退回钱包',
        amount: 324.00,
        time: agoFull(5, '16:20:45'),
        batchNo: 'MC2026120914053302',
        orderNo: 'DK2026120815301206',
        refundNo: 'MCR2026121016204502',
        refNo: 'MCR2026121016204502',
        summary: '运营后台收货前取消订单退回钱包 · 杭州市采荷第二小学（课堂思辨星卡 300张）',
        operator: '平台运营审核',
      },
      {
        txNo: 'WL2026121210201903',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -324.00,
        time: agoFull(3, '10:20:19'),
        orderNo: 'DK2026121210201903',
        refNo: 'DK2026121210201903',
        summary: '采购德育积分卡 · 滨江二小（晨读诵读标兵，免费50张，付费300张）',
        operator: '林晓雨（ag_lin）',
      },
      {
        txNo: 'WL2026121210480503',
        type: '退款退回',
        method: '未生产取消全额退回钱包',
        amount: 324.00,
        time: agoFull(3, '10:48:05'),
        orderNo: 'DK2026121210201903',
        refundNo: 'MCR2026121210480503',
        refNo: 'MCR2026121210480503',
        summary: '确认下单前自主取消全额退回钱包 · 滨江二小（晨读诵读标兵 300张）',
        operator: '林晓雨（ag_lin）',
      },
      {
        txNo: 'WL2026121416401102',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -1417.50,
        time: agoFull(1, '16:40:11'),
        orderNo: 'DK2026121416401102',
        refNo: 'DK2026121416401102',
        summary: '采购德育积分卡 · 杭州市采荷第二小学（文明礼仪标兵，免费50张，付费450张）',
        operator: '林晓雨（ag_lin）',
      },
      {
        txNo: 'WL2026121509152201',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -2115.00,
        time: agoFull(0, '09:15:22'),
        orderNo: 'DK2026121509152201',
        refNo: 'DK2026121509152201',
        summary: '采购德育积分卡 · 市实验一小（音乐合唱之星+阅读小达人，付费1000张）',
        operator: '林晓雨（ag_lin）',
      },
    ];

    return {
      schemaVer: SCHEMA_VER,
      agentId: 'AG01',
      agentName: '瀚海智校科技有限公司',
      agentDefaultAddress,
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

  function loadState() {
    try {
      const raw = localStorage.getItem(AGENT_BIZ_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Number(parsed.schemaVer) >= SCHEMA_VER && Array.isArray(parsed.orders)) {
          syncSchoolsFromChannel(parsed);
          return parsed;
        }
      }
    } catch {}
    const fresh = buildInitialState();
    syncSchoolsFromChannel(fresh);
    saveState(fresh);
    return fresh;
  }

  function saveState(st) {
    try {
      localStorage.setItem(AGENT_BIZ_KEY, JSON.stringify(st));
      syncWalletDeltaSummary(st);
    } catch {}
  }

  function resetState() {
    const fresh = buildInitialState();
    syncSchoolsFromChannel(fresh);
    saveState(fresh);
    return fresh;
  }

  function computeUnifiedWallet(st) {
    const badge = readBadgeAndWithdrawSnapshot();
    let rechargeTotal = 0;
    let consumeTotal = 0;
    let refundBackTotal = 0;

    (st.walletTxns || []).forEach(t => {
      const amt = Number(t.amount || 0);
      if (t.type === '充值') rechargeTotal += amt;
      else if (t.type === '消费') consumeTotal += Math.abs(amt);
      else if (t.type === '退款退回') refundBackTotal += amt;
    });

    rechargeTotal = Number(rechargeTotal.toFixed(2));
    consumeTotal = Number(consumeTotal.toFixed(2));
    refundBackTotal = Number(refundBackTotal.toFixed(2));

    const walletNetDeltaYuan = Number((rechargeTotal + refundBackTotal - consumeTotal).toFixed(2));
    const totalBookBalance = Number((badge.badgeAfterWithdrawYuan + walletNetDeltaYuan).toFixed(2));
    const availableBalance = Math.max(0, Number((totalBookBalance - badge.reserveYuan).toFixed(2)));

    const timeline = [];
    timeline.push({
      txNo: 'WL-SETTLE-BASE',
      type: '校徽结算',
      method: '智能校徽分润结算入池',
      amount: Number((badge.grossYuan - badge.reserveYuan).toFixed(2)),
      time: '2026-05-01 00:00:00',
      refNo: '智能校徽结算池',
      summary: `智能校徽已入账分润净额 ¥${badge.grossYuan.toFixed(2)}（已冻结退款预留金 ¥${badge.reserveYuan.toFixed(2)}）`,
      operator: '系统自动清分',
      isBase: true,
    });

    badge.withdrawRows.forEach(w => {
      if (!['待审核', '待打款', '已打款'].includes(w.status)) return;
      timeline.push({
        txNo: 'WL-' + w.wdNo,
        type: '提现',
        method: `对公提现（${w.status}）`,
        amount: -w.cutYuan,
        time: w.time,
        wdNo: w.wdNo,
        wdStatus: w.status,
        wdAmt: w.amtYuan,
        wdRate: w.rate,
        wdBank: w.bank,
        payNo: w.payNo,
        refNo: w.wdNo,
        summary: `提现申请 ¥${w.amtYuan.toFixed(2)}${w.cutYuan > w.amtYuan ? `（含税点补扣 ¥${(w.cutYuan - w.amtYuan).toFixed(2)}）` : ''} · ${w.bank}`,
        operator: w.operator,
      });
    });

    (st.walletTxns || []).forEach(t => {
      timeline.push({ ...t });
    });

    timeline.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
    let running = 0;
    timeline.forEach(item => {
      running = Number((running + Number(item.amount || 0)).toFixed(2));
      item.balanceAfter = Math.max(0, running);
    });

    const ledgersDesc = [...timeline].reverse();
    const pendingOnlineCnt = (st.rechargeOrders || []).filter(r => r.channelType === 'ONLINE_CORP' && r.status === '待支付').length;
    const pendingOfflineCnt = (st.rechargeOrders || []).filter(r => r.channelType === 'OFFLINE_AUDIT' && r.status === '待审核').length;
    const pendingRefundCnt = (st.refundApplies || []).filter(r => r.status === '待审核').length;

    return {
      badgeGrossYuan: badge.grossYuan,
      reserveYuan: badge.reserveYuan,
      withdrawCutYuan: badge.totalWithdrawCutYuan,
      badgeNetAvailYuan: badge.badgeNetAvailYuan,
      rechargeTotal,
      consumeTotal,
      refundBackTotal,
      walletNetDeltaYuan,
      totalBookBalance,
      availableBalance,
      ledgers: ledgersDesc,
      ledgerCount: ledgersDesc.length,
      rechargeOrderCount: (st.rechargeOrders || []).length,
      pendingOnlineCnt,
      pendingOfflineCnt,
      pendingRefundCnt,
    };
  }

  function syncWalletDeltaSummary(st) {
    try {
      const w = computeUnifiedWallet(st);
      const payload = JSON.stringify({
        agent: 'AG01',
        rechargeTotalCents: Math.round(w.rechargeTotal * 100),
        consumeTotalCents: Math.round(w.consumeTotal * 100),
        refundBackTotalCents: Math.round(w.refundBackTotal * 100),
        netDeltaCents: Math.round(w.walletNetDeltaYuan * 100),
        availableBalanceCents: Math.round(w.availableBalance * 100),
        totalBookBalanceCents: Math.round(w.totalBookBalance * 100),
        pendingOnlineCnt: w.pendingOnlineCnt,
        pendingOfflineCnt: w.pendingOfflineCnt,
      });
      if (localStorage.getItem(WALLET_DELTA_KEY) !== payload) {
        localStorage.setItem(WALLET_DELTA_KEY, payload);
      }
    } catch {}
  }

  function pushAgentOpLog(type, obj, detail, operator = '林晓雨（ag_lin）') {
    try {
      const list = JSON.parse(localStorage.getItem(OPLOG_KEY) || '[]');
      list.unshift({
        id: 'oplog-mc-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        time: nowStr(),
        operator,
        module: '德育积分卡与钱包',
        type,
        target: obj,
        obj,
        detail,
      });
      localStorage.setItem(OPLOG_KEY, JSON.stringify(list.slice(0, 300)));
    } catch {}
  }

  window.MCAgentData = {
    AGENT_BIZ_KEY,
    CATALOG_KEY,
    PKG_KEY_V3,
    PKG_KEY_V2,
    CHANNEL_STATE_KEY,
    WD_KEY,
    AGS_KEY,
    BADGE_SYNC_KEY,
    WALLET_DELTA_KEY,
    ACADEMIC_YEARS,
    DEFAULT_ACADEMIC_YEAR,
    FIXED_POSTAGE_YUAN,
    SCHOOL_MORAL_LIBRARIES,
    REGIONS,
    PLATFORM_RECEIVER,
    B2B_BANKS,
    CARRIERS,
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
    computeUnifiedWallet,
    syncWalletDeltaSummary,
    pushAgentOpLog,
  };
})();
