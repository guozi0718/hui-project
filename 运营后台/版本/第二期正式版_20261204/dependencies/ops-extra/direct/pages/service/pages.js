/* =========================================================
   【客服管理组】页面配置  pages/service/pages.js
   本组负责人只维护本文件：页面注册（P.*）与自定义渲染器（CUSTOM.*）。
   左侧导航结构改动请改 components/nav/nav.js；框架改动请改 core/。
   注意：本文件会被所有入口页加载（共享演示数据层需要完整注册表），
   但只有 客服管理 入口会渲染本组页面。
   ========================================================= */

/* ---- 客服管理 ---- */
P.userFeedback={t:'用户反馈',filters:[RG('所在区域'),S('学校名称'),I('反馈家长'),S('问题类型'),S('状态',{opts:['待处理','已处理']}),I('反馈家长手机号',{ph:'请输入反馈家长手机号'})],fold:2,rightExport:1,
 cols:['所在区域','所在学校','反馈家长','反馈家长手机号','反馈关联孩子','反馈类型','反馈内容','反馈时间','状态'],
 rows:i=>[r(REG,i),r(SCH,i),r(NM,i),ph(i),r(KID,i),r(OPTS['问题类型'],i),r(['希望增加到校推送提醒','校徽绑定后无法显示','建议支持多个家长同时接收'],i),dt(i),i%2?tag('已处理'):tag('待处理','o')],
 ops:i=>[['查看',i%2?'dlg:feedbackDone':'dlg:feedback']],total:2};
P.userDataQuery={t:'用户数据查询',type:'userQuery'};
P.freqAskQuestionsConf={t:'常见问题配置',type:'faq'};
P.viewAttendanceStatistics={t:'查看考勤统计',type:'attStat',parent:'userDataQuery'};

CUSTOM.faq=()=>{const cats=['智能校徽','到离校提醒','请假','家人与账号'];const qs=[['补办的新校徽多久能拿到？','孩子的校徽丢了怎么办？'],['为什么没有收到到校提醒？'],['如何为孩子请假？'],['如何邀请家人一起接收消息？','如何更换绑定手机号？']][state.faqTab];
  return `<div class="ph"><h2>常见问题配置</h2><p>配置小程序前端"帮助中心"展示的常见问题，按当前展示顺序在小程序端展示，您可拖动改变展示顺序</p></div>
  <div class="toolbar"><button class="btn pri" data-act="dlg:faqAdd">＋ 新增问题</button><div class="r"><button class="btn" data-act="dlg:phoneCfg">客服电话配置</button></div></div>
  <div class="ltabs">${cats.map((t,i)=>`<span class="${i==state.faqTab?'on':''}" data-act="faqtab:${i}">${t}</span>`).join('')}</div>
  <div class="faq">${qs.map((q,i)=>`<div class="q"><span class="ar" data-act="faqx" style="cursor:pointer">›</span><span class="drag">☰</span><b style="flex:1;font-weight:600">${q}</b>${tag('已启用')}${lk('编辑','dlg:faqEdit')}${lk('删除','confirm:确认删除该常见问题吗？','red')}</div><div class="a" style="display:none">此处展示问题答案（演示文案）。</div>`).join('')}</div>`};

CUSTOM.userQuery=()=>{const res=state.uq;return `<div class="ph"><h2>用户数据快速查询</h2><p>以家长为中心聚合孩子、考勤、校徽、订单、退款、反馈记录</p></div>
  <div class="sec" style="padding:20px 24px"><div style="display:flex;gap:10px;max-width:560px"><input class="ipt" id="uqi" style="flex:1" placeholder="🔍 输入家长手机号/姓名进行查询"><button class="btn pri" data-act="uq">查询</button><button class="btn" data-act="uqr">重置</button></div><div style="font-size:12px;color:var(--t3);margin-top:8px">支持按家长姓名或手机号模糊查询，请从匹配结果中选择正确的家长。</div></div>
  <div class="two"><div class="panel"><div style="display:flex;justify-content:space-between;margin-bottom:12px"><b>查询结果</b><span style="color:var(--t3);font-size:13px">找到${res?res.length:0}位家长</span></div>${res?res.map((p,i)=>`<div class="pitem ${i==state.uqSel?'on':''}" data-act="uqs:${i}"><b>${p}</b>　<span style="color:var(--t3)">${ph(i)}</span><div style="font-size:12px;color:var(--t3)">关联孩子：${r(KID,i)}（${r(SCH,i)}）</div></div>`).join(''):'<div class="empty">📭<br>暂无数据<br><span style="font-size:12px">暂无查询结果</span></div>'}</div>
  <div class="panel">${res?uqDetail():'<div class="empty" style="padding-top:80px">📭<br>暂无数据<br><span style="font-size:12px">请先从左侧选择要查看的用户</span></div>'}</div></div>`};

