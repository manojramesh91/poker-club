// Poker Club server: static page + WebSocket database. Data is saved to data.json (set DATA_FILE to use a persistent disk).
const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const F=process.env.DATA_FILE||path.join(__dirname,'data.json'),PORT=process.env.PORT||3000;
// Storage: if UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set, data is kept in Upstash (free, survives restarts).
// Otherwise it is kept in a file. Live game state (game, act) is never saved; players, chips, chat and history are.
const UU=process.env.UPSTASH_REDIS_REST_URL,UT=process.env.UPSTASH_REDIS_REST_TOKEN;
const cmd=async a=>(await(await fetch(UU,{method:'POST',headers:{Authorization:'Bearer '+UT},body:JSON.stringify(a)})).json()).result;
let DB={},tm=null;
const snap=()=>{const{game,act,...r}=DB;return JSON.stringify(r)};
const save=()=>{clearTimeout(tm);tm=setTimeout(()=>{if(UU)cmd(['SET','pokerclub',snap()]).catch(e=>console.log('save failed',e.message));
 else fs.writeFile(F+'.tmp',snap(),e=>{if(!e)fs.rename(F+'.tmp',F,()=>{})})},UU?1500:400)};
async function load(){try{DB=JSON.parse(UU?(await cmd(['GET','pokerclub'])||'{}'):fs.readFileSync(F,'utf8'))}catch(e){DB={}}}
const srv=http.createServer((q,r)=>{if(q.url.split('?')[0]==='/'){r.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(path.join(__dirname,'index.html')).pipe(r)}else{r.writeHead(404);r.end()}});
const wss=new WebSocketServer({server:srv,path:'/ws'}),conns=new Set(),ADMIN_ONLY=new Set(['players','game','hist']);
const authed=c=>c.pid||c.admin;
const canRead=(c,cn)=>c==='cfg'?false:c==='act'?cn.admin:true;
function view(c,id,d,cn){if(!d)return d;if(c==='players'){const{h,...r}=d;return r}
 if(c==='game'&&id==='hole')return{h:cn.pid&&d.h&&d.h[cn.pid]?{[cn.pid]:d.h[cn.pid]}:{}};return d}
function run(c,w,o,l){let a=Object.entries(DB[c]||{}).map(([id,d])=>({id,d}));
 (w||[]).forEach(([f,v])=>a=a.filter(x=>x.d[f]===v));
 if(o)a.sort((x,y)=>(x.d[o[0]]>y.d[o[0]]?1:-1)*(o[1]==='desc'?-1:1));
 return l?a.slice(0,l):a}
function push(cn,sid,s){
 if(s.path){const[c,id]=s.path.split('/');cn.send({sid,snap:{id,d:canRead(c,cn)?view(c,id,(DB[c]||{})[id],cn):undefined}})}
 else cn.send({sid,snap:canRead(s.col,cn)?run(s.col,s.w,s.o,s.l).map(x=>({id:x.id,d:view(s.col,x.id,x.d,cn)})):[]})}
function notify(c){conns.forEach(cn=>Object.values(cn.subs).forEach(s=>{if((s.path&&s.path.split('/')[0]===c)||s.col===c)push(cn,s.sid,s)}))}
function write(cn,m){
 let c,id;if(m.op==='add'){c=m.col;id=Math.random().toString(36).slice(2,9)+Date.now().toString(36)}else[c,id]=String(m.path).split('/');
 if(!authed(cn)||c==='cfg'||!id)return null;
 if(ADMIN_ONLY.has(c)&&!cn.admin)return null;
 if(c==='act'&&!cn.admin&&id!==cn.pid)return null;
 if(c==='chat'){const d=m.data||{};d.n=cn.pid&&DB.players&&DB.players[cn.pid]?DB.players[cn.pid].n:'Admin';d.x=String(d.x||'').slice(0,200);d.z=Date.now();m.data=d}
 const col=DB[c]=DB[c]||{};
 if(m.op==='del')delete col[id];else if(m.op==='update')col[id]=Object.assign(col[id]||{},m.data);else col[id]=m.data;
 if(c==='hist'){const k=Object.keys(col);if(k.length>200)k.sort((a,b)=>col[a].z-col[b].z).slice(0,k.length-200).forEach(x=>delete col[x])}
 if(c==='chat'){const k=Object.keys(col);if(k.length>300)k.sort((a,b)=>col[a].z-col[b].z).slice(0,k.length-300).forEach(x=>delete col[x])}
 save();notify(c);return id}
wss.on('connection',ws=>{
 const cn={subs:{},pid:null,admin:false,bad:0,send:m=>ws.readyState===1&&ws.send(JSON.stringify(m))};conns.add(cn);
 ws.on('close',()=>conns.delete(cn));
 ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch(e){return}
  const rep=res=>{if(m.rid)cn.send({rid:m.rid,res:res===undefined?null:res})};
  if(m.op==='auth'){if(cn.bad>8)return rep('locked');const a=DB.cfg&&DB.cfg.admin;
   if(!a){(DB.cfg=DB.cfg||{}).admin={h:String(m.h)};save();cn.admin=true;return rep('created')}
   if(a.h===m.h){cn.admin=true;return rep('ok')}cn.bad++;return rep('bad')}
  if(m.op==='plogin'){if(cn.bad>8)return rep(null);const f=Object.entries(DB.players||{}).find(([,d])=>d.h===m.h);
   if(!f){cn.bad++;return rep(null)}cn.pid=f[0];return rep(f[0])}
  if(!authed(cn))return rep(null);
  if(m.op==='sub'){cn.subs[m.sid]=m;push(cn,m.sid,m)}
  else if(m.op==='unsub')delete cn.subs[m.sid];
  else if(m.op==='q')rep(canRead(m.col,cn)?run(m.col,m.w,m.o,m.l).map(x=>({id:x.id,d:view(m.col,x.id,x.d,cn)})):[]);
  else if(m.op==='get'){const[c,id]=String(m.path).split('/');rep(canRead(c,cn)?view(c,id,(DB[c]||{})[id],cn):null)}
  else if(['set','update','add','del'].includes(m.op))rep(write(cn,m)||null)});
});
load().then(()=>srv.listen(PORT,()=>console.log('Poker Club on port '+PORT+(UU?' (Upstash storage)':' (file storage)'))));
