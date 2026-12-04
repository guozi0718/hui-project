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
        { "id": "agentProducts", "t": "产品与价格", "route": "agentProducts" },
        { "id": "statisticsHandle", "t": "办理统计", "route": "statisticsHandle" },
        { "id": "transactionDetails", "t": "办理明细", "route": "transactionDetails" },
        { "id": "refundTransaction", "t": "退款流水", "route": "refundTransaction" }
      ]
    },
    {
      "id": "menu.money",
      "t": "资金结算",
      "ic": "money",
      "c": [
        { "id": "withdrawals", "t": "提现管理", "route": "withdrawals" }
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
        { "id": "agentPersonalCenter", "t": "个人中心", "route": "agentPersonalCenter" },
        { "id": "agentRoles", "t": "角色管理", "route": "agentRoles" },
        { "id": "agentUsers", "t": "账号管理", "route": "agentUsers" },
        { "id": "op-log", "t": "操作日志", "route": "op-log" }
      ]
    }
  ],
  "pages": {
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
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "statisticsHandle" },
      "readiness": "zxh-content-v1"
    },
    "transactionDetails": {
      "title": "办理明细",
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "transactionDetails" },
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
    "withdrawals": {
      "title": "提现管理",
      "owner": "既有功能",
      "url": null,
      "self": false,
      "parameters": {},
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
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentBadgeDevices" },
      "readiness": "zxh-content-v1"
    },
    "agentAttendanceEquipment": {
      "title": "考勤设备",
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentAttendanceEquipment" },
      "readiness": "zxh-content-v1"
    },
    "agentPersonalCenter": {
      "title": "个人中心",
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentPersonalCenter" },
      "readiness": "zxh-content-v1"
    },
    "agentRoles": {
      "title": "角色管理",
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentRoles" },
      "readiness": "zxh-content-v1"
    },
    "agentUsers": {
      "title": "账号管理",
      "owner": "代理商渠道原型",
      "url": "channel/index.html",
      "self": false,
      "parameters": { "embed": "1", "agentPage": "agentUsers" },
      "readiness": "zxh-content-v1"
    },
    "op-log": {
      "title": "操作日志",
      "owner": "代理商 Web 主基线",
      "url": "index.html",
      "self": true,
      "parameters": {},
      "readiness": "zxh-content-v1"
    }
  },
  "firstSecondary": "agentSchoolCustomer"
};
