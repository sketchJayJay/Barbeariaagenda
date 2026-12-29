(() => {
 const U=Suprema,$=id=>document.getElementById(id);
 const s={services:[],service:null,barbers:[],barber:null,date:'',start:null,step:1,slots:[],requestKey:null,booking:null,config:null,calendarOpen:false,loadingSlots:false,customerMode:'new',lookupPhone:'',lookupFound:false,lookupPending:false};
 let slotsVersion=0,lookupVersion=0,submitting=false;
 const nevou={key:'nevou_whatsapp',label:'Nevou ❄️',whatsappOnly:true};
 const servicePhotos={
  nevou_whatsapp:{file:'nevou',alt:'Referência ilustrativa de cabelo masculino branco platinado'},
  corte_sobrancelha:{file:'corte-sobrancelha',alt:'Referência ilustrativa de corte com sobrancelhas alinhadas'},
  corte:{file:'corte',alt:'Referência ilustrativa de corte masculino com degradê'},
  corte_barba:{file:'corte-barba',alt:'Referência ilustrativa de corte e barba com acabamento'},
  corte_pigmentacao:{file:'corte-pigmentacao',alt:'Referência ilustrativa de corte com pigmentação no cabelo'},
  barba:{file:'barba',alt:'Referência ilustrativa de barba aparada e contornada'},
  corte_barba_pigmentacao:{file:'completo',alt:'Referência ilustrativa de corte, barba e pigmentação'}
 };

 function error(message=''){
  $('formError').hidden=!message;
  $('formError').textContent=message;
 }
 const digits=value=>String(value||'').replace(/\D/g,'');
 const validPhone=value=>/^(?:55)?\d{10,11}$/.test(digits(value));
 const normalizedPhone=value=>{const valueDigits=digits(value);return valueDigits.length===10||valueDigits.length===11?'55'+valueDigits:valueDigits;};
 function profileMatches(){return s.lookupFound&&s.lookupPhone===normalizedPhone($('customerPhone').value);}
 function relativeDay(date){return date===s.config?.today?'Hoje':date===U.addDays(s.config?.today||date,1)?'Amanhã':'';}
 function dateLabel(date){const relative=relativeDay(date);return (relative?relative+' · ':'')+U.dateBR(date);}
 function time(n){return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
 function dayHours(date){return s.barber?.opening_hours?.days.find(day=>day.day===new Date(date+'T12:00:00Z').getUTCDay());}
 function scheduleText(hours){
  const ordered=[1,2,3,4,5,6,0].map(day=>hours.days.find(item=>item.day===day)),groups=[];
  for(const day of ordered){
   const previous=groups[groups.length-1];
   if(previous&&previous.first.enabled===day.enabled&&(!day.enabled||(previous.first.open===day.open&&previous.first.close===day.close)))previous.last=day;
   else groups.push({first:day,last:day});
  }
  return groups.map(({first,last})=>(first.label===last.label?first.label:first.label+' a '+last.label)+': '+(first.enabled?first.open+' às '+first.close:'fechado')).join('\n');
 }
 function renderBarbers(){
  $('barberGrid').innerHTML=s.barbers.map(barber=>`<button type="button" class="barber-option ${s.barber?.id===barber.id?'selected':''}" data-barber="${U.escape(barber.id)}" aria-pressed="${s.barber?.id===barber.id}"><span class="barber-avatar" aria-hidden="true">${U.escape(barber.name.split(' ').map(word=>word[0]).slice(0,2).join(''))}</span><span class="barber-choice-info"><strong>${U.escape(barber.name)}</strong></span><span class="barber-choice-check" aria-hidden="true">${U.icon('check')}</span></button>`).join('');
 }
 function renderOpeningHours(){
  $('openingHours').textContent=s.barber?s.barber.name+'\n'+scheduleText(s.barber.opening_hours):'Escolha o barbeiro para ver os dias e horários de atendimento.';
 }
 function summary(){
  const service=s.service,whatsappOnly=service?.whatsappOnly===true;
  $('summaryBarber').textContent=s.barber?.name||'Escolha seu barbeiro';
  $('reviewBarber').textContent=s.barber?'Com '+s.barber.name:'';
  $('summaryService').textContent=service?.label||'Escolha seu serviço';
  $('summaryDuration').textContent=whatsappOnly?'Agendamento pelo WhatsApp':service?service.duration_min+' minutos de cuidado':'';
  $('summaryDate').textContent=whatsappOnly?'A combinar':s.date?dateLabel(s.date):'Você escolhe';
  $('summaryTime').textContent=whatsappOnly?'A combinar':s.start==null?'Escolha um horário':time(s.start);
  $('summaryTotal').textContent=whatsappOnly?'A combinar':service?U.money(service.price_reais):'—';
  $('reviewService').textContent=whatsappOnly?service.label:service?service.label+' · '+service.duration_min+' min':'';
  $('reviewDate').textContent=s.date?dateLabel(s.date):'';
  $('reviewTime').textContent=s.start==null?'':time(s.start);
  $('reviewTotal').textContent=whatsappOnly?'A combinar':service?U.money(service.price_reais):'';
  if(s.step===1){
   $('nextStep').innerHTML=whatsappOnly?'Agendar pelo WhatsApp '+U.icon('whatsapp'):'Escolher dia e horário '+U.icon('arrow');
   $('stepHint').textContent=whatsappOnly?'Combine seu Nevou diretamente com a Suprema.':'Escolha o barbeiro e o serviço';
  }
  $('nextStep').disabled=s.step===1?(!service||(!whatsappOnly&&!s.barber)):s.start==null||s.loadingSlots;
  document.querySelectorAll('.wizard-nav [data-step]').forEach(button=>{
   const step=Number(button.dataset.step);
   button.disabled=step===2?(!service||whatsappOnly||!s.barber):step===3?(!service||whatsappOnly||!s.barber||s.start==null||s.loadingSlots):false;
  });
 }
 function showStep(n){
  if(n>1&&(!s.service||s.service.whatsappOnly||!s.barber))return;
  if(n===3&&(s.start==null||s.loadingSlots))return;
  s.step=n;error();
  document.querySelectorAll('.wizard-step').forEach((section,i)=>section.hidden=i+1!==n);
  document.querySelectorAll('.wizard-nav [data-step]').forEach(button=>{
   const active=Number(button.dataset.step)===n;
   button.classList.toggle('active',active);
   button.classList.toggle('complete',Number(button.dataset.step)<n);
   if(active)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');
  });
  $('stepCounter').textContent='0'+n+' / 03';
  $('prevStep').hidden=n===1;
  $('nextStep').hidden=n===3;
  $('nextStep').innerHTML=(n===1?'Escolher dia e horário':'Informar meus dados')+' '+U.icon('arrow');
  $('stepHint').textContent=n===1?'Escolha o barbeiro e o serviço':n===2?s.barber.name+' · Horário de Brasília':'';
  $('wizardActions').classList.toggle('final-step',n===3);
  summary();
  if(n===2){renderDateOptions();loadSlots();}
  if(n===3){syncCustomerForm();$('customerPhone').focus({preventScroll:true});}
  if(innerWidth<=760)$('agendar').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
 }
 function renderDateOptions(){
  if(!s.config)return;
  const today=s.config.today,tomorrow=U.addDays(today,1);
  $('todayDate').textContent=U.dateBR(today).slice(0,5);
  $('tomorrowDate').textContent=U.dateBR(tomorrow).slice(0,5);
  $('todayWeekday').textContent=new Date(today+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long'});
  $('tomorrowWeekday').textContent=new Date(tomorrow+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long'});
  for(const [id,date] of [['chooseToday',today],['chooseTomorrow',tomorrow]]){
   const day=dayHours(date),closed=day&&!day.enabled;
   $(id).classList.toggle('closed-day',Boolean(closed));
   $(id).setAttribute('aria-label',(date===today?'Hoje':'Amanhã')+', '+U.dateBR(date)+(closed?', barbeiro indisponível':day?', atendimento a partir das '+day.open:''));
   $(id).querySelector('.day-opening-status').textContent=closed?'Fechado':day?'A partir das '+day.open:'';
  }
  const other=s.date!==today&&s.date!==tomorrow;
  for(const [id,selected] of [['chooseToday',s.date===today],['chooseTomorrow',s.date===tomorrow],['chooseOtherDate',other]]){
   $(id).classList.toggle('selected',selected);
   $(id).setAttribute('aria-pressed',String(selected));
  }
  $('otherDateLabel').textContent=other?U.dateBR(s.date):'Abrir calendário';
  $('datePickerPanel').hidden=!s.calendarOpen;
  $('chooseOtherDate').setAttribute('aria-expanded',String(s.calendarOpen));
  $('bookingDate').min=today;
  $('bookingDate').value=s.date;
  $('selectedDateLabel').textContent=(relativeDay(s.date)?relativeDay(s.date)+' · ':'')+U.dateLong(s.date);
  const day=dayHours(s.date);
  $('sameDayHint').textContent=day&&!day.enabled?s.barber.name+' não atende nesse dia. Escolha outra data ou outro barbeiro.':day?s.barber.name+' · Atendimento das '+day.open+' às '+day.close+'. '+(s.date===today?'Para hoje, aparecem apenas horários que ainda não passaram.':'Horário de Brasília.'):'Os horários seguem o fuso de Brasília.';
 }
 function setDate(date){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<s.config.today){error('Escolha hoje ou uma data futura.');return;}
  s.date=date;s.start=null;s.requestKey=null;error();
  renderDateOptions();summary();
  if(s.step===2)loadSlots();
 }
 async function loadSlots(quiet=false){
  if(!s.service||s.service.whatsappOnly||!s.barber||!s.date)return;
  const version=++slotsVersion;
  s.loadingSlots=true;
  $('slotsArea').setAttribute('aria-busy','true');
  if(!quiet){$('slotsArea').innerHTML='<div class="loading-state">Buscando horários livres…</div>';$('slotsCount').textContent='';$('nextAvailable').hidden=true;}
  summary();
  try{
   const result=await U.api('/api/slots?'+new URLSearchParams({date:s.date,service:s.service.key,barber:s.barber.id}));
   if(version!==slotsVersion)return;
   if(result.opening_hours){s.barber.opening_hours=result.opening_hours;renderOpeningHours();renderBarbers();}
   if(result.today){s.config.today=result.today;s.config.min_date=result.today;$('customerBirth').max=result.today;}
   if(s.date<s.config.today){
    s.calendarOpen=false;setDate(s.config.today);
    U.toast('O dia mudou. Confira os horários de hoje.');return;
   }
   s.slots=result.slots||[];
   if(s.start!=null&&!s.slots.some(slot=>Number(slot.value)===s.start)){
    s.start=null;s.requestKey=null;
    if(quiet)U.toast('Esse horário não está mais disponível. Escolha outro.',true);
   }
   renderDateOptions();renderSlots();
  }catch(e){
   if(version!==slotsVersion)return;
   s.slots=[];s.start=null;$('slotsCount').textContent='';$('nextAvailable').hidden=true;
   $('slotsArea').innerHTML='<div class="empty-state">'+U.icon('refresh')+'<h4>Não foi possível carregar os horários.</h4><p>'+U.escape(e.message)+'</p><button type="button" class="btn secondary" id="retrySlots">Tentar novamente</button></div>';
  }finally{
   if(version===slotsVersion){s.loadingSlots=false;$('slotsArea').setAttribute('aria-busy','false');summary();}
  }
 }
 function renderSlots(){
  const today=s.date===s.config.today;
  $('slotsCount').textContent=s.slots.length?s.slots.length+' livres':'';
  $('nextAvailable').hidden=s.slots.length>0;
  if(!s.slots.length){
   const day=dayHours(s.date);
   if(day&&!day.enabled){
    $('slotsArea').innerHTML='<div class="empty-state">'+U.icon('calendar')+'<h4>'+U.escape(s.barber.name)+' não atende nessa data.</h4><p>Escolha outro dia ou volte para selecionar outro barbeiro.</p></div>';
    return;
   }
   $('slotsArea').innerHTML='<div class="empty-state">'+U.icon('clock')+'<h4>'+(today?'Hoje não há mais horários livres.':'Não há horários livres nessa data.')+'</h4><p>'+(today?'Você pode escolher amanhã ou outra data no calendário.':'Escolha outro dia para encontrar um horário.')+'</p>'+(today?'<button type="button" class="btn primary" id="goTomorrow">Ver horários de amanhã '+U.icon('arrow')+'</button>':'')+'</div>';
   return;
  }
  const groups=[['Manhã',slot=>slot.value<720],['Tarde',slot=>slot.value>=720&&slot.value<1080],['Noite',slot=>slot.value>=1080]];
  $('slotsArea').innerHTML=groups.map(([label,filter])=>{
   const slots=s.slots.filter(filter);
   return slots.length?'<div class="time-group"><span>'+label+'</span><div class="time-grid">'+slots.map(slot=>'<button type="button" class="time-option '+(Number(slot.value)===s.start?'selected':'')+'" data-slot="'+slot.value+'" aria-pressed="'+(Number(slot.value)===s.start)+'">'+U.escape(slot.label)+'</button>').join('')+'</div></div>':'';
  }).join('');
 }
 function lookupStatus(message='',state=''){
  $('lookupStatus').textContent=message;
  $('lookupStatus').hidden=!message;
  $('lookupStatus').dataset.state=state;
 }
 function syncCustomerForm(){
  const returning=s.customerMode==='returning',ready=!returning||profileMatches();
  $('newCustomer').classList.toggle('selected',s.customerMode==='new');
  $('newCustomer').setAttribute('aria-pressed',String(s.customerMode==='new'));
  $('returningCustomer').classList.toggle('selected',returning);
  $('returningCustomer').setAttribute('aria-pressed',String(returning));
  $('customerPhone').required=true;
  $('findCustomer').hidden=!returning;
  $('findCustomer').disabled=s.lookupPending||!validPhone($('customerPhone').value);
  $('findCustomer').innerHTML=s.lookupPending?'Buscando…':U.icon('search')+' Buscar cadastro';
  $('customerDetails').hidden=!ready;
  $('customerName').required=ready;
  $('customerName').disabled=!ready;
  $('customerBirth').disabled=!ready;
  $('customerMarketing').disabled=!ready;
  $('customerModeHint').textContent=returning?(profileMatches()?'Seus dados foram preenchidos. Confira o nome e confirme sua reserva.':'Digite o WhatsApp usado no cadastro e toque em Buscar cadastro.'):'Seu cadastro é salvo ao confirmar a reserva.';
  $('phoneHelp').textContent=returning?'Use o mesmo número que você informou em seu último agendamento.':'A confirmação será enviada para este número quando o WhatsApp da barbearia estiver conectado.';
  $('submitBooking').disabled=submitting||s.lookupPending||!ready;
 }
 function setCustomerMode(mode){
  ++lookupVersion;s.lookupPending=false;s.customerMode=mode;error();
  $('useNewCustomer').hidden=true;
  lookupStatus();
  if(mode==='returning'&&profileMatches())lookupStatus('Cadastro encontrado. Confira seu nome abaixo.','found');
  syncCustomerForm();
 }
 function phoneChanged(){
  const matches=profileMatches();
  if(!matches){
   ++lookupVersion;s.lookupPending=false;
   if(s.lookupFound){
    $('customerName').value='';$('customerBirth').value='';$('customerMarketing').checked=false;
   }
   s.lookupFound=false;s.lookupPhone='';
   $('useNewCustomer').hidden=true;
   lookupStatus();
  }
  syncCustomerForm();
 }
 async function findCustomer(){
  if(s.customerMode!=='returning')return;
  if(!validPhone($('customerPhone').value)){lookupStatus('Informe o WhatsApp com DDD para buscar seu cadastro.','error');$('customerPhone').focus();return;}
  const phone=normalizedPhone($('customerPhone').value),version=++lookupVersion;
  s.lookupPending=true;s.lookupFound=false;s.lookupPhone='';
  $('useNewCustomer').hidden=true;lookupStatus('Buscando seu cadastro…');error();syncCustomerForm();
  try{
   const result=await U.api('/api/customers/lookup?phone='+encodeURIComponent(phone));
   if(version!==lookupVersion||s.customerMode!=='returning'||phone!==normalizedPhone($('customerPhone').value))return;
   if(result.found){
    s.lookupFound=true;s.lookupPhone=phone;
    $('customerName').value=result.customer.name;
    $('customerBirth').value=result.customer.birth_date||'';
    $('customerMarketing').checked=Boolean(result.customer.marketing_opt_in);
    lookupStatus('Cadastro encontrado. Confira seu nome abaixo.','found');
   }else{
    lookupStatus('Não encontramos cadastro com esse número. Confira o WhatsApp ou continue como novo cliente.','missing');
    $('useNewCustomer').hidden=false;
   }
  }catch(e){if(version===lookupVersion)lookupStatus(e.message,'error');}
  finally{
   if(version===lookupVersion){s.lookupPending=false;syncCustomerForm();if(profileMatches())$('customerName').focus({preventScroll:true});}
  }
 }
 async function submit(e){
  e.preventDefault();if(submitting)return;error();
  if(s.service?.whatsappOnly)return;
   if(!s.service||!s.barber||s.start==null){showStep(2);return;}
  if(s.customerMode==='returning'&&!profileMatches()){lookupStatus('Busque seu cadastro antes de confirmar.','error');$('customerPhone').focus();return;}
  const name=$('customerName').value.trim(),phone=$('customerPhone').value.trim();
  if(name.length<2){error('Informe seu nome, com pelo menos 2 letras.');$('customerName').focus();return;}
  if(!validPhone(phone)){error('Informe seu WhatsApp com DDD para confirmar a reserva.');$('customerPhone').focus();return;}
  submitting=true;syncCustomerForm();$('submitBooking').textContent='Reservando seu horário…';
  try{
   s.requestKey||=(crypto.randomUUID?crypto.randomUUID():'reserva-'+Date.now()+'-'+Math.random().toString(36).slice(2));
   const result=await U.api('/api/bookings',{method:'POST',body:JSON.stringify({name,phone,service_key:s.service.key,barber_id:s.barber.id,expected_price_cents:Math.round(s.service.price_reais*100),date:s.date,start_min:s.start,marketing_opt_in:$('customerMarketing').checked,birth_date:$('customerBirth').value,request_key:s.requestKey})});
   s.booking=result.booking;showConfirmation(result);s.requestKey=null;
  }catch(e){
   if(e.details?.code==='price_changed'&&e.details.services){
    const key=s.service.key;
    s.services=e.details.services;s.service=s.services.find(service=>service.key===key);s.requestKey=null;
    renderServices();summary();error('O valor foi atualizado para '+U.money(s.service.price_reais)+'. Confira sua reserva e toque em Confirmar novamente.');return;
   }
   if(/ocupado|horário|funcionamento|data passada/i.test(e.message)){s.start=null;showStep(2);}
   error(e.message);
  }finally{submitting=false;syncCustomerForm();$('submitBooking').innerHTML='Confirmar meu horário '+U.icon('check');}
 }
 function renderServices(){
  $('serviceGrid').innerHTML=[...s.services,nevou].map((v,i)=>{
   const photo=servicePhotos[v.key];
   const visual=photo?`<span class="service-photo"><img src="/assets/servicos/${photo.file}-640.webp" srcset="/assets/servicos/${photo.file}-320.webp 320w, /assets/servicos/${photo.file}-640.webp 640w" sizes="(max-width: 360px) calc((100vw - 70px) / 2), (max-width: 760px) calc((100vw - 96px) / 2), (max-width: 1250px) 280px, 350px" width="640" height="427" alt="${U.escape(photo.alt)}" loading="${i<2?'eager':'lazy'}" decoding="async"></span>`:`<span class="service-photo service-photo-fallback" aria-hidden="true">${U.icon('scissors')}</span>`;
   return `<button type="button" class="service-option ${s.service?.key===v.key?'selected':''}" data-service="${U.escape(v.key)}" aria-pressed="${s.service?.key===v.key}">${visual}<span class="service-content"><strong class="service-name">${U.escape(v.label)}</strong><span class="service-meta"><small>${v.whatsappOnly?U.icon('whatsapp')+' WhatsApp':U.icon('clock')+' '+v.duration_min+' min'}</small><span class="service-price">${v.whatsappOnly?'A combinar':U.money(v.price_reais)}</span></span></span><span class="selection-mark" aria-hidden="true">${U.icon('check')}</span></button>`;
  }).join('');
 }
 function receiptText(b){return `✂️ Barbearia Suprema\nReserva: ${b.ticket}\nCliente: ${b.name}\nServiço: ${b.service_label}\nBarbeiro: ${b.barber_name}\nData: ${U.dateBR(b.date)}\nHorário: ${b.start} às ${b.end}\nValor: ${U.money(b.price_reais)}\n\nAté lá!`;}
 function showConfirmation(j){const b=j.booking,n=j.notification||{};$('wizard').hidden=true;$('confirmation').hidden=false;$('receipt').innerHTML=`<div class="receipt-ticket"><span>SUA RESERVA</span><strong>${U.escape(b.ticket)}</strong></div><h3>${U.escape(b.name)}</h3><p>${U.escape(b.service_label)}</p><p class="receipt-barber">Com ${U.escape(b.barber_name)}</p><div class="receipt-when"><span>${U.icon('calendar')}${U.dateBR(b.date)}</span><span>${U.icon('clock')}${U.escape(b.start)}</span></div><div class="receipt-value"><span>Pagamento na barbearia</span><strong>${U.money(b.price_reais)}</strong></div>`;const link=n.whatsapp_url||`https://wa.me/${s.config.owner_whatsapp}?text=${encodeURIComponent(receiptText(b))}`;$('sendToBarber').href=link;$('sendToBarber').hidden=!s.config.owner_whatsapp;$('notificationNote').textContent=n.status==='accepted'?'A confirmação foi aceita pelo serviço de WhatsApp. Confira o número informado.':n.status==='pending'||n.status==='sending'?'Seu horário já está salvo. A confirmação para o seu WhatsApp está na fila de envio.':n.status==='no_phone'?'Seu horário já está salvo. Como você reservou sem telefone, guarde este comprovante.':'Seu horário já está salvo. Guarde este comprovante; a confirmação por WhatsApp ainda não foi enviada.';$('sendToBarber').firstChild.textContent='Falar com a barbearia ';$('confirmation').scrollIntoView({behavior:'smooth',block:'start'});}
 function downloadCalendar(){const b=s.booking;if(!b)return;const escapeICS=t=>String(t).replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/[,;]/g,'\\$&');const stamp=(t)=>{const d=new Date(`${b.date}T${t}:00-03:00`);return d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');};const txt=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Suprema//Agenda//PT-BR','BEGIN:VEVENT',`UID:${b.ticket}@suprema`,`DTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')}`,`DTSTART:${stamp(b.start)}`,`DTEND:${stamp(b.end)}`,`SUMMARY:${escapeICS('Suprema · '+b.service_label)}`,`DESCRIPTION:${escapeICS('Reserva '+b.ticket+' — '+b.name+' — Barbeiro: '+b.barber_name)}`,'END:VEVENT','END:VCALENDAR',''].join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/calendar;charset=utf-8'}));a.download=`Suprema-${b.ticket}.ics`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}

 document.addEventListener('click',e=>{
  const barber=e.target.closest('[data-barber]'),service=e.target.closest('[data-service]'),slot=e.target.closest('[data-slot]'),step=e.target.closest('[data-step]');
  if(barber){
   s.barber=s.barbers.find(item=>item.id===barber.dataset.barber);
   s.start=null;s.slots=[];s.requestKey=null;++slotsVersion;s.loadingSlots=false;
   renderBarbers();renderDateOptions();renderOpeningHours();summary();
  }
  if(service){
   s.service=service.dataset.service===nevou.key?nevou:s.services.find(item=>item.key===service.dataset.service);
   s.start=null;s.requestKey=null;s.slots=[];++slotsVersion;s.loadingSlots=false;
   renderServices();summary();
  }
  if(slot&&!s.loadingSlots){s.start=Number(slot.dataset.slot);s.requestKey=null;renderSlots();summary();}
  if(step&&!step.disabled)showStep(Number(step.dataset.step));
  if(e.target.closest('#retrySlots'))loadSlots();
  if(e.target.closest('#goTomorrow')){s.calendarOpen=false;setDate(U.addDays(s.config.today,1));}
 });
 $('nextStep').onclick=()=>{
  if(s.step===1&&s.service?.whatsappOnly){
   const phone=digits(s.config?.owner_whatsapp)||'5532998195165';
   const message='Olá! Quero agendar meu nevou na Barbearia Suprema! ☃️'+(s.barber?' Com '+s.barber.name+', se possível.':'');
   window.location.href='https://wa.me/'+phone+'?text='+encodeURIComponent(message);
   return;
  }
  showStep(s.step+1);
 };
 $('prevStep').onclick=()=>showStep(s.step-1);
 $('chooseToday').onclick=()=>{s.calendarOpen=false;setDate(s.config.today);};
 $('chooseTomorrow').onclick=()=>{s.calendarOpen=false;setDate(U.addDays(s.config.today,1));};
 $('chooseOtherDate').onclick=()=>{
  s.calendarOpen=true;renderDateOptions();
  const input=$('bookingDate');input.focus({preventScroll:true});
  try{if(typeof input.showPicker==='function')input.showPicker();}catch{}
 };
 $('bookingDate').onchange=()=>{if($('bookingDate').value&&$('bookingDate').checkValidity())setDate($('bookingDate').value);};
 $('bookingForm').onsubmit=submit;
 $('newCustomer').onclick=()=>setCustomerMode('new');
 $('returningCustomer').onclick=()=>{setCustomerMode('returning');$('customerPhone').focus({preventScroll:true});};
 $('useNewCustomer').onclick=()=>{setCustomerMode('new');$('customerName').focus({preventScroll:true});};
 $('customerPhone').addEventListener('input',phoneChanged);
 $('customerPhone').addEventListener('keydown',e=>{if(e.key==='Enter'&&s.customerMode==='returning'){e.preventDefault();if(!s.lookupPending)findCustomer();}});
 $('findCustomer').onclick=findCustomer;
 $('copyReceipt').onclick=()=>U.copy(receiptText(s.booking));
 $('downloadCalendar').onclick=downloadCalendar;
 $('newBooking').onclick=()=>{
  ++lookupVersion;++slotsVersion;
  s.start=null;s.service=null;s.barber=null;s.booking=null;s.requestKey=null;s.slots=[];s.loadingSlots=false;
  s.lookupFound=false;s.lookupPhone='';s.lookupPending=false;s.calendarOpen=false;s.date=s.config.today;
  $('confirmation').hidden=true;$('wizard').hidden=false;$('bookingForm').reset();
  setCustomerMode('new');renderBarbers();renderOpeningHours();renderServices();renderDateOptions();showStep(1);
 };
 $('nextAvailable').onclick=async()=>{
  const button=$('nextAvailable'),date=s.date,service=s.service?.key,barber=s.barber?.id,version=slotsVersion;
  if(!service||!barber)return;
  button.disabled=true;button.textContent='Procurando…';
  try{
   for(let day=1;day<=14;day++){
    const candidate=U.addDays(date,day),result=await U.api('/api/slots?'+new URLSearchParams({date:candidate,service,barber}));
    if(version!==slotsVersion||date!==s.date||service!==s.service?.key||barber!==s.barber?.id)return;
    if(result.slots.length){s.calendarOpen=candidate!==s.config.today&&candidate!==U.addDays(s.config.today,1);setDate(candidate);return;}
   }
   U.toast('Sem horários nos próximos 14 dias. Escolha outra data no calendário.',true);
  }catch(e){U.toast(e.message,true);}
  finally{button.disabled=false;button.innerHTML='Procurar próximo dia livre '+U.icon('arrow');}
 };
 $('openMyBookings').onclick=()=>{if(!$('myBookingsDialog').open)$('myBookingsDialog').showModal();};
 $('closeMyBookings').onclick=()=>$('myBookingsDialog').close();
 $('myBookingsForm').onsubmit=async e=>{
  e.preventDefault();$('searchBookings').disabled=true;
  try{
   const result=await U.api('/api/customers/bookings?phone='+encodeURIComponent($('myPhone').value));
   $('myBookingsResult').innerHTML=result.bookings.length?result.bookings.map(booking=>'<article class="my-booking"><span class="status-badge active">Reservado</span><h3>'+U.escape(booking.service_label)+'</h3><p>Com '+U.escape(booking.barber_name)+'</p><p>'+U.dateBR(booking.date)+' às <b>'+U.escape(booking.start)+'</b></p><small>'+U.escape(booking.ticket)+' · '+U.money(booking.price_reais)+'</small></article>').join(''):'<div class="empty-state"><h3>Nenhum horário futuro por aqui.</h3><p>Confira o número ou faça sua próxima reserva.</p></div>';
  }catch(e){$('myBookingsResult').textContent=e.message;}
  finally{$('searchBookings').disabled=false;}
 };
 async function init(){
  try{
   const config=await U.api('/api/services');
   s.config=config;s.services=config.services;s.barbers=config.barbers;s.date=config.today;
   $('bookingDate').min=config.today;$('bookingDate').value=s.date;$('customerBirth').max=config.today;
   renderOpeningHours();
   $('contactBarber').href='https://wa.me/'+config.owner_whatsapp+'?text='+encodeURIComponent('Olá! Gostaria de falar com a Barbearia Suprema.');
   renderBarbers();renderServices();renderDateOptions();syncCustomerForm();summary();
  }catch(e){
   error(e.message);$('serviceGrid').innerHTML='<p class="muted">Recarregue a página para tentar novamente.</p>';
   $('openingHours').textContent='Consulte os horários com a barbearia.';
  }
 }
 setInterval(()=>{if(s.step===2&&!document.hidden&&!submitting)loadSlots(true);},25000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&s.step===2)loadSlots(true);});
 init();
})();
