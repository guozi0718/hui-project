/* 学校端操作日志（OL-01 + OL-02 标准审计规范）
 * 1. 顶部 5 项筛选工具栏（OL-01）：
 *    ① 关键词输入框（操作对象 / 详情关键词）
 *    ② 分组可搜索「操作类型」下拉（德育点评卡 / 德育评价 / 家校通知 / 用户反馈 / 基础与权限）
 *    ③ 分组可搜索「操作人」下拉（按 学校账号 / 教师账号 / 家长账号 3 组展示本校操作人）
 *    ④ 「操作时间」下拉（今天 / 近 7 天 / 近 30 天［默认］ / 自定义区间 + 起止日期）
 *    ⑤ 右对齐「导出当前结果」按钮（导出 UTF-8 BOM CSV，防 18 位长卡号科学计数法）
 *    + 下方已筛选条件提示条与一键清空 ×
 * 2. 7 列标准列表（OL-01）：
 *    操作时间（等宽 YYYY-MM-DD HH:mm:ss）/ 操作人（主行姓名 + 副行 学校端|教师端|家长端 {学校名}）/
 *    操作类型（彩色语义标签）/ 操作对象 / 操作详情（单行省略截断，悬停显示完整文本）/ 来源 IP（等宽，无显示 —）/ 操作（详情）
 * 3. 右侧 640px 详情抽屉（OL-02）：
 *    点击任意行或「详情」从右侧滑出 640px 抽屉，仅保留右上角 × 关闭按钮，无底部关闭按钮栏；
 *    展示 操作时间、操作人、操作端、所属学校、操作类型、操作对象（含 DP.../DK... 单号右侧一键复制按钮）、操作详情（浅灰圆角框）、来源 IP。
 * 4. 实时汇聚本校学校端、教师端、家长端写操作与导出日志，严格按 schoolId 硬隔离，100% 禁显二维码图片与地址。
 */
