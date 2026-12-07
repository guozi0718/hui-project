/* 学生管理与批量导入子页面（极简一页式：无边框返回箭头、无多余步骤条、全局顶部确认导入、后两Tab表格分页） */
(() => {
  'use strict';

  const STORAGE_KEY = 'zxh-school-students-v1';
  const GRADES = ['一年级', '二年级', '三年级'];
  const CLASSES = ['一班', '二班', '三班'];
  const GENDERS = ['男', '女'];
  const STUDENT_TYPES = ['走读生', '外宿生', '午托生', '晚托生', '午晚托', '其他'];
  const RELATIONS = ['妈妈', '爸爸', '奶奶', '爷爷', '外婆', '外公', '其他'];
  const RELATION_ALIAS = { '母亲': '妈妈', '父亲': '爸爸' };

  const TEMPLATE_TITLE_ROW = '学生导入模板,,,,,,,,,,,,,,,,,,,,,';
  const TEMPLATE_NOTE_ROW = '"1.标红为必填（学生姓名、年级、班级、性别、家长1姓名、家长1手机号）\n2.年级、班级请填写后台已创建的年级名称、班级名称（按名称精确匹配）\n3.家长关系不填的话默认为其他，下拉枚举值：妈妈、爸爸、奶奶、爷爷、外婆、外公、其他\n4.性别下拉枚举值：男、女\n5.批量导入限制一个学生只可以填写最多5个家长信息，且必须在该学生同一行填写家长1-5的相关信息，仅家长1为必填，其余均为非必填",,,,,,,,,,,,,,,,,,,,,';
  const TEMPLATE_HEADER_COLS = [
    '学生姓名','年级','班级','性别','学号','学生类型','出生日期',
    '家长1关系','家长1姓名','家长1手机号',
    '家长2关系','家长2姓名','家长2手机号',
    '家长3关系','家长3姓名','家长3手机号',
    '家长4关系','家长4姓名','家长4手机号',
    '家长5关系','家长5姓名','家长5手机号'
  ];

  const BACK_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  function normRel(r) {
    const v = String(r || '').trim();
    if (!v) return '其他';
    return RELATION_ALIAS[v] || v;
  }

  function fmtParent(p) {
    return `${esc(p.name || '—')}（${esc(normRel(p.relation))}、${esc(p.phone || '漏填')}）`;
  }

  function seedStudents() {
    return [
      { id: 'STU-001', name: '林小雨', grade: '三年级', className: '二班', gender: '女', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '妈妈', name: '赵敏', phone: '13800002001' }], tag: '已有在读' },
      { id: 'STU-002', name: '周子轩', grade: '三年级', className: '一班', gender: '男', studentNo: '30101', studentType: '午托生', birthday: '2017-04-18', parents: [{ relation: '爸爸', name: '周贺', phone: '13800008001' }, { relation: '妈妈', name: '林芳', phone: '13800008002' }], tag: '已有在读' },
      { id: 'STU-003', name: '李果果', grade: '一年级', className: '一班', gender: '女', studentNo: '10101', studentType: '走读生', birthday: '2019-08-25', parents: [{ relation: '妈妈', name: '李佳怡', phone: '13800008003' }], tag: '已有在读' }
    ];
  }

  // 模板真实行号：第1行标题、第2行说明、第3行列头、第4行示例，正式数据从第5行开始
  const DEMO_ROWS = [
    { rowNo: 5, name: '王小二', grade: '三年级', className: '二班', gender: '男', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '爸爸', name: '王建国', phone: '13800001001' }] },
    { rowNo: 6, name: '王小二', grade: '三年级', className: '二班', gender: '男', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '妈妈', name: '李梅', phone: '13800001002' }] },
    { rowNo: 7, name: '王小二', grade: '三年级', className: '二班', gender: '男', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '爸爸', name: '王磊', phone: '13800001088' }] },
    { rowNo: 8, name: '王小二', grade: '三年级', className: '二班', gender: '男', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '妈妈', name: '孙悦', phone: '13800001099' }] },

    { rowNo: 9, name: '林小雨', grade: '三年级', className: '二班', gender: '女', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '奶奶', name: '陈桂芬', phone: '13800002009' }] },
    { rowNo: 10, name: '林小雨', grade: '三年级', className: '二班', gender: '女', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '爸爸', name: '林涛', phone: '13800002088' }] },

    {
      rowNo: 11, name: '赵子涵', grade: '一年级', className: '三班', gender: '男', studentNo: '', studentType: '走读生', birthday: '',
      parents: [
        { relation: '爸爸', name: '赵强', phone: '13600005001' },
        { relation: '妈妈', name: '孙静', phone: '13600005002' },
        { relation: '爷爷', name: '赵国华', phone: '13600005003' },
        { relation: '奶奶', name: '钱秀英', phone: '13600005004' }
      ]
    },
    {
      rowNo: 12, name: '赵子涵', grade: '一年级', className: '三班', gender: '男', studentNo: '', studentType: '走读生', birthday: '',
      parents: [
        { relation: '外公', name: '孙德福', phone: '13600005005' },
        { relation: '外婆', name: '郑兰', phone: '13600005006' }
      ]
    },

    { rowNo: 13, name: '陈思琪', grade: '二年级', className: '一班', gender: '女', studentNo: '20108', studentType: '午托生', birthday: '2018-05-12', parents: [{ relation: '母亲', name: '陈丽', phone: '13900003001' }] },
    { rowNo: 14, name: '徐乐乐', grade: '二年级', className: '二班', gender: '女', studentNo: '20206', studentType: '晚托生', birthday: '2018-09-20', parents: [{ relation: '父亲', name: '徐明', phone: '13900009001' }] },
    { rowNo: 15, name: '许嘉禾', grade: '一年级', className: '二班', gender: '男', studentNo: '10203', studentType: '走读生', birthday: '2019-03-15', parents: [{ relation: '妈妈', name: '许芳', phone: '13900003015' }, { relation: '爸爸', name: '许建军', phone: '13900003016' }] },
    { rowNo: 16, name: '郑一诺', grade: '三年级', className: '三班', gender: '女', studentNo: '30311', studentType: '午晚托', birthday: '2017-11-08', parents: [{ relation: '妈妈', name: '郑敏', phone: '13900003019' }] },

    { rowNo: 17, name: '周浩', grade: '三年级', className: '一班', gender: '男', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '爸爸', name: '周涛', phone: '' }] },
    {
      rowNo: 18, name: '吴朵朵', grade: '一年级', className: '一班', gender: '女', studentNo: '', studentType: '走读生', birthday: '',
      parents: [{ relation: '妈妈', name: '吴燕', phone: '13500007001' }, { relation: '爸爸', name: '吴刚', phone: '' }]
    }
  ];

  function loadStudents() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (Array.isArray(raw) && raw.length) return raw;
    } catch {}
    const init = seedStudents();
    saveStudents(init);
    return init;
  }

  function saveStudents(list) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch {} }

  function mergeTop5Parents(list) {
    const map = new Map();
    for (const p of list || []) {
      const phone = String(p.phone || '').trim();
      if (!phone || map.has(phone)) continue;
      map.set(phone, { relation: normRel(p.relation), name: String(p.name || '').trim(), phone });
      if (map.size >= 5) break;
    }
    return [...map.values()];
  }

  function parseCSV(text) {
    const clean = text.replace(/^\uFEFF/, '');
    const records = [];
    let cur = '', inQ = false;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (ch === '"') {
        if (inQ && clean[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if ((ch === '\n' || ch === '\r') && !inQ) {
        if (ch === '\r' && clean[i + 1] === '\n') i++;
        records.push(cur);
        cur = '';
      } else cur += ch;
    }
    if (cur) records.push(cur);

    const splitLine = line => {
      const cols = [];
      let v = '', q = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (q && line[i + 1] === '"') { v += '"'; i++; }
          else q = !q;
        } else if (ch === ',' && !q) { cols.push(v.trim()); v = ''; }
        else v += ch;
      }
      cols.push(v.trim());
      return cols;
    };

    const headerIdx = records.findIndex(l => l.includes('学生姓名') && l.includes('家长1手机号'));
    const start = headerIdx >= 0 ? headerIdx + 1 : 1;
    const rows = [];
    for (let i = start; i < records.length; i++) {
      if (!records[i].trim()) continue;
      const c = splitLine(records[i]);
      if (!c[0] || c[0].includes('（示例）')) continue;
      const parents = [];
      for (let k = 0; k < 5; k++) {
        const rel = c[7 + k * 3] || '';
        const pname = c[8 + k * 3] || '';
        const phone = c[9 + k * 3] || '';
        if (rel || pname || phone) parents.push({ relation: rel, name: pname, phone });
      }
      rows.push({
        rowNo: i + 1,
        name: c[0] || '', grade: c[1] || '', className: c[2] || '',
        gender: c[3] || '', studentNo: c[4] || '', studentType: c[5] || '', birthday: c[6] || '', parents
      });
    }
    return rows;
  }

  function runPrecheck(rawRows, existingList) {
    const errors = [];
    const validRows = [];

    for (const r of rawRows) {
      const errs = [];
      const name = String(r.name || '').trim();
      const grade = String(r.grade || '').trim();
      const className = String(r.className || '').trim();
      const gender = String(r.gender || '').trim();
      const studentType = String(r.studentType || '').trim();

      if (!name) errs.push('学生姓名为必填项');
      if (!GRADES.includes(grade)) errs.push(`年级「${grade || '空'}」未匹配后台已创建年级`);
      if (!CLASSES.includes(className)) errs.push(`班级「${className || '空'}」未匹配后台已创建班级`);
      if (!GENDERS.includes(gender)) errs.push('性别为必填项（男/女）');
      if (studentType && !STUDENT_TYPES.includes(studentType)) errs.push(`学生类型「${studentType}」不在枚举内`);

      const parents = [];
      const rawParents = r.parents || [];
      if (!rawParents.length) {
        errs.push('家长1信息为必填项');
      } else {
        rawParents.forEach((p, idx) => {
          const rel = normRel(p.relation);
          const pn = String(p.name || '').trim();
          const ph = String(p.phone || '').trim();
          if (idx === 0) {
            if (!pn) errs.push('家长1姓名为必填项');
            if (!/^1\d{10}$/.test(ph)) errs.push('家长1手机号为必填项（11位）');
          } else if ((pn && !ph) || (!pn && ph)) {
            errs.push(`家长${idx + 1}缺少${ph ? '姓名' : '手机号'}`);
          } else if (ph && !/^1\d{10}$/.test(ph)) {
            errs.push(`家长${idx + 1}手机号格式不正确`);
          }
          if (rel && !RELATIONS.includes(rel)) errs.push(`家长${idx + 1}关系不在枚举内`);
          if (pn && /^1\d{10}$/.test(ph)) parents.push({ relation: rel, name: pn, phone: ph });
        });
      }

      if (errs.length) {
        errors.push({ rowNo: r.rowNo, row: r, reasons: errs });
      } else {
        validRows.push({
          rowNo: r.rowNo, name, grade, className, gender,
          studentNo: String(r.studentNo || '').trim(),
          studentType: studentType || '走读生',
          birthday: String(r.birthday || '').trim(),
          parents: mergeTop5Parents(parents)
        });
      }
    }

    const byKey = new Map();
    for (const row of validRows) {
      const key = `${row.grade}|${row.className}|${row.name}|${row.gender}`;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(row);
    }

    const directReady = [];
    const suspectGroups = [];
    let gSeq = 1;
    let itemSeq = 1;

    for (const [key, list] of byKey.entries()) {
      const [grade, className, name, gender] = key.split('|');
      const existing = existingList.find(s => s.grade === grade && s.className === className && s.name === name && s.gender === gender) || null;

      if (list.length > 1 || existing) {
        const items = [];
        if (existing) {
          items.push({ id: 'IT-' + (itemSeq++), existingStudent: existing, rows: [list[0]] });
          for (let i = 1; i < list.length; i++) items.push({ id: 'IT-' + (itemSeq++), existingStudent: null, rows: [list[i]] });
        } else if (list.length >= 4) {
          items.push({ id: 'IT-' + (itemSeq++), existingStudent: null, rows: [list[0], list[1]] });
          for (let i = 2; i < list.length; i++) items.push({ id: 'IT-' + (itemSeq++), existingStudent: null, rows: [list[i]] });
        } else {
          items.push({ id: 'IT-' + (itemSeq++), existingStudent: null, rows: [...list] });
        }

        suspectGroups.push({
          id: 'DUP-' + (gSeq++),
          grade, className, name, gender,
          existingStudent: existing,
          totalRows: list.length,
          items,
          checkedIds: [],
          confirmed: false
        });
      } else {
        directReady.push({ student: list[0], rowNo: list[0].rowNo });
      }
    }

    return { directReady, suspectGroups, errors };
  }

  const DIRECT_IMPORT = new URLSearchParams(location.search).get('directImport') === '1';
  const SCHOOL_YEARS = ['2026-2027学年', '2025-2026学年', '2024-2025学年'];

  function createImpState() {
    return {
      schoolYear: '',
      pendingFileName: '',
      pendingRows: null,
      fileName: '',
      rawRows: [],
      check: null,
      activeTab: 'suspect',
      emptyTabs: { suspect: false, error: false, ready: false },
      errPage: 1,
      errSize: 10,
      readyPage: 1,
      readySize: 10
    };
  }

  const state = {
    view: DIRECT_IMPORT ? 'import' : 'list', // 'list' | 'import'
    students: loadStudents(),
    filters: { grade: '', className: '', keyword: '' },
    imp: DIRECT_IMPORT ? createImpState() : null,
    confirmDialog: null
  };

  function toast(msg) {
    document.querySelector('.toast')?.remove();
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    document.body.append(el);
    setTimeout(() => el.remove(), 2600);
  }

  function downloadCSV(filename, content) {
    const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function csvCell(v) {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function downloadTemplate() {
    const lines = [
      TEMPLATE_TITLE_ROW,
      TEMPLATE_NOTE_ROW,
      TEMPLATE_HEADER_COLS.join(','),
      '王小二（示例）,三年级,二班,男,101,走读生,2017-09-09,爸爸,王建国,13800001001,妈妈,李梅,13800001002,,,,,,,,,,'
    ];
    downloadCSV('学生批量导入模板.csv', lines.join('\r\n'));
    toast('已下载标准导入模板');
  }

  function downloadErrors(errors) {
    const headerRow = [...TEMPLATE_HEADER_COLS, '异常原因'].map(csvCell).join(',');
    const dataLines = errors.map(e => {
      const r = e.row || {};
      const cols = [
        r.name || '', r.grade || '', r.className || '', r.gender || '',
        r.studentNo || '', r.studentType || '', r.birthday || ''
      ];
      for (let i = 0; i < 5; i++) {
        const p = (r.parents || [])[i];
        cols.push(p ? (p.relation || '') : '', p ? (p.name || '') : '', p ? (p.phone || '') : '');
      }
      cols.push(e.reasons.join('；'));
      return cols.map(csvCell).join(',');
    });
    const content = [TEMPLATE_TITLE_ROW + ',', TEMPLATE_NOTE_ROW + ',', headerRow, ...dataLines].join('\r\n');
    downloadCSV('学生导入异常清单.csv', content);
    toast('已保存本次异常清单');
  }

  function filteredStudents() {
    const { grade, className, keyword } = state.filters;
    const kw = keyword.trim().toLowerCase();
    return state.students.filter(s => {
      if (grade && s.grade !== grade) return false;
      if (className && s.className !== className) return false;
      if (kw) {
        const hay = [s.name, s.studentNo, s.grade, s.className, ...(s.parents || []).flatMap(p => [p.name, p.phone, p.relation])].join(' ').toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }

  function itemParents(item) {
    return mergeTop5Parents([
      ...(item.existingStudent ? item.existingStudent.parents : []),
      ...item.rows.flatMap(r => r.parents)
    ]);
  }

  function calcExpectStats(ck) {
    let expectNew = ck.directReady.length;
    let expectUpdate = 0;
    let savedDuplicates = 0;
    for (const g of ck.suspectGroups) {
      for (const it of g.items) {
        if (it.existingStudent) {
          if (it.rows.length > 0) { expectUpdate++; savedDuplicates += it.rows.length; }
        } else {
          expectNew++;
          if (it.rows.length > 1) savedDuplicates += (it.rows.length - 1);
        }
      }
    }
    return { expectNew, expectUpdate, savedDuplicates, errorCount: ck.errors.length };
  }

  function renderMainList() {
    const rows = filteredStudents();
    const tbody = rows.length
      ? rows.map(s => `
        <tr class="${s._hl === 'new' ? 'hl-new' : s._hl === 'updated' ? 'hl-updated' : ''}">
          <td>
            <div class="stu-name-cell">
              <span>${esc(s.name)}</span>
              ${s._hl === 'new' ? '<span class="pill pill-g">本次新增</span>' : ''}
              ${s._hl === 'updated' ? '<span class="pill pill-b">已追加家长</span>' : ''}
              ${s._homonym ? '<span class="pill pill-gray">同班重名</span>' : ''}
            </div>
          </td>
          <td>${esc(s.grade)}</td>
          <td>${esc(s.className)}</td>
          <td>${esc(s.gender)}</td>
          <td>${esc(s.studentNo || '—')}</td>
          <td>${esc(s.studentType || '走读生')}</td>
          <td>${esc(s.birthday || '—')}</td>
          <td>
            <div class="parent-chips">
              ${(s.parents || []).slice(0, 5).map(p => `<span class="parent-chip ${p._added ? 'added' : ''}">${fmtParent(p)}</span>`).join('')}
            </div>
          </td>
          <td><span class="pill ${s._hl ? 'pill-g' : 'pill-gray'}">${esc(s.tag || '在读')}</span></td>
        </tr>
      `).join('')
      : `<tr><td colspan="9" class="stu-empty">暂无匹配的学生数据</td></tr>`;

    return `
      <div class="stu-page">
        <div class="stu-filters">
          <div class="stu-field"><label>年级</label><select class="stu-sel" data-filter="grade"><option value="">全部年级</option>${GRADES.map(g => `<option value="${g}" ${state.filters.grade === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
          <div class="stu-field"><label>班级</label><select class="stu-sel" data-filter="className"><option value="">全部班级</option>${CLASSES.map(c => `<option value="${c}" ${state.filters.className === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          <div class="stu-field"><label>关键词</label><input class="stu-ipt" data-filter="keyword" value="${esc(state.filters.keyword)}" placeholder="学生姓名 / 学号 / 家长手机号"></div>
          <button type="button" class="btn pri" data-act="query">查询</button>
          <button type="button" class="btn" data-act="reset-filter">重置</button>
        </div>
        <div class="stu-toolbar">
          <div class="stu-toolbar-l">
            <button type="button" class="btn pri" data-act="open-import">批量导入学生</button>
            <button type="button" class="btn" data-act="download-tpl">下载导入模板</button>
            <button type="button" class="btn" data-act="reset-data">恢复初始示例数据</button>
          </div>
          <div class="stu-toolbar-r"><span class="stu-stat-tip">共 ${rows.length} 名学生</span></div>
        </div>
        <div class="stu-table-wrap">
          <table class="stu-table">
            <thead><tr><th>学生姓名</th><th>年级</th><th>班级</th><th>性别</th><th>学号</th><th>学生类型</th><th>出生日期</th><th>家长信息</th><th>状态</th></tr></thead>
            <tbody>${tbody}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderImportSubpage() {
    const m = state.imp;
    if (!m) return '';

    const hasData = !!m.check;
    const et = m.emptyTabs || { suspect: false, error: false, ready: false };
    const viewCheck = hasData ? {
      suspectGroups: et.suspect ? [] : m.check.suspectGroups,
      errors: et.error ? [] : m.check.errors,
      directReady: et.ready ? [] : m.check.directReady
    } : null;
    const stats = viewCheck ? calcExpectStats(viewCheck) : null;

    let mainArea = '';
    if (!hasData) {
      const canSubmit = !!(m.schoolYear && m.pendingFileName && Array.isArray(m.pendingRows) && m.pendingRows.length);
      mainArea = `
        <div class="imp-form-card">
          <div class="imp-form-row">
            <label class="imp-form-lbl" for="imp-school-year"><span class="req">*</span>名单归属学年</label>
            <div class="imp-form-ctrl">
              <select id="imp-school-year" class="imp-year-sel ${m.schoolYear ? '' : 'is-empty'}" data-imp-year>
                <option value="">请选择名单归属学年</option>
                ${SCHOOL_YEARS.map(y => `<option value="${esc(y)}" ${m.schoolYear === y ? 'selected' : ''}>${esc(y)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="imp-form-row">
            <span class="imp-form-lbl">下载模板</span>
            <div class="imp-form-ctrl">
              <button type="button" class="imp-tpl-link" data-act="download-tpl">学生信息模板.xlsx</button>
            </div>
          </div>
          <div class="imp-form-row">
            <span class="imp-form-lbl">上传文件</span>
            <div class="imp-form-ctrl">
              <div>
                <button type="button" class="btn pri imp-upload-btn" data-act="choose-csv">上传</button>
              </div>
              ${m.pendingFileName ? `<div class="imp-file-item"><span>${esc(m.pendingFileName)}</span><button type="button" class="imp-file-clear" data-act="clear-file" title="移除文件" aria-label="移除文件">×</button></div>` : ''}
              <div class="imp-upload-hint">只能上传xlsx文件，且不超过10M</div>
            </div>
          </div>
          <div class="imp-form-ft">
            <button type="button" class="btn" data-act="back-list">取消</button>
            <button type="button" class="btn pri" data-act="start-precheck" ${canSubmit ? '' : 'disabled'}>导入</button>
          </div>
        </div>
      `;
    } else {
      const ck = viewCheck;
      const tab = m.activeTab;

      let tabBody = '';
      if (tab === 'suspect') {
        tabBody = ck.suspectGroups.length
          ? `<div class="imp-tip">请逐组核对疑似重复学生：勾选属于同一学生的行点击「合并勾选行」，或点击「拆分」恢复为独立行；若当前分组无误，点击「确认无误」即可。全部确认后方可提交导入，合并后仅保留前 5 位家长。</div>` +
            ck.suspectGroups.map(g => {
              const checkedCount = g.checkedIds.length;
              return `
                <div class="dup-grp ${g.confirmed ? '' : 'is-pending'}" id="dup-grp-${g.id}">
                  <div class="dup-grp-hd">
                    <div class="dup-grp-title">
                      <span>${esc(g.grade)}${esc(g.className)} · ${esc(g.name)}（${esc(g.gender)}）</span>
                      <span class="pill ${g.confirmed ? 'pill-g' : 'pill-o'}">${g.confirmed ? '已确认' : '待确认'}</span>
                      <span class="dup-grp-sub">${g.existingStudent ? `系统已有 + 导入 ${g.totalRows} 行` : `导入 ${g.totalRows} 行`} → 当前 ${g.items.filter(it => it.rows.length > 0 || !it.existingStudent).length} 名学生</span>
                    </div>
                    <div class="dup-grp-acts">
                      <button type="button" class="btn sm ${checkedCount >= 2 ? 'pri' : ''}" data-merge-grp="${g.id}" ${checkedCount < 2 ? 'disabled' : ''}>合并勾选行${checkedCount >= 2 ? ` (${checkedCount})` : ''}</button>
                      ${g.confirmed ? '' : `<button type="button" class="btn sm" data-confirm-grp="${g.id}">确认无误</button>`}
                    </div>
                  </div>
                  <table class="dup-tbl">
                    <thead>
                      <tr>
                        <th style="width:36px"></th>
                        <th style="width:170px">表格所在位置</th>
                        <th>家长信息</th>
                        <th style="width:136px">状态 / 操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${g.items.map(it => {
                        const isChecked = g.checkedIds.includes(it.id);
                        const isMerged = (it.existingStudent && it.rows.length > 0) || it.rows.length > 1;
                        const parents = itemParents(it);
                        const sourceLabel = it.existingStudent
                          ? (it.rows.length ? `系统已有 + 第 ${it.rows.map(r => r.rowNo).join('、')} 行` : '系统已有学生')
                          : (it.rows.length > 1 ? `第 ${it.rows.map(r => r.rowNo).join('、')} 行` : `第 ${it.rows[0].rowNo} 行`);
                        const statusHtml = it.existingStudent
                          ? (it.rows.length ? `<span class="pill pill-b">追加已有</span><button type="button" class="lk" data-split-grp="${g.id}" data-split-it="${it.id}">拆分</button>` : `<span class="pill pill-b">系统已有</span>`)
                          : (it.rows.length > 1 ? `<span class="pill pill-g">合并为1人</span><button type="button" class="lk" data-split-grp="${g.id}" data-split-it="${it.id}">拆分</button>` : `<span class="pill pill-gray">独立建档</span>`);
                        return `
                          <tr class="${it.existingStudent ? 'is-existing' : isMerged ? 'is-merged' : ''}">
                            <td><input type="checkbox" data-chk-grp="${g.id}" data-chk-it="${it.id}" ${isChecked ? 'checked' : ''} aria-label="勾选${esc(sourceLabel)}"></td>
                            <td><b>${esc(sourceLabel)}</b></td>
                            <td class="dup-parents-txt">${parents.map(fmtParent).join('、')}</td>
                            <td>${statusHtml}</td>
                          </tr>
                        `;
                      }).join('')}
                    </tbody>
                  </table>
                </div>
              `;
            }).join('')
          : `<div class="tbl-card">` +
              `<table class="dup-tbl">` +
                `<thead><tr><th style="width:36px"></th><th style="width:170px">表格所在位置</th><th>家长信息</th><th style="width:136px">状态 / 操作</th></tr></thead>` +
                `<tbody><tr><td colspan="4" class="stu-empty">暂无对应数据</td></tr></tbody>` +
              `</table>` +
            `</div>`;
      } else if (tab === 'error') {
        const total = ck.errors.length;
        const pages = Math.max(1, Math.ceil(total / m.errSize));
        m.errPage = Math.min(Math.max(1, m.errPage), pages);
        const slice = ck.errors.slice((m.errPage - 1) * m.errSize, m.errPage * m.errSize);

        tabBody = total
          ? `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px">` +
              `<span style="font-size:12px;color:#d93025">以下内容因存在必填项填写格式异常，本次将无法导入。请点击右侧按钮，保存本次异常清单。</span>` +
              `<button type="button" class="btn sm" data-act="download-errors">导出异常明细</button>` +
            `</div>` +
            `<div class="tbl-card">` +
              `<table class="dup-tbl">` +
                `<thead><tr><th style="width:120px">表格所在位置</th><th style="width:180px">学生信息</th><th>异常原因</th></tr></thead>` +
                `<tbody>${slice.map(e => `<tr><td>第 ${e.rowNo} 行</td><td>${esc(e.row.name || '未填')}（${esc((e.row.grade || '') + (e.row.className || ''))}）</td><td style="color:#d93025">${esc(e.reasons.join('；'))}</td></tr>`).join('')}</tbody>` +
              `</table>` +
              `<div class="tbl-pager">` +
                `<span>共 ${total} 条 · 第 ${m.errPage} / ${pages} 页</span>` +
                `<div class="tbl-pager-r">` +
                  `<select data-pg-size="err" aria-label="每页条数">${[10, 20, 50].map(n => `<option value="${n}" ${n === m.errSize ? 'selected' : ''}>${n} 条/页</option>`).join('')}</select>` +
                  `<button type="button" class="pg-btn" data-pg-go="err" data-pg-val="${m.errPage - 1}" ${m.errPage <= 1 ? 'disabled' : ''}>上一页</button>` +
                  `<button type="button" class="pg-btn" data-pg-go="err" data-pg-val="${m.errPage + 1}" ${m.errPage >= pages ? 'disabled' : ''}>下一页</button>` +
                `</div>` +
              `</div>` +
            `</div>`
          : `<div class="tbl-card">` +
              `<table class="dup-tbl">` +
                `<thead><tr><th style="width:120px">表格所在位置</th><th style="width:180px">学生信息</th><th>异常原因</th></tr></thead>` +
                `<tbody><tr><td colspan="3" class="stu-empty">暂无对应数据</td></tr></tbody>` +
              `</table>` +
            `</div>`;
      } else {
        const total = ck.directReady.length;
        const pages = Math.max(1, Math.ceil(total / m.readySize));
        m.readyPage = Math.min(Math.max(1, m.readyPage), pages);
        const slice = ck.directReady.slice((m.readyPage - 1) * m.readySize, m.readyPage * m.readySize);

        tabBody = total
          ? `<div class="tbl-card">` +
              `<table class="dup-tbl">` +
                `<thead><tr><th style="width:120px">表格所在位置</th><th style="width:180px">学生信息</th><th>家长信息</th></tr></thead>` +
                `<tbody>${slice.map(x => `<tr><td>第 ${x.rowNo} 行</td><td><b>${esc(x.student.name)}</b>（${esc(x.student.grade + x.student.className)} · ${esc(x.student.gender)}）</td><td class="dup-parents-txt">${x.student.parents.map(fmtParent).join('、')}</td></tr>`).join('')}</tbody>` +
              `</table>` +
              `<div class="tbl-pager">` +
                `<span>共 ${total} 条 · 第 ${m.readyPage} / ${pages} 页</span>` +
                `<div class="tbl-pager-r">` +
                  `<select data-pg-size="ready" aria-label="每页条数">${[10, 20, 50].map(n => `<option value="${n}" ${n === m.readySize ? 'selected' : ''}>${n} 条/页</option>`).join('')}</select>` +
                  `<button type="button" class="pg-btn" data-pg-go="ready" data-pg-val="${m.readyPage - 1}" ${m.readyPage <= 1 ? 'disabled' : ''}>上一页</button>` +
                  `<button type="button" class="pg-btn" data-pg-go="ready" data-pg-val="${m.readyPage + 1}" ${m.readyPage >= pages ? 'disabled' : ''}>下一页</button>` +
                `</div>` +
              `</div>` +
            `</div>`
          : `<div class="tbl-card">` +
              `<table class="dup-tbl">` +
                `<thead><tr><th style="width:120px">表格所在位置</th><th style="width:180px">学生信息</th><th>家长信息</th></tr></thead>` +
                `<tbody><tr><td colspan="3" class="stu-empty">暂无对应数据</td></tr></tbody>` +
              `</table>` +
            `</div>`;
      }

      const unconfirmedCnt = ck.suspectGroups.filter(g => !g.confirmed).length;
      const suspectBadge = ck.suspectGroups.length
        ? (unconfirmedCnt > 0 ? `${ck.suspectGroups.length}组 · ${unconfirmedCnt}待确认` : `${ck.suspectGroups.length}组 · 已核对`)
        : '0组';

      mainArea = `
        <div style="margin-bottom:10px"><span class="subpage-file-pill">${esc(m.fileName)} · 共 ${m.rawRows.length} 行</span></div>
        <div class="imp-tabs">
          <button type="button" class="imp-tab ${tab === 'suspect' ? 'active' : ''}" data-tab="suspect">疑似重复 <span class="cnt">${suspectBadge}</span></button>
          <button type="button" class="imp-tab ${tab === 'error' ? 'active' : ''}" data-tab="error">格式异常 <span class="cnt">${ck.errors.length}行</span></button>
          <button type="button" class="imp-tab ${tab === 'ready' ? 'active' : ''}" data-tab="ready">校验无误 <span class="cnt">${ck.directReady.length}名</span></button>
        </div>
        ${tabBody}
      `;
    }

    const stickyFooter = hasData
      ? `<div class="subpage-sticky-ft">` +
          `<span class="subpage-summary">本次预计新增学生 <b>${stats.expectNew}</b> 人（不含合并系统已有学生），无法导入的校验异常学生有 <b>${stats.errorCount}</b> 人</span>` +
          `<div class="subpage-sticky-r">` +
            `<button type="button" class="btn" data-act="reupload">重新上传</button>` +
            `<button type="button" class="btn pri" data-act="confirm-import">确认导入</button>` +
          `</div>` +
        `</div>`
      : '';

    return `
      <div class="subpage">
        <input type="file" id="stu-csv-file" accept=".xlsx,.xls,.csv,text/csv" hidden>
        <div class="subpage-hd">
          <div class="subpage-hd-l">
            <button type="button" class="subpage-back" data-act="back-list" title="返回" aria-label="返回">${BACK_ICON}</button>
            <h2 class="subpage-title">批量导入学生</h2>
          </div>
        </div>
        ${mainArea}
        ${stickyFooter}
      </div>
    `;
  }

  function renderConfirmDialog() {
    const c = state.confirmDialog;
    if (!c) return '';
    const cleanTitle = String(c.title || '').replace(/[？?！!]+/g, '').trim();
    return `
      <div class="mask" style="z-index:3500">
        <section class="dlg sm" role="dialog" aria-modal="true" aria-label="${esc(cleanTitle)}">
          <div class="dlg-hd"><span>${esc(cleanTitle)}</span><button type="button" class="dlg-x" data-act="confirm-cancel" aria-label="关闭">×</button></div>
          <div class="dlg-bd"><div class="confirm-body"><div class="confirm-icon" aria-hidden="true">!</div><p class="confirm-text">${esc(c.text)}</p></div></div>
          <div class="dlg-ft"><div class="dlg-ft-r"><button type="button" class="btn" data-act="confirm-cancel">取消</button><button type="button" class="btn pri" data-act="confirm-ok">确定</button></div></div>
        </section>
      </div>
    `;
  }

  function executeImport() {
    const ck = state.imp.check;
    state.students.forEach(s => { delete s._hl; (s.parents || []).forEach(p => delete p._added); });

    let addedCount = 0, updatedCount = 0, savedDuplicates = 0;
    const newRecords = [];
    const mkId = () => 'STU-' + Date.now() + '-' + Math.floor(Math.random() * 1000);

    for (const x of ck.directReady) {
      newRecords.push({ id: mkId(), ...x.student, parents: x.student.parents.slice(0, 5).map(p => ({ ...p, _added: true })), tag: '本次导入', _hl: 'new' });
      addedCount++;
    }

    for (const g of ck.suspectGroups) {
      const effectiveCount = g.items.length;
      for (const it of g.items) {
        const parents = itemParents(it);
        if (it.existingStudent) {
          if (it.rows.length > 0) {
            const target = state.students.find(s => s.id === it.existingStudent.id);
            if (target) {
              const oldPhones = new Set(target.parents.map(p => p.phone));
              target.parents = parents.map(p => ({ ...p, _added: !oldPhones.has(p.phone) }));
              target._hl = 'updated';
              target.tag = '本次追加家长';
              updatedCount++;
              savedDuplicates += it.rows.length;
            }
          }
        } else {
          const first = it.rows[0];
          newRecords.push({
            id: mkId(), name: g.name, grade: g.grade, className: g.className, gender: g.gender,
            studentNo: first.studentNo || '', studentType: first.studentType || '走读生', birthday: first.birthday || '',
            parents: parents.map(p => ({ ...p, _added: true })),
            tag: it.rows.length > 1 ? '合并导入' : '本次导入',
            _hl: 'new',
            _homonym: effectiveCount > 1
          });
          addedCount++;
          if (it.rows.length > 1) savedDuplicates += (it.rows.length - 1);
        }
      }
    }

    state.students = [...newRecords, ...state.students];
    saveStudents(state.students);

    try {
      const opList = JSON.parse(localStorage.getItem('zxh-school-oplog-v2') || '[]');
      opList.unshift({
        id: 'LOG-' + Date.now(),
        time: new Date().toLocaleString('sv-SE', { hour12: false }),
        actor: '刘婧老师（sch_liu）',
        type: '批量导入学生',
        object: '批量导入 ' + addedCount + ' 名学生',
        detail: '批量导入学生完成：新增 ' + addedCount + ' 名学生、追加 ' + updatedCount + ' 名已有学生家长、去重合并 ' + savedDuplicates + ' 条重复记录、跳过 ' + ck.errors.length + ' 条格式异常行。',
        ip: '115.236.18.40',
        source: 'school-web'
      });
      localStorage.setItem('zxh-school-oplog-v2', JSON.stringify(opList.slice(0, 500)));
    } catch {}

    // 直接返回学生管理列表并轻提示结果，省去多余的“完成页”点击
    if (DIRECT_IMPORT && parent !== window) {
      try {
        parent.postMessage({
          channel: 'zxh-batch-import', type: 'imported',
          records: newRecords,
          summary: `导入完成：新增 ${addedCount} 人，追加已有学生 ${updatedCount} 人，去重合并 ${savedDuplicates} 条`
        }, location.origin);
      } catch {}
      return;
    }
    state.view = 'list';
    state.imp = null;
    render(true);
    toast(`导入完成：新增 ${addedCount} 人，追加已有学生 ${updatedCount} 人，去重合并 ${savedDuplicates} 条`);
  }

  function requestLeaveImport(onConfirm) {
    if (state.view === 'import' && state.imp?.check) {
      state.confirmDialog = {
        title: '确认返回',
        text: '确认放弃本次批量导入并返回吗？确认后当前操作将不会保存！',
        onOk: () => { state.confirmDialog = null; onConfirm(); }
      };
      render(false);
    } else {
      onConfirm();
    }
  }

  function render(resetScroll = false) {
    const prevY = resetScroll ? 0 : window.scrollY;
    document.getElementById('app').innerHTML = (state.view === 'import' ? renderImportSubpage() : renderMainList()) + renderConfirmDialog();
    window.scrollTo(0, prevY);
  }

  document.addEventListener('click', e => {
    const tabEl = e.target.closest('[data-tab]');
    if (tabEl && state.imp?.check) { state.imp.activeTab = tabEl.dataset.tab; render(false); return; }

    const pgBtn = e.target.closest('[data-pg-go]');
    if (pgBtn && state.imp) {
      const kind = pgBtn.dataset.pgGo;
      const val = Number(pgBtn.dataset.pgVal);
      if (kind === 'err') state.imp.errPage = val;
      else if (kind === 'ready') state.imp.readyPage = val;
      render(false);
      return;
    }

    const mBtn = e.target.closest('[data-merge-grp]');
    if (mBtn && state.imp?.check) {
      const g = state.imp.check.suspectGroups.find(x => x.id === mBtn.dataset.mergeGrp);
      if (g && g.checkedIds.length >= 2) {
        const picked = g.items.filter(it => g.checkedIds.includes(it.id));
        const kept = g.items.filter(it => !g.checkedIds.includes(it.id));
        const existingHit = picked.find(it => it.existingStudent)?.existingStudent || null;
        const mergedRows = picked.flatMap(it => it.rows).sort((a, b) => a.rowNo - b.rowNo);
        const mergedItem = { id: 'IT-M-' + Date.now(), existingStudent: existingHit, rows: mergedRows };
        const firstIdx = g.items.findIndex(it => g.checkedIds.includes(it.id));
        kept.splice(Math.max(0, firstIdx), 0, mergedItem);
        g.items = kept;
        g.checkedIds = [];
        g.confirmed = true;
        render(false);
      }
      return;
    }

    const cBtn = e.target.closest('[data-confirm-grp]');
    if (cBtn && state.imp?.check) {
      const g = state.imp.check.suspectGroups.find(x => x.id === cBtn.dataset.confirmGrp);
      if (g) {
        g.confirmed = true;
        render(false);
      }
      return;
    }

    const sBtn = e.target.closest('[data-split-grp]');
    if (sBtn && state.imp?.check) {
      const g = state.imp.check.suspectGroups.find(x => x.id === sBtn.dataset.splitGrp);
      const itId = sBtn.dataset.splitIt;
      if (g) {
        const idx = g.items.findIndex(it => it.id === itId);
        if (idx >= 0) {
          const target = g.items[idx];
          const expanded = [];
          if (target.existingStudent) expanded.push({ id: 'IT-S-' + Date.now() + '-e', existingStudent: target.existingStudent, rows: [] });
          target.rows.forEach((r, k) => expanded.push({ id: 'IT-S-' + Date.now() + '-' + k, existingStudent: null, rows: [r] }));
          g.items.splice(idx, 1, ...expanded);
          g.checkedIds = g.checkedIds.filter(id => id !== itId);
          g.confirmed = true;
          render(false);
        }
      }
      return;
    }

    const actEl = e.target.closest('[data-act]');
    if (!actEl) return;
    const act = actEl.dataset.act;

    if (act === 'query') render(false);
    else if (act === 'reset-filter') { state.filters = { grade: '', className: '', keyword: '' }; render(false); }
    else if (act === 'download-tpl') downloadTemplate();
    else if (act === 'reset-data') {
      state.confirmDialog = {
        title: '确认恢复', text: '确认恢复初始示例数据吗？确认后不可取消！',
        onOk: () => { state.students = seedStudents(); saveStudents(state.students); state.confirmDialog = null; toast('已恢复初始示例数据'); render(false); }
      };
      render(false);
    } else if (act === 'open-import') {
      state.view = 'import';
      state.imp = createImpState();
      render(true);
    } else if (act === 'back-list') {
      requestLeaveImport(() => {
        if (DIRECT_IMPORT && parent !== window) {
          try { parent.postMessage({ channel: 'zxh-batch-import', type: 'close' }, location.origin); } catch {}
          return;
        }
        state.view = 'list'; state.imp = null; render(true);
      });
    } else if (act === 'load-demo') {
      loadDemoTable();
    } else if (act === 'choose-csv') {
      document.getElementById('stu-csv-file')?.click();
    } else if (act === 'clear-file') {
      if (state.imp) { state.imp.pendingFileName = ''; state.imp.pendingRows = null; render(false); }
    } else if (act === 'start-precheck') {
      if (!state.imp) return;
      if (!state.imp.schoolYear) { toast('请选择名单归属学年'); return; }
      if (!state.imp.pendingFileName || !state.imp.pendingRows?.length) { toast('请先上传xlsx文件'); return; }
      const baseList = state.imp.pendingRows === DEMO_ROWS ? seedStudents() : state.students;
      const check = runPrecheck(state.imp.pendingRows, baseList);
      state.imp.fileName = state.imp.pendingFileName;
      state.imp.rawRows = state.imp.pendingRows;
      state.imp.check = check;
      state.imp.emptyTabs = { suspect: false, error: false, ready: false };
      state.imp.activeTab = check.suspectGroups.length ? 'suspect' : (check.errors.length ? 'error' : 'ready');
      state.imp.errPage = 1;
      state.imp.readyPage = 1;
      render(true);
    } else if (act === 'reupload') {
      state.confirmDialog = {
        title: '确认重新上传',
        text: '重新上传将清空当前已解析的数据与合并结果，确认继续吗？',
        onOk: () => {
          state.confirmDialog = null;
          const prevYear = state.imp?.schoolYear || '';
          state.imp = createImpState();
          state.imp.schoolYear = prevYear;
          render(true);
        }
      };
      render(false);
    } else if (act === 'download-errors') {
      if (state.imp?.check?.errors?.length) downloadErrors(state.imp.check.errors);
    } else if (act === 'confirm-import') {
      const et = state.imp.emptyTabs || { suspect: false, error: false, ready: false };
      const activeSuspects = et.suspect ? [] : state.imp.check.suspectGroups;
      const unconfirmed = activeSuspects.filter(g => !g.confirmed);
      if (unconfirmed.length > 0) {
        state.imp.activeTab = 'suspect';
        render(false);
        setTimeout(() => {
          document.getElementById('dup-grp-' + unconfirmed[0].id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 40);
        toast(`还有 ${unconfirmed.length} 组疑似重复学生待确认，请先核对确认后再导入`);
        return;
      }
      const stats = calcExpectStats({
        suspectGroups: activeSuspects,
        errors: et.error ? [] : state.imp.check.errors,
        directReady: et.ready ? [] : state.imp.check.directReady
      });
      state.confirmDialog = {
        title: '确认导入',
        text: `本次预计新增学生${stats.expectNew}人（不含合并系统已有学生），无法导入的校验异常学生有${stats.errorCount}人。确认按当前结果导入学生数据吗？确认后不可撤回！`,
        onOk: () => { state.confirmDialog = null; executeImport(); }
      };
      render(false);
    } else if (act === 'confirm-cancel') {
      state.confirmDialog = null; render(false);
    } else if (act === 'confirm-ok') {
      state.confirmDialog?.onOk?.();
    }
  });

  document.addEventListener('change', e => {
    const f = e.target.closest('[data-filter]');
    if (f) { state.filters[f.dataset.filter] = f.value; if (f.tagName === 'SELECT') render(false); return; }

    const sz = e.target.closest('[data-pg-size]');
    if (sz && state.imp) {
      if (sz.dataset.pgSize === 'err') { state.imp.errSize = Number(sz.value) || 10; state.imp.errPage = 1; }
      else if (sz.dataset.pgSize === 'ready') { state.imp.readySize = Number(sz.value) || 10; state.imp.readyPage = 1; }
      render(false);
      return;
    }

    if (e.target.matches('[data-imp-year]') && state.imp) {
      state.imp.schoolYear = e.target.value;
      render(false);
      return;
    }

    if (e.target.id === 'stu-csv-file') {
      const file = e.target.files?.[0]; e.target.value = '';
      if (!file || !state.imp) return;
      if (file.size > 10 * 1024 * 1024) { toast('只能上传不超过10M的文件'); return; }
      const lower = file.name.toLowerCase();
      if (!/\.(xlsx|xls|csv)$/.test(lower)) { toast('只能上传xlsx文件'); return; }
      if (/\.csv$/.test(lower)) {
        const reader = new FileReader();
        reader.onload = () => {
          const rows = parseCSV(String(reader.result || ''));
          if (!rows.length) { toast('未解析到有效学生数据行'); return; }
          state.imp.pendingFileName = file.name;
          state.imp.pendingRows = rows;
          render(false);
        };
        reader.readAsText(file, 'utf-8');
      } else {
        state.imp.pendingFileName = file.name;
        state.imp.pendingRows = DEMO_ROWS;
        render(false);
      }
      return;
    }

    const chkGrp = e.target.dataset.chkGrp;
    if (chkGrp && state.imp?.check) {
      const g = state.imp.check.suspectGroups.find(x => x.id === chkGrp);
      const itId = e.target.dataset.chkIt;
      if (g && itId) {
        if (e.target.checked) { if (!g.checkedIds.includes(itId)) g.checkedIds.push(itId); }
        else g.checkedIds = g.checkedIds.filter(id => id !== itId);
        render(false);
      }
    }
  });

  document.addEventListener('input', e => {
    const f = e.target.closest('[data-filter]');
    if (f && f.tagName === 'INPUT') state.filters[f.dataset.filter] = f.value;
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('[data-filter="keyword"]')) render(false);
    else if (e.key === 'Escape' && state.confirmDialog) { state.confirmDialog = null; render(false); }
  });

  function loadDemoTable() {
    if (!state.imp) state.imp = createImpState();
    state.view = 'import';
    if (!state.imp.schoolYear) state.imp.schoolYear = SCHOOL_YEARS[0];
    const check = runPrecheck(DEMO_ROWS, seedStudents());
    state.imp.pendingFileName = '学生信息模板_演示数据.xlsx';
    state.imp.pendingRows = DEMO_ROWS;
    state.imp.fileName = '学生信息模板_演示数据.xlsx';
    state.imp.rawRows = DEMO_ROWS;
    state.imp.check = check;
    state.imp.emptyTabs = { suspect: false, error: false, ready: false };
    state.imp.activeTab = check.suspectGroups.length ? 'suspect' : (check.errors.length ? 'error' : 'ready');
    state.imp.errPage = 1;
    state.imp.readyPage = 1;
    render(true);
  }

  window.addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data || e.data.channel !== 'zxh-batch-import') return;
    const t = e.data.type;
    if (t === 'load-demo') {
      loadDemoTable();
    } else if (t === 'empty-suspect' || t === 'empty-error' || t === 'empty-ready') {
      if (!state.imp || !state.imp.check) loadDemoTable();
      const tab = t.replace('empty-', '');
      state.imp.emptyTabs = state.imp.emptyTabs || { suspect: false, error: false, ready: false };
      state.imp.emptyTabs[tab] = true;
      state.imp.activeTab = tab;
      render(false);
    } else if (t === 'restore-demo') {
      if (!state.imp || !state.imp.check) { loadDemoTable(); return; }
      state.imp.emptyTabs = { suspect: false, error: false, ready: false };
      render(false);
    }
  });

  window.UnifiedContent = {
    requestLeave(fn) {
      requestLeaveImport(() => { state.view = 'list'; state.imp = null; fn(); });
    }
  };

  render();
  try { if (parent !== window) parent.postMessage({ channel: 'zxh-content-v1', type: 'ready' }, location.origin); } catch {}
})();
