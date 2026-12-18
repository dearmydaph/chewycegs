'use strict';
const ROOT='https://qqwptudrvdblkxprriqd.supabase.co';
const KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFxd3B0dWRydmRibGt4cHJyaXFkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2MDQ2MDUsImV4cCI6MjExMzE4MDYwNX0.YK6hCvYp3CXOacFRwK7Be0f02wZksgctVP8g6qeEEs8';
let session=null, isAdmin=false, revision=null, busy=false;
const originalGo=go, originalReset=resetJoiner, originalToast=toast;
const originalRules=field('rulesContent').innerHTML;

function setSession(value){session=value;try{value?sessionStorage.setItem('chewy-session',JSON.stringify(value)):sessionStorage.removeItem('chewy-session')}catch{}}
async function jsonRequest(path,body,token=KEY){
 const res=await fetch(ROOT+path,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 let data;try{data=await res.json()}catch{throw Error('Servidor indisponível. Tente novamente.')}
 if(!res.ok||data.error)throw Error(typeof data.error==='string'?data.error:data.msg||'Não foi possível concluir a operação.');
 return data;
}
async function refreshSession(){if(session?.refresh_token&&(!session.expires_at||session.expires_at<Date.now()/1000+60)){setSession(await jsonRequest('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token}))}}
async function call(action,params={}){if(action!=='public')await refreshSession();return jsonRequest('/functions/v1/chewy-portal',{action,...params},action==='public'?KEY:session?.access_token||KEY)}
function replaceArray(target,source){target.splice(0,target.length,...(Array.isArray(source)?source:[]))}
function applyPublic(s){replaceArray(sets,s.sets);officialRules=typeof s.rules==='string'?s.rules:'';officialTerms=typeof s.terms==='string'?s.terms:'';customCategories=Array.isArray(s.categories)?s.categories:[];renderOfficialTexts();
 if(s.fees){orderFee=s.fees.margin;proxyFees.JPY=s.fees.JPY;proxyFees.CNY=s.fees.CNY;chinaProxyPercent=s.fees.percent}
 Object.keys(manualRates).forEach(k=>delete manualRates[k]);Object.assign(manualRates,s.rates||{});renderLeftovers();calculate();
}
function applyState(s){applyPublic(s);replaceArray(demoItems,s.items);replaceArray(reviews,s.reviews);history=s.history||[];shipped=new Set(s.shipped||[]);refundQueue=s.refunds||[];credits=s.credits||[];nextId=s.nextId||1;nextReviewId=s.nextReviewId||1;selected.clear();adminSelected.clear()}
function snapshot(){return {items:demoItems,reviews,history,shipped:[...shipped],refunds:refundQueue,credits,sets,nextId,nextReviewId,rules:officialRules,terms:officialTerms,categories:customCategories,fees:{margin:orderFee,JPY:proxyFees.JPY,CNY:proxyFees.CNY,percent:chinaProxyPercent},rates:manualRates}}
function populateAdmin(){field('adminFee').value=orderFee;field('proxyJPY').value=proxyFees.JPY;field('proxyCNY').value=proxyFees.CNY;field('proxyCNYPercent').value=chinaProxyPercent;for(const k of ['JPY','CNY'])field('manual'+k).value=manualRates[k]||'';field('rulesEdit').value=officialRules;field('termsEdit').value=officialTerms;renderNewAdmin()}
async function loadAccount(){const d=await call('load');isAdmin=d.admin;revision=d.version??null;demoAccounts.clear();if(d.mustChange){pendingJoiner=d.handle;toggleActivation(true);originalGo('orders');return}
 applyState(d.state);if(isAdmin){for(const h of d.accounts)demoAccounts.set(h,{active:true});populateAdmin();field('headerLogin').textContent='Minha administração';originalGo('admin')}else{finishJoinerLogin(d.handle);originalGo('orders')}
 field('connection').textContent='Conectado à Chewy CEGs.';
}
go=function(p){if(p==='admin'&&!isAdmin){originalGo('orders');field('lookmsg').textContent='Entre com o e-mail e a senha de administração.';return}if(p==='orders'&&isAdmin){originalGo('admin');return}originalGo(p)};
async function lookup(e){e.preventDefault();if(busy)return;const raw=field('handle').value.trim(),password=field('joinerPass').value;field('joinerPass').value='';const msg=field('lookmsg');const handle=normalizeHandle(raw);let email=raw.includes('@')&&!raw.startsWith('@')?raw:'';if(!email&&!handle){msg.textContent='Informe seu @ ou e-mail.';return}busy=true;msg.textContent='Entrando…';try{if(!email){const resolved=await jsonRequest('/functions/v1/chewy-portal',{action:'resolveJoiner',handle});email=resolved.email}setSession(await jsonRequest('/auth/v1/token?grant_type=password',{email,password}));await loadAccount();msg.textContent=''}catch(err){setSession(null);msg.textContent='Não foi possível entrar. Confira o acesso cadastrado pela ADM.'}finally{busy=false}}
async function activateJoiner(e){e.preventDefault();if(busy)return;const p=field('newJoinerPass').value,c=field('confirmJoinerPass').value;if(p.length<8||p!==c){field('activationMsg').textContent='Use pelo menos 8 caracteres e confirme a senha.';return}busy=true;try{await call('activate',{password:p});e.target.reset();await loadAccount()}catch(err){field('activationMsg').textContent=err.message}finally{busy=false}}
resetJoiner=async function(){const old=session;setSession(null);isAdmin=false;revision=null;closeRenameJoiner();demoAccounts.clear();replaceArray(demoItems,[]);replaceArray(reviews,[]);history=[];shipped.clear();refundQueue=[];credits=[];originalReset();originalGo('home');if(old)try{await jsonRequest('/auth/v1/logout',{},old.access_token)}catch{}try{applyPublic(await call('public'))}catch{}};
async function addJoiner(e){e.preventDefault();if(!isAdmin||busy)return;const handle=normalizeHandle(field('adminJoinerHandle').value),password=field('adminTempPass').value,msg=field('joinerAdminMsg');if(!handle||password.length<8){msg.textContent='Informe @ e senha provisória com pelo menos 8 caracteres.';return}busy=true;try{await call('addJoiner',{handle,password});demoAccounts.set(handle,{active:true,mustChange:true});e.target.reset();field('adminTempPass').type='password';renderNewAdmin();msg.textContent='Joiner cadastrado. Envie a senha provisória por um canal privado.'}catch(err){msg.textContent=err.message}finally{busy=false}}
let editorGeneration=0;
const baseResetEditor=resetItemEditor,baseEditItem=editItem;
resetItemEditor=function(){editorGeneration++;baseResetEditor();for(const id of ['mainPhoto','sellerPhotos','warehousePhotos','arrivalPhotos'])field('preview-'+id).textContent=''};
editItem=function(id){baseEditItem(id);for(const key of ['mainPhoto','sellerPhotos','warehousePhotos','arrivalPhotos'])renderPhotoLinks(key)};
function renderPhotoLinks(id){const node=field('preview-'+id);node.innerHTML=val(id).split(/\r?\n/).filter(Boolean).map((ref,i)=>safeDriveLink(ref,'Ver foto '+(i+1))).join(' ')}
for(const id of ['mainPhoto','sellerPhotos','warehousePhotos','arrivalPhotos'])field(id).addEventListener('input',()=>renderPhotoLinks(id));
function fileData(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(file)})}
async function uploadItemPhotos(input,id){const files=Array.from(input.files||[]);input.value='';if(!files.length||!isAdmin)return;if(busy){originalToast('Aguarde a operação atual.');return}const multiple=id!=='mainPhoto',current=multiple?val(id).split(/\r?\n/).filter(Boolean):[];if(current.length+files.length>(multiple?10:1)){field('editorMsg').textContent='Limite de fotos excedido.';return}
if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>5*1024*1024||!f.size)){field('editorMsg').textContent='Use arquivos JPG, PNG ou WebP de até 5 MB.';return}busy=true;const generation=editorGeneration;field('editorSave').disabled=true;field('editorMsg').textContent='Enviando fotos…';try{for(const file of files){const r=await call('uploadPhoto',{mime:file.type,data:await fileData(file)});if(generation!==editorGeneration||!field('itemEditor').open)return;current.push(r.ref);field(id).value=current.join('\n');renderPhotoLinks(id)}field('editorMsg').textContent='Fotos enviadas. Salve o item para concluir.'}catch(err){field('editorMsg').textContent=err.message}finally{busy=false;field('editorSave').disabled=false}}
async function openItemPhoto(ref){const win=window.open('about:blank','_blank');if(!win){originalToast('Permita pop-ups para ver a foto.');return}win.opener=null;try{const r=await call('photoLink',{ref});const u=new URL(r.url);if(u.origin!==ROOT||!u.pathname.startsWith('/storage/v1/object/sign/chewy-photos/'))throw Error('Link de foto inválido.');win.location.href=u.href}catch(err){win.close();originalToast(err.message)}}
let renamingHandle=null;
function openRenameJoiner(handle){if(!isAdmin||!demoAccounts.has(handle))return;renamingHandle=handle;field('renameJoinerValue').value=handle;field('renameJoinerMsg').textContent='';field('renameJoinerPanel').classList.remove('hide');field('renameJoinerValue').focus();field('renameJoinerValue').select()}
function closeRenameJoiner(){renamingHandle=null;field('renameJoinerPanel').classList.add('hide');field('renameJoinerMsg').textContent=''}
async function renameJoiner(e){e.preventDefault();if(!isAdmin||busy||!renamingHandle)return;const oldHandle=renamingHandle,newHandle=normalizeHandle(val('renameJoinerValue')),msg=field('renameJoinerMsg');if(!newHandle||oldHandle===newHandle){msg.textContent='Digite um @ diferente e válido.';return}if(demoAccounts.has(newHandle)){msg.textContent='Este @ já está cadastrado.';return}busy=true;msg.textContent='Atualizando cadastro…';try{await call('renameJoiner',{oldHandle,newHandle,version:revision});closeRenameJoiner();await loadAccount();originalToast('Joiner atualizado para '+newHandle+'. A senha e os registros foram mantidos.')}catch(err){msg.textContent=err.message;try{await loadAccount()}catch{}}finally{busy=false}}
async function persistAdmin(){const d=await call('save',{state:snapshot(),version:revision});revision=d.version;originalToast('Alterações salvas no banco.')}
async function adminMutation(fn,args){args[0]?.preventDefault?.();if(!isAdmin||busy){originalToast('Aguarde a operação atual.');return}busy=true;const before=JSON.stringify(snapshot());const old=toast;toast=()=>{};try{fn(...args);toast=old;if(JSON.stringify(snapshot())!==before)await persistAdmin()}catch(err){toast=old;originalToast(err.message);try{await loadAccount()}catch{originalToast('Falha ao recarregar. Atualize a página.')}}finally{toast=old;busy=false}}
createSet=((fn)=>function(...args){return adminMutation(fn,args)})(createSet);
allocate=((fn)=>function(...args){return adminMutation(fn,args)})(allocate);
release=((fn)=>function(...args){return adminMutation(fn,args)})(release);
queueRefunds=((fn)=>function(...args){return adminMutation(fn,args)})(queueRefunds);
addCredit=((fn)=>function(...args){return adminMutation(fn,args)})(addCredit);
saveAdminRules=((fn)=>function(...args){return adminMutation(fn,args)})(saveAdminRules);
addCategory=((fn)=>function(...args){return adminMutation(fn,args)})(addCategory);
saveFxFee=((fn)=>function(...args){return adminMutation(fn,args)})(saveFxFee);
saveManualRates=((fn)=>function(...args){return adminMutation(fn,args)})(saveManualRates);
clearManualRates=((fn)=>function(...args){return adminMutation(fn,args)})(clearManualRates);
decideReview=((fn)=>function(...args){return adminMutation(fn,args)})(decideReview);
manualPayment=((fn)=>function(...args){return adminMutation(fn,args)})(manualPayment);
async function memberAction(action,data){if(!currentJoiner||isAdmin||busy)return;busy=true;try{await call(action,data);await loadAccount();originalToast('Solicitação registrada.')}catch(err){originalToast(err.message)}finally{busy=false}}
function payDemo(){const chosen=ownItems().filter(x=>selected.has(x.id)&&x[activeStage].status==='Liberado');if(!chosen.length){toast('Selecione uma cobrança liberada.');return}const total=chosen.reduce((a,x)=>a+x[activeStage].value,0);const ref=prompt('Total '+money(total)+'\nInforme a referência do Pix já realizado para conferência da ADM. Nenhum pagamento será iniciado pelo site.');if(ref?.trim())memberAction('pay',{ids:chosen.map(x=>x.id),stage:activeStage,ref:ref.trim().slice(0,200)})}
function requestShip(){const ids=[...document.querySelectorAll('[data-ship]:checked')].map(x=>Number(x.dataset.ship));if(!ids.length){toast('Selecione os itens.');return}memberAction('ship',{ids})}
function reserve(id){if(!currentJoiner){go('orders');toast('Entre na sua conta para reservar.');return}memberAction('reserve',{id})}
function addLeftover(){if(!isAdmin)return;const name=prompt('Nome da sobra');if(!name?.trim())return;const raw=prompt('Valor em reais (ex.: 25,00)');if(raw===null)return;const price=Number(raw.replace(',','.'));if(!Number.isFinite(price)||price<0||!raw.trim()){toast('Informe um valor válido.');return}adminMutation(()=>{sets.push({id:Math.max(0,...sets.map(x=>x.id))+1,name:name.trim().slice(0,150),type:'Photocard',cost:money(price),price,color:'lilac',symbol:'✦',state:'available'});renderLeftovers()},[])}
(async()=>{try{applyPublic(await call('public'));field('connection').textContent='Portal Chewy CEGs · pagamentos conferidos pela ADM.'}catch{field('connection').textContent='Não foi possível conectar. Atualize a página.'}try{const saved=sessionStorage.getItem('chewy-session');if(saved){session=JSON.parse(saved);await loadAccount()}}catch{setSession(null);isAdmin=false;originalReset()}})();
