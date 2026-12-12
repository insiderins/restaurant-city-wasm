const {chromium}=require('/usr/local/lib/node_modules/playwright');
(async()=>{
 const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,timeout:10000,args:['--disable-background-networking','--no-sandbox','--disable-gpu']});
 try{
 const page=await b.newPage({viewport:{width:1200,height:960}});
 page.setDefaultTimeout(5000);
 const errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{if(!r.request().url().startsWith('http://127.0.0.1:8972/')){external.push(r.request().url());return r.abort()}return r.continue()});
 await page.goto('http://127.0.0.1:8972/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.RC?.assets?.cache.size>=4);
 const result=await page.evaluate(async()=>{const E=RC.assets;const tested=[];for(const [name,frame] of [['Chair01',0],['Chair01',3],['WhiteTable1x1',0],['Stove01',0]]){const a=await E.sprite('indoor_asset',name,frame);const d=a.canvas.getContext('2d').getImageData(0,0,a.canvas.width,a.canvas.height).data;let pixels=0;for(let i=3;i<d.length;i+=4)if(d[i])pixels++;tested.push({name,frame,pixels})}return {sprites:tested,stats:E.stats(),performance:RC.performance}});
 await page.screenshot({path:'remake/docs/game-desktop.png'});
 await page.click('[data-panel=recipes]');
 const recipes=await page.locator('#panelbody .entry').count();
 await page.click('#dismiss');await page.click('#save');
 const saved=await page.evaluate(()=>!!localStorage.getItem('restaurant-city-remake.v1'));
 console.log(JSON.stringify({result,recipes,saved,external,errors}));
 if(errors.length||external.length||!saved||recipes!==107||result.sprites.some(s=>!s.pixels))process.exitCode=1;
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exit(1)});
