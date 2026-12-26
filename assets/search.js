(function(root){
  'use strict';
  function normalize(value){
    return String(value??'').toLowerCase().replace(/ё/g,'е').replace(/[‐‑‒–—−-]/g,' ').replace(/\s+/g,' ').trim();
  }
  function matches(query, fields){
    const haystack=normalize(fields.flat(Infinity).join(' '));
    return normalize(query).split(' ').filter(Boolean).every(token=>haystack.includes(token));
  }
  function recipeFields(r){
    return [r.name,r.ingredients,r.section,r.hotCategory,r.diet,r.tags,r.meal];
  }
  const api={normalize,matches,recipeFields};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.RECIPES_SEARCH=api;
})(globalThis);
