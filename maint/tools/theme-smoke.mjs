import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:'new', args:['--no-sandbox'] });
const p = await b.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.setViewport({width:390,height:844});
await p.goto('http://127.0.0.1:4317/',{waitUntil:'networkidle2'});
await p.waitForSelector('.hub');
const themes=[['teal','黛青'],['violet','靛蓝'],['crimson','赭石'],['gold','墨夜']];
const out=[];
for (const [key,name] of themes){
  await p.evaluate((k)=>{ document.documentElement.removeAttribute('data-theme'); if(k!=='teal') document.documentElement.setAttribute('data-theme',k); }, key);
  await new Promise(r=>setTimeout(r,150));
  const info=await p.evaluate(()=>{
    const cs=getComputedStyle(document.documentElement);
    const seal=document.querySelector('.hub-seal');
    return {
      bg:cs.getPropertyValue('--bg').trim(),
      primary:cs.getPropertyValue('--primary').trim(),
      gold:cs.getPropertyValue('--gold').trim(),
      roseBg:cs.getPropertyValue('--rose-bg').trim(),
      sealBg:seal?getComputedStyle(seal).backgroundImage.slice(0,60):'',
      textColor:getComputedStyle(document.querySelector('.hub-brand h1')).color,
      overflow:document.documentElement.scrollWidth>window.innerWidth+1,
    };
  });
  out.push({name,key,...info});
  await p.screenshot({path:`output/theme-${key}.png`});
}
// 切换器实际点击验证
await p.evaluate(()=>document.querySelector('.theme-handle')?.click());
await new Promise(r=>setTimeout(r,120));
const menu=await p.evaluate(()=>Array.from(document.querySelectorAll('.theme-popover button')).map(x=>x.textContent.trim()));
console.log(JSON.stringify({themes:out,menu,errs},null,2));
await b.close();
