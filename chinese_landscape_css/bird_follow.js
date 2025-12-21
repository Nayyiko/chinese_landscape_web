// bird_follow.js
// 目标：使页面上的 #birdSprite 元素对鼠标有延迟跟随效果，空闲时上下漂浮，并根据运动方向旋转以模拟飞行。
// 设计要点：
// - lerp 插值平滑位置
// - 通过速度向量计算航向角（限制最大旋转）
// - 当鼠标超过 idleThreshold 毫秒未移动时进入 idle 漂浮
// - 在移动端（触摸设备）降级为仅 idle 漂浮

(function(){
    const sprite = document.getElementById('birdSprite');
    const img = document.getElementById('birdImg');
    const branchSprite = document.getElementById('branchSprite');
    const branchImg = document.getElementById('branchImg');
    if(!sprite || !img) return;

    // 配置
    const config = {
        followSpeed: 0.06,       // 位置 lerp 因子，减小以让鸟移动更慢更轻盈
        rotationSpeed: 0.08,     // 角度 lerp 因子，略微放慢转向平滑度
        maxRotation: 28,         // 最大旋转角度（度数）
        idleThreshold: 1000,     // 毫秒，鼠标停止后进入 idle（更稳）
        idleAmplitude: 6,        // idle 上下漂浮像素幅度（更轻盈）
        idlePeriod: 7000,        // idle 一个完整正弦周期（ms）（更慢更舒缓）
        idleRotate: 5,           // idle 小幅摆动角度
        predictionWeight: 0.22,  // 在角度计算中对 (target - position) 的权重，提升方向感
        touchFallback: true,     // 在触摸设备降级为 idle 漂浮
        pixelRatioAware: true
    };

    // 状态
    let target = { x: window.innerWidth/2, y: window.innerHeight/2 };
    let position = { x: target.x, y: target.y };
    let velocity = { x:0, y:0 };
    let lastMouse = { x: target.x, y: target.y, t: performance.now() };
    let lastMoveTime = performance.now();
    let idle = false;
    let time = 0;

    // 监听鼠标
    let isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    if(!isTouch){
        window.addEventListener('mousemove', (e)=>{
            target.x = e.clientX;
            target.y = e.clientY;
            // 立即把 branchSprite 放到鼠标位置（无延迟）
            if (branchSprite) {
                branchSprite.style.left = e.clientX + 'px';
                branchSprite.style.top = e.clientY + 'px';
            }
            const now = performance.now();
            const dt = Math.max(1, now - lastMouse.t);
            velocity.x = (e.clientX - lastMouse.x) / dt * 16.6667; // 约化到 60fps 等效像素/帧
            velocity.y = (e.clientY - lastMouse.y) / dt * 16.6667;
            lastMouse.x = e.clientX; lastMouse.y = e.clientY; lastMouse.t = now;
            lastMoveTime = now;
            idle = false;
        }, {passive:true});
    } else if(config.touchFallback){
        // 在触摸设备上可监听 touchmove 做短暂跟随（可选）
        let touching = false;
        window.addEventListener('touchstart', (e)=>{ touching = true; }, {passive:true});
        window.addEventListener('touchend', (e)=>{ touching = false; }, {passive:true});
        window.addEventListener('touchmove', (e)=>{
            if(e.touches && e.touches[0]){
                const t0 = e.touches[0];
                target.x = t0.clientX; target.y = t0.clientY;
                lastMoveTime = performance.now();
                idle = false;
                // 立即移动 branchSprite 到触摸点
                if (branchSprite) {
                    branchSprite.style.left = t0.clientX + 'px';
                    branchSprite.style.top = t0.clientY + 'px';
                }
            }
        }, {passive:true});
    }

    // 窗口变化时调整默认目标
    window.addEventListener('resize', ()=>{
        if(!document.hasFocus()) return;
        // 不强制重置，但确保目标在视口范围内
        target.x = Math.min(window.innerWidth, Math.max(0, target.x));
        target.y = Math.min(window.innerHeight, Math.max(0, target.y));
    }, {passive:true});

    // 工具：线性插值
    function lerp(a,b,t){ return a + (b-a) * t; }

    // 角度插值（度）
    function lerpAngle(a,b,t){
        let diff = ((b - a + 180 + 360) % 360) - 180;
        return a + diff * t;
    }

    // 主循环
    let lastFrame = performance.now();
    function tick(now){
        const dt = now - lastFrame; lastFrame = now; time += dt;

        // idle 判断
        if(now - lastMoveTime > config.idleThreshold) idle = true;

        if(idle){
            // idle 漂浮：基于时间的正弦偏移
            const phase = (now % config.idlePeriod) / config.idlePeriod * Math.PI * 2;
            const yOffset = Math.sin(phase) * config.idleAmplitude;
            const xOffset = Math.sin(phase * 0.7) * (config.idleAmplitude * 0.25);
            const idleTargetX = (window.innerWidth * 0.5) + xOffset; // 漂浮中心设为视口中心，略作横向摆动
            const idleTargetY = (window.innerHeight * 0.35) + yOffset; // 比例上靠上，像在空中

            // 慢速趋向 idle 中心
            position.x = lerp(position.x, idleTargetX, 0.02);
            position.y = lerp(position.y, idleTargetY, 0.02);

            // idle 小幅旋转摆动
            const idleAngle = Math.sin(phase) * config.idleRotate;
            const currentRotation = getRotationFromTransform(sprite);
            const nextRotation = lerpAngle(currentRotation, idleAngle, config.rotationSpeed);
            applyTransform(position.x, position.y, nextRotation);

            // 轻微透明闪动，增添生命感（幅度略减）
            const opacity = 0.9 + Math.sin(phase * 1.3) * 0.06;
            sprite.style.opacity = opacity;

            // idle 时保持较小的阴影，移除模糊
            img.style.filter = `drop-shadow(0px 6px rgba(0,0,0,0.06))`;
        } else {
            // 有目标位置：平滑插值到目标
            position.x = lerp(position.x, target.x, config.followSpeed);
            position.y = lerp(position.y, target.y, config.followSpeed);

            // 计算方向角度：基于瞬时 velocity，并加入对 (target - position) 的预测权重以增强朝向感
            const vx = velocity.x + (target.x - position.x) * config.predictionWeight;
            const vy = velocity.y + (target.y - position.y) * config.predictionWeight;
            const angleRad = Math.atan2(vy, vx);
            const angleDeg = angleRad * 180 / Math.PI;

            // 限制旋转在 [-maxRotation, maxRotation]
            const clamped = Math.max(-config.maxRotation, Math.min(config.maxRotation, angleDeg));

            // 平滑角度变化
            const currentRotation = getRotationFromTransform(sprite);
            const nextRotation = lerpAngle(currentRotation, clamped, config.rotationSpeed);

            applyTransform(position.x, position.y, nextRotation);

            // 当快速移动时稍微放大并降低透明度以表现速度感
            const speed = Math.sqrt(vx*vx + vy*vy);
            // 减小随速度的放大量，保持轻盈感
            const scale = 1 + Math.min(0.12, speed * 0.002);
            img.style.transform = `translate3d(-50%, -50%, 0) rotate(${nextRotation}deg) scale(${scale})`;
            sprite.style.opacity = 0.95;

            // 根据速度添加轻微运动模糊（通过 filter blur 与 drop-shadow 结合模拟）
            // 更轻微的模糊/阴影以免影响轻盈感
            const blur = Math.min(3, speed * 0.02); // 最大 3px
            const shadowY = Math.min(8, blur * 1.3);
            const shadowAlpha = Math.min(0.35, 0.04 + speed * 0.0015);
            img.style.filter = `blur(${blur}px) drop-shadow(0px ${shadowY}px rgba(0,0,0,${shadowAlpha}))`;
        }

        requestAnimationFrame(tick);
    }

    // 从 transform 中解析旋转角度（deg），若不存在返回 0
    function getRotationFromTransform(el){
        const t = el.style.transform || getComputedStyle(el).transform;
        if(!t || t === 'none') return 0;
        // matrix(a,b,c,d,tx,ty) -> angle = atan2(b, a)
        const m = t.match(/matrix\(([-0-9e., ]+)\)/);
        if(m){
            const parts = m[1].split(',').map(s=>parseFloat(s));
            if(parts.length >= 2){
                const a = parts[0], b = parts[1];
                const ang = Math.atan2(b, a) * 180 / Math.PI;
                return ang;
            }
        }
        // fallback check for rotate(...)
        const r = t.match(/rotate\(([-0-9.]+)deg\)/);
        if(r) return parseFloat(r[1]);
        return 0;
    }

    // 将坐标与角度应用到元素（使用 translate3d 保持 GPU 加速）
    function applyTransform(x,y,deg){
        sprite.style.left = (x) + 'px';
        sprite.style.top = (y) + 'px';
        // img transform 里包含 translate(-50%,-50%) 已在 img 上应用
        // 在外层仅设置旋转与中心对齐
        // 使用外层旋转来避免影响内层 scale 动画
        sprite.style.transform = `translate3d(-50%,-50%,0) rotate(${deg}deg)`;
    }

    // 初始化位置在视口中心
    position.x = window.innerWidth / 2;
    position.y = window.innerHeight / 3;
    applyTransform(position.x, position.y, 0);

    requestAnimationFrame(tick);
})();
