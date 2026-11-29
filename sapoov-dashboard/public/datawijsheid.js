const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function init(){
 try{
  const r=await fetch('/api/me',{headers:{accept:'application/json'}});
  const data=await r.json();if(!r.ok)throw new Error(data.error||'Aanmelden is vereist.');
  $('identity').textContent=(data.user.display_name||data.user.email)+' · '+data.user.email;
  const units=data.contexts||[];
  $('dw-level').innerHTML=units.map(u=>'<option value="'+esc(u.id)+'">'+esc(u.name)+' · '+esc(({koepel:'Koepel',schoolbestuur:'Schoolbestuur',school:'School',locatie:'Campus/vestiging'}[u.unit_type]||u.unit_type))+'</option>').join('');
  const chosen=data.selectedOrganizationUnit||units[0];
  if(chosen)$('dw-level').value=chosen.id;
  $('dw-message').textContent=chosen?'Actieve context: '+chosen.name+'. De module-interface is klaar voor koppeling van datasets en analyses.':'Geen organisatiecontext beschikbaar.';
  $('dw-message').classList.toggle('error',!chosen);
 }catch(e){$('dw-message').textContent=e.message;$('dw-message').classList.add('error');}
}
init();