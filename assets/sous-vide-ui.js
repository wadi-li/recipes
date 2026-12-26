(function(){
  'use strict';
  const items=window.SOUS_VIDE_ITEMS,ui=window.RECIPES_UI,search=window.RECIPES_SEARCH;
  const $=id=>document.getElementById(id),esc=ui.esc;
  const params=new URLSearchParams(location.search);
  const img=i=>'../assets/img/sous-vide/sv'+i+'.webp';
  const storage='После приготовления быстро охладите. При ≤4 °C ориентир для готовых блюд — 3–4 суток. Вакуум не стерилизует. Для пастеризации учитывайте толщину, прогрев центра и выдержку.';
  function nutrition(x){
    const portion=['Пайки','Бобовые и клетчатка'].includes(x[1]);
    return '<div class="nutr"><b>КБЖУ · '+(portion?'на порцию':'на 100 г')+'</b><br>'+x[5]+' ккал · Б '+x[6]+' г · Ж '+x[7]+' г · У '+x[8]+' г</div>';
  }
  function card(x,i){
    return '<article class="card"><img loading="lazy" src="'+img(i)+'" alt="'+esc(x[0])+'"><div class="body"><div><span class="pill">'+esc(x[1])+'</span><span class="pill">'+esc(x[2])+'</span></div><h2>'+esc(x[0])+'</h2><div class="stats">'+x[3]+' °C · '+x[4]+' ч</div>'+nutrition(x)+'<div class="sv-actions"><a href="?dish='+i+'">Открыть блюдо</a><a href="?dish='+i+'&print=1">Печать / PDF</a></div><details class="storage-note"><summary>Хранение</summary><p>'+storage+'</p></details></div></article>';
  }
  function render(){
    const q=$('q').value,cat=$('cat').value,diet=$('diet').value,time=+$('time').value,kcal=+$('kcal').value;
    const found=items.map((x,i)=>({x,i})).filter(({x})=>search.matches(q,[x[0],x[1],x[2],'су-вид'])&&(!cat||x[1]===cat)&&(!diet||x[2]===diet)&&x[4]<=time&&x[5]<=kcal);
    $('count').textContent='Найдено блюд: '+found.length;
    $('grid').innerHTML=found.map(({x,i})=>card(x,i)).join('')||'<p>Подходящих блюд не найдено.</p>';
  }
  if(params.has('dish')){
    const raw=params.get('dish'),i=Number(raw),x=items[i];
    $('filters').hidden=true;$('guideNotes').hidden=true;
    if(!/^\d+$/.test(raw)||!x){$('count').textContent='Блюдо не найдено.';return;}
    document.title=x[0]+' — Рецепты';$('title').textContent=x[0];$('subtitle').textContent='Карточка блюда · температура, время и пищевая ценность';
    $('count').innerHTML='<a href="./index.html">← Все блюда су-вид</a>';
    $('grid').className='sv-detail-layout';
    $('grid').innerHTML='<article class="card"><img src="'+img(i)+'" alt="'+esc(x[0])+'"><div class="body"><div><span class="pill">'+esc(x[1])+'</span><span class="pill">'+esc(x[2])+'</span></div><h2>'+esc(x[0])+'</h2><div class="stats">'+x[3]+' °C · '+x[4]+' ч</div>'+nutrition(x)+'<div class="sv-actions"><button type="button" id="print">Печать / PDF</button></div></div></article><section class="panel"><h2>Приготовление</h2><p>Температура и время служат кулинарными ориентирами. Безопасный режим зависит от толщины продукта, начальной температуры и выдержки в центре.</p><p>Для пайков гарнир и соус предварительно готовят и охлаждают. Указанный режим не подтверждает пастеризацию смешанного блюда.</p></section><section class="panel storage-note"><h3>Хранение и безопасность</h3><p>'+storage+'</p></section>';
    $('print').onclick=()=>window.print();
    if(params.get('print')==='1')window.addEventListener('load',()=>setTimeout(()=>window.print(),350));
    return;
  }
  $('cat').innerHTML+=Array.from(new Set(items.map(x=>x[1]))).map(x=>'<option>'+esc(x)+'</option>').join('');
  ['q','cat','diet','time','kcal'].forEach(id=>$(id).addEventListener('input',render));
  render();
})();
