import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const id='00000000-0000-4000-8000-000000000001';
const assignment={id,reference:'1122',createdAt:Date.now()/1000,expiresAt:Date.now()/1000+604800,closed:false,recipe:{topic:'algebra',mode:'practice',player:'standard',count:10,levelMin:1,levelMax:5,minutes:30,blueprint:'dashboard-test'},students:[{id:'child',number:1,activeSeconds:180,answered:1,correct:1,answers:[{index:1,correct:true,checks:1}],completedAt:null}]};
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/exercises'){res.writeHead(200,{'Content-Type':'text/html'});res.end(await readFile('assignments-portal/static/index.html'));return;}
 if(pathname==='/api/assignments'){res.end(JSON.stringify({assignments:[]}));return;}
 if(pathname==='/api/config'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({lifetimeDays:7}));return;}
 if(pathname===`/api/assignments/${id}/manage`){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(assignment));return;}
 const base=path.resolve(pathname.startsWith('/assets/')||/^\/(?:manage|a)\//.test(pathname)?'assignments-portal/static':'dist');
 let relative=/^\/(?:manage|a)\//.test(pathname)?'index.html':pathname.startsWith('/assets/')?pathname.slice(8):pathname.slice(1);
 let file=path.resolve(base,relative||'index.html');if(!file.startsWith(base+path.sep)&&file!==base)throw Error('Invalid path');if((await stat(file)).isDirectory())file=path.join(file,'index.html');
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(await readFile(file));
}catch{res.writeHead(404);res.end('Missing fixture');}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`;
const b=await chromium.launch({headless:true,...(process.env.PROOF_CHROMIUM?{executablePath:process.env.PROOF_CHROMIUM}:{})});

try {
 for(const width of [390,1280]){
  const page=await b.newPage({viewport:{width,height:850}});
  page.setDefaultTimeout(4500);
  let active=false,deleted=false;
  await page.route('**/api/assignments/moderator/session',r=>r.fulfill({json:{moderator:active}}));
  await page.route('**/api/assignments/moderator/'+id,r=>{
   assert.equal(r.request().method(),'DELETE');
   assert.deepEqual(r.request().postDataJSON(),{reference:'1122',confirm:'delete'});
   deleted=true;return r.fulfill({status:204});
  });
  await page.goto(origin+'/manage/'+id);
  await page.locator('.dashboard-topic').waitFor();
  assert(await page.locator('#delete-assignment').isHidden());
  active=true;
  await page.reload();
  await page.locator('.dashboard-topic #delete-assignment').click();
  const field=page.locator('#delete-word'),confirm=page.locator('#confirm-button');
  for(const value of ['','DELETE','delete ']){await field.fill(value);assert(await confirm.isDisabled())}
  await field.fill('delete');assert(await confirm.isEnabled());
  await page.getByText('Cancel',{exact:true}).click();assert(!deleted);
  await page.locator('#delete-assignment').click();assert(await confirm.isDisabled());
  await field.fill('delete');await confirm.click();
  await page.waitForURL(origin+'/exercises');assert(deleted);
  await page.route('**/api/assignments/moderator/logout',r=>{
   assert.equal(r.request().method(),'POST');active=false;return r.fulfill({status:204});
  });
  const avatar=page.getByRole('button',{name:'Log out as moderator'});
  await avatar.click();
  assert.equal(await avatar.textContent(),'M');
  assert(await field.isHidden());
  await page.getByText('Cancel',{exact:true}).click();assert(active);
  await avatar.click();
  await page.getByRole('button',{name:'Log out',exact:true}).click();
  await page.getByRole('button',{name:'Moderator',exact:true}).waitFor();
  assert(!active);console.log(width,'passed');
  await page.close();
 }
} finally {await b.close();server.close()}
