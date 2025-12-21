/* autumn.js
   - 点击 #btn-autumn-card 显示全屏 Three.js 落叶和果实动画
   - 使用 Three.js 做渲染，GSAP 做动画，ScrollMagic 将滚动进度映射为风力
   - 点击按钮再次关闭或按 Esc 关闭
*/
(function(){
  if (!window.THREE || !window.gsap || !window.ScrollMagic) {
    console.warn('Three/GSAP/ScrollMagic required for autumn.js');
  }

  // Load an SVG (either a path or an inline SVG string) and return a THREE.Texture
  function makeTextureFromSVG(svgPathOrString){
    return new Promise((resolve)=>{
      // if the input looks like an inline SVG string, build a blob URL directly
      const isInline = typeof svgPathOrString === 'string' && svgPathOrString.trim().startsWith('<svg');
      const loadImageFromURL = (url)=>{
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = function(){
          const tex = new THREE.Texture(img);
          tex.needsUpdate = true;
          // revoke blob urls if used
          if (url && url.startsWith('blob:')) try{ URL.revokeObjectURL(url); }catch(_){}
          resolve(tex);
        };
        img.onerror = function(){
          console.warn('Failed to load SVG image at', url);
          // fallback canvas texture
          const size = 140;
          const c = document.createElement('canvas'); c.width = c.height = size;
          const ctx = c.getContext('2d'); ctx.fillStyle = '#FF7043'; ctx.fillRect(0,0,size,size);
          const tex = new THREE.CanvasTexture(c); tex.needsUpdate = true; resolve(tex);
        };
        img.src = url;
      };

      if (isInline){
        // create a blob url from the inline SVG string
        try{
          const blob = new Blob([svgPathOrString], {type: 'image/svg+xml;charset=utf-8'});
          const url = URL.createObjectURL(blob);
          loadImageFromURL(url);
        }catch(e){
          console.warn('Could not create blob from inline SVG', e);
          // fallback: try to load as data URI (escaped)
          try{
            const uri = 'data:image/svg+xml;utf8,' + encodeURIComponent(svgPathOrString);
            loadImageFromURL(uri);
          }catch(err){
            // last resort canvas
            const size = 140; const c = document.createElement('canvas'); c.width = c.height = size;
            const ctx = c.getContext('2d'); ctx.fillStyle = '#FF7043'; ctx.fillRect(0,0,size,size);
            const tex = new THREE.CanvasTexture(c); tex.needsUpdate = true; resolve(tex);
          }
        }
      } else {
        // treat as path: fetch the SVG text and create a blob URL to avoid long inline data URIs
        try{
          fetch(svgPathOrString).then(res=>{
            if (!res.ok) throw new Error('fetch failed');
            return res.text();
          }).then(svgText=>{
            const blob = new Blob([svgText], {type: 'image/svg+xml;charset=utf-8'});
            const url = URL.createObjectURL(blob);
            loadImageFromURL(url);
          }).catch(err=>{
            // if fetch fails, try to load the path directly as image
            console.warn('Failed to fetch SVG, trying direct load:', svgPathOrString, err);
            loadImageFromURL(svgPathOrString);
          });
        }catch(e){
          console.warn('SVG loader error', e);
          loadImageFromURL(svgPathOrString);
        }
      }
    });
  }

  // Only trigger the animation from the Autumn card's button
  const trigger = document.querySelector('#btn-autumn-card');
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
  // autumn light effect elements
  let sunGlow = null;
  let bokehEls = [];
  let orangeTint = null;
  let sunFilter = null;

  // Use relative paths to external SVG/PNG assets to avoid long inline strings
  // Leaf (can be PNG or SVG file placed at src/svg/leaf.svg)
  const _leafPath = './src/svg/leaf.svg';
  // Fruit SVG path
  const _fruitPath = './src/svg/fruit.svg';

  function makeTextureFromPNG(imagePath){
    return new Promise((resolve)=>{
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function(){
        const tex = new THREE.Texture(img);
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.onerror = function(){
        console.warn('Failed to load image:', imagePath);
        // fallback small canvas
        const size = 140;
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const ctx = c.getContext('2d');
        const isLeaf = imagePath && imagePath.toLowerCase().includes('leaf');
        ctx.fillStyle = isLeaf ? '#FF7043' : '#FF9800';
        ctx.beginPath();
        if (isLeaf) ctx.ellipse(size*0.55, size*0.45, size*0.32, size*0.18, -0.5, 0, Math.PI*2);
        else ctx.arc(size/2, size/2, size*0.4, 0, Math.PI*2);
        ctx.fill();
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.src = imagePath;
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
    // Load leaf and fruit textures (auto-detect SVG vs PNG by loader)
    Promise.all([makeTextureFromSVG(_leafPath), makeTextureFromSVG(_fruitPath)]).then(function(textures){
      const leafTex = textures[0];
      const fruitTex = textures[1];
      // create many sprites
      const count = Math.min(120, Math.floor((w*h)/8000)); // scale with screen
      const fruitProb = 0.10; // ~10% are fruits
      for(let i=0;i<count;i++){
        const isFruit = Math.random() < fruitProb;
        const mat = new THREE.SpriteMaterial({map: isFruit ? fruitTex : leafTex, color: 0xffffff, transparent:true});
        const sp = new THREE.Sprite(mat);
        // mark before reset so resetSprite can tune size for fruits
        sp.userData.isFruit = isFruit;
        resetSprite(sp, true);
        // assign sway params on userData
        sp.userData.baseX = sp.position.x;
        // fruits sway a bit less and slower
        sp.userData.swayAmp = isFruit ? gsap.utils.random(8, 36) : gsap.utils.random(20, 90);
        sp.userData.swayFreq = isFruit ? gsap.utils.random(0.0004, 0.0012) : gsap.utils.random(0.0006, 0.0025);
        sp.userData.phase = gsap.utils.random(0, Math.PI*2);
        scene.add(sp);
        sprites.push(sp);

        // animate vertical falling using GSAP; leaves fall faster and more naturally
  const duration = isFruit ? gsap.utils.random(3.5, 7) : gsap.utils.random(3.8, 8);
  const delay = isFruit ? gsap.utils.random(0, 2) : gsap.utils.random(0, 0.8);
        const tween = gsap.to(sp.position, {
          y: - (window.innerHeight/2 + 200),
          duration: duration,
          delay: delay,
          ease: 'power1.in',
          repeat: -1,
          onRepeat: ()=> resetSprite(sp, false)
        });
        tweens.push(tween);

        // rotation animation (leaf/fruit wobble) - faster spinning for falling effect
        const rTween = gsap.to(sp.material, {
          rotation: gsap.utils.random(-Math.PI*2, Math.PI*2),
          duration: isFruit ? gsap.utils.random(2.5, 5) : gsap.utils.random(1.5, 3.5),
          ease: 'none',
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
          // inject autumn-light CSS (only once)
          if (!document.getElementById('autumn-style')){
            const style = document.createElement('style');
            style.id = 'autumn-style';
            style.textContent = `
              @keyframes autumnSunMove{0%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(6%,4%,0) scale(1.06)}100%{transform:translate3d(-4%,8%,0) scale(1)}}
              @keyframes bokehFloat{0%{transform:translateY(0) scale(1);opacity:.45}50%{transform:translateY(-30px) scale(1.15);opacity:.9}100%{transform:translateY(-60px) scale(1);opacity:.18}}
              .autumn-sun{mix-blend-mode:screen;pointer-events:none}
              .autumn-bokeh{mix-blend-mode:screen;pointer-events:none;border-radius:50%}
            `;
            document.head.appendChild(style);
          }

          // add a large warm sun glow (subtle)
          sunGlow = document.createElement('div');
          sunGlow.className = 'autumn-sun';
          Object.assign(sunGlow.style, {
            position: 'absolute',
            left: '6%',
            top: '-10%',
            width: '48vmax',
            height: '48vmax',
            background: 'radial-gradient(circle at 30% 30%, rgba(255,167,38,0.78) 0%, rgba(255,111,0,0.12) 28%, rgba(255,111,0,0) 60%)',
            filter: 'blur(56px) saturate(1.1)',
            opacity: '0.9',
            transformOrigin: '50% 50%',
            animation: 'autumnSunMove 12s linear infinite alternate',
            pointerEvents: 'none'
          });
          overlay.appendChild(sunGlow);

          // add several floating bokeh highlights
          const bokehCount = 6;
          for(let i=0;i<bokehCount;i++){
            const b = document.createElement('div');
            b.className = 'autumn-bokeh';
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
    // Spawn leaves just above the top edge of the screen so they always fall in from above
    const topOffset = gsap.utils.random(10, 60);
    const y = - (vh/2 + topOffset);
    const z = gsap.utils.random(-200, 200);
    sp.position.set(x, y, z);
    // size/opacity tuned for fruits vs leaves
    if (sp.userData && sp.userData.isFruit){
      const scale = gsap.utils.random(22, 68);
      sp.scale.set(scale, scale, 1);
      sp.material.rotation = gsap.utils.random(-0.8,0.8);
      sp.material.opacity = gsap.utils.random(0.45, 0.95);
    }else{
  // default leaf sizes; apply an additional quarter-scale so leaves appear much smaller
  const scale = gsap.utils.random(40, 110) * 0.25;
      sp.scale.set(scale, scale, 1);
      // reduce initial rotation variation for a subtler fall
      sp.material.rotation = gsap.utils.random(-0.4,0.4);
      sp.material.opacity = gsap.utils.random(0.6, 1);
    }
    // update sway params baseX so sway centers around new x
    sp.userData.baseX = x;
    if (sp.userData && sp.userData.isFruit){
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
    // horizontal drift (wind) controlled by 'wind' var - falling leaves pattern
    for(let i=0;i<sprites.length;i++){
      const sp = sprites[i];
      // compute horizontal sway around baseX with wind amplification
      const amp = (sp.userData && sp.userData.swayAmp) ? sp.userData.swayAmp : 40;
      const freq = (sp.userData && sp.userData.swayFreq) ? sp.userData.swayFreq : 0.0015;
      const phase = (sp.userData && sp.userData.phase) ? sp.userData.phase : 0;
      // 自然摇摆：更大幅度的水平漂移，模拟风吹效果
      sp.position.x = sp.userData.baseX + Math.sin(t * freq + phase) * amp * (1 + wind * 0.5);
      
      // 旋转动画：叶子自转下落
      const rotationSpeed = sp.userData.isFruit ? 0.0015 : 0.004;
      const windEffect = Math.abs(wind) * 0.3 + 0.7;
      sp.material.rotation += rotationSpeed * windEffect;
      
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
    overlay.id = 'autumn-overlay';
    overlay.style.position = 'fixed';
    overlay.style.inset = 0;
    overlay.style.zIndex = 9999;
    // don't block page interactions; renderer will be non-interactive
    overlay.style.pointerEvents = 'none';
    // base overlay tint (kept subtle; additional full-screen filters added below)
    overlay.style.background = 'linear-gradient(180deg, rgba(139,69,19,0.02), rgba(255,255,255,0.02))';
    overlay.style.backdropFilter = 'blur(6px)';

    // only create heavy overlay filters on non-mobile widths
    const isMobileVisual = window.innerWidth < 760;
    if (!isMobileVisual){
      // inject overlay filter CSS (only once)
      if (!document.getElementById('autumn-overlay-style')){
        const st = document.createElement('style');
        st.id = 'autumn-overlay-style';
        st.textContent = `
          .autumn-orange-tint{position:absolute;inset:0;background:linear-gradient(180deg, rgba(121,85,72,0.18), rgba(81,45,168,0.06));mix-blend-mode:multiply;pointer-events:none;transition:opacity .6s ease}
          .autumn-sun-filter{position:absolute;right:6%;top:-6%;width:56vmax;height:56vmax;border-radius:50%;background:radial-gradient(circle at 30% 30%, rgba(255,193,7,0.9) 0%, rgba(255,152,0,0.12) 28%, rgba(255,152,0,0) 60%);filter:blur(48px) saturate(1.05);mix-blend-mode:screen;opacity:0.98;pointer-events:none;transition:opacity .6s ease}
        `;
        document.head.appendChild(st);
      }

      // create full-screen orange tint
      orangeTint = document.createElement('div');
      orangeTint.className = 'autumn-orange-tint';
      orangeTint.style.opacity = '0';
      overlay.appendChild(orangeTint);

      // create larger sun filter for warm sunlight effect
      sunFilter = document.createElement('div');
      sunFilter.className = 'autumn-sun-filter';
      sunFilter.style.opacity = '0';
      overlay.appendChild(sunFilter);

      // fade-in filters a little after overlay append for a smooth entrance
      requestAnimationFrame(()=>{
        orangeTint.style.opacity = '1';
        sunFilter.style.opacity = '1';
      });
    }

    // we'll add a small close button (pointer-events:auto) so users can close
    closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label','关闭秋日动画');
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

    // remove autumn light DOM elements + injected style
    try{
      if (sunGlow){ sunGlow.remove(); sunGlow = null; }
      if (bokehEls && bokehEls.length){ bokehEls.forEach(b=>b.remove()); bokehEls = []; }
      const style = document.getElementById('autumn-style'); if (style) style.remove();
    }catch(_){ /* ignore */ }

    // remove overlay filters
    try{
      if (orangeTint){ orangeTint.remove(); orangeTint = null; }
      if (sunFilter){ sunFilter.remove(); sunFilter = null; }
      const ostyle = document.getElementById('autumn-overlay-style'); if (ostyle) ostyle.remove();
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
