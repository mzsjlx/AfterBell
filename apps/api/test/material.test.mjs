import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { signIn, withAcademicDatabase } from './academic-fixture.mjs';

const rights = {download:true,retrieve:true,quiz:true};
const file = (meta, data='实验方法与测量步骤', name='实验步骤.txt') => {
  const form = new FormData();
  form.append('file',new Blob([data]),name);
  form.append('meta',JSON.stringify(meta));
  return form;
};
const ref = ({id,revision,groupId}) => ({id,revision,groupId});
const counts = async db => (await db.query(`SELECT
  (SELECT count(*) FROM files) AS originals, (SELECT count(*) FROM materials) AS materials,
  (SELECT count(*) FROM resource_versions) AS versions,(SELECT count(*) FROM resource_grants) AS grants,
  (SELECT count(*) FROM material_actions) AS receipts`)).rows[0];

test('P06 material access follows the selected grant and live school membership', async t =>
  withAcademicDatabase(async ({db,make,passwords})=>{
    const [owner,other,replacement,student,peer,foreign,admin] = await Promise.all(
      ['teacher01','teacher02','teacher03','student01','student04','student05','schooladmin01']
        .map(name=>signIn(make,passwords,name)));
    const groupId = (await other.academic('catalog')).items[0].id;
    const otherId = (await replacement.academic('catalog')).items[0].id;
    const course = {library:'course',groupId};
    const data = {...course,...rights,title:'分组实验',folder:'第二章',category:'实验讲义',summary:'仅用于摘要的术语'};
    const personal = {...data,library:'personal',groupId:null};
    const school = {...data,library:'school',groupId:null};
    const find = (who,params={})=>who.material('retrieve',{q:'测量步骤',...params});
    const quiz = (who,items,status=200)=>who.material('quiz',{items},status);

    await t.test('invalid files, failed publication and cross-scope writes leave no partial resources',async ()=>{
      const start=await counts(db);
      await student.material('upload',file(data),403);
      await other.material('upload',file(data),403);
      await owner.material('upload',file(school),403);
      await owner.material('upload',file(data),403,randomUUID(),{'X-CSRF-Token':'missing'});
      await owner.material('upload',file(data),403,randomUUID(),{'X-Workspace-Id':foreign.user.active.workspaceId});
      await owner.material('upload',file(data,''),400);
      await owner.material('upload',file(data,'wrong','教学大纲.pdf'),400);
      await owner.material('upload',file(data,Buffer.from([255,0]),'资料.txt'),400);
      await owner.material('upload',file(data,'wrong','教学大纲.pptx'),400);
      await owner.material('upload',file(data,'x','不支持.exe'),400);
      await owner.material('upload',file(data,Buffer.alloc(12*1024*1024+1)),413);
      // Missing grant flag fails after the original and catalog INSERTs.
      await owner.material('upload',file({...data,quiz:undefined}),400);
      await owner.material('upload',file({...data,lessonId:randomUUID()}),404);
      assert.deepEqual(await counts(db),start);
    });

    let current;
    await t.test('concurrent upload retries create a single original, version, grant and receipt',async ()=>{
      const key=randomUUID();
      const [a,b]=await Promise.all([1,2].map(()=>owner.material('upload',file(data),200,key)));
      assert.equal(a.id,b.id);
      assert.equal(a.filename,'实验步骤.txt');
      assert.equal(a.body,'实验方法与测量步骤');
      assert.equal(a.summary,data.summary);
      assert.deepEqual(await counts(db),{originals:'1',materials:'1',versions:'1',grants:'1',receipts:'1'});
      await owner.material('upload',file(data,'不同的附件'),409,key);
      await owner.material('upload',file({...data,title:'另一个标题'}),409,key);
      current=ref(a);
    });
    await t.test('catalog filters and byte downloads use the same grant, scope and current revision',async ()=>{
      const list=await student.material('list',{...course,folder:data.folder,category:data.category,q:'测量',format:'txt'});
      assert.equal(list.total,1);
      assert.equal(list.items[0].manage,false);
      assert.equal(list.items[0].quiz,false);
      assert.equal(list.items[0].body,undefined);
      assert.equal(list.items[0].sha256.length,64);
      assert.deepEqual(list.folders,[data.folder]);
      const detail=await student.material('detail',current);
      assert.deepEqual(detail.grants,[]);
      assert.deepEqual(detail.versions,[]);
      assert.equal((await student.material('download',current)).toString(),detail.body);
      assert.equal((await find(student)).items[0].id,current.id);
      assert.equal((await student.material('retrieve',{q:'仅用于摘要'})).items.length,0);
      await quiz(student,[current],403);
      for (const who of [peer,foreign]) {
        for (const action of ['detail','download']) await who.material(action,current,404);
        assert.equal((await find(who)).items.length,0);
      }
      await other.material('grant',{...current,...rights,active:true},403);
      await owner.material('grant',{...current,...rights,active:true,groupId:otherId},403);
      const old=current;
      current=ref(await owner.material('upload',file({...data,...current},'测量步骤第二版','新版本.md')));
      assert.equal(current.revision,2);
      assert.equal((await owner.material('detail',current)).versions.length,2);
      await owner.material('upload',file({...data,...old}),409);
      await student.material('download',old,409);
      await quiz(owner,[old],403);
      assert.equal((await student.material('download',current)).toString(),'测量步骤第二版');
      const off={...current,active:true,download:false,retrieve:false,quiz:false};
      await owner.material('grant',off);
      assert.ok((await student.material('detail',current)).body);
      await student.material('download',current,403);
      assert.equal((await find(student)).items.length,0);
      await quiz(other,[current],403);
      await owner.material('grant',{...off,...rights});
    });

    await t.test('school and lesson resources keep original files separate from supplied text',async ()=>{
      const pdf=await readFile(new URL('../../../public/materials/thevenin.pdf',import.meta.url));
      const item=await admin.material('upload',file({...school,body:'教师提供的正文'},pdf,'教学设计.pdf'));
      assert.equal((await student.material('detail',ref(item))).body,'教师提供的正文');
      assert.deepEqual(await student.material('download',ref(item)),pdf);
      assert.equal((await foreign.material('list',{library:'school'})).total,0);
      await foreign.material('detail',ref(item),404);
      await owner.material('withdraw',ref(item),403);
      await admin.material('withdraw',ref(item));
      const lesson=await owner.lesson('start',{groupIds:[groupId]});
      const lecture={...data,lessonId:lesson.id};
      await owner.material('upload',file({...lecture,groupId:otherId}),404);
      const linked=await owner.material('upload',file(lecture));
      const result=await student.material('list',{...course,lessonId:lesson.id,orderBy:'lesson'});
      assert.deepEqual(result.items.map(r=>r.id),[linked.id]);
      await owner.lesson('command',{command:'finish',lessonId:lesson.id});
      await owner.material('withdraw',ref(linked));
    });

    let shared, secret;
    await t.test('a personal document can be shared to two classes with separate rights and revoked independently',async ()=>{
      secret=ref(await owner.material('upload',file(personal)));
      await student.material('detail',secret,404);
      await other.material('detail',secret,404);
      shared={...secret,groupId};
      const grant={...shared,...rights,active:true};
      await owner.material('grant',grant);
      await owner.material('grant',{...grant,groupId:otherId,download:false,retrieve:false});
      const first=await student.material('list',{...course,limit:1,offset:0});
      const next=await student.material('list',{...course,limit:1,offset:1});
      assert.equal(first.total,2);
      assert.notEqual(first.items[0].id,next.items[0].id);
      const selection=[...first.items,...next.items].map(ref);
      assert.deepEqual((await quiz(other,selection)).items.map(ref),selection);
      assert.equal((await find(peer)).items.length,0);
      const peerRef={...secret,groupId:otherId};
      assert.equal((await peer.material('detail',peerRef)).manage,false);
      await peer.material('download',peerRef,403);
      await peer.material('download',shared,404);
      await student.material('download',shared);
      await owner.material('grant',{...grant,active:false});
      await student.material('detail',shared,404);
      await quiz(other,selection,403);
      assert.equal((await peer.material('detail',peerRef)).id,secret.id);
      await owner.material('grant',grant);
    });

    await t.test('restoring publication rights alone does not republish previously shared personal files',async ()=>{
      const {id}=(await admin.academic('admin-overview')).assignments.find(
        a=>a.groupId===groupId && a.memberId===owner.user.active.memberId);
      await admin.academic('admin-review',{id,status:'approved',canPublish:false});
      await student.material('detail',shared,404);
      await admin.academic('admin-review',{id,status:'approved',canPublish:true});
      await student.material('detail',shared,404);
      assert.equal((await owner.material('detail',secret)).grants.find(g=>g.groupId===groupId).active,false);
      await owner.material('grant',{...shared,...rights,active:true});
      await student.material('detail',shared);
    });

    await t.test('drop and teacher replacement invalidate saved records, tool results and old selection',async ()=>{
      const bookmark={...current,saved:true};
      const key=randomUUID();
      await student.material('bookmark',bookmark,200,key);
      await student.academic('drop',{groupId});
      await student.material('bookmark',bookmark,404,key);
      await student.material('download',current,404);
      assert.equal((await find(student)).items.length,0);
      const assignment=(await admin.academic('admin-overview')).assignments.find(
        a=>a.groupId===groupId && a.memberId===owner.user.active.memberId);
      await admin.academic('admin-assign',{groupId,memberId:replacement.user.active.memberId,
        replaceId:assignment.id,canPublish:true});
      await owner.material('detail',current,404);
      await owner.material('download',current,404);
      await quiz(owner,[current],403);
      await owner.material('grant',{...shared,...rights,active:true},403);
      await other.material('detail',shared,404);
      assert.equal((await replacement.material('detail',current)).manage,true);
      await replacement.material('withdraw',current);
      await other.material('detail',current,404);
      assert.equal((await owner.material('detail',secret)).manage,true);
    });
  }));

