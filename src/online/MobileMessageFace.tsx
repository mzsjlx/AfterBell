import { BookOpen, UsersRound } from 'lucide-react';
import type { Room } from './message-data';

// The directory provides a display name, not an account photograph.
export function MessageFace({name,kind='direct',size,warm}:{
  name:string; kind?:Room['kind']; size?:number; warm?:boolean;
}) {
  const group=kind!=='direct';
  const icon=kind==='team' ? <UsersRound/> : <BookOpen/>;
  const letter=Array.from(name.trim()).at(-1) || '·';
  const label=group ? icon : letter;
  return size ? <span className={group?'lt-group':'lt-badge'} aria-hidden="true"
    data-gold={kind==='team'} data-tone={warm?1:name.charCodeAt(0)%3}
    style={{width:size,height:size}}>{label}</span> :
    <span aria-hidden="true" className={'sun-letter-pic'+(group?' is-group':'')+
      (warm || kind==='team'?' warm':'')}>{label}</span>;
}
