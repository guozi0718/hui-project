import { AGENT_PERMISSION_GROUPS, AGENT_PERMISSION_DEPENDENCIES } from './channel-rules/agent-permissions.js';
export function agentPermissionTree({ ids, available, attribute, readonly = false }) {
  const selected = new Set(ids), granted = available && new Set(available);
  const node = (name, control, children = '') => `<div class="permission-branch"><div class="node">${children ? `<button type="button" class="ar open" data-apt-toggle aria-expanded="true" aria-label="展开或收起${esc(name)}">›</button>` : '<span class="ar"></span>'}<label class="chk">${control}${esc(name)}</label></div>${children ? `<div class="kids open">${children}</div>` : ''}</div>`;
  const group = (name, children) => node(name, `<input type="checkbox" data-apt-group ${readonly ? 'disabled' : ''}>`, children);
  return AGENT_PERMISSION_GROUPS.map(([module, pages]) => group(module, pages.map(([page, leaves]) => group(page, leaves.map(([id, name]) => {
    const ungranted = Boolean(granted && !granted.has(id));
    const isChecked = (selected.has(id) || id === 'SCHOOL_VIEW') && !ungranted;
    const isDisabled = readonly || id === 'SCHOOL_VIEW' || ungranted;
    return node(name + (ungranted ? '（平台暂未开通）' : ''), `<input type="checkbox" ${attribute}="${id}" ${isChecked ? 'checked' : ''} ${isDisabled ? 'disabled' : ''}>`);
  }).join(''))).join(''))).join('');
}
export function updateAgentPermissionTree(root, attribute, target) {
  if (!root) return;
  if (target?.hasAttribute('data-apt-group')) for (const leaf of target.closest('.node').nextElementSibling.querySelectorAll(`[${attribute}]:not(:disabled)`)) leaf.checked = target.checked;
  const leaves = [...root.querySelectorAll(`[${attribute}]`)];
  if (target && !target.checked) {
    const removed = new Set(target.hasAttribute(attribute) ? [target.getAttribute(attribute)] : [...target.closest('.node').nextElementSibling.querySelectorAll(`[${attribute}]:not(:checked)`)].map(x => x.getAttribute(attribute))); 
    for (let n = 0; n < leaves.length; n++) for (const leaf of leaves) if (!leaf.disabled && removed.has(AGENT_PERMISSION_DEPENDENCIES[leaf.getAttribute(attribute)])) { leaf.checked = false; removed.add(leaf.getAttribute(attribute)); }
  }
  for (let n = 0; n < 3; n++) for (const leaf of leaves.filter(x => x.checked)) {
    const parent = leaves.find(x => x.getAttribute(attribute) === AGENT_PERMISSION_DEPENDENCIES[leaf.getAttribute(attribute)]);
    if (parent && !parent.disabled) parent.checked = true;
  }
  for (const group of [...root.querySelectorAll('[data-apt-group]')].reverse()) {
    const children = [...group.closest('.node').nextElementSibling.querySelectorAll(`[${attribute}]`)];
    group.checked = children.every(x => x.checked); group.indeterminate = !group.checked && children.some(x => x.checked);
    group.disabled ||= children.every(x => x.disabled);
  }
}
window.addEventListener('click', event => {
  const button = event.target.closest('[data-apt-toggle]'); if (!button) return;
  event.preventDefault(); const expanded = button.classList.toggle('open'); button.setAttribute('aria-expanded', String(expanded)); button.closest('.node').nextElementSibling.classList.toggle('open', expanded);
});
