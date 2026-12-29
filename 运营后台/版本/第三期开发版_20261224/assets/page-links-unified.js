window.UnifiedPages={
  "version": 2,
  "end": "enterprise",
  "name": "运营管理后台",
  "menu": [
    {
      "id": "legacy.home",
      "t": "首页"
    },
    {
      "id": "channel.opsIndicators",
      "t": "运营指标"
    },
    {
      "id": "menu.客户管理",
      "t": "客户管理",
      "c": [
        {
          "id": "legacy.customerManagement",
          "t": "客户管理"
        },
        {
          "id": "legacy.contractManagement",
          "t": "合同管理"
        },
        {
          "id": "menu.开户管理",
          "t": "开户管理",
          "c": [
            {
              "id": "legacy.regulatoryManagement",
              "t": "监管账号"
            },
            {
              "id": "legacy.schoolManagement",
              "t": "学校账号"
            },
            {
              "id": "channel.agentManagement",
              "t": "代理商账号"
            }
          ]
        },
        {
          "id": "legacy.simulatLogin",
          "t": "模拟登陆"
        }
      ]
    },
    {
      "id": "menu.渠道管理",
      "t": "渠道管理",
      "c": [
        {
          "id": "channel.schoolData",
          "t": "学校基础库管理"
        },
        {
          "id": "channel.agentLevel",
          "t": "代理等级策略"
        },
        {
          "id": "channel.schoolCooperationReview",
          "t": "学校合作申请"
        }
      ]
    },
    {
      "id": "channel.productModel",
      "t": "产品型号管理"
    },
    {
      "id": "menu.智能校徽",
      "t": "智能校徽",
      "c": [
        {
          "id": "legacy.statisticsHandle",
          "t": "办理统计"
        },
        {
          "id": "legacy.transactionDetails",
          "t": "办理明细"
        },
        {
          "id": "legacy.payOrder",
          "t": "支付单"
        },
        {
          "id": "legacy.refundOrder",
          "t": "退款单"
        },
        {
          "id": "adminTrade.refundAudit",
          "t": "退款审核"
        },
        {
          "id": "legacy.refundTransaction",
          "t": "退款流水"
        },
        {
          "id": "legacy.invoiceManagement",
          "t": "发票管理"
        }
      ]
    },
    {
      "id": "menu.德育点评卡",
      "t": "德育点评卡",
      "c": [
        {
          "id": "moralCard.statistics",
          "t": "办理统计"
        },
        {
          "id": "moralCard.orders",
          "t": "办理明细"
        },
        {
          "id": "moralCard.refunds",
          "t": "退款单"
        },
        {
          "id": "moralCard.refundAudit",
          "t": "退款审核"
        }
      ]
    },
    {
      "id": "menu.设备管理",
      "t": "设备管理",
      "c": [
        {
          "id": "legacy.schoolBadgeMgmt",
          "t": "校徽管理"
        },
        {
          "id": "legacy.attendanceEquipment",
          "t": "考勤设备"
        }
      ]
    },
    {
      "id": "customer-service.list",
      "t": "客服管理"
    },
    {
      "id": "menu.feedback",
      "t": "用户反馈",
      "c": [
        {
          "id": "feedback.replies",
          "t": "反馈回复"
        },
        {
          "id": "feedback.user-data",
          "t": "用户数据查询"
        },
        {
          "id": "feedback.faqs",
          "t": "常见问题配置"
        }
      ]
    },
    {
      "id": "menu.财务结算",
      "t": "财务结算",
      "c": [
        {
          "id": "legacy.reconciliationMgmt",
          "t": "交易对账"
        },
        {
          "id": "opsExtra.shareReconciliation",
          "t": "分润对账"
        },
        {
          "id": "adminTrade.agentSettle",
          "t": "代理商结算明细"
        },
        {
          "id": "adminTrade.rechargeAudit",
          "t": "充值审核"
        },
        {
          "id": "adminTrade.withdrawAudit",
          "t": "提现审核"
        }
      ]
    },
    {
      "id": "menu.school-affairs",
      "t": "校务管理",
      "c": [
        {
          "id": "family-notice",
          "t": "家校通知"
        }
      ]
    },
    {
      "id": "menu.系统设置",
      "t": "系统设置",
      "c": [
        {
          "id": "legacy.personalCenter",
          "t": "个人中心"
        },
        {
          "id": "legacy.operationRoleMgmt",
          "t": "角色管理"
        },
        {
          "id": "legacy.operationUserMgmt",
          "t": "账号管理"
        },
        {
          "id": "legacy.miniProgramShareConfig",
          "t": "小程序分享配置"
        },
        {
          "id": "opsExtra.domainConfig",
          "t": "域名配置"
        },
        {
          "id": "adminTrade.smsRemind",
          "t": "短信提醒"
        },
        {
          "id": "legacy.holidaysConfig",
          "t": "节假日配置"
        },
        {
          "id": "legacy.studentType",
          "t": "学生类型字典"
        },
        {
          "id": "legacy.carrierManagement",
          "t": "承运商管理"
        },
        {
          "id": "legacy.operationLog",
          "t": "操作日志"
        },
        {
          "id": "legacy.schoolDataSync",
          "t": "数据同步"
        }
      ]
    }
  ],
  "pages": {
    "legacy.home": {
      "title": "首页",
      "owner": "既有功能",
      "url": "index.html",
      "self": true,
      "parameters": {},
      "readiness": "zxh-content-v1"
    },
    "channel.opsIndicators": {
      "title": "运营指标",
      "owner": "运营指标",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "opsIndicators",
        "v": "20261222-01"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.customerManagement": {
      "title": "客户管理",
      "owner": "客户管理",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "customerManagement"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.contractManagement": {
      "title": "合同管理",
      "owner": "客户管理",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "contractManagement",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.regulatoryManagement": {
      "title": "监管账号",
      "owner": "客户管理",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "regulatoryManagement"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.schoolManagement": {
      "title": "学校账号",
      "owner": "客户管理",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "schoolManagement",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    },
    "channel.agentManagement": {
      "title": "代理商账号",
      "owner": "客户管理",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "agentManagement",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    },
    "channel.schoolData": {
      "title": "学校基础库管理",
      "owner": "渠道管理",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "schoolData"
      },
      "readiness": "zxh-content-v1"
    },
    "channel.agentLevel": {
      "title": "代理等级策略",
      "owner": "渠道管理",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "agentLevel",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    },
    "channel.schoolCooperationReview": {
      "title": "学校合作申请",
      "owner": "渠道管理",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "schoolCooperationReview"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.simulatLogin": {
      "title": "模拟登陆",
      "owner": "既有功能",
      "url": "index.html",
      "self": true,
      "parameters": {},
      "readiness": "zxh-content-v1"
    },
    "channel.productModel": {
      "title": "产品型号管理",
      "owner": "产品型号管理",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "productModel",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.statisticsHandle": {
      "title": "办理统计",
      "owner": "智能校徽",
      "url": "dependencies/admin-trade/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "stat"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.transactionDetails": {
      "title": "办理明细",
      "owner": "智能校徽",
      "url": "dependencies/admin-trade/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "order"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.payOrder": {
      "title": "支付单",
      "owner": "智能校徽",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "payOrder"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.refundOrder": {
      "title": "退款单",
      "owner": "智能校徽",
      "url": "dependencies/admin-trade/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "refund"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.refundTransaction": {
      "title": "退款流水",
      "owner": "智能校徽",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "refundTransaction"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.invoiceManagement": {
      "title": "发票管理",
      "owner": "智能校徽",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "invoiceManagement"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.schoolBadgeMgmt": {
      "title": "校徽管理",
      "owner": "设备管理",
      "url": "dependencies/ops-extra/direct/pages/device/device.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "schoolBadgeMgmt"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.attendanceEquipment": {
      "title": "考勤设备",
      "owner": "设备管理",
      "url": "dependencies/ops-extra/direct/pages/device/device.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "attendanceEquipment"
      },
      "readiness": "zxh-content-v1"
    },
    "customer-service.list": {
      "title": "客服管理",
      "owner": "客服管理",
      "url": "index.html",
      "self": true,
      "parameters": {},
      "readiness": "zxh-content-v1"
    },
    "feedback.replies": {
      "title": "反馈回复",
      "owner": "客户反馈",
      "url": "index.html",
      "self": true,
      "parameters": {},
      "readiness": "zxh-content-v1"
    },
    "feedback.user-data": {
      "title": "用户数据查询",
      "owner": "客户反馈",
      "url": "index.html",
      "self": true,
      "parameters": {},
      "readiness": "zxh-content-v1"
    },
    "feedback.faqs": {
      "title": "常见问题配置",
      "owner": "客户反馈",
      "url": "index.html",
      "self": true,
      "parameters": {},
      "readiness": "zxh-content-v1"
    },
    "legacy.reconciliationMgmt": {
      "title": "交易对账",
      "owner": "财务结算",
      "url": "dependencies/ops-extra/direct/pages/finance/finance.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "reconciliationMgmt"
      },
      "readiness": "zxh-content-v1"
    },
    "opsExtra.shareReconciliation": {
      "title": "分润对账",
      "owner": "财务结算",
      "url": "dependencies/ops-extra/direct/pages/finance/finance.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "shareReconciliation"
      },
      "readiness": "zxh-content-v1"
    },
    "family-notice": {
      "title": "家校通知",
      "owner": "学校通知家长",
      "url": "dependencies/notice/index.html",
      "self": false,
      "parameters": {
        "role": "ops",
        "school": "s2",
        "embedded": "1"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.personalCenter": {
      "title": "个人中心",
      "owner": "系统设置",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "personalCenter"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.operationRoleMgmt": {
      "title": "角色管理",
      "owner": "系统设置",
      "url": "dependencies/admin-trade/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "role"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.operationUserMgmt": {
      "title": "账号管理",
      "owner": "系统设置",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "operationUserMgmt"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.miniProgramShareConfig": {
      "title": "小程序分享配置",
      "owner": "系统设置",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "miniProgramShareConfig"
      },
      "readiness": "zxh-content-v1"
    },
    "opsExtra.domainConfig": {
      "title": "域名配置",
      "owner": "系统设置",
      "url": "dependencies/ops-extra/direct/pages/system/system.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "domainConfig"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.holidaysConfig": {
      "title": "节假日配置",
      "owner": "系统设置",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "holidaysConfig"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.studentType": {
      "title": "学生类型字典",
      "owner": "系统设置",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "studentType"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.carrierManagement": {
      "title": "承运商管理",
      "owner": "系统设置",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "carrierManagement"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.operationLog": {
      "title": "操作日志",
      "owner": "系统设置",
      "url": "dependencies/admin-trade/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "log",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    },
    "legacy.schoolDataSync": {
      "title": "数据同步",
      "owner": "系统设置",
      "url": "dependencies/channel-ops/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "schoolDataSync"
      },
      "readiness": "zxh-content-v1"
    },
    "adminTrade.refundAudit": {
      "title": "退款审核",
      "owner": "智能校徽",
      "url": "dependencies/admin-trade/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "raudit"
      },
      "readiness": "zxh-content-v1"
    },
    "adminTrade.agentSettle": {
      "title": "代理商结算明细",
      "owner": "财务结算",
      "url": "dependencies/admin-trade/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "settle",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    },
    "adminTrade.rechargeAudit": {
      "title": "充值审核",
      "owner": "财务结算",
      "url": "dependencies/moral-card/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "agentWallet",
        "walletTab": "rechargeAudit",
        "onlyAudit": "1",
        "v": "20261228v07"
      },
      "readiness": "zxh-content-v1"
    },
    "adminTrade.withdrawAudit": {
      "title": "提现审核",
      "owner": "财务结算",
      "url": "dependencies/admin-trade/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "wdaudit"
      },
      "readiness": "zxh-content-v1"
    },
    "adminTrade.smsRemind": {
      "title": "短信提醒",
      "owner": "系统设置",
      "url": "dependencies/admin-trade/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "smsrmd"
      },
      "readiness": "zxh-content-v1"
    },
    "moralCard.statistics": {
      "title": "办理统计",
      "owner": "德育点评卡",
      "url": "dependencies/moral-card/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "mcStat",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    },
    "moralCard.orders": {
      "title": "办理明细",
      "owner": "德育点评卡",
      "url": "dependencies/moral-card/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "mcOrder",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    },
    "moralCard.refunds": {
      "title": "退款单",
      "owner": "德育点评卡",
      "url": "dependencies/moral-card/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "mcRefund",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    },
    "moralCard.refundAudit": {
      "title": "退款审核",
      "owner": "德育点评卡",
      "url": "dependencies/moral-card/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "mcRefundAudit",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    },
    "finance.agentWallet": {
      "title": "代理商账户",
      "owner": "财务结算",
      "url": "dependencies/moral-card/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "agentWallet",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    },
    "finance.rechargePayOrder": {
      "title": "充值支付单",
      "owner": "财务结算",
      "url": "dependencies/moral-card/index.html",
      "self": false,
      "parameters": {
        "embedded": "1",
        "page": "rechargePayOrder",
        "v": "20261228v06"
      },
      "readiness": "zxh-content-v1"
    }
  },
  "firstSecondary": "channel.opsIndicators"
};