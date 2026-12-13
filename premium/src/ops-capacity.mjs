// The origin estimate and localStorage have separate limits. Neither measures
// free space on the phone. Never probe capacity by writing test data.
export function capacityRisk(estimate,localChars){
 const {quota,usage}=estimate||{};
 if(Number.isFinite(quota)&&quota>0&&Number.isFinite(usage)&&usage>=0&&
    (usage>=quota*.9||quota-usage<10*1024*1024))return true;
 return localChars>=2*1024*1024;
}

export function createCapacityMonitor({estimate,clock=Date.now}){
 let checked=-Infinity,low=false,flight;
 return async function check(localChars){
  if(clock()-checked>=60000&&!flight){
   checked=clock();
   flight=Promise.resolve().then(estimate).then(result=>{low=capacityRisk(result,0);})
    .catch(()=>{low=false;}).finally(()=>{flight=null;});
  }
  await flight;
  return low||capacityRisk(null,localChars);
 };
}
