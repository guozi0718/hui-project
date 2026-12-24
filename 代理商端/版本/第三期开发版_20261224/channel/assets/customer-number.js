// 新增客户统一编号，历史编号和关联ID保留。
(() => {
  function generate() {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const date = ['year', 'month', 'day'].map(type => parts.find(part => part.type === type).value).join('');
    const used = new Set((window.ZxhBase?.models.customer || []).map(row => row.id));
    let suffix = crypto.getRandomValues(new Uint32Array(1))[0] % 100000000;
    for (let attempt = 0; attempt < 100000000; attempt++) {
      const code = 'CU' + date + String(suffix).padStart(8, '0');
      if (!used.has(code)) return code;
      suffix = (suffix + 1) % 100000000;
    }
    throw new Error('今日客户编号已用完，请稍后重试');
  }
  window.ZxhCustomerNumbers = { generate };
})();
