import type {Group} from './study';

// The original shelf uses drawing families, so new subjects need no bitmap or custom cover.
const themes=[/电路原理|电工|电子学/,/信号|通信|物理/,/数字|计算机|编程/,/实验|实践/,/语文|文学|哲学/,/数学|代数|微积/,/英语|外语|法语|德语/,/历史|近代史|古代史|中国史/];
function scene(group:Group) {
  const index=themes.findIndex(pattern=>pattern.test(group.name));
  if(index!==-1) return index;
  return Array.from(group.code||group.courseId).reduce((v,c)=>(v+c.charCodeAt(0))%4,0);
}
function Drawing({index:i}:{index:number}) {
  const waves=<>
    <path d="M0 121C85 121 88 22 250 8V190H0" opacity=".26"/>
    <path d="M0 41C99 22 147 150 250 48V190H0" opacity=".29"/>
    <path d="M0 168C120 172 145 14 250 71V190H0" opacity=".36"/>
  </>;
  const line='#fff';
  return <svg viewBox="0 0 250 190" preserveAspectRatio="none" fill="currentColor" stroke={line} strokeWidth=".8">
    {i===0 && <>{waves}<path d="M0 151H68V139H116V100H250" fill="none" strokeWidth="2"/>
      <circle cx="68" cy="151" r="4"/><circle cx="217" cy="100" r="4"/></>}
    {i===1 && <>{waves}
      {Array.from({length:26},(_,j)=><path key={j} d={`M${104+j*6} ${135-j*2}V190`} opacity=".55" stroke="currentColor" strokeWidth="2"/>)}
      <path d="M0 84Q37 131 69 53T126 56T170 79T210 68T250 59" fill="none" strokeWidth="4"/>
      <path d="M0 84Q37 131 69 53T126 56T170 79T210 68T250 59" fill="none" stroke="#ff893d" strokeWidth="2"/></>}
    {i===2 && <>{[0,1,2,3].map(j=><path key={j} d={`M0 ${93+j*29}H47v-18H90v-24H145v-27H200V${j*29}H250V190H0Z`} opacity=".34"/>)}
      <path d="M0 126H62V99H100v27H142V99H184v27H250" fill="none" strokeWidth="2"/></>}
    {i===3 && <>{[0,35,72].map((x,j)=><path key={j} d={`M${x} 190Q${30+x} ${10+x} 250 ${x}V190Z`} opacity=".36"/>)}
      {Array.from({length:12},(_,j)=><circle key={j} cx={175+(j%4)*16} cy={114+Math.floor(j/4)*16} r="2.6" fill="white"/>)}</>}
    {i===4 && [0,1,2,3,4].map(j=><path key={j} d={Array.from({length:82},(_,k)=>{
      const h=Math.sin(k/10+j*2)*22+Math.cos(k/4+j)*5+Math.sin(k*11)*2;
      return (k?'L':'M')+k*3.1+' '+(65+j*26+h);
    }).join('')+'V190H0Z'} opacity={.18+j*.095}/>)}
    {i===5 && <g fill="none" stroke="currentColor" opacity=".72">{Array.from({length:24},(_,j)=><g key={j}>
      <path d={`M0 ${90+j*5}Q40 ${26+j*4} 94 ${89+j*3}T250 ${40+j*10}`}/>
      <path d={`M${j*12-75} 190Q${j*10} 80 ${j*10+55} ${82+Math.cos(j/4)*51}`}/>
    </g>)}</g>}
    {i>5 && <g strokeWidth="1.4">
      <path d="M0 145H250V190H0Z" opacity=".48"/>
      {i===6 ? <><path d="M78 185V92H95V81Q97 34 142 25Q186 32 189 81V92H206V185Z" opacity=".47"/>
        <path d="M142 3V28M122 88Q119 47 142 26Q164 48 162 88M76 95H209M76 107H209M76 157H209M45 184V92L53 57L61 92V184M12 185V118L21 89L30 118V185" fill="none"/>
        {Array.from({length:8},(_,j)=><rect key={j} x={82+j*16} y="115" rx="5" width="10" height="35" opacity=".67"/>)}</> :
        <>{[0,1].map(j=><g key={j} transform={`translate(${j*-33} ${j*44})`}>
          <path d="M67 71Q158 60 178 15Q198 57 279 71L254 88H92Z" opacity=".72"/>
          <path d="M88 84H262V126H88Z" opacity=".55"/>
          {Array.from({length:11},(_,k)=><path key={k} d={`M${99+k*15} 84v41`} strokeWidth="3"/>)}
        </g>)}<path d="M0 172L250 145V190H0Z" opacity=".88"/></>}
    </g>}
  </svg>;
}
export function ShelfCover({group,mini,subtitle,extra}:{group:Group;mini?:boolean;subtitle?:string;extra?:string}) {
  const i=scene(group);
  return <span className="pcc-volume" data-art={i} aria-hidden="true">
    <Drawing index={i}/>
    {!mini && <><strong data-length={group.name.length>6?'long':'short'}>{group.name}</strong>
      <small>{subtitle}</small>{extra && <small>{extra}</small>}</>}
  </span>;
}
