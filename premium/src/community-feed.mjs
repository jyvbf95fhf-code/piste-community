// Remote, account-bound Community projection. Failed writes retain their command ID.
export function createCommunityFeed({baseStore,ownerId,paged=false,wide=()=>false,getOwnerId=()=>ownerId,call,getActivePostId=()=>null,onChange=()=>{}}={}){
 let loaded=false,disposed=false,snapshot={version:1,ownerId,posts:[],profiles:[]},epoch=0,targets=new Map(),pending=new Map(),refreshes=new Map(),error='';
 const active=()=>!disposed&&getOwnerId()===ownerId;
 const profiles=()=>[...new Map([...baseStore.listProfiles(),...snapshot.profiles].map(p=>[p.id,p])).values()];
 let limit=5,more=false,profileRev='',nextPage=null;
 function options(count=limit){
  if(!paged)return {};
  return {window:{limit:wide()?100:count,profileRev,maps:snapshot.posts.filter(p=>p.mapRev).map(p=>[p.id,p.mapRev]),known:snapshot.posts.map(p=>[p.id,p.previewRev])}};
 }
 function expand(data){
  if(!paged||!data?.order)return data;
  if(!active()||data.ownerId!==ownerId)throw Error('Le compte a changé.');
  const rows=new Map(snapshot.posts.map(p=>[p.id,p]));
  for(const p of data.posts){
   if(p.reuseMap){
    const cached=rows.get(p.id);
    if(!cached?.mapRev||cached.mapRev!==p.mapRev)throw Error('Actualisez la carte.');
    p.attachment.fields.map=cached.attachment.fields.map;
    delete p.reuseMap;
   }
   rows.set(p.id,p);
  }
  const posts=data.order.map(id=>rows.get(id));
  if(posts.some(p=>!p)||(!data.profiles&&profileRev!==data.profileRev))throw Error('Actualisez le fil.');
  return {...data,posts,profiles:data.profiles??snapshot.profiles};
 }
 async function fullPost(postId){
  if(!active())throw Error('Le compte a changé.');
  const value=await call({operation:'community-feed-snapshot',postId});
  validate(value);
  return value.posts.find(p=>p.id===postId)||null;
 }
 function loadMore(){
  if(!active()||!more||error||wide())return;
  if(nextPage)return nextPage;
  nextPage=refresh({count:limit+5}).catch(()=>{}).finally(()=>{nextPage=null;});
  return nextPage;
 }
 const validate=value=>{
  if(!active())throw Error('Le compte a changé.');
  if(value?.version!==1||value.ownerId!==ownerId||!Array.isArray(value.posts)||!Array.isArray(value.profiles))throw Error('Fil Communauté indisponible.');
 };
 const accept=(value,detailChanged=false)=>{
  validate(value);
  const next={version:1,ownerId,posts:value.posts,profiles:value.profiles};
  const windowChanged=value.order&&(more!==value.more||(!wide()&&limit!==value.limit));
  if(value.order){if(!wide())limit=value.limit;more=value.more;}
  profileRev=value.profileRev||'';
  const changed=windowChanged||!loaded||!!error||JSON.stringify(next)!==JSON.stringify(snapshot);
  loaded=true;
  if(changed)snapshot=structuredClone(next);
  error='';
  if(changed||detailChanged)onChange();
 };
 async function refresh({postId,count=limit}={}){
  if(!active())return;
  const key=postId?'post:'+postId:'feed';
  if(paged&&!postId&&refreshes.has(key)&&(count>limit||wide()))return refreshes.get(key).then(()=>active()&&(count>limit||wide())&&more?refresh({count}):undefined);
  if(refreshes.has(key))return refreshes.get(key);
  const ticket=epoch,initialDetail=getActivePostId();
  const task=(async()=>{
   try{
    const raw=await call({operation:'community-feed-snapshot',...(postId?{postId}:options(count))});
    if(!active()||ticket!==epoch)return;
    const value=expand(raw);
    validate(value);
    if(postId){
     const post=value.posts.find(p=>p.id===postId)||null;
     const changed=JSON.stringify(targets.get(postId))!==JSON.stringify(post);
     targets.set(postId,structuredClone(post));
     const profiles=[...new Map([...snapshot.profiles,...value.profiles].map(p=>[p.id,p])).values()];
     const posts=post?snapshot.posts:snapshot.posts.filter(p=>p.id!==postId);
     accept({...value,profiles,posts},changed);
    }else{
     // Only a detail still open outside the feed needs a separate visibility check.
     const id=getActivePostId();
     if(id&&id===initialDetail&&!value.posts.some(p=>p.id===id)){
      await refresh({postId:id});
      if(!active()||ticket!==epoch)return;
      if(id===getActivePostId())value.profiles=[...value.profiles,...snapshot.profiles];
     }
     const current=getActivePostId();
     let removed=false;
     for(const key of targets.keys()){
      if(key!==current||current===initialDetail&&value.posts.some(p=>p.id===key)){
       targets.delete(key);
       if(key===current)removed=true;
      }
     }
     accept(value,removed);
    }
   }catch(e){if(active()&&ticket===epoch){if([401,403].includes(e.status)){targets.clear();snapshot={version:1,ownerId,posts:[],profiles:[]};profileRev='';more=false;}error=e.message;onChange();}throw e;}
   finally{refreshes.delete(key);}
  })();
  refreshes.set(key,task);
  return task;
 }
 async function command(action,payload={}){if(!active())throw Error('Le compte a changé.');const key=JSON.stringify({action,...payload});let entry=pending.get(key);if(entry?.flight)return entry.flight;if(!entry){entry={body:{operation:'community-feed-command',commandId:crypto.randomUUID(),action,...payload}};pending.set(key,entry);}if(new TextEncoder().encode(JSON.stringify(entry.body)).length>=200000)throw Error('Le tracé est trop volumineux. Choisissez une piste plus courte.');const ticket=++epoch;entry.flight=(async()=>{try{const value=expand(await call({...entry.body,...options()}));if(ticket!==epoch)throw Error('Une autre modification est en cours. Actualisez le fil.');if(payload.postId){
 const previous=snapshot.posts.find(p=>p.id===payload.postId);
 const updated=value.posts.find(p=>p.id===payload.postId);
 const detail=targets.get(payload.postId);
 if(paged&&detail&&updated&&previous?.mapRev&&updated.mapRev===previous.mapRev&&detail.attachment?.fields?.map&&['toggle-like','add-comment','delete-comment'].includes(action)){
  targets.set(payload.postId,{...updated,attachment:{...updated.attachment,fields:{...updated.attachment.fields,map:detail.attachment.fields.map}}});
 }else if(['delete-post','hide-post'].includes(action))targets.delete(payload.postId);else if((paged&&getActivePostId()===payload.postId)||!value.posts.some(p=>p.id===payload.postId)){const target=await call({operation:'community-feed-snapshot',postId:payload.postId});if(!active()||ticket!==epoch)throw Error('Le compte a changé.');validate(target);targets.set(payload.postId,target.posts.find(p=>p.id===payload.postId)||null);value.profiles=[...value.profiles,...target.profiles];}else if(targets.has(payload.postId))targets.set(payload.postId,value.posts.find(p=>p.id===payload.postId));}let createdPost=null;if(action==='create-post'){
  if(typeof value.createdPostId!=='string'||!value.createdPostId||entry.createdPostId&&entry.createdPostId!==value.createdPostId)throw Error('Confirmation de publication indisponible. Actualisez le fil.');
  entry.createdPostId=value.createdPostId;createdPost=value.posts.find(p=>p.id===entry.createdPostId)||null;
  if(!createdPost){const target=await call({operation:'community-feed-snapshot',postId:entry.createdPostId});if(!active()||ticket!==epoch)throw Error('Le compte a changé.');if(target?.version!==1||target.ownerId!==ownerId||!Array.isArray(target.posts)||!Array.isArray(target.profiles))throw Error('Confirmation de publication indisponible. Actualisez le fil.');createdPost=target.posts.find(p=>p.id===entry.createdPostId)||null;value.profiles=[...value.profiles,...target.profiles];}
  targets.set(entry.createdPostId,createdPost);if(!createdPost){accept(value);throw Error('Publication créée, mais devenue inaccessible. Actualisez le fil.');}
 }accept(value);pending.delete(key);return action==='create-post'?structuredClone(createdPost):value;}finally{entry.flight=null;}})();return entry.flight;}
 const overrides={viewerId:ownerId,getFeed:({query=''}={})=>active()?structuredClone(snapshot.posts.filter(p=>!query||String(p.text||'').toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr')))):[],getVisiblePost:id=>active()?structuredClone((targets.has(id)?targets.get(id):snapshot.posts.find(p=>p.id===id))||null):null,getProfile:id=>active()?structuredClone(profiles().find(p=>p.id===id)||null):null,listProfiles:()=>active()?structuredClone(profiles()):[],getState:()=>({...baseStore.getState(),viewerId:ownerId,profiles:active()?profiles():[],posts:active()?structuredClone(snapshot.posts):[]}),getRelation:id=>{try{return baseStore.getRelation(id);}catch{return {isSelf:id===ownerId,contactStatus:'none',following:false,followedBy:false};}},refreshFeed:refresh,getFeedStatus:()=>({error,loading:!loaded&&!error,paged,more:more&&!error}),loadMore,fullPost,createPost:draft=>{const source=draft.source,fields={};for(const field of source?.fields||[])if(source.data?.[field]!==undefined)fields[field]=structuredClone(source.data[field]);return command('create-post',{post:{text:String(draft.text||'').trim(),visibility:draft.visibility||'contacts',...(source?{attachment:{type:source.type,sourceId:source.id,readOnly:true,fields}}:{})}});},makeOwnPostPrivate:async postId=>{const post=paged?await fullPost(postId):overrides.getVisiblePost(postId);if(!post||post.authorId!==ownerId||post.attachment?.type!=='session')throw Error('Publication inaccessible.');return command('create-post',{post:{text:post.text||'',visibility:'private',type:'session',attachment:post.attachment}});},toggleLike:postId=>command('toggle-like',{postId}),addComment:(postId,text)=>command('add-comment',{postId,text}),deleteOwnComment:(postId,commentId)=>command('delete-comment',{postId,commentId}),deleteOwnPost:postId=>command('delete-post',{postId}),hidePost:postId=>command('hide-post',{postId}),reportPost:(postId,reason)=>command('report-post',{postId,reason}),updateOwnProfile:patch=>command('update-profile',patch)};
 const store=new Proxy({}, {get(_,key){if(key in overrides)return overrides[key];const value=baseStore[key];return typeof value==='function'?value.bind(baseStore):value;}});
 return {store,refresh,dispose(){disposed=true;epoch++;snapshot={version:1,ownerId,posts:[],profiles:[]};pending.clear();targets.clear();}};
}
