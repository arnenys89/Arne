const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let contextId='',me=null,initData=null,classes=[],campuses=[],permissions=[],activeCampus='',activeQueueCampus='',activeTab='request',managerJobs=[],managerUsers=[];
const types={toets:'Toets',examen:'Examen',cursus:'Cursus',taak:'Taak',andere:'Andere'};
const statuses={submitted:'Ingediend',in_progress:'In behandeling',printed:'Gedrukt'};
async function api(path,options={}){const response=await fetch(path,{...options,headers:{accept:'application/json',...(options.headers||{})}});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'Er ging iets mis (HTTP '+response.status+').');return data;}
function notice(message,error=false){$('notice').textContent=message;$('notice').classList.toggle('error',error);}
function has(permission){return Boolean(initData?.superadmin||permissions.includes('*')||permissions.includes(permission));}
function statusPill(status){return '<span class="status-pill '+esc(status)+'">'+esc(statuses[status]||status)+'</span>';}
function dateText(value){if(!value)return 'Zo snel mogelijk';const d=new Date(value+'T12:00:00');return d.toLocaleDateString('nl-BE',{day:'2-digit',month:'2-digit',year:'numeric'});}
function apiUrl(path){return path+(path.includes('?')?'&':'?')+'organizationUnitId='+encodeURIComponent(contextId);}
async function start(){
 try{
  me=await api('/api/me');
  $('identity').textContent=(me.user.display_name||me.user.email)+' · '+me.user.email+(me.superadmin?' · Superadmin':'');
  const contexts=me.contexts||[];
  const requested=new URLSearchParams(location.search).get('organizationUnitId');
  if(requested&&contexts.some(c=>c.id===requested))contextId=requested;
  else if(contexts.length===1)contextId=contexts[0].id;
  if(!contextId){
   $('context-panel').classList.remove('hidden');
   $('context-select').innerHTML='<option value="">Kies een organisatiecontext…</option>'+contexts.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');
   $('message').textContent='Kies eerst de organisatiecontext waarin je wilt werken.';
   $('context-select').addEventListener('change',async e=>{if(e.target.value){contextId=e.target.value;const u=new URL(location.href);u.searchParams.set('organizationUnitId',contextId);history.replaceState({},'',u);await loadApp();}});
   return;
  }
  $('context-panel').classList.remove('hidden');
  $('context-select').innerHTML=contexts.map(c=>'<option value="'+esc(c.id)+'" '+(c.id===contextId?'selected':'')+'>'+esc(c.name)+'</option>').join('');
  $('context-select').addEventListener('change',async e=>{if(e.target.value){contextId=e.target.value;const u=new URL(location.href);u.searchParams.set('organizationUnitId',contextId);history.replaceState({},'',u);await loadApp();}});
  await loadApp();
 }catch(error){notice(error.message,true);$('message').textContent='De Drukkerij kon niet worden geladen.';}
}
async function loadApp(){
 try{
  initData=await api('/api/drukkerij/init?organizationUnitId='+encodeURIComponent(contextId));managerUsers=[];
  campuses=initData.campuses||[];classes=initData.classes||[];permissions=initData.permissions||[];
  if(!campuses.length){$('message').textContent='Er is geen drukkerij gekoppeld aan deze organisatiecontext.';return;}
  activeCampus=initData.selectedCampusId||campuses[0].id;
  $('campus-select').innerHTML=campuses.map(c=>'<option value="'+esc(c.id)+'" '+(c.id===activeCampus?'selected':'')+'>'+esc(c.name)+'</option>').join('');
  $('campus-hint').textContent=initData.lastCampusId===activeCampus?'Je laatst gebruikte drukkerij is geselecteerd.':'Je keuze wordt onthouden voor je volgende bezoek.';
  $('message').textContent='Actieve organisatie: '+initData.organizationUnit.name+'.';
  $('app-panel').classList.remove('hidden');
  const queueCampusIds=initData.queueCampusIds||[];activeQueueCampus=queueCampusIds.includes(activeCampus)?activeCampus:(queueCampusIds[0]||'');
  $('queue-tab').classList.toggle('hidden',queueCampusIds.length===0);
  $('queue-campus-select').innerHTML=campuses.filter(c=>queueCampusIds.includes(c.id)).map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');
  $('queue-campus-select').value=activeQueueCampus;
  $('queue-campus-select').onchange=async e=>{activeQueueCampus=e.target.value;await loadQueue();};
  $('manager-tab').classList.toggle('hidden',!has('print.read_all'));
  $('counts-tab').classList.toggle('hidden',!has('print.manage_class_counts'));
  renderClasses();renderFilters();renderCountTable();
  $('campus-select').onchange=async e=>{activeCampus=e.target.value;await api('/api/drukkerij/preference',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({organizationUnitId:contextId,campusId:activeCampus})});$('campus-hint').textContent='Deze drukkerij is onthouden voor je volgende bezoek.';renderClasses();if(activeTab==='queue')await loadQueue();};
  $('class-select').onchange=updateClassCount;
  $('teacher-copies').onchange=()=>{$('teacher-count-wrap').classList.toggle('hidden',!$('teacher-copies').checked);suggestCopies();};
  $('teacher-count').oninput=suggestCopies;
  $('color-mode').onchange=()=>{$('color-motivation-wrap').classList.toggle('hidden',$('color-mode').value!=='kleur');$('color-motivation').required=$('color-mode').value==='kleur';};
  $('print-type').onchange=()=>{$('other-label-wrap').classList.toggle('hidden',$('print-type').value!=='andere');$('other-description').required=$('print-type').value==='andere';};
  $('request-form').onsubmit=submitJob;
  $('refresh-mine').onclick=loadMine;$('refresh-queue').onclick=loadQueue;$('refresh-manager').onclick=loadManager;
  $('filter-year').onchange=loadManager;$('filter-type').onchange=loadManager;$('filter-class').onchange=loadManager;$('filter-user').onchange=loadManager;
  document.querySelectorAll('.print-tab').forEach(button=>button.onclick=()=>showTab(button.dataset.tab));
  await loadMine();
  if(has('print.queue'))await loadQueue();
  if(has('print.read_all'))await loadManager();
  if(has('print.manage_class_counts'))renderCountTable();
 }catch(error){notice(error.message,true);}
}
function renderClasses(){
 const filtered=classes.filter(c=>c.campus_id===activeCampus);
 $('class-select').innerHTML='<option value="">Selecteer een klas…</option>'+filtered.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.display_name)+' · '+esc(c.school_year_label)+'</option>').join('');
 $('pupil-count').textContent='—';$('count-source').textContent='Selecteer een klas';$('pupil-warning').classList.add('hidden');
}
function selectedClass(){return classes.find(c=>c.id===$('class-select').value);}
function updateClassCount(){
 const c=selectedClass();if(!c){$('pupil-count').textContent='—';$('count-source').textContent='Selecteer een klas';$('pupil-warning').classList.add('hidden');return;}
 const n=Number(c.pupil_count)||0;$('pupil-count').textContent=n;$('count-source').textContent=c.pupil_count_source==='manual'?'Handmatig vastgelegd':'Op basis van leerlinginschrijvingen';
 $('pupil-warning').classList.toggle('hidden',n>0);suggestCopies();
}
function suggestCopies(){const c=selectedClass(),pupils=Number(c?.pupil_count)||0,teacher=$('teacher-copies').checked?Math.max(1,Number($('teacher-count').value)||1):0;$('copies').value=Math.max(1,pupils+teacher);}
function renderFilters(){
 const years=initData.schoolYears||[];
 $('filter-year').innerHTML='<option value="">Alle schooljaren</option>'+years.map(y=>'<option value="'+esc(y.id)+'">'+esc(y.label)+'</option>').join('');
 $('filter-class').innerHTML='<option value="">Alle klassen</option>'+classes.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.display_name)+' · '+esc(c.campus_name)+'</option>').join('');
}
function renderCountTable(){
 if(!has('print.manage_class_counts'))return;
 $('count-rows').innerHTML=classes.map(c=>'<tr><td>'+esc(c.display_name)+'</td><td>'+esc(c.campus_name)+'</td><td>'+esc(c.school_year_label)+'</td><td><input class="count-input" type="number" min="0" max="500" value="'+Number(c.pupil_count||0)+'" data-count-class="'+esc(c.id)+'"></td><td><button class="small-btn" data-save-count="'+esc(c.id)+'">Opslaan</button></td></tr>').join('')||'<tr><td colspan="5" class="empty-row">Geen klassen beschikbaar.</td></tr>';
 $('count-rows').querySelectorAll('[data-save-count]').forEach(button=>button.onclick=async()=>{const id=button.dataset.saveCount,input=$('count-rows').querySelector('[data-count-class="'+CSS.escape(id)+'"]');try{const result=await api('/api/drukkerij/classes/'+encodeURIComponent(id)+'/count?organizationUnitId='+encodeURIComponent(contextId),{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({organizationUnitId:contextId,pupilCount:Number(input.value)})});const row=classes.find(c=>c.id===id);if(row){row.pupil_count=result.pupilCount;row.pupil_count_source='manual';}notice('Klasgrootte opgeslagen.');renderClasses();renderCountTable();}catch(e){notice(e.message,true);}});
}
function showTab(tab){
 activeTab=tab;document.querySelectorAll('.print-tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
 document.querySelectorAll('.print-tab-panel').forEach(p=>p.classList.toggle('hidden',p.id!=='tab-'+tab));
 if(tab==='mine')loadMine();if(tab==='queue')loadQueue();if(tab==='manager')loadManager();if(tab==='counts')renderCountTable();
}
async function submitJob(event){
 event.preventDefault();const file=$('file').files[0];if(!file){notice('Voeg eerst een PDF-bestand toe.',true);return;}
 const c=selectedClass();if(!c){notice('Selecteer eerst een klas.',true);return;}
 if($('color-mode').value==='kleur'&&!$('color-motivation').value.trim()){notice('Een motivatie voor kleur is verplicht.',true);return;}
 const form=new FormData();form.append('organizationUnitId',contextId);form.append('campusId',activeCampus);form.append('classId',c.id);
 form.append('printType',$('print-type').value);form.append('otherDescription',$('other-description').value.trim());form.append('colorMode',$('color-mode').value);form.append('colorMotivation',$('color-motivation').value.trim());
 form.append('noPunch',String($('no-punch').checked));form.append('teacherCopies',String($('teacher-copies').checked));form.append('teacherCopiesCount',$('teacher-count').value);
 form.append('copies',$('copies').value);form.append('desiredDate',$('desired-date').value);form.append('file',file,file.name);
 const button=$('submit-job');button.disabled=true;button.textContent='Bezig met indienen…';
 try{await api('/api/drukkerij/jobs',{method:'POST',body:form});notice('Je drukwerkopdracht is ingediend.');$('request-form').reset();$('color-motivation-wrap').classList.add('hidden');$('teacher-count-wrap').classList.add('hidden');$('other-label-wrap').classList.add('hidden');renderClasses();await loadMine();showTab('mine');}
 catch(error){notice(error.message,true);}finally{button.disabled=false;button.textContent='Drukwerk indienen';}
}
function jobCard(job,actions=false){
 const details=[job.campus_name,job.school_year_label,job.print_type==='andere'&&job.other_description?job.other_description:types[job.print_type],job.copies+' exemplaren',job.color_mode==='kleur'?'Kleur':'Zwart-wit',job.color_mode==='kleur'&&job.color_motivation?'Motivatie: '+job.color_motivation:'',job.no_punch?'Niet perforeren':'',job.teacher_copies?'Leraarenexemplaren: '+job.teacher_copies_count:'', 'Gewenst: '+dateText(job.desired_date)].filter(Boolean);
 const file='<a class="job-file" href="'+esc(apiUrl('/api/drukkerij/files/'+encodeURIComponent(job.id)))+'" target="_blank" rel="noopener">PDF openen · '+esc(job.original_filename)+'</a>';
 let controls='';
 if(actions&&job.status!=='printed')controls=(job.status==='submitted'?'<button class="secondary-btn" data-status="'+esc(job.id)+'" data-next="in_progress">In behandeling nemen</button>':'')+'<button class="primary-btn" data-status="'+esc(job.id)+'" data-next="printed">Markeer als gedrukt</button>';
 return '<article class="job-card"><div class="job-main"><div class="job-title">'+esc(job.class_code_snapshot)+' · '+esc(types[job.print_type]||job.print_type)+' '+(job.user_name?'— '+esc(job.user_name):'')+'</div><div class="job-meta">'+details.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>'+file+'</div><div class="job-actions">'+statusPill(job.status)+controls+'</div></article>';
}
function wireStatus(container){
 container.querySelectorAll('[data-status]').forEach(button=>button.onclick=async()=>{button.disabled=true;try{await api('/api/drukkerij/jobs/'+encodeURIComponent(button.dataset.status)+'/status?organizationUnitId='+encodeURIComponent(contextId),{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({organizationUnitId:contextId,status:button.dataset.next})});notice(button.dataset.next==='printed'?'Opdracht als gedrukt geregistreerd.':'Opdracht in behandeling genomen.');await loadQueue();if(has('print.read_all'))await loadManager();}catch(e){notice(e.message,true);button.disabled=false;}});
}
async function loadMine(){
 try{const data=await api('/api/drukkerij/jobs?view=mine&organizationUnitId='+encodeURIComponent(contextId));$('mine-list').innerHTML=(data.jobs||[]).map(j=>jobCard(j)).join('')||'<div class="empty-state">Je hebt nog geen drukwerkopdrachten ingediend.</div>';}
 catch(e){$('mine-list').innerHTML='<div class="empty-state">'+esc(e.message)+'</div>';}
}
function localIso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
async function loadQueue(){
 if(!has('print.queue'))return;
 try{const data=await api('/api/drukkerij/jobs?view=queue&campusId='+encodeURIComponent(activeQueueCampus)+'&organizationUnitId='+encodeURIComponent(contextId));const jobs=data.jobs||[];
  const today=new Date(),todayIso=localIso(today),tomorrow=new Date(today);tomorrow.setDate(today.getDate()+1);const tomorrowIso=localIso(tomorrow);
  const byDate=new Map();for(const job of jobs){const date=job.desired_date||todayIso;const key=date<=todayIso?todayIso:date;if(!byDate.has(key))byDate.set(key,[]);byDate.get(key).push(job);}
  const ordered=[...byDate.keys()].sort();if(!ordered.includes(todayIso))ordered.unshift(todayIso);
  $('queue-list').innerHTML=ordered.map((date,index)=>{const items=byDate.get(date)||[];const title=date===todayIso?'Vandaag':date===tomorrowIso?'Morgen':new Date(date+'T12:00:00').toLocaleDateString('nl-BE',{weekday:'long',day:'2-digit',month:'long'});return '<div class="queue-day">'+esc(title)+' · '+items.length+'</div>'+(items.map(j=>jobCard(j,true)).join('')||'<div class="empty-state">Geen opdrachten voor '+esc(title.toLowerCase())+'.</div>');}).join('');
  wireStatus($('queue-list'));
 }catch(e){$('queue-list').innerHTML='<div class="empty-state">'+esc(e.message)+'</div>';}
}
async function loadManager(){
 if(!has('print.read_all'))return;
 try{
  const params=new URLSearchParams({view:'all',organizationUnitId:contextId});
  if($('filter-year').value)params.set('schoolYearId',$('filter-year').value);
  if($('filter-type').value)params.set('type',$('filter-type').value);
  if($('filter-class').value)params.set('classId',$('filter-class').value);
  if($('filter-user').value)params.set('userId',$('filter-user').value);
  const data=await api('/api/drukkerij/jobs?'+params.toString());managerJobs=data.jobs||[];
  const selected=$('filter-user').value;if(!managerUsers.length)managerUsers=[...new Map(managerJobs.map(j=>[j.user_id,{id:j.user_id,name:j.user_name||j.user_email,email:j.user_email}])).values()];
  $('filter-user').innerHTML='<option value="">Alle gebruikers</option>'+managerUsers.map(u=>'<option value="'+esc(u.id)+'">'+esc(u.name)+' · '+esc(u.email)+'</option>').join('');
  if(selected&&managerUsers.some(u=>u.id===selected))$('filter-user').value=selected;
  $('manager-list').innerHTML=managerJobs.map(j=>jobCard(j)).join('')||'<div class="empty-state">Geen drukwerkopdrachten gevonden met deze filters.</div>';
 }catch(e){$('manager-list').innerHTML='<div class="empty-state">'+esc(e.message)+'</div>';}
}
$('context-select').addEventListener('change',()=>{});
start();
