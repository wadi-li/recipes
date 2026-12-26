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
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
