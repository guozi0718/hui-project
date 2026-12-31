(() => {
  'use strict';

  const BIZ_KEY = 'zxh_phase2_moral_card_biz_v7';
  const SCHEMA_VER = 13;
  const CATALOG_KEY = 'zxh_phase2_moral_card_catalog_v1';
  const PKG_KEY = 'zxh_phase2_moral_card_packages_v3';
  const LIVE_LOG_KEY = 'zxh-ops-live-logs-v1';
  const ROLES_PERM_KEY = 'zxh_ops_roles_perms_v5';
  const ACTIVE_USER_KEY = 'zxh_ops_active_user_v5';
  const OPS_TODO_KEY = 'zxh-ops-todo-notify-v1';
  const LEGACY_CARD_WORD = '\u79ef\u5206\u5361';

  const DEFAULT_ACADEMIC_YEAR = '2026-2027学年';
  const ACADEMIC_YEARS = ['2026-2027学年', '2025-2026学年', '2024-2025学年'];

  const REFUND_TYPES_6 = [
    '学校取消退款',
    '代理商取消退款',
    '运营取消退款',
    '运营全额退款',
    '代理商申请退款',
  ];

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
      '杭州市': ['上城区', '拱墅区', '西湖区', '滨江区'],
      '绍兴市': ['越城区', '柯桥区'],
    },
    '河北省': {
      '保定市': ['竞秀区', '莲池区'],
    },
    '江苏省': {
      '南京市': ['鼓楼区', '玄武区'],
      '苏州市': ['姑苏区', '工业园区'],
    },
  };

  const AGENT_DEFAULT_SHIPS = {
    'agent-hangzhou-approved-demo': { name: '周浩然', tel: '13858016688', addr: '浙江省杭州市滨江区物联网街451号杭州启航教育运营中心' },
    'agent-suzhou-borui': { name: '吴敏', tel: '13913582201', addr: '江苏省苏州市姑苏区干将东路666号苏州博睿校园服务中心' },
    'agent-jinhua-zhihui': { name: '郑凯', tel: '13757921108', addr: '浙江省金华市婺城区双龙南街818号金华智汇校园服务部' },
    'agent-taizhou-qiming': { name: '徐涛', tel: '13666805512', addr: '浙江省台州市椒江区市府大道289号台州启明校园服务中心' },
    'agent-ningbo-yunqi': { name: '林志恒', tel: '13567428810', addr: '浙江省宁波市鄞州区天童北路933号宁波云启教育仓库' },
    'agent-huzhou-tongchuang': { name: '沈佳琪', tel: '13867213309', addr: '浙江省湖州市吴兴区仁皇山路501号湖州同创教育中心' },
  };

  function cleanLegacyWord(s) {
    return String(s ?? '').replaceAll(LEGACY_CARD_WORD, '点评卡');
  }

  function normalizeRefundType(t) {
    if (window.ZXHMoralCrossHub?.normalizeRefundType) {
      return window.ZXHMoralCrossHub.normalizeRefundType(t);
    }
    const s = String(t || '').trim();
    if (REFUND_TYPES_6.includes(s)) return s;
    if (/学校.*取消/.test(s)) return '学校取消退款';
    if (/代理商.*取消/.test(s)) return '代理商取消退款';
    if (/运[营管].*取消/.test(s)) return '运营取消退款';
    if (/运[营管].*(全额|部分)/.test(s)) return '运营全额退款';
    if (/代理商.*(申请|部分|全额|售后)/.test(s)) return '代理商申请退款';
    return '运营全额退款';
  }

  function pad2(n) { return String(n).padStart(2, '0'); }
  function nowStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }
  function daysAgoStr(daysAgo, hms = '10:00:00') {
    const d = new Date(Date.now() - daysAgo * 86400000);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hms}`;
  }
  function genNo(prefix) {
    const pMap = { WRA: 'WR', MCR: 'MR', MCA: 'MA' };
    const p = pMap[String(prefix || '').toUpperCase()] || String(prefix || '').toUpperCase().slice(0, 2);
    const d = new Date();
    const ymd = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
    const hms = `${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
    const rnd = String(Math.floor(10 + Math.random() * 90));
    return `${p}${ymd}${hms}${rnd}`;
  }

  function makeBankReceiptSvg(agentName, amount, bankSerial, dateStr) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="300" viewBox="0 0 520 300">
      <rect width="520" height="300" rx="8" fill="#fffdf9" stroke="#e2d5c3" stroke-width="2"/>
      <text x="260" y="34" font-family="Microsoft YaHei, sans-serif" font-size="16" font-weight="700" fill="#8c2d19" text-anchor="middle">电子银行对公转账回单（凭证）</text>
      <line x1="28" y1="48" x2="492" y2="48" stroke="#d9c6b0" stroke-width="1.5"/>
      <text x="36" y="78" font-family="Microsoft YaHei, sans-serif" font-size="12.5" fill="#334155">付款人户名：${agentName}</text>
      <text x="36" y="106" font-family="Microsoft YaHei, sans-serif" font-size="12.5" fill="#334155">收款人户名：智小徽教育科技（浙江）有限公司</text>
      <text x="36" y="134" font-family="Microsoft YaHei, sans-serif" font-size="12.5" fill="#334155">收款开户行：中国工商银行杭州高新支行</text>
      <text x="36" y="164" font-family="Microsoft YaHei, sans-serif" font-size="14" font-weight="700" fill="#b91c1c">交易金额（人民币）：¥${Number(amount).toFixed(2)}</text>
      <text x="36" y="194" font-family="Microsoft YaHei, sans-serif" font-size="12.5" fill="#334155">银行流水号：${bankSerial}</text>
      <text x="36" y="222" font-family="Microsoft YaHei, sans-serif" font-size="12.5" fill="#334155">交易时间：${dateStr}　｜　用途：代理商钱包预存充值</text>
      <circle cx="430" cy="215" r="44" fill="none" stroke="#dc2626" stroke-width="2.5" opacity="0.72"/>
      <text x="430" y="212" font-family="Microsoft YaHei, sans-serif" font-size="11" font-weight="700" fill="#dc2626" text-anchor="middle" opacity="0.8">银行电子回单</text>
      <text x="430" y="228" font-family="Microsoft YaHei, sans-serif" font-size="10" fill="#dc2626" text-anchor="middle" opacity="0.8">业务专用章</text>
    </svg>`;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  // 构建规范化 DK 办理记录（严格 1 款 = 1 条 DK，归属同一 MP；默认全付费无赠送 freeQty = 0，直营学校实付金额仍按 ¥0.00 执行）
  function makeSeedOrder(cfg) {
    const isRfid = cfg.category === 'RFID点评卡';
    const totalQty = Math.max(0, Number(cfg.totalQty != null ? cfg.totalQty : (Number(cfg.freeQty || 0) + Number(cfg.paidQty || 0))));
    return {
      orderNo: cfg.orderNo,
      seqNo: cfg.seqNo || 1,
      mpNo: cfg.mpNo,
      batchNo: cfg.mcNo || '',
      academicYear: cfg.academicYear || DEFAULT_ACADEMIC_YEAR,
      schoolId: cfg.schoolId,
      schoolName: cfg.schoolName,
      province: cfg.province,
      city: cfg.city,
      district: cfg.district,
      mode: cfg.mode,
      agentId: cfg.agentId || '',
      agentName: cfg.agentName || '',
      status: cfg.status,
      submitTime: cfg.submitTime,
      submitUser: cfg.submitUser || '学校管理员',
      payTime: cfg.payTime || '',
      confirmTime: cfg.confirmTime || '',
      shipTime: cfg.shipTime || '',
      recvTime: cfg.recvTime || '',
      completeTime: cfg.completeTime || '',
      completeReason: cfg.completeReason || '',
      carrier: cfg.carrier || '',
      trackingNo: cfg.trackingNo || '',
      shipTarget: cfg.shipTarget || (cfg.mode === '直营' ? 'SCHOOL' : 'SCHOOL'),
      shipReceiver: cfg.shipReceiver || '',
      shipPhone: cfg.shipPhone || '',
      shipAddress: cfg.shipAddress || '',
      walletTxNo: cfg.walletTxNo || '',
      withholdReason: cfg.withholdReason || '',
      cancelActor: cfg.cancelActor || '',
      cancelTime: cfg.cancelTime || '',
      cancelReason: cfg.cancelReason || '',
      excludedFromStats: Boolean(cfg.excludedFromStats),
      items: [
        {
          itemId: cfg.itemId,
          category: cfg.category,
          modelId: isRfid ? 'product-mc-rfid-1' : 'product-mc-qr-1',
          modelCode: isRfid ? 'MC-RFID-01' : 'MC-QR-01',
          modelName: isRfid ? 'RFID标准点评卡' : '二维码标准点评卡',
          cardName: cfg.cardName,
          dimension: cfg.dimension,
          evalItem: cfg.evalItem || '',
          growthScore: cfg.growthScore,
          freeQty: 0,
          paidQty: totalQty,
          refundQty: Math.min(totalQty, Number(cfg.refundQty || 0)),
          unitPrice: cfg.mode === '直营' ? 0 : cfg.unitPrice,
          opsCancelled: Boolean(cfg.opsCancelled),
        },
      ],
    };
  }

  function buildInitialBizState() {
    const schools = [
      {
        id: 'school-caihe-second', name: '采荷第二小学', province: '浙江省', city: '杭州市', district: '上城区',
        mode: '代理', agentId: 'agent-hangzhou-approved-demo', agentName: '杭州启航教育',
        ship: { name: '李老师', tel: '13800002026', addr: '浙江省杭州市上城区采荷路28号采荷第二小学德育处' },
      },
      {
        id: 'sc-sy1x', name: '市实验一小', province: '浙江省', city: '杭州市', district: '上城区',
        mode: '代理', agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务',
        ship: { name: '周建国', tel: '13857126601', addr: '浙江省杭州市上城区解放路168号市实验一小德育处' },
      },
      {
        id: 'sc-bj2x', name: '滨江二小', province: '浙江省', city: '杭州市', district: '滨江区',
        mode: '代理', agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务',
        ship: { name: '林雅琴', tel: '13957183320', addr: '浙江省杭州市滨江区江南大道512号滨江二小总务处' },
      },
      {
        id: 'sc-yhsy', name: '运河实验学校', province: '浙江省', city: '杭州市', district: '拱墅区',
        mode: '代理', agentId: 'agent-jinhua-zhihui', agentName: '金华智汇校园服务',
        ship: { name: '陈明远', tel: '13758109415', addr: '浙江省杭州市拱墅区桥西直街86号运河实验学校门卫收发室' },
      },
      {
        id: 'sc-jhxx', name: '鉴湖小学', province: '浙江省', city: '绍兴市', district: '柯桥区',
        mode: '代理', agentId: 'agent-taizhou-qiming', agentName: '台州启明校园服务',
        ship: { name: '沈伟峰', tel: '13657521890', addr: '浙江省绍兴市柯桥区湖中路219号鉴湖小学行政楼102室' },
      },
      {
        id: 'sc-cnwgy', name: '城南外国语', province: '浙江省', city: '绍兴市', district: '越城区',
        mode: '直营', agentId: '', agentName: '',
        ship: { name: '王志强', tel: '13587304412', addr: '浙江省绍兴市越城区城南大道388号城南外国语学校学生处' },
      },
      {
        id: 'sc-qmzx', name: '启明中学', province: '河北省', city: '保定市', district: '竞秀区',
        mode: '直营', agentId: '', agentName: '',
        ship: { name: '', tel: '', addr: '' }, // 直营无默认收货地址：下单核验时红框标注拦截
      },
      {
        id: 'sc-sydyzx', name: '示例第一中学', province: '浙江省', city: '杭州市', district: '西湖区',
        mode: '直营', agentId: '', agentName: '',
        ship: { name: '赵慧芳', tel: '13858017763', addr: '浙江省杭州市西湖区文三路199号示例第一中学教务处' },
      },
    ];

    // 严格遵循 v0.5「1 个提报批次 MP : N 条单款式办理记录 DK（二维码点评卡在前、RFID点评卡在后）」与「按 MP 逐批独立流转；代理商未付款记录不进入运营后台」
    const orders = [
      // === 1. 直营学校生卡直接进入待生产（价格按 ¥0.00 执行；1 款 = 1 条 DK，二维码在前、RFID在后）===
      makeSeedOrder({
        orderNo: 'DK2026121410050017', seqNo: 1, mpNo: 'MP2026121410050001', mcNo: '',
        schoolId: 'sc-cnwgy', schoolName: '城南外国语', province: '浙江省', city: '绍兴市', district: '越城区',
        mode: '直营', status: '待生产', submitTime: '2026-12-14 10:05:00', submitUser: '王志强',
        itemId: 'it-121b', category: '二维码点评卡', cardName: '阳光体育健儿', dimension: '体育-健康', evalItem: '', growthScore: 2,
        freeQty: 100, paidQty: 200, unitPrice: 0,
      }),
      makeSeedOrder({
        orderNo: 'DK2026121410050018', seqNo: 2, mpNo: 'MP2026121410050001', mcNo: '',
        schoolId: 'sc-cnwgy', schoolName: '城南外国语', province: '浙江省', city: '绍兴市', district: '越城区',
        mode: '直营', status: '待生产', submitTime: '2026-12-14 10:05:00', submitUser: '王志强',
        itemId: 'it-121', category: 'RFID点评卡', cardName: '礼仪之星（RFID）', dimension: '德育-礼仪', evalItem: '校园问好仪态大方', growthScore: 3,
        freeQty: 100, paidQty: 200, unitPrice: 0,
      }),
      makeSeedOrder({
        orderNo: 'DK2026121410300019', seqNo: 1, mpNo: 'MP2026121410300002', mcNo: '',
        schoolId: 'sc-cnwgy', schoolName: '城南外国语', province: '浙江省', city: '绍兴市', district: '越城区',
        mode: '直营', status: '待生产', submitTime: '2026-12-14 10:30:00', submitUser: '王志强',
        itemId: 'it-124', category: 'RFID点评卡', cardName: '书香阅读先锋', dimension: '智育-阅读', evalItem: '阅读打卡坚持达标', growthScore: 3,
        freeQty: 0, paidQty: 200, unitPrice: 0,
      }),
      makeSeedOrder({
        orderNo: 'DK2026121409021118', seqNo: 1, mpNo: 'MP2026121409021103', mcNo: '',
        schoolId: 'sc-qmzx', schoolName: '启明中学', province: '河北省', city: '保定市', district: '竞秀区',
        mode: '直营', status: '待生产', submitTime: '2026-12-14 09:02:11', submitUser: '张主任',
        itemId: 'it-105', category: '二维码点评卡', cardName: '劳动实践卡', dimension: '劳育-实践', evalItem: '校园植绿志愿服务', growthScore: 2,
        freeQty: 100, paidQty: 200, unitPrice: 0,
      }),
      makeSeedOrder({
        orderNo: 'DK2026121408401503', seqNo: 2, mpNo: 'MP2026121409021103', mcNo: '',
        schoolId: 'sc-qmzx', schoolName: '启明中学', province: '河北省', city: '保定市', district: '竞秀区',
        mode: '直营', status: '待生产', submitTime: '2026-12-14 09:02:11', submitUser: '张主任',
        itemId: 'it-104', category: 'RFID点评卡', cardName: '科创先锋卡', dimension: '智育-科创', evalItem: '科学实验规范严谨', growthScore: 5,
        freeQty: 100, paidQty: 300, unitPrice: 0,
      }),

      // === 2. 待生产（代理模式：待支付与待生产合并为统一「待生产」，未扣款 walletPaid: false，待在运营后台点击「支付并生产」扣款并生成 MC 转入生产中）===
      makeSeedOrder({
        orderNo: 'DK2026121409152201', seqNo: 1, mpNo: 'MP2026121409152205', mcNo: '',
        schoolId: 'sc-sy1x', schoolName: '市实验一小', province: '浙江省', city: '杭州市', district: '上城区',
        mode: '代理', agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务',
        status: '待生产', submitTime: '2026-12-14 09:10:00', payTime: '', submitUser: '周建国',
        shipTarget: 'SCHOOL', shipReceiver: '周建国', shipPhone: '13857126601', shipAddress: '浙江省杭州市上城区解放路168号市实验一小德育处',
        walletTxNo: '',
        itemId: 'it-101', category: '二维码点评卡', cardName: '阅读小达人', dimension: '智育-阅读', evalItem: '阅读打卡坚持达标', growthScore: 1,
        freeQty: 0, paidQty: 300, unitPrice: 1.40,
      }),
      makeSeedOrder({
        orderNo: 'DK2026121316421002', seqNo: 1, mpNo: 'MP2026121316421006', mcNo: '',
        schoolId: 'sc-sy1x', schoolName: '市实验一小', province: '浙江省', city: '杭州市', district: '上城区',
        mode: '代理', agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务',
        status: '待生产', submitTime: '2026-12-13 16:35:00', payTime: '', submitUser: '周建国',
        shipTarget: 'AGENT', shipReceiver: '吴敏', shipPhone: '13913582201', shipAddress: '江苏省苏州市姑苏区干将东路666号苏州博睿校园服务中心',
        walletTxNo: '',
        itemId: 'it-103', category: 'RFID点评卡', cardName: '文明礼仪标兵', dimension: '德育-礼仪', evalItem: '校园问好仪态大方', growthScore: 3,
        freeQty: 0, paidQty: 300, unitPrice: 2.80,
      }),
      makeSeedOrder({
        orderNo: 'DK2026121314100804', seqNo: 1, mpNo: 'MP2026121314100807', mcNo: '',
        schoolId: 'sc-bj2x', schoolName: '滨江二小', province: '浙江省', city: '杭州市', district: '滨江区',
        mode: '代理', agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务',
        status: '待生产', submitTime: '2026-12-13 14:05:00', payTime: '', submitUser: '林雅琴',
        shipTarget: 'SCHOOL', shipReceiver: '林雅琴', shipPhone: '13957183320', shipAddress: '浙江省杭州市滨江区江南大道512号滨江二小总务处',
        walletTxNo: '',
        itemId: 'it-106', category: '二维码点评卡', cardName: '阳光跑操能手', dimension: '体育-健康', evalItem: '阳光跑操整齐有力', growthScore: 2,
        freeQty: 0, paidQty: 160, unitPrice: 1.40,
      }),

      // === 3. 提交生产前代理商自主取消（剔除统计计数，退回钱包并记「代理商取消退款」）===
      makeSeedOrder({
        orderNo: 'DK2026121308201905', seqNo: 1, mpNo: 'MP2026121308201908', mcNo: '',
        schoolId: 'sc-bj2x', schoolName: '滨江二小', province: '浙江省', city: '杭州市', district: '滨江区',
        mode: '代理', agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务',
        status: '已取消', submitTime: '2026-12-13 08:15:00', payTime: '2026-12-13 08:20:19', submitUser: '林雅琴',
        walletTxNo: 'WL2026121308201905',
        cancelActor: 'AGENT', cancelTime: '2026-12-13 08:35:12', cancelReason: '代理商在提交生产前自主取消订单，改选点评项后重新提报',
        excludedFromStats: true,
        itemId: 'it-107', category: '二维码点评卡', cardName: '晨读之星卡', dimension: '智育-阅读', evalItem: '晨读诵读声音洪亮', growthScore: 1,
        freeQty: 0, paidQty: 150, refundQty: 150, unitPrice: 1.40,
      }),

      // === 4. 生产中（1 MP 对应 1 MC，每款独立 1 条 DK，二维码点评卡在前、RFID点评卡在后）===
      makeSeedOrder({
        orderNo: 'DK2026121216102515', seqNo: 1, mpNo: 'MP2026121215301009', mcNo: 'MC2026121309152801',
        schoolId: 'sc-sy1x', schoolName: '市实验一小', province: '浙江省', city: '杭州市', district: '上城区',
        mode: '代理', agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务',
        status: '生产中', submitTime: '2026-12-12 15:30:10', payTime: '2026-12-12 16:15:00', confirmTime: '2026-12-13 09:15:28',
        shipTarget: 'SCHOOL', shipReceiver: '周建国', shipPhone: '13857126601', shipAddress: '浙江省杭州市上城区解放路168号市实验一小德育处',
        walletTxNo: 'WL2026121216102515',
        itemId: 'it-109', category: '二维码点评卡', cardName: '创意小画家', dimension: '美育-美术', evalItem: '创意绘画作品展评', growthScore: 2,
        freeQty: 0, paidQty: 300, unitPrice: 1.40,
      }),
      makeSeedOrder({
        orderNo: 'DK2026121215301006', seqNo: 2, mpNo: 'MP2026121215301009', mcNo: 'MC2026121309152801',
        schoolId: 'sc-sy1x', schoolName: '市实验一小', province: '浙江省', city: '杭州市', district: '上城区',
        mode: '代理', agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务',
        status: '生产中', submitTime: '2026-12-12 15:30:10', payTime: '2026-12-12 16:15:00', confirmTime: '2026-12-13 09:15:28',
        shipTarget: 'SCHOOL', shipReceiver: '周建国', shipPhone: '13857126601', shipAddress: '浙江省杭州市上城区解放路168号市实验一小德育处',
        walletTxNo: 'WL2026121215301006',
        itemId: 'it-108', category: 'RFID点评卡', cardName: '诚实守信好少年', dimension: '德育-品德', evalItem: '拾金不昧诚实守信', growthScore: 5,
        freeQty: 0, paidQty: 260, unitPrice: 2.80,
      }),

      makeSeedOrder({
        orderNo: 'DK2026121116054022', seqNo: 1, mpNo: 'MP2026121116054010', mcNo: 'MC2026121210201102',
        schoolId: 'sc-cnwgy', schoolName: '城南外国语', province: '浙江省', city: '绍兴市', district: '越城区',
        mode: '直营', status: '生产中', submitTime: '2026-12-11 16:05:40', payTime: '2026-12-11 16:30:00', confirmTime: '2026-12-12 10:20:11',
        shipTarget: 'SCHOOL', shipReceiver: '王志强', shipPhone: '13587304412', shipAddress: '浙江省绍兴市越城区城南大道388号城南外国语学校学生处',
        itemId: 'it-111', category: '二维码点评卡', cardName: '环保卫士卡', dimension: '劳育-实践', evalItem: '垃圾分类准确自觉', growthScore: 2,
        freeQty: 0, paidQty: 300, unitPrice: 0,
      }),
      makeSeedOrder({
        orderNo: 'DK2026121116054007', seqNo: 2, mpNo: 'MP2026121116054010', mcNo: 'MC2026121210201102',
        schoolId: 'sc-cnwgy', schoolName: '城南外国语', province: '浙江省', city: '绍兴市', district: '越城区',
        mode: '直营', status: '生产中', submitTime: '2026-12-11 16:05:40', payTime: '2026-12-11 16:30:00', confirmTime: '2026-12-12 10:20:11',
        shipTarget: 'SCHOOL', shipReceiver: '王志强', shipPhone: '13587304412', shipAddress: '浙江省绍兴市越城区城南大道388号城南外国语学校学生处',
        itemId: 'it-110', category: 'RFID点评卡', cardName: '品德表率卡', dimension: '德育-品德', evalItem: '', growthScore: 3,
        freeQty: 0, paidQty: 300, unitPrice: 0,
      }),

      makeSeedOrder({
        orderNo: 'DK2026120914200023', seqNo: 1, mpNo: 'MP2026120914200011', mcNo: 'MC2026121014053303',
        schoolId: 'sc-yhsy', schoolName: '运河实验学校', province: '浙江省', city: '杭州市', district: '拱墅区',
        mode: '代理', agentId: 'agent-jinhua-zhihui', agentName: '金华智汇校园服务',
        status: '生产中', submitTime: '2026-12-09 14:20:00', payTime: '2026-12-09 15:00:00', confirmTime: '2026-12-10 14:05:33',
        shipTarget: 'SCHOOL', shipReceiver: '陈明远', shipPhone: '13758109415', shipAddress: '浙江省杭州市拱墅区桥西直街86号运河实验学校门卫收发室',
        walletTxNo: 'WL2026120914200008',
        itemId: 'it-122', category: '二维码点评卡', cardName: '文明排队礼让卡', dimension: '德育-礼仪', evalItem: '排队礼让秩序井然', growthScore: 2,
        freeQty: 0, paidQty: 200, unitPrice: 1.40,
      }),
      makeSeedOrder({
        orderNo: 'DK2026120914200008', seqNo: 2, mpNo: 'MP2026120914200011', mcNo: 'MC2026121014053303',
        schoolId: 'sc-yhsy', schoolName: '运河实验学校', province: '浙江省', city: '杭州市', district: '拱墅区',
        mode: '代理', agentId: 'agent-jinhua-zhihui', agentName: '金华智汇校园服务',
        status: '生产中', submitTime: '2026-12-09 14:20:00', payTime: '2026-12-09 15:00:00', confirmTime: '2026-12-10 14:05:33',
        shipTarget: 'SCHOOL', shipReceiver: '陈明远', shipPhone: '13758109415', shipAddress: '浙江省杭州市拱墅区桥西直街86号运河实验学校门卫收发室',
        walletTxNo: 'WL2026120914200008',
        itemId: 'it-112', category: 'RFID点评卡', cardName: '艺术风采奖章卡', dimension: '美育-音乐', evalItem: '乐器演奏积极参与', growthScore: 3,
        freeQty: 0, paidQty: 200, unitPrice: 2.80,
      }),
      makeSeedOrder({
        orderNo: 'DK2026120916501209', seqNo: 3, mpNo: 'MP2026120914200011', mcNo: 'MC2026121014053303',
        schoolId: 'sc-yhsy', schoolName: '运河实验学校', province: '浙江省', city: '杭州市', district: '拱墅区',
        mode: '代理', agentId: 'agent-jinhua-zhihui', agentName: '金华智汇校园服务',
        status: '已取消', submitTime: '2026-12-09 16:50:12', payTime: '2026-12-09 17:00:00', confirmTime: '2026-12-10 14:05:33',
        walletTxNo: 'WL2026120916501209',
        cancelActor: 'OPS', cancelTime: '2026-12-10 16:20:45', cancelReason: '运营后台收货前全额退款关闭单款追加记录',
        excludedFromStats: false, opsCancelled: true,
        itemId: 'it-113', category: 'RFID点评卡', cardName: '课堂专注卡', dimension: '智育-科创', evalItem: '课堂提问积极思考', growthScore: 2,
        freeQty: 0, paidQty: 100, refundQty: 100, unitPrice: 2.80,
      }),

      // === 5. 已发货（二维码点评卡在前、RFID点评卡在后）===
      makeSeedOrder({
        orderNo: 'DK2026120711083324', seqNo: 1, mpNo: 'MP2026120711083312', mcNo: 'MC2026120809301204',
        schoolId: 'sc-bj2x', schoolName: '滨江二小', province: '浙江省', city: '杭州市', district: '滨江区',
        mode: '代理', agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务',
        status: '已发货', submitTime: '2026-12-07 11:08:33', payTime: '2026-12-07 11:20:00', confirmTime: '2026-12-08 09:30:12',
        shipTime: '2026-12-09 17:15:00', carrier: '顺丰速运', trackingNo: 'SF1689203471823',
        shipTarget: 'SCHOOL', shipReceiver: '林雅琴', shipPhone: '13957183320', shipAddress: '浙江省杭州市滨江区江南大道512号滨江二小总务处',
        walletTxNo: 'WL2026120711083310',
        itemId: 'it-115', category: '二维码点评卡', cardName: '升旗礼仪示范卡', dimension: '德育-礼仪', evalItem: '升旗仪式庄重守纪', growthScore: 2,
        freeQty: 0, paidQty: 100, unitPrice: 1.40,
      }),
      makeSeedOrder({
        orderNo: 'DK2026120711083310', seqNo: 2, mpNo: 'MP2026120711083312', mcNo: 'MC2026120809301204',
        schoolId: 'sc-bj2x', schoolName: '滨江二小', province: '浙江省', city: '杭州市', district: '滨江区',
        mode: '代理', agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务',
        status: '已发货', submitTime: '2026-12-07 11:08:33', payTime: '2026-12-07 11:20:00', confirmTime: '2026-12-08 09:30:12',
        shipTime: '2026-12-09 17:15:00', carrier: '顺丰速运', trackingNo: 'SF1689203471823',
        shipTarget: 'SCHOOL', shipReceiver: '林雅琴', shipPhone: '13957183320', shipAddress: '浙江省杭州市滨江区江南大道512号滨江二小总务处',
        walletTxNo: 'WL2026120711083310',
        itemId: 'it-114', category: 'RFID点评卡', cardName: '助人为乐星卡', dimension: '德育-品德', evalItem: '热心助人团结同学', growthScore: 2,
        freeQty: 0, paidQty: 200, unitPrice: 2.80,
      }),

      makeSeedOrder({
        orderNo: 'DK2026120514302211', seqNo: 1, mpNo: 'MP2026120514302213', mcNo: 'MC2026120611004505',
        schoolId: 'sc-sydyzx', schoolName: '示例第一中学', province: '浙江省', city: '杭州市', district: '西湖区',
        mode: '直营', status: '已发货', submitTime: '2026-12-05 14:30:22', payTime: '2026-12-05 15:00:00', confirmTime: '2026-12-06 11:00:45',
        shipTime: '2026-12-07 16:40:10', carrier: '京东物流', trackingNo: 'JDVA29384756102',
        shipTarget: 'SCHOOL', shipReceiver: '赵慧芳', shipPhone: '13858017763', shipAddress: '浙江省杭州市西湖区文三路199号示例第一中学教务处',
        itemId: 'it-116', category: '二维码点评卡', cardName: '博雅阅读点评卡', dimension: '智育-阅读', evalItem: '读书分享见解独到', growthScore: 3,
        freeQty: 0, paidQty: 600, unitPrice: 0,
      }),

      // === 6. 已签收 & 已完成（二维码点评卡在前、RFID点评卡在后）===
      makeSeedOrder({
        orderNo: 'DK2026120210150012', seqNo: 1, mpNo: 'MP2026120210150014', mcNo: 'MC2026120309001806',
        schoolId: 'sc-sy1x', schoolName: '市实验一小', province: '浙江省', city: '杭州市', district: '上城区',
        mode: '代理', agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务',
        status: '已签收', submitTime: daysAgoStr(6, '10:15:00'), payTime: daysAgoStr(6, '10:20:00'), confirmTime: daysAgoStr(5, '09:00:18'),
        shipTime: daysAgoStr(4, '15:20:00'), recvTime: daysAgoStr(2, '10:08:42'), carrier: '顺丰速运', trackingNo: 'SF1688102938471',
        shipTarget: 'SCHOOL', shipReceiver: '周建国', shipPhone: '13857126601', shipAddress: '浙江省杭州市上城区解放路168号市实验一小德育处',
        walletTxNo: 'WL2026120210150012',
        itemId: 'it-118', category: '二维码点评卡', cardName: '值日劳动标兵', dimension: '劳育-实践', evalItem: '值日保洁干净彻底', growthScore: 2,
        freeQty: 0, paidQty: 150, refundQty: 50, unitPrice: 1.40,
      }),
      makeSeedOrder({
        orderNo: 'DK2026120210150025', seqNo: 2, mpNo: 'MP2026120210150014', mcNo: 'MC2026120309001806',
        schoolId: 'sc-sy1x', schoolName: '市实验一小', province: '浙江省', city: '杭州市', district: '上城区',
        mode: '代理', agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务',
        status: '已签收', submitTime: daysAgoStr(6, '10:15:00'), payTime: daysAgoStr(6, '10:20:00'), confirmTime: daysAgoStr(5, '09:00:18'),
        shipTime: daysAgoStr(4, '15:20:00'), recvTime: daysAgoStr(2, '10:08:42'), carrier: '顺丰速运', trackingNo: 'SF1688102938471',
        shipTarget: 'SCHOOL', shipReceiver: '周建国', shipPhone: '13857126601', shipAddress: '浙江省杭州市上城区解放路168号市实验一小德育处',
        walletTxNo: 'WL2026120210150012',
        itemId: 'it-117', category: 'RFID点评卡', cardName: '音乐鉴赏达人', dimension: '美育-音乐', evalItem: '音乐鉴赏认真专注', growthScore: 2,
        freeQty: 0, paidQty: 100, unitPrice: 2.80,
      }),

      makeSeedOrder({
        orderNo: 'DK2026112815401913', seqNo: 1, mpNo: 'MP2026112815401915', mcNo: 'MC2026112915120907',
        schoolId: 'sc-jhxx', schoolName: '鉴湖小学', province: '浙江省', city: '绍兴市', district: '柯桥区',
        mode: '代理', agentId: 'agent-taizhou-qiming', agentName: '台州启明校园服务',
        status: '已签收', submitTime: daysAgoStr(7, '15:40:19'), payTime: daysAgoStr(7, '16:00:00'), confirmTime: daysAgoStr(6, '15:12:09'),
        shipTime: daysAgoStr(5, '18:00:00'), recvTime: daysAgoStr(3, '11:25:30'), carrier: '中通快递', trackingNo: 'ZT7839201928374',
        shipTarget: 'SCHOOL', shipReceiver: '沈伟峰', shipPhone: '13657521890', shipAddress: '浙江省绍兴市柯桥区湖中路219号鉴湖小学行政楼102室',
        walletTxNo: 'WL2026112815401913',
        itemId: 'it-119', category: '二维码点评卡', cardName: '运动健将点评卡', dimension: '体育-健康', evalItem: '体育竞赛拼搏进取', growthScore: 5,
        freeQty: 0, paidQty: 200, unitPrice: 1.80,
      }),

      makeSeedOrder({
        orderNo: 'DK2026112413201014', seqNo: 1, mpNo: 'MP2026112413201016', mcNo: 'MC2026112509402208',
        schoolId: 'sc-cnwgy', schoolName: '城南外国语', province: '浙江省', city: '绍兴市', district: '越城区',
        mode: '直营', status: '已完成', submitTime: '2026-11-24 13:20:10', payTime: '2026-11-24 14:00:00', confirmTime: '2026-11-25 09:40:22',
        shipTime: '2026-11-26 17:10:00', recvTime: '2026-11-28 09:30:00', completeTime: '2026-12-05 09:30:00', completeReason: '已签收满7个自然日自动完成',
        carrier: '顺丰速运', trackingNo: 'SF1687001928311',
        shipTarget: 'SCHOOL', shipReceiver: '王志强', shipPhone: '13587304412', shipAddress: '浙江省绍兴市越城区城南大道388号城南外国语学校学生处',
        itemId: 'it-120', category: 'RFID点评卡', cardName: '五育全能荣誉卡', dimension: '德育-品德', evalItem: '', growthScore: 5,
        freeQty: 0, paidQty: 400, unitPrice: 0,
      }),

      // 历史学年 2025-2026学年
      makeSeedOrder({
        orderNo: 'DK2026051810200016', seqNo: 1, mpNo: 'MP2026051810200017', mcNo: 'MC2026051909100009',
        academicYear: '2025-2026学年',
        schoolId: 'sc-jhxx', schoolName: '鉴湖小学', province: '浙江省', city: '绍兴市', district: '柯桥区',
        mode: '代理', agentId: 'agent-taizhou-qiming', agentName: '台州启明校园服务',
        status: '已完成', submitTime: '2026-05-18 10:20:00', payTime: '2026-05-18 10:30:00', confirmTime: '2026-05-19 09:10:00',
        shipTime: '2026-05-20 16:30:00', recvTime: '2026-05-22 10:15:00', completeTime: '2026-05-29 10:15:00', completeReason: '已签收满7个自然日自动完成',
        carrier: '顺丰速运', trackingNo: 'SF1685003918273',
        shipTarget: 'SCHOOL', shipReceiver: '沈伟峰', shipPhone: '13657521890', shipAddress: '浙江省绍兴市柯桥区湖中路219号鉴湖小学行政楼102室',
        walletTxNo: 'WL2026051810200016',
        itemId: 'it-123', category: 'RFID点评卡', cardName: '书香雅韵点评卡', dimension: '智育-阅读', evalItem: '晨读诵读声音洪亮', growthScore: 3,
        freeQty: 0, paidQty: 200, unitPrice: 3.60,
      }),
    ];

    // 退款单严格采用 5 种标准整单退款类型（REFUND_TYPES_6），退回渠道统一固定为「代理商预充值钱包」
    const refunds = [
      {
        refundNo: 'MR2026121308351201',
        orderNo: 'DK2026121308201905',
        mpNo: 'MP2026121308201908',
        batchNo: '',
        schoolName: '滨江二小',
        mode: '代理',
        agentId: 'agent-suzhou-borui',
        agentName: '苏州博睿校园服务',
        categories: ['二维码点评卡'],
        refundQty: 150,
        refundPaidQty: 150,
        refundFreeQty: 0,
        refundAmount: 210.00,
        channel: '代理商预充值钱包',
        walletTxNo: 'WL2026121308351201',
        refundType: '代理商取消退款',
        direct: true,
        applicant: '吴敏（sz_borui）',
        countingRule: '剔除统计计数',
        status: '退款成功',
        operator: '吴敏（sz_borui）',
        createdAt: '2026-12-13 08:35:12',
        okAt: '2026-12-13 08:35:12',
        reason: '代理商在确认生产前自主取消订单，系统自动原路退回代理商预充值钱包',
        items: [
          { category: '二维码点评卡', modelName: '二维码标准点评卡', cardName: '晨读之星卡', dimension: '智育-阅读', evalItem: '晨读诵读声音洪亮', growthScore: 1, unitPrice: 1.40, paidQty: 150, freeQty: 0, qty: 150 },
        ],
      },
      {
        refundNo: 'MR2026121016204502',
        orderNo: 'DK2026120916501209',
        mpNo: 'MP2026120914200011',
        batchNo: 'MC2026121014053303',
        schoolName: '运河实验学校',
        mode: '代理',
        agentId: 'agent-jinhua-zhihui',
        agentName: '金华智汇校园服务',
        categories: ['RFID点评卡'],
        refundQty: 100,
        refundPaidQty: 100,
        refundFreeQty: 0,
        refundAmount: 280.00,
        channel: '代理商预充值钱包',
        walletTxNo: 'WL2026121016204502',
        refundType: '运营全额退款',
        countingRule: '保留统计计数',
        status: '退款成功',
        operator: '于洛（admin）',
        createdAt: '2026-12-10 16:20:45',
        okAt: '2026-12-10 16:20:45',
        reason: '运营后台在收货前全额退款关闭单款追加记录，对应已印卡号标记为售前退单销毁',
        items: [
          { category: 'RFID点评卡', modelName: 'RFID标准点评卡', cardName: '课堂专注卡', dimension: '智育-科创', evalItem: '课堂提问积极思考', growthScore: 2, unitPrice: 2.80, paidQty: 100, freeQty: 0, qty: 100 },
        ],
      },
      {
        refundNo: 'MR2026120411153003',
        orderNo: 'DK2026120210150012',
        mpNo: 'MP2026120210150014',
        batchNo: 'MC2026120309001806',
        auditNo: 'MA2026120410501103',
        applicant: '吴敏（sz_borui）',
        schoolName: '市实验一小',
        mode: '代理',
        agentId: 'agent-suzhou-borui',
        agentName: '苏州博睿校园服务',
        categories: ['二维码点评卡'],
        refundQty: 50,
        refundPaidQty: 50,
        refundFreeQty: 0,
        refundAmount: 70.00,
        channel: '代理商预充值钱包',
        walletTxNo: 'WL2026120411153003',
        refundType: '代理商申请退款',
        countingRule: '保留统计计数',
        status: '退款成功',
        operator: '于洛（admin）',
        createdAt: '2026-12-04 11:15:30',
        okAt: '2026-12-04 11:15:30',
        reason: '其中50张二维码标准点评卡学校调整点评项，收货前审核退回50张款项至代理商预充值钱包',
        auditRemark: '核实尚未签收，同意退回代理商预充值钱包',
        items: [
          { category: '二维码点评卡', modelName: '二维码标准点评卡', cardName: '值日劳动标兵', dimension: '劳育-实践', evalItem: '值日保洁干净彻底', growthScore: 2, unitPrice: 1.40, paidQty: 50, freeQty: 0, qty: 50 },
        ],
      },
    ];

    const refundAudits = [
      {
        auditNo: 'MA2026121409201501',
        orderNo: 'DK2026120711083310',
        mpNo: 'MP2026120711083312',
        batchNo: 'MC2026120809301204',
        itemId: 'it-114',
        schoolId: 'sc-bj2x',
        schoolName: '滨江二小',
        mode: '代理',
        agentId: 'agent-suzhou-borui',
        agentName: '苏州博睿校园服务',
        applicant: '吴敏（sz_borui）',
        applicantId: 'sz_borui',
        category: 'RFID点评卡',
        modelName: 'RFID标准点评卡',
        cardName: '助人为乐星卡',
        applyQty: 60,
        unitPrice: 2.80,
        refundAmount: 168.00,
        reason: '学校德育处调整本学期星卡发放配额，申请在收货前退回60张货款至代理商钱包',
        status: '待审核',
        applyTime: '2026-12-14 09:20:15',
        auditor: '',
        auditTime: '',
        auditRemark: '',
      },
      {
        auditNo: 'MA2026121317054002',
        orderNo: 'DK2026121216102515',
        mpNo: 'MP2026121215301009',
        batchNo: 'MC2026121309152801',
        itemId: 'it-109',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        mode: '代理',
        agentId: 'agent-suzhou-borui',
        agentName: '苏州博睿校园服务',
        applicant: '吴敏（sz_borui）',
        applicantId: 'sz_borui',
        category: '二维码点评卡',
        modelName: '二维码标准点评卡',
        cardName: '创意小画家',
        applyQty: 50,
        unitPrice: 1.40,
        refundAmount: 70.00,
        reason: '美术组核减50张定制数量，申请退回对应渠道货款至钱包',
        status: '待审核',
        applyTime: '2026-12-13 17:05:40',
        auditor: '',
        auditTime: '',
        auditRemark: '',
      },
      {
        auditNo: 'MA2026121110152205',
        orderNo: 'DK2026120914200023',
        mpNo: 'MP2026120914200011',
        batchNo: 'MC2026121014053303',
        itemId: 'it-122',
        schoolId: 'sc-yhsy',
        schoolName: '运河实验学校',
        mode: '代理',
        agentId: 'agent-jinhua-zhihui',
        agentName: '金华智汇校园服务',
        applicant: '郑凯（jh_zhihui）',
        applicantId: 'jh_zhihui',
        category: '二维码点评卡',
        modelName: '二维码标准点评卡',
        cardName: '文明排队礼让卡',
        applyQty: 40,
        unitPrice: 1.40,
        refundAmount: 56.00,
        reason: '代理商误提退卡张数，核对学校配额后在审核前主动撤回申请',
        status: '已撤回',
        applyTime: '2026-12-11 10:15:22',
        withdrawTime: '2026-12-11 10:42:08',
        auditor: '',
        auditTime: '',
        auditRemark: '',
      },
      {
        auditNo: 'MA2026120410501103',
        orderNo: 'DK2026120210150012',
        mpNo: 'MP2026120210150014',
        batchNo: 'MC2026120309001806',
        itemId: 'it-118',
        schoolId: 'sc-sy1x',
        schoolName: '市实验一小',
        mode: '代理',
        agentId: 'agent-suzhou-borui',
        agentName: '苏州博睿校园服务',
        applicant: '吴敏（sz_borui）',
        applicantId: 'sz_borui',
        category: '二维码点评卡',
        modelName: '二维码标准点评卡',
        cardName: '值日劳动标兵',
        applyQty: 50,
        unitPrice: 1.40,
        refundAmount: 70.00,
        reason: '其中50张二维码标准点评卡学校调整点评项，收货前申请退回50张货款',
        status: '已通过',
        applyTime: '2026-12-04 10:50:11',
        auditor: '于洛（admin）',
        auditTime: '2026-12-04 11:15:30',
        auditRemark: '核实尚未签收，同意退回代理商钱包余额',
        refundNo: 'MR2026120411153003',
      },
      {
        auditNo: 'MA2026120316300504',
        orderNo: 'DK2026112815401913',
        mpNo: 'MP2026112815401915',
        batchNo: 'MC2026112915120907',
        itemId: 'it-119',
        schoolId: 'sc-jhxx',
        schoolName: '鉴湖小学',
        mode: '代理',
        agentId: 'agent-taizhou-qiming',
        agentName: '台州启明校园服务',
        applicant: '徐涛（tz_qiming）',
        applicantId: 'tz_qiming',
        category: '二维码点评卡',
        modelName: '二维码标准点评卡',
        cardName: '运动健将点评卡',
        applyQty: 50,
        unitPrice: 1.80,
        refundAmount: 90.00,
        reason: '学校签收后反馈多订了50张申请退货退款',
        status: '已驳回',
        applyTime: '2026-12-03 16:30:05',
        auditor: '于洛（admin）',
        auditTime: '2026-12-03 17:12:00',
        auditRemark: '核实该批次定制印刷品无质量异常，经协商暂不予退款',
      },
    ];

    const wallets = [
      { agentId: 'agent-ningbo-yunqi', agentName: '宁波云启教育', username: 'nb_yunqi', levelName: 'B级代理', createdAt: '2025-10-12 09:30' },
      { agentId: 'agent-suzhou-borui', agentName: '苏州博睿校园服务', username: 'sz_borui', levelName: 'B级代理', createdAt: '2026-03-01 10:06' },
      { agentId: 'agent-jinhua-zhihui', agentName: '金华智汇校园服务', username: 'jh_zhihui', levelName: 'A级代理', createdAt: '2026-06-01 09:12' },
      { agentId: 'agent-taizhou-qiming', agentName: '台州启明校园服务', username: 'tz_qiming', levelName: 'B级代理', createdAt: '2026-07-01 10:10' },
      { agentId: 'agent-huzhou-tongchuang', agentName: '湖州同创教育', username: 'hz_tongchuang', levelName: 'B级代理', createdAt: '2026-09-25 10:18' },
      { agentId: 'agent-hangzhou-approved-demo', agentName: '杭州启航教育', username: 'hz_qihang_approved', levelName: 'A级代理', createdAt: '2026-10-24 10:00' },
    ];

    const rawLedgers = [
      // 杭州启航教育
      { txNo: 'WL2026120109000081', agentId: 'agent-hangzhou-approved-demo', type: '充值', bizType: '线下充值', amount: 18000.00, time: '2026-12-01 09:00:00', payMethod: '对公银行转账', payerName: '杭州启航教育科技有限公司', payerBankName: '招商银行杭州高新支行', payerAccountNo: '057190823008801', payerBank: '招商银行杭州高新支行 057190823008801', bankSerial: 'CMB20261201085511009', voucherUrl: makeBankReceiptSvg('杭州启航教育科技有限公司', 18000, 'CMB20261201085511009', '2026-12-01 08:55:11'), refNo: 'CMB20261201085511009', summary: '对公银行转账预存充值入账', operator: '于洛（admin）' },

      // 苏州博睿校园服务
      { txNo: 'WL2026120109300001', agentId: 'agent-suzhou-borui', type: '充值', bizType: '线下充值', amount: 20000.00, time: '2026-12-01 09:30:00', payMethod: '对公银行转账', payerName: '苏州博睿校园服务有限公司', payerBankName: '江苏银行苏州姑苏支行', payerAccountNo: '030200188001190', payerBank: '江苏银行苏州姑苏支行 030200188001190', bankSerial: 'CMB20261201092811042', voucherUrl: makeBankReceiptSvg('苏州博睿校园服务有限公司', 20000, 'CMB20261201092811042', '2026-12-01 09:28:11'), refNo: 'CMB20261201092811042', summary: '对公银行转账预存充值入账', operator: '于洛（admin）' },
      { txNo: 'WL2026120210150012', agentId: 'agent-suzhou-borui', type: '消费', bizType: '点评卡付款', amount: -490.00, time: '2026-12-02 10:20:00', orderNo: 'DK2026120210150012', mpNo: 'MP2026120210150014', refNo: 'MP2026120210150014', summary: '点评卡付款 · 市实验一小（二维码150张、RFID100张）', operator: '吴敏（sz_borui）' },
      { txNo: 'WL2026120411153003', agentId: 'agent-suzhou-borui', type: '退款退回', bizType: '点评卡退款退回', amount: 70.00, time: '2026-12-04 11:15:30', orderNo: 'DK2026120210150012', refundNo: 'MR2026120411153003', refNo: 'MR2026120411153003', summary: '点评卡退款退回 · 市实验一小（50张）', operator: '于洛（admin）' },
      { txNo: 'WL2026120615000090', agentId: 'agent-suzhou-borui', type: '提现', bizType: '余额提现', amount: -3000.00, time: '2026-12-06 15:00:00', withdrawNo: 'TX2026120615000001', payerBank: '江苏银行苏州姑苏支行 030200188001190', refNo: 'TX2026120615000001', summary: '代理商钱包可用余额提现至对公账户', operator: '吴敏（sz_borui）' },
      { txNo: 'WL2026120711083310', agentId: 'agent-suzhou-borui', type: '消费', bizType: '点评卡付款', amount: -700.00, time: '2026-12-07 11:20:00', orderNo: 'DK2026120711083310', mpNo: 'MP2026120711083312', refNo: 'MP2026120711083312', summary: '点评卡付款 · 滨江二小（二维码100张、RFID200张）', operator: '吴敏（sz_borui）' },
      { txNo: 'WL2026121215301006', agentId: 'agent-suzhou-borui', type: '消费', bizType: '点评卡付款', amount: -728.00, time: '2026-12-12 16:15:00', orderNo: 'DK2026121215301006', mpNo: 'MP2026121215301009', refNo: 'MP2026121215301009', summary: '点评卡付款 · 市实验一小（RFID点评卡260张）', operator: '吴敏（sz_borui）' },
      { txNo: 'WL2026121216102515', agentId: 'agent-suzhou-borui', type: '消费', bizType: '点评卡付款', amount: -420.00, time: '2026-12-12 16:15:05', orderNo: 'DK2026121216102515', mpNo: 'MP2026121215301009', refNo: 'MP2026121215301009', summary: '点评卡付款 · 市实验一小（二维码点评卡300张）', operator: '吴敏（sz_borui）' },
      { txNo: 'WL2026121308201905', agentId: 'agent-suzhou-borui', type: '消费', bizType: '点评卡付款', amount: -210.00, time: '2026-12-13 08:20:19', orderNo: 'DK2026121308201905', mpNo: 'MP2026121308201908', refNo: 'MP2026121308201908', summary: '点评卡付款 · 滨江二小（二维码点评卡150张）', operator: '吴敏（sz_borui）' },
      { txNo: 'WL2026121308351201', agentId: 'agent-suzhou-borui', type: '退款退回', bizType: '点评卡退款退回', amount: 210.00, time: '2026-12-13 08:35:12', orderNo: 'DK2026121308201905', refundNo: 'MR2026121308351201', refNo: 'MR2026121308351201', summary: '点评卡退款退回 · 滨江二小（代理商取消退款）', operator: '吴敏（sz_borui）' },

      // 金华智汇校园服务
      { txNo: 'WL2026120510000021', agentId: 'agent-jinhua-zhihui', type: '充值', bizType: '线下充值', amount: 12000.00, time: '2026-12-05 10:00:00', payMethod: '对公银行转账', payerName: '金华智汇校园服务有限公司', payerBankName: '中国建设银行金华分行', payerAccountNo: '033050161002209', payerBank: '中国建设银行金华分行 033050161002209', bankSerial: 'CCB20261205095519088', voucherUrl: makeBankReceiptSvg('金华智汇校园服务有限公司', 12000, 'CCB20261205095519088', '2026-12-05 09:55:19'), refNo: 'CCB20261205095519088', summary: '对公银行转账充值申请审核入账', operator: '于洛（admin）' },
      { txNo: 'WL2026120914200008', agentId: 'agent-jinhua-zhihui', type: '消费', bizType: '点评卡付款', amount: -840.00, time: '2026-12-09 15:00:00', orderNo: 'DK2026120914200008', mpNo: 'MP2026120914200011', refNo: 'MP2026120914200011', summary: '点评卡付款 · 运河实验学校（二维码200张、RFID200张）', operator: '郑凯（jh_zhihui）' },
      { txNo: 'WL2026120916501209', agentId: 'agent-jinhua-zhihui', type: '消费', bizType: '点评卡付款', amount: -280.00, time: '2026-12-09 17:00:00', orderNo: 'DK2026120916501209', mpNo: 'MP2026120914200011', refNo: 'DK2026120916501209', summary: '点评卡付款 · 运河实验学校（RFID点评卡100张）', operator: '郑凯（jh_zhihui）' },
      { txNo: 'WL2026121016204502', agentId: 'agent-jinhua-zhihui', type: '退款退回', bizType: '点评卡退款退回', amount: 280.00, time: '2026-12-10 16:20:45', orderNo: 'DK2026120916501209', refundNo: 'MR2026121016204502', refNo: 'MR2026121016204502', summary: '点评卡退款退回 · 运河实验学校（运营全额退款）', operator: '于洛（admin）' },

      // 台州启明校园服务
      { txNo: 'WL2026051509200031', agentId: 'agent-taizhou-qiming', type: '充值', bizType: '线下充值', amount: 8000.00, time: '2026-05-15 09:20:00', payMethod: '线下银行汇款', payerName: '台州启明校园服务有限公司', payerBankName: '宁波银行台州分行', payerAccountNo: '075010122006105', payerBank: '宁波银行台州分行 075010122006105', bankSerial: 'NBCB20260515091244019', voucherUrl: makeBankReceiptSvg('台州启明校园服务有限公司', 8000, 'NBCB20260515091244019', '2026-05-15 09:12:44'), refNo: 'NBCB20260515091244019', summary: '线下银行汇款人工录入充值', operator: '于洛（admin）' },
      { txNo: 'WL2026051810200016', agentId: 'agent-taizhou-qiming', type: '消费', bizType: '点评卡付款', amount: -720.00, time: '2026-05-18 10:30:00', orderNo: 'DK2026051810200016', mpNo: 'MP2026051810200017', refNo: 'MP2026051810200017', summary: '点评卡付款 · 鉴湖小学（RFID点评卡200张）', operator: '徐涛（tz_qiming）' },
      { txNo: 'WL2026112815401913', agentId: 'agent-taizhou-qiming', type: '消费', bizType: '点评卡付款', amount: -360.00, time: '2026-11-28 16:00:00', orderNo: 'DK2026112815401913', mpNo: 'MP2026112815401915', refNo: 'MP2026112815401915', summary: '点评卡付款 · 鉴湖小学（二维码点评卡200张）', operator: '徐涛（tz_qiming）' },
      { txNo: 'WL2026120514000032', agentId: 'agent-taizhou-qiming', type: '提现', bizType: '余额提现', amount: -1500.00, time: '2026-12-05 14:00:00', withdrawNo: 'TX2026120514000002', payerBank: '宁波银行台州分行 075010122006105', refNo: 'TX2026120514000002', summary: '代理商钱包可用余额提现出账', operator: '徐涛（tz_qiming）' },

      // 湖州同创教育
      { txNo: 'WL2026112010000041', agentId: 'agent-huzhou-tongchuang', type: '充值', bizType: '线下充值', amount: 3000.00, time: '2026-11-20 10:00:00', payMethod: '对公银行转账', payerName: '湖州同创教育服务有限公司', payerBankName: '杭州银行湖州支行', payerAccountNo: '030200188001190', payerBank: '杭州银行湖州支行 030200188001190', bankSerial: 'JSB20261120094800312', voucherUrl: makeBankReceiptSvg('湖州同创教育服务有限公司', 3000, 'JSB20261120094800312', '2026-11-20 09:48:00'), refNo: 'JSB20261120094800312', summary: '首次合作对公转账预存钱包', operator: '于洛（admin）' },
    ];

    const runBal = {};
    const ledgers = rawLedgers.map(row => {
      const cur = Number(((runBal[row.agentId] || 0) + row.amount).toFixed(2));
      runBal[row.agentId] = cur;
      return { ...row, balanceAfter: cur };
    });

    const rechargeApps = [
      {
        appNo: 'WR2026121409051201',
        agentId: 'agent-suzhou-borui',
        agentName: '苏州博睿校园服务',
        applicant: '吴敏（sz_borui）',
        applicantId: 'sz_borui',
        amount: 15000.00,
        payMethod: '对公银行转账',
        payerName: '苏州博睿校园服务有限公司',
        payerBankName: '江苏银行苏州姑苏支行',
        payerAccountNo: '030200188001190',
        payerBank: '江苏银行苏州姑苏支行 030200188001190',
        bankSerial: 'CMB20261214085930118',
        arrivalTime: '2026-12-14 08:59:30',
        voucherUrl: makeBankReceiptSvg('苏州博睿校园服务有限公司', 15000, 'CMB20261214085930118', '2026-12-14 08:59:30'),
        remark: '补充12月下旬市实验一小、滨江二小德育点评卡采购备货款',
        submitTime: '2026-12-14 09:05:12',
        applyTime: '2026-12-14 09:05:12',
        status: '待审核',
        auditor: '',
        auditTime: '',
        auditRemark: '',
      },
      {
        appNo: 'WR2026121318124502',
        agentId: 'agent-taizhou-qiming',
        agentName: '台州启明校园服务',
        applicant: '徐涛（tz_qiming）',
        applicantId: 'tz_qiming',
        amount: 6000.00,
        payMethod: '线下银行汇款',
        payerName: '台州启明校园服务有限公司',
        payerBankName: '宁波银行台州分行',
        payerAccountNo: '075010122006105',
        payerBank: '宁波银行台州分行 075010122006105',
        bankSerial: 'NBCB20261213180412065',
        arrivalTime: '2026-12-13 18:04:12',
        voucherUrl: makeBankReceiptSvg('台州启明校园服务有限公司', 6000, 'NBCB20261213180412065', '2026-12-13 18:04:12'),
        remark: '柯桥区合作小学期末荣誉点评卡采购预存款',
        submitTime: '2026-12-13 18:12:45',
        applyTime: '2026-12-13 18:12:45',
        status: '待审核',
        auditor: '',
        auditTime: '',
        auditRemark: '',
      },
      {
        appNo: 'WR2026120509581003',
        agentId: 'agent-jinhua-zhihui',
        agentName: '金华智汇校园服务',
        applicant: '郑凯（jh_zhihui）',
        applicantId: 'jh_zhihui',
        amount: 12000.00,
        payMethod: '对公银行转账',
        payerName: '金华智汇校园服务有限公司',
        payerBankName: '中国建设银行金华分行',
        payerAccountNo: '033050161002209',
        payerBank: '中国建设银行金华分行 033050161002209',
        bankSerial: 'CCB20261205095519088',
        arrivalTime: '2026-12-05 09:55:19',
        voucherUrl: makeBankReceiptSvg('金华智汇校园服务有限公司', 12000, 'CCB20261205095519088', '2026-12-05 09:55:19'),
        remark: '运河实验学校德育点评卡项目备货款',
        submitTime: '2026-12-05 09:58:10',
        applyTime: '2026-12-05 09:58:10',
        status: '已入账',
        auditor: '于洛（admin）',
        auditTime: '2026-12-05 10:00:00',
        auditRemark: '银行流水核验到账无误，准予入账',
        walletTxNo: 'WL2026120510000021',
      },
      {
        appNo: 'WR2026120214200004',
        agentId: 'agent-taizhou-qiming',
        agentName: '台州启明校园服务',
        applicant: '徐涛（tz_qiming）',
        applicantId: 'tz_qiming',
        amount: 5000.00,
        payMethod: '对公银行转账',
        payerName: '台州启明校园服务有限公司',
        payerBankName: '宁波银行台州分行',
        payerAccountNo: '075010122006105',
        payerBank: '宁波银行台州分行 075010122006105',
        bankSerial: 'NBCB20261202141099999',
        arrivalTime: '2026-12-02 14:10:00',
        voucherUrl: makeBankReceiptSvg('台州启明校园服务有限公司', 5000, 'NBCB20261202141099999', '2026-12-02 14:10:00'),
        remark: '预存充值申请',
        submitTime: '2026-12-02 14:20:00',
        applyTime: '2026-12-02 14:20:00',
        status: '已驳回',
        auditor: '于洛（admin）',
        auditTime: '2026-12-02 15:05:18',
        auditRemark: '上传回单的银行流水号与公司对公收款账单未匹配到账，请核实后重提',
      },
    ];

    const state = {
      schemaVer: SCHEMA_VER,
      version: '20261222-v05',
      schools,
      orders,
      mps: [],
      refunds,
      refundAudits,
      wallets,
      ledgers,
      rechargeApps,
      pkgExportCache: {},
    };
    state.mps = deriveMpsFromOrders(state);
    return state;
  }

  // 从 state.orders 按 mpNo 聚合成与 ZXHMoralCrossHub.MP_HUB 100% 同构的 mpRecord 列表
  function deriveMpsFromOrders(state) {
    const byMp = new Map();
    (state.orders || []).forEach((o, idx) => {
      const mpNo = o.mpNo || ('MP-AUTO-' + o.orderNo);
      o.mpNo = mpNo;
      let mp = byMp.get(mpNo);
      if (!mp) {
        mp = {
          mpNo,
          mcNo: o.batchNo || '',
          schoolId: o.schoolId,
          schoolName: o.schoolName,
          province: o.province || '浙江省',
          city: o.city || '杭州市',
          district: o.district || '上城区',
          regionText: `${o.province || ''}${o.city || ''}${o.district || ''}`,
          mode: o.mode || '直营',
          agentId: o.agentId || '',
          agentName: o.agentName || '',
          academicYear: o.academicYear || DEFAULT_ACADEMIC_YEAR,
          submitUser: o.submitUser || '学校管理员',
          submitTime: o.submitTime || nowStr(),
          status: '已取消',
          walletPaid: false,
          walletPaidAmount: 0,
          walletTxNo: o.walletTxNo || '',
          withholdReason: o.withholdReason || '',
          payTime: o.payTime || '',
          payOperator: o.payOperator || '',
          confirmTime: o.confirmTime || '',
          shipTarget: o.shipTarget || (o.mode === '直营' ? 'SCHOOL' : 'SCHOOL'),
          shipReceiver: o.shipReceiver || '',
          shipPhone: o.shipPhone || '',
          shipAddress: o.shipAddress || '',
          carrier: o.carrier || '',
          trackingNo: o.trackingNo || '',
          shipTime: o.shipTime || '',
          recvTime: o.recvTime || '',
          completeTime: o.completeTime || '',
          completeReason: o.completeReason || '',
          updatedAt: o.updatedAt || o.completeTime || o.recvTime || o.shipTime || o.confirmTime || o.payTime || o.cancelTime || o.submitTime || nowStr(),
          dkList: [],
        };
        byMp.set(mpNo, mp);
      }
      if (o.batchNo) mp.mcNo = o.batchNo;
      if (o.payTime && (!mp.payTime || o.payTime > mp.payTime)) mp.payTime = o.payTime;
      if (o.confirmTime && (!mp.confirmTime || o.confirmTime > mp.confirmTime)) mp.confirmTime = o.confirmTime;
      if (o.shipTime) { mp.shipTime = o.shipTime; mp.carrier = o.carrier || mp.carrier; mp.trackingNo = o.trackingNo || mp.trackingNo; }
      if (o.recvTime) mp.recvTime = o.recvTime;
      if (o.completeTime) { mp.completeTime = o.completeTime; mp.completeReason = o.completeReason || mp.completeReason; }
      if (o.shipReceiver) {
        mp.shipTarget = o.shipTarget || mp.shipTarget;
        mp.shipReceiver = o.shipReceiver;
        mp.shipPhone = o.shipPhone;
        mp.shipAddress = o.shipAddress;
      }
      if (o.walletTxNo) mp.walletTxNo = o.walletTxNo;
      if (o.withholdReason) mp.withholdReason = o.withholdReason;

      const it = (o.items && o.items[0]) || {
        itemId: 'it-' + idx,
        category: 'RFID点评卡',
        modelId: 'product-mc-rfid-1',
        modelCode: 'MC-RFID-01',
        modelName: 'RFID标准点评卡',
        cardName: '德育点评卡',
        dimension: '德育-品德',
        evalItem: '',
        growthScore: 1,
        freeQty: 0,
        paidQty: 100,
        refundQty: 0,
        unitPrice: 0,
      };
      const totQ = Math.max(0, Number(it.paidQty || 0) + Number(it.freeQty || 0));
      it.freeQty = 0;
      it.paidQty = totQ;
      const refQ = Math.min(totQ, Math.max(0, Number(it.refundQty || 0)));
      it.refundQty = refQ;
      const uPrice = o.mode === '直营' ? 0 : Number(it.unitPrice || 0);
      const paidAmt = o.mode === '直营' ? 0 : Number((totQ * uPrice).toFixed(2));
      const refAmt = o.mode === '直营' ? 0 : Number((refQ * uPrice).toFixed(2));
      if (o.mode === '代理' && (Boolean(o.payTime || o.walletTxNo) || ['生产中', '已发货', '已签收', '已完成'].includes(o.status))) {
        mp.walletPaid = true;
      }
      if (o.status !== '已取消') {
        mp.walletPaidAmount = Number((mp.walletPaidAmount + paidAmt).toFixed(2));
      }
      mp.dkList.push({
        dkNo: o.orderNo,
        seqNo: o.seqNo || (mp.dkList.length + 1),
        mpNo,
        mcNo: o.batchNo || mp.mcNo || '',
        schoolId: o.schoolId,
        schoolName: o.schoolName,
        province: o.province,
        city: o.city,
        district: o.district,
        regionText: `${o.province || ''}${o.city || ''}${o.district || ''}`,
        mode: o.mode,
        agentId: o.agentId || '',
        agentName: o.agentName || '',
        category: cleanLegacyWord(it.category),
        modelId: it.modelId || (/RFID/i.test(it.category) ? 'product-mc-rfid-1' : 'product-mc-qr-1'),
        modelCode: it.modelCode || (/RFID/i.test(it.category) ? 'MC-RFID-01' : 'MC-QR-01'),
        styleName: cleanLegacyWord(it.modelName),
        packageName: cleanLegacyWord(it.modelName),
        cardName: cleanLegacyWord(it.cardName),
        dimensionText: it.dimension || '',
        itemId: it.itemId || '',
        itemName: (it.evalItem && it.evalItem !== '通用' && it.evalItem !== '德育通用表扬') ? it.evalItem : '--',
        faceScore: Number(it.growthScore || 1),
        qty: totQ,
        giftQty: 0,
        paidQty: totQ,
        unitPrice: uPrice,
        paidAmount: paidAmt,
        refundedQty: refQ,
        refundedAmount: refAmt,
        status: o.status,
        cancelActor: o.cancelActor || '',
        cancelOperator: o.cancelOperator || '',
        cancelReason: o.cancelReason || '',
        cancelTime: o.cancelTime || '',
        opsCancelled: Boolean(it.opsCancelled),
        excludedFromStats: Boolean(o.excludedFromStats),
        submitUser: o.submitUser || mp.submitUser,
        submitTime: o.submitTime || mp.submitTime,
      });
    });

    byMp.forEach(mp => {
      const active = mp.dkList.filter(d => d.status !== '已取消');
      mp.status = active.length ? active[0].status : '已取消';
    });
    return [...byMp.values()];
  }

  // 将 MP_HUB 中的外部提报批次（学校端/代理商端新提交或状态更新）无损合入 state.orders & state.schools
  function convertHubMpToOrders(hMp, state) {
    if (!hMp || !hMp.mpNo || !Array.isArray(hMp.dkList) || !hMp.dkList.length) return [];
    const hub = window.ZXHMoralCrossHub;
    const own = hub?.resolveSchoolOwnership
      ? hub.resolveSchoolOwnership(hMp.schoolId || hMp.schoolName, hMp)
      : {
          schoolId: hMp.schoolId || 'school-caihe-second',
          schoolName: hMp.schoolName || '采荷第二小学',
          province: hMp.province || '浙江省',
          city: hMp.city || '杭州市',
          district: hMp.district || '上城区',
          mode: hMp.mode || '代理',
          agentId: hMp.agentId || 'agent-hangzhou-approved-demo',
          agentName: hMp.agentName || '杭州启航教育',
        };
    if (!state.schools.some(s => s.id === own.schoolId)) {
      state.schools.push({
        id: own.schoolId,
        name: own.schoolName,
        province: own.province || '浙江省',
        city: own.city || '杭州市',
        district: own.district || '上城区',
        mode: own.mode,
        agentId: own.agentId || '',
        agentName: own.agentName || '',
        ship: {
          name: hMp.shipReceiver || '李主任',
          tel: hMp.shipPhone || '13858012026',
          addr: hMp.shipAddress || `${own.province || '浙江省'}${own.city || '杭州市'}${own.district || '上城区'}${own.schoolName}德育处`,
        },
      });
    }
    return hMp.dkList.map((dk, idx) => {
      const cat = /RFID/i.test(String(dk.category || '')) ? 'RFID点评卡' : '二维码点评卡';
      const qty = Math.max(0, Number(dk.qty != null ? dk.qty : (Number(dk.paidQty || 0) + Number(dk.giftQty || 0))) || 0);
      const freeQ = 0;
      const paidQ = qty;
      const rawSt = (dk.status || hMp.status || '待生产') === '已收货' ? '已签收' : (dk.status || hMp.status || '待生产');
      const st = (rawSt === '待确认' || rawSt === '待支付' || rawSt === '待下单')
        ? '待生产'
        : rawSt;
      const isPreProdCancel = st === '已取消' && ['SCHOOL', 'AGENT'].includes(dk.cancelActor || '') && !hMp.mcNo;
      return {
        orderNo: String(dk.dkNo || dk.orderNo),
        seqNo: dk.seqNo || (idx + 1),
        mpNo: String(hMp.mpNo),
        batchNo: String(dk.mcNo || hMp.mcNo || ''),
        academicYear: hMp.academicYear || DEFAULT_ACADEMIC_YEAR,
        schoolId: own.schoolId,
        schoolName: own.schoolName,
        province: own.province || '浙江省',
        city: own.city || '杭州市',
        district: own.district || '上城区',
        mode: own.mode,
        agentId: own.agentId || '',
        agentName: own.agentName || '',
        status: st,
        submitTime: dk.submitTime || hMp.submitTime || nowStr(),
        submitUser: dk.submitUser || hMp.submitUser || '学校管理员',
        payTime: hMp.payTime || '',
        confirmTime: hMp.confirmTime || (hMp.mcNo ? (hMp.payTime || hMp.submitTime) : ''),
        shipTime: hMp.shipTime || '',
        recvTime: hMp.recvTime || '',
        carrier: hMp.carrier || '',
        trackingNo: hMp.trackingNo || '',
        shipTarget: hMp.shipTarget || (own.mode === '直营' ? 'SCHOOL' : 'SCHOOL'),
        shipReceiver: hMp.shipReceiver || '',
        shipPhone: hMp.shipPhone || '',
        shipAddress: hMp.shipAddress || '',
        walletTxNo: hMp.walletTxNo || '',
        withholdReason: hMp.withholdReason || '',
        cancelActor: dk.cancelActor || '',
        cancelOperator: dk.cancelOperator || '',
        cancelTime: dk.cancelTime || '',
        cancelReason: dk.cancelReason || '',
        excludedFromStats: dk.excludedFromStats != null ? Boolean(dk.excludedFromStats) : isPreProdCancel,
        updatedAt: hMp.updatedAt || hMp.submitTime || nowStr(),
        items: [
          {
            itemId: dk.itemId || ('it-' + dk.dkNo),
            category: cat,
            modelId: dk.modelId || (cat === 'RFID点评卡' ? 'product-mc-rfid-1' : 'product-mc-qr-1'),
            modelCode: dk.modelCode || (cat === 'RFID点评卡' ? 'MC-RFID-01' : 'MC-QR-01'),
            modelName: cleanLegacyWord(dk.styleName || (cat === 'RFID点评卡' ? 'RFID标准点评卡' : '二维码标准点评卡')),
            cardName: cleanLegacyWord(dk.cardName || '德育点评卡'),
            dimension: dk.dimensionText || '德育-品德',
            evalItem: dk.itemName && dk.itemName !== '--' && dk.itemName !== '通用' && dk.itemName !== '德育通用表扬' ? dk.itemName : '',
            growthScore: Number(dk.faceScore || 1),
            freeQty: freeQ,
            paidQty: paidQ,
            refundQty: Number(dk.refundedQty || 0),
            unitPrice: own.mode === '直营' ? 0 : Number(dk.unitPrice || (cat === 'RFID点评卡' ? 3.15 : 1.08)),
            opsCancelled: dk.cancelActor === 'OPS',
          },
        ],
      };
    });
  }

  // 全双向实时同步：ZXHMoralCrossHub（MP_HUB + FIN_HUB）<-> BIZ
  function syncWithCrossHub(state, pushLocalChanges = false) {
    const hub = window.ZXHMoralCrossHub;
    if (!hub) {
      state.mps = deriveMpsFromOrders(state);
      return state;
    }

    // 1. 规范化本地订单无赠送（freeQty = 0, paidQty = totalQty；直营学校实付 ¥0.00）、退款单类型与残留旧词
    (state.orders || []).forEach(o => {
      (o.items || []).forEach(it => {
        if (it.evalItem === '通用' || it.evalItem === '德育通用表扬' || it.evalItem === '--') it.evalItem = '';
        const tot = Math.max(0, Number(it.paidQty || 0) + Number(it.freeQty || 0));
        it.freeQty = 0;
        it.paidQty = tot;
        if (Number(it.refundQty || 0) > tot) it.refundQty = tot;
        if (o.mode === '直营') it.unitPrice = 0;
      });
    });
    (state.refunds || []).forEach(r => {
      r.refundType = normalizeRefundType(r.refundType);
      r.channel = '代理商预充值钱包';
      r.categories = (r.categories || []).map(cleanLegacyWord);
      r.refundFreeQty = 0;
      r.refundPaidQty = Number(r.refundQty || 0);
      if (Array.isArray(r.items)) {
        r.items.forEach(it => {
          it.category = cleanLegacyWord(it.category);
          it.modelName = cleanLegacyWord(it.modelName);
          it.cardName = cleanLegacyWord(it.cardName);
          if (it.evalItem === '通用' || it.evalItem === '德育通用表扬') it.evalItem = '';
          const q = Number(it.qty || it.paidQty || r.refundQty || 0);
          it.qty = q;
          it.paidQty = q;
          it.freeQty = 0;
        });
      }
    });
    (state.refundAudits || []).forEach(a => {
      a.category = cleanLegacyWord(a.category);
      a.modelName = cleanLegacyWord(a.modelName);
      a.cardName = cleanLegacyWord(a.cardName);
    });
    (state.ledgers || []).forEach(l => {
      l.summary = cleanLegacyWord(l.summary);
    });

    // 2. 双向合并 MP_HUB
    const mpHub = hub.readMpHub();
    const localMps = deriveMpsFromOrders(state);
    const localMpMap = new Map(localMps.map(m => [m.mpNo, m]));
    const hubMpMap = new Map((mpHub.mps || []).filter(m => m && m.mpNo).map(m => [m.mpNo, m]));
    let mpHubDirty = false;
    let localOrdersDirty = false;

    const statusRank = { '待生产': 1, '生产中': 2, '已发货': 3, '已签收': 4, '已完成': 5, '已取消': 6 };

    hubMpMap.forEach((hMp, mpNo) => {
      const lMp = localMpMap.get(mpNo);
      if (!lMp) {
        // 学校端 / 代理商端新提交的 MP：直接合入本地 orders
        const incomingOrders = convertHubMpToOrders(hMp, state);
        if (incomingOrders.length) {
          state.orders.unshift(...incomingOrders);
          localOrdersDirty = true;
        }
      } else if (!pushLocalChanges) {
        // 若远端 MP_HUB 状态比本地更靠后（例如学校端确认收货、学校/代理商取消了某条 DK 或代理商完成了钱包支付）
        const rHub = statusRank[hMp.status] || 0;
        const rLoc = statusRank[lMp.status] || 0;
        const hubCancelledCount = (hMp.dkList || []).filter(d => d.status === '已取消').length;
        const locCancelledCount = (lMp.dkList || []).filter(d => d.status === '已取消').length;
        if (rHub > rLoc || hubCancelledCount > locCancelledCount || (hMp.walletPaid && !lMp.walletPaid)) {
          const incomingOrders = convertHubMpToOrders(hMp, state);
          if (incomingOrders.length) {
            state.orders = state.orders.filter(o => o.mpNo !== mpNo);
            state.orders.unshift(...incomingOrders);
            localOrdersDirty = true;
          }
        }
      }
    });

    state.mps = deriveMpsFromOrders(state);
    state.mps.forEach(lMp => {
      const existingIdx = mpHub.mps.findIndex(m => m && m.mpNo === lMp.mpNo);
      if (existingIdx < 0) {
        mpHub.mps.push(lMp);
        mpHubDirty = true;
      } else if (pushLocalChanges) {
        mpHub.mps[existingIdx] = lMp;
        mpHubDirty = true;
      }
    });
    if (mpHubDirty) hub.writeMpHub(mpHub);

    // 3. 双向合并 FIN_HUB（wraList / mcaList / mcrList / wlList）
    const fin = hub.readFinHub();
    let finDirty = false;

    // 3A. WR 线下充值申请（统一 2 位字母前缀 WR + 16 位数字，付款账号与平台收款账号严格去非法符号仅留纯数字）
    const cleanAcctDigits = v => String(v || '').replace(/[^\d]/g, '');
    const normalizeWrNo = v => {
      const s = String(v || '').trim();
      if (/^WRA\d+/i.test(s)) return 'WR' + s.slice(3);
      return s;
    };
    const DEF_RECV_NAME = '智小徽教育科技（浙江）有限公司';
    const DEF_RECV_BANK = '中国工商银行杭州高新支行';
    const DEF_RECV_ACCT = '1202026209900188801';
    (state.rechargeApps || []).forEach(a => {
      if (!a) return;
      a.appNo = normalizeWrNo(a.appNo);
      if (a.payerAccountNo) a.payerAccountNo = cleanAcctDigits(a.payerAccountNo);
      a.receiveAccountName = a.receiveAccountName || DEF_RECV_NAME;
      a.receiveBankName = a.receiveBankName || DEF_RECV_BANK;
      a.receiveAccountNo = cleanAcctDigits(a.receiveAccountNo || DEF_RECV_ACCT);
    });
    const localWraMap = new Map((state.rechargeApps || []).map(a => [a.appNo, a]));
    (fin.wraList || []).forEach(hw => {
      if (!hw) return;
      const wraNo = normalizeWrNo(hw.appNo || hw.wraNo || hw.payOrderNo || hw.applyNo || '');
      if (!wraNo) return;
      hw.appNo = wraNo;
      hw.wraNo = wraNo;
      const cleanPayerAcct = cleanAcctDigits(hw.payerAccountNo != null ? hw.payerAccountNo : String(hw.payerBank || '').split(' ').slice(1).join(''));
      const cleanRecvAcct = cleanAcctDigits(hw.receiveAccountNo || DEF_RECV_ACCT);
      const lw = localWraMap.get(wraNo);
      if (!lw) {
        const mapped = {
          appNo: wraNo,
          agentId: hw.agentId || 'agent-hangzhou-approved-demo',
          agentName: hw.agentName || '杭州启航教育',
          applicant: hw.applicant || hw.submitter || '周经理（ag_zhou）',
          applicantId: hw.applicantId || 'ag_zhou',
          amount: Number(hw.amount || 0),
          payMethod: hw.payMethod || '对公银行转账',
          payerName: hw.payerName || hw.agentName || '',
          payerBankName: hw.payerBankName || String(hw.payerBank || '').split(' ')[0] || '',
          payerAccountNo: cleanPayerAcct,
          payerBank: [hw.payerBankName || String(hw.payerBank || '').split(' ')[0] || '', cleanPayerAcct].filter(Boolean).join(' ') || '--',
          receiveAccountName: hw.receiveAccountName || DEF_RECV_NAME,
          receiveBankName: hw.receiveBankName || DEF_RECV_BANK,
          receiveAccountNo: cleanRecvAcct,
          bankSerial: String(hw.bankSerial || ''),
          arrivalDate: hw.arrivalDate || String(hw.arrivalTime || hw.payDate || hw.applyTime || '').slice(0, 10),
          arrivalTime: hw.arrivalTime || hw.payDate || hw.applyTime || nowStr(),
          voucherUrl: hw.voucherUrl || makeBankReceiptSvg(hw.payerName || hw.agentName || '代理商', Number(hw.amount || 0), hw.bankSerial || '--', hw.arrivalTime || nowStr()),
          remark: cleanLegacyWord(hw.remark || ''),
          submitTime: hw.submitTime || hw.applyTime || hw.createdAt || nowStr(),
          applyTime: hw.applyTime || hw.submitTime || hw.createdAt || nowStr(),
          status: hw.status || '待审核',
          withdrawTime: hw.withdrawTime || '',
          auditor: hw.auditor || '',
          auditTime: hw.auditTime || '',
          auditRemark: hw.auditRemark || '',
          walletTxNo: hw.walletTxNo || '',
        };
        state.rechargeApps.unshift(mapped);
        localWraMap.set(mapped.appNo, mapped);
        localOrdersDirty = true;
      } else if (!pushLocalChanges && lw.status === '待审核' && hw.status && hw.status !== '待审核') {
        lw.status = hw.status;
        lw.withdrawTime = hw.withdrawTime || lw.withdrawTime || nowStr();
        lw.auditor = hw.auditor || lw.auditor;
        lw.auditTime = hw.auditTime || lw.auditTime;
        lw.auditRemark = hw.auditRemark || lw.auditRemark;
        localOrdersDirty = true;
      }
    });
    (state.rechargeApps || []).forEach(lw => {
      const idx = fin.wraList.findIndex(x => x && String(x.appNo || x.wraNo || x.payOrderNo || x.applyNo) === String(lw.appNo));
      if (idx < 0) {
        fin.wraList.push({ ...lw, appNo: lw.appNo, wraNo: lw.appNo, payOrderNo: lw.appNo, applyNo: lw.appNo });
        finDirty = true;
      } else if (pushLocalChanges || (fin.wraList[idx].status === '待审核' && lw.status !== '待审核')) {
        fin.wraList[idx] = { ...fin.wraList[idx], ...lw, appNo: lw.appNo, wraNo: lw.appNo, payOrderNo: lw.appNo, applyNo: lw.appNo };
        finDirty = true;
      }
    });

    // 3B. MCA 退款申请审核
    const localMcaMap = new Map((state.refundAudits || []).map(a => [a.auditNo, a]));
    (fin.mcaList || []).forEach(hm => {
      if (!hm) return;
      const mcaNo = String(hm.auditNo || hm.applyNo || hm.mcaNo || '');
      if (!mcaNo) return;
      hm.auditNo = mcaNo;
      const lm = localMcaMap.get(mcaNo);
      if (!lm) {
        const mapped = {
          auditNo: mcaNo,
          orderNo: hm.orderNo || hm.dkNo || '',
          mpNo: hm.mpNo || '',
          batchNo: hm.batchNo || hm.mcNo || '',
          itemId: hm.itemId || '',
          schoolId: hm.schoolId || '',
          schoolName: hm.schoolName || '合作学校',
          mode: '代理',
          agentId: hm.agentId || 'agent-hangzhou-approved-demo',
          agentName: hm.agentName || '杭州启航教育',
          applicant: hm.applicant || '周经理（ag_zhou）',
          applicantId: hm.applicantId || 'ag_zhou',
          category: cleanLegacyWord(hm.category || 'RFID点评卡'),
          modelName: cleanLegacyWord(hm.modelName || hm.styleName || 'RFID标准点评卡'),
          cardName: cleanLegacyWord(hm.cardName || '德育点评卡'),
          applyQty: Number(hm.applyQty || hm.refundQty || 0),
          unitPrice: Number(hm.unitPrice || 0),
          refundAmount: Number(hm.refundAmount || 0),
          reason: cleanLegacyWord(hm.reason || ''),
          status: hm.status || '待审核',
          applyTime: hm.applyTime || hm.createdAt || nowStr(),
          withdrawTime: hm.withdrawTime || '',
          auditor: hm.auditor || '',
          auditTime: hm.auditTime || '',
          auditRemark: hm.auditRemark || '',
          refundNo: hm.refundNo || '',
        };
        state.refundAudits.unshift(mapped);
        localMcaMap.set(mapped.auditNo, mapped);
        localOrdersDirty = true;
      } else if (!pushLocalChanges && lm.status === '待审核' && hm.status && hm.status !== '待审核') {
        lm.status = hm.status;
        lm.withdrawTime = hm.withdrawTime || lm.withdrawTime || nowStr();
        lm.auditor = hm.auditor || lm.auditor;
        lm.auditTime = hm.auditTime || lm.auditTime;
        lm.auditRemark = hm.auditRemark || lm.auditRemark;
        lm.refundNo = hm.refundNo || lm.refundNo;
        localOrdersDirty = true;
      }
    });
    (state.refundAudits || []).forEach(lm => {
      const idx = fin.mcaList.findIndex(x => x && String(x.auditNo || x.applyNo || x.mcaNo) === String(lm.auditNo));
      if (idx < 0) {
        fin.mcaList.push({ ...lm, auditNo: lm.auditNo, applyNo: lm.auditNo, mcaNo: lm.auditNo, dkNo: lm.orderNo });
        finDirty = true;
      } else if (pushLocalChanges || (fin.mcaList[idx].status === '待审核' && lm.status !== '待审核')) {
        fin.mcaList[idx] = { ...fin.mcaList[idx], ...lm, auditNo: lm.auditNo, applyNo: lm.auditNo, mcaNo: lm.auditNo, dkNo: lm.orderNo };
        finDirty = true;
      }
    });

    // 3C. MCR 退款单
    const localMcrMap = new Map((state.refunds || []).map(r => [r.refundNo, r]));
    (fin.mcrList || []).forEach(hr => {
      if (!hr || !hr.refundNo) return;
      if (!localMcrMap.has(hr.refundNo)) {
        const normType = normalizeRefundType(hr.refundType);
        const mapped = {
          refundNo: hr.refundNo,
          orderNo: hr.orderNo || hr.dkNo || '',
          mpNo: hr.mpNo || '',
          batchNo: hr.batchNo || hr.mcNo || '',
          auditNo: hr.auditNo || '',
          applicant: hr.applicant || '',
          schoolName: hr.schoolName || '合作学校',
          mode: hr.mode || '代理',
          agentId: hr.agentId || 'agent-hangzhou-approved-demo',
          agentName: hr.agentName || '杭州启航教育',
          categories: (hr.categories || [hr.category || 'RFID点评卡']).map(cleanLegacyWord),
          refundQty: Number(hr.refundQty || 0),
          refundAmount: Number(hr.refundAmount || 0),
          channel: '代理商预充值钱包',
          walletTxNo: hr.walletTxNo || hr.wlNo || '',
          refundType: normType,
          status: '退款成功',
          operator: hr.operator || '--',
          createdAt: hr.createdAt || nowStr(),
          okAt: hr.okAt || hr.createdAt || nowStr(),
          reason: cleanLegacyWord(hr.reason || ''),
          items: Array.isArray(hr.items) ? hr.items : [],
        };
        state.refunds.unshift(mapped);
        localMcrMap.set(mapped.refundNo, mapped);
        localOrdersDirty = true;
      }
    });
    (state.refunds || []).forEach(lr => {
      lr.refundType = normalizeRefundType(lr.refundType);
      const idx = fin.mcrList.findIndex(x => x && x.refundNo === lr.refundNo);
      if (idx < 0) {
        fin.mcrList.push({ ...lr, dkNo: lr.orderNo });
        finDirty = true;
      } else if (pushLocalChanges) {
        fin.mcrList[idx] = { ...fin.mcrList[idx], ...lr, dkNo: lr.orderNo };
        finDirty = true;
      }
    });

    // 3D. WL 钱包流水（含代理商线上对公充值 WP 入账、交易对账按原单补记入账、代理商点评卡付款、退款退回）
    const localWlMap = new Map((state.ledgers || []).map(l => [l.txNo, l]));
    (fin.wlList || []).forEach(hwl => {
      const no = hwl?.wlNo || hwl?.txNo;
      if (!no || localWlMap.has(no)) return;
      const rawAmt = Number(hwl.amount || 0);
      const isOut = hwl.direction === 'OUT' || rawAmt < 0 || ['点评卡付款', '消费', '余额提现', '提现'].includes(hwl.bizType || hwl.type);
      const signedAmt = isOut ? -Math.abs(rawAmt) : Math.abs(rawAmt);
      let uiType = hwl.type || '充值';
      const bt = String(hwl.bizType || hwl.type || '');
      if (/付款|消费/.test(bt)) uiType = '消费';
      else if (/退款/.test(bt)) uiType = '退款退回';
      else if (/提现/.test(bt)) uiType = '提现';
      else uiType = '充值';
      const mapped = {
        txNo: no,
        wlNo: no,
        agentId: hwl.agentId || 'agent-hangzhou-approved-demo',
        type: uiType,
        bizType: hwl.bizType || (uiType === '消费' ? '点评卡付款' : uiType === '退款退回' ? '点评卡退款退回' : '线上充值'),
        amount: Number(signedAmt.toFixed(2)),
        time: hwl.createdAt || hwl.time || nowStr(),
        orderNo: hwl.orderNo || hwl.dkNo || '',
        mpNo: hwl.mpNo || (/^MP/.test(String(hwl.relNo || '')) ? hwl.relNo : ''),
        refundNo: hwl.refundNo || (/^MCR/.test(String(hwl.relNo || '')) ? hwl.relNo : ''),
        payMethod: hwl.payMethod || (bt === '线上充值' ? '企业网银线上充值' : '对公银行转账'),
        payerName: hwl.payerName || hwl.agentName || '',
        payerBankName: hwl.payerBankName || '',
        payerAccountNo: hwl.payerAccountNo != null ? String(hwl.payerAccountNo) : '',
        payerBank: hwl.payerBank || '',
        bankSerial: hwl.bankSerial || '',
        channelOrderNo: hwl.channelOrderNo || '',
        voucherUrl: hwl.voucherUrl || '',
        refNo: hwl.relNo || hwl.refNo || hwl.bankSerial || '',
        summary: cleanLegacyWord(hwl.remark || hwl.summary || bt || '钱包资金变动'),
        operator: hwl.operator || '系统',
      };
      state.ledgers.push(mapped);
      localWlMap.set(no, mapped);
      localOrdersDirty = true;
    });

    (state.ledgers || []).forEach(ll => {
      const no = ll.txNo || ll.wlNo;
      if (!no) return;
      if (!fin.wlList.some(x => (x.wlNo || x.txNo) === no)) {
        const ag = (state.wallets || []).find(w => w.agentId === ll.agentId);
        fin.wlList.push({
          wlNo: no,
          txNo: no,
          agentId: ll.agentId,
          agentName: ag?.agentName || '',
          bizType: ll.bizType || (ll.type === '消费' ? '点评卡付款' : ll.type === '退款退回' ? '点评卡退款退回' : ll.type === '提现' ? '余额提现' : '线下充值'),
          type: ll.type,
          direction: Number(ll.amount || 0) < 0 ? 'OUT' : 'IN',
          amount: Math.abs(Number(ll.amount || 0)),
          relNo: ll.refNo || ll.mpNo || ll.orderNo || ll.refundNo || ll.bankSerial || '',
          orderNo: ll.orderNo || '',
          mpNo: ll.mpNo || '',
          refundNo: ll.refundNo || '',
          bankSerial: ll.bankSerial || '',
          payerName: ll.payerName || '',
          payerBankName: ll.payerBankName || '',
          payerAccountNo: ll.payerAccountNo != null ? String(ll.payerAccountNo) : '',
          payerBank: ll.payerBank || '',
          voucherUrl: ll.voucherUrl || '',
          operator: ll.operator || '',
          createdAt: ll.time || nowStr(),
          remark: cleanLegacyWord(ll.summary || ''),
        });
        finDirty = true;
      }
    });

    if (finDirty) hub.writeFinHub(fin);
    if (localOrdersDirty) {
      state.mps = deriveMpsFromOrders(state);
      try { localStorage.setItem(BIZ_KEY, JSON.stringify(state)); } catch {}
    }
    return state;
  }

  // 自动流转规则：历史「已收货」规范为「已签收」；「已签收」满 7 个自然日同时间自动流转为「已完成」（取消「任一卡已使用即自动完成」规则）
  function applyAutoCompleteRules(state) {
    if (!state || !Array.isArray(state.orders)) return false;
    let changed = false;
    const nowMs = Date.now();
    state.orders.forEach(o => {
      if (!o) return;
      if (o.status === '已收货') {
        o.status = '已签收';
        changed = true;
      }
    });
    state.orders.forEach(o => {
      if (!o || o.status === '已取消' || o.status === '已完成') return;
      if (o.status === '已签收' && o.recvTime) {
        const recvMs = Date.parse(String(o.recvTime).replace(' ', 'T'));
        if (Number.isFinite(recvMs) && nowMs - recvMs >= 7 * 86400000) {
          o.status = '已完成';
          if (!o.completeTime) {
            const doneD = new Date(recvMs + 7 * 86400000);
            o.completeTime = `${doneD.getFullYear()}-${pad2(doneD.getMonth() + 1)}-${pad2(doneD.getDate())} ${pad2(doneD.getHours())}:${pad2(doneD.getMinutes())}:${pad2(doneD.getSeconds())}`;
          }
          if (!o.completeReason) o.completeReason = '已签收满7个自然日自动完成';
          changed = true;
        }
      }
    });
    return changed;
  }

  function loadBiz() {
    let state = null;
    try {
      const raw = localStorage.getItem(BIZ_KEY);
      if (raw) state = JSON.parse(raw);
    } catch {}
    if (!state || Number(state.schemaVer || 0) < SCHEMA_VER) {
      state = buildInitialBizState();
      try { localStorage.setItem(BIZ_KEY, JSON.stringify(state)); } catch {}
    }
    syncAgentsFromCatalog(state);
    applyAutoCompleteRules(state);
    syncWithCrossHub(state, false);
    applyAutoCompleteRules(state);
    // 历史「待下单 / 待支付 / 待确认」统一归入「待生产」；直营学校单价按 ¥0.00 执行
    (state.orders || []).forEach(o => {
      if (!o) return;
      if (o.status === '待下单' || o.status === '待支付' || o.status === '待确认') o.status = '待生产';
      if (o.mode === '直营') {
        (o.items || []).forEach(it => { it.unitPrice = 0; });
      }
    });
    return state;
  }

  function notifyParentTodoRefresh() {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ channel: 'zxh-ops-todo-refresh-v1' }, location.origin);
      }
    } catch {}
  }

  function saveBiz(state) {
    state.schemaVer = SCHEMA_VER;
    state.mps = deriveMpsFromOrders(state);
    syncWithCrossHub(state, true);
    try {
      localStorage.setItem(BIZ_KEY, JSON.stringify(state));
    } catch {}
    notifyParentTodoRefresh();
  }

  function readCatalog() {
    try {
      return JSON.parse(localStorage.getItem(CATALOG_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function readPackages() {
    try {
      return JSON.parse(localStorage.getItem(PKG_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  function resolveSchoolPkgConfig(school) {
    const pkgs = readPackages();
    if (!school) return null;
    const directHit = Object.values(pkgs).find(c => c && c.ownerType === 'SCHOOL' && (c.ownerId === school.id || c.ownerName === school.name));
    if (directHit) return directHit;
    if (school.mode === '代理' && school.agentId) {
      return pkgs[`AGENT:${school.agentId}`] || null;
    }
    return null;
  }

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
    const qty = Math.max(0, Math.floor(Number(totalQty) || 0));
    return { totalQty: qty, freeQty: 0, paidQty: qty };
  }

  function syncAgentsFromCatalog(state) {
    const cat = readCatalog();
    let changed = false;
    if (cat && Array.isArray(cat.agents)) {
      const levels = Array.isArray(cat.levels) ? cat.levels : [];
      cat.agents.forEach(ag => {
        if (!ag || ag.deleted) return;
        const lv = levels.find(l => l.id === ag.levelId);
        const lvLabel = lv ? lv.name : '已绑定等级';
        const existing = state.wallets.find(w => w.agentId === ag.id);
        if (!existing) {
          state.wallets.push({
            agentId: ag.id,
            agentName: ag.agentName,
            username: ag.username || (ag.id === 'agent-hangzhou-approved-demo' ? 'hz_qihang_approved' : 'agent_user'),
            levelName: lvLabel,
            createdAt: ag.createdAt || nowStr().slice(0, 16),
          });
          changed = true;
        } else {
          if (ag.agentName && existing.agentName !== ag.agentName) { existing.agentName = ag.agentName; changed = true; }
          if (ag.username && existing.username !== ag.username) { existing.username = ag.username; changed = true; }
          if (ag.createdAt && existing.createdAt !== ag.createdAt) { existing.createdAt = ag.createdAt; changed = true; }
          if (lv && existing.levelName !== lvLabel) { existing.levelName = lvLabel; changed = true; }
        }
      });
    }
    state.wallets.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.agentId || '').localeCompare(String(b.agentId || '')));
    if (changed) {
      try { localStorage.setItem(BIZ_KEY, JSON.stringify(state)); } catch {}
    }
  }

  function computeWalletStats(state, agentId) {
    const txs = (state.ledgers || [])
      .filter(t => t.agentId === agentId)
      .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')) || String(a.txNo || '').localeCompare(String(b.txNo || '')));
    let recharge = 0, consume = 0, refundBack = 0, withdraw = 0, balance = 0;
    txs.forEach(t => {
      const amt = Number(t.amount || 0);
      balance = Number((balance + amt).toFixed(2));
      t.balanceAfter = balance;
      if (t.type === '充值') recharge += amt;
      else if (t.type === '消费') consume += Math.abs(amt);
      else if (t.type === '退款退回') refundBack += amt;
      else if (t.type === '提现') withdraw += Math.abs(amt);
    });
    const lastTime = txs.length ? txs[txs.length - 1].time : '--';
    return {
      balance: Number(balance.toFixed(2)),
      recharge: Number(recharge.toFixed(2)),
      consume: Number(consume.toFixed(2)),
      refundBack: Number(refundBack.toFixed(2)),
      withdraw: Number(withdraw.toFixed(2)),
      count: txs.length,
      lastTime,
      txs: [...txs].reverse(),
    };
  }

  function getAgentDefaultShip(agentId, agentName = '') {
    if (AGENT_DEFAULT_SHIPS[agentId]) return AGENT_DEFAULT_SHIPS[agentId];
    return {
      name: `${agentName || '代理商'}收货专员`,
      tel: '13858009900',
      addr: `浙江省杭州市滨江区江南大道1088号${agentName || '代理商'}运营仓库`,
    };
  }

  function currentOpsUser() {
    try {
      const raw = sessionStorage.getItem('zxh_ops_user') || localStorage.getItem(ACTIVE_USER_KEY) || 'null';
      const u = JSON.parse(raw);
      if (u && u.id) {
        return {
          ...u,
          label: u.label || `${u.name}（${u.id}）`,
        };
      }
    } catch {}
    return { id: 'admin', name: '于洛', roles: ['全部权限'], label: '于洛（全部权限）' };
  }

  // 默认角色权限回退表（与 admin-trade/index.html ROLES 严格一致：仅「全部权限」默认拥有「代扣代理商钱包」，其余 6 个非超管角色全部默认关闭）
  const DEFAULT_ROLE_PERMS = {
    '全部权限': ['*'],
    '运营主管': [
      '德育点评卡', '德育点评卡/办理统计', '德育点评卡/办理统计/确认生产', '德育点评卡/办理统计/提交生产', '德育点评卡/办理统计/明细导出', '德育点评卡/办理统计/发货',
      '德育点评卡/办理明细', '德育点评卡/办理明细/导出', '德育点评卡/办理明细/退款', '德育点评卡/办理明细/取消办理',
      '德育点评卡/退款单', '德育点评卡/退款单/导出',
      '德育点评卡/退款审核', '德育点评卡/退款审核/审核', '德育点评卡/退款审核/导出',
      '财务结算', '财务结算/代理商结算明细', '财务结算/代理商结算明细/导出', '财务结算/代理商结算明细/结清', '财务结算/代理商结算明细/充值审核',
      '财务结算/对账管理', '财务结算/对账管理/导出',
    ],
    '运营专员': [
      '德育点评卡', '德育点评卡/办理统计', '德育点评卡/办理统计/确认生产', '德育点评卡/办理统计/提交生产', '德育点评卡/办理统计/明细导出', '德育点评卡/办理统计/发货',
      '德育点评卡/办理明细', '德育点评卡/办理明细/导出', '德育点评卡/办理明细/退款', '德育点评卡/办理明细/取消办理',
      '德育点评卡/退款单', '德育点评卡/退款单/导出',
      '德育点评卡/退款审核', '德育点评卡/退款审核/审核', '德育点评卡/退款审核/导出',
    ],
    '财务': [
      '德育点评卡/办理统计', '德育点评卡/办理统计/明细导出',
      '德育点评卡/办理明细', '德育点评卡/办理明细/导出',
      '德育点评卡/退款单', '德育点评卡/退款单/导出',
      '德育点评卡/退款审核', '德育点评卡/退款审核/审核', '德育点评卡/退款审核/导出',
      '财务结算', '财务结算/代理商结算明细', '财务结算/代理商结算明细/导出', '财务结算/代理商结算明细/结清', '财务结算/代理商结算明细/充值审核',
      '财务结算/对账管理', '财务结算/对账管理/导出',
    ],
    '出纳': [],
    '客服': ['德育点评卡/办理明细', '德育点评卡/退款单', '德育点评卡/退款审核', '德育点评卡/退款审核/审核'],
    '数据分析': ['德育点评卡/办理统计', '德育点评卡/办理统计/明细导出', '德育点评卡/办理明细', '德育点评卡/办理明细/导出', '德育点评卡/退款单', '德育点评卡/退款单/导出'],
  };

  function hasOpsPerm(permId) {
    const u = currentOpsUser();
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem(ROLES_PERM_KEY) || 'null'); } catch {}
    if (stored && Array.isArray(stored.mask) && stored.mask.includes(permId)) return false;

    let userRoles = Array.isArray(u.roles) && u.roles.length ? u.roles.slice() : ['全部权限'];
    if (stored && Array.isArray(stored.accts)) {
      const hitAcct = stored.accts.find(a => a.u === u.id);
      if (hitAcct && Array.isArray(hitAcct.roles) && hitAcct.roles.length) {
        userRoles = hitAcct.roles.slice();
      }
    }

    if (stored && Array.isArray(stored.roles) && stored.roles.length) {
      return userRoles.some(rName => {
        const roleObj = stored.roles.find(r => r.n === rName);
        if (!roleObj) return false;
        if (roleObj.sys) return true;
        return Array.isArray(roleObj.perms) && roleObj.perms.includes(permId);
      });
    }

    return userRoles.some(rName => {
      const list = DEFAULT_ROLE_PERMS[rName] || [];
      return list.includes('*') || list.includes(permId);
    });
  }

  function recordOpsTodoHandled(payload) {
    try {
      const u = currentOpsUser();
      const raw = JSON.parse(localStorage.getItem(OPS_TODO_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        raw.handled = Array.isArray(raw.handled) ? raw.handled : [];
        if (payload.bizNo) {
          raw.handled.unshift({
            id: 'HD-' + payload.bizNo + '-' + Date.now(),
            bizNo: payload.bizNo,
            category: payload.opsTodoCategory || '德育点评卡',
            title: payload.opsHandledTitle || payload.title || '已处理事项',
            body: payload.body || '',
            handledAt: Date.now(),
            handledBy: u.id,
            handledByName: u.name,
            targetPage: payload.opsTargetPage || 'moralCard.statistics',
            ...(payload.opsTargetParams ? { targetParams: payload.opsTargetParams } : {}),
          });
          (raw.notifications || []).forEach(n => {
            if (n.timeoutBizNo === payload.bizNo) {
              n.handled = true;
              n.read = true;
            }
          });
        }
        localStorage.setItem(OPS_TODO_KEY, JSON.stringify(raw));
      }
    } catch {}
    notifyParentTodoRefresh();
  }

  function pushAgentSharedNotice(payload) {
    if (window.ZXHMoralCrossHub?.pushAgentAuditResultNotice) {
      window.ZXHMoralCrossHub.pushAgentAuditResultNotice({
        bizNo: payload.bizNo,
        agentId: payload.agentId,
        agentName: payload.agentName,
        applicantId: payload.applicantId,
        category: payload.category,
        title: payload.title,
        body: payload.body,
        targetPage: payload.targetPage,
      });
    }
    recordOpsTodoHandled(payload);
  }

  function mirrorOpsLog(type, target, detail, bizNo = '') {
    try {
      const u = currentOpsUser();
      const list = JSON.parse(localStorage.getItem(LIVE_LOG_KEY) || '[]');
      const inferredNo = bizNo || (/^(MC|MCR|MCA|MP|DK|WRA|WP|WL|TX|CO|CU)\d+/i.test(String(target || '')) ? String(target) : '');
      list.unshift({
        time: nowStr(),
        actorKey: u.id,
        actorName: u.name,
        username: u.id,
        end: '运营后台',
        org: '平台运营',
        type: cleanLegacyWord(type),
        target: String(target),
        bizNo: inferredNo,
        detail: cleanLegacyWord(detail),
        ip: '115.236.92.14',
      });
      localStorage.setItem(LIVE_LOG_KEY, JSON.stringify(list.slice(0, 150)));
    } catch {}
  }

  window.MCData = {
    BIZ_KEY,
    PKG_KEY,
    ROLES_PERM_KEY,
    ACTIVE_USER_KEY,
    REFUND_TYPES_6,
    normalizeRefundType,
    DEFAULT_ACADEMIC_YEAR,
    ACADEMIC_YEARS,
    DIMENSIONS,
    REGIONS,
    getAgentDefaultShip,
    nowStr,
    genNo,
    makeBankReceiptSvg,
    deriveMpsFromOrders,
    syncWithCrossHub,
    loadBiz,
    saveBiz,
    readCatalog,
    readPackages,
    resolveSchoolPkgConfig,
    getSchoolFreeQuotaInfo,
    splitOrderFreeAndPaid,
    syncAgentsFromCatalog,
    computeWalletStats,
    currentOpsUser,
    hasOpsPerm,
    recordOpsTodoHandled,
    pushAgentSharedNotice,
    mirrorOpsLog,
  };
})();
