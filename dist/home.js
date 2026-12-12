const dialogs=[...document.querySelectorAll('dialog')];
function showDialog(id){
  const dialog=document.getElementById(id);
  if(!dialog)return;
  dialogs.forEach(other=>{if(other.open)other.close();});
  dialog.showModal();
}
document.querySelectorAll('[data-home-dialog]').forEach(button=>button.addEventListener('click',()=>showDialog(button.dataset.homeDialog)));
document.querySelectorAll('[data-home-close]').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
dialogs.forEach(dialog=>dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return;
  const bounds=dialog.getBoundingClientRect();
  if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close();
}));
