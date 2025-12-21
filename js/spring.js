/* leaffall.js
   - 点击 #btn-spring 显示全屏 Three.js 叶子飘落动画（绿叶）
   - 使用 Three.js 做渲染，GSAP 做动画，ScrollMagic 将滚动进度映射为风力
   - 点击按钮再次关闭或按 Esc 关闭
*/
(function(){
  if (!window.THREE || !window.gsap || !window.ScrollMagic) {
    console.warn('Three/GSAP/ScrollMagic required for leaffall.js');
  }

  // Only trigger the animation from the Spring card's button
  const trigger = document.querySelector('#btn-spring-card');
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
  // spring light effect elements
  let sunGlow = null;
  let bokehEls = [];
  let greenTint = null;
  let sunFilter = null;

  // Define the leaf SVG and a petal SVG (petal provided by user)
  const _leafSVG = '<svg t="1762717386953" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="19369" width="200" height="200"><path d="M586.24 639.96s-63.05-26.27-94.58-36.78c0 0-119.77-67.07-190.05-68.55-7.7-0.16-15.39-0.41-23.06-1.09-42.45-3.77-173.08-11.8-212.48 27.61 0 0 105.09-168.14 273.22-178.65 0 0 194.41-31.53 246.95 257.46z" fill="#90B546" p-id="19370"></path><path d="M602 860.64s26.27-42.03 31.53-94.58V603.84s5.25-16.43-10.51 9.84v57.8s-42.03-42.03-68.31-57.8c0 0 26.27 21.02 36.78 42.03 0 0 21.02 15.76 26.27 31.53 0 0 5.25 105.09-36.78 162.88 0.01 0.01 0.01 21.03 21.02 10.52z" fill="#90B546" p-id="19371"></path><path d="M638.78 555.89s-57.8-42.03-42.03-126.1c0 0 52.54-183.9 262.71-236.44 0 0 57.8-10.51 84.07-31.53 0 0-93.68 162.88-120.4 197.04 0 0-131.8 144.49-158.08 202.29 0 0-21.02 63.05-42.03 52.54 0 0 15.76-47.29 15.76-57.8z" fill="#90B546" p-id="19372"></path></svg>';
  const _petalSVG = '<svg t="1762717847894" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="23315" width="200" height="200"><path d="M1021.696341 524.720658l-78.453573-28.54672c-309.721933-112.789489-652.082948 46.912442-764.872438 356.634375l-38.727718 106.501226 78.453574 28.54672c309.721933 112.689675 652.082948-46.912442 764.772623-356.634375l38.827532-106.501226z" fill="#FA765A" opacity=".3" p-id="23316"></path><path d="M373.705755 2.495343l-72.364937 41.722129C15.973429 209.009903-81.74419 573.928816 82.948426 859.396018l56.694186 98.216688 72.364938-41.72213c285.367389-164.892244 383.184821-529.811157 218.392391-815.178546l-56.694186-98.216687z" fill="#FA765A" opacity=".8" p-id="23317"></path></svg>';

  function makeTextureFromSVG(svg){
    return new Promise((resolve)=>{
      const img = new Image();
      img.onload = function(){
        const tex = new THREE.Texture(img);
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.onerror = function(){
        // fallback small canvas
        const size = 140;
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#8ccf6a';
        ctx.beginPath();
        ctx.ellipse(size*0.55, size*0.45, size*0.32, size*0.18, -0.5, 0, Math.PI*2);
        ctx.fill();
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

    // ambient light for subtle shading
    const amb = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(amb);
    // Load both leaf and petal textures and then create sprites
    Promise.all([makeTextureFromSVG(_leafSVG), makeTextureFromSVG(_petalSVG)]).then(function(textures){
      const leafTex = textures[0];
      const petalTex = textures[1];
      // create many sprites
      const count = Math.min(120, Math.floor((w*h)/8000)); // scale with screen
      const petalProb = 0.12; // ~12% are petals
      for(let i=0;i<count;i++){
        const isPetal = Math.random() < petalProb;
        const mat = new THREE.SpriteMaterial({map: isPetal ? petalTex : leafTex, color: 0xffffff, transparent:true});
        const sp = new THREE.Sprite(mat);
        // mark before reset so resetSprite can tune size for petals
        sp.userData.isPetal = isPetal;
        resetSprite(sp, true);
        // assign sway params on userData
        sp.userData.baseX = sp.position.x;
        // petals sway a bit less and slower
        sp.userData.swayAmp = isPetal ? gsap.utils.random(8, 36) : gsap.utils.random(20, 90);
        sp.userData.swayFreq = isPetal ? gsap.utils.random(0.0004, 0.0012) : gsap.utils.random(0.0006, 0.0025);
        sp.userData.phase = gsap.utils.random(0, Math.PI*2);
        scene.add(sp);
        sprites.push(sp);

        // animate vertical looping using GSAP; petals can be slightly faster
        const duration = isPetal ? gsap.utils.random(4.5, 10) : gsap.utils.random(6, 14);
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

        // rotation animation (leaf/petal wobble)
        const rTween = gsap.to(sp.material, {
          rotation: gsap.utils.random(-Math.PI, Math.PI),
          duration: gsap.utils.random(3.6,10),
          ease: 'sine.inOut',
          yoyo:true,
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
          // inject spring-light CSS (only once)
          if (!document.getElementById('leaffall-spring-style')){
            const style = document.createElement('style');
            style.id = 'leaffall-spring-style';
            style.textContent = `
              @keyframes springSunMove{0%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(6%,4%,0) scale(1.06)}100%{transform:translate3d(-4%,8%,0) scale(1)}}
              @keyframes bokehFloat{0%{transform:translateY(0) scale(1);opacity:.45}50%{transform:translateY(-30px) scale(1.15);opacity:.9}100%{transform:translateY(-60px) scale(1);opacity:.18}}
              .spring-sun{mix-blend-mode:screen;pointer-events:none}
              .spring-bokeh{mix-blend-mode:screen;pointer-events:none;border-radius:50%}
            `;
            document.head.appendChild(style);
          }

          // add a large warm sun glow (subtle)
          sunGlow = document.createElement('div');
          sunGlow.className = 'spring-sun';
          Object.assign(sunGlow.style, {
            position: 'absolute',
            left: '6%',
            top: '-10%',
            width: '48vmax',
            height: '48vmax',
            background: 'radial-gradient(circle at 30% 30%, rgba(255,245,200,0.78) 0%, rgba(255,200,120,0.12) 28%, rgba(255,200,120,0) 60%)',
            filter: 'blur(56px) saturate(1.1)',
            opacity: '0.9',
            transformOrigin: '50% 50%',
            animation: 'springSunMove 12s linear infinite alternate',
            pointerEvents: 'none'
          });
          overlay.appendChild(sunGlow);

          // add several floating bokeh highlights
          const bokehCount = 6;
          for(let i=0;i<bokehCount;i++){
            const b = document.createElement('div');
            b.className = 'spring-bokeh';
            const size = Math.floor(8 + Math.random()*36);
            const left = Math.floor(Math.random()*90);
            const top = Math.floor(20 + Math.random()*70);
            const dur = (6 + Math.random()*10).toFixed(2) + 's';
            const delay = (Math.random()*3).toFixed(2) + 's';
            Object.assign(b.style, {
              position: 'absolute',
              left: left + '%',
              top: top + '%',
              width: size + 'px',
              height: size + 'px',
              background: 'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.35) 30%, rgba(255,255,255,0) 70%)',
              filter: 'blur(8px) contrast(1.05)',
              opacity: '0.6',
              transform: 'translateZ(0)',
              animation: `bokehFloat ${dur} ease-in-out ${delay} infinite`,
              pointerEvents: 'none'
            });
            overlay.appendChild(b);
            bokehEls.push(b);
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
    // size/opacity tuned for petals vs leaves
    if (sp.userData && sp.userData.isPetal){
      const scale = gsap.utils.random(22, 68);
      sp.scale.set(scale, scale, 1);
      sp.material.rotation = gsap.utils.random(-0.8,0.8);
      sp.material.opacity = gsap.utils.random(0.45, 0.95);
    }else{
      const scale = gsap.utils.random(40, 110);
      sp.scale.set(scale, scale, 1);
      sp.material.rotation = gsap.utils.random(-0.6,0.6);
      sp.material.opacity = gsap.utils.random(0.6, 1);
    }
    // update sway params baseX so sway centers around new x
    sp.userData.baseX = x;
    if (sp.userData && sp.userData.isPetal){
      sp.userData.swayAmp = gsap.utils.random(8, 36);
      sp.userData.swayFreq = gsap.utils.random(0.0004, 0.0012);
    } else {
      sp.userData.swayAmp = gsap.utils.random(20, 90);
      sp.userData.swayFreq = gsap.utils.random(0.0006, 0.0025);
    }
    sp.userData.phase = gsap.utils.random(0, Math.PI*2);
    // (position/scale/rotation/opacity already set above)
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
        const amp = (sp.userData && sp.userData.swayAmp) ? sp.userData.swayAmp : 40;
        const freq = (sp.userData && sp.userData.swayFreq) ? sp.userData.swayFreq : 0.0015;
        const phase = (sp.userData && sp.userData.phase) ? sp.userData.phase : 0;
        sp.position.x = sp.userData.baseX + Math.sin(t * freq + phase) * amp * (1 + wind);
      // slight rotation
      sp.material.rotation += 0.002 * (0.5 + wind);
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
    overlay.id = 'leaf-overlay';
    overlay.style.position = 'fixed';
    overlay.style.inset = 0;
    overlay.style.zIndex = 9999;
    // don't block page interactions; renderer will be non-interactive
    overlay.style.pointerEvents = 'none';
    // base overlay tint (kept subtle; additional full-screen filters added below)
    overlay.style.background = 'linear-gradient(180deg, rgba(34,139,34,0.02), rgba(255,255,255,0.02))';
    overlay.style.backdropFilter = 'blur(6px)';

    // only create heavy overlay filters on non-mobile widths
    const isMobileVisual = window.innerWidth < 760;
    if (!isMobileVisual){
      // inject overlay filter CSS (only once)
      if (!document.getElementById('leaffall-overlay-style')){
        const st = document.createElement('style');
        st.id = 'leaffall-overlay-style';
        st.textContent = `
          .leaf-green-tint{position:absolute;inset:0;background:linear-gradient(180deg, rgba(20,90,40,0.18), rgba(20,90,40,0.06));mix-blend-mode:multiply;pointer-events:none;transition:opacity .6s ease}
          .leaf-sun-filter{position:absolute;right:6%;top:-6%;width:56vmax;height:56vmax;border-radius:50%;background:radial-gradient(circle at 30% 30%, rgba(255,244,200,0.9) 0%, rgba(255,200,110,0.12) 28%, rgba(255,200,110,0) 60%);filter:blur(48px) saturate(1.05);mix-blend-mode:screen;opacity:0.98;pointer-events:none;transition:opacity .6s ease}
        `;
        document.head.appendChild(st);
      }

      // create full-screen green tint
      greenTint = document.createElement('div');
      greenTint.className = 'leaf-green-tint';
      greenTint.style.opacity = '0';
      overlay.appendChild(greenTint);

      // create larger sun filter for warm sunlight effect
      sunFilter = document.createElement('div');
      sunFilter.className = 'leaf-sun-filter';
      sunFilter.style.opacity = '0';
      overlay.appendChild(sunFilter);

      // fade-in filters a little after overlay append for a smooth entrance
      requestAnimationFrame(()=>{
        greenTint.style.opacity = '1';
        sunFilter.style.opacity = '1';
      });
    }

    // we'll add a small close button (pointer-events:auto) so users can close
    closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label','关闭春日动画');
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

    // remove spring light DOM elements + injected style
    try{
      if (sunGlow){ sunGlow.remove(); sunGlow = null; }
      if (bokehEls && bokehEls.length){ bokehEls.forEach(b=>b.remove()); bokehEls = []; }
      const style = document.getElementById('leaffall-spring-style'); if (style) style.remove();
    }catch(_){ /* ignore */ }

    // remove overlay filters
    try{
      if (greenTint){ greenTint.remove(); greenTint = null; }
      if (sunFilter){ sunFilter.remove(); sunFilter = null; }
      const ostyle = document.getElementById('leaffall-overlay-style'); if (ostyle) ostyle.remove();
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