test('U05.1 mobile material shelf follows the visible library and current version', async t =>
  withAcademicDatabase(async ({make,passwords})=>{
    const [teacher,assistant,second,student,classmate,peer] = await Promise.all(
      ['teacher01','teacher02','teacher03','student01','student02','student04']
        .map(name=>signIn(make,passwords,name)));
    const groupId=(await assistant.academic('catalog')).items[0].id;
    const otherId=(await second.academic('catalog')).items[0].id;
    const course={library:'course',groupId};
    const list=(who,filter={},status=200)=>who.material('list',{...course,shelf:true,...filter},status);
    const personal={library:'personal',groupId:null};
    const upload=async meta=>ref(await teacher.material('upload',file({...course,...rights,...meta})));
    const lesson=await teacher.lesson('start',{groupIds:[groupId]});
    const slides={title:'课堂讲义',category:'课堂课件',lessonId:lesson.id};
    const lecture=await upload(slides);
    const notes=await upload({title:'课堂笔记',category:'平时补充'});
    const exercise=await upload({title:'实验任务',category:'实验指导'});
    const answers=await upload({title:'练习解答',category:'参考答案'});
    const shared=await upload({...personal,title:'自测',category:'习题试卷'});
    await teacher.lesson('command',{command:'finish',lessonId:lesson.id});
    const categoryCounts={'课堂课件':1,'平时补充':1,'实验指导':1,'参考答案':1};
    const audience=async (item,viewers,total)=>{
      const row=(await list(teacher)).items.find(r=>r.id===item.id);
      assert.deepEqual([row.viewerCount,row.audienceCount],[viewers,total]);
    };

    await t.test('category filters precede pagination and shelf counts span the authorized course',async ()=>{
      for(const [categorySet,expected] of [['slides',[lecture,notes]],['practice',[exercise,answers]]]){
        const ids=[];
        for(const offset of [0,1]){
          const page=await list(student,{categorySet,offset,limit:1});
          assert.deepEqual(page.categoryCounts,categoryCounts);
          assert.equal(page.total,2);
          assert.equal(page.items.length,1);
          ids.push(page.items[0].id);
        }
        assert.deepEqual(ids.sort(),expected.map(r=>r.id).sort());
      }
      assert.equal((await list(student,{categorySet:'practice',category:'课堂课件'})).total,0);
      await list(student,{categorySet:'unknown'},400);
      await list(peer,{},404);
      await list(second,{},404);
      await list(student,personal,403);
      for(const page of [await student.material('list',course), await list(student,{library:'tool'})]){
        for(const key of ['categoryCounts','readTotal','recent']) assert.equal(page[key],undefined);
        assert.equal(page.items[0].opened,undefined);
      }
    });

    await t.test('only detail views count, once per student and revision, outside the current page',async ()=>{
      await student.material('download',lecture);
      await teacher.material('detail',lecture);
      assert.equal((await list(student)).readTotal,0);
      await audience(lecture,0,3);
      await student.material('detail',lecture);
      await student.material('detail',lecture);
      const shelf=await list(student,{categorySet:'practice',limit:1});
      assert.equal(shelf.readTotal,1);
      assert.equal(shelf.recent.length,2);
      assert.deepEqual(ref(shelf.recent[0]),lecture);
      assert.equal(shelf.recent[0].body,undefined);
      assert.equal((await list(classmate)).readTotal,0);
      const opened=async ()=>(await list(student,{lessonId:lesson.id})).items[0];
      const item=await opened();
      assert.equal(item.opened,true);
      for(const key of ['viewerCount','audienceCount','sharedCount']) assert.equal(item[key],undefined);
      await audience(lecture,1,3);
      const revision=await upload({...slides,...lecture});
      assert.equal(revision.revision,2);
      assert.equal((await opened()).opened,false);
      assert.equal((await list(student)).readTotal,0);
      await audience(revision,0,3);
      await student.material('detail',revision);
      await audience(revision,1,3);
    });

    await t.test('personal sharing counts active grants only, never infers a class readership',async ()=>{
      const grant={...shared,...rights,groupId,active:true};
      await teacher.material('grant',grant);
      await teacher.material('grant',{...grant,groupId:otherId});
      const own=await list(teacher,personal);
      assert.deepEqual(own.categoryCounts,{'习题试卷':1});
      assert.equal(own.items[0].sharedCount,2);
      await student.material('detail',{...shared,groupId});
      for(const who of [teacher,assistant,student]){
        const item=(await list(who)).items.find(r=>r.id===shared.id);
        for(const key of ['viewerCount','audienceCount','sharedCount']) assert.equal(item[key],undefined);
      }
      await teacher.material('grant',{...grant,active:false});
      assert.equal((await list(teacher,personal)).items[0].sharedCount,1);
      const remaining=await list(student);
      assert.deepEqual(remaining.categoryCounts,categoryCounts);
      assert.ok(!remaining.recent.some(r=>r.id===shared.id));
      assert.equal((await list(peer,{groupId:otherId})).items[0].id,shared.id);
    });

    await t.test('course audience respects active enrollment and the lesson roster at start',async ()=>{
      await student.material('detail',notes);
      await audience(notes,1,3);
      await student.academic('drop',{groupId});
      await list(student,{},404);
      await audience(notes,0,2);
      await audience(lecture,0,2);
      const {invite}=await teacher.academic('invite',{groupId});
      await student.academic('enroll',{invite});
      await audience(notes,0,3);
      await audience(lecture,0,2);
      assert.equal((await list(student,{lessonId:lesson.id})).total,0);
    });
  }));
