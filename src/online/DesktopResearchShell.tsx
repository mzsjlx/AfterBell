import { ArrowLeft, ChevronDown, Palette } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ResearchProps } from './research-data';
import './desktop-research-shell.css';

export type DesktopResearchProps = ResearchProps & {
  back:()=>void; onAppearance?:()=>void; fromMessage?:boolean;
};
type HeaderProps = DesktopResearchProps & {
  title:string; parent?:string; onBack?:()=>void; select?:boolean; actions?:ReactNode;
};

export function ResearchHeader({title,parent,onBack,select,actions,group,data,go,route,back,onAppearance}:HeaderProps) {
  const fixed = !select || !!route.lessonId;
  return <header className="prc-head">
    <button type="button" className="prc-path" aria-label="返回" title={parent} onClick={onBack??back}>
      {onBack && <ArrowLeft aria-hidden="true"/>}{parent||'返回'}
    </button>
    <span aria-hidden="true">/</span>
    <h1>{title}</h1>
    <div className="prc-tools">
      {onAppearance && <button type="button" aria-label="切换外观" title="切换外观" onClick={onAppearance}><Palette/></button>}
      {fixed ? <span className="prc-class" title={group.course+' · '+group.name}>{group.course} · {group.name}</span> :
        <label className="prc-class" title={group.course+' · '+group.name}>
          <select aria-label="研学教学班" value={group.id} onChange={e=>go({
            page:'research',researchTab:route.researchTab,groupId:e.target.value,
            chooseResearchGroup:route.researchTab==='ask',
          },true)}>
            {data.groups.map(g=><option key={g.id} value={g.id}>{g.course} · {g.name}</option>)}
          </select>
          <ChevronDown aria-hidden="true"/>
        </label>}
      {actions}
    </div>
  </header>;
}
