// 学校导入共用文本解析；XLSX 仅读取模板的 Sheet1 工作表。
export function parseDelimitedText(source) {
  const text = String(source).replace(/^\uFEFF/, '');
  const delimiter = text.split(/\r?\n/, 1)[0].includes('\t') ? '\t' : ',';
  const rows = []; let row = [], cell = '', quote = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (quote && text[i + 1] === '"') { cell += '"'; i++; } else quote = !quote; }
    else if (!quote && (c === delimiter || c === '\n' || c === '\r')) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (c !== delimiter) { if (row.some(x => x.trim())) rows.push(row); row = []; }
    } else cell += c;
  }
  row.push(cell); if (row.some(x => x.trim())) rows.push(row);
  if (quote) throw new Error('表格内容引号未闭合');
  return rows;
}
export async function readSchoolImportFile(file, excel) {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('只能上传xlsx文件');
  if (file.size > 10 * 1024 * 1024) throw new Error('文件大小不能超过10M');
  if (!excel) throw new Error('Excel 读取组件未加载，请刷新后重试');
  let book;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('invalid-xlsx');
    book = excel.read(bytes, {type:'array'});
  } catch { throw new Error('XLSX 文件无法读取，请使用下载的模板重新填写'); }
  if (!book.Sheets.Sheet1) throw new Error('缺少“Sheet1”工作表，请使用下载的模板');
  return excel.utils.sheet_to_csv(book.Sheets.Sheet1, {blankrows:false});
}
