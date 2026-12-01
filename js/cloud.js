/* Session, server-issued access and versioned workspace snapshots. */
(() => {
  const cfg = window.EBUKS_CLOUD_CONFIG;
  let client, userId, access, error, timer, generation = 0, syncing = false;
  const ready = () => !!(window.supabase && cfg?.url && cfg.publishableKey);
  const db = () => client ||= window.supabase.createClient(cfg.url,cfg.publishableKey);
  const cacheKey = id => 'ebuks:access:' + id;
  const writable = () => !!access && (access.paid || Date.parse(access.expires) > Date.now());
  function scheduleExpiry() {
    clearTimeout(timer);
    if (!access || access.paid) return;
    const remaining = Date.parse(access.expires) - Date.now();
    if (remaining > 0) timer = setTimeout(()=>{ ed=null; render(); },remaining+1);
  }
  async function open(session, token) {
    if (!session?.user || token !== generation) return;
    const id = session.user.id;
    try {
      const {data,error:requestError} = await db().rpc('ebuks_open_workspace');
      if (token !== generation) return;
      if (requestError) throw requestError;
      selectWorkspace(data.id);
      const local = localStorage.getItem(KEY);
      if (!local && data.books) S = mergeData(data.books);
      if (!local && !data.books) S.set.name = data.name;
      if (!local) {
        localStorage.setItem(KEY,JSON.stringify(S));
        localStorage.setItem(KEY+':base',JSON.stringify(S));
        localStorage.setItem(KEY+':revision',String(data.revision));
      } else if (data.books && local === localStorage.getItem(KEY+':base')) {
        S = mergeData(data.books);
        localStorage.setItem(KEY,JSON.stringify(S));
        localStorage.setItem(KEY+':base',JSON.stringify(S));
        localStorage.setItem(KEY+':revision',String(data.revision));
      }
      access = {id:data.id,expires:data.expires,paid:data.paid};
      localStorage.setItem(cacheKey(id),JSON.stringify(access));
    } catch (failure) {
      if (token !== generation) return;
      const cached = JSON.parse(localStorage.getItem(cacheKey(id)) || 'null');
      if (cached && !navigator.onLine) {selectWorkspace(cached.id); access=cached;}
      else error = failure.message || 'Could not load your workspace.';
    }
    scheduleExpiry(); render();
  }
  function changeSession(session) {
    const next = session?.user.id || null;
    if (userId === next) return;
    userId=next; access=null; error=null; clearTimeout(timer);
    selectWorkspace(null);
    const token=++generation;
    render();
    if (next) setTimeout(()=>open(session,token),0);
  }
  async function bootstrap() {
    db().auth.onAuthStateChange((_event,session)=>changeSession(session));
  }
  async function sync() {
    if (!access || syncing) throw new Error('Wait for your workspace to finish loading or syncing.');
    const token=generation, key=KEY, snapshot=JSON.stringify(S);
    const dirty=snapshot!==localStorage.getItem(key+':base');
    syncing=true;
    try {
      if (dirty && !writable()) throw new Error('Activate your workspace to sync changes.');
      const request=dirty ? db().rpc('ebuks_save_books',{
        expected_revision:Number(localStorage.getItem(key+':revision') || 0), new_books:JSON.parse(snapshot)
      }) : db().rpc('ebuks_open_workspace');
      const {data,error:requestError}=await request;
      if (requestError) throw requestError;
      if (token!==generation) return;
      const remote=JSON.stringify(mergeData(data.books || JSON.parse(snapshot)));
      if (snapshot===JSON.stringify(S)) { S=JSON.parse(remote);localStorage.setItem(key,remote); }
      localStorage.setItem(key+':base',remote);
      localStorage.setItem(key+':revision',String(data.revision));
    } finally { syncing=false; }
  }
  async function signUp(email,password,displayName,businessName) {
    const {data,error}=await db().auth.signUp({email,password,options:{
      data:{display_name:displayName,business_name:businessName}, emailRedirectTo:location.origin+'/'
    }});
    if(error) throw error;
    return data;
  }
  async function signIn(email,password) {
    const {data,error}=await db().auth.signInWithPassword({email,password});
    if(error) throw error;
    return data;
  }
  async function signOut() {
    const {error}=await db().auth.signOut({scope:'local'});
    if(error) alert(error.message);
  }
  async function requestActivation() {
    const {data,error}=await db().rpc('ebuks_request_activation');
    if(error) throw error;
    return data;
  }
  async function mpesa(action,phone) {
    const {data,error}=await db().functions.invoke('ebuks-mpesa',{body:{action,phone}});
    if(error) throw error;
    return data;
  }
  window.EBCloud={mpesa,requestActivation,ready,bootstrap,signUp,signIn,signOut,sync,
    get signedIn(){return !!userId;},get access(){return access;},
    get writable(){return writable();},get error(){return error;}};
})();
