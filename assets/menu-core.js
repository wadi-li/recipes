(function(root){
  'use strict';
  const mealNames=['завтрак','второй завтрак','обед','полдник','ужин'];
  const mealModes={
    2:['обед','ужин'],
    3:['завтрак','обед','ужин'],
    4:['завтрак','обед','полдник','ужин'],
    5:mealNames
  };
  function mealsFor(count){return Object.hasOwn(mealModes,count)?mealModes[count]:mealModes[3];}
  function matchesMeal(recipe,meal){
    if(meal==='второй завтрак')return recipe.meal.includes('завтрак');
    if(meal==='полдник')return recipe.meal.includes('завтрак')||recipe.section==='салаты';
    return recipe.meal.includes(meal);
  }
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
    return days.map(day=>{
      const usedToday=new Set();
      const items=meals.map(meal=>{
        const list=queues[meal];
        let index=list.findIndex(r=>!used.has(r.id));
        if(index<0) index=list.findIndex(r=>!usedToday.has(r.id));
        if(index<0) index=0;
        const [recipe]=list.splice(index,1);
        list.push(recipe);
        used.add(recipe.id);
        usedToday.add(recipe.id);
        return {meal,id:recipe.id,options:pools[meal].map(r=>r.id)};
      });
      return {...day,items};
    });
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
  const shoppingCategories=[
    ['Овощи/фрукты',[1,2,3,4,5,8,9,11,14,15,18,19,20,21,28,33,39,42,43,45,46,59,60,64,65,103,113,115,116]],
    ['Зелень',[10,44,67,68,122,124]],
    ['Консервация',[6,47,48,55,56,130]],
    ['Бакалея',[0,7,22,23,24,25,26,27,34,36,52,53,57,58,61,62,63,66,69,70,71,72,100,101,106,107,108,109,110,111,112,114,118,119,121,123,128,129]],
    ['Молочные продукты',[12,13,16,17,30,35,51,102,104,105,117,120,125]],
    ['Мясо, рыба, яйца',[29,31,32,37,38,40,49,50,126,127]],
    ['Хлебобулочные изделия',[54]],
    ['Другое',[]]
  ];
  const categoryById=new Map(shoppingCategories.flatMap(([,ids],index)=>ids.map(id=>[String(id),index])));
  function groupShopping(rows){
    const groups=shoppingCategories.map(([name])=>({name,rows:[]}));
    for(const row of rows){
      groups[categoryById.get(String(row.id)) ?? groups.length-1].rows.push(row);
    }
    for(const group of groups)group.rows.sort((a,b)=>a.name.localeCompare(b.name,'ru'));
    return groups.filter(group=>group.rows.length);
  }
  const api={mealNames,mealsFor,matchesMeal,createPlan,dailyNutrition,portionsWeight,groupShopping};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.RECIPES_MENU_CORE=api;
})(globalThis);
