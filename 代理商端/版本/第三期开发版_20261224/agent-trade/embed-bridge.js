/* agent-trade 嵌入桥接：
   1. 隐藏内层侧边栏(.sider)、顶栏(.topbar)与遗留悬浮按钮(.fab)
   2. 支持 ?embed=1&target=<stat|order|rapply|settle|withdraw|acct|log> 初始直达
   3. 监听 unified-shell 发来的 zxh-shell-nav-v1 切页指令，复用常驻 iframe 调用 switchPage(target)
   4. 在「操作日志(#log)」中无缝汇入本代理商端其余模块（家校通知流水账、客服管理、用户反馈、设备与客户）的示例与实时日志
      —— 框架/列表/详情抽屉 100% 复用 admin-trade#log 规范，列表操作人不展示代理商公司名，详情抽屉不展示所属代理商字段
*/
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  const isEmbed = params.get('embed') === '1' || window.parent !== window;

  if (isEmbed) {
    const style = document.createElement('style');
    style.textContent = [
      'html, body.zxh-embed { min-width:0 !important; max-width:100% !important; overflow-x:hidden !important; }',
      'body.zxh-embed .sider, body.zxh-embed .topbar, body.zxh-embed .fab { display:none !important; }',
      'body.zxh-embed .layout { display:block !important; min-height:100vh !important; min-width:0 !important; max-width:100% !important; }',
      'body.zxh-embed .main { margin-left:0 !important; width:100% !important; min-width:0 !important; max-width:100% !important; min-height:100vh !important; }',
      'body.zxh-embed .content, body.zxh-embed .pages, body.zxh-embed .container { padding:16px 20px 28px !important; max-width:100% !important; box-sizing:border-box !important; }',
      'body.zxh-embed .page-head { padding-right:128px !important; }',
      'body.zxh-embed > #demo-fab { position:fixed !important; top:14px !important; right:20px !important; z-index:900 !important; display:inline-flex !important; align-items:center; }',
      'body.zxh-embed > #demo-fab .demo-pop { position:fixed !important; top:48px !important; right:20px !important; z-index:910 !important; }',
      'body.zxh-embed .overlay { z-index:1100 !important; }',
      'body.zxh-embed .drawer { z-index:1110 !important; right:0 !important; max-width:96vw !important; box-sizing:border-box !important; }',
      'body.zxh-embed .modal { z-index:1120 !important; }'
    ].join('\n');
    document.head.appendChild(style);
    document.body.classList.add('zxh-embed');
    // 将原本放在 .topbar 内的 #demo-fab（演示说明）提升至 body，避免隐藏 .topbar 时把演示说明隐藏掉
    const fab = document.getElementById('demo-fab');
    if (fab && fab.parentElement !== document.body) {
      document.body.appendChild(fab);
    }
  }

  const OPLOG_KEY = 'zxh-unified-oplog-agent';
  function pad2(n) { return String(n).padStart(2, '0'); }
  function recentTs(daysAgo, hh, mm, ss) {
    const d = new Date(Date.now() - daysAgo * 86400000);
    d.setHours(hh, mm, ss, 0);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  // 本端其余模块（德育点评卡与钱包 / 家校通知 / 客服管理 / 用户反馈）演示日志：严格对齐 OL-01 / OL-02 规范
  const EXTRA_SEED_LOGS = [
    {
      t: recentTs(0, 17, 12, 36),
      actor: 'ag_lin',
      nm: '林佳怡',
      ip: '115.236.18.57',
      type: '直接退款',
      target: '退款单：MCR2026121210480503',
      detail: '退回「曲水一中」待生产记录 DK2026121210201903（晨读诵读标兵）：本次退卡 150 张，退回预充值钱包 ¥162.00（退款单：MCR2026121210480503，钱包流水：WL2026121210480503），操作后记录状态：待生产；退款说明：学校年级人数核减，部分退回办理张数'
    },
    {
      t: recentTs(0, 16, 58, 10),
      actor: 'ag_zhou',
      nm: '周启航',
      ip: '115.236.18.42',
      type: '取消办理',
      target: '办理记录：DK2026121611053003',
      detail: '取消「西湖实验小学」点评卡记录 DK2026121611053003（书香阅读之星，原状态：待支付）：本次取消 100 张，退回金额 ¥0.00，取消后状态：待支付；取消说明：学校调整本学期首批定制数量'
    },
    {
      t: recentTs(0, 16, 20, 48),
      actor: 'ag_zhou',
      nm: '周启航',
      ip: '115.236.18.42',
      type: '明细导出',
      target: '订单批次：MC2026121109152801',
      detail: '导出点评卡制卡包「MC2026121109152801_【市实验一小】德育点评卡制作包.zip」（学校：市实验一小，按二维码点评卡在前、RFID点评卡在后逐卡展开，含 18 位 DP 卡号与二维码地址明细表及印刷版式 PDF，共 1,200 张卡；操作动作：下载缓存包）'
    },
    {
      t: recentTs(0, 15, 50, 14),
      actor: 'ag_lin',
      nm: '林佳怡',
      ip: '115.236.18.57',
      type: '导出数据',
      target: '德育点评卡退款单',
      detail: '导出德育点评卡退款单 Excel（共 4 条，时间范围：近 30 天，文件：德育点评卡退款单.xlsx）'
    },
    {
      t: recentTs(0, 14, 30, 22),
      actor: 'ag_lin',
      nm: '林佳怡',
      ip: '115.236.18.57',
      type: '批次支付',
      target: '点评卡批次：市实验一小（共 2 款）',
      detail: '完成「市实验一小」点评卡待支付批次结算：有效记录 2 款（DK2026121509152201、DK2026121509152202），合计 1,000 张，钱包实付 ¥2,115.00（关联流水：WL2026121509152201），批次流转至「待生产」'
    },
    {
      t: recentTs(1, 16, 15, 5),
      actor: 'ag_zhou',
      nm: '周启航',
      ip: '115.236.18.42',
      type: '保存点评卡套餐',
      target: '学校套餐：杭州市采荷第二小学',
      detail: '编辑「杭州市采荷第二小学」德育点评卡套餐：单次默认定制张数 由「100 张」编辑为「200 张」；单次最多定制张数 由「50,000 张」编辑为「100,000 张」；有效套餐：二维码点评卡、RFID点评卡（共 2 款）'
    },
    {
      t: recentTs(1, 8, 50, 30),
      actor: 'ag_lin',
      nm: '林佳怡',
      ip: '115.236.18.57',
      type: '提交充值申请',
      target: '充值申请：WRA2026121408503003',
      detail: '提交线下充值申请 WRA2026121408503003：打款方式 公对公打款，打款金额 ¥6,000.00，付款户名「杭州启航教育科技有限公司」，银行流水号 CMB2026121408459017，实际打款日期 2026-12-14（已上传回单附件）'
    },
    {
      t: recentTs(0, 16, 45, 1),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '代发通知',
      target: '示范小学 - 2026年秋季校园开放日邀请函',
      detail: '通知类型：美文通知；发布名义：示范小学（学校名义）；查收方式：签字；定时发送：关闭（立即发送）；正文：3块（含1图）；附件：2份（校园平面导览图.png、开放日日程安排链接）；发布对象：学生212人，教师28人。'
    },
    {
      t: recentTs(0, 15, 22, 18),
      actor: 'ag_cheng',
      ip: '115.236.18.44',
      type: '修改通知',
      target: '阳光实验学校 - 关于召开2026年秋季期中家长会的通知',
      detail: '修改通知“关于召开2026年秋季期中家长会的通知”：正文内容已修改（原1块→现2块）；附件新增《校园安全宣讲短片.mp4》（现共1份）；发布对象变更为学生363人，教师12人；查收方式：普通→确认。'
    },
    {
      t: recentTs(1, 14, 10, 9),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '代发定时通知',
      target: '启航小学 - 元旦假期安全温馨提醒',
      detail: '通知类型：美文通知；发布名义：启航小学（学校名义）；查收方式：确认；定时发送：预定 2026-12-30 09:00；正文：2块（含1图）；附件：1份（假期安全须知长图.png）；发布对象：学生410人，教师26人。'
    },
    {
      t: recentTs(1, 11, 20, 7),
      actor: 'ag_zhou',
      ip: '115.236.18.42',
      type: '删除通知',
      target: '示范小学 - 关于临时取消周五课后托管的紧急通知',
      detail: '删除通知“关于临时取消周五课后托管的紧急通知”'
    },
    {
      t: recentTs(2, 18, 5, 44),
      actor: 'ag_cheng',
      ip: '115.236.18.44',
      type: '删除定时通知',
      target: '启航小学 - 关于冬季作息时间调整的预发通知',
      detail: '删除定时通知“关于冬季作息时间调整的预发通知”（原定发送：2026-12-30 09:00）'
    },
    {
      t: recentTs(2, 15, 18, 33),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '回复反馈',
      target: 'SW26000001',
      detail: '回复学校端异常问题（第1轮）：已安排区域技术同事远程核查翻页筛选问题，预计今日18:00前修复同步。（附图0张）'
    },
    {
      t: recentTs(3, 11, 27, 11),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '修改关联学校',
      target: '厦门代理商（演示） - 陈思远',
      detail: '新增关联学校：示范小学、阳光实验学校（共2所）；解除关联学校：无。'
    },
    {
      t: recentTs(3, 10, 40, 41),
      actor: 'ag_zhou',
      ip: '115.236.18.42',
      type: '提出反馈',
      target: 'AJ26000002',
      detail: '提交功能建议：希望在代理商端办理明细中支持按学校一键批量导出月度对账单，提升财务核对效率。（附图2张）'
    },
    {
      t: recentTs(4, 17, 15, 42),
      actor: 'ag_zhou',
      ip: '115.236.18.42',
      type: '反馈追问',
      target: 'AJ26000001',
      detail: '追问功能建议（第2轮）：请问批量导出预计在哪个月份上线？我们下个月有12所学校集中对账需求。（附图1张）'
    },
    {
      t: recentTs(5, 15, 20, 8),
      actor: 'ag_wang',
      ip: '115.236.18.42',
      type: '新增代理商客服',
      target: '厦门代理商（演示） - 思明区专属客服',
      detail: '新增代理商客服：思明区专属客服，电话 13800138210，工作时间 每周一至周五 9:00-18:00，初始关联学校3所。'
    },
    {
      t: recentTs(5, 11, 5, 30),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '设置默认客服',
      target: '苏州博睿校园服务 - 泉州客服',
      detail: '苏州博睿校园服务默认客服由「未设置」切换为「泉州客服(13800138105)」。'
    },
    {
      t: recentTs(6, 16, 45, 19),
      actor: 'ag_tang',
      ip: '115.236.18.61',
      type: '编辑客服',
      target: '苏州博睿校园服务 - 苏州园区客服',
      detail: '客服工作时间由「每周一至周五 8:30-17:30」修改为「每周一至周六 8:30-17:00」，联系电话未变更。'
    },
    {
      t: recentTs(6, 14, 20, 5),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '删除客服',
      target: '厦门代理商（演示） - 郑浩然',
      detail: '删除代理商客服“郑浩然（13900139088）”，名下1所关联学校受影响。'
    }
  ];

  function collectExternalLiveLogs() {
    const out = [];
    const defaultActor = (window.ME && window.ME.user) || 'ag_lin';
    const mapActor = u => (window.AGENT_USERS && window.AGENT_USERS[u]) ? u : defaultActor;

    // 1. 家校通知实时日志
    try {
      const nl = JSON.parse(localStorage.getItem('zxh-notice-oplog-agent') || '[]');
      for (const l of nl) {
        const mappedType = l.type === '定时代发通知' ? '代发定时通知' : (l.type || '代发通知');
        out.push({
          t: String(l.time || '').slice(0, 19),
          actor: mapActor(l.actorUser),
          ip: l.ip || '115.236.18.57',
          type: mappedType,
          target: l.object || '家校通知',
          detail: l.detail || ''
        });
      }
    } catch {}

    // 2. 客服管理实时日志（仅代理商端操作，排除运营平台及已删除的取消默认客服）
    try {
      const cs = JSON.parse(localStorage.getItem('zxh-cs-shared-v4') || 'null');
      if (cs && Array.isArray(cs.logs)) {
        for (const l of cs.logs) {
          if (l.actorEnd === 'enterprise' || l.action === '取消默认客服') continue;
          const rec = (cs.records || []).find(x => x.id === l.record);
          if (rec && rec.deleted) continue;
          if (l.type === 'platform') {
            const isAllowedPlatform = l.action === '关联学校' || l.action === '设置默认客服' || String(l.module || '').endsWith('-关联学校') || String(l.module || '').endsWith('-默认设置客服');
            if (!isAllowedPlatform || (l.scopeAgent && l.scopeAgent !== 'A1')) continue;
          } else if (l.type === 'agent' && l.owner !== 'A1' && l.scopeAgent !== 'A1') {
            continue;
          }
          let mappedCs = l.action || '编辑客服';
          if (mappedCs === '新增客服') mappedCs = '新增代理商客服';
          if (mappedCs === '关联学校' || mappedCs === '修改学校负责机构') mappedCs = '修改关联学校';
          out.push({
            t: String(l.time || '').slice(0, 19),
            actor: defaultActor,
            ip: '115.236.18.57',
            type: mappedCs,
            target: '本代理商 - ' + (l.name || rec?.name || '客服'),
            detail: l.content || l.action || '更新客服信息'
          });
        }
      }
    } catch {}

    // 3. 用户反馈实时日志（操作对象展示 10 位反馈记录编号：[P/T/S/A][W/J][YY][6位流水号]）
    try {
      const fb = JSON.parse(localStorage.getItem('zxh-feedback-oplog-agent') || '[]');
      const typeMap = { '回复反馈': '回复反馈', '提交反馈': '提出反馈', '追问反馈': '反馈追问', '提出反馈': '提出反馈', '反馈追问': '反馈追问' };
      const toFeedbackCode = (l) => {
        const raw = String(l.code || l.object || '').trim();
        if (/^[PTSA][WJ]\d{8}$/.test(raw)) return raw;
        const srcPrefix = l.module === '学校反馈问题'
          ? (/家长/.test(String(l.source || '')) ? 'P' : /教师/.test(String(l.source || '')) ? 'T' : 'S')
          : 'A';
        const typeChar = /建议/.test(String(l.detail || '')) ? 'J' : 'W';
        const yy = String(l.time || '2026').slice(2, 4).replace(/\D/g, '') || '26';
        const digits = raw.replace(/\D/g, '').slice(-6).padStart(6, '0');
        return raw ? (srcPrefix + typeChar + yy + (digits === '000000' ? '000001' : digits)) : '—';
      };
      for (const l of fb) {
        if (!typeMap[l.type]) continue;
        out.push({
          t: String(l.time || '').slice(0, 19),
          actor: defaultActor,
          ip: '115.236.18.57',
          type: typeMap[l.type],
          target: toFeedbackCode(l),
          detail: l.detail || l.type
        });
      }
    } catch {}

    // 4. 统一框架跨模块写操作日志（moral-card / channel / yunying-agent 设备与系统设置等）
    try {
      const curAgentId = (window.MCAgentData && window.MCAgentData.getActiveAgentProfile)
        ? window.MCAgentData.getActiveAgentProfile().id
        : (sessionStorage.getItem('zxh-demo-agent') || 'agent-hangzhou-approved-demo');
      const ul = JSON.parse(localStorage.getItem(OPLOG_KEY) || '[]');
      for (const l of ul) {
        if (l.source === 'agent-trade') continue; // 本页自带 agLogAdd，避免重复
        if (l.agentId && curAgentId && l.agentId !== curAgentId) continue;
        out.push({
          t: String(l.time || '').slice(0, 19),
          actor: mapActor(l.actorUser),
          nm: l.actorName ? String(l.actorName).replace(/（.*）|\(.*\)/g, '').trim() : '',
          ip: l.ip || '115.236.18.42',
          type: l.type || '账号管理',
          target: l.object || l.target || '系统操作',
          detail: l.detail || l.type || '操作成功'
        });
      }
    } catch {}

    return out;
  }

  window.__zxhExtraAgentLogs = function () {
    return collectExternalLiveLogs().concat(EXTRA_SEED_LOGS);
  };

  const TODO_SYNC_KEY = 'zxh_agent_todo_confirmed_v1';

  function replayConfirmedTodosToTrade() {
    if (typeof ORDERS === 'undefined' || typeof stProdOrders !== 'function' || typeof stProdItems !== 'function') return;
    let list = [];
    try { list = JSON.parse(localStorage.getItem(TODO_SYNC_KEY) || '[]'); } catch {}
    if (!Array.isArray(list) || !list.length) return;
    let touched = false;
    for (const rec of list) {
      if (!rec || !rec.school || !rec.batchNo) continue;
      const os = stProdOrders(rec.school);
      if (!os || !os.length) continue;
      const hm = String(rec.confirmedAt || '09:00').slice(11, 16) || '09:00';
      const seedT = '今日 ' + hm;
      let idx = 0;
      os.forEach(o => {
        stProdItems(o).forEach(it => {
          const fallbackEpc = '3A91C08E' + String(10000000 + idx).slice(-8);
          it.epc = (Array.isArray(rec.epcs) && rec.epcs[idx]) || it.epc || fallbackEpc;
          idx++;
        });
        o.status = '生产中';
        o.batch = rec.batchNo;
        o.prodAt = seedT;
        o.flow.unshift([seedT, '提交生产', '批次 ' + rec.batchNo, '']);
      });
      if (typeof BATCH_SCOPE !== 'undefined' && BATCH_SCOPE) {
        BATCH_SCOPE[rec.batchNo] = '全部';
      }
      if (typeof ATD_DONE !== 'undefined' && Array.isArray(ATD_DONE) && !ATD_DONE.some(x => x.id === 'ag-cf-' + rec.batchNo)) {
        const cards = os.reduce((a, o) => a + o.items.length, 0);
        ATD_DONE.push({
          id: 'ag-cf-' + rec.batchNo,
          kind: 'cf',
          no: rec.school,
          type: '确认下单',
          who: rec.school,
          obj: '批次 ' + rec.batchNo + ' · ' + os.length + ' 单 · ' + cards + ' 张',
          amt: '',
          t: rec.confirmedAt || recentTs(0, 10, 0, 0),
          result: '已下单'
        });
      }
      touched = true;
    }
    if (touched && typeof window.rerenderAll === 'function') {
      try { window.rerenderAll(); } catch {}
    }
  }

  function hookStConfirmToParent() {
    if (typeof window.stConfirmDo !== 'function' || window.stConfirmDo.__zxhTodoHooked) return;
    const orig = window.stConfirmDo;
    window.stConfirmDo = function () {
      const sc = typeof stOkSc !== 'undefined' ? stOkSc : '';
      const beforeLen = (typeof ATD_DONE !== 'undefined' && Array.isArray(ATD_DONE)) ? ATD_DONE.length : 0;
      const res = orig.apply(this, arguments);
      try {
        if (sc && typeof ATD_DONE !== 'undefined' && Array.isArray(ATD_DONE) && ATD_DONE.length > beforeLen) {
          const latest = ATD_DONE[ATD_DONE.length - 1];
          const batchNo = String(latest.id || '').replace(/^ag-cf-/, '');
          const m = /·\s*(\d+)\s*单\s*·\s*(\d+)\s*张/.exec(String(latest.obj || ''));
          const meUser = (typeof ME !== 'undefined' && ME && ME.user) ? ME.user : 'ag_zhou';
          const meName = (typeof AGENT_USERS !== 'undefined' && AGENT_USERS && AGENT_USERS[meUser]) ? AGENT_USERS[meUser] : '周启航';
          const rec = {
            school: sc,
            batchNo,
            orderCount: m ? Number(m[1]) : 1,
            cardCount: m ? Number(m[2]) : 1,
            confirmedAt: latest.t || recentTs(0, 10, 0, 0),
            by: meUser,
            byName: meName
          };
          let list = [];
          try { list = JSON.parse(localStorage.getItem(TODO_SYNC_KEY) || '[]'); } catch {}
          const next = Array.isArray(list) ? list.filter(x => x && x.school !== sc) : [];
          next.push(rec);
          localStorage.setItem(TODO_SYNC_KEY, JSON.stringify(next));
          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ channel: 'zxh-todo-confirm-v1', type: 'confirmed', record: rec }, location.origin);
          }
        }
      } catch {}
      return res;
    };
    window.stConfirmDo.__zxhTodoHooked = true;
  }

  function hookMyLogs() {
    replayConfirmedTodosToTrade();
    hookStConfirmToParent();
    if (window.curPage === 'log' && typeof window.renderLogs === 'function') {
      try { window.renderLogs(); } catch {}
    }
  }

  function tryOpenOrderDetail(orderNo) {
    if (!orderNo || typeof window.openOrder !== 'function') return;
    try { window.openOrder(orderNo); } catch {}
  }

  function handleSettleDeepAction(extra) {
    if (!extra) return;
    const openRc = String(extra.openRecharge || '') === '1';
    const lackYuan = Number(extra.lackYuan || 0);
    const reapplyNo = String(extra.reapplyWraNo || '');
    const detailNo = String(extra.openRechargeDetailNo || '');
    if (openRc || reapplyNo) {
      setTimeout(() => {
        if (typeof window.openAgentWalletRechargeModal === 'function') {
          window.openAgentWalletRechargeModal(lackYuan, reapplyNo);
        }
      }, 45);
    } else if (detailNo) {
      setTimeout(() => {
        if (typeof window.openMcWraD === 'function') {
          window.openMcWraD(detailNo);
        }
      }, 45);
    }
  }

  function goTarget(pg, statTab, openOrderNo, extra) {
    if (!pg) return;
    let nextTab = statTab || '';
    if (pg === 'batchOrders') {
      pg = 'stat';
      nextTab = nextTab || 'all';
    }
    if (pg === 'walletMgmt' || pg === 'mcWallet') {
      pg = 'settle';
    }
    hookMyLogs();
    if (typeof window.switchPage === 'function') {
      try {
        window.switchPage(pg);
        if (pg === 'stat' && nextTab && typeof window.stTab === 'function') {
          window.stTab(nextTab);
        }
        if (openOrderNo) setTimeout(() => tryOpenOrderDetail(openOrderNo), 30);
        if (pg === 'settle') handleSettleDeepAction(extra);
        return;
      } catch {}
    }
    const btn = document.querySelector('.menu-item[data-page="' + pg + '"]');
    if (btn) btn.click();
    if (pg === 'stat' && nextTab && typeof window.stTab === 'function') {
      try { window.stTab(nextTab); } catch {}
    }
    if (openOrderNo) setTimeout(() => tryOpenOrderDetail(openOrderNo), 30);
    if (pg === 'settle') handleSettleDeepAction(extra);
  }

  hookMyLogs();
  const initTarget = params.get('target') || location.hash.replace(/^#/, '').split('/')[0];
  const initStatTab = params.get('statTab') || '';
  const initOpenOrder = params.get('openOrder') || '';
  const initExtra = {
    openRecharge: params.get('openRecharge') || '',
    lackYuan: params.get('lackYuan') || '',
    reapplyWraNo: params.get('reapplyWraNo') || '',
    openRechargeDetailNo: params.get('openRechargeDetailNo') || ''
  };
  let initDeepHandled = false;
  if (initTarget) {
    setTimeout(() => {
      goTarget(initTarget, initStatTab, initOpenOrder, initExtra);
      initDeepHandled = true;
    }, 0);
  }

  window.addEventListener('message', e => {
    if (e.origin !== location.origin) return;
    if (e.data?.channel === 'zxh-todo-confirm-v1' && e.data.type === 'confirmed') {
      replayConfirmedTodosToTrade();
      if (window.curPage === 'log' && typeof window.renderLogs === 'function') window.renderLogs();
      return;
    }
    if (e.data?.channel !== 'zxh-shell-nav-v1') return;
    if (e.data.type === 'openOrder' && e.data.orderNo) {
      goTarget('order', '', e.data.orderNo);
      return;
    }
    if (e.data.type === 'navigate' && e.data.target) {
      const p = Object.assign({}, e.data.parameters || {}, e.data.params || {});
      const ordNo = e.data.openOrder || p.openOrder || '';
      goTarget(e.data.target, e.data.statTab || p.statTab || '', ordNo, {
        openRecharge: e.data.openRecharge || p.openRecharge || '',
        lackYuan: e.data.lackYuan || p.lackYuan || '',
        reapplyWraNo: e.data.reapplyWraNo || p.reapplyWraNo || '',
        openRechargeDetailNo: e.data.openRechargeDetailNo || p.openRechargeDetailNo || ''
      });
    } else if (e.data.type === 'refresh') {
      replayConfirmedTodosToTrade();
      if (window.curPage === 'settle' && typeof window.renderSettle === 'function') {
        window.renderSettle();
      }
      if (window.curPage === 'log' && typeof window.renderLogs === 'function') {
        window.renderLogs();
      }
    }
  });

  window.addEventListener('storage', e => {
    if (!e.key || e.key === TODO_SYNC_KEY) replayConfirmedTodosToTrade();
    if (window.curPage === 'log' && typeof window.renderLogs === 'function') {
      window.renderLogs();
    }
  });

  document.body.setAttribute('data-unified-ready', 'true');
  window.UnifiedContent = {
    requestLeave(fn) { if (typeof fn === 'function') fn(); }
  };

  function notifyReady() {
    hookMyLogs();
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ channel: 'zxh-content-v1', type: 'ready' }, location.origin);
      } catch {}
    }
  }
  notifyReady();
  window.addEventListener('load', () => {
    hookMyLogs();
    if (initTarget) goTarget(initTarget, initStatTab, initOpenOrder, initDeepHandled ? null : initExtra);
    notifyReady();
  });
})();
