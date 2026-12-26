(function(){
  const info={"version":"1.0.7","build":8};
  window.RECIPES_BUILD=info;
  window.addEventListener('DOMContentLoaded',()=>{
    const footer=document.createElement('footer');
    footer.className='build-info';
    footer.textContent='❧ Книга рецептов ❧ · версия '+info.version+' · сборка '+info.build;
    document.body.appendChild(footer);
  });
})();
