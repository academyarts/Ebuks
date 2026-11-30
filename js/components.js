/* components.js
   Shared pieces: navigation, footer, header strip and the A4 document sheet. */
function nav(r) {
  const labels = {home:'Home',scan:'Scan receipts',products:'Products',clients:'Clients',settings:'Settings'};
  const links = ['home',...Object.keys(T),'scan','products','clients','settings'].map(key =>
    `<a href="#${key}" ${r===key?'class="on" aria-current="page"':''}>${labels[key] || T[key].s}</a>`).join('');
  return `<nav class="workspace-nav no" aria-label="Workspace"><a class="b" href="#home"><img src="${LOGO}" alt="eBuks home"></a>
    <button class="btn workspace-menu" aria-controls="workspace-links" aria-expanded="false" onclick="toggleWorkspaceMenu(this)">☰ Menu</button>
    <div id="workspace-links" onclick="closeWorkspaceMenu()">${links}<button class="btn s" onclick="syncCloudNow()">Sync</button></div></nav>`;
}
function toggleWorkspaceMenu(button) {
  button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true'));
}
function closeWorkspaceMenu() {
  document.querySelector('.workspace-menu')?.setAttribute('aria-expanded','false');
}
const foot=`<footer class="no">E-Buks · a product of Era Tech · under Inkstream Media<br>Saved on this device. Use Sync to update your cloud books.</footer>`;
function strip(t,d){const s=S.set;if(s.lh)return`<img class="lhi" src="${s.lh}" alt=""><div class="ltt"><span>${T[t].n.toUpperCase()}</span><span>${E(d.no)}</span></div>`;return`<div class="strip ${s.sty} ${s.al=='center'?'center':''}" style="--sc:${s.sc};--stc:${s.stc}"><div class="co">${s.logo?`<img src="${s.logo}" alt="">`:''}<div><b>${E(s.name)}</b><small>${E(s.tag)}</small><small>${[s.addr,s.phone,s.email,s.wa&&'WhatsApp +'+waNum(s.wa)].filter(Boolean).map(E).join(' | ')}</small></div></div><div class="tt">${T[t].n.toUpperCase()}<small>${E(d.no)}</small></div></div>`}
function paper(t,d){const c=calc(d),s=S.set,code=codeOf(t,d);return`<div class="paper">${strip(t,d)}<div class="pb"><div class="row sp" style="align-items:flex-start"><div><small class="muted">${t=='order'?'Supplier':t=='receipt'?'Received from':'Bill to'}</small><br><b>${E(d.client)||'—'}</b><br>${E(d.caddr).replace(/\n/g,'<br>')}${d.cphone?'<br>'+E(d.cphone):''}</div><div style="text-align:right">Date: ${E(d.date)}<br>${T[t].f}: ${E(d.extra)||'—'}<br>Status: ${E(d.status)}</div></div><div class="wrap"><table style="margin-top:16px"><tr><th>Description</th><th>Qty</th><th>Price</th><th style="text-align:right">Amount</th></tr>${d.items.map(x=>`<tr><td>${E(x.d)}</td><td>${+x.q||0}</td><td>${M(x.p)}</td><td style="text-align:right">${M((+x.q||0)*(+x.p||0))}</td></tr>`).join('')}</table></div><div class="tot"><div><span>Subtotal</span><span>${M(c.s)}</span></div>${+d.disc?`<div><span>Discount (${+d.disc}%)</span><span>-${M(c.dc)}</span></div>`:''}${+d.tax?`<div><span>Tax (${+d.tax}%)</span><span>${M(c.tx)}</span></div>`:''}<div class="gt"><span>Total</span><span>${M(c.t)}</span></div></div>${d.notes?`<p style="margin-top:18px"><small class="muted">Notes</small><br>${E(d.notes).replace(/\n/g,'<br>')}</p>`:''}<p class="muted" style="margin:22px 0 14px;text-align:center">${E(s.foot)}</p><div class="auth"><div>${bc(code)}<small>${E(code)}</small></div><small class="muted">To confirm this document is genuine, enter this code under Verify on the E-Buks home page.</small></div></div></div>`}
