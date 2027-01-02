import type { Room } from './message-data';

// Only a class title is composed by the server. Keep people's and teams' names intact.
export function roomName(room: Room) {
  if (room.kind !== 'class') return room.title;
  return room.group.split(' · ').at(-1)?.trim() || room.title;
}

// The directory provides a display name, not an account photograph.
export function MessageFace({name,kind='direct',size,warm}:{
  name:string; kind?:Room['kind']; size?:number; warm?:boolean;
}) {
  const label=Array.from(name.trim()).at(kind==='direct'?-1:0) || '人';
  const tone=warm || kind==='team'?1:name.charCodeAt(0)%3;
  return size ? <span className="lt-badge" aria-hidden="true"
    data-tone={tone}
    style={{width:size,height:size}}>{label}</span> :
    <span aria-hidden="true" className="sun-letter-pic" data-tone={tone}>{label}</span>;
}
