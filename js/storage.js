const KEY='math-drills-v1';
const blank=()=>({version:1,settings:{},sessions:[],incorrect:{},theme:'light',lastSkill:'multiplication'});
export let storageAvailable=true;
export function load() { try {const value=JSON.parse(localStorage.getItem(KEY)); if(!value||value.version!==1)return blank();return {...blank(),...value};}catch{storageAvailable=false;return blank();} }
export const data=load();
export function save() {try {localStorage.setItem(KEY,JSON.stringify(data));storageAvailable=true;}catch{storageAvailable=false;} }
export function aggregate(id) { const sessions=data.sessions.filter(s=>!id||s.skill===id);const records=sessions.flatMap(s=>s.records);const times=records.filter(r=>!r.skipped).map(r=>r.ms);return {sessions:sessions.length,attempts:records.length,correct:records.filter(r=>r.correct).length,incorrect:records.filter(r=>!r.correct&&!r.skipped).length,skipped:records.filter(r=>r.skipped).length,accuracy:records.length?Math.round(records.filter(r=>r.correct).length/records.length*100):0,average:times.length?times.reduce((a,b)=>a+b,0)/times.length:0,fastest:times.length?Math.min(...times):0,best:Math.max(0,...sessions.map(s=>s.best)),duration:sessions.reduce((a,s)=>a+s.duration,0),last:sessions.at(-1)?.date}; }
