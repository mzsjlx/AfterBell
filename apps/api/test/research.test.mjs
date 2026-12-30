import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

const future=minutes=>new Date(Date.now()+minutes*60000).toISOString();

test('P09 class projects, lab seats, after-class discussion and privacy',async t=>
  withAcademicDatabase(async ({db,make,passwords,restart})=>{
    const [owner,assistant,alice,bob,cara,other,foreign,admin]=await Promise.all(
      ['teacher01','teacher02','student01','student02','student03','student04','student05','schooladmin01']
        .map(name=>signIn(make,passwords,name)));
    const call=(who,action,fields={},status=200,key)=>who.community('research-'+action,fields,status,key);
    const groups=(await call(owner,'projects')).groups;
    const groupId=groups.find(g=>g.name==='电气 2401').id;
    const scope={groupId};
    const read=(who,params={})=>call(who,'projects',{groupId,...params});
    const forum=(who,params={})=>call(who,'questions',{groupId,...params});
    const project={groupId,kind:'preview',title:'课堂实践',body:'完成观察记录。',
      slots:[{room:'实训室甲',startsAt:future(60),endsAt:future(120),capacity:1},
        {room:'实训室乙',startsAt:future(80),endsAt:future(160),capacity:2}]};
    const projectKey=randomUUID();
    const send=()=>call(owner,'create',project,200,projectKey);
    let labId,seatId,withdrawnBooking;
    const slot=async who=>(await read(who,{id:labId})).projects[0].slots[0];

    await t.test('only a publishing teacher may create a project, and overlapping room use is rejected',async()=>{
      await call(admin,'projects',{},403);
      await call(assistant,'create',project,403);
      await call(alice,'create',project,403);
      for (const who of [other,foreign]) await call(who,'projects',scope,404);
      await call(owner,'create',{...project,slots:[{...project.slots[0],capacity:0}]},400);
      await call(owner,'create',{...project,slots:[{...project.slots[0],startsAt:future(-1)}]},400);
      await call(owner,'create',{...project,slots:[project.slots[0],project.slots[0]]},409);
      const [one,two]=await Promise.all([send(),send()]);
      assert.deepEqual(one,two);
      labId=one.id;
      await call(owner,'create',project,409);
      await call(owner,'create',{...project,title:'篡改'},409,projectKey);
      assert.equal((await read(alice)).total,1);
      seatId=(await slot(alice)).id;
    });

    await t.test('one final seat, double cancellation, stale cancellation after rebooking and overlap checks',async()=>{
      const request={groupId,id:seatId};
      const students=[alice,bob];
      const results=await Promise.all(students.map(who=>call(who,'book',request,[200,409])));
      assert.equal(results.filter(x=>x.id).length,1);
      const i=results.findIndex(x=>x.id);
      const winner=students[i],loser=students[1-i];
      const cancel={groupId,id:results[i].id};
      assert.equal((await slot(loser)).remaining,0);
      assert.equal((await slot(loser)).bookingId,null);
      assert.deepEqual((await slot(loser)).attendees,[]);
      assert.equal((await slot(owner)).attendees.length,1);
      assert.equal((await read(winner,{order:'mine'})).total,1);
      assert.equal((await read(loser,{order:'mine'})).total,0);
      const concurrent=(await read(winner)).projects[0].slots[1];
      await call(winner,'book',{groupId,id:concurrent.id},409);
      await call(loser,'cancel',cancel,404);
      await call(owner,'book',request,403);
      await Promise.all([1,2].map(()=>call(winner,'cancel',cancel)));
      assert.equal((await slot(owner)).remaining,1);
      const key=randomUUID();
      const second=await call(winner,'book',request,200,key);
      await restart();
      assert.deepEqual(await call(winner,'book',request,200,key),second);
      await call(winner,'cancel',cancel);
      assert.equal((await slot(winner)).bookingId,second.id);
      await call(winner,'cancel',{groupId,id:second.id});
      const bookKey=randomUUID();
      await call(alice,'book',request,200,bookKey);
      withdrawnBooking=()=>call(alice,'book',request,404,bookKey);
    });

    await t.test('links and exact material versions are resolved only at open, with revocation and expiry',async()=>{
      const form=new FormData();
      form.append('meta',JSON.stringify({library:'course',groupId,folder:'课前',category:'研学',title:'观察表',
        download:true,retrieve:false,quiz:false,summary:''}));
      form.append('file',new Blob(['观察记录']),'观察.txt');
      const file=await owner.material('upload',form);
      const linked={...project,kind:'video',url:'https://media.example/lesson',slots:[],materialId:file.id,revision:file.revision};
      for (const url of ['','http://media.example/watch','javascript:alert(1)','https://u:p@media.example'])
        await call(owner,'create',{...linked,url},400);
      await call(owner,'create',{...linked,revision:file.revision+1},409);
      const {id}=await call(owner,'create',linked);
      assert.ok(!JSON.stringify(await read(alice)).includes(linked.url));
      assert.equal((await call(alice,'resource',{groupId,id})).url,linked.url);
      await call(foreign,'resource',{groupId,id},404);
      await call(other,'resource',{groupId,id},404);
      await owner.material('withdraw',{groupId,id:file.id,revision:file.revision});
      await call(alice,'resource',{groupId,id},404);
      const timed=await call(owner,'create',{...project,kind:'simulation',url:'https://sim.example/',expiresAt:future(2),slots:[]});
      await db.query(`UPDATE research_projects SET created_at=now()-interval '2 hours',expires_at=now()-interval '1 hour'
        WHERE id=$1`,[timed.id]);
      assert.equal((await read(alice,{id:timed.id})).projects[0].expired,true);
      await call(alice,'resource',{groupId,id:timed.id},404);
    });

    const post={groupId,body:'能否换一种表达？',kind:'concept',topic:'论证结构',anonymous:true};
    const postKey=randomUUID();
    let target;
    await t.test('anonymous questions, distinct votes, teacher answer and author-only versioned feedback',async()=>{
      const q=await call(alice,'post',post,200,postKey);
      target={groupId,id:q.id};
      assert.deepEqual(await call(alice,'post',post,200,postKey),q);
      assert.equal((await forum(alice)).total,1);
      for (const who of [bob,owner]) {
        const data=(await forum(who,{id:q.id})).questions[0];
        assert.equal(data.author,'匿名同学');
        assert.ok(!data.mine && !JSON.stringify(data).includes(alice.user.active.memberId));
        assert.deepEqual(Object.keys(data).sort(),['answer','anonymous','author','body','createdAt','id','kind',
          'mine','revision','status','teacher','topic','voted','votes'].sort());
      }
      for (const who of [other,foreign]) await call(who,'questions',target,404);
      await call(owner,'post',post,403);
      await Promise.all([bob,bob,cara].map(who=>call(who,'vote',{...target,active:true})));
      assert.equal((await forum(owner,{order:'hot'})).questions[0].votes,2);
      await call(cara,'vote',{...target,active:false});
      assert.equal((await forum(bob)).questions[0].votes,1);
      await call(alice,'feedback',{...target,status:'confused',revision:0},400);
      const response={...target,body:'先说明假设。',revision:0};
      await call(bob,'answer',response,403);
      await call(assistant,'answer',response,403);
      await call(owner,'answer',response);
      await call(owner,'answer',response,409);
      assert.equal((await forum(alice,{order:'waiting'})).total,0);
      assert.equal((await forum(alice,{q:'先说明假设'})).total,1);
      const feedback={...target,status:'confused',revision:1};
      await call(bob,'feedback',feedback,403);
      await call(alice,'feedback',feedback);
      assert.equal((await forum(owner,{order:'confused'})).total,1);
      await call(owner,'answer',{...response,body:'补充一个反例。',revision:2});
      await call(alice,'feedback',{...feedback,status:'solved'},409);
      await call(alice,'feedback',{...feedback,status:'solved',revision:3});
      assert.equal((await forum(bob,{order:'solved'})).total,1);
    });

    await t.test('combined filters, stable pagination and lesson boundaries',async()=>{
      for (let i=0;i<7;i++) await call(bob,'post',{...post,anonymous:false,body:'讨论第 '+i+' 题'});
      await call(bob,'post',{...post,kind:'other'});
      const filter={order:'waiting',topic:post.topic,kind:post.kind,q:'讨论',limit:3};
      const pages=await Promise.all([0,3,6].map(offset=>forum(owner,{...filter,offset})));
      assert.ok(pages.every(p=>p.total===7));
      assert.equal(new Set(pages.flatMap(p=>p.questions.map(q=>q.id))).size,7);
      const lesson=await owner.lesson('start',{groupIds:[groupId]});
      const lessonId=lesson.id;
      await call(alice,'post',{...post,lessonId},404);
      await owner.lesson('command',{lessonId,command:'finish'});
      const question=await call(alice,'post',{...post,lessonId});
      assert.equal((await call(alice,'questions',{lessonId})).groupId,groupId);
      assert.equal((await forum(owner,{lessonId})).questions[0].id,question.id);
      await call(other,'questions',{lessonId},404);
      await alice.academic('drop',scope);
      await withdrawnBooking();
      await call(alice,'questions',target,404);
      await call(alice,'post',post,404,postKey);
      await call(alice,'vote',{...target,active:true},404);
      assert.equal((await slot(owner)).remaining,1);
    });
  }));
