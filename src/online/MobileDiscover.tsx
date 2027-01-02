import {useEffect, useRef, useState, type ReactNode} from 'react';
import {Heart, MessageCircle, PenLine} from 'lucide-react';
import type {components} from './generated/api';
import {box, entryKey, useDraft, useMessages, type MailList, type MessageProps} from './message-data';
import {useMutation} from './study';
import {MessageFace, roomName} from './MobileMessageFace';
import {PaperSheet} from './MobilePaperUI';
import {useMobileEnd} from './useMobileEnd';
import './mobile-discover.css';

type Post=components['schemas']['FeedPostDto'];
type Feed=components['schemas']['FeedPageDto'];
type Props=MessageProps & {list:MailList};
type FeedView={auth:Props['auth']; parent?:Post; offset?:number;
  children:(item:Post,reload:()=>void)=>ReactNode};
const date=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'long',day:'numeric',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

// Thread and timeline share the same visibility checks. Key the next page by
// the boundary item so additions/deletions never leave the old offset in place.
function Rows({auth,parent,offset=0,children}:FeedView) {
  const {data,error,denied,reload}=useMessages<Feed>(auth,'feed',{
    ...(parent && {parentId:parent.id,groupId:parent.groupId}),offset,limit:30,
  });
  useMobileEnd(reload,!parent && !data?.more);
  const [expanded,expand]=useState(false);
  const marker=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!data?.more || !marker.current || expanded) return;
    const observer=new IntersectionObserver(items=>{
      if(items.some(item=>item.isIntersecting)) expand(true);
    },{rootMargin:'100px'});
    observer.observe(marker.current);
    return ()=>observer.disconnect();
  },[data?.more,expanded]);
  if (denied) return <p role="alert">此动态已不可见</p>;
  return <>
    {error && <button onClick={reload} className="moment-retry">{error}，点此重试</button>}
    {!data && !error && <p role="status">加载中…</p>}
    {data && !offset && !data.items.length && <div className="moment-empty">
      {!parent && <i className="letter-pet pose-mail"/>}
      {parent?'还没有评论':'还没有班级动态'}
    </div>}
    {data?.items.map(item=>children(item,reload))}
    {data?.more && (expanded ?
      <Rows key={data.items.at(-1)?.id} {...{auth,parent,children}} offset={offset+data.items.length}/> :
      <div ref={marker} style={{height:1}}/>)}
  </>;
}

function Edit({props,groupId,parent,done,close}:{props:Props;groupId:string;parent?:Post;
  done:()=>void;close:()=>void}) {
  const room=props.list.items.find(r=>r.kind==='class' && r.groupId===groupId);
  const key=entryKey(room?.room ?? '',parent?'reply-'+parent.id:'post');
  const draft=useDraft(props,key);
  const {write,saving}=useMutation(props.auth);
  const busy=saving||draft.saving;
  if (!room) return null;
  return <PaperSheet title={parent?'评论':'发动态'} kind="moment-sheet" dismiss={close} disabled={busy}>
    {parent && <div className="moment-replies">
      <Rows auth={props.auth} parent={parent}>{(item,reload)=>
        <article key={item.id}>
          <div><b>{item.author}</b><time>{date.format(new Date(item.createdAt))}</time>
            {item.mine && <button disabled={busy} onClick={()=>{
              if(window.confirm('删除这条评论？')) void write(box('remove'),{groupId,id:item.id},()=>{reload();done();});
            }}>删除</button>}
          </div>
          <p>{item.body}</p>
        </article>}
      </Rows>
    </div>}
    <textarea aria-label={parent?'评论内容':'动态内容'} rows={parent?2:5} placeholder={parent?'写评论…':'分享新鲜事…'}
      autoFocus={!parent} value={draft.value} disabled={busy} maxLength={1000} onChange={e=>draft.change(e.target.value)}/>
    {draft.error && <p role="alert">{draft.error}</p>}
    <div className="moment-submit">
      <span>仅{roomName(room)}可见</span>
      <button disabled={busy||!draft.value.trim()} onClick={()=>{
        void draft.send('post',{groupId,body:draft.value.trim(),parentId:parent?.id},()=>{done();close();});
      }}>{parent?'发送':'发布'}</button>
    </div>
  </PaperSheet>;
}

export function Discover(props:Props) {
  const {list,auth}=props;
  const groups=list.items.filter(r=>r.kind==='class').sort((a,b)=>a.group.localeCompare(b.group,'zh-CN'));
  const [posting,post]=useState(false);
  const [selected,choose]=useState('');
  const [thread,reply]=useState<{parent:Post;reload:()=>void}>();
  const [version,bump]=useState(0);
  const {write,saving}=useMutation(auth);
  const groupId=groups.length===1?groups[0].groupId:selected;
  return <section className="moments" aria-label="班级动态">
    {!!groups.length && <button type="button" className="moment-new" aria-label="发动态" onClick={()=>post(true)}>
      <MessageFace name={props.user.name}/><span>分享新鲜事…</span><PenLine size={19}/>
    </button>}
    {posting && (!groupId ?
      <PaperSheet title="分享到哪个班级" kind="moment-sheet" dismiss={()=>post(false)}>
        {groups.map(room=><button key={room.room} className="moment-target" onClick={()=>choose(room.groupId)}>
          <b>{roomName(room)}</b><span>{room.group.split(' · ')[0]}</span>
        </button>)}
      </PaperSheet> :
      <Edit {...{props,groupId}} close={()=>{post(false);choose('');}} done={()=>bump(n=>n+1)}/>)}
    {thread && <Edit {...{props,parent:thread.parent}} groupId={thread.parent.groupId}
      close={()=>reply(undefined)} done={thread.reload}/>}
    <Rows auth={auth} key={version}>{(item,reload)=>{
      const room=groups.find(g=>g.groupId===item.groupId);
      if (!room) return null;
      const target={groupId:item.groupId,id:item.id};
      return <article className="moment" key={item.id}>
        <MessageFace name={item.author}/>
        <div>
          <strong>{item.author}</strong>
          <small>{date.format(new Date(item.createdAt))}{groups.length>1?'　'+roomName(room):''}</small>
          <p>{item.body}</p>
          <div className="moment-actions">
            {item.mine && <button className="moment-delete" disabled={saving} onClick={()=>{
              if(window.confirm('删除这条动态和所有评论？')) void write(box('remove'),target,reload);
            }}>删除</button>}
            <button disabled={saving} aria-label="点赞" aria-pressed={item.liked}
              onClick={()=>void write(box('like'),{...target,active:!item.liked},reload)}>
              <Heart size={18} fill={item.liked?'currentColor':'none'}/>{item.likes||'赞'}
            </button>
            <button aria-label="评论" onClick={()=>reply({parent:item,reload})}>
              <MessageCircle size={18}/>{item.replies||'评论'}
            </button>
          </div>
        </div>
      </article>;
    }}</Rows>
  </section>;
}
