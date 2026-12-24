/* 第二期专属增量补丁（仅作用于 admin-trade#stat 办理统计 及与批次订单共用的明细导出）：
 * 1. 生产中 / 已发货 / 已收货三个 Tab 列表统一仅展示「确认下单时间」列（不展示发货时间、收货时间列）
 * 2. 主筛选区末尾统一展示「下单时间」+ 时间范围组件（采用与运营指标自定义时间一致的双日期选择框 + 日历下拉组件；支持可选单日/区间、起止互锁防止开始日期晚于结束日期、全日期可选），与主「查询」「重置」联动
 * 3. 主列表与订单详情「退款张数」仅展示纯数字（去掉赠送/付费拆解）
 * 4. 生产中 / 已发货 / 已收货「明细导出」（办理统计、批次订单共用）联动学校账号「校徽活动配置 → 校徽办理信息 → 校徽编号」最新规则，生成并缓存与真实制作包一致的 .zip（含 {学校名称}.xlsx + 校徽1(1).pdf + 证件照/），
 *    已生成制作包点「下载」直接下载原制作包（不重生成），点「重新生成制作包」按最新规则重新生成；表格按固定年级(1-9)→班级编号升序稳定排列；
 *    进入批次后家长无法取消、但运营后台在收货前仍可取消/退款，明细导出（含首次导出与重新生成制作包）保持不剔除后台取消的数据记录。
 */
