import test from 'node:test';
import assert from 'node:assert/strict';
import {skills,preset} from '../js/skills.js';
import {generate,validateSettings,isCorrect,bounds} from '../js/generators.js';
import {factors,primeFactors,isPrime,hcf,lcm,power,multiples} from '../js/math.js';
const bruteFactors=n=>Array.from({length:n},(_,i)=>i+1).filter(d=>n%d===0);
for(const skill of skills)for(const level of ['easy','medium','hard'])test(`${skill.name}: ${level}, every format, 300 samples`,()=>{
 const base=preset(skill,level);assert.equal(validateSettings(skill,base),'');
 for(const format of [...skill.formats,'mixed']){let yes=0,no=0;
 for(let i=0;i<300;i++){const q=generate(skill.id,{...base,format});const {a,b,value,d}=q.data;
 assert.ok(skill.formats.includes(q.format));
 if(['multiplication','find-multiples'].includes(skill.id))assert.equal(q.answer,a*b);
 if(['division','pairs'].includes(skill.id))assert.equal(q.answer,b);
 if(skill.divisors){assert.ok(value>=base.min&&value<=base.max);assert.equal(q.answer,value%d===0);q.answer?yes++:no++;}
 if(skill.id==='all-factors')assert.deepEqual(q.answer,bruteFactors(value));
 if(q.options){assert.equal(new Set(q.options).size,q.options.length);if(q.format==='choice')assert.equal(q.options.filter(v=>v===q.answer).length,1);if(q.format==='multi'){assert.ok(q.answer.every(v=>q.options.includes(v)));assert.ok(q.options.some(v=>!q.answer.includes(v)));}}
 assert.equal(isCorrect(q,q.answer),true);
 }
 if(skill.divisors){assert.ok(yes>80);assert.ok(no>80);}
 }
});
test('bounds and impossible settings',()=>{const s=skills[0],p=preset(s);for(const overrides of [{min:0},{min:20,max:10},{max:101},{tables:'x'},{tables:'99'},{digits:'3'},{feedback:-1}])assert.ok(validateSettings(s,{...p,...overrides}));assert.deepEqual(bounds({...p,digits:'2'}),[10,12]);const d=skills[2];for(const overrides of [{divisors:'1'},{min:1,max:1,divisors:'2'},{min:2,max:2,divisors:'2'},{divisors:''}])assert.ok(validateSettings(d,{...preset(d),...overrides}));});
test('restricted tables, divisors, and singleton mixed cases',()=>{for(let i=0;i<300;i++){const q=generate('multiplication',{...preset(skills[0]),tables:'7'});assert.equal(q.data.a,7);const s={...preset(skills[2]),min:6,max:6,divisors:'2,5'};assert.equal(validateSettings(skills[2],s),'');const r=generate('divisibility',s);assert.equal(r.data.value,6);assert.equal(r.answer,r.data.d===2);}});
test('recent questions and unordered selection',()=>{const s=preset(skills[0]);let recent=[];for(let i=0;i<100;i++){const q=generate('multiplication',s,recent);assert.ok(!recent.includes(q.key));recent=[...recent.slice(-5),q.key];}const q=generate('all-factors',preset(skills[6]));assert.ok(isCorrect(q,[...q.answer].reverse()));assert.ok(!isCorrect(q,q.answer.slice(1)));});
test('math utility edge cases',()=>{assert.deepEqual(factors(1),[1]);assert.equal(isPrime(1),false);assert.equal(isPrime(2),true);assert.equal(isPrime(49),false);assert.deepEqual(primeFactors(60),[2,2,3,5]);assert.equal(hcf(18,24),6);assert.equal(lcm(8,12),24);assert.equal(lcm(0,12),0);assert.equal(power(2,4),16);assert.deepEqual(multiples(7,5),[7,14,21,28,35]);});
