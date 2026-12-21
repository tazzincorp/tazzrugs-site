import { getStore } from '@netlify/blobs';

const dayKey=(d)=>d.toISOString().slice(0,10);
const countBy=(items,keyFn)=>{const m=new Map();for(const x of items){const k=keyFn(x)||'Unknown';m.set(k,(m.get(k)||0)+1)}return [...m.entries()].sort((a,b)=>b[1]-a[1]).map(([name,count])=>({name,count}))};

export default async (req) => {
  const expected=process.env.TAZZ_ANALYTICS_TOKEN;
  if(!expected)return Response.json({error:'Analytics token is not configured.'},{status:503,headers:{'Cache-Control':'no-store'}});
  const auth=req.headers.get('authorization')||'';
  if(auth!==`Bearer ${expected}`)return Response.json({error:'Unauthorized'},{status:401,headers:{'Cache-Control':'no-store'}});
  const url=new URL(req.url);const days=Math.min(90,Math.max(1,Number(url.searchParams.get('days')||30)));
  const store=getStore({name:'tazzrugs-analytics',region:'us-east-2'});const keys=[];
  for(let i=0;i<days;i++){
    const d=new Date();d.setUTCDate(d.getUTCDate()-i);
    const list=await store.list({prefix:`${dayKey(d)}/`});keys.push(...list.blobs.map(x=>x.key));
    if(keys.length>5000)break;
  }
  const events=(await Promise.all(keys.slice(0,5000).map(k=>store.get(k,{type:'json'})))).filter(Boolean);
  const pageViews=events.filter(x=>x.event==='page_view');
  const sessions=new Set(pageViews.map(x=>x.session).filter(Boolean));
  const daily=countBy(pageViews,x=>String(x.ts||'').slice(0,10)).sort((a,b)=>a.name.localeCompare(b.name));
  const summary={
    days,events:events.length,pageViews:pageViews.length,uniqueSessions:sessions.size,
    quoteSubmits:events.filter(x=>x.event==='quote_submit').length,
    checkoutClicks:events.filter(x=>x.event==='checkout_click').length,
    addToCart:events.filter(x=>x.event==='add_to_cart').length,
    productViews:events.filter(x=>x.event==='product_view').length,
    topPages:countBy(pageViews,x=>x.path).slice(0,10),
    topEvents:countBy(events,x=>x.event).slice(0,12),
    referrers:countBy(pageViews.filter(x=>x.referrer),x=>x.referrer).slice(0,10),
    devices:countBy(pageViews,x=>x.device),daily
  };
  return Response.json(summary,{headers:{'Cache-Control':'no-store','Content-Type':'application/json'}});
};

export const config={path:'/api/analytics-summary'};
