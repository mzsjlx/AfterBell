import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

// Keep the HTTP/session layer and database real. Only the model provider is simulated.
function offlineGateway(t) {
  const endpoint='https://agent-runs.example/chat/completions';
  const env={MODE:'template',URL:endpoint,NAME:'offline',KEY:randomUUID(),TIMEOUT_MS:'5000',WORKSPACES:''};
  for (const [key,value] of Object.entries(env)) {
    const name='AGENT_MODEL_'+key;
    const previous=process.env[name];
    t.after(()=>{ if (previous===undefined) delete process.env[name]; else process.env[name]=previous; });
    process.env[name]=value;
  }
  const fetch=globalThis.fetch;
  const calls=[];
  let gate;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if (String(url)!==endpoint) {
      assert.equal(new URL(url).hostname,'127.0.0.1');
      return fetch(url,options);
    }
    const current=gate;
    calls.push(JSON.parse(JSON.parse(options.body).messages[1].content));
    current.entered.resolve();
    await Promise.race([current.reply.promise,new Promise((_,reject)=>{
      options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true});
    })]);
    const content=JSON.stringify({answer:'核对已知条件。',checklist:['圈出关键字']});
    return Response.json({choices:[{finish_reason:'stop',message:{role:'assistant',content}}],usage:{total_tokens:23}});
  });
  return { calls, hold() {
    gate={entered:Promise.withResolvers(),reply:Promise.withResolvers()};
    return gate;
  }};
}

