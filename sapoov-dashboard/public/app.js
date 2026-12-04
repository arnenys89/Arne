const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iconSvg = icon => { const paths = {"shopping-cart":"<path d=\"M3 4h2l2.5 12h11L21 8H6\"/><circle cx=\"10\" cy=\"20\" r=\"1.5\"/><circle cx=\"18\" cy=\"20\" r=\"1.5\"/><path d=\"M9 11h9\"/>","calendar":"<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M7 3v4m10-4v4M3 10h18M7 14h3m3 0h4m-10 3h3\"/>","graduation-cap":"<path d=\"m2 9 10-5 10 5-10 5z\"/><path d=\"M6 11v5c3 3 9 3 12 0v-5m4-2v7\"/>","calendar-check":"<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M7 3v4m10-4v4M3 10h18m4 5 2 2 4-5\"/>","book-open":"<path d=\"M3 5c4-1 7 0 9 2v13c-2-2-5-3-9-2zM21 5c-4-1-7 0-9 2v13c2-2 5-3 9-2z\"/>","layout-dashboard":"<rect x=\"3\" y=\"3\" width=\"8\" height=\"8\" rx=\"1\"/><rect x=\"13\" y=\"3\" width=\"8\" height=\"5\" rx=\"1\"/><rect x=\"13\" y=\"10\" width=\"8\" height=\"11\" rx=\"1\"/><rect x=\"3\" y=\"13\" width=\"8\" height=\"8\" rx=\"1\"/>","network":"<circle cx=\"12\" cy=\"12\" r=\"3\"/><circle cx=\"4\" cy=\"4\" r=\"2\"/><circle cx=\"20\" cy=\"4\" r=\"2\"/><circle cx=\"4\" cy=\"20\" r=\"2\"/><circle cx=\"20\" cy=\"20\" r=\"2\"/><path d=\"m10 10-4-4m8 4 4-4m-8 8-4 4m8-4 4 4\"/>","clipboard-list":"<rect x=\"5\" y=\"4\" width=\"14\" height=\"17\" rx=\"2\"/><path d=\"M9 4V2h6v2M9 10h6m-6 4h6m-6 4h4\"/>","compass":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m15.5 8.5-2.5 6-6 2.5 2.5-6z\"/>","printer":"<path d=\"M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2\"/><path d=\"M6 14h12v7H6z\"/><path d=\"M18 12h.01\"/>"}; const path = paths[icon] || '<circle cx="12" cy="12" r="8"/><path d="M12 8v8m-4-4h8"/>'; return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>'; };
let me=null, dashboardShortcuts=[],shortcutOptions=null,editingShortcut=null, users=[], dashboardApps=[], allDashboardApps=[], adminApps=[], roles=[], assignments=[], organizationUnits=[], accessScopes=[], roleScopes=[], sourceMappings=[], membershipRows=[], selectedOrganizationUnit=null, availableContexts=[], contextPath={koepel:'',schoolbestuur:'',school:'',locatie:''}, education={classes:[],campuses:[],school_years:[]}, personnel=[], students=[], selectedApp='', selectedUser='', editingRole=null;
async function api(path,options={}) {
 const response=await fetch(path,{...options,headers:{'accept':'application/json','content-type':'application/json',...(options.headers||{})}});
 const data=await response.json().catch(()=>({}));
 if(!response.ok) throw new Error(data.error||`HTTP ${response.status}`);
 return data;
}
function notice(message,error=false){$('notice').textContent=message;$('notice').classList.toggle('error',error);}
async function loadAdmin(){
 const [matrix,audit]=await Promise.all([api('/api/admin/rights-matrix'),api('/api/admin/audit')]);
 users=matrix.users;
 adminApps=matrix.applications;
 roles=matrix.roles;
 assignments=(matrix.assignments||[]).map(x=>({...x,scope:JSON.parse(x.scope_json||'{}')}));
 organizationUnits=matrix.organizationUnits||[];
 accessScopes=matrix.accessScopes||[];
 roleScopes=matrix.roleScopes||[];
 sourceMappings=matrix.sourceMappings||[];
 membershipRows=matrix.memberships||[];
 const accessCounts=new Map(),unitById=new Map(organizationUnits.map(unit=>[unit.id,unit]));
 const within=(nodeId,ancestorId)=>{let current=unitById.get(nodeId),guard=0;while(current&&guard++<=organizationUnits.length){if(current.id===ancestorId)return true;current=unitById.get(current.parent_id);}return false;};
 for(const x of accessScopes){
  if(Number(x.enabled)!==1||Number(x.scope_verified)!==1)continue;
  const memberships=membershipRows.filter(m=>m.user_id===x.user_id&&Number(m.enabled)===1&&Number(m.scope_verified)===1);
  if(!memberships.some(m=>within(m.organization_unit_id,x.organization_unit_id)||within(x.organization_unit_id,m.organization_unit_id)))continue;
  if(!accessCounts.has(x.user_id))accessCounts.set(x.user_id,new Set());
  accessCounts.get(x.user_id).add(x.application_id);
 }
 users=users.map(u=>({...u,application_count:accessCounts.get(u.id)?.size||0}));
 if(!selectedApp||!adminApps.some(x=>x.id===selectedApp))selectedApp=adminApps[0]?.id||'';
 if(!selectedUser||!users.some(x=>x.id===selectedUser))selectedUser=users[0]?.id||'';
 renderAdmin();
 renderRightsMatrix();
 renderSourceMappings();
 $('audit').innerHTML=audit.events.map(e=>`<div class="audit-row"><b>${esc(e.action)}</b><span>${esc(e.actor_email)}</span><small>${esc(e.created_at)}</small></div>`).join('')||'<p class="muted">Nog geen wijzigingen.</p>';
}
function renderAdmin(){
 $('user-count').textContent=users.length;
 $('user-list').innerHTML=users.map(u=>`<button class="user-item ${u.id===selectedUser?'selected':''}" data-user="${esc(u.id)}"><b>${esc(u.display_name||u.email)}</b><small>${esc(u.email)}</small><span>${u.application_count} toepassingen</span></button>`).join('')||'<p class="muted">Er zijn nog geen gebruikers geregistreerd. Een gebruiker verschijnt na de eerste beveiligde aanmelding.</p>';
 $('app-select').innerHTML=adminApps.map(a=>`<option value="${esc(a.id)}" ${a.id===selectedApp?'selected':''}>${esc(a.name)}</option>`).join('');
 const app=adminApps.find(a=>a.id===selectedApp), appRoles=roles.filter(r=>r.application_id===selectedApp);
 $('access-audience').value=app?.access_audience||'';
 $('role-count').textContent=appRoles.length;
 $('role-list').innerHTML=appRoles.map(r=>`<div class="role-item"><div><b>${esc(r.name)}</b><p>${esc(r.description)}</p><small>${esc((r.permissions||[]).join(' · ')||'Geen rechten gedefinieerd')}</small></div><div class="role-actions"><button class="small-btn" data-edit-role="${esc(r.id)}">Aanpassen</button><button class="small-btn danger" data-delete-role="${esc(r.id)}">Verwijderen</button></div></div>`).join('')||'<p class="muted">Nog geen rollen voor deze toepassing.</p>';
 const user=users.find(u=>u.id===selectedUser), userRoles=assignments.filter(x=>x.user_id===selectedUser&&x.application_id===selectedApp);
 $('selected-user').textContent=user?(user.display_name||user.email):'Selecteer een gebruiker';
 $('selected-email').textContent=user?.email||'';
 $('assigned-list').innerHTML=userRoles.map(x=>`<div class="assigned-role"><span>${esc(x.role_name)}<br><small>${esc(JSON.stringify(x.scope||{}))}</small></span><button class="small-btn danger" data-revoke="${esc(x.role_id)}" aria-label="Recht verwijderen">Verwijderen</button></div>`).join('')||'<p class="muted">Geen rollen toegewezen voor deze toepassing.</p>';
 $('assign-role').innerHTML='<option value="">Kies een rol…</option>'+appRoles.filter(r=>!userRoles.some(x=>x.role_id===r.id)).map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
 $('assign-role').disabled=!user;
 $('assign-button').disabled=!user||!appRoles.some(r=>!userRoles.some(x=>x.role_id===r.id));
 $('role-editor').classList.toggle('hidden',!editingRole);
 if(editingRole){$('role-name').value=editingRole.id?editingRole.name:'';$('role-description').value=editingRole.id?editingRole.description:'';$('role-permissions').value=editingRole.id?(editingRole.permissions||[]).join(', '):'';$('role-editor-title').textContent=editingRole.id?'Rol aanpassen':'Nieuwe rol';}
 renderMemberships();
}
function renderRightsMatrix(){
 const term=$('matrix-search').value.trim().toLowerCase();
 const filtered=users.filter(u=>{const email=String(u.email||'').toLowerCase(),domain=email.includes('@')?email.split('@').pop():'';return (String(u.display_name||'')+' '+email+' '+domain).toLowerCase().includes(term);});
 const children=new Map();for(const unit of organizationUnits){const key=unit.parent_id||'';if(!children.has(key))children.set(key,[]);children.get(key).push(unit);}
 const roots=children.get('')||[],appList=adminApps.filter(a=>a.status!=='hidden'),rolesFor=app=>roles.filter(r=>r.application_id===app.id);
 const accessMap=new Map(accessScopes.map(x=>[x.user_id+'|'+x.application_id+'|'+x.organization_unit_id,Number(x.enabled)===1&&Number(x.scope_verified)===1]));
 const accessPendingMap=new Map(accessScopes.map(x=>[x.user_id+'|'+x.application_id+'|'+x.organization_unit_id,Number(x.enabled)===1&&Number(x.scope_verified)!==1]));
 const roleMap=new Map(roleScopes.map(x=>[x.user_id+'|'+x.application_id+'|'+x.role_id+'|'+x.organization_unit_id,Number(x.enabled)===1&&Number(x.scope_verified)===1]));
 const rolePendingMap=new Map(roleScopes.map(x=>[x.user_id+'|'+x.application_id+'|'+x.role_id+'|'+x.organization_unit_id,Number(x.enabled)===1&&Number(x.scope_verified)!==1]));
 const ownWidth=appList.reduce((sum,a)=>sum+1+rolesFor(a).length,0);
 const width=node=>ownWidth+(children.get(node.id)||[]).reduce((sum,c)=>sum+width(c),0);
 const depth=node=>Math.max(0,...(children.get(node.id)||[]).map(c=>1+depth(c)));
 const maxDepth=Math.max(0,...roots.map(depth)),totalRows=2*maxDepth+3,headerRows=Array.from({length:totalRows},()=>[]);
 const addNodeHeader=(node,level)=>{
  const kids=children.get(node.id)||[];
  headerRows[2*level].push('<th colspan="'+width(node)+'" class="matrix-org-head matrix-level-'+level+'" title="'+esc(node.name)+'">'+esc(node.name)+' <small>'+esc(({koepel:'Koepel',schoolbestuur:'Schoolbestuur',school:'School',locatie:'Campus/vestiging'}[node.unit_type]||node.unit_type))+'</small></th>');
  for(const a of appList){
   const rr=rolesFor(a);headerRows[2*level+1].push('<th colspan="'+(1+rr.length)+'" class="matrix-app-head" title="'+esc(a.name)+'">'+esc(a.name)+'</th>');
   const rowspan=kids.length?1:Math.max(1,totalRows-(2*level+2));
   headerRows[2*level+2].push('<th rowspan="'+rowspan+'" class="matrix-subhead">Toegang</th>');
   for(const role of rr)headerRows[2*level+2].push('<th rowspan="'+rowspan+'" class="matrix-subhead" title="'+esc(role.description||role.name)+'">'+esc(role.name)+'</th>');
  }
  for(const child of kids)addNodeHeader(child,level+1);
 };
 for(const root of roots)addNodeHeader(root,0);
 const header='<thead>'+headerRows.map((row,i)=>'<tr>'+(i===0?'<th class="matrix-user-head" rowspan="'+totalRows+'">Gebruiker</th>':'')+row.join('')+'</tr>').join('')+'</thead>';
 const renderCells=(node,user)=>{
  let cells='';
  for(const a of appList){
   const accessKey=user.id+'|'+a.id+'|'+node.id;
   const enabled=accessMap.get(accessKey)===true,pending=accessPendingMap.get(accessKey)===true;
   cells+='<td class="matrix-check"><input type="checkbox" data-org-access data-user="'+esc(user.id)+'" data-app="'+esc(a.id)+'" data-org-unit="'+esc(node.id)+'" title="'+(pending?'Legacytoegang niet bevestigd; vink aan om dit bereikanker expliciet te bevestigen.':'Toegang binnen dit bereikanker')+'" aria-label="Toegang '+esc(a.name)+' voor '+esc(user.email)+' binnen '+esc(node.name)+'" '+(enabled?'checked':'')+'>'+(pending?'<small class="matrix-unverified" title="Legacytoegang niet bevestigd">legacy</small>':'')+'</td>';
   for(const role of rolesFor(a)){
    const roleKey=user.id+'|'+a.id+'|'+role.id+'|'+node.id;
    const assigned=roleMap.get(roleKey)===true,pendingRole=rolePendingMap.get(roleKey)===true;
    cells+='<td class="matrix-check"><input type="checkbox" data-org-role data-user="'+esc(user.id)+'" data-app="'+esc(a.id)+'" data-org-unit="'+esc(node.id)+'" data-role="'+esc(role.id)+'" title="'+(pendingRole?'Legacyrol niet bevestigd; vink aan om dit rolbereik expliciet te bevestigen.':'Rol binnen dit bereikanker')+'" aria-label="Rol '+esc(role.name)+' voor '+esc(user.email)+' binnen '+esc(node.name)+'" '+(assigned?'checked':'')+'>'+(pendingRole?'<small class="matrix-unverified" title="Legacyrol niet bevestigd">legacy</small>':'')+'</td>';
   }
  }
  return cells+(children.get(node.id)||[]).map(child=>renderCells(child,user)).join('');
 };
 let body='';
 for(const user of filtered){body+='<tr><th scope="row" class="matrix-user"><b>'+esc(user.display_name||user.email)+'</b><small>'+esc(user.email)+'</small>'+(user.status!=='active'?'<span class="matrix-status">'+esc(user.status)+'</span>':'')+'</th>'+roots.map(root=>renderCells(root,user)).join('')+'</tr>';}
 if(!filtered.length)body+='<tr><td class="matrix-empty" colspan="'+(1+roots.reduce((n,r)=>n+width(r),0))+'">Geen gebruikers gevonden.</td></tr>';
 $('rights-matrix').innerHTML=header+'<tbody>'+body+'</tbody>';
}



function renderMemberships(){
 const select=$('membership-unit');if(!select)return;
 const user=users.find(item=>item.id===selectedUser);
 $('membership-user-label').textContent=user?(user.display_name||user.email):'Selecteer een gebruiker';
 $('membership-user-email').textContent=user?.email||'';
 const previous=select.value,typeLabel={koepel:'Koepel',schoolbestuur:'Schoolbestuur',school:'School',locatie:'Campus/vestiging'};
 select.innerHTML='<option value="">Selecteer organisatie-eenheid…</option>'+organizationUnits.map(unit=>{
  let depth=0,p=unit;while(p?.parent_id&&depth<5){p=organizationUnits.find(x=>x.id===p.parent_id);depth++;}
  return '<option value="'+esc(unit.id)+'">'+('　'.repeat(depth))+esc(unit.name)+' · '+esc(typeLabel[unit.unit_type]||unit.unit_type)+'</option>';
 }).join('');
 if(previous&&organizationUnits.some(x=>x.id===previous))select.value=previous;
 const rows=membershipRows.filter(row=>row.user_id===selectedUser);
 $('membership-count').textContent=rows.length+' binding(en)';
 $('membership-rows').innerHTML=rows.map(row=>{
  const unit=organizationUnits.find(x=>x.id===row.organization_unit_id);
  return '<tr><td><b>'+esc(unit?.name||row.organization_unit_id)+'</b></td><td>'+esc(typeLabel[unit?.unit_type]||unit?.unit_type||'Onbekend')+'</td><td>'+(Number(row.enabled)===1&&Number(row.scope_verified)===1?'Actief':'Niet actief / niet bevestigd')+'</td><td><button class="small-btn danger" data-membership-delete data-unit="'+esc(row.organization_unit_id)+'">Verwijderen</button></td></tr>';
 }).join('')||'<tr><td colspan="4" class="empty-row">Deze gebruiker heeft nog geen organisatiebinding.</td></tr>';
 $('membership-add').disabled=!user;
}

function renderSourceMappings(){
 const select=$('source-map-unit');
 if(!select)return;
 const previous=select.value;
 const typeLabel={koepel:'Koepel',schoolbestuur:'Schoolbestuur',school:'School',locatie:'Campus/vestiging'};
 select.innerHTML='<option value="">Selecteer organisatie-eenheid…</option>'+organizationUnits.map(unit=>{
  const depth=(()=>{let n=0,p=unit;while(p?.parent_id&&n<5){p=organizationUnits.find(x=>x.id===p.parent_id);n++;}return n;})();
  return '<option value="'+esc(unit.id)+'">'+('　'.repeat(depth))+esc(unit.name)+' · '+esc(typeLabel[unit.unit_type]||unit.unit_type)+'</option>';
 }).join('');
 if(previous&&organizationUnits.some(x=>x.id===previous))select.value=previous;
 $('source-mapping-count').textContent=sourceMappings.length+' koppelingen';
 $('source-map-rows').innerHTML=sourceMappings.map(row=>'<tr><td><b>'+esc(row.organization_name)+'</b><small>'+esc(typeLabel[row.unit_type]||row.unit_type)+'</small></td><td>'+esc(row.source_system.toUpperCase())+'</td><td><code>'+esc(row.source_id)+'</code></td><td>'+esc(row.source_label||'—')+'</td><td>'+(Number(row.active)===1?'Actief':'Inactief')+'</td><td><button class="small-btn danger" data-source-map-delete data-unit="'+esc(row.organization_unit_id)+'" data-system="'+esc(row.source_system)+'" data-source-id="'+esc(row.source_id)+'">Verwijderen</button></td></tr>').join('')||'<tr><td colspan="6" class="empty-row">Nog geen officiële bron-ID’s gekoppeld.</td></tr>';
}

function renderEducation(){
 const classes=education.classes||[], campuses=education.campuses||[], years=education.school_years||[];
 $('class-count').textContent=classes.length;
 $('education-summary').innerHTML=[{label:'Klassen',value:classes.length},{label:'Campussen',value:campuses.length},{label:'Schooljaren',value:years.length}].map(x=>'<div class="education-stat"><b>'+x.value+'</b><span>'+esc(x.label)+'</span></div>').join('');
 const campusValue=$('campus-filter').value, yearValue=$('year-filter').value;
 $('campus-filter').innerHTML='<option value="">Alle campussen</option>'+campuses.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join(''); $('campus-filter').value=campusValue;
 $('year-filter').innerHTML='<option value="">Alle schooljaren</option>'+years.map(y=>'<option value="'+esc(y.id)+'">'+esc(y.label)+'</option>').join(''); $('year-filter').value=yearValue;
 const term=$('class-search').value.trim().toLowerCase();
 const filtered=classes.filter(c=>(!campusValue||c.campus_id===campusValue)&&(!yearValue||c.school_year_id===yearValue)&&(!term||(c.class_code+' '+c.display_name+' '+c.campus_name).toLowerCase().includes(term)));
 $('class-rows').innerHTML=filtered.map(c=>'<tr><td><b>'+esc(c.display_name||c.class_code)+'</b><small>'+esc(c.class_code)+'</small></td><td>'+esc(c.campus_name)+'</td><td>'+esc((years.find(y=>y.id===c.school_year_id)||{}).label||c.school_year_id)+'</td><td><span class="status-pill '+(c.active?'active':'inactive')+'">'+(c.active?'Actief':'Inactief')+'</span></td></tr>').join('')||'<tr><td colspan="4" class="empty-row">Geen klassen gevonden.</td></tr>';
}
function renderPersonnel(){
 $('personnel-count').textContent=personnel.length;
 $('personnel-campus').innerHTML='<option value="">Niet toegewezen</option>'+education.campuses.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');
 $('personnel-rows').innerHTML=personnel.map(p=>'<tr><td><b>'+esc(p.display_name||p.email)+'</b><small>'+esc(p.email)+'</small></td><td>'+esc(p.campus_name||'—')+'</td><td>'+esc(({active:'Actief',inactive:'Niet actief',leave:'Afwezig / verlof',unknown:'Niet ingesteld'})[p.employment_status]||p.employment_status)+'</td><td><button class="small-btn" data-personnel="'+esc(p.user_id)+'">Beheren</button></td></tr>').join('');
}
function renderStudents(){
 $('student-count').textContent=students.count||0;
 $('student-rows').innerHTML=(students.students||[]).map(s=>'<tr><td>'+esc(s.preferred_name||s.first_name)+' '+esc(s.last_name)+'</td><td>'+esc(s.student_number)+'</td><td>'+esc(s.class_code||'—')+'</td><td>'+esc((students.school_years||[]).find(y=>y.id===s.school_year_id)?.label||s.school_year_id||'—')+'</td><td>'+esc(s.status)+'</td></tr>').join('')||'<tr><td colspan="5" class="empty-row">Nog geen leerlinggegevens ingevoerd.</td></tr>';
 $('enrol-student').innerHTML='<option value="">Selecteer leerling</option>'+(students.students||[]).map(s=>'<option value="'+esc(s.id)+'">'+esc(s.first_name+' '+s.last_name+' ('+s.student_number+')')+'</option>').join('');
 $('enrol-year').innerHTML='<option value="">Selecteer schooljaar</option>'+(students.school_years||[]).map(y=>'<option value="'+esc(y.id)+'">'+esc(y.label)+'</option>').join('');
 updateEnrolClasses();
}
function updateEnrolClasses(){const y=$('enrol-year').value;$('enrol-class').innerHTML='<option value="">Selecteer klas</option>'+(students.classes||[]).filter(c=>c.school_year_id===y).map(c=>'<option value="'+esc(c.id)+'">'+esc(c.campus_name+' · '+c.class_code)+'</option>').join('');}
const contextLevels=[
 {type:'koepel',label:'Koepel',placeholder:'Kies een koepel…'},
 {type:'schoolbestuur',label:'Schoolbestuur',placeholder:'Kies een schoolbestuur…'},
 {type:'school',label:'School',placeholder:'Kies een school…'},
 {type:'locatie',label:'Locatie',placeholder:'Kies een locatie…'}
];
function renderContextDropdowns(){
 contextLevels.forEach((level,index)=>{
  const select=$('context-'+level.type);
  const parentId=index===0?'':contextPath[contextLevels[index-1].type];
  const ready=index===0||Boolean(parentId);
  const options=availableContexts.filter(unit=>unit.unit_type===level.type&&(index===0?!unit.parent_id:unit.parent_id===parentId));
  select.innerHTML='<option value="">'+(ready?level.placeholder:'Selecteer eerst '+contextLevels[index-1].label.toLowerCase()+'…')+'</option>'+
   options.map(unit=>'<option value="'+esc(unit.id)+'">'+esc(unit.name)+'</option>').join('');
  select.value=contextPath[level.type]||'';
  select.disabled=!ready||options.length===0;
 });
}
function contextUrl(target){const u=new URL(target,window.location.origin);if(selectedOrganizationUnit)u.searchParams.set('organizationUnitId',selectedOrganizationUnit.id);return u.href;}
function applyContextToLinks(){document.querySelectorAll('.sapoov-side-link').forEach(link=>{const base=link.dataset.baseHref||link.getAttribute('href');if(!link.dataset.baseHref)link.dataset.baseHref=base;link.href=selectedOrganizationUnit?contextUrl(base):base;});}
function renderApps(){
 const needsContext=!selectedOrganizationUnit;
 if(needsContext&&!me?.superadmin){
  $('apps').innerHTML='<div class="message">Kies eerst een organisatiecontext. Je kunt stoppen op koepel-, bestuurs-, school- of locatieniveau.</div>';applyContextToLinks();return;
 }
 $('apps').innerHTML=dashboardApps.map(a=>{
  const internal=['werkplekreservatie','beleidskompas','datawijsheid','drukkerij','sapoov-ai'].includes(a.id);
  const target=a.id==='werkplekreservatie'?'/werkplekreservatie':a.id==='beleidskompas'?'/beleidskompas':a.id==='datawijsheid'?'/datawijsheid':a.id==='drukkerij'?'/drukkerij':a.id==='sapoov-ai'?'/ai':(a.url||'#');
  return `<a class="app" data-app-target="${esc(target)}" href="${needsContext?'#':esc(contextUrl(target))}" ${needsContext?'aria-label="'+esc(a.name)+' — kies eerst een organisatiecontext"':(internal?'':'target="_blank" rel="noopener noreferrer"')}><span class="app-icon">${iconSvg(a.icon)}</span><h3>${esc(a.name)}</h3><p>${esc(a.description)}</p>${needsContext?'<small>Kies een organisatiecontext om te openen</small>':''}</a>`;
 }).join('')||'<div class="message">Er zijn momenteel geen actieve toepassingen beschikbaar binnen deze organisatiecontext.</div>';
 applyContextToLinks();
}
async function selectOrganizationContext(unitId){
 const data=await api('/api/me?organizationUnitId='+encodeURIComponent(unitId));
 const selected=data.selectedOrganizationUnit||availableContexts.find(unit=>unit.id===unitId)||null;
 if(!selected||selected.id!==unitId||!selected.name)throw new Error('De gekozen organisatiecontext kon niet correct worden bevestigd. Vernieuw het dashboard en probeer opnieuw.');
 me=data;selectedOrganizationUnit=selected;dashboardApps=data.applications||[];assignments=data.assignments||[];
 $('message').textContent='Actieve organisatiecontext: '+selected.name+'.';renderApps();await loadShortcuts();
}
async function applyContextLevel(type){
 const index=contextLevels.findIndex(level=>level.type===type);
 for(let i=index+1;i<contextLevels.length;i++)contextPath[contextLevels[i].type]='';
 renderContextDropdowns();
 const selectedId=contextPath[type]||[...contextLevels.slice(0,index)].reverse().map(level=>contextPath[level.type]).find(Boolean)||'';
 try{
  if(selectedId){
   await selectOrganizationContext(selectedId);
   if(pendingAppTarget){const target=pendingAppTarget;pendingAppTarget='';window.location.assign(contextUrl(target));}
  }else{
   selectedOrganizationUnit=null;dashboardApps=me?.superadmin?allDashboardApps:[];
   $('message').textContent=me?.superadmin
    ?'Superadministrator: alle actieve modules zijn zichtbaar. Kies een organisatiecontext; je kunt op elk niveau stoppen.'
    :'Kies de organisatiecontext waarin je wilt werken. Je gegevens blijven beperkt tot je organisatiebinding en toepassingsrechten.';
   renderApps();await loadShortcuts();
  }
 }catch(error){notice(error.message,true);}
}
async function start(){
 try{
  const data=await api('/api/me');me=data;allDashboardApps=data.applications||[];
  $('identity').textContent=(data.user.display_name||data.user.email)+' · '+data.user.email+' · '+(data.superadmin?'Superadmin':'Standaardaccount');
  availableContexts=data.contexts||[];contextPath={koepel:'',schoolbestuur:'',school:'',locatie:''};
  renderContextDropdowns();$('context-picker').classList.toggle('hidden',availableContexts.length===0);
  if(data.superadmin){
   dashboardApps=allDashboardApps;
   $('message').textContent='Superadministrator: alle actieve modules zijn zichtbaar. Kies een koepel, schoolbestuur, school of locatie. Je kunt op elk niveau stoppen.';
   renderApps();
  }else if(availableContexts.length){
   dashboardApps=[];
   $('message').textContent='Kies de organisatiecontext waarin je wilt werken. De keuzelijst toont alleen niveaus binnen je toegewezen organisatiebereik. Je kunt op elk niveau stoppen.';
   renderApps();
  }else{
   $('message').textContent='Er is nog geen globale organisatiebinding aan je account gekoppeld. Laat de superadmin je verbinden met de juiste school, het juiste bestuur of de koepel.';
   dashboardApps=[];renderApps();
  }
  await loadShortcuts();
  if(data.superadmin){
   $('admin-nav').classList.remove('hidden');
   $('admin').classList.add('hidden');
   renderApps();
  }
 }catch(error){notice(error.message,true);$('message').textContent='Dashboardinitialisatie onvolledig: '+error.message;if(dashboardApps.length)renderApps();}
}
let pendingAppTarget='';
contextLevels.forEach(level=>$('context-'+level.type).addEventListener('change',()=>{contextPath[level.type]=$('context-'+level.type).value;applyContextLevel(level.type);}));
$('apps').addEventListener('click',e=>{
 const card=e.target.closest('[data-app-target]');if(!card||selectedOrganizationUnit)return;
 e.preventDefault();pendingAppTarget=card.dataset.appTarget;
 $('context-picker').classList.remove('hidden');
 $('message').textContent='Kies de organisatiecontext waarin je de toepassing wilt openen. Je kunt stoppen op elk niveau.';
 $('context-picker').scrollIntoView({behavior:'smooth',block:'center'});$('context-koepel').focus();
});let adminLoaded=false,adminLoading=false;
$('admin-nav').addEventListener('click',async()=>{
 if(!me?.superadmin)return;
 $('admin').classList.remove('hidden');
 $('admin').scrollIntoView({behavior:'smooth',block:'start'});
 if(adminLoaded||adminLoading)return;
 adminLoading=true;
 $('admin-nav').disabled=true;
 notice('Beheergegevens worden geladen…');
 try{await loadAdmin();adminLoaded=true;notice('Beheergegevens geladen.');}
 catch(error){notice('Het beheer kon niet volledig worden geladen: '+error.message,true);}
 finally{adminLoading=false;$('admin-nav').disabled=false;}
});
$('matrix-search').addEventListener('input',renderRightsMatrix);
$('rights-matrix').addEventListener('change',async e=>{
 const input=e.target.closest('input[data-org-access],input[data-org-role]');if(!input)return;
 const userId=input.dataset.user,applicationId=input.dataset.app,organizationUnitId=input.dataset.orgUnit,checked=input.checked;input.disabled=true;
 try{
  if(input.hasAttribute('data-org-access'))await api('/api/admin/organization-access',{method:'POST',body:JSON.stringify({userId,applicationId,organizationUnitId,enabled:checked})});
  else await api('/api/admin/organization-roles',{method:'POST',body:JSON.stringify({userId,applicationId,roleId:input.dataset.role,organizationUnitId,enabled:checked})});
  await loadAdmin();notice(checked?'Expliciet recht of toegang toegekend.':'Expliciet recht of toegang ingetrokken.');
 }catch(err){input.checked=!checked;input.disabled=false;notice(err.message,true);}
});



$('membership-add').addEventListener('click',async()=>{
 try{
  if(!selectedUser)throw new Error('Selecteer eerst een gebruiker.');
  const organizationUnitId=$('membership-unit').value;if(!organizationUnitId)throw new Error('Selecteer een organisatie-eenheid.');
  await api('/api/admin/organization-memberships',{method:'POST',body:JSON.stringify({userId:selectedUser,organizationUnitId,enabled:true})});
  await loadAdmin();notice('Organisatiebinding bevestigd. De gebruiker blijft binnen dit maximale gegevensbereik.');
 }catch(error){notice(error.message,true);}
});
$('membership-rows').addEventListener('click',async event=>{
 const button=event.target.closest('[data-membership-delete]');if(!button)return;
 if(!confirm('Deze organisatiebinding verwijderen? De gebruiker verliest hiermee het bijbehorende gegevensbereik.'))return;
 try{
  const query=new URLSearchParams({userId:selectedUser,organizationUnitId:button.dataset.unit});
  await api('/api/admin/organization-memberships?'+query.toString(),{method:'DELETE'});await loadAdmin();notice('Organisatiebinding verwijderd.');
 }catch(error){notice(error.message,true);}
});
$('source-map-save').addEventListener('click',async()=>{
 try{
  const payload={organizationUnitId:$('source-map-unit').value,sourceSystem:$('source-map-system').value,sourceId:$('source-map-id').value.trim(),sourceLabel:$('source-map-label').value.trim()};
  if(!payload.organizationUnitId||!payload.sourceId)throw new Error('Kies een organisatie-eenheid en vul het officiële bron-ID in.');
  await api('/api/admin/source-mappings',{method:'POST',body:JSON.stringify(payload)});
  $('source-map-id').value='';$('source-map-label').value='';
  await loadAdmin();notice('Officiële bronkoppeling opgeslagen. De gegevensfiltering kan deze organisatie nu afschermen.');
 }catch(error){notice(error.message,true);}
});
$('source-map-rows').addEventListener('click',async event=>{
 const button=event.target.closest('[data-source-map-delete]');if(!button)return;
 if(!confirm('Deze bronkoppeling verwijderen? De bijbehorende brondata wordt daarna voor niet-superadmins afgeschermd.'))return;
 try{
  const query=new URLSearchParams({organizationUnitId:button.dataset.unit,sourceSystem:button.dataset.system,sourceId:button.dataset.sourceId});
  await api('/api/admin/source-mappings?'+query.toString(),{method:'DELETE'});await loadAdmin();notice('Bronkoppeling verwijderd.');
 }catch(error){notice(error.message,true);}
});
$('user-list').addEventListener('click',e=>{const b=e.target.closest('[data-user]');if(b){selectedUser=b.dataset.user;renderAdmin();}});
$('app-select').addEventListener('change',e=>{selectedApp=e.target.value;editingRole=null;renderAdmin();});
$('save-audience').addEventListener('click',async()=>{try{await api('/api/admin/applications',{method:'POST',body:JSON.stringify({id:selectedApp,accessAudience:$('access-audience').value.trim()})});await loadAdmin();notice('Cloudflare Access-koppeling opgeslagen.');}catch(e){notice(e.message,true);}});
$('new-role').addEventListener('click',()=>{editingRole={};renderAdmin();$('role-name').focus();});
$('cancel-role').addEventListener('click',()=>{editingRole=null;renderAdmin();});
$('save-role').addEventListener('click',async()=>{
 try{const payload={applicationId:selectedApp,name:$('role-name').value.trim(),description:$('role-description').value.trim(),permissions:$('role-permissions').value.split(',').map(x=>x.trim()).filter(Boolean)};
 if(!payload.name)throw new Error('Geef de rol een naam.');
 if(editingRole.id){payload.id=editingRole.id;await api('/api/admin/roles',{method:'PUT',body:JSON.stringify(payload)});}else await api('/api/admin/roles',{method:'POST',body:JSON.stringify(payload)});
 editingRole=null;await loadAdmin();notice('Rol en rechten opgeslagen.');
 }catch(e){notice(e.message,true);}
});
$('role-list').addEventListener('click',async e=>{
 const edit=e.target.closest('[data-edit-role]'),del=e.target.closest('[data-delete-role]');
 if(edit){editingRole=roles.find(r=>r.id===edit.dataset.editRole);renderAdmin();}
 if(del&&confirm('Deze rol definitief verwijderen?')){try{await api('/api/admin/roles?id='+encodeURIComponent(del.dataset.deleteRole),{method:'DELETE'});await loadAdmin();notice('Rol verwijderd.');}catch(err){notice(err.message,true);}}
});
$('assign-button').addEventListener('click',async()=>{try{const roleId=$('assign-role').value;if(!roleId)throw new Error('Kies eerst een rol.');const scopeText=$('assign-scope').value.trim();let scope={};if(scopeText)scope=JSON.parse(scopeText);await api('/api/admin/assignments',{method:'POST',body:JSON.stringify({userId:selectedUser,applicationId:selectedApp,roleId,scope})});await loadAdmin();notice('Recht toegewezen.');}catch(e){notice(e.message,true);}});
$('assigned-list').addEventListener('click',async e=>{const b=e.target.closest('[data-revoke]');if(!b)return;if(!confirm('Deze roltoewijzing verwijderen?'))return;try{await api('/api/admin/assignments?userId='+encodeURIComponent(selectedUser)+'&applicationId='+encodeURIComponent(selectedApp)+'&roleId='+encodeURIComponent(b.dataset.revoke),{method:'DELETE'});await loadAdmin();notice('Recht verwijderd.');}catch(err){notice(err.message,true);}});
$('personnel-rows').addEventListener('click',e=>{const b=e.target.closest('[data-personnel]');if(!b)return;const p=personnel.find(x=>x.user_id===b.dataset.personnel);if(!p)return;$('personnel-user-id').value=p.user_id;$('personnel-number').value=p.staff_number||'';$('personnel-campus').value=p.campus_id||'';$('personnel-status').value=p.employment_status||'unknown';$('personnel-start').value=p.start_date||'';$('personnel-end').value=p.end_date||'';$('personnel-editor').classList.remove('hidden');$('personnel-editor').scrollIntoView({behavior:'smooth',block:'center'});});
$('cancel-personnel').addEventListener('click',()=>$('personnel-editor').classList.add('hidden'));
$('save-personnel').addEventListener('click',async()=>{try{await api('/api/admin/personnel',{method:'POST',body:JSON.stringify({userId:$('personnel-user-id').value,staffNumber:$('personnel-number').value.trim()||null,campusId:$('personnel-campus').value||null,employmentStatus:$('personnel-status').value,startDate:$('personnel-start').value||null,endDate:$('personnel-end').value||null})});$('personnel-editor').classList.add('hidden');await loadAdmin();notice('Personeelsprofiel opgeslagen.');}catch(e){notice(e.message,true);}});
$('save-student').addEventListener('click',async()=>{try{await api('/api/admin/students',{method:'POST',body:JSON.stringify({studentNumber:$('student-number').value.trim(),firstName:$('student-first').value.trim(),lastName:$('student-last').value.trim(),preferredName:$('student-preferred').value.trim()})});$('student-number').value='';$('student-first').value='';$('student-last').value='';$('student-preferred').value='';await loadAdmin();notice('Leerling toegevoegd.');}catch(e){notice(e.message,true);}});
$('enrol-year').addEventListener('change',updateEnrolClasses);
$('save-enrolment').addEventListener('click',async()=>{try{await api('/api/admin/student-enrolments',{method:'POST',body:JSON.stringify({studentId:$('enrol-student').value,schoolYearId:$('enrol-year').value,classId:$('enrol-class').value,startDate:$('enrol-start').value||null})});await loadAdmin();notice('Klasinschrijving opgeslagen.');}catch(e){notice(e.message,true);}});
$('class-search').addEventListener('input',renderEducation);$('campus-filter').addEventListener('change',renderEducation);$('year-filter').addEventListener('change',renderEducation);

async function loadShortcuts(){
 try{
  const query=selectedOrganizationUnit?'?organizationUnitId='+encodeURIComponent(selectedOrganizationUnit.id):'';
  const data=await api('/api/shortcuts'+query);dashboardShortcuts=data.shortcuts||[];renderShortcuts();
 }catch(error){$('shortcut-cards').innerHTML='<div class="message">'+esc(error.message)+'</div>';}
}
function renderShortcuts(){
 const cards=dashboardShortcuts.map(item=>{
  const target=item.openMode==='same'?'':' target="_blank" rel="noopener noreferrer"';
  return '<article class="app shortcut-card"><a class="shortcut-card-link" href="'+esc(item.url)+'"'+target+'><span class="app-icon">'+iconSvg(item.icon)+'</span><h3>'+esc(item.title)+'</h3><p>'+esc(item.description||item.url)+'</p></a><div class="shortcut-card-meta">'+esc(item.category||'Snelkoppeling')+(item.audienceType==='personal'?' · Persoonlijk':item.audienceType==='team'?' · '+esc(item.teamName||'Team'):item.audienceType==='person'?' · Personen':' · '+esc(item.organizationName||'Organisatie'))+'</div>'+(item.canEdit?'<div class="shortcut-card-actions"><button type="button" data-shortcut-edit="'+esc(item.id)+'" title="Aanpassen" aria-label="Snelkoppeling aanpassen">✎</button><button type="button" data-shortcut-delete="'+esc(item.id)+'" title="Verwijderen" aria-label="Snelkoppeling verwijderen">×</button></div>':'')+'</article>';
 }).join('');
 $('shortcut-cards').innerHTML=cards||'<div class="message">Er zijn nog geen snelkoppelingen beschikbaar. Voeg een persoonlijke link toe of maak als beheerder een gedeelde tegel.</div>';
}
async function loadShortcutOptions(unitId=''){
 const query=unitId?'?organizationUnitId='+encodeURIComponent(unitId):'';
 shortcutOptions=await api('/api/shortcuts/options'+query);
 const units=shortcutOptions.organizationUnits||[];
 const users=shortcutOptions.users||[];
 const teams=shortcutOptions.teams||[];
 $('shortcut-unit').innerHTML='<option value="">Selecteer een organisatie…</option>'+units.filter(u=>['koepel','schoolbestuur','school'].includes(u.unit_type)).map(u=>'<option value="'+esc(u.id)+'" data-type="'+esc(u.unit_type)+'">'+esc(u.name)+' · '+esc(({koepel:'Koepel',schoolbestuur:'Schoolbestuur',school:'School'}[u.unit_type]||u.unit_type))+'</option>').join('');
 $('shortcut-team').innerHTML='<option value="">Selecteer een team…</option>'+teams.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+' · '+t.member_count+' leden</option>').join('');
 const userOptions=users.map(u=>'<option value="'+esc(u.id)+'">'+esc(u.display_name||u.email)+' · '+esc(u.email)+'</option>').join('');
 $('shortcut-users').innerHTML=userOptions;$('shortcut-excluded-users').innerHTML=userOptions;
}
function updateShortcutAudience(){
 const audience=$('shortcut-audience').value;
 const shared=me?.superadmin&&audience!=='personal';
 $('shortcut-unit-wrap').classList.toggle('hidden',!shared);
 $('shortcut-team-wrap').classList.toggle('hidden',audience!=='team');
 $('shortcut-users-wrap').classList.toggle('hidden',audience!=='person');
 $('shortcut-exclude-wrap').classList.toggle('hidden',!['team','organization'].includes(audience));
 if(shared&&shortcutOptions){
  const typeFilter=['person','team'].includes(audience)?'school':null;
  const options=[...$('shortcut-unit').options];
  for(const option of options){if(!option.value)continue;option.hidden=Boolean(typeFilter&&option.dataset.type!==typeFilter);}
  const selected=$('shortcut-unit').selectedOptions[0];if(selected&&typeFilter&&selected.dataset.type!==typeFilter)$('shortcut-unit').value='';
 }
}
function selectedValues(select){return [...select.selectedOptions].map(option=>option.value);}
async function openShortcutEditor(item=null){
 editingShortcut=item;
 $('shortcut-editor-title').textContent=item?'Snelkoppeling aanpassen':'Nieuwe snelkoppeling';
 $('shortcut-title').value=item?.title||'';$('shortcut-url').value=item?.url||'';$('shortcut-description').value=item?.description||'';
 $('shortcut-category').value=item?.category||'Snelkoppelingen';$('shortcut-icon').value=item?.icon||'link';$('shortcut-open').value=item?.openMode||'new';
 $('shortcut-audience').value=item?.audienceType||'personal';
 $('shortcut-audience-wrap').classList.toggle('hidden',!me?.superadmin);
 $('shortcut-audience').disabled=!me?.superadmin;
 $('shortcut-editor-note').textContent=me?.superadmin?'Je kunt persoonlijke links, links voor geselecteerde personen of teams, en links voor een volledige school, bestuur of koepel beheren. Uitzonderingen worden toegepast nadat de doelgroep is bepaald.':'Je kunt persoonlijke snelkoppelingen aanmaken en beheren. Gedeelde snelkoppelingen worden centraal beheerd.';
 $('shortcut-editor').classList.remove('hidden');
 try{
  if(me?.superadmin){await loadShortcutOptions(item?.organizationUnitId||selectedOrganizationUnit?.id||'');}
  else shortcutOptions=null;
  if(item?.organizationUnitId)$('shortcut-unit').value=item.organizationUnitId;
  if(item?.teamId)$('shortcut-team').value=item.teamId;
  for(const option of $('shortcut-users').options)option.selected=(item?.userIds||[]).includes(option.value);
  for(const option of $('shortcut-excluded-users').options)option.selected=(item?.excludedUserIds||[]).includes(option.value);
  updateShortcutAudience();
  $('shortcut-editor').scrollIntoView({behavior:'smooth',block:'center'});$('shortcut-title').focus();
 }catch(error){notice(error.message,true);}
}
function closeShortcutEditor(){$('shortcut-editor').classList.add('hidden');editingShortcut=null;}
async function saveShortcut(){
 try{
  const audience=me?.superadmin?$('shortcut-audience').value:'personal';
  const rawUrl=$('shortcut-url').value.trim();
  // Correct the common copy/paste variant "https:\\example.be" before
  // sending it to the API; the backend still performs strict URL validation.
  const normalizedUrl=rawUrl.replace(/^https?:\\\\+/i,match=>match.toLowerCase().startsWith('http:')?'http://':'https://');
  try{new URL(normalizedUrl);}catch{throw new Error('Vul een volledige geldige URL in, bijvoorbeeld https://voorbeeld.be.');}
  const payload={title:$('shortcut-title').value.trim(),url:normalizedUrl,description:$('shortcut-description').value.trim(),category:$('shortcut-category').value.trim()||'Snelkoppelingen',icon:$('shortcut-icon').value,openMode:$('shortcut-open').value,audienceType:audience};
  if(audience!=='personal')payload.organizationUnitId=$('shortcut-unit').value;
  if(audience==='team')payload.teamId=$('shortcut-team').value;
  if(audience==='person')payload.userIds=selectedValues($('shortcut-users'));
  if(['team','organization'].includes(audience))payload.excludedUserIds=selectedValues($('shortcut-excluded-users'));
  if(!payload.title||!payload.url)throw new Error('Vul minstens een naam en URL in.');
  if(audience!=='personal'&&!payload.organizationUnitId)throw new Error('Kies een school, bestuur of koepel.');
  if(audience==='team'&&!payload.teamId)throw new Error('Kies een team.');
  if(audience==='person'&&!payload.userIds?.length)throw new Error('Selecteer minstens één persoon.');
  const id=editingShortcut?.id;
  await api(id?'/api/shortcuts/'+encodeURIComponent(id):'/api/shortcuts',{method:id?'PUT':'POST',body:JSON.stringify(payload)});
  closeShortcutEditor();await loadShortcuts();notice(id?'Snelkoppeling aangepast.':'Snelkoppeling toegevoegd aan het dashboard.');
 }catch(error){notice(error.message,true);}
}
$('shortcut-new').addEventListener('click',()=>openShortcutEditor());
$('shortcut-cancel').addEventListener('click',closeShortcutEditor);
$('shortcut-save').addEventListener('click',saveShortcut);
$('shortcut-audience').addEventListener('change',updateShortcutAudience);
$('shortcut-unit').addEventListener('change',async()=>{
 if(!me?.superadmin)return;
 try{
  const selectedUnitId=$('shortcut-unit').value;
  await loadShortcutOptions(selectedUnitId);
  $('shortcut-unit').value=selectedUnitId;
  updateShortcutAudience();
 }catch(error){notice(error.message,true);}
});
$('shortcut-cards').addEventListener('click',async event=>{
 const edit=event.target.closest('[data-shortcut-edit]'),del=event.target.closest('[data-shortcut-delete]');
 if(edit){const item=dashboardShortcuts.find(x=>x.id===edit.dataset.shortcutEdit);if(item)await openShortcutEditor(item);}
 if(del){const item=dashboardShortcuts.find(x=>x.id===del.dataset.shortcutDelete);if(item&&confirm('De snelkoppeling "'+item.title+'" verwijderen?')){try{await api('/api/shortcuts/'+encodeURIComponent(item.id),{method:'DELETE'});await loadShortcuts();notice('Snelkoppeling verwijderd.');}catch(error){notice(error.message,true);}}}
});

start();
