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
  root.innerHTML = '<aside class="access-bar no"><span>'+E(status)+'</span><details class="workspace-account"><summary>Account</summary><div class="account-panel">'+payment+' <button class="btn s" onclick="EBCloud.signOut()">Sign out</button></div></details></aside>' +
    (active ? ed ? editor() : vw && T[r] ? viewer() : r==='settings' ? settings() : r==='clients' ? clientsPg() :
      r==='products' ? productsPg() : r==='scan' ? scanPg() : T[r] ? book(r) : home() : archivePage());
  if (active && ed) its();
  fillImgs(); initSlider();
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
