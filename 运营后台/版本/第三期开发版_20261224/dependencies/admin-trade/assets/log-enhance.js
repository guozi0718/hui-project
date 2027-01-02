/* 操作日志 OL-01 / OL-02 全端标准增强脚本（挂载于 admin-trade#log）
 * 1. OL-01：5 项筛选工具栏 + 已筛选提示条 + 7 列标准表格（平台运营后台账号仅展示主行姓名，不显示副行；代理商账号副行展示代理商公司名称；学校/教师/家长账号副行展示对应端名与学校名称）
 * 2. OL-02：右侧 640px 详情抽屉仅保留右上角 × 关闭（无底部关闭按钮栏），展示 操作时间、操作人、操作端、所属机构、操作类型（彩色标签）、操作对象、业务单号（带一键复制，无则 --）、来源 IP，中部浅灰底圆角框展示流水账或变更 Diff
 * 3. 完整覆盖德育点评卡 v0.5 全模块操作类型与标准文案模板（无“作废/回收/补登/等级折扣%”旧词）
 */
(() => {
  'use strict';

  const EXTRA_GROUPS = [
    ['产品与渠道配置', ['新增产品型号', '编辑产品型号', '启用产品型号', '停用产品型号', '删除产品型号', '新增代理等级', '编辑代理等级']],
    ['合同与角色权限', ['设置代理商合同权限', '设置角色权限', '角色管理']],
    ['套餐与授权维护', ['编辑代理商产品授权', '保存代理商点评卡套餐', '保存学校点评卡套餐', '配置德育点评卡套餐']],
    ['德育点评卡履约', ['确认生产', '点评卡提交生产', '导出制卡包', '重新生成制卡包', '订单发货', '点评卡批次发货', '物流签收自动收货', '点评卡代确认收货', '取消办理记录', '取消办理', '导出卡号与二维码']],
    ['售后退款与财务审核', ['运营直接退款', '点评卡直接退款', '退款申请审核通过', '通过点评卡退款审核', '退款申请审核驳回', '驳回点评卡退款审核', '线下充值审核通过', '审核通过钱包充值申请', '线下充值审核驳回', '驳回代理商充值申请', '代理商钱包充值', '按原单补记入账']],
    ['数据导出', ['导出数据', '导出办理明细', '导出点评卡退款单', '导出点评卡退款审核', '导出充值支付单']],
    ['家校通知', ['发布通知', '代发通知', '发布定时通知', '代发定时通知', '修改通知', '删除通知', '删除定时通知']],
    ['客服管理', ['新增平台客服', '新增代理商客服', '编辑客服', '删除客服', '设置默认客服', '修改关联学校', '修改关联代理商']],
    ['用户反馈与文案', ['回复反馈', '提出反馈', '反馈追问', '修改监管账号配置', '修改学校账号配置']],
  ];

  // 语义化彩色标签：新增类绿色(tag-on)、编辑/设置类蓝色(tag-blue)、履约流转类青色(tag-cyan)、审核通过类紫色(tag-purple)、取消/停用/删除/退款/驳回类橙红色(tag-warn / tag-danger)、导出类中性灰蓝(tag-off)
  const EXTRA_TAGS = {
    '新增产品型号': 'tag-on', '启用产品型号': 'tag-on', '新增代理等级': 'tag-on',
    '编辑产品型号': 'tag-blue', '编辑代理等级': 'tag-blue',
    '停用产品型号': 'tag-warn', '删除产品型号': 'tag-danger',
    '设置代理商合同权限': 'tag-blue', '设置角色权限': 'tag-blue', '角色管理': 'tag-blue',
    '编辑代理商产品授权': 'tag-blue', '保存代理商点评卡套餐': 'tag-blue', '保存学校点评卡套餐': 'tag-blue', '配置德育点评卡套餐': 'tag-blue',
    '确认生产': 'tag-cyan', '点评卡提交生产': 'tag-cyan', '订单发货': 'tag-cyan', '点评卡批次发货': 'tag-cyan',
    '物流签收自动收货': 'tag-cyan', '点评卡代确认收货': 'tag-cyan',
    '导出制卡包': 'tag-off', '重新生成制卡包': 'tag-off', '导出卡号与二维码': 'tag-off',
    '导出数据': 'tag-off', '导出办理明细': 'tag-off', '导出点评卡退款单': 'tag-off', '导出点评卡退款审核': 'tag-off', '导出充值支付单': 'tag-off',
    '取消办理记录': 'tag-warn', '取消办理': 'tag-warn', '运营直接退款': 'tag-warn', '点评卡直接退款': 'tag-warn',
    '退款申请审核通过': 'tag-purple', '通过点评卡退款审核': 'tag-purple',
    '退款申请审核驳回': 'tag-danger', '驳回点评卡退款审核': 'tag-danger',
    '线下充值审核通过': 'tag-purple', '审核通过钱包充值申请': 'tag-purple',
    '线下充值审核驳回': 'tag-danger', '驳回代理商充值申请': 'tag-danger',
    '代理商钱包充值': 'tag-on', '按原单补记入账': 'tag-purple',
    '发布通知': 'tag-on', '代发通知': 'tag-on', '发布定时通知': 'tag-blue', '代发定时通知': 'tag-blue',
    '修改通知': 'tag-blue', '删除通知': 'tag-danger', '删除定时通知': 'tag-danger',
    '新增平台客服': 'tag-on', '新增代理商客服': 'tag-on', '编辑客服': 'tag-blue', '删除客服': 'tag-danger',
    '设置默认客服': 'tag-blue', '修改关联学校': 'tag-blue', '修改关联代理商': 'tag-blue',
    '回复反馈': 'tag-on', '提出反馈': 'tag-blue', '反馈追问': 'tag-warn',
    '修改监管账号配置': 'tag-blue', '修改学校账号配置': 'tag-blue',
  };

  const EXTRA_ACTORS = [
    { v: 'sch_qihang', n: '陈校长', u: 'sch_qihang', grp: '学校账号', end: '学校端', org: '启航小学' },
    { v: 'sch_sun', n: '刘婧', u: 'sch_sun', grp: '学校账号', end: '学校端', org: '阳光实验学校' },
    { v: 'tea_wang', n: '王芳', u: 'tea_wang', grp: '教师账号', end: '教师端', org: '市实验一小' },
    { v: 'tea_li', n: '李明', u: 'tea_li', grp: '教师账号', end: '教师端', org: '示范小学' },
    { v: 'par_zhao', n: '赵先生', u: '138****6612', grp: '家长账号', end: '家长端', org: '示范小学' },
    { v: 'par_sun', n: '孙女士', u: '139****4408', grp: '家长账号', end: '家长端', org: '启航小学' },
  ];
  const ACTOR_META = Object.fromEntries(EXTRA_ACTORS.map(a => [a.v, a]));

  const pad = n => String(n).padStart(2, '0');
  const agoTs = (days, h, m, s) => {
    const d = new Date(Date.now() - days * 86400000);
    d.setHours(h, m, s, 0);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  function cleanLegacyLogText(txt) {
    return String(txt || '')
      .replace(/作废/g, '停用')
      .replace(/等级折扣（?%?）?/g, '点评卡代理系数')
      .replace(/积分卡/g, '点评卡');
  }

  function extractBizNo(l) {
    if (l.bizNo && l.bizNo !== '--') return String(l.bizNo);
    const s = `${l.target || ''} ${l.detail || ''}`;
    const m = s.match(/\b(MCR\d{8,}|MR\d{8,}|MCA\d{8,}|MA\d{8,}|WRA\d{8,}|WR\d{8,}|WP\d{8,}|WL\d{8,}|MC\d{8,}|DK\d{8,}|MP\d{8,}|MC-(?:QR|RFID)-\d+|HT\d{6,}|RO\d{8,}|RA\d{8,}|SS\d{8,}|PM\d{8,}|WD-?\d{6,}|[PTSA][WJ]\d{8})\b/);
    return m ? m[1] : '';
  }

  function buildV05StandardSeeds() {
    return [
      {
        t: agoTs(0, 11, 18, 26), actor: 'admin', actorName: '于洛', end: '运营后台', org: '平台运营',
        type: '导出制卡包', target: '订单批次 MC2026120900000001', bizNo: 'MC2026120900000001',
        detail: '导出下载订单批次 MC2026120900000001（学校：杭州市采荷第二小学）制卡包 ZIP（含二维码点评卡 350 张、RFID点评卡 300 张明细表、19 位卡号、二维码地址及印刷版式 PDF）。',
        ip: '115.236.92.14'
      },
      {
        t: agoTs(0, 10, 52, 10), actor: 'ops_lead', actorName: '高志远', end: '运营后台', org: '平台运营',
        type: '编辑代理等级', target: '代理等级：A级代理', bizNo: '',
        detail: '编辑代理等级「A级代理」：校徽代理系数 0.92 → 0.90，点评卡代理系数 0.95 → 0.90；默认授权德育点评卡型号［二维码标准点评卡（MC-QR-01）、RFID标准点评卡（MC-RFID-01）］，均通过 ¥0.01 ≤ 折后渠道拿货价 ≤ 最高销售价动态校验。',
        ip: '115.236.92.18'
      },
      {
        t: agoTs(0, 10, 25, 44), actor: 'ops_liu', actorName: '刘慧敏', end: '运营后台', org: '平台运营',
        type: '退款申请审核通过', target: '退款申请 MA2026121000000001', bizNo: 'MA2026121000000001',
        detail: '审核代理商「宁波云启教育」退款申请 MA2026121000000001（办理记录 DK2026120800000004，学校：市实验二小）：审核通过，退卡 200 张，退回 ¥700.00 至代理商预充值钱包，生成退款单 MR2026121000000001 与钱包流水 WL2026121000000001，批量销毁未交付卡号 200 张（标为售前退单销毁）。审核意见：已核实退回张数，同意退回预充值钱包。',
        ip: '115.236.92.20'
      },
      {
        t: agoTs(0, 9, 54, 15), actor: 'ops_liu', actorName: '刘慧敏', end: '运营后台', org: '平台运营',
        type: '线下充值审核通过', target: '充值申请 WR2026120800000001', bizNo: 'WR2026120800000001',
        detail: '审核代理商「宁波云启教育」线下充值申请 WR2026120800000001（打款方式：对公银行转账，银行流水号：CMB2026120809156601，申请金额 ¥15,000.00）：审核通过并入账，生成钱包流水 WL2026120800000001。审核意见：银行回单核验无误，准予入账。',
        ip: '115.236.92.20'
      },
      {
        t: agoTs(1, 17, 15, 32), actor: 'ops_lead', actorName: '高志远', end: '运营后台', org: '平台运营',
        type: '运营直接退款', target: '办理记录 DK2026121100000002', bizNo: 'MR2026121100000002',
        detail: '对办理记录 DK2026121100000002（学校：红旗小学，代理商：宁波云启教育）执行整单直接退款（类型：运营全额退款）：退回 100 张，退回金额 ¥120.00 至代理商预充值钱包（退款单：MR2026121100000002，钱包流水：WL2026121100000002），同步批量销毁未交付卡号 100 张（标为售前退单销毁）。退款说明：整单退单退款。',
        ip: '115.236.92.18'
      },
      {
        t: agoTs(1, 16, 10, 8), actor: 'admin', actorName: '于洛', end: '运营后台', org: '平台运营',
        type: '设置代理商合同权限', target: '杭州启航教育（合同 HT-2026-HZ01）', bizNo: 'HT-2026-HZ01',
        detail: '编辑代理商「杭州启航教育」（合同 HT-2026-HZ01）代理商管理端权限：新开启［德育点评卡 › 退款单（查看、导出）］，保持关闭［德育点评卡 › 办理统计（发货）］。',
        ip: '115.236.92.14'
      },
      {
        t: agoTs(1, 15, 28, 55), actor: 'admin', actorName: '于洛', end: '运营后台', org: '平台运营',
        type: '保存代理商点评卡套餐', target: '代理商：杭州启航教育', bizNo: '',
        detail: '保存代理商「杭州启航教育」德育点评卡套餐：点评卡办理「开启」，单次定制张数 50/200/50000 张，每月可办理 1～28 日，有效套餐 2 款（二维码点评卡在前、RFID点评卡在后）。',
        ip: '115.236.92.14'
      },
      {
        t: agoTs(1, 14, 42, 18), actor: 'ops_zhou', actorName: '周明轩', end: '运营后台', org: '平台运营',
        type: '保存学校点评卡套餐', target: '学校：杭州市滨江实验小学', bizNo: '',
        detail: '保存学校「杭州市滨江实验小学」（直营）德育点评卡套餐：点评卡办理「开启」，单次定制张数 300/500/100000 张，每月可办理 1～31 日，销售单价固定只读 --，有效套餐 2 款。',
        ip: '115.236.92.22'
      },
      {
        t: agoTs(2, 16, 40, 19), actor: 'ops_lead', actorName: '高志远', end: '运营后台', org: '平台运营',
        type: '编辑产品型号', target: '二维码标准点评卡（MC-QR-01）', bizNo: 'MC-QR-01',
        detail: '编辑产品型号「二维码标准点评卡」（编码：MC-QR-01）：最高销售价由「¥4.50/张」变更为「¥5.00/张」（代理拿货基准价 ¥1.20/张保持不变，涉及受影响代理商 4 家）。',
        ip: '115.236.92.18'
      },
      {
        t: agoTs(2, 14, 15, 4), actor: 'ops_liu', actorName: '刘慧敏', end: '运营后台', org: '平台运营',
        type: '导出数据', target: '德育点评卡 › 退款单', bizNo: '',
        detail: '导出「德育点评卡 › 退款单」当前筛选结果数据（共 3 条记录）。',
        ip: '115.236.92.20'
      },
      {
        t: agoTs(2, 10, 42, 18), actor: 'ops_lead', actorName: '高志远', end: '运营后台', org: '平台运营',
        type: '代发通知', target: '示范小学 - 关于开展2026年秋季校园开放日的通知', bizNo: '',
        detail: '通知类型：美文通知；发布名义：示范小学（学校名义）；查收方式：签字；定时发送：关闭（立即发送）；正文：11块，2个文字块、3个图片块、4个视频块、2个链接块（https://edu.zhixiaohui.com/open-day、https://edu.zhixiaohui.com/campus-map）；附件：7份，2个图片、3个视频、2个链接（https://edu.zhixiaohui.com/schedule、https://edu.zhixiaohui.com/signup）；发布对象：学生212人，教师28人。',
        ip: '115.236.92.18'
      },
      {
        t: agoTs(3, 15, 37, 12), actor: 'ops_zhou', actorName: '周明轩', end: '运营后台', org: '平台运营',
        type: '回复反馈', target: 'AJ26000003', bizNo: 'AJ26000003',
        detail: '回复代理商功能建议（第1轮）：已收到建议，运营正在评估批量导出方案，后续版本优先支持。（附图0张）',
        ip: '115.236.92.22'
      },
      {
        t: agoTs(3, 11, 20, 8), actor: 'par_zhao', actorName: '赵先生', end: '家长端', org: '示范小学',
        type: '提出反馈', target: 'PW26000012', bizNo: 'PW26000012',
        detail: '提交问题反馈：校徽定位轨迹在早高峰进校门时偶尔延迟2分钟推送，麻烦排查。（附图1张）',
        ip: '112.97.62.145'
      },
    ];
  }

  function formatActorMain(l, endName) {
    if (l.actorName) {
      if (endName === '运营后台') return l.actorName;
      const acct = (ACTOR_META[l.actor] && ACTOR_META[l.actor].u) || l.actor || '';
      return acct ? `${l.actorName}（${acct}）` : l.actorName;
    }
    const raw = typeof logActorName === 'function' ? String(logActorName(l) || '') : String(l.actor || '');
    if (endName === '运营后台') {
      return raw.replace(/[（(][^）)]*[）)]/g, '').trim() || raw;
    }
    if (/[（(].+[）)]/.test(raw)) {
      return raw.replace(/\s*\(/g, '（').replace(/\)/g, '）');
    }
    return l.actor && raw && raw !== l.actor ? `${raw}（${l.actor}）` : raw;
  }

  function resolveEndAndOrg(l) {
    if (l.end && l.org) return { end: l.end, org: l.org };
    const meta = ACTOR_META[l.actor];
    if (meta) return { end: meta.end, org: meta.org };
    if (typeof agOfUser === 'function' && typeof AGENTS !== 'undefined') {
      const ag = agOfUser(l.actor);
      if (ag && AGENTS[ag]) return { end: '代理商端', org: AGENTS[ag].name };
    }
    if (l.actor === '系统') return { end: '运营后台', org: '平台运营' };
    return { end: l.end || '运营后台', org: l.org || '平台运营' };
  }

  const LIVE_LOG_KEY = 'zxh-ops-live-logs-v1';

  function syncLiveMoralLogs() {
    if (typeof LOGS === 'undefined' || !Array.isArray(LOGS)) return;
    try {
      const live = JSON.parse(localStorage.getItem(LIVE_LOG_KEY) || '[]') || [];
      let added = false;
      live.forEach(item => {
        if (!item || !item.time || !item.type) return;
        const sig = `${item.time}|${item.type}|${item.target}`;
        if (LOGS.some(x => `${x.t}|${x.type}|${x.target}` === sig)) return;
        LOGS.unshift({
          t: item.time,
          actor: item.actorKey || item.username || 'admin',
          actorName: item.actorName || '于洛',
          end: item.end || '运营后台',
          org: item.org || '平台运营',
          type: item.type,
          target: cleanLegacyLogText(item.target || ''),
          bizNo: item.bizNo || '',
          detail: cleanLegacyLogText(item.detail || ''),
          ip: item.ip || '115.236.92.14',
        });
        if (typeof LOG_TYPES_LIVE !== 'undefined' && Array.isArray(LOG_TYPES_LIVE) && !LOG_TYPES_LIVE.includes(item.type)) {
          LOG_TYPES_LIVE.push(item.type);
        }
        added = true;
      });
      if (added) {
        LOGS.sort((a, b) => String(b.t).localeCompare(String(a.t)));
        if (typeof CB_CFG !== 'undefined' && CB_CFG['lg-tp'] && typeof logTypeOpts === 'function') {
          CB_CFG['lg-tp'].opts = logTypeOpts(LOG_TYPES_LIVE);
        }
      }
    } catch {}
  }

  function init() {
    if (typeof LOG_TYPE_GROUPS !== 'undefined' && Array.isArray(LOG_TYPE_GROUPS)) {
      LOG_TYPE_GROUPS.forEach(g => {
        if (Array.isArray(g[1])) {
          const i = g[1].indexOf('账号管理');
          if (i >= 0) g[1].splice(i, 1);
        }
      });
      for (let idx = EXTRA_GROUPS.length - 1; idx >= 0; idx--) {
        const g = EXTRA_GROUPS[idx];
        if (!LOG_TYPE_GROUPS.some(x => x[0] === g[0])) LOG_TYPE_GROUPS.unshift(g);
      }
    }
    if (typeof LOG_TYPES_LIVE !== 'undefined' && Array.isArray(LOG_TYPES_LIVE)) {
      const idxAcc = LOG_TYPES_LIVE.indexOf('账号管理');
      if (idxAcc >= 0) LOG_TYPES_LIVE.splice(idxAcc, 1);
      EXTRA_GROUPS.flatMap(g => g[1]).forEach(t => {
        if (!LOG_TYPES_LIVE.includes(t)) LOG_TYPES_LIVE.push(t);
      });
      if (typeof CB_CFG !== 'undefined' && CB_CFG['lg-tp'] && typeof logTypeOpts === 'function') {
        CB_CFG['lg-tp'].opts = logTypeOpts(LOG_TYPES_LIVE);
      }
    }
    if (typeof T_LOG !== 'undefined') Object.assign(T_LOG, EXTRA_TAGS);

    if (typeof LG_OPS !== 'undefined' && Array.isArray(LG_OPS)) {
      EXTRA_ACTORS.forEach(a => {
        if (!LG_OPS.some(x => x.v === a.v)) {
          LG_OPS.push({ v: a.v, n: a.n, u: a.u + ' · ' + a.org, grp: a.grp });
        }
      });
    }

    if (typeof LOGS !== 'undefined' && Array.isArray(LOGS)) {
      for (let i = LOGS.length - 1; i >= 0; i--) {
        if (LOGS[i].type === '账号管理') {
          LOGS.splice(i, 1);
        } else {
          LOGS[i].detail = cleanLegacyLogText(LOGS[i].detail);
          LOGS[i].target = cleanLegacyLogText(LOGS[i].target);
        }
      }
      if (!LOGS.some(l => l.type === '导出制卡包')) {
        LOGS.unshift(...buildV05StandardSeeds());
        LOGS.sort((a, b) => String(b.t).localeCompare(String(a.t)));
      }
      syncLiveMoralLogs();
    }

    // 增强关键词匹配：支持匹配 target、bizNo、detail、ip
    if (typeof window.lgRows === 'function' && !window.lgRows.__enhanced) {
      window.lgRows = function () {
        syncLiveMoralLogs();
        return LOGS.filter(l => {
          const bNo = extractBizNo(l);
          const qHit = !LG.q || [l.target || '', bNo, l.detail || '', l.ip || ''].join(' ').toLowerCase().includes(LG.q);
          return qHit && (!LG.tp || l.type === LG.tp) && (!LG.ac || l.actor === LG.ac) && inRange(LG, l.t);
        });
      };
      window.lgRows.__enhanced = true;
    }

    // OL-01：平台运营后台账号仅展示主行姓名，不显示副行；代理商账号副行展示代理商公司名称；学校/教师/家长账号副行展示对应端名与学校名称
    if (typeof window.renderLogs === 'function' && !window.renderLogs.__enhanced) {
      window.renderLogs = function () {
        syncLiveMoralLogs();
        const rows = lgRows();
        const lgPage = (window.LG_PAGE = pgSlice('lg', rows, '条'));
        document.getElementById('lg-tb').innerHTML = rows.length
          ? lgPage.map((l, i) => {
              const info = resolveEndAndOrg(l);
              const name = formatActorMain(l, info.end);
              const sub =
                info.end === '运营后台'
                  ? ''
                  : info.end === '代理商端'
                    ? `<div class="sub2">${logEsc(info.org)}</div>`
                    : `<div class="sub2">${logEsc(info.end)} · ${logEsc(info.org)}</div>`;
              const ipDisp = !l.ip || l.ip === '—' ? '系统自动' : l.ip;
              return logRowHtml(Object.assign({}, l, { ip: ipDisp }), i, logEsc(name) + sub, T_LOG);
            }).join('')
          : '<tr><td colspan="7" class="empty">暂无对应数据</td></tr>';
        if (typeof setTip === 'function') {
          const parts = lgFilterParts();
          setTip('lg-tip', parts.length ? parts.concat(`共 ${rows.length} 条`) : []);
        }
      };
      window.renderLogs.__enhanced = true;
    }

    // OL-02：右侧 640px 详情抽屉仅保留右上角 × 关闭，明确展示 操作时间、操作人、操作端、所属机构、操作类型、操作对象、业务单号（带复制，无则 --）、来源 IP 及浅灰框详情
    if (typeof window.openLog === 'function' && !window.openLog.__enhanced) {
      window.openLog = function (i) {
        const l = window.LG_PAGE[i];
        if (!l) return;
        const info = resolveEndAndOrg(l);
        const name = formatActorMain(l, info.end);
        const bizNo = extractBizNo(l);
        const bizHtml = bizNo ? `<span class="mono">${logEsc(bizNo)}</span>${cp(bizNo)}` : '--';
        const ipHtml = (!l.ip || l.ip === '—' || l.ip === '系统自动') ? '系统自动' : `<span class="mono">${logEsc(l.ip)}</span>`;
        const html =
          kv('操作时间', '<span style="font-variant-numeric:tabular-nums">' + logEsc(l.t) + '</span>') +
          kv('操作人', logEsc(name)) +
          kv('操作端', logEsc(info.end || '运营后台')) +
          kv('所属机构', logEsc(info.org || '平台运营')) +
          kv('操作类型', tag(l.type, T_LOG)) +
          kv('操作对象', l.target ? logEsc(l.target) : '--') +
          kv('业务单号', bizHtml) +
          kv('来源 IP', ipHtml) +
          kv('操作详情', '<span class="lg-full">' + logEsc(l.detail) + '</span>');
        openDrawer('操作日志详情', '', html, '');
      };
      window.openLog.__enhanced = true;
    }

    window.addEventListener('storage', e => {
      if (e.key === LIVE_LOG_KEY && typeof window.renderLogs === 'function' && document.getElementById('page-log')?.classList.contains('show')) {
        window.renderLogs();
      }
    });

    window.addEventListener('message', e => {
      if (e.origin !== location.origin) return;
      if (e.data?.channel === 'zxh-top-audit-completed-v1') {
        if (typeof window.renderLogs === 'function' && document.getElementById('page-log')?.classList.contains('show')) {
          window.renderLogs();
        }
        const ifr = document.getElementById('sl-recharge-iframe');
        if (ifr && ifr.contentWindow) {
          try { ifr.contentWindow.postMessage(e.data, location.origin); } catch {}
        }
      }
    });

    if (document.getElementById('page-log')?.classList.contains('show')) {
      window.renderLogs();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(init, 30), { once: true });
  } else {
    setTimeout(init, 30);
  }
})();