test('P10 小铃工具、个人记忆与任务生命周期',async t=>{
  const gateway=offlineGateway(t);
  await withAcademicDatabase(async({make,passwords,db,restart})=>{
    const [teacher,student,second,peer,other,admin]=await Promise.all(
      ['teacher01','student01','student01','student02','student05','schooladmin01']
        .map(account=>signIn(make,passwords,account)));
    const context=await student.agent('context');
    const groupId=context.groups.find(g=>g.name==='电气 2401').id;
    const request={groupId,kind:'plan',prompt:'列一份分步复习清单。'};
    const run=(who,key,status=200)=>who.agent('start',request,status,key);
    const remaining=async who=>(await who.agent('context')).remaining;
    const empty={revision:0,body:''};

    await t.test('角色只见允许的工具，学生无法代签、代交、审批或启动教师任务',async()=>{
      const available=context.tools.map(tool=>tool.name);
      const staff=(await teacher.agent('context')).tools.map(tool=>tool.name);
      for (const kind of ['quiz','review','paper','notice','direct','weekly']) {
        assert.ok(staff.includes(kind) && !available.includes(kind));
        await student.agent('start',{...request,kind},403);
      }
      await admin.agent('context',{},403);
      await teacher.agent('start',request,403);
      await student.agent('start',request,403,randomUUID(),{'X-CSRF-Token':'expired'});
      await student.agent('start',request,403,randomUUID(),{'X-Workspace-Id':other.user.active.workspaceId});
      for (const kind of ['checkin','submit']) {
        const forged={...request,kind,memberId:peer.user.active.memberId};
        await student.agent(kind,forged,404);
        await student.agent('start',forged,403);
        await student.agent('approval-preview',forged,403);
      }
      assert.equal(await remaining(student),context.remaining);
      for (const table of ['attendance','submission_attempts','answer_drafts','agent_runs'])
        assert.equal((await db.query('SELECT FROM '+table)).rowCount,0);
    });

    await t.test('记忆按人隔离，两个会话同时修改只接受一个版本，删除后旧请求无法复活',async()=>{
      assert.deepEqual(await student.agent('memory'),empty);
      const initial={revision:0,body:'请结合生活实例。'};
      const key=randomUUID();
      const first=await student.agent('memory-save',initial,200,key);
      assert.equal(first.revision,1);
      assert.deepEqual(await second.agent('memory'),{...first,body:initial.body});
      for (const outsider of [teacher,peer,other]) {
        assert.deepEqual(await outsider.agent('memory'),empty);
        await outsider.agent('memory-delete',first,409);
      }
      const changes=await Promise.all([student,second].map((who,i)=>
        who.agent('memory-save',{...first,body:'分步说明 '+i},[200,409])));
      assert.equal(changes.filter(x=>x.revision===2).length,1);
      const saved=await student.agent('memory');
      assert.equal(saved.body,'分步说明 '+changes.findIndex(x=>x.revision===2));
      await second.agent('memory-delete',first,409);
      const remove={id:saved.id,revision:saved.revision};
      const deleteKey=randomUUID();
      await second.agent('memory-delete',remove,200,deleteKey);
      assert.deepEqual(await student.agent('memory-save',initial,200,key),first);
      assert.deepEqual(await student.agent('memory'),empty);
      const fresh=await student.agent('memory-save',initial);
      assert.notEqual(fresh.id,first.id);
      await second.agent('memory-delete',first,409);
      await second.agent('memory-delete',remove,200,deleteKey);
      assert.deepEqual(await student.agent('memory'),{...fresh,body:initial.body});
      const receipts=await db.query("SELECT result FROM agent_actions WHERE action LIKE 'memory-%'");
      assert.doesNotMatch(JSON.stringify(receipts.rows),/生活实例|分步说明/);
    });

    await t.test('同一请求跨会话去重，清单勾选按版本保存并在重启后恢复',async()=>{
      const key=randomUUID();
      const [a,b]=await Promise.all([run(student,key),run(second,key)]);
      assert.equal(a.id,b.id);
      assert.equal(await remaining(student),context.remaining-1);
      await second.agent('start',{...request,prompt:'改写内容'},409,key);
      const value=await student.agent('result',{id:a.id});
      assert.equal(value.state,'completed');
      assert.ok(value.checklist.length>=2);
      const choice={id:a.id,revision:0,checked:[0,1,1]};
      const checkKey=randomUUID();
      const record=await student.agent('check',choice,200,checkKey);
      assert.equal(record.revision,1);
      assert.deepEqual(await second.agent('check',choice,200,checkKey),record);
      await second.agent('check',{...choice,checked:[]},409);
      await second.agent('check',{...record,checked:[value.checklist.length]},400);
      await restart();
      assert.deepEqual((await run(second,key)).checked,[0,1]);
      assert.deepEqual((await student.agent('history',{groupId})).items.map(r=>r.id),[a.id]);
      const q=a.prompt.slice(0,6);
      assert.deepEqual((await student.agent('history',{groupId,q})).items.map(r=>r.id),[a.id]);
      assert.equal((await student.agent('history',{groupId,q:'不匹配的提问_%'})).items.length,0);
      assert.equal((await peer.agent('history',{groupId,q})).items.length,0);
      assert.equal((await peer.agent('history',{groupId})).items.length,0);
      for (const outsider of [teacher,peer,other]) {
        await outsider.agent('result',{id:a.id},404);
        await outsider.agent('check',choice,404);
        await outsider.agent('cancel',{requestKey:key},404);
      }
      await student.agent('check',{...record,checked:[]});
      assert.deepEqual((await second.agent('result',{id:a.id})).checked,[]);
      assert.equal((await db.query('SELECT FROM answer_drafts')).rowCount,0);
    });

    await t.test('学校单独启用模型，等待期间可取消或删除记忆，迟到的结果不可用',async()=>{
      process.env.AGENT_MODEL_MODE='model';
      process.env.AGENT_MODEL_WORKSPACES=student.user.active.workspaceId;
      assert.equal((await other.agent('context')).mode,'off');
      await other.agent('start',{...request,groupId:(await other.agent('context')).groups[0].id},409);
      assert.equal(gateway.calls.length,0);
      for (const action of ['cancel','forget','complete']) {
        const gate=gateway.hold();
        const key=randomUUID();
        const job=run(student,key);
        // Wait for the actual provider request before racing the second session.
        await Promise.race([gate.entered.promise,job.then(()=>assert.fail('模型调用未等待'))]);
        try {
          const current=await run(second,key);
          assert.equal(current.state,'running');
          assert.equal(gateway.calls.at(-1).memory,action==='complete'?'':'请结合生活实例。');
          if (action==='cancel') {
            const result=await second.agent('cancel',{requestKey:key});
            assert.equal(result.id,current.id);
            assert.equal((await student.agent('result',result)).state,'cancelled');
          }
          if (action==='forget') {
            const {id,revision}=await second.agent('memory');
            await second.agent('memory-delete',{id,revision});
          }
        } finally { gate.reply.resolve(); }
        const final=await job;
        assert.equal(final.state,{cancel:'cancelled',forget:'failed',complete:'completed'}[action]);
        assert.equal(final.answer,action==='complete'?'核对已知条件。':undefined);
        assert.deepEqual(await run(second,key),final);
      }
      assert.equal(gateway.calls.length,3);
    });

    await t.test('模型超时无假草稿，重放不再次调用，关闭生成仍能手工保存试卷',async()=>{
      process.env.AGENT_MODEL_TIMEOUT_MS='25';
      gateway.hold();
      const key=randomUUID();
      const quiz={...request,kind:'quiz'};
      const failed=await teacher.agent('start',quiz,200,key);
      assert.equal(failed.state,'failed');
      assert.equal(failed.paperId,undefined);
      assert.equal((await db.query('SELECT FROM paper_versions')).rowCount,0);
      assert.deepEqual(await teacher.agent('start',quiz,200,key),failed);
      process.env.AGENT_MODEL_MODE='off';
      assert.equal((await teacher.agent('context')).mode,'off');
      await teacher.agent('start',quiz,409);
      assert.equal(gateway.calls.length,4);
      const manual=await teacher.paper('save',{revision:0,source:'manual',title:'手工练习',minutes:0,extension:false,
        questions:[{id:randomUUID(),kind:'blank',prompt:'写出数值',answer:'1',options:[],parts:[],points:10}]});
      assert.equal(manual.revision,1);
      assert.equal(manual.assignmentId,null);
    });

    await t.test('只剩一次时并发申请不会超额，旧请求重试不再扣额，24 小时后恢复',async()=>{
      process.env.AGENT_MODEL_MODE='template';
      assert.equal(await remaining(peer),context.remaining);
      const before=await remaining(student);
      assert.ok(before>1);
      for(let i=0;i<before-1;i++) await run(student,randomUUID());
      const keys=[randomUUID(),randomUUID()];
      const race=await Promise.all([student,second].map((who,i)=>run(who,keys[i],[200,429])));
      assert.equal(race.filter(r=>r.state==='completed').length,1);
      assert.equal(race.filter(r=>r.code==='AGENT_LIMIT').length,1);
      assert.equal(await remaining(student),0);
      const success=race.findIndex(r=>r.state==='completed');
      assert.equal((await run(second,keys[success])).id,race[success].id);
      assert.equal(await remaining(peer),context.remaining);
      await db.query("UPDATE agent_runs SET created_at=now()-interval '25 hours' WHERE id=$1",[race[success].id]);
      assert.equal(await remaining(student),1);
    });
  });
});
