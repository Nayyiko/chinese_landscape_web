/* summer.js — 重写：取消精灵（花瓣/绿叶），使用重滤镜突出炎热感并加入雷雨元素（雨 + 闪电）。
   行为概要：
   - 点击 `#btn-summer-card` 打开覆盖层；10s 自动关闭并支持右上角手动关闭。
   - 覆盖层以强烈暖色日晕 + 热浪位移滤镜呈现“酷热”，并在其后出现雷雨效果：雨滴（CSS）与闪电（JS 控制亮度脉冲）。
   - 在移动端（宽度 < 760px）降级：减少雨滴数量并关闭高开销的 SVG 位移动画。
*/
(function(){
  const trigger = document.querySelector('#btn-summer-card');
  if (!trigger) return;

  let overlay = null;
  let closeBtn = null;
  let autoCloseTimer = null;
  let rainEls = [];
  let lightningTimer = null;
  let lightningRAF = null;
  let lightningRunning = false;
  let wind = 0; // -1..1 (可由 ScrollMagic/scroll 调整)
  let controller = null;
  let heatAnimRAF = null;
  let thunderAudio = null;

  // 注入基础样式（仅一次）
  function ensureStyles(){
    if (document.getElementById('summer-heat-style')) return;
    const s = document.createElement('style');
    s.id = 'summer-heat-style';
    s.textContent = `
      .summer-overlay-root{position:fixed;inset:0;z-index:9999;pointer-events:none;overflow:hidden}
      .summer-sun{position:absolute;right:2%;top:-12%;width:60vmax;height:60vmax;border-radius:50%;background:radial-gradient(circle at 30% 30%, rgba(255,245,210,0.98) 0%, rgba(255,200,80,0.20) 22%, rgba(255,140,0,0) 45%);filter:blur(80px) saturate(1.15);mix-blend-mode:screen}
      .summer-heat-tint{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg, rgba(255,120,20,0.06), rgba(255,80,20,0.06));mix-blend-mode:screen}
      .summer-rain{position:absolute;inset:0;pointer-events:none;overflow:hidden}
      .summer-rain .drop{position:absolute;top:-20%;background:linear-gradient(180deg, rgba(255,255,255,0.95), rgba(255,255,255,0.4));width:2px;border-radius:2px;opacity:0.85;transform:translateZ(0);will-change:transform,opacity}
      @keyframes dropFall{to{transform:translateY(140vh)}}
      /* 移除全屏闪电，改用SVG绘制真实闪电形状 */
      /* SVG闪电会通过JavaScript直接控制样式 */
      .summer-overlay-close{position:fixed;right:18px;top:18px;z-index:10000;width:44px;height:44px;border-radius:50%;border:none;background:rgba(0,0,0,0.48);color:#fff;font-size:20px;cursor:pointer;pointer-events:auto}
      /* 热浪 SVG 位移覆盖（通过 <svg> filter 实现） */
      .summer-heatfilter-svg{position:absolute;inset:0;pointer-events:none;width:100%;height:100%}
    `;
    document.head.appendChild(s);
  }

  // 创建并打开覆盖层
  function openOverlay(){
    // 预初始化雷声音频，避免首次播放延迟
    initThunderAudio();
    if (overlay) return;
    ensureStyles();

    overlay = document.createElement('div');
    overlay.className = 'summer-overlay-root';
    overlay.id = 'summer-overlay';
    overlay.style.background = 'linear-gradient(180deg, rgba(0,0,0,0.00), rgba(0,0,0,0.00))';
    overlay.style.backdropFilter = 'blur(2px)';

    // 强烈暖色日晕
    const sun = document.createElement('div');
    sun.className = 'summer-sun';
    overlay.appendChild(sun);

    // 热染色层
    const heatTint = document.createElement('div');
    heatTint.className = 'summer-heat-tint';
    overlay.appendChild(heatTint);

    // SVG 位移滤镜（热浪）
    const useHeatFilter = window.innerWidth >= 760; // 移动端禁用复杂滤镜
    if (useHeatFilter){
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS,'svg');
      svg.setAttribute('class','summer-heatfilter-svg');
      svg.setAttribute('preserveAspectRatio','none');
      svg.innerHTML = `
        <defs>
          <filter id="heatTurbulence">
            <feTurbulence id="turb" baseFrequency="0.02 0.01" numOctaves="2" seed="2" />
            <feDisplacementMap in="SourceGraphic" scale="18" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <rect width="100%" height="100%" filter="url(#heatTurbulence)" fill="transparent"/>
      `;
      overlay.appendChild(svg);
      // 动画控制：微幅震荡 baseFrequency
      let inc = 0;
      function heatLoop(){
        inc += 0.0025;
        const f1 = 0.018 + Math.sin(inc)*0.007;
        const f2 = 0.008 + Math.cos(inc*0.7)*0.005;
        const turb = document.getElementById('turb');
        if (turb) turb.setAttribute('baseFrequency', `${f1} ${f2}`);
        heatAnimRAF = requestAnimationFrame(heatLoop);
      }
      heatLoop();
    }

    // 雨层：使用许多 CSS 动画的细长 div 来模拟雨滴
    const rainWrap = document.createElement('div');
    rainWrap.className = 'summer-rain';
    overlay.appendChild(rainWrap);

    const isMobile = window.innerWidth < 760;
    // 大幅增加雨滴数量，进一步提高最小数量并调整计算比例
    const count = isMobile ? 100 : Math.min(500, Math.floor((window.innerWidth*window.innerHeight)/2000));
    for(let i=0;i<count;i++){
      const drop = document.createElement('div');
      drop.className = 'drop';
      const left = Math.random()*120 - 10; // 更广的水平分布
      // 大幅增加雨滴宽度范围，使其更明显
      const width = (Math.random()*3.5 + 1.2).toFixed(2);
      // 大幅增加雨滴长度范围，使其更大
      const len = Math.floor(30 + Math.random()*120); // px height
      // 加快动画速度，使其下落更快
      const dur = (0.5 + Math.random()*0.9).toFixed(2) + 's';
      const delay = (-Math.random()*4).toFixed(2) + 's';
      drop.style.left = left + '%';
      drop.style.width = width + 'px';
      drop.style.height = len + 'px';
      drop.style.opacity = (0.75 + Math.random()*0.25).toFixed(2);
      drop.style.top = (-Math.random()*60 - 15) + '%';
      // 动画：translateY 通过 keyframes fall 执行
      drop.style.animation = `dropFall ${dur} linear ${delay} infinite`;
      // 用 transform 角度模拟风偏移（通过 CSS variable 可由 JS 更新）
      drop.style.transform = `rotate(${(wind*12).toFixed(1)}deg)`;
      rainWrap.appendChild(drop);
      rainEls.push(drop);
    }

    // 闪电容器，用于绘制真实的闪电形状
    const lightningContainer = document.createElement('div');
    lightningContainer.className = 'summer-lightning-container';
    lightningContainer.style.position = 'absolute';
    lightningContainer.style.inset = '0';
    lightningContainer.style.pointerEvents = 'none';
    lightningContainer.style.overflow = 'hidden';
    overlay.appendChild(lightningContainer);
    
    // 创建SVG用于绘制闪电
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.style.position = 'absolute';
    svg.style.top = '0';
    svg.style.left = '0';
    svg.style.pointerEvents = 'none';
    svg.style.opacity = '0';
    svg.id = 'lightning-svg';
    
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke', 'white');
    path.setAttribute('stroke-width', '4');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('fill', 'none');
    path.setAttribute('filter', 'blur(2px)');
    path.id = 'lightning-path';
    
    svg.appendChild(path);
    lightningContainer.appendChild(svg);
    
    // 闪电光晕效果
    const glowPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    glowPath.setAttribute('stroke', '#ffed4e');
    glowPath.setAttribute('stroke-width', '8');
    glowPath.setAttribute('stroke-linecap', 'round');
    glowPath.setAttribute('fill', 'none');
    glowPath.setAttribute('filter', 'blur(4px)');
    glowPath.setAttribute('opacity', '0.4');
    glowPath.id = 'lightning-glow';
    
    svg.insertBefore(glowPath, path);

    // 关闭按钮（pointer-events: auto）
    closeBtn = document.createElement('button');
    closeBtn.className = 'summer-overlay-close';
    closeBtn.setAttribute('aria-label','关闭夏日动画');
    closeBtn.innerText = '✕';
    closeBtn.addEventListener('click', ()=> closeOverlay());

    document.body.appendChild(overlay);
    document.body.appendChild(closeBtn);

    // 自动关闭
    autoCloseTimer = setTimeout(()=> closeOverlay({type:'timeout'}), 10000);

    // ScrollMagic 风力映射（若可用）
    try{
      if (window.ScrollMagic){
        controller = new ScrollMagic.Controller();
        new ScrollMagic.Scene({triggerElement: overlay, duration: window.innerHeight*2})
          .addTo(controller)
          .on('progress', e=>{
            wind = (e.progress*2) - 1; // -1..1
            // update rain tilt
            const ang = (wind*12).toFixed(1);
            rainEls.forEach(d=>{ d.style.transform = `rotate(${ang}deg)`; });
          });
      }
    }catch(e){ /* ignore */ }

    // 启动闪电循环
    startLightning();
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
  }

  // 初始化雷声音频
  function initThunderAudio() {
    if (thunderAudio) return;
    
    // 创建音频元素
    thunderAudio = document.createElement('audio');
    
    // 这里可以设置默认路径，用户可以根据需要修改
    // 用户可以替换为自己的雷声素材路径
    thunderAudio.src = '../src/sounds/thunder.mp3'; // 示例路径
    thunderAudio.volume = 0.7;
    thunderAudio.preload = 'auto';
  }
  
  // 播放雷声
  function playThunder() {
    if (!thunderAudio) initThunderAudio();
    
    // 重置并播放雷声
    try {
      thunderAudio.currentTime = 0;
      thunderAudio.play().catch(err => {
        console.log('播放雷声失败:', err);
      });
    } catch (e) {
      console.log('雷声播放出错:', e);
    }
  }
  
  // 生成闪电路径的函数
  function createLightningPath(startX, startY, endX, endY, forks, maxForkLength) {
    let path = `M ${startX},${startY}`;
    let currentX = startX;
    let currentY = startY;
    let segmentLength = Math.sqrt(Math.pow(endX - startX, 2) + Math.pow(endY - startY, 2)) / 10;
    
    // 主闪电路径
    for (let i = 0; i < 10; i++) {
      // 主要向下，带有随机偏移
      const offsetX = (Math.random() - 0.5) * segmentLength * 2;
      const offsetY = segmentLength * (1 + (Math.random() - 0.5) * 0.4);
      
      currentX += offsetX;
      currentY += offsetY;
      
      // 确保不会过度偏离目标
      if (i > 6) {
        const progress = i / 9;
        currentX = currentX * (1 - progress * 0.8) + endX * progress * 0.8;
      }
      
      path += ` L ${currentX},${currentY}`;
      
      // 添加分支
      if (forks > 0 && Math.random() < 0.3) {
        const branchLength = maxForkLength * (0.5 + Math.random() * 0.5);
        const branchAngle = (Math.random() - 0.5) * Math.PI * 0.8;
        const branchEndX = currentX + Math.cos(branchAngle) * branchLength;
        const branchEndY = currentY + Math.sin(branchAngle + Math.PI/2) * branchLength;
        
        // 递归生成分支闪电
        path += createLightningPath(currentX, currentY, branchEndX, branchEndY, forks - 1, maxForkLength * 0.7);
      }
    }
    
    // 确保结束在目标位置附近
    path += ` L ${endX},${endY}`;
    return path;
  }

  function startLightning(){
    if (lightningRunning) return;
    lightningRunning = true;
    
    const svg = document.getElementById('lightning-svg');
    const path = document.getElementById('lightning-path');
    const glowPath = document.getElementById('lightning-glow');
    
    if (!svg || !path || !glowPath) return;
    
    function oneFlash(){
      // 随机生成闪电的起始和结束位置
      const width = window.innerWidth;
      const height = window.innerHeight;
      
      const startX = Math.random() * width * 0.6 + width * 0.2; // 20% - 80% 宽度
      const startY = 0;
      const endX = startX + (Math.random() - 0.5) * width * 0.3;
      const endY = height * (0.5 + Math.random() * 0.4); // 50% - 90% 高度
      
      // 生成闪电路径
      const lightningPath = createLightningPath(startX, startY, endX, endY, 2, height * 0.2);
      
      // 设置路径
      path.setAttribute('d', lightningPath);
      glowPath.setAttribute('d', lightningPath);
      
      // 模拟真实闪电的多次闪烁效果
      const flashCount = Math.floor(Math.random()*2) + 2; // 2-3次闪烁
      let flashIndex = 0;
      
      function flashSequence(){
        if (flashIndex >= flashCount) return;
        
        // 主闪和后续闪的强度变化
        const intensity = flashIndex === 0 ? 1 : 0.6 + Math.random() * 0.3;
        
        // 无过渡地显示闪电
        svg.style.transition = 'none';
        svg.style.opacity = intensity;
        
        // 在第一次闪电时播放雷声（可能会有延迟，更符合真实效果）
        if (flashIndex === 0) {
          // 添加随机延迟（0-300ms），使雷声与闪电不完全同步
          setTimeout(() => {
            playThunder();
          }, Math.random() * 300);
        }
        
        // 闪电宽度变化
        const width = 3 + Math.random() * 3;
        path.setAttribute('stroke-width', width.toString());
        
        // 闪烁效果
        setTimeout(()=>{
          svg.style.transition = 'opacity 150ms ease-out';
          svg.style.opacity = intensity * 0.3;
        }, 80 + Math.random() * 40);
        
        flashIndex++;
        
        // 下一次闪烁的时间间隔
        if (flashIndex < flashCount) {
          setTimeout(flashSequence, 50 + Math.random() * 80);
        } else {
          // 最后一次闪烁结束
          setTimeout(()=>{ 
            svg.style.transition = 'opacity 300ms ease-out';
            svg.style.opacity = '0'; 
          }, 200 + Math.random() * 100);
          
          // 下次闪电的间隔
          const next = 400 + Math.random() * 1600;
          lightningTimer = setTimeout(oneFlash, next);
        }
      }
      
      flashSequence();
    }
    
    oneFlash();
  }

  function stopLightning(){
    lightningRunning = false;
    if (lightningTimer) { clearTimeout(lightningTimer); lightningTimer = null; }
    if (lightningRAF){ cancelAnimationFrame(lightningRAF); lightningRAF = null; }
  }

  function onResize(){
    // 调整雨滴数量与降级策略（简单处理：不自动重建，但可选择在需要时重开）
  }

  function closeOverlay(evt){
    if (!overlay) return;
    // 清理计时器/动画
    if (autoCloseTimer){ clearTimeout(autoCloseTimer); autoCloseTimer = null; }
    stopLightning();
    if (heatAnimRAF) { cancelAnimationFrame(heatAnimRAF); heatAnimRAF = null; }
    // 移除 DOM
    try{
      rainEls.forEach(e=>{ e.remove(); }); rainEls = [];
      if (overlay) overlay.remove(); overlay = null;
      if (closeBtn) { closeBtn.remove(); closeBtn = null; }
      const st = document.getElementById('summer-heat-style'); if (st) { /* keep style for reuse */ }
      if (controller){ controller.destroy(true); controller = null; }
    }catch(e){ console.warn(e); }
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
  }

  function onKey(e){ if (e.key === 'Escape') closeOverlay({type:'escape'}); }

  let opened = false;
  trigger.addEventListener('click', function(ev){ ev.preventDefault(); if (!opened){ openOverlay(); opened = true; } else { closeOverlay(); opened = false; } });

})();
