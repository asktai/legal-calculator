import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:'new', args:['--no-sandbox'] });
const p = await b.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.setViewport({width:390,height:844});
await p.goto('http://127.0.0.1:4317/',{waitUntil:'networkidle2'});
await p.waitForSelector('.tabbar');
// 关于页：更多浮层 → 关于
await p.evaluate(()=>document.querySelector('.more-btn')?.click());
await new Promise(r=>setTimeout(r,150));
await p.evaluate(()=>Array.from(document.querySelectorAll('.more-menu button')).find(x=>x.textContent.includes('关于'))?.click());
await new Promise(r=>setTimeout(r,300));
const about = await p.evaluate(()=>{
  const heads=Array.from(document.querySelectorAll('.pc-about .pc-subhead')).map(x=>x.textContent.trim());
  return {heads, shareLabel:document.querySelector('.pc-about .share-bar-label')?.textContent.trim(), qr:document.querySelectorAll('.pc-about .promo-qr-box').length, more:!!document.querySelector('.about-more-works'), overflow:document.documentElement.scrollWidth>window.innerWidth+1};
});
await p.screenshot({path:'output/about-order.png'});
// 算页分享标题应保持默认
await p.evaluate(()=>Array.from(document.querySelectorAll('.tabbar .tab')).find(x=>x.textContent.includes('算'))?.click());
await new Promise(r=>setTimeout(r,200));
const calc = await p.evaluate(()=>({shareLabel:document.querySelector('.share-bar-label')?.textContent.trim(), hub:!!document.querySelector('.hub')}));
console.log(JSON.stringify({about,calc,errs},null,2));
await b.close();
