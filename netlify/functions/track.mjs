import { getStore } from '@netlify/blobs';

const cleanString=(v,max=180)=>typeof v==='string'?v.slice(0,max):'';
const cleanData=(obj)=>{
  if(!obj||typeof obj!=='object'||Array.isArray(obj))return {};
  const out={};
  for(const [k,v] of Object.entries(obj).slice(0,20)){
    if(['string','number','boolean'].includes(typeof v))out[cleanString(k,60)]=typeof v==='string'?cleanString(v,180):v;
  }
  return out;
};

export default async (req) => {
  if(req.method!=='POST')return new Response('Method not allowed',{status:405});
  try{
    const raw=await req.text();
    if(raw.length>12000)return new Response('Payload too large',{status:413});
    const body=JSON.parse(raw||'{}');
    const event=cleanString(body.event,80);
    if(!event)return new Response('Missing event',{status:400});
    const now=new Date();
    const date=now.toISOString().slice(0,10);
    const payload={
      ts:now.toISOString(),event,path:cleanString(body.path,180)||'/',session:cleanString(body.session,80),
      referrer:cleanString(body.referrer,180),device:['mobile','tablet','desktop'].includes(body.device)?body.device:'unknown',data:cleanData(body.data)
    };
    const store=getStore({name:'tazzrugs-analytics',region:'us-east-2'});
    const key=`${date}/${Date.now()}-${crypto.randomUUID()}`;
    await store.set(key,JSON.stringify(payload),{onlyIfNew:true});
    return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  }catch(err){
    console.error('analytics track error',err);
    return Response.json({ok:false},{status:400,headers:{'Cache-Control':'no-store'}});
  }
};

export const config={path:'/api/track'};
