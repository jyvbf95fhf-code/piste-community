export function timestampFrom(now=Date.now){
 const value=typeof now==='function'?now():now;
 const time=value instanceof Date?value.getTime():typeof value==='string'?Date.parse(value):Number(value);
 return Number.isFinite(time)?new Date(time).toISOString():null;
}

export function elapsedSeconds(start,end=Date.now()){
 const from=Date.parse(start||'');
 const to=end instanceof Date?end.getTime():typeof end==='string'?Date.parse(end):typeof end==='function'?Number(end()):Number(end);
 return Number.isFinite(from)&&Number.isFinite(to)?Math.max(0,Math.floor((to-from)/1000)):null;
}

export function trackAgeAtRelief(search){
 const recorded=search?.trackAgeAtSearchStart;
 if(Number.isFinite(recorded)&&recorded>=0)return Math.floor(recorded);
 const laid=Date.parse(search?.track_finished_at||'');
 const started=Date.parse(search?.search_started_at||'');
 return Number.isFinite(laid)&&Number.isFinite(started)&&started>=laid?Math.floor((started-laid)/1000):null;
}

export function formatLiveTrackAge(seconds){
 if(!Number.isFinite(seconds)||seconds<0)return null;
 return seconds<60?`${Math.floor(seconds)} s`:formatTrackAge(seconds);
}

export function formatElapsed(seconds){
 if(!Number.isFinite(seconds)||seconds<0)return 'Indisponible';
 const value=Math.floor(seconds),hours=Math.floor(value/3600),minutes=Math.floor(value%3600/60),remaining=value%60;
 return `${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(remaining).padStart(2,'0')}`;
}

export function formatTimestamp(value){
 if(!value||!Number.isFinite(Date.parse(value)))return 'Indisponible';
 return new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'medium'}).format(new Date(value));
}

export function formatTrackAge(seconds){
 if(!Number.isFinite(seconds)||seconds<0)return 'Indisponible';
 const totalMinutes=Math.floor(seconds/60);
 const days=Math.floor(totalMinutes/1440),hours=Math.floor(totalMinutes/60)%24,minutes=totalMinutes%60;
 if(days)return `${days} j ${String(hours).padStart(2,'0')} h ${String(minutes).padStart(2,'0')} min`;
 if(hours)return `${hours} h ${String(minutes).padStart(2,'0')} min`;
 return `${minutes} min`;
}