(() => {
  'use strict';

  const KEY = 'zxh-school-oplog-v3';
  const TENANT_KEY = 'zxh_school_active_tenant_v5';
  const MINI_EVALS_KEY = 'zxh_moral_card_evals_v1';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const pad2 = n => String(n).padStart(2, '0');

  function fmtDate(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function nowTs() {
    const d = new Date();
    return `${fmtDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function agoTs(days, h, m, s) {
    const d = new Date(Date.now() - days * 86400000);
    d.setHours(h, m, s, 0);
    return `${fmtDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function normalizeFullTime(ts) {
    const s = String(ts || '').trim();
    if (!s) return nowTs();
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) return s;
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s)) return s + ':00';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s + ' 09:00:00';
    return s.slice(0, 19);
  }

  function getActiveSchoolId() {
    try {
      const raw = localStorage.getItem(TENANT_KEY) || '2094347208544206848';
      if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.resolveCanonicalSchoolId === 'function') {
        return window.ZXHMoralCrossHub.resolveCanonicalSchoolId(raw) || '2094347208544206848';
      }
      return raw === 'sc-sy1x' ? 'sc-sy1x' : '2094347208544206848';
    } catch {
      return '2094347208544206848';
    }
  }

  function getActiveSchoolName() {
    return getActiveSchoolId() === 'sc-sy1x' ? '市实验一小' : '曲水一中';
  }

  function getSchoolCode4(sid) {
    return sid === 'sc-sy1x' ? '1001' : '1002';
  }

  function resolveEntrySchoolId(l) {
    if (!l || typeof l !== 'object') return '2094347208544206848';
    const raw = l.schoolId || l.schoolName || l.school || '';
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.resolveCanonicalSchoolId === 'function') {
      const cid = window.ZXHMoralCrossHub.resolveCanonicalSchoolId(raw);
      if (cid) return cid;
    }
    const str = String(raw);
    if (str.includes('实验一小') || str === 'sc-sy1x') return 'sc-sy1x';
    if (str.includes('采荷') || str === 'sc-ch2x') return 'sc-ch2x';
    return '2094347208544206848';
  }

  // 清理历史旧词映射（旧缓存日志平滑映射为 v0.5 标准类型；彻底丢弃二维码/线上回收旧类型）
  const LEGACY_TYPE_REMAP = {
    '新建点评卡': '新建点评卡模板',
    '修改点评卡': '编辑点评卡模板',
    '删除点评卡': '删除点评卡模板',
    '提报生卡': '制作点评卡',
    '取消办理记录': '取消制卡订单',
    '清点重置': '重置点评卡',
    '作废点评卡': '停用点评卡',
    '重新启用点评卡': '启用点评卡',
    '导出使用记录': '导出数据',
    '学校档案': '维护收货地址',
    '角色管理': '编辑角色权限',
    '职务管理': '编辑职务权限'
  };
  const BANNED_LEGACY_TYPES = new Set(['查看二维码', '导出卡号与二维码', '回收点评卡', '确认收货']);

  const TYPE_GROUPS = [
    {
      group: '德育点评卡',
      items: [
        '新建点评卡模板',
        '编辑点评卡模板',
        '删除点评卡模板',
        '制作点评卡',
        '取消制卡订单',
        '停用点评卡',
        '启用点评卡',
        '重置点评卡',
        '点评卡手机充值',
        '导出数据'
      ]
    },
    {
      group: '德育评价',
      items: [
        '编辑点评图文',
        '撤销点评卡评价',
        '删除评价项',
        '删除评价记录',
        '评价项管理',
        '评价记录',
        '评价报告',
        '班级评价记录',
        '检查项管理',
        '班级评价设置'
      ]
    },
    {
      group: '家校通知',
      items: [
        '发布通知',
        '发布定时通知',
        '修改通知',
        '删除通知',
        '删除定时通知'
      ]
    },
    {
      group: '用户反馈',
      items: [
        '提出反馈'
      ]
    },
    {
      group: '基础与权限',
      items: [
        '维护收货地址',
        '编辑角色权限',
        '编辑职务权限',
        '年级管理',
        '班级管理',
        '学生管理',
        '家长管理',
        '教师管理',
        '升班与毕业',
        '办理离校',
        '办理毕业',
        '还原学生',
        '请假审批',
        '班次设置',
        '排班表设置',
        '特殊日期排班',
        '放学设置',
        '预警处理',
        '控辍保学台账',
        '用户管理',
        '值周教师管理',
        '公众号推送设置',
        '学年管理'
      ]
    }
  ];

  const ALLOWED_TYPES = new Set(TYPE_GROUPS.flatMap(g => g.items));

  const TYPE_TAG = {
    '新建点评卡模板': 'tag-green',
    '启用点评卡': 'tag-green',
    '点评卡手机充值': 'tag-green',
    '发布通知': 'tag-green',
    '升班与毕业': 'tag-green',
    '办理毕业': 'tag-green',

    '编辑点评卡模板': 'tag-warn',
    '编辑点评图文': 'tag-blue',
    '制作点评卡': 'tag-cyan',
    '重置点评卡': 'tag-purple',
    '导出数据': 'tag-gray',
    '修改通知': 'tag-warn',
    '发布定时通知': 'tag-blue',
    '提出反馈': 'tag-blue',

    '删除点评卡模板': 'tag-danger',
    '取消制卡订单': 'tag-danger',
    '停用点评卡': 'tag-danger',
    '撤销点评卡评价': 'tag-danger',
    '删除评价项': 'tag-danger',
    '删除评价记录': 'tag-danger',
    '删除通知': 'tag-danger',
    '删除定时通知': 'tag-danger',

    '维护收货地址': 'tag-blue',
    '编辑角色权限': 'tag-purple',
    '编辑职务权限': 'tag-purple',
    '评价项管理': 'tag-blue',
    '评价记录': 'tag-blue',
    '评价报告': 'tag-gray',
    '班级评价记录': 'tag-blue',
    '检查项管理': 'tag-blue',
    '班级评价设置': 'tag-warn',
    '年级管理': 'tag-blue',
    '班级管理': 'tag-blue',
    '学生管理': 'tag-blue',
    '家长管理': 'tag-blue',
    '教师管理': 'tag-blue',
    '办理离校': 'tag-warn',
    '还原学生': 'tag-cyan',
    '请假审批': 'tag-blue',
    '班次设置': 'tag-warn',
    '排班表设置': 'tag-warn',
    '特殊日期排班': 'tag-warn',
    '放学设置': 'tag-warn',
    '预警处理': 'tag-warn',
    '控辍保学台账': 'tag-blue',
    '用户管理': 'tag-blue',
    '值周教师管理': 'tag-blue',
    '公众号推送设置': 'tag-warn',
    '学年管理': 'tag-warn'
  };

  function getBaseActorCatalog(schoolName) {
    return [
      { key: 'sch_liu', name: '刘婧', username: 'sch_liu', end: '学校端', group: '学校账号', org: schoolName, defaultIp: '115.236.92.18' },
      { key: 'sch_chen', name: '陈校长', username: 'sch_chen', end: '学校端', group: '学校账号', org: schoolName, defaultIp: '115.236.92.16' },
      { key: 'sch_zhang', name: '张主任', username: 'sch_zhang', end: '学校端', group: '学校账号', org: schoolName, defaultIp: '115.236.92.21' },
      { key: 'tea_wang', name: '王芳', username: 'tea_wang', end: '教师端', group: '教师账号', org: schoolName, defaultIp: '223.104.212.88' },
      { key: 'tea_wangyao', name: '王瑶', username: 'tea_wangyao', end: '教师端', group: '教师账号', org: schoolName, defaultIp: '223.104.212.92' },
      { key: 'tea_li', name: '李明', username: 'tea_li', end: '教师端', group: '教师账号', org: schoolName, defaultIp: '117.136.79.42' },
      { key: 'par_zhao', name: '赵先生', username: '138****6612', end: '家长端', group: '家长账号', org: schoolName, defaultIp: '112.97.62.145' },
      { key: 'par_sun', name: '孙女士', username: '139****4408', end: '家长端', group: '家长账号', org: schoolName, defaultIp: '112.97.62.168' },
      { key: 'prt_lin', name: '林晓乐家长', username: '137****5190', end: '家长端', group: '家长账号', org: schoolName, defaultIp: '112.97.62.179' }
    ];
  }

  function normalizeEnd(rawEnd) {
    const s = String(rawEnd || '').trim();
    if (s.includes('教师') || s.includes('老师')) return '教师端';
    if (s.includes('家长')) return '家长端';
    return '学校端';
  }

  function endToAccountGroup(end) {
    if (end === '教师端') return '教师账号';
    if (end === '家长端') return '家长账号';
    return '学校账号';
  }

  function defaultIpForEnd(end) {
    if (end === '家长端') return '112.97.62.145';
    if (end === '教师端') return '223.104.212.88';
    return '115.236.92.18';
  }

  function sanitizeLegacyText(txt) {
    let s = String(txt || '').trim();
    if (!s) return '—';
    s = s
      .replace(/已作废/g, '已停用')
      .replace(/作废前/g, '停用前')
      .replace(/作废原因/g, '停用原因')
      .replace(/作废点评卡/g, '停用点评卡')
      .replace(/重新启用/g, '启用')
      .replace(/回收清点重置批次\s*RS\d+\s*[：:]\s*/g, '')
      .replace(/并轮换防伪签名/g, '')
      .replace(/待下单/g, '待确认');
    return s;
  }

  function formatNoticeSnapshotV12(s, type, actorName) {
    if (!s || typeof s !== 'object') return '';
    const title = String(s.title || '未命名通知').trim();
    const p = s.publishSettings || {};
    if (type === '删除通知') return `删除通知“${title}”`;
    if (type === '删除定时通知') {
      const sched = String(p.schedule || s.scheduleTime || '').replace(/^预定\s*/, '').trim() || '—';
      return `删除定时通知“${title}”（原定发送：${sched}）`;
    }
    const kind = s.kind || '普通通知';
    const identity = s.identity
      ? String(s.identity)
      : (actorName ? `${actorName}（个人名义）` : `${getActiveSchoolName()}（学校名义）`);
    const ackRaw = String(p.ack || '普通');
    const ack = ackRaw.includes('签字') ? '签字' : (ackRaw.includes('确认') ? '确认' : '普通');
    const isSched = type === '发布定时通知' || (p.schedule && !String(p.schedule).includes('关闭'));
    const schedStr = isSched
      ? `预定 ${String(p.schedule || '').replace(/^预定\s*/, '').trim() || agoTs(-1, 9, 0, 0).slice(0, 16)}`
      : '关闭（立即发送）';
    const blocks = Array.isArray(s.blocks) ? s.blocks : [];
    const txtCnt = blocks.filter(b => (b.kind || b.type) === 'text').length;
    const imgCnt = blocks.filter(b => (b.kind || b.type) === 'image').length;
    const vidCnt = blocks.filter(b => (b.kind || b.type) === 'video').length;
    const lnkBlocks = blocks.filter(b => (b.kind || b.type) === 'link');
    const blkParts = [];
    if (txtCnt) blkParts.push(`${txtCnt}个文字块`);
    if (imgCnt) blkParts.push(`${imgCnt}个图片块`);
    if (vidCnt) blkParts.push(`${vidCnt}个视频块`);
    if (lnkBlocks.length) {
      const urls = lnkBlocks.map(b => b.url || b.title || '').filter(Boolean);
      blkParts.push(`${lnkBlocks.length}个链接块${urls.length ? '（' + urls.join('、') + '）' : ''}`);
    }
    const blockDesc = blocks.length ? `${blocks.length}块${blkParts.length ? '，' + blkParts.join('、') : ''}` : '0块';
    const atts = Array.isArray(s.attachments) ? s.attachments : [];
    const attImg = atts.filter(a => (a.kind || a.type) === 'image').length;
    const attVid = atts.filter(a => (a.kind || a.type) === 'video').length;
    const attLnk = atts.filter(a => (a.kind || a.type) === 'link');
    const attOther = atts.length - attImg - attVid - attLnk.length;
    const attParts = [];
    if (attImg) attParts.push(`${attImg}个图片`);
    if (attVid) attParts.push(`${attVid}个视频`);
    if (attLnk.length) {
      const aUrls = attLnk.map(a => a.url || a.name || a.title || '').filter(Boolean);
      attParts.push(`${attLnk.length}个链接${aUrls.length ? '（' + aUrls.join('、') + '）' : ''}`);
    }
    if (attOther > 0) attParts.push(`${attOther}个文件`);
    const attDesc = atts.length ? `${atts.length}份${attParts.length ? '，' + attParts.join('、') : ''}` : '0份';
    const rawAud = String(p.audienceSummary || '');
    const stuMatch = rawAud.match(/学生\s*(\d+)\s*人/);
    const teaMatch = rawAud.match(/教师\s*(\d+)\s*人/);
    const stuCnt = typeof p.studentCount === 'number' ? p.studentCount : (stuMatch ? Number(stuMatch[1]) : 0);
    const teaCnt = typeof p.teacherCount === 'number' ? p.teacherCount : (teaMatch ? Number(teaMatch[1]) : 0);
    return `通知类型：${kind}；发布名义：${identity}；查收方式：${ack}；定时发送：${schedStr}；正文：${blockDesc}；附件：${attDesc}；发布对象：学生${stuCnt}人，教师${teaCnt}人。`;
  }

  // 构建本校 v0.5 全场景种子日志（覆盖学校端、教师端、家长端，19 位 DP 卡号与 DK 订单号，0 二维码地址，0 回收旧词）
  function buildSeeds() {
    const curSid = getActiveSchoolId();
    const curSchoolName = getActiveSchoolName();
    const sc4 = getSchoolCode4(curSid);
    const dpQr1 = 'DP02612107394820165';
    const dpQr2 = 'DP02612106524918304';
    const dpRfid1 = 'DP12612105819204736';
    const dkNo1 = curSid === 'sc-sy1x' ? 'DK2026121400000101' : 'DK2026121400000008';
    const dkNo2 = curSid === 'sc-sy1x' ? 'DK2026121200000102' : 'DK2026121200000005';

    return [
      {
        schoolId: curSid,
        t: agoTs(0, 11, 24, 16),
        actor: 'sch_liu',
        actorName: '刘婧',
        end: '学校端',
        type: '制作点评卡',
        target: `制卡订单：${dkNo1}`,
        detail: `提交制作点评卡共 1 款、合计 500 张；明细：${dkNo1}（文明礼仪星，二维码点评卡，生成 500 张，抵扣终身免费赠送额度 500 张，初始状态：待确认）。`,
        ip: '115.236.92.18'
      },
      {
        schoolId: curSid,
        t: agoTs(0, 11, 8, 42),
        actor: 'tea_wangyao',
        actorName: '王瑶',
        end: '教师端',
        type: '点评卡手机充值',
        target: `点评卡：${dpQr1}`,
        detail: `教师扫码为在读学生「林晓乐」（三年级2班）充值登记「阅读之星」（二维码点评卡，第1轮），指标维度：品德发展/阅读习惯，点评项：--，奖励分值：+5，点评老师：王瑶，老师评语：坚持每日晨读分享，表现优秀。`,
        ip: '223.104.212.92'
      },
      {
        schoolId: curSid,
        t: agoTs(0, 10, 52, 19),
        actor: 'tea_wangyao',
        actorName: '王瑶',
        end: '教师端',
        type: '编辑点评图文',
        target: `评价记录：林晓乐（卡号 ${dpQr1}）`,
        detail: `补充/编辑学生「林晓乐」点评卡评价（卡号 ${dpQr1}）变更对比：\n变更前：老师评语「无评语」，点评图片 0 张\n变更后：老师评语「坚持每日晨读分享，积极带动班级阅读氛围！」，点评图片 1 张`,
        ip: '223.104.212.92'
      },
      {
        schoolId: curSid,
        t: agoTs(0, 10, 36, 5),
        actor: 'prt_lin',
        actorName: '林晓乐家长',
        end: '家长端',
        type: '点评卡手机充值',
        target: `点评卡：${dpRfid1}`,
        detail: `家长扫码为在读子女「林晓乐」（三年级2班）充值登记「劳动小标兵」（RFID点评卡，第1轮），指标维度：劳动素养/校园值日，点评项：认真值日，奖励分值：+10，点评老师：王芳。`,
        ip: '112.97.62.179'
      },
      {
        schoolId: curSid,
        t: agoTs(0, 10, 15, 33),
        actor: 'sch_liu',
        actorName: '刘婧',
        end: '学校端',
        type: '停用点评卡',
        target: `点评卡：${dpQr2}`,
        detail: `停用点评卡共 1 张（停用前待使用 1 张、已使用 0 张 → 已停用），停用原因：实物卡片磨损冻结；涉及卡号：${dpQr2}。`,
        ip: '115.236.92.18'
      },
      {
        schoolId: curSid,
        t: agoTs(0, 9, 58, 11),
        actor: 'sch_liu',
        actorName: '刘婧',
        end: '学校端',
        type: '启用点评卡',
        target: `点评卡：${dpQr2}`,
        detail: `启用已停用点评卡共 1 张（恢复为待使用 1 张、恢复为已使用 0 张，卡片轮次保持第1轮不变）；涉及卡号：${dpQr2}。`,
        ip: '115.236.92.18'
      },
      {
        schoolId: curSid,
        t: agoTs(0, 9, 41, 27),
        actor: 'sch_liu',
        actorName: '刘婧',
        end: '学校端',
        type: '重置点评卡',
        target: `点评卡：${dpRfid1}`,
        detail: `重置已使用点评卡共 1 张，卡片轮次加 1 并恢复为「待使用」，当前使用学生与班级已清空为 --；涉及卡号：${dpRfid1}（第1轮 → 第2轮）。`,
        ip: '115.236.92.18'
      },
      {
        schoolId: curSid,
        t: agoTs(1, 16, 40, 12),
        actor: 'sch_liu',
        actorName: '刘婧',
        end: '学校端',
        type: '新建点评卡模板',
        target: '卡片模板：文明礼仪星',
        detail: '新建点评卡模板「文明礼仪星」，卡片类型：二维码点评卡，套餐款式：二维码标准点评卡，指标维度：品德发展/文明礼仪，指定点评项：--，面值：+5。',
        ip: '115.236.92.18'
      },
      {
        schoolId: curSid,
        t: agoTs(1, 15, 32, 48),
        actor: 'sch_liu',
        actorName: '刘婧',
        end: '学校端',
        type: '取消制卡订单',
        target: `制卡订单：${dkNo2}`,
        detail: `取消制卡订单 ${dkNo2}（阳光运动卡，取消前状态：待确认，原生成张数：300 张），取消说明：调整本学期面值配置后重新提报；已释放本单占用终身免费赠送额度，关联模板已自动解锁恢复可编辑。`,
        ip: '115.236.92.18'
      },
      {
        schoolId: curSid,
        t: agoTs(1, 14, 20, 18),
        actor: 'sch_chen',
        actorName: '陈校长',
        end: '学校端',
        type: '发布通知',
        target: `${curSchoolName} - 关于开展2026年秋季校园开放日的通知`,
        detail: `通知类型：美文通知；发布名义：${curSchoolName}（学校名义）；查收方式：签字；定时发送：关闭（立即发送）；正文：11块，2个文字块、3个图片块、4个视频块、2个链接块（https://edu.zhixiaohui.com/open-day、https://edu.zhixiaohui.com/campus-map）；附件：7份，2个图片、3个视频、2个链接（https://edu.zhixiaohui.com/schedule、https://edu.zhixiaohui.com/signup）；发布对象：学生212人，教师28人。`,
        ip: '115.236.92.16'
      },
      {
        schoolId: curSid,
        t: agoTs(2, 11, 15, 4),
        actor: 'sch_zhang',
        actorName: '张主任',
        end: '学校端',
        type: '编辑角色权限',
        target: '角色：德育管理员',
        detail: '调整角色权限配置变更对比：新增勾选权限［德育点评卡 › 卡片类型（查看、新建/编辑/删除模板、制作点评卡、取消制卡订单）、卡片统计（查看、停用、启用、重置）、卡片记录（查看、导出）］。',
        ip: '115.236.92.21'
      },
      {
        schoolId: curSid,
        t: agoTs(2, 10, 8, 40),
        actor: 'tea_wang',
        actorName: '王芳',
        end: '教师端',
        type: '发布通知',
        target: `${curSchoolName} - 三年级2班语文默写及周末阅读打卡提醒`,
        detail: '通知类型：普通通知；发布名义：王芳老师（个人名义）；查收方式：普通；定时发送：关闭（立即发送）；正文：1块，1个文字块；附件：0份；发布对象：学生42人，教师0人。',
        ip: '223.104.212.88'
      },
      {
        schoolId: curSid,
        t: agoTs(3, 11, 20, 8),
        actor: 'par_zhao',
        actorName: '赵先生',
        end: '家长端',
        type: '提出反馈',
        target: 'PW26000018',
        detail: '提交产品体验反馈：校徽定位轨迹在早高峰进校门时偶尔延迟2分钟推送，麻烦排查。（附图1张）',
        ip: '112.97.62.145'
      },
      {
        schoolId: curSid,
        t: agoTs(4, 17, 6, 19),
        actor: 'tea_wang',
        actorName: '王芳',
        end: '教师端',
        type: '提出反馈',
        target: 'TJ26000009',
        detail: '提交功能建议：希望教师端发布家校通知时支持按未读家长一键发送二次提醒。（附图0张）',
        ip: '223.104.212.88'
      }
    ];
  }

  function loadStoredV3() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  // 动态同步小程序 localStorage 中新增的本校教师端/家长端扫码充值、评语编辑与撤销记录
  function loadLiveMiniAppLogs(curSid, storedTargetsAndTimes) {
    const out = [];
    try {
      const evals = JSON.parse(localStorage.getItem(MINI_EVALS_KEY) || '[]');
      if (!Array.isArray(evals)) return out;
      evals.slice(0, 80).forEach(ev => {
        if (!ev || typeof ev !== 'object') return;
        if (resolveEntrySchoolId(ev) !== curSid) return;
        const cardNo = String(ev.cardNo || '').trim();
        if (!/^DP\d{16}$/.test(cardNo)) return;
        const t = normalizeFullTime(ev.timeText || ev.createTime || ev.date || '');
        const dedupKey = `MINI_RECHARGE|${cardNo}|${t.slice(0, 16)}`;
        if (storedTargetsAndTimes.has(dedupKey)) return;
        const isParent = String(ev.registrantRole || '').toLowerCase() === 'parent' || String(ev.source || '').includes('parent');
        const end = isParent ? '家长端' : '教师端';
        const stuName = ev.studentName || '在读学生';
        const clsText = ev.clsName || `${ev.gradeName || ''}${ev.className || ''}` || '本校班级';
        const teacherName = (ev.teacherName && ev.teacherName !== '--') ? ev.teacherName : '王瑶';
        const actorName = isParent ? (ev.registrantName || `${stuName}家长`) : (ev.registrantName || teacherName);
        const itemText = (!ev.itemName || ev.itemName === '通用' || /通用表扬/.test(ev.itemName)) ? '--' : ev.itemName;
        const mediumText = String(cardNo).charAt(12) === '1' ? 'RFID点评卡' : '二维码点评卡';
        const cycleNo = Number(ev.cardCycle || ev.cycleNo || 1);
        out.push({
          schoolId: curSid,
          t,
          actor: isParent ? `par_${actorName}` : `tea_${actorName}`,
          actorName,
          end,
          type: '点评卡手机充值',
          target: `点评卡：${cardNo}`,
          detail: `${isParent ? '家长' : '教师'}扫码为${isParent ? '在读子女' : '在读学生'}「${stuName}」（${clsText}）充值登记「${ev.cardName || '德育点评卡'}」（${mediumText}，第${cycleNo}轮），指标维度：${ev.dimFullText || ev.dimName || '品德发展'}，点评项：${itemText}，奖励分值：+${ev.score || ev.ledgerScore || 5}，点评老师：${teacherName}${ev.teacherComment ? `，老师评语：${ev.teacherComment}` : ''}。`,
          ip: defaultIpForEnd(end)
        });
        if (ev.revoked || ev.status === 'REVOKED') {
          const revTime = normalizeFullTime(ev.revokeTime || t);
          out.push({
            schoolId: curSid,
            t: revTime,
            actor: `tea_${teacherName}`,
            actorName: teacherName,
            end: '教师端',
            type: '撤销点评卡评价',
            target: `评价记录：${stuName}（卡号 ${cardNo}）`,
            detail: `教师撤销学生「${stuName}」（${clsText}）点评卡评价记录（卡号 ${cardNo}，第${cycleNo}轮），扣回积分：-${ev.score || ev.ledgerScore || 5}，对应使用记录更新为「点评已撤销」。`,
            ip: defaultIpForEnd('教师端')
          });
        }
      });
    } catch {}
    return out;
  }

  function buildNormalizedLogsAndActors() {
    const curSid = getActiveSchoolId();
    const curSchoolName = getActiveSchoolName();
    const baseActors = getBaseActorCatalog(curSchoolName);
    const actorByKey = new Map();
    const actorByNameEnd = new Map();

    baseActors.forEach(a => {
      actorByKey.set(a.key, a);
      actorByNameEnd.set(`${a.name}|${a.end}`, a);
    });

    const registerOrResolveActor = (rawKey, rawName, rawEnd) => {
      const end = normalizeEnd(rawEnd);
      const k = String(rawKey || '').trim();
      if (k && actorByKey.has(k)) return actorByKey.get(k);
      const cleanName = String(rawName || k || '刘婧').split(/[（(·|]/)[0].replace(/老师$/, '').trim() || '刘婧';
      const neKey = `${cleanName}|${end}`;
      if (actorByNameEnd.has(neKey)) return actorByNameEnd.get(neKey);
      const dynKey = k || `${end === '教师端' ? 'tea' : (end === '家长端' ? 'par' : 'sch')}_${cleanName}`;
      const dynActor = {
        key: dynKey,
        name: cleanName,
        username: end === '家长端' ? '家长微信授权' : dynKey,
        end,
        group: endToAccountGroup(end),
        org: curSchoolName,
        defaultIp: defaultIpForEnd(end)
      };
      actorByKey.set(dynKey, dynActor);
      actorByNameEnd.set(neKey, dynActor);
      return dynActor;
    };

    const rawStored = loadStoredV3();
    const seenCardTimes = new Set();
    rawStored.forEach(l => {
      const m = String((l && (l.target || l.object || l.detail)) || '').match(/DP\d{16}/);
      if (m) seenCardTimes.add(`MINI_RECHARGE|${m[0]}|${normalizeFullTime(l.t || l.time).slice(0, 16)}`);
    });

    const combined = [
      ...rawStored,
      ...loadLiveMiniAppLogs(curSid, seenCardTimes),
      ...buildSeeds()
    ];

    const rows = [];
    for (const item of combined) {
      if (!item || typeof item !== 'object') continue;
      if (resolveEntrySchoolId(item) !== curSid) continue;
      let tp = String(item.type || '').trim();
      if (BANNED_LEGACY_TYPES.has(tp)) continue;
      if (LEGACY_TYPE_REMAP[tp]) tp = LEGACY_TYPE_REMAP[tp];
      if (!ALLOWED_TYPES.has(tp)) continue;

      const actorMeta = registerOrResolveActor(item.actor, item.actorName, item.end);
      const timeFull = normalizeFullTime(item.t || item.time);
      const targetStr = sanitizeLegacyText(item.target || item.object || '—');
      const rawDetail = item.noticeSnapshot
        ? formatNoticeSnapshotV12(item.noticeSnapshot, tp, actorMeta.name)
        : item.detail;
      const detailStr = sanitizeLegacyText(rawDetail);
      const ipStr = String(item.ip || actorMeta.defaultIp || '—').trim() || '—';

      rows.push({
        time: timeFull,
        actorKey: actorMeta.key,
        actorName: actorMeta.name,
        username: actorMeta.username,
        end: actorMeta.end,
        schoolName: curSchoolName,
        type: tp,
        target: targetStr,
        detail: detailStr,
        singleLineDetail: detailStr.replace(/\s*\r?\n\s*/g, ' ｜ '),
        ip: ipStr
      });
    }

    rows.sort((a, b) => String(b.time).localeCompare(String(a.time)));

    const groupedActors = [
      { group: '学校账号', items: [] },
      { group: '教师账号', items: [] },
      { group: '家长账号', items: [] }
    ];
    const grpMap = Object.fromEntries(groupedActors.map(g => [g.group, g.items]));
    actorByKey.forEach(a => {
      if (grpMap[a.group]) grpMap[a.group].push(a);
    });

    return { rows, groupedActors, actorByKey };
  }

  // 提取操作对象中的 DP... / DK... / 反馈单号 等可复制单号
  const BIZ_CODE_RE = /\b(DP\d{16}|DK\d{8,}|[PTSA][WJ]\d{8})\b/g;

  function renderTargetWithCopyHtml(targetStr) {
    const s = String(targetStr || '—');
    if (s === '—') return '—';
    let lastIdx = 0;
    let out = '';
    let match;
    BIZ_CODE_RE.lastIndex = 0;
    while ((match = BIZ_CODE_RE.exec(s)) !== null) {
      out += esc(s.slice(lastIdx, match.index));
      const code = match[1];
      out += `<span class="mono" style="font-weight:600">${esc(code)}</span><button type="button" class="copy-btn" data-copy-code="${esc(code)}">复制</button>`;
      lastIdx = match.index + code.length;
    }
    out += esc(s.slice(lastIdx));
    return out;
  }

  const ST = {
    q: '',
    type: '',
    actor: '',
    actorLabel: '',
    dt: 'm',
    d1: '',
    d2: '',
    page: 1,
    size: 10,
    filtered: [],
    groupedActors: [],
    actorByKey: new Map()
  };

  let host = null;
  let toastTimer = null;

  function el(id) {
    return host ? host.querySelector('#' + id) : null;
  }

  function showToast(msg) {
    const t = document.getElementById('zxh-oplog-toast');
    if (!t) return;
    clearTimeout(toastTimer);
    t.textContent = msg;
    t.classList.add('show');
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function copyText(val) {
    const txt = String(val || '').trim();
    if (!txt) return;
    const ok = () => showToast('已复制');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(ok).catch(() => fallbackCopy(txt, ok));
    } else {
      fallbackCopy(txt, ok);
    }
  }

  function fallbackCopy(txt, cb) {
    try {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      if (cb) cb();
    } catch {}
  }

  function inTimeRange(ts) {
    if (!ts) return true;
    const day = String(ts).slice(0, 10);
    const today = fmtDate(new Date());
    if (ST.dt === 'today') return day === today;
    if (ST.dt === 'w') {
      const s = fmtDate(new Date(Date.now() - 6 * 86400000));
      return day >= s && day <= today;
    }
    if (ST.dt === 'm') {
      const s = fmtDate(new Date(Date.now() - 29 * 86400000));
      return day >= s && day <= today;
    }
    if (ST.dt === 'custom') {
      if (ST.d1 && day < ST.d1) return false;
      if (ST.d2 && day > ST.d2) return false;
      return true;
    }
    return true;
  }

  function closeAllCombos() {
    const tpCb = el('lg-tp-cb');
    const acCb = el('lg-ac-cb');
    if (tpCb) tpCb.classList.remove('open');
    if (acCb) acCb.classList.remove('open');
  }

  function positionDropdown(inp, dd) {
    if (!inp || !dd) return;
    const r = inp.getBoundingClientRect();
    const maxW = Math.min(320, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - maxW - 12));
    dd.style.left = left + 'px';
    dd.style.top = (r.bottom + 4) + 'px';
    dd.style.maxHeight = Math.max(180, Math.min(360, window.innerHeight - r.bottom - 16)) + 'px';
  }

  function renderTypeDD(kw = '') {
    const dd = el('lg-tp-dd');
    if (!dd) return;
    const q = kw.trim().toLowerCase();
    let html = '';
    for (const g of TYPE_GROUPS) {
      const hits = g.items.filter(t => !q || `${t} ${g.group}`.toLowerCase().includes(q));
      if (!hits.length) continue;
      html += `<div class="cb-grp">${esc(g.group)}</div>` +
        hits.map(t => `<div class="cb-opt${ST.type === t ? ' active' : ''}" data-pick-type="${esc(t)}"><span>${esc(t)}</span></div>`).join('');
    }
    dd.innerHTML = html || '<div class="cb-empty">无匹配操作类型</div>';
  }

  function renderActorDD(kw = '') {
    const dd = el('lg-ac-dd');
    if (!dd) return;
    const q = kw.trim().toLowerCase();
    let html = '';
    for (const g of ST.groupedActors) {
      const hits = g.items.filter(a => !q || `${a.name} ${a.username} ${a.org} ${g.group}`.toLowerCase().includes(q));
      if (!hits.length) continue;
      html += `<div class="cb-grp">${esc(g.group)}</div>` +
        hits.map(a => {
          const right = `${a.username} · ${a.org}`;
          return `<div class="cb-opt${ST.actor === a.key ? ' active' : ''}" data-pick-actor="${esc(a.key)}" data-pick-label="${esc(a.name)}"><span>${esc(a.name)}</span><span class="u mono" title="${esc(right)}">${esc(right)}</span></div>`;
        }).join('');
    }
    dd.innerHTML = html || '<div class="cb-empty">无匹配操作人</div>';
  }

  function buildPageButtons(page, pages) {
    const btns = [];
    const push = (p, label, disabled, active) => {
      btns.push(`<button type="button" class="pg-btn${active ? ' on' : ''}" data-pg="${p}" ${disabled ? 'disabled' : ''}>${label}</button>`);
    };
    push(page - 1, '上一页', page <= 1, false);
    for (let i = 1; i <= pages; i++) {
      if (i === 1 || i === pages || Math.abs(i - page) <= 2) {
        push(i, String(i), false, i === page);
      } else if (!btns[btns.length - 1].includes('pg-dots')) {
        btns.push('<span class="pg-dots" style="color:#86909c;padding:0 4px">…</span>');
      }
    }
    push(page + 1, '下一页', page >= pages, false);
    return btns.join('');
  }

  function renderTable() {
    if (!host) return;
    const { rows, groupedActors, actorByKey } = buildNormalizedLogsAndActors();
    ST.groupedActors = groupedActors;
    ST.actorByKey = actorByKey;

    const kw = ST.q.trim().toLowerCase();
    ST.filtered = rows.filter(r => {
      if (kw && !`${r.target} ${r.detail} ${r.actorName} ${r.username} ${r.schoolName} ${r.ip}`.toLowerCase().includes(kw)) return false;
      if (ST.type && r.type !== ST.type) return false;
      if (ST.actor && r.actorKey !== ST.actor) return false;
      if (!inTimeRange(r.time)) return false;
      return true;
    });

    // 已筛选提示条
    const chips = [];
    if (ST.q.trim()) chips.push(`关键词：${ST.q.trim()}`);
    if (ST.type) chips.push(`操作类型：${ST.type}`);
    if (ST.actor) {
      const found = ST.actorByKey.get(ST.actor);
      chips.push(`操作人：${found ? found.name : (ST.actorLabel || ST.actor)}`);
    }
    if (ST.dt === 'today') chips.push('操作时间：今天');
    else if (ST.dt === 'w') chips.push('操作时间：近 7 天');
    else if (ST.dt === 'custom' && (ST.d1 || ST.d2)) chips.push(`操作时间：${ST.d1 || '不限'} ~ ${ST.d2 || '不限'}`);

    const activeBar = el('lg-active-tip');
    const activeTxt = el('lg-active-text');
    if (activeBar && activeTxt) {
      activeBar.classList.toggle('show', chips.length > 0);
      activeTxt.textContent = chips.length ? `已筛选（共 ${ST.filtered.length} 条）：` + chips.join(' ｜ ') : '';
    }

    const total = ST.filtered.length;
    const pages = Math.max(1, Math.ceil(total / ST.size));
    ST.page = Math.min(Math.max(1, ST.page), pages);
    const start = (ST.page - 1) * ST.size;
    const pageRows = ST.filtered.slice(start, start + ST.size);

    const tbody = el('lg-tbody');
    const pager = el('lg-pager');
    if (!tbody || !pager) return;

    if (!total) {
      tbody.innerHTML = '<tr class="empty-row"><td colspan="7">暂无对应数据</td></tr>';
      pager.classList.add('hidden');
      return;
    }

    pager.classList.remove('hidden');
    tbody.innerHTML = pageRows.map((r, idx) => {
      const globalIdx = start + idx;
      const tagCls = TYPE_TAG[r.type] || 'tag-gray';
      // 严格按参考图 5.1.3：主行操作人姓名 + 副行灰色小字「学校端 {学校名}」/「教师端 {学校名}」/「家长端 {学校名}」
      const subText = `${r.end} ${r.schoolName}`;
      const isMonoTarget = /^(DP\d{16}|DK\d{8,}|[PTSA][WJ]\d{8})$/.test(r.target);
      return `<tr class="clickable" data-open-idx="${globalIdx}">
        <td class="mono" style="white-space:nowrap">${esc(r.time)}</td>
        <td style="white-space:nowrap">
          <div class="actor-main">${esc(r.actorName)}</div>
          <div class="actor-sub">${esc(subText)}</div>
        </td>
        <td style="white-space:nowrap"><span class="tag ${tagCls}">${esc(r.type)}</span></td>
        <td class="lg-obj-cell" title="${esc(r.target)}">${isMonoTarget ? `<span class="mono">${esc(r.target)}</span>` : esc(r.target)}</td>
        <td class="lg-dc"><div class="lg-dt" title="${esc(r.detail)}">${esc(r.singleLineDetail)}</div></td>
        <td style="white-space:nowrap"><span class="mono" style="color:#667085">${esc(r.ip || '—')}</span></td>
        <td style="white-space:nowrap"><button type="button" class="act-detail" data-open-idx="${globalIdx}">详情</button></td>
      </tr>`;
    }).join('');

    const totalEl = el('lg-total');
    const pgBtnsEl = el('lg-pg-btns');
    if (totalEl) totalEl.textContent = `共 ${total} 条 · 第 ${ST.page} / ${pages} 页`;
    if (pgBtnsEl) pgBtnsEl.innerHTML = buildPageButtons(ST.page, pages);
  }

  // OL-02 右侧 640px 详情抽屉（仅右上角 × 关闭，无底部关闭按钮栏）
  function ensureDrawerElements() {
    if (document.getElementById('zxh-oplog-drawer')) return;
    const mask = document.createElement('div');
    mask.id = 'zxh-oplog-drawer-mask';
    mask.className = 'oplog-drawer-mask';

    const drawer = document.createElement('aside');
    drawer.id = 'zxh-oplog-drawer';
    drawer.className = 'oplog-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-label', '操作日志详情');
    drawer.innerHTML = `
      <div class="drawer-hd">
        <h3>操作日志详情</h3>
        <button type="button" class="x" id="zxh-oplog-drawer-close" aria-label="关闭">×</button>
      </div>
      <div class="drawer-bd" id="zxh-oplog-drawer-body"></div>
    `;

    const toast = document.createElement('div');
    toast.id = 'zxh-oplog-toast';
    toast.className = 'oplog-toast';

    document.body.appendChild(mask);
    document.body.appendChild(drawer);
    document.body.appendChild(toast);

    mask.addEventListener('click', closeDrawer);
    drawer.querySelector('#zxh-oplog-drawer-close').addEventListener('click', closeDrawer);
    drawer.querySelector('#zxh-oplog-drawer-body').addEventListener('click', e => {
      const cp = e.target.closest('[data-copy-code]');
      if (cp) {
        e.stopPropagation();
        copyText(cp.dataset.copyCode);
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeDrawer();
    });
  }

  function openDrawer(idx) {
    const r = ST.filtered[idx];
    if (!r) return;
    ensureDrawerElements();
    const tagCls = TYPE_TAG[r.type] || 'tag-gray';
    const fields = [
      ['操作时间', `<span class="mono">${esc(r.time)}</span>`],
      ['操作人', esc(r.actorName)],
      ['操作端', esc(r.end)],
      ['所属学校', esc(r.schoolName)],
      ['操作类型', `<span class="tag ${tagCls}">${esc(r.type)}</span>`],
      ['操作对象', renderTargetWithCopyHtml(r.target)],
      ['操作详情', `<div class="lg-full-box">${esc(r.detail)}</div>`],
      ['来源 IP', `<span class="mono">${esc(r.ip || '—')}</span>`]
    ];
    const bd = document.getElementById('zxh-oplog-drawer-body');
    if (bd) {
      bd.innerHTML = fields.map(([k, v]) => `<div class="kv"><span class="k">${esc(k)}</span><div class="v">${v}</div></div>`).join('');
    }
    const mask = document.getElementById('zxh-oplog-drawer-mask');
    const dr = document.getElementById('zxh-oplog-drawer');
    if (mask) mask.classList.add('show');
    if (dr) dr.classList.add('show');
  }

  function closeDrawer() {
    const mask = document.getElementById('zxh-oplog-drawer-mask');
    const dr = document.getElementById('zxh-oplog-drawer');
    if (mask) mask.classList.remove('show');
    if (dr) dr.classList.remove('show');
  }

  function protectCsvLongCode(val) {
    const s = String(val == null ? '' : val);
    // 防纯数字长串科学计数法，DP/DK 字母前缀本身不触发科学计数法，纯 15+ 位数字加 \t 保护
    if (/^\d{15,}$/.test(s.trim())) return `\t${s}`;
    return s;
  }

  function exportCurrentCsv() {
    ensureDrawerElements();
    if (!ST.filtered.length) {
      showToast('当前无数据可导出');
      return;
    }
    const headers = ['操作时间', '操作人', '操作端', '所属学校', '操作类型', '操作对象', '操作详情', '来源 IP'];
    const csvLines = [
      headers.join(','),
      ...ST.filtered.map(r => [
        r.time,
        r.actorName,
        r.end,
        r.schoolName,
        r.type,
        protectCsvLongCode(r.target),
        r.detail.replace(/\r?\n/g, ' ； '),
        r.ip || '—'
      ].map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(','))
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `操作日志_${fmtDate(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
    showToast('已导出当前筛选结果');
  }

  function mount(root) {
    host = root;
    ensureDrawerElements();
    const curSchool = getActiveSchoolName();
    host.innerHTML = `
      <div class="school-oplog">
        <div class="lg-card">
          <div class="page-head">
            <h1>操作日志</h1>
            <span class="page-head-sub" id="lg-head-sub">本校三端操作审计留痕（学校端 / 教师端 / 家长端 · ${esc(curSchool)}）</span>
          </div>

          <div class="filter-bar">
            <input class="search" id="lg-q" placeholder="操作对象 / 详情关键词" autocomplete="off">

            <div class="fb-combo" id="lg-tp-cb">
              <input id="lg-tp-in" placeholder="全部操作类型" autocomplete="off">
              <button type="button" class="cb-x" id="lg-tp-x" title="清除操作类型" aria-label="清除操作类型">×</button>
              <div class="fb-combo-dd" id="lg-tp-dd"></div>
            </div>

            <div class="fb-combo" id="lg-ac-cb">
              <input id="lg-ac-in" placeholder="全部操作人" autocomplete="off">
              <button type="button" class="cb-x" id="lg-ac-x" title="清除操作人" aria-label="清除操作人">×</button>
              <div class="fb-combo-dd wide" id="lg-ac-dd"></div>
            </div>

            <select class="fb-select" id="lg-dt" title="按操作时间筛选">
              <option value="today">今天</option>
              <option value="w">近 7 天</option>
              <option value="m" selected>近 30 天</option>
              <option value="custom">自定义区间</option>
            </select>

            <div class="dt-range" id="lg-dt-custom">
              <input type="date" id="lg-d1" aria-label="开始日期">
              <span style="color:#86909c">~</span>
              <input type="date" id="lg-d2" aria-label="结束日期">
            </div>

            <div class="fb-grow"></div>
            <button type="button" class="btn-export" id="lg-exp">导出当前结果</button>
          </div>

          <div class="fb-active-tip" id="lg-active-tip">
            <span id="lg-active-text"></span>
            <button type="button" class="clear-all" id="lg-clear-all" title="清空筛选条件" aria-label="清空筛选条件">×</button>
          </div>

          <div class="lg-table-wrap">
            <table class="lg-tbl">
              <thead>
                <tr>
                  <th style="width:162px">操作时间</th>
                  <th style="width:160px">操作人</th>
                  <th style="width:132px">操作类型</th>
                  <th style="width:220px">操作对象</th>
                  <th>操作详情</th>
                  <th style="width:132px">来源 IP</th>
                  <th style="width:68px">操作</th>
                </tr>
              </thead>
              <tbody id="lg-tbody"></tbody>
            </table>
          </div>

          <div class="pager" id="lg-pager">
            <span id="lg-total">共 0 条</span>
            <div class="pager-r">
              <select id="lg-size" aria-label="每页条数">
                <option value="10" selected>10 条/页</option>
                <option value="20">20 条/页</option>
                <option value="50">50 条/页</option>
              </select>
              <div id="lg-pg-btns" style="display:inline-flex;align-items:center;gap:6px"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    // ① 关键词搜索
    const qIn = el('lg-q');
    qIn.addEventListener('input', () => {
      ST.q = qIn.value;
      ST.page = 1;
      renderTable();
    });

    // ② 操作类型分组搜索下拉
    const tpCb = el('lg-tp-cb');
    const tpIn = el('lg-tp-in');
    const tpDd = el('lg-tp-dd');
    const tpX = el('lg-tp-x');

    tpIn.addEventListener('focus', () => {
      el('lg-ac-cb').classList.remove('open');
      tpCb.classList.add('open');
      positionDropdown(tpIn, tpDd);
      renderTypeDD(ST.type ? '' : tpIn.value);
    });
    tpIn.addEventListener('input', () => {
      if (ST.type) {
        ST.type = '';
        tpCb.classList.remove('has-val');
        ST.page = 1;
        renderTable();
      }
      tpCb.classList.add('open');
      positionDropdown(tpIn, tpDd);
      renderTypeDD(tpIn.value);
    });
    tpX.addEventListener('click', e => {
      e.stopPropagation();
      ST.type = '';
      tpIn.value = '';
      tpCb.classList.remove('has-val', 'open');
      ST.page = 1;
      renderTable();
    });

    // ③ 操作人分组搜索下拉（学校账号 / 教师账号 / 家长账号）
    const acCb = el('lg-ac-cb');
    const acIn = el('lg-ac-in');
    const acDd = el('lg-ac-dd');
    const acX = el('lg-ac-x');

    acIn.addEventListener('focus', () => {
      tpCb.classList.remove('open');
      acCb.classList.add('open');
      positionDropdown(acIn, acDd);
      renderActorDD(ST.actor ? '' : acIn.value);
    });
    acIn.addEventListener('input', () => {
      if (ST.actor) {
        ST.actor = '';
        ST.actorLabel = '';
        acCb.classList.remove('has-val');
        ST.page = 1;
        renderTable();
      }
      acCb.classList.add('open');
      positionDropdown(acIn, acDd);
      renderActorDD(acIn.value);
    });
    acX.addEventListener('click', e => {
      e.stopPropagation();
      ST.actor = '';
      ST.actorLabel = '';
      acIn.value = '';
      acCb.classList.remove('has-val', 'open');
      ST.page = 1;
      renderTable();
    });

    host.addEventListener('mousedown', e => {
      const tpOpt = e.target.closest('[data-pick-type]');
      if (tpOpt) {
        e.preventDefault();
        ST.type = tpOpt.dataset.pickType || '';
        tpIn.value = ST.type;
        tpCb.classList.toggle('has-val', !!ST.type);
        tpCb.classList.remove('open');
        ST.page = 1;
        renderTable();
        return;
      }
      const acOpt = e.target.closest('[data-pick-actor]');
      if (acOpt) {
        e.preventDefault();
        ST.actor = acOpt.dataset.pickActor || '';
        ST.actorLabel = acOpt.dataset.pickLabel || ST.actor;
        acIn.value = ST.actorLabel;
        acCb.classList.toggle('has-val', !!ST.actor);
        acCb.classList.remove('open');
        ST.page = 1;
        renderTable();
      }
    });

    // ④ 操作时间筛选
    const dtSel = el('lg-dt');
    const dtCustom = el('lg-dt-custom');
    const d1In = el('lg-d1');
    const d2In = el('lg-d2');
    const defaultD1 = fmtDate(new Date(Date.now() - 29 * 86400000));
    const defaultD2 = fmtDate(new Date());

    dtSel.addEventListener('change', () => {
      ST.dt = dtSel.value;
      const isCustom = ST.dt === 'custom';
      dtCustom.classList.toggle('show', isCustom);
      if (isCustom && !ST.d1 && !ST.d2) {
        ST.d1 = defaultD1;
        ST.d2 = defaultD2;
        d1In.value = ST.d1;
        d2In.value = ST.d2;
      }
      ST.page = 1;
      renderTable();
    });
    d1In.addEventListener('change', () => { ST.d1 = d1In.value; ST.page = 1; renderTable(); });
    d2In.addEventListener('change', () => { ST.d2 = d2In.value; ST.page = 1; renderTable(); });

    // 清空全部筛选
    el('lg-clear-all').addEventListener('click', () => {
      ST.q = '';
      ST.type = '';
      ST.actor = '';
      ST.actorLabel = '';
      ST.dt = 'm';
      ST.d1 = '';
      ST.d2 = '';
      ST.page = 1;
      qIn.value = '';
      tpIn.value = '';
      acIn.value = '';
      tpCb.classList.remove('has-val', 'open');
      acCb.classList.remove('has-val', 'open');
      dtSel.value = 'm';
      dtCustom.classList.remove('show');
      d1In.value = '';
      d2In.value = '';
      renderTable();
    });

    // ⑤ 导出当前结果
    el('lg-exp').addEventListener('click', exportCurrentCsv);

    // 点击行或「详情」打开 640px 抽屉
    el('lg-tbody').addEventListener('click', e => {
      const hit = e.target.closest('[data-open-idx]');
      if (hit) openDrawer(Number(hit.dataset.openIdx));
    });

    // 分页
    el('lg-size').addEventListener('change', e => {
      ST.size = Number(e.target.value) || 10;
      ST.page = 1;
      renderTable();
    });
    el('lg-pg-btns').addEventListener('click', e => {
      const btn = e.target.closest('button.pg-btn[data-pg]');
      if (!btn || btn.disabled) return;
      ST.page = Number(btn.dataset.pg) || 1;
      renderTable();
    });

    renderTable();
  }

  function refreshView() {
    if (!host) return;
    const sub = el('lg-head-sub');
    if (sub) sub.textContent = `本校三端操作审计留痕（学校端 / 教师端 / 家长端 · ${getActiveSchoolName()}）`;
    renderTable();
  }

  document.addEventListener('click', e => {
    if (!e.target.closest('.fb-combo')) closeAllCombos();
  });
  window.addEventListener('scroll', e => {
    if (!(e.target && e.target.closest && e.target.closest('.fb-combo-dd'))) closeAllCombos();
  }, true);
  window.addEventListener('resize', closeAllCombos);

  window.addEventListener('storage', e => {
    if ((e.key === KEY || e.key === TENANT_KEY || e.key === MINI_EVALS_KEY) && host) refreshView();
  });
  window.addEventListener('zxh-oplog-updated', () => { if (host) refreshView(); });
  window.addEventListener('message', e => {
    if (e.origin === location.origin && e.data?.channel === 'zxh-content-v1' && e.data?.type === 'refresh' && host) {
      refreshView();
    }
  });

  window.SchoolOperationLog = {
    mount,
    draw: refreshView,
    append(entry) {
      try {
        if (!entry || typeof entry !== 'object') return;
        let type = String(entry.type || '提出反馈').trim();
        if (BANNED_LEGACY_TYPES.has(type)) return;
        if (LEGACY_TYPE_REMAP[type]) type = LEGACY_TYPE_REMAP[type];
        if (!ALLOWED_TYPES.has(type)) return;

        const end = normalizeEnd(entry.end);
        const actorName = String(entry.actorName || entry.actor || '刘婧').split(/[（(·|]/)[0].replace(/老师$/, '').trim() || '刘婧';
        const entrySid = resolveEntrySchoolId(entry.schoolId || entry.schoolName ? entry : { schoolId: getActiveSchoolId() });
        const entrySchoolName = entrySid === 'sc-sy1x' ? '市实验一小' : '曲水一中';

        let target = String(entry.target || entry.object || '').trim();
        if (!target) {
          if (type === '提出反馈') {
            const pfx = end === '家长端' ? 'P' : end === '教师端' ? 'T' : 'S';
            const kindCh = String(entry.detail || '').includes('功能建议') ? 'J' : 'W';
            const yy = String(new Date().getFullYear()).slice(-2);
            target = `${pfx}${kindCh}${yy}${String(Date.now() % 1000000).padStart(6, '0')}`;
          } else {
            target = `${entrySchoolName} - 未命名通知`;
          }
        } else if (
          ['发布通知', '发布定时通知', '修改通知', '删除通知', '删除定时通知'].includes(type) &&
          !target.includes(' - ')
        ) {
          target = `${entrySchoolName} - ${target}`;
        }

        const detail = entry.noticeSnapshot
          ? formatNoticeSnapshotV12(entry.noticeSnapshot, type, actorName)
          : String(entry.detail || '—');

        const list = loadStoredV3();
        list.unshift({
          schoolId: entrySid,
          schoolName: entrySchoolName,
          t: normalizeFullTime(entry.t || entry.time || nowTs()),
          actor: entry.actor || `${end === '教师端' ? 'tea' : (end === '家长端' ? 'par' : 'sch')}_${actorName}`,
          actorName,
          end,
          type,
          target,
          detail,
          ip: entry.ip || defaultIpForEnd(end)
        });
        localStorage.setItem(KEY, JSON.stringify(list.slice(0, 500)));
        if (host) refreshView();
      } catch {}
    }
  };
})();
