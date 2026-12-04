// Centrale DOM-helper: alle $()-aanroepen verwijzen naar een element-ID.
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));



async function saveIndicatorContract(){
 const value=id=>$(id).value.trim();
 const payload={organizationUnitId:value('dw-level'),code:value('dw-ind-code'),name:value('dw-ind-name'),domain:value('dw-ind-domain'),definition:value('dw-ind-definition'),source_name:value('dw-ind-source'),source_url:value('dw-ind-url'),source_version:value('dw-ind-version'),unit:value('dw-ind-unit'),population:value('dw-ind-population'),period_type:value('dw-ind-period'),organization_level:value('dw-ind-level'),aggregation_rule:value('dw-ind-aggregation'),value_field:value('dw-ind-value'),numerator_field:value('dw-ind-numerator'),denominator_field:value('dw-ind-denominator'),weight_field:value('dw-ind-weight'),dimensions:value('dw-ind-dimensions').split(',').map(x=>x.trim()).filter(Boolean),privacy_rule:value('dw-ind-privacy')};
 const response=await fetch('/api/datawijsheid/indicatoren',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
 const data=await response.json();if(!response.ok)throw new Error(data.errors?.join(' ')||data.error||'Indicatorcontract kon niet worden opgeslagen.');
 $('dw-indicator-save-status').textContent=data.code+' opgeslagen met status: '+data.quality_status+'.';
 $('dw-indicator-form').reset();$('dw-ind-domain').value='Leerlingen';await loadIndicatorCatalog();
}
async function validateIndicatorContractInUi(){
 const code=$('dw-ind-validate-code').value;if(!code)throw new Error('Selecteer eerst een indicator.');
 const evidence={source_verified:$('dw-evidence-source').checked,schema_verified:$('dw-evidence-schema').checked,definition_verified:$('dw-evidence-definition').checked,population_verified:$('dw-evidence-population').checked,period_verified:$('dw-evidence-period').checked,aggregation_verified:$('dw-evidence-aggregation').checked,organization_mapping_verified:$('dw-evidence-mapping').checked,privacy_verified:$('dw-evidence-privacy').checked};
 const response=await fetch('/api/datawijsheid/indicatoren/'+encodeURIComponent(code)+'/valideren',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({organizationUnitId:$('dw-level').value,evidence})});
 const data=await response.json();if(!response.ok)throw new Error((data.missing||[]).join(', ')||data.error||'Indicatorvalidatie mislukt.');
 $('dw-indicator-validation-status').textContent='Indicator '+code+' is gevalideerd.';
 $('dw-indicator-validation-form').reset();await loadIndicatorCatalog();
}
async function validateDatasetInUi(){
 const id=$('dw-dataset-validate-id').value;if(!id)throw new Error('Selecteer eerst een dataset.');
 const evidence={source_verified:$('dw-dataset-evidence-source').checked,definition_verified:$('dw-dataset-evidence-definition').checked,population_verified:$('dw-dataset-evidence-population').checked,period_verified:$('dw-dataset-evidence-period').checked,unit_verified:$('dw-dataset-evidence-unit').checked,completeness_verified:$('dw-dataset-evidence-completeness').checked,organization_mapping_verified:$('dw-dataset-evidence-mapping').checked,aggregation_verified:$('dw-dataset-evidence-aggregation').checked,privacy_verified:$('dw-dataset-evidence-privacy').checked};
 const response=await fetch('/api/datawijsheid/datasets/'+encodeURIComponent(id)+'/valideren',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({organizationUnitId:$('dw-level').value,evidence})});
 const data=await response.json();if(!response.ok)throw new Error((data.missing||[]).join(', ')||data.error||'Datasetvalidatie mislukt.');
 $('dw-dataset-validation-status').textContent=data.validated_count+' dataset(s) inhoudelijk gevalideerd.';
 $('dw-dataset-validation-form').reset();await loadSavedDatasets();await loadAnalysisDatasets();
}

async function loadIndicatorCatalog(){
 const unit=$('dw-level')?.value;if(!unit)return;
 const node=$('dw-indicator-list');if(!node)return;
 node.innerHTML='<p class="dw-empty">Indicatorcatalogus laden…</p>';
 try{
  const response=await fetch('/api/datawijsheid/indicatoren?organizationUnitId='+encodeURIComponent(unit));
  const data=await response.json();if(!response.ok)throw new Error(data.error||'Indicatorcatalogus niet beschikbaar.');
  const items=data.indicators||[];$('dw-indicator-count').textContent=items.length+' indicator(en)';
  const validateSelect=$('dw-ind-validate-code');if(validateSelect){const previous=validateSelect.value;validateSelect.innerHTML='<option value="">Selecteer indicator</option>'+items.map(item=>'<option value="'+esc(item.code)+'">'+esc(item.code)+' · '+esc(item.name)+'</option>').join('');if(items.some(item=>item.code===previous))validateSelect.value=previous;}
  if(!items.length){node.innerHTML='<p class="dw-empty">Er zijn nog geen indicatorcontracten geregistreerd voor deze organisatiecontext. Nieuwe indicatoren worden pas zichtbaar na registratie door een databeheerder.</p>';return;}
  node.innerHTML='<div class="dw-table-wrap"><table class="dw-data-table"><thead><tr><th>Indicator</th><th>Definitie en populatie</th><th>Bron</th><th>Eenheid / aggregatie</th><th>Status</th></tr></thead><tbody>'+items.map(item=>'<tr><td><b>'+esc(item.name)+'</b><br><small>'+esc(item.code)+' · '+esc(item.domain)+'</small></td><td>'+esc(item.definition)+'<br><small>Populatie: '+esc(item.population)+' · Periode: '+esc(item.period_type)+'</small></td><td>'+esc(item.source_name)+(item.source_url?' · <a href="'+esc(item.source_url)+'" target="_blank" rel="noopener">bron ↗</a>':'')+'<br><small>'+esc(item.source_version||'Versie niet ingevuld')+'</small></td><td>'+esc(item.unit)+'<br><small>'+esc(item.aggregation_rule)+'</small></td><td><span class="dw-status-'+(item.quality_status==='gevalideerd'?'live':'pending')+'">'+esc(item.quality_status.replace('_',' '))+'</span></td></tr>').join('')+'</tbody></table></div>';
 }catch(error){node.innerHTML='<p class="dw-api-error">'+esc(error.message)+'</p>';}
}

