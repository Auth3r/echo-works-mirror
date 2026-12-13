const copyButton=document.getElementById('copy-feedback');
const isEn=document.documentElement.lang.toLowerCase().startsWith('en');
copyButton?.addEventListener('click',async()=>{
  const status=document.getElementById('copy-status');
  try{
    await navigator.clipboard.writeText(document.getElementById('feedback-template').innerText.trim());
    status.textContent=isEn?'Feedback template copied. Fill in your details before posting in the community.':'已复制反馈模板。补充信息后，就可以到社区提问。';
  }catch{
    status.textContent=isEn?'Auto-copy is unavailable in this browser. Please select and copy the template above.':'当前浏览器无法自动复制，请选中上方模板手动复制。';
  }
});
