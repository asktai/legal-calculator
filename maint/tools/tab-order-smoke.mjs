import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:'new', args:['--no-sandbox'] });
const p = await b.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
// 手机
await p.setViewport({width:390,height:844});
await p.goto('http://127.0.0.1:4317/',{waitUntil:'networkidle2'});
await p.waitForSelector('.tabbar');
const mobile = await p.evaluate(()=>{
  const tabs=Array.from(document.querySelectorAll('.tabbar .tab'));
  const on=document.querySelector('.tabbar .tab.on');
  const s=getComputedStyle(document.querySelector('.tabbar'));
  return {order:tabs.map(x=>x.textContent.trim()),on:on?.textContent.trim(),barHeight:s.height,iconSize:getComputedStyle(on.querySelector('.g')).fontSize,labelSize:getComputedStyle(on).fontSize,overflow:document.documentElement.scrollWidth>window.innerWidth+1};
});
await p.screenshot({path:'output/tab-mobile.png'});
// 点报告验证高亮跟随
await p.evaluate(()=>Array.from(document.querySelectorAll('.tabbar .tab')).find(x=>x.textContent.includes('报告'))?.click());
await new Promise(r=>setTimeout(r,200));
const after = await p.evaluate(()=>document.querySelector('.tabbar .tab.on')?.textContent.trim());
// 桌面
await p.setViewport({width:1440,height:900});
await p.goto('http://127.0.0.1:4317/',{waitUntil:'networkidle2'});
await p.waitForSelector('.tabbar');
const desktop = await p.evaluate(()=>{
  const tabs=Array.from(document.querySelectorAll('.tabbar .tab'));
  const on=document.querySelector('.tabbar .tab.on');
  return {order:tabs.map(x=>x.textContent.trim()),on:on?.textContent.trim(),cols:getComputedStyle(document.querySelector('.tabbar')).gridTemplateColumns,overflow:document.documentElement.scrollWidth>window.innerWidth+1};
});
await p.screenshot({path:'output/tab-desktop.png'});
console.log(JSON.stringify({mobile,after,desktop,errs},null,2));
await b.close();
