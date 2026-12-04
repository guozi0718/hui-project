/* 学生管理与批量导入（简洁紧凑版：仅按标红必填字段分组、勾选行直接合并/拆分、合并自动取前5位家长） */
(() => {
  'use strict';

  const STORAGE_KEY = 'zxh-school-students-v1';
  const GRADES = ['一年级', '二年级', '三年级'];
  const CLASSES = ['一班', '二班', '三班'];
  const GENDERS = ['男', '女'];
  const STUDENT_TYPES = ['走读生', '外宿生', '午托生', '晚托生', '午晚托', '其他'];
  const RELATIONS = ['妈妈', '爸爸', '奶奶', '爷爷', '外婆', '外公', '其他'];
  const RELATION_ALIAS = { '母亲': '妈妈', '父亲': '爸爸' };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  function normRel(r) {
    const v = String(r || '').trim();
    if (!v) return '其他';
    return RELATION_ALIAS[v] || v;
  }

  function seedStudents() {
    return [
      { id: 'STU-001', name: '林小雨', grade: '三年级', className: '二班', gender: '女', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '妈妈', name: '赵敏', phone: '13800002001' }], tag: '已有在读' },
      { id: 'STU-002', name: '周子轩', grade: '三年级', className: '一班', gender: '男', studentNo: '30101', studentType: '午托生', birthday: '2017-04-18', parents: [{ relation: '爸爸', name: '周贺', phone: '13800008001' }, { relation: '妈妈', name: '林芳', phone: '13800008002' }], tag: '已有在读' },
      { id: 'STU-003', name: '李果果', grade: '一年级', className: '一班', gender: '女', studentNo: '10101', studentType: '走读生', birthday: '2019-08-25', parents: [{ relation: '妈妈', name: '李佳怡', phone: '13800008003' }], tag: '已有在读' }
    ];
  }

  const DEMO_ROWS = [
    // 分组1：4行同班同名同性别（默认演示第2、3行已合并，第4、5行独立不合并）
    { rowNo: 2, name: '王小二', grade: '三年级', className: '二班', gender: '男', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '爸爸', name: '王建国', phone: '13800001001' }], sceneNote: '同班4行同名' },
    { rowNo: 3, name: '王小二', grade: '三年级', className: '二班', gender: '男', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '妈妈', name: '李梅', phone: '13800001002' }], sceneNote: '同班4行同名' },
    { rowNo: 4, name: '王小二', grade: '三年级', className: '二班', gender: '男', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '爸爸', name: '王磊', phone: '13800001088' }], sceneNote: '同班4行同名' },
    { rowNo: 5, name: '王小二', grade: '三年级', className: '二班', gender: '男', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '妈妈', name: '孙悦', phone: '13800001099' }], sceneNote: '同班4行同名' },

    // 分组2：撞系统已有学生「林小雨」+ 本次2行
    { rowNo: 6, name: '林小雨', grade: '三年级', className: '二班', gender: '女', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '奶奶', name: '陈桂芬', phone: '13800002009' }], sceneNote: '撞系统已有学生' },
    { rowNo: 7, name: '林小雨', grade: '三年级', className: '二班', gender: '女', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '爸爸', name: '林涛', phone: '13800002088' }], sceneNote: '撞系统已有学生' },

    // 分组3：合并后超5位家长（自动只取前5位，第6位不展示）
    {
      rowNo: 8, name: '赵子涵', grade: '一年级', className: '三班', gender: '男', studentNo: '', studentType: '走读生', birthday: '',
      parents: [
        { relation: '爸爸', name: '赵强', phone: '13600005001' },
        { relation: '妈妈', name: '孙静', phone: '13600005002' },
        { relation: '爷爷', name: '赵国华', phone: '13600005003' },
        { relation: '奶奶', name: '钱秀英', phone: '13600005004' }
      ],
      sceneNote: '合并自动取前5位家长'
    },
    {
      rowNo: 9, name: '赵子涵', grade: '一年级', className: '三班', gender: '男', studentNo: '', studentType: '走读生', birthday: '',
      parents: [
        { relation: '外公', name: '孙德福', phone: '13600005005' },
        { relation: '外婆', name: '郑兰', phone: '13600005006' }
      ],
      sceneNote: '合并自动取前5位家长'
    },

    // 直接通过
    { rowNo: 10, name: '陈思琪', grade: '二年级', className: '一班', gender: '女', studentNo: '', studentType: '午托生', birthday: '', parents: [{ relation: '母亲', name: '陈丽', phone: '13900003001' }], sceneNote: '直接通过' },
    { rowNo: 11, name: '徐乐乐', grade: '二年级', className: '二班', gender: '女', studentNo: '', studentType: '晚托生', birthday: '', parents: [{ relation: '父亲', name: '徐明', phone: '13900009001' }], sceneNote: '直接通过' },

    // 校验异常（必填项/手机号）
    { rowNo: 12, name: '周浩', grade: '三年级', className: '一班', gender: '男', studentNo: '', studentType: '走读生', birthday: '', parents: [{ relation: '爸爸', name: '周涛', phone: '' }], sceneNote: '家长1手机号缺失' },
    {
      rowNo: 13, name: '吴朵朵', grade: '一年级', className: '一班', gender: '女', studentNo: '', studentType: '走读生', birthday: '',
      parents: [{ relation: '妈妈', name: '吴燕', phone: '13500007001' }, { relation: '爸爸', name: '吴刚', phone: '' }],
      sceneNote: '家长2漏填手机号'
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

  // 合并家长并严格限制只取前 5 位（第 6 位及以后不展示、不入库）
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
    const lines = [];
    let cur = '', inQ = false;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (ch === '"') {
        if (inQ && clean[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if ((ch === '\n' || ch === '\r') && !inQ) {
        if (ch === '\r' && clean[i + 1] === '\n') i++;
        if (cur.trim()) lines.push(cur);
        cur = '';
      } else cur += ch;
    }
    if (cur.trim()) lines.push(cur);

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

    const headerIdx = lines.findIndex(l => l.includes('学生姓名') && l.includes('家长1手机号'));
    const start = headerIdx >= 0 ? headerIdx + 1 : 1;
    const rows = [];
    for (let i = start; i < lines.length; i++) {
      const c = splitLine(lines[i]);
      if (!c[0] || c[0].includes('（示例）')) continue;
      const parents = [];
      for (let k = 0; k < 5; k++) {
        const rel = c[7 + k * 3] || '';
        const pname = c[8 + k * 3] || '';
        const phone = c[9 + k * 3] || '';
        if (rel || pname || phone) parents.push({ relation: rel, name: pname, phone });
      }
      rows.push({
        rowNo: i + 1, name: c[0] || '', grade: c[1] || '', className: c[2] || '',
        gender: c[3] || '', studentNo: c[4] || '', studentType: c[5] || '', birthday: c[6] || '', parents
      });
    }
    return rows;
  }

  // 严格仅按模板标红必填字段（年级+班级+学生姓名+性别）分组，组内采用「条目列表 + 勾选合并 / 拆分」直观模型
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
        // 每组由若干「学生条目 items」构成，每条可包含 1 行（独立）或多行（已合并）或系统已有学生
        const items = [];
        if (existing) {
          // 默认将第1行与系统已有学生合并，其余行各自独立（随时可拆分或再勾选合并）
          items.push({
            id: 'IT-' + (itemSeq++),
            existingStudent: existing,
            rows: [list[0]]
          });
          for (let i = 1; i < list.length; i++) {
            items.push({ id: 'IT-' + (itemSeq++), existingStudent: null, rows: [list[i]] });
          }
        } else if (list.length >= 4) {
          // 演示：前2行合并为1人，第3、4行各自独立（直观展示部分合并+部分独立）
          items.push({ id: 'IT-' + (itemSeq++), existingStudent: null, rows: [list[0], list[1]] });
          for (let i = 2; i < list.length; i++) {
            items.push({ id: 'IT-' + (itemSeq++), existingStudent: null, rows: [list[i]] });
          }
        } else {
          // 2~3行默认合并为1人，点「拆分」即可拆开
          items.push({ id: 'IT-' + (itemSeq++), existingStudent: null, rows: [...list] });
        }

        suspectGroups.push({
          id: 'DUP-' + (gSeq++),
          grade, className, name, gender,
          existingStudent: existing,
          totalRows: list.length,
          items,
          checkedIds: [] // 组内当前勾选的 item.id，勾选≥2条即可点「合并勾选行」
        });
      } else {
        directReady.push({ student: list[0], rowNo: list[0].rowNo });
      }
    }

    return { directReady, suspectGroups, errors };
  }

  const state = {
    students: loadStudents(),
    filters: { grade: '', className: '', keyword: '' },
    modal: null,
    confirmDialog: null
  };

  function toast(msg) {
    document.querySelector('.toast')?.remove();
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    document.body.append(el);
    setTimeout(() => el.remove(), 2400);
  }

  function downloadCSV(filename, content) {
    const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadTemplate() {
    const header = [
      '学生导入模板,,,,,,,,,,,,,,,,,,,,,',
      '"1.标红为必填（学生姓名、年级、班级、性别、家长1姓名、家长1手机号）\n2.年级、班级请填写后台已创建的年级名称、班级名称（按名称精确匹配）\n3.家长关系不填的话默认为其他，下拉枚举值：妈妈、爸爸、奶奶、爷爷、外婆、外公、其他\n4.性别下拉枚举值：男、女\n5.批量导入限制一个学生只可以填写最多5个家长信息，且必须在该学生同一行填写家长1-5的相关信息，仅家长1为必填，其余均为非必填",,,,,,,,,,,,,,,,,,,,,',
      '学生姓名,年级,班级,性别,学号,学生类型,出生日期,家长1关系,家长1姓名,家长1手机号,家长2关系,家长2姓名,家长2手机号,家长3关系,家长3姓名,家长3手机号,家长4关系,家长4姓名,家长4手机号,家长5关系,家长5姓名,家长5手机号',
      '王小二（示例）,三年级,二班,男,101,走读生,2017-09-09,爸爸,王建国,13800001001,妈妈,李梅,13800001002,,,,,,,,,,'
    ].join('\n');
    downloadCSV('学生批量导入模板.csv', header);
    toast('已下载标准导入模板');
  }

  function downloadErrors(errors) {
    const lines = ['原行号,学生姓名,年级,班级,性别,失败原因'];
    for (const e of errors) {
      lines.push([e.rowNo, e.row.name || '', e.row.grade || '', e.row.className || '', e.row.gender || '', `"${e.reasons.join('；').replace(/"/g, '""')}"`].join(','));
    }
    downloadCSV('学生导入异常明细.csv', lines.join('\n'));
    toast('已导出异常明细表');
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

  function renderMain() {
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
              ${(s.parents || []).slice(0, 5).map(p => `<span class="parent-chip ${p._added ? 'added' : ''}"><b>${esc(p.relation)}</b> ${esc(p.name)} ${esc(p.phone)}</span>`).join('')}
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
            <thead><tr><th>学生姓名</th><th>年级</th><th>班级</th><th>性别</th><th>学号</th><th>学生类型</th><th>出生日期</th><th>已绑定家长（最多5位）</th><th>状态</th></tr></thead>
            <tbody>${tbody}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderImportModal() {
    const m = state.modal;
    if (!m) return '';

    const stepsHtml = `
      <div class="steps">
        <div class="step ${m.step === 1 ? 'active' : 'done'}"><i>1</i>上传学生表格</div>
        <div class="step-line"></div>
        <div class="step ${m.step === 2 ? 'active' : m.step > 2 ? 'done' : ''}"><i>2</i>疑似重复确认</div>
        <div class="step-line"></div>
        <div class="step ${m.step === 3 ? 'active' : ''}"><i>3</i>导入完成</div>
      </div>
    `;

    let body = '', footLeft = '', footRight = '';

    if (m.step === 1) {
      const previewHtml = m.showPreview ? `
        <div class="sample-preview-box">
          <div class="sample-preview-hd"><span>示例表格（共 ${DEMO_ROWS.length} 行）</span><button type="button" class="btn sm" data-act="toggle-preview">收起</button></div>
          <div class="sample-preview-table-wrap">
            <table class="mini-table">
              <thead><tr><th>行号</th><th>学生姓名*</th><th>年级班级*</th><th>性别*</th><th>家长信息*</th></tr></thead>
              <tbody>${DEMO_ROWS.map(r => `<tr><td>第 ${r.rowNo} 行</td><td><b>${esc(r.name)}</b></td><td>${esc(r.grade + r.className)}</td><td>${esc(r.gender)}</td><td>${r.parents.map(p => `${esc(p.relation)}:${esc(p.name)}(${esc(p.phone || '漏填')})`).join('、')}</td></tr>`).join('')}</tbody>
            </table>
          </div>
        </div>
      ` : '';

      body = `
        ${stepsHtml}
        <div class="rules-box">
          <b>校验规则：</b>仅依据模板标红必填字段（<code>学生姓名</code>、<code>年级</code>、<code>班级</code>、<code>性别</code>、<code>家长1姓名</code>、<code>家长1手机号</code>）校验；同年级+同班级+同姓名+同性别归为「疑似重复」由人工勾选合并或拆分（不自动合并）；合并后每位学生仅保留前 5 位家长。
        </div>
        <div class="upload-zone">
          <div style="font-size:14px;font-weight:600;color:#14263d">上传学生表格，或一键载入完整演示数据</div>
          <div class="upload-actions">
            <button type="button" class="btn pri" data-act="load-demo">一键载入演示表格（12行）</button>
            <button type="button" class="btn" data-act="choose-csv">选择本地 CSV</button>
            <input type="file" id="stu-csv-file" accept=".csv,text/csv" hidden>
            <button type="button" class="btn" data-act="toggle-preview">${m.showPreview ? '收起示例' : '查看示例表格'}</button>
          </div>
        </div>
        ${previewHtml}
      `;
      footLeft = `<button type="button" class="btn" data-act="download-tpl">下载导入模板</button>`;
      footRight = `<button type="button" class="btn" data-act="close-import">取消</button>`;
    } else if (m.step === 2) {
      const ck = m.check;
      const tab = m.activeTab;

      let expectNew = ck.directReady.length, expectUpdate = 0, savedDuplicates = 0;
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

      let content = '';
      if (tab === 'suspect') {
        content = ck.suspectGroups.length
          ? `<div class="imp-tip">勾选同组内属于同一学生的行，点击「合并勾选行」即可合并；点击「拆分」可恢复为独立行；合并后仅保留前 5 位家长。</div>` +
            ck.suspectGroups.map(g => {
              const checkedCount = g.checkedIds.length;
              return `
                <div class="dup-grp">
                  <div class="dup-grp-hd">
                    <div class="dup-grp-title">
                      <span>${esc(g.grade)}${esc(g.className)} · ${esc(g.name)}（${esc(g.gender)}）</span>
                      <span class="dup-grp-sub">${g.existingStudent ? `系统已有 + 导入 ${g.totalRows} 行` : `导入 ${g.totalRows} 行`} → 当前 ${g.items.filter(it => it.rows.length > 0 || !it.existingStudent).length} 名学生</span>
                    </div>
                    <button type="button" class="btn sm ${checkedCount >= 2 ? 'pri' : ''}" data-merge-grp="${g.id}" ${checkedCount < 2 ? 'disabled' : ''}>合并勾选行${checkedCount >= 2 ? ` (${checkedCount})` : ''}</button>
                  </div>
                  <table class="dup-tbl">
                    <thead>
                      <tr>
                        <th style="width:36px"></th>
                        <th style="width:155px">来源 / 行号</th>
                        <th>家长信息（最多保留前 5 位）</th>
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
                            <td class="dup-parents-txt">${parents.map(p => `${esc(p.relation)} ${esc(p.name)}（${esc(p.phone)}）`).join('、')}</td>
                            <td>${statusHtml}</td>
                          </tr>
                        `;
                      }).join('')}
                    </tbody>
                  </table>
                </div>
              `;
            }).join('')
          : `<div class="stu-empty">本次导入无疑似重复学生</div>`;
      } else if (tab === 'ready') {
        content = ck.directReady.length
          ? `<table class="dup-tbl" style="border:1px solid #e5e8ef;border-radius:6px"><thead><tr><th style="width:80px">行号</th><th style="width:180px">学生信息</th><th>家长信息</th></tr></thead><tbody>${ck.directReady.map(x => `<tr><td>第 ${x.rowNo} 行</td><td><b>${esc(x.student.name)}</b>（${esc(x.student.grade + x.student.className)} · ${esc(x.student.gender)}）</td><td class="dup-parents-txt">${x.student.parents.map(p => `${esc(p.relation)} ${esc(p.name)}（${esc(p.phone)}）`).join('、')}</td></tr>`).join('')}</tbody></table>`
          : `<div class="stu-empty">暂无直接通过记录</div>`;
      } else {
        content = ck.errors.length
          ? `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><span style="font-size:12px;color:#d93025">以下 ${ck.errors.length} 行存在必填项或手机号异常，导入时将跳过。</span><button type="button" class="btn sm" data-act="download-errors">导出异常明细</button></div><table class="dup-tbl" style="border:1px solid #f5c2c0"><thead><tr><th style="width:80px">行号</th><th style="width:160px">学生信息</th><th>异常原因</th></tr></thead><tbody>${ck.errors.map(e => `<tr><td>第 ${e.rowNo} 行</td><td>${esc(e.row.name || '未填')}（${esc((e.row.grade || '') + (e.row.className || ''))}）</td><td style="color:#d93025">${esc(e.reasons.join('；'))}</td></tr>`).join('')}</tbody></table>`
          : `<div class="stu-empty">无校验异常行</div>`;
      }

      body = `
        ${stepsHtml}
        <div class="imp-tabs">
          <button type="button" class="imp-tab ${tab === 'suspect' ? 'active' : ''}" data-tab="suspect">疑似重复 <span class="cnt">${ck.suspectGroups.length}组</span></button>
          <button type="button" class="imp-tab ${tab === 'ready' ? 'active' : ''}" data-tab="ready">直接通过 <span class="cnt">${ck.directReady.length}名</span></button>
          <button type="button" class="imp-tab ${tab === 'error' ? 'active' : ''}" data-tab="error">校验异常 <span class="cnt">${ck.errors.length}行</span></button>
        </div>
        ${content}
      `;

      footLeft = `<span style="font-size:12px;color:#4e5969">预计新增 <b>${expectNew}</b> 名学生、追加 <b>${expectUpdate}</b> 名已有学生，去重合并 <b>${savedDuplicates}</b> 条</span>`;
      footRight = `<button type="button" class="btn" data-act="back-step1">上一步</button><button type="button" class="btn pri" data-act="confirm-import">确认导入</button>`;
    } else if (m.step === 3) {
      const r = m.result;
      body = `
        ${stepsHtml}
        <div class="done-box">
          <div class="done-icon">✓</div>
          <h3 class="done-title">学生批量导入完成</h3>
          <p class="done-sub">已按确认结果入库，本次共去重合并 <b>${r.savedDuplicates}</b> 条重复记录。</p>
          <div class="done-metrics">
            <div><b>${r.addedCount}</b><span>新增学生</span></div>
            <div><b>${r.updatedCount}</b><span>追加已有学生</span></div>
            <div><b style="color:#01a239">${r.savedDuplicates}</b><span>去重合并</span></div>
            <div><b style="color:#d93025">${r.skippedErrors}</b><span>跳过异常</span></div>
          </div>
        </div>
      `;
      footLeft = r.skippedErrors > 0 ? `<button type="button" class="btn" data-act="download-errors">导出异常明细</button>` : '';
      footRight = `<button type="button" class="btn pri" data-act="finish-import">完成</button>`;
    }

    return `
      <div class="mask">
        <section class="dlg" role="dialog" aria-modal="true" aria-label="批量导入学生">
          <div class="dlg-hd"><span>批量导入学生</span><button type="button" class="dlg-x" data-act="close-import" aria-label="关闭">×</button></div>
          <div class="dlg-bd">${body}</div>
          <div class="dlg-ft"><div>${footLeft}</div><div class="dlg-ft-r">${footRight}</div></div>
        </section>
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
    const ck = state.modal.check;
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
        detail: '批量导入学生完成：新增 ' + addedCount + ' 名学生、追加 ' + updatedCount + ' 名已有学生家长、去重合并 ' + savedDuplicates + ' 条重复记录、跳过 ' + ck.errors.length + ' 条异常行。',
        ip: '115.236.18.40',
        source: 'school-web'
      });
      localStorage.setItem('zxh-school-oplog-v2', JSON.stringify(opList.slice(0, 500)));
    } catch {}

    state.modal.step = 3;
    state.modal.result = { addedCount, updatedCount, savedDuplicates, skippedErrors: ck.errors.length };
    render(true);
  }

  function render(resetModalScroll = false) {
    const prevBdScroll = resetModalScroll ? 0 : (document.querySelector('.dlg-bd')?.scrollTop || 0);
    const prevWinY = window.scrollY;
    document.getElementById('app').innerHTML = renderMain() + renderImportModal() + renderConfirmDialog();
    const bd = document.querySelector('.dlg-bd');
    if (bd && !resetModalScroll) bd.scrollTop = prevBdScroll;
    window.scrollTo(0, prevWinY);
  }

  document.addEventListener('click', e => {
    const tabEl = e.target.closest('[data-tab]');
    if (tabEl && state.modal?.step === 2) { state.modal.activeTab = tabEl.dataset.tab; render(true); return; }

    // 合并勾选行
    const mBtn = e.target.closest('[data-merge-grp]');
    if (mBtn && state.modal?.check) {
      const g = state.modal.check.suspectGroups.find(x => x.id === mBtn.dataset.mergeGrp);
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
        render(false);
      }
      return;
    }

    // 拆分已合并行
    const sBtn = e.target.closest('[data-split-grp]');
    if (sBtn && state.modal?.check) {
      const g = state.modal.check.suspectGroups.find(x => x.id === sBtn.dataset.splitGrp);
      const itId = sBtn.dataset.splitIt;
      if (g) {
        const idx = g.items.findIndex(it => it.id === itId);
        if (idx >= 0) {
          const target = g.items[idx];
          const expanded = [];
          if (target.existingStudent) {
            expanded.push({ id: 'IT-S-' + Date.now() + '-e', existingStudent: target.existingStudent, rows: [] });
          }
          target.rows.forEach((r, k) => {
            expanded.push({ id: 'IT-S-' + Date.now() + '-' + k, existingStudent: null, rows: [r] });
          });
          g.items.splice(idx, 1, ...expanded);
          g.checkedIds = g.checkedIds.filter(id => id !== itId);
          render(false);
        }
      }
      return;
    }

    const actEl = e.target.closest('[data-act]');
    if (!actEl) return;
    const act = actEl.dataset.act;

    if (act === 'query') render();
    else if (act === 'reset-filter') { state.filters = { grade: '', className: '', keyword: '' }; render(); }
    else if (act === 'download-tpl') downloadTemplate();
    else if (act === 'reset-data') {
      state.confirmDialog = {
        title: '确认恢复', text: '确认恢复初始示例数据吗？确认后不可取消！',
        onOk: () => { state.students = seedStudents(); saveStudents(state.students); state.confirmDialog = null; toast('已恢复初始示例数据'); render(); }
      };
      render(false);
    } else if (act === 'open-import') {
      state.modal = { step: 1, rawRows: [], showPreview: false, check: null, activeTab: 'suspect', result: null };
      render(true);
    } else if (act === 'close-import' || act === 'finish-import') { state.modal = null; render(); }
    else if (act === 'toggle-preview') { state.modal.showPreview = !state.modal.showPreview; render(false); }
    else if (act === 'load-demo') {
      const check = runPrecheck(DEMO_ROWS, state.students);
      state.modal.rawRows = DEMO_ROWS; state.modal.check = check; state.modal.step = 2;
      state.modal.activeTab = check.suspectGroups.length ? 'suspect' : 'ready';
      render(true);
    } else if (act === 'choose-csv') document.getElementById('stu-csv-file')?.click();
    else if (act === 'back-step1') { state.modal.step = 1; render(true); }
    else if (act === 'download-errors') { if (state.modal?.check?.errors?.length) downloadErrors(state.modal.check.errors); }
    else if (act === 'confirm-import') {
      state.confirmDialog = { title: '确认导入', text: '确认按当前预检结果导入学生数据吗？确认后不可取消！', onOk: () => { state.confirmDialog = null; executeImport(); } };
      render(false);
    } else if (act === 'confirm-cancel') { state.confirmDialog = null; render(false); }
    else if (act === 'confirm-ok') { state.confirmDialog?.onOk?.(); }
  });

  document.addEventListener('change', e => {
    const f = e.target.closest('[data-filter]');
    if (f) { state.filters[f.dataset.filter] = f.value; if (f.tagName === 'SELECT') render(); return; }

    if (e.target.id === 'stu-csv-file') {
      const file = e.target.files?.[0]; e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const rows = parseCSV(String(reader.result || ''));
        if (!rows.length) { toast('未解析到有效学生数据行'); return; }
        const check = runPrecheck(rows, state.students);
        state.modal.rawRows = rows; state.modal.check = check; state.modal.step = 2;
        state.modal.activeTab = check.suspectGroups.length ? 'suspect' : 'ready';
        render(true);
      };
      reader.readAsText(file, 'utf-8');
      return;
    }

    const chkGrp = e.target.dataset.chkGrp;
    if (chkGrp && state.modal?.check) {
      const g = state.modal.check.suspectGroups.find(x => x.id === chkGrp);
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
    if (e.key === 'Enter' && e.target.matches('[data-filter="keyword"]')) render();
    else if (e.key === 'Escape') {
      if (state.confirmDialog) { state.confirmDialog = null; render(false); }
      else if (state.modal) { state.modal = null; render(); }
    }
  });

  render();
  try { if (parent !== window) parent.postMessage({ channel: 'zxh-content-v1', type: 'ready' }, location.origin); } catch {}
})();
