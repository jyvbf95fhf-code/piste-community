export const levels=[
 {name:'Membre',min:0},
 {name:'Premium',min:0},
 {name:'Élite',min:20},
 {name:'Platinum',min:50},
 {name:'Diamant',min:100},
 {name:'Master',min:250},
 {name:'Légende',min:500}
];
export function fieldRank(count,premium){
 for(let i=levels.length-1;i>=2;i--)if(count>=levels[i].min)return i;
 return premium?1:0;
}
export function rankTitle(rank,premium){
 return rank===2&&premium?'Premium Élite':levels[rank]?.name||'Membre';
}
export function progress(count){
 const next=levels.slice(2).find(l=>l.min>count);
 return next?{next:next.name,goal:next.min,left:next.min-count}:null;
}
