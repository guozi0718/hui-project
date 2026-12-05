// Use stable administrative codes along the full path; stored region text stays unchanged.
export function responsibleRegionKey(regions, value, depth) {
  const parts = Array.isArray(value) ? value : String(value || '').split(/[·\s]+/).filter(Boolean);
  if (parts.length !== depth || ![1, 2, 3].includes(depth)) return '';
  let nodes = regions.data, key = [];
  for (const part of parts) {
    const node = nodes?.find(item => item.name === part);
    if (!node) return '';
    key.push(node.code || node.name);
    nodes = node.children;
  }
  return key.join('/');
}

export function responsibleRegionState(regions, parts, depth, selected = []) {
  const key = responsibleRegionKey(regions, parts.slice(0, depth), depth);
  const complete = Boolean(key);
  const duplicate = complete && selected.some(value => responsibleRegionKey(regions, value, depth) === key);
  return { complete, duplicate, canAdd: complete && !duplicate };
}
