import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../dist/app.js';
import { seedPeople } from '../scripts/local-fixtures.mjs';
import { withAccountDatabase } from '../../../tests/online/fixture.mjs';

const origin = 'https://pilot.example';
const consent = { consent:true, trialVersion:'trial-v2' };

test('P11 手机确认登录，两端会话隔离、一次领取与撤销',async t=>{
  const logs=[];
  t.mock.method(console,'log',(...args)=>logs.push(args.join(' ')));
  await withAccountDatabase(async(databaseUrl,_invite,db)=>{
    const credentials=await seedPeople(db);
    const app=await createApp({port:0,databaseUrl,auth:{origin}});
    try {
      const server=await app.listen(0,'127.0.0.1');
      const base='http://127.0.0.1:'+server.address().port+'/auth/';
      const make=async(account)=>{
        const cookies=new Map();
        let csrf='';
        const call=async(path,data,status=200,headers={})=>{
          const response=await fetch(base+path,{
            method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,
            headers:{'Content-Type':'application/json','X-CSRF-Token':csrf,origin,
              cookie:Array.from(cookies,([k,v])=>k+'='+v).join('; '),...headers},
            signal:AbortSignal.timeout(8000),
          });
          assert.ok([status].flat().includes(response.status),path+' returned '+response.status);
          assert.equal(response.headers.get('cache-control'),'no-store');
          for(const entry of response.headers.getSetCookie()){
            const [name,value]=entry.split(';')[0].split('=');
            assert.ok(name.startsWith('__Host-') && entry.includes('HttpOnly') && entry.includes('Secure'));
            if(path==='qr-exchange' && name.endsWith('session')) assert.ok(!entry.includes('Expires='));
            if(value) cookies.set(name,value); else cookies.delete(name);
          }
          const result=await response.json();
          if(result.csrf) csrf=result.csrf;
          return result;
        };
        await call('me');
        if(account) await call('password',{account,password:credentials[account],personal:true,consent:true});
        return call;
      };
      const phone=await make('student01');
      const stranger=await make('student05');
      const guest=await make();

      await t.test('核对来源、同意、挑战所属浏览器和扫码会话，登录状态不能覆盖',async()=>{
        const pc=await make();
        await pc('qr-start',consent,403,{origin:'https://other.example'});
        await pc('qr-start',consent,403,{'X-CSRF-Token':''});
        await pc('qr-start',{...consent,consent:false},400);
        await pc('qr-start',{consent:true},400);
        await phone('qr-start',consent,409);
        const {id,scan,matchCode}=await pc('qr-start',consent);
        await guest('qr-scan',{scan},401);
        await guest('qr-status',{id},404);
        await guest('qr-cancel',{id},404);
        await guest('qr-exchange',{id},404);
        await pc('qr-exchange',{id},409);
        await phone('qr-decide',{scan,approve:true},409);
        const scanned=await phone('qr-scan',{scan});
        assert.ok(scanned.matchCode===matchCode && scanned.state==='scanned');
        await stranger('qr-scan',{scan},409);
        await stranger('qr-decide',{scan,approve:true},409);
        const status=await pc('qr-status',{id});
        assert.equal(status.state,'scanned');
        assert.ok(!status.user && !status.scan && !status.scanner_hash);
        await phone('qr-decide',{scan,approve:false});
        assert.equal((await pc('qr-status',{id})).state,'cancelled');
        await phone('qr-decide',{scan,approve:true},409);
        await pc('qr-exchange',{id},409);
        assert.ok(!logs.some(line=>line.includes(scan) || line.includes(id)));
      });

      await t.test('换码、过期、撤销和改用密码登录后旧码不可领取',async()=>{
        const pc=await make();
        const old=await pc('qr-start',consent);
        const expired=await pc('qr-start',consent);
        await pc('qr-status',{id:old.id},404);
        await phone('qr-scan',{scan:old.scan},409);
        await phone('qr-scan',{scan:expired.scan});
        await db.query("UPDATE qr_login_challenges SET expires_at=now()-interval '1 second' WHERE id=$1",[expired.id]);
        assert.equal((await pc('qr-status',{id:expired.id})).state,'expired');
        await phone('qr-decide',{scan:expired.scan,approve:true},409);
        await pc('qr-exchange',{id:expired.id},409);
        const {id,scan}=await pc('qr-start',consent);
        await phone('qr-scan',{scan});
        await phone('qr-decide',{scan,approve:true});
        await pc('qr-cancel',{id});
        await pc('qr-exchange',{id},409);
        const changed=await pc('qr-start',consent);
        await pc('password',{account:'student05',password:credentials.student05,personal:false,consent:true});
        await phone('qr-scan',{scan:changed.scan},409);
        await pc('qr-exchange',{id:changed.id},409);
        assert.ok((await pc('me')).user.account==='student05');
      });

      await t.test('已确认后手机撤销或切换身份使扫码确认失效',async()=>{
        const pc=await make();
        const other=await make('teacher01');
        for(const action of ['leave','logout']){
          const {id,scan}=await pc('qr-start',consent);
          await other('qr-scan',{scan});
          await other('qr-decide',{scan,approve:true});
          await other(action,{});
          await pc('qr-exchange',{id},409);
          assert.equal((await pc('me')).user,null);
        }
      });

      await t.test('同一挑战并发领取只有一次成功，按公共电脑签发，手机可独立撤销',async()=>{
        const pc=await make();
        const {id,scan}=await pc('qr-start',consent);
        await phone('qr-scan',{scan});
        await phone('qr-decide',{scan,approve:true});
        assert.equal((await pc('qr-status',{id})).state,'approved');
        await pc('qr-exchange',{id,personal:true},400);
        const replies=await Promise.all([pc('qr-exchange',{id},[200,409]),pc('qr-exchange',{id},[200,409])]);
        assert.equal(replies.filter(x=>x.user).length,1);
        const desktop=replies.find(x=>x.user).user;
        const mobile=(await phone('me')).user;
        assert.ok(desktop.id===mobile.id && desktop.sessionId!==mobile.sessionId && !desktop.personal);
        assert.ok(desktop.remainingMs<=900000 && desktop.remainingMs>0);
        const versions=await db.query('SELECT version FROM user_consents WHERE user_id=$1 ORDER BY version',[mobile.id]);
        assert.deepEqual(versions.rows.map(r=>r.version),['trial-v1','trial-v2']);
        await phone('qr-scan',{scan},409);
        await stranger('revoke',{sessionId:desktop.sessionId},404);
        await phone('revoke',{sessionId:desktop.sessionId});
        assert.equal((await pc('me')).user,null);
        assert.ok((await phone('me')).user.id===mobile.id);
      });
    } finally { await app.close(); }
  });
});
