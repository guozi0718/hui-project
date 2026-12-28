window.LegacyOperationLogHTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>操作日志 · 代理商后台</title>
<style>
:root{
  --brand:#01a239;
  --brand-hover:#008a2e;
  --brand-soft:#f2fbf3;
  --text-1:#1f2937;
  --text-2:#667085;
  --text-muted:#8a93a2;
  --border:#e7ebf3;
  --input-border:#d9deea;
  --row-border:#f1f3f7;
  --surface:#ffffff;
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#fff;color:var(--text-1);font:13px/1.55 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
body{min-height:100vh}
button,input,select{font:inherit}
button{cursor:pointer}
.page{padding:0;background:#fff}
.page-hd{padding:16px 20px 10px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.page-hd h1{font-size:17px;font-weight:600;color:var(--text-1)}
.page-sub{font-size:12px;color:var(--text-muted)}
.card{background:var(--surface);border:0;border-radius:0;overflow:visible}
/* Filter bar (aligned with Ops Portal) */
.filter-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 20px;border-bottom:1px solid #eef0f4;background:#fff}
.fb-active-tip{display:none;align-items:center;gap:8px;padding:7px 20px;background:#f7faf8;border-bottom:1px solid #eef0f4;font-size:12px;color:var(--text-2)}
.fb-active-tip.show{display:flex}
.fb-active-tip .clear-all{border:0;background:transparent;color:var(--text-muted);cursor:pointer;font-size:14px;padding:0 4px}
.fb-active-tip .clear-all:hover{color:#e34d59}
.search-ipt{min-width:220px;height:30px;padding:0 12px;border:1px solid var(--input-border);border-radius:8px;font-size:12.5px;color:var(--text-1);background:#fff;outline:none;transition:border-color .15s,box-shadow .15s}
.search-ipt:hover,.fb-combo input:hover,.sel-dt:hover,.dt-ipt:hover{border-color:#b6c2d6}
.search-ipt:focus,.fb-combo input:focus,.sel-dt:focus,.dt-ipt:focus{border-color:var(--brand);box-shadow:0 0 0 2px rgba(1,162,57,.14)}
/* Searchable combobox */
.fb-combo{position:relative;width:162px}
.fb-combo.is-actor{width:176px}
.fb-combo input{width:100%;height:30px;padding:0 30px 0 10px;border:1px solid var(--input-border);border-radius:8px;font-size:12px;color:var(--text-1);background:#fff;outline:none}
.fb-combo::after{content:"";position:absolute;right:10px;top:50%;width:6px;height:6px;border-right:1.5px solid #8a93a2;border-bottom:1.5px solid #8a93a2;transform:translateY(-65%) rotate(45deg);pointer-events:none}
.fb-combo.has-val::after{display:none}
.cb-x{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:18px;height:18px;border:0;border-radius:50%;background:transparent;color:#8a93a2;font-size:13px;line-height:18px;display:none;align-items:center;justify-content:center}
.fb-combo.has-val .cb-x{display:inline-flex}
.cb-x:hover{background:#eef1f5;color:var(--text-1)}
.fb-combo-dd{position:absolute;left:0;top:calc(100% + 4px);min-width:100%;width:240px;max-height:360px;overflow-y:auto;background:#fff;border:1px solid var(--border);border-radius:8px;box-shadow:0 10px 28px rgba(15,23,42,.12);padding:6px 0;z-index:60;display:none}
.fb-combo.open .fb-combo-dd{display:block}
.cb-grp{padding:6px 12px 4px;font-size:11px;font-weight:600;color:var(--text-muted);background:#fafbfe;border-top:1px solid #f1f3f7}
.cb-grp:first-child{border-top:0}
.cb-opt{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;padding:7px 12px;border:0;background:transparent;text-align:left;font-size:12px;color:var(--text-1)}
.cb-opt:hover{background:#f5f9f6}
.cb-opt.active{background:var(--brand-soft);color:var(--brand);font-weight:600}
.cb-opt-main{display:inline-flex;align-items:center;gap:6px;min-width:0}
.cb-off{font-size:10px;padding:0 5px;border-radius:4px;background:#f3f4f6;color:#6b7280;border:1px solid #e5e7eb;font-weight:500}
.cb-user{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;color:var(--text-muted);flex:none}
.cb-empty{padding:14px 12px;text-align:center;color:var(--text-muted);font-size:12px}
/* Time filter & buttons */
.sel-dt{height:30px;padding:0 8px;border:1px solid var(--input-border);border-radius:8px;font-size:12px;color:var(--text-1);background:#fff;outline:none}
.dt-range{display:inline-flex;align-items:center;gap:6px}
.dt-ipt{width:128px;height:30px;padding:0 8px;border:1px solid var(--input-border);border-radius:8px;font-size:12px;color:var(--text-1);background:#fff;outline:none}
.fb-grow{flex:1}
.btn{height:30px;padding:0 11px;border:1px solid var(--input-border);border-radius:8px;background:#fff;color:#374151;font-size:12px;display:inline-flex;align-items:center;gap:5px;white-space:nowrap;transition:all .15s}
.btn:hover{border-color:var(--brand);color:var(--brand);background:var(--brand-soft)}
/* Table (aligned with Ops Portal) */
.table-wrap{width:100%;overflow-x:auto}
.log-table{width:100%;border-collapse:collapse;font-size:12.5px}
.log-table thead th{background:#f2f5fa;color:var(--text-2);font-size:12.5px;font-weight:500;text-align:left;padding:10px 12px;border-bottom:1px solid var(--border);white-space:nowrap}
.log-table tbody td{padding:10px 12px;border-bottom:1px solid var(--row-border);vertical-align:middle;color:var(--text-1)}
.log-table tbody tr:nth-child(even) td{background:#fafbfd}
.log-table tbody tr:last-child td{border-bottom:0}
.log-table tbody tr:hover td{background:var(--brand-soft)}
.log-table tbody tr.clickable{cursor:pointer}
.col-time{white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--text-1)}
.col-actor{white-space:nowrap}
.actor-line{color:var(--text-1);font-weight:500}
.actor-sub{font-size:11.5px;color:var(--text-muted);margin-top:2px}
.actor-status{margin-left:4px;font-size:10px;padding:0 5px;border-radius:4px;background:#f3f4f6;color:#6b7280;border:1px solid #e5e7eb;font-weight:400}
.col-type{white-space:nowrap}
.col-obj{white-space:nowrap;max-width:210px;overflow:hidden;text-overflow:ellipsis}
.mono{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;font-variant-numeric:tabular-nums;color:#374151}
.col-ip{white-space:nowrap}
.col-ip .mono{color:var(--text-muted)}
/* Operation detail single-line ellipsis */
.lg-dc{max-width:0;width:100%;min-width:220px}
.lg-dt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#4b5563}
.col-act{white-space:nowrap;text-align:left}
.act-btn{border:0;background:transparent;color:var(--brand);font-size:12px;padding:2px 5px;white-space:nowrap}
.act-btn:hover{color:var(--brand-hover);text-decoration:underline}
/* Pill tags (aligned with Ops Portal) */
.tag{display:inline-block;font-size:11px;padding:1px 8px;border-radius:10px;white-space:nowrap;font-weight:500}
.tag-green{background:#e8f8ec;color:#018830}
.tag-blue{background:#eef4ff;color:#2563eb}
.tag-purple{background:#f3eeff;color:#6d28d9}
.tag-warn{background:#fff3e8;color:#d97706}
.tag-red{background:#fff1f0;color:#d93025}
.tag-cyan{background:#e6f9fa;color:#0e7490}
.tag-off{background:#f2f3f5;color:#4e5969}
.empty-cell{text-align:center!important;padding:36px 12px!important;color:var(--text-muted)!important;font-size:13px;background:#fff!important}
/* Pager */
.pager{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 20px;border-top:1px solid #eef0f4;font-size:12px;color:var(--text-2);background:#fff}
.pg-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pg-btn{min-width:28px;height:28px;padding:0 7px;border:1px solid var(--input-border);border-radius:6px;background:#fff;color:#4b5563;font-size:12px}
.pg-btn:hover:not(:disabled){border-color:var(--brand);color:var(--brand)}
.pg-btn.active{background:var(--brand);border-color:var(--brand);color:#fff;font-weight:600}
.pg-btn:disabled{opacity:.4;cursor:not-allowed}
.size-sel{height:28px;padding:0 8px;border:1px solid var(--input-border);border-radius:6px;background:#fff;color:#374151;font-size:12px}
.pg-jump{display:inline-flex;align-items:center;gap:5px}
.pg-jump input{width:48px;height:28px;border:1px solid var(--input-border);border-radius:6px;text-align:center;font-size:12px;outline:none}
.pg-jump input:focus{border-color:var(--brand)}
/* Right slide-over detail drawer (aligned 100% with Ops Portal) */
.drawer-mask{position:fixed;inset:0;background:rgba(15,23,42,.34);z-index:200;opacity:0;pointer-events:none;transition:opacity .2s ease}
.drawer-mask.show{opacity:1;pointer-events:auto}
.drawer{position:fixed;top:0;right:0;width:640px;max-width:94vw;height:100vh;background:#fff;box-shadow:-12px 0 30px rgba(0,0,0,.12);z-index:201;display:flex;flex-direction:column;transform:translateX(100%);transition:transform .22s ease-out}
.drawer.show{transform:translateX(0)}
.drawer-hd{padding:16px 24px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px;flex:none}
.drawer-hd h3{font-size:15px;font-weight:600;color:var(--text-1)}
.drawer-x{margin-left:auto;width:28px;height:28px;border:0;border-radius:6px;background:transparent;color:var(--text-muted);font-size:16px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.drawer-x:hover{background:#f2f3f5;color:var(--text-1)}
.drawer-bd{flex:1;overflow-y:auto;padding:18px 24px 28px}
.kv{display:flex;font-size:13px;padding:8px 0;border-bottom:1px dashed var(--row-border)}
.kv .k{width:104px;color:var(--text-muted);flex-shrink:0}
.kv .v{color:var(--text-1);min-width:0;flex:1;word-break:break-word}
.kv .copy-btn{margin-left:6px;border:1px solid #dcdfe6;border-radius:4px;background:#fff;color:var(--text-2);font-size:11px;padding:1px 6px;cursor:pointer}
.kv .copy-btn:hover{border-color:var(--brand);color:var(--brand)}
.lg-full{display:block;white-space:pre-wrap;word-break:normal;overflow-wrap:anywhere;line-height:1.75;color:var(--text-1);background:#f8fafc;border:1px solid #eef0f4;border-radius:6px;padding:10px 12px;margin-top:2px;font-size:12.5px}

/* 方案 B：双 Tab（通知内容快照 + 发布设置与对象明细，与运营后台保持一致） */
.nb-wrap{margin-top:14px}
.nb-tabs{display:flex;gap:4px;border-bottom:1px solid var(--border);margin-bottom:14px}
.nb-tab{border:0;background:transparent;padding:8px 14px;font-size:13px;font-weight:500;color:var(--text-2);cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px;display:inline-flex;align-items:center;gap:6px}
.nb-tab:hover{color:var(--brand)}
.nb-tab.active{color:var(--brand);border-bottom-color:var(--brand);font-weight:600}
.nb-tab .cnt{font-size:11px;padding:0 6px;border-radius:10px;background:#f2f5fa;color:var(--text-muted);font-weight:400}
.nb-tab.active .cnt{background:#e8f8ec;color:#018830}
.nb-pane{display:none}
.nb-pane.active{display:block}

/* Tab 1：所见即所得只读预览框 */
.nb-preview{border:1px solid #e5e8ef;border-radius:12px;overflow:hidden;box-shadow:0 2px 10px rgba(15,23,42,.04)}
.nb-preview.theme-white{background:#ffffff}
.nb-preview.theme-green{background:#f2fbf3}
.nb-preview.theme-warm{background:#fffaf0}
.nb-pv-cover{width:100%;aspect-ratio:900/383;object-fit:cover;display:block;cursor:zoom-in;border-bottom:1px solid rgba(0,0,0,.05)}
.nb-pv-inner{padding:18px 20px}
.nb-pv-title{font-size:17px;font-weight:700;color:#111827;line-height:1.45;margin-bottom:8px}
.nb-pv-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;font-size:12px;color:var(--text-muted);padding-bottom:12px;margin-bottom:14px;border-bottom:1px dashed rgba(0,0,0,.08)}
.nb-pv-body{display:flex;flex-direction:column;gap:12px}
.nb-pv-p{font-size:13.5px;line-height:1.8;color:#1f2329;text-indent:2em;margin:0}
.nb-pv-p-grp{display:flex;flex-direction:column;gap:6px}
.nb-pv-fig{margin:0}
.nb-pv-fig img{max-width:100%;height:auto;border-radius:8px;border:1px solid rgba(0,0,0,.08);display:block;cursor:zoom-in}
.nb-pv-fig figcaption{font-size:11.5px;color:var(--text-muted);margin-top:5px}
.nb-pv-video{position:relative;aspect-ratio:16/9;background:linear-gradient(135deg,#0f172a,#1e293b);border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#fff;padding:16px;text-align:center}
.nb-pv-play{width:46px;height:46px;border-radius:50%;background:rgba(255,255,255,.2);border:1.5px solid rgba(255,255,255,.55);display:inline-flex;align-items:center;justify-content:center;font-size:16px}
.nb-pv-vname{font-size:13px;font-weight:500}
.nb-pv-vsub{font-size:11.5px;color:#94a3b8}
.nb-pv-att-hd{margin-top:16px;padding-top:12px;border-top:1px dashed rgba(0,0,0,.08);font-size:12px;font-weight:600;color:var(--text-2);margin-bottom:8px}
.nb-att-list{display:flex;flex-direction:column;gap:8px}
.nb-att-item{display:flex;align-items:center;gap:10px;background:rgba(248,250,252,.92);border:1px solid #e8edf3;border-radius:8px;padding:8px 12px}
.nb-att-thumb{width:44px;height:32px;object-fit:cover;border-radius:5px;border:1px solid #e5e8ef;cursor:zoom-in;flex-shrink:0}
.nb-att-ico{width:34px;height:34px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;flex-shrink:0}
.nb-att-ico.vid{background:#eef2ff;color:#4f46e5}
.nb-att-ico.lnk{background:#e8f8ec;color:#018830}
.nb-att-ico.pdf{background:#fef2f2;color:#dc2626}
.nb-att-body{min-width:0;flex:1}
.nb-att-name{font-size:12.5px;color:var(--text-1);font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nb-att-sub{font-size:11.5px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:1px}
.nb-att-sub a{color:#2563eb;text-decoration:none}
.nb-att-sub a:hover{text-decoration:underline}
.nb-copy-btn{border:1px solid #dcdfe6;border-radius:6px;background:#fff;color:var(--text-2);font-size:11.5px;padding:3px 9px;cursor:pointer;white-space:nowrap;flex-shrink:0}
.nb-copy-btn:hover{border-color:var(--brand);color:var(--brand);background:var(--brand-soft)}

/* Tab 2：发布设置（一行一个字段）与抽屉内直出全部人员明细 */
.nb-set-card{background:#f8fafc;border:1px solid #e8edf3;border-radius:10px;padding:12px 16px;margin-bottom:12px}
.nb-kv-list{display:flex;flex-direction:column}
.nb-kv{display:flex;align-items:baseline;font-size:12.5px;padding:7px 0;border-bottom:1px dashed #e5e8ef}
.nb-kv:last-child{border-bottom:0;padding-bottom:2px}
.nb-kv:first-child{padding-top:2px}
.nb-kv .k{width:88px;color:var(--text-muted);flex-shrink:0}
.nb-kv .v{color:var(--text-1);font-weight:500;flex:1;min-width:0;word-break:break-word}

.nb-aud-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap}
.nb-aud-title{font-size:13px;font-weight:600;color:var(--text-1)}
.nb-grp-pills{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.nb-grp-chip{border:1px solid #e2e8f0;background:#fff;border-radius:6px;padding:4px 9px;font-size:12px;color:var(--text-2);cursor:pointer;display:inline-flex;align-items:center;gap:5px}
.nb-grp-chip:hover{border-color:var(--brand);color:var(--brand);background:var(--brand-soft)}
.nb-grp-chip.active{border-color:var(--brand);background:#e8f8ec;color:#018830;font-weight:500}
.nb-grp-chip .dot{width:6px;height:6px;border-radius:50%;display:inline-block}
.nb-grp-chip .dot.stu{background:#01a239}
.nb-grp-chip .dot.tea{background:#2563eb}

/* 抽屉内直出全部人员明细区（学生/教师双页签 + 3 列表格） */
.nb-pm-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px}
.pm-role-tabs{display:inline-flex;border:1px solid #dcdfe6;border-radius:6px;overflow:hidden;background:#fff;flex-shrink:0}
.pm-role-tabs button{border:0;background:transparent;padding:6px 14px;font-size:12.5px;color:var(--text-2);cursor:pointer;border-right:1px solid #e5e8ef;white-space:nowrap}
.pm-role-tabs button:last-child{border-right:0}
.pm-role-tabs button.active{background:var(--brand);color:#fff;font-weight:500}
.pm-search{flex:1;min-width:160px;height:32px;border:1px solid #dcdfe6;border-radius:6px;padding:0 12px;font-size:12.5px;outline:none;background:#fff}
.pm-search:focus{border-color:var(--brand)}
.nb-pm-wrap{background:#fff;border:1px solid #e5e8ef;border-radius:8px;overflow:hidden}
.pm-tbl{width:100%;border-collapse:collapse}
.pm-tbl thead th{background:#f5f7fa;color:var(--text-2);font-weight:500;font-size:12.5px;text-align:center;padding:9px 12px;border-bottom:1px solid var(--border);white-space:nowrap}
.pm-tbl tbody td{padding:9px 12px;border-bottom:1px solid var(--row-border);font-size:12.5px;color:var(--text-1);text-align:center}
.pm-tbl tbody tr:nth-child(even) td{background:#fafbfd}
.pm-tbl tbody tr:last-child td{border-bottom:0}
.nb-pm-ft{padding:8px 12px;border-top:1px solid #eef1f5;display:flex;align-items:center;justify-content:space-between;font-size:11.5px;color:var(--text-2);background:#fafbfd}
.nb-pm-ft .pg-btn{height:24px;min-width:auto;padding:0 8px;border:1px solid #dcdfe6;border-radius:5px;background:#fff;color:var(--text-1);font-size:11.5px;cursor:pointer}
.nb-pm-ft .pg-btn:hover:not(:disabled){border-color:var(--brand);color:var(--brand)}
.nb-pm-ft .pg-btn:disabled{opacity:.4;cursor:not-allowed}

/* 图片大图预览 Lightbox */
.lb-mask{position:fixed;inset:0;background:rgba(15,23,42,.72);z-index:320;display:none;align-items:center;justify-content:center;padding:24px}
.lb-mask.show{display:flex}
.lb-box{background:#fff;border-radius:10px;padding:12px;max-width:86vw;max-height:86vh;display:flex;flex-direction:column;gap:8px;box-shadow:0 20px 50px rgba(0,0,0,.35)}
.lb-box img{max-width:78vw;max-height:72vh;object-fit:contain;border-radius:6px}
.lb-ft{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;color:var(--text-2)}
.lb-close{border:1px solid #dcdfe6;border-radius:6px;background:#fff;padding:3px 10px;font-size:12px;cursor:pointer}
.toast{position:fixed;top:18px;left:50%;transform:translateX(-50%);background:#1f2329;color:#fff;padding:7px 16px;border-radius:6px;font-size:12.5px;z-index:350;opacity:0;pointer-events:none;transition:opacity .18s}
.toast.show{opacity:1}
</style>
</head>
<body>
<div class="page" id="app"></div>
<div class="drawer-mask" id="drawer-mask"></div>
<aside class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="操作日志详情">
  <div class="drawer-hd">
    <h3>操作日志详情</h3>
    <button type="button" class="drawer-x" id="drawer-close" aria-label="关闭">×</button>
  </div>
  <div class="drawer-bd" id="drawer-bd"></div>
</aside>
<div class="lb-mask" id="lb-mask">
  <div class="lb-box">
    <img id="lb-img" alt="图片预览">
    <div class="lb-ft">
      <span id="lb-cap"></span>
      <button type="button" class="lb-close" id="lb-close">关闭预览</button>
    </div>
  </div>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script>
(function(){
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // 本代理商端操作人账号目录（仅代理商账号，绝不包含运营平台账号）
  const AGENT_ACCOUNTS = [
    { name: '陈经理', user: 'hz_qihang_approved', status: 'ACTIVE' },
    { name: '林佳怡', user: 'ag_lin', status: 'ACTIVE' },
    { name: '周启航', user: 'ag_zhou', status: 'ACTIVE' },
    { name: '陈明', user: 'ag_chen', status: 'ACTIVE' },
    { name: '汪晓彤', user: 'ag_wang', status: 'DISABLED' },
    { name: '唐雨薇', user: 'ag_tang', status: 'DELETED' }
  ];

  function resolveCurrentAgentDisplayName(){
    try {
      const activeIdent = JSON.parse(localStorage.getItem('zxh_phase2_active_identity_v5') || 'null');
      const agId = (window.parent && window.parent.sessionStorage && window.parent.sessionStorage.getItem('zxh-demo-agent')) || activeIdent?.agentId || 'agent-hangzhou-approved-demo';
      if (window.parent && window.parent.MCAgentData && typeof window.parent.MCAgentData.getActiveAgentProfile === 'function') {
        const p = window.parent.MCAgentData.getActiveAgentProfile(agId);
        if (p && p.agentName) return p.agentName;
      }
      if (agId === 'agent-ningbo-yunqi') return '宁波云启教育';
      if (agId === 'agent-jinhua-demo') return '金华智教科技';
    } catch {}
    return '杭州启航教育';
  }

  // 分组操作类型（仅代理商端业务操作）
  const TYPE_GROUPS = [
    { group: '德育点评卡', items: ['保存点评卡套餐', '德育点评卡套餐', '批次支付', '确认生产', '明细导出', '直接退款', '取消办理', '申请退款', '撤回退款申请'] },
    { group: '钱包与财务结算', items: ['提交充值申请', '重新提交充值申请', '撤回充值申请', '钱包充值', '提现申请', '撤回提现申请', '收款账户'] },
    { group: '家校通知', items: ['代发通知', '定时代发通知', '修改通知', '删除通知'] },
    { group: '客服管理', items: ['新增客服', '编辑客服', '删除客服', '关联学校', '设置默认客服'] },
    { group: '用户反馈', items: ['回复学校反馈', '提交代理商反馈', '追问代理商反馈'] },
    { group: '客户与账号', items: ['代理商档案', '新增收货地址', '编辑收货地址', '删除收货地址', '设为默认地址', '新增学校客户', '编辑学校客户', '学校合同管理', '角色管理', '账号管理'] },
    { group: '智能校徽与数据导出', items: ['确认下单', '批次发货', '考勤设备配置', '导出数据'] }
  ];

  const _pad2 = n => String(n).padStart(2, '0');
  const _recentTs = (dAgo, hh, mm, ss) => {
    const d = new Date(Date.now() - dAgo * 86400000);
    d.setHours(hh, mm, ss, 0);
    return d.getFullYear() + '-' + _pad2(d.getMonth() + 1) + '-' + _pad2(d.getDate()) + ' ' + _pad2(d.getHours()) + ':' + _pad2(d.getMinutes()) + ':' + _pad2(d.getSeconds());
  };

  // 演示日志（全部为本代理商账号产生的操作；含德育点评卡部分取消/部分退款、退款单导出、制卡包导出［含18位卡号与二维码地址］、套餐变更 Diff）
  const SEED_LOGS = [
    {
      id: 'LG-MC-01',
      time: _recentTs(0, 17, 12, 36),
      actorName: '林佳怡',
      actorUser: 'ag_lin',
      type: '直接退款',
      object: '退款单：MCR2026121210480503',
      detail: '退回「曲水一中」待生产记录 DK2026121210201903（晨读诵读标兵）：本次退卡 150 张，退回预充值钱包 ¥162.00（退款单：MCR2026121210480503，钱包流水：WL2026121210480503），操作后记录状态：待生产；退款说明：学校年级人数核减，部分退回办理张数',
      ip: '115.236.18.57'
    },
    {
      id: 'LG-MC-02',
      time: _recentTs(0, 16, 58, 10),
      actorName: '周启航',
      actorUser: 'ag_zhou',
      type: '取消办理',
      object: '办理记录：DK2026121611053003',
      detail: '取消「西湖实验小学」点评卡记录 DK2026121611053003（书香阅读之星，原状态：待支付）：本次取消 100 张，退回金额 ¥0.00，取消后状态：待支付；取消说明：学校调整本学期首批定制数量',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-MC-03',
      time: _recentTs(0, 16, 20, 48),
      actorName: '周启航',
      actorUser: 'ag_zhou',
      type: '明细导出',
      object: '订单批次：MC2026121109152801',
      detail: '导出点评卡制卡包「MC2026121109152801_【市实验一小】德育点评卡制作包.zip」（学校：市实验一小，按二维码点评卡在前、RFID点评卡在后逐卡展开，含 18 位 DP 卡号与二维码地址明细表及印刷版式 PDF，共 1,200 张卡；操作动作：下载缓存包）',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-MC-04',
      time: _recentTs(0, 15, 50, 14),
      actorName: '林佳怡',
      actorUser: 'ag_lin',
      type: '导出数据',
      object: '德育点评卡退款单',
      detail: '导出德育点评卡退款单 Excel（共 4 条，时间范围：近 30 天，文件：德育点评卡退款单.xlsx）',
      ip: '115.236.18.57'
    },
    {
      id: 'LG-MC-05',
      time: _recentTs(0, 14, 30, 22),
      actorName: '林佳怡',
      actorUser: 'ag_lin',
      type: '批次支付',
      object: '点评卡批次：市实验一小（共 2 款）',
      detail: '完成「市实验一小」点评卡待支付批次结算：有效记录 2 款（DK2026121509152201、DK2026121509152202），合计 1,000 张，钱包实付 ¥2,115.00（关联流水：WL2026121509152201），批次流转至「待生产」',
      ip: '115.236.18.57'
    },
    {
      id: 'LG-MC-06',
      time: _recentTs(1, 16, 15, 5),
      actorName: '周启航',
      actorUser: 'ag_zhou',
      type: '保存点评卡套餐',
      object: '学校套餐：杭州市采荷第二小学',
      detail: '编辑「杭州市采荷第二小学」德育点评卡套餐：单次最少定制张数 由「200 张」编辑为「300 张」；单次最多定制张数 由「50,000 张」编辑为「100,000 张」；有效套餐：二维码点评卡、RFID点评卡（共 2 款）',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-MC-07',
      time: _recentTs(1, 8, 50, 30),
      actorName: '林佳怡',
      actorUser: 'ag_lin',
      type: '提交充值申请',
      object: '充值申请：WRA2026121408503003',
      detail: '提交线下充值申请 WRA2026121408503003：打款方式 公对公打款，打款金额 ¥6,000.00，付款户名「杭州启航教育科技有限公司」，银行流水号 CMB2026121408459017，实际打款日期 2026-12-14（已上传回单附件）',
      ip: '115.236.18.57'
    },
    {
      id: 'LG-001',
      time: '2026-12-03 16:45:01',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '代发通知',
      object: '家校携手，赴一场秋日之约',
      detail: '【明德小学】代发美文通知“家校携手，赴一场秋日之约”\\n发布名义：明德小学（学校名义） ｜ 全文背景：简洁白底 ｜ 查收方式：需确认收到 ｜ 定时发送：关闭（立即发送）\\n发布对象：全体学生（120人：一年级1班 32人、一年级2班 30人、三年级2班 28人、五年级2班 30人）、全体教师（8人）\\n正文内容：含封面图（campus_open_day.jpg）及 5 个正文块——亲爱的家长：教育是一场温暖的同行。诚邀您参加本周的校园开放日，一起走进孩子的学习日常。活动时间：本周五 14:30—16:30，活动地点：学校报告厅及各班教室。（含配图 1 张、视频《校园安全课堂.mp4》、链接 1 条）\\n附件清单：开放日校园导览图.png（248KB）、校园开放日活动安排.pdf（690KB）、校园开放日在线预约入口（https://www.moe.gov.cn/campus-open-day）',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-002',
      time: '2026-12-03 15:22:18',
      actorName: '陈明',
      actorUser: 'ag_chen',
      type: '修改通知',
      object: '冬季校园传染病防控安全须知',
      detail: '【明德小学】修改美文通知“冬季校园传染病防控安全须知”\\n发布名义：明德小学（学校名义） ｜ 全文背景：清新绿底 ｜ 查收方式：需签字确认 ｜ 定时发送：关闭（已发布，定时开关锁定）\\n发布对象：全体学生（120人：一年级1班 32人、一年级2班 30人、三年级2班 28人、五年级2班 30人）、全体教师（8人）\\n正文内容：含封面图（winter_health.jpg）及 2 个正文块——各位家长、老师：冬季为流感、诺如病毒等传染病高发期，请配合学校做好每日晨午检与居家通风，如孩子出现发热、呕吐等症状请及时就医并向班主任报备。（含配图《科学七步洗手法示意图》）\\n附件清单：冬季传染病防控指南.pdf（1.2MB）',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-003',
      time: '2026-12-03 14:10:09',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '定时代发通知',
      object: '期中家长会时间提醒',
      detail: '【海棠小学】定时代发美文通知“期中家长会时间提醒”\\n发布名义：海棠小学（学校名义） ｜ 全文背景：暖色信纸 ｜ 查收方式：需确认收到 ｜ 定时发送：开启（2026-12-05 09:00:00）\\n发布对象：全体学生（96人：二年级1班 34人、四年级1班 32人、六年级2班 30人）、全体教师（6人）\\n正文内容：无封面图，共 1 个正文块——尊敬的家长：我校定于 2026 年 12 月 6 日（周六）上午 9:00 在各班教室召开期中家长会，请家长提前安排好时间准时参会，会议将反馈半学期学习情况与冬季安全注意事项。\\n附件清单：无',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-004',
      time: '2026-12-03 11:20:07',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '删除通知',
      object: '已取消的社团活动安排',
      detail: '删除通知“已取消的社团活动安排”',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-005',
      time: '2026-12-02 18:05:44',
      actorName: '陈明',
      actorUser: 'ag_chen',
      type: '删除通知',
      object: '元旦文艺汇演节目征集（待发送定时任务）',
      detail: '删除通知“元旦文艺汇演节目征集（待发送定时任务）”',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-006',
      time: '2026-12-02 16:40:12',
      actorName: '周启航',
      actorUser: 'ag_zhou',
      type: '提现申请',
      object: 'WD2026120216401201',
      detail: '智能校徽 ¥2,000.00（实扣 ¥2,000.00）· 发票税率 6% · 收款账户 招商银行杭州高新支行 · 尾号 0201',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-007',
      time: '2026-12-02 15:18:33',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '回复学校反馈',
      object: '明德小学 - 周女士',
      detail: '家长端 · 问题反馈：已回复“您好，已安排班主任核实处理，请留意后续消息”并自动触发回复通知',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-008',
      time: '2026-12-02 11:27:11',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '关联学校',
      object: '李强（平台客服）',
      detail: '新增关联学校：示范小学、阳光实验学校',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-009',
      time: '2026-12-01 20:40:41',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '提交代理商反馈',
      object: 'AJ26000002',
      detail: '功能建议：建议增加批量导出学校设备状态的功能（附件 1 张）',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-010',
      time: '2026-12-01 19:59:24',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '设置默认客服',
      object: '林晓雨',
      detail: '将默认客服由“陈思远”改为“林晓雨”；仅服务未绑定专属客服的学校',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-011',
      time: '2026-11-30 17:15:42',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '追问代理商反馈',
      object: 'AJ26000004',
      detail: '补充追问：预计首批导入约 300 所学校，请评估排期时间。',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-012',
      time: '2026-11-30 15:20:08',
      actorName: '汪晓彤',
      actorUser: 'ag_wang',
      type: '新增客服',
      object: '吴佳怡',
      detail: '客服（吴佳怡）创建成功；联系电话：13800138103；工作时间：每周一至周五 09:00-18:00',
      ip: '115.236.18.56'
    },
    {
      id: 'LG-013',
      time: '2026-11-29 14:12:36',
      actorName: '周启航',
      actorUser: 'ag_zhou',
      type: '申请退款',
      object: 'RO2026112934802040',
      detail: '家长申请退款 ¥29.80，张佳俊：用户请求退款',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-014',
      time: '2026-11-28 16:45:19',
      actorName: '唐雨薇',
      actorUser: 'ag_tang',
      type: '编辑客服',
      object: '陈思远',
      detail: '工作时间由“每周一至周五 09:00-18:00”改为“每周一、周二、周三、周四、周六 08:30-17:00”',
      ip: '115.236.18.61'
    },
    {
      id: 'LG-015',
      time: '2026-11-28 14:20:05',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '删除客服',
      object: '郑浩然',
      detail: '删除客服“郑浩然”，同时解除关联学校：青禾职业技术学校。',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-016',
      time: '2026-11-28 11:05:30',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '设置默认客服',
      object: '林晓雨',
      detail: '将默认客服由“未设置”改为“林晓雨”；仅服务未绑定专属客服的学校',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-017',
      time: '2026-11-27 17:32:14',
      actorName: '陈明',
      actorUser: 'ag_chen',
      type: '新增学校客户',
      object: '杭州市钱江实验学校',
      detail: '新增学校客户“杭州市钱江实验学校”，所在区域：浙江省 杭州市 上城区，负责人：王老师（13800138299）。',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-018',
      time: '2026-11-27 15:18:40',
      actorName: '陈明',
      actorUser: 'ag_chen',
      type: '编辑学校客户',
      object: '杭州市采荷第二小学',
      detail: '客户负责人联系方式由“13800002025”改为“13800002026”。',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-019',
      time: '2026-11-27 10:42:19',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '学校合同管理',
      object: 'HT202611270008',
      detail: '提交学校合同备案：杭州市采荷第二小学（销售合同，有效期 2026-12-01 至 2027-11-30）。',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-020',
      time: '2026-11-26 16:50:00',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '角色管理',
      object: '校务运营专员',
      detail: '新增代理内部角色“校务运营专员”，分配权限：学校客户查看、家校通知管理、客服管理、用户反馈回复（共 18 项）。',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-021',
      time: '2026-11-26 15:11:28',
      actorName: '林晓雨',
      actorUser: 'ag_lin',
      type: '账号管理',
      object: 'ag_wang',
      detail: '停用代理内部子账号“汪晓彤（ag_wang）”，停用后该账号无法登录代理商后台。',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-022',
      time: '2026-11-26 11:30:45',
      actorName: '周启航',
      actorUser: 'ag_zhou',
      type: '确认下单',
      object: 'B2608-YH05-002',
      detail: '确认智能校徽批次下单：杭州市采荷第二小学，共 86 件，实付总额 ¥2,580.00。',
      ip: '115.236.18.42'
    },
    {
      id: 'LG-023',
      time: '2026-11-25 16:37:19',
      actorName: '汪晓彤',
      actorUser: 'ag_wang',
      type: '取消办理',
      object: 'RO2026112506097054',
      detail: '代理协助取消办理记录，金额 ¥0.00，学生：刘紫嫣，原因：家长提交取消申请。',
      ip: '115.236.18.56'
    },
    {
      id: 'LG-024',
      time: '2026-11-25 10:15:02',
      actorName: '周启航',
      actorUser: 'ag_zhou',
      type: '撤回提现申请',
      object: 'WD2026112510010088',
      detail: '撤回待审核提现申请 ¥1,500.00，原因：需补充最新增值税发票后重新提交。',
      ip: '115.236.18.42'
    }
  ];

  function normalizeActor(name, user){
    const hit = AGENT_ACCOUNTS.find(a => a.user === user || a.name === name);
    return {
      actorName: hit ? hit.name : (name || '林晓雨'),
      actorUser: hit ? hit.user : (user || 'ag_lin'),
      actorStatus: hit ? hit.status : 'ACTIVE'
    };
  }

  function collectLiveLogs(){
    const out = [];
    // 1. 家校通知实时日志（代理商端）
    try {
      const nl = JSON.parse(localStorage.getItem('zxh-notice-oplog-agent') || '[]');
      for (let i = 0; i < nl.length; i++) {
        const l = nl[i];
        const a = normalizeActor(l.actorName, l.actorUser);
        out.push({
          id: 'LIVE-N-' + i,
          time: String(l.time || '').slice(0, 19),
          ...a,
          type: l.type || '代发通知',
          object: l.object || '家校通知',
          detail: l.detail || '',
          noticeSnapshot: l.noticeSnapshot || null,
          ip: l.ip || '115.236.18.42'
        });
      }
    } catch {}
    // 2. 客服管理实时日志（仅本代理商端操作，排除运营平台操作日志）
    try {
      const cs = JSON.parse(localStorage.getItem('zxh-cs-shared-v4') || 'null');
      if (cs && Array.isArray(cs.logs)) {
        for (let i = 0; i < cs.logs.length; i++) {
          const l = cs.logs[i];
          if (l.actorEnd === 'enterprise') continue;
          if (l.action === '取消默认客服') continue;
          const rec = (cs.records || []).find(x => x.id === l.record);
          if (rec && rec.deleted) continue;
          if (l.type === 'platform') {
            const isSchoolBind = l.action === '关联学校' || String(l.module || '').endsWith('-关联学校');
            if (!isSchoolBind) continue;
          } else if (l.type === 'agent' && l.owner !== 'A1' && l.scopeAgent !== 'A1') {
            continue;
          }
          const a = normalizeActor(l.actorName || l.actor, 'ag_lin');
          const obj = (l.name || rec?.name || '客服') + (rec?.type === 'platform' ? '（平台客服）' : '');
          out.push({
            id: 'LIVE-CS-' + i,
            time: String(l.time || '').slice(0, 19),
            ...a,
            type: l.action || '编辑客服',
            object: obj,
            detail: l.content || l.action || '更新客服信息',
            ip: '115.236.18.42'
          });
        }
      }
    } catch {}
    // 3. 用户反馈实时日志（代理商端）
    try {
      const fb = JSON.parse(localStorage.getItem('zxh-feedback-oplog-agent') || '[]');
      for (let i = 0; i < fb.length; i++) {
        const l = fb[i];
        if (!['回复反馈','提交反馈','追问反馈'].includes(l.type)) continue;
        const typeMap = {'回复反馈':'回复学校反馈','提交反馈':'提交代理商反馈','追问反馈':'追问代理商反馈'};
        const a = normalizeActor(l.actor, 'ag_lin');
        out.push({
          id: 'LIVE-FB-' + i,
          time: String(l.time || '').slice(0, 19),
          ...a,
          type: typeMap[l.type] || l.type,
          object: l.module === '学校反馈问题' ? ('学校反馈 - ' + (l.source || '用户')) : (String(l.detail || '').slice(0, 20) || '代理商反馈'),
          detail: l.detail || l.type,
          ip: '115.236.18.42'
        });
      }
    } catch {}
    // 4. 统一框架全模块实时写操作日志（channel / yunying-agent 设备与系统设置等）
    try {
      const ul = JSON.parse(localStorage.getItem('zxh-unified-oplog-agent') || '[]');
      for (let i = 0; i < ul.length; i++) {
        const l = ul[i];
        const a = normalizeActor(l.actorName, l.actorUser);
        out.push({
          id: 'LIVE-U-' + i,
          time: String(l.time || '').slice(0, 19),
          ...a,
          type: l.type || '账号管理',
          object: l.object || '系统操作',
          detail: l.detail || l.type || '操作成功',
          ip: l.ip || '115.236.18.42'
        });
      }
    } catch {}
    return out;
  }

  function allLogs(){
    const seeds = SEED_LOGS.map(x => ({ ...x, ...normalizeActor(x.actorName, x.actorUser) }));
    return collectLiveLogs().concat(seeds).sort((a, b) => String(b.time).localeCompare(String(a.time)));
  }

  const state = {
    kw: '',
    type: '',
    typeQuery: '',
    actor: '',
    actorQuery: '',
    range: '30d',
    startDate: '',
    endDate: '',
    page: 1,
    size: 20,
    openCombo: '' // '' | 'type' | 'actor'
  };

  const BIZ_NO_RE = /\\b((?:MC|DK|MCR|MCA|MRT|WRA|WL|WP|MP|SS|RO|RT|PM|RA|WD|FH|HT|LG|BK)\\d{6,}|[PTSA][WJ]\\d{6,}|VF-[A-Za-z0-9-]+)\\b/;

  function isIdLike(obj){
    return /^[A-Z]{2,4}\\d{6,}$/.test(String(obj || '').trim());
  }

  function renderObjectHtml(obj, withCopyBtn){
    const raw = String(obj || '').trim();
    if (!raw) return '--';
    if (isIdLike(raw)) {
      return '<span class="mono">' + esc(raw) + '</span>' + (withCopyBtn ? '<button type="button" class="copy-btn" data-copy="' + esc(raw) + '">复制</button>' : '');
    }
    const m = raw.match(BIZ_NO_RE);
    if (m) {
      const idx = m.index, no = m[1];
      return esc(raw.slice(0, idx)) + '<span class="mono">' + esc(no) + '</span>' + (withCopyBtn ? '<button type="button" class="copy-btn" data-copy="' + esc(no) + '">复制</button>' : '') + esc(raw.slice(idx + no.length));
    }
    return esc(raw);
  }

  function firstLineSummary(detail){
    const raw = String(detail || '').trim();
    if (!raw) return '—';
    return raw.replace(/\\s*\\n+\\s*/g, ' ｜ ');
  }

  function tagClass(t){
    if (/新增|代发|提交|关联|确认下单|批次支付|确认生产|钱包充值/.test(t)) return 'tag-green';
    if (/定时代发|编辑|修改|回复|追问|设置|学校合同|角色|账号|明细导出|导出数据|重新提交/.test(t)) return 'tag-blue';
    if (/套餐|提现/.test(t)) return 'tag-purple';
    if (/申请退款/.test(t)) return 'tag-warn';
    if (/删除|取消|直接退款|撤回/.test(t)) return 'tag-red';
    return 'tag-off';
  }

  function filteredLogs(){
    const list = allLogs();
    const nowMs = Math.max(Date.now(), Date.parse('2026-12-03T23:59:59+08:00'));
    const kw = state.kw.trim().toLowerCase();
    return list.filter(r => {
      if (kw && !(String(r.object).toLowerCase().includes(kw) || String(r.detail).toLowerCase().includes(kw) || String(r.ip || '').toLowerCase().includes(kw))) return false;
      if (state.type && r.type !== state.type) return false;
      if (state.actor && r.actorUser !== state.actor) return false;
      const ms = Date.parse(String(r.time || '').replace(' ', 'T') + '+08:00');
      if (state.range === 'custom') {
        const dayStr = String(r.time || '').slice(0, 10);
        if (state.startDate && dayStr < state.startDate) return false;
        if (state.endDate && dayStr > state.endDate) return false;
      } else if (state.range !== 'all' && Number.isFinite(ms)) {
        const days = state.range === '1d' ? 1 : state.range === '7d' ? 7 : 30;
        if (nowMs - ms > days * 86400000) return false;
      }
      return true;
    });
  }

  function toast(msg){
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  async function copyText(val){
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(val);
      else {
        const ta = document.createElement('textarea');
        ta.value = val; ta.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      toast('已复制：' + val);
    } catch { toast('复制失败，请手动复制'); }
  }

  function resolveAssetUrl(src){
    if (!src) return '';
    if (/^(data:|https?:|blob:)/i.test(src)) return src;
    try {
      const base = (window.parent && window.parent.location && window.parent.location.href && !window.parent.location.href.startsWith('about:'))
        ? window.parent.location.href
        : location.href;
      return new URL(src, base).href;
    } catch { return src; }
  }

  const SURNAMES = ['王','李','张','刘','陈','杨','赵','黄','周','吴','徐','孙','胡','朱','高','林','何','郭','马','罗','梁','宋','郑','谢','韩','唐','冯','于','董','萧'];
  const STU_GIVEN = ['子涵','雨桐','浩然','一诺','梓萱','子轩','欣然','宇航','沐辰','诗涵','明轩','可馨','俊熙','语嫣','晨曦','嘉懿','思远','若汐','泽宇','安琪','乐乐','果果','一一','多多','朵朵','小满'];
  const TEA_GIVEN = ['芳','明','敏','静','丽','强','磊','洋','艳','勇','军','杰','娟','涛','超','秀英','霞','平','刚','桂英','婷','伟','华','娜'];
  const TEA_POSITIONS = ['班主任','语文教师','数学教师','英语教师','年级组长','教导主任','德育主任','体育教师'];

  function normalizePublishSettings(snap){
    if (snap.publishSettings) return snap.publishSettings;
    if (!snap.audience) return null;
    const stuTotal = Number(snap.audience.studentsTotal || 0);
    const teaTotal = Number(snap.audience.teachersTotal || 0);
    const stuGroups = stuTotal > 0 ? [{ name: '一年级1班', count: stuTotal }] : [];
    const teaGroups = teaTotal > 0 ? [{ name: '班主任', count: teaTotal }] : [];
    return {
      ack: snap.ack || '需确认收到',
      schedule: snap.scheduledAt ? ('开启（' + snap.scheduledAt + '）') : '关闭（立即发送）',
      studentTotal: stuTotal,
      teacherTotal: teaTotal,
      studentGroups: stuGroups,
      teacherGroups: teaGroups
    };
  }

  function buildFullPersonnel(publishSettings){
    if (!publishSettings) return [];
    if (Array.isArray(publishSettings.members) && publishSettings.members.length) {
      return publishSettings.members.map(m => ({
        role: m.role,
        name: String(m.name || '').replace(/（老师）$/, ''),
        group: m.role === 'teacher' ? (m.position || m.group || '班主任') : (m.group || '未分班')
      }));
    }
    const list = [];
    let seed = 17;
    const nextInt = () => { seed = (seed * 48271) % 2147483647; return seed; };

    (publishSettings.studentGroups || []).forEach(g => {
      for (let i = 0; i < (g.count || 0); i++) {
        const s = SURNAMES[nextInt() % SURNAMES.length];
        const gn = STU_GIVEN[nextInt() % STU_GIVEN.length];
        list.push({ role: 'student', name: s + gn, group: g.name });
      }
    });

    (publishSettings.teacherGroups || []).forEach(g => {
      for (let i = 0; i < (g.count || 0); i++) {
        const s = SURNAMES[nextInt() % SURNAMES.length];
        const gn = TEA_GIVEN[nextInt() % TEA_GIVEN.length];
        const pos = g.position || (g.name && g.name !== '全体教师' ? g.name : TEA_POSITIONS[nextInt() % TEA_POSITIONS.length]);
        list.push({ role: 'teacher', name: s + gn, group: pos });
      }
    });

    return list;
  }

  const pmState = { all: [], filtered: [], role: 'student', q: '', page: 1, size: 10 };

  function renderInlinePersonnel(){
    const tbody = document.getElementById('nb-pm-tbody');
    const col3Th = document.getElementById('nb-pm-col3');
    if (!tbody) return;
    if (col3Th) col3Th.textContent = pmState.role === 'teacher' ? '主职务' : '所属年级班级';
    const kw = pmState.q.trim().toLowerCase();
    pmState.filtered = pmState.all.filter(m => {
      if (m.role !== pmState.role) return false;
      if (kw && !String(m.name || '').toLowerCase().includes(kw)) return false;
      return true;
    });

    const pages = Math.max(1, Math.ceil(pmState.filtered.length / pmState.size));
    pmState.page = Math.min(Math.max(1, pmState.page), pages);
    const start = (pmState.page - 1) * pmState.size;
    const rows = pmState.filtered.slice(start, start + pmState.size);

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;padding:24px;color:var(--text-muted)">暂无匹配人员</td></tr>';
    } else {
      tbody.innerHTML = rows.map((m, i) =>
        '<tr>' +
          '<td class="mono" style="color:var(--text-muted)">' + (start + i + 1) + '</td>' +
          '<td style="font-weight:500;white-space:nowrap">' + esc(m.name) + '</td>' +
          '<td>' + esc(m.group) + '</td>' +
        '</tr>'
      ).join('');
    }

    const totalEl = document.getElementById('nb-pm-total');
    if (totalEl) totalEl.textContent = '当前共 ' + pmState.filtered.length + ' 人 · 第 ' + pmState.page + ' / ' + pages + ' 页';
    const prevEl = document.getElementById('nb-pm-prev');
    const nextEl = document.getElementById('nb-pm-next');
    if (prevEl) prevEl.disabled = pmState.page <= 1;
    if (nextEl) nextEl.disabled = pmState.page >= pages;
  }

  function renderNoticeSnapshotHTML(s){
    const themeLabel = s.themeLabel || (s.theme === 'fresh' ? '清新绿底' : (s.theme === 'letter' ? '暖色信纸' : '简洁白底'));
    const themeCls = (s.theme === 'fresh' || themeLabel === '清新绿底') ? 'theme-green'
      : ((s.theme === 'letter' || themeLabel === '暖色信纸' || themeLabel === '暖色浅底') ? 'theme-warm' : 'theme-white');
    const coverSrc = s.cover ? resolveAssetUrl(typeof s.cover === 'string' ? s.cover : s.cover.src) : '';
    const coverCap = (s.coverName || '通知封面') + (s.coverMeta ? (' · ' + s.coverMeta) : '');
    const coverHtml = coverSrc
      ? '<img class="nb-pv-cover" src="' + esc(coverSrc) + '" alt="通知封面" data-preview-src="' + esc(coverSrc) + '" data-preview-cap="' + esc(coverCap) + '">'
      : '';

    const blocksHtml = (s.blocks || []).map(b => {
      const k = b.kind || b.type;
      if (k === 'text') {
        const paras = String(b.text || '').split(/\\r?\\n/).map(p => p.replace(/^[\\u3000\\s]+/, '')).filter(Boolean);
        return '<div class="nb-pv-p-grp">' + paras.map(p => '<p class="nb-pv-p">' + esc(p) + '</p>').join('') + '</div>';
      }
      if (k === 'image') {
        const u = resolveAssetUrl(b.src);
        const cap = (b.name || '正文配图') + (b.caption ? (' — ' + b.caption) : '');
        return '<figure class="nb-pv-fig">' +
          (u ? '<img src="' + esc(u) + '" alt="' + esc(b.caption || b.name || '正文配图') + '" data-preview-src="' + esc(u) + '" data-preview-cap="' + esc(cap) + '">' : '') +
          (b.caption ? '<figcaption>' + esc(b.caption) + '</figcaption>' : '') +
        '</figure>';
      }
      if (k === 'video') {
        const sub = b.duration ? ('视频时长 ' + b.duration + (b.size ? (' · ' + b.size) : '')) : (b.caption || '视频内容');
        return '<div class="nb-pv-video"><span class="nb-pv-play">▶</span><div class="nb-pv-vname">' + esc(b.name || '通知视频.mp4') + '</div><div class="nb-pv-vsub">' + esc(sub) + '</div></div>';
      }
      if (k === 'link') {
        return '<div class="nb-att-item"><span class="nb-att-ico lnk">链接</span><div class="nb-att-body"><div class="nb-att-name">' + esc(b.title || b.url || '外部链接') + '</div><div class="nb-att-sub"><a href="' + esc(b.url || '#') + '" target="_blank" rel="noopener noreferrer">' + esc(b.url || '') + '</a></div></div><button type="button" class="nb-copy-btn" data-copy-link="' + esc(b.url || '') + '">复制链接</button></div>';
      }
      return '';
    }).join('');

    const atts = s.attachments || [];
    const attHtml = atts.length ? (
      '<div class="nb-pv-att-hd">附件（' + atts.length + '）</div>' +
      '<div class="nb-att-list">' + atts.map(a => {
        if (a.kind === 'image') {
          const u = resolveAssetUrl(a.src);
          return '<div class="nb-att-item">' +
            (u ? '<img class="nb-att-thumb" src="' + esc(u) + '" alt="' + esc(a.name || '图片附件') + '" data-preview-src="' + esc(u) + '" data-preview-cap="' + esc((a.name || '图片附件') + (a.size ? (' · ' + a.size) : '')) + '">' : '<span class="nb-att-ico lnk">图片</span>') +
            '<div class="nb-att-body"><div class="nb-att-name">' + esc(a.name || '图片附件') + '</div><div class="nb-att-sub">图片附件' + (a.size ? (' · ' + esc(a.size)) : '') + '</div></div>' +
          '</div>';
        }
        if (a.kind === 'video') {
          return '<div class="nb-att-item"><span class="nb-att-ico vid">视频</span><div class="nb-att-body"><div class="nb-att-name">' + esc(a.name || '视频附件') + '</div><div class="nb-att-sub">视频附件' + (a.size ? (' · ' + esc(a.size)) : '') + '</div></div></div>';
        }
        if (a.kind === 'link') {
          const t = a.title || a.name || a.url || '链接';
          return '<div class="nb-att-item"><span class="nb-att-ico lnk">链接</span><div class="nb-att-body"><div class="nb-att-name">' + esc(t) + '</div><div class="nb-att-sub"><a href="' + esc(a.url || '#') + '" target="_blank" rel="noopener noreferrer">' + esc(a.url || '') + '</a></div></div><button type="button" class="nb-copy-btn" data-copy-link="' + esc(a.url || '') + '">复制链接</button></div>';
        }
        return '<div class="nb-att-item"><span class="nb-att-ico pdf">PDF</span><div class="nb-att-body"><div class="nb-att-name">' + esc(a.name || '文件附件') + '</div><div class="nb-att-sub">文件附件' + (a.size ? (' · ' + esc(a.size)) : '') + '</div></div></div>';
      }).join('') + '</div>'
    ) : '';

    const identityText = s.senderName || (s.school ? (s.school + '（学校名义）') : '以学校名义发送');
    const tab1Html =
      '<div class="nb-preview ' + themeCls + '">' +
        coverHtml +
        '<div class="nb-pv-inner">' +
          '<div class="nb-pv-title">' + esc(s.title || '—') + '</div>' +
          '<div class="nb-pv-meta">' +
            '<span class="tag tag-green">' + esc(s.noticeKind || '美文通知') + '</span>' +
            '<span>' + esc(identityText) + '</span>' +
            '<span>背景：' + esc(themeLabel) + '</span>' +
          '</div>' +
          '<div class="nb-pv-body">' + (blocksHtml || '<p class="nb-pv-p" style="color:var(--text-muted);text-indent:0">暂无正文内容</p>') + '</div>' +
          attHtml +
        '</div>' +
      '</div>';

    const p = normalizePublishSettings(s);
    const hasPublish = !!p;
    let tab2Html = '';
    let totalPeople = 0;
    if (hasPublish) {
      const stuCount = p.studentTotal || 0;
      const teaCount = p.teacherTotal || 0;
      const defaultRole = stuCount > 0 ? 'student' : (teaCount > 0 ? 'teacher' : 'student');
      totalPeople = stuCount + teaCount;
      tab2Html =
        '<div class="nb-set-card">' +
          '<div class="nb-kv-list">' +
            (s.school ? '<div class="nb-kv"><span class="k">目标学校</span><span class="v">' + esc(s.school) + '</span></div>' : '') +
            '<div class="nb-kv"><span class="k">背景</span><span class="v">' + esc(themeLabel) + '</span></div>' +
            '<div class="nb-kv"><span class="k">查收方式</span><span class="v">' + esc(p.ack || s.ack || '—') + '</span></div>' +
            '<div class="nb-kv"><span class="k">发布名义</span><span class="v">' + esc(identityText) + '</span></div>' +
            '<div class="nb-kv"><span class="k">定时发送</span><span class="v">' + esc(p.schedule || '关闭（立即发送）') + '</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="nb-set-card">' +
          '<div class="nb-aud-hd">' +
            '<div class="nb-aud-title">发布对象全部人员明细（共 ' + totalPeople + ' 人）</div>' +
            '<span style="font-size:12px;color:var(--text-muted)">学生 ' + stuCount + ' 人 · 教师 ' + teaCount + ' 人</span>' +
          '</div>' +
          '<div class="nb-pm-bar">' +
            '<div class="pm-role-tabs" id="nb-pm-roles">' +
              '<button type="button" data-nb-role="student" class="' + (defaultRole === 'student' ? 'active' : '') + '">学生 (' + stuCount + ')</button>' +
              '<button type="button" data-nb-role="teacher" class="' + (defaultRole === 'teacher' ? 'active' : '') + '">教师 (' + teaCount + ')</button>' +
            '</div>' +
            '<input class="pm-search" id="nb-pm-q" placeholder="请输入姓名搜索" autocomplete="off">' +
          '</div>' +
          '<div class="nb-pm-wrap">' +
            '<table class="pm-tbl">' +
              '<thead><tr><th style="width:60px">序号</th><th style="width:140px">姓名</th><th id="nb-pm-col3">' + (defaultRole === 'teacher' ? '主职务' : '所属年级班级') + '</th></tr></thead>' +
              '<tbody id="nb-pm-tbody"></tbody>' +
            '</table>' +
            '<div class="nb-pm-ft">' +
              '<span id="nb-pm-total"></span>' +
              '<div style="display:flex;gap:6px">' +
                '<button type="button" class="pg-btn" id="nb-pm-prev">上一页</button>' +
                '<button type="button" class="pg-btn" id="nb-pm-next">下一页</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    return '<div class="nb-wrap">' +
      '<div class="nb-tabs">' +
        '<button type="button" class="nb-tab active" data-nb-tab="content">通知内容快照</button>' +
        (hasPublish ? '<button type="button" class="nb-tab" data-nb-tab="publish">发布设置与对象明细 <span class="cnt">' + totalPeople + '人</span></button>' : '') +
      '</div>' +
      '<div class="nb-pane active" data-nb-pane="content">' + tab1Html + '</div>' +
      (hasPublish ? '<div class="nb-pane" data-nb-pane="publish">' + tab2Html + '</div>' : '') +
    '</div>';
  }

  function formatLedgerDetail(row){
    if (!row) return '—';
    const base = String(row.detail || '').trim();
    if (!row.noticeSnapshot || base.includes('\\n')) return base || '—';
    const s = row.noticeSnapshot;
    const ps = s.publishSettings || {};
    const lines = [
      '【' + (s.school || '学校') + '】' + (row.type || '代发通知') + '“' + (s.title || row.object || '') + '”',
      '发布名义：' + (s.senderName || '以学校名义发送') + ' ｜ 全文背景：' + (s.themeLabel || '简洁白底') + ' ｜ 查收方式：' + (ps.ack || s.ack || '—') + ' ｜ 定时发送：' + (ps.schedule || (s.scheduledAt ? ('开启（' + s.scheduledAt + '）') : '关闭（立即发送）'))
    ];
    const stuTotal = ps.studentTotal ?? s.audience?.studentsTotal ?? 0;
    const teaTotal = ps.teacherTotal ?? s.audience?.teachersTotal ?? 0;
    lines.push('发布对象：学生 ' + stuTotal + ' 人、教师 ' + teaTotal + ' 人');
    const txt = (s.blocks || []).filter(b => (b.type || b.kind) === 'text').map(b => String(b.text || '').replace(/\\s+/g, ' ').trim()).filter(Boolean).join(' ');
    lines.push('正文内容：' + (txt || '共 ' + (s.blocks || []).length + ' 个正文块'));
    const atts = (s.attachments || []).map(a => a.name || a.title || a.url).filter(Boolean);
    lines.push('附件清单：' + (atts.length ? atts.join('、') : '无'));
    return lines.join('\\n');
  }

  function openDetailDrawer(row){
    if (!row) return;
    const agName = resolveCurrentAgentDisplayName();
    const objHtml = renderObjectHtml(row.object, true);
    const stBadge = row.actorStatus === 'DISABLED' ? '<span class="actor-status">已停用</span>' : row.actorStatus === 'DELETED' ? '<span class="actor-status">已删除</span>' : '';
    const detailText = formatLedgerDetail(row);
    const baseRows = [
      ['操作时间', '<span class="mono">' + esc(row.time) + '</span>'],
      ['操作人', esc(row.actorName) + stBadge],
      ['所属代理商', esc(agName)],
      ['操作类型', '<span class="tag ' + tagClass(row.type) + '">' + esc(row.type) + '</span>'],
      ['操作对象', objHtml],
      ['操作详情', '<span class="lg-full">' + esc(detailText) + '</span>'],
      ['来源 IP', '<span class="mono">' + esc(row.ip || '--') + '</span>']
    ];

    const bd = document.getElementById('drawer-bd');
    bd.innerHTML = baseRows.map(([k, v]) => '<div class="kv"><span class="k">' + k + '</span><div class="v">' + v + '</div></div>').join('');

    document.getElementById('drawer-mask').classList.add('show');
    document.getElementById('drawer').classList.add('show');
  }

  function closeDetailDrawer(){
    document.getElementById('drawer-mask').classList.remove('show');
    document.getElementById('drawer').classList.remove('show');
  }

  function openLightbox(src, cap){
    document.getElementById('lb-img').src = src;
    document.getElementById('lb-cap').textContent = cap || '图片预览';
    document.getElementById('lb-mask').classList.add('show');
  }

  function closeLightbox(){
    document.getElementById('lb-mask').classList.remove('show');
  }

  function exportFilteredExcel(){
    const rows = filteredLogs();
    if (!rows.length) { toast('当前筛选条件下暂无可导出数据'); return; }
    const agName = resolveCurrentAgentDisplayName();
    const csvCell = (val, forceText) => {
      const s = String(val ?? '').replace(/\\r?\\n/g, ' ');
      if (forceText && /^[A-Za-z0-9-]{12,}$/.test(s)) return '="\\"' + s.replace(/"/g, '""') + '\\""';
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const headers = ['操作时间', '操作人', '所属代理商', '操作类型', '操作对象', '操作详情', '来源 IP'];
    const lines = [headers.map(h => csvCell(h, false)).join(',')];
    rows.forEach(r => {
      lines.push([
        csvCell(r.time, false),
        csvCell(r.actorName, false),
        csvCell(agName, false),
        csvCell(r.type, false),
        csvCell(r.object, true),
        csvCell(r.detail, false),
        csvCell(r.ip || '--', false)
      ].join(','));
    });
    const blob = new Blob(['\\ufeff' + lines.join('\\r\\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '代理商操作日志_' + rows.length + '条.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('已按当前筛选条件导出 ' + rows.length + ' 条操作日志');
  }

  function renderTypeOptions(){
    const q = state.typeQuery.trim().toLowerCase();
    let html = '';
    for (const g of TYPE_GROUPS) {
      const items = g.items.filter(it => !q || it.toLowerCase().includes(q) || g.group.toLowerCase().includes(q));
      if (!items.length) continue;
      html += '<div class="cb-grp">' + esc(g.group) + '</div>' +
        items.map(it => '<button type="button" class="cb-opt' + (state.type === it ? ' active' : '') + '" data-pick-type="' + esc(it) + '"><span>' + esc(it) + '</span></button>').join('');
    }
    return html || '<div class="cb-empty">无匹配操作类型</div>';
  }

  function renderActorOptions(){
    const q = state.actorQuery.trim().toLowerCase();
    const items = AGENT_ACCOUNTS.filter(a => !q || a.name.toLowerCase().includes(q) || a.user.toLowerCase().includes(q));
    if (!items.length) return '<div class="cb-empty">无匹配代理商账号</div>';
    return '<div class="cb-grp">代理商账号（' + items.length + '）</div>' +
      items.map(a => {
        const badge = a.status === 'DISABLED' ? '<span class="cb-off">已停用</span>' : a.status === 'DELETED' ? '<span class="cb-off">已删除</span>' : '';
        return '<button type="button" class="cb-opt' + (state.actor === a.user ? ' active' : '') + '" data-pick-actor="' + esc(a.user) + '"><span class="cb-opt-main"><span>' + esc(a.name) + '</span>' + badge + '</span><span class="cb-user">' + esc(a.user) + '</span></button>';
      }).join('');
  }

  function render(){
    const rows = filteredLogs();
    const pages = Math.max(1, Math.ceil(rows.length / state.size));
    state.page = Math.min(Math.max(1, state.page), pages);
    const slice = rows.slice((state.page - 1) * state.size, state.page * state.size);

    const activeActor = AGENT_ACCOUNTS.find(a => a.user === state.actor);
    const actorDisplay = state.openCombo === 'actor' ? state.actorQuery : (activeActor ? (activeActor.name + '（' + activeActor.user + '）') : '');
    const typeDisplay = state.openCombo === 'type' ? state.typeQuery : state.type;

    const pageBtns = [];
    for (let i = 1; i <= pages; i++) {
      pageBtns.push('<button type="button" class="pg-btn' + (i === state.page ? ' active' : '') + '" data-pg="' + i + '">' + i + '</button>');
    }

    const agName = resolveCurrentAgentDisplayName();
    const chips = [];
    if (state.kw.trim()) chips.push('关键词：' + state.kw.trim());
    if (state.type) chips.push('操作类型：' + state.type);
    if (state.actor) chips.push('操作人：' + (activeActor ? activeActor.name : state.actor));
    if (state.range === '1d') chips.push('时间：今天');
    else if (state.range === '7d') chips.push('时间：近 7 天');
    else if (state.range === 'custom') chips.push('时间：' + (state.startDate || '不限') + ' ~ ' + (state.endDate || '不限'));

    document.getElementById('app').innerHTML =
      '<div class="page-hd"><h1>操作日志</h1></div>' +
      '<div class="card">' +
        '<div class="filter-bar">' +
          '<input class="search-ipt" id="f-kw" placeholder="操作对象 / 详情关键词" value="' + esc(state.kw) + '">' +
          '<div class="fb-combo' + (state.openCombo === 'type' ? ' open' : '') + (state.type ? ' has-val' : '') + '" id="cb-type">' +
            '<input id="f-type-in" placeholder="全部操作类型" value="' + esc(typeDisplay) + '" autocomplete="off">' +
            '<button type="button" class="cb-x" data-clear="type" aria-label="清除操作类型">×</button>' +
            '<div class="fb-combo-dd">' + renderTypeOptions() + '</div>' +
          '</div>' +
          '<div class="fb-combo is-actor' + (state.openCombo === 'actor' ? ' open' : '') + (state.actor ? ' has-val' : '') + '" id="cb-actor">' +
            '<input id="f-actor-in" placeholder="全部操作人" value="' + esc(actorDisplay) + '" autocomplete="off">' +
            '<button type="button" class="cb-x" data-clear="actor" aria-label="清除操作人">×</button>' +
            '<div class="fb-combo-dd">' + renderActorOptions() + '</div>' +
          '</div>' +
          '<select class="sel-dt" id="f-range" title="按操作时间筛选" aria-label="操作时间">' +
            [['1d','今天'],['7d','近 7 天'],['30d','近 30 天'],['custom','自定义区间']].map(([v,t]) => '<option value="' + v + '"' + (state.range === v ? ' selected' : '') + '>' + t + '</option>').join('') +
          '</select>' +
          (state.range === 'custom'
            ? '<div class="dt-range"><input type="date" class="dt-ipt" id="f-d1" value="' + esc(state.startDate) + '" aria-label="开始日期"><span>~</span><input type="date" class="dt-ipt" id="f-d2" value="' + esc(state.endDate) + '" aria-label="结束日期"></div>'
            : '') +
          '<button type="button" class="btn" id="f-query" style="background:var(--brand);border-color:var(--brand);color:#fff">查询</button>' +
          '<button type="button" class="btn" id="f-reset">重置</button>' +
          '<div class="fb-grow"></div>' +
          '<button type="button" class="btn" id="f-export">导出当前结果</button>' +
        '</div>' +
        '<div class="fb-active-tip' + (chips.length ? ' show' : '') + '" id="f-active-tip">' +
          '<span>' + (chips.length ? ('已筛选：' + esc(chips.join(' ｜ ')) + ' ｜ 共 ' + rows.length + ' 条') : '') + '</span>' +
          '<button type="button" class="clear-all" id="f-clear-all" aria-label="清除全部筛选">×</button>' +
        '</div>' +
        '<div class="table-wrap"><table class="log-table"><thead><tr>' +
          '<th>操作时间</th><th>操作人</th><th>操作类型</th><th>操作对象</th><th>操作详情</th><th>来源 IP</th><th>操作</th>' +
        '</tr></thead><tbody>' +
          (slice.length ? slice.map((r, idx) => {
            const stBadge = r.actorStatus === 'DISABLED' ? '<span class="actor-status">已停用</span>' : r.actorStatus === 'DELETED' ? '<span class="actor-status">已删除</span>' : '';
            const objCell = renderObjectHtml(r.object, false);
            const fullDetail = formatLedgerDetail(r);
            const oneLine = firstLineSummary(fullDetail);
            return '<tr class="clickable" data-detail-idx="' + idx + '">' +
              '<td class="col-time">' + esc(r.time) + '</td>' +
              '<td class="col-actor"><div class="actor-line">' + esc(r.actorName) + stBadge + '</div><div class="actor-sub">' + esc(agName) + '</div></td>' +
              '<td class="col-type"><span class="tag ' + tagClass(r.type) + '">' + esc(r.type) + '</span></td>' +
              '<td class="col-obj" title="' + esc(r.object) + '">' + objCell + '</td>' +
              '<td class="lg-dc"><div class="lg-dt" title="' + esc(fullDetail) + '">' + esc(oneLine) + '</div></td>' +
              '<td class="col-ip"><span class="mono">' + esc(r.ip || '--') + '</span></td>' +
              '<td class="col-act"><button type="button" class="act-btn" data-detail-idx="' + idx + '">详情</button></td>' +
            '</tr>';
          }).join('') : '<tr><td colspan="7" class="empty-cell">暂无对应数据</td></tr>') +
        '</tbody></table></div>' +
        (rows.length ? '<div class="pager"><span>共 ' + rows.length + ' 条 · 第 ' + state.page + ' / ' + pages + ' 页</span><div class="pg-right"><button type="button" class="pg-btn" data-pg="' + (state.page - 1) + '"' + (state.page <= 1 ? ' disabled' : '') + '>‹</button>' + pageBtns.join('') + '<button type="button" class="pg-btn" data-pg="' + (state.page + 1) + '"' + (state.page >= pages ? ' disabled' : '') + '>›</button><select class="size-sel" id="f-size" aria-label="每页条数">' + [10,20,50,100].map(n => '<option value="' + n + '"' + (state.size === n ? ' selected' : '') + '>' + n + ' 条/页</option>').join('') + '</select><span class="pg-jump">跳至<input id="f-jump" type="number" min="1" max="' + pages + '" value="' + state.page + '">页</span></div></div>' : '') +
      '</div>';

    // Bind events
    const kwEl = document.getElementById('f-kw');
    kwEl.addEventListener('input', e => {
      state.kw = e.target.value; state.page = 1; render();
      const n = document.getElementById('f-kw'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    });

    const typeIn = document.getElementById('f-type-in');
    typeIn.addEventListener('focus', () => { if (state.openCombo !== 'type') { state.openCombo = 'type'; state.typeQuery = ''; render(); document.getElementById('f-type-in')?.focus(); } });
    typeIn.addEventListener('input', e => {
      state.openCombo = 'type'; state.typeQuery = e.target.value; render();
      const n = document.getElementById('f-type-in'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    });

    const actorIn = document.getElementById('f-actor-in');
    actorIn.addEventListener('focus', () => { if (state.openCombo !== 'actor') { state.openCombo = 'actor'; state.actorQuery = ''; render(); document.getElementById('f-actor-in')?.focus(); } });
    actorIn.addEventListener('input', e => {
      state.openCombo = 'actor'; state.actorQuery = e.target.value; render();
      const n = document.getElementById('f-actor-in'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    });

    document.querySelectorAll('[data-pick-type]').forEach(b => b.addEventListener('mousedown', e => {
      e.preventDefault(); state.type = b.dataset.pickType; state.typeQuery = ''; state.openCombo = ''; state.page = 1; render();
    }));
    document.querySelectorAll('[data-pick-actor]').forEach(b => b.addEventListener('mousedown', e => {
      e.preventDefault(); state.actor = b.dataset.pickActor; state.actorQuery = ''; state.openCombo = ''; state.page = 1; render();
    }));
    document.querySelectorAll('[data-clear]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      if (b.dataset.clear === 'type') { state.type = ''; state.typeQuery = ''; }
      else { state.actor = ''; state.actorQuery = ''; }
      state.openCombo = ''; state.page = 1; render();
    }));

    document.getElementById('f-range').addEventListener('change', e => { state.range = e.target.value; state.page = 1; render(); });
    document.getElementById('f-d1')?.addEventListener('change', e => { state.startDate = e.target.value; state.page = 1; render(); });
    document.getElementById('f-d2')?.addEventListener('change', e => { state.endDate = e.target.value; state.page = 1; render(); });
    const resetAll = () => {
      state.kw = ''; state.type = ''; state.typeQuery = ''; state.actor = ''; state.actorQuery = '';
      state.range = '30d'; state.startDate = ''; state.endDate = ''; state.openCombo = ''; state.page = 1; render();
    };
    document.getElementById('f-query')?.addEventListener('click', () => { state.page = 1; render(); });
    document.getElementById('f-reset').addEventListener('click', resetAll);
    document.getElementById('f-clear-all')?.addEventListener('click', resetAll);
    document.getElementById('f-export').addEventListener('click', exportFilteredExcel);
    document.getElementById('f-size')?.addEventListener('change', e => { state.size = Number(e.target.value) || 20; state.page = 1; render(); });
    document.getElementById('f-jump')?.addEventListener('change', e => { const p = Number(e.target.value); if (p >= 1 && p <= pages) { state.page = p; render(); } });
    document.querySelectorAll('[data-pg]').forEach(b => b.addEventListener('click', () => { const p = Number(b.dataset.pg); if (p >= 1 && p <= pages) { state.page = p; render(); } }));
    document.querySelectorAll('tr[data-detail-idx]').forEach(tr => tr.addEventListener('click', () => openDetailDrawer(slice[Number(tr.dataset.detailIdx)])));
  }

  document.getElementById('drawer-bd').addEventListener('click', e => {
    const tab = e.target.closest('[data-nb-tab]');
    if (tab) {
      const target = tab.dataset.nbTab;
      document.getElementById('drawer-bd').querySelectorAll('[data-nb-tab]').forEach(b => b.classList.toggle('active', b.dataset.nbTab === target));
      document.getElementById('drawer-bd').querySelectorAll('[data-nb-pane]').forEach(p => p.classList.toggle('active', p.dataset.nbPane === target));
      return;
    }
    const roleBtn = e.target.closest('[data-nb-role]');
    if (roleBtn) {
      pmState.role = roleBtn.dataset.nbRole || 'student';
      pmState.page = 1;
      document.getElementById('drawer-bd').querySelectorAll('[data-nb-role]').forEach(b => b.classList.toggle('active', b === roleBtn));
      renderInlinePersonnel();
      return;
    }
    if (e.target.closest('#nb-pm-prev')) {
      pmState.page = Math.max(1, pmState.page - 1);
      renderInlinePersonnel();
      return;
    }
    if (e.target.closest('#nb-pm-next')) {
      pmState.page++;
      renderInlinePersonnel();
      return;
    }
    const copyLink = e.target.closest('[data-copy-link]');
    if (copyLink) {
      const url = copyLink.dataset.copyLink || '';
      if (!url) { toast('暂无可复制的链接地址'); return; }
      (navigator.clipboard?.writeText ? navigator.clipboard.writeText(url) : Promise.reject())
        .then(() => toast('链接已复制'))
        .catch(() => {
          try { const ta = document.createElement('textarea'); ta.value = url; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('链接已复制'); }
          catch { toast('复制失败，请手动复制链接'); }
        });
      return;
    }
    const cp = e.target.closest('[data-copy]');
    if (cp) { copyText(cp.dataset.copy); return; }
    const img = e.target.closest('[data-preview-src]');
    if (img && img.dataset.previewSrc) {
      openLightbox(img.dataset.previewSrc, img.dataset.previewCap);
      return;
    }
  });

  document.addEventListener('click', e => {
    if (state.openCombo && !e.target.closest('.fb-combo')) {
      state.openCombo = ''; render();
    }
  });
  document.getElementById('lb-close').addEventListener('click', closeLightbox);
  document.getElementById('lb-mask').addEventListener('click', e => { if (e.target === document.getElementById('lb-mask')) closeLightbox(); });
  document.getElementById('drawer-mask').addEventListener('click', closeDetailDrawer);
  document.getElementById('drawer-close').addEventListener('click', closeDetailDrawer);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (document.getElementById('lb-mask').classList.contains('show')) closeLightbox();
      else closeDetailDrawer();
    }
  });
  window.addEventListener('storage', render);
  window.addEventListener('message', e => {
    if (e.data?.channel === 'zxh-shell-nav-v1' && e.data?.type === 'refresh') render();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  render();
})();
</script>
</body>
</html>`;
