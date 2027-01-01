import {preview} from 'vite';
import {writeFile,unlink} from 'node:fs/promises';
import {cli} from '../../../../scripts/local-browser.mjs';
import {dirname,resolve} from 'node:path';

const inspect = async page => {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.name));
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const state=await page.locator('#data').evaluate(el=>JSON.parse(el.textContent));
  await page.setViewportSize({width:1440,height:900});
  check(await page.locator('#pages button').count()===207,'缺失定稿');
  const matches=async id=>await page.locator('#pages [aria-current=true]').getAttribute('data-key')===id;
  check(await matches('H-03'),'教师首页定位');
  await page.locator('#q').fill('7-19');
  await page.locator('#pages [data-key="7-19"]').click();
  check((await page.locator('#context').innerText()).includes('教师端'),'7-19 身份');
  await page.locator('#clear').click();
  await page.locator('#category').selectOption('more');
  check(await page.locator('#pages button').count()===98,'缺失扩展项');
  await page.locator('#category').selectOption('design');
  await page.locator('#group').selectOption('PC03-B');
  await page.locator('#pages [data-key="H-01"]').click();
  await page.locator('[data-theme="光序"]').click();
  await page.locator('#size').selectOption('1280×720');
  await page.locator('#mode').selectOption('past');
  await page.reload();
  check(await matches('H-01')&&await page.locator('#size').inputValue()==='1280×720'&&
    await page.locator('[data-theme="光序"]').getAttribute('aria-pressed')==='true'&&
    await page.locator('#mode').inputValue()==='past','刷新后未定位');
  await page.locator('#next').click();
  check(await matches('H-02'),'翻页失效');
  await page.locator('#prev').click();
  check(await matches('H-01'),'上页失效');
  await page.locator('#clear').click();
  await page.locator('#pages [data-key="8-07"]').click();
  check(await page.locator('#mode option[value="past"]').isDisabled(),'8-07 误用前组实拍');
  const summary=await page.evaluate(async()=>{
    const all=new Map(),images=[];
    const {refs,views}=JSON.parse(document.querySelector('#data').textContent);
    function add(path,size){
      if(!path)return;
      if(all.has(path))throw Error('路径重复 '+path);
      all.set(path,size);
      images.push(path);
    }
    Object.values(refs).forEach(r=>add(r.path,r.size));
    for(const v of views){
      for(const [size,pair] of Object.entries(v.shots)){
        for(const item of Object.values(pair)){
          add(item.old,size);add(item.new,size);
        }
      }
    }
    const decode=async()=>{
      while(images.length){
        const path=images.pop();
        const img=new Image();
        img.src=path;
        try{await img.decode()}catch{throw Error('无法解码 '+path)}
        if(img.naturalWidth+'×'+img.naturalHeight!==all.get(path))throw Error('视口错误 '+path);
      }
    };
    await Promise.all([decode(),decode(),decode(),decode()]);
    return all.size;
  });
  check(state.draft||summary===2305,'原图或实拍数量不符');
  await page.locator('#pages [data-key="H-03"]').click();
  for(const width of [390,1024,1440,1920]){
    await page.setViewportSize({width,height:900});
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'页面横向超出 '+width);
  }
  await page.setViewportSize({width:1440,height:900});
  await page.locator('#category').selectOption('design');
  await page.locator('#pages [data-key="H-03"]').click();
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,img=>img.decode()))});
  await page.screenshot({path:'output/playwright/pc-restoration/PC08-A/gallery-preview.png',animations:'disabled'});
  check(!errors.length,'页面脚本异常');
  return (state.draft?'局部预览':'最终图册')+' · 207 张原稿、98 个扩展条目，'+summary+' 个文件解码和尺寸通过。已核对身份、翻页、切换、刷新定位和四档宽度。';
};

process.env.npm_execpath??=resolve(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js');
const folder='output/playwright/pc-restoration/PC08-A';
const draft=process.argv.includes('--draft');
const server=await preview({configFile:false,build:{outDir:folder},preview:{port:0,host:'127.0.0.1'}});
try{
  await cli('open','http://127.0.0.1:'+server.httpServer.address().port+'/'+(draft?'gallery-draft.html':'index.html'),'--browser=chrome');
  const probe=folder+'/gallery-probe-'+process.pid+'.js';
  await writeFile(probe,inspect.toString(),{flag:'wx'});
  try{
    console.log((await cli('run-code','--filename='+probe)).split('### Result')[1].split('###')[0]);
  }finally{await unlink(probe)}
}finally{
  try{await cli('close')}finally{await server.close()}
}
