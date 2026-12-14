import {randomInt,pick,shuffle,factors,divisible} from './math.js';
import {getSkill} from './skills.js';
export function parseList(value) { return String(value).trim() ? [...new Set(String(value).split(',').map(n=>Number(n.trim())))] : []; }
export function validateSettings(skill,s) {
 if (!Number.isInteger(s.min)||!Number.isInteger(s.max)||s.min<1||s.max<s.min||s.max>9999) return 'Use whole-number bounds from 1 to 9,999, with minimum no greater than maximum.';
 const cap = skill.divisors?9999:skill.id==='all-factors'?500:100;
 if(s.max>cap) return `For this drill, use a maximum of ${cap} or less.`;
 for(const key of ['tables','divisors']) if(skill[key]) { const values=parseList(s[key]); if(values.some(v=>!Number.isInteger(v)||v<1||v>100)) return `Enter ${key} as comma-separated whole numbers from 1 to 100.`; if(key==='divisors'&&!values.length) return 'Choose at least one divisor.'; }
 const [lo,hi]=bounds(s); if(lo>hi) return 'The digit setting and number range do not overlap.';
 if(skill.tables && parseList(s.tables).length && !parseList(s.tables).some(n=>n>=lo&&n<=hi)) return 'At least one selected table must be inside the number range.';
 if(skill.divisors) { const ds=parseList(s.divisors); if(!ds.some(d=>Math.ceil(lo/d)*d<=hi)) return 'This range contains no multiples of the chosen divisors. Expand the range.'; if(!ds.some(d=>d>1&&(lo<hi||lo%d!==0))) return 'This range cannot produce a No answer. Expand it or choose another divisor.'; }
 if(![...skill.formats,'mixed'].includes(s.format)) return 'Choose a supported exercise format.';
 if(![0,10,20,30,50,100].includes(s.count)||![0,1,3,5,10,15].includes(s.duration)) return 'Choose a valid session length.';
 if(!Number.isFinite(s.questionTimer)||s.questionTimer<0||s.questionTimer>300||!Number.isFinite(s.feedback)||s.feedback<0||s.feedback>1500) return 'Question timer must be 0–300 seconds and feedback 0–1,500 ms.';
 return '';
}
export function bounds(s) { return s.digits==='any'?[s.min,s.max]:[Math.max(s.min,10**(Number(s.digits)-1)),Math.min(s.max,10**Number(s.digits)-1)]; }
function numericOptions(answer) { const set=new Set([answer]); for(let i=0;set.size<4;i++) { const candidate=answer+pick([-1,1])*randomInt(1,Math.max(4,Math.ceil(answer*.3))); if(candidate>=0)set.add(candidate); if(i>50)set.add(answer+i); } return shuffle([...set]); }
export function generate(id,s,recent=[]) {
 let q; for(let attempt=0;attempt<24;attempt++) { q=make(id,s); q.key=JSON.stringify([q.prompt,q.answer]); if(!recent.includes(q.key)) break; } return q;
}
function make(id,s) {
 const skill=getSkill(id); const [lo,hi]=bounds(s); const n=()=>randomInt(lo,hi); const tableList=parseList(s.tables).filter(v=>v>=lo&&v<=hi); const a=skill.tables&&tableList.length?pick(tableList):n(), b=n();
 const format=s.format==='mixed'?pick(skill.formats):s.format;
 let q={skill:id,format,answer:0,prompt:'',data:{a,b}};
 if(id==='multiplication') {q.answer=a*b;q.prompt=`${a} × ${b} = ${format==='blank'?'___':'?'}`;}
 if(id==='division') {q.answer=b;q.prompt=`${a*b} ÷ ${a} = ?`;}
 if(id==='pairs') {q.answer=b;q.prompt=`${a} × ___ = ${a*b}`;}
 if(id==='find-multiples') {q.answer=a*b;q.prompt=`What is positive multiple #${b} of ${a}?`;}
 if(skill.divisors) {
  const yes=Math.random()<.5, ds=parseList(s.divisors);
  const candidates=ds.filter(d=>yes?Math.ceil(lo/d)*d<=hi:d>1&&(lo<hi||lo%d!==0));
  const d=pick(candidates); let value;
  if(yes)value=randomInt(Math.ceil(lo/d),Math.floor(hi/d))*d;
  else {value=n(); if(value%d===0)value=value<hi?value+1:value-1;}
  q.answer=divisible(value,d); q.data={value,d};
  q.prompt=id==='factors'?`Is ${d} a factor of ${value.toLocaleString('en-US')}?`:id==='multiples'?`Is ${value.toLocaleString('en-US')} a multiple of ${d}?`:`Is ${value.toLocaleString('en-US')} divisible by ${d}?`;
 }
 if(id==='all-factors') {
  q.answer=factors(a); q.prompt=`Select all factors of ${a}.`; q.data={value:a};
  const wrong=shuffle(Array.from({length:Math.max(a+5,12)},(_,i)=>i+1).filter(v=>a%v!==0)).slice(0,Math.max(4,9-q.answer.length));
  q.options=shuffle([...q.answer,...wrong]);
 }
 if(format==='choice')q.options=numericOptions(q.answer);
 return q;
}
export function isCorrect(q,value) { if(Array.isArray(q.answer))return Array.isArray(value)&&value.length===q.answer.length&&q.answer.every(v=>value.includes(v)); return value===q.answer; }
export const answerText=q=>Array.isArray(q.answer)?q.answer.join(', '):typeof q.answer==='boolean'?(q.answer?'Yes':'No'):String(q.answer);
