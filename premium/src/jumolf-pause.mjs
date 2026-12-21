// Pause the interface only. Keep account utilities and existing data preferences available.
export function pausedJumolf(type,{settings,utility}){
 const home='<a class="back-link" href="/">← Accueil</a>';
 if(['premium','access-code','device-reset'].includes(type))return home+utility();
 if(type==='settings')return home+'<section class="jumolf-settings card"><h1>Autorisations JUMOLF</h1>'+settings()+'</section>';
 return home+'<section class="card jumolf-panel"><h1>JUMOLF</h1><p>En cours de développement</p><a class="jumolf-text-link" href="/jumolf/settings">Mes autorisations</a></section>';
}
