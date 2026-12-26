(function(){
  'use strict';
  if(!window.NativeRecipes)return;
  window.print=()=>NativeRecipes.printPage();
  try {
    Object.defineProperty(navigator,'clipboard',{value:{
      writeText:text=>{NativeRecipes.copyText(String(text));return Promise.resolve();}
    }});
  } catch (_) {}
  const blobs=new Map();
  const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
  URL.createObjectURL=blob=>{const url=create(blob);blobs.set(url,blob);return url;};
  URL.revokeObjectURL=url=>{blobs.delete(url);revoke(url);};
  document.addEventListener('click',event=>{
    const a=event.target.closest&&event.target.closest('a[download]');
    const blob=a&&blobs.get(a.href);
    if(!blob)return;
    event.preventDefault();
    blob.text().then(text=>NativeRecipes.saveFile(text,a.download));
  },true);
})();
