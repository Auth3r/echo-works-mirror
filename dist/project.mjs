const copyButton=document.getElementById('copy-feedback');
copyButton?.addEventListener('click',async()=>{
  const status=document.getElementById('copy-status');
  try{
    await navigator.clipboard.writeText(document.getElementById('feedback-template').innerText.trim());
    status.textContent='已复制反馈模板。补充信息后，就可以到社区提问。';
  }catch{
    status.textContent='当前浏览器无法自动复制，请选中上方模板手动复制。';
  }
});