CUSTOM.attStat=(k,c)=>{const days=[];for(let i=0;i<3;i++)days.push(`<div class="off">${27+i}</div>`);days.unshift('<div class="off">26</div>');for(let d=1;d<=31;d++){const w=(d+3)%7;let cl=w==0||w==6?'':r(['ok','ok','ok','late','ok','lv','abs','ok'],d);days.push(`<div class="${cl}">${d}</div>`)}
  return backbar({t:'查看考勤统计 当前学生：王小乐',parent:1})+`<div class="grp-t">考勤统计</div><div class="stats" style="grid-template-columns:repeat(6,1fr)">${[['应出勤天数',22],['实际出勤天数',19],['缺勤天数',1],['迟到早退次数',2],['缺卡次数',1],['请假次数',1]].map(x=>`<div class="stat"><div class="v">${x[1]}</div><div class="d">${x[0]}</div></div>`).join('')}</div>
  <div class="grp-t">考勤日历　<select class="sel" style="height:28px"><option>2026-10月</option></select></div><div class="cal">${['日','一','二','三','四','五','六'].map(x=>`<div class="h">${x}</div>`).join('')}${days.join('')}</div>
  <div class="legend"><span><i style="background:#f7f8fa;border:1px solid #ddd"></i>休息</span><span><i style="background:#e8f8ec"></i>正常</span><span><i style="background:#fff3e8"></i>迟到/早退/缺卡</span><span><i style="background:#fdecee"></i>缺勤</span><span><i style="background:#ecf2fe"></i>请假</span></div><div style="font-size:12px;color:var(--t3);margin-bottom:20px">注意，当天未设置排班班次时，当日日历显示休息</div>
  <div class="grp-t">日考勤表</div><div class="filters"><div class="fgrid">${fi(DR('考勤日期'))}</div><div class="factions"><button class="btn pri">查询</button><button class="btn">重置</button></div></div>
  ${tableHTML(['考勤日期','考勤班次','一天需打卡次数','考勤结果','上课1','下课1','上课2','下课2','上课3','下课3','请假'],i=>[dd(i),'常规班次',4,i==2?tag('迟到','o'):tag('正常'),'07:4'+i,'11:50','13:5'+i,'17:30','--','--','--'],5)}`};

function uqDetail(){const i=state.uqSel;const tabs=['孩子信息','考勤记录','校徽','办理记录','退款记录','反馈记录'];const t=state.uqTab||0;
 const tb=[()=>tableHTML(['孩子姓名','学校','班级','学生类型','操作'],j=>[r(KID,i+j),r(SCH,i),r(GR,i+j),'走读生',lk('查看考勤统计','page:viewAttendanceStatistics')],1+i%2),
  ()=>tableHTML(['日期','进校时间','离校时间','结果'],j=>[dd(j),'07:4'+j,'17:3'+j,j==1?tag('迟到','o'):tag('正常')],4),
  ()=>tableHTML(['EPC编号','款式','状态','激活日期'],j=>['1D5A0000DEMO700'+j,'别针款-方形',tag('已激活'),dd(j+5)],1),
  ()=>tableHTML(['办理记录编号','款式/数量','实付','状态','创建时间'],j=>[lk(code('SS',j),'page:transactionDetailsView'),'别针款 × 1',yuan(j?30:0),tag('已完成'),dt(j+3)],2),
  ()=>tableHTML(['退款单编号','金额','状态','发起时间'],()=>[],0),
  ()=>tableHTML(['反馈类型','反馈内容','状态','反馈时间'],j=>['功能建议','希望增加到校推送提醒',tag('已处理'),dt(3)],1)][t];
 return `<div style="display:flex;gap:12px;align-items:center;margin-bottom:12px"><b style="font-size:16px">${state.uq[i]}</b><span style="color:var(--t3)">${ph(i)}</span><span class="tag tag-b">家长</span></div><div class="ltabs">${tabs.map((x,j)=>`<span class="${j==t?'on':''}" data-act="uqt:${j}">${x}</span>`).join('')}</div>${tb()}`}
