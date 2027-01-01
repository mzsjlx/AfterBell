import {preview} from 'vite';
import {copyFile,writeFile,unlink} from 'node:fs/promises';
import {cli} from '../../../../scripts/local-browser.mjs';
import {resolve,dirname} from 'node:path';

const dir='output/playwright/pc-restoration/PC08-B';
const probe=async page=>{
 const errors=[];
 page.on('pageerror',e=>errors.push(e.name));
 const size=[7,7,6,5], names=['晴日课堂','光序课堂','作业','安卓'];
 for(const width of [1440,1024,390]){
   await page.setViewportSize({width,height:980});
   for(const [i,name] of names.entries()){
     await page.getByRole('button',{name,exact:true}).click();
     const ok=await page.evaluate(async n=>{
       await document.fonts.ready;
       const imgs=[...document.images];
       await Promise.all(imgs.map(img=>img.decode()));
       return imgs.length===n&&imgs.every(img=>img.naturalWidth>=360)&&document.documentElement.scrollWidth<=innerWidth;
     },size[i]);
     if(!ok)throw Error(name+' 尺寸或图片错误 '+width);
     if(width===1440)await page.screenshot({path:'output/playwright/pc-restoration/PC08-B/'+['sunny','opal','paper','avd'][i]+'-board.png',fullPage:true,animations:'disabled'});
   }
 }
 if(errors.length)throw Error(errors.join(','));
 return '4 个分组、25 张截图、1440/1024/390 三档布局已核对';
};
process.env.npm_execpath??=resolve(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js');
await copyFile('docs/desktop/restoration/PC08-B/gallery.html',dir+'/index.html');
const server=await preview({configFile:false,build:{outDir:dir},preview:{host:'127.0.0.1',port:0}});
try{
 await cli('open','http://127.0.0.1:'+server.httpServer.address().port+'/','--browser=chrome');
 const temp=dir+'/verify-'+process.pid+'.js';
 await writeFile(temp,probe.toString(),{flag:'wx'});
 try{console.log((await cli('run-code','--filename='+temp)).split('### Result')[1].split('###')[0]);}
 finally{await unlink(temp)}
}finally{try{await cli('close')}finally{await server.close()}}