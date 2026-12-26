(function(){
'use strict';
const KEY='recipes-weekly-menu-v1';
const recipes=window.RECIPES_DATA;
const db=window.RECIPES_INGREDIENTS;
const ui=window.RECIPES_UI;
const $=id=>document.getElementById(id);
const mealNames=['завтрак','обед','ужин'];
const labels=['веганское','вегетарианское','диетическая','диабетическая','безглютеновая','бессолевая','низкоуглеводная'];
let plan=[];
let activeDay=0;
const selectedDays=new Set([0]);
const bought=new Set();
let printTarget=null;
const params=new URLSearchParams(location.search);
let pending=recipes.find(r=>r.id===Number(params.get('add')));
const find=id=>recipes.find(r=>r.id===Number(id));
const fmt=n=>Number(n.toFixed(1)).toLocaleString('ru-RU');
const persons=()=>Math.min(20,Math.max(1,Number($('people').value)||1));
const chosen=()=>[...document.querySelectorAll('#diets input:checked')].map(x=>x.value);
function message(text){$('menuStatus').textContent=text;}
function today(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function emptyWeek(){const start=new Date($('start').value+'T12:00:00');return Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(d.getDate()+i);return {date:d.toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'}),items:[]};});}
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
 $('meals').value=String(v.meals)==='2'?'2':'3';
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
function create(){if(!$('start').value)return message('Укажите дату начала недели.');const meals=$('meals').value==='2'?mealNames.slice(1):mealNames;
const pools=Object.fromEntries(meals.map(m=>[m,recipes.filter(r=>r.ingredientsStructured&&r.meal.includes(m)&&allowed(r))]));
const missing=meals.filter(m=>!pools[m].length);if(missing.length)return message('Недостаточно подходящих блюд для: '+missing.join(', ')+'. Измените ограничения. Текущее меню сохранено.');
if(plan.some(d=>d.items.length)&&!confirm('Создать новое меню вместо текущего? Выбранные ранее блюда будут заменены.'))return;
plan=RECIPES_MENU_CORE.createPlan(emptyWeek(),meals,pools);resetMenuSelection();render();persist();message('Меню создано; список закупок пересчитан.');}
function shoppingRows(){const totals=new Map(),notes=new Set();for(const day of plan)for(const it of day.items){const r=find(it.id);if(!r.ingredientsStructured){notes.add(r.name+': нет точной граммовки — добавьте продукты вручную по рецепту.');continue;}
for(const item of r.ingredientsStructured){if(item.ingredientId==='water')continue;const ref=db[item.ingredientId];if(!ref){notes.add(r.name+': неизвестный ингредиент');continue;}const key=item.ingredientId+'|'+item.unit;const row=totals.get(key)||{id:item.ingredientId,key,name:ref.name,unit:item.unit,qty:0};row.qty+=item.amount*persons()/r.yieldServings;totals.set(key,row);}}
return {groups:RECIPES_MENU_CORE.groupShopping(totals.values()),notes:[...notes]};}
const shoppingTitle='Список покупок на 7 дней';
function shoppingText({groups,notes}=shoppingRows()){
 const sections=groups.map(({name,rows})=>name+'\n'+rows.map(row=>'• '+row.name+' — '+fmt(row.qty)+' '+row.unit).join('\n'));
 if(notes.length)sections.push('Уточнить вручную\n'+notes.join('\n'));
 return [shoppingTitle,...sections].join('\n\n');
}
function shoppingTable({groups,notes},withChecks=false){
 const cols=withChecks?3:2;
 const table=groups.length?'<table class="shopping-table"><thead><tr>'+
   (withChecks?'<th class="shopping-check" scope="col">Куплено</th>':'')+
   '<th scope="col">Продукт</th><th class="shopping-amount" scope="col">Количество</th></tr></thead>'+
   groups.map(({name,rows})=>'<tbody><tr class="shopping-category-row"><th class="shopping-category" scope="rowgroup" colspan="'+cols+'">'+ui.esc(name)+'</th></tr>'+
     rows.map(row=>'<tr'+(withChecks&&bought.has(row.key)?' class="is-bought"':'')+'>'+
       (withChecks?'<td class="shopping-check"><input type="checkbox" aria-label="Куплено: '+ui.esc(row.name+' ('+row.unit+')')+'" data-bought="'+ui.esc(row.key)+'"'+(bought.has(row.key)?' checked':'')+'></td>':'')+
       '<td class="shopping-product">'+ui.esc(row.name)+'</td><td class="shopping-amount">'+fmt(row.qty)+' '+ui.esc(row.unit)+'</td></tr>').join('')+'</tbody>').join('')+'</table>':'<p>Добавьте блюда в меню.</p>';
 return table+(notes.length?'<div class="warn"><h2>Уточнить вручную</h2><ul>'+notes.map(n=>'<li>'+ui.esc(n)+'</li>').join('')+'</ul></div>':'');
}
function renderShopping(){
 const shopping=shoppingRows();
 const {groups,notes}=shopping;
 $('shoppingContent').innerHTML=shoppingTable(shopping,true);
 for(const el of $('shoppingContent').querySelectorAll('[data-bought]')){
   el.onchange=()=>{
     if(el.checked)bought.add(el.dataset.bought);
     else bought.delete(el.dataset.bought);
     el.closest('tr').classList.toggle('is-bought',el.checked);
   };
 }
 const empty=!groups.length&&!notes.length;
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
 $('dayButtons').innerHTML=plan.map((day,i)=>'<button type="button" class="secondary" aria-pressed="'+(i===activeDay)+'" data-show-day="'+i+'">'+ui.esc(dayLabel(day,i))+'</button>').join('');
 $('printDays').innerHTML=plan.map((day,i)=>'<label><input type="checkbox" data-print-day="'+i+'"'+(selectedDays.has(i)?' checked':'')+'> '+ui.esc(dayLabel(day,i))+'</label>').join('');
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
function exportShopping(format){
 const shopping=shoppingRows();
 const {groups,notes}=shopping;
 if(!groups.length&&!notes.length)return shoppingMessage('Список покупок пуст.');
 const name='zakupki-na-7-dney.';
 if(format==='csv'){
   const cell=value=>'"'+String(value).replace(/"/g,'""')+'"';
   const rows=[['Категория','Продукт','Количество','Единица'],
     ...groups.flatMap(({name,rows})=>rows.map(row=>[name,row.name,String(Number(row.qty.toFixed(1))).replace('.',','),row.unit])),
     ...notes.map(note=>['Уточнить вручную',note,'',''])];
   download(name+format,'text/csv','\ufeff'+rows.map(row=>row.map(cell).join(';')).join('\r\n')+'\r\n');
 }else if(format==='md'){
   const cell=value=>ui.esc(value).replace(/\|/g,'&#124;');
   const sections=groups.map(({name,rows})=>'## '+name+'\n\n| Продукт | Количество |\n| --- | ---: |\n'+
     rows.map(row=>'| '+cell(row.name)+' | '+fmt(row.qty)+' '+cell(row.unit)+' |').join('\n'));
   if(notes.length)sections.push('## Уточнить вручную\n\n'+notes.map(note=>'- '+ui.esc(note)).join('\n'));
   download(name+format,'text/markdown',['# '+shoppingTitle,...sections].join('\n\n')+'\n');
 }else if(format==='html'){
   const css='body{font:16px/1.5 system-ui,sans-serif;max-width:54rem;margin:2rem auto;padding:0 1rem}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #bbb;padding:.4rem;text-align:left}.shopping-amount{text-align:right}.shopping-category{background:#e6efdd}tr{break-inside:avoid}.shopping-category-row{break-after:avoid}';
   download(name+format,'text/html','<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+
     shoppingTitle+'</title><style>'+css+'</style><h1>'+shoppingTitle+'</h1>'+shoppingTable(shopping)+'</html>');
 }
}
function daySheet(day,index){
 const meals=mealNames.filter((meal,i)=>i>0||$('meals').value==='3'||day.items.some(it=>it.meal===meal));
 const tiles=meals.map(meal=>{
   const items=day.items.filter(it=>it.meal===meal);
   return '<section class="menu-meal-tile"><h2>'+meal+'</h2>'+
     (items.length?'<ul>'+items.map(it=>'<li>'+ui.esc(find(it.id).name)+'</li>').join('')+'</ul>':'<p>Блюда не выбраны.</p>')+'</section>';
 }).join('');
 return '<article class="menu-sheet"><h1>'+ui.esc(dayLabel(day,index))+'</h1><p>Меню на '+persons()+' чел.</p>'+
   '<div class="menu-meal-tiles" style="--meal-columns:'+meals.length+'">'+tiles+'</div>'+dailySummary(day.items)+'</article>';
}
function preparePrint(target){
 const shopping=target==='shopping';
 const days=selectedDays.size?selectedDays:new Set([activeDay]);
 $('menuPrint').innerHTML=shopping?'<h1>'+shoppingTitle+'</h1>'+shoppingTable(shoppingRows()):
   plan.map((day,i)=>days.has(i)?daySheet(day,i):'').join('')||'<p>Сначала создайте меню.</p>';
 $('menuPageSize').textContent='@page { size: A4 '+(shopping?'portrait':'landscape')+'; margin: 12mm; }';
 document.body.classList.add('menu-printing');
}
function printDocument(target){
 printTarget=target;
 preparePrint(target);
 if(window.NativeRecipes)window.NativeRecipes.printMenu(target==='menu');
 else window.print();
}
function render(){
 const weight=RECIPES_MENU_CORE.portionsWeight(plan.flatMap(day=>day.items),find,persons());
 advice();renderDayControls();$('result').innerHTML=plan.length?'<h2>Меню на 7 дней · '+persons()+' чел.</h2><p>Общий вес на всех (~): '+fmt(weight.grams)+' г'+(weight.missing?' · неполные данные':'')+'</p>'+plan.map((day,d)=>d!==activeDay?'':'<article class="day"><h3>'+ui.esc(dayLabel(day,d))+'</h3>'+(day.items.length?day.items.map((it,i)=>{const r=find(it.id);return '<div class="meal"><label>'+ui.esc(it.meal)+': <select aria-label="Блюдо: '+ui.esc(it.meal)+'" data-day="'+d+'" data-item="'+i+'">'+it.options.map(id=>{const x=find(id);return '<option value="'+id+'" '+(id===it.id?'selected':'')+'>'+ui.esc(x.name)+'</option>';}).join('')+'</select></label><p><a href="../recipe/index.html?id='+r.id+'">Открыть рецепт</a> <button type="button" class="secondary noprint" data-remove-day="'+d+'" data-remove-item="'+i+'">Убрать</button></p><details><summary>Ингредиенты и приготовление</summary>'+ui.ingredients(r,true)+'<p>'+ui.esc(r.formula)+'</p></details></div>';}).join(''):'<p class="muted">Блюда ещё не выбраны.</p>')+dailySummary(day.items)+'</article>').join(''):'<p>Выберите блюда в каталоге или создайте меню автоматически.</p>';
document.querySelectorAll('[data-day]').forEach(el=>el.onchange=()=>{const r=find(el.value);if(!r||!allowed(r)){message('Блюдо не соответствует текущим ограничениям.');render();return;}plan[Number(el.dataset.day)].items[Number(el.dataset.item)].id=r.id;render();persist();});
document.querySelectorAll('[data-remove-day]').forEach(el=>el.onclick=()=>{plan[Number(el.dataset.removeDay)].items.splice(Number(el.dataset.removeItem),1);render();persist();message('Блюдо и его ингредиенты удалены из меню и закупок.');});renderShopping();renderPicker();}
function renderPicker(){if(!pending)return;$('selectionPanel').hidden=false;$('selectedName').textContent=pending.name;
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
 if(plan.length){const days=emptyWeek();plan.forEach((d,i)=>d.date=days[i].date);render();persist();}
 else renderPicker();
});
$('meals').addEventListener('change',()=>{if(plan.length)persist();});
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
restore();$('selectionMeal').innerHTML=mealNames.map(m=>'<option>'+m+'</option>').join('');if(pending)$('selectionMeal').value=pending.meal[0]||'обед';render();if(params.has('add')&&!pending)message('Выбранный рецепт не найден.');
})();
