/* =========================================================
   【财务结算组】页面配置  pages/finance/pages.js
   本组负责人只维护本文件：页面注册（P.*）与自定义渲染器（CUSTOM.*）。
   左侧导航结构改动请改 components/nav/nav.js；框架改动请改 core/。
   注意：本文件会被所有入口页加载（共享演示数据层需要完整注册表），
   但只有 财务结算 入口会渲染本组页面。
   ========================================================= */

/* ---- 财务结算 ---- */
const recon=['订单数','收款笔数','收款金额（元）','退款笔数','退款金额（元）','手续费（元）','净额（元）'];
/* 分润对账：按自然月汇总；金额以分计算后格式化，净分润＝分润金额－退款冲回金额。提现打款只统计已完成线下打款，不改变当期净分润。 */
const SHARE_SETTLE_URL='https://olivebird.netlify.app/ssb/admin-trade#settle';
const shareMonthLink=month=>`<a class="lk" href="${SHARE_SETTLE_URL}" target="_blank" rel="noopener noreferrer" title="打开代理商结算明细后，请手动切换“流水明细”并筛选 ${month}" aria-label="${month}，新窗口打开代理商结算明细">${month}</a>`;
const shareMonthAt=i=>new Date(Date.UTC(2026,10-i,1)).toISOString().slice(0,7),shareMonthKeys=Array.from({length:18},(_,i)=>shareMonthAt(i));
const shareMonthly=Array.from({length:18},(_,i)=>{
 const month=shareMonthAt(i),agents=6+(i*5)%9,receipts=86+(i*37)%160;
 const shareCents=1865400+(i*79123)%4850000,refundCount=i%4===0?0:2+(i*3)%11,refundCents=i%4===0?0:12600+(i*13729)%268000;
 const netCents=shareCents-refundCents,withdrawalCount=i%5===0?0:1+(i*2)%6,withdrawalCents=withdrawalCount?Math.min(netCents,520000+(i*33719)%1200000):0;
 return [shareMonthLink(month),agents,receipts,(shareCents/100).toFixed(2),refundCount,(refundCents/100).toFixed(2),(netCents/100).toFixed(2),withdrawalCount,(withdrawalCents/100).toFixed(2)];
});
P.shareReconciliation={t:'分润对账',filters:[S('对账月份',{opts:shareMonthKeys})],rightExport:1,
 cols:['对账月份','涉及代理商数','收款笔数','分润金额（元）','退款笔数','退款冲回金额（元）','净分润金额（元）','提现打款笔数','提现打款金额（元）'],
 rows:i=>shareMonthly[i],total:shareMonthly.length};
P.reconciliationMgmt={t:'交易对账',filters:[DR('日期',{v:'2026-09-28 ~ 2026-10-28'}),S('状态',{opts:['全部','相符','差异']})],fold:9,rightExport:1,
 cols:['日期',{g:'本地交易',c:recon},{g:'渠道交易',c:recon},'对账正常笔数','差异笔数','状态'],
 rows:i=>{const n=i%4?0:2+i%3;const v=[n,n,(n*30).toFixed(2),0,'0.00','0.00',(n*30).toFixed(2)];return [lk(dd(i+1),'page:reconciliationMgmtDetail'),...v,...v,n,0,tag('相符')]},total:30};
P.reconciliationMgmtDetail={t:'对账明细',back:1,parent:'reconciliationMgmt',filters:[S('交易类型'),S('对账结果'),I('商户/渠道交易号')],rightExport:1,
 cols:['交易时间','商户订单号','渠道交易号','交易类型','本地订单金额','本地交易金额（元）','本地手续费(返还为负)（元）','渠道交易金额（元）','渠道手续费 (返还为负)（元）','渠道名称','对账结果'],
 rows:i=>[dt(i,27),code('PM',i),'42000'+pad(i*98765%10000000,7)+'…',r(['支付','退款'],i),'30.00','30.00','0.00','30.00','0.00','微信支付',tag('相符')],ops:[['详情','drawer:reconDetail']],total:2,noPager:1};
