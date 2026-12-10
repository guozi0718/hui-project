// 新合同两端共用编号；旧编号和关联ID保留。
(() => {
  function generate() {
    const date = today().replaceAll('-', '');
    const models = window.ZxhBase?.models;
    const records = [...(models?.contract || []), ...(window.ZxhChannel?.S?.filings || [])];
    const used = new Set(records.flatMap(row => [row.id, row.code]));
    let suffix = crypto.getRandomValues(new Uint32Array(1))[0] % 100000000;
    for (let attempt = 0; attempt < 100000000; attempt++) {
      const code = 'CO' + date + String(suffix).padStart(8, '0');
      if (!used.has(code)) return code;
      suffix = (suffix + 1) % 100000000;
    }
    throw new Error('今日合同编号已用完，请稍后重试');
  }
  window.ZxhContractNumbers = { generate };
})();
