/* 空控件按所属字段补齐提示，不修改选中值、查询条件或业务校验。 */
(() => {
  const selector = 'input,textarea,select';
  const clean = text => String(text || '').replace(/^[\s*＊]+|[：:\s]+$/g, '').trim();
  const generic = text => /^(?:请输入|请选择|请填写|请确认|全部[^（）()]*)?(?:[（(]选填[）)])?$/.test(String(text || '').trim());
  function labelFor(control) {
    const key = control.dataset.cf || control.dataset.field || control.closest('.combo-region')?.querySelector('select')?.dataset.field || '';
    if (control.closest('.ch-regions,.combo-region') || /^(?:r|region|pick)[012]$/.test(key) || /区域[012]$/.test(key)) {
      const index = key.match(/([012])$/)?.[1];
      if (index !== undefined) return ['省份', '城市', '区县'][index];
    }
    const label = control.closest('.fr,.fi,.contract-field')?.querySelector(':scope > label') || control.labels?.[0];
    if (label) {
      const copy = label.cloneNode(true);
      copy.querySelectorAll('.ch-field-help,.tip,button,input,select,textarea').forEach(el => el.remove());
      const text = clean(copy.textContent); if (text) return text;
    }
    const aria = clean(control.getAttribute('aria-label')); if (aria) return aria;
    const cell = control.closest('td'), table = cell?.closest('table');
    if (cell && table) return clean(table.querySelector('thead tr:last-child')?.children[cell.cellIndex]?.textContent);
    return /[\u4e00-\u9fff]/.test(key) ? clean(key) : '';
  }
  function apply(control) {
    if (control.tagName === 'INPUT' && /^(?:hidden|checkbox|radio|file|date|time|datetime-local|month|week|range|color|button|submit|reset|image)$/.test(control.type)) return;
    if (control.matches('.date-display-text,.date-range-text')) return;
    const label = labelFor(control); if (!label) return;
    if (control.tagName === 'SELECT') {
      const empty = [...control.options].find(option => option.value === '');
      if (empty && generic(empty.textContent)) {
        const next = '请选择' + label + (/选填/.test(empty.textContent) ? '（选填）' : '');
        if (empty.textContent !== next) empty.textContent = next;
      }
    } else if (generic(control.getAttribute('placeholder'))) {
      const choose = control.getAttribute('role') === 'combobox';
      control.setAttribute('placeholder', (choose ? '请选择' : '请输入') + label);
    }
  }
  function enhance(root) {
    if (root.nodeType === 1 && root.matches(selector)) apply(root);
    root.querySelectorAll?.(selector).forEach(apply);
  }
  new MutationObserver(records => records.forEach(record => {
    const select = record.target.nodeType === 1 && record.target.closest('select');
    if (select) apply(select);
    record.addedNodes.forEach(node => { if (node.nodeType === 1) enhance(node); });
  })).observe(document.body, { childList: true, subtree: true });
  enhance(document);
})();
