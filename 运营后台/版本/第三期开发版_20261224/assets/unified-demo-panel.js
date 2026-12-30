/* 上下文感知「ⓘ 演示说明」引擎（覆盖运营后台全部 41 个页面及其子页面 / 弹窗 / 抽屉）
 * 规则：
 * 1. 绝不展示任何网络异常（超时/断网/500等）按钮；
 * 2. 依据当前打开的页面、子页面、向导步骤、弹窗或抽屉，实时动态切换对应的演示按钮；
 * 3. 所有校验失败、权限不足、并发冲突轻提示文案严格对齐一期 PRD 文档原文。
 */
(() => {
  'use strict';

  const demoBtn = document.getElementById('unified-demo-btn');
  const demoPop = document.getElementById('unified-demo-pop');
  if (!demoBtn || !demoPop) return;

  // 创建顶层居中轻提示容器（高于所有 iframe 与弹窗）
  const toastHost = document.createElement('div');
  toastHost.className = 'unified-demo-toast-host';
  toastHost.setAttribute('aria-live', 'polite');
  document.body.appendChild(toastHost);

  let toastTimer = 0;
  let lastTriggeredText = '';
  let demoUndo = [];
  let demoEmptyActive = false;
  let lastCtxSig = '';
  let pollTimer = 0;

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function showToast(text, level = 'warn') {
    lastTriggeredText = text;
    clearTimeout(toastTimer);
    const icons = { warn: '!', err: '✕', perm: '⊘', info: 'i', ok: '✓' };
    toastHost.innerHTML =
      '<div class="unified-demo-toast lv-' + esc(level) + '">' +
        '<span class="udt-ico">' + (icons[level] || '!') + '</span>' +
        '<span class="udt-txt">' + esc(text) + '</span>' +
      '</div>';
    toastHost.classList.add('show');
    toastTimer = setTimeout(() => toastHost.classList.remove('show'), 3600);
    if (demoPop.classList.contains('show')) renderPanel();
  }

  function getActiveInfo() {
    const shell = window.UnifiedShell || {};
    const active = shell.active || new URLSearchParams(location.search).get('page') || '';
    const reg = shell.registry || window.UnifiedPages || { pages: {} };
    const entry = reg.pages?.[active] || { title: '运营后台', owner: '系统' };
    const frame = shell.frame || null;
    return { active, entry, frame };
  }

  function isVis(el) {
    if (!el || !el.isConnected) return false;
    const cs = el.ownerDocument.defaultView?.getComputedStyle(el);
    if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 12 && r.height > 12;
  }

  function getFrameDoc(frame) {
    try {
      if (frame && frame.contentDocument && frame.contentDocument.body) return frame.contentDocument;
    } catch {}
    return null;
  }

  function getOpenOverlay(doc) {
    if (!doc) return null;
    const selectors = [
      'dialog[open]',
      '.modal.show',
      '.modal.open',
      '.dlg',
      '.mc-dlg',
      '.mc-drawer',
      '.drawer.show',
      '#dd.show',
      '#dd-bg.show #dd',
      '.cs-modal.show',
      '.fb-modal.show',
      '.nt-modal.show',
      '[role="dialog"]',
      '.el-dialog__wrapper',
    ];
    const found = [];
    for (const sel of selectors) {
      doc.querySelectorAll(sel).forEach(el => {
        if (isVis(el) && !el.closest('#demo-pop')) found.push(el);
      });
    }
    if (!found.length) return null;
    const topEl = found[found.length - 1];
    const titleEl = topEl.querySelector(
      '#dd-title, .mc-dh > span, .modal-hd, .dh, .modal-title, .dlg-hd, .dlg-title, .cs-mh, .drawer-title, header h2, header h3, h2, h3, .title, .hd b'
    );
    const title = (titleEl?.textContent || topEl.getAttribute('aria-label') || '').replace(/[×✕]/g, '').trim();
    return { el: topEl, title };
  }

  function detectSubpage(active, doc) {
    if (!doc) return '';
    const txt = (doc.body?.innerText || '').slice(0, 3500);
    // 家校通知向导/子页检测
    if (active === 'family-notice') {
      if (/第\s*1\s*步|选择学校/.test(txt) && doc.querySelector('.step-item.active, .wizard-step, [data-step="1"]')) {
        const activeStep = doc.querySelector('.step-item.active, .nt-step.active, .is-active');
        const st = activeStep?.textContent || '';
        if (/第\s*1\s*步|选择学校/.test(st)) return 'notice.step1';
        if (/第\s*2\s*步|填写内容/.test(st)) return 'notice.step2';
        if (/第\s*3\s*步|准备发布/.test(st)) return 'notice.step3';
      }
      if (/阅读统计|已读名单|未读名单|班级汇总/.test(txt) && doc.querySelector('.stat-view, #stat-view, [data-view="stat"]')) return 'notice.stat';
      const h = (doc.querySelector('h1, h2, .page-title, .subpage-title, .nt-hd')?.textContent || '').trim();
      if (/阅读统计/.test(h)) return 'notice.stat';
      if (/第\s*1\s*步|选择学校/.test(h)) return 'notice.step1';
      if (/第\s*2\s*步|填写内容/.test(h)) return 'notice.step2';
      if (/第\s*3\s*步|准备发布/.test(h)) return 'notice.step3';
      if (/代发通知|编辑通知/.test(h)) {
        if (/发布对象|查收方式|定时发送/.test(txt)) return 'notice.step3';
        if (/正文|附件|通知标题/.test(txt)) return 'notice.step2';
        return 'notice.step1';
      }
      return 'notice.list';
    }
    // 客服管理子页检测
    if (active === 'customer-service.list') {
      if (/返回机构列表|设为默认客服|关联代理商|机构客服/.test(txt) && /新增客服/.test(txt) && /联系电话/.test(txt)) {
        return 'cs.detail';
      }
      return 'cs.orgList';
    }
    // 德育积分卡 · 办理明细订单详情子页检测
    if (active === 'moralCard.orders' && doc.querySelector('#odt-main')) {
      return 'moralCard.orderDetail';
    }
    // 德育积分卡套餐子页检测（代理商账号 / 直营学校账号共用）
    if ((active === 'channel.agentManagement' || active === 'legacy.schoolManagement') && doc.querySelector('[data-mc-pkg-page]')) {
      return 'moralCard.pkgConfig';
    }
    // 学校账号 / 监管账号编辑与重置密码子页检测
    if (active === 'legacy.schoolManagement' || active === 'legacy.regulatoryManagement') {
      if (/重置密码|重复密码/.test(txt) && doc.querySelector('[data-reset-password]')) return 'account.resetPwd';
      if (/校徽文案替换|替换类型/.test(txt) && doc.querySelector('[data-badge-config], .badge-config-card, [name*="badge"], select')) {
        return active === 'legacy.regulatoryManagement' ? 'badge.regEdit' : 'badge.schoolEdit';
      }
      if (/基础信息|保存/.test(txt) && doc.querySelector('.subpage-back, .page-back')) {
        return active === 'legacy.regulatoryManagement' ? 'badge.regEdit' : 'badge.schoolEdit';
      }
      return active === 'legacy.regulatoryManagement' ? 'account.regList' : 'account.schoolList';
    }
    return '';
  }

  // 全部场景按钮配置（严格对齐一期 PRD 轻提示，不含任何网络异常）
  function buildScenario(ctx) {
    const { active, entry, subpage, overlay } = ctx;
    const ovTitle = overlay?.title || '';

    // ===== 1. 家校通知 =====
    if (active === 'family-notice') {
      if (overlay && /预览/.test(ovTitle)) {
        return {
          label: '家校通知 · 预览弹窗',
          allowEmpty: false,
          groups: [
            {
              title: '状态变更 / 删除拦截（PRD 原文）',
              items: [
                { t: '通知已被老师删除', msg: '该通知已由发布老师删除，内容不可查看', lv: 'err' },
              ],
            },
            {
              title: '权限不足（PRD 原文）',
              items: [
                { t: '无导出 PDF 权限', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
                { t: '无查看权限', msg: '当前账号没有家校通知权限，请联系管理员。', lv: 'perm' },
              ],
            },
          ],
        };
      }
      if (overlay && /删除/.test(ovTitle)) {
        return {
          label: '家校通知 · 删除确认弹窗',
          allowEmpty: false,
          groups: [
            {
              title: '并发冲突 / 权限拦截（PRD 原文）',
              items: [
                { t: '越权删除该学校通知', msg: '当前账号无权操作该学校。', lv: 'perm' },
                { t: '停留期间删除权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
                { t: '已被他人删除或修改', msg: '已被修改，本次修改无法提交。', lv: 'err' },
              ],
            },
          ],
        };
      }
      if (subpage === 'notice.step1') {
        return {
          label: '代发通知 · 第 1 步（选择学校）',
          allowEmpty: true,
          groups: [
            {
              title: '校验失败（PRD 原文）',
              items: [
                { t: '未选学校点下一步', msg: '请先选择目标学校', lv: 'warn' },
              ],
            },
            {
              title: '权限不足（PRD 原文）',
              items: [
                { t: '越权选择未授权学校', msg: '当前账号无权操作该学校。', lv: 'perm' },
                { t: '停留期间权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
              ],
            },
          ],
        };
      }
      if (subpage === 'notice.step2') {
        return {
          label: '代发 / 编辑通知 · 第 2 步（填写内容）',
          allowEmpty: false,
          groups: [
            {
              title: '校验失败（PRD 原文）',
              items: [
                { t: '标题为空', msg: '请输入通知标题', lv: 'warn' },
                { t: '标题超过 50 字', msg: '通知标题不能超过 50 字', lv: 'warn' },
                { t: '正文内容为空', msg: '请至少填写一条通知正文内容', lv: 'warn' },
                { t: '附件超出 9 份上限', msg: '附件合计最多添加 9 份', lv: 'warn' },
                { t: '链接格式不合法', msg: '请输入正确的链接地址（以 http:// 或 https:// 开头）', lv: 'warn' },
              ],
            },
            {
              title: '并发冲突 / 权限拦截（PRD 原文）',
              items: [
                { t: '已被他人修改无法提交', msg: '已被修改，本次修改无法提交。', lv: 'err' },
                { t: '停留期间写权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
              ],
            },
          ],
        };
      }
      if (subpage === 'notice.step3') {
        return {
          label: '代发 / 编辑通知 · 第 3 步（准备发布）',
          allowEmpty: false,
          groups: [
            {
              title: '校验失败（PRD 原文）',
              items: [
                { t: '未选择发布对象', msg: '请先选择发布对象', lv: 'warn' },
                { t: '定时时间早于当前时间', msg: '定时发送时间须晚于当前时间', lv: 'warn' },
                { t: '编辑态自动清空发布对象提示', msg: '编辑通知需重新确认发布对象，请重新选择', lv: 'info' },
              ],
            },
            {
              title: '并发冲突 / 权限拦截（PRD 原文）',
              items: [
                { t: '并发修改无法提交', msg: '已被修改，本次修改无法提交。', lv: 'err' },
                { t: '无权操作该学校', msg: '当前账号无权操作该学校。', lv: 'perm' },
                { t: '停留期间权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
              ],
            },
          ],
        };
      }
      if (subpage === 'notice.stat') {
        return {
          label: '家校通知 · 阅读统计子页',
          allowEmpty: true,
          groups: [
            {
              title: '权限不足 / 状态变更（PRD 原文）',
              items: [
                { t: '通知已被老师删除', msg: '该通知已由发布老师删除，内容不可查看', lv: 'err' },
                { t: '停留期间查看权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
              ],
            },
          ],
        };
      }
      return {
        label: '家校通知 · 列表页',
        allowEmpty: true,
        groups: [
          {
            title: '权限不足（PRD 原文）',
            items: [
              { t: '无页面查看权限', msg: '当前账号没有家校通知权限，请联系管理员。', lv: 'perm' },
              { t: '无权操作该学校', msg: '当前账号无权操作该学校。', lv: 'perm' },
              { t: '停留期间权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
            ],
          },
          {
            title: '并发冲突 / 状态变更（PRD 原文）',
            items: [
              { t: '通知已被发布老师删除', msg: '该通知已由发布老师删除，内容不可查看', lv: 'err' },
              { t: '编辑提交时已被他人修改', msg: '已被修改，本次修改无法提交。', lv: 'err' },
            ],
          },
        ],
      };
    }

    // ===== 2. 客服管理 =====
    if (active === 'customer-service.list') {
      if (overlay && /新增|编辑/.test(ovTitle)) {
        return {
          label: '客服管理 · ' + (ovTitle || '新增/编辑客服弹窗'),
          allowEmpty: false,
          groups: [
            {
              title: '表单校验失败（PRD 原文）',
              items: [
                { t: '客服姓名为空', msg: '请输入客服姓名', lv: 'warn' },
                { t: '电话含非数字字符', msg: '联系电话仅支持输入纯数字', lv: 'warn' },
                { t: '同机构联系电话重复', msg: '该联系电话已存在，请更换', lv: 'warn' },
                { t: '工作时间倒挂', msg: '结束时间须晚于开始时间', lv: 'warn' },
              ],
            },
            {
              title: '并发冲突 / 权限拦截（PRD 原文）',
              items: [
                { t: '客服资料已被他人修改', msg: '客服信息已更新，请重新打开后操作', lv: 'err' },
                { t: '停留期间权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
              ],
            },
          ],
        };
      }
      if (overlay && /删除/.test(ovTitle)) {
        return {
          label: '客服管理 · 删除客服确认弹窗',
          allowEmpty: false,
          groups: [
            {
              title: '业务拦截 / 并发冲突（PRD 原文）',
              items: [
                { t: '平台默认客服不可删除', msg: '当前客服为运营平台默认客服，请先切换平台默认客服后再删除。', lv: 'err' },
                { t: '客服已被他人更新', msg: '客服信息已更新，请重新打开后操作', lv: 'err' },
                { t: '停留期间删除权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
              ],
            },
          ],
        };
      }
      if (overlay && /关联学校/.test(ovTitle)) {
        return {
          label: '客服管理 · 关联学校弹窗',
          allowEmpty: true,
          groups: [
            {
              title: '校验失败 / 并发冲突（PRD 原文）',
              items: [
                { t: '未变更勾选直接确定', msg: '关联学校未发生变化', lv: 'warn' },
                { t: '关联关系已被他人更新', msg: '客服信息已更新，请重新打开后操作', lv: 'err' },
                { t: '停留期间权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
              ],
            },
          ],
        };
      }
      if (overlay && /关联代理商/.test(ovTitle)) {
        return {
          label: '客服管理 · 关联代理商弹窗',
          allowEmpty: true,
          groups: [
            {
              title: '业务拦截 / 权限校验（PRD 原文）',
              items: [
                { t: '解绑代理商默认客服拦截', msg: '该客服当前是【代理商名称】的默认客服，请先切换该代理商默认客服后再解除关联。', lv: 'err' },
                { t: '非平台客服越权关联', msg: '仅平台客服可关联代理商', lv: 'perm' },
                { t: '关联关系已被他人更新', msg: '客服信息已更新，请重新打开后操作', lv: 'err' },
              ],
            },
          ],
        };
      }
      if (subpage === 'cs.detail') {
        return {
          label: '客服管理 · 机构客服详情子页',
          allowEmpty: true,
          groups: [
            {
              title: '默认客服 / 删除拦截（PRD 原文）',
              items: [
                { t: '默认客服并发冲突', msg: '默认客服已更新，请重新打开后操作', lv: 'err' },
                { t: '平台默认客服不可删', msg: '当前客服为运营平台默认客服，请先切换平台默认客服后再删除。', lv: 'err' },
                { t: '非平台客服关联代理商', msg: '仅平台客服可关联代理商', lv: 'perm' },
              ],
            },
            {
              title: '权限不足（PRD 原文）',
              items: [
                { t: '停留期间操作权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
              ],
            },
          ],
        };
      }
      return {
        label: '客服管理 · 机构汇总列表页',
        allowEmpty: true,
        groups: [
          {
            title: '权限不足（PRD 原文）',
            items: [
              { t: '无客服管理查看权限', msg: '当前账号没有客服管理权限，请联系管理员。', lv: 'perm' },
              { t: '停留期间权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
            ],
          },
          {
            title: '并发冲突（PRD 原文）',
            items: [
              { t: '客服资料已被他人修改', msg: '客服信息已更新，请重新打开后操作', lv: 'err' },
              { t: '默认客服已被他人切换', msg: '默认客服已更新，请重新打开后操作', lv: 'err' },
            ],
          },
        ],
      };
    }

    // ===== 3. 用户反馈（反馈回复 / 用户数据查询 / 常见问题配置） =====
    if (active === 'feedback.replies' || active === 'feedback.user-data' || active === 'feedback.faqs') {
      if (active === 'feedback.user-data') {
        return {
          label: '用户数据查询 · ' + (ovTitle || '列表页'),
          allowEmpty: true,
          groups: [
            {
              title: '完整资料示例快速跳转',
              items: [
                { t: '家长完整资料', profile: 'mini-parent', lv: 'info' },
                { t: '老师完整资料', profile: 'mini-teacher', lv: 'info' },
                { t: '学校完整资料', profile: 'school-user', lv: 'info' },
                { t: '代理商完整资料', profile: 'agent-user', lv: 'info' },
              ],
            },
            {
              title: '权限不足（PRD 原文）',
              items: [
                { t: '无用户数据查看权限', msg: '当前账号没有用户数据查询权限，请联系管理员。', lv: 'perm' },
                { t: '停留期间权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
              ],
            },
          ],
        };
      }
      if (active === 'feedback.faqs') {
        return {
          label: '常见问题配置 · ' + (ovTitle || '列表页'),
          allowEmpty: true,
          groups: [
            {
              title: '校验失败（PRD 原文）',
              items: [
                { t: '问题标题超 30 字', msg: '问题标题最多 30 字', lv: 'warn' },
                { t: '问题答案超 500 字', msg: '问题答案最多 500 字', lv: 'warn' },
                { t: '标题或答案为空', msg: '请完整填写问题标题与答案', lv: 'warn' },
              ],
            },
            {
              title: '权限不足 / 并发冲突（PRD 原文）',
              items: [
                { t: '停留期间权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
                { t: '常见问题已被他人修改', msg: '记录已更新，请重新核对后操作。', lv: 'err' },
              ],
            },
          ],
        };
      }
      if (overlay && /回复|反馈详情/.test(ovTitle)) {
        return {
          label: '反馈回复 · 回复/详情弹窗',
          allowEmpty: false,
          groups: [
            {
              title: '校验失败 / 状态拦截（PRD 原文）',
              items: [
                { t: '回复内容为空', msg: '请输入回复内容', lv: 'warn' },
                { t: '当前反馈已回复不可重复提交', msg: '当前反馈已回复', lv: 'warn' },
              ],
            },
            {
              title: '并发冲突 / 权限拦截（PRD 原文）',
              items: [
                { t: '已被其他人员抢先回复', msg: '该反馈已被其他人员回复，请刷新查看最新状态。', lv: 'err' },
                { t: '停留期间回复权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
              ],
            },
          ],
        };
      }
      return {
        label: entry.title + ' · 列表页',
        allowEmpty: true,
        groups: [
          {
            title: '权限不足（PRD 原文）',
            items: [
              { t: '无反馈回复权限', msg: '当前账号没有反馈回复权限，请联系管理员。', lv: 'perm' },
              { t: '停留期间权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
            ],
          },
          {
            title: '并发冲突（PRD 原文）',
            items: [
              { t: '已被其他人员回复', msg: '该反馈已被其他人员回复，请刷新查看最新状态。', lv: 'err' },
            ],
          },
        ],
      };
    }

    // ===== 4. 监管账号 / 学校账号（含校徽文案配置 & 重置密码） =====
    if (active === 'legacy.schoolManagement' || active === 'legacy.regulatoryManagement') {
      if (overlay && /选择学校/.test(ovTitle)) {
        return {
          label: '校徽文案配置 · 选择学校弹窗',
          allowEmpty: true,
          groups: [
            {
              title: '并发冲突 / 权限拦截（PRD 原文）',
              items: [
                { t: '无配置操作权限', msg: '当前账号没有操作权限，请联系管理员。', lv: 'perm' },
                { t: '停留期间权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
                { t: '账号配置已被他人更新', msg: '账号配置已更新，请刷新页面核对后再操作。', lv: 'err' },
              ],
            },
          ],
        };
      }
      if (subpage === 'account.resetPwd') {
        return {
          label: entry.title + ' · 重置密码子页',
          allowEmpty: false,
          groups: [
            {
              title: '密码校验失败',
              items: [
                { t: '必填项未填写', msg: '此项必填', lv: 'warn' },
                { t: '密码复杂度不达标', msg: '密码长度6-20位，数字、英文、特殊字符组合至少包含2种', lv: 'warn' },
                { t: '两次密码输入不一致', msg: '两次密码不一致', lv: 'warn' },
              ],
            },
            {
              title: '权限拦截',
              items: [
                { t: '停留期间权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
              ],
            },
          ],
        };
      }
      if (subpage === 'badge.regEdit' || subpage === 'badge.schoolEdit') {
        return {
          label: (subpage === 'badge.regEdit' ? '监管账号' : '学校账号') + ' · 校徽文案配置编辑页',
          allowEmpty: false,
          groups: [
            {
              title: '校验失败（PRD 原文）',
              items: [
                { t: '开启替换但未选替换类型', msg: '请选择校徽替换类型', lv: 'warn' },
                { t: '同步关闭后脱管学校提示', msg: '已勾选学校维持监管配置，未勾选学校将恢复为默认文案', lv: 'info' },
              ],
            },
            {
              title: '权限不足 / 并发冲突（PRD 原文）',
              items: [
                { t: '无校徽文案配置权限', msg: '当前账号没有操作权限，请联系管理员。', lv: 'perm' },
                { t: '停留期间写权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
                { t: '并发修改无法保存', msg: '账号配置已更新，请刷新页面核对后再操作。', lv: 'err' },
              ],
            },
          ],
        };
      }
      return {
        label: entry.title + ' · 列表页',
        allowEmpty: true,
        groups: [
          {
            title: '权限不足 / 并发冲突（PRD 原文）',
            items: [
              { t: '无查看/操作权限', msg: '当前账号没有操作权限，请联系管理员。', lv: 'perm' },
              { t: '停留期间权限被回收', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
              { t: '账号配置已被他人更新', msg: '账号配置已更新，请刷新页面核对后再操作。', lv: 'err' },
            ],
          },
        ],
      };
    }

    // ===== 5. 操作日志 =====
    if (active === 'legacy.operationLog') {
      if (overlay && /操作日志详情/.test(ovTitle)) {
        return {
          label: '操作日志 · 详情抽屉',
          allowEmpty: false,
          groups: [
            {
              title: '交互提示 / 权限拦截（PRD 原文）',
              items: [
                { t: '复制业务单号成功', msg: '已复制', lv: 'ok' },
                { t: '停留期间查看权限被回收', msg: '暂无操作日志查看权限', lv: 'perm' },
              ],
            },
          ],
        };
      }
      return {
        label: '操作日志 · 列表页',
        allowEmpty: true,
        groups: [
          {
            title: '权限不足 / 导出拦截（PRD 原文）',
            items: [
              { t: '无操作日志查看权限', msg: '暂无操作日志查看权限', lv: 'perm' },
              { t: '无操作日志导出权限', msg: '暂无导出权限', lv: 'perm' },
              { t: '当前无数据点导出', msg: '当前无数据可导出', lv: 'warn' },
            ],
          },
        ],
      };
    }

    // ===== 6. 运营指标（二期 PRD 原文对齐） =====
    if (active === 'channel.opsIndicators') {
      if (overlay) {
        return {
          label: '运营指标 · ' + (ovTitle || '当前待认领明细弹窗'),
          allowEmpty: true,
          groups: [
            {
              title: '导出校验与权限拦截（二期 PRD 原文）',
              items: [
                { t: '筛选结果为空点导出', msg: '当前筛选结果为空，无可导出记录', lv: 'warn' },
                { t: '无报表导出权限', msg: '暂无导出权限', lv: 'perm' },
                { t: '越出管辖关系范围', msg: '暂无对应关系权限', lv: 'perm' },
              ],
            },
            {
              title: '账号与登录校验（二期 PRD 原文）',
              items: [
                { t: '账号停用/异常', msg: '当前账号异常，请联系管理员', lv: 'err' },
                { t: '登录会话过期', msg: '当前登录状态失效，请重新登录', lv: 'warn' },
              ],
            },
          ],
        };
      }
      return {
        label: '运营指标 · 概览看板',
        allowEmpty: true,
        groups: [
          {
            title: '筛选与导出校验失败（二期 PRD 原文）',
            items: [
              { t: '自定义日期未选齐', msg: '请选择完整的开始日期和结束日期', lv: 'warn' },
              { t: '开始日期晚于结束日期', msg: '开始日期不能晚于结束日期', lv: 'warn' },
              { t: '结束日期晚于数据更新时间', msg: '结束日期不能晚于数据更新时间 2026-10-10', lv: 'warn' },
              { t: '自定义日期超 366 天', msg: '自定义日期最长支持 366 个自然日', lv: 'warn' },
              { t: '筛选结果为空点导出', msg: '当前筛选结果为空，无可导出记录', lv: 'warn' },
            ],
          },
          {
            title: '账号与权限拦截（二期 PRD 原文）',
            items: [
              { t: '无运营指标查看权限', msg: '暂无运营指标权限', lv: 'perm' },
              { t: '无报表导出权限', msg: '暂无导出权限', lv: 'perm' },
              { t: '越出管辖关系范围', msg: '暂无对应关系权限', lv: 'perm' },
              { t: '账号停用/异常', msg: '当前账号异常，请联系管理员', lv: 'err' },
              { t: '登录会话过期', msg: '当前登录状态失效，请重新登录', lv: 'warn' },
            ],
          },
        ],
      };
    }

    // ===== 7. 办理统计（含二期新增「全部订单」页签，共用订单详情、确认下单、发货、制作明细弹窗） =====
    if (active === 'legacy.statisticsHandle') {
      const pgName = '办理统计';
      const frameDoc = getFrameDoc(getActiveInfo().frame);
      const curTabBtn = frameDoc?.querySelector('#st-tabs button.on');
      const curTabName = (curTabBtn?.childNodes?.[0]?.textContent || curTabBtn?.textContent || '').trim().replace(/\s+\d+$/, '');
      if (overlay && /制作明细|制作包/.test(ovTitle)) {
        return {
          label: pgName + ' · 导出制作明细弹窗',
          allowEmpty: true,
          groups: [
            {
              title: '制作包生成 / 下载 / 权限（二期 PRD 原文）',
              items: [
                { t: '按最新规则重生成制作包', msg: '已按最新校徽编号规则重新生成制作包', lv: 'ok' },
                { t: '下载原制作包', msg: '已下载原制作包（.zip）', lv: 'ok' },
                { t: '无明细导出权限', msg: '暂无明细导出权限', lv: 'perm' },
                { t: '越出管辖关系范围', msg: '暂无对应关系权限', lv: 'perm' },
              ],
            },
          ],
        };
      }
      if (overlay && /确认下单/.test(ovTitle)) {
        return {
          label: pgName + ' · 确认下单弹窗',
          allowEmpty: false,
          groups: [
            {
              title: '并发复核 / 权限拦截（二期 PRD 原文）',
              items: [
                { t: '已被同事抢先确认下单', msg: '该单刚被其他人员确认下单，请刷新后查看', lv: 'err' },
                { t: '无满足生产条件记录', msg: '当前无满足生产条件的有效记录', lv: 'warn' },
                { t: '无确认下单权限', msg: '暂无确认下单权限', lv: 'perm' },
                { t: '越出管辖关系范围', msg: '暂无对应关系权限', lv: 'perm' },
              ],
            },
          ],
        };
      }
      if (overlay && /发货/.test(ovTitle)) {
        return {
          label: pgName + ' · 发货弹窗',
          allowEmpty: false,
          groups: [
            {
              title: '表单校验 / 并发复核（二期 PRD 原文）',
              items: [
                { t: '未选择承运商', msg: '请选择承运商', lv: 'warn' },
                { t: '未填写物流单号', msg: '请输入物流单号', lv: 'warn' },
                { t: '已被同事抢先发货', msg: '该批次刚被其他人员发货，请刷新后查看', lv: 'err' },
                { t: '无发货权限', msg: '暂无发货权限', lv: 'perm' },
              ],
            },
          ],
        };
      }
      if (overlay && /订单详情|办理详情|未办学生/.test(ovTitle)) {
        return {
          label: pgName + ' · ' + ovTitle,
          allowEmpty: true,
          groups: [
            {
              title: '筛选校验 / 权限拦截（二期 PRD 原文）',
              items: [
                { t: '开始日期晚于结束日期', msg: '开始日期不能晚于结束日期', lv: 'warn' },
                { t: '无查看权限', msg: '暂无查看权限', lv: 'perm' },
                { t: '越出管辖关系范围', msg: '暂无对应关系权限', lv: 'perm' },
              ],
            },
          ],
        };
      }
      return {
        label: pgName + ' · ' + (curTabName || '列表页'),
        allowEmpty: true,
        groups: [
          {
            title: '筛选校验 / 并发复核（二期 PRD 原文）',
            items: [
              { t: '直营学校未维护收货地址拦截', msg: '学校收货地址未完善，请联系学校维护收货地址后再确认下单', lv: 'err' },
              { t: '下单时间开始晚于结束', msg: '开始日期不能晚于结束日期', lv: 'warn' },
              { t: '已被同事抢先确认下单', msg: '该单刚被其他人员确认下单，请刷新后查看', lv: 'err' },
              { t: '已被同事抢先发货', msg: '该批次刚被其他人员发货，请刷新后查看', lv: 'err' },
            ],
          },
          {
            title: '账号与权限拦截（二期 PRD 原文）',
            items: [
              { t: '无页面查看权限', msg: '暂无' + pgName + '权限', lv: 'perm' },
              { t: '无确认下单权限', msg: '暂无确认下单权限', lv: 'perm' },
              { t: '无明细导出权限', msg: '暂无明细导出权限', lv: 'perm' },
              { t: '无发货权限', msg: '暂无发货权限', lv: 'perm' },
              { t: '越出管辖关系范围', msg: '暂无对应关系权限', lv: 'perm' },
              { t: '账号停用/异常', msg: '当前账号异常，请联系管理员', lv: 'err' },
              { t: '登录会话过期', msg: '当前登录状态失效，请重新登录', lv: 'warn' },
            ],
          },
        ],
      };
    }

    // ===== 7.5 德育点评卡套餐配置子页 / 德育点评卡四大业务页 / 代理商钱包 =====
    if (subpage === 'moralCard.pkgConfig') {
      const isAgentPkg = active === 'channel.agentManagement';
      if (overlay && /德育(点评|积分)卡套餐/.test(ovTitle)) {
        const formItems = [
          { t: '快捷填入 · 标准产品样式图', frameAct: 'fillSamplePreview', lv: 'info' },
          { t: '快捷填入 · 标准正反面印刷PDF', frameAct: 'fillSamplePdf', lv: 'info' },
          { t: '未选择点评卡款式', msg: '请选择德育点评卡款式', lv: 'warn' },
          { t: '所选款式已停用拦截', msg: '所选款式在产品型号管理中处于停用状态，禁止提交，请更换启用款式', lv: 'err' },
          ...(isAgentPkg
            ? [{ t: '代理商款式未获授权拦截', msg: '所选款式未向当前代理商授权，禁止提交', lv: 'err' }]
            : []),
          { t: '套餐名称为空', msg: '请输入套餐名称', lv: 'warn' },
          { t: '未上传产品样式图', msg: '请上传产品样式图', lv: 'warn' },
          { t: '未上传正反面版式PDF矢量文件', msg: '请上传包含正反面版式的 PDF 矢量文件', lv: 'warn' },
        ];
        return {
          label: '德育点评卡套餐 · 新增/编辑套餐弹窗（已移除适用年级，单选款式下拉）',
          allowEmpty: false,
          groups: [
            {
              title: '演示快捷填充与表单校验（v0.5 PRD 定稿）',
              items: formItems,
            },
            {
              title: '权限与并发冲突（v0.5 PRD 定稿）',
              items: [
                { t: '无套餐配置权限', msg: '暂无德育点评卡套餐配置权限', lv: 'perm' },
                { t: '已被其他运营并发修改', msg: '当前套餐配置已被其他人修改，请刷新后重试', lv: 'err' },
              ],
            },
          ],
        };
      }
      return {
        label: entry.title + ' · 德育点评卡套餐子页',
        allowEmpty: true,
        groups: [
          {
            title: '基础设置与套餐启用校验（v0.5 PRD 定稿）',
            items: [
              { t: '单次最少定制大于单次最多定制', msg: '单次最少定制张数不能大于单次最多定制张数', lv: 'warn' },
              { t: '默认单次超出最少/最多范围', msg: '每种点评卡默认单次张数须不少于单次最少定制数且不超过单次最多定制数', lv: 'warn' },
              { t: '办理起始日大于结束日', msg: '办理起始日期不能晚于结束日期', lv: 'warn' },
              { t: '套餐含已停用款式保存拦截', msg: '套餐关联的款式在产品型号管理中处于停用状态，禁止提交，请修改或删除后再保存', lv: 'err' },
              { t: '开启状态未配置任何套餐', msg: '开启德育点评卡办理时，请至少新增 1 个点评卡套餐', lv: 'warn' },
            ],
          },
          {
            title: '权限与并发拦截（v0.5 PRD 定稿）',
            items: [
              { t: '无套餐配置权限', msg: '暂无德育点评卡套餐配置权限', lv: 'perm' },
              { t: '已被他人并发更新', msg: '当前套餐配置已被其他人修改，请刷新后重试', lv: 'err' },
            ],
          },
        ],
      };
    }

    if (active === 'channel.productModel') {
      return {
        label: '产品型号管理' + (ovTitle ? ' · ' + ovTitle : ''),
        allowEmpty: !overlay,
        groups: [
          {
            title: '产品类型与动态渠道价兜底校验（v0.5 PRD 定稿）',
            items: [
              { t: '未选择产品类型', msg: '请选择产品类型', lv: 'warn' },
              { t: '编辑时产品类型不可修改', msg: '产品类型创建后不可修改', lv: 'warn' },
              { t: '型号编码重复', msg: '该产品型号编码已存在，请修改后重试', lv: 'warn' },
              { t: '基准拿货价高于最高销售价', msg: '最高销售价不能低于代理拿货基准价', lv: 'warn' },
              { t: '调价导致折后渠道拿货价超出最高销售价阻断', msg: '无法保存：A级代理按系数 2.50 折算型号「二维码标准点评卡（MC-QR-01）」渠道拿货价 ¥6.25 高于最高销售价 ¥5.00，请同步调整', lv: 'err' },
              { t: '调价导致折后渠道拿货价低于 ¥0.01 阻断', msg: '无法保存：按系数 0.10 折算型号「二维码标准点评卡（MC-QR-01）」渠道拿货价 ¥0.00 低于 ¥0.01，请重新调整基准价', lv: 'err' },
              { t: '型号已被授权或套餐引用不可删除', msg: '该产品型号已被授权或套餐引用，不可删除，仅支持停用', lv: 'err' },
            ],
          },
          {
            title: '权限与并发拦截（v0.5 PRD 定稿）',
            items: [
              { t: '无产品型号维护权限', msg: '暂无产品型号管理权限', lv: 'perm' },
              { t: '已被他人修改', msg: '数据已更新，请重新打开后重试', lv: 'err' },
            ],
          },
        ],
      };
    }

    if (active === 'channel.agentLevel') {
      return {
        label: '代理等级策略' + (ovTitle ? ' · ' + ovTitle : ''),
        allowEmpty: !overlay,
        groups: [
          {
            title: '双代理系数（0.10～9.99）与动态兜底校验（v0.5 PRD 定稿）',
            items: [
              { t: '校徽/点评卡代理系数超出 0.10～9.99 范围', msg: '校徽代理系数与点评卡代理系数均须在 0.10～9.99 之间（最多两位小数）', lv: 'warn' },
              { t: '折后渠道拿货价超出最高销售价阻断', msg: '型号「二维码标准点评卡（MC-QR-01）」按点评卡代理系数 5.00 折算渠道拿货价（¥6.00）超出最高销售价（¥5.00），请调低系数或先上调最高销售价', lv: 'err' },
              { t: '折后渠道拿货价低于 ¥0.01 阻断', msg: '型号「二维码标准点评卡（MC-QR-01）」按点评卡代理系数折算渠道拿货价低于 ¥0.01，请重新调整系数', lv: 'err' },
              { t: '未勾选任何授权产品型号', msg: '请至少选择 1 个启用中的产品型号', lv: 'warn' },
              { t: '勾选了已停用产品型号拦截', msg: '所选产品包含已停用型号，请取消勾选后再提交', lv: 'err' },
            ],
          },
          {
            title: '权限与并发拦截（v0.5 PRD 定稿）',
            items: [
              { t: '无代理等级策略权限', msg: '暂无代理等级策略维护权限', lv: 'perm' },
              { t: '已被他人修改', msg: '数据已更新，请刷新后重试', lv: 'err' },
            ],
          },
        ],
      };
    }

    if (active === 'moralCard.statistics') {
      return {
        label: '德育点评卡 · 办理统计' + (ovTitle ? ' · ' + ovTitle : ''),
        allowEmpty: !overlay || !!overlay.el.querySelector('table'),
        groups: [
          {
            title: '交互模拟、快照一致性与制卡包（含 18 位卡号 & 二维码地址）',
            items: [
              { t: '模拟确认生产前明细并发变更（点确认生产触发快照拦截）', frameAct: 'simulateBatchChanged', lv: 'info' },
              { t: '确认生产快照不一致拦截', msg: '订单有变化，请刷新后重试', lv: 'err' },
              { t: '直营学校未维护收货地址拦截', msg: '学校收货地址未完善，请联系学校维护收货地址后再确认生产', lv: 'err' },
              { t: '下单时间开始晚于结束', msg: '开始日期不能晚于结束日期', lv: 'warn' },
              { t: '发货未填写物流单号', msg: '请输入有效的物流单号（至少 6 位字母或数字）', lv: 'warn' },
              { t: '已被同事抢先发货', msg: '该批次刚被其他人员登记发货，请刷新后查看', lv: 'err' },
            ],
          },
          {
            title: '权限拦截（v0.5 PRD 定稿）',
            items: [
              { t: '无点评卡办理统计查看权限', msg: '暂无德育点评卡办理统计权限', lv: 'perm' },
              { t: '无确认生产权限', msg: '暂无确认生产权限', lv: 'perm' },
              { t: '无制作包导出权限', msg: '暂无明细导出权限', lv: 'perm' },
              { t: '无批次发货权限', msg: '暂无发货权限', lv: 'perm' },
            ],
          },
        ],
      };
    }

    if (active === 'moralCard.orders') {
      const isDetailSub = subpage === 'moralCard.orderDetail';
      return {
        label: '德育点评卡 · 办理明细（5 态）' + (isDetailSub ? ' · 订单详情子页面' : '') + (ovTitle ? ' · ' + ovTitle : ''),
        allowEmpty: !overlay || !!overlay.el.querySelector('table'),
        groups: [
          {
            title: isDetailSub ? '整单取消/整单退款、已有卡使用拦截与 MCA 互斥校验' : '模拟提单、整单退款、已有卡使用拦截与 MCA 互斥校验（v0.5 PRD）',
            items: isDetailSub ? [
              { t: '模拟该订单已有卡片投入使用（拦截整单取消/退款）', frameAct: 'simulateUsedCardBlockRefund', lv: 'info' },
              { t: '订单已有卡片投入使用拦截', msg: '该订单已有卡片投入使用，不可取消或退款', lv: 'err' },
              { t: '存在待审核退款申请时禁取消办理', msg: '当前办理记录存在待审核的退款申请，请先处理退款审核后再操作', lv: 'err' },
              { t: '取消办理未填写取消说明', msg: '请填写取消说明', lv: 'warn' },
              { t: '直接退款未填写退款说明（1～100字）', msg: '请填写退款说明', lv: 'warn' },
              { t: '已收货不支持取消或线上退款', msg: '当前记录状态不支持取消办理', lv: 'err' },
            ] : [
              { t: '模拟学校提交点评卡办理记录（二维码点评卡排首位，面值 1～999）', frameAct: 'openNewOrderModal', lv: 'info' },
              { t: '模拟该订单已有卡片投入使用（拦截整单取消/退款）', frameAct: 'simulateUsedCardBlockRefund', lv: 'info' },
              { t: '模拟存在待审核 MCA 退款时点击取消（触发互斥阻断）', frameAct: 'simulateMcaBlockCancel', lv: 'info' },
              { t: '订单已有卡片投入使用拦截', msg: '该订单已有卡片投入使用，不可取消或退款', lv: 'err' },
              { t: '存在待审核退款申请时禁取消办理', msg: '当前办理记录存在待审核的退款申请，请先处理退款审核后再操作', lv: 'err' },
              { t: '点评卡名称为空', msg: '请输入点评卡名称', lv: 'warn' },
              { t: '点评面值超出 1～999 正整数范围', msg: '点评面值须为 1～999 的正整数', lv: 'warn' },
              { t: '所选点评卡款式已停用拦截', msg: '所选款式在产品型号管理中处于停用状态，禁止提交', lv: 'err' },
              { t: '取消办理未填写取消说明', msg: '请填写取消说明', lv: 'warn' },
              { t: '直接退款未填写退款说明', msg: '请填写退款说明', lv: 'warn' },
              { t: '已收货不支持取消或线上退款', msg: '当前记录状态不支持取消办理', lv: 'err' },
            ],
          },
          {
            title: '权限与并发拦截（v0.5 PRD）',
            items: [
              { t: '无点评卡办理明细权限', msg: '暂无德育点评卡办理明细权限', lv: 'perm' },
              { t: '无取消办理/退款权限', msg: '暂无对应操作权限', lv: 'perm' },
              { t: '可退张数并发变更拦截', msg: '可退张数已发生变化，请刷新后重试', lv: 'err' },
            ],
          },
        ],
      };
    }

    if (active === 'moralCard.refunds') {
      return {
        label: '德育点评卡 · 退款单' + (ovTitle ? ' · ' + ovTitle : ''),
        allowEmpty: !overlay,
        groups: [
          {
            title: '退款单查询、导出与 640px 详情抽屉（v0.5 PRD）',
            items: [
              { t: '筛选结果为空点导出', msg: '当前筛选结果为空，无可导出记录', lv: 'warn' },
              { t: '开始日期晚于结束日期', msg: '开始日期不能晚于结束日期', lv: 'warn' },
              { t: '复制 MCR / DK / WL 编号成功', msg: '已复制单号', lv: 'ok' },
            ],
          },
          {
            title: '权限拦截（v0.5 PRD）',
            items: [
              { t: '无德育点评卡退款单查看权限', msg: '暂无德育点评卡退款单查看权限', lv: 'perm' },
              { t: '无德育点评卡退款单导出权限', msg: '当前角色暂无导出权限', lv: 'perm' },
            ],
          },
        ],
      };
    }

    if (active === 'moralCard.refundAudit') {
      return {
        label: '德育点评卡 · 退款审核' + (ovTitle ? ' · ' + ovTitle : ''),
        allowEmpty: !overlay,
        groups: [
          {
            title: '退款申请审核与顶栏待办/超时原地弹窗（v0.5 PRD）',
            items: [
              { t: '模拟待审 MCA / WRA 超 1 个工作日（生成超时消息，点击原地弹窗不切页）', topAct: 'simulateOverdueAudit', lv: 'info' },
              { t: '模拟同事正在处理首条待办（软认领）', topAct: 'simulateColleagueClaim', lv: 'info' },
              { t: '清除全部待办处理中标记', topAct: 'clearAllClaims', lv: 'info' },
              { t: '该订单已有卡片投入使用拦截审核通过', msg: '该订单已有卡片投入使用，不可取消或退款', lv: 'err' },
              { t: '驳回未填写原因', msg: '请填写驳回原因', lv: 'warn' },
              { t: '退款金额或可退张数不符拦截', msg: '退款金额或可退张数不符，只能驳回', lv: 'err' },
              { t: '审核瞬间代理商抢先撤回或同事已先审完', msg: '申请已处理', lv: 'err' },
            ],
          },
          {
            title: '权限拦截（v0.5 PRD）',
            items: [
              { t: '无退款审核查看权限', msg: '暂无退款审核权限', lv: 'perm' },
              { t: '无退款申请审核权限', msg: '当前角色暂无退款审核权限', lv: 'perm' },
            ],
          },
        ],
      };
    }

    // ===== 8. 其余通用页面 / 弹窗兜底 =====
    return {
      label: entry.title + (ovTitle ? ' · ' + ovTitle : ''),
      allowEmpty: !overlay || !!overlay.el.querySelector('table'),
      groups: [
        {
          title: '常用业务校验 / 权限 / 并发提示',
          items: [
            { t: '必填项校验失败', msg: '请完整填写必填项后再提交', lv: 'warn' },
            { t: '无当前操作权限', msg: '当前账号没有操作权限，请联系管理员。', lv: 'perm' },
            { t: '停留期间权限已变更', msg: '权限已变更，当前操作无权限。', lv: 'perm' },
            { t: '数据已被他人修改无法提交', msg: '数据已被他人修改，请刷新核对后再提交。', lv: 'err' },
          ],
        },
      ],
    };
  }

  // 提取 admin-trade 页面原生演示按钮（自动过滤任何网络异常类按钮）
  function extractNativeDemoActions(frame) {
    try {
      const win = frame?.contentWindow;
      if (!win || !win.DEMO || !win.CUR) return [];
      const cfg = win.DEMO[win.CUR];
      if (!cfg || !Array.isArray(cfg.a)) return [];
      return cfg.a
        .filter(([label]) => !/网络|超时|断网|500|502|503|接口异常|请求失败/.test(String(label)))
        .map(([label, code]) => ({ label, code }));
    } catch {
      return [];
    }
  }

  function restoreDemoEmpty() {
    while (demoUndo.length) {
      try { demoUndo.pop()(); } catch {}
    }
    demoEmptyActive = false;
    // 若 admin-trade 内开启了权限遮罩，点击「恢复默认」也同步还原
    try {
      const { frame } = getActiveInfo();
      const win = frame?.contentWindow;
      if (win && typeof win.permMaskReset === 'function') win.permMaskReset();
    } catch {}
    if (demoPop.classList.contains('show')) renderPanel();
  }

  function applyDemoEmpty() {
    if (demoEmptyActive) { restoreDemoEmpty(); return; }
    const { frame } = getActiveInfo();
    const doc = getFrameDoc(frame);
    if (!doc) return;
    const overlay = getOpenOverlay(doc);
    const scope = (overlay && overlay.el.querySelector('table')) ? overlay.el : doc;
    try {
      const tbodies = [...scope.querySelectorAll('tbody')].filter(tb => {
        if (!isVis(tb)) return false;
        const tbl = tb.closest('table');
        return tbl && isVis(tbl) && !tbl.closest('#demo-pop');
      });
      if (tbodies.length) {
        tbodies.forEach(tb => {
          const tbl = tb.closest('table');
          let cols = tbl.querySelectorAll('thead tr:first-child th, thead tr:first-child td').length;
          if (!cols) {
            const r0 = tb.querySelector('tr');
            if (r0) cols = r0.children.length;
          }
          cols = Math.max(cols, 1);
          const oldHtml = tb.innerHTML;
          tb.innerHTML =
            '<tr class="demo-empty-row"><td colspan="' + cols + '" style="text-align:center;padding:42px 16px;color:#8c8c8c;font-size:13px;background:#fff;">暂无对应数据</td></tr>';
          demoUndo.push(() => { if (tb.isConnected) tb.innerHTML = oldHtml; });
        });
      } else {
        const oiRoot = scope.querySelector ? scope.querySelector('[data-ops-indicators]') : null;
        if (oiRoot) {
          const blocks = [...oiRoot.querySelectorAll('.oi-block, .oi-current, .oi-state-grid')];
          blocks.forEach(el => {
            const oldDisp = el.style.display;
            el.style.display = 'none';
            demoUndo.push(() => { if (el.isConnected) el.style.display = oldDisp; });
          });
          const tblWrap = doc.createElement('div');
          tblWrap.className = 'tw';
          tblWrap.style.marginTop = '12px';
          tblWrap.innerHTML = '<table><thead><tr><th>统计维度 / 学校名称</th><th>应考勤人数</th><th>参与考勤人数</th><th>校徽使用人数</th><th>校徽使用人次</th><th>校徽使用率</th><th>出勤率</th></tr></thead><tbody><tr><td colspan="7" style="text-align:center;padding:42px 16px;color:#8c8c8c;font-size:13px;background:#fff;">暂无对应数据</td></tr></tbody></table>';
          oiRoot.appendChild(tblWrap);
          demoUndo.push(() => tblWrap.remove());
        } else {
          const target = scope.querySelector('.panel-body, .card-body, .list-wrap, .content, main') || doc.body;
          if (target) {
            const tip = doc.createElement('div');
            tip.style.cssText = 'margin:16px 0;padding:40px 16px;text-align:center;color:#8c8c8c;font-size:13px;background:#fff;border:1px solid #f0f0f0;border-radius:8px;';
            tip.textContent = '暂无对应数据';
            target.appendChild(tip);
            demoUndo.push(() => tip.remove());
          }
        }
      }
      [...scope.querySelectorAll('.pager, .cs-pager, .v5-pager, .pg-bar, #lg-pager, .pagination, .tbl-foot, .at-pager')].filter(isVis).forEach(pg => {
        const oldDisp = pg.style.display;
        pg.style.display = 'none';
        demoUndo.push(() => { if (pg.isConnected) pg.style.display = oldDisp; });
      });
      demoEmptyActive = true;
    } catch {}
    renderPanel();
  }

  function collectContext() {
    const { active, entry, frame } = getActiveInfo();
    const doc = getFrameDoc(frame);
    const overlay = getOpenOverlay(doc);
    const subpage = detectSubpage(active, doc);
    const nativeActions = extractNativeDemoActions(frame);
    return { active, entry, frame, doc, overlay, subpage, nativeActions };
  }

  function renderPanel() {
    const ctx = collectContext();
    const sc = buildScenario(ctx);
    lastCtxSig = [ctx.active, ctx.subpage, ctx.overlay?.title || '', ctx.nativeActions.length, demoEmptyActive].join('|');

    let bodyHtml =
      '<div class="unified-demo-hd">' +
        '<b>演示说明</b>' +
        '<button type="button" id="unified-demo-close" aria-label="关闭">✕</button>' +
      '</div>' +
      '<div class="unified-demo-ctx">当前位置：<b>' + esc(sc.label) + '</b></div>';

    // 1. 状态切换与顶栏待办/消息原地弹窗模拟区
    bodyHtml += '<div class="unified-demo-sec"><div class="unified-demo-sec-t">页面状态与顶栏待办/超时模拟</div><div class="unified-demo-acts">';
    if (sc.allowEmpty !== false) {
      bodyHtml += '<button type="button" data-ud-act="empty" class="' + (demoEmptyActive ? 'on' : '') + '">预览 · 无数据' + (demoEmptyActive ? ' ✓' : '') + '</button>';
    }
    bodyHtml += '<button type="button" class="ud-lv-info" data-ud-top-act="simulateOverdueAudit">模拟待审 MCA / WRA 超 1 个工作日（点消息原地弹窗不切页）</button>';
    bodyHtml += '<button type="button" class="ud-lv-info" data-ud-top-act="simulateColleagueClaim">模拟同事软认领首条待办</button>';
    bodyHtml += '<button type="button" class="ud-lv-info" data-ud-top-act="clearAllClaims">清除软认领标记</button>';
    bodyHtml += '<button type="button" data-ud-act="reset">恢复默认</button></div></div>';

    // 2. 上下文校验 / 权限 / 并发轻提示区
    sc.groups.forEach((g, gi) => {
      bodyHtml += '<div class="unified-demo-sec"><div class="unified-demo-sec-t">' + esc(g.title) + '</div><div class="unified-demo-acts">';
      g.items.forEach((it, ii) => {
        if (it.profile) {
          bodyHtml +=
            '<button type="button" class="ud-lv-info" data-ud-profile="' + esc(it.profile) + '">' +
              esc(it.t) +
            '</button>';
        } else if (it.topAct) {
          bodyHtml +=
            '<button type="button" class="ud-lv-info" data-ud-top-act="' + esc(it.topAct) + '">' +
              esc(it.t) +
            '</button>';
        } else if (it.frameAct) {
          bodyHtml +=
            '<button type="button" class="ud-lv-info" data-ud-frame-act="' + esc(it.frameAct) + '">' +
              esc(it.t) +
            '</button>';
        } else {
          bodyHtml +=
            '<button type="button" class="ud-lv-' + esc(it.lv || 'warn') + '" data-ud-toast="' + esc(it.msg) + '" data-ud-lv="' + esc(it.lv || 'warn') + '" title="' + esc(it.msg) + '">' +
              esc(it.t) +
            '</button>';
        }
      });
      bodyHtml += '</div></div>';
    });

    // 3. admin-trade 页面内置演示按钮（自动剔除网络异常）
    if (ctx.nativeActions.length) {
      bodyHtml += '<div class="unified-demo-sec"><div class="unified-demo-sec-t">本页内置交互演示</div><div class="unified-demo-acts">';
      ctx.nativeActions.forEach((a, idx) => {
        bodyHtml += '<button type="button" data-ud-native="' + idx + '">' + esc(a.label) + '</button>';
      });
      bodyHtml += '</div></div>';
    }

    // 4. 最近触发的轻提示文案回显 + 规范说明
    if (lastTriggeredText) {
      bodyHtml += '<div class="unified-demo-last"><span>最近触发轻提示：</span><code>' + esc(lastTriggeredText) + '</code></div>';
    }
    bodyHtml +=
      '<div class="unified-demo-note">' +
        '依据当前打开的页面、子页面或弹窗自动切换可用演示按钮；所有校验、权限与并发提示文案均对齐对应 PRD 文档（不含网络异常）。' +
      '</div>';

    demoPop.innerHTML = bodyHtml;
    demoPop._nativeActions = ctx.nativeActions;
  }

  function startPoll() {
    stopPoll();
    pollTimer = setInterval(() => {
      if (!demoPop.classList.contains('show')) { stopPoll(); return; }
      const ctx = collectContext();
      const sig = [ctx.active, ctx.subpage, ctx.overlay?.title || '', ctx.nativeActions.length, demoEmptyActive].join('|');
      if (sig !== lastCtxSig) renderPanel();
    }, 450);
  }
  function stopPoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = 0; }
  }

  demoBtn.addEventListener('click', () => {
    const show = demoPop.classList.toggle('show');
    if (show) { renderPanel(); startPoll(); }
    else stopPoll();
  });

  demoPop.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.id === 'unified-demo-close') { demoPop.classList.remove('show'); stopPoll(); return; }
    if (btn.dataset.udAct === 'empty') { applyDemoEmpty(); return; }
    if (btn.dataset.udAct === 'reset') { restoreDemoEmpty(); showToast('已恢复默认演示状态', 'ok'); return; }
    if (btn.dataset.udProfile) {
      try {
        const { frame } = getActiveInfo();
        frame?.contentWindow?.PrototypeApp?.navigate?.('feedback.user-data', { view: 'person', id: btn.dataset.udProfile });
        demoPop.classList.remove('show');
        stopPoll();
      } catch {}
      return;
    }
    if (btn.dataset.udTopAct) {
      try {
        const fn = window.OpsTodoNotify?.[btn.dataset.udTopAct];
        if (typeof fn === 'function') fn();
        demoPop.classList.remove('show');
        stopPoll();
      } catch {}
      return;
    }
    if (btn.dataset.udFrameAct) {
      try {
        const { frame } = getActiveInfo();
        frame?.contentWindow?.postMessage({ channel: 'zxh-demo-action-v1', action: btn.dataset.udFrameAct }, location.origin);
        setTimeout(renderPanel, 150);
      } catch {}
      return;
    }
    if (btn.dataset.udToast) {
      showToast(btn.dataset.udToast, btn.dataset.udLv || 'warn');
      return;
    }
    if (btn.dataset.udNative !== undefined) {
      const act = (demoPop._nativeActions || [])[Number(btn.dataset.udNative)];
      if (act && act.code) {
        try {
          const { frame } = getActiveInfo();
          frame?.contentWindow?.eval(act.code);
          setTimeout(renderPanel, 120);
        } catch {}
      }
    }
  });

  window.UnifiedDemo = {
    reset: restoreDemoEmpty,
    refresh: () => { if (demoPop.classList.contains('show')) renderPanel(); },
    toast: showToast,
  };
})();