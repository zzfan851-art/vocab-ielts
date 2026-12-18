export const sets={
 ielts:[
 ['A negligible change in rainfall','几乎可忽略','显著','季节性'],
 ['The survey yielded new insights.','产生','屈服','让路'],
 ['The effect was transient.','短暂的','不可逆的','稳定的'],
 ['The graph shows a gradual decline. Which verb fits?','fell steadily','plummeted','fluctuated'],
 ['Only adults were surveyed. Claim: Children would answer differently.','NOT GIVEN','TRUE','FALSE'],
 ['A link was observed, but the cause is unclear.','Correlation only','Proof of cause','No relationship'],
 ['The trial was extended owing to delays. Why?','It fell behind schedule','It cost less','It ended early'],
 ['Most, though not all, participants agreed.','A majority agreed','Everyone agreed','Half agreed'],
 ['The species may recover if hunting stops.','Recovery is possible','Recovery is certain','Hunting is essential']
 ],
 cet4:[
 ['apply for a scholarship','申请','应用','涂抹'],['a reliable source','可靠的','罕见的','私人的'],['reduce waste','减少','拒绝','重复'],
 ['She is interested ___ music.','in','to','on'],['Please avoid ___ late.','arriving','arrive','to arrive'],['The news ___ surprising.','is','are','were'],
 ['The library opens daily except Mondays. When is it closed?','Monday','Sunday','Friday'],
 ['The class moved online due to snow. Why?','Bad weather','No seats','A holiday'],
 ['Free entry for students with ID. What is required?','Student identification','A fee','A booking']
 ],
 cet6:[
 ['address a persistent shortage','应对','地址','演讲'],['a plausible explanation','看似合理的','已证实的','不相关的'],['mitigate the impact','缓解','衡量','夸大'],
 ['The results are consistent ___ our predictions.','with','for','by'],['The initiative was aimed at ___ inequality.','reducing','reduce','reduced'],['The policy may inadvertently widen the gap.','unintentionally','inevitably','initially'],
 ['Sales rose after the advert, but prices also fell. Can we credit the advert alone?','No, price is another factor','Yes, sales rose','No, sales fell'],
 ['The sample excluded commuters. Which claim is least supported?','Commuters prefer cycling','The sample was restricted','Not everyone was represented'],
 ['Far from solving congestion, the extra lanes induced more traffic.','Road expansion backfired','Traffic disappeared','Travel declined']
 ]
}
export const skills=['词义','语境','阅读']
export function assess(mode,answers){
 const scores=skills.map((_,i)=>sets[mode].slice(i*3,i*3+3).filter((q,k)=>q[1]===answers[i*3+k]).length)
 return {scores,focus:skills[scores.indexOf(Math.min(...scores))]}
}
export function split(minutes){
 const first=Math.round(minutes*.5),second=Math.round(minutes*.3)
 return [first,second,minutes-first-second]
}

// Use only the learner's mastered entries as prompts. Revisit misses first.
export function bridgeItems(words,records,previous=[],limit=5){
  const missed=new Set(Array.isArray(previous)?previous:[]);
  const pool=words.filter(item=>item.translation&&records?.[item.word]?.status==="mastered");
  for(let i=pool.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [pool[i],pool[j]]=[pool[j],pool[i]];
  }
  return pool.sort((a,b)=>Number(missed.has(b.word))-Number(missed.has(a.word))).slice(0,limit);
}
