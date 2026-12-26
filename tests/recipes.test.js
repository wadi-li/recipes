const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const search=require('../assets/search');
const menu=require('../assets/menu-core');
global.window={};
global.document={currentScript:null};
require('../assets/recipes-data');
const sousItems=require('../assets/sous-vide-data');
const recipes=window.RECIPES_DATA;
const db=window.RECIPES_INGREDIENTS;
const near=(a,b)=>Math.abs(a-b)<=0.051;

test('search handles categories, word order and hyphens',()=>{
  const results=sousItems.filter(v=>search.matches('говядина су-вид',[v[0],v[1],'су-вид']));
  assert.ok(results.length>=2);
  assert.ok(search.matches('су–вид говядина',['Говядина — стейк','Су-вид']));
  assert.ok(search.matches('свекла',['Свёкла']));
  assert.ok(!search.matches('говядина су-вид',['Говядина с кабачком','диеты']));
  assert.ok(recipes.some(r=>search.matches('мясо',search.recipeFields(r))));
});

test('structured recipes have valid portions, ingredients and nutrition',()=>{
  assert.equal(new Set(recipes.map(r=>r.id)).size,recipes.length);
  for(const r of recipes){
    if(!r.ingredientsStructured){assert.ok(!r.nutrition);continue;}
    assert.ok(r.yieldServings>0,r.name);
    const totals=[0,0,0,0,0];
    for(const it of r.ingredientsStructured){
      assert.ok(db[it.ingredientId],r.name+' '+it.ingredientId);
      assert.ok(it.amount>0,r.name);
      db[it.ingredientId].per100.forEach((v,i)=>totals[i]+=v*it.amount/100);
    }
    totals.forEach((v,i)=>{
      assert.ok(near(r.nutrition.perPortion[i],v/r.yieldServings),r.name+' portion '+i);
      assert.ok(near(r.nutrition.per100[i],v*100/(r.estimatedCookedWeightG||r.ingredientsStructured.reduce((a,x)=>a+x.amount,0))),r.name+' 100g '+i);
    });
  }
});

test('seven days respect meal pools and avoid repeats when possible',()=>{
  const meals=['завтрак','обед','ужин'];
  const pools=Object.fromEntries(meals.map(m=>[m,recipes.filter(r=>r.ingredientsStructured&&r.meal.includes(m))]));
  const days=Array.from({length:7},(_,i)=>({date:String(i),items:[]}));
  const plan=menu.createPlan(days,meals,pools,()=>0.5);
  assert.equal(plan.length,7);
  const ids=plan.flatMap(d=>d.items.map(i=>i.id));
  assert.equal(new Set(ids).size,21);
  for(const day of plan){
    assert.deepEqual(day.items.map(i=>i.meal),meals);
    for(const it of day.items)assert.ok(pools[it.meal].some(r=>r.id===it.id));
  }
  const find=id=>recipes.find(r=>r.id===id);
  const {total,missing}=menu.dailyNutrition(plan[0].items,find);
  assert.equal(missing,0);
  for(let i=0;i<5;i++)assert.equal(total[i],plan[0].items.reduce((sum,it)=>sum+find(it.id).nutrition.perPortion[i],0));
  assert.equal(menu.dailyNutrition([{id:-1}],find).missing,1);
  const weight=menu.portionsWeight(plan[0].items,find,3);
  assert.equal(weight.missing,0);
  assert.equal(weight.grams,plan[0].items.reduce((sum,it)=>sum+find(it.id).nutrition.portionG*3,0));
  assert.equal(menu.portionsWeight([{id:-1}],find).missing,1);
});

test('all local JavaScript and inline scripts parse',()=>{
  for(const file of fs.readdirSync('assets').filter(f=>f.endsWith('.js'))){
    new vm.Script(fs.readFileSync(path.join('assets',file),'utf8'),{filename:file});
  }
  const pages=['index.html',...['hot','soups','salads','diets','office','recipe','menu','sous-vide','tourism','soups/chechevichnyj-sup'].map(d=>d+'/index.html')];
  for(const file of pages){
    const html=fs.readFileSync(file,'utf8');
    for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
      if(!/\bsrc\s*=/.test(match[1]))new vm.Script(match[2],{filename:file});
    }
  }
});
