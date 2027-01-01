import { useState } from 'react';
import { ArrowLeft, ArrowUpRight, BookOpen, ChevronRight, FileText, History,
  MessageCircle, NotebookPen, PanelsTopLeft, type LucideIcon } from 'lucide-react';
import { AndroidTrialInfo, trialVersion } from './AndroidTrial';
import { TrialNotice } from './Privacy';
import './desktop-support.css';

type Destination = 'about' | 'features' | 'changelog' | 'terms';
type Props = { page: Destination; move: (page: Destination) => void; back?: () => void };

function About({ move }: Pick<Props,'move'>) {
  const [checked,check] = useState(false);
  function link(icon:LucideIcon, label:string, target:Destination) {
    const Icon=icon;
    return <button type="button" onClick={()=>move(target)}>
      <Icon/>{label}<ChevronRight className="pcsf-arrow"/>
    </button>;
  }
  return <section className="pcsf-support">
    <div className="pcsf-brand">
      <strong>铃后</strong>
      <b>AFTERBELL</b>
      <span>{trialVersion?'Version '+trialVersion:'联网体验版'}</span>
    </div>
    <div className="pcsf-index">
      {link(PanelsTopLeft,'功能介绍','features')}
      {link(History,'版本更新日志','changelog')}
      {link(FileText,'用户服务协议','terms')}
      <button type="button" aria-label="检查新版本" onClick={()=>check(true)}>
        <ArrowUpRight/>检查新版本
        <small role="status">{checked?'内测版暂未接入更新服务，请向测试负责人获取新版。':'暂未连接更新服务'}</small>
      </button>
      <AndroidTrialInfo account/>
    </div>
  </section>;
}

function Features() {
  function stage(icon:LucideIcon, title:string, text:string) {
    const Icon=icon;
    return <article><Icon/><div><h3>{title}</h3><p>{text}</p></div></article>;
  }
  return <section className="pcsf-support">
    <div className="pcsf-brand pcsf-small">
      <strong>一堂课的前后</strong>
      <span>铃后&nbsp; · &nbsp;AFTERBELL</span>
    </div>
    <div className="pcsf-features">
      {stage(BookOpen,'课前 · 备好资料','老师整理课件与讲义，同学们从课程书架预习。遇到问题，可以带着课程内容问小铃。')}
      {stage(MessageCircle,'课中 · 自由交流','用课堂口令签到，参与抢答。老师发起快问，同学们在快答里写下自己的思路。')}
      {stage(NotebookPen,'课后 · 温故知新','回看课堂小结，完成巩固练习。老师可以复核答卷、查看班级表现和导出成绩。')}
    </div>
  </section>;
}

function Releases() {
  // Use the same documented builds as the account page, not mockup version labels.
  function entry(build:string, title:string, items:string[]) {
    return <article>
      <div><strong>{build}</strong><time dateTime="2026-12">2026.12</time></div>
      <div><h3>{title}</h3><ul>{items.map(item=><li key={item}>{item}</li>)}</ul></div>
    </article>;
  }
  return <section className="pcsf-support pcsf-changes">
    {trialVersion==='0.12.5' && entry('安卓内测 v0.12.5','晴日与光序',[
      '课堂签到、教师快问与学生快答','取消选文件后保留上传页','作业、批阅、消息与小铃',
    ])}
    {entry('联网体验版','我的与设置',[
      '个人资料、我的课程和学习记录','晴日与光序个性化预览','通知、隐私和设备管理',
    ])}
    {entry('安卓内测 v0.12.3','首页与课程空间',['师生首页与课程切换','双主题导航和系统返回'])}
  </section>;
}

export function DesktopSupport({ page,move,back }: Props) {
  if(page==='about') return <About move={move}/>;
  if(page==='features') return <Features/>;
  if(page==='changelog') return <Releases/>;
  return <section className="pcsf-support pcsf-terms">
    <h2>用户服务协议摘要</h2>
    <TrialNotice mobile expandTerms/>
    <button type="button" aria-label="返回关于铃后" onClick={back ?? (()=>move('about'))}><ArrowLeft/>关于铃后</button>
  </section>;
}
