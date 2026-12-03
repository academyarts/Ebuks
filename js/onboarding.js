function trialPanel(){return '<section class="trial-start"><div><span class="trial-kicker">E-BUKS CLOUD</span><h2>Start with 24 hours free.</h2><p>Confirm your email and open your workspace to start the clock. Add your logo and create your first invoice.</p><div class="trial-points">✓ No payment details to start · ✓ Branded workspace · ✓ Sync across devices</div></div><div class="trial-actions"><button class="btn p" onclick="openTrial()">Try eBuks free for 24 hours</button><button class="trial-link" onclick="openTrial(\'signin\')">Already have an account? Sign in</button><small>M500 once off after your trial</small></div></section>';}
function openTrial(mode){mode=mode||'signup';document.getElementById('ebuks-auth-modal')?.remove();var m=document.createElement('div');m.id='ebuks-auth-modal';m.className='auth-modal';var signup=mode!=='signin';m.innerHTML='<div class="auth-dialog"><button class="auth-close" onclick="document.getElementById(\'ebuks-auth-modal\').remove()">×</button><div class="trial-kicker">E-BUKS CLOUD</div><h2 id="auth-title">'+(signup?'Start your 24-hour free trial':'Welcome back')+'</h2><p class="muted">'+(signup?'Your 24 hours start when you first open your workspace after confirming your email.':'Sign in to your business workspace.')+'</p><form id="ebuks-auth-form" onsubmit="submitTrial(event)">'+(signup?'<label>Your name</label><input name="displayName" required maxlength="100" autocomplete="name"><label>Business name</label><input name="businessName" required maxlength="160" autocomplete="organization">':'')+'<label>Email address</label><input name="email" type="email" required autocomplete="email"><label>Password</label><input name="password" type="password" minlength="8" required autocomplete="'+(signup?'new-password':'current-password')+'"><button class="btn p auth-submit" type="submit">'+(signup?'Create account & start trial':'Sign in')+'</button></form><div id="auth-feedback" class="auth-feedback" role="status"></div><button class="trial-link auth-switch" onclick="openTrial(\''+(signup?'signin':'signup')+'\')">'+(signup?'Already registered? Sign in':'New to E-Buks? Start free trial')+'</button><small class="muted">Your business data is private to your workspace.</small></div>';m.addEventListener('click',function(e){if(e.target===m)m.remove();});document.body.appendChild(m);}
async function submitTrial(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type=submit]');
  const message = document.getElementById('auth-feedback');
  const fields = Object.fromEntries(new FormData(form));
  const signup = !!form.elements.businessName;
  button.disabled = true;
  try {
    if (!EBCloud.ready()) throw new Error('Connect to the internet to sign in.');
    const result = signup
      ? await EBCloud.signUp(fields.email, fields.password, fields.displayName, fields.businessName)
      : await EBCloud.signIn(fields.email, fields.password);
    if (result.session) {
      document.getElementById('ebuks-auth-modal')?.remove();
    } else {
      message.textContent = 'Check your email to confirm your address. Your trial starts when you open your workspace.';
    }
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}
