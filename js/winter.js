/* snowfall.js
   - 点击 #btn-winter-card 显示全屏 Three.js 雪花飘落动画
   - 使用 Three.js 做渲染，GSAP 做动画，ScrollMagic 将滚动进度映射为风力
   - 点击按钮再次关闭或按 Esc 关闭
*/
(function(){
  if (!window.THREE || !window.gsap || !window.ScrollMagic) {
    console.warn('Three/GSAP/ScrollMagic required for snowfall.js');
  }

  // Only trigger the animation from the Winter card's button
  const trigger = document.querySelector('#btn-winter-card');
  if (!trigger) return;

  let overlay = null;
  let renderer, scene, camera;
  let sprites = [];
  let tweens = [];
  let rafId = null;
  let controller = null;
  let closeBtn = null;
  let autoCloseTimer = null;
  let wind = 0; // -1..1
  // winter light effect elements
  let moonGlow = null;
  let snowflakeEls = [];
  let blueTint = null;
  let moonFilter = null;

  // Define the snowflake SVG
  const _snowflakeSVG = '<svg t="1762717386953" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="19369" width="200" height="200"><path d="M512 0L540 158H698L562 250L620 408L512 338L404 408L462 250L326 158H482L512 0Z" fill="#ffffff" p-id="19370"></path><path d="M512 338L564 496H722L586 588L644 746L512 676L380 746L438 588L302 496H460L512 338Z" fill="#ffffff" p-id="19371"></path><path d="M512 676L564 834H722L586 926L512 880L438 926L302 834H460L512 676Z" fill="#ffffff" p-id="19372"></path></svg>';
  const _snowflakeSVG2 = '<svg t="1762717847894" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="23315" width="200" height="200"><path d="M512 0C512 0 386 126 386 256C386 386 512 512 512 512C512 512 638 386 638 256C638 126 512 0 512 0ZM512 256C512 256 482 226 482 196C482 166 512 136 512 136C512 136 542 166 542 196C542 226 512 256 512 256Z" fill="#ffffff" opacity=".9" p-id="23316"></path><path d="M512 512C512 512 386 638 386 768C386 898 512 1024 512 1024C512 1024 638 898 638 768C638 638 512 512 512 512ZM512 768C512 768 482 738 482 708C482 678 512 648 512 648C512 648 542 678 542 708C542 738 512 768 512 768Z" fill="#ffffff" opacity=".9" p-id="23317"></path></svg>';

  function makeTextureFromSVG(svg, color){
    return new Promise((resolve)=>{
      const img = new Image();
      img.onload = function(){
        const tex = new THREE.Texture(img);
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.onerror = function(){
        // fallback small canvas
        const size = 100;
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const ctx = c.getContext('2d');
        ctx.fillStyle = color || '#ffffff';
        ctx.beginPath();
        // 简单雪花形状
        ctx.moveTo(size/2, 0);
        ctx.lineTo(size/2, size);
        ctx.moveTo(0, size/2);
        ctx.lineTo(size, size/2);
        ctx.moveTo(size*0.25, size*0.25);
        ctx.lineTo(size*0.75, size*0.75);
        ctx.moveTo(size*0.25, size*0.75);
        ctx.lineTo(size*0.75, size*0.25);
        ctx.lineWidth = size/10;
        ctx.strokeStyle = color || '#ffffff';
        ctx.stroke();
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.src = 'data:image/svg+xml;charset=utf8,' + encodeURIComponent(svg);
    });
  }

  function initThree(container){
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer = new THREE.WebGLRenderer({antialias:true, alpha:true});
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    renderer.setSize(w,h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(50, w/h, 0.1, 2000);
    camera.position.z = 600;

    // ambient light for subtle shading - cool blue for winter
    const amb = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(amb);
    
    // cold blue directional light
    const dirLight = new THREE.DirectionalLight(0xd0e0ff, 0.8);
    dirLight.position.set(1, 1, 1);
    scene.add(dirLight);
    
    // Load both snowflake textures and then create sprites
    Promise.all([makeTextureFromSVG(_snowflakeSVG), makeTextureFromSVG(_snowflakeSVG2)]).then(function(textures){
      const snowTex1 = textures[0];
      const snowTex2 = textures[1];
      // create many sprites
      const count = Math.min(150, Math.floor((w*h)/6000)); // scale with screen - more snowflakes
      const snowTypeProb = 0.4; // ~40% are type 2 snowflakes
      for(let i=0;i<count;i++){
        const isType2 = Math.random() < snowTypeProb;
        const mat = new THREE.SpriteMaterial({map: isType2 ? snowTex2 : snowTex1, color: 0xffffff, transparent:true});
        const sp = new THREE.Sprite(mat);
        // mark before reset so resetSprite can tune size for snowflake types
        sp.userData.isType2 = isType2;
        resetSprite(sp, true);
        // assign sway params on userData
        sp.userData.baseX = sp.position.x;
        // type 2 snowflakes sway a bit less and slower
        sp.userData.swayAmp = isType2 ? gsap.utils.random(5, 20) : gsap.utils.random(10, 40);
        sp.userData.swayFreq = isType2 ? gsap.utils.random(0.0003, 0.0008) : gsap.utils.random(0.0005, 0.0015);
        sp.userData.phase = gsap.utils.random(0, Math.PI*2);
        scene.add(sp);
        sprites.push(sp);

        // animate vertical looping using GSAP; type 2 snowflakes can be slightly slower
        const duration = isType2 ? gsap.utils.random(8, 16) : gsap.utils.random(6, 12);
        const delay = gsap.utils.random(0, 4);
        const tween = gsap.to(sp.position, {
          y: - (window.innerHeight/2 + 200),
          duration: duration,
          delay: delay,
          ease: 'none',
          repeat: -1,
          onRepeat: ()=> resetSprite(sp, false)
        });
        tweens.push(tween);

        // rotation animation (snowflake spin)
        const rTween = gsap.to(sp.material, {
          rotation: gsap.utils.random(-Math.PI*4, Math.PI*4), // more rotation for snowflakes
          duration: gsap.utils.random(5, 15),
          ease: 'linear',
          repeat:-1
        });
        tweens.push(rTween);
      }

      window.addEventListener('resize', onResize);

        // make renderer non-blocking so page controls still work
        if (renderer && renderer.domElement) renderer.domElement.style.pointerEvents = 'none';

        // on small screens, avoid adding extra DOM-heavy visual filters
        const isMobileVisual = window.innerWidth < 760;
        if (!isMobileVisual){
          // inject winter-light CSS (only once)
          if (!document.getElementById('snowfall-winter-style')){
            const style = document.createElement('style');
            style.id = 'snowfall-winter-style';
            style.textContent = `
              @keyframes winterMoonMove{0%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(-8%,-5%,0) scale(1.03)}100%{transform:translate3d(5%,-3%,0) scale(1)}}
              @keyframes snowflakeFloat{0%{transform:translateY(0) scale(1);opacity:.5}50%{transform:translateY(-20px) scale(1.1);opacity:.9}100%{transform:translateY(-40px) scale(1);opacity:.2}}
              .winter-moon{mix-blend-mode:screen;pointer-events:none}
              .winter-snowflake{mix-blend-mode:screen;pointer-events:none}
            `;
            document.head.appendChild(style);
          }

          // add a large cool moon glow
          moonGlow = document.createElement('div');
          moonGlow.className = 'winter-moon';
          Object.assign(moonGlow.style, {
            position: 'absolute',
            right: '10%',
            top: '5%',
            width: '36vmax',
            height: '36vmax',
            background: 'radial-gradient(circle at 30% 30%, rgba(240,240,255,0.7) 0%, rgba(200,210,255,0.1) 35%, rgba(200,210,255,0) 65%)',
            filter: 'blur(48px) saturate(0.9)',
            opacity: '0.8',
            transformOrigin: '50% 50%',
            animation: 'winterMoonMove 18s linear infinite alternate',
            pointerEvents: 'none'
          });
          overlay.appendChild(moonGlow);

          // add several floating snowflake highlights
          const snowflakeCount = 8;
          for(let i=0;i<snowflakeCount;i++){
            const b = document.createElement('div');
            b.className = 'winter-snowflake';
            const size = Math.floor(5 + Math.random()*20);
            const left = Math.floor(Math.random()*95);
            const top = Math.floor(10 + Math.random()*85);
            const dur = (8 + Math.random()*15).toFixed(2) + 's';
            const delay = (Math.random()*5).toFixed(2) + 's';
            Object.assign(b.style, {
              position: 'absolute',
              left: left + '%',
              top: top + '%',
              width: size + 'px',
              height: size + 'px',
              background: 'radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.4) 40%, rgba(255,255,255,0) 80%)',
              filter: 'blur(6px) contrast(1.1)',
              opacity: '0.7',
              transform: 'translateZ(0)',
              animation: `snowflakeFloat ${dur} ease-in-out ${delay} infinite`,
              pointerEvents: 'none'
            });
            overlay.appendChild(b);
            snowflakeEls.push(b);
          }
        }

      // start render loop now that sprites are ready
      animate();
    });
  }

  function resetSprite(sp, initial){
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // world coordinates: center at 0,0 ; camera z positive
    const x = gsap.utils.random(-vw/2 - 100, vw/2 + 100);
    const y = initial ? gsap.utils.random(-vh/2, vh/2) : (vh/2 + gsap.utils.random(50, 300));
    const z = gsap.utils.random(-200, 200);
    sp.position.set(x, y, z);
    // size/opacity tuned for snowflake types
    if (sp.userData && sp.userData.isType2){
      const scale = gsap.utils.random(15, 40);
      sp.scale.set(scale, scale, 1);
      sp.material.rotation = gsap.utils.random(-1, 1);
      sp.material.opacity = gsap.utils.random(0.3, 0.8);
    }else{
      const scale = gsap.utils.random(25, 70);
      sp.scale.set(scale, scale, 1);
      sp.material.rotation = gsap.utils.random(-0.8, 0.8);
      sp.material.opacity = gsap.utils.random(0.5, 0.95);
    }
    // update sway params baseX so sway centers around new x
    sp.userData.baseX = x;
    if (sp.userData && sp.userData.isType2){
      sp.userData.swayAmp = gsap.utils.random(5, 20);
      sp.userData.swayFreq = gsap.utils.random(0.0003, 0.0008);
    } else {
      sp.userData.swayAmp = gsap.utils.random(10, 40);
      sp.userData.swayFreq = gsap.utils.random(0.0005, 0.0015);
    }
    sp.userData.phase = gsap.utils.random(0, Math.PI*2);
  }

  function onResize(){
    if (!renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w,h);
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
  }

  function animate(){
    const t = performance.now();
    // subtle horizontal drift (wind) controlled by 'wind' var
    for(let i=0;i<sprites.length;i++){
      const sp = sprites[i];
      // use a sin wave + wind to nudge x
      const s = 0.25 + (sp.scale.x/100)*0.4;
        // compute horizontal sway around baseX with wind amplification
        const amp = (sp.userData && sp.userData.swayAmp) ? sp.userData.swayAmp : 20;
        const freq = (sp.userData && sp.userData.swayFreq) ? sp.userData.swayFreq : 0.001;
        const phase = (sp.userData && sp.userData.phase) ? sp.userData.phase : 0;
        sp.position.x = sp.userData.baseX + Math.sin(t * freq + phase) * amp * (1 + wind);
      // slight rotation
      sp.material.rotation += 0.001 * (0.5 + wind);
      // if a sprite goes too far horizontally, wrap
      const limit = window.innerWidth/2 + 200;
      if (sp.position.x > limit) sp.position.x = -limit;
      if (sp.position.x < -limit) sp.position.x = limit;
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }

  function openOverlay(){
    if (overlay) return;
    // clear any previous auto-close timer
    if (autoCloseTimer){ clearTimeout(autoCloseTimer); autoCloseTimer = null; }
    overlay = document.createElement('div');
    overlay.id = 'snow-overlay';
    overlay.style.position = 'fixed';
    overlay.style.inset = 0;
    overlay.style.zIndex = 9999;
    // don't block page interactions; renderer will be non-interactive
    overlay.style.pointerEvents = 'none';
    // base overlay tint (kept subtle; additional full-screen filters added below)
    overlay.style.background = 'linear-gradient(180deg, rgba(20,30,60,0.05), rgba(255,255,255,0.02))';
    overlay.style.backdropFilter = 'blur(4px)';

    // only create heavy overlay filters on non-mobile widths
    const isMobileVisual = window.innerWidth < 760;
    if (!isMobileVisual){
      // inject overlay filter CSS (only once)
      if (!document.getElementById('snowfall-overlay-style')){
        const st = document.createElement('style');
        st.id = 'snowfall-overlay-style';
        st.textContent = `
          .snow-blue-tint{position:absolute;inset:0;background:linear-gradient(180deg, rgba(10,20,40,0.15), rgba(10,20,40,0.05));mix-blend-mode:multiply;pointer-events:none;transition:opacity .6s ease}
          .snow-moon-filter{position:absolute;right:10%;top:5%;width:48vmax;height:48vmax;border-radius:50%;background:radial-gradient(circle at 30% 30%, rgba(240,240,255,0.9) 0%, rgba(200,210,255,0.1) 35%, rgba(200,210,255,0) 65%);filter:blur(40px) saturate(0.9);mix-blend-mode:screen;opacity:0.8;pointer-events:none;transition:opacity .6s ease}
        `;
        document.head.appendChild(st);
      }

      // create full-screen blue tint
      blueTint = document.createElement('div');
      blueTint.className = 'snow-blue-tint';
      blueTint.style.opacity = '0';
      overlay.appendChild(blueTint);

      // create larger moon filter for cool moonlight effect
      moonFilter = document.createElement('div');
      moonFilter.className = 'snow-moon-filter';
      moonFilter.style.opacity = '0';
      overlay.appendChild(moonFilter);

      // fade-in filters a little after overlay append for a smooth entrance
      requestAnimationFrame(()=>{
        blueTint.style.opacity = '1';
        moonFilter.style.opacity = '1';
      });
    }

    // we'll add a small close button (pointer-events:auto) so users can close
    closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label','关闭冬日雪花动画');
    closeBtn.innerText = '✕';
    // style the close button
    Object.assign(closeBtn.style, {
      position: 'fixed',
      right: '18px',
      top: '18px',
      zIndex: 10000,
      width: '44px',
      height: '44px',
      borderRadius: '50%',
      border: 'none',
      background: 'rgba(0,0,0,0.5)',
      color: '#fff',
      fontSize: '20px',
      cursor: 'pointer',
      pointerEvents: 'auto',
      backdropFilter: 'blur(4px)'
    });
    closeBtn.addEventListener('click', function(e){ e.stopPropagation(); closeOverlay(); });

  document.body.appendChild(overlay);
  // Remove background blur so underlying page is not visually blurred
  overlay.style.backdropFilter = 'none';
  // initialize three but wait for svg texture to load inside initThree
  initThree(overlay);
    // append the close button after renderer is added so it's visible and interactive
    document.body.appendChild(closeBtn);

    // auto-close after 10 seconds
    autoCloseTimer = setTimeout(()=>{
      try{ closeOverlay({type:'timeout'}); }catch(e){ /* ignore */ }
    }, 10000);

    // create ScrollMagic controller to map scroll to wind
    try{
      controller = new ScrollMagic.Controller();
      const sceneSM = new ScrollMagic.Scene({triggerElement: overlay, duration: window.innerHeight*2})
        .addTo(controller)
        .on('progress', e=>{
          // map progress 0..1 to wind -1..1
          wind = (e.progress * 2) - 1;
        });
    }catch(e){
      controller = null;
    }

  // animation will be started by initThree after textures and sprites are ready

    // handle Escape
    window.addEventListener('keydown', onKey);
  }

  function closeOverlay(e){
    // if click target was overlay (not sprites) or Escape triggered
    if (e && e.type === 'click' && e.target !== overlay) return;
    if (!overlay) return;

    // kill tweens
    tweens.forEach(t=>{ try{ t.kill(); }catch(_){} });
    tweens = [];

    // stop RAF
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;

    // dispose three objects
    try{
      sprites.forEach(sp=>{
        if (sp.material && sp.material.map) sp.material.map.dispose();
        if (sp.material) sp.material.dispose();
        if (sp.geometry) sp.geometry.dispose();
        scene.remove(sp);
      });
      sprites = [];
      if (renderer){ renderer.dispose(); renderer.domElement.remove(); }
    }catch(err){ console.warn(err); }

    // remove winter light DOM elements + injected style
    try{
      if (moonGlow){ moonGlow.remove(); moonGlow = null; }
      if (snowflakeEls && snowflakeEls.length){ snowflakeEls.forEach(b=>b.remove()); snowflakeEls = []; }
      const style = document.getElementById('snowfall-winter-style'); if (style) style.remove();
    }catch(_){ /* ignore */ }

    // remove overlay filters
    try{
      if (blueTint){ blueTint.remove(); blueTint = null; }
      if (moonFilter){ moonFilter.remove(); moonFilter = null; }
      const ostyle = document.getElementById('snowfall-overlay-style'); if (ostyle) ostyle.remove();
    }catch(_){ /* ignore */ }

  // remove overlay element
  overlay.remove(); overlay = null;
  if (closeBtn){ closeBtn.remove(); closeBtn = null; }
  // clear auto-close timer if any
  if (autoCloseTimer){ clearTimeout(autoCloseTimer); autoCloseTimer = null; }
  // mark closed
  opened = false;

    if (controller){ controller.destroy(true); controller = null; }
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
  }

  function onKey(e){ if (e.key === 'Escape') closeOverlay({type:'escape'}); }

  // toggle on the specific trigger click
  let opened = false;
  trigger.addEventListener('click', function(ev){
    ev.preventDefault();
    if (!opened){ openOverlay(); opened = true; }
    else { closeOverlay(); opened = false; }
  });

})();