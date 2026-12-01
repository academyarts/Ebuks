/* Public storefront, signed-in books and expired workspace archive. */
function archivePage() {
  let content = '';
  if (vw && S.docs[vw.t]?.[vw.i]) {
    content = '<button class="btn no" onclick="vw=null;render()">All books</button>' + paper(vw.t,S.docs[vw.t][vw.i]);
  } else {
    content = Object.entries(T).map(([type,book]) => {
      const rows = S.docs[type].map((doc,index) =>
        `<button class="btn" onclick="view('${type}',${index})">${E(doc.no)} · ${E(doc.client)} · ${M(calc(doc).t)}</button>`).join(' ');
      return `<section class="card"><h2>${book.s}</h2>${rows || 'No documents yet.'}</section>`;
    }).join('');
  }
  return '<main><h1>Your books</h1>' + content + '</main>';
}
function render() {
  const root = $('#app'), r = R();
  if (!EBCloud.signedIn) {
    root.innerHTML = publicHome();
    initSlider();
    return;
  }
  if (!EBCloud.access) {
    root.innerHTML = '<main class="card"><h1>Opening your workspace</h1><p role="status">' +
      E(EBCloud.error || 'Checking your account…') +
      '</p><button class="btn" onclick="location.reload()">Retry</button> <button class="btn" onclick="EBCloud.signOut()">Sign out</button></main>';
    return;
  }
  const active = EBCloud.writable, paid = EBCloud.access.paid;
  const expiry = new Date(EBCloud.access.expires).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
  const status = paid ? 'Paid workspace' : active ? 'Trial ends ' + expiry : 'Your trial ended ' + expiry + '. Your books are available to view.';
  const activate = paid ? '' : ' <button class="btn s" onclick="requestActivation(this)">Request M500 activation</button>';
  const reference = localStorage.getItem('ebuks:activation:'+EBCloud.access.id);
  const payment = reference && !paid ? paymentReference(reference) : activate;
  root.innerHTML = '<aside class="access-bar no"><span>'+E(status)+'</span>'+ (paid?'':'<button class="btn p s" onclick="openPurchase()">Buy with M-Pesa · M500</button>')+'<details class="workspace-account"><summary>Account</summary><div class="account-panel">'+payment+' <button class="btn s" onclick="EBCloud.signOut()">Sign out</button></div></details></aside>' +
    (active ? ed ? editor() : vw && T[r] ? viewer() : r==='settings' ? settings() : r==='clients' ? clientsPg() :
      r==='products' ? productsPg() : r==='scan' ? scanPg() : T[r] ? book(r) : home() : archivePage());
  if (active && ed) its();
  fillImgs(); initSlider();
  if(sessionStorage.getItem('ebuks:buy')) {
    sessionStorage.removeItem('ebuks:buy');
    if(!paid) openPurchase();
  }
}
async function syncCloudNow() {
  try { await EBCloud.sync(); render(); alert('Workspace synced.'); }
  catch (error) { alert(error.message); }
}
addEventListener('hashchange',()=>{
  ed=vw=cf=cv=pf=imp=rc=bigId=null; pasteOpen=false; render();
});
render();
if (EBCloud.ready()) EBCloud.bootstrap().catch(error=>console.error(error.message));
if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
  addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));

async function requestActivation(button) {
  button.disabled=true;
  try {
    const ticket=await EBCloud.requestActivation();
    if (!button.isConnected) return;
    localStorage.setItem('ebuks:activation:'+EBCloud.access.id,ticket);
    button.insertAdjacentHTML('afterend',paymentReference(ticket));
    button.remove();
  } catch(error) {button.disabled=false;alert(error.message);}
}

function paymentReference(ticket) {
  const subject = encodeURIComponent('eBuks M500 activation '+ticket);
  return `<div class="payment-reference" role="status"><strong>Activation requested</strong><small>Reference: ${E(ticket)}</small><a href="mailto:support@ebuks.co.ls?subject=${subject}">Email support</a></div>`;
}

function openPurchase() {
  if (!EBCloud.access) {
    sessionStorage.setItem('ebuks:buy','1');
    openTrial('signin');
    return;
  }
  if (document.querySelector('#mpesa-dialog')) return;
  const dialog=document.createElement('dialog');
  dialog.id='mpesa-dialog';
  dialog.className='auth-dialog';
  dialog.setAttribute('aria-labelledby','mpesa-title');
  dialog.innerHTML=`<button type="button" class="auth-close" aria-label="Close">×</button>
    <h2 id="mpesa-title">Buy eBuks</h2><p>M500 once off for this business workspace.</p>
    <form hidden><label for="mpesa-phone">M-Pesa phone number</label>
    <input id="mpesa-phone" type="tel" autocomplete="tel" required placeholder="+266 5…">
    <button class="btn p auth-submit">Pay M500 with M-Pesa</button></form>
    <p role="status" aria-live="polite">Checking your payment status…</p>
    <button class="btn check-payment" hidden>Check payment status</button>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'),status=dialog.querySelector('[role=status]'),check=dialog.querySelector('.check-payment');
  const org=EBCloud.access.id;
  let timer,attempts=0;
  dialog.onclose=()=>{clearTimeout(timer);dialog.remove();};
  dialog.querySelector('.auth-close').onclick=()=>dialog.close();
  async function update(action) {
    clearTimeout(timer);
    if(EBCloud.access?.id!==org){dialog.close();return;}
    form.hidden=true;check.hidden=true;
    status.textContent=action==='start'?'Requesting payment…':'Checking payment status…';
    let result;
    try{result=await EBCloud.mpesa(action,form.querySelector('input').value);}
    catch{result={status:'unknown'};}
    if(!dialog.open || EBCloud.access?.id!==org)return;
    switch(result.status) {
      case 'paid': status.textContent='Payment confirmed. Opening your paid workspace…';location.reload();return;
      case 'ready':
      case 'invalid':
      case 'declined':
        form.hidden=false;
        status.textContent=result.status==='invalid'?'Enter your 8-digit Lesotho number or include +266.':result.status==='declined'?'M-Pesa declined the request. Check the number before trying again.':'Approve the M500 request on your phone.';
        return;
      case 'pending':
        status.textContent='Waiting for M-Pesa confirmation. If prompted, approve on your phone. Order '+result.order+'.';
        check.hidden=false;
        if(++attempts<10)timer=setTimeout(()=>update('status'),12000);
        return;
      case 'unavailable': status.textContent='M-Pesa checkout is awaiting merchant setup. You can request manual activation under Account.';return;
      default: status.textContent='Payment status is unavailable. Check again before starting another payment.';check.hidden=false;
    }
  }
  form.onsubmit=event=>{event.preventDefault();update('start');};
  check.onclick=()=>update('status');
  dialog.showModal();update('status');
}
