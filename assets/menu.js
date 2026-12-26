(function(){
'use strict';
const KEY='recipes-weekly-menu-v1';
const recipes=window.RECIPES_DATA;
const db=window.RECIPES_INGREDIENTS;
const ui=window.RECIPES_UI;
const $=id=>document.getElementById(id);
const {mealNames,mealsFor,matchesMeal}=RECIPES_MENU_CORE;
const configuredMeals=()=>mealsFor($('meals').value);
const labels=['веганское','вегетарианское','диетическая','диабетическая','безглютеновая','бессолевая','низкоуглеводная'];
let plan=[];
let activeDay=0;
const selectedDays=new Set([0]);
const bought=new Set();
let printTarget=null;
let printRequest=0;
const printPhotos=new Map();
const params=new URLSearchParams(location.search);
let pending=recipes.find(r=>r.id===Number(params.get('add')));
const find=id=>recipes.find(r=>r.id===Number(id));
const fmt=n=>Number(n.toFixed(1)).toLocaleString('ru-RU');
const persons=()=>Math.min(20,Math.max(1,Number($('people').value)||1));
const chosen=()=>[...document.querySelectorAll('#diets input:checked')].map(x=>x.value);
function message(text){$('menuStatus').textContent=text;}
function today(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
const shortWeekdays=['ВСК','ПН','ВТ','СР','ЧТ','ПТ','СБ'];
function emptyWeek(){
 const start=new Date($('start').value+'T12:00:00');
 return Array.from({length:7},(_,i)=>{
   const d=new Date(start);
   d.setDate(d.getDate()+i);
   return {
     date:d.toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'}),
     shortDate:shortWeekdays[d.getDay()]+', '+d.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'}),
     items:[]
   };
 });
}
function menuData(){
 return {version:1,plan,people:persons(),start:$('start').value,meals:$('meals').value,exclude:$('exclude').value,diets:chosen()};
}
function persist(){
 try{localStorage.setItem(KEY,JSON.stringify(menuData()));return true;}
 catch(e){message('Не удалось сохранить меню в браузере. Скачайте меню в JSON.');return false;}
}
function loadMenu(v){
 if(!v||!Array.isArray(v.plan)||v.plan.length!==7||(v.version!==undefined&&v.version!==1)||
    !v.plan.every(day=>Array.isArray(day?.items)))return false;
 const start=document.createElement('input');
 start.type='date';
 start.value=v.start||'';
 if(!start.value)return false;
 if(v.plan.some(day=>day.items.some(it=>!it||!find(it.id))))return false;
 $('start').value=start.value;
 $('people').value=Math.min(20,Math.max(1,Math.floor(Number(v.people))||1));
 $('meals').value=String(mealsFor(String(v.meals)).length);
 $('exclude').value=typeof v.exclude==='string'?v.exclude:'';
 document.querySelectorAll('#diets input').forEach(x=>x.checked=Array.isArray(v.diets)&&v.diets.includes(x.value));
 plan=emptyWeek().map((day,i)=>({...day,items:v.plan[i].items.map(it=>({
   id:Number(it.id),
   meal:mealNames.includes(it.meal)?it.meal:'обед',
   options:[...new Set([...(Array.isArray(it.options)?it.options:[]).map(Number).filter(find),Number(it.id)])]
 }))}));
 resetMenuSelection();
 return true;
}
function restore(){
 try{return loadMenu(JSON.parse(localStorage.getItem(KEY)));}
 catch(e){return false;}
}
function resetMenuSelection(){
 activeDay=0;
 selectedDays.clear();
 selectedDays.add(0);
 bought.clear();
}
function matches(r,ds){return ds.every(d=>d==='веганское'?r.diet===d:d==='вегетарианское'?['веганское','вегетарианское'].includes(r.diet):d==='диетическая'?(r.tags.includes(d)||r.cal==='низкая'):r.tags.includes(d));}
function allowed(r){const ex=$('exclude').value.toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);return matches(r,chosen())&&!ex.some(x=>(r.name+' '+r.ingredients+' '+r.formula).toLowerCase().includes(x));}
function advice(){const ds=chosen();$('advice').textContent=ds.length?'Выбраны ограничения: '+ds.join(', ')+'. Они применяются при автоматическом подборе и ручном добавлении. Метки не заменяют индивидуальный подбор питания.':'Без специальных ограничений. Можно создать меню автоматически или наполнить его кнопкой «Выбор» в каталоге.';}
function create(){if(!$('start').value)return message('Укажите дату начала недели.');const meals=configuredMeals();
const candidates=recipes.filter(r=>r.ingredientsStructured&&allowed(r));
const pools=Object.fromEntries(meals.map(m=>[m,candidates.filter(r=>matchesMeal(r,m))]));
const missing=meals.filter(m=>!pools[m].length);if(missing.length)return message('Недостаточно подходящих блюд для: '+missing.join(', ')+'. Измените ограничения. Текущее меню сохранено.');
if(plan.some(d=>d.items.length)&&!confirm('Создать новое меню вместо текущего? Выбранные ранее блюда будут заменены.'))return;
plan=RECIPES_MENU_CORE.createPlan(emptyWeek(),meals,pools);resetMenuSelection();render();persist();message('Меню создано; список закупок пересчитан.');}
function shoppingRows(){
 const totals=new Map(),notes=new Set();
 let grams=0,waterMl=0;
 const people=persons();
 for(const day of plan)for(const it of day.items){
   const r=find(it.id);
   if(!r.ingredientsStructured){
     notes.add(r.name+': нет точной граммовки — добавьте продукты вручную по рецепту.');
     continue;
   }
   for(const item of r.ingredientsStructured){
     const qty=item.amount*people/r.yieldServings;
     if(item.ingredientId==='water'&&['мл','г'].includes(item.unit)){
       waterMl+=qty;
       continue;
     }
     if(!db[item.ingredientId]){
       notes.add(r.name+': неизвестный ингредиент');
       continue;
     }
     const key=item.ingredientId+'|'+item.unit;
     const row=totals.get(key)||{id:item.ingredientId,key,name:db[item.ingredientId].name,unit:item.unit,qty:0};
     row.qty+=qty;
     totals.set(key,row);
     if(item.unit==='г')grams+=qty;
     else notes.add(row.name+': масса не указана и не включена в итог.');
   }
 }
 return {groups:RECIPES_MENU_CORE.groupShopping(totals.values()),notes:[...notes],grams,waterMl};
}
const shoppingTitle='Список покупок на 7 дней';
function shoppingTotals({grams,waterMl,notes}){
 const water=waterMl<1000?[fmt(waterMl),'мл']:[new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(waterMl/1000),'л'];
 return [
   ['Вес покупок нетто, без воды',fmt(grams),'г'],
   ['Вода для приготовления по рецептам (~)',...water],
   ...(notes.length?[['Итоги по имеющимся данным','','']]:[])
 ];
}
function shoppingText(shopping=shoppingRows()){
 const {groups,notes}=shopping;
 const sections=groups.map(({name,rows})=>name+'\n'+rows.map(row=>'• '+row.name+' — '+fmt(row.qty)+' '+row.unit).join('\n'));
 sections.push(shoppingTotals(shopping).map(row=>row.filter(Boolean).join(' · ')).join('\n'));
 if(notes.length)sections.push('Уточнить вручную\n'+notes.join('\n'));
 return [shoppingTitle,...sections].join('\n\n');
}
function shoppingGroupTable(groups,withChecks){
 const cols=withChecks?3:2;
 const table=groups.length?'<table class="shopping-table"><thead><tr>'+
   (withChecks?'<th class="shopping-check" scope="col">Куплено</th>':'')+
   '<th scope="col">Продукт</th><th class="shopping-amount" scope="col">Количество</th></tr></thead>'+
   groups.map(({name,rows})=>'<tbody><tr class="shopping-category-row"><th class="shopping-category" scope="rowgroup" colspan="'+cols+'">'+ui.esc(name)+'</th></tr>'+
     rows.map(row=>'<tr'+(withChecks&&bought.has(row.key)?' class="is-bought"':'')+'>'+
       (withChecks?'<td class="shopping-check"><input type="checkbox" aria-label="Куплено: '+ui.esc(row.name+' ('+row.unit+')')+'" data-bought="'+ui.esc(row.key)+'"'+(bought.has(row.key)?' checked':'')+'></td>':'')+
       '<td class="shopping-product">'+ui.esc(row.name)+'</td><td class="shopping-amount">'+fmt(row.qty)+' '+ui.esc(row.unit)+'</td></tr>').join('')+'</tbody>').join('')+'</table>':'<p>Добавьте блюда в меню.</p>';
 return table;
}
function shoppingTable(shopping,withChecks=false){
 const {groups,notes,waterMl}=shopping;
 let tables=shoppingGroupTable(groups,withChecks);
 if(withChecks&&groups.length>1){
   const half=groups.reduce((sum,group)=>sum+group.rows.length+1,0)/2;
   let split=1,count=groups[0].rows.length+1;
   while(split<groups.length-1&&Math.abs(half-count)>Math.abs(half-count-groups[split].rows.length-1)){
     count+=groups[split].rows.length+1;
     split++;
   }
   tables='<div class="shopping-columns">'+shoppingGroupTable(groups.slice(0,split),true)+
     shoppingGroupTable(groups.slice(split),true)+'</div>';
 }
 const totals=groups.length||notes.length||waterMl?'<dl class="shopping-totals">'+shoppingTotals(shopping).map(([label,value,unit])=>
   '<div><dt>'+label+'</dt>'+(value?'<dd>'+value+' '+unit+'</dd>':'')+'</div>').join('')+'</dl>':'';
 return tables+totals+(notes.length?'<div class="warn"><h2>Уточнить вручную</h2><ul>'+notes.map(n=>'<li>'+ui.esc(n)+'</li>').join('')+'</ul></div>':'');
}
function renderShopping(){
 const shopping=shoppingRows();
 const {groups,notes,waterMl}=shopping;
 $('shoppingContent').innerHTML=shoppingTable(shopping,true);
 for(const el of $('shoppingContent').querySelectorAll('[data-bought]')){
   el.onchange=()=>{
     if(el.checked)bought.add(el.dataset.bought);
     else bought.delete(el.dataset.bought);
     el.closest('tr').classList.toggle('is-bought',el.checked);
   };
 }
 const empty=!groups.length&&!notes.length&&!waterMl;
 for(const button of $('shopping').querySelectorAll('button'))button.disabled=empty;
 if(empty){
   $('shareOptions').hidden=true;
   $('shareShopping').setAttribute('aria-expanded','false');
 }else{
   const text=encodeURIComponent(shoppingText(shopping));
   $('shareWhatsapp').href='https://wa.me/?text='+text;
   const url=/^https?:$/.test(location.protocol)&&location.hostname!=='recipes.local'?location.origin+location.pathname:'https://wadi-li.github.io/recipes/menu/';
   $('shareTelegram').href='https://t.me/share/url?url='+encodeURIComponent(url)+'&text='+text;
 }
}
function dailySummary(items){
 if(!items.length)return '';
 const {total:n,missing}=RECIPES_MENU_CORE.dailyNutrition(items,find);
 const weight=RECIPES_MENU_CORE.portionsWeight(items,find,persons());
 return '<p class="nutr"><b>За день на человека'+(missing?' (неполные данные)':'')+':</b> '+fmt(n[0])+' ккал · Б '+fmt(n[1])+' г · Ж '+fmt(n[2])+' г · У '+fmt(n[3])+' г · клетчатка '+fmt(n[4])+' г<br><small>Вес на всех (~): '+fmt(weight.grams)+' г'+(weight.missing?' · неполные данные':'')+'</small></p>';
}
function dayLabel(day,index){return (index+1)+'-й день ('+day.date+')';}
function renderDayControls(){
 $('dayControls').hidden=!plan.length;
 $('dayButtons').innerHTML=plan.map((day,i)=>'<button type="button" class="secondary" aria-label="'+ui.esc(dayLabel(day,i))+'" aria-pressed="'+(i===activeDay)+'" data-show-day="'+i+'"><span>'+(i+1)+'-й день</span><span class="day-short-date">'+ui.esc(day.shortDate)+'</span></button>').join('');
 $('printDays').innerHTML=plan.map((day,i)=>'<label><input type="checkbox" aria-label="'+ui.esc(dayLabel(day,i))+'" data-print-day="'+i+'"'+(selectedDays.has(i)?' checked':'')+'> '+ui.esc(day.shortDate)+'</label>').join('');
 $('print').disabled=!selectedDays.size;
 $('dayButtons').querySelectorAll('button').forEach(button=>button.onclick=()=>{
   activeDay=Number(button.dataset.showDay);
   render();
   $('dayButtons').querySelector('[aria-pressed="true"]').focus();
 });
 $('printDays').querySelectorAll('input').forEach(input=>input.onchange=()=>{
   const day=Number(input.dataset.printDay);
   if(input.checked)selectedDays.add(day);
   else selectedDays.delete(day);
   $('print').disabled=!selectedDays.size;
 });
}
function shoppingMessage(text){$('shoppingStatus').textContent=text;}
function download(name,type,text){
 const url=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));
 const link=document.createElement('a');
 link.href=url;
 link.download=name;
 document.body.append(link);
 link.click();
 link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function shoppingMarkdown(shopping){
 const cell=value=>ui.esc(value).replace(/\|/g,'&#124;');
 const sections=shopping.groups.map(({name,rows})=>'## '+name+'\n\n| Продукт | Количество |\n| --- | ---: |\n'+
   rows.map(row=>'| '+cell(row.name)+' | '+fmt(row.qty)+' '+cell(row.unit)+' |').join('\n'));
 sections.push('## Итого\n\n'+shoppingTotals(shopping).map(row=>'- '+row.filter(Boolean).join(' · ')).join('\n'));
 if(shopping.notes.length)sections.push('## Уточнить вручную\n\n'+shopping.notes.map(note=>'- '+ui.esc(note)).join('\n'));
 return ['# '+shoppingTitle,...sections].join('\n\n')+'\n';
}
function exportShopping(format){
 const shopping=shoppingRows();
 const {groups,notes}=shopping;
 if(!groups.length&&!notes.length&&!shopping.waterMl)return shoppingMessage('Список покупок пуст.');
 const name='zakupki-na-7-dney.';
 if(format==='csv'){
   const cell=value=>'"'+String(value).replace(/"/g,'""')+'"';
   const rows=[['Категория','Продукт','Количество','Единица'],
     ...groups.flatMap(({name,rows})=>rows.map(row=>[name,row.name,String(Number(row.qty.toFixed(1))).replace('.',','),row.unit])),
     ...shoppingTotals(shopping).map(row=>['Итого',...row]),
     ...notes.map(note=>['Уточнить вручную',note,'',''])];
   download(name+format,'text/csv','\ufeff'+rows.map(row=>row.map(cell).join(';')).join('\r\n')+'\r\n');
 }else if(format==='md'){
   download(name+format,'text/markdown',shoppingMarkdown(shopping));
 }else if(format==='html'){
   const css='body{font:16px/1.5 system-ui,sans-serif;max-width:54rem;margin:2rem auto;padding:0 1rem}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #bbb;padding:.4rem;text-align:left}.shopping-amount{text-align:right}.shopping-category{background:#e6efdd}tr{break-inside:avoid}.shopping-category-row{break-after:avoid}';
   download(name+format,'text/html','<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+
     shoppingTitle+'</title><style>'+css+'</style><h1>'+shoppingTitle+'</h1>'+shoppingTable(shopping)+'</html>');
 }
}
function warmPrintPhotos(){
 const sources=new Set(plan.flatMap(day=>day.items.map(it=>find(it.id).image)).filter(Boolean));
 for(const src of printPhotos.keys())if(!sources.has(src))printPhotos.delete(src);
 for(const src of sources){
   if(printPhotos.has(src))continue;
   const image=new Image();
   image.src=src;
   printPhotos.set(src,image);
 }
}
function printDish(meal,recipe){
 const label=meal.charAt(0).toUpperCase()+meal.slice(1);
 if(!recipe)return '<section class="menu-meal-tile menu-meal-empty"><p class="menu-meal-label">'+label+
   '</p><p>Блюдо не выбрано</p></section>';
 const photo=recipe.image?'<img class="menu-dish-photo" src="'+ui.esc(recipe.image)+'" alt="">':'';
 const nutrition=recipe.nutrition?.perPortion;
 const facts=nutrition?'<p class="menu-dish-energy"><strong>'+fmt(nutrition[0])+' ккал</strong> на порцию'+
   (recipe.nutrition.portionG?' · '+fmt(recipe.nutrition.portionG)+' г':'')+'</p>'+
   '<p class="menu-dish-macros">Б '+fmt(nutrition[1])+' г · Ж '+fmt(nutrition[2])+' г · У '+fmt(nutrition[3])+' г</p>':'';
 // В первых рецептах супов formula содержит граммовки, а режимы заданы отдельно.
 const ingredientsOnly=recipe.section==='супы'&&/^\d/.test(recipe.formula);
 const ingredients=ingredientsOnly?recipe.formula:recipe.ingredients;
 const method=ingredientsOnly?'':recipe.formula;
 const timings=recipe.section==='супы'?[
   recipe.multi&&'<p><strong>Мультиварка</strong> · '+ui.esc(recipe.multi)+'</p>',
   recipe.pressure&&'<p><strong>Скороварка</strong> · '+ui.esc(recipe.pressure)+'. Отсчёт после набора давления. Сброс по инструкции прибора.</p>'
 ].filter(Boolean).join(''):'';
 const preparation=method||timings?'<div class="menu-dish-preparation"><h3>Приготовление</h3>'+
   (method?'<p>'+ui.esc(method)+'</p>':'')+timings+'</div>':'';
 return '<section class="menu-meal-tile"><p class="menu-meal-label">'+label+'</p>'+photo+
   '<div class="menu-dish-info"><h2>'+ui.esc(recipe.name)+'</h2>'+
   (ingredients?'<p class="menu-dish-ingredients">'+ui.esc(ingredients)+'</p>':'')+
   preparation+facts+'</div></section>';
}
function daySheet(day,index){
 const meals=mealNames.filter(meal=>configuredMeals().includes(meal)||day.items.some(it=>it.meal===meal));
 const dishes=meals.map(meal=>day.items.filter(it=>it.meal===meal).map(it=>find(it.id)));
 const pages=Math.max(1,...dishes.map(items=>items.length));
 return Array.from({length:pages},(_,row)=>{
   const tiles=meals.map((meal,col)=>{
     const recipe=dishes[col][row];
     return recipe||row===0?printDish(meal,recipe):'<div aria-hidden="true"></div>';
   }).join('');
   const pageNumber=pages>1?' · лист '+(row+1)+' из '+pages:'';
   return '<article class="menu-sheet"><div class="menu-sheet-heading"><div><h1>Меню на день</h1><p>'+
     ui.esc(dayLabel(day,index))+'</p></div><p>'+persons()+' чел.'+pageNumber+'</p></div>'+
     '<div class="menu-meal-tiles'+(meals.length>3?' menu-meal-tiles-compact':'')+'" style="--meal-columns:'+(meals.length===4?2:Math.min(meals.length,3))+'">'+tiles+'</div>'+
     (row===pages-1?dailySummary(day.items):'')+'</article>';
 }).join('');
}
function preparePrint(target){
 const shopping=target==='shopping';
 const days=selectedDays.size?selectedDays:new Set([activeDay]);
 $('menuPrint').innerHTML=shopping?'<h1>'+shoppingTitle+'</h1>'+shoppingTable(shoppingRows()):
   plan.map((day,i)=>days.has(i)?daySheet(day,i):'').join('')||'<p>Сначала создайте меню.</p>';
 $('menuPageSize').textContent='@page { size: A4 portrait; margin: 12mm; }';
 document.body.classList.add('menu-printing');
}
async function printDocument(target){
 const request=++printRequest;
 printTarget=target;
 preparePrint(target);
 if(target==='menu'){
   const photos=[...$('menuPrint').querySelectorAll('.menu-dish-photo')];
   await Promise.allSettled(photos.map(photo=>photo.decode()));
   if(request!==printRequest)return;
 }
 if(window.NativeRecipes)window.NativeRecipes.printMenu(false);
 else window.print();
}
function renderDayMenu(day,index){
 const entries=day.items.map((it,i)=>({item:it,index:i}));
 const meals=mealNames.map(meal=>{
   const items=entries.filter(entry=>entry.item.meal===meal);
   if(!items.length)return '';
   const dishes=items.map(({item:it,index:i})=>{
     const r=find(it.id);
     const options=it.options.map(id=>'<option value="'+id+'" '+(id===it.id?'selected':'')+'>'+ui.esc(find(id).name)+'</option>').join('');
     return '<div class="menu-dish"><select aria-label="Блюдо: '+meal+'" data-day="'+index+'" data-item="'+i+'">'+options+'</select>'+
       '<p class="dish-actions"><a href="../recipe/index.html?id='+r.id+'">Открыть рецепт</a> <button type="button" class="secondary noprint" data-remove-day="'+index+'" data-remove-item="'+i+'">Убрать</button></p>'+
       '<details><summary>Ингредиенты и приготовление</summary>'+ui.ingredients(r,true)+'<p>'+ui.esc(r.formula)+'</p></details></div>';
   }).join('');
   return '<section class="menu-meal"><h4>'+meal+'</h4>'+dishes+'</section>';
 }).filter(Boolean);
 return '<article class="day"><h3>'+ui.esc(dayLabel(day,index))+'</h3>'+
   (meals.length?'<div class="day-meals" style="--meal-count:'+Math.min(meals.length,3)+'">'+meals.join('')+'</div>':'<p class="muted">Блюда ещё не выбраны.</p>')+
   dailySummary(day.items)+'</article>';
}
function render(){
 warmPrintPhotos();
 const weight=RECIPES_MENU_CORE.portionsWeight(plan.flatMap(day=>day.items),find,persons());
 advice();renderDayControls();$('result').innerHTML=plan.length?'<h2>Меню на 7 дней · '+persons()+' чел.</h2><p>Общий вес на всех (~): '+fmt(weight.grams)+' г'+(weight.missing?' · неполные данные':'')+'</p>'+renderDayMenu(plan[activeDay],activeDay):'<p>Выберите блюда в каталоге или создайте меню автоматически.</p>';
document.querySelectorAll('[data-day]').forEach(el=>el.onchange=()=>{const r=find(el.value);if(!r||!allowed(r)){message('Блюдо не соответствует текущим ограничениям.');render();return;}plan[Number(el.dataset.day)].items[Number(el.dataset.item)].id=r.id;render();persist();});
document.querySelectorAll('[data-remove-day]').forEach(el=>el.onclick=()=>{plan[Number(el.dataset.removeDay)].items.splice(Number(el.dataset.removeItem),1);render();persist();message('Блюдо и его ингредиенты удалены из меню и закупок.');});renderShopping();renderPicker();}
function renderPicker(){if(!pending)return;$('selectionPanel').hidden=false;$('selectedName').textContent=pending.name;
const meals=configuredMeals(),previousMeal=$('selectionMeal').value;
$('selectionMeal').innerHTML=meals.map(m=>'<option>'+m+'</option>').join('');
$('selectionMeal').value=meals.includes(previousMeal)?previousMeal:(meals.find(m=>matchesMeal(pending,m))||meals[0]);
const old=$('selectionDay').value;const days=plan.length?plan:emptyWeek();$('selectionDay').innerHTML=days.map((day,i)=>'<option value="'+i+'">'+ui.esc(day.date)+'</option>').join('');if(old)$('selectionDay').value=old;
$('selectionNote').textContent=pending.ingredientsStructured?'Будет добавлено по одной порции на каждого человека. Одинаковые продукты суммируются в списке закупок. Другие блюда останутся в меню.':'У этого рецепта нет точной граммовки. Он появится в меню, а в закупках будет напоминание добавить продукты вручную.';}
function addSelected(){if(!pending)return;if(!allowed(pending))return message('Блюдо не соответствует выбранным ограничениям или содержит исключённые продукты. Измените настройки перед добавлением.');if(!$('start').value)return message('Укажите дату начала недели.');if(!plan.length)plan=emptyWeek();const d=Number($('selectionDay').value),meal=$('selectionMeal').value;if(!Number.isInteger(d)||d<0||d>6||!mealNames.includes(meal))return;
activeDay=d;selectedDays.add(d);plan[d].items.push({id:pending.id,meal,options:[pending.id]});plan[d].items.sort((a,b)=>mealNames.indexOf(a.meal)-mealNames.indexOf(b.meal));render();const saved=persist();if(saved)message('Добавлено: '+pending.name+' — '+plan[d].date+', '+meal+'. Ингредиенты включены в закупки.');
const url=new URL(location.href);url.searchParams.delete('add');history.replaceState(null,'',url);pending=null;$('selectionPanel').hidden=true;}
function plain(){return plan.map(d=>d.date+'\n'+d.items.map(it=>it.meal+': '+find(it.id).name).join('\n')).join('\n\n');}
async function copy(text,notify=message){
 try{await navigator.clipboard.writeText(text);notify('Скопировано.');}
 catch(e){notify('Не удалось скопировать. Используйте скачивание или печать.');}
}
$('diets').innerHTML=labels.map(x=>'<label><input type="checkbox" value="'+x+'"> '+x+'</label>').join('');$('start').value=today();
$('generate').onclick=create;$('restore').onclick=()=>{if(restore()){render();message('Сохранённое меню загружено.');}else message('Сохранённое меню не найдено.');};
$('save').onclick=()=>{if(!plan.length)return message('Сначала добавьте блюда.');if(persist())message('Меню сохранено на этом устройстве.');};
$('print').onclick=()=>printDocument('menu');
$('printShopping').onclick=()=>printDocument('shopping');
$('copy').onclick=()=>{if(plan.length)copy(plain());else message('Сначала создайте меню.');};
$('copyShopping').onclick=()=>copy(shoppingText(),shoppingMessage);
$('people').addEventListener('input',()=>{render();if(plan.length)persist();});
$('start').addEventListener('change',()=>{
 if(!$('start').value)$('start').value=today();
 if(plan.length){plan=emptyWeek().map((day,i)=>({...day,items:plan[i].items}));render();persist();}
 else renderPicker();
});
$('meals').addEventListener('change',()=>{renderPicker();if(plan.length)persist();});
$('exportMenu').onclick=()=>{
 if(!plan.length)return message('Сначала создайте меню.');
 download('menu-'+$('start').value+'.json','application/json',JSON.stringify(menuData(),null,2)+'\n');
};
$('importMenu').onclick=()=>$('menuFile').click();
$('menuFile').onchange=async()=>{
 const file=$('menuFile').files[0];
 $('menuFile').value='';
 if(!file)return;
 try{
   const data=JSON.parse(await file.text());
   if(!loadMenu(data))throw Error('Invalid menu');
   render();
   if(persist())message('Меню из JSON загружено. Список покупок пересчитан.');
 }catch(e){message('Не удалось загрузить меню. Проверьте файл JSON и наличие всех рецептов в каталоге.');}
};
$('selectAllDays').onclick=()=>{plan.forEach((_,i)=>selectedDays.add(i));renderDayControls();};
$('clearDays').onclick=()=>{selectedDays.clear();renderDayControls();};
$('shareSystem').hidden=!navigator.share;
$('shareShopping').onclick=()=>{
 const panel=$('shareOptions');
 panel.hidden=!panel.hidden;
 $('shareShopping').setAttribute('aria-expanded',String(!panel.hidden));
};
$('shareSystem').onclick=async()=>{
 try{await navigator.share({text:shoppingText()});}
 catch(e){if(e.name!=='AbortError')shoppingMessage('Выберите WhatsApp, Telegram или скопируйте список.');}
};
$('shareTelegramMd').onclick=async()=>{
 const file=new File([shoppingMarkdown(shoppingRows())],'zakupki-na-7-dney.md',{type:'text/markdown'});
 if(navigator.canShare?.({files:[file]})){
   try{
     await navigator.share({files:[file]});
     return;
   }catch(e){
     if(e.name==='AbortError')return;
   }
 }
 exportShopping('md');
 shoppingMessage('Файл MD скачан. Откройте Telegram и прикрепите его к сообщению.');
};
document.querySelectorAll('[data-shopping-format]').forEach(button=>{
 button.onclick=()=>exportShopping(button.dataset.shoppingFormat);
});
window.addEventListener('beforeprint',()=>{if(!printTarget)preparePrint('menu');});
window.addEventListener('afterprint',()=>{
 printTarget=null;
 document.body.classList.remove('menu-printing');
 $('menuPageSize').textContent='';
});
$('addSelected').onclick=addSelected;
restore();render();if(params.has('add')&&!pending)message('Выбранный рецепт не найден.');
})();
