(function(){
  const info={"version":"1.0.6","build":7};
  window.RECIPES_BUILD=info;
  window.addEventListener('DOMContentLoaded',()=>{
    const footer=document.createElement('footer');
    footer.className='build-info';
    footer.textContent='Рецепты · версия '+info.version+' · сборка '+info.build;
    document.body.appendChild(footer);
  });
})();
