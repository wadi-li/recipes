(function(root){
  'use strict';
  function createPlan(days,meals,pools,random=Math.random){
    const queues={};
    for(const meal of meals){
      const list=[...pools[meal]];
      for(let i=list.length-1;i>0;i--){
        const j=Math.floor(random()*(i+1));
        [list[i],list[j]]=[list[j],list[i]];
      }
      queues[meal]=list;
    }
    const used=new Set();
    return days.map(day=>({...day,items:meals.map(meal=>{
      const list=queues[meal];
      let index=list.findIndex(r=>!used.has(r.id));
      if(index<0) index=0;
      const [recipe]=list.splice(index,1);
      list.push(recipe);
      used.add(recipe.id);
      return {meal,id:recipe.id,options:pools[meal].map(r=>r.id)};
    })}));
  }
  function dailyNutrition(items,find){
    const total=[0,0,0,0,0];
    let missing=0;
    for(const item of items){
      const n=find(item.id)?.nutrition?.perPortion;
      if(!Array.isArray(n)||n.length!==5||n.some(v=>!Number.isFinite(v))){missing++;continue;}
      n.forEach((v,i)=>total[i]+=v);
    }
    return {total,missing};
  }
  function portionsWeight(items,find,people=1){
    let grams=0,missing=0;
    for(const item of items){
      const weight=find(item.id)?.nutrition?.portionG;
      if(!Number.isFinite(weight)||weight<=0){missing++;continue;}
      grams+=weight*people;
    }
    return {grams,missing};
  }
  const api={createPlan,dailyNutrition,portionsWeight};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.RECIPES_MENU_CORE=api;
})(globalThis);
