// Display only information already present in the authorized track.
export function gpsDelay(ms){
 const s=Math.max(0,Math.floor(ms/1000));
 return [s>=3600?Math.floor(s/3600)+' h':'',s>=60?Math.floor(s/60)%60+' min':'',s%60+' s'].filter(Boolean).join(' ');
}
export function gpsJournal(track,kind=''){
 const segments=track?.segments;
 if(!Array.isArray(segments)||segments.length<2)return '';
 const entries=[];
 let last;
 for(const segment of segments){
  if(!segment?.length)continue;
  const next=segment[0].timestamp;
  if(Number.isFinite(last)&&Number.isFinite(next)&&next>last){
   const time=at=>new Date(at).toLocaleTimeString('fr-FR');
   entries.push(`<li>${time(last)} → ${time(next)} · ${gpsDelay(next-last)}</li>`);
  }
  last=segment.at(-1).timestamp;
 }
 if(!entries.length)return '';
 const label=kind==='pose'?' · pose':kind==='search'?' · recherche':'';
 return `<section data-gps-journal><h3>Journal GPS${label}</h3><p>Intervalles entre segments, pauses comprises. Aucun trajet interpolé.</p><ol>${entries.join('')}</ol></section>`;
}
export function gpsAgeMessage(last,now=Date.now()){
 return Number.isFinite(last)&&now-last>=15000?'Position GPS non actualisée · dernier point il y a '+gpsDelay(now-last):'';
}
export function coachingGpsAlert(p,state,now=Date.now()){
 if(!p||!['LAYING','SEARCH_RUNNING'].includes(p.phase)||p.trackingState==='paused')return '';
 const pose=p.phase==='LAYING';
 if(p.role===(pose?(p.poseRecorder??'traceur'):'driver'))return state.gpsAlert||'';
 return gpsAgeMessage((pose?p.pose:p.search)?.segments?.at(-1)?.at(-1)?.timestamp,now);
}
