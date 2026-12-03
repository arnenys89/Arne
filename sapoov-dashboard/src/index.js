
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const id = () => crypto.randomUUID();
const slug = value => String(value || '').toLowerCase().replace(/[^a-z0-9-]/g, '');

let jwksCache = null;
let jwksFetchedAt = 0;
const decode64url = value => Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'=')), c => c.charCodeAt(0));
async function authenticate(request, env) {
  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token || !env.CF_ACCESS_TEAM_DOMAIN || !env.CF_ACCESS_AUD) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const header = JSON.parse(new TextDecoder().decode(decode64url(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(decode64url(parts[1])));
    if (header.alg !== 'RS256' || !header.kid) return null;
    const team = env.CF_ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const issuer = 'https://' + team;
    const allowedAudiences = env.CF_ACCESS_AUD.split(',').map(x => x.trim()).filter(Boolean);
    const tokenAudiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    const now = Math.floor(Date.now()/1000);
    if (payload.iss !== issuer || !tokenAudiences.some(a => allowedAudiences.includes(a)) ||
        !payload.sub || !payload.exp || payload.exp < now - 60 || (payload.nbf && payload.nbf > now + 60)) return null;
    if (!jwksCache || Date.now() - jwksFetchedAt > 3600000) {
      const response = await fetch(issuer + '/cdn-cgi/access/certs', { cf: { cacheTtl: 3600, cacheEverything: true } });
      if (!response.ok) return null;
      jwksCache = await response.json();
      jwksFetchedAt = Date.now();
    }
    const jwk = (jwksCache.keys || []).find(k => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode64url(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
    if (!valid) return null;
    const email = String(payload.email || '').trim().toLowerCase();
    if (!email) return null;
    return { email, name: String(payload.name || email), audiences: tokenAudiences };
  } catch {
    return null;
  }
}

async function currentUser(db, identity) {
  let user = await db.prepare('SELECT * FROM users WHERE email=?').bind(identity.email).first();
  if (!user) {
    const userId = id();
    await db.prepare('INSERT INTO users(id,email,display_name,status) VALUES(?,?,?,?)').bind(userId, identity.email, identity.name, 'active').run();
    user = await db.prepare('SELECT * FROM users WHERE id=?').bind(userId).first();
  } else if (identity.name && user.display_name !== identity.name) {
    await db.prepare('UPDATE users SET display_name=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(identity.name,user.id).run();
    user.display_name = identity.name;
  }
  return user;
}
const isSuperadmin = (email, env) => (env.SUPERADMIN_EMAILS || '').split(',').map(x=>x.trim().toLowerCase()).includes(email);
async function audit(db, actor, action, targetType, targetId, details={}) {
  await db.prepare('INSERT INTO audit_events(id,actor_email,action,target_type,target_id,details_json) VALUES(?,?,?,?,?,?)').bind(id(),actor.email,action,targetType,targetId||null,JSON.stringify(details)).run();
}
async function bodyJson(request) { try { return await request.json(); } catch { return null; } }
function explicitScopeEnabled(grants, unitId) {
  return grants.some(row => row.organization_unit_id === unitId && Number(row.enabled) === 1);
}

function isUnitWithin(units, nodeId, ancestorId) {
  const byId=new Map(units.map(unit=>[unit.id,unit]));
  let current=byId.get(nodeId),guard=0;
  while(current&&guard++<=units.length){if(current.id===ancestorId)return true;current=byId.get(current.parent_id);}
  return false;
}
function relatedToAnchor(units, unitId, anchorId) {
  return isUnitWithin(units,unitId,anchorId)||isUnitWithin(units,anchorId,unitId);
}
function visibleOrganizationUnits(units, anchors) {
  return units.filter(unit=>anchors.some(anchor=>relatedToAnchor(units,unit.id,anchor)));
}
export function resolveOrganizationScope(units, anchors, selectedUnitId, superadmin=false) {
  const selected=units.find(unit=>unit.id===selectedUnitId);
  if(!selected)return null;
  if(superadmin){
    const unitIds=units.filter(unit=>isUnitWithin(units,unit.id,selectedUnitId)).map(unit=>unit.id);
    return {selectedUnit:selected,roots:[selectedUnitId],unitIds};
  }
  const matching=anchors.filter(anchor=>relatedToAnchor(units,selectedUnitId,anchor));
  if(!matching.length)return null;
  let roots=[...new Set(matching.map(anchor=>isUnitWithin(units,selectedUnitId,anchor)?selectedUnitId:anchor))];
  roots=roots.filter(root=>!roots.some(other=>other!==root&&isUnitWithin(units,root,other)));
  const unitIds=units.filter(unit=>roots.some(root=>isUnitWithin(units,unit.id,root))).map(unit=>unit.id);
  return {selectedUnit:selected,roots,unitIds};
}
export function intersectOrganizationScopes(units,first,second) {
  if(!first||!second)return null;
  let roots=[];
  for(const a of first.roots)for(const b of second.roots){
    if(isUnitWithin(units,a,b))roots.push(a);
    else if(isUnitWithin(units,b,a))roots.push(b);
  }
  roots=[...new Set(roots)].filter(root=>!roots.some(other=>other!==root&&isUnitWithin(units,root,other)));
  if(!roots.length)return null;
  return {selectedUnit:first.selectedUnit,roots,unitIds:units.filter(unit=>roots.some(root=>isUnitWithin(units,unit.id,root))).map(unit=>unit.id)};
}
async function resolveApplicationScope(db,userId,applicationId,selectedUnitId,superadmin=false) {
  const [unitRows,membershipRows,grantRows,roleRows]=await Promise.all([
    db.prepare("SELECT id,parent_id,unit_type,name FROM organization_units WHERE active=1").all(),
    db.prepare("SELECT organization_unit_id,enabled,scope_verified FROM user_organization_memberships WHERE user_id=?").bind(userId).all(),
    db.prepare("SELECT organization_unit_id,enabled,scope_verified FROM user_application_access_scopes WHERE user_id=? AND application_id=?").bind(userId,applicationId).all(),
    db.prepare("SELECT organization_unit_id,enabled,scope_verified FROM user_application_role_scopes WHERE user_id=? AND application_id=?").bind(userId,applicationId).all()
  ]);
  const units=unitRows.results||[];
  const memberAnchors=superadmin?[]:membershipRows.results.filter(row=>Number(row.enabled)===1&&Number(row.scope_verified)===1).map(row=>row.organization_unit_id);
  const appAnchors=superadmin?[]:grantRows.results.filter(row=>Number(row.enabled)===1&&Number(row.scope_verified)===1).map(row=>row.organization_unit_id);
  const membershipScope=resolveOrganizationScope(units,memberAnchors,selectedUnitId,superadmin);
  const applicationScope=resolveOrganizationScope(units,appAnchors,selectedUnitId,superadmin);
  const scope=intersectOrganizationScopes(units,membershipScope,applicationScope);
  if(!scope)return null;
  const roles=superadmin?[]:roleRows.results.filter(row=>Number(row.enabled)===1&&Number(row.scope_verified)===1&&scope.roots.some(root=>relatedToAnchor(units,root,row.organization_unit_id)))
    .map(row=>({id:row.role_id,organization_unit_id:row.organization_unit_id,permissions:JSON.parse(row.permissions_json||'[]')}));
  return superadmin||roles.length?{...scope,roles}:null;
}
async function sourceIdsForScope(db, scope, sourceSystem='onderwijs') {
  if(!scope?.unitIds?.length)return [];
  const result=await db.prepare("SELECT DISTINCT source_id FROM organization_unit_source_ids WHERE source_system=? AND active=1 AND organization_unit_id IN (SELECT value FROM json_each(?))")
    .bind(sourceSystem,JSON.stringify(scope.unitIds)).all();
  return (result.results||[]).map(row=>String(row.source_id));
}
function parseCsvRows(input) {
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<input.length;i++){
    const ch=input[i];
    if(quoted){if(ch==='"'&&input[i+1]==='"'){field+='"';i++;}else if(ch==='"')quoted=false;else field+=ch;}
    else if(ch==='"')quoted=true;
    else if(ch===','){row.push(field);field='';}
    else if(ch==='\n'){row.push(field);rows.push(row);row=[];field='';}
    else if(ch!=='\r')field+=ch;
  }
  if(field.length||row.length){row.push(field);rows.push(row);}
  return rows;
}
function csvCell(value) {
  const text=String(value??'');
  return /[",\r\n]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text;
}

const indicatorAggregationRules = new Set(['sum','ratio','weighted_average','average','count','min','max','non_additive']);
export function validateIndicatorContract(input) {
  const value=input&&typeof input==='object'?input:{},errors=[];
  const code=String(value.code||'').trim().toUpperCase(),name=String(value.name||'').trim(),aggregation=String(value.aggregation_rule||''),organizationLevel=String(value.organization_level||'');
  if(!/^[A-Z][A-Z0-9_]{2,63}$/.test(code))errors.push('De indicatorcode moet 3 tot 64 tekens bevatten en beginnen met een letter.');
  if(!name||name.length>160)errors.push('Geef een indicatornaam op van maximaal 160 tekens.');
  if(!String(value.definition||'').trim())errors.push('Een inhoudelijke definitie is verplicht.');
  if(!String(value.source_name||'').trim())errors.push('De officiële databron moet worden vermeld.');
  if(String(value.source_url||'').trim()){try{const sourceUrl=new URL(String(value.source_url).trim());if(!['http:','https:'].includes(sourceUrl.protocol))errors.push('De bron-URL moet een HTTP- of HTTPS-adres zijn.');}catch{errors.push('De bron-URL is ongeldig.');}}
  if(!String(value.unit||'').trim())errors.push('De meeteenheid moet expliciet zijn.');
  if(!String(value.population||'').trim())errors.push('De populatie/noemer van de indicator moet beschreven zijn.');
  if(!['locatie','school','schoolbestuur','koepel','meerdere'].includes(organizationLevel))errors.push('Kies een geldig organisatieniveau.');
  if(!indicatorAggregationRules.has(aggregation))errors.push('Ongeldige aggregatieregel.');
  if(!String(value.period_type||'').trim())errors.push('De periode- of peildatumdefinitie is verplicht.');
  if(!String(value.privacy_rule||'').trim())errors.push('De privacy- en onderdrukkingsregel is verplicht.');
  if(aggregation==='ratio'&&(!String(value.numerator_field||'').trim()||!String(value.denominator_field||'').trim()))errors.push('Een ratio vereist een expliciete teller- en noemervariabele.');
  if(aggregation==='weighted_average'&&(!String(value.value_field||'').trim()||!String(value.weight_field||'').trim()))errors.push('Een gewogen gemiddelde vereist een waarde- en wegingsvariabele.');
  if(aggregation==='average'&&!String(value.value_field||'').trim())errors.push('Een gemiddelde vereist een waardevariabele.');
  if(aggregation==='sum'&&!String(value.value_field||'').trim())errors.push('Een som vereist een optelbare waardevariabele.');
  const dimensions=Array.isArray(value.dimensions)?value.dimensions.map(x=>String(x).trim()).filter(Boolean):[];
  if(dimensions.length>30||dimensions.some(x=>x.length>80))errors.push('Geef maximaal 30 dimensies op (maximaal 80 tekens per dimensie).');
  return {ok:errors.length===0,errors,contract:{code,name,domain:String(value.domain||'Algemeen').slice(0,80),description:String(value.description||'').slice(0,2000),definition:String(value.definition||'').slice(0,4000),source_name:String(value.source_name||'').slice(0,200),source_url:String(value.source_url||'').slice(0,1000),source_version:String(value.source_version||'').slice(0,120),unit:String(value.unit||'').slice(0,100),population:String(value.population||'').slice(0,1000),period_type:String(value.period_type||'').slice(0,120),organization_level:organizationLevel,aggregation_rule:aggregation,numerator_field:String(value.numerator_field||'').slice(0,120),denominator_field:String(value.denominator_field||'').slice(0,120),value_field:String(value.value_field||'').slice(0,120),weight_field:String(value.weight_field||'').slice(0,120),dimensions,privacy_rule:String(value.privacy_rule||'').slice(0,1000)}};
}
export function validateDatasetEvidence(evidence={}) {
  const required=['source_verified','definition_verified','population_verified','period_verified','unit_verified','completeness_verified','organization_mapping_verified','aggregation_verified','privacy_verified'];
  const missing=required.filter(key=>evidence[key]!==true);
  return {ok:missing.length===0,missing};
}

export function validateIndicatorEvidence(evidence={}) {
  const required=['source_verified','schema_verified','definition_verified','population_verified','period_verified','aggregation_verified','organization_mapping_verified','privacy_verified'];
  const missing=required.filter(key=>evidence[key]!==true);
  return {ok:missing.length===0,missing};
}

export function validateImportedDataset(rows) {
  const errors=[];
  if(!Array.isArray(rows)||rows.length===0) return {ok:false,headers:[],rowCount:0,errors:['De dataset bevat geen gegevensrijen.']};
  if(rows.length>5000) errors.push('Maximaal 5.000 gegevensrijen per import.');
  if(!rows[0]||typeof rows[0]!=='object'||Array.isArray(rows[0])) return {ok:false,headers:[],rowCount:rows.length,errors:['De eerste gegevensrij heeft geen geldige kolomstructuur.']};
  const headers=Object.keys(rows[0]);
  if(!headers.length||headers.length>80) errors.push('Een dataset moet 1 tot 80 kolommen bevatten.');
  const normalized=headers.map(value=>String(value??'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,''));
  if(headers.some(value=>!String(value??'').trim())) errors.push('Elke kolom moet een naam hebben.');
  if(new Set(normalized).size!==normalized.length) errors.push('Kolomnamen moeten uniek zijn, ook na normalisatie.');
  if(normalized.includes('organization')||normalized.includes('organizationunitid')) errors.push('Gebruik geen gereserveerde technische kolomnaam.');
  const expected=[...headers].sort().join('\u0000');
  for(let index=0;index<rows.length;index++){
    const row=rows[index];
    if(!row||typeof row!=='object'||Array.isArray(row)){errors.push('Gegevensrij '+(index+1)+' heeft geen geldige structuur.');break;}
    if(Object.keys(row).sort().join('\u0000')!==expected){errors.push('Gegevensrij '+(index+1)+' heeft een afwijkende kolomstructuur.');break;}
    for(const [key,value] of Object.entries(row)){
      if(value!==null&&value!==undefined&&!['string','number','boolean'].includes(typeof value)){errors.push('Kolom '+key+' bevat een niet-ondersteund gegevenstype.');break;}
      if(typeof value==='number'&&!Number.isFinite(value)){errors.push('Kolom '+key+' bevat een ongeldig getal.');break;}
      if(String(value??'').length>10000){errors.push('Een cel bevat meer dan 10.000 tekens.');break;}
    }
    if(errors.length)break;
  }
  return {ok:errors.length===0,headers,rowCount:rows.length,errors};
}
export function resolveImportedRowUnits(rows, headers, mappings, allowedUnitIds, fallbackUnitId) {
  const normalize=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const normalizedHeaders=headers.map(normalize);
  const internalKeyIndex=normalizedHeaders.findIndex(key=>['organizationunitid','organisatieeenheidid','sapoovorganisatieid'].includes(key));
  const externalKeyIndex=normalizedHeaders.findIndex(key=>['nummerinstelling','instellingsnummer','instellingnummer','schoolnummer','instellingscode','instellingid','nummeronderwijsinstelling'].some(candidate=>key===candidate||key.includes(candidate)));
  const allowed=new Set(allowedUnitIds.map(String));
  if(internalKeyIndex>=0){
    const units=rows.map(row=>String(row[headers[internalKeyIndex]]??'').trim());
    if(units.some(unit=>!unit||!allowed.has(unit)))return {ok:false,errors:['De CSV bevat organisatie-eenheden buiten je toegestane gegevensbereik.']};
    return {ok:true,organizationUnitIds:units,keyType:'internal'};
  }
  if(externalKeyIndex>=0){
    const bySource=new Map();
    for(const mapping of mappings||[]){
      const sourceId=String(mapping.source_id??'').trim(),unitId=String(mapping.organization_unit_id??'').trim();
      if(!sourceId||!unitId)continue;
      if(bySource.has(sourceId)&&bySource.get(sourceId)!==unitId)return {ok:false,errors:['Een bron-ID is via meerdere bronsystemen aan verschillende organisatie-eenheden gekoppeld. De import is daardoor niet eenduidig.']};
      bySource.set(sourceId,unitId);
    }
    const units=rows.map(row=>bySource.get(String(row[headers[externalKeyIndex]]??'').trim())||'');
    if(units.some(unit=>!unit||!allowed.has(unit)))return {ok:false,errors:['De CSV bevat instellingsnummers buiten je toegestane gegevensbereik of er ontbreken officiële bronkoppelingen.']};
    return {ok:true,organizationUnitIds:units,keyType:'official-institution-number'};
  }
  if(!fallbackUnitId||!allowed.has(String(fallbackUnitId)))return {ok:false,errors:['Deze CSV bevat geen herkenbare organisatiekolom. Selecteer één afzonderlijke school of campus voordat je een bestand zonder organisatie-ID importeert.']};
  return {ok:true,organizationUnitIds:rows.map(()=>String(fallbackUnitId)),keyType:'single-context'};
}
export function filterCsvToSourceIds(input, allowedIds) {
  if(!allowedIds.length)return null;
  const rows=parseCsvRows(input);
  if(!rows.length)return null;
  const normalize=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const headers=rows[0].map(normalize);
  const candidates=['nummerinstelling','instellingsnummer','instellingnummer','schoolnummer','instellingscode','instellingid','nummeronderwijsinstelling'];
  const index=headers.findIndex(header=>candidates.some(candidate=>header===candidate||header.includes(candidate)));
  if(index<0)return null;
  const allowed=new Set(allowedIds.map(String));
  const filtered=[rows[0],...rows.slice(1).filter(row=>allowed.has(String(row[index]??'').trim()))];
  return {csv:filtered.map(row=>row.map(csvCell).join(',')).join('\r\n'),rows:filtered.length-1,header:rows[0][index]};
}
export function filterJsonToSourceIds(value, allowedIds, state={matched:0}) {
  const allowed=new Set(allowedIds.map(String));
  const candidates=new Set(['instellingsnummer','nummerinstelling','instellingnummer','schoolnummer','instellingscode','instellingid','nummeronderwijsinstelling']);
  const metadataKeys=new Set(['context','type','total','count','page','pagesize','limit','offset','next','previous','status','success','version','links']);
  const norm=key=>String(key).toLowerCase().replace(/[^a-z0-9]/g,'');
  if(Array.isArray(value)){
    const filtered=value.map(item=>item&&typeof item==='object'?filterJsonToSourceIds(item,allowedIds,state):null).filter(item=>item!==null);
    return filtered.length?filtered:null;
  }
  if(value&&typeof value==='object'){
    const idKey=Object.keys(value).find(key=>candidates.has(norm(key)));
    if(idKey){
      if(!allowed.has(String(value[idKey])))return null;
      state.matched++;
      return value;
    }
    const out={};
    for(const [key,item] of Object.entries(value)){
      const keyNorm=norm(key);
      if(item&&typeof item==='object'){
        const filtered=filterJsonToSourceIds(item,allowedIds,state);
        if(filtered!==null)out[key]=filtered;
      }else if(metadataKeys.has(keyNorm)){
        out[key]=item;
      }
    }
    return Object.keys(out).length?out:null;
  }
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/api/health') return json({ok:true,service:'sapoov-dashboard'});
    const identity = await authenticate(request, env);
    if (!identity) return json({error:'Aanmelden via de beveiligde schoolomgeving is vereist.'},401);
    if (!env.DB) return json({error:'D1-database is niet gekoppeld.'},503);
    const user = await currentUser(env.DB,identity);
    if (user.status !== 'active') return json({error:'Je account is niet actief.'},403);
    const superadmin = isSuperadmin(identity.email,env);
    const method = request.method, path = url.pathname;

    if (method==='GET' && path==='/api/me') {
      const [apps,units,memberships,access,roleRows]=await Promise.all([
        env.DB.prepare("SELECT * FROM applications WHERE status!='hidden' ORDER BY sort_order,name").all(),
        env.DB.prepare("SELECT id,parent_id,unit_type,name FROM organization_units WHERE active=1 ORDER BY sort_order,name").all(),
        env.DB.prepare("SELECT organization_unit_id,enabled,scope_verified FROM user_organization_memberships WHERE user_id=?").bind(user.id).all(),
        env.DB.prepare("SELECT application_id,organization_unit_id,enabled,scope_verified FROM user_application_access_scopes WHERE user_id=?").bind(user.id).all(),
        env.DB.prepare(`SELECT s.application_id,s.role_id,s.organization_unit_id,s.enabled,s.scope_verified,r.name AS role,r.permissions_json,a.name AS application_name,a.url
          FROM user_application_role_scopes s JOIN roles r ON r.id=s.role_id JOIN applications a ON a.id=s.application_id
          WHERE s.user_id=? AND a.status!='hidden' ORDER BY a.sort_order,a.name,r.name`).bind(user.id).all()
      ]);
      const memberAnchors=superadmin?[]:[...new Set(memberships.results.filter(row=>Number(row.enabled)===1&&Number(row.scope_verified)===1).map(row=>row.organization_unit_id))];
      const contexts=superadmin?units.results:visibleOrganizationUnits(units.results,memberAnchors);
      const requestedUnitId=url.searchParams.get('organizationUnitId')||'';
      const selectedUnit=requestedUnitId?contexts.find(unit=>unit.id===requestedUnitId):null;
      if(requestedUnitId&&!selectedUnit)return json({error:'Deze organisatiecontext valt buiten je persoonlijke school-, bestuurs- of koepelbinding.'},403);
      const scopeForApp=app=>intersectOrganizationScopes(units.results,
        resolveOrganizationScope(units.results,memberAnchors,selectedUnit?.id||'',superadmin),
        resolveOrganizationScope(units.results,access.results.filter(row=>row.application_id===app.id&&Number(row.enabled)===1&&Number(row.scope_verified)===1).map(row=>row.organization_unit_id),selectedUnit?.id||'',superadmin));
      const visibleApps=selectedUnit?(superadmin?apps.results:apps.results.filter(app=>{
        const scope=scopeForApp(app);
        if(!scope)return false;
        if(!['datawijsheid','beleidskompas'].includes(app.id))return true;
        return roleRows.results.some(row=>row.application_id===app.id&&Number(row.enabled)===1&&Number(row.scope_verified)===1&&scope.roots.some(root=>relatedToAnchor(units.results,root,row.organization_unit_id)));
      })):(superadmin?apps.results:[]);
      const visibleAppIds=new Set(visibleApps.map(app=>app.id));
      const assignments=selectedUnit?roleRows.results.filter(row=>{
        if(Number(row.enabled)!==1||Number(row.scope_verified)!==1||!visibleAppIds.has(row.application_id))return false;
        const scope=scopeForApp({id:row.application_id});
        return Boolean(scope&&scope.roots.some(root=>relatedToAnchor(units.results,root,row.organization_unit_id)));
      }).map(row=>({...row,permissions:JSON.parse(row.permissions_json||'[]')})):[];
      const dataScope=selectedUnit?Object.fromEntries(visibleApps.map(app=>[app.id,scopeForApp(app)?.roots||[]])):{};
      return json({
        user:{id:user.id,email:user.email,display_name:user.display_name},superadmin,
        contexts:contexts.map(({id,parent_id,unit_type,name})=>({id,parent_id,unit_type,name})),
        selectedOrganizationUnit:selectedUnit,dataScope,
        applications:visibleApps,assignments
      });
    }


    // Personal and centrally managed dashboard shortcuts.
    if(path==='/api/shortcuts' || path==='/api/shortcuts/options' || path.startsWith('/api/shortcuts/')){
      const shortcutIcons=new Set(['link','external-link','globe','book-open','graduation-cap','calendar','calendar-check','printer','network','layout-dashboard','compass','clipboard-list','shopping-cart']);
      const validShortcutUrl=value=>{
        try{const parsed=new URL(value);return ['https:','http:'].includes(parsed.protocol)&&Boolean(parsed.hostname)&&!parsed.username&&!parsed.password&&value.length<=2048;}
        catch{return false;}
      };
      const getOrgData=async()=>{
        const [unitsResult,membershipsResult]=await Promise.all([
          env.DB.prepare("SELECT id,parent_id,unit_type,name FROM organization_units WHERE active=1").all(),
          env.DB.prepare("SELECT organization_unit_id,enabled,scope_verified FROM user_organization_memberships WHERE user_id=?").bind(user.id).all()
        ]);
        const units=unitsResult.results||[];
        const anchors=superadmin?[]:membershipsResult.results.filter(x=>Number(x.enabled)===1&&Number(x.scope_verified)===1).map(x=>x.organization_unit_id);
        return {units,anchors,contexts:superadmin?units:visibleOrganizationUnits(units,anchors)};
      };
      const unitOverlap=(units,a,b)=>Boolean(a&&b&&(isUnitWithin(units,a,b)||isUnitWithin(units,b,a)));
      const userInOrg=async(targetUserId,unitId,units)=>{
        const rows=await env.DB.prepare("SELECT organization_unit_id FROM user_organization_memberships WHERE user_id=? AND enabled=1 AND scope_verified=1").bind(targetUserId).all();
        return (rows.results||[]).some(row=>unitOverlap(units,row.organization_unit_id,unitId));
      };
      if(method==='GET'&&path==='/api/shortcuts/options'){
        if(!superadmin)return json({error:'Alleen de centrale beheerder kan gedeelde snelkoppelingen configureren.'},403);
        const org=await getOrgData();
        const unitId=url.searchParams.get('organizationUnitId')||'';
        const selectedUnit=unitId?org.units.find(x=>x.id===unitId):null;
        if(unitId&&!selectedUnit)return json({error:'Organisatie-eenheid niet gevonden.'},404);
        const [usersResult,teamsResult,teamMemberResult,membershipResult]=await Promise.all([
          env.DB.prepare("SELECT id,email,display_name FROM users WHERE status='active' ORDER BY display_name,email").all(),
          env.DB.prepare("SELECT t.id,t.name,t.campus FROM teams t WHERE t.active=1 ORDER BY t.name").all(),
          env.DB.prepare("SELECT team_id,user_id FROM team_members").all(),
          env.DB.prepare("SELECT user_id,organization_unit_id FROM user_organization_memberships WHERE enabled=1 AND scope_verified=1").all()
        ]);
        const memberRows=membershipResult.results||[];
        const userRows=(usersResult.results||[]).filter(target=>{
          if(!selectedUnit)return true;
          return memberRows.some(m=>m.user_id===target.id&&unitOverlap(org.units,m.organization_unit_id,selectedUnit.id));
        });
        const teamMembers=teamMemberResult.results||[];
        const teams=(teamsResult.results||[]).filter(team=>{
          if(!selectedUnit||selectedUnit.unit_type!=='school')return !selectedUnit;
          return teamMembers.some(tm=>tm.team_id===team.id&&memberRows.some(m=>m.user_id===tm.user_id&&unitOverlap(org.units,m.organization_unit_id,selectedUnit.id)));
        }).map(team=>({...team,member_count:teamMembers.filter(tm=>tm.team_id===team.id&&userRows.some(u=>u.id===tm.user_id)).length}));
        return json({organizationUnits:org.units,users:userRows,teams});
      }
      if(method==='GET'&&path==='/api/shortcuts'){
        const org=await getOrgData();
        const selectedId=url.searchParams.get('organizationUnitId')||'';
        const selected=selectedId?org.contexts.find(x=>x.id===selectedId):null;
        if(selectedId&&!selected)return json({error:'Deze organisatiecontext valt buiten je persoonlijke binding.'},403);
        const [shortcutResult,relationResult,teamResult]=await Promise.all([
          env.DB.prepare(`SELECT s.*,u.name AS organization_name,t.name AS team_name,creator.display_name AS creator_name
            FROM dashboard_shortcuts s
            LEFT JOIN organization_units u ON u.id=s.organization_unit_id
            LEFT JOIN teams t ON t.id=s.team_id
            LEFT JOIN users creator ON creator.id=s.created_by
            WHERE s.active=1 ORDER BY s.sort_order,s.created_at,s.title`).all(),
          env.DB.prepare("SELECT shortcut_id,user_id,relation FROM dashboard_shortcut_users").all(),
          env.DB.prepare("SELECT team_id,user_id FROM team_members").all()
        ]);
        const relations=relationResult.results||[],teamMembers=teamResult.results||[];
        const visible=[];
        for(const shortcut of shortcutResult.results||[]){
          const own=shortcut.audience_type==='personal'&&shortcut.created_by===user.id;
          if(!superadmin&&!own){
            if(relations.some(x=>x.shortcut_id===shortcut.id&&x.user_id===user.id&&x.relation==='exclude'))continue;
            if(shortcut.audience_type==='person'&&!relations.some(x=>x.shortcut_id===shortcut.id&&x.user_id===user.id&&x.relation==='include'))continue;
            if(shortcut.audience_type==='team'){
              if(!teamMembers.some(x=>x.team_id===shortcut.team_id&&x.user_id===user.id))continue;
              if(!org.anchors.some(anchor=>unitOverlap(org.units,anchor,shortcut.organization_unit_id)))continue;
            }
            if(shortcut.audience_type==='organization'){
              if(!org.anchors.some(anchor=>unitOverlap(org.units,anchor,shortcut.organization_unit_id)))continue;
            }
          }
          if(!superadmin&&!own&&shortcut.organization_unit_id&&selected&&!unitOverlap(org.units,selected.id,shortcut.organization_unit_id))continue;
          if(!superadmin&&!own&&shortcut.organization_unit_id&&!selected)continue;
          const excluded=relations.some(x=>x.shortcut_id===shortcut.id&&x.user_id===user.id&&x.relation==='exclude');
          if(excluded)continue;
          if(!superadmin&&shortcut.audience_type==='person'&&!own&&!await userInOrg(user.id,shortcut.organization_unit_id,org.units))continue;
          visible.push({id:shortcut.id,title:shortcut.title,description:shortcut.description,url:shortcut.url,icon:shortcut.icon,category:shortcut.category,
            openMode:shortcut.open_mode,audienceType:shortcut.audience_type,organizationUnitId:shortcut.organization_unit_id,
            organizationName:shortcut.organization_name,teamId:shortcut.team_id,teamName:shortcut.team_name,
            createdBy:shortcut.created_by,creatorName:shortcut.creator_name,canEdit:superadmin||shortcut.created_by===user.id,
            userIds:superadmin||shortcut.created_by===user.id?relations.filter(x=>x.shortcut_id===shortcut.id&&x.relation==='include').map(x=>x.user_id):[],
            excludedUserIds:superadmin||shortcut.created_by===user.id?relations.filter(x=>x.shortcut_id===shortcut.id&&x.relation==='exclude').map(x=>x.user_id):[]});
        }
        return json({shortcuts:visible,superadmin,selectedOrganizationUnit:selected||null});
      }
      if(method==='POST'&&path==='/api/shortcuts'){
        const b=await bodyJson(request);
        const title=String(b?.title||'').trim(),description=String(b?.description||'').trim(),targetUrl=String(b?.url||'').trim();
        const audience=String(b?.audienceType||(superadmin?'personal':'personal'));
        const icon=shortcutIcons.has(String(b?.icon||''))?String(b.icon):'link';
        const category=String(b?.category||'Snelkoppelingen').trim();
        const openMode=b?.openMode==='same'?'same':'new';
        const unitId=String(b?.organizationUnitId||'')||null,teamId=String(b?.teamId||'')||null;
        if(!title||title.length>80||description.length>240||category.length>40||!validShortcutUrl(targetUrl))return json({error:'Vul een geldige naam, beschrijving, categorie en volledige http(s)-URL in.'},400);
        if(!['personal','person','team','organization'].includes(audience))return json({error:'Ongeldig toegangsniveau.'},400);
        if(!superadmin&&audience!=='personal')return json({error:'Je kunt zelf snelkoppelingen voor persoonlijk gebruik aanmaken. Gedeelde snelkoppelingen worden centraal beheerd.'},403);
        if(audience==='personal'&&(unitId||teamId))return json({error:'Een persoonlijke snelkoppeling heeft geen organisatie- of teamdoel.'},400);
        const org=await getOrgData();
        let targetUsers=Array.isArray(b?.userIds)?[...new Set(b.userIds.map(String))]:[];
        let excludedUsers=Array.isArray(b?.excludedUserIds)?[...new Set(b.excludedUserIds.map(String))]:[];
        if(audience!=='personal'&&!unitId)return json({error:'Kies een organisatie-eenheid voor deze doelgroep.'},400);
        if(audience!=='personal'&&!org.units.some(x=>x.id===unitId))return json({error:'De organisatie-eenheid bestaat niet of is niet actief.'},404);
        const audienceUnit=org.units.find(x=>x.id===unitId);
        if(['organization','person','team'].includes(audience)&&!['koepel','schoolbestuur','school'].includes(audienceUnit?.unit_type))return json({error:'Kies een school, schoolbestuur of koepel. Een campus is geen zelfstandig doelgroepniveau.'},400);
        if(['person','team'].includes(audience)&&audienceUnit?.unit_type!=='school')return json({error:'Personen en teams worden binnen een school geselecteerd.'},400);
        if(audience==='organization'&&teamId)return json({error:'Een organisatiebrede snelkoppeling kan geen team bevatten.'},400);
        if(audience==='team'){
          if(!teamId)return json({error:'Kies een team.'},400);
          const team=await env.DB.prepare("SELECT id FROM teams WHERE id=? AND active=1").bind(teamId).first();
          if(!team)return json({error:'Het gekozen team bestaat niet of is niet actief.'},404);
          const teamUsers=await env.DB.prepare("SELECT user_id FROM team_members WHERE team_id=?").bind(teamId).all();
          let hasScopedMember=false;
          for(const member of teamUsers.results||[]){if(await userInOrg(member.user_id,unitId,org.units)){hasScopedMember=true;break;}}
          if(!hasScopedMember)return json({error:'Dit team heeft geen leden binnen de gekozen school.'},400);
        }
        if(audience==='person'&&!targetUsers.length)return json({error:'Selecteer minstens één persoon.'},400);
        if(audience!=='person'&&targetUsers.length)return json({error:'Persoonlijke doelgebruikers zijn alleen geldig voor doelgroep Specifieke personen.'},400);
        if(audience==='person'||excludedUsers.length){
          const allIds=[...new Set([...targetUsers,...excludedUsers])];
          if(allIds.length>200)return json({error:'Selecteer maximaal 200 personen.'},400);
          for(const targetUserId of allIds){
            const exists=await env.DB.prepare("SELECT id FROM users WHERE id=? AND status='active'").bind(targetUserId).first();
            if(!exists)return json({error:'Een geselecteerde gebruiker bestaat niet of is niet actief.'},400);
            if(audience!=='personal'&&!await userInOrg(targetUserId,unitId,org.units))return json({error:'Een geselecteerde persoon valt buiten de gekozen organisatie-eenheid.'},403);
          }
        }
        if(excludedUsers.includes(user.id)&&audience==='personal')return json({error:'Je kunt jezelf niet uitsluiten van een persoonlijke snelkoppeling.'},400);
        const shortcutId=id();
        await env.DB.prepare(`INSERT INTO dashboard_shortcuts(id,title,description,url,icon,category,open_mode,audience_type,organization_unit_id,team_id,created_by,active,sort_order)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,1,100)`).bind(shortcutId,title,description,targetUrl,icon,category,openMode,audience,unitId,teamId,user.id).run();
        for(const targetUserId of targetUsers)await env.DB.prepare("INSERT INTO dashboard_shortcut_users(shortcut_id,user_id,relation) VALUES(?,?,'include')").bind(shortcutId,targetUserId).run();
        for(const targetUserId of excludedUsers)await env.DB.prepare("INSERT INTO dashboard_shortcut_users(shortcut_id,user_id,relation) VALUES(?,?,'exclude')").bind(shortcutId,targetUserId).run();
        await audit(env.DB,user,'dashboard.shortcut.create','dashboard_shortcut',shortcutId,{title,audienceType:audience,organizationUnitId:unitId,teamId});
        return json({ok:true,id:shortcutId},201);
      }
      const shortcutMatch=path.match(/^\/api\/shortcuts\/([a-f0-9-]+)$/i);
      if(shortcutMatch&&method==='PUT'){
        const b=await bodyJson(request),shortcutId=shortcutMatch[1];
        const existing=await env.DB.prepare("SELECT * FROM dashboard_shortcuts WHERE id=?").bind(shortcutId).first();
        if(!existing)return json({error:'Snelkoppeling niet gevonden.'},404);
        if(!superadmin&&existing.created_by!==user.id)return json({error:'Je kunt alleen je eigen persoonlijke snelkoppelingen aanpassen.'},403);
        const title=String(b?.title||'').trim(),description=String(b?.description||'').trim(),targetUrl=String(b?.url||'').trim();
        const audience=String(b?.audienceType||existing.audience_type),icon=shortcutIcons.has(String(b?.icon||''))?String(b.icon):'link';
        const category=String(b?.category||'Snelkoppelingen').trim(),openMode=b?.openMode==='same'?'same':'new';
        const unitId=String(b?.organizationUnitId||'')||null,teamId=String(b?.teamId||'')||null;
        if(!title||title.length>80||description.length>240||category.length>40||!validShortcutUrl(targetUrl))return json({error:'Vul een geldige naam, beschrijving, categorie en volledige http(s)-URL in.'},400);
        if(!superadmin&&audience!=='personal')return json({error:'Je kunt geen gedeelde doelgroep instellen.'},403);
        if(!['personal','person','team','organization'].includes(audience))return json({error:'Ongeldig toegangsniveau.'},400);
        if(audience==='personal'&&(unitId||teamId))return json({error:'Een persoonlijke snelkoppeling heeft geen organisatie- of teamdoel.'},400);
        const org=await getOrgData();
        const targetUsers=Array.isArray(b?.userIds)?[...new Set(b.userIds.map(String))]:[];
        const excludedUsers=Array.isArray(b?.excludedUserIds)?[...new Set(b.excludedUserIds.map(String))]:[];
        if(audience!=='personal'&&(!unitId||!org.units.some(x=>x.id===unitId)))return json({error:'Kies een geldige organisatie-eenheid.'},400);
        const audienceUnit=org.units.find(x=>x.id===unitId);
        if(['organization','person','team'].includes(audience)&&!['koepel','schoolbestuur','school'].includes(audienceUnit?.unit_type))return json({error:'Kies een school, schoolbestuur of koepel. Een campus is geen zelfstandig doelgroepniveau.'},400);
        if(['person','team'].includes(audience)&&audienceUnit?.unit_type!=='school')return json({error:'Personen en teams worden binnen een school geselecteerd.'},400);
        if(audience==='team'){
          if(!teamId||!await env.DB.prepare("SELECT id FROM teams WHERE id=? AND active=1").bind(teamId).first())return json({error:'Kies een geldig team.'},400);
          const teamUsers=await env.DB.prepare("SELECT user_id FROM team_members WHERE team_id=?").bind(teamId).all();
          let hasScopedMember=false;
          for(const member of teamUsers.results||[]){if(await userInOrg(member.user_id,unitId,org.units)){hasScopedMember=true;break;}}
          if(!hasScopedMember)return json({error:'Dit team heeft geen leden binnen de gekozen school.'},400);
        }
        if(audience!=='team'&&teamId)return json({error:'Alleen doelgroep Team kan een team selecteren.'},400);
        if(audience==='person'&&!targetUsers.length)return json({error:'Selecteer minstens één persoon.'},400);
        if(audience!=='person'&&targetUsers.length)return json({error:'Selecteer personen alleen bij doelgroep Specifieke personen.'},400);
        for(const targetUserId of [...new Set([...targetUsers,...excludedUsers])]){
          const exists=await env.DB.prepare("SELECT id FROM users WHERE id=? AND status='active'").bind(targetUserId).first();
          if(!exists||audience!=='personal'&&!await userInOrg(targetUserId,unitId,org.units))return json({error:'Een geselecteerde persoon valt buiten de gekozen organisatie-eenheid of is niet actief.'},403);
        }
        await env.DB.prepare(`UPDATE dashboard_shortcuts SET title=?,description=?,url=?,icon=?,category=?,open_mode=?,audience_type=?,organization_unit_id=?,team_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
          .bind(title,description,targetUrl,icon,category,openMode,audience,unitId,teamId,shortcutId).run();
        await env.DB.prepare("DELETE FROM dashboard_shortcut_users WHERE shortcut_id=?").bind(shortcutId).run();
        for(const targetUserId of targetUsers)await env.DB.prepare("INSERT INTO dashboard_shortcut_users(shortcut_id,user_id,relation) VALUES(?,?,'include')").bind(shortcutId,targetUserId).run();
        for(const targetUserId of excludedUsers)await env.DB.prepare("INSERT INTO dashboard_shortcut_users(shortcut_id,user_id,relation) VALUES(?,?,'exclude')").bind(shortcutId,targetUserId).run();
        await audit(env.DB,user,'dashboard.shortcut.update','dashboard_shortcut',shortcutId,{title,audienceType:audience,organizationUnitId:unitId,teamId});
        return json({ok:true});
      }
      if(shortcutMatch&&method==='DELETE'){
        const shortcutId=shortcutMatch[1],existing=await env.DB.prepare("SELECT id,created_by,title FROM dashboard_shortcuts WHERE id=?").bind(shortcutId).first();
        if(!existing)return json({error:'Snelkoppeling niet gevonden.'},404);
        if(!superadmin&&existing.created_by!==user.id)return json({error:'Je kunt alleen je eigen persoonlijke snelkoppelingen verwijderen.'},403);
        await env.DB.prepare("DELETE FROM dashboard_shortcuts WHERE id=?").bind(shortcutId).run();
        await audit(env.DB,user,'dashboard.shortcut.delete','dashboard_shortcut',shortcutId,{title:existing.title});
        return json({ok:true});
      }
      return json({error:'Onbekende snelkoppelingactie.'},404);
    }

    if (method==='GET' && path.startsWith('/api/access/')) {
      const appSlug=slug(path.slice('/api/access/'.length));
      const app=await env.DB.prepare('SELECT * FROM applications WHERE id=? AND status="active"').bind(appSlug).first();
      if(!app)return json({error:'Onbekende toepassing.'},404);
      if(!app.access_audience||!identity.audiences.includes(app.access_audience))return json({error:'De aanmeldsessie hoort niet bij deze toepassing.'},403);
      const [units,membershipRows,access,roleRows]=await Promise.all([
        env.DB.prepare("SELECT id,parent_id,unit_type,name FROM organization_units WHERE active=1").all(),
        env.DB.prepare("SELECT organization_unit_id,enabled,scope_verified FROM user_organization_memberships WHERE user_id=?").bind(user.id).all(),
        env.DB.prepare("SELECT organization_unit_id,enabled,scope_verified FROM user_application_access_scopes WHERE user_id=? AND application_id=?").bind(user.id,app.id).all(),
        env.DB.prepare(`SELECT s.role_id,s.organization_unit_id,s.enabled,s.scope_verified,r.name,r.description,r.permissions_json
          FROM user_application_role_scopes s JOIN roles r ON r.id=s.role_id
          WHERE s.user_id=? AND s.application_id=? ORDER BY r.name`).bind(user.id,app.id).all()
      ]);
      const memberAnchors=membershipRows.results.filter(row=>Number(row.enabled)===1&&Number(row.scope_verified)===1).map(row=>row.organization_unit_id);
      const appAnchors=access.results.filter(row=>Number(row.enabled)===1&&Number(row.scope_verified)===1).map(row=>row.organization_unit_id);
      const membershipContexts=superadmin?units.results:visibleOrganizationUnits(units.results,memberAnchors);
      const candidateUnits=membershipContexts.filter(unit=>intersectOrganizationScopes(units.results,
        resolveOrganizationScope(units.results,memberAnchors,unit.id,superadmin),
        resolveOrganizationScope(units.results,appAnchors,unit.id,superadmin))!==null);
      let unitId=url.searchParams.get('organizationUnitId')||'';
      if(!unitId&&candidateUnits.length===1)unitId=candidateUnits[0].id;
      if(!unitId&&candidateUnits.length>1)return json({error:'Kies eerst een organisatiecontext.',requiresOrganizationContext:true,organizationUnits:candidateUnits.map(unit=>({id:unit.id,name:unit.name,type:unit.unit_type}))},409);
      if(!unitId)return json({error:'Je hebt geen organisatiebinding en toepassingstoegang binnen hetzelfde bereik.'},403);
      const membershipScope=resolveOrganizationScope(units.results,memberAnchors,unitId,superadmin);
      const applicationScope=resolveOrganizationScope(units.results,appAnchors,unitId,superadmin);
      const scope=intersectOrganizationScopes(units.results,membershipScope,applicationScope);
      if(!scope)return json({error:'Deze organisatiecontext valt buiten je persoonlijke binding of de toepassingsrechten.'},403);
      const roles=roleRows.results.filter(row=>Number(row.enabled)===1&&Number(row.scope_verified)===1&&scope.roots.some(root=>relatedToAnchor(units.results,root,row.organization_unit_id)))
        .map(row=>({id:row.role_id,name:row.name,description:row.description,permissions:JSON.parse(row.permissions_json||'[]'),scopeUnitId:row.organization_unit_id}));
      return json({
        user:{id:user.id,email:user.email,display_name:user.display_name},
        application:{id:app.id,name:app.name},organizationUnit:{id:scope.selectedUnit.id,name:scope.selectedUnit.name,type:scope.selectedUnit.unit_type},
        organizationUnits:[{id:scope.selectedUnit.id,name:scope.selectedUnit.name}],dataScopeUnitIds:scope.unitIds,scopeRoots:scope.roots,roles,authorized:true
      });
    }


    // Drukkerij: all data access is scoped through the central SAPOV organization and role model.
    if (path.startsWith('/api/drukkerij')) {
      const printUnits=(await env.DB.prepare("SELECT id,parent_id,unit_type,name FROM organization_units WHERE active=1").all()).results||[];
      const getPrintScope=async unitId=>resolveApplicationScope(env.DB,user.id,'drukkerij',unitId,superadmin);
      const hasPrintPermission=(scope,permission,campusUnitId=null)=>{
        if(superadmin)return true;
        return (scope?.roles||[]).some(role=>{
          const granted=role.permissions.includes('*')||role.permissions.includes(permission);
          return granted&&(!campusUnitId||isUnitWithin(printUnits,campusUnitId,role.organization_unit_id));
        });
      };
      const allowedCampuses=async scope=>{
        if(!scope?.unitIds?.length)return [];
        const rows=await env.DB.prepare("SELECT id,code,name,organization_unit_id FROM campuses WHERE active=1 AND organization_unit_id IN (SELECT value FROM json_each(?)) ORDER BY name")
          .bind(JSON.stringify(scope.unitIds)).all();
        return rows.results||[];
      };
      const campusFor=async(scope,campusId)=>{
        const campuses=await allowedCampuses(scope);
        return campuses.find(c=>c.id===campusId)||null;
      };
      const jobQuery=`SELECT j.*,u.email AS user_email,u.display_name AS user_name,
          c.class_code,c.display_name AS class_name,ca.name AS campus_name,ca.code AS campus_code,
          sy.label AS school_year_label
        FROM print_jobs j JOIN users u ON u.id=j.user_id
        JOIN classes c ON c.id=j.class_id JOIN campuses ca ON ca.id=j.campus_id
        JOIN school_years sy ON sy.id=j.school_year_id`;
      const recordPrintEvent=async(jobId,event,details={})=>{
        await env.DB.prepare("INSERT INTO print_job_events(id,job_id,actor_user_id,actor_email,event,details_json) VALUES(?,?,?,?,?,?)")
          .bind(id(),jobId,user.id,identity.email,event,JSON.stringify(details)).run();
        await audit(env.DB,user,'drukkerij.'+event,'print_job',jobId,details);
      };

      if(method==='GET'&&path==='/api/drukkerij/init'){
        const unitId=url.searchParams.get('organizationUnitId')||'';
        const scope=await getPrintScope(unitId);
        if(!scope)return json({error:'Je hebt geen toegang tot de Drukkerij binnen deze organisatiecontext.'},403);
        const campuses=await allowedCampuses(scope);
        const pref=await env.DB.prepare("SELECT last_campus_id FROM print_user_preferences WHERE user_id=?").bind(user.id).first();
        const requestedCampus=url.searchParams.get('campusId')||'';
        const selectedCampus=(campuses.find(c=>c.id===requestedCampus)||
          campuses.find(c=>c.id===pref?.last_campus_id)||campuses[0]||null);
        const [years,classes]=await Promise.all([
          env.DB.prepare("SELECT id,label,start_date,end_date FROM school_years ORDER BY start_date DESC").all(),
          env.DB.prepare(`SELECT c.id,c.class_code,c.display_name,c.school_year_id,c.campus_id,ca.name AS campus_name,
              sy.label AS school_year_label,
              COALESCE(pc.pupil_count,(SELECT COUNT(*) FROM student_enrolments se WHERE se.class_id=c.id AND se.status='active')) AS pupil_count,
              CASE WHEN pc.class_id IS NOT NULL THEN 'manual' ELSE 'enrolments' END AS pupil_count_source
            FROM classes c JOIN campuses ca ON ca.id=c.campus_id JOIN school_years sy ON sy.id=c.school_year_id
            LEFT JOIN print_class_counts pc ON pc.class_id=c.id
            WHERE c.active=1 AND c.campus_id IN (SELECT value FROM json_each(?))
            ORDER BY sy.start_date DESC,ca.name,c.class_code`).bind(JSON.stringify(campuses.map(c=>c.id))).all()
        ]);
        const permissions=[...new Set((scope.roles||[]).flatMap(r=>r.permissions))];
        const queueCampusIds=campuses.filter(c=>hasPrintPermission(scope,'print.queue',c.organization_unit_id)).map(c=>c.id);
        return json({user:{id:user.id,email:user.email,display_name:user.display_name},organizationUnit:scope.selectedUnit,
          campuses,selectedCampusId:selectedCampus?.id||null,lastCampusId:pref?.last_campus_id||null,
          schoolYears:years.results||[],classes:classes.results||[],permissions,queueCampusIds,superadmin,
          countsAvailable:(classes.results||[]).some(c=>Number(c.pupil_count)>0)});
      }

      if(method==='POST'&&path==='/api/drukkerij/preference'){
        const b=await bodyJson(request),scope=await getPrintScope(String(b?.organizationUnitId||''));
        if(!scope)return json({error:'Geen toegang tot deze organisatiecontext.'},403);
        const campus=await campusFor(scope,String(b?.campusId||''));
        if(!campus)return json({error:'Deze drukkerij behoort niet tot je toegankelijke campussen.'},403);
        await env.DB.prepare("INSERT INTO print_user_preferences(user_id,last_campus_id,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(user_id) DO UPDATE SET last_campus_id=excluded.last_campus_id,updated_at=CURRENT_TIMESTAMP")
          .bind(user.id,campus.id).run();
        return json({ok:true,lastCampusId:campus.id});
      }

      if(method==='POST'&&path==='/api/drukkerij/jobs'){
        if(!env.PRINT_FILES)return json({error:'De beveiligde bestandsopslag is niet beschikbaar.'},503);
        let form;try{form=await request.formData();}catch{return json({error:'De aanvraag bevat geen geldig formulier.'},400);}
        const unitId=String(form.get('organizationUnitId')||''),scope=await getPrintScope(unitId);
        if(!scope)return json({error:'Geen toegang tot deze organisatiecontext.'},403);
        const campus=await campusFor(scope,String(form.get('campusId')||''));
        if(!campus||!hasPrintPermission(scope,'print.request',campus.organization_unit_id))return json({error:'Je hebt geen aanvraagrechten voor deze campus.'},403);
        const classId=String(form.get('classId')||'');
        const classRow=await env.DB.prepare(`SELECT c.*,sy.label AS school_year_label,
            COALESCE(pc.pupil_count,(SELECT COUNT(*) FROM student_enrolments se WHERE se.class_id=c.id AND se.status='active')) AS pupil_count
          FROM classes c JOIN school_years sy ON sy.id=c.school_year_id
          LEFT JOIN print_class_counts pc ON pc.class_id=c.id
          WHERE c.id=? AND c.campus_id=? AND c.active=1`).bind(classId,campus.id).first();
        if(!classRow)return json({error:'De gekozen klas hoort niet bij deze campus of is niet actief.'},400);
        const printType=String(form.get('printType')||''),colorMode=String(form.get('colorMode')||'zwartwit'),otherDescription=String(form.get('otherDescription')||'').trim();
        if(!['toets','examen','cursus','taak','andere'].includes(printType))return json({error:'Kies een geldig type drukwerk.'},400);
        if(printType==='andere'&&!otherDescription)return json({error:'Geef een omschrijving voor het type Andere.'},400);
        if(!['zwartwit','kleur'].includes(colorMode))return json({error:'Kies zwart-wit of kleur.'},400);
        const colorMotivation=String(form.get('colorMotivation')||'').trim();
        if(colorMode==='kleur'&&!colorMotivation)return json({error:'Een motivatie is verplicht voor afdrukken in kleur.'},400);
        if(colorMotivation.length>1500)return json({error:'De kleurmotivatie mag maximaal 1.500 tekens bevatten.'},400);
        const desiredDate=String(form.get('desiredDate')||'').trim()||null;
        if(desiredDate){const parsedDate=new Date(desiredDate+'T00:00:00Z');if(Number.isNaN(parsedDate.getTime())||parsedDate.toISOString().slice(0,10)!==desiredDate)return json({error:'De gewenste datum is ongeldig.'},400);}
        const teacherCopies=form.get('teacherCopies')==='true';
        const teacherCopiesCount=teacherCopies?Math.max(1,Math.min(100,Number(form.get('teacherCopiesCount')||1))):0;
        const copies=Number(form.get('copies'));
        if(!Number.isInteger(copies)||copies<1||copies>5000)return json({error:'Het totaal aantal exemplaren moet tussen 1 en 5.000 liggen.'},400);
        const file=form.get('file');
        if(!file||typeof file.arrayBuffer!=='function'||file.size<5)return json({error:'Voeg een PDF-bestand toe.'},400);
        if(file.size>20*1024*1024)return json({error:'Een PDF-bestand mag maximaal 20 MB groot zijn.'},413);
        const bytes=new Uint8Array(await file.arrayBuffer());
        if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')return json({error:'Het bestand is geen geldige PDF.'},415);
        const jobId=id(),safeName=String(file.name||'drukwerk.pdf').replace(/[^a-zA-Z0-9._ -]/g,'_').slice(0,180)||'drukwerk.pdf';
        const fileKey='jobs/'+jobId+'/'+crypto.randomUUID()+'.pdf';
        try{
          await env.PRINT_FILES.put(fileKey,bytes,{httpMetadata:{contentType:'application/pdf'},customMetadata:{jobId,uploadedBy:user.id,originalFilename:safeName}});
          await env.DB.prepare(`INSERT INTO print_jobs
            (id,user_id,organization_unit_id,campus_id,school_year_id,class_id,class_code_snapshot,pupil_count,copies,print_type,other_description,color_mode,color_motivation,no_punch,teacher_copies,teacher_copies_count,desired_date,original_filename,file_key,file_size,status)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'submitted')`)
            .bind(jobId,user.id,campus.organization_unit_id,campus.id,classRow.school_year_id,classRow.id,classRow.class_code,
              Number(classRow.pupil_count)||0,copies,printType,otherDescription,colorMode,colorMotivation,form.get('noPunch')==='true'?1:0,
              teacherCopies?1:0,teacherCopiesCount,desiredDate,safeName,fileKey,file.size).run();
          await recordPrintEvent(jobId,'submitted',{campus:campus.name,classCode:classRow.class_code,copies,printType,colorMode,desiredDate});
        }catch(error){try{await env.PRINT_FILES.delete(fileKey);}catch{} throw error;}
        return json({ok:true,id:jobId,message:'Je drukwerkopdracht is ingediend.'},201);
      }

      if(method==='GET'&&path==='/api/drukkerij/jobs'){
        const unitId=url.searchParams.get('organizationUnitId')||'',scope=await getPrintScope(unitId);
        if(!scope)return json({error:'Geen toegang tot deze organisatiecontext.'},403);
        const view=url.searchParams.get('view')||'mine',campusId=url.searchParams.get('campusId')||'';
        const campuses=await allowedCampuses(scope),campusIds=campuses.map(c=>c.id);
        let where=[],binds=[];
        if(view==='mine'){where.push('j.user_id=?');binds.push(user.id);}
        else if(view==='queue'){
          const campus=await campusFor(scope,campusId);
          if(!campus||!hasPrintPermission(scope,'print.queue',campus.organization_unit_id))return json({error:'Je hebt geen drukkerijrechten voor deze campus.'},403);
          where.push('j.campus_id=?');binds.push(campus.id);
        }else if(view==='all'){
          if(!hasPrintPermission(scope,'print.read_all'))return json({error:'Je hebt geen leidinggevende rechten.'},403);
          where.push('j.campus_id IN (SELECT value FROM json_each(?))');binds.push(JSON.stringify(campusIds));
        }else return json({error:'Ongeldige weergave.'},400);
        if(!campusIds.length)return json({jobs:[]});
        if(view==='mine'||view==='all'){where.push('j.campus_id IN (SELECT value FROM json_each(?))');binds.push(JSON.stringify(campusIds));}
        if(view==='all'){
          const year=url.searchParams.get('schoolYearId')||'',type=url.searchParams.get('type')||'',classFilter=url.searchParams.get('classId')||'',userFilter=url.searchParams.get('userId')||'';
          if(year){where.push('j.school_year_id=?');binds.push(year);}
          if(type){where.push('j.print_type=?');binds.push(type);}
          if(classFilter){where.push('j.class_id=?');binds.push(classFilter);}
          if(userFilter){where.push('j.user_id=?');binds.push(userFilter);}
        }
        const sql=jobQuery+' WHERE '+where.join(' AND ')+' ORDER BY CASE WHEN j.desired_date IS NULL OR j.desired_date<=date(\'now\') THEN 0 ELSE 1 END,COALESCE(j.desired_date,date(\'now\')),j.submitted_at';
        const result=await env.DB.prepare(sql).bind(...binds).all();
        return json({jobs:result.results||[]});
      }

      const filePrefix='/api/drukkerij/files/';
      const fileId=path.startsWith(filePrefix)?path.slice(filePrefix.length):'';
      if(method==='GET'&&fileId&&!fileId.includes('/')){
        const scope=await getPrintScope(url.searchParams.get('organizationUnitId')||'');
        if(!scope)return json({error:'Geen toegang tot deze organisatiecontext.'},403);
        const job=await env.DB.prepare('SELECT * FROM print_jobs WHERE id=?').bind(fileId).first();
        if(!job)return json({error:'Drukwerkopdracht niet gevonden.'},404);
        const campus=await campusFor(scope,job.campus_id);
        const own=Boolean(campus)&&job.user_id===user.id&&hasPrintPermission(scope,'print.file.read_own');
        const campusAccess=campus&&hasPrintPermission(scope,'print.file.read_campus',campus.organization_unit_id);
        const allAccess=Boolean(campus)&&hasPrintPermission(scope,'print.file.read_all');
        if(!own&&!campusAccess&&!allAccess)return json({error:'Je mag dit bestand niet openen.'},403);
        const object=await env.PRINT_FILES?.get(job.file_key);
        if(!object)return json({error:'Het oorspronkelijke PDF-bestand is niet beschikbaar.'},404);
        const asciiName=job.original_filename.replace(/[^a-zA-Z0-9._ -]/g,'_');
        await recordPrintEvent(job.id,'file.opened',{filename:job.original_filename});
        return new Response(object.body,{headers:{'content-type':'application/pdf','content-disposition':`inline; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(job.original_filename)}`,'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
      }

      const statusPrefix='/api/drukkerij/jobs/',statusSuffix='/status';
      const statusId=path.startsWith(statusPrefix)&&path.endsWith(statusSuffix)?path.slice(statusPrefix.length,-statusSuffix.length):'';
      if(method==='PATCH'&&statusId&&!statusId.includes('/')){
        const b=await bodyJson(request),scope=await getPrintScope(String(b?.organizationUnitId||url.searchParams.get('organizationUnitId')||''));
        if(!scope)return json({error:'Geen toegang tot deze organisatiecontext.'},403);
        const job=await env.DB.prepare('SELECT * FROM print_jobs WHERE id=?').bind(statusId).first();
        if(!job)return json({error:'Drukwerkopdracht niet gevonden.'},404);
        const campus=await campusFor(scope,job.campus_id);
        if(!campus||!hasPrintPermission(scope,'print.status.update',campus.organization_unit_id))return json({error:'Alleen de toegewezen drukkerij kan de status aanpassen.'},403);
        const next=String(b?.status||'');
        if(!['in_progress','printed'].includes(next))return json({error:'Ongeldige statusovergang.'},400);
        if(job.status==='printed')return json({error:'Deze opdracht is al als gedrukt geregistreerd.'},409);
        await env.DB.prepare("UPDATE print_jobs SET status=?,updated_at=CURRENT_TIMESTAMP,printed_at=CASE WHEN ?='printed' THEN CURRENT_TIMESTAMP ELSE printed_at END,printed_by_user_id=CASE WHEN ?='printed' THEN ? ELSE printed_by_user_id END WHERE id=?")
          .bind(next,next,next,user.id,job.id).run();
        await recordPrintEvent(job.id,next,{previousStatus:job.status,campus:campus.name});
        return json({ok:true,status:next});
      }

      const countPrefix='/api/drukkerij/classes/',countSuffix='/count';
      const countId=path.startsWith(countPrefix)&&path.endsWith(countSuffix)?path.slice(countPrefix.length,-countSuffix.length):'';
      if(method==='PATCH'&&countId&&!countId.includes('/')){
        const b=await bodyJson(request),scope=await getPrintScope(String(b?.organizationUnitId||url.searchParams.get('organizationUnitId')||''));
        if(!scope||!hasPrintPermission(scope,'print.manage_class_counts'))return json({error:'Je hebt geen rechten om klasgroottes te beheren.'},403);
        const count=Number(b?.pupilCount);
        if(!Number.isInteger(count)||count<0||count>500)return json({error:'Het aantal leerlingen moet tussen 0 en 500 liggen.'},400);
        const classRow=await env.DB.prepare("SELECT c.id,c.campus_id,ca.organization_unit_id FROM classes c JOIN campuses ca ON ca.id=c.campus_id WHERE c.id=? AND c.active=1")
          .bind(decodeURIComponent(countId)).first();
        if(!classRow||!scope.unitIds.includes(classRow.organization_unit_id))return json({error:'Deze klas valt buiten je organisatiebereik.'},403);
        await env.DB.prepare("INSERT INTO print_class_counts(class_id,pupil_count,source,updated_by,updated_at) VALUES(?,?,'manual',?,CURRENT_TIMESTAMP) ON CONFLICT(class_id) DO UPDATE SET pupil_count=excluded.pupil_count,source='manual',updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP")
          .bind(classRow.id,count,user.id).run();
        await audit(env.DB,user,'drukkerij.class_count.update','class',classRow.id,{pupilCount:count});
        return json({ok:true,pupilCount:count});
      }

      return json({error:'Onbekende Drukkerij-API.'},404);
    }

    if (method==='GET' && path==='/api/datawijsheid/omkadering') {
      const unitId=url.searchParams.get('organizationUnitId')||'';
      const scope=await resolveApplicationScope(env.DB,user.id,'datawijsheid',unitId,superadmin);
      if(!scope)return new Response('Geen toegang tot Datawijsheid binnen deze organisatiecontext.',{status:403});
      const source='https://opendata.dataplatform-onderwijs.vlaanderen.be/omkaderingen/omkadering_generiek.csv';
      try{
        const requestCsv=async url=>{
          const response=await fetch(url,{headers:{'accept':'text/csv, text/plain;q=0.9, */*;q=0.8','user-agent':'SAPOOV-Datawijsheid/1.0'},cf:{cacheTtl:3600,cacheEverything:true}});
          if(!response.ok)throw new Error('HTTP '+response.status+' voor '+url);
          const text=await response.text();
          if(!text||!text.includes('SCHOOLJAAR')||!text.includes('NUMMER_INSTELLING'))throw new Error('Ongeldig CSV-bestand van '+url);
          return text.replace(/^\uFEFF/,'');
        };
        let csv='';
        let sourceWarning='';
        try{
          csv=await requestCsv(source);
        }catch(allYearsError){
          // De officiële download kan tijdelijk onbeschikbaar zijn. Bouw dan
          // dezelfde historische dataset op uit de afzonderlijke schooljaren.
          const years=Array.from({length:7},(_,i)=>2026-i).map(year=>String(year)+'-'+String(year+1));
          const results=await Promise.all(years.map(async year=>{
            const url='https://opendata.dataplatform-onderwijs.vlaanderen.be/omkaderingen/omkadering_generiek_'+year+'.csv';
            try{return {year,csv:await requestCsv(url)};}catch(error){return {year,error:String(error)};}
          }));
          const failed=results.filter(item=>!item.csv);
          if(failed.length)throw new Error('Download AGODI mislukt. Alle-jarenbestand: '+String(allYearsError)+'; ontbrekende schooljaren: '+failed.map(item=>item.year+' ('+item.error+')').join('; '));
          const header=results[0].csv.split(/\r?\n/,1)[0];
          csv=[header,...results.flatMap(item=>item.csv.split(/\r?\n/).slice(1).filter(Boolean))].join('\r\n');
          sourceWarning='Historische gegevens samengesteld uit afzonderlijke schooljaardownloads.';
        }
        if(!superadmin){
          const ids=await sourceIdsForScope(env.DB,scope,'agodi');
          const filtered=filterCsvToSourceIds(csv,ids);
          if(!filtered)return new Response('De gegevens zijn afgeschermd: koppel eerst de AGODI-instellingsnummers aan de toegankelijke scholen. De bronkolom kon niet veilig worden herkend.',{status:503});
          csv=filtered.csv;
        }
        const headers={'content-type':'text/csv; charset=utf-8','cache-control':'private, no-store'};
        if(sourceWarning)headers['x-sapoov-data-warning']=sourceWarning;
        return new Response(csv,{headers});
      }catch(error){
        console.error('Datawijsheid AGODI omkadering:',error);
        return new Response('De AGODI-dataset omkadering kon niet worden opgehaald. '+String(error?.message||error),{status:502,headers:{'cache-control':'no-store'}});
      }
    }

    if (method==='GET' && path==='/api/datawijsheid/leerlingenstromen') {
      const unitId=url.searchParams.get('organizationUnitId')||'';
      const scope=await resolveApplicationScope(env.DB,user.id,'datawijsheid',unitId,superadmin);
      if(!scope)return new Response('Geen toegang tot Datawijsheid binnen deze organisatiecontext.',{status:403});
      const schooljaar=String(url.searchParams.get('schooljaar')||'2025-2026');
      const teldatum=String(url.searchParams.get('teldatum')||'1okt');
      const allowedYears=new Set(Array.from({length:10},(_,i)=>(2017+i)+'-'+(2018+i)));
      if(!allowedYears.has(schooljaar)||!['1okt','1feb'].includes(teldatum)||(schooljaar==='2026-2027'&&teldatum==='1feb'))return new Response('Ongeldig of niet beschikbaar schooljaar/teldatum.',{status:400});
      const source='https://opendata.dataplatform-onderwijs.vlaanderen.be/dataloep/mobiliteit-aantrekking-dataset-'+schooljaar+'-'+teldatum+'.csv';
      try{
        const upstream=await fetch(source,{cf:{cacheTtl:3600,cacheEverything:true}});
        if(!upstream.ok)return new Response('De Vlaamse dataset is tijdelijk niet beschikbaar.',{status:502});
        let csv=await upstream.text();
        if(!superadmin){
          const ids=await sourceIdsForScope(env.DB,scope,'dataloep');
          const filtered=filterCsvToSourceIds(csv,ids);
          if(!filtered)return new Response('De leerlingenstromen zijn afgeschermd: koppel eerst de Dataloep-instellingsnummers aan de toegankelijke scholen. De bronkolom kon niet veilig worden herkend.',{status:503});
          csv=filtered.csv;
        }
        return new Response(csv,{headers:{'content-type':'text/csv; charset=utf-8','cache-control':'private, no-store'}});
      }catch{return new Response('De verbinding met de Vlaamse onderwijsdatabron is mislukt.',{status:502});}
    }


    const indicatorValidationMatch=path.match(/^\/api\/datawijsheid\/indicatoren\/([A-Z][A-Z0-9_]{2,63})\/valideren$/);
    if(method==='POST'&&indicatorValidationMatch){
      const data=await bodyJson(request);
      const unitId=String(data?.organizationUnitId||url.searchParams.get('organizationUnitId')||'');
      const scope=await resolveApplicationScope(env.DB,user.id,'datawijsheid',unitId,superadmin);
      if(!scope)return json({error:'Geen toegang tot Datawijsheid binnen deze organisatiecontext.'},403);
      if(!superadmin&&!scope.roles.some(role=>role.permissions.includes('*')||role.permissions.includes('data.manage')))return json({error:'Je hebt geen recht om indicatorcontracten inhoudelijk te valideren.'},403);
      const evidence=validateIndicatorEvidence(data?.evidence||{});
      if(!evidence.ok)return json({error:'De indicator kan nog niet als gevalideerd worden gepubliceerd.',missing:evidence.missing},400);
      const existing=await env.DB.prepare("SELECT code FROM datawijsheid_indicators WHERE code=? AND owner_unit_id IN (SELECT value FROM json_each(?))").bind(indicatorValidationMatch[1],JSON.stringify(scope.unitIds)).first();
      if(!existing)return json({error:'Indicator niet gevonden binnen je gegevensbereik.'},404);
      await env.DB.prepare("UPDATE datawijsheid_indicators SET quality_status='gevalideerd',validation_json=?,validated_by=?,validated_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE code=?")
        .bind(JSON.stringify(data.evidence),user.id,indicatorValidationMatch[1]).run();
      await audit(env.DB,user,'data.indicator.validate','datawijsheid_indicator',indicatorValidationMatch[1],{evidence:data.evidence});
      return json({code:indicatorValidationMatch[1],quality_status:'gevalideerd',validated_at:new Date().toISOString()});
    }

    if(path==='/api/datawijsheid/indicatoren'&&method==='GET'){
      const unitId=url.searchParams.get('organizationUnitId')||'';
      const scope=await resolveApplicationScope(env.DB,user.id,'datawijsheid',unitId,superadmin);
      if(!scope)return json({error:'Geen toegang tot Datawijsheid binnen deze organisatiecontext.'},403);
      const result=await env.DB.prepare(`SELECT code,name,domain,description,definition,source_name,source_url,source_version,unit,population,period_type,organization_level,aggregation_rule,numerator_field,denominator_field,value_field,weight_field,dimensions_json,privacy_rule,quality_status,validation_json,validated_at,updated_at
        FROM datawijsheid_indicators WHERE owner_unit_id IN (SELECT value FROM json_each(?)) OR visibility='shared'
        ORDER BY domain,name`).bind(JSON.stringify(scope.unitIds)).all();
      return json({indicators:(result.results||[]).map(row=>({...row,dimensions:JSON.parse(row.dimensions_json||'[]'),validation:JSON.parse(row.validation_json||'{}')})),scopeRoots:scope.roots});
    }

    if(path==='/api/datawijsheid/indicatoren'&&method==='POST'){
      const data=await bodyJson(request),unitId=String(data?.organizationUnitId||'');
      const scope=await resolveApplicationScope(env.DB,user.id,'datawijsheid',unitId,superadmin);
      if(!scope)return json({error:'Geen toegang tot Datawijsheid binnen deze organisatiecontext.'},403);
      if(!superadmin&&!scope.roles.some(role=>role.permissions.includes('*')||role.permissions.includes('data.manage')))return json({error:'Je hebt geen recht om indicatorcontracten te beheren.'},403);
      if(scope.roots.length!==1)return json({error:'Selecteer één concrete organisatiecontext om een indicator vast te leggen.'},409);
      const validated=validateIndicatorContract(data);
      if(!validated.ok)return json({error:'Het indicatorcontract is onvolledig of ongeldig.',errors:validated.errors},400);
      const c=validated.contract,owner=scope.roots[0],status='in_opbouw';
      const existing=await env.DB.prepare('SELECT owner_unit_id FROM datawijsheid_indicators WHERE code=?').bind(c.code).first();
      if(existing&&existing.owner_unit_id!==owner)return json({error:'Deze indicatorcode bestaat al buiten je eigen organisatiecontext. Kies een unieke code.'},409);
      await env.DB.prepare(`INSERT INTO datawijsheid_indicators(code,name,domain,description,definition,source_name,source_url,source_version,unit,population,period_type,organization_level,aggregation_rule,numerator_field,denominator_field,value_field,weight_field,dimensions_json,privacy_rule,quality_status,owner_unit_id,visibility,created_by)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'organization',?)
        ON CONFLICT(code) DO UPDATE SET name=excluded.name,domain=excluded.domain,description=excluded.description,definition=excluded.definition,source_name=excluded.source_name,source_url=excluded.source_url,source_version=excluded.source_version,unit=excluded.unit,population=excluded.population,period_type=excluded.period_type,organization_level=excluded.organization_level,aggregation_rule=excluded.aggregation_rule,numerator_field=excluded.numerator_field,denominator_field=excluded.denominator_field,value_field=excluded.value_field,weight_field=excluded.weight_field,dimensions_json=excluded.dimensions_json,privacy_rule=excluded.privacy_rule,quality_status='in_opbouw',validation_json='{}',validated_by=NULL,validated_at=NULL,updated_at=CURRENT_TIMESTAMP
        WHERE datawijsheid_indicators.owner_unit_id=excluded.owner_unit_id`)
        .bind(c.code,c.name,c.domain,c.description,c.definition,c.source_name,c.source_url,c.source_version,c.unit,c.population,c.period_type,c.organization_level,c.aggregation_rule,c.numerator_field,c.denominator_field,c.value_field,c.weight_field,JSON.stringify(c.dimensions),c.privacy_rule,status,owner,user.id).run();
      await audit(env.DB,user,'data.indicator.save','datawijsheid_indicator',c.code,{owner_unit_id:owner,quality_status:status});
      return json({code:c.code,name:c.name,quality_status:status},201);
    }


    const datasetValidationMatch=path.match(/^\/api\/datawijsheid\/datasets\/([a-zA-Z0-9-]+)\/valideren$/);
    if(method==='POST'&&datasetValidationMatch){
      const data=await bodyJson(request),unitId=String(data?.organizationUnitId||'');
      const scope=await resolveApplicationScope(env.DB,user.id,'datawijsheid',unitId,superadmin);
      if(!scope)return json({error:'Geen toegang tot Datawijsheid binnen deze organisatiecontext.'},403);
      if(!superadmin&&!scope.roles.some(role=>role.permissions.includes('*')||role.permissions.includes('data.manage')))return json({error:'Je hebt geen recht om datasets inhoudelijk te valideren.'},403);
      const evidence=validateDatasetEvidence(data?.evidence||{});
      if(!evidence.ok)return json({error:'De dataset kan nog niet als inhoudelijk gevalideerd worden gepubliceerd.',missing:evidence.missing},400);
      const allowedJson=JSON.stringify(scope.unitIds);
      const dataset=await env.DB.prepare("SELECT id,name,domain,period_label,aggregation_level FROM datawijsheid_datasets WHERE id=? AND owner_unit_id IN (SELECT value FROM json_each(?))")
        .bind(datasetValidationMatch[1],allowedJson).first();
      if(!dataset)return json({error:'Dataset niet gevonden binnen je gegevensbereik.'},404);
      const siblings=await env.DB.prepare("SELECT id,schema_json FROM datawijsheid_datasets WHERE name=? AND domain=? AND period_label=? AND aggregation_level=? AND owner_unit_id IN (SELECT value FROM json_each(?))")
        .bind(dataset.name,dataset.domain,dataset.period_label,dataset.aggregation_level,allowedJson).all();
      const schemas=[...new Set((siblings.results||[]).map(row=>row.schema_json))];
      if(schemas.length>1)return json({error:'De datasetgroep bevat verschillende kolomstructuren. Valideer de datasets afzonderlijk of maak de schema’s eerst gelijk.'},409);
      const statements=(siblings.results||[]).map(row=>env.DB.prepare("UPDATE datawijsheid_datasets SET quality_status='validated',validation_json=?,validated_by=?,validated_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?")
        .bind(JSON.stringify(data.evidence),user.id,row.id));
      for(let offset=0;offset<statements.length;offset+=100)await env.DB.batch(statements.slice(offset,offset+100));
      await audit(env.DB,user,'data.dataset.validate','datawijsheid_dataset',dataset.id,{validatedDatasetIds:(siblings.results||[]).map(row=>row.id),evidence:data.evidence});
      return json({id:dataset.id,validated_count:(siblings.results||[]).length,quality_status:'validated',validated_at:new Date().toISOString()});
    }

    const datasetRowsMatch=path.match(/^\/api\/datawijsheid\/datasets\/([a-zA-Z0-9-]+)\/rows$/);
    if(method==='GET'&&datasetRowsMatch){
      const unitId=url.searchParams.get('organizationUnitId')||'',datasetId=datasetRowsMatch[1];
      const scope=await resolveApplicationScope(env.DB,user.id,'datawijsheid',unitId,superadmin);
      if(!scope)return json({error:'Geen toegang tot Datawijsheid binnen deze organisatiecontext.'},403);
      const allowedJson=JSON.stringify(scope.unitIds);
      const dataset=await env.DB.prepare(`SELECT d.id,d.name,d.domain,d.period_label,d.aggregation_level,d.schema_json,d.quality_status
        FROM datawijsheid_datasets d WHERE d.id=? AND d.owner_unit_id IN (SELECT value FROM json_each(?))`).bind(datasetId,allowedJson).first();
      if(!dataset)return json({error:'Dataset niet gevonden binnen je gegevensbereik.'},404);
      const siblings=await env.DB.prepare(`SELECT d.id,d.schema_json,d.quality_status FROM datawijsheid_datasets d
        WHERE d.owner_unit_id IN (SELECT value FROM json_each(?)) AND d.name=? AND d.domain=? AND d.period_label=? AND d.aggregation_level=?`)
        .bind(allowedJson,dataset.name,dataset.domain,dataset.period_label,dataset.aggregation_level).all();
      const schemas=[...new Set((siblings.results||[]).map(row=>row.schema_json))];
      if(schemas.length>1)return json({error:'De datasets met dezelfde naam hebben verschillende kolomstructuren. Maak de kolomnamen gelijk om ze op hoger niveau te combineren.'},409);
      const result=await env.DB.prepare(`SELECT r.row_json,u.name AS organization_name FROM datawijsheid_rows r
        JOIN datawijsheid_datasets d ON d.id=r.dataset_id
        LEFT JOIN organization_units u ON u.id=COALESCE(r.organization_unit_id,d.owner_unit_id)
        WHERE d.owner_unit_id IN (SELECT value FROM json_each(?))
          AND COALESCE(r.organization_unit_id,d.owner_unit_id) IN (SELECT value FROM json_each(?))
          AND d.name=? AND d.domain=? AND d.period_label=? AND d.aggregation_level=?
        ORDER BY u.name LIMIT 20000`).bind(allowedJson,allowedJson,dataset.name,dataset.domain,dataset.period_label,dataset.aggregation_level).all();
      const rows=(result.results||[]).map(item=>({...JSON.parse(item.row_json),__organization:item.organization_name||'Onbekend'}));
      const combinedQuality=(siblings.results||[]).every(row=>row.quality_status==='validated')?'validated':'pending';
      return json({dataset:{id:dataset.id,name:dataset.name,quality_status:combinedQuality,combined_datasets:(siblings.results||[]).length},headers:JSON.parse(dataset.schema_json||'[]'),rows,scopeRoots:scope.roots});
    }

    if (path==='/api/datawijsheid/datasets' && method==='GET') {
      const unitId=url.searchParams.get('organizationUnitId')||'';
      const scope=await resolveApplicationScope(env.DB,user.id,'datawijsheid',unitId,superadmin);
      if(!scope)return json({error:'Geen toegang tot Datawijsheid binnen deze organisatiecontext.'},403);
      const result=await env.DB.prepare(`SELECT MIN(d.id) AS id,d.name,d.description,d.domain,d.source_name,d.period_label,d.aggregation_level,SUM(d.row_count) AS row_count,COUNT(*) AS contributing_datasets,
        CASE WHEN SUM(CASE WHEN d.quality_status='validated' THEN 0 ELSE 1 END)>0 THEN 'pending' ELSE 'validated' END AS quality_status,MAX(d.created_at) AS created_at,GROUP_CONCAT(DISTINCT u.name) AS owner_name
        FROM datawijsheid_datasets d LEFT JOIN organization_units u ON u.id=d.owner_unit_id
        WHERE d.owner_unit_id IN (SELECT value FROM json_each(?))
        GROUP BY d.name,d.domain,d.period_label,d.aggregation_level ORDER BY MAX(d.created_at) DESC`).bind(JSON.stringify(scope.unitIds)).all();
      return json({datasets:result.results||[],scopeRoots:scope.roots});
    }

    if (path==='/api/datawijsheid/datasets' && method==='POST') {
      const data=await bodyJson(request);
      const requestedUnitId=String(data?.organizationUnitId||'');
      const scope=await resolveApplicationScope(env.DB,user.id,'datawijsheid',requestedUnitId,superadmin);
      if(!scope)return json({error:'Geen toegang tot Datawijsheid binnen deze organisatiecontext.'},403);
      if(!superadmin&&!scope.roles.some(role=>role.permissions.includes('*')||role.permissions.includes('data.import')))return json({error:'Je hebt wel leesrechten, maar geen recht om datasets te importeren.'},403);
      if(scope.roots.length!==1)return json({error:'Kies eerst één concrete school of campus om een eigen dataset te importeren. Je hebt meerdere afzonderlijke gegevensbereiken.'},409);
      const ownerUnitId=scope.roots[0];
      const name=String(data?.name||'').trim(),domain=String(data?.domain||'Algemeen'),period=String(data?.period_label||'').trim(),level=String(data?.aggregation_level||'locatie');
      const rows=Array.isArray(data?.rows)?data.rows:[];
      if(!name||!requestedUnitId||!rows.length)return json({error:'Datasetnaam, organisatiecontext en gegevensrijen zijn verplicht.'},400);
      if(name.length>160||!['locatie','school','schoolbestuur','koepel'].includes(level))return json({error:'Ongeldige datasetgegevens.'},400);
      const validation=validateImportedDataset(rows);
      if(!validation.ok)return json({error:'De dataset voldoet niet aan de structuurcontroles.',validation},400);
      const headers=validation.headers;
      const rootUnit=await env.DB.prepare("SELECT unit_type FROM organization_units WHERE id=? AND active=1").bind(ownerUnitId).first();
      const levelRank={locatie:0,school:1,schoolbestuur:2,koepel:3},unitRank={locatie:0,school:1,schoolbestuur:2,koepel:3};
      if(!rootUnit||levelRank[level]>unitRank[rootUnit.unit_type])return json({error:'Je kunt geen dataset op een hoger organisatieniveau importeren dan je eigen gegevensbereik.'},403);
      let sourceMappings=[];
      const normalizeHeader=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'');
      const hasOrganizationKey=headers.some(header=>['organizationunitid','organisatieeenheidid','sapoovorganisatieid','nummerinstelling','instellingsnummer','instellingnummer','schoolnummer','instellingscode','instellingid','nummeronderwijsinstelling'].some(key=>normalizeHeader(header).includes(key)));
      if(!hasOrganizationKey&&['schoolbestuur','koepel'].includes(rootUnit.unit_type))return json({error:'Voor imports op bestuurs- of koepelniveau is een officiële instellingsnummerkolom verplicht, zodat scholen buiten je bereik worden uitgesloten.'},400);
      const externalKey=headers.some(header=>['nummerinstelling','instellingsnummer','instellingnummer','schoolnummer','instellingscode','instellingid','nummeronderwijsinstelling'].some(key=>normalizeHeader(header)===key||normalizeHeader(header).includes(key)));
      if(externalKey){
        const result=await env.DB.prepare("SELECT organization_unit_id,source_id FROM organization_unit_source_ids WHERE active=1 AND source_system IN ('agodi','dataloep','onderwijs') AND organization_unit_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(scope.unitIds)).all();
        sourceMappings=result.results||[];
      }
      const rowMapping=resolveImportedRowUnits(rows,headers,sourceMappings,scope.unitIds,scope.roots.length===1?ownerUnitId:'');
      if(!rowMapping.ok)return json({error:rowMapping.errors.join(' ')},403);
      const rowOrganizationIds=rowMapping.organizationUnitIds;
      const datasetId=id();
      await env.DB.prepare("INSERT INTO datawijsheid_datasets(id,name,description,domain,source_name,period_label,owner_unit_id,aggregation_level,schema_json,row_count,quality_status,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
        .bind(datasetId,name,'Geïmporteerd CSV-bestand',domain,'SAPOV-import',period,ownerUnitId,level,JSON.stringify(headers),rows.length,'pending',user.id).run();
      const statements=rows.map((row,index)=>env.DB.prepare("INSERT INTO datawijsheid_rows(id,dataset_id,organization_unit_id,period_key,row_json) VALUES(?,?,?,?,?)").bind(id(),datasetId,rowOrganizationIds[index],period,JSON.stringify(row)));
      for(let offset=0;offset<statements.length;offset+=100)await env.DB.batch(statements.slice(offset,offset+100));
      await audit(env.DB,user,'data.dataset.import','datawijsheid_dataset',datasetId,{name,domain,period,aggregationLevel:level,rowCount:rows.length,qualityStatus:'pending'});
      return json({id:datasetId,name,row_count:rows.length,owner_unit_id:ownerUnitId,quality_status:'pending',validation:{status:'structure_checked',message:'Structuurcontrole geslaagd. Inhoudelijke validatie is nog vereist vóór beleidsmatig gebruik.'}},201);
    }

    if (method==='GET' && path==='/api/datawijsheid/bron') {
      const unitId=url.searchParams.get('organizationUnitId')||'';
      const scope=await resolveApplicationScope(env.DB,user.id,'datawijsheid',unitId,superadmin);
      if(!scope)return json({error:'Geen toegang tot Datawijsheid binnen deze organisatiecontext.'},403);
      if(!env.ONDERWIJS_API_KEY)return json({error:'De Vlaamse onderwijs-API is nog niet geconfigureerd in SAPOV. Voeg ONDERWIJS_API_KEY als Worker-secret toe.'},503);
      const sources={
        instellingen:'https://onderwijs.api.vlaanderen.be/instellingsgegevens/instelling/v2/instelling',
        locaties:'https://onderwijs.api.vlaanderen.be/instellingsgegevens/instellingslocatie/v1/instellingslocatie',
        'aanbod-so':'https://onderwijs.api.vlaanderen.be/instellingsgegevens/onderwijsaanbod_so/v2/administratievegroep',
        'aanbod-bao':'https://onderwijs.api.vlaanderen.be/instellingsgegevens/onderwijsaanbod_bao/v2/administratievegroep'
      };
      const source=sources[url.searchParams.get('bron')];
      if(!source)return json({error:'Onbekende gegevensbron.'},400);
      const upstreamUrl=new URL(source);
      for(const [key,value] of url.searchParams)if(!['bron','organizationUnitId'].includes(key))upstreamUrl.searchParams.set(key,value);
      try{
        const upstream=await fetch(upstreamUrl.toString(),{headers:{'x-api-key':env.ONDERWIJS_API_KEY,'Accept':'application/json'},cf:{cacheTtl:900,cacheEverything:true}});
        if(!upstream.ok)return new Response(await upstream.text(),{status:upstream.status,headers:{'content-type':upstream.headers.get('content-type')||'application/json; charset=utf-8','cache-control':'private, no-store'}});
        let body=await upstream.text();
        if(!superadmin){
          const ids=await sourceIdsForScope(env.DB,scope,'onderwijs');
          if(!ids.length)return json({error:'De gegevens zijn afgeschermd. Koppel eerst de officiële instellingsnummers aan de toegankelijke organisatie-eenheden.'},503);
          let payload;try{payload=JSON.parse(body);}catch{return json({error:'De bron leverde geen valide JSON op; de gegevens zijn uit veiligheid niet vrijgegeven.'},502);}
          const state={matched:0};
          const filtered=filterJsonToSourceIds(payload,ids,state);
          if(!state.matched)return json({error:'De bronstructuur bevat geen herkenbare instellingssleutel. De gegevens zijn uit veiligheid niet vrijgegeven.'},503);
          body=JSON.stringify(filtered);
        }
        return new Response(body,{headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store'}});
      }catch{return json({error:'De verbinding met de Vlaamse onderwijs-API is mislukt.'},502);}
    }

    if (method==='GET' && ['/datawijsheid','/datawijsheid/','/datawijsheid.html'].includes(path)) {
      const app=await env.DB.prepare("SELECT id FROM applications WHERE id='datawijsheid' AND status='active'").first();
      if(!app)return new Response('Datawijsheid is nog niet geconfigureerd.',{status:503,headers:{'content-type':'text/plain; charset=utf-8'}});
      const [units,membershipRows,accessRows]=await Promise.all([
        env.DB.prepare("SELECT id,parent_id,unit_type,name FROM organization_units WHERE active=1").all(),
        env.DB.prepare("SELECT organization_unit_id,enabled,scope_verified FROM user_organization_memberships WHERE user_id=?").bind(user.id).all(),
        env.DB.prepare("SELECT organization_unit_id,enabled,scope_verified FROM user_application_access_scopes WHERE user_id=? AND application_id='datawijsheid'").bind(user.id).all()
      ]);
      const memberAnchors=membershipRows.results.filter(row=>Number(row.enabled)===1&&Number(row.scope_verified)===1).map(row=>row.organization_unit_id);
      const appAnchors=accessRows.results.filter(row=>Number(row.enabled)===1&&Number(row.scope_verified)===1).map(row=>row.organization_unit_id);
      const visible=superadmin?units.results:visibleOrganizationUnits(units.results,memberAnchors);
      const candidates=visible.filter(unit=>intersectOrganizationScopes(units.results,
        resolveOrganizationScope(units.results,memberAnchors,unit.id,superadmin),
        resolveOrganizationScope(units.results,appAnchors,unit.id,superadmin))!==null);
      let unitId=url.searchParams.get('organizationUnitId')||'';
      if(!unitId&&candidates.length===1)unitId=candidates[0].id;
      if(!unitId)return new Response('Kies eerst een geldige organisatiecontext via het SAPOV-dashboard.',{status:409,headers:{'content-type':'text/plain; charset=utf-8'}});
      const scope=await resolveApplicationScope(env.DB,user.id,'datawijsheid',unitId,superadmin);
      if(!scope)return new Response('Je hebt geen geldige organisatiebinding, toepassingstoegang of rol voor Datawijsheid binnen deze context.',{status:403,headers:{'content-type':'text/plain; charset=utf-8'}});
      return env.ASSETS.fetch(new Request(new URL('/datawijsheid.html?organizationUnitId='+encodeURIComponent(unitId),url),{method:'GET',headers:request.headers}));
    }

    if (method==='GET' && ['/beleidskompas','/beleidskompas/','/beleidskompas.html'].includes(path)) {
      const app=await env.DB.prepare("SELECT id FROM applications WHERE id='beleidskompas' AND status='active'").first();
      if(!app)return new Response('Beleidskompas is nog niet geconfigureerd.',{status:503,headers:{'content-type':'text/plain; charset=utf-8'}});
      const [units,membershipRows,accessRows]=await Promise.all([
        env.DB.prepare("SELECT id,parent_id,unit_type,name FROM organization_units WHERE active=1").all(),
        env.DB.prepare("SELECT organization_unit_id,enabled,scope_verified FROM user_organization_memberships WHERE user_id=?").bind(user.id).all(),
        env.DB.prepare("SELECT organization_unit_id,enabled,scope_verified FROM user_application_access_scopes WHERE user_id=? AND application_id='beleidskompas'").bind(user.id).all()
      ]);
      const memberAnchors=membershipRows.results.filter(row=>Number(row.enabled)===1&&Number(row.scope_verified)===1).map(row=>row.organization_unit_id);
      const appAnchors=accessRows.results.filter(row=>Number(row.enabled)===1&&Number(row.scope_verified)===1).map(row=>row.organization_unit_id);
      const visible=superadmin?units.results:visibleOrganizationUnits(units.results,memberAnchors);
      const candidates=visible.filter(unit=>intersectOrganizationScopes(units.results,
        resolveOrganizationScope(units.results,memberAnchors,unit.id,superadmin),
        resolveOrganizationScope(units.results,appAnchors,unit.id,superadmin))!==null);
      let unitId=url.searchParams.get('organizationUnitId')||'';
      if(!unitId&&candidates.length===1)unitId=candidates[0].id;
      if(!unitId)return new Response('Kies eerst een geldige organisatiecontext via het SAPOV-dashboard.',{status:409,headers:{'content-type':'text/plain; charset=utf-8'}});
      const scope=await resolveApplicationScope(env.DB,user.id,'beleidskompas',unitId,superadmin);
      if(!scope)return new Response('Je hebt geen geldige organisatiebinding, toepassingstoegang of rol voor Beleidskompas binnen deze context.',{status:403,headers:{'content-type':'text/plain; charset=utf-8'}});
      return env.ASSETS.fetch(new Request(new URL('/beleidskompas.html?organizationUnitId='+encodeURIComponent(unitId),url),{method:'GET',headers:request.headers}));
    }

    if (path.startsWith('/api/admin/')) {
      if (!superadmin) return json({error:'Alleen de centrale superadministrator mag gebruikers en rechten beheren.'},403);
      if (method==='GET' && path==='/api/admin/rights-matrix') {
        const [userRows,appRows,roleRows,unitRows,assignmentRows,accessRows,accessScopeRows,roleScopeRows,sourceMappingRows,membershipScopeRows]=await Promise.all([
          env.DB.prepare("SELECT id,email,display_name,status,created_at FROM users ORDER BY email").all(),
          env.DB.prepare("SELECT * FROM applications WHERE status!='hidden' ORDER BY sort_order,name").all(),
          env.DB.prepare("SELECT * FROM roles WHERE application_id IS NOT NULL ORDER BY application_id,name").all(),
          env.DB.prepare("SELECT id,parent_id,unit_type,name,sort_order,active FROM organization_units WHERE active=1 ORDER BY sort_order,name").all(),
          env.DB.prepare(`SELECT uar.user_id,uar.application_id,uar.role_id,uar.scope_json,r.name AS role_name,a.name AS application_name
            FROM user_app_roles uar JOIN roles r ON r.id=uar.role_id JOIN applications a ON a.id=uar.application_id`).all(),
          env.DB.prepare("SELECT user_id,application_id,enabled FROM user_application_access").all(),
          env.DB.prepare("SELECT user_id,application_id,organization_unit_id,enabled,scope_verified FROM user_application_access_scopes").all(),
          env.DB.prepare("SELECT user_id,application_id,role_id,organization_unit_id,enabled,scope_verified FROM user_application_role_scopes").all(),
          env.DB.prepare("SELECT organization_unit_id,source_system,source_id,source_label,active,updated_by,updated_at FROM organization_unit_source_ids ORDER BY source_system,organization_unit_id,source_id").all(),
          env.DB.prepare("SELECT user_id,organization_unit_id,enabled,scope_verified,updated_by,updated_at FROM user_organization_memberships").all()
        ]);
        return json({
          users:userRows.results,applications:appRows.results,
          roles:roleRows.results.map(r=>({...r,permissions:JSON.parse(r.permissions_json||'[]')})),
          assignments:assignmentRows.results,access:accessRows.results,
          organizationUnits:unitRows.results,accessScopes:accessScopeRows.results,roleScopes:roleScopeRows.results,
          sourceMappings:sourceMappingRows.results,memberships:membershipScopeRows.results
        });
      }
      if (method==='POST' && path==='/api/admin/organization-memberships') {
        const b=await bodyJson(request);
        const userId=String(b?.userId||''),unitId=String(b?.organizationUnitId||'');
        if(!userId||!unitId||typeof b.enabled!=='boolean')return json({error:'Gebruiker, organisatie-eenheid en status zijn verplicht.'},400);
        const [target,unit]=await Promise.all([
          env.DB.prepare("SELECT id,email FROM users WHERE id=?").bind(userId).first(),
          env.DB.prepare("SELECT id,unit_type FROM organization_units WHERE id=? AND active=1").bind(unitId).first()
        ]);
        if(!target||!unit)return json({error:'Gebruiker of organisatie-eenheid niet gevonden of niet actief.'},404);
        await env.DB.prepare(`INSERT INTO user_organization_memberships(user_id,organization_unit_id,enabled,scope_verified,updated_by)
          VALUES(?,?,?,1,?) ON CONFLICT(user_id,organization_unit_id) DO UPDATE SET enabled=excluded.enabled,scope_verified=1,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
          .bind(userId,unitId,b.enabled?1:0,user.email).run();
        await audit(env.DB,user,'organization.membership.update','user_organization_membership',userId,{organizationUnitId:unitId,enabled:b.enabled});
        return json({ok:true,enabled:b.enabled});
      }
      if (method==='DELETE' && path==='/api/admin/organization-memberships') {
        const userId=url.searchParams.get('userId')||'',unitId=url.searchParams.get('organizationUnitId')||'';
        if(!userId||!unitId)return json({error:'Gebruiker en organisatie-eenheid zijn verplicht.'},400);
        await env.DB.prepare("DELETE FROM user_organization_memberships WHERE user_id=? AND organization_unit_id=?").bind(userId,unitId).run();
        await audit(env.DB,user,'organization.membership.delete','user_organization_membership',userId,{organizationUnitId:unitId});
        return json({ok:true});
      }
      if (method==='GET' && path==='/api/admin/source-mappings') {
        const result=await env.DB.prepare(`SELECT m.organization_unit_id,m.source_system,m.source_id,m.source_label,m.active,m.updated_by,m.updated_at,u.name AS organization_name,u.unit_type
          FROM organization_unit_source_ids m JOIN organization_units u ON u.id=m.organization_unit_id
          ORDER BY m.source_system,u.name,m.source_id`).all();
        return json({mappings:result.results||[]});
      }
      if (method==='POST' && path==='/api/admin/source-mappings') {
        const b=await bodyJson(request);
        const unitId=String(b?.organizationUnitId||''),system=String(b?.sourceSystem||''),sourceId=String(b?.sourceId||'').trim(),label=String(b?.sourceLabel||'').trim();
        if(!unitId||!['agodi','dataloep','onderwijs'].includes(system)||!sourceId||sourceId.length>80)return json({error:'Organisatie-eenheid, bronsysteem en geldig bron-ID zijn verplicht.'},400);
        const unit=await env.DB.prepare("SELECT id FROM organization_units WHERE id=? AND active=1").bind(unitId).first();
        if(!unit)return json({error:'Organisatie-eenheid niet gevonden of niet actief.'},404);
        try{
          await env.DB.prepare(`INSERT INTO organization_unit_source_ids(organization_unit_id,source_system,source_id,source_label,active,updated_by)
            VALUES(?,?,?,?,1,?) ON CONFLICT(organization_unit_id,source_system,source_id) DO UPDATE SET source_label=excluded.source_label,active=1,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
            .bind(unitId,system,sourceId,label,user.email).run();
        }catch{return json({error:'Dit bron-ID is binnen dit bronsysteem al aan een andere organisatie-eenheid gekoppeld.'},409);}
        await audit(env.DB,user,'organization.source_mapping.upsert','organization_unit_source_id',unitId,{sourceSystem:system,sourceId,sourceLabel:label});
        return json({ok:true});
      }
      if (method==='DELETE' && path==='/api/admin/source-mappings') {
        const unitId=url.searchParams.get('organizationUnitId')||'',system=url.searchParams.get('sourceSystem')||'',sourceId=url.searchParams.get('sourceId')||'';
        if(!unitId||!['agodi','dataloep','onderwijs'].includes(system)||!sourceId)return json({error:'Organisatie-eenheid, bronsysteem en bron-ID zijn verplicht.'},400);
        await env.DB.prepare("DELETE FROM organization_unit_source_ids WHERE organization_unit_id=? AND source_system=? AND source_id=?").bind(unitId,system,sourceId).run();
        await audit(env.DB,user,'organization.source_mapping.delete','organization_unit_source_id',unitId,{sourceSystem:system,sourceId});
        return json({ok:true});
      }
      if (method==='POST' && path==='/api/admin/organization-access') {
        const b=await bodyJson(request);
        if (!b?.userId || !b?.applicationId || !b?.organizationUnitId || typeof b.enabled!=='boolean') return json({error:'Gebruiker, toepassing, organisatie-eenheid en toegang zijn verplicht.'},400);
        const [target,app,unit]=await Promise.all([
          env.DB.prepare('SELECT id FROM users WHERE id=?').bind(b.userId).first(),
          env.DB.prepare('SELECT id FROM applications WHERE id=?').bind(b.applicationId).first(),
          env.DB.prepare("SELECT id,unit_type FROM organization_units WHERE id=? AND active=1").bind(b.organizationUnitId).first()
        ]);
        if (!target || !app || !unit) return json({error:'Gebruiker, toepassing of organisatie-eenheid niet gevonden of niet wijzigbaar.'},404);
        await env.DB.prepare(`INSERT INTO user_application_access_scopes(user_id,application_id,organization_unit_id,enabled,updated_by,scope_verified)
          VALUES(?,?,?,?,?,1) ON CONFLICT(user_id,application_id,organization_unit_id) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,scope_verified=1,updated_at=CURRENT_TIMESTAMP`)
          .bind(b.userId,b.applicationId,b.organizationUnitId,b.enabled?1:0,user.email).run();
        await audit(env.DB,user,'organization.application.access.update','user_application_access_scope',b.userId,{applicationId:b.applicationId,organizationUnitId:b.organizationUnitId,enabled:b.enabled});
        return json({ok:true,enabled:b.enabled});
      }
      if (method==='POST' && path==='/api/admin/organization-roles') {
        const b=await bodyJson(request);
        if (!b?.userId || !b?.applicationId || !b?.roleId || !b?.organizationUnitId || typeof b.enabled!=='boolean') return json({error:'Gebruiker, toepassing, rol, organisatie-eenheid en status zijn verplicht.'},400);
        const [target,app,role,unit]=await Promise.all([
          env.DB.prepare('SELECT id FROM users WHERE id=?').bind(b.userId).first(),
          env.DB.prepare('SELECT id FROM applications WHERE id=?').bind(b.applicationId).first(),
          env.DB.prepare('SELECT id,application_id FROM roles WHERE id=?').bind(b.roleId).first(),
          env.DB.prepare("SELECT id,unit_type FROM organization_units WHERE id=? AND active=1").bind(b.organizationUnitId).first()
        ]);
        if (!target || !app || !role || role.application_id!==b.applicationId || !unit) return json({error:'Gebruiker, toepassing, rol of organisatie-eenheid niet geldig.'},404);
        await env.DB.prepare(`INSERT INTO user_application_role_scopes(user_id,application_id,role_id,organization_unit_id,enabled,updated_by,scope_verified)
          VALUES(?,?,?,?,?,?,1) ON CONFLICT(user_id,application_id,role_id,organization_unit_id) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,scope_verified=1,updated_at=CURRENT_TIMESTAMP`)
          .bind(b.userId,b.applicationId,b.roleId,b.organizationUnitId,b.enabled?1:0,user.email).run();
        await audit(env.DB,user,'organization.application.role.update','user_application_role_scope',b.userId,{applicationId:b.applicationId,roleId:b.roleId,organizationUnitId:b.organizationUnitId,enabled:b.enabled});
        return json({ok:true,enabled:b.enabled});
      }
      
        if (method==='POST' && path==='/api/admin/access') {
        const b=await bodyJson(request);
        if (!b?.userId || !b?.applicationId || typeof b.enabled!=='boolean') return json({error:'Gebruiker, toepassing en toegang (aan/uit) zijn verplicht.'},400);
        const [target,app]=await Promise.all([
          env.DB.prepare('SELECT id,email FROM users WHERE id=?').bind(b.userId).first(),
          env.DB.prepare('SELECT id FROM applications WHERE id=?').bind(b.applicationId).first()
        ]);
        if (!target || !app) return json({error:'Gebruiker of toepassing niet gevonden.'},404);
        await env.DB.prepare(`INSERT INTO user_application_access(user_id,application_id,enabled,updated_by)
          VALUES(?,?,?,?) ON CONFLICT(user_id,application_id) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
          .bind(b.userId,b.applicationId,b.enabled?1:0,user.email).run();
        await audit(env.DB,user,'application.access.update','user_application_access',b.userId,{applicationId:b.applicationId,enabled:b.enabled,retainedRoles:true});
        return json({ok:true,enabled:b.enabled});
      }
      if (method==='GET' && path==='/api/admin/users') {
        const result=await env.DB.prepare(`SELECT u.id,u.email,u.display_name,u.status,u.created_at,
          COUNT(DISTINCT uar.application_id) AS application_count FROM users u
          LEFT JOIN user_app_roles uar ON uar.user_id=u.id GROUP BY u.id ORDER BY u.email`).all();
        const assignments=await env.DB.prepare(`SELECT uar.user_id,uar.application_id,uar.role_id,uar.scope_json,r.name AS role_name,a.name AS application_name
          FROM user_app_roles uar JOIN roles r ON r.id=uar.role_id JOIN applications a ON a.id=uar.application_id`).all();
        return json({users:result.results,assignments:assignments.results});
      }
      if (method==='PATCH' && path==='/api/admin/users') {
        const b=await bodyJson(request);
        if (!b?.userId || !['active','blocked'].includes(b.status)) return json({error:'Gebruiker en geldige status zijn verplicht.'},400);
        const target=await env.DB.prepare('SELECT id,email FROM users WHERE id=?').bind(b.userId).first();
        if (!target) return json({error:'Gebruiker niet gevonden.'},404);
        if ((env.SUPERADMIN_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).includes(String(target.email).toLowerCase()) && b.status!=='active') return json({error:'De centrale superadministrator kan niet worden geblokkeerd.'},409);
        await env.DB.prepare('UPDATE users SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(b.status,b.userId).run();
        await audit(env.DB,user,'user.status.update','user',b.userId,{email:target.email,status:b.status});
        return json({ok:true});
      }
      if (method==='GET' && path==='/api/admin/applications') {
        const [apps,roles]=await Promise.all([
          env.DB.prepare('SELECT * FROM applications ORDER BY sort_order,name').all(),
          env.DB.prepare('SELECT * FROM roles WHERE application_id IS NOT NULL ORDER BY application_id,name').all()
        ]);
        return json({applications:apps.results,roles:roles.results.map(r=>({...r,permissions:JSON.parse(r.permissions_json||'[]')}))});
      }
      if (method==='POST' && path==='/api/admin/applications') {
        const b=await bodyJson(request);
        if (!b?.id) return json({error:'Toepassing ontbreekt.'},400);
        const audience=String(b.accessAudience||'').trim();
        if (audience && !/^[a-f0-9]{20,128}$/i.test(audience)) return json({error:'Ongeldige Cloudflare Access audience.'},400);
        const result=await env.DB.prepare('UPDATE applications SET access_audience=? WHERE id=?').bind(audience,b.id).run();
        if (!result.meta.changes) return json({error:'Toepassing niet gevonden.'},404);
        await audit(env.DB,user,'application.access_audience.update','application',b.id,{configured:Boolean(audience)});
        return json({ok:true});
      }
      if (method==='POST' && path==='/api/admin/roles') {
        const b=await bodyJson(request);
        if (!b || !b.applicationId || !String(b.name||'').trim()) return json({error:'Toepassing en rolnaam zijn verplicht.'},400);
        const app=await env.DB.prepare('SELECT id FROM applications WHERE id=?').bind(b.applicationId).first();
        if (!app) return json({error:'Toepassing niet gevonden.'},404);
        const roleId=id(), permissions=Array.isArray(b.permissions)?b.permissions.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()):[];
        try {
          await env.DB.prepare('INSERT INTO roles(id,application_id,name,description,permissions_json) VALUES(?,?,?,?,?)')
            .bind(roleId,b.applicationId,String(b.name).trim(),String(b.description||''),JSON.stringify(permissions)).run();
        } catch { return json({error:'Deze rolnaam bestaat al binnen deze toepassing.'},409); }
        await audit(env.DB,user,'role.create','role',roleId,{applicationId:b.applicationId,name:b.name,permissions});
        return json({ok:true,id:roleId});
      }
      if (method==='PUT' && path==='/api/admin/roles') {
        const b=await bodyJson(request);
        if (!b?.id || !String(b.name||'').trim()) return json({error:'Rol-ID en naam zijn verplicht.'},400);
        const permissions=Array.isArray(b.permissions)?b.permissions.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()):[];
        const result=await env.DB.prepare('UPDATE roles SET name=?,description=?,permissions_json=? WHERE id=? AND application_id IS NOT NULL')
          .bind(String(b.name).trim(),String(b.description||''),JSON.stringify(permissions),b.id).run();
        if (!result.meta.changes) return json({error:'Rol niet gevonden.'},404);
        await audit(env.DB,user,'role.update','role',b.id,{name:b.name,permissions});
        return json({ok:true});
      }
      if (method==='DELETE' && path==='/api/admin/roles') {
        const roleId=url.searchParams.get('id');
        if (!roleId) return json({error:'Rol-ID ontbreekt.'},400);
        const used=await env.DB.prepare('SELECT COUNT(*) AS n FROM user_app_roles WHERE role_id=?').bind(roleId).first();
        if (used.n) return json({error:'Deze rol is nog toegewezen. Verwijder eerst de toewijzingen.'},409);
        await env.DB.prepare('DELETE FROM roles WHERE id=? AND application_id IS NOT NULL').bind(roleId).run();
        await audit(env.DB,user,'role.delete','role',roleId,{});
        return json({ok:true});
      }
      if (method==='POST' && path==='/api/admin/assignments') {
        const b=await bodyJson(request), {userId,applicationId,roleId}=b||{};
        const scope=b?.scope===undefined?{}:b.scope;
        if (!scope || typeof scope!=='object' || Array.isArray(scope)) return json({error:'Scope moet een JSON-object zijn.'},400);
        if (![userId,applicationId,roleId].every(v=>typeof v==='string'&&v)) return json({error:'Gebruiker, toepassing en rol zijn verplicht.'},400);
        const [target,app,role]=await Promise.all([
          env.DB.prepare('SELECT id FROM users WHERE id=?').bind(userId).first(),
          env.DB.prepare('SELECT id FROM applications WHERE id=?').bind(applicationId).first(),
          env.DB.prepare('SELECT id,application_id FROM roles WHERE id=?').bind(roleId).first()
        ]);
        if (!target||!app||!role||role.application_id!==applicationId) return json({error:'Gebruiker, toepassing of toepassingsrol niet gevonden.'},404);
        await env.DB.prepare('INSERT INTO user_app_roles(user_id,application_id,role_id,assigned_by,scope_json) VALUES(?,?,?,?,?) ON CONFLICT(user_id,application_id,role_id) DO UPDATE SET assigned_by=excluded.assigned_by,assigned_at=CURRENT_TIMESTAMP,scope_json=excluded.scope_json').bind(userId,applicationId,roleId,user.email,JSON.stringify(scope)).run();
        await audit(env.DB,user,'assignment.grant','user_app_role',userId,{applicationId,roleId});
        return json({ok:true});
      }
      if (method==='DELETE' && path==='/api/admin/assignments') {
        const userId=url.searchParams.get('userId'),applicationId=url.searchParams.get('applicationId'),roleId=url.searchParams.get('roleId');
        if (![userId,applicationId,roleId].every(Boolean)) return json({error:'Gebruiker, toepassing en rol zijn verplicht.'},400);
        await env.DB.prepare('DELETE FROM user_app_roles WHERE user_id=? AND application_id=? AND role_id=?').bind(userId,applicationId,roleId).run();
        await audit(env.DB,user,'assignment.revoke','user_app_role',userId,{applicationId,roleId});
        return json({ok:true});
      }
      if (method==='GET' && path==='/api/admin/audit') {
        const result=await env.DB.prepare('SELECT * FROM audit_events ORDER BY created_at DESC LIMIT 200').all();
        return json({events:result.results});
      }
      return json({error:'Beheereindpunt niet gevonden.'},404);
    }
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return json({error:'Niet gevonden.'},404);
  }
};
