(() => {
  'use strict';

  // 代理商端二期：德育积分卡与统一钱包管理数据层（与智能校徽结算/提现及运营后台产品授权实时联动）
  const AGENT_BIZ_KEY = 'zxh_phase2_agent_moral_wallet_v1';
  const SCHEMA_VER = 1;
  const CATALOG_KEY = 'zxh_phase2_moral_card_catalog_v1';
  const PKG_KEY = 'zxh_phase2_moral_card_packages_v2';
  const OPLOG_KEY = 'zxh-unified-oplog-agent';
  const WD_KEY = 'zxh_agent_withdraw_v1';
  const AGS_KEY = 'zxh_agent_settle_v1';

  // 与智能校徽（agent-trade）基准结算池精确对齐：AG01（本代理商：瀚海智校 / 杭州启航教育）
  // 在 agent-trade 中初始校徽分润已入账净额 = 26,745.00 元，退款预留金 = 2,000.00 元；提现记录由 WD_KEY 动态读取
  const DEFAULT_BADGE_GROSS_YUAN = 26745.00;
  const DEFAULT_BADGE_RESERVE_YUAN = 2000.00;
  const BADGE_SYNC_KEY = 'zxh_phase2_badge_settle_snapshot_v1';

  const DIMENSIONS = {
    '美育-音乐': ['课堂合唱表现优秀', '乐器演奏积极参与', '音乐鉴赏认真专注'],
    '美育-美术': ['创意绘画作品展评', '手工制作细致美观', '板报设计贡献突出'],
    '德育-品德': ['拾金不昧诚实守信', '热心助人团结同学', '爱护公物文明礼貌'],
    '德育-礼仪': ['校园问好仪态大方', '升旗仪式庄重守纪', '排队礼让秩序井然'],
    '智育-阅读': ['晨读诵读声音洪亮', '阅读打卡坚持达标', '读书分享见解独到'],
    '智育-科创': ['科学实验规范严谨', '编程创客作品获奖', '课堂提问积极思考'],
    '体育-健康': ['阳光跑操整齐有力', '眼保健操认真规范', '体育竞赛拼搏进取'],
    '劳育-实践': ['值日保洁干净彻底', '垃圾分类准确自觉', '校园植绿志愿服务'],
  };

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
    let discount = 0.90; // A级代理默认 0.9 折（3.50 * 0.9 = 3.15；1.20 * 0.9 = 1.08）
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

  // 读取智能校徽结算池与提现单快照，确保「钱包管理」与「提现申请」可用余额分毫不差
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

    // 读取提现记录（种子 + 新增 + 状态补丁，与 agent-trade/assets/trade-data.js wdSeed 口径完全一致）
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
        province: '浙江省', city: '杭州市', district: '上城区',
        receiver: '李敏老师', phone: '13800002026', address: '浙江省杭州市上城区采荷路36号采荷第二小学行政楼102',
      },
    ];

    // 渠道单价：RFID标准积分卡 ¥3.15/张，二维码标准积分卡 ¥1.08/张
    const orders = [
      // 1. 待生产（学校已按套餐提交定制信息，尚未确认下单锁批、尚未扣钱包！）
      {
        orderNo: 'DK2026121409152201',
        batchNo: '',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '待生产',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(0, '09:15:22'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-201', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '音乐合唱之星', dimension: '美育-音乐', evalItem: '课堂合唱表现优秀', growthScore: 2, freeQty: 100, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
          { itemId: 'it-202', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '阅读小达人', dimension: '智育-阅读', evalItem: '阅读打卡坚持达标', growthScore: 1, freeQty: 100, paidQty: 600, refundQty: 0, unitPrice: 1.08 },
        ],
      },
      {
        orderNo: 'DK2026121316401102',
        batchNo: '',
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '待生产',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(1, '16:40:11'),
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-203', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '文明礼仪标兵', dimension: '德育-礼仪', evalItem: '校园问好仪态大方', growthScore: 3, freeQty: 50, paidQty: 400, refundQty: 0, unitPrice: 3.15 },
        ],
      },

      // 2. 学校/代理商在确认下单前取消（未扣款，严格执行：剔除办理统计数据计数！）
      {
        orderNo: 'DK2026121210201903',
        batchNo: '',
        schoolId: 'sc-bj2x',
        schoolName: '滨江二小',
        province: '浙江省', city: '杭州市', district: '滨江区',
        status: '已取消',
        walletPaid: false,
        walletTxNo: '',
        submitTime: agoFull(2, '10:20:19'),
        confirmTime: '',
        cancelActor: 'AGENT',
        cancelTime: agoFull(2, '10:48:05'),
        cancelReason: '学校德育处重新调整点评项分值，代理商在确认下单前取消原提单（不计入统计）',
        excludedFromStats: true,
        items: [
          { itemId: 'it-204', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '晨读诵读标兵', dimension: '智育-阅读', evalItem: '晨读诵读声音洪亮', growthScore: 1, freeQty: 0, paidQty: 300, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 3. 生产中批次 A（正常生产中，可导出制作包、申请退款、发货）
      {
        orderNo: 'DK2026121014201004',
        batchNo: 'MC2026121109152801',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '生产中',
        walletPaid: true,
        walletTxNo: 'WL2026121109152801',
        submitTime: agoFull(4, '14:20:10'),
        confirmTime: agoFull(3, '09:15:28'),
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-205', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '诚实守信好少年', dimension: '德育-品德', evalItem: '拾金不昧诚实守信', growthScore: 5, freeQty: 100, paidQty: 600, refundQty: 0, unitPrice: 3.15 },
          { itemId: 'it-206', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '创意小画家', dimension: '美育-美术', evalItem: '创意绘画作品展评', growthScore: 2, freeQty: 100, paidQty: 500, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 4. 生产中批次 B（含 1 笔正常 + 1 笔运营后台在收货前取消的订单 —— 严格保留统计张数与制作包明细！）
      {
        orderNo: 'DK2026120811100005',
        batchNo: 'MC2026120914053302',
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '生产中',
        walletPaid: true,
        walletTxNo: 'WL2026120914053302',
        submitTime: agoFull(6, '11:10:00'),
        confirmTime: agoFull(5, '14:05:33'),
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-207', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '艺术风采奖章卡', dimension: '美育-音乐', evalItem: '乐器演奏积极参与', growthScore: 3, freeQty: 50, paidQty: 400, refundQty: 0, unitPrice: 3.15 },
        ],
      },
      {
        orderNo: 'DK2026120815301206',
        batchNo: 'MC2026120914053302',
        schoolId: 'sc-ch2x',
        schoolName: '杭州市采荷第二小学',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '已取消',
        walletPaid: true,
        walletTxNo: 'WL2026120914053302',
        submitTime: agoFull(6, '15:30:12'),
        confirmTime: agoFull(5, '14:05:33'),
        cancelActor: 'OPS',
        cancelTime: agoFull(4, '16:20:45'),
        cancelReason: '运营后台在收货前应学校与代理商协商取消追加项（后台取消不剔除统计与制作包计数，货款退回钱包）',
        excludedFromStats: false,
        items: [
          { itemId: 'it-208', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '课堂专注星卡', dimension: '智育-科创', evalItem: '课堂提问积极思考', growthScore: 2, freeQty: 0, paidQty: 300, refundQty: 300, unitPrice: 1.08, opsCancelled: true },
        ],
      },

      // 5. 已发货批次（带承运商与物流轨迹，且含 1 笔待审核的退款申请）
      {
        orderNo: 'DK2026120510083307',
        batchNo: 'MC2026120609301203',
        schoolId: 'sc-bj2x',
        schoolName: '滨江二小',
        province: '浙江省', city: '杭州市', district: '滨江区',
        status: '已发货',
        walletPaid: true,
        walletTxNo: 'WL2026120609301203',
        submitTime: agoFull(9, '10:08:33'),
        confirmTime: agoFull(8, '09:30:12'),
        shipTime: agoFull(6, '17:15:00'),
        carrier: '顺丰速运',
        trackingNo: 'SF1689203471823',
        tracks: [
          [agoFull(5, '11:40'), '运输中', '快件已到达【杭州滨江集散中心】，准备发往江南大道营业点'],
          [agoFull(6, '20:10'), '运输中', '快件已从【深圳卡片智造中心】发出'],
          [agoFull(6, '17:15'), '已揽收', '顺丰速运已揽收（批次装箱 · 德育积分卡专件）'],
        ],
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-209', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '助人为乐星卡', dimension: '德育-品德', evalItem: '热心助人团结同学', growthScore: 2, freeQty: 100, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
          { itemId: 'it-210', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '升旗礼仪示范卡', dimension: '德育-礼仪', evalItem: '升旗仪式庄重守纪', growthScore: 2, freeQty: 50, paidQty: 400, refundQty: 0, unitPrice: 1.08 },
        ],
      },

      // 6. 已收货批次（含 1 笔已审核通过退回钱包的售后部分退款记录）
      {
        orderNo: 'DK2026112810150008',
        batchNo: 'MC2026112909001804',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        province: '浙江省', city: '杭州市', district: '上城区',
        status: '已收货',
        walletPaid: true,
        walletTxNo: 'WL2026112909001804',
        submitTime: agoFull(16, '10:15:00'),
        confirmTime: agoFull(15, '09:00:18'),
        shipTime: agoFull(13, '15:20:00'),
        recvTime: agoFull(11, '10:08:42'),
        carrier: '顺丰速运',
        trackingNo: 'SF1688102938471',
        tracks: [
          [agoFull(11, '10:08'), '已签收', '市实验一小总务处王慧老师已签收，批次转已收货'],
          [agoFull(12, '08:30'), '派送中', '杭州上城解放路营业点派件员正在派送'],
          [agoFull(13, '15:20'), '已揽收', '顺丰速运已揽收'],
        ],
        cancelActor: '',
        excludedFromStats: false,
        items: [
          { itemId: 'it-211', category: 'RFID积分卡', modelId: 'product-mc-rfid-1', modelName: 'RFID标准积分卡', cardName: '音乐鉴赏达人', dimension: '美育-音乐', evalItem: '音乐鉴赏认真专注', growthScore: 2, freeQty: 100, paidQty: 500, refundQty: 0, unitPrice: 3.15 },
          { itemId: 'it-212', category: '二维码积分卡', modelId: 'product-mc-qr-1', modelName: '二维码标准积分卡', cardName: '值日劳动标兵', dimension: '劳育-实践', evalItem: '值日保洁干净彻底', growthScore: 2, freeQty: 0, paidQty: 400, refundQty: 100, unitPrice: 1.08 },
        ],
      },
    ];

    // 退款申请台账（代理商在进入生产后、收货前发起，由运营后台「退款审核」审批）
    const refundApplies = [
      {
        applyNo: 'MCA2026121409201501',
        orderNo: 'DK2026120510083307',
        batchNo: 'MC2026120609301203',
        itemId: 'it-209',
        schoolId: 'sc-bj2x',
        schoolName: '滨江二小',
        category: 'RFID积分卡',
        modelName: 'RFID标准积分卡',
        cardName: '助人为乐星卡',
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
        refundFlowNo: '',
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
        applyTime: agoFull(14, '10:50:11'),
        auditor: '运营后台审核',
        auditTime: agoFull(14, '14:15:30'),
        auditRemark: '核实批次尚未签收，准予退回 ¥108.00 至代理商钱包余额',
        refundFlowNo: 'MRT2026113014153001',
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
        applyTime: agoFull(12, '15:12:08'),
        auditor: '运营后台审核',
        auditTime: agoFull(12, '17:40:19'),
        auditRemark: '该定制项已完成芯片写码与覆膜封装，不支持部分核减退款',
        refundFlowNo: '',
      },
    ];

    // 退款流水台账（代理商端专属线上退款入账流水，全部原路退回代理商钱包，剔除学生/家长/微信字段）
    const refundFlows = [
      {
        flowNo: 'MRT2026121016204502',
        refundNo: 'MCR2026121016204502',
        applyNo: '--（后台取消直退）',
        orderNo: 'DK2026120815301206',
        batchNo: 'MC2026120914053302',
        schoolName: '杭州市采荷第二小学',
        category: '二维码积分卡',
        modelName: '二维码标准积分卡',
        cardName: '课堂专注星卡',
        refundQty: 300,
        refundAmount: 324.00,
        channel: '退回代理商钱包余额',
        walletTxNo: 'WL2026121016204502',
        refundType: '运营后台收货前取消',
        status: '退款成功',
        createdAt: agoFull(4, '16:20:45'),
        successAt: agoFull(4, '16:20:45'),
        remark: '运营后台在收货前取消追加订单，渠道货款实时退回代理商钱包（保留批次制作统计计数）',
      },
      {
        flowNo: 'MRT2026113014153001',
        refundNo: 'MCR2026113014153001',
        applyNo: 'MCA2026120210501102',
        orderNo: 'DK2026112810150008',
        batchNo: 'MC2026112909001804',
        schoolName: '市实验一小',
        category: '二维码积分卡',
        modelName: '二维码标准积分卡',
        cardName: '值日劳动标兵',
        refundQty: 100,
        refundAmount: 108.00,
        channel: '退回代理商钱包余额',
        walletTxNo: 'WL2026113014153001',
        refundType: '售后退款审核通过',
        status: '退款成功',
        createdAt: agoFull(14, '14:15:30'),
        successAt: agoFull(14, '14:15:32'),
        remark: '退款申请 MCA2026120210501102 审核通过，货款退回代理商钱包可用余额',
      },
    ];

    // 双通道充值记录与支付单（① 线上对公直接支付单 WP... + ② 线下对公打款后台审核单 WRA...）
    const rechargeOrders = [
      {
        payOrderNo: 'WP2026112808301201',
        channelType: 'ONLINE_CORP',
        channelLabel: '线上对公直接支付',
        subMethod: '招商银行企业网银（B2B直连）',
        amount: 5000.00,
        payerName: '瀚海智校科技有限公司',
        payerBank: '招商银行杭州高新支行 · 571908452710201',
        receiverAccount: `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.subVirtualNo}）`,
        bankSerial: 'B2B202611280831059921',
        status: '已入账',
        walletTxNo: 'WL2026112808310501',
        createdAt: agoFull(16, '08:30:12'),
        finishedAt: agoFull(16, '08:31:05'),
        operator: '周明远（ag_zhou）',
        voucherUrl: makeBankReceiptSvg('瀚海智校科技有限公司', 5000.00, 'B2B202611280831059921', agoFull(16, '08:31:05'), '企业网银 B2B 线上对公支付电子回单'),
        remark: '企业网银 B2B 网关回调核销实时入账',
      },
      {
        payOrderNo: 'WRA2026120714152002',
        channelType: 'OFFLINE_AUDIT',
        channelLabel: '线下打款后台审核',
        subMethod: '线下对公银行转账（上传回单）',
        amount: 3000.00,
        payerName: '瀚海智校科技有限公司',
        payerBank: '中国工商银行杭州西湖支行 · 1202026209900187364',
        receiverAccount: `${PLATFORM_RECEIVER.companyName}（${PLATFORM_RECEIVER.bankNo}）`,
        bankSerial: 'ICBC2026120714108832',
        status: '已入账',
        walletTxNo: 'WL2026120715401202',
        createdAt: agoFull(7, '14:15:20'),
        finishedAt: agoFull(7, '15:40:12'),
        operator: '林晓雨（ag_lin）',
        auditor: '平台财务审核',
        auditRemark: '银行对公收款流水与上传回单核对一致，审核通过入账',
        voucherUrl: makeBankReceiptSvg('瀚海智校科技有限公司', 3000.00, 'ICBC2026120714108832', agoFull(7, '14:10:00')),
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
        createdAt: agoFull(0, '08:50:30'),
        finishedAt: '',
        operator: '林晓雨（ag_lin）',
        auditor: '',
        auditRemark: '',
        voucherUrl: makeBankReceiptSvg('瀚海智校科技有限公司', 6000.00, 'CMB2026121408459017', agoFull(0, '08:45:00')),
        remark: '期末批次积分卡采购预充值，待运营后台财务审核',
      },
      {
        payOrderNo: 'WP2026121410120504',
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

    // 钱包专项流水（充值、积分卡批次消费、积分卡退款退回；与智能校徽结算可提现基数 + 提现单动态合并展示完整统一流水！）
    const walletTxns = [
      {
        txNo: 'WL2026112808310501',
        type: '充值',
        method: '线上对公直接支付（招行B2B）',
        amount: 5000.00,
        time: agoFull(16, '08:31:05'),
        payOrderNo: 'WP2026112808301201',
        bankSerial: 'B2B202611280831059921',
        refNo: 'WP2026112808301201',
        summary: '线上对公支付单充值实时入账（银行流水 B2B202611280831059921）',
        operator: '周明远（ag_zhou）',
      },
      {
        txNo: 'WL2026112909001804',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -2007.00, // 500*3.15(1575) + 400*1.08(432) = 2007.00
        time: agoFull(15, '09:00:18'),
        batchNo: 'MC2026112909001804',
        orderNo: 'DK2026112810150008',
        refNo: 'MC2026112909001804',
        summary: '确认下单采购德育积分卡 · 市实验一小（付费900张，赠送100张）',
        operator: '周明远（ag_zhou）',
      },
      {
        txNo: 'WL2026113014153001',
        type: '退款退回',
        method: '售后退款原路退回钱包',
        amount: 108.00,
        time: agoFull(14, '14:15:32'),
        batchNo: 'MC2026112909001804',
        orderNo: 'DK2026112810150008',
        refundFlowNo: 'MRT2026113014153001',
        refNo: 'MRT2026113014153001',
        summary: '积分卡退款申请审核通过退回钱包 · 市实验一小（值日劳动标兵 100张）',
        operator: '平台审核退回',
      },
      {
        txNo: 'WL2026120609301203',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -2007.00, // 500*3.15(1575) + 400*1.08(432) = 2007.00
        time: agoFull(8, '09:30:12'),
        batchNo: 'MC2026120609301203',
        orderNo: 'DK2026120510083307',
        refNo: 'MC2026120609301203',
        summary: '确认下单采购德育积分卡 · 滨江二小（付费900张，赠送150张）',
        operator: '林晓雨（ag_lin）',
      },
      {
        txNo: 'WL2026120715401202',
        type: '充值',
        method: '线下对公打款（后台审核入账）',
        amount: 3000.00,
        time: agoFull(7, '15:40:12'),
        payOrderNo: 'WRA2026120714152002',
        bankSerial: 'ICBC2026120714108832',
        refNo: 'WRA2026120714152002',
        summary: '线下对公打款审核通过入账（银行流水 ICBC2026120714108832）',
        operator: '林晓雨（ag_lin）',
      },
      {
        txNo: 'WL2026120914053302',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -1584.00, // 400*3.15(1260) + 300*1.08(324) = 1584.00
        time: agoFull(5, '14:05:33'),
        batchNo: 'MC2026120914053302',
        orderNo: 'DK2026120811100005',
        refNo: 'MC2026120914053302',
        summary: '确认下单采购德育积分卡 · 杭州市采荷第二小学（2笔合并锁批，付费700张）',
        operator: '林晓雨（ag_lin）',
      },
      {
        txNo: 'WL2026121016204502',
        type: '退款退回',
        method: '后台取消原路退回钱包',
        amount: 324.00,
        time: agoFull(4, '16:20:45'),
        batchNo: 'MC2026120914053302',
        orderNo: 'DK2026120815301206',
        refundFlowNo: 'MRT2026121016204502',
        refNo: 'MRT2026121016204502',
        summary: '运营后台收货前取消订单退回钱包 · 杭州市采荷第二小学（课堂专注星卡 300张）',
        operator: '运营后台退回',
      },
      {
        txNo: 'WL2026121109152801',
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -2430.00, // 600*3.15(1890) + 500*1.08(540) = 2430.00
        time: agoFull(3, '09:15:28'),
        batchNo: 'MC2026121109152801',
        orderNo: 'DK2026121014201004',
        refNo: 'MC2026121109152801',
        summary: '确认下单采购德育积分卡 · 市实验一小（付费1100张，赠送200张）',
        operator: '林晓雨（ag_lin）',
      },
    ];

    return {
      schemaVer: SCHEMA_VER,
      agentId: 'AG01',
      agentName: '瀚海智校科技有限公司',
      shipEnabled: false,
      exportEnabled: true,
      schools,
      orders,
      refundApplies,
      refundFlows,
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
        if (parsed && parsed.schemaVer === SCHEMA_VER && Array.isArray(parsed.orders)) {
          return parsed;
        }
      }
    } catch {}
    const fresh = buildInitialState();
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
    saveState(fresh);
    return fresh;
  }

  // 计算统一钱包资金池及合并流水（包含：智能校徽分润结算基数 + 充值 + 积分卡消费 + 积分卡退款退回 + 提现出账）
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

    // 钱包充值与积分卡消费净增减额（将同步给 agent-trade「提现申请」页！）
    const walletNetDeltaYuan = Number((rechargeTotal + refundBackTotal - consumeTotal).toFixed(2));

    // 统一账面总余额 = 校徽分润已入账净额 - 累计提现实扣 + 钱包充值 + 积分卡退款退回 - 积分卡采购消费
    const totalBookBalance = Number((badge.badgeAfterWithdrawYuan + walletNetDeltaYuan).toFixed(2));
    // 统一可用余额（可买积分卡 / 可申请提现）= max(0, 统一账面总余额 - 校徽退款预留金 ¥2,000.00)
    const availableBalance = Math.max(0, Number((totalBookBalance - badge.reserveYuan).toFixed(2)));

    // 构建统一收支流水时间轴（按时间升序逐笔滚动计算可用余额，倒序输出展示）
    const timeline = [];
    timeline.push({
      txNo: 'WL-SETTLE-BASE',
      type: '校徽结算',
      method: '智能校徽分润结算入池',
      amount: Number((badge.grossYuan - badge.reserveYuan).toFixed(2)),
      time: agoFull(30, '00:00:00'),
      refNo: '智能校徽结算池',
      summary: `智能校徽已入账分润净额 ¥${badge.grossYuan.toFixed(2)}（已冻结退款预留金 ¥${badge.reserveYuan.toFixed(2)}）`,
      operator: '系统自动清分',
      isBase: true,
    });

    // 汇入有效提现单（待审核、待打款、已打款）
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

    // 汇入钱包充值 / 积分卡消费 / 积分卡退款退回
    (st.walletTxns || []).forEach(t => {
      timeline.push({ ...t });
    });

    timeline.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
    let running = 0;
    timeline.forEach(row => {
      running = Number((running + Number(row.amount || 0)).toFixed(2));
      row.balanceAfter = Math.max(0, running);
    });
    timeline.reverse();

    const pendingOfflineCnt = (st.rechargeOrders || []).filter(r => r.status === '待审核').length;
    const pendingOnlineCnt = (st.rechargeOrders || []).filter(r => r.status === '待支付').length;
    const pendingRefundCnt = (st.refundApplies || []).filter(r => r.status === '待审核').length;

    return {
      availableBalance,
      totalBookBalance,
      reserveYuan: badge.reserveYuan,
      badgeGrossYuan: badge.grossYuan,
      badgeNetAvailYuan: badge.badgeNetAvailYuan,
      withdrawCutYuan: badge.totalWithdrawCutYuan,
      rechargeTotal,
      consumeTotal,
      refundBackTotal,
      walletNetDeltaYuan,
      ledgerCount: timeline.length,
      rechargeOrderCount: (st.rechargeOrders || []).length,
      pendingOfflineCnt,
      pendingOnlineCnt,
      pendingRefundCnt,
      messageCount: pendingOfflineCnt + pendingOnlineCnt + pendingRefundCnt,
      ledgers: timeline,
    };
  }

  function syncWalletDeltaSummary(st) {
    try {
      const w = computeUnifiedWallet(st);
      localStorage.setItem('zxh_phase2_wallet_delta_v1', JSON.stringify({
        updatedAt: nowStr(),
        rechargeTotal: w.rechargeTotal,
        consumeTotal: w.consumeTotal,
        refundBackTotal: w.refundBackTotal,
        walletNetDeltaYuan: w.walletNetDeltaYuan,
        walletNetDeltaCents: Math.round(w.walletNetDeltaYuan * 100),
        availableBalance: w.availableBalance,
      }));
    } catch {}
  }

  // 写入代理商端全局操作日志（与「系统设置 → 操作日志」实时联动）
  function pushAgentOpLog(type, object, detail) {
    try {
      const list = JSON.parse(localStorage.getItem(OPLOG_KEY) || '[]');
      list.unshift({
        time: nowStr(),
        actorName: '林晓雨',
        actorUser: 'ag_lin',
        type: String(type || '确认下单'),
        object: String(object || '德育积分卡'),
        detail: String(detail || ''),
        ip: '115.236.18.57',
        source: 'moral-card',
      });
      localStorage.setItem(OPLOG_KEY, JSON.stringify(list.slice(0, 300)));
    } catch {}
  }

  window.MCAgentData = {
    AGENT_BIZ_KEY,
    CATALOG_KEY,
    PKG_KEY,
    WD_KEY,
    AGS_KEY,
    BADGE_SYNC_KEY,
    DIMENSIONS,
    REGIONS,
    PLATFORM_RECEIVER,
    B2B_BANKS,
    CARRIERS,
    nowStr,
    todayStr,
    agoFull,
    genNo,
    makeBankReceiptSvg,
    getAuthorizedMoralModels,
    loadState,
    saveState,
    resetState,
    computeUnifiedWallet,
    syncWalletDeltaSummary,
    pushAgentOpLog,
  };
})();
