const {chromium}=require('playwright-core');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=path.resolve(root,'.'+pathname);
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  fs.readFile(file,(err,data)=>{
    if(err){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'}).end(data);
  });
});
async function checkMenu(browser,base){
  const page=await browser.newPage({viewport:{width:390,height:780}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{window.print=()=>{};});
  await page.goto(base+'/menu/index.html');
  await page.locator('#start').fill('2026-12-28');
  await page.locator('#generate').click();
  assert.equal(await page.locator('#dayButtons button').count(),7);
  assert.match(await page.locator('[data-show-day="6"]').textContent(),/ВСК, 03\.01/);
  await page.setViewportSize({width:1280,height:900});
  const dayRows=await page.locator('#dayButtons button').evaluateAll(buttons=>new Set(buttons.map(b=>b.offsetTop)).size);
  assert.equal(dayRows,1);
  assert.equal(await page.locator('.day-meals').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),3);
  assert.equal(await page.locator('.shopping-columns').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
  await page.setViewportSize({width:390,height:780});
  assert.equal(await page.locator('.day-meals').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
  assert.equal(await page.locator('#dayButtons button').evaluateAll(buttons=>new Set(buttons.map(b=>b.offsetTop)).size),2);
  await page.locator('[data-show-day="6"]').click();
  assert.match(await page.locator('#result .day h3').textContent(),/7-й день.*3 января/);
  const categories=await page.locator('#shoppingContent .shopping-category').allTextContents();
  assert.ok(categories.includes('Овощи/фрукты'));
  const checkbox=page.locator('#shoppingContent input').first();
  await checkbox.check();
  await page.locator('[data-show-day="0"]').click();
  assert.equal(await checkbox.isChecked(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  const save=async(selector)=>{
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
    return fs.readFileSync(await download.path(),'utf8');
  };
  const json=await save('#exportMenu');
  const original=JSON.parse(json);
  assert.equal(original.plan.length,7);
  await page.locator('#menuFile').setInputFiles({
    name:'menu.json',mimeType:'application/json',buffer:Buffer.from(json)
  });
  await page.waitForFunction(()=>document.querySelector('#menuStatus').textContent.includes('из JSON загружено'));
  await page.locator('#menuFile').setInputFiles({
    name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"plan":[]}')
  });
  await page.waitForFunction(()=>document.querySelector('#menuStatus').textContent.includes('Не удалось загрузить'));
  assert.deepEqual(JSON.parse(await save('#exportMenu')),original);
  assert.match(await save('[data-shopping-format="csv"]'),/"Категория";"Продукт"/);
  assert.match(await save('[data-shopping-format="md"]'),/## Овощи\/фрукты/);
  assert.match(await save('[data-shopping-format="html"]'),/<table[^>]*>/);
  await page.locator('#shareShopping').click();
  for(const id of ['shareWhatsapp','shareTelegram']){
    const url=new URL(await page.locator('#'+id).getAttribute('href'));
    assert.match(url.searchParams.get('text'),/Овощи\/фрукты\n•/);
  }
  assert.match(await save('#shareTelegramMd'),/## Итого[\s\S]*Вода для приготовления/);
  await page.evaluate(()=>{
    Object.defineProperty(navigator,'canShare',{value:()=>true});
    Object.defineProperty(navigator,'share',{value:async({files})=>{
      window.sharedMarkdown={name:files[0].name,text:await files[0].text()};
    }});
  });
  await page.locator('#shareTelegramMd').click();
  await page.waitForFunction(()=>window.sharedMarkdown);
  assert.match(await page.evaluate(()=>window.sharedMarkdown.name),/\.md$/);
  assert.match(await page.evaluate(()=>window.sharedMarkdown.text),/Вес покупок нетто/);
  await page.locator('#printShopping').click();
  assert.equal(await page.locator('#menuPrint table').count(),1);
  await page.pdf({preferCSSPageSize:true});
  await page.locator('[data-print-day="6"]').check();
  await page.locator('#print').click();
  assert.equal(await page.locator('#menuPrint .menu-sheet').count(),2);
  assert.equal(await page.locator('#menuPrint .menu-meal-tile').count(),6);
  assert.equal(await page.locator('#menuPrint .menu-dish-photo').count(),6);
  assert.equal(await page.locator('#menuPrint .menu-dish-info h2').count(),6);
  assert.deepEqual(await page.locator('#menuPrint .menu-dish-preparation h3').allTextContents(),Array(6).fill('Приготовление'));
  await page.waitForFunction(()=>[...document.querySelectorAll('#menuPrint .menu-dish-photo')].every(photo=>photo.complete&&photo.naturalWidth>0));
  await page.emulateMedia({media:'print'});
  assert.equal(await page.locator('.wadi-support').isVisible(),false);
  const pdf=(await page.pdf({preferCSSPageSize:true})).toString('latin1');
  assert.equal([...pdf.matchAll(/\/Type\s*\/Page\b/g)].length,2);
  assert.ok([...pdf.matchAll(/\/Subtype\s*\/Image\b/g)].length>=3);
  const [,width,height]=pdf.match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/);
  assert.ok(Number(width)<Number(height));
  assert.deepEqual(await page.locator('#menuPrint .menu-sheet').first().locator('.menu-meal-label').allTextContents(),['Завтрак','Обед','Ужин']);
  await page.emulateMedia({media:'screen'});
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await page.locator('#meals').selectOption('2');
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#generate').click();
  await page.locator('#selectAllDays').click();
  await page.locator('#print').click();
  assert.equal(await page.locator('#menuPrint .menu-meal-tile').count(),14);
  assert.equal(await page.locator('#menuPrint .menu-dish-photo').count(),14);
  assert.deepEqual(await page.locator('#menuPrint .menu-sheet').first().locator('.menu-meal-label').allTextContents(),['Обед','Ужин']);
  await page.waitForFunction(()=>[...document.querySelectorAll('#menuPrint .menu-dish-photo')].every(photo=>photo.complete&&photo.naturalWidth>0));
  await page.emulateMedia({media:'print'});
  const week=(await page.pdf({preferCSSPageSize:true})).toString('latin1');
  assert.equal([...week.matchAll(/\/Type\s*\/Page\b/g)].length,7);
  await page.emulateMedia({media:'screen'});
  const waterSample=await page.evaluate(()=>{
    const recipe=RECIPES_DATA.find(r=>r.ingredientsStructured?.some(i=>i.ingredientId==='water'));
    const scale=2/recipe.yieldServings;
    const grams=recipe.ingredientsStructured.filter(i=>i.ingredientId!=='water'&&i.unit==='г').reduce((sum,i)=>sum+i.amount*scale,0);
    const water=recipe.ingredientsStructured.filter(i=>i.ingredientId==='water').reduce((sum,i)=>sum+i.amount*scale,0);
    const totals=[new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1}).format(grams)+' г',new Intl.NumberFormat('ru-RU',{maximumFractionDigits:water<1000?1:2}).format(water<1000?water:water/1000)+(water<1000?' мл':' л')];
    return {id:recipe.id,totals};
  });
  const sample={...original,people:2,plan:original.plan.map((day,i)=>({...day,items:i===0?[{id:waterSample.id,meal:'обед'}]:[]}))};
  await page.locator('#menuFile').setInputFiles({name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(sample))});
  await page.locator('#shoppingContent .shopping-totals dd').first().waitFor();
  await page.waitForFunction(totals=>[...document.querySelectorAll('#shoppingContent .shopping-totals dd')].map(el=>el.textContent).join('|')===totals.join('|'),waterSample.totals);
  for(const [count,labels] of [
    [4,['Завтрак','Обед','Полдник','Ужин']],
    [5,['Завтрак','Второй завтрак','Обед','Полдник','Ужин']]
  ]){
    await page.locator('#meals').selectOption(String(count));
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#generate').click();
    const menu=JSON.parse(await save('#exportMenu'));
    assert.equal(menu.meals,String(count));
    for(const day of menu.plan)assert.deepEqual(day.items.map(item=>item.meal),labels.map(label=>label.toLowerCase()));
    await page.locator('#menuFile').setInputFiles({name:'menu.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(menu))});
    await page.waitForFunction(()=>document.querySelector('#menuStatus').textContent.includes('из JSON загружено'));
    assert.equal(await page.locator('#meals').inputValue(),String(count));
    await page.locator('#print').click();
    assert.deepEqual(await page.locator('#menuPrint .menu-meal-label').allTextContents(),labels);
    await page.waitForFunction(()=>[...document.querySelectorAll('#menuPrint .menu-dish-photo')].every(photo=>photo.complete&&photo.naturalWidth>0));
    await page.emulateMedia({media:'print'});
    const sheet=(await page.pdf({preferCSSPageSize:true})).toString('latin1');
    assert.equal([...sheet.matchAll(/\/Type\s*\/Page\b/g)].length,1);
    await page.emulateMedia({media:'screen'});
  }
  await page.goto(base+'/office/index.html');
  assert.equal(await page.locator('#cards .card').count(),73);
  await page.locator('#dishType').selectOption('горячее');
  assert.equal(await page.locator('#cards .card').count(),34);
  await page.locator('#dishType').selectOption('');
  await page.locator('#excludeSalads').check();
  assert.equal(await page.locator('#cards .card').count(),54);
  await page.locator('#dishType').selectOption('салаты');
  assert.equal(await page.locator('#excludeSalads').isChecked(),false);
  assert.equal(await page.locator('#cards .card').count(),19);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('Меню, покупки и печать — OK');
}
async function main(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const candidates=[process.env.BROWSER_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/chromium','/usr/bin/google-chrome'];
  const executablePath=candidates.find(p=>p&&fs.existsSync(p));
  if(!executablePath)throw Error('Укажите путь к Chromium в BROWSER_PATH.');
  const browser=await chromium.launch({executablePath,headless:true});
  try{
    const base='http://127.0.0.1:'+server.address().port;
    for(const [name,width,height,columns] of [['Телефон 18:9',390,780,1],['Планшет',768,1024,2],['FullHD',1920,1080,null],['4K',3840,2160,null],['Desktop zoom',1280,900,null]]){
      const page=await browser.newPage({viewport:{width,height}});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      for(const route of ['/index.html','/soups/index.html','/sous-vide/index.html','/sous-vide/index.html?dish=8','/recipe/index.html?id=6','/menu/index.html','/tourism/index.html']){
        await page.goto(base+route);
        const size=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth}));
        assert.ok(size.scroll<=size.width+1,name+' overflow '+route+': '+JSON.stringify(size));
        const bounds=await page.evaluate(()=>{
          const header=document.querySelector('body > header'), main=document.querySelector('body > main');
          if(!header||!main)return null;
          const content=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);
            return [r.left+parseFloat(s.paddingLeft)+parseFloat(s.borderLeftWidth),
                    r.right-parseFloat(s.paddingRight)-parseFloat(s.borderRightWidth)];};
          const h=content(header);
          const desktop=matchMedia('(min-width:1100px) and (hover:hover) and (pointer:fine)').matches;
          const gutter=parseFloat(getComputedStyle(main).paddingLeft);
          const viewport=document.documentElement.clientWidth;
          const inset=Math.max(gutter,(viewport-1240)/2+gutter);
          const m=desktop && document.body.classList.contains('wide-gallery')
            ? [inset,viewport-inset] : content(main);
          const intro=header.querySelector('.hero-subtitle');
          const introRect=intro?intro.getBoundingClientRect():null;
          return {h,m,wrap:intro?getComputedStyle(intro).whiteSpace:null,
            intro:introRect?[introRect.left,introRect.right]:null,
            hardBreaks:intro?intro.querySelectorAll('br').length:0};
        });
        if(bounds){
          assert.ok(Math.abs(bounds.h[0]-bounds.m[0])<=2 && Math.abs(bounds.h[1]-bounds.m[1])<=2,
            name+' header alignment '+route+': '+JSON.stringify(bounds));
          if(bounds.wrap){
            assert.equal(bounds.wrap,'normal',name+' intro wrapping');
            assert.equal(bounds.hardBreaks,0,name+' intro hard breaks');
            assert.ok(Math.abs(bounds.intro[0]-bounds.h[0])<=2 &&
              Math.abs(bounds.intro[1]-bounds.h[1])<=2,name+' intro width '+JSON.stringify(bounds));
          }
        }
        const heading=page.locator('body > header h1').first();
        if(await heading.count()){
          const style=await heading.evaluate(el=>({color:getComputedStyle(el).color,weight:getComputedStyle(el).fontWeight}));
          assert.equal(style.color,'rgb(23, 23, 23)',name+' header color '+route);
          assert.equal(style.weight,'400',name+' header weight '+route);
        }
        if(route==='/index.html' && columns===null){
          const gallery=await page.locator('#cards').boundingBox();
          assert.ok(gallery.width>=width-80,name+' gallery should span the window');
        }
        if(route==='/recipe/index.html?id=6'){
          const [categories, ingredients, nutrition, preparation] = await Promise.all(
            ['.recipe-category-bar','.recipe-ingredients-panel','.recipe-nutrition-panel','.recipe-preparation-panel']
              .map(selector=>page.locator(selector).boundingBox()));
          assert.ok(categories.y+categories.height<=ingredients.y+1,name+' categories above ingredients');
          if(columns===1){
            assert.ok(preparation.y+preparation.height<=nutrition.y+1,name+' phone section order');
          }else{
            assert.ok(Math.abs(ingredients.y-nutrition.y)<=1,name+' ingredients and nutrition in one row');
            assert.ok(ingredients.x+ingredients.width<nutrition.x,name+' nutrition to the right');
            assert.ok(preparation.y>=Math.max(ingredients.y+ingredients.height,nutrition.y+nutrition.height)-1,
              name+' preparation below both panels');
            assert.ok(Math.abs(preparation.x+preparation.width-nutrition.x-nutrition.width)<=1,
              name+' full-width preparation');
          }
          const toggle=page.locator('#categoryVisibility');
          await toggle.uncheck();
          assert.ok(await page.locator('.recipe-categories').isHidden(),name+' category toggle');
          await toggle.check();
        }
        if(route==='/recipe/index.html?id=6' && columns===null){
          const recipe=await page.locator('body.recipe-page>main').boundingBox();
          const support=await page.locator('.wadi-support').boundingBox();
          assert.ok(Math.abs(recipe.width-support.width)<=2,name+' recipe/donation width');
        }
        if(route==='/index.html'){
          const fonts=await page.evaluate(()=>[
            '#recipeSearchFilters label','#recipeSearchFilters select',
            '#recipeSearchFilters option','#dietButtons button'
          ].map(selector=>getComputedStyle(document.querySelector(selector)).fontSize));
          assert.ok(fonts.every(size=>size===fonts[3]),name+' search fonts: '+fonts.join(', '));
        }
        if(route==='/sous-vide/index.html'){
          await page.locator('.card').first().waitFor();
          const tracks=await page.locator('#grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
          if(columns!==null) assert.equal(tracks,columns,name+' columns');
          else {
            const grid=await page.locator('#grid').evaluate(el=>({
              width:el.getBoundingClientRect().width,
              gap:parseFloat(getComputedStyle(el).columnGap),
              min:19*parseFloat(getComputedStyle(document.documentElement).fontSize)
            }));
            assert.equal(tracks,Math.floor((grid.width+grid.gap)/(grid.min+grid.gap)),name+' dynamic columns');
            assert.ok(tracks>=3,name+' should use desktop width');
          }
          await page.locator('#q').fill('говядина су-вид');
          await page.locator('.card').first().waitFor();
        }
        if(route.includes('dish=8')){
          await page.locator('.sv-detail-layout .card').waitFor();
          const box=await page.locator('.sv-detail-layout .card').boundingBox();
          assert.ok(box.width>250,name+' detail width');
          if(columns===null){
            const support=await page.locator('.wadi-support').boundingBox();
            assert.ok(Math.abs(box.width-support.width)<=2,name+' sous-vide detail/donation width');
          }
        }
      }
      assert.deepEqual(errors,[],name+' script errors');
      await page.close();
      console.log(name+' — OK');
    }
    await checkMenu(browser,base);
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
