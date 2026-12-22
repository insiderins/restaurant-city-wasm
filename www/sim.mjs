export const SAVE_VERSION=1;
export const GP_SCALE=10;
export const GOURMET_POINTS_PER_DISH=1;
export const GOURMET_POINTS_PER_DISH_LEVEL=0.2;
/* biaya kirim hadiah (GP) — konstanta asli SEND_GIFT di bundle @2067166 */
export const SEND_GIFT=5;
const directions=[[1,0],[-1,0],[0,1],[0,-1]];
const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const key=(x,y)=>x+','+y;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const VALID_ROLES=['cook','waiter','cleaner','rest'];
export const MESS_CLASSES=['BananaPeel','AppleCore','PizzaSlice','SodaCan'];
export const DRINK_APPLIANCES=new Set(['DrinksFridge','SodaDispenser','DrinksShelf','FestiveDrinksFridge','DrinksFridgeVday']);
const normalizeRole=role=>{
  const r=typeof role==='string'?role.trim().toLowerCase():'';
  if(r==='chef')return 'cook';
  if(r==='janitor')return 'cleaner';
  return r;
};
export function gourmetPointsFor(recipeLevel=1){const level=Math.max(1,Math.floor(Number(recipeLevel)||1));return GOURMET_POINTS_PER_DISH+GOURMET_POINTS_PER_DISH_LEVEL*(level-1);}
/* prop beranimasi (frames>=9) = kategori sendiri, 1 petak; allowlist disimpan
 * di www/furniture-panel.js (ANIM) dan dipakai lewat sim.state.items biasa. */
export const ANIM_PROPS=/^(?:[A-Za-z0-9_]+\.)?(FryingPanAnim|FishTankHugeAnim|ClawMachine0[12]|SlotmachineAsset2?_1237|SlotmachineAsset2_1240|WishingWellAsset_60|GiantCrystalAsset|RedPowerCore|GreenPowerCore|NuclearGlowAnim|VentPropeller|DoubleSaloonDoorAnim|HarvestAnim|ArcadeSnakeAsset01_457|ArcadeAssetBlue01|(White|Blue|Orange)Butterfly)$/;
export const kind=name=>{
  const n=String(name||'');
  if(ANIM_PROPS.test(n))return 'anim';
  if(/^chair/i.test(n))return 'chair';
  if(!/tablelamp|sidetable/i.test(n)&&(/table/i.test(n)||/^bench$/i.test(n)))return 'table';
  if(/stove|oven|grill/i.test(n))return 'stove';
  return 'decor';
};
// Harga furnitur: tabel harga asli TIDAK dikirim ke klien (lihat docs/AUDIT-GAP.md;
// "cost"/"buyCost"/"coinCost" nol kemunculan di bundle). Jadi harga di sini adalah
// model turunan yang eksplisit: basis per jenis x jumlah petak footprint.
// Tomat-tier analog di toko bahan memakai pola yang sama (harga skenario).
export const FURNITURE_PRICE={chair:60,table:90,stove:150,decor:40,anim:70};
/* Harga skin ruangan. Tabel harga asli tidak ada di klien (lihat catatan
 * furniture-panel.js), jadi ini model turunan yang dinyatakan terbuka:
 * dibeli sekali per kelas lalu seterusnya gratis. */
