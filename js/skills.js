export const formats = {numeric:'Numerical input',blank:'Fill in the blank',boolean:'Yes / No',choice:'Single choice',multi:'Multiple selection',rapid:'Rapid recognition',mixed:'Mix compatible formats'};
export const skills = [
 {id:'multiplication',name:'Multiplication recall',description:'Make your times tables second nature.',example:'7 × 8 = ?',formats:['numeric','choice','blank'],tables:true},
 {id:'division',name:'Division recall',description:'Find the quotient, without hesitation.',example:'56 ÷ 7 = ?',formats:['numeric','choice'],tables:true},
 {id:'divisibility',name:'Divisibility recognition',description:'Spot numbers that divide exactly.',example:'Is 72 divisible by 8?',formats:['boolean','rapid'],divisors:true},
 {id:'rules',name:'Divisibility rules',description:'Recognise divisibility in larger numbers.',example:'Is 1,254 divisible by 3?',formats:['boolean','rapid'],divisors:true},
 {id:'factors',name:'Factor recognition',description:'Recognise the building blocks of a number.',example:'Is 6 a factor of 42?',formats:['boolean','rapid'],divisors:true},
 {id:'multiples',name:'Multiple recognition',description:'Recognise numbers in a times table.',example:'Is 45 a multiple of 9?',formats:['boolean','rapid'],divisors:true},
 {id:'all-factors',name:'Finding all factors',description:'Find every number that divides exactly.',example:'Select all factors of 24.',formats:['multi']},
 {id:'find-multiples',name:'Finding multiples',description:'Move confidently along a times table.',example:'The fifth positive multiple of 7?',formats:['numeric','choice'],tables:true},
 {id:'pairs',name:'Factor pairs',description:'Complete the pair that makes the product.',example:'6 × ___ = 48',formats:['blank','choice'],tables:true}
];
export const getSkill = id => skills.find(s => s.id === id);
export function preset(skill, level='medium') {
 const range = skill.id === 'rules' ? {easy:[10,99],medium:[100,999],hard:[1000,9999]} : skill.divisors ? {easy:[2,50],medium:[10,144],hard:[100,999]} : skill.id === 'all-factors' ? {easy:[2,24],medium:[12,60],hard:[24,144]} : {easy:[1,6],medium:[1,12],hard:[2,25]};
 const [min,max] = range[level] || range.medium;
 return {difficulty:level,min,max,digits:'any',tables:'',divisors:skill.id==='rules'?'2,3,5,9,10':'2,3,4,5,6,7,8,9,10,11,12',format:skill.formats[0],count:20,duration:0,questionTimer:0,feedback:180,repeat:false,review:false};
}
