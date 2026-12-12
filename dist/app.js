import {PAGE_SIZE,pageOf,formatMoney} from './support-model.js';
const $=id=>document.getElementById(id);
let records=[],page=1,query='',published=false,loadFailed=false;
function render(){
  const needle=query.trim().normalize('NFC').toLowerCase();
  const matches=records.filter(record=>!needle||`${record.displayName} ${record.id}`.toLowerCase().includes(needle)),current=pageOf(matches,page);page=current.page;
  const fragment=document.createDocumentFragment();for(const record of current.records){
    const tr=document.createElement('tr'),rank=document.createElement('td');rank.className='rank-cell'+(record.rank<=3?' top-rank':'');rank.textContent=String(record.rank).padStart(2,'0');
    const person=document.createElement('td'),name=document.createElement('div');name.className='supporter-name';name.textContent=record.displayName;const code=document.createElement('span');code.className='supporter-code';code.textContent=record.id;person.append(name,code);
    const amount=document.createElement('td');amount.className='amount-cell';amount.textContent=formatMoney(record.totalCents);tr.append(rank,person,amount);fragment.append(tr);
  }
  $('supporter-rows').replaceChildren(fragment);$('empty-state').hidden=matches.length>0;
  $('empty-state').querySelector('p').textContent=loadFailed?'名单暂时没有读取成功，请稍后刷新。':!published?'历史赞助记录正在整理，核对后会更新在这里。':!records.length?'名单正在整理中，感谢每一位支持过的朋友。':'没有找到这个展示名或编号，可以到社区私下联系我核对。';
  $('empty-reset').hidden=!query;$('previous-page').disabled=page<=1;$('next-page').disabled=page>=current.pages;$('page-number').textContent=`${page} / ${current.pages}`;
  $('result-summary').textContent=query?`找到 ${matches.length} 位支持者`:`共 ${records.length} 位支持者 · 每页 ${PAGE_SIZE} 位`;
}
$('supporter-search').addEventListener('input',event=>{query=event.target.value;page=1;render();});$('empty-reset').addEventListener('click',()=>{query='';page=1;$('supporter-search').value='';render();});
$('previous-page').addEventListener('click',()=>{page--;render();});$('next-page').addEventListener('click',()=>{page++;render();});
$('credits-button').addEventListener('click',()=>$('credits-dialog').showModal());document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
try{
  const response=await fetch('/api/supporters.json',{cache:'no-store'});if(!response.ok)throw new Error('Unavailable');const data=await response.json();published=Boolean(data.publishedAt);records=data.supporters.map((record,index)=>({...record,rank:index+1}));
  $('published-date').textContent=published?`更新于 ${new Date(data.publishedAt).toLocaleDateString('zh-CN')}`:'名单整理中';
}catch{loadFailed=true;$('published-date').textContent='暂时无法读取';}
render();