export const SKIN_PRICE={wall:120,floor:80,window:150};
const SKIN_DEFAULT={wall:'Wall13',floor:'FloorTile4',window:'WindowInside11'};
export function furniturePrice(name){
  const n=String(name||''), k=kind(n), m=n.match(/(\d+)x(\d+)/i);
  const tiles=m?Math.max(1,Math.min(16,Number(m[1])||1))*Math.max(1,Math.min(16,Number(m[2])||1)):1;
  return Math.round((FURNITURE_PRICE[k]||FURNITURE_PRICE.decor)*tiles);
}
export const MULTI_TILE_DIMS={
  FishTankSmall:[2,1],
  FishTankLarge:[3,1],
  FishTankHuge:[2,2],
  WaterFountain:[2,2],
  Fishpond:[2,2],
  GiantFestiveTree:[2,2],
  GiantPresent:[2,2],
  IceSculpture:[2,1],
  GiantSnowglobe:[2,2],
  Cannon:[2,1],
  CoralReefMermaidStatue:[2,1],
  StackOfLeaves:[2,1],
  ClawMachine:[2,2],
  PinballMachine:[2,1],
  GiantTV:[2,1],
  WishingWell:[2,2],
  EgyptianObelisk:[2,2],
  GingerbreadBed:[2,1],
  SnowMachine:[2,1],
  LargeOceanPainting:[2,1],
  ClassicFireplace:[2,1],
  ClassicWhiteFireplace:[2,1],
  DrinksShelf:[2,1],
  ClassicBookshelf:[2,1],
  ClassicWhiteBookshelf:[2,1],
  ClassicBlackBookshelf:[2,1],
  TreasureChest:[2,1],
  WeddingCake:[2,1],
  Tiger:[2,1],
  BasicMattressBedRed:[2,1],
  FanStatue:[2,1],
  LargeSheild:[1,2],
  ChestnutPicture:[1,2],
  FallWreath:[1,2],
  WindowInside17:[1,2],
  WindowInside18:[1,2],
  PirateFlag:[1,2],
  SwordsWallDecor:[1,2],
  ShojiFoldingScreen:[1,2],
  FoldingScreen2:[1,2],
  DragonDecor:[2,1],
  AirGeyser:[2,2],
  RomanticChocolateFountain:[2,2],
};
export const ENTERTAINMENT_ITEM_RE=/^(?:[A-Za-z0-9_]+\.)?(ClawMachine|PinballMachine|GiantTV|Arcade|WishingWell|WaterFountain|FishTank|Toilet)/i;
export function isDoorItem(name){
  const base=String(name||'').replace(/^.*\./,'');
  return !/outdoor/i.test(base)&&/door/i.test(base);
}
export function isWallItem(name){
  const base=String(name||'').replace(/^.*\./,'');
  if(!base||/^(wallpaper|wall13)$/i.test(base))return false;
  if(isDoorItem(base))return false;
  return /window|picture|painting|fireplace|clock|vent|wall|poster|mirror|^shelf/i.test(base)
    ||/^Award[A-Z]/.test(base)
    ||(/lamp$/i.test(base)&&!/tablelamp|floorlamp/i.test(base));
}
export function stoveMatCell(x,y,rot=0){
  const r=(((rot||0)%4)+4)%4;
  const flip=(r===1||r===2)?-1:1;
  return {x:x+(flip===1?1:0),y:y+(flip===-1?1:0)};
}
export function footprint(item){
  const raw=String(item?.name||'');
  const base=raw.replace(/^.*\./,'');
  const match=raw.match(/(\d+)x(\d+)/i);
  const dims=match?[Math.min(16,Number(match[1])),Math.min(16,Number(match[2]))]:(MULTI_TILE_DIMS[base]||[1,1]);
  const w=Math.max(1,dims[0]),h=Math.max(1,dims[1]);
  const cells=[];
  for(let x=0;x<w;x++)for(let y=0;y<h;y++){
    let dx=x,dy=y;
    for(let r=0;r<((item.rotation||0)%4+4)%4;r++)[dx,dy]=[-dy,dx];
    cells.push({x:item.x+dx,y:item.y+dy});
  }
  return cells;
}
export function defaultChallenges(){
  return [
    {id:'ch_serve',title:'Serve 10 Dishes',target:10,progress:0,rewardCoins:250,rewardGp:5,claimed:false,kind:'serve'},
    {id:'ch_coins',title:'Earn 500 Coins',target:500,progress:0,rewardCoins:300,rewardGp:8,claimed:false,kind:'coins'},
    {id:'ch_clean',title:'Clean 3 Messes',target:3,progress:0,rewardCoins:200,rewardGp:6,claimed:false,kind:'clean'},
    {id:'ch_cook',title:'Cook 8 Dishes',target:8,progress:0,rewardCoins:220,rewardGp:5,claimed:false,kind:'cook'},
    {id:'ch_delivery',title:'Complete 1 Delivery',target:1,progress:0,rewardCoins:400,rewardGp:10,claimed:false,kind:'delivery'},
  ];
}
export function newGame(){return {version:SAVE_VERSION,name:'My Restaurant',width:8,height:8,coins:1000,points:0,gpRaw:0,level:1,popularity:20,time:0,spawn:0.5,nextId:30,open:true,outsideAreaUnlocked:false,menu:['Tomato and Basil Soup'],recipes:{'Tomato and Basil Soup':2,'Garden Salad':2},ingredients:{Tomato:3,Salad:2,Egg:2},inventory:[],items:[{id:1,name:'Bench',x:1,y:3,rotation:0},{id:2,name:'WhiteTable1x1',x:2,y:3,rotation:0},{id:3,name:'Bench',x:3,y:3,rotation:0},{id:4,name:'Chair01',x:1,y:2,rotation:0},{id:5,name:'Chair01',x:2,y:2,rotation:0},{id:6,name:'Chair01',x:3,y:2,rotation:0},{id:7,name:'Chair01',x:2,y:4,rotation:1},{id:8,name:'WhiteTable1x1',x:2,y:6,rotation:0},{id:9,name:'Chair01',x:2,y:5,rotation:0},{id:10,name:'Chair01',x:3,y:6,rotation:1},{id:11,name:'Door7',x:0,y:4,rotation:0},{id:18,name:'Stove01',x:5,y:2,rotation:0},{id:19,name:'Stove01',x:5,y:4,rotation:0}],staff:[{id:20,name:'Akira',role:'cook',energy:100,stamina:100,x:6,y:2,path:[],job:null},{id:21,name:'Agustina',role:'waiter',energy:100,stamina:100,x:4,y:3,path:[],job:null},{id:22,name:'Insider',role:'cook',energy:100,stamina:100,x:6,y:4,path:[],job:null}],customers:[],mess:[],delivery:null,served:0,missed:0,stats:{cooked:0,earned:0},floor:'FloorTile4',wall:'Wall13',skin:{...SKIN_DEFAULT},skinOwned:Object.keys(SKIN_DEFAULT).map(k=>k+':'+SKIN_DEFAULT[k]),perks:{owned:[],active:[]},challenges:defaultChallenges()};}
export class Simulation{
 constructor(state=newGame(),options={}){
  this.state=state;
  if(!Number.isFinite(state.width)||state.width<1)state.width=8;
  if(!Array.isArray(state.items))state.items=[];
  if(!state.items.some(i=>i&&isDoorItem(i.name))){const dy=Math.min(4,Math.max(2,Math.floor((state.height||8)/2)));state.items.push({id:state.nextId++,name:'Door7',x:0,y:dy,rotation:0});}
  if(!Number.isFinite(state.height)||state.height<1)state.height=8;
  if(typeof state.outsideAreaUnlocked!=='boolean')state.outsideAreaUnlocked=false;
  if(!Number.isFinite(state.coins))state.coins=0;
  if(!Number.isFinite(state.level)||state.level<1)state.level=1;
  if(!Number.isFinite(state.popularity))state.popularity=20;
  if(!Number.isFinite(state.time))state.time=0;
  if(!Number.isFinite(state.spawn))state.spawn=0.5;
  if(!Number.isFinite(state.gpRaw))state.gpRaw=Math.max(0,Math.floor(Number(state.points)||0))*GP_SCALE;
  state.points=Math.floor(state.gpRaw/GP_SCALE);
  if(!state.recipes||typeof state.recipes!=='object')state.recipes={};
  const first=Object.keys(state.recipes)[0];
  if(!Array.isArray(state.menu))state.menu=first?[first]:[];
  state.menu=state.menu.filter(n=>typeof n==='string'&&Number(state.recipes[n])>0);
  if(!state.menu.length&&first)state.menu=[first];
  if(!state.ingredients||typeof state.ingredients!=='object')state.ingredients={};
  if(!Array.isArray(state.inventory))state.inventory=[];
  if(!Array.isArray(state.items))state.items=[];
  if(!Array.isArray(state.staff))state.staff=[];
  if(!Array.isArray(state.customers))state.customers=[];
  if(!Array.isArray(state.mess))state.mess=[];
  if(state.delivery===undefined)state.delivery=null;
  if(!state.stats||typeof state.stats!=='object')state.stats={cooked:0,earned:0};
  if(!Array.isArray(state.gifts))state.gifts=[];
  if(!state.perks||typeof state.perks!=='object')state.perks={owned:[],active:[]};
  if(!Array.isArray(state.perks.owned))state.perks.owned=[];
  if(!Array.isArray(state.perks.active))state.perks.active=[];
  if(!Array.isArray(state.challenges)||!state.challenges.length)state.challenges=defaultChallenges();
  for(const a of state.staff){
   const r=normalizeRole(a.role);
   a.role=VALID_ROLES.includes(r)?r:'waiter';
   const e=Number.isFinite(a.energy)?a.energy:Number.isFinite(a.stamina)?a.stamina:100;
   a.energy=clamp(e,0,100);
   a.stamina=a.energy;
   if(!Array.isArray(a.path))a.path=[];
   if(a.job===undefined)a.job=null;
   if(!Number.isInteger(a.x)||!Number.isInteger(a.y)||a.x<0||a.y<0||a.x>=state.width||a.y>=state.height){a.x=0;a.y=4;}
  }
  this.random=options.random||Math.random;
  this.levels=options.levels||[];
  this.events=[];
  this.acc=0;
  this.grid=null;
 }
 emit(type,data={}){this.events.push({type,time:this.state.time,...data});if(this.events.length>100)this.events.shift();}
 inside(x,y){return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<this.state.width&&y<this.state.height;}
 get door(){const items=this.state?.items;if(Array.isArray(items)){for(let i=items.length-1;i>=0;i--){if(isDoorItem(items[i].name))return {x:items[i].x,y:items[i].y};}}return {x:0,y:4};}
 invalidateGrid(){this.grid=null;}
 occupancyGrid(){if(!this.grid){this.grid=new Map();for(const item of this.state.items){if(isWallItem(item.name)||isDoorItem(item.name))continue;for(const p of footprint(item)){const k=key(p.x,p.y);if(!this.grid.has(k))this.grid.set(k,new Set());this.grid.get(k).add(item.id);}}}return this.grid;}
 occupied(x,y,except=null){const ids=this.occupancyGrid().get(key(x,y));return !!ids&&(except===null||ids.size>1||!ids.has(except));}
 walkable(x,y){return this.inside(x,y)&&!this.occupied(x,y);}
 neighbors(p){const result=new Map();for(const cell of p.name?footprint(p):[p])for(const [x,y] of directions){const v={x:cell.x+x,y:cell.y+y};if(this.walkable(v.x,v.y))result.set(key(v.x,v.y),v);}return [...result.values()];}
 stoveStandGoals(stove){const mat=stoveMatCell(stove.x,stove.y,stove.rotation);if(this.walkable(mat.x,mat.y))return [mat];return this.neighbors(stove);}
 path(start,goal){const w=this.state.width,h=this.state.height,n=w*h;if(!this.inside(start.x,start.y)||!this.inside(goal.x,goal.y))return null;const first=start.y*w+start.x,last=goal.y*w+goal.x;if(first===last)return [];if(this.occupied(goal.x,goal.y))return null;const blocked=new Uint8Array(n);for(const item of this.state.items){if(isWallItem(item.name)||isDoorItem(item.name))continue;for(const p of footprint(item))if(this.inside(p.x,p.y))blocked[p.y*w+p.x]=1;}const prev=new Int32Array(n);prev.fill(-1);const queue=new Int32Array(n);let head=0,tail=1;queue[0]=first;prev[first]=first;while(head<tail){const a=queue[head++];if(a===last){const out=[];let k=last;while(k!==first){out.push({x:k%w,y:Math.floor(k/w)});k=prev[k];}return out.reverse();}const x=a%w,y=Math.floor(a/w);for(const [dx,dy] of directions){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const b=ny*w+nx;if(blocked[b]||prev[b]!==-1)continue;prev[b]=a;queue[tail++]=b;}}return null;}
 route(actor,target,adjacent=false){const goals=adjacent?this.neighbors(target):[target];let best=null;for(const goal of goals){const p=this.path(actor,goal);if(p!==null&&(best===null||p.length<best.length))best=p;}if(best===null)return false;actor.path=best;return true;}
 move(actor){if(!actor.path?.length)return true;const next=actor.path.shift();actor.x=next.x;actor.y=next.y;return actor.path.length===0;}
 seats(){const items=this.state.items;return items.filter(c=>kind(c.name)==='chair').map(chair=>({chair,table:items.find(t=>kind(t.name)==='table'&&footprint(t).some(p=>distance(chair,p)===1))})).filter(s=>s.table);}
 spawnCustomer(){const s=this.state;const c={id:s.nextId,x:this.door.x,y:this.door.y,path:[],status:'enter',patience:35,timer:0,chair:null,table:null,recipe:this.pickRecipe(),claimed:null};for(const seat of this.seats()){if(s.customers.some(v=>v.chair===seat.chair.id&&v.status!=='leave'))continue;if(!this.route(c,seat.chair,true))continue;s.nextId++;c.chair=seat.chair.id;c.table=seat.table.id;s.customers.push(c);this.emit('customer_enter',{id:c.id,x:this.door.x,y:this.door.y});return c;}this.loseCustomer();return null;}
 loseCustomer(){this.state.missed++;this.state.popularity=clamp(this.state.popularity-0.5,0,50);}
 leave(c,success){if(!success)this.loseCustomer();c.status='leave';c.claimed=null;c.chair=null;c.table=null;if(!this.route(c,this.door))c.path=[];}
 rand(){const r=typeof this.random==='function'?Number(this.random()):Math.random();return Number.isFinite(r)?r:Math.random();}
 pay(c){const s=this.state;const baseReward=10+5*(s.recipes[c.recipe]||1);const hasDrink=s.items.some(i=>DRINK_APPLIANCES.has(i.name));const baseDrinkReward=hasDrink?Math.round(baseReward*1.15):baseReward;const reward=this.hasPerk('extra_tips')?Math.round(baseDrinkReward*1.2):baseDrinkReward;s.coins+=reward;s.stats.earned+=reward;s.served++;const popGain=this.hasPerk('pop_shield')?0.15*1.25:0.15;s.popularity=clamp(s.popularity+popGain,0,50);this.progressChallenge('serve',1);this.progressChallenge('coins',reward);const table=s.items.find(i=>i.id===c.table);const chair=s.items.find(i=>i.id===c.chair);this.emit('paid',{id:c.id,coins:reward,drinkBonus:hasDrink?reward-baseReward:0,x:table?table.x:c.x,y:table?table.y:c.y});
  const hasEntertainment=s.items.some(i=>ENTERTAINMENT_ITEM_RE.test(i.name||''));
  if(hasDrink||hasEntertainment){
   const tipCoins=(hasDrink?2:0)+(hasEntertainment?3:0);
   const tipPop=0.05;
   s.coins+=tipCoins;
   s.stats.earned+=tipCoins;
   s.popularity=clamp(s.popularity+tipPop,0,50);
   this.progressChallenge('coins',tipCoins);
   this.emit('tip',{id:c.id,coins:tipCoins,popularity:tipPop,drink:hasDrink,entertainment:hasEntertainment,x:table?table.x:c.x,y:table?table.y:c.y});
  }this.addGourmetPoints(gourmetPointsFor(c.recipe?this.recipeLevel(c.recipe):1),table?{x:table.x,y:table.y}:null);if(!Array.isArray(s.mess))s.mess=[];if(s.mess.length<6&&this.rand()<0.35){const candMap=new Map();const addCand=p=>{if(!p||!this.walkable(p.x,p.y))return;if(p.x===this.door.x&&p.y===this.door.y)return;if(s.mess.some(m=>m.x===p.x&&m.y===p.y))return;candMap.set(key(p.x,p.y),{x:p.x,y:p.y});};if(chair)for(const g of this.neighbors(chair))addCand(g);if(table)for(const g of this.neighbors(table))addCand(g);addCand({x:c.x,y:c.y});const cands=[...candMap.values()];if(cands.length){const spot=cands[Math.min(cands.length-1,Math.floor(this.rand()*cands.length))];const cls=MESS_CLASSES[Math.min(MESS_CLASSES.length-1,Math.floor(this.rand()*MESS_CLASSES.length))];const m={id:s.nextId++,cls,x:spot.x,y:spot.y};s.mess.push(m);this.emit('mess',{id:m.id,cls:m.cls,x:m.x,y:m.y});}}this.leave(c,true);}
 cleanMess(id){const s=this.state;if(!Array.isArray(s.mess))return false;const idx=s.mess.findIndex(m=>m.id===id);if(idx===-1)return false;const m=s.mess[idx];s.mess.splice(idx,1);for(const a of s.staff){if(a.job?.type==='clean'&&a.job.messId===id){a.job=null;a.path=[];}}s.popularity=clamp(s.popularity+0.3,0,50);this.addGourmetPoints(2,{x:m.x,y:m.y});this.progressChallenge('clean',1);this.emit('cleaned',{messId:m.id,cls:m.cls,x:m.x,y:m.y,manual:true});return true;}
 startDelivery(name,cost=0,durationSec=60,rewardCoins=0){const s=this.state;if(s.delivery)return {ok:false,reason:'delivery active'};const label=typeof name==='string'?name.trim().slice(0,64):'';if(!label)return {ok:false,reason:'nama kosong'};const c=Number(cost)||0,dur=Number(durationSec),rew=Number(rewardCoins)||0;if(!Number.isFinite(c)||c<0||!Number.isFinite(dur)||dur<=0||!Number.isFinite(rew)||rew<0)return {ok:false,reason:'parameter tidak sah'};if(s.coins<c)return {ok:false,reason:'koin kurang',coins:s.coins,need:c};s.coins-=c;s.delivery={name:label,total:dur,remaining:dur,rewardCoins:rew};this.emit('delivery_start',{name:label,cost:c,total:dur,rewardCoins:rew});return {ok:true,delivery:{...s.delivery},coins:s.coins};}
 cancelDelivery(){const s=this.state;if(!s.delivery)return false;const prev=s.delivery;s.delivery=null;this.emit('delivery_cancel',{name:prev.name});return true;}
 recipeLevel(name){return Math.max(1,Math.floor(Number(this.state.recipes[name])||1));}
 menuSlots(){const row=this.levels[this.state.level-1];return Math.max(1,Math.floor(Number(row?.[4])||1));}
 menuList(){const s=this.state;return (Array.isArray(s.menu)?s.menu:[]).filter(n=>Number(s.recipes?.[n])>0);}
 pickRecipe(){const s=this.state;const menu=this.menuList();if(!menu.length){const all=Object.keys(s.recipes||{});return all.length?all[0]:null;}const r=typeof this.random==='function'?Number(this.random()):Math.random();const i=Math.min(menu.length-1,Math.max(0,Math.floor((Number.isFinite(r)?r:Math.random())*menu.length)));return menu[i];}
 setMenu(name,on=true){const s=this.state;if(typeof name!=='string'||!name||!(Number(s.recipes?.[name])>0))return false;if(!Array.isArray(s.menu))s.menu=[];const at=s.menu.indexOf(name);if(on){if(at!==-1)return true;if(s.menu.length>=this.menuSlots())return false;s.menu.push(name);this.emit('menu',{name,on:true});return true;}if(at===-1)return true;if(s.menu.length<=1)return false;s.menu.splice(at,1);this.emit('menu',{name,on:false});return true;}
 getGourmetPoints(){return Math.floor(this.state.gpRaw/GP_SCALE);}
 addGourmetPoints(t,pos=null){const raw=Math.floor((Number(t)||0)*GP_SCALE+1e-9);if(raw<=0)return 0;const s=this.state;s.gpRaw+=raw;s.points=Math.floor(s.gpRaw/GP_SCALE);const delta=raw/GP_SCALE;this.emit('gp',{delta,points:s.points,x:Number.isFinite(pos?.x)?pos.x:null,y:Number.isFinite(pos?.y)?pos.y:null});return delta;}
 levelThreshold(level){const row=this.levels[Math.max(1,Math.floor(Number(level)||1))-1];return row?Number(row[1])||0:0;}
 levelInfo(){const s=this.state;const total=this.levels.length;const gp=this.getGourmetPoints();const next=s.level<total?this.levels[s.level]:null;const need=next?Number(next[1])||0:null;const current=this.levelThreshold(s.level);return {level:s.level,maxLevel:total,points:gp,current,next:need,progress:need===null?1:clamp((gp-current)/Math.max(1,need-current),0,1),remaining:need===null?0:Math.max(0,need-gp)};}
 checkLevelUp(){const s=this.state;const levels=this.levels;if(!levels.length)return null;const next=levels[s.level];if(!next)return null;const need=Number(next[1])||0;const gp=this.getGourmetPoints();if(gp<need)return null;s.level+=1;s.points=gp;const coinReward=Number(next[6])||0;if(coinReward>0)s.coins+=coinReward;const roomSize=String(next[5]||'');const [roomX,roomY]=roomSize.split('x').map(Number);let expanded=false;if(Number.isFinite(roomX)&&roomX>s.width){s.width=roomX;expanded=true;}if(Number.isFinite(roomY)&&roomY>s.height){s.height=roomY;expanded=true;}if(expanded){this.invalidateGrid();this.emit('expand',{width:s.width,height:s.height,cost:0,level:s.level,auto:true});}const payload={level:s.level,prevLevel:s.level-1,coinReward,roomSize,roomX:Number.isFinite(roomX)?roomX:null,roomY:Number.isFinite(roomY)?roomY:null,expanded,employees:Math.max(2,Number(next[3])||2),numDishes:Number(next[4])||1,points:gp,threshold:need};this.emit('level',payload);this.emit('levelup',payload);return payload;}
 levelUp(){return this.checkLevelUp();}
 updateCustomer(c,dt){if(c.status==='leave'){if(this.move(c)){c.remove=true;this.emit('customer_exit',{id:c.id,x:this.door.x,y:this.door.y});}return;}if(c.status==='enter'){if(this.move(c)){c.status=c.resumeStatus||'waiting';delete c.resumeStatus;if(c.status==='waiting')this.emit('order',{id:c.id});}}else if(c.status==='eating'){c.timer-=dt;if(c.timer<=0)this.pay(c);}else{c.patience-=dt;if(c.patience<=0)this.leave(c,false);}}
 updateStaff(a,dt){
  const s=this.state;
  const role=normalizeRole(a.role);
  if(VALID_ROLES.includes(role)&&a.role!==role)a.role=role;
  const baseEnergy=Number.isFinite(a.energy)?a.energy:Number.isFinite(a.stamina)?a.stamina:100;
  if(a.role==='rest'){a.energy=clamp(baseEnergy+dt*0.8,0,100);a.stamina=a.energy;a.job=null;a.path=[];return;}
  if(baseEnergy<=0){a.energy=0;a.stamina=0;a.job=null;a.path=[];return;}
  const staminaDrain=this.hasPerk('stamina_boost')?0.025*0.75:0.025;a.energy=clamp(baseEnergy-dt*staminaDrain,0,100);a.stamina=a.energy;
  if(a.job){
   if(a.job.type==='clean'){
    if(a.job.messId!=null&&(!Array.isArray(s.mess)||!s.mess.some(m=>m.id===a.job.messId))){a.job=null;a.path=[];return;}
    if(!this.move(a))return;
    a.job.timer-=dt;
    if(a.job.timer>0)return;
    if(a.job.messId!=null){
     const idx=s.mess.findIndex(m=>m.id===a.job.messId);
     if(idx!==-1){
      const m=s.mess[idx];
      s.mess.splice(idx,1);
      s.popularity=clamp(s.popularity+0.3,0,50);
      this.addGourmetPoints(2,a);
      this.progressChallenge('clean',1);this.emit('cleaned',{id:a.id,messId:m.id,cls:m.cls,x:m.x,y:m.y});
     }else{
      this.emit('cleaned',{id:a.id,x:a.x,y:a.y});
     }
    }else{
     this.emit('cleaned',{id:a.id,x:a.x,y:a.y});
    }
    a.job=null;return;
   }
   const c=s.customers.find(v=>v.id===a.job.customer);
   if(!c||c.status==='leave'||c.remove||(a.job.type==='cook'&&c.status!=='waiting')||(a.job.type==='serve'&&c.status!=='ready')){a.job=null;a.path=[];return;}
   if(!this.move(a))return;
   a.job.timer-=dt;if(a.job.timer>0)return;
   if(a.job.type==='cook'){c.status='ready';c.claimed=null;s.stats.cooked++;this.progressChallenge('cook',1);this.emit('cooked',{id:c.id});}
   else if(a.job.type==='serve'){c.status='eating';c.timer=3;c.claimed=null;this.emit('served',{id:c.id});}
   a.job=null;return;
  }
  if(a.role==='cleaner'){
   if(Array.isArray(s.mess)&&s.mess.length){
    const claimedMess=new Set(s.staff.filter(v=>v.id!==a.id&&v.job?.type==='clean'&&v.job.messId!=null).map(v=>v.job.messId));
    let bestMess=null,bestPath=null;
    for(const m of s.mess){
     if(claimedMess.has(m.id))continue;
     const goals=[];
     if(this.walkable(m.x,m.y))goals.push({x:m.x,y:m.y});
     for(const g of this.neighbors(m))goals.push(g);
     for(const g of goals){
      const p=this.path(a,g);
      if(p!==null&&(bestPath===null||p.length<bestPath.length)){bestMess=m;bestPath=p;}
     }
    }
    if(bestMess&&bestPath!==null){a.path=bestPath;a.job={type:'clean',messId:bestMess.id,timer:this.hasPerk('speed_clean')?2.5*0.65:2.5};return;}
   }
   const spots=[];
   for(const it of s.items){if(kind(it.name)==='table'||kind(it.name)==='chair')for(const g of this.neighbors(it))spots.push(g);}
   const uniq=new Map();for(const g of spots)uniq.set(key(g.x,g.y),g);
   let pool=[...uniq.values()].filter(g=>g.x!==a.x||g.y!==a.y);
   if(!pool.length){for(let y=0;y<s.height;y++)for(let x=0;x<s.width;x++)if(this.walkable(x,y)&&(x!==a.x||y!==a.y))pool.push({x,y});}
   if(pool.length){
    const r=typeof this.random==='function'?Number(this.random()):Math.random();
    const startIdx=Math.min(pool.length-1,Math.max(0,Math.floor((Number.isFinite(r)?r:Math.random())*pool.length)));
    for(let off=0;off<Math.min(pool.length,8);off++){
     const goal=pool[(startIdx+off)%pool.length];
     const p=this.path(a,goal);
     if(p!==null){a.path=p;a.job={type:'clean',timer:this.hasPerk('speed_clean')?3.5*0.65:3.5};break;}
    }
   }
   return;
  }
  const target=s.customers.find(c=>c.status===(a.role==='cook'?'waiting':'ready')&&!c.claimed);
  if(!target){
   if(a.role==='cook'){
    if(a.path&&a.path.length){this.move(a);return;}
    const stoves=s.items.filter(it=>kind(it.name)==='stove');
    const atStove=stoves.some(st=>this.stoveStandGoals(st).some(g=>g.x===a.x&&g.y===a.y));
    if(!atStove&&stoves.length){
     const taken=new Set();
     for(const v of s.staff){
      if(v.id===a.id||v.role!=='cook')continue;
      taken.add(key(v.x,v.y));
      if(v.path&&v.path.length){const end=v.path[v.path.length-1];taken.add(key(end.x,end.y));}
     }
     let bestPath=null;
     for(const st of stoves){
      for(const g of this.stoveStandGoals(st)){
       if(taken.has(key(g.x,g.y)))continue;
       const p=this.path(a,g);
       if(p!==null&&(bestPath===null||p.length<bestPath.length))bestPath=p;
      }
     }
     if(bestPath&&bestPath.length){a.path=bestPath;this.move(a);}
    }
   }
   return;
  }
  if(a.role==='cook'){
   const reserved=new Set(s.staff.filter(v=>v.id!==a.id&&v.job?.type==='cook').map(v=>v.job.stove));
   let best=null,bestPath=null;
   for(const stove of s.items){
    if(kind(stove.name)!=='stove'||reserved.has(stove.id))continue;
    for(const goal of this.stoveStandGoals(stove)){
     const p=this.path(a,goal);
     if(p!==null&&(bestPath===null||p.length<bestPath.length)){best=stove;bestPath=p;}
    }
   }
   if(!best)return;
   a.path=bestPath;a.job={type:'cook',customer:target.id,timer:this.hasPerk('fast_cook')?4*0.8:4,stove:best.id};target.claimed=a.id;
  }else if(a.role==='waiter'){
   const table=s.items.find(i=>i.id===target.table);
   const chair=s.items.find(i=>i.id===target.chair);
   if(!(table&&this.route(a,table,true))&&!(chair&&this.route(a,chair,true)))return;
   a.job={type:'serve',customer:target.id,timer:1};target.claimed=a.id;
  }
 }
 step(dt=0.25){if(!Number.isFinite(dt)||dt<=0)return;const s=this.state;s.time+=dt;if(Array.isArray(s.mess)&&s.mess.length>=2){s.popularity=clamp(s.popularity-0.008*s.mess.length*dt,0,50);}if(s.delivery){s.delivery.remaining-=dt;if(s.delivery.remaining<=0){const done=s.delivery;s.delivery=null;const rew=Number(done.rewardCoins)||0;if(rew>0){s.coins+=rew;s.stats.earned+=rew;}s.popularity=clamp(s.popularity+1,0,50);this.progressChallenge('delivery',1);this.emit('delivery_done',{name:done.name,rewardCoins:rew,popularity:s.popularity});}}if(s.open){s.spawn-=dt;if(s.spawn<=0){s.spawn=Math.max(3,12-s.popularity/5);this.spawnCustomer();}}for(const c of s.customers)this.updateCustomer(c,dt);for(const a of s.staff)this.updateStaff(a,dt);s.customers=s.customers.filter(c=>!c.remove);for(const c of s.customers){if(c.claimed&&!s.staff.some(a=>a.id===c.claimed&&a.job?.customer===c.id))c.claimed=null;}this.checkLevelUp();}
 tick(seconds){if(!Number.isFinite(seconds)||seconds<=0)return;this.acc+=clamp(seconds,0,5);while(this.acc>=0.25){this.step();this.acc-=0.25;}}
 validPosition(x,y,id=null,name=null,rotation=null){
  const old=this.state.items.find(i=>i.id===id)||this.state.inventory.find(i=>i.id===id);
  const item={x,y,name:name??old?.name??'',rotation:rotation??old?.rotation??0};
  const cells=footprint(item);
  if(isDoorItem(item.name)){
   return cells.every(p=>this.inside(p.x,p.y)&&(p.x===0||p.y===0)&&!this.occupied(p.x,p.y,id));
  }
  if(isWallItem(item.name)){
   if(!cells.every(p=>this.inside(p.x,p.y)&&(p.x===0||p.y===0)&&distance(p,this.door)>0))return false;
   return !this.state.items.some(other=>other.id!==id&&(isWallItem(other.name)||isDoorItem(other.name))&&footprint(other).some(op=>cells.some(p=>p.x===op.x&&p.y===op.y)));
  }
  if(!cells.every(p=>this.inside(p.x,p.y)&&distance(p,this.door)>0&&!this.occupied(p.x,p.y,id)))return false;
  if(kind(item.name)==='stove'){
   const mat=stoveMatCell(item.x,item.y,item.rotation);
   if(!this.inside(mat.x,mat.y)||this.occupied(mat.x,mat.y,id))return false;
   for(const other of this.state.items){
    if(other.id===id||kind(other.name)!=='stove')continue;
    const om=stoveMatCell(other.x,other.y,other.rotation);
    if(om.x===mat.x&&om.y===mat.y)return false;
   }
  }else{
   for(const other of this.state.items){
    if(other.id===id||kind(other.name)!=='stove')continue;
    const om=stoveMatCell(other.x,other.y,other.rotation);
    if(cells.some(p=>p.x===om.x&&p.y===om.y))return false;
   }
  }
  return true;
 }
 place(name,x,y,price=100){const s=this.state;if(typeof name!=='string'||!name||!this.validPosition(x,y,null,name,0)||!Number.isFinite(price)||price<0||s.coins<price)return false;s.coins-=price;s.items.push({id:s.nextId++,name,x,y,rotation:0});this.invalidateGrid();this.resetTraffic();return true;}
 // jual item (furnitur terpasang maupun di gudang) dengan harga dari pemanggil.
 // sim tetap murni: harga dihitung di luar (www/scenario-sell.js), di sini hanya
 // validasi + mutasi state + event, supaya bisa diuji di node tanpa DOM.
 sellItem(id,price=0){
  const s=this.state;if(!Number.isFinite(price)||price<0)return 0;
  let i=s.items.find(v=>v.id===id);
  if(i){s.items=s.items.filter(v=>v.id!==id);}else{i=s.inventory.find(v=>v.id===id);if(!i)return 0;s.inventory=s.inventory.filter(v=>v.id!==id);}
  s.coins+=price;this.invalidateGrid();this.resetTraffic();
  this.emit('sold',{id,name:i.name,price});return price;
 }
 // Beli furnitur: koin dipotong, item masuk GUDANG (state.inventory) di posisi
 // kosong pertama supaya pemain bisa menaruhnya lewat place.js (restoreItem).
 // Tidak langsung state.items agar pembelian tidak menutup jalur/meja pemain.
 buyFurniture(name,price=null){
  const s=this.state;
  name=typeof name==='string'?name.trim().slice(0,64):'';
  if(!name)return {ok:false,reason:'nama kosong'};
  const cost=price===null?furniturePrice(name):Number(price);
  if(!Number.isFinite(cost)||cost<0)return {ok:false,reason:'harga tidak sah'};
  if(s.coins<cost)return {ok:false,reason:'koin kurang'};
  let spot=null;
  for(let y=0;y<s.height&&!spot;y++)for(let x=0;x<s.width;x++){
    if(this.validPosition(x,y,null,name,0)){spot={x,y};break;}
  }
  if(!spot)return {ok:false,reason:'tidak ada ruang kosong'};
  s.coins-=cost;
  const item={id:s.nextId++,name,x:spot.x,y:spot.y,rotation:0};
  s.inventory.push(item);
  this.emit('furniture',{id:item.id,name,price:cost});
  return {ok:true,id:item.id,name,price:cost,coins:s.coins,placed:false,inventory:s.inventory.length};
 }
 // Ganti skin ruangan: potong koin SEKALI per kelas (skinOwned), lalu simpan
 // pilihan ke state.skin. Panel (www/room-skin.js) yang menukar kelas di base
 // scene, bukan menaruh item di lantai.
 /* Dompet bersama: dipakai Toko Taman (dekor outdoor) dan fitur lain yang tidak
  * menaruh barang di grid restoran. */
 spendCoins(amount){
  const s=this.state;
  if(!Number.isFinite(amount)||amount<0) return {ok:false,reason:'nominal tidak sah'};
  if(s.coins<amount) return {ok:false,reason:'koin kurang',coins:s.coins,need:amount};
  s.coins-=amount;
  this.emit('spend',{amount,coins:s.coins});
  return {ok:true,coins:s.coins,amount};
 }
 buySkin(role,cls){
  const s=this.state;
  role=typeof role==='string'?role.trim():'';
  cls=typeof cls==='string'?cls.trim().slice(0,64):'';
  if(!Object.prototype.hasOwnProperty.call(SKIN_PRICE,role)||!cls)return {ok:false,reason:'skin tidak sah'};
  if(!s.skin||typeof s.skin!=='object')s.skin={...SKIN_DEFAULT};
  if(!Array.isArray(s.skinOwned))s.skinOwned=[];
  const key=role+':'+cls, owned=s.skinOwned.indexOf(key)>=0;
  const cost=owned?0:SKIN_PRICE[role];
  if(!owned&&s.coins<cost)return {ok:false,reason:'koin kurang',price:cost};
  if(!owned){s.coins-=cost;s.skinOwned.push(key);}
  s.skin[role]=cls;
  this.emit('skin',{role,cls,price:cost});
  return {ok:true,role,cls,price:cost,owned,coins:s.coins,skin:{...s.skin}};
 }
 moveItem(id,x,y){const i=this.state.items.find(v=>v.id===id);if(!i||!this.validPosition(x,y,id))return false;i.x=x;i.y=y;this.invalidateGrid();this.resetTraffic();return true;}
 rotateItem(id){const i=this.state.items.find(v=>v.id===id);if(!i)return false;const rotation=(i.rotation+1)%4;if(!this.validPosition(i.x,i.y,id,i.name,rotation))return false;i.rotation=rotation;this.invalidateGrid();this.resetTraffic();return true;}
 storeItem(id){const s=this.state,i=s.items.find(v=>v.id===id);if(!i)return false;s.inventory.push({...i});s.items=s.items.filter(v=>v.id!==id);this.invalidateGrid();this.resetTraffic();return true;}
 restoreItem(id,x,y){const s=this.state,i=s.inventory.find(v=>v.id===id);if(!i||!this.validPosition(x,y,id,i.name,i.rotation))return false;s.inventory=s.inventory.filter(v=>v.id!==id);s.items.push({...i,x,y});this.invalidateGrid();this.resetTraffic();return true;}
 resetTraffic(){const s=this.state;const seats=new Map(this.seats().map(v=>[v.chair.id,v]));for(const a of s.staff){a.job=null;a.path=[];if(!this.walkable(a.x,a.y)){a.x=this.door.x;a.y=this.door.y;}}for(const c of s.customers){c.claimed=null;c.path=[];if(!this.walkable(c.x,c.y)){c.x=this.door.x;c.y=this.door.y;}if(c.status==='leave'){if(!this.route(c,this.door))c.remove=true;continue;}const seat=seats.get(c.chair);if(!seat||seat.table.id!==c.table){delete c.resumeStatus;this.leave(c,false);continue;}if(c.status==='enter'||distance(c,seat.chair)!==1){const resume=c.resumeStatus||(c.status==='enter'?'waiting':c.status);if(this.route(c,seat.chair,true)){c.status='enter';c.resumeStatus=resume;}else{delete c.resumeStatus;this.leave(c,false);}}}}
 staffLimit(){return Math.max(2,Number(this.levels[this.state.level-1]?.[3])||2);}
 hire(name,role='waiter',price=100){const s=this.state;name=typeof name==='string'?name.trim().slice(0,30):'';const norm=normalizeRole(role);if(!name||!VALID_ROLES.includes(norm)||!Number.isFinite(price)||price<0||s.coins<price||s.staff.length>=this.staffLimit())return false;s.coins-=price;const a={id:s.nextId++,name,role:norm,energy:100,stamina:100,x:this.door.x,y:this.door.y,path:[],job:null};s.staff.push(a);this.emit('hire',{id:a.id});return a;}
 fire(id){const s=this.state;if(s.staff.length<=1)return false;const a=s.staff.find(v=>v.id===id);if(!a)return false;for(const c of s.customers)if(c.claimed===id)c.claimed=null;s.staff=s.staff.filter(v=>v.id!==id);this.emit('fire',{id});return true;}
 setRole(id,role){const norm=normalizeRole(role);if(!VALID_ROLES.includes(norm))return false;const a=this.state.staff.find(v=>v.id===id);if(!a)return false;for(const c of this.state.customers)if(c.claimed===id)c.claimed=null;a.role=norm;a.job=null;a.path=[];return true;}
 feed(id,arg1,arg2){const a=this.state.staff.find(v=>v.id===id);if(!a)return false;const threeArgs=arg2!==undefined;const gain=threeArgs?Number(arg1):40;const cost=threeArgs?Number(arg2):(arg1===undefined?30:Number(arg1));if(!Number.isFinite(cost)||cost<0||!Number.isFinite(gain)||gain<0||this.state.coins<cost)return false;this.state.coins-=cost;const base=Number.isFinite(a.energy)?a.energy:Number.isFinite(a.stamina)?a.stamina:100;a.energy=clamp(base+gain,0,100);a.stamina=a.energy;return true;}
 // beli bahan dari toko bahan (WorldIngredientShopPopUp). sim tetap murni:
 // nama bahan tidak divalidasi ke tabel RRC.ING (itu urusan UI/data.js).
 buyIngredient(name,qty,unitPrice){
  const s=this.state;
  if(typeof name!=='string'||!name.trim())return false;
  if(!Number.isInteger(qty)||qty<=0)return false;
  if(!Number.isFinite(unitPrice)||unitPrice<0)return false;
  const cost=qty*unitPrice;if(!Number.isFinite(cost)||cost>s.coins)return false;
  s.coins-=cost;
  s.ingredients[name]=(Number(s.ingredients[name])||0)+qty;
  this.emit('ingredient',{name,qty,unitPrice,cost});
  return cost;
 }
 // Tukar bahan jadi Gourmet Points (WorldTradePanel). Sama seperti buyIngredient,
 // sim tidak tahu tier bahan — nilai GP per unit dihitung pemanggil dari RRC.ING.
 // Mengembalikan delta GP yang benar-benar masuk, 0 kalau ditolak.
 tradeIngredient(name,qty,gpPerUnit){
  const s=this.state;
  if(typeof name!=='string'||!name.trim())return 0;
  if(!Number.isInteger(qty)||qty<=0)return 0;
  if(!Number.isFinite(gpPerUnit)||gpPerUnit<=0)return 0;
  const have=Number(s.ingredients[name])||0;
  if(have<qty)return 0;
  const gp=Math.floor(qty*gpPerUnit*GP_SCALE+1e-9)/GP_SCALE;
  if(!(gp>0))return 0;
  s.ingredients[name]=have-qty;
  if(s.ingredients[name]===0)delete s.ingredients[name];
  const delta=this.addGourmetPoints(gp,null);
  this.emit('trade',{name,qty,gp:delta});
  return delta;
 }
 /* Kirim hadiah ke tetangga (WorldMailCoinBagPopUp/SendGift asli).
  * Biaya 5 GP = konstanta SEND_GIFT di bundle (@2067166), bukan karangan.
  * Hadiah = 1 unit bahan dari stok sendiri (tidak ada server teman di remake),
  * dicatat di state.gifts supaya bisa diperiksa headless. */
 sendGift(to,item){
  const s=this.state;
  if(typeof to!=='string'||!to.trim())return {ok:false,reason:'penerima kosong'};
  if(typeof item!=='string'||!item)return {ok:false,reason:'hadiah kosong'};
  const have=Number(s.ingredients[item])||0;
  if(have<1)return {ok:false,reason:'stok habis'};
  if(this.getGourmetPoints()<SEND_GIFT)return {ok:false,reason:'GP kurang (butuh '+SEND_GIFT+')'};
  s.gpRaw-=SEND_GIFT*GP_SCALE;
  s.points=Math.floor(s.gpRaw/GP_SCALE);
  s.ingredients[item]=have-1;
  if(s.ingredients[item]===0)delete s.ingredients[item];
  if(!Array.isArray(s.gifts))s.gifts=[];
  s.gifts.push({to:to.trim(),item,at:Date.now()});
  this.emit('gift',{to:to.trim(),item,points:s.points});
  return {ok:true,points:s.points,gifts:s.gifts.length};
 }
 unlockRecipe(name,ingredients){const s=this.state;if(!name||s.recipes[name]>=10||!Array.isArray(ingredients)||!ingredients.length)return false;const need=new Map();for(const pair of ingredients){if(!Array.isArray(pair)||typeof pair[0]!=='string'||!Number.isInteger(pair[1])||pair[1]<=0)return false;need.set(pair[0],(need.get(pair[0])||0)+pair[1]);}for(const [n,q] of need)if((s.ingredients[n]||0)<q)return false;for(const [n,q] of need)s.ingredients[n]-=q;s.recipes[name]=(s.recipes[name]||0)+1;return true;}
 hasPerk(id){
  return Array.isArray(this.state.perks?.active)&&this.state.perks.active.includes(id);
 }
 progressChallenge(kind,amount=1){
  const s=this.state;
  const inc=Number(amount)||0;
  if(!(inc>0)||!Array.isArray(s.challenges))return;
  for(const ch of s.challenges){
   if(!ch||ch.claimed||ch.kind!==kind)continue;
   const tgt=Math.max(1,Number(ch.target)||1);
   const cur=Number(ch.progress)||0;
   if(cur<tgt)ch.progress=Math.min(tgt,cur+inc);
  }
 }
 unlockPerk(id,cost=0){
  const s=this.state;
  if(typeof id!=='string'||!id.trim())return {ok:false,reason:'id tidak sah'};
  const pid=id.trim();
  const c=Number(cost)||0;
  if(!Number.isFinite(c)||c<0)return {ok:false,reason:'biaya tidak sah'};
  if(!s.perks||typeof s.perks!=='object')s.perks={owned:[],active:[]};
  if(!Array.isArray(s.perks.owned))s.perks.owned=[];
  if(!Array.isArray(s.perks.active))s.perks.active=[];
  if(s.perks.owned.includes(pid))return {ok:false,reason:'already owned',id:pid,owned:true,active:s.perks.active.includes(pid),coins:s.coins};
  if(s.coins<c)return {ok:false,reason:'koin kurang',coins:s.coins,need:c};
  s.coins-=c;
  s.perks.owned.push(pid);
  if(!s.perks.active.includes(pid))s.perks.active.push(pid);
  this.emit('perk_unlock',{id:pid,cost:c,coins:s.coins});
  return {ok:true,id:pid,cost:c,coins:s.coins,owned:true,active:true};
 }
 togglePerk(id){
  const s=this.state;
  if(typeof id!=='string'||!id.trim())return {ok:false,reason:'id tidak sah'};
  const pid=id.trim();
  if(!s.perks||!Array.isArray(s.perks.owned)||!s.perks.owned.includes(pid))return {ok:false,reason:'not owned',id:pid};
  if(!Array.isArray(s.perks.active))s.perks.active=[];
  const idx=s.perks.active.indexOf(pid);
  let active;
  if(idx!==-1){s.perks.active.splice(idx,1);active=false;}
  else{s.perks.active.push(pid);active=true;}
  this.emit('perk_toggle',{id:pid,active});
  return {ok:true,id:pid,active};
 }
 claimChallenge(id){
  const s=this.state;
  if(typeof id!=='string'||!id.trim())return {ok:false,reason:'id tidak sah'};
  if(!Array.isArray(s.challenges))return {ok:false,reason:'no challenges'};
  const ch=s.challenges.find(v=>v&&v.id===id.trim());
  if(!ch)return {ok:false,reason:'not found'};
  if(ch.claimed)return {ok:false,reason:'already claimed'};
  const tgt=Math.max(1,Number(ch.target)||1);
  if((Number(ch.progress)||0)<tgt)return {ok:false,reason:'incomplete',progress:ch.progress,target:tgt};
  ch.claimed=true;
  const rc=Number(ch.rewardCoins)||0;
  const rg=Number(ch.rewardGp)||0;
  if(rc>0){s.coins+=rc;s.stats.earned+=rc;}
  if(rg>0)this.addGourmetPoints(rg,null);
  this.emit('challenge_claim',{id:ch.id,title:ch.title,rewardCoins:rc,rewardGp:rg,coins:s.coins,points:s.points});
  return {ok:true,id:ch.id,rewardCoins:rc,rewardGp:rg,coins:s.coins,points:s.points};
 }
 nextExpansion(){
  const s=this.state;
  const w=Number(s.width)||8,h=Number(s.height)||8;
  const tiers=[{w:9,h:9,level:2,cost:500},{w:10,h:10,level:4,cost:1000},{w:12,h:12,level:6,cost:2000},{w:14,h:14,level:8,cost:3500},{w:16,h:16,level:10,cost:5000},{w:18,h:18,level:12,cost:8000}];
  return tiers.find(t=>w<t.w||h<t.h)||null;
 }
 outsideAreaInfo(){
  const s=this.state;
  return {unlocked:!!s.outsideAreaUnlocked,needLevel:5,cost:2000,level:Number(s.level)||1,coins:Number(s.coins)||0};
 }
 buyOutsideArea(){
  const s=this.state;
  if(s.outsideAreaUnlocked)return {ok:false,reason:'already_unlocked'};
  const needLevel=5,cost=2000;
  if((Number(s.level)||1)<needLevel)return {ok:false,reason:'level_too_low',needLevel};
  if((Number(s.coins)||0)<cost)return {ok:false,reason:'koin kurang',need:cost,coins:s.coins};
  s.coins-=cost;
  s.outsideAreaUnlocked=true;
  s.popularity=clamp((Number(s.popularity)||20)+2,0,50);
  this.emit('outside_area',{unlocked:true,cost,coins:s.coins});
  return {ok:true,unlocked:true,cost,coins:s.coins};
 }
 expandRestaurant(){
  const s=this.state;
  const next=this.nextExpansion();
  if(!next)return {ok:false,reason:'max_size'};
  if((Number(s.level)||1)<next.level)return {ok:false,reason:'level_too_low',needLevel:next.level};
  if((Number(s.coins)||0)<next.cost)return {ok:false,reason:'koin kurang',need:next.cost,coins:s.coins};
  s.coins-=next.cost;
  s.width=next.w;
  s.height=next.h;
  this.emit('expand',{width:s.width,height:s.height,cost:next.cost,coins:s.coins});
  return {ok:true,width:s.width,height:s.height,cost:next.cost,coins:s.coins};
 }
 visitFriend(friendId,friendName){
  const s=this.state;
  const fid=String(friendId||friendName||'').trim();
  if(!fid)return {ok:false,reason:'invalid friend'};
  if(!s.visitedFriends||typeof s.visitedFriends!=='object')s.visitedFriends={};
  const today=new Date().toISOString().slice(0,10);
  if(s.visitedFriends[fid]===today)return {ok:false,reason:'already_visited',friend:friendName||fid};
  s.visitedFriends[fid]=today;
  const bonusCoins=50;
  s.coins=(Number(s.coins)||0)+bonusCoins;
  s.stats.earned=(Number(s.stats?.earned)||0)+bonusCoins;
  const pool=['Tomato','Salad','Egg','Apple','Cheese','Butter','Carrot','Chicken','Pasta','Rice'];
  const ing=pool[Math.floor(Math.random()*pool.length)];
  s.ingredients[ing]=(Number(s.ingredients[ing])||0)+1;
  this.emit('visit_friend',{id:fid,name:friendName||fid,coins:bonusCoins,ingredient:ing});
  return {ok:true,id:fid,name:friendName||fid,coins:bonusCoins,ingredient:ing};
 }
 serialize(){return JSON.stringify(this.state);}
 static load(raw,options={}){if(!raw)return new Simulation(newGame(),options);const s=JSON.parse(raw);if(s.version!==SAVE_VERSION||!Array.isArray(s.items)||!Array.isArray(s.staff))throw Error('Unsupported save');return new Simulation(s,options);}
}
