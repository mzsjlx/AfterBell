import {scheduledOn, shiftDay, weekday} from './student-schedule';
import type {Group,Term} from './study';

const monday=(date:string)=>shiftDay(date,1-weekday(date));
export const weekIndex=(term:Term,date:string)=>
  Math.round((Date.parse(monday(date))-Date.parse(monday(term.startsOn)))/604800000);
export const mondayAt=(term:Term,index:number)=>shiftDay(monday(term.startsOn),7*index);
export const weeksOf=(term:Term)=>Array.from({length:weekIndex(term,term.endsOn)+1},(_,i)=>i);

export function weekDays(term:Term,index:number,rows:Group[]) {
  const first=mondayAt(term,index);
  return Array.from({length:7},(_,i)=>{
    const date=shiftDay(first,i);
    const items=rows.filter(g=>scheduledOn(g,date,term)).sort((a,b)=>a.startMin-b.startMin || a.endMin-b.endMin);
    return {date,items};
  });
}

// The API stores minutes, not a school's bell schedule. Twelve reference rows
// align morning, afternoon and evening classes. Show extra hours only as needed.
const hours=[8,9,10,11,14,15,16,17,18,19,20,21];
export const periodNumber=(hour:number)=>hours.indexOf(hour)+1;
function span(group:Group) {
  // A few minutes either side of a bell shouldn't spill into a third cell.
  const tolerance=Math.min(10,Math.floor((group.endMin-group.startMin)/3));
  const start=Math.floor((group.startMin+tolerance)/60);
  return {start,end:Math.max(start+1,Math.ceil((group.endMin-tolerance)/60))};
}
export function periodText(g:Group) {
  const {start,end}=span(g);
  const a=periodNumber(start), b=periodNumber(end-1);
  if (!a || !b || b-a!==end-start-1) return '';
  return (a===b?a:a+'–'+b)+' 节';
}
export function axisFor(groups:Group[]) {
  const axis=new Set(hours);
  for(const g of groups){
    const {start,end}=span(g);
    for(let h=start;h<end;h++) axis.add(h);
  }
  return [...axis].sort((a,b)=>a-b);
}
// Overlaps (including multiple classes in one slot) must retain separate hit targets.
export function stackClasses(sorted:Group[],axis:number[]) {
  const stacks:{start:number;end:number;groups:Group[]}[]=[];
  for(const group of sorted){
    const interval=span(group);
    const start=axis.indexOf(interval.start)+1;
    const end=axis.indexOf(interval.end-1)+2;
    const last=stacks.at(-1);
    if(last && start<last.end) {
      last.groups.push(group);
      last.end=Math.max(last.end,end);
    } else stacks.push({start,end,groups:[group]});
  }
  return stacks;
}