(() => {
  'use strict';

  const draftState = { making: { d1: '', d2: '' }, shipped: { d1: '', d2: '' }, recv: { d1: '', d2: '' } };
  const appliedState = { making: { d1: '', d2: '' }, shipped: { d1: '', d2: '' }, recv: { d1: '', d2: '' } };
  const PKG_CACHE = {}; // { [batchNo]: { at, rule, schoolName, packages: [{ style, styleFull, name, stus, mb, rows, orderCount }] } }

  const pad2 = n => String(n).padStart(2, '0');

  /* ---------- 1. 纯前端 ZIP + XLSX + 高清校徽排版 PDF + 证件照 JPG 生成器（零外部依赖） ---------- */
  const CRC_TBL = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TBL[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function buildZipBytes(files) {
    const enc = new TextEncoder();
    const parts = [], centrals = [];
    let offset = 0;
    for (const f of files) {
      const nameB = enc.encode(f.name);
      const dataB = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(dataB);
      const lh = new Uint8Array(30 + nameB.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, dataB.length, true); lv.setUint32(22, dataB.length, true);
      lv.setUint16(26, nameB.length, true);
      lh.set(nameB, 30);
      parts.push(lh, dataB);

      const ch = new Uint8Array(46 + nameB.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, dataB.length, true); cv.setUint32(24, dataB.length, true);
      cv.setUint16(28, nameB.length, true); cv.setUint32(42, offset, true);
      ch.set(nameB, 46);
      centrals.push(ch);
      offset += lh.length + dataB.length;
    }
    const cdSize = centrals.reduce((s, b) => s + b.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
    const total = offset + cdSize + 22;
    const out = new Uint8Array(total);
    let pos = 0;
    for (const p of [...parts, ...centrals, eocd]) { out.set(p, pos); pos += p.length; }
    return out;
  }
  const xmlEsc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function buildBatchXlsxBytes(schoolName, batchNo, orderCount, stus, prodNum, rows) {
    const cols = ['序号', '年级班级', '学生姓名', '校徽编号', '照片名字', '制作款式', '制作张数', 'EPC编号（十六进制）', '二维码地址'];
    const widths = [8, 12, 14, 18, 28, 24, 10, 22, 30];
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="10"/><name val="Microsoft YaHei"/></font><font><b/><sz val="12"/><name val="Microsoft YaHei"/></font><font><b/><sz val="10"/><name val="Microsoft YaHei"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F5FA"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD0D7E2"/></left><right style="thin"><color rgb="FFD0D7E2"/></right><top style="thin"><color rgb="FFD0D7E2"/></top><bottom style="thin"><color rgb="FFD0D7E2"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs></styleSheet>`;
    const cellStr = (r, cIdx, val, st) => `<c r="${String.fromCharCode(65 + cIdx)}${r}" s="${st}" t="inlineStr"><is><t>${xmlEsc(val)}</t></is></c>`;
    const cellNum = (r, cIdx, val, st) => `<c r="${String.fromCharCode(65 + cIdx)}${r}" s="${st}"><v>${Number(val)}</v></c>`;
    const r1 = `<row r="1" ht="26" customHeight="1">${cellStr(1, 0, `${schoolName}订单明细导出`, 1)}</row>`;
    const r2 = `<row r="2" ht="22" customHeight="1">${cellStr(2, 0, schoolName, 1)}</row>`;
    const r3 = `<row r="3" ht="22" customHeight="1">${cellStr(3, 0, `订单批次号:${batchNo} | 订单数量: ${orderCount}办理人数: ${stus} 制作张数: ${prodNum}`, 0)}</row>`;
    const r4 = `<row r="4" ht="24" customHeight="1">${cols.map((h, i) => cellStr(4, i, h, 2)).join('')}</row>`;
    const dataXml = rows.map((row, idx) => {
      const rNo = idx + 5;
      return `<row r="${rNo}" ht="22" customHeight="1">` +
        cellNum(rNo, 0, idx + 1, 3) +
        cellStr(rNo, 1, row.classCode, 3) +
        cellStr(rNo, 2, row.stu, 3) +
        cellStr(rNo, 3, row.badgeSn, 3) +
        cellStr(rNo, 4, row.photoName, 3) +
        cellStr(rNo, 5, row.styleFull, 3) +
        cellNum(rNo, 6, row.qty, 3) +
        cellStr(rNo, 7, row.epc, 3) +
        cellStr(rNo, 8, row.qrUrl, 3) +
      `</row>`;
    }).join('');
    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${r1}${r2}${r3}${r4}${dataXml}</sheetData><mergeCells count="3"><mergeCell ref="A1:I1"/><mergeCell ref="A2:I2"/><mergeCell ref="A3:I3"/></mergeCells></worksheet>`;
    return buildZipBytes([
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>` },
      { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: 'xl/styles.xml', data: stylesXml },
      { name: 'xl/worksheets/sheet1.xml', data: sheetXml },
    ]);
  }

  function dataUrlToBytes(dataUrl) {
    const b64 = dataUrl.split(',')[1] || '';
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function drawQrMatrix(ctx, x, y, size, seedStr) {
    const N = 21;
    const cell = size / N;
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    const nextBit = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = (h ^ (h >>> 13)) >>> 0; return h & 1; };
    const inFinder = (r, c, fr, fc) => r >= fr && r < fr + 7 && c >= fc && c < fc + 7;
    const finderOn = (r, c, fr, fc) => {
      const dr = r - fr, dc = c - fc;
      if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return true;
      if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return true;
      return false;
    };
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = '#111111';
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        let on = false;
        if (inFinder(r, c, 0, 0)) on = finderOn(r, c, 0, 0);
        else if (inFinder(r, c, 0, N - 7)) on = finderOn(r, c, 0, N - 7);
        else if (inFinder(r, c, N - 7, 0)) on = finderOn(r, c, N - 7, 0);
        else if (r === 7 && (c < 8 || c >= N - 8)) on = false;
        else if (c === 7 && (r < 8 || r >= N - 8)) on = false;
        else if (r === 6 || c === 6) on = ((r + c) % 2 === 0);
        else on = !!nextBit();
        if (on) ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }

  function drawPortraitCard(ctx, x, y, w, h, stuName) {
    ctx.save();
    const r = 12;
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    const pad = 5;
    const ix = x + pad, iy = y + pad, iw = w - pad * 2, ih = h - pad * 2;
    const bg = ctx.createLinearGradient(ix, iy, ix, iy + ih);
    bg.addColorStop(0, '#0f5ca8'); bg.addColorStop(1, '#2b86d9');
    ctx.fillStyle = bg;
    ctx.fillRect(ix, iy, iw, ih);

    // 简洁学生标准证件照剪影与姓氏标识
    const cx = ix + iw / 2;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.ellipse(cx, iy + ih * 1.02, iw * 0.42, ih * 0.32, 0, Math.PI, 0, false);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(cx - iw * 0.14, iy + ih * 0.72);
    ctx.lineTo(cx, iy + ih * 0.86);
    ctx.lineTo(cx + iw * 0.14, iy + ih * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde2c4';
    ctx.beginPath();
    ctx.arc(cx, iy + ih * 0.44, iw * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(cx, iy + ih * 0.40, iw * 0.245, Math.PI * 1.08, Math.PI * 1.92);
    ctx.fill();
    ctx.restore();
  }

  function buildStudentPhotoJpg(stuName) {
    try {
      const cv = document.createElement('canvas');
      cv.width = 240; cv.height = 320;
      const ctx = cv.getContext('2d');
      drawPortraitCard(ctx, 0, 0, 240, 320, stuName);
      return dataUrlToBytes(cv.toDataURL('image/jpeg', 0.9));
    } catch {
      return TINY_JPG;
    }
  }

  /* 对齐用户上传制作包中的 校徽1(1).pdf 视觉版式（1276×500 横版校徽：左侧蓝底证件照、右上校徽校名、中下学生姓名+最新校徽编号、右下二维码） */
  function renderBadgeCardJpgBytes(schoolName, row, rule) {
    const W = 1276, H = 500;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // 左侧几何蓝底条带
    const stripW = 266;
    const g = ctx.createLinearGradient(0, 0, stripW, H);
    g.addColorStop(0, '#0ea5e9'); g.addColorStop(0.55, '#0284c7'); g.addColorStop(1, '#38bdf8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, stripW, H);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, stripW, H); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.moveTo(-40, 120); ctx.lineTo(180, -30); ctx.lineTo(290, 90); ctx.lineTo(60, 250); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.moveTo(40, 420); ctx.lineTo(240, 260); ctx.lineTo(320, 370); ctx.lineTo(140, 520); ctx.closePath(); ctx.fill();
    ctx.restore();

    // 学生证件照框
    drawPortraitCard(ctx, 80, 88, 244, 334, row.stu);

    // 学校徽标圆章 + 学校名称
    const crestX = 468, crestY = 136, crestR = 48;
    ctx.strokeStyle = '#1570a6'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(crestX, crestY, crestR, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#65b741'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(crestX, crestY, crestR - 7, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(crestX, crestY - 4, 15, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#1570a6';
    ctx.fillRect(crestX - 20, crestY + 4, 40, 12);

    ctx.fillStyle = '#0f6ca8';
    ctx.font = '600 56px "STSong","SimSun","Songti SC","Microsoft YaHei",serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(schoolName, 544, 122);

    ctx.fillStyle = '#1570a6';
    ctx.font = '500 20px "Times New Roman","Microsoft YaHei",serif';
    ctx.fillText('SMART CAMPUS STUDENT BADGE', 546, 174);

    // 学生姓名
    ctx.fillStyle = '#0a0a0a';
    ctx.font = '600 84px "Microsoft YaHei","PingFang SC",sans-serif';
    ctx.fillText(row.stu || '学生', 420, 278);

    // 最新校徽编号（严格取自学校账号「校徽活动配置 → 校徽编号」最新规则；未启用校徽编号时不展示；超长组合自动缩放避免触碰右侧二维码）
    if (rule.enabled !== false && row.badgeSn && row.badgeSn !== '—' && row.badgeSn !== '--') {
      ctx.fillStyle = '#111111';
      let fSize = 50;
      ctx.font = `500 ${fSize}px "Microsoft YaHei","PingFang SC",sans-serif`;
      const maxW = 544;
      const measured = ctx.measureText(row.badgeSn).width;
      if (measured > maxW && measured > 0) {
        fSize = Math.max(28, Math.floor(fSize * (maxW / measured)));
        ctx.font = `500 ${fSize}px "Microsoft YaHei","PingFang SC",sans-serif`;
      }
      ctx.fillText(row.badgeSn, 420, 386);
    }

    // 右下角德育二维码
    drawQrMatrix(ctx, 988, 224, 174, row.qrUrl || row.epc || row.badgeSn || 'ZXH');

    return dataUrlToBytes(cv.toDataURL('image/jpeg', 0.92));
  }

  /* 生成标准多页 PDF 1.4（每枚校徽一页，嵌入高清 DCTDecode JPEG，中文校名/姓名/最新校徽编号在任何 PDF 阅读器中 100% 清晰无乱码） */
  function buildBadgeStylePdfBytes(schoolName, rule, rows) {
    const list = (rows && rows.length ? rows : [{ stu: '王小明', badgeSn: '2026级1班', qrUrl: 'https://s.ygzykj.com/s/demo' }]);
    const pageW = 638, pageH = 250; // 物理横版比例与 校徽1(1).pdf 完全一致 (1276:500)
    const imgW = 1276, imgH = 500;
    const chunks = [];
    let byteLen = 0;
    const enc = new TextEncoder();
    const pushStr = s => { const b = enc.encode(s); chunks.push(b); byteLen += b.length; };
    const pushBytes = b => { chunks.push(b); byteLen += b.length; };

    pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const offsets = [0]; // 1-based object offsets
    const pageObjIds = [];

    // Obj 1: Catalog, Obj 2: Pages (placeholder written after pages)
    // Reserve IDs: 1 = Catalog, 2 = Pages; each page k uses 3 objs: pageId, contentId, imgId
    const totalPages = list.length;
    const firstPageObjId = 3;

    offsets[1] = byteLen;
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    for (let i = 0; i < totalPages; i++) {
      const pId = firstPageObjId + i * 3;
      const cId = pId + 1;
      const xId = pId + 2;
      pageObjIds.push(pId);

      const jpg = renderBadgeCardJpgBytes(schoolName, list[i], rule);
      const contentStr = `q ${pageW} 0 0 ${pageH} 0 0 cm /Im0 Do Q`;

      offsets[pId] = byteLen;
      pushStr(`${pId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${xId} 0 R >> >> /Contents ${cId} 0 R >>\nendobj\n`);

      offsets[cId] = byteLen;
      pushStr(`${cId} 0 obj\n<< /Length ${contentStr.length} >>\nstream\n${contentStr}\nendstream\nendobj\n`);

      offsets[xId] = byteLen;
      pushStr(`${xId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
      pushBytes(jpg);
      pushStr('\nendstream\nendobj\n');
    }

    offsets[2] = byteLen;
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map(id => `${id} 0 R`).join(' ')}] /Count ${totalPages} >>\nendobj\n`);

    const maxObjId = firstPageObjId + totalPages * 3 - 1;
    const xrefOffset = byteLen;
    pushStr(`xref\n0 ${maxObjId + 1}\n0000000000 65535 f \n`);
    for (let id = 1; id <= maxObjId; id++) {
      pushStr(String(offsets[id]).padStart(10, '0') + ' 00000 n \n');
    }
    pushStr(`trailer\n<< /Size ${maxObjId + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

    const out = new Uint8Array(byteLen);
    let pos = 0;
    for (const c of chunks) { out.set(c, pos); pos += c.length; }
    return out;
  }

  const TINY_JPG = new Uint8Array([
    0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
    0x00, 0x01, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43, 0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08,
    0x07, 0x07, 0x07, 0x09, 0x09, 0x08, 0x0A, 0x0C, 0x14, 0x0D, 0x0C, 0x0B, 0x0B, 0x0C, 0x19, 0x12,
    0x13, 0x0F, 0x14, 0x1D, 0x1A, 0x1F, 0x1E, 0x1D, 0x1A, 0x1C, 0x1C, 0x20, 0x24, 0x2E, 0x27, 0x20,
    0x22, 0x2C, 0x23, 0x1C, 0x1C, 0x28, 0x37, 0x29, 0x2C, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1F, 0x27,
    0x39, 0x3D, 0x38, 0x32, 0x3C, 0x2E, 0x33, 0x34, 0x32, 0xFF, 0xC0, 0x00, 0x0B, 0x08, 0x00, 0x01,
    0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xFF, 0xC4, 0x00, 0x1F, 0x00, 0x00, 0x01, 0x05, 0x01, 0x01,
    0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04,
    0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B, 0xFF, 0xDA, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3F,
    0x00, 0xFB, 0xD5, 0xFF, 0xD9
  ]);

  /* ---------- 2. 联动学校账号「校徽活动配置」的校徽编号规则（含学段/学级/班级编号/年级名称/班级名称） + 固定年级 & 班级编号升序 ---------- */
  function readLatestBadgeRule(schoolName) {
    const fallback = { enabled: true, parts: ['学级', '班级名称'], stageFormat: '学段带括号', entryFormat: '4位+级', ruleText: '入学级（4位+级）+班级名称', grades: '全部年级' };
    try {
      const store = JSON.parse(localStorage.getItem('zxh_badge_number_rules_v1') || '{}');
      return (schoolName && store[schoolName]) || store._latest || fallback;
    } catch {
      return fallback;
    }
  }

  function parseGradeAndClass(cls) {
    const s = String(cls || '').trim();
    const gMap = {
      '高一': 10, '高二': 11, '高三': 12,
      '初一': 7, '初二': 8, '初三': 9,
      '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9,
    };
    let gradeNo = 99, gradeName = s, stage = '小学';
    for (const [k, v] of Object.entries(gMap)) {
      if (s.startsWith(k)) {
        gradeNo = v;
        if (v >= 10) {
          stage = '高中';
          gradeName = ['高一', '高二', '高三'][v - 10];
        } else if (k.startsWith('初') || v >= 7) {
          stage = '初中';
          gradeName = k.startsWith('初') ? k : (['七', '八', '九'][v - 7] + '年级');
        } else {
          stage = '小学';
          gradeName = ['一', '二', '三', '四', '五', '六'][v - 1] + '年级';
        }
        break;
      }
    }
    const cm = s.match(/[（(](\d+)[)）]/) || s.match(/(\d+)\s*班/) || s.match(/(\d+)/);
    const classNo = cm ? parseInt(cm[1], 10) : 99;
    return { gradeNo, gradeName, stage, classNo, classCode: gradeNo <= 12 ? `${gradeNo}-${classNo}` : s };
  }

  function formatBadgeSn(rule, gc) {
    if (rule.enabled === false) return '--';
    const stageVal = gc.stage || '小学';
    const entryYear = gc.gradeNo >= 10
      ? String(2027 - (gc.gradeNo - 9))
      : String(2027 - Math.min(9, Math.max(1, gc.gradeNo)));
    const map = {
      '学段': (rule.stageFormat || '学段带括号') === '学段不带括号' ? stageVal : `（${stageVal}）`,
      '学级': rule.entryFormat === '4位' ? entryYear : `${entryYear}级`,
      '班级编号': pad2(gc.classNo),
      '年级名称': gc.gradeName,
      '班级名称': `${gc.classNo}班`,
    };
    return (rule.parts || ['学级', '班级名称']).map(p => map[p] || '').join('') || `${entryYear}级${gc.classNo}班`;
  }

  /* 生成批次制作包快照（办理统计、批次订单所有状态的「明细导出」与「重新生成制作包」统一共用）：
   * 此时订单已确认下单成批，家长无法取消，但运营后台在收货前仍可取消/退款；
   * 明细导出保持包含本批次全部记录（含后台取消/已退款的记录与校徽），不剔除后台取消的数据记录。
   */
  function isBatchExportOrderIncluded(o, batchNo) {
    if (!o || o.batch !== batchNo) return false;
    if (o.status === '待支付' || o.cancelType === '支付超时自动取消' || o.cancelType === '家长自主取消') return false;
    return true;
  }

  function buildBatchPackageSnapshot(batchNo) {
    const orders = (typeof ORDERS !== 'undefined' ? ORDERS.filter(o => isBatchExportOrderIncluded(o, batchNo)) : []).slice().sort((a, b) => {
      const ga = parseGradeAndClass(a.cls), gb = parseGradeAndClass(b.cls);
      return (ga.gradeNo - gb.gradeNo) || (ga.classNo - gb.classNo) || String(a.no || '').localeCompare(String(b.no || ''));
    });
    const schoolName = (typeof stSchool === 'function' ? stSchool((orders[0] || {}).sc).name : '') || (orders[0] || {}).sc || '演示学校';
    const rule = readLatestBadgeRule(schoolName);
    const byStyle = {};
    orders.forEach(o => {
      const gc = parseGradeAndClass(o.cls);
      const badgeSn = formatBadgeSn(rule, gc);
      const styleFull = `【${o.style}】智能校徽`;
      const items = o.items || [];
      items.forEach((it, idx) => {
        (byStyle[o.style] = byStyle[o.style] || []).push({
          o, it, idx,
          classCode: gc.classCode,
          stu: o.stu,
          badgeSn,
          photoName: `${o.stu}_${o.no}.jpg`,
          styleFull,
          qty: 1,
          epc: it.epc || '--',
          qrUrl: typeof qrUrl === 'function' ? qrUrl(it.bg) : `https://s.ygzykj.com/s/${it.bg}`,
        });
      });
    });
    const packages = Object.keys(byStyle).map(st => {
      const rows = byStyle[st];
      const stus = new Set(rows.map(r => r.stu)).size;
      const orderCount = new Set(rows.map(r => r.o.no)).size;
      return {
        style: st,
        styleFull: `【${st}】智能校徽`,
        rows,
        stus,
        orderCount,
        mb: (stus * 0.893).toFixed(2),
        name: `${batchNo}_【${st}】智能校徽_完整字段版.zip`,
      };
    });
    return { at: new Date(), schoolName, rule: { ...rule, parts: [...(rule.parts || [])] }, packages };
  }

  /* ---------- 3. 下单时间筛选组件（对齐运营指标自定义时间 & 订单详情的双框日历选择器） ---------- */
  function injectStyle() {
    if (document.getElementById('p2-st-style')) return;
    const st = document.createElement('style');
    st.id = 'p2-st-style';
    st.textContent =
      '#cf-form.p2-has-time .cf-acts{grid-column:1/-1;justify-content:flex-end}' +
      '#p2-st-timef .p2-cd-dt{max-width:308px}' +
      '#p2-st-timef .p2-dt-sep{color:#86909c;font-size:12px;flex:none}';
    document.head.appendChild(st);
  }

  function syncTimeBounds() {
    const d1 = document.getElementById('p2-st-d1');
    const d2 = document.getElementById('p2-st-d2');
    if (!d1 || !d2) return;
    if (d1.value) d2.dataset.dtpMin = d1.value; else delete d2.dataset.dtpMin;
    if (d2.value) d1.dataset.dtpMax = d2.value; else delete d1.dataset.dtpMax;
  }

  function ensureInlineTimeFilter() {
    injectStyle();
    const cfForm = document.getElementById('cf-form');
    if (!cfForm) return;
    const acts = cfForm.querySelector('.cf-acts');
    let field = document.getElementById('p2-st-timef');
    const tab = typeof ST !== 'undefined' ? ST.tab : '';
    const isBatch = tab === 'making' || tab === 'shipped' || tab === 'recv';

    document.getElementById('p2-st-timebar')?.remove();

    if (!isBatch) {
      cfForm.classList.remove('p2-has-time');
      if (field) field.style.display = 'none';
      return;
    }

    cfForm.classList.add('p2-has-time');
    if (!field) {
      field = document.createElement('div');
      field.id = 'p2-st-timef';
      field.className = 'su-f su-span2';
      field.innerHTML =
        '<label>下单时间</label>' +
        '<div class="cd-dt p2-cd-dt">' +
          '<input type="date" id="p2-st-d1" aria-label="下单时间：开始日期" placeholder="开始日期">' +
          '<span class="p2-dt-sep">至</span>' +
          '<input type="date" id="p2-st-d2" aria-label="下单时间：结束日期" placeholder="结束日期">' +
        '</div>';
      if (acts) cfForm.insertBefore(field, acts);
      else cfForm.appendChild(field);
      if (window.DTP && typeof window.DTP.scan === 'function') window.DTP.scan(field);

      const d1 = document.getElementById('p2-st-d1');
      const d2 = document.getElementById('p2-st-d2');
      const onDateChange = () => {
        const curTab = typeof ST !== 'undefined' ? ST.tab : '';
        if (!draftState[curTab]) return;
        draftState[curTab].d1 = d1.value || '';
        draftState[curTab].d2 = d2.value || '';
        syncTimeBounds();
      };
      d1.addEventListener('change', onDateChange);
      d2.addEventListener('change', onDateChange);
    }
    field.style.display = '';

    const cur = draftState[tab] || { d1: '', d2: '' };
    const d1 = document.getElementById('p2-st-d1');
    const d2 = document.getElementById('p2-st-d2');
    if (d1 && d1.value !== cur.d1) d1.value = cur.d1;
    if (d2 && d2.value !== cur.d2) d2.value = cur.d2;
    syncTimeBounds();
  }

  function batchConfirmTime(batchNo) {
    if (window.__P2_BATCH_CONFIRM_TS && window.__P2_BATCH_CONFIRM_TS[batchNo] && window.__P2_BATCH_CONFIRM_TS[batchNo].display) {
      return window.__P2_BATCH_CONFIRM_TS[batchNo].display;
    }
    if (typeof ORDERS === 'undefined') return '';
    const vals = ORDERS.filter(o => o.batch === batchNo)
      .map(o => o.prodAt ? (typeof fullTs === 'function' ? fullTs(o.prodAt, o.no) : String(o.prodAt)) : '')
      .filter(Boolean).sort();
    return vals.length ? vals[0] : '';
  }

  function enhanceBatchTableHeader() {
    const tab = typeof ST !== 'undefined' ? ST.tab : '';
    const isBatch = tab === 'making' || tab === 'shipped' || tab === 'recv';
    ensureInlineTimeFilter();
    if (!isBatch) return;
    const thTr = document.querySelector('#st-th tr');
    if (!thTr) return;
    [...thTr.children].forEach(th => {
      if (/确认下单时间|发货时间|收货时间/.test(th.textContent)) th.textContent = '确认下单时间';
    });
  }

  /* ---------- 4. 覆盖 openPkg / pkgRegen / pkgDown ---------- */
  function renderPkgModal(b) {
    const snap = PKG_CACHE[b];
    if (!snap) return;
    const ps = snap.packages;
    const stus = ps.reduce((a, p) => a + p.stus, 0);
    const mb = ps.reduce((a, p) => a + Number(p.mb), 0).toFixed(2);
    const exp = new Date(snap.at.getTime() + 7 * 86400000);
    const ruleLabel = snap.rule.enabled === false ? '未启用校徽编号' : (snap.rule.ruleText || (snap.rule.parts || []).join('+'));
    const tsFn = typeof pkgTs === 'function' ? pkgTs : d => d.toISOString().slice(0, 16).replace('T', ' ');

    document.getElementById('mpk-bd').innerHTML =
      `<div class="pk-sub">${snap.schoolName} · <span class="mono">${b}</span></div>` +
      `<div class="pk-ok"><i class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i><div><b>本批次制作包已生成</b><span>文件保留至 ${tsFn(exp)}；当前已锁定校徽编号规则：<strong style="font-weight:600;color:var(--color-text-primary)">${ruleLabel}</strong></span></div></div>` +
      `<div class="pk-hd">制作包<span>办理人数 ${stus} 人 · 文件大小 ${mb} MB</span></div>` +
      `<div class="pk-tb"><table class="un-table"><thead><tr><th style="text-align:left">制作包名称</th><th>办理人数</th><th>文件大小</th><th>操作</th></tr></thead><tbody>` +
      (ps.length
        ? ps.map((p, i) => `<tr><td style="text-align:left">${p.name}</td><td style="white-space:nowrap">${p.stus} 人</td><td style="white-space:nowrap">${p.mb} MB</td><td><button class="btn sm" onclick="pkgDown('${b}',${i})">下载</button></td></tr>`).join('')
        : '<tr><td colspan="4" class="empty">本批次暂无校徽</td></tr>') +
      `</tbody></table></div>`;
    document.getElementById('mpk-ft').innerHTML =
      `<button class="btn" onclick="pkgRegen('${b}')"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:6px"><path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 20v-4h-4"/></svg>重新生成制作包</button><button class="btn" onclick="closeModal()">关闭</button>`;
    if (typeof ov === 'function') ov(true);
    document.getElementById('m-pkg').classList.add('show');
  }

  /* 为各订单批次补充多年级、多班级演示订单数据（保持列表、订单详情、制作包 Excel/PDF 完全同源一致），并为「已发货」补充多批次以直观呈现状态内确认下单时间倒序 */
  function seedMultiGradeBatchOrders() {
    if (typeof ORDERS === 'undefined' || ORDERS.__p2SeededMulti) return;
    ORDERS.__p2SeededMulti = true;

    // 为「已发货」补充 2 个在途批次（使「已发货」拥有 3 个不同确认下单时间的批次，直观展示状态内按确认下单时间最新在上、最老在下的倒序排列）
    if (typeof SHIPMENTS !== 'undefined' && typeof fhNo === 'function' && typeof agoMD === 'function') {
      const extraShipped = [
        {
          lg: 'LG2026080800311', carrier: '顺丰速运', tn: 'SF1628394051283',
          sc: '城南外国语', needPhoto: true, vec: 'VF-CN02-BOY-v2',
          batch: fhNo(agoMD(7), '51930482'), prodAt: agoMD(7, '14:30'), shipAt: agoMD(1, '16:15'), payAt: agoMD(9, '19:20'),
          stu: '顾泽宇', cls: '二(1)班', parent: '顾建民', no: 'SS2026080841920311',
        },
        {
          lg: 'LG2026080600312', carrier: '京东物流', tn: 'JDVA29384756102',
          sc: '运河实验学校', needPhoto: false, vec: 'VF-YH05-GIRL-v1',
          batch: fhNo(agoMD(9), '64829105'), prodAt: agoMD(9, '10:20'), shipAt: agoMD(2, '11:40'), payAt: agoMD(11, '18:10'),
          stu: '沈语嫣', cls: '一(2)班', parent: '沈志强', no: 'SS2026080641920312',
        },
      ];
      extraShipped.forEach((es, idx) => {
        if (!SHIPMENTS[es.lg]) {
          SHIPMENTS[es.lg] = {
            carrier: es.carrier,
            tn: es.tn,
            st: '已发出',
            tracks: [
              [es.shipAt, '在途', `快件已发往【${es.sc}】所在派送网点`, '转运中心'],
              [es.shipAt, '揽收', `${es.carrier}已揽收（批次装箱 · 按班分装）`, '生产基地'],
            ],
          };
        }
        if (!ORDERS.some(o => o.no === es.no)) {
          const agKey = typeof AGENTS !== 'undefined' ? (Object.keys(AGENTS).find(k => AGENTS[k].schools.includes(es.sc)) || '') : '';
          ORDERS.push({
            no: es.no, sc: es.sc, ag: agKey, share: agKey ? 1000 : undefined,
            stu: es.stu, cls: es.cls, parent: es.parent,
            claim: '已认领', src: '名册带出', style: idx === 0 ? '男生款' : '女生款', qty: 1,
            needPhoto: es.needPhoto, photo: es.needPhoto ? ('PH-' + es.no.slice(-6)) : '', vec: es.vec,
            unit: 1500, total: 1500, disc: 0, due: 1500, paid: 1500,
            payNo: 'PM' + es.no.slice(2), payAt: es.payAt, deadline: es.payAt,
            status: '已寄出', batch: es.batch, prodAt: es.prodAt, shipNo: es.lg, shipAt: es.shipAt,
            items: [{ bg: '202687000000000010' + (idx + 1), free: false, unit: 1500, epc: '8D3F1A90C4B2001' + (idx + 1), st: '随主单推进', vAt: '', rf: '' }],
            refunds: [],
            flow: [
              [es.shipAt, '已寄出', `物流单 ${es.lg}（批次寄校）`, ''],
              [es.prodAt, '提交生产', `批次 ${es.batch}`, ''],
              [es.payAt, '支付成功', '实付 ¥15.00', ''],
              [es.payAt, '提交办理', '', ''],
            ],
          });
        }
      });
    }
    const STU_POOL = [
      ['林子涵', '林建宏'], ['王宇轩', '王志强'], ['张欣怡', '张明辉'], ['刘浩然', '刘伟东'],
      ['陈雨桐', '陈国梁'], ['杨思远', '杨海峰'], ['赵佳琪', '赵文博'], ['周俊杰', '周晓峰'],
      ['吴诗涵', '吴敏华'], ['徐博文', '徐立军'], ['孙明轩', '孙庆国'], ['胡紫涵', '胡振华'],
      ['朱子睿', '朱永强'], ['高可欣', '高卫国'], ['何亦辰', '何志远'], ['郭婉清', '郭建平'],
    ];
    const CLASS_TEMPLATES = [
      '一(1)班', '一(2)班', '一(3)班',
      '二(1)班', '二(2)班',
      '三(1)班', '三(2)班', '三(3)班',
      '四(1)班', '四(2)班',
      '五(1)班', '五(2)班',
      '六(1)班', '六(2)班',
    ];
    const byBatch = {};
    ORDERS.forEach(o => { if (o.batch) (byBatch[o.batch] = byBatch[o.batch] || []).push(o); });
    let seq = 1;
    Object.keys(byBatch).forEach((b, bIdx) => {
      const baseOrders = byBatch[b];
      if (!baseOrders.length || baseOrders.length >= 10) return;
      const tpl = baseOrders[0];
      const targetAdd = 10 - baseOrders.length; // 补齐至每批次 10 单（覆盖 5~6 个年级、8~10 个不同班级）
      for (let k = 0; k < targetAdd; k++) {
        const cls = CLASS_TEMPLATES[(bIdx * 3 + k * 2) % CLASS_TEMPLATES.length];
        const [stu, parent] = STU_POOL[(bIdx * 5 + k) % STU_POOL.length];
        if (baseOrders.some(x => x.stu === stu && x.cls === cls)) continue;
        const no = 'SS202608' + String(1500000000 + bIdx * 100 + k * 7 + (seq++)).slice(-10);
        const isTwo = (k % 3 === 0);
        const firstFree = (k % 2 === 0);
        const epcHex = n => n.toString(16).toUpperCase().padStart(16, '0');
        const epcBase = 0x2A4F8C1000000000 + bIdx * 0x1000 + k * 4;
        const bgBase = '202688' + String(1000000000000 + bIdx * 1000 + k * 10).slice(-13);
        const isOpsCancelledInBatch = (typeof BATCH_NO !== 'undefined' && b === BATCH_NO.cn1 && k === 1);
        const itemSt = isOpsCancelledInBatch ? '已退款' : (tpl.status === '已完成' ? '已启用' : '随主单推进');
        const items = [
          { bg: bgBase, free: isOpsCancelledInBatch ? false : firstFree, unit: 1500, epc: epcHex(epcBase + 1), st: itemSt, vAt: itemSt === '已启用' ? (tpl.rcptAt || tpl.arrAt || tpl.prodAt) : '', rf: '' },
        ];
        if (isTwo && !isOpsCancelledInBatch) {
          items.push({ bg: bgBase.slice(0, -1) + '2', free: false, unit: 1500, epc: epcHex(epcBase + 2), st: itemSt, vAt: itemSt === '已启用' ? (tpl.rcptAt || tpl.arrAt || tpl.prodAt) : '', rf: '' });
        }
        const paidCnt = items.filter(x => !x.free).length;
        const due = paidCnt * 1500;
        ORDERS.push({
          no,
          sc: tpl.sc,
          stu,
          cls,
          parent,
          claim: '已认领',
          src: '名册带出',
          style: tpl.style || (k % 2 === 0 ? '男生款' : '女生款'),
          qty: items.length,
          needPhoto: tpl.needPhoto !== false,
          photo: tpl.needPhoto !== false ? ('PH-' + no.slice(-6)) : '',
          vec: tpl.vec || 'VF-STD-v2',
          unit: 1500,
          total: items.length * 1500,
          disc: (items.length - paidCnt) * 1500,
          due,
          paid: due,
          payNo: due > 0 ? ('PM' + no.slice(2)) : '',
          payAt: tpl.payAt || tpl.prodAt,
          deadline: tpl.deadline || tpl.prodAt,
          status: isOpsCancelledInBatch ? '已取消' : (tpl.status === '已取消' ? '生产中' : tpl.status),
          cancelType: isOpsCancelledInBatch ? '运管全额退款关单' : undefined,
          cancelAt: isOpsCancelledInBatch ? tpl.prodAt : undefined,
          batch: b,
          prodAt: tpl.prodAt,
          shipNo: tpl.shipNo || '',
          shipAt: tpl.shipAt || '',
          arrAt: tpl.arrAt || '',
          rcptAt: tpl.rcptAt || '',
          rcptType: tpl.rcptType || '',
          items,
          refunds: [],
          flow: isOpsCancelledInBatch
            ? [[tpl.prodAt, '已取消', '全部商品退款成功 · 办理记录转已取消（运管全额退款关单）', 'gray'], [tpl.prodAt, '提交生产', '批次 ' + b, ''], [tpl.payAt || tpl.prodAt, '提交办理', '', '']]
            : (tpl.flow ? tpl.flow.map(f => [...f]) : [[tpl.prodAt, '提交生产', '批次 ' + b, '']]),
        });
      }
    });
  }

  function orderSubmitTimeForPool(o) {
    if (!o) return '';
    const fl = o.flow || [];
    const subRow = [...fl].reverse().find(f => f[1] === '提交办理') || fl[fl.length - 1];
    const raw = subRow ? subRow[0] : (o.payAt || o.prodAt || '');
    return typeof fullTs === 'function' ? fullTs(raw, o.no) : String(raw || '');
  }

  function latestPoolSubmitTime(orders) {
    const ts = (orders || []).map(orderSubmitTimeForPool).filter(Boolean).sort();
    return ts.length ? ts[ts.length - 1] : '';
  }

  function hook() {
    seedMultiGradeBatchOrders();
    // 第二期支持运营后台在收货前（待确认 / 待生产 / 生产中 / 已寄出）对 0 元免费单执行代取消；若该单已进入批次（生产中 / 已寄出），取消后仍保留在所属批次及明细导出制作包中不剔除
    if (typeof window.canCancel === 'function' && !window.canCancel.__p2Patched) {
      window.canCancel = function (o) {
        return !!o && o.paid <= 0 && ['待确认', '待生产', '生产中', '已寄出'].includes(o.status);
      };
      window.canCancel.__p2Patched = true;
    }
    if (typeof window.cancelDo === 'function' && !window.cancelDo.__p2Patched) {
      const origCancelDo = window.cancelDo;
      window.cancelDo = function () {
        const target = typeof clOrder !== 'undefined' ? clOrder : null;
        const wasBatched = !!(target && target.batch);
        const res = origCancelDo.apply(this, arguments);
        if (wasBatched && target && target.status === '已取消') {
          (target.items || []).forEach(it => { it.st = '已退款'; });
          if (typeof rerenderAll === 'function') rerenderAll();
        }
        return res;
      };
      window.cancelDo.__p2Patched = true;
    }
    // 统一生产中 / 已发货 / 已收货三个批次页签的时间数据源为「确认下单时间」，并接入「下单时间」筛选（页签计数、分页、空态原生同步）
    if (typeof window.stBatches === 'function' && !window.stBatches.__p2Patched) {
      const origBatches = window.stBatches;
      window.stBatches = function () {
        const list = origBatches.apply(this, arguments);
        const tab = typeof ST !== 'undefined' ? ST.tab : '';
        if (tab === 'making' || tab === 'shipped' || tab === 'recv') {
          list.forEach(b => {
            const ct = batchConfirmTime(b.no);
            if (ct) b.t = ct;
          });
        }
        return list;
      };
      window.stBatches.__p2Patched = true;
    }

    if (typeof window.stRows === 'function' && !window.stRows.__p2Patched) {
      const origRows = window.stRows;
      window.stRows = function () {
        const rows = origRows.apply(this, arguments);
        const tab = typeof ST !== 'undefined' ? ST.tab : '';
        // 待确认、待生产两个分页签同步按「该预订单池内最新一笔有效订单的提交时间」逆序排序（最新时间在上，最老时间在下）
        if (tab === 'cfm' || tab === 'prod') {
          return rows.slice().sort((a, b) => {
            const ta = latestPoolSubmitTime(a.orders);
            const tb = latestPoolSubmitTime(b.orders);
            if (ta !== tb) return ta < tb ? 1 : -1;
            return String(a.code || a.s?.name || '').localeCompare(String(b.code || b.s?.name || ''), 'zh-CN');
          });
        }
        if (tab === 'making' || tab === 'shipped' || tab === 'recv') {
          const cur = appliedState[tab];
          const filtered = (cur && (cur.d1 || cur.d2))
            ? rows.filter(b => {
                const day = String(b.t || '').slice(0, 10);
                return (!cur.d1 || (day && day >= cur.d1)) && (!cur.d2 || (day && day <= cur.d2));
              })
            : rows.slice();
          // 生产中、已发货、已收货三个分页签统一按批次「确认下单时间」倒序排序（最新时间在上，最老时间在下）
          return filtered.sort((x, y) => {
            const tx = (window.__P2_BATCH_CONFIRM_TS && window.__P2_BATCH_CONFIRM_TS[x.no]?.exact) || x.t || '';
            const ty = (window.__P2_BATCH_CONFIRM_TS && window.__P2_BATCH_CONFIRM_TS[y.no]?.exact) || y.t || '';
            if (tx !== ty) return tx < ty ? 1 : -1;
            return x.no < y.no ? 1 : x.no > y.no ? -1 : 0;
          });
        }
        return rows;
      };
      window.stRows.__p2Patched = true;
    }

    if (typeof window.cfQuery === 'function' && !window.cfQuery.__p2Patched) {
      const origQ = window.cfQuery;
      window.cfQuery = function () {
        const tab = typeof ST !== 'undefined' ? ST.tab : '';
        if (draftState[tab]) {
          const d = draftState[tab];
          if (d.d1 && d.d2 && d.d1 > d.d2) { if (typeof toast === 'function') toast('开始日期不能晚于结束日期'); return; }
          appliedState[tab] = { ...d };
        }
        return origQ.apply(this, arguments);
      };
      window.cfQuery.__p2Patched = true;
    }

    if (typeof window.cfReset === 'function' && !window.cfReset.__p2Patched) {
      const origR = window.cfReset;
      window.cfReset = function () {
        const tab = typeof ST !== 'undefined' ? ST.tab : '';
        if (draftState[tab]) {
          draftState[tab] = { d1: '', d2: '' };
          appliedState[tab] = { d1: '', d2: '' };
          const d1 = document.getElementById('p2-st-d1'), d2 = document.getElementById('p2-st-d2');
          if (d1) d1.value = '';
          if (d2) d2.value = '';
          syncTimeBounds();
        }
        return origR.apply(this, arguments);
      };
      window.cfReset.__p2Patched = true;
    }

    if (typeof window.renderStat === 'function' && !window.renderStat.__p2Patched) {
      const orig = window.renderStat;
      window.renderStat = function () {
        const res = orig.apply(this, arguments);
        try { enhanceBatchTableHeader(); } catch {}
        return res;
      };
      window.renderStat.__p2Patched = true;
    }

    // 覆盖制作包导出：首次自动取最新校徽编号规则生成并缓存；已生成制作包点「下载」直接用原缓存（不重生成）；点「重新生成制作包」才重读最新规则
    window.openPkg = function (b) {
      if (typeof opDeny === 'function' && opDeny('stExport', '明细导出')) return;
      if (!PKG_CACHE[b]) PKG_CACHE[b] = buildBatchPackageSnapshot(b);
      renderPkgModal(b);
    };
    window.pkgRegen = function (b) {
      if (typeof opCan === 'function' && !opCan('stExport')) return;
      PKG_CACHE[b] = buildBatchPackageSnapshot(b);
      renderPkgModal(b);
      if (typeof toast === 'function') toast('已按最新校徽编号规则重新生成制作包');
    };
    window.pkgDown = function (b, i) {
      if (typeof opCan === 'function' && !opCan('stExport')) return;
      const snap = PKG_CACHE[b];
      if (!snap || !snap.packages[i]) return;
      const p = snap.packages[i];
      const xlsxBytes = buildBatchXlsxBytes(snap.schoolName, b, p.orderCount, p.stus, p.rows.length, p.rows);
      const pdfBytes = buildBadgeStylePdfBytes(snap.schoolName, snap.rule, p.rows);
      const zipEntries = [
        { name: `${snap.schoolName}.xlsx`, data: xlsxBytes },
        { name: '校徽1(1).pdf', data: pdfBytes },
      ];
      const seenPhoto = new Set();
      p.rows.forEach(r => {
        if (!seenPhoto.has(r.photoName)) {
          seenPhoto.add(r.photoName);
          zipEntries.push({ name: `证件照/${r.photoName}`, data: buildStudentPhotoJpg(r.stu) });
        }
      });
      const zipBytes = buildZipBytes(zipEntries);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([zipBytes], { type: 'application/zip' }));
      a.download = p.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      if (typeof addLog === 'function') addLog('导出数据', '制作包', `${p.name} · ${p.stus} 人 ${p.rows.length} 张`);
      if (typeof toast === 'function') toast('已下载原制作包（.zip）');
    };

    if (typeof ST !== 'undefined' && document.getElementById('page-stat')?.classList.contains('show')) {
      try { if (typeof window.renderStat === 'function') window.renderStat(); else enhanceBatchTableHeader(); } catch {}
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', hook, { once: true });
  } else {
    hook();
  }
})();
