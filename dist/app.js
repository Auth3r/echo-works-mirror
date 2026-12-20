import {PAGE_SIZE,pageOf,formatMoney} from './support-model.js';
const $=id=>document.getElementById(id);
const isEn=document.documentElement.lang.toLowerCase().startsWith('en');
const formatDisplayName=raw=>isEn&&raw==='匿名'?'Anonymous':raw;
function getSupporterTier(totalCents){
  if(totalCents>=50000)return{cls:'tier-prism',label:isEn?'PRISM':'传奇'};
  if(totalCents>=10000)return{cls:'tier-gold',label:isEn?'GOLD':'星耀'};
  if(totalCents>=5000)return{cls:'tier-crimson',label:isEn?'CRIMSON':'红名'};
  if(totalCents>=3000)return{cls:'tier-core',label:'CORE'};
  return{cls:'tier-base',label:''};
}
let records=[],page=1,query='',published=false,loadFailed=false;
function render(){
  const needle=query.trim().normalize('NFC').toLowerCase();
  const matches=records.filter(record=>{
    if(!needle)return true;
    const shown=formatDisplayName(record.displayName);
    return `${shown} ${record.displayName} ${record.id}`.toLowerCase().includes(needle);
  }),current=pageOf(matches,page);page=current.page;
  const fragment=document.createDocumentFragment();for(const record of current.records){
    const tier=getSupporterTier(record.totalCents);
    const tr=document.createElement('tr');if(tier.cls!=='tier-base')tr.className=`row-${tier.cls}`;
    const rank=document.createElement('td');rank.className='rank-cell'+(record.rank<=3?' top-rank':'');rank.textContent=String(record.rank).padStart(2,'0');
    const person=document.createElement('td'),name=document.createElement('div');name.className=`supporter-name ${tier.cls}`;
    const nameText=document.createElement('span');nameText.className='name-text';nameText.textContent=formatDisplayName(record.displayName);name.append(nameText);
    if(tier.label){const badge=document.createElement('span');badge.className=`tier-badge badge-${tier.cls}`;badge.textContent=tier.label;name.append(badge);}
    const code=document.createElement('span');code.className='supporter-code';code.textContent=record.id;person.append(name,code);
    const amount=document.createElement('td');amount.className='amount-cell';amount.textContent=formatMoney(record.totalCents);tr.append(rank,person,amount);fragment.append(tr);
  }
  $('supporter-rows').replaceChildren(fragment);$('empty-state').hidden=matches.length>0;
  $('empty-state').querySelector('p').textContent=isEn
    ?(loadFailed?'Unable to load the supporter list right now. Please refresh later.':!published?'Historical supporter records are being organized and will appear here once verified.':!records.length?'The supporter list is being prepared. Thank you to everyone who has supported.':'No matching display name or ID found. Feel free to reach out in the community to verify.')
    :(loadFailed?'名单暂时没有读取成功，请稍后刷新。':!published?'历史赞助记录正在整理，核对后会更新在这里。':!records.length?'名单正在整理中，感谢每一位支持过的朋友。':'没有找到这个展示名或编号，可以到社区私下联系我核对。');
  $('empty-reset').hidden=!query;$('previous-page').disabled=page<=1;$('next-page').disabled=page>=current.pages;$('page-number').textContent=`${page} / ${current.pages}`;
  $('result-summary').textContent=isEn
    ?(query?`Found ${matches.length} ${matches.length===1?'supporter':'supporters'}`:`${records.length} supporters · ${PAGE_SIZE} per page`)
    :(query?`找到 ${matches.length} 位支持者`:`共 ${records.length} 位支持者 · 每页 ${PAGE_SIZE} 位`);
}
$('supporter-search').addEventListener('input',event=>{query=event.target.value;page=1;render();});$('empty-reset').addEventListener('click',()=>{query='';page=1;$('supporter-search').value='';render();});
$('previous-page').addEventListener('click',()=>{page--;render();});$('next-page').addEventListener('click',()=>{page++;render();});
$('credits-button').addEventListener('click',()=>$('credits-dialog').showModal());document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
try{
  const response=await fetch('/api/supporters.json',{cache:'no-store'});if(!response.ok)throw new Error('Unavailable');const data=await response.json();published=Boolean(data.publishedAt);records=data.supporters.map((record,index)=>({...record,rank:index+1}));
  $('published-date').textContent=isEn
    ?(published?`Updated ${new Date(data.publishedAt).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric'})}`:'Preparing list')
    :(published?`更新于 ${new Date(data.publishedAt).toLocaleDateString('zh-CN')}`:'名单整理中');
}catch{loadFailed=true;$('published-date').textContent=isEn?'Temporarily unavailable':'暂时无法读取';}
render();
