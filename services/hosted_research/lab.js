'use strict';
const $ = id => document.getElementById(id);
const labels = {spot:'Binance 现货 API',ccxt:'CCXT',nautilus:'NautilusTrader',kha:'Kimi SDK'};
const statusNames = {queued:'排队中',creating:'创建会话',dispatching:'提交中',running:'研究中',
 completed:'引用编号已核对，内容待复核',degraded:'引用不完整，草稿不可直接使用',failed:'研究失败',canceled:'已取消',timed_out:'已超时'};
let selected, snapshot, ready=false, sending=false, timer;
const node = (tag,text) => { const el=document.createElement(tag); el.textContent=text; return el; };
const date = t => new Date(t*1000).toLocaleString('zh-CN',{hour12:false});
async function api(path, payload) {
 const options=payload ? {method:'POST',headers:{'Content-Type':'application/json','X-PG-Research':'1'},body:JSON.stringify(payload)} : {};
 const r=await fetch('/research-lab/'+path, options);
 if(!r.ok) throw Error(({401:'请先登录 PG 管理员账户。',403:'仅供 PG 管理员使用。',409:'状态已变更，请刷新。',429:'已有任务或已达到每日上限。'})[r.status]||'暂时无法获取数据，请稍后重试。');
 return r.json();
}
function download(s, text=''){
 const lines=[s.repo, s.url, new Date(s.observed*1000).toISOString(), 'SHA256 '+s.digest, text,
 ...s.items.map(i=>'['+i.n+'] '+i.release+'\n'+i.excerpt)];
 const a=node('a','');
 a.href=URL.createObjectURL(new Blob([lines.join('\n\n')],{type:'text/markdown'}));
 a.download='PG-'+s.digest.slice(0,10)+'.md'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function refresh(){ $('save').disabled=!snapshot; $('send').disabled=!snapshot||!ready||sending; }
async function select(key){
 selected=key; snapshot=null; refresh();
 for(const b of $('choices').children)b.setAttribute('aria-pressed',String(b.dataset.key===key));
 $('title').textContent=labels[key]; $('meta').textContent='正在获取公开来源…';
 $('feed').replaceChildren(); $('origin').hidden=true;
 $('scope').textContent=(key==='spot'?'仅含现货变更，不涵盖组合保证金（PM）。':'')+'最多 8 条，每条节选 650 字符。发布日期不一定是生效日期。';
 try{
  const s=await api('evidence/'+key); if(selected!==key)return;
  snapshot=s; $('meta').textContent=s.items.length+' 条记录　·　采集于 '+date(s.observed)+'　·　快照 '+s.digest.slice(0,10);
  for(const i of s.items){ const row=node('section',''); row.append(node('h3','['+i.n+']　'+i.release),node('p',i.excerpt)); $('feed').append(row); }
  $('origin').href=s.url; $('origin').textContent='查看 '+s.repo+' 原文 ↗'; $('origin').hidden=false;
 }catch(e){if(selected===key)$('meta').textContent=e.message}
 refresh();
}
async function historyList(){
 clearTimeout(timer);
 try{
  const jobs=await api('jobs'); ready=true; refresh();
  $('history').hidden=!jobs.length; $('jobs').replaceChildren();
  for (const j of jobs){
   const row=node('section',''); row.append(node('h3',j.frozen.repo+' · '+date(j.created)),node('p',statusNames[j.status]||j.status));
   if(j.report){const save=node('button','下载草稿及快照');save.onclick=()=>download(j.frozen,statusNames[j.status]+'\n'+j.report);row.append(node('pre',j.report),save)}
   if(['queued','creating','dispatching','running'].includes(j.status)){
    const cancel=node('button','取消任务');cancel.onclick=async()=>{try{await api('jobs/'+j.id+'/cancel',{});await historyList()}catch(e){$('alert').textContent=e.message}};row.append(cancel);
   }else if(j.remote&&!j.closed)row.append(node('p','等待远端归档'));
   $('jobs').append(row);
  }
  if(jobs.some(j=>['queued','creating','dispatching','running'].includes(j.status)||(j.remote&&!j.closed))) timer=setTimeout(historyList,6000);
 }catch(e){ready=false;refresh();$('history').hidden=true;$('jobs').replaceChildren();$('alert').textContent=e.message}
}
for(const [key,label] of Object.entries(labels)){
 const b=node('button',label); b.dataset.key=key; b.onclick=()=>select(key); $('choices').append(b);
}
$('save').onclick=()=>download(snapshot);
$('send').onclick=async()=>{
 if(!ready||!snapshot||sending||!confirm('确认将当前公开摘录发送至 Kimi 并使用项目付费额度？'))return;
 sending=true;refresh();
 try{await api('jobs',{source:selected,digest:snapshot.digest});$('alert').textContent='';await historyList()}
 catch(e){$('alert').textContent=e.message}finally{sending=false;refresh()}
};
select('spot');
api('status').then(s=>{
 $('state').textContent=s.hosted?'已配置 · 管理员试点':'云端未启用';
 $('note').textContent=s.hosted?'仅发送所选公开摘录。每天最多 3 次，单次限时 30 分钟。按供应商实际用量计费。':'可浏览并下载公开资料。云端任务已关闭，不产生 Kimi 费用。';
 if(s.hosted)historyList();
}).catch(()=>{$('state').textContent='状态暂不可用'});
