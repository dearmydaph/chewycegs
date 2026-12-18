const url=Deno.env.get('SUPABASE_URL')!, secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json'};
const reply=(data:any,status=200)=>new Response(JSON.stringify(data),{status,headers:cors});
async function api(path:string,opts:RequestInit={},token=secret){
 const r=await fetch(url+path,{...opts,headers:{apikey:secret,Authorization:'Bearer '+token,'Content-Type':'application/json',...(opts.headers||{})}});
 const text=await r.text(); let data; try{data=JSON.parse(text)}catch{data=text}
 if(!r.ok)throw new Error('Operação não concluída ('+r.status+').');return data;
}
const validHandle=(h:unknown):h is string=>typeof h==='string'&&/^@[a-z0-9_.]{1,30}$/.test(h);
const managedEmail=(u:any)=>u?.app_metadata?.chewy_managed===true&&typeof u.email==='string'&&u.email.endsWith('@joiners.chewycegs.invalid');
const stages=['item','frete','taxa'];
const LATE_START='2026-12-19',LATE_AMOUNT=5;
const localDay=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Maceio',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(t=>p.find(x=>x.type===t)!.value).join('-')};
function dateOK(v:any){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v}
const nextDay=(d:string)=>new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10);
function assessLate(s:any,today:string){
 s.lateFees=Array.isArray(s.lateFees)?s.lateFees:[];s.lateReviews=Array.isArray(s.lateReviews)?s.lateReviews:[];
 if(today<LATE_START)return;
 const first=new Map<string,string>();
 for(const x of s.items||[]){if(!validHandle(x.joiner))continue;for(const k of stages){const q=x[k];if(q?.status!=='Liberado'||!Number.isFinite(q.value)||q.value<=0||!dateOK(q.due)||q.due>=today)continue;const start=[LATE_START,nextDay(q.due),dateOK(q.lateSince)?q.lateSince:LATE_START].sort().at(-1)!;if(start<=today&&(!first.has(x.joiner)||start<first.get(x.joiner)!))first.set(x.joiner,start)}}
 const done=new Set(s.lateFees.map((f:any)=>f.joiner+'|'+f.date));for(const [joiner,start] of first){for(let d=start;d<=today;d=nextDay(d)){const key=joiner+'|'+d;if(!done.has(key)){s.lateFees.push({joiner,date:d,amount:LATE_AMOUNT,status:'Pendente'});done.add(key)}}}
}
function retainLate(s:any,next:any,today:string){
 next.lateFees=s.lateFees;next.lateReviews=s.lateReviews;
 const before=new Map((s.items||[]).map((x:any)=>[x.id,x]));
 for(const x of next.items){const prev:any=before.get(x.id);for(const k of stages){const q=x[k];if(!q||typeof q!=='object')continue;delete q.lateSince;if(q.status==='Liberado'){const old=prev?.[k];if(prev?.joiner===x.joiner&&old?.status==='Liberado'&&old.due===q.due){if(dateOK(old.lateSince))q.lateSince=old.lateSince}else q.lateSince=today}}}
 assessLate(next,today);
}
const publicData=(s:any)=>({sets:s.sets||[],rules:s.rules||'',terms:s.terms||'',categories:s.categories||[],fees:s.fees,rates:s.rates});
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({error:'Método inválido.'},405);
 try {
 const b=await req.json(), action=b.action;
 const [row]=await api('/rest/v1/chewy_portal_state?id=eq.1&select=version,payload'); const s=row.payload;
 if(action==='public')return reply(publicData(s));
 if(action==='resolveJoiner'){
  if(!validHandle(b.handle))return reply({error:'Confira o @ e a senha.'},400);
  const [p]=await api('/rest/v1/profiles?role=eq.member&username=eq.'+encodeURIComponent(b.handle)+'&select=id');
  if(!p)return reply({error:'Confira o @ e a senha.'},404);
  const u=await api('/auth/v1/admin/users/'+p.id);if(!managedEmail(u))return reply({error:'Confira o @ e a senha.'},404);
  return reply({email:u.email});
 }
 const token=req.headers.get('Authorization')?.replace(/^Bearer /i,'');
 if(!token)return reply({error:'Entre na sua conta.'},401);
 let user;try{user=await api('/auth/v1/user',{},token)}catch{return reply({error:'Sessão inválida.'},401)}
 const [profile]=await api('/rest/v1/profiles?id=eq.'+user.id+'&select=id,username,role');
 if(!profile)return reply({error:'Conta não cadastrada.'},403);
 const admin=profile.role==='admin',handle=profile.username;
 if(!admin&&(!managedEmail(user)||!validHandle(handle)))return reply({error:'Conta não cadastrada pela ADM.'},403);
 if(!admin&&user.app_metadata?.chewy_must_change&&action!=='activate'&&action!=='load')return reply({error:'Altere sua senha provisória.'},403);
 const today=localDay();assessLate(s,today);
 async function save(next:any,version:number){
  const rows=await api('/rest/v1/chewy_portal_state?id=eq.1&version=eq.'+version,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({payload:next,version:version+1})});
  if(rows.length!==1)throw new Error('Dados atualizados em outra sessão. Recarregue a página antes de tentar novamente.');
  return version+1;
 }
 if(action==='uploadPhoto'&&admin){
  const mime:string=b.mime,allowed:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
  if(!Object.hasOwn(allowed,mime)||typeof b.data!=='string'||b.data.length>6990510)throw new Error('Arquivo inválido ou maior que 5 MB.');
  let bytes:Uint8Array;try{bytes=Uint8Array.from(atob(b.data),x=>x.charCodeAt(0))}catch{throw new Error('Arquivo inválido.')}
  const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const png=[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  const webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
  if(!bytes.length||bytes.length>5*1024*1024||!(mime==='image/jpeg'?jpeg:mime==='image/png'?png:webp))throw new Error('Formato de imagem inválido.');
  try{const bucket=await api('/storage/v1/bucket/chewy-photos');if(bucket.public)throw new Error('Configuração de fotos inválida.')}catch(e){try{await api('/storage/v1/bucket',{method:'POST',body:JSON.stringify({id:'chewy-photos',name:'chewy-photos',public:false,file_size_limit:5242880,allowed_mime_types:Object.keys(allowed)})})}catch{const bucket=await api('/storage/v1/bucket/chewy-photos');if(bucket.public)throw new Error('Configuração de fotos inválida.')}}
  const name=crypto.randomUUID()+'.'+allowed[mime];await api('/storage/v1/object/chewy-photos/'+name,{method:'POST',headers:{'Content-Type':mime,'x-upsert':'false'},body:bytes});
  return reply({ref:'chewy-photo:'+name});
 }
 if(action==='photoLink'){
  const ref=b.ref;if(typeof ref!=='string'||!/^chewy-photo:[0-9a-f-]{36}\.(jpg|png|webp)$/.test(ref))return reply({error:'Foto inválida.'},400);
  if(!admin&&!s.items.some((x:any)=>x.joiner===handle&&(x.mainPhoto===ref||Object.values(x.proofs||{}).some((v:any)=>Array.isArray(v)&&v.includes(ref)))))return reply({error:'Foto não disponível.'},403);
  const signed=await api('/storage/v1/object/sign/chewy-photos/'+ref.slice(12),{method:'POST',body:JSON.stringify({expiresIn:120})});
  const path=signed.signedURL||signed.signedUrl;if(typeof path!=='string'||!path.startsWith('/object/sign/chewy-photos/'))throw new Error('Não foi possível abrir a foto.');
  return reply({url:url+'/storage/v1'+path});
 }
 if(action==='load'){
  if(admin){const profiles=await api('/rest/v1/profiles?role=eq.member&select=username');return reply({admin:true,state:s,version:row.version,accounts:profiles.map((p:any)=>p.username).filter(Boolean)})}
  if(user.app_metadata?.chewy_must_change)return reply({admin:false,handle,mustChange:true});
  const items=s.items.filter((x:any)=>x.joiner===handle);const ids=new Set(items.map((x:any)=>x.id));
  return reply({admin:false,handle,state:{...publicData(s),items,history:s.history.filter((x:any)=>x.joiner===handle),shipped:s.shipped.filter((id:number)=>ids.has(id)),reviews:s.reviews.filter((x:any)=>x.joiner===handle),credits:(s.credits||[]).filter((x:any)=>x.handle===handle),pixKey:typeof s.pixKey==='string'?s.pixKey:'',lateFees:s.lateFees.filter((f:any)=>f.joiner===handle),lateReviews:s.lateReviews.filter((r:any)=>r.joiner===handle)}});
 }
 if(action==='activate'&&!admin){
  if(typeof b.password!=='string'||b.password.length<8||b.password.length>128)throw new Error('Senha inválida.');
  await api('/auth/v1/admin/users/'+user.id,{method:'PUT',body:JSON.stringify({password:b.password,app_metadata:{...user.app_metadata,chewy_must_change:false}})});
  return reply({ok:true});
 }
 if(action==='renameJoiner'&&admin){
  if(!validHandle(b.oldHandle)||!validHandle(b.newHandle)||!Number.isSafeInteger(b.version))return reply({error:'Confira o novo @.'},400);
  const [p]=await api('/rest/v1/profiles?role=eq.member&username=eq.'+encodeURIComponent(b.oldHandle)+'&select=id');if(!p)return reply({error:'Joiner não encontrado.'},404);
  const u=await api('/auth/v1/admin/users/'+p.id);if(!managedEmail(u))return reply({error:'Conta não cadastrada pela Chewy.'},403);
  const result=await api('/rest/v1/rpc/chewy_rename_joiner',{method:'POST',body:JSON.stringify({p_old:b.oldHandle,p_new:b.newHandle,p_version:b.version})});
  return reply(result,result.ok?200:409);
 }
 if(action==='addJoiner'&&admin){
  if(typeof b.handle!=='string'||!/^@[a-z0-9_.]{1,30}$/.test(b.handle)||typeof b.password!=='string'||b.password.length<8||b.password.length>128)throw new Error('Dados inválidos.');
  const existing=await api('/rest/v1/profiles?username=eq.'+encodeURIComponent(b.handle)+'&select=id');if(existing.length)throw new Error('Este @ já está cadastrado.');
  await api('/auth/v1/admin/users',{method:'POST',body:JSON.stringify({email:'j'+crypto.randomUUID()+'@joiners.chewycegs.invalid',password:b.password,email_confirm:true,user_metadata:{username:b.handle},app_metadata:{chewy_managed:true,chewy_must_change:true}})});
  return reply({ok:true});
 }
 if(action==='save'&&admin){
  const next=b.state;
  if(!next||typeof next!=='object'||JSON.stringify(next).length>4000000||!['items','reviews','history','shipped','refunds','credits','sets'].every(k=>Array.isArray(next[k])))throw new Error('Dados inválidos.');
  if(next.pixKey!==undefined&&(typeof next.pixKey!=='string'||next.pixKey.length>160))throw new Error('Chave Pix inválida.');if(next.categories!==undefined&&(!Array.isArray(next.categories)||next.categories.length>1000||next.categories.some((v:any)=>typeof v!=='string'||!v.trim()||v.length>80)))throw new Error('Categorias inválidas.');if(['rules','terms'].some(k=>next[k]!==undefined&&(typeof next[k]!=='string'||next[k].length>20000)))throw new Error('Texto muito longo.');
  if(b.version!==row.version)throw new Error('Dados atualizados em outra sessão. Recarregue a página.');
  retainLate(s,next,today);const version=await save(next,row.version);return reply({ok:true,version,lateFees:next.lateFees,lateReviews:next.lateReviews});
 }
 if(!admin&&action==='payLateFees'){
  if(!Array.isArray(b.dates)||!b.dates.length||b.dates.length>3660||typeof b.ref!=='string'||!b.ref.trim()||b.ref.length>200)throw new Error('Confira o comprovante da multa.');
  const dates=[...new Set(b.dates)];const fees=dates.map(d=>s.lateFees.find((f:any)=>f.joiner===handle&&f.date===d&&f.status==='Pendente'));
  if(fees.some(f=>!f))throw new Error('Multa atualizada. Recarregue a página.');
  const id=crypto.randomUUID();s.lateReviews.push({id,joiner:handle,dates,amount:fees.reduce((sum:number,f:any)=>sum+f.amount,0),ref:b.ref.trim(),status:'Em conferência'});fees.forEach((f:any)=>{f.status='Em conferência';f.reviewId=id});await save(s,row.version);return reply({ok:true});
 }
 if(admin&&action==='decideLateFee'){
  if(typeof b.id!=='string'||typeof b.approve!=='boolean')throw new Error('Dados inválidos.');
  const r=s.lateReviews.find((v:any)=>v.id===b.id&&v.status==='Em conferência');if(!r)throw new Error('Comprovante já analisado.');
  const fees=s.lateFees.filter((f:any)=>f.joiner===r.joiner&&f.reviewId===r.id&&f.status==='Em conferência');if(fees.length!==r.dates.length)throw new Error('Confira os dias em atraso.');
  r.status=b.approve?'Pago':'Rejeitado';for(const f of fees){f.status=b.approve?'Pago':'Pendente';if(!b.approve)delete f.reviewId}await save(s,row.version);return reply({ok:true});
 }
 if(admin&&action==='waiveLateFees'){
  if(!validHandle(b.handle)||!Array.isArray(b.dates)||!b.dates.length||b.dates.length>3660)throw new Error('Dados inválidos.');
  const dates=[...new Set(b.dates)];const fees=dates.map(d=>s.lateFees.find((f:any)=>f.joiner===b.handle&&f.date===d&&f.status==='Pendente'));if(fees.some(f=>!f))throw new Error('Multas atualizadas. Recarregue a página.');
  fees.forEach((f:any)=>f.status='Isento');await save(s,row.version);return reply({ok:true});
 }
 if(!admin&&action==='pay'){
  if(!stages.includes(b.stage)||!Array.isArray(b.ids)||!b.ids.length||b.ids.length>100||typeof b.ref!=='string'||!b.ref.trim()||b.ref.length>200)throw new Error('Confira a cobrança.');
  const ids=[...new Set(b.ids)];const items=ids.map(id=>s.items.find((x:any)=>x.id===id&&x.joiner===handle));
  if(items.some((x:any)=>!x||x[b.stage]?.status!=='Liberado'||!Number.isFinite(x[b.stage].value)||x[b.stage].value<0))throw new Error('Cobrança indisponível. Atualize a página.');
  const total=Math.round(items.reduce((a:number,x:any)=>a+x[b.stage].value,0)*100)/100;
  s.reviews.push({id:s.nextReviewId++,joiner:handle,stage:b.stage,items:items.map((x:any)=>({id:x.id,value:x[b.stage].value})),ref:b.ref.trim(),total,status:'Aguardando confirmação'});
  items.forEach((x:any)=>x[b.stage].status='Aguardando confirmação');await save(s,row.version);return reply({ok:true});
 }
 if(!admin&&action==='ship'){
  if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>100)throw new Error('Selecione os itens.');
  const ids=[...new Set(b.ids)];if(ids.some(id=>!s.items.some((x:any)=>x.id===id&&x.joiner===handle&&x.location==='Chegou à ADM'&&stages.every(k=>x[k].status==='Pago'))||s.shipped.includes(id)))throw new Error('Envio indisponível.');
  s.shipped.push(...ids);await save(s,row.version);return reply({ok:true});
 }
 if(!admin&&action==='reserve'){
  const x=s.sets.find((v:any)=>v.id===b.id&&v.state==='available');if(!x)throw new Error('Sobra indisponível.');
  x.state='reserved';s.items.push({id:s.nextId++,name:x.name,platform:'Sobra de CEG',box:'A definir',location:'Reservado',joiner:handle,qty:1,item:{value:x.price,status:'Pendente'},frete:{value:0,status:'Pendente'},taxa:{value:0,status:'Pendente'}});
  await save(s,row.version);return reply({ok:true});
 }
 return reply({error:'Operação não permitida.'},403);
 }catch(e){return reply({error:e instanceof Error?e.message:'Falha na operação.'},400)}
});
