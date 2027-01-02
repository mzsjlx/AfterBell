import { createContext, useContext } from 'react';
import type { Room } from './message-data';
import lin from '../../public/student-assets/avatar-lin.png';
import zhou from '../../public/student-assets/avatar-zhou.png';
import shen from '../../public/student-assets/avatar-shen.png';
import xu from '../../public/student-assets/avatar-xu.png';

// Only the local sample school has the illustrated contact set from DesktopInbox.
export const SampleFaces = createContext(false);
const pictures = new Map([['林清晏', lin], ['周明远', zhou], ['沈知行', shen], ['许嘉宁', xu]]);
export function DesktopMessageFace({name,kind='direct',size}:{
  name:string;kind?:Room['kind'];size?:number;
}) {
  const image = useContext(SampleFaces) && kind==='direct' && pictures.get(name);
  const style = size ? {width:size,height:size,fontSize:size*.38} : undefined;
  return image ? <img alt="" className="pmi-face" src={image} style={style}/> :
    <span className="pmi-face" style={style} aria-hidden="true" data-kind={kind} data-tone={name.charCodeAt(0)%3}>
      {kind==='direct' ? Array.from(name.trim()).at(-1) : Array.from(name.trim())[0]}
    </span>;
}