async function loadRefreshStatus(){
 const node=$('dw-refresh-status');if(!node)return;
 try{
  const response=await fetch('/api/datawijsheid/refresh-status',{headers:{accept:'application/json'}});
  const data=await response.json();if(!response.ok)throw new Error(data.error||'Status kon niet worden opgehaald.');
  if(!data.available||!data.report){node.textContent='Nog geen geslaagde verversing geregistreerd.';return;}
  const report=data.report,when=report.finishedAt||report.startedAt||'Onbekend tijdstip';
  const date=new Date(when);
  const label=Number.isNaN(date.getTime())?when:date.toLocaleString('nl-BE',{dateStyle:'short',timeStyle:'short'});
  const updated=(report.updated||[]).length,failed=(report.failed||[]).length;
  node.textContent='Laatste poging: '+label+' · '+updated+' bronnen bijgewerkt · '+failed+' fouten'+(report.ok===true?' · volledig geslaagd':'');
 }catch(error){node.textContent=error.message;}
}
async function triggerDataRefresh(){
 const button=$('dw-refresh-now'),status=$('dw-refresh-status');
 if(!button||button.disabled)return;
 button.disabled=true;button.textContent='Verversen…';status.textContent='De gegevensbronnen worden opgehaald en in R2 opgeslagen. Dit kan even duren.';
 try{
  const response=await fetch('/api/datawijsheid/refresh-now',{method:'POST',headers:{accept:'application/json'}});
  const data=await response.json();
  if(!response.ok&&response.status!==207)throw new Error(data.error||'Verversing mislukt ('+response.status+').');
  const updated=(data.updated||[]).length,failed=(data.failed||[]).length;
  status.textContent=(failed?'Verversing gedeeltelijk uitgevoerd: ':'Verversing voltooid: ')+updated+' bronnen bijgewerkt, '+failed+' fouten.';
  if(failed)status.textContent+=' '+(data.failed||[]).map(item=>item.key+': '+item.error).join(' · ');
  await loadRefreshStatus();
 }catch(error){status.textContent='Fout bij verversen: '+error.message;}
 finally{button.disabled=false;button.textContent='Gegevens nu verversen';}
}
async function init(){
 try{
  const params=new URLSearchParams(location.search),selected=params.get('organizationUnitId')||'';
  const r=await fetch('/api/me'+(selected?'?organizationUnitId='+encodeURIComponent(selected):''),{headers:{accept:'application/json'}});
  const data=await r.json();if(!r.ok)throw new Error(data.error||'Aanmelden is vereist.');
  $('identity').textContent=(data.user.display_name||data.user.email)+' · '+data.user.email;
  const dataRoles=(data.assignments||[]).filter(row=>row.application_id==='datawijsheid');
  const canImport=Boolean(data.superadmin||dataRoles.some(role=>(role.permissions||[]).includes('*')||(role.permissions||[]).includes('data.import')));
  const canManageIndicators=Boolean(data.superadmin||dataRoles.some(role=>(role.permissions||[]).includes('*')||(role.permissions||[]).includes('data.manage')));
  const refreshPanel=$('dw-refresh-panel');if(refreshPanel){refreshPanel.hidden=!data.superadmin;refreshPanel.style.display=data.superadmin?'':'none';}
  if(data.superadmin){$('dw-refresh-now')?.addEventListener('click',triggerDataRefresh);loadRefreshStatus();}
  const indicatorAdmin=$('dw-indicator-admin');if(indicatorAdmin){indicatorAdmin.hidden=!canManageIndicators;indicatorAdmin.style.display=canManageIndicators?'':'none';}
  const datasetValidationPanel=$('dw-dataset-validation');if(datasetValidationPanel){datasetValidationPanel.hidden=!canManageIndicators;datasetValidationPanel.style.display=canManageIndicators?'':'none';}
  const uploadGrid=document.querySelector('.dw-upload-grid');
  if(uploadGrid){uploadGrid.hidden=!canImport;uploadGrid.style.display=canImport?'':'none';}
  const uploadHeading=document.querySelector('.dw-upload-panel .panel-heading h3');
  if(uploadHeading)uploadHeading.textContent=canImport?'Dataset toevoegen':'Eigen datasets';
  const uploadIntro=document.querySelector('.dw-upload-panel .panel-heading .muted');
  if(uploadIntro)uploadIntro.textContent=canImport?'Importeer een CSV-bestand. SAPOV bewaart de gegevens binnen de geselecteerde organisatiecontext.':'Raadpleeg datasets die binnen je toegewezen organisatiebereik beschikbaar zijn.';
  const units=data.contexts||[],chosen=data.selectedOrganizationUnit||units[0];
  $('dw-level').innerHTML=units.map(u=>'<option value="'+esc(u.id)+'">'+esc(u.name)+' · '+esc(({koepel:'Koepel',schoolbestuur:'Schoolbestuur',school:'School',locatie:'Campus/vestiging'}[u.unit_type]||u.unit_type))+'</option>').join('');
  if(chosen)$('dw-level').value=chosen.id;
  $('dw-level').addEventListener('change',()=>{const id=$('dw-level').value;if(id)location.assign('/datawijsheid?organizationUnitId='+encodeURIComponent(id));});
  $('dw-message').textContent=chosen?'Actieve context: '+chosen.name+'. Bronnen en analyses worden binnen deze context geladen.':'Geen organisatiecontext beschikbaar.';
  $('dw-message').classList.toggle('error',!chosen);
  document.querySelectorAll('.dw-api-load').forEach(button=>button.addEventListener('click',()=>loadApiSource(button.dataset.source)));
  $('dw-refresh-sources').addEventListener('click',()=>{ $('dw-api-results').innerHTML='<p class="dw-empty">Kies een bron om de meest recente gegevens op te halen.</p>'; $('dw-api-status').textContent='Klaar';});
  $('dw-upload-submit').addEventListener('click',()=>importDataset().catch(error=>{$('dw-upload-status').textContent=error.message;}));
  $('dw-indicator-form')?.addEventListener('submit',event=>{event.preventDefault();saveIndicatorContract().catch(error=>$('dw-indicator-save-status').textContent=error.message);});
  $('dw-indicator-validation-form')?.addEventListener('submit',event=>{event.preventDefault();validateIndicatorContractInUi().catch(error=>$('dw-indicator-validation-status').textContent=error.message);});
  $('dw-dataset-validation-form')?.addEventListener('submit',event=>{event.preventDefault();validateDatasetInUi().catch(error=>$('dw-dataset-validation-status').textContent=error.message);});
  $('dw-level').addEventListener('change',()=>{loadSavedDatasets();loadIndicatorCatalog();loadAnalysisDatasets().catch(e=>$('dw-analysis-status').textContent=e.message);});
  $('dw-analysis-dataset').addEventListener('change',()=>loadAnalysisRows($('dw-analysis-dataset').value).catch(e=>$('dw-analysis-status').textContent=e.message));
  $('dw-chart-x').addEventListener('change',renderAnalysisChart);$('dw-chart-y').addEventListener('change',renderAnalysisChart);$('dw-chart-type').addEventListener('change',renderAnalysisChart);$('dw-chart-aggregation')?.addEventListener('change',renderAnalysisChart);
  loadSavedDatasets();loadIndicatorCatalog();loadAnalysisDatasets().catch(e=>$('dw-analysis-status').textContent=e.message);
 }catch(e){$('dw-message').textContent=e.message;$('dw-message').classList.add('error');}
}
function unwrapApiPayload(payload){
 if(Array.isArray(payload))return payload;
 for(const value of Object.values(payload||{}))if(Array.isArray(value))return value;
 return payload&&typeof payload==='object'?[payload]:[];
}
function renderApiMap(rows){
 const mapNode=$('dw-api-map');if(!mapNode)return;
 const points=rows.map(row=>{
  const keys=Object.keys(row||{}),latKey=keys.find(k=>/breedtegraad|latitude/i.test(k)),lonKey=keys.find(k=>/lengtegraad|longitude/i.test(k));
  if(!latKey||!lonKey)return null;
  const lat=Number(row[latKey]),lon=Number(row[lonKey]);
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return null;
  return {lat,lon,name:row.instelling_naam||row.instellingslocatie_naam||row.naam||'Onderwijsinstelling',town:row.instelling_gemeente||row.instellingslocatie_gemeente||''};
 }).filter(Boolean).slice(0,1500);
 if(!points.length){mapNode.hidden=true;return;}
 mapNode.hidden=false;
 if(!window.L)return;
 if(window.dwApiMap){window.dwApiMap.remove();window.dwApiMap=null;}
 window.dwApiMap=L.map(mapNode,{scrollWheelZoom:false}).setView([51.05,4.35],8);
 L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© OpenStreetMap'}).addTo(window.dwApiMap);
 const layer=L.featureGroup();
 points.forEach(point=>L.circleMarker([point.lat,point.lon],{radius:5,color:'#555',weight:1,fillColor:'#d7ad01',fillOpacity:.85}).bindPopup('<b>'+esc(point.name)+'</b><br>'+esc(point.town)).addTo(layer));
 layer.addTo(window.dwApiMap);if(points.length>1)window.dwApiMap.fitBounds(layer.getBounds().pad(.08));
}
function loadApiSource(source){
 const labels={'instellingen':'Instellingen','locaties':'Vestigingsplaatsen','aanbod-so':'Onderwijsaanbod secundair','aanbod-bao':'Onderwijsaanbod basisonderwijs'};
 const unit=$('dw-level').value;
 $('dw-api-status').textContent=labels[source]+' laden…';
 $('dw-api-results').innerHTML='<p class="dw-empty">De bron wordt opgehaald via SAPOV…</p>';
 const qs=new URLSearchParams({bron:source,organizationUnitId:unit});
 fetch('/api/datawijsheid/bron?'+qs.toString()).then(async response=>{
  const raw=await response.text();let data;try{data=JSON.parse(raw);}catch{data={message:raw};}
  if(!response.ok)throw new Error(data.error||data.message||('API-fout '+response.status));
  return data;
 }).then(payload=>{
  const rows=unwrapApiPayload(payload),keys=[...new Set(rows.flatMap(row=>row&&typeof row==='object'?Object.keys(row):[]))].slice(0,8);renderApiMap(rows);
  $('dw-api-status').textContent=labels[source]+' · '+rows.length+' record(s)';
  if(!keys.length){$('dw-api-results').innerHTML='<pre class="dw-json">'+esc(JSON.stringify(payload,null,2).slice(0,12000))+'</pre>';return;}
  const html='<div class="dw-table-wrap"><table class="dw-data-table"><thead><tr>'+keys.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(0,50).map(row=>'<tr>'+keys.map(k=>'<td>'+esc(typeof row[k]==='object'?JSON.stringify(row[k]):row[k]??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><p class="dw-small muted">Toont maximaal 50 van '+rows.length+' ontvangen records. Brondata wordt niet aangepast.</p>';
  $('dw-api-results').innerHTML=html;
 }).catch(error=>{$('dw-api-status').textContent='Bron niet beschikbaar';$('dw-api-results').innerHTML='<div class="dw-api-error">'+esc(error.message)+'</div>';});
}
let dwChart=null,dwCurrentRows=[],dwCurrentQualityStatus='pending';
async function loadAnalysisDatasets(){
 const unit=$('dw-level').value;if(!unit)return;
 const response=await fetch('/api/datawijsheid/datasets?organizationUnitId='+encodeURIComponent(unit));
 const data=await response.json();if(!response.ok)throw new Error(data.error||'Datasets niet beschikbaar.');
 const select=$('dw-analysis-dataset'),old=select.value;
 select.innerHTML='<option value="">Selecteer een dataset</option>'+(data.datasets||[]).map(d=>'<option value="'+esc(d.id)+'">'+esc(d.name)+' · '+esc(d.period_label||d.domain)+(Number(d.contributing_datasets)>1?' · '+d.contributing_datasets+' instellingen':'')+' · '+(d.quality_status==='validated'?'gevalideerd':'te valideren')+'</option>').join('');
 if((data.datasets||[]).some(d=>d.id===old))select.value=old;
}
async function loadAnalysisRows(datasetId){
 if(!datasetId){dwCurrentRows=[];return;}
 const unit=$('dw-level').value;
 const response=await fetch('/api/datawijsheid/datasets/'+encodeURIComponent(datasetId)+'/rows?organizationUnitId='+encodeURIComponent(unit));
 const data=await response.json();if(!response.ok)throw new Error(data.error||'Datasetgegevens niet beschikbaar.');
 dwCurrentRows=data.rows||[];dwCurrentQualityStatus=data.dataset?.quality_status||'pending';
 const headers=[...(data.headers||[])];
 const x=$('dw-chart-x'),y=$('dw-chart-y');
 x.innerHTML='<option value="__organization">Organisatie</option>'+headers.map(k=>'<option value="'+esc(k)+'">'+esc(k)+'</option>').join('');
 const numeric=headers.filter(k=>dwCurrentRows.some(row=>Number.isFinite(Number(row[k]))&&String(row[k]??'').trim()!==''));
 y.innerHTML=numeric.map(k=>'<option value="'+esc(k)+'">'+esc(k)+'</option>').join('');
 x.disabled=false;y.disabled=!numeric.length;
 if(!numeric.length){$('dw-analysis-status').textContent='Geen numerieke kolommen gevonden. Kies een dataset met tel- of meetwaarden.';return;}
 $('dw-analysis-status').textContent=dwCurrentRows.length+' gegevensrijen geladen uit de geselecteerde context en onderliggende instellingen.';
 renderAnalysisChart();
}
function renderAnalysisChart(){
 if(!window.Chart||!dwCurrentRows.length)return;
 const xKey=$('dw-chart-x').value,yKey=$('dw-chart-y').value,type=$('dw-chart-type').value,aggregation=$('dw-chart-aggregation')?.value||'sum';
 if(!xKey||!yKey)return;
 const totals=new Map(),scatter=[];
 dwCurrentRows.forEach(row=>{
  const label=String(xKey==='__organization'?(row.__organization||'Onbekend'):row[xKey]??'Onbekend');
  const raw=String(row[yKey]??'').trim().replace(',','.'),value=Number(raw);
  if(!Number.isFinite(value)||raw==='')return;
  if(type==='scatter'){const xv=Number(String(xKey==='__organization'?(row.__organization||''):row[xKey]??'').trim().replace(',','.'));if(Number.isFinite(xv))scatter.push({x:xv,y:value});}
  else{if(!totals.has(label))totals.set(label,[]);totals.get(label).push(value);}
 });
 const aggregate=v=>aggregation==='count'?v.length:aggregation==='average'?v.reduce((a,b)=>a+b,0)/v.length:aggregation==='min'?Math.min(...v):aggregation==='max'?Math.max(...v):v.reduce((a,b)=>a+b,0);
 const aggLabel={sum:'Som',average:'Gemiddelde',count:'Aantal waarden',min:'Minimum',max:'Maximum'}[aggregation]||'Som';
 const chartData=type==='scatter'?{datasets:[{label:yKey,data:scatter,backgroundColor:'#d7ad01'}]}:{labels:[...totals.keys()],datasets:[{label:aggLabel+' · '+yKey,data:[...totals.values()].map(aggregate),backgroundColor:type==='line'?'rgba(215,173,1,.18)':'#d7ad01',borderColor:'#b18e00',borderWidth:2,tension:.25,fill:type==='line'}]};
 if(dwChart)dwChart.destroy();
 dwChart=new Chart($('dw-analysis-chart'),{type:type==='scatter'?'scatter':type,data:chartData,options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:true}},scales:type==='scatter'?{x:{type:'linear',title:{display:true,text:xKey}},y:{beginAtZero:true,title:{display:true,text:yKey}}}:{y:{beginAtZero:true,title:{display:true,text:yKey}}}}});
 let note=type==='scatter'?scatter.length+' numerieke meetpunten.':totals.size+' categorieën · '+aggLabel.toLowerCase()+' van '+yKey+'.';
 if(aggregation==='average')note+=' Dit is een ongewogen gemiddelde; voor percentages en ratio’s is een gevalideerde teller/noemer nodig.';
 if(aggregation==='sum')note+=' Controleer of de waarde additief is; percentages en ratio’s mogen niet zomaar worden opgeteld.';
 if(dwCurrentQualityStatus!=='validated')note+=' WAARSCHUWING: deze dataset is alleen structureel gecontroleerd en nog niet inhoudelijk gevalideerd. Gebruik de uitkomst niet als officiële beleidsindicator.';
 $('dw-analysis-status').textContent=note;
}
async function loadSavedDatasets(){
 const unit=$('dw-level').value;if(!unit)return;
 try{
  const response=await fetch('/api/datawijsheid/datasets?organizationUnitId='+encodeURIComponent(unit));
  const data=await response.json();if(!response.ok)throw new Error(data.error||'Datasets niet beschikbaar.');
  const validateSelect=$('dw-dataset-validate-id');if(validateSelect){const previous=validateSelect.value;validateSelect.innerHTML='<option value="">Selecteer dataset</option>'+(data.datasets||[]).map(d=>'<option value="'+esc(d.id)+'">'+esc(d.name)+' · '+esc(d.period_label||d.domain)+' · '+(d.quality_status==='validated'?'gevalideerd':'te valideren')+'</option>').join('');if((data.datasets||[]).some(d=>d.id===previous))validateSelect.value=previous;}
  $('dw-saved-datasets').innerHTML=data.datasets?.length?'<div class="dw-saved-list">'+data.datasets.map(d=>'<div class="dw-saved-item"><b>'+esc(d.name)+'</b><span>'+esc(d.domain)+' · '+esc(d.period_label||'Geen periode')+'</span><small>'+Number(d.row_count||0).toLocaleString('nl-BE')+' rijen · '+esc(d.aggregation_level)+(Number(d.contributing_datasets)>1?' · '+d.contributing_datasets+' instellingen':'')+'</small><small>'+(d.quality_status==='validated'?'Inhoudelijk gevalideerd':'Nog niet inhoudelijk gevalideerd')+'</small><small>'+esc(d.owner_name||'')+'</small></div>').join('')+'</div>':'<p class="dw-empty">Er zijn nog geen eigen datasets toegevoegd aan deze organisatiecontext.</p>';
 }catch(error){$('dw-saved-datasets').innerHTML='<div class="dw-api-error">'+esc(error.message)+'</div>';}
}
function parseUploadCsv(text){
 const firstLine=text.replace(/^\uFEFF/,'').split(/\r?\n/,1)[0]||'';
 const delimiter=(firstLine.match(/;/g)||[]).length>(firstLine.match(/,/g)||[]).length?';':',';
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];
  if(ch==='"'&&quoted&&text[i+1]==='"'){cell+='"';i++;}
  else if(ch==='"')quoted=!quoted;
  else if(ch===delimiter&&!quoted){row.push(cell);cell='';}
  else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';}
  else cell+=ch;
 }
 row.push(cell);if(row.some(x=>x.trim()))rows.push(row);
 if(rows.length<2)throw new Error('Het CSV-bestand bevat geen gegevensrijen.');
 const headers=rows.shift().map(x=>x.trim());if(headers.some(x=>!x))throw new Error('Elke kolom moet een naam hebben.');
 if(new Set(headers).size!==headers.length)throw new Error('Dubbele kolomnamen zijn niet toegestaan.');
 if(rows.length>5000)throw new Error('Maximaal 5.000 gegevensrijen per import.');
 return rows.map(values=>Object.fromEntries(headers.map((key,i)=>[key,values[i]??''])));
}
async function importDataset(){
 const unit=$('dw-level').value,file=$('dw-upload-file').files?.[0],name=$('dw-upload-name').value.trim();
 if(!unit)throw new Error('Selecteer eerst een organisatiecontext.');
 if(!name||!file)throw new Error('Vul een datasetnaam in en selecteer een CSV-bestand.');
 if(file.size>2*1024*1024)throw new Error('Het CSV-bestand mag maximaal 2 MB groot zijn.');
 const rows=parseUploadCsv(await file.text());
 const payload={organizationUnitId:unit,name,domain:$('dw-upload-domain').value,period_label:$('dw-upload-period').value.trim(),aggregation_level:$('dw-upload-level').value,rows};
 const response=await fetch('/api/datawijsheid/datasets',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
 const data=await response.json();if(!response.ok)throw new Error(data.error||'Importeren is mislukt.');
 $('dw-upload-status').textContent=data.row_count.toLocaleString('nl-BE')+' gegevensrijen geïmporteerd. De structuurcontrole is geslaagd; inhoudelijke validatie is nog vereist vóór beleidsmatig gebruik.';
 $('dw-upload-file').value='';$('dw-upload-name').value='';await loadSavedDatasets();await loadAnalysisDatasets();
}
const dwReady=init();
/* Overzicht 1: leerlingenstromen naar een geselecteerde vestigingsplaats */
let flowMap=null, flowLayer=null, flowRows=[], flowFeatures=[], flowSelected=null, flowLoading=false;
const flowYears=Array.from({length:10},(_,i)=>2017+i);
const flowYearValue=i=>{const y=flowYears[i];return y+'-'+(y+1);};
const flowYearLabel=i=>{const y=flowYears[i];return y+'–'+(y+1);};
let flowYearIndex=8;
const flowNorm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
function csvRows(text){
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(Boolean);
 if(!lines.length)return [];
 const parse=line=>{const out=[];let cur='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'&&line[i+1]==='"'&&q){cur+='"';i++;}else if(c==='"')q=!q;else if(c===','&&!q){out.push(cur);cur='';}else cur+=c;}out.push(cur);return out;};
 const headers=parse(lines[0]).map(x=>x.trim());
 return lines.slice(1).map(line=>{const vals=parse(line);return Object.fromEntries(headers.map((h,i)=>[h,vals[i]??'']));});
}
function findCol(keys,needles){return keys.find(k=>needles.some(n=>flowNorm(k).includes(flowNorm(n))));}
function flowValue(row,needles){const k=findCol(Object.keys(row),needles);return k?row[k]:'';}
function flowCount(row){const raw=String(flowValue(row,['aantal leerlingen','aantal','leerlingenaantal','totaal'])||'').replace(',','.');const n=Number(raw);return Number.isFinite(n)?n:0;}
function flowColor(v,max){if(!v)return '#eeeeea';const p=v/Math.max(1,max);return p>.8?'#145b39':p>.6?'#3e8b52':p>.4?'#81b76b':p>.2?'#c7dba4':'#e5edcf';}
function initFlowMap(){
 if(!window.L||!$('flow-map'))return;
 flowMap=L.map('flow-map',{scrollWheelZoom:false}).setView([51.05,4.35],8);
 L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© OpenStreetMap'}).addTo(flowMap);
 fetch('https://geo.api.vlaanderen.be/VRBG2025/ogc/features/v1/collections/Refgem/items?f=json&limit=400&crs=http%3A%2F%2Fwww.opengis.net%2Fdef%2Fcrs%2FEPSG%2F0%2F4326')
 .then(r=>{if(!r.ok)throw Error('Gemeentegrenzen niet beschikbaar');return r.json();})
 .then(g=>{flowFeatures=g.features||[];if(flowFeatures.length){flowLayer=L.geoJSON(g,{style:()=>({color:'#fff',weight:1,fillColor:'#eeeeea',fillOpacity:.78})}).addTo(flowMap);flowMap.fitBounds(flowLayer.getBounds());renderFlowMap();}else throw Error('Geen gemeentelijke geometrieën ontvangen');})
 .catch(()=>{$('flow-status').textContent='Kaartgrenzen niet geladen';});
}
function renderFlowMap(){
 if(!flowLayer||!flowRows.length)return;
 const dest=$('flow-destination').value,level=$('flow-level').value;
 const subset=flowRows.filter(r=>{
  const d=String(flowValue(r,['vestigingsplaats','bestemming','vestiging','instelling'])||'');
  const lv=flowNorm(flowValue(r,['onderwijsniveau','hoofdstructuur','niveau'])||'');
  return (!dest||flowNorm(d)===flowNorm(dest))&&(level==='all'||lv.includes(flowNorm(level)));
 });
 const byTown=new Map();
 subset.forEach(r=>{const town=String(flowValue(r,['woonplaats','gemeente woonplaats','fusiegemeente woonplaats','gemeente'])||'').trim();if(!town)return;byTown.set(flowNorm(town),(byTown.get(flowNorm(town))||0)+flowCount(r));});
 const vals=[...byTown.values()],max=Math.max(1,...vals),total=vals.reduce((a,b)=>a+b,0);
 $('flow-total').textContent=total.toLocaleString('nl-BE');
 flowLayer.eachLayer(layer=>{
  const p=layer.feature.properties||{};
  const name=p.NAAM||p.Naam||p.naam||p.Gemeente||p.gemeente||'';
  const n=byTown.get(flowNorm(name))||0;
  layer.setStyle({fillColor:flowColor(n,max),fillOpacity:n?0.86:0.22,color:'#fff',weight:.8});
  layer.unbindTooltip();layer.bindTooltip(name+': '+n.toLocaleString('nl-BE')+' leerlingen');
  layer.off('click');layer.on('click',()=>{$('flow-detail').innerHTML='<b>'+esc(name)+'</b><br>'+n.toLocaleString('nl-BE')+' leerlingen wonen in deze gemeente en gaan naar de geselecteerde vestigingsplaats.';});
 });
 $('flow-status').textContent=subset.length?byTown.size+' herkomstgemeenten':'Geen records voor deze selectie';
 $('flow-detail').textContent=subset.length?'Klik op een gemeente om het aantal leerlingen uit die gemeente te bekijken.':'De dataset bevat geen rijen voor deze combinatie. Controleer de selectie of de veldkoppeling.';
}
async function loadFlowData(){
 if(flowLoading)return;flowLoading=true;
 $('flow-status').textContent='Leerlingenstromen laden…';
 $('flow-year-label').textContent=flowYearLabel(flowYearIndex);
 const schooljaar=flowYearValue(flowYearIndex);
 let teldatum=$('flow-date').value;
 // De dataset voor 1 februari 2027 is nog niet gepubliceerd.
 if(schooljaar==='2026-2027'&&teldatum==='1feb'){
  $('flow-date').value='1okt';
  teldatum='1okt';
  $('flow-detail').textContent='Voor schooljaar 2026–2027 is voorlopig alleen de teldatum 1 oktober beschikbaar. De selectie is daarop aangepast.';
 }
 try{
  const unit=new URLSearchParams(location.search).get('organizationUnitId')||'';
  const qs=new URLSearchParams({organizationUnitId:unit,schooljaar,teldatum});
  const res=await fetch('/api/datawijsheid/leerlingenstromen?'+qs.toString());
  if(!res.ok)throw Error('De leerlingenstromendataset voor '+schooljaar+' kon niet worden opgehaald ('+res.status+').');
  const csv=await res.text();flowRows=csvRows(csv);
  if(!flowRows.length)throw Error('De dataset voor '+schooljaar+' bevat geen leesbare gegevens.');
  const keys=Object.keys(flowRows[0]),destCol=findCol(keys,['vestigingsplaats','bestemming','vestiging','instelling']);
  if(!destCol)throw Error('De kolom voor vestigingsplaats kon niet automatisch worden herkend. Bronkolommen: '+keys.join(', '));
  const dests=[...new Set(flowRows.map(r=>String(r[destCol]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'nl'));
  const current=$('flow-destination').value;
  $('flow-destination').innerHTML=dests.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
  if(dests.includes(current))$('flow-destination').value=current;
  $('flow-destination').disabled=false;
  $('flow-status').textContent=schooljaar+' · '+dests.length+' vestigingsplaatsen';
  renderFlowMap();
 }catch(e){flowRows=[];$('flow-status').textContent='Bron niet beschikbaar';$('flow-detail').textContent=e.message;$('flow-total').textContent='—';}
 finally{flowLoading=false;}
}
function setFlowYear(index){
 flowYearIndex=Math.max(0,Math.min(flowYears.length-1,index));
 $('flow-year-range').value=String(flowYearIndex);
 $('flow-year-label').textContent=flowYearLabel(flowYearIndex);
 loadFlowData();
}
function initFlowTimeline(){
 const range=$('flow-year-range');if(!range)return;
 flowYearIndex=Number(range.value)||8;
 $('flow-year-label').textContent=flowYearLabel(flowYearIndex);
 range.addEventListener('input',()=>{flowYearIndex=Number(range.value);$('flow-year-label').textContent=flowYearLabel(flowYearIndex);});
 range.addEventListener('change',()=>loadFlowData());
 $('flow-year-prev').addEventListener('click',()=>setFlowYear(flowYearIndex-1));
 $('flow-year-next').addEventListener('click',()=>setFlowYear(flowYearIndex+1));
 $('flow-date').addEventListener('change',()=>{if($('flow-date').value==='1feb'&&flowYearIndex===9)setFlowYear(8);else loadFlowData();});
 $('flow-destination').addEventListener('change',renderFlowMap);
 $('flow-level').addEventListener('change',renderFlowMap);
}
if($('flow-map')){dwReady.then(()=>{initFlowMap();initFlowTimeline();loadFlowData();});}
if($('dw-omkadering')){dwReady.then(()=>{loadFunding();['dw-funding-im','dw-funding-search','dw-funding-school','dw-funding-type','dw-funding-program','dw-funding-unit','dw-funding-year'].forEach(id=>$(id).addEventListener(id==='dw-funding-search'?'input':'change',renderFunding));$('dw-funding-export').addEventListener('click',exportFunding);});}

/* AGODI omkaderingsdashboard */
let dwFundingRows=[],dwFundingTrend=null,dwFundingComposition=null,dwFundingSchoolsChart=null,dwFundingFiltered=[];
const fundingFields={year:'SCHOOLJAAR',type:'NUMMER_TOEPASSING',number:'NUMMER_INSTELLING',school:'NAAM_INSTELLING',kind:'NAAM_OMKADERING',kindNo:'NUMMER_OMKADERING',cluster:'NAAM_CLUSTER',unit:'CODE_EENHEID',unitName:'NAAM_EENHEID',awarded:'TOEGEKENDE_EENHEDEN',transfer:'OVERDRACHTEN',net:'NETTO_EENHEDEN',program:'SOORT_PROGRAMMA',start:'BEGINDATUM',end:'EINDDATUM'};
function fundingNumber(value){const n=Number(String(value??'').trim().replace(',','.'));return Number.isFinite(n)?n:0;}
function fundingParseCsv(text){
 const firstLine=text.split(/\r?\n/,1)[0]||'';const delimiter=(firstLine.match(/;/g)||[]).length>(firstLine.match(/,/g)||[]).length?';':',';
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];
  if(ch==='"'&&quoted&&text[i+1]==='"'){cell+='"';i++;}
  else if(ch==='"')quoted=!quoted;
  else if(ch===delimiter&&!quoted){row.push(cell);cell='';}
  else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';}
  else cell+=ch;
 }
 row.push(cell);if(row.some(x=>x.trim()))rows.push(row);
 if(rows.length<2)throw new Error('De AGODI-CSV bevat geen gegevensrijen.');
 const headers=rows.shift().map(x=>x.replace(/^\uFEFF/,'').trim());
 return rows.map(values=>Object.fromEntries(headers.map((key,i)=>[key,(values[i]??'').trim()])));
}
function fundingLabel(row){return row[fundingFields.school]||'Onbekende instelling';}
function fundingGetFiltered(){
 const search=($('dw-funding-search').value||'').trim().toLocaleLowerCase('nl-BE');
 const school=$('dw-funding-school').value,type=$('dw-funding-type').value,program=$('dw-funding-program').value,unit=$('dw-funding-unit').value,year=$('dw-funding-year').value;
 return dwFundingRows.filter(r=>{
  if(![ '3','4'].includes(String(r[fundingFields.type]||'')))return false;
  if(type!=='all'&&String(r[fundingFields.type])!==type)return false;
  if(school&&String(r[fundingFields.number])!==school)return false;
  const im=String(r.NAAM_IM||'');const selectedIm=$('dw-funding-im')?.value||'';if(selectedIm&&im!==selectedIm)return false;
  if(search&&!fundingLabel(r).toLocaleLowerCase('nl-BE').includes(search)&&!String(r[fundingFields.number]||'').includes(search))return false;
  if(program!=='all'&&program!=='both'&&String(r[fundingFields.program]||'')!==program)return false;
  if(unit!=='all'&&String(r[fundingFields.unit]||'')!==unit)return false;
  if(year!=='all'&&String(r[fundingFields.year]||'')!==year)return false;
  return true;
 });
}
function fundingAggregate(rows,field){
 const map=new Map();
 rows.forEach(r=>{const key=String(r[field]||'Onbekend');map.set(key,(map.get(key)||0)+fundingNumber(r[fundingFields.net]));});
 return map;
}
function renderFunding(){
 const rows=fundingGetFiltered();dwFundingFiltered=rows;
 const unit=$('dw-funding-unit').value;
 const unitNames={UL:'Uren-leraar per week',PT:'Punten per week',LT:'Lestijden per week',LU:'Lesuren per week',UR:'Uren per week',AM:'Ambten'};
 const totals=unit==='all'?null:rows.reduce((s,r)=>s+fundingNumber(r[fundingFields.net]),0);
 $('dw-funding-total').textContent=totals===null?'—':totals.toLocaleString('nl-BE',{maximumFractionDigits:2});
 $('dw-funding-total-unit').textContent=unit==='all'?'Selecteer één eenheid':(unitNames[unit]||unit);
 $('dw-funding-types').textContent=new Set(rows.map(r=>r[fundingFields.kindNo]).filter(Boolean)).size.toLocaleString('nl-BE');
 $('dw-funding-latest').textContent=[...new Set(rows.map(r=>r[fundingFields.year]).filter(Boolean))].sort().at(-1)||'—';
 const selected=$('dw-funding-school').selectedOptions[0];
 $('dw-funding-number').textContent=$('dw-funding-school').value||'—';
 $('dw-funding-name').textContent=selected?.textContent||'Geen instelling geselecteerd';
 const program=$('dw-funding-program').value;
 const trendLabels=[...new Set(rows.map(r=>String(r[fundingFields.year]||'')))].filter(Boolean).sort((a,b)=>a.localeCompare(b,'nl',{numeric:true}));
 const trendDatasets=program==='both'?[1,2].map((p,i)=>({label:p===1?'Voltijds':'Deeltijds',data:trendLabels.map(y=>rows.filter(r=>String(r[fundingFields.program]||'')===String(p)&&String(r[fundingFields.year]||'')===y).reduce((sum,r)=>sum+fundingNumber(r[fundingFields.net]),0)),borderColor:i?'#555555':'#d7ad01',backgroundColor:i?'rgba(85,85,85,.12)':'rgba(215,173,1,.15)',tension:.25,fill:true})):[{label:unitNames[unit]||'Netto-eenheden',data:trendLabels.map(y=>rows.filter(r=>String(r[fundingFields.year]||'')===y).reduce((sum,r)=>sum+fundingNumber(r[fundingFields.net]),0)),borderColor:'#d7ad01',backgroundColor:'rgba(215,173,1,.18)',fill:true,tension:.25}];
 if(dwFundingTrend)dwFundingTrend.destroy();
 if(window.Chart&&unit!=='all')dwFundingTrend=new Chart($('dw-funding-trend'),{type:'line',data:{labels:trendLabels,datasets:trendDatasets},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:program==='both'}},scales:{y:{beginAtZero:true}}}});
 else if(unit==='all')$('dw-funding-trend').getContext('2d').clearRect(0,0,$('dw-funding-trend').width,$('dw-funding-trend').height);
 const kinds=fundingAggregate(rows,fundingFields.kind),top=[...kinds.entries()].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,12);
 if(dwFundingComposition)dwFundingComposition.destroy();
 if(window.Chart&&unit!=='all')dwFundingComposition=new Chart($('dw-funding-composition'),{type:'bar',data:{labels:top.map(x=>x[0]),datasets:[{label:'Netto-eenheden',data:top.map(x=>x[1]),backgroundColor:'#d7ad01'}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{beginAtZero:true}}}});
 const schoolTotals=new Map();
 rows.forEach(r=>{const name=fundingLabel(r);schoolTotals.set(name,(schoolTotals.get(name)||0)+fundingNumber(r[fundingFields.net]));});
 const schoolEntries=[...schoolTotals.entries()].sort((a,b)=>b[1]-a[1]).slice(0,20);
 if(dwFundingSchoolsChart)dwFundingSchoolsChart.destroy();
 if(window.Chart&&unit!=='all')dwFundingSchoolsChart=new Chart($('dw-funding-schools'),{type:'bar',data:{labels:schoolEntries.map(x=>x[0]),datasets:[{label:unitNames[unit]||'Netto-eenheden',data:schoolEntries.map(x=>x[1]),backgroundColor:'#d7ad01'}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{beginAtZero:true}}}});
 const byCode=new Map();
 rows.forEach(r=>{const key=[r[fundingFields.kindNo],r[fundingFields.kind],r[fundingFields.unit],r[fundingFields.unitName],r[fundingFields.program]].join('|');if(!byCode.has(key))byCode.set(key,{code:r[fundingFields.kindNo],name:r[fundingFields.kind],unit:r[fundingFields.unitName]||r[fundingFields.unit],program:r[fundingFields.program],awarded:0,transfer:0,net:0});const x=byCode.get(key);x.awarded+=fundingNumber(r[fundingFields.awarded]);x.transfer+=fundingNumber(r[fundingFields.transfer]);x.net+=fundingNumber(r[fundingFields.net]);});
 const list=[...byCode.values()].sort((a,b)=>Math.abs(b.net)-Math.abs(a.net));
 $('dw-funding-table').innerHTML=list.length?'<div class="dw-table-wrap"><table class="dw-data-table"><thead><tr><th>Code</th><th>Soort omkadering</th><th>Eenheid</th><th>Programma</th><th>Toegekend</th><th>Overdrachten</th><th>Netto</th></tr></thead><tbody>'+list.map(x=>'<tr><td>'+esc(x.code)+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.unit)+'</td><td>'+esc(x.program==='1'?'Voltijds':x.program==='2'?'Deeltijds':'Beide')+'</td><td>'+x.awarded.toLocaleString('nl-BE',{maximumFractionDigits:2})+'</td><td>'+x.transfer.toLocaleString('nl-BE',{maximumFractionDigits:2})+'</td><td><b>'+x.net.toLocaleString('nl-BE',{maximumFractionDigits:2})+'</b></td></tr>').join('')+'</tbody></table></div>':'<p class="dw-empty">Geen records voor deze selectie. Probeer een andere school, eenheid of schooljaar.</p>';
}
async function loadFunding(){
 if(dwFundingRows.length)return;
 $('dw-funding-status').textContent='AGODI-dataset laden…';
 try{
  const unit=new URLSearchParams(location.search).get('organizationUnitId')||'';
  const response=await fetch('/api/datawijsheid/omkadering?organizationUnitId='+encodeURIComponent(unit));
  if(!response.ok)throw new Error('AGODI-dataset kon niet worden opgehaald ('+response.status+').');
  dwFundingRows=fundingParseCsv(await response.text());
  const required=Object.values(fundingFields);
  const missing=required.filter(key=>!Object.keys(dwFundingRows[0]||{}).includes(key));
  const core=['SCHOOLJAAR','NUMMER_TOEPASSING','NUMMER_INSTELLING','NAAM_INSTELLING','NUMMER_OMKADERING','NAAM_OMKADERING','TOEGEKENDE_EENHEDEN','OVERDRACHTEN','NETTO_EENHEDEN','CODE_EENHEID','NAAM_EENHEID'];
  const missingCore=core.filter(key=>!Object.keys(dwFundingRows[0]||{}).includes(key));
  if(missingCore.length)throw new Error('De CSV-structuur wijkt af. Ontbrekende kolommen: '+missingCore.join(', '));
  const schools=new Map(),inrichtendeMachten=new Set();
  dwFundingRows.filter(r=>['3','4'].includes(String(r[fundingFields.type]))).forEach(r=>{schools.set(String(r[fundingFields.number]),fundingLabel(r));if(r.NAAM_IM)inrichtendeMachten.add(String(r.NAAM_IM));});
  const imSelect=$('dw-funding-im');const imValues=[...inrichtendeMachten].sort((a,b)=>a.localeCompare(b,'nl'));imSelect.innerHTML='<option value="">Alle inrichtende machten</option>'+imValues.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
  const poov=imValues.find(x=>/provincie.*oost.?vlaanderen|provinciebestuur.*oost.?vlaanderen/i.test(x));if(poov)imSelect.value=poov;
  const select=$('dw-funding-school');
  const opts=[...schools.entries()].sort((a,b)=>a[1].localeCompare(b[1],'nl'));
  select.innerHTML='<option value="">Alle secundaire scholen in de dataset</option>'+opts.map(([num,name])=>'<option value="'+esc(num)+'">'+esc(name)+' · '+esc(num)+'</option>').join('');
  select.disabled=false;
  const years=[...new Set(dwFundingRows.map(r=>r[fundingFields.year]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'nl',{numeric:true}));
  const yearLabel=y=>/^\\d{4}$/.test(y)?y+'–'+(Number(y)+1):y.replace(/-/g,'–');
  $('dw-funding-year').innerHTML='<option value="all">Alle schooljaren</option>'+years.map(y=>'<option value="'+esc(y)+'">'+esc(yearLabel(y))+'</option>').join('');
  $('dw-funding-status').textContent=dwFundingRows.length.toLocaleString('nl-BE')+' rijen · '+schools.size+' secundaire scholen';
  $('dw-funding-school').value='';
  renderFunding();
 }catch(error){$('dw-funding-status').textContent='Bron niet beschikbaar';$('dw-funding-table').innerHTML='<div class="dw-api-error">'+esc(error.message)+'</div>';}
}
function exportFunding(){
 if(!dwFundingFiltered.length)return;
 const headers=Object.keys(dwFundingFiltered[0]);const csv=[headers.join(','),...dwFundingFiltered.map(row=>headers.map(k=>'"'+String(row[k]??'').replace(/"/g,'""')+'"').join(','))].join('\r\n');
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='sapoov-omkadering-selectie.csv';a.click();URL.revokeObjectURL(url);
}
