// Before/after drag reveal (signature)
  (function(){
    const ba = document.getElementById('ba');
    if(!ba) return;
    const before = ba.querySelector('.before');
    const fog = ba.querySelector('.fog');
    const handle = ba.querySelector('.handle');
    const knob = ba.querySelector('.knob');
    let dragging = false;
    function setPos(clientX){
      const r = ba.getBoundingClientRect();
      let p = ((clientX - r.left) / r.width) * 100;
      p = Math.max(4, Math.min(96, p));
      before.style.clipPath = `inset(0 ${100-p}% 0 0)`;
      fog.style.clipPath = `inset(0 ${100-p}% 0 0)`;
      handle.style.left = p + '%';
      knob.style.left = p + '%';
    }
    const start = () => dragging = true;
    const end = () => dragging = false;
    const move = e => { if(!dragging) return; setPos(e.touches ? e.touches[0].clientX : e.clientX); };
    ba.addEventListener('mousedown', e=>{start();setPos(e.clientX);});
    ba.addEventListener('touchstart', e=>{start();setPos(e.touches[0].clientX);},{passive:true});
    window.addEventListener('mouseup', end);
    window.addEventListener('touchend', end);
    window.addEventListener('mousemove', move);
    window.addEventListener('touchmove', move,{passive:true});
  })();

  // Hero video — korisnik pokreće, dalje kontroliše nativnim kontrolama
  (function(){
    const video = document.getElementById('hero-video');
    const play = document.getElementById('hero-play');
    if(!video || !play) return;
    play.addEventListener('click', ()=>{
      video.controls = true;
      video.play().then(()=>{ play.hidden = true; }).catch(()=>{ /* korisnik može i preko kontrola */ });
    });
    video.addEventListener('pause', ()=>{ if(video.currentTime === 0) play.hidden = false; });
    video.addEventListener('ended', ()=>{ play.hidden = false; video.currentTime = 0; });
  })();

  // Plan buttons -> preselect package + scroll
  document.querySelectorAll('[data-plan]').forEach(b=>{
    b.addEventListener('click', ()=>{
      const sel = document.getElementById('paket');
      const val = b.getAttribute('data-plan');
      [...sel.options].forEach(o=>{ if(o.value===val) sel.value=val; });
    });
  });

  // ---- Slanje porudžbine ----
  // Apps Script Web App URL (.../exec). Kad krenu reklame, zameniti Worker URL-om (worker/) zbog Meta CAPI.
  const ORDER_ENDPOINT = ''; // npr. 'https://script.google.com/macros/s/.../exec'

  (function(){
    const form = document.getElementById('pella-form');
    if(!form) return;
    const okBox = document.getElementById('form-ok');
    const errBox = document.getElementById('form-err');
    const demoBox = document.getElementById('form-demo');
    const btn = form.querySelector('button[type="submit"]');
    const btnText = btn.textContent;
    let sending = false;

    const cookie = n => (document.cookie.match('(^|; )'+n+'=([^;]*)') || [])[2];
    const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
      : 'ev-' + Date.now() + '-' + Math.random().toString(16).slice(2));

    form.addEventListener('submit', async function(e){
      e.preventDefault();
      if(sending) return;

      const data = Object.fromEntries(new FormData(this).entries());
      // honeypot: pravi korisnik ovo polje ne vidi
      if(data.website){ okBox.classList.add('show'); form.style.display = 'none'; return; }
      delete data.website;

      // iznos iz izabranog paketa (Meta value + red u Sheet-u)
      const iznos = parseInt(((data.paket.match(/([\d.]+)\s*rsd/i) || [])[1] || '').replace(/\./g, '')) || 0;
      const eventId = uuid();

      if(!ORDER_ENDPOINT){
        console.warn('ORDER_ENDPOINT nije postavljen u script.js — porudžbina NIJE poslata.', data);
        demoBox.hidden = false;
        demoBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }

      sending = true;
      btn.disabled = true;
      btn.textContent = 'Šaljem…';
      errBox.hidden = true;

      const ctrl = new AbortController();
      const timer = setTimeout(()=> ctrl.abort(), 15000);

      try {
        const res = await fetch(ORDER_ENDPOINT, {
          method: 'POST',
          // text/plain: bez CORS preflight-a, koji Apps Script ne podržava
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            ...data,
            // COD: submit je Lead. Pravi Purchase ide server-side kad kurir potvrdi isporuku
            // (vidi backend/apps-script/Code.gs).
            event_name: 'Lead',
            event_id: eventId,
            value: iznos,
            currency: 'RSD',
            source_url: location.href,
            fbp: cookie('_fbp'),
            fbc: cookie('_fbc')
          }),
          signal: ctrl.signal
        });
        if(!res.ok) throw new Error('HTTP ' + res.status);
        const body = await res.json().catch(()=> ({}));
        if(body.ok === false) throw new Error(body.error || 'endpoint odbio porudžbinu');

        // Pixel Lead sa istim event_id -> deduplikacija sa CAPI eventom
        if(window.fbq) fbq('track', 'Lead', { value: iznos, currency: 'RSD' }, { eventID: eventId });

        form.style.display = 'none';
        okBox.classList.add('show');
        okBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch(err){
        console.error('Slanje porudžbine nije uspelo:', err);
        errBox.hidden = false;
        errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } finally {
        clearTimeout(timer);
        sending = false;
        btn.disabled = false;
        btn.textContent = btnText;
      }
    });
  })();
