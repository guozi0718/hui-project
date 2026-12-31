window.UnifiedPages={
  "version": 2,
  "end": "agent",
  "name": "代理商后台",
  "menu": [
      {
        "id": "menu.customer",
        "t": "客户管理",
        "ic": "user",
        "c": [
          { "id": "agentSchoolCustomer", "t": "学校客户管理", "route": "agentSchoolCustomer" },
          { "id": "agentSchoolContract", "t": "学校合同管理", "route": "agentSchoolContract" },
          { "id": "agentSchoolAccount", "t": "学校账号管理", "route": "agentSchoolAccount" },
          { "id": "simulatLogin", "t": "模拟登录", "route": "simulatLogin" }
        ]
      },
    {
      "id": "menu.badge",
      "t": "智能校徽",
      "ic": "badge",
      "c": [
        { "id": "statisticsHandle", "t": "办理统计", "route": "statisticsHandle" },
        { "id": "transactionDetails", "t": "办理明细", "route": "transactionDetails" },
        { "id": "refundApply", "t": "退款申请", "route": "refundApply" },
        { "id": "refundTransaction", "t": "退款流水", "route": "refundTransaction" }
      ]
    },
    {
      "id": "menu.moralCard",
      "t": "德育点评卡",
      "ic": "badge",
      "c": [
        { "id": "mcStatisticsHandle", "t": "办理统计", "route": "mcStatisticsHandle" },
        { "id": "mcTransactionDetails", "t": "办理明细", "route": "mcTransactionDetails" },
        { "id": "mcRefundOrder", "t": "退款单", "route": "mcRefundOrder" }
      ]
    },
    {
      "id": "agentProducts",
      "t": "产品与价格",
      "ic": "badge",
      "route": "agentProducts"
    },
    {
      "id": "menu.money",
      "t": "财务管理",
      "ic": "money",
      "c": [
        { "id": "settleDetails", "t": "流水明细", "route": "settleDetails" },
        { "id": "rechargeApply", "t": "充值申请", "route": "rechargeApply" },
        { "id": "withdrawals", "t": "提现申请", "route": "withdrawals" },
        { "id": "bankAccounts", "t": "收款账户", "route": "bankAccounts" }
      ]
    },
    {
      "id": "menu.school",
      "t": "校务管理",
      "ic": "school",
      "c": [
        { "id": "family-notice", "t": "家校通知", "route": "family-notice" }
      ]
    },
    {
      "id": "cs",
      "t": "客服管理",
      "ic": "settings",
      "route": "cs"
    },
    {
      "id": "menu.user-feedback",
      "t": "用户反馈",
      "ic": "feedback",
      "c": [
        { "id": "school-feedback", "t": "学校反馈", "route": "school-feedback" },
        { "id": "agent-feedback", "t": "代理商反馈", "route": "agent-feedback" }
      ]
    },
    {
      "id": "menu.device",
      "t": "设备管理",
      "ic": "device",
      "c": [
        { "id": "agentBadgeDevices", "t": "校徽管理", "route": "agentBadgeDevices" },
        { "id": "agentAttendanceEquipment", "t": "考勤设备", "route": "agentAttendanceEquipment" }
      ]
    },
    {
      "id": "menu.system",
      "t": "系统设置",
      "ic": "settings",
      "c": [
        { "id": "agentProfile", "t": "代理商档案", "route": "agentProfile" },
        { "id": "agentPersonalCenter", "t": "个人中心", "route": "agentPersonalCenter" },
        { "id": "agentRoles", "t": "角色管理", "route": "agentRoles" },
        { "id": "agentUsers", "t": "账号管理", "route": "agentUsers" },
        { "id": "op-log", "t": "操作日志", "route": "op-log" }
      ]
    }
  ],
  "pages": {
    "agentProfile": {
      "title": "代理商档案",
      "owner": "代理商德育点评卡与钱包（moral-card）",
      "url": "moral-card/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "agentProfile" },
      "readiness": "zxh-content-v1"
    },
    "agentSchoolCustomer": {
      "title": "学校客户管理",
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentSchoolCustomer" },
      "readiness": "zxh-content-v1"
    },
    "agentSchoolContract": {
      "title": "学校合同管理",
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentSchoolContract" },
      "readiness": "zxh-content-v1"
    },
    "agentSchoolAccount": {
      "title": "学校账号管理",
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentSchoolAccount" },
      "readiness": "zxh-content-v1"
    },
    "simulatLogin": {
      "title": "模拟登录",
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "simulatLogin" },
      "readiness": "zxh-content-v1"
    },
    "agentProducts": {
      "title": "产品与价格",
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentProducts" },
      "readiness": "zxh-content-v1"
    },
    "statisticsHandle": {
      "title": "办理统计",
      "owner": "代理商交易原型（agent-trade）",
      "url": "agent-trade/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "stat" },
      "readiness": "zxh-content-v1"
    },
    "transactionDetails": {
      "title": "办理明细",
      "owner": "代理商交易原型（agent-trade）",
      "url": "agent-trade/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "order" },
      "readiness": "zxh-content-v1"
    },
    "refundApply": {
      "title": "退款申请",
      "owner": "代理商交易原型（agent-trade）",
      "url": "agent-trade/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "rapply" },
      "readiness": "zxh-content-v1"
    },
    "refundTransaction": {
      "title": "退款流水",
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "refundTransaction" },
      "readiness": "zxh-content-v1"
    },
    "mcProducts": {
      "title": "产品与价格",
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentMoralProducts" },
      "readiness": "zxh-content-v1"
    },
    "mcStatisticsHandle": {
      "title": "办理统计",
      "owner": "代理商德育点评卡与钱包（moral-card）",
      "url": "moral-card/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "mcStat" },
      "readiness": "zxh-content-v1"
    },
    "mcTransactionDetails": {
      "title": "办理明细",
      "owner": "代理商德育点评卡与钱包（moral-card）",
      "url": "moral-card/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "mcOrder" },
      "readiness": "zxh-content-v1"
    },
    "mcRefundOrder": {
      "title": "退款单",
      "owner": "代理商德育点评卡与钱包（moral-card）",
      "url": "moral-card/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "mcRefund" },
      "readiness": "zxh-content-v1"
    },
    "mcRefundApply": {
      "title": "退款申请",
      "owner": "代理商德育点评卡与钱包（moral-card）",
      "url": "moral-card/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "mcRefundApply" },
      "readiness": "zxh-content-v1"
    },
    "mcRefundTransaction": {
      "title": "退款单",
      "owner": "代理商德育点评卡与钱包（moral-card）",
      "url": "moral-card/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "mcRefund" },
      "readiness": "zxh-content-v1"
    },
    "walletMgmt": {
      "title": "流水明细",
      "owner": "代理商交易原型（agent-trade）",
      "url": "agent-trade/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "settle" },
      "readiness": "zxh-content-v1"
    },
    "settleDetails": {
      "title": "流水明细",
      "owner": "代理商交易原型（agent-trade）",
      "url": "agent-trade/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "settle" },
      "readiness": "zxh-content-v1"
    },
    "rechargeApply": {
      "title": "充值申请",
      "owner": "代理商交易原型（agent-trade）",
      "url": "agent-trade/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "recharge" },
      "readiness": "zxh-content-v1"
    },
    "withdrawals": {
      "title": "提现申请",
      "owner": "代理商交易原型（agent-trade）",
      "url": "agent-trade/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "withdraw" },
      "readiness": "zxh-content-v1"
    },
    "bankAccounts": {
      "title": "收款账户",
      "owner": "代理商交易原型（agent-trade）",
      "url": "agent-trade/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "acct" },
      "readiness": "zxh-content-v1"
    },
    "family-notice": {
      "title": "家校通知",
      "owner": "代理商 Web 家校通知",
      "url": "notice/index.html",
      "self": false,
      "parameters": { "role": "agent", "school": "s1", "embedded": "1" },
      "readiness": "zxh-content-v1"
    },
    "cs": {
      "title": "客服管理",
      "owner": "代理商 Web 客服管理",
      "url": "index.html",
      "self": true,
      "parameters": {},
      "readiness": "zxh-content-v1"
    },
    "school-feedback": {
      "title": "学校反馈",
      "owner": "代理商 Web 用户反馈",
      "url": "index.html",
      "self": true,
      "parameters": {},
      "readiness": "zxh-content-v1"
    },
    "agent-feedback": {
      "title": "代理商反馈",
      "owner": "代理商 Web 用户反馈",
      "url": "index.html",
      "self": true,
      "parameters": {},
      "readiness": "zxh-content-v1"
    },
    "agentBadgeDevices": {
      "title": "校徽管理",
      "owner": "yunyinghoutai 代理商模式",
      "url": "yunying-agent/agent/pages/device/device.html",
      "self": false,
      "parameters": { "embed": "1", "target": "schoolBadgeMgmt" },
      "readiness": "zxh-content-v1"
    },
    "agentAttendanceEquipment": {
      "title": "考勤设备",
      "owner": "yunyinghoutai 代理商模式",
      "url": "yunying-agent/agent/pages/device/device.html",
      "self": false,
      "parameters": { "embed": "1", "target": "attendanceEquipment" },
      "readiness": "zxh-content-v1"
    },
    "agentPersonalCenter": {
      "title": "个人中心",
      "owner": "代理商渠道原型（真实权限与账号联动）",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentPersonalCenter" },
      "readiness": "zxh-content-v1"
    },
    "agentRoles": {
      "title": "角色管理",
      "owner": "代理商渠道原型（真实权限树联动）",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentRoles" },
      "readiness": "zxh-content-v1"
    },
    "agentUsers": {
      "title": "账号管理",
      "owner": "代理商渠道原型（真实成员账号联动）",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentUsers" },
      "readiness": "zxh-content-v1"
    },
    "op-log": {
      "title": "操作日志",
      "owner": "代理商操作日志（对齐运营后台 admin-trade#log）",
      "url": "agent-trade/index.html",
      "self": false,
      "parameters": { "embed": "1", "target": "log" },
      "readiness": "zxh-content-v1"
    }
  },
  "firstSecondary": "agentSchoolCustomer"
};
