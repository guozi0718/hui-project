/* 德育点评卡 v0.5 五端同源单据、租户硬隔离与文件头/原值校验底座（自包含无外部依赖） */
(function (global) {
  'use strict';
  if (global.ZXHMoralCrossHub && global.ZXHMoralCrossHub.__ver === 5) return;

  var KEYS = {
    MP_HUB: 'zxh_moral_cross_mp_hub_v5',
    FIN_HUB: 'zxh_moral_finance_hub_v5',
    CATALOG: 'zxh_phase2_moral_card_catalog_v1',
    PACKAGES: 'zxh_phase2_moral_card_packages_v3',
    CHANNEL_PROTO: 'zxh-channel-ops-proto-v1',
    ACTIVE_AGENT: 'zxh_phase2_active_identity_v5',
    SHARED_AGENT_NOTICES: 'zxh_agent_shared_notices_v5',
    MINI_CARDS: 'hui-project:miniapp:moral-cards:v5',
    MINI_CARDS_V2: 'hui-project:miniapp:moral-cards:v2',
    MINI_EVALS: 'hui-project:miniapp:card-evals:v1',
    MINI_RECYCLES: 'hui-project:miniapp:card-recycle-logs:v1'
  };

  var REFUND_TYPES_6 = [
    '学校取消退款',
    '代理商取消退款',
    '运营取消退款',
    '运营全额退款',
    '代理商申请退款'
  ];

  function normalizeRefundType(raw, fallback) {
    var s = String(raw || '').trim();
    if (REFUND_TYPES_6.indexOf(s) >= 0) return s;
    if (/学校取消/.test(s)) return '学校取消退款';
    if (/代理商取消/.test(s)) return '代理商取消退款';
    if (/运管取消|运营取消/.test(s)) return '运营取消退款';
    if (/运管部分|运营部分|运管全额|运营全额/.test(s)) return '运营全额退款';
    if (/代理商申请|代理商部分|代理商全额|售后/.test(s)) return '代理商申请退款';
    return fallback || '代理商申请退款';
  }

  function nowStr() {
    var d = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  function readJson(key, fb) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fb;
      var parsed = JSON.parse(raw);
      return parsed == null ? fb : parsed;
    } catch (e) {
      return fb;
    }
  }

  function writeJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ================= 1. 原始数值/金额字符串强校验（严禁静默剥离小数点/负号/字母） ================= */
  function validateRawPositiveInt(rawInput, minVal, maxVal, fieldLabel) {
    var raw = String(rawInput == null ? '' : rawInput).trim();
    var label = fieldLabel || '数量';
    var fail = function (err) { return { ok: false, valid: false, raw: raw, value: NaN, error: err, message: err, msg: err }; };
    if (!raw) {
      return fail('请输入' + label);
    }
    if (!/^[1-9]\d*$/.test(raw)) {
      if (raw === '0' || /^0+$/.test(raw)) {
        return fail(label + '须为 ' + minVal + '～' + maxVal + ' 的正整数');
      }
      return fail(label + '须为 ' + minVal + '～' + maxVal + ' 的正整数（不可含小数、负数或非数字字符）');
    }
    var n = Number(raw);
    if (!Number.isSafeInteger(n) || n < minVal || n > maxVal) {
      return fail(label + '须为 ' + minVal + '～' + maxVal + ' 的正整数');
    }
    return { ok: true, valid: true, raw: raw, value: n, error: '', message: '', msg: '' };
  }

  function validateRawMoney(rawInput, minVal, maxVal, fieldLabel) {
    var raw = String(rawInput == null ? '' : rawInput).trim();
    var label = fieldLabel || '金额';
    var fail = function (err) { return { ok: false, valid: false, raw: raw, value: NaN, error: err, message: err, msg: err }; };
    if (!raw) {
      return fail('请输入' + label);
    }
    if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(raw)) {
      return fail(label + '须为 ' + Number(minVal).toFixed(2) + '～' + Number(maxVal).toFixed(2) + ' 元（最多两位小数）');
    }
    var num = Number(raw);
    if (!Number.isFinite(num) || num < minVal - 1e-9 || num > maxVal + 1e-9) {
      return fail(label + '须在 ' + Number(minVal).toFixed(2) + '～' + Number(maxVal).toFixed(2) + ' 元之间');
    }
    var v = Number(num.toFixed(2));
    return { ok: true, valid: true, raw: raw, value: v, error: '', message: '', msg: '' };
  }

  function validateRawCoefficient(rawInput, fieldLabel) {
    var raw = String(rawInput == null ? '' : rawInput).trim();
    var label = fieldLabel || '代理系数';
    var fail = function (err) { return { ok: false, valid: false, raw: raw, value: NaN, error: err, message: err, msg: err }; };
    if (!raw) return fail('请输入' + label);
    if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(raw)) {
      return fail(label + '须为 0.10～9.99 的数字（最多两位小数）');
    }
    var num = Number(raw);
    if (!Number.isFinite(num) || num < 0.10 - 1e-9 || num > 9.99 + 1e-9) {
      return fail(label + '须在 0.10～9.99 之间（最多两位小数）');
    }
    return { ok: true, valid: true, raw: raw, value: Number(num.toFixed(2)), error: '', message: '', msg: '' };
  }

  /* ================= 2. 真实文件非空与二进制 Magic Number 文件头校验 ================= */
  function checkMagicBytes(u8, allowImage, allowPdf) {
    if (!u8 || u8.length < 4) return { ok: false, detected: '' };
    // JPEG: FF D8 FF
    if (allowImage && u8[0] === 0xFF && u8[1] === 0xD8 && u8[2] === 0xFF) {
      return { ok: true, detected: 'image/jpeg' };
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (allowImage && u8.length >= 8 &&
        u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4E && u8[3] === 0x47 &&
        u8[4] === 0x0D && u8[5] === 0x0A && u8[6] === 0x1A && u8[7] === 0x0A) {
      return { ok: true, detected: 'image/png' };
    }
    // PDF: 25 50 44 46 2D (%PDF-)
    if (allowPdf && u8.length >= 5 &&
        u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46 && u8[4] === 0x2D) {
      return { ok: true, detected: 'application/pdf' };
    }
    return { ok: false, detected: '' };
  }

  function validateUploadFileBinary(file, kind) {
    // kind: 'IMAGE' (10MB, jpg/jpeg/png), 'PDF' (20MB, pdf), 'VOUCHER' (image <=10MB or pdf <=20MB)
    return new Promise(function (resolve) {
      if (!file || typeof file.size !== 'number') {
        resolve({ ok: false, error: '请选择有效文件' });
        return;
      }
      if (file.size <= 0) {
        resolve({ ok: false, error: '文件为空（0 字节），请重新选择非空有效文件' });
        return;
      }
      var name = String(file.name || '').trim();
      var ext = (name.split('.').pop() || '').toLowerCase();
      var allowImage = (kind === 'IMAGE' || kind === 'VOUCHER');
      var allowPdf = (kind === 'PDF' || kind === 'VOUCHER');

      if (kind === 'IMAGE' && ['jpg', 'jpeg', 'png'].indexOf(ext) < 0) {
        resolve({ ok: false, error: '仅支持 JPG、JPEG、PNG 格式图片' });
        return;
      }
      if (kind === 'PDF' && ext !== 'pdf') {
        resolve({ ok: false, error: '仅支持 PDF 格式文件' });
        return;
      }
      if (kind === 'VOUCHER' && ['jpg', 'jpeg', 'png', 'pdf'].indexOf(ext) < 0) {
        resolve({ ok: false, error: '回单凭证仅支持 JPG、JPEG、PNG 或 PDF 格式' });
        return;
      }

      var maxBytes = (ext === 'pdf' && allowPdf) ? (20 * 1024 * 1024) : (10 * 1024 * 1024);
      var maxLabel = (ext === 'pdf' && allowPdf) ? '20 MB' : '10 MB';
      if (file.size > maxBytes) {
        resolve({ ok: false, error: '文件大小超出 ' + maxLabel + ' 上限，请压缩后重新上传' });
        return;
      }

      var headBlob = file.slice(0, 16);
      var headReader = new FileReader();
      headReader.onerror = function () {
        resolve({ ok: false, error: '文件读取失败或内容已损坏，请重新选择' });
      };
      headReader.onload = function () {
        var u8 = new Uint8Array(headReader.result || new ArrayBuffer(0));
        var wantImg = allowImage && ['jpg', 'jpeg', 'png'].indexOf(ext) >= 0;
        var wantPdf = allowPdf && ext === 'pdf';
        var magic = checkMagicBytes(u8, wantImg, wantPdf);
        if (!magic.ok) {
          resolve({ ok: false, error: '文件内容损坏或真实格式与扩展名不符，请上传真实有效文件' });
          return;
        }
        // 对于大于 2MB 的合法大图/大 PDF，不把完整 base64 塞爆 localStorage（仅存安全预览缩略或元数据凭证），避免 5MB QuotaExceededError！
        if (file.size > 1500 * 1024) {
          var objectUrl = '';
          try { objectUrl = URL.createObjectURL(file); } catch (e) {}
          resolve({
            ok: true,
            name: name,
            size: file.size,
            mime: magic.detected,
            dataUrl: objectUrl || ('blob-valid://' + encodeURIComponent(name)),
            isLargeValidFile: true
          });
          return;
        }
        var fullReader = new FileReader();
        fullReader.onerror = function () {
          resolve({ ok: false, error: '文件读取失败，请重新选择' });
        };
        fullReader.onload = function () {
          resolve({
            ok: true,
            name: name,
            size: file.size,
            mime: magic.detected,
            dataUrl: String(fullReader.result || '')
          });
        };
        fullReader.readAsDataURL(file);
      };
      headReader.readAsArrayBuffer(headBlob);
    });
  }

  /* ================= 3. 标准代理商、双代理系数（0.10～9.99）、产品型号与学校归属注册表 ================= */
  var DEFAULT_AGENTS = [
    {
      id: 'agent-hangzhou-approved-demo',
      aliases: ['agent-hangzhou-qihang', 'AG01', 'AGT-001', '杭州启航教育', '杭州启航教育科技有限公司'],
      agentName: '杭州启航教育',
      companyName: '杭州启航教育科技有限公司',
      username: 'hz_qihang_approved',
      contactName: '张建国',
      phone: '13805718801',
      levelId: 'level-a',
      levelName: 'A级代理',
      supplyPriceCoefficient: 0.90,
      moralCardCoefficient: 0.90,
      moralCardDiscountPct: 90,
      actualRegions: ['浙江省 / 杭州市'],
      authorizedProductIds: ['product-mc-qr-1', 'product-mc-rfid-1']
    },
    {
      id: 'agent-ningbo-yunqi',
      aliases: ['宁波云启教育', '宁波云启教育科技有限公司'],
      agentName: '宁波云启教育',
      companyName: '宁波云启教育科技有限公司',
      username: 'nb_yunqi',
      contactName: '林志远',
      phone: '13905746612',
      levelId: 'level-b',
      levelName: 'B级代理',
      supplyPriceCoefficient: 1.00,
      moralCardCoefficient: 1.00,
      moralCardDiscountPct: 100,
      actualRegions: ['浙江省 / 宁波市'],
      authorizedProductIds: ['product-mc-qr-1', 'product-mc-rfid-1']
    },
    {
      id: 'agent-suzhou-borui',
      aliases: ['苏州博睿校园服务', '苏州博睿校园服务有限公司'],
      agentName: '苏州博睿校园服务',
      companyName: '苏州博睿校园服务有限公司',
      username: 'sz_borui',
      contactName: '顾明辉',
      phone: '13705129903',
      levelId: 'level-b',
      levelName: 'B级代理',
      supplyPriceCoefficient: 1.00,
      moralCardCoefficient: 1.00,
      moralCardDiscountPct: 100,
      actualRegions: ['江苏省 / 苏州市'],
      authorizedProductIds: ['product-mc-qr-1', 'product-mc-rfid-1']
    },
    {
      id: 'agent-jinhua-zhihui',
      aliases: ['金华智汇校园服务', '金华智汇校园服务有限公司'],
      agentName: '金华智汇校园服务',
      companyName: '金华智汇校园服务有限公司',
      username: 'jh_zhihui',
      contactName: '陈志强',
      phone: '13605797721',
      levelId: 'level-a',
      levelName: 'A级代理',
      supplyPriceCoefficient: 0.90,
      moralCardCoefficient: 0.90,
      moralCardDiscountPct: 90,
      actualRegions: ['浙江省 / 金华市'],
      authorizedProductIds: ['product-mc-qr-1', 'product-mc-rfid-1']
    }
  ];

  var DEFAULT_SCHOOLS = [
    {
      schoolId: '2094347208544206848',
      aliases: ['SCH-QSYZ', 'sc-qsyz', '曲水一中'],
      schoolName: '曲水一中',
      province: '西藏自治区',
      city: '拉萨市',
      district: '曲水县',
      regionText: '西藏自治区 / 拉萨市 / 曲水县',
      mode: '代理',
      agentId: 'agent-hangzhou-approved-demo',
      agentName: '杭州启航教育',
      defaultShip: { receiver: '达瓦老师', phone: '13908916621', address: '西藏自治区拉萨市曲水县曲水一中行政楼102德育处' }
    },
    {
      schoolId: 'sc-sy1x',
      aliases: ['市实验一小', 'school-sy1x'],
      schoolName: '市实验一小',
      province: '浙江省',
      city: '杭州市',
      district: '上城区',
      regionText: '浙江省 / 杭州市 / 上城区',
      mode: '代理',
      agentId: 'agent-hangzhou-approved-demo',
      agentName: '杭州启航教育',
      defaultShip: { receiver: '王慧老师', phone: '13858102345', address: '浙江省杭州市上城区解放路168号市实验一小总务处' }
    },
    {
      schoolId: 'sc-ch2x',
      aliases: ['school-caihe-second', '采荷第二小学', '杭州市采荷第二小学'],
      schoolName: '杭州市采荷第二小学',
      province: '浙江省',
      city: '杭州市',
      district: '上城区',
      regionText: '浙江省 / 杭州市 / 上城区',
      mode: '代理',
      agentId: 'agent-hangzhou-approved-demo',
      agentName: '杭州启航教育',
      defaultShip: { receiver: '李敏老师', phone: '13800002026', address: '浙江省杭州市上城区采荷路28号采荷第二小学德育室' }
    },
    {
      schoolId: 'sc-xhsx',
      aliases: ['西湖实验小学', '杭州市西湖实验小学'],
      schoolName: '西湖实验小学',
      province: '浙江省',
      city: '杭州市',
      district: '西湖区',
      regionText: '浙江省 / 杭州市 / 西湖区',
      mode: '代理',
      agentId: 'agent-hangzhou-approved-demo',
      agentName: '杭州启航教育',
      defaultShip: { receiver: '', phone: '', address: '' }
    },
    {
      schoolId: 'sc-bj2x',
      aliases: ['school-binjiang', '滨江实验小学', '杭州市滨江实验小学'],
      schoolName: '杭州市滨江实验小学',
      province: '浙江省',
      city: '杭州市',
      district: '滨江区',
      regionText: '浙江省 / 杭州市 / 滨江区',
      mode: '直营',
      agentId: '',
      agentName: '',
      defaultShip: { receiver: '沈国良', phone: '13588712090', address: '浙江省杭州市滨江区滨盛路128号滨江实验小学行政楼' }
    },
    {
      schoolId: 'sc-qmzx',
      aliases: ['启明实验中学', '杭州市启明实验中学'],
      schoolName: '启明实验中学',
      province: '浙江省',
      city: '杭州市',
      district: '拱墅区',
      regionText: '浙江省 / 杭州市 / 拱墅区',
      mode: '直营',
      agentId: '',
      agentName: '',
      defaultShip: { receiver: '赵文博', phone: '13605719820', address: '浙江省杭州市拱墅区莫干山路512号启明实验中学总务处' }
    },
    {
      schoolId: 'sc-cnwgy',
      aliases: ['城南外国语小学'],
      schoolName: '城南外国语小学',
      province: '浙江省',
      city: '杭州市',
      district: '滨江区',
      regionText: '浙江省 / 杭州市 / 滨江区',
      mode: '直营',
      agentId: '',
      agentName: '',
      defaultShip: { receiver: '周雅琴', phone: '13758216639', address: '浙江省杭州市滨江区江南大道996号城南外国语小学收发室' }
    },
    {
      schoolId: 'sc-sy2x',
      aliases: ['市实验二小'],
      schoolName: '市实验二小',
      province: '浙江省',
      city: '宁波市',
      district: '鄞州区',
      regionText: '浙江省 / 宁波市 / 鄞州区',
      mode: '代理',
      agentId: 'agent-ningbo-yunqi',
      agentName: '宁波云启教育',
      defaultShip: { receiver: '郑建平', phone: '13957401128', address: '浙江省宁波市鄞州区学府路66号市实验二小' }
    },
    {
      schoolId: 'sc-hqxx',
      aliases: ['红旗小学'],
      schoolName: '红旗小学',
      province: '浙江省',
      city: '宁波市',
      district: '海曙区',
      regionText: '浙江省 / 宁波市 / 海曙区',
      mode: '代理',
      agentId: 'agent-ningbo-yunqi',
      agentName: '宁波云启教育',
      defaultShip: { receiver: '许海燕', phone: '13857429980', address: '浙江省宁波市海曙区中山西路180号红旗小学' }
    },
    {
      schoolId: 'sc-sy3x',
      aliases: ['第三实验小学'],
      schoolName: '第三实验小学',
      province: '江苏省',
      city: '苏州市',
      district: '姑苏区',
      regionText: '江苏省 / 苏州市 / 姑苏区',
      mode: '代理',
      agentId: 'agent-suzhou-borui',
      agentName: '苏州博睿校园服务',
      defaultShip: { receiver: '陆文华', phone: '13771882201', address: '江苏省苏州市姑苏区十梓街92号第三实验小学' }
    }
  ];

  function deriveMoralCardCoefficient(explicitCoeff, fallbackBadgeCoeff, legacyDiscountPct) {
    if (explicitCoeff !== undefined && explicitCoeff !== null && String(explicitCoeff).trim() !== '') {
      var c = Number(explicitCoeff);
      if (Number.isFinite(c) && c >= 0.10 && c <= 9.99) return Number(c.toFixed(2));
    }
    if (legacyDiscountPct !== undefined && legacyDiscountPct !== null && String(legacyDiscountPct).trim() !== '') {
      var p = Number(legacyDiscountPct);
      if (Number.isFinite(p) && p > 0) {
        var fromPct = p > 10 ? (p / 100) : p;
        if (fromPct >= 0.10 && fromPct <= 9.99) return Number(fromPct.toFixed(2));
      }
    }
    var bc = Number(fallbackBadgeCoeff);
    if (Number.isFinite(bc) && bc >= 0.10 && bc <= 9.99) return Number(bc.toFixed(2));
    return 1.00;
  }

  function deriveDiscountPctFromCoeff(coeff, explicitPct) {
    var mcCoeff = deriveMoralCardCoefficient(null, coeff, explicitPct);
    return Number((mcCoeff * 100).toFixed(2));
  }

  function resolveAgentProfile(agentIdOrName) {
    var q = String(agentIdOrName || '').trim();
    if (!q) {
      try {
        q = sessionStorage.getItem('zxh-demo-agent') || '';
      } catch (e) {}
    }
    if (!q) {
      var act = readJson(KEYS.ACTIVE_AGENT, null);
      if (act && act.agentId) q = act.agentId;
    }
    if (!q) q = 'agent-hangzhou-approved-demo';

    var base = DEFAULT_AGENTS.find(function (a) {
      return a.id === q || a.agentName === q || a.companyName === q || (a.aliases && a.aliases.indexOf(q) >= 0);
    }) || null;

    var cat = readJson(KEYS.CATALOG, null);
    var catAg = null;
    if (cat && Array.isArray(cat.agents)) {
      catAg = cat.agents.find(function (a) {
        return a && (a.id === (base ? base.id : q) || a.id === q || a.agentName === q);
      }) || null;
    }
    var catLvl = null;
    var levelId = (catAg && catAg.levelId) || (base && base.levelId) || 'level-a';
    if (cat && Array.isArray(cat.levels)) {
      catLvl = cat.levels.find(function (l) { return l && l.id === levelId; }) || null;
    }

    var badgeCoeff = Number(
      (catLvl && catLvl.supplyPriceCoefficient != null) ? catLvl.supplyPriceCoefficient
        : ((catAg && catAg.supplyPriceCoefficient != null) ? catAg.supplyPriceCoefficient : (base ? base.supplyPriceCoefficient : 1.00))
    );
    if (!Number.isFinite(badgeCoeff) || badgeCoeff < 0.10 || badgeCoeff > 9.99) badgeCoeff = 1.00;
    badgeCoeff = Number(badgeCoeff.toFixed(2));

    var moralCoeff = deriveMoralCardCoefficient(
      catLvl && catLvl.moralCardCoefficient != null ? catLvl.moralCardCoefficient : (catAg && catAg.moralCardCoefficient != null ? catAg.moralCardCoefficient : (base ? base.moralCardCoefficient : null)),
      badgeCoeff,
      catLvl && catLvl.moralCardDiscountPct != null ? catLvl.moralCardDiscountPct : (catAg && catAg.moralCardDiscountPct != null ? catAg.moralCardDiscountPct : (base ? base.moralCardDiscountPct : null))
    );
    var discountPct = Number((moralCoeff * 100).toFixed(2));

    // 严格只读开户主体联系人与电话，绝对禁止读取收货地址列表补齐！缺失固定返回 '--'
    var contactName = String((catAg && catAg.contactName) || (base && base.contactName) || '').trim() || '--';
    var phone = String((catAg && catAg.phone) || (base && base.phone) || '').trim() || '--';

    var regions = (catAg && Array.isArray(catAg.actualRegions) && catAg.actualRegions.length)
      ? catAg.actualRegions.map(function (r) { return String(r || '').replace(/·/g, ' / '); })
      : ((base && base.actualRegions) || ['浙江省 / 杭州市']);

    var authIds = (catAg && Array.isArray(catAg.authorizedProductIds) && catAg.authorizedProductIds.length)
      ? catAg.authorizedProductIds.slice()
      : ((base && base.authorizedProductIds) ? base.authorizedProductIds.slice() : ['product-mc-qr-1', 'product-mc-rfid-1']);
    authIds.sort(function (a, b) {
      var rank = function (id) {
        if (/qr/i.test(String(id))) return 1;
        if (/rfid/i.test(String(id))) return 2;
        return 0;
      };
      return rank(a) - rank(b);
    });

    return {
      id: (catAg && catAg.id) || (base && base.id) || q,
      agentName: (catAg && catAg.agentName) || (base && base.agentName) || q,
      companyName: (base && base.companyName) || (catAg && catAg.agentName) || q,
      username: (catAg && catAg.username) || (base && base.username) || '--',
      contactName: contactName,
      phone: phone,
      levelId: levelId,
      levelName: (catLvl && catLvl.name) || (base && base.levelName) || 'A级代理',
      supplyPriceCoefficient: badgeCoeff,
      moralCardCoefficient: moralCoeff,
      moralCardDiscountPct: discountPct,
      regionText: regions.join('、') || '--',
      authorizedProductIds: authIds
    };
  }

  function resolveCanonicalSchoolId(idOrName) {
    var q = String(idOrName || '').trim();
    if (!q) return '';
    var found = DEFAULT_SCHOOLS.find(function (s) {
      return s.schoolId === q || s.schoolName === q || (s.aliases && s.aliases.indexOf(q) >= 0);
    });
    return found ? found.schoolId : q;
  }

  function resolveSchoolOwnership(idOrName, overrideDetail) {
    var q = String(idOrName || '').trim();
    var base = DEFAULT_SCHOOLS.find(function (s) {
      return s.schoolId === q || s.schoolName === q || (s.aliases && s.aliases.indexOf(q) >= 0);
    }) || DEFAULT_SCHOOLS[0];

    var mode = base.mode;
    var agentId = base.agentId;
    var agentName = base.agentName;
    var province = base.province;
    var city = base.city;
    var district = base.district;

    // 实时读取平台渠道/开户最新归属（若运营后台调整了直营/代理或更换代理商，实时生效）
    var ch = readJson(KEYS.CHANNEL_PROTO, null);
    if (ch && ch.state && Array.isArray(ch.state.schools)) {
      var liveSc = ch.state.schools.find(function (s) {
        return s && (s.id === base.schoolId || s.name === base.schoolName || (base.aliases && base.aliases.indexOf(s.id) >= 0));
      });
      if (liveSc) {
        if (liveSc.province) province = liveSc.province;
        if (liveSc.city) city = liveSc.city;
        if (liveSc.district) district = liveSc.district;
        if (liveSc.channelRelation === '公司直营' || liveSc.channelRelation === '直营') {
          mode = '直营';
          agentId = '';
          agentName = '';
        } else if (liveSc.currentAgentId) {
          mode = '代理';
          var agProf = resolveAgentProfile(liveSc.currentAgentId);
          agentId = agProf.id;
          agentName = agProf.agentName;
        }
      }
    }

    if (overrideDetail && typeof overrideDetail === 'object') {
      if (overrideDetail.province && overrideDetail.province !== 'undefined') province = overrideDetail.province;
      if (overrideDetail.city && overrideDetail.city !== 'undefined') city = overrideDetail.city;
      if (overrideDetail.district && overrideDetail.district !== 'undefined') district = overrideDetail.district;
      if (overrideDetail.operationMode === 'DIRECT' || overrideDetail.mode === '直营') {
        mode = '直营';
        agentId = '';
        agentName = '';
      } else if (overrideDetail.agentId) {
        var ovAg = resolveAgentProfile(overrideDetail.agentId);
        mode = '代理';
        agentId = ovAg.id;
        agentName = ovAg.agentName;
      }
    }

    if (mode === '代理') {
      var ag = resolveAgentProfile(agentId || 'agent-hangzhou-approved-demo');
      agentId = ag.id;
      agentName = ag.agentName;
    } else {
      agentId = '';
      agentName = '';
    }

    var regParts = [province, city, district].filter(function (x) { return x && x !== 'undefined' && x !== 'null'; });
    var regionText = regParts.length ? regParts.join(' / ') : base.regionText;

    return {
      schoolId: base.schoolId,
      schoolName: (overrideDetail && overrideDetail.schoolName) || base.schoolName,
      province: province || '',
      city: city || '',
      district: district || '',
      regionText: regionText,
      mode: mode,
      agentId: agentId,
      agentName: agentName,
      defaultShip: base.defaultShip
    };
  }

  function getMoralCatalogModels() {
    var defaults = [
      { id: 'product-mc-qr-1', modelCode: 'MC-QR-01', modelName: '二维码标准点评卡', category: '二维码点评卡', supplyPrice: 1.20, maxPrice: 5.00, status: '启用' },
      { id: 'product-mc-rfid-1', modelCode: 'MC-RFID-01', modelName: 'RFID标准点评卡', category: 'RFID点评卡', supplyPrice: 3.50, maxPrice: 10.00, status: '启用' }
    ];
    var cat = readJson(KEYS.CATALOG, null);
    if (!cat || !Array.isArray(cat.products)) return defaults;
    var moral = cat.products.filter(function (p) {
      return p && (p.productType === '德育点评卡类' || p.productType === '德育积分卡类' || /点评卡|积分卡/.test(String(p.category || '')));
    }).map(function (p) {
      return {
        id: p.id,
        modelCode: p.modelCode,
        modelName: String(p.modelName || '').replace(/积分卡/g, '点评卡'),
        category: String(p.category || '').replace(/积分卡/g, '点评卡'),
        supplyPrice: Number(p.supplyPrice),
        maxPrice: Number(p.maxPrice),
        status: p.status || '启用'
      };
    });
    moral.sort(function (a, b) {
      var rk = function (x) { return /二维码/.test(String(x.category || '')) ? 0 : 1; };
      var d = rk(a) - rk(b);
      return d !== 0 ? d : String(a.modelCode || '').localeCompare(String(b.modelCode || ''));
    });
    return moral.length ? moral : defaults;
  }

  function validateCoeffAgainstModels(coeff, modelIds) {
    var c = Number(coeff);
    if (!Number.isFinite(c) || c < 0.10 - 1e-9 || c > 9.99 + 1e-9) {
      return { ok: false, error: '点评卡代理系数须在 0.10～9.99 之间（最多两位小数）' };
    }
    var models = getMoralCatalogModels();
    var targetModels = (Array.isArray(modelIds) && modelIds.length)
      ? models.filter(function (m) { return modelIds.indexOf(m.id) >= 0 || modelIds.indexOf(m.modelCode) >= 0; })
      : models.filter(function (m) { return m.status === '启用'; });
    for (var i = 0; i < targetModels.length; i++) {
      var m = targetModels[i];
      if (!Number.isFinite(m.supplyPrice) || m.supplyPrice <= 0) continue;
      var unit = Number((m.supplyPrice * c).toFixed(2));
      if (unit < 0.01) {
        return { ok: false, error: '型号「' + m.modelName + '」按系数 ' + c.toFixed(2) + ' 折算渠道拿货价（¥' + unit.toFixed(2) + '）低于 ¥0.01，请重新调整系数' };
      }
      if (Number.isFinite(m.maxPrice) && m.maxPrice > 0 && unit > m.maxPrice + 1e-9) {
        return { ok: false, error: '型号「' + m.modelName + '」按系数 ' + c.toFixed(2) + ' 折算渠道拿货价（¥' + unit.toFixed(2) + '）超出最高销售价（¥' + m.maxPrice.toFixed(2) + '），请调低系数或先上调最高销售价' };
      }
    }
    return { ok: true, error: '' };
  }

  function resolveChannelUnitPrice(categoryOrModelId, mode, agentId) {
    if (mode === '直营') return { ok: true, unitPrice: 0, benchmarkPrice: 0, moralCardCoefficient: 0, discountPct: 0 };
    var models = getMoralCatalogModels();
    var normCat = String(categoryOrModelId || '').replace(/积分卡/g, '点评卡');
    var m = models.find(function (x) {
      return x.id === categoryOrModelId || x.modelCode === categoryOrModelId || x.modelName === normCat || x.category === normCat ||
        (normCat.indexOf('二维码') >= 0 && x.category === '二维码点评卡') ||
        (normCat.indexOf('RFID') >= 0 && x.category === 'RFID点评卡');
    });
    if (!m || !Number.isFinite(m.supplyPrice) || m.supplyPrice <= 0) {
      return { ok: false, error: '产品型号基准价缺失或无效' };
    }
    var ag = resolveAgentProfile(agentId);
    if (m.status !== '启用') {
      return { ok: false, error: '型号「' + m.modelName + '」已停用，无法结算下单' };
    }
    if (Array.isArray(ag.authorizedProductIds) && ag.authorizedProductIds.length && ag.authorizedProductIds.indexOf(m.id) < 0) {
      return { ok: false, error: '当前代理商未获得型号「' + m.modelName + '」授权' };
    }
    var coeff = Number(ag.moralCardCoefficient != null ? ag.moralCardCoefficient : 1.00);
    var unit = Number((m.supplyPrice * coeff).toFixed(2));
    if (unit < 0.01) {
      return { ok: false, error: '型号「' + m.modelName + '」折后渠道单价低于 ¥0.01，无法结算' };
    }
    if (Number.isFinite(m.maxPrice) && m.maxPrice > 0 && unit > m.maxPrice + 1e-9) {
      return { ok: false, error: '型号「' + m.modelName + '」折后渠道单价（¥' + unit.toFixed(2) + '）超出最高销售价（¥' + m.maxPrice.toFixed(2) + '），无法结算' };
    }
    return {
      ok: true,
      modelId: m.id,
      modelCode: m.modelCode,
      modelName: m.modelName,
      category: m.category,
      benchmarkPrice: m.supplyPrice,
      maxPrice: m.maxPrice,
      moralCardCoefficient: coeff,
      discountPct: Number((coeff * 100).toFixed(2)),
      unitPrice: unit
    };
  }

  /* ================= 4. MP / DK 跨端同源批次中心（零打开顺序依赖） ================= */
  function readMpHub() {
    var hub = readJson(KEYS.MP_HUB, null);
    if (!hub || typeof hub !== 'object' || !Array.isArray(hub.mps)) {
      hub = { version: 5, updatedAt: nowStr(), mps: [] };
    }
    return hub;
  }

  function writeMpHub(hub) {
    hub.version = 5;
    hub.updatedAt = nowStr();
    writeJson(KEYS.MP_HUB, hub);
    return hub;
  }

  function upsertSchoolMpToHub(mpPayload) {
    if (!mpPayload || !mpPayload.mpNo || !Array.isArray(mpPayload.dkList) || !mpPayload.dkList.length) return null;
    var hub = readMpHub();
    var own = resolveSchoolOwnership(mpPayload.schoolId || mpPayload.schoolName, mpPayload);
    var existingIdx = hub.mps.findIndex(function (m) { return String(m.mpNo) === String(mpPayload.mpNo); });

    var cleanDks = mpPayload.dkList.map(function (dk, idx) {
      var isRfid = dk.cardMedium === 'RFID_QR' || /RFID/i.test(String(dk.category || dk.cardMediumName || ''));
      var cat = isRfid ? 'RFID点评卡' : '二维码点评卡';
      var pr = resolveChannelUnitPrice(dk.modelId || cat, own.mode, own.agentId);
      var uPrice = pr.ok ? pr.unitPrice : (isRfid ? 3.15 : 1.08);
      var qty = Math.max(0, Number(dk.qty != null ? dk.qty : dk.count) || 0);
      // 全局默认付费无赠送
      var giftQty = 0;
      var paidQty = qty;
      var paidAmt = own.mode === '直营' ? 0 : Number((paidQty * uPrice).toFixed(2));
      var stMap = {
        WAIT_ORDER: '待下单',
        WAIT_PRODUCE: '待生产',
        PRODUCING: '生产中',
        SHIPPED: '已发货',
        SIGNED: '已签收',
        RECEIVED: '已签收',
        COMPLETED: '已完成',
        CANCELED: '已取消'
      };
      var rawDkSt = stMap[dk.dkStatus] || dk.status || '待下单';
      var normSt = rawDkSt === '已收货' ? '已签收' : rawDkSt;
      return {
        dkNo: String(dk.dkNo || dk.orderNo),
        seqNo: idx + 1,
        mpNo: String(mpPayload.mpNo),
        mcNo: String(dk.mcNo || mpPayload.mcNo || ''),
        schoolId: own.schoolId,
        schoolName: own.schoolName,
        province: own.province,
        city: own.city,
        district: own.district,
        regionText: own.regionText,
        mode: own.mode,
        agentId: own.agentId,
        agentName: own.agentName,
        category: cat,
        modelId: pr.modelId || (isRfid ? 'product-mc-rfid-1' : 'product-mc-qr-1'),
        modelCode: pr.modelCode || (isRfid ? 'MC-RFID-01' : 'MC-QR-01'),
        styleName: String(dk.styleName || pr.modelName || (isRfid ? 'RFID标准点评卡' : '二维码标准点评卡')).replace(/积分卡/g, '点评卡'),
        packageName: String(dk.packageName || dk.styleName || '').replace(/积分卡/g, '点评卡'),
        templateId: String(dk.templateId || ''),
        cardName: String(dk.cardName || dk.cardTemplateName || '德育点评卡'),
        firstDimensionId: String(dk.firstDimensionId || ''),
        firstDimensionName: String(dk.firstDimensionName || ''),
        secondDimensionId: String(dk.secondDimensionId || ''),
        secondDimensionName: String(dk.secondDimensionName || ''),
        dimensionText: String(dk.dimensionText || dk.dimension || ''),
        itemId: String(dk.itemId || ''),
        itemName: (!dk.itemId && (dk.isGeneralCard || !dk.itemName || /^(通用|--|未指定)/.test(String(dk.itemName || dk.praiseItem || '').trim())))
          ? '--'
          : (String(dk.itemName || dk.praiseItem || '').trim() || '--'),
        isGeneralCard: Boolean(dk.isGeneralCard || !dk.itemId),
        faceScore: Math.min(999, Math.max(1, Number(dk.faceScore != null ? dk.faceScore : dk.scoreValue) || 1)),
        qty: qty,
        giftQty: giftQty,
        paidQty: paidQty,
        unitPrice: uPrice,
        paidAmount: paidAmt,
        refundedQty: Number(dk.refundedQty || 0),
        refundedAmount: Number(dk.refundedAmount || 0),
        status: normSt,
        cancelActor: dk.cancelActor || '',
        cancelReason: dk.cancelReason || '',
        cancelTime: dk.cancelTime || '',
        previewUrl: dk.previewUrl || dk.stylePreviewUrl || '',
        pdfName: dk.pdfName || dk.stylePdfName || '',
        submitUser: mpPayload.submitUser || mpPayload.submitOperator || '刘婧',
        submitTime: mpPayload.submitTime || nowStr()
      };
    });

    var activeDks = cleanDks.filter(function (d) { return d.status !== '已取消'; });
    var mpStMap = {
      WAIT_ORDER: '待下单',
      WAIT_PRODUCE: '待生产',
      PRODUCING: '生产中',
      SHIPPED: '已发货',
      SIGNED: '已签收',
      RECEIVED: '已签收',
      COMPLETED: '已完成',
      CANCELED: '已取消'
    };
    var rawMpSt = activeDks.length === 0 ? '已取消' : (mpStMap[mpPayload.mpStatus] || mpPayload.status || activeDks[0].status || '待下单');
    var mpStatus = rawMpSt === '已收货' ? '已签收' : rawMpSt;
    if (own.mode === '直营' && (mpStatus === '待下单' || mpStatus === '待支付')) {
      mpStatus = '待生产';
      cleanDks.forEach(function (d) {
        if (d && (d.status === '待下单' || d.status === '待支付')) d.status = '待生产';
        if (d) { d.unitPrice = 0; d.paidAmount = 0; }
      });
    }

    var mpRecord = {
      mpNo: String(mpPayload.mpNo),
      mcNo: String(mpPayload.mcNo || ''),
      schoolId: own.schoolId,
      schoolName: own.schoolName,
      province: own.province,
      city: own.city,
      district: own.district,
      regionText: own.regionText,
      mode: own.mode,
      agentId: own.agentId,
      agentName: own.agentName,
      academicYear: mpPayload.academicYear || '2026-2027学年',
      submitUser: mpPayload.submitUser || mpPayload.submitOperator || '刘婧',
      submitTime: mpPayload.submitTime || nowStr(),
      status: mpStatus,
      walletPaid: Boolean(mpPayload.walletPaid),
      walletPaidAmount: Number(mpPayload.walletPaidAmount || 0),
      payTime: mpPayload.payTime || '',
      payOperator: mpPayload.payOperator || '',
      shipTarget: mpPayload.shipTarget || (own.mode === '直营' ? 'SCHOOL' : ''),
      shipReceiver: mpPayload.shipReceiver || '',
      shipPhone: mpPayload.shipPhone || '',
      shipAddress: mpPayload.shipAddress || '',
      carrier: mpPayload.carrier || '',
      trackingNo: mpPayload.trackingNo || '',
      shipTime: mpPayload.shipTime || '',
      recvTime: mpPayload.recvTime || '',
      dkList: cleanDks
    };

    if (existingIdx >= 0) {
      var prev = hub.mps[existingIdx];
      // 保留渠道侧已推进的支付/发货/生产元数据，仅合并最新 DK 取消或收货状态
      mpRecord.mcNo = mpRecord.mcNo || prev.mcNo || '';
      mpRecord.walletPaid = prev.walletPaid || mpRecord.walletPaid;
      mpRecord.walletPaidAmount = prev.walletPaidAmount || mpRecord.walletPaidAmount;
      mpRecord.payTime = prev.payTime || mpRecord.payTime;
      mpRecord.payOperator = prev.payOperator || mpRecord.payOperator;
      mpRecord.shipTarget = prev.shipTarget || mpRecord.shipTarget;
      mpRecord.shipReceiver = prev.shipReceiver || mpRecord.shipReceiver;
      mpRecord.shipPhone = prev.shipPhone || mpRecord.shipPhone;
      mpRecord.shipAddress = prev.shipAddress || mpRecord.shipAddress;
      mpRecord.carrier = prev.carrier || mpRecord.carrier;
      mpRecord.trackingNo = prev.trackingNo || mpRecord.trackingNo;
      mpRecord.shipTime = prev.shipTime || mpRecord.shipTime;
      mpRecord.recvTime = mpRecord.recvTime || prev.recvTime;
      hub.mps[existingIdx] = mpRecord;
    } else {
      hub.mps.unshift(mpRecord);
    }
    writeMpHub(hub);
    return mpRecord;
  }

  function buildMpQuoteSnapshot(mpRecord) {
    if (!mpRecord || !Array.isArray(mpRecord.dkList)) {
      return { canConfirm: false, blockReason: '批次明细不存在，无法下单', validDks: [], totalQty: 0, freeQty: 0, paidQty: 0, payableYuan: 0, snapshotKey: 'INVALID' };
    }
    var validDks = mpRecord.dkList.filter(function (d) { return d && d.status !== '已取消'; });
    if (!validDks.length) {
      return { canConfirm: false, blockReason: '该批次下已无有效办理记录，无法下单', validDks: [], totalQty: 0, freeQty: 0, paidQty: 0, payableYuan: 0, snapshotKey: 'EMPTY' };
    }
    var own = resolveSchoolOwnership(mpRecord.schoolId || mpRecord.schoolName, mpRecord);
    var totalQty = 0, freeQty = 0, paidQty = 0, payableCents = 0;
    var errMsg = '';
    var parts = [];
    validDks.forEach(function (dk) {
      if (errMsg) return;
      var q = Number(dk.qty) || 0;
      if (q <= 0) {
        errMsg = '存在数量为 0 的异常明细，无法下单';
        return;
      }
      var pr = resolveChannelUnitPrice(dk.modelId || dk.category, own.mode, own.agentId);
      if (!pr.ok) {
        errMsg = pr.error;
        return;
      }
      // 全局默认付费无赠送
      var gq = 0;
      var pq = q;
      var lineCents = own.mode === '直营' ? 0 : Math.round(pq * pr.unitPrice * 100);
      totalQty += q;
      freeQty += gq;
      paidQty += pq;
      payableCents += lineCents;
      parts.push(dk.dkNo + ':' + q + ':' + gq + ':' + pq + ':' + pr.unitPrice.toFixed(2));
    });
    if (errMsg || totalQty <= 0) {
      return {
        canConfirm: false,
        blockReason: errMsg || '有效生卡总张数须大于 0',
        validDks: validDks,
        totalQty: totalQty,
        freeQty: freeQty,
        paidQty: paidQty,
        payableYuan: 0,
        snapshotKey: 'ERR:' + (errMsg || 'ZERO')
      };
    }
    var payableYuan = Number((payableCents / 100).toFixed(2));
    var snapshotKey = [mpRecord.mpNo, own.mode, own.agentId || 'DIRECT', payableYuan.toFixed(2), parts.slice().sort().join('|')].join('#');
    return {
      canConfirm: true,
      blockReason: '',
      mode: own.mode,
      agentId: own.agentId,
      agentName: own.agentName,
      regionText: own.regionText,
      validDks: validDks,
      validSpeciesCount: validDks.length,
      totalQty: totalQty,
      freeQty: freeQty,
      paidQty: paidQty,
      payableYuan: payableYuan,
      snapshotKey: snapshotKey
    };
  }

  /* ================= 5. 充值 WRA / 线上支付 WP / 退款申请 MA / 退款单 MR / 钱包流水 WL 同源账本中心 ================= */
  function readFinHub() {
    var fin = readJson(KEYS.FIN_HUB, null);
    if (!fin || typeof fin !== 'object') {
      fin = { version: 5, updatedAt: nowStr(), wraList: [], mcaList: [], mcrList: [], wpList: [], wlList: [] };
    }
    if (!Array.isArray(fin.wraList)) fin.wraList = [];
    if (!Array.isArray(fin.mcaList)) fin.mcaList = [];
    if (!Array.isArray(fin.mcrList)) fin.mcrList = [];
    if (!Array.isArray(fin.wpList)) fin.wpList = [];
    if (!Array.isArray(fin.wlList)) fin.wlList = [];
    fin.mcrList.forEach(function (r) {
      if (r) r.refundType = normalizeRefundType(r.refundType);
    });
    return fin;
  }

  function writeFinHub(fin) {
    fin.version = 5;
    fin.updatedAt = nowStr();
    writeJson(KEYS.FIN_HUB, fin);
    return fin;
  }

  function pushAgentAuditResultNotice(payload) {
    // 严格投递给「经办人本人 + 本代理商基础管理员（全部权限角色）」，按账号去重，各自独立计已读/未读
    var list = readJson(KEYS.SHARED_AGENT_NOTICES, []);
    if (!Array.isArray(list)) list = [];
    var nid = 'N-AUD-' + (payload.bizNo || Date.now());
    if (list.some(function (x) { return x && (x.id === nid || x.bizNo === payload.bizNo); })) return;
    var applicantKey = String(payload.applicantId || payload.applicantUser || 'ag_zhou').trim() || 'ag_zhou';
    var recipients = ['ag_zhou']; // ag_zhou 为本代理商基础管理员（全部权限角色）
    if (recipients.indexOf(applicantKey) < 0) recipients.push(applicantKey);
    list.unshift({
      id: nid,
      bizNo: payload.bizNo || '',
      agentId: payload.agentId || 'agent-hangzhou-approved-demo',
      agentName: payload.agentName || '杭州启航教育',
      category: payload.category || '审核结果',
      title: payload.title || '申请审核结果通知',
      body: payload.body || '',
      targetPage: payload.targetPage || 'moralCard.wallet',
      recipients: recipients,
      readByMap: {},
      createdAt: nowStr()
    });
    writeJson(KEYS.SHARED_AGENT_NOTICES, list.slice(0, 200));
  }

  // 线上对公充值 WP 三路共享幂等入账锁（银行回调 CALLBACK / 收银台刷新结果 QUERY / 运营交易对账按原单补记 OPS_REPAIR）
  function creditOnlineWpIdempotent(payOrderNo, triggerSource, operatorName, opts) {
    var fin = readFinHub();
    var wp = fin.wpList.find(function (x) { return x && String(x.payOrderNo) === String(payOrderNo); });
    if (!wp) {
      return { ok: false, code: 'MISSING_WP', message: '未找到原线上充值支付单，禁止补记' };
    }
    if (wp.creditedWlNo) {
      return {
        ok: false,
        alreadyCredited: true,
        wlNo: wp.creditedWlNo,
        creditSource: wp.creditSource,
        code: 'ALREADY_CREDITED',
        message: '该支付单已入账（流水号 ' + wp.creditedWlNo + '），不可重复入账'
      };
    }
    if (wp.status === '已关单' || wp.reconDiffType === 'PAID_AFTER_CLOSED') {
      return { ok: false, code: 'ORDER_CLOSED', message: '该支付单已关单，不可按原单补记入账' };
    }
    if (wp.reconDiffType && ['BANK_MISSING', 'AMOUNT_MISMATCH', 'DUP_BANK_SERIAL', 'MISSING_WP', 'PAID_AFTER_CLOSED'].indexOf(wp.reconDiffType) >= 0) {
      return { ok: false, code: 'DIFF_BLOCKED', message: '当前差异类型不符合按原单补记条件，已拦截' };
    }
    if (opts && opts.requireBankSuccess && wp.bankStatus !== '银行成功') {
      return { ok: false, code: 'BANK_NOT_OK', message: '银行端未确认扣款成功，不可入账' };
    }
    if (wp.bankAmount != null && Math.abs(Number(wp.bankAmount) - Number(wp.amount)) > 0.001) {
      return { ok: false, code: 'AMOUNT_MISMATCH', message: '银行实收金额与支付单金额不一致，禁止入账' };
    }
    var wlNo = 'WL' + new Date().toISOString().replace(/\D/g, '').slice(0, 14) + String(Math.floor(100 + Math.random() * 900));
    var ts = nowStr();
    wp.status = '支付成功';
    wp.bankStatus = '银行成功';
    wp.reconDiffType = 'NORMAL';
    wp.creditedWlNo = wlNo;
    wp.creditSource = triggerSource || 'QUERY';
    wp.paidAt = wp.paidAt || ts;
    wp.repairOperator = triggerSource === 'OPS_REPAIR' ? (operatorName || '运营财务') : '';
    wp.repairTime = triggerSource === 'OPS_REPAIR' ? ts : '';

    var wlEntry = {
      wlNo: wlNo,
      agentId: wp.agentId || 'agent-hangzhou-approved-demo',
      agentName: wp.agentName || '杭州启航教育',
      bizType: '线上充值',
      direction: 'IN',
      amount: Number(Number(wp.amount || 0).toFixed(2)),
      relNo: wp.payOrderNo,
      bankSerial: wp.bankSerial || '',
      channelOrderNo: wp.channelOrderNo || '',
      operator: operatorName || wp.operator || '系统入账',
      createdAt: ts,
      remark: triggerSource === 'OPS_REPAIR' ? ('运营对账按原单补记（原支付单 ' + wp.payOrderNo + '）') : ('企业网银线上充值入账（' + wp.payOrderNo + '）')
    };
    fin.wlList.unshift(wlEntry);
    writeFinHub(fin);
    return { ok: true, wlNo: wlNo, wp: wp, wl: wlEntry };
  }

  /* ================= 6. 学校 <-> 小程序 实卡台账与回收重置双向同源 ================= */
  function markRecycleResetDoneInSharedStore(params) {
    // params: { schoolId, cardNos, recycleIds, resetBatchNo, operator, resetTime }
    var targetSchoolId = resolveCanonicalSchoolId(params.schoolId);
    var cardNoSet = {};
    (params.cardNos || []).forEach(function (no) { cardNoSet[String(no)] = true; });
    var rcyIdSet = {};
    (params.recycleIds || []).forEach(function (id) { if (id) rcyIdSet[String(id)] = true; });
    var ts = params.resetTime || nowStr();

    var logs = readJson(KEYS.MINI_RECYCLES, []);
    var logsChanged = false;
    if (Array.isArray(logs)) {
      logs.forEach(function (lg) {
        if (!lg) return;
        var lgSch = resolveCanonicalSchoolId(lg.schoolId || lg.school || lg.schoolName || '');
        if (targetSchoolId && lgSch && lgSch !== targetSchoolId) return;
        var hitId = lg.id && rcyIdSet[String(lg.id)];
        var hitCard = lg.cardNo && cardNoSet[String(lg.cardNo)] && !lg.resetDone && lg.resetStatus !== 'RESET_DONE';
        if (hitId || hitCard) {
          lg.resetDone = true;
          lg.resetStatus = 'RESET_DONE';
          lg.statusText = '学校已清点重置';
          lg.resetBatchNo = params.resetBatchNo || '';
          lg.resetOperator = params.operator || '学校管理员';
          lg.resetTime = ts;
          logsChanged = true;
        }
      });
      if (logsChanged) writeJson(KEYS.MINI_RECYCLES, logs);
    }

    [KEYS.MINI_CARDS, KEYS.MINI_CARDS_V2].forEach(function (ck) {
      var cards = readJson(ck, null);
      if (!Array.isArray(cards)) return;
      var cChanged = false;
      cards.forEach(function (c) {
        if (!c || !cardNoSet[String(c.cardNo)]) return;
        var cSch = resolveCanonicalSchoolId(c.schoolId || c.school || '');
        if (targetSchoolId && cSch && cSch !== targetSchoolId) return;
        c.cycleCount = (Number(c.cycleCount) || 1) + 1;
        c.status = 'unused';
        c.preVoidStatus = '';
        c.recycledPendingReset = false;
        c.lastResetTime = ts;
        cChanged = true;
      });
      if (cChanged) writeJson(ck, cards);
    });
  }

  global.ZXHMoralCrossHub = {
    __ver: 5,
    KEYS: KEYS,
    REFUND_TYPES_6: REFUND_TYPES_6,
    normalizeRefundType: normalizeRefundType,
    nowStr: nowStr,
    readJson: readJson,
    writeJson: writeJson,
    validateRawPositiveInt: validateRawPositiveInt,
    validateRawMoney: validateRawMoney,
    validateRawCoefficient: validateRawCoefficient,
    validateCoeffAgainstModels: validateCoeffAgainstModels,
    validateUploadFileBinary: validateUploadFileBinary,
    deriveMoralCardCoefficient: deriveMoralCardCoefficient,
    deriveDiscountPctFromCoeff: deriveDiscountPctFromCoeff,
    resolveAgentProfile: resolveAgentProfile,
    resolveCanonicalSchoolId: resolveCanonicalSchoolId,
    resolveSchoolOwnership: resolveSchoolOwnership,
    getMoralCatalogModels: getMoralCatalogModels,
    resolveChannelUnitPrice: resolveChannelUnitPrice,
    readMpHub: readMpHub,
    writeMpHub: writeMpHub,
    upsertSchoolMpToHub: upsertSchoolMpToHub,
    buildMpQuoteSnapshot: buildMpQuoteSnapshot,
    readFinHub: readFinHub,
    writeFinHub: writeFinHub,
    pushAgentAuditResultNotice: pushAgentAuditResultNotice,
    creditOnlineWpIdempotent: creditOnlineWpIdempotent,
    markRecycleResetDoneInSharedStore: markRecycleResetDoneInSharedStore
  };
})(typeof window !== 'undefined' ? window : globalThis);
