import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:'new', args:['--no-sandbox'] });
const p = await b.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.setViewport({width:390,height:844,deviceScaleFactor:1});
await p.goto('http://127.0.0.1:4317/',{waitUntil:'networkidle2'});
await p.waitForSelector('.hub');
const first = await p.evaluate(()=>({
  brand:document.querySelector('.hub-brand h1')?.textContent.trim(),
  sub:document.querySelector('.hub-brand p')?.textContent.trim(),
  ver:document.querySelector('.hub-ver')?.textContent.trim(),
  auth:!!document.querySelector('.hub .auth-btn-primary'),
  search:!!document.querySelector('.hub-search-input'),
  report:document.querySelector('.hub-report')?.textContent.trim(),
  groups:document.querySelectorAll('.hub-group').length,
  openGroups:document.querySelectorAll('.hub-group-head[aria-expanded="true"]').length,
  items:document.querySelectorAll('.hub-item').length,
  topbarAuth:!!document.querySelector('.topright .auth-bar'),
  tabs:Array.from(document.querySelectorAll('.tabbar .tab')).map(x=>x.textContent.trim()),
  hero:!!document.querySelector('.pc-hero'),
  overflow:document.documentElement.scrollWidth>window.innerWidth+1,
}));
await p.screenshot({path:'output/hub-first.png'});
// 搜索
await p.evaluate(()=>{const i=document.querySelector('.hub-search-input');i.value='违约金';i.dispatchEvent(new Event('input',{bubbles:true}));});
await new Promise(r=>setTimeout(r,250));
const search = await p.evaluate(()=>({head:document.querySelector('.hub-results-head')?.textContent.trim(),items:document.querySelectorAll('.hub-results .hub-item').length}));
// 点分类树里第一项进详情
await p.evaluate(()=>{const i=document.querySelector('.hub-search-input');i.value='';i.dispatchEvent(new Event('input',{bubbles:true}));});
await new Promise(r=>setTimeout(r,200));
await p.evaluate(()=>document.querySelector('.hub-item')?.click());
await new Promise(r=>setTimeout(r,350));
const detail = await p.evaluate(()=>({view:(document.querySelector('.app-view')?.textContent||'').slice(0,60),hasCalc:!!document.querySelector('.calc-field')||!!document.querySelector('input')}));
// 回算页验证下方块仍在
await p.evaluate(()=>Array.from(document.querySelectorAll('.tabbar .tab')).find(x=>x.textContent.includes('算'))?.click());
await new Promise(r=>setTimeout(r,250));
const below = await p.evaluate(()=>({about:(document.querySelector('.main-inner')?.textContent||'').includes('关于'),amount:!!document.querySelector('.hub-amount-wrap .amount-bar'),sect:document.querySelectorAll('.promo-sect').length}));
console.log(JSON.stringify({first,search,detail,below,errs},null,2));
await b.close();
