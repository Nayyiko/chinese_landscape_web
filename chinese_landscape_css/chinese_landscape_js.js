// 全局变量
let currentIndex = 0;
let cards = [];
let isDragging = false;
let startX = 0;
let scrollProgress = 0;
let targetScroll = 0;
// 路径绘制状态（基于地理探索的邮票卡片场景）
let pathDrawing = {
    activeSegments: [], // 当前活跃的路径段 [{from: index, to: index, switchCount: number}]
    currentDrawing: null, // 当前正在绘制的段 {from: index, to: index, startTime: number}
    segmentDuration: 500, // 0.5秒/段
    nodeAnimations: new Map(), // 节点闪烁动画状态 Map<index, {startTime, phase}>
    switchCounter: 0 // 切换计数器
};
// 预绘制阶段（切换开始时临时从中间到右下角的连线）
pathDrawing.preDrawing = null;

// 视差滚动偏移
let parallaxOffset = { x: 0, y: 0 };
// 禁用交互（滚动/拖拽）标志，用于在切换动画期间屏蔽交互
let disableInteraction = false;
// 卡片动画时长（ms）——与 gsap duration 和 delay 保持一致
const CARD_ANIM_MS = 850; // 800ms duration + 50ms delay

// 卡片位置数据(经纬度)
const cardData = [
    { lat: 30.1, lng: 118.2, season: 'spring', name: '黄山' },
    { lat: 36.3, lng: 117.1, season: 'spring', name: '泰山' },
    { lat: 25.3, lng: 110.3, season: 'summer', name: '桂林' },
    { lat: 22.0, lng: 100.8, season: 'summer', name: '西双版纳' },
    { lat: 28.0, lng: 86.9, season: 'autumn', name: '珠峰' },
    { lat: 32.0, lng: 91.0, season: 'autumn', name: '青藏' },
    { lat: 53.5, lng: 122.4, season: 'winter', name: '北极村' },
    { lat: 39.9, lng: 116.4, season: 'winter', name: '故宫' }
];

// 季节配色方案
const seasonColors = {
    spring: {
        bg: ['#e8f5e9', '#c8e6c9', '#a5d6a7'],
        accent: '#82B298',
        particle: '#66bb6a'
    },
    summer: {
        bg: ['#fff3e0', '#ffe0b2', '#ffcc80'],
        accent: '#f4a261',
        particle: '#ffa726'
    },
    autumn: {
        bg: ['#fbe9e7', '#ffccbc', '#ffab91'],
        accent: '#E94D37',
        particle: '#ff7043'
    },
    winter: {
        bg: ['#e1f5fe', '#b3e5fc', '#81d4fa'],
        accent: '#74B8C6',
        particle: '#4fc3f7'
    }
};

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    initCanvas();
    initCards();
    initNavigation();
    initDragScroll();
    initWheelScroll();
    updateCardPositions();
    drawPath();
    startAnimationLoop();
});

// 初始化Canvas
function initCanvas() {
    const pathCanvas = document.getElementById('pathCanvas');
    const bgCanvas = document.getElementById('backgroundCanvas');
    // 支持设备像素比，避免 canvas 模糊
    function resizeCanvases() {
        const dpr = window.devicePixelRatio || 1;
        // 设备像素尺寸
        pathCanvas.width = Math.round(window.innerWidth * dpr);
        pathCanvas.height = Math.round(window.innerHeight * dpr);
        bgCanvas.width = Math.round(window.innerWidth * dpr);
        bgCanvas.height = Math.round(window.innerHeight * dpr);

        // CSS 尺寸
        pathCanvas.style.width = window.innerWidth + 'px';
        pathCanvas.style.height = window.innerHeight + 'px';
        bgCanvas.style.width = window.innerWidth + 'px';
        bgCanvas.style.height = window.innerHeight + 'px';

        // 调整绘图上下文以按 CSS 像素绘制
        const pathCtx = pathCanvas.getContext('2d');
        const bgCtx = bgCanvas.getContext('2d');
        pathCtx.setTransform(1, 0, 0, 1, 0, 0);
        bgCtx.setTransform(1, 0, 0, 1, 0, 0);
        pathCtx.scale(dpr, dpr);
        bgCtx.scale(dpr, dpr);
    }

    resizeCanvases();

    window.addEventListener('resize', () => {
        resizeCanvases();
        drawPath();
        drawBackground();
    });

    drawBackground();
}

// 绘制背景
function drawBackground() {
    const canvas = document.getElementById('backgroundCanvas');
    const ctx = canvas.getContext('2d');
    const season = cardData[currentIndex].season;
    const colors = seasonColors[season].bg;

    // 使用 CSS 像素作为参考，以便在不同窗口尺寸下渐变半径更直观
    const cssWidth = canvas.clientWidth || window.innerWidth;
    const cssHeight = canvas.clientHeight || window.innerHeight;
    const cx = cssWidth / 2;
    const cy = cssHeight / 2;
    const radius = Math.max(cssWidth, cssHeight) * 0.9;

    // 清空并设置常见透明度
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 将 hex 颜色转换为 rgba（带 alpha）
    function hexToRgba(hex, alpha) {
        const h = hex.replace('#', '');
        const bigint = parseInt(h.length === 3 ? h.split('').map(c=>c+c).join('') : h, 16);
        const r = (bigint >> 16) & 255;
        const g = (bigint >> 8) & 255;
        const b = bigint & 255;
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    // 使用半透明的颜色层叠出柔和背景（alpha 可调）
    const a0 = hexToRgba(colors[0], 0.45);
    const a1 = hexToRgba(colors[1], 0.40);
    const a2 = hexToRgba(colors[2], 0.35);

    // 注意：canvas 的内部坐标已在 resize 时被 scale 以 support DPR，使用 CSS 尺寸来创建渐变能保证视觉一致
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, a0);
    gradient.addColorStop(0.5, a1);
    gradient.addColorStop(1, a2);

    ctx.fillStyle = gradient;
    // 使用 fillRect 填充整个画布（以 devicePixel 大小填充）
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

// 初始化卡片
function initCards() {
    cards = Array.from(document.querySelectorAll('.card'));
    cards[0].classList.add('active');
}

// 更新卡片位置（支持循环布局）
function updateCardPositions() {
    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;
    // 增大间距，让卡片分布更分散
    const baseSpreadX = Math.min(window.innerWidth, window.innerHeight) * 0.90;
    const baseSpreadY = Math.min(window.innerWidth, window.innerHeight) * 0.35;

    cards.forEach((card, index) => {
        // 支持循环：计算相对偏移，考虑循环边界
        let offset = index - currentIndex;
        
        // 循环逻辑：如果偏移过大，从另一端计算更短路径
        const totalCards = cards.length;
        if (offset > totalCards / 2) {
            offset = offset - totalCards; // 从左边循环过来
        } else if (offset < -totalCards / 2) {
            offset = offset + totalCards; // 从右边循环过去
        }

        // 通过偏移量计算位置：左边卡片在左上、右边卡片在右下，主卡居中
        let x = centerX;
        let y = centerY;

        if (offset < 0) {
            x = centerX + offset * baseSpreadX; // offset 是负数 -> 左移
            y = centerY + offset * baseSpreadY; // 上移
        } else if (offset > 0) {
            x = centerX + offset * baseSpreadX; // 右移
            y = centerY + offset * baseSpreadY; // 下移
        }

        // 缩放策略：主卡较大，邻卡中等，远卡更小
        // 动画时长为 2.0s（之前 0.8s），故缩放系数相应增大约 2.5 倍
        let scale = 1;
        if (offset === 0) {
            scale = 1.18 + Math.sin(scrollProgress * Math.PI) * 0.08; // 增大主卡缩放范围
        } else if (Math.abs(offset) === 1) {
            scale = 0.75; // 邻卡更明显地缩小
        } else {
            scale = Math.max(0.6, 0.80 - Math.abs(offset) * 0.08);
        }

        let opacity = 0;
        if (offset === 0) opacity = 1;
        else if (Math.abs(offset) === 1) opacity = 0.45;
        else opacity = 0.25;

        // 设置 z-index: 主卡最高，近卡次之
        const zBase = 1000;
        card.style.zIndex = zBase - Math.abs(offset);

        // 动画期间移除模糊，完成后根据 offset 应用
        card.style.filter = 'blur(0px)';

        gsap.to(card, {
            x: x - centerX,
            y: y - centerY,
            scale: scale,
            opacity: opacity,
            duration: 0.8, // 快速切换，提高响应性
            ease: 'power2.out', // 快速但平滑的缓动
            delay: 0.05, // 粘滞时间 0.05s
            onComplete: () => {
                // 动画完成后，根据位置应用模糊
                if (offset === 0) {
                    card.style.filter = 'blur(0px)';
                } else if (Math.abs(offset) === 1) {
                    card.style.filter = 'blur(2px)';
                } else {
                    card.style.filter = 'blur(3px)';
                }
            }
        });

        card.classList.remove('active', 'side');
        if (offset === 0) card.classList.add('active');
        else if (Math.abs(offset) === 1) card.classList.add('side');
    });
    
    // 更新背景
    updateBackground();
}

// 更新背景(平和渐进式过渡，避免闪动)
function updateBackground() {
    const season = cardData[currentIndex].season;
    const colors = seasonColors[season];
    
    // 平和的背景色过渡：不透明度变化，同时逐步绘制新背景
    // 我们保持背景画布为半透明，以便页面背景（jpg）和画布效果叠加
    const targetOpacity = 0.5;
    gsap.to('#backgroundCanvas', {
        opacity: targetOpacity * 0.6, // 先降低一部分
        duration: 0.8,
        onComplete: () => {
            drawBackground();
            gsap.to('#backgroundCanvas', {
                opacity: targetOpacity,
                duration: 0.8
            });
        }
    });
    
    // 创建粒子效果
    createSeasonParticles(season);
}

// 创建季节粒子
function createSeasonParticles(season) {
    const container = document.getElementById('particleContainer');
    container.innerHTML = '';
    
    // 增强粒子效果：更多、更大、更亮、更长的轨迹
    const particleCount = 60; // 原来 20 -> 60
    const colors = seasonColors[season];

    // helper: create data URI for simple SVG shapes (leaf and petal)
    function svgDataURI(shape, color) {
        let svg = '';
        if (shape === 'petal') {
            svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="${color}" d="M32 2C18 2 2 18 2 32s16 30 30 30 30-16 30-30S46 2 32 2z"/></svg>`;
        } else { // leaf
            svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><path fill="${color}" d="M62 6c-8 1-15 6-30 10S6 24 2 30 14 32 32 24 60 11 62 6z"/></svg>`;
        }
        return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
    }

    for (let i = 0; i < particleCount; i++) {
        const particle = document.createElement('div');
        particle.style.position = 'absolute';
        // 增大粒子尺寸范围：18px - 48px（变大体积）
        const size = Math.floor(Math.random() * 30) + 18;
        particle.style.width = size + 'px';
        particle.style.height = Math.floor(size * (Math.random() * 0.6 + 0.9)) + 'px'; // 叶片/花瓣比例
        particle.style.backgroundSize = 'contain';
        particle.style.backgroundRepeat = 'no-repeat';
        particle.style.backgroundPosition = 'center';
        particle.style.opacity = (Math.random() * 0.55 + 0.45).toFixed(2);
        particle.style.left = Math.random() * 100 + '%';
        particle.style.top = Math.random() * 100 + '%';
        particle.style.transformOrigin = '50% 50%';

        // 根据季节选择形状与色彩偏好
        let shape = 'leaf';
        let color = colors.particle;
        if (season === 'spring') {
            shape = 'petal';
            color = '#ffb7d5'; // 淡粉
        } else if (season === 'summer') {
            shape = 'leaf';
            color = '#66bb6a';
        } else if (season === 'autumn') {
            shape = 'leaf';
            color = '#ff8a65';
        } else if (season === 'winter') {
            shape = 'petal';
            color = '#c6f0ff';
        }

        const uri = svgDataURI(shape, color);
    particle.style.backgroundImage = `url("${uri}")`;
    // 更明显的光晕与阴影，使粒子“体积”感更强
    particle.style.boxShadow = `0 0 ${Math.max(12, size)}px rgba(255,255,255,0.4), 0 2px ${Math.max(6, size/3)}px rgba(0,0,0,0.15)`;

        container.appendChild(particle);

        // 旋转/摆动动画（持续循环）
        gsap.to(particle, {
            rotation: (Math.random() * 120 - 60),
            duration: Math.random() * 4 + 3,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut'
        });

        // 主移动与消失动画
        gsap.to(particle, {
            x: (Math.random() - 0.5) * 600, // 增加横向漂移幅度
            y: Math.random() * (window.innerHeight * 1.6) - (window.innerHeight * 0.3), // 更大的纵向范围
            opacity: 0,
            duration: Math.random() * 5 + 3, // 更长时间
            ease: 'power2.out',
            onComplete: () => particle.remove()
        });
    }
}

// 辅助函数：计算节点在canvas上的位置（节点与卡片相对静止）
function getNodePosition(index) {
    const canvas = document.getElementById('pathCanvas');
    const cssWidth = canvas.clientWidth || window.innerWidth;
    const cssHeight = canvas.clientHeight || window.innerHeight;
    const centerX = cssWidth / 2;
    const centerY = cssHeight / 2;
    
    // 计算卡片的实际位置偏移（与updateCardPositions中的逻辑一致）
    const baseSpreadX = Math.min(cssWidth, cssHeight) * 0.90;
    const baseSpreadY = Math.min(cssWidth, cssHeight) * 0.35;
    
    // 支持循环：计算相对偏移
    let offset = index - currentIndex;
    const totalCards = cardData.length;
    
    if (offset > totalCards / 2) {
        offset = offset - totalCards;
    } else if (offset < -totalCards / 2) {
        offset = offset + totalCards;
    }
    
    // 节点位置与卡片位置相同（相对静止）
    let x = centerX;
    let y = centerY;
    
    if (offset < 0) {
        x = centerX + offset * baseSpreadX;
        y = centerY + offset * baseSpreadY;
    } else if (offset > 0) {
        x = centerX + offset * baseSpreadX;
        y = centerY + offset * baseSpreadY;
    }
    
    return { x, y };
}

// 辅助函数：生成贝塞尔曲线控制点，避让卡片
function generateBezierPath(fromPos, toPos, cardPositions) {
    const dx = toPos.x - fromPos.x;
    const dy = toPos.y - fromPos.y;
    const distance = Math.hypot(dx, dy);
    
    // 基础控制点（曲率半径≥50px）
    const curvature = Math.max(50, distance * 0.2);
    const midX = (fromPos.x + toPos.x) / 2;
    const midY = (fromPos.y + toPos.y) / 2;
    
    // 垂直偏移产生曲线
    const perpX = -dy / distance * curvature;
    const perpY = dx / distance * curvature;
    
    let cp1x = midX + perpX * 0.5;
    let cp1y = midY + perpY * 0.5;
    let cp2x = midX + perpX * 0.5;
    let cp2y = midY + perpY * 0.5;
    
    // 检测与卡片重叠并调整控制点进行绕行
    for (const cardPos of cardPositions) {
        const cardRadius = 60; // 卡片影响半径
        const avoidRadius = cardRadius + 15; // 绕行间距≥15px
        
        // 检查控制点是否过近卡片
        const distToCard1 = Math.hypot(cp1x - cardPos.x, cp1y - cardPos.y);
        const distToCard2 = Math.hypot(cp2x - cardPos.x, cp2y - cardPos.y);
        
        if (distToCard1 < avoidRadius || distToCard2 < avoidRadius) {
            // 调整控制点远离卡片
            const avoidX = (cp1x - cardPos.x) / Math.max(1, distToCard1) * avoidRadius;
            const avoidY = (cp1y - cardPos.y) / Math.max(1, distToCard1) * avoidRadius;
            cp1x = cardPos.x + avoidX;
            cp1y = cardPos.y + avoidY;
            cp2x = cardPos.x + avoidX;
            cp2y = cardPos.y + avoidY;
        }
    }
    
    return { cp1x, cp1y, cp2x, cp2y };
}

// 绘制路径（重构为贝塞尔曲线系统）
function drawPath() {
    const canvas = document.getElementById('pathCanvas');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const now = Date.now();
    
    // 获取所有卡片位置用于避让
    const cardPositions = [];
    for (let i = 0; i < cardData.length; i++) {
        const pos = getNodePosition(i);
        cardPositions.push(pos);
    }
    
    // 绘制已完成的活跃路径段（每段记录切换次数，超过2次则移除）
    pathDrawing.activeSegments = pathDrawing.activeSegments.filter(segment => {
        // 过滤掉switchCount >= 2的段
        return segment.switchCount < 2;
    });
    
    pathDrawing.activeSegments.forEach(segment => {
        const fromPos = getNodePosition(segment.from);
        const toPos = getNodePosition(segment.to);
        const bezier = generateBezierPath(fromPos, toPos, cardPositions);
        
        // 渐变虚线样式
        const gradient = ctx.createLinearGradient(fromPos.x, fromPos.y, toPos.x, toPos.y);
        gradient.addColorStop(0, '#4A90E2');
        gradient.addColorStop(1, '#1E40AF');
        
        ctx.strokeStyle = gradient;
    ctx.lineWidth = 8; // 更粗的线条，更明显
        ctx.setLineDash([12, 6]); // 更明显的虚线
        ctx.globalAlpha = 1;
        
        ctx.beginPath();
        ctx.moveTo(fromPos.x, fromPos.y);
        ctx.bezierCurveTo(bezier.cp1x, bezier.cp1y, bezier.cp2x, bezier.cp2y, toPos.x, toPos.y);
        ctx.stroke();
    });
    
    // 绘制当前正在延伸的路径段
    if (pathDrawing.currentDrawing) {
        const elapsed = now - pathDrawing.currentDrawing.startTime;
        const progress = Math.min(1, elapsed / pathDrawing.segmentDuration);
        
        const fromPos = getNodePosition(pathDrawing.currentDrawing.from);
        const toPos = getNodePosition(pathDrawing.currentDrawing.to);
        const bezier = generateBezierPath(fromPos, toPos, cardPositions);
        
        // 渐变虚线样式
        const gradient = ctx.createLinearGradient(fromPos.x, fromPos.y, toPos.x, toPos.y);
        gradient.addColorStop(0, '#4A90E2');
        gradient.addColorStop(1, '#1E40AF');
        
        ctx.strokeStyle = gradient;
    ctx.lineWidth = 8; // 更粗的线条，更明显
        ctx.setLineDash([12, 6]); // 更明显的虚线
        ctx.globalAlpha = 1;
        
        // 绘制部分贝塞尔曲线（基于progress）
        ctx.beginPath();
        ctx.moveTo(fromPos.x, fromPos.y);
        
        // 计算当前进度对应的贝塞尔曲线点
        const t = progress;
        const x = Math.pow(1-t, 3) * fromPos.x + 
                  3 * Math.pow(1-t, 2) * t * bezier.cp1x + 
                  3 * (1-t) * Math.pow(t, 2) * bezier.cp2x + 
                  Math.pow(t, 3) * toPos.x;
        const y = Math.pow(1-t, 3) * fromPos.y + 
                  3 * Math.pow(1-t, 2) * t * bezier.cp1y + 
                  3 * (1-t) * Math.pow(t, 2) * bezier.cp2y + 
                  Math.pow(t, 3) * toPos.y;
        
        ctx.bezierCurveTo(
            fromPos.x + (bezier.cp1x - fromPos.x) * progress,
            fromPos.y + (bezier.cp1y - fromPos.y) * progress,
            fromPos.x + (bezier.cp2x - fromPos.x) * progress,
            fromPos.y + (bezier.cp2y - fromPos.y) * progress,
            x, y
        );
        ctx.stroke();
        
        // 完成当前段的绘制
        if (progress >= 1) {
            // 添加到活跃段列表，初始switchCount为0
            pathDrawing.activeSegments.push({
                from: pathDrawing.currentDrawing.from,
                to: pathDrawing.currentDrawing.to,
                switchCount: 0 // 新绘制的线段，还没有经过切换
            });
            
            // 触发目标节点闪烁动画
            pathDrawing.nodeAnimations.set(pathDrawing.currentDrawing.to, {
                startTime: now,
                phase: 0 // 0=放大, 1=缩小, 2=放大, 3=缩小, 4=完成
            });
            
            pathDrawing.currentDrawing = null;
        }
    }
    
    // 绘制节点（当前主卡和相邻节点）
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    
    // 绘制预绘制线(preDrawing)——在切换开始时显示，从中间到右下角视觉上的下一张卡
    if (pathDrawing.preDrawing) {
        const fromPos = getNodePosition(pathDrawing.preDrawing.from);
        const toPos = getNodePosition(pathDrawing.preDrawing.to);
        const bezier = generateBezierPath(fromPos, toPos, cardPositions);

        ctx.save();
        const grad = ctx.createLinearGradient(fromPos.x, fromPos.y, toPos.x, toPos.y);
        grad.addColorStop(0, 'rgba(74,144,226,0.8)');
        grad.addColorStop(1, 'rgba(30,64,175,0.8)');
        ctx.strokeStyle = grad;
    ctx.lineWidth = 6;
        ctx.setLineDash([8, 6]);
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(fromPos.x, fromPos.y);
        ctx.bezierCurveTo(bezier.cp1x, bezier.cp1y, bezier.cp2x, bezier.cp2y, toPos.x, toPos.y);
        ctx.stroke();
        ctx.restore();
    }
    
    for (let i = 0; i < cardData.length; i++) {
        const pos = getNodePosition(i);
        const offset = Math.abs(i - currentIndex);
        
        // 仅绘制距离当前卡片较近的节点
        if (offset <= 2) {
            let radius = 8; // 基础半径
            let fillStyle = 'rgba(255,255,255,0.5)';
            
            // 当前主卡节点高亮（更大更明显）
            if (i === currentIndex) {
                fillStyle = seasonColors[cardData[i].season].accent;
                radius = 12;
            }
            // 其他可见节点保持基础样式
            else {
                fillStyle = 'rgba(255,255,255,0.7)';
                radius = 8;
            }
            
            // 检查节点闪烁动画
            if (pathDrawing.nodeAnimations.has(i)) {
                const anim = pathDrawing.nodeAnimations.get(i);
                const elapsed = now - anim.startTime;
                const phaseTime = 150; // 每个相位150ms
                const currentPhase = Math.floor(elapsed / phaseTime);
                
                if (currentPhase < 4) { // 4个相位：放大-缩小-放大-缩小
                    const isExpanding = currentPhase % 2 === 0;
                    const phaseProgress = (elapsed % phaseTime) / phaseTime;
                    
                    if (isExpanding) {
                        radius = 8 + (12 - 8) * phaseProgress; // 8px -> 12px
                    } else {
                        radius = 12 - (12 - 8) * phaseProgress; // 12px -> 8px
                    }
                    
                    // 更新动画状态
                    pathDrawing.nodeAnimations.set(i, { ...anim, phase: currentPhase });
                } else {
                    // 动画完成，移除
                    pathDrawing.nodeAnimations.delete(i);
                    radius = 8;
                }
            }
            
            // 绘制节点
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
            ctx.fillStyle = fillStyle;
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
        }
    }
}

// 初始化导航
function initNavigation() {
    const nav = document.getElementById('floatingNav');
    const orb = nav ? nav.querySelector('.nav-orb') : null;
    const navMenu = nav ? nav.querySelector('.nav-menu') : null;
    const navButtons = document.querySelectorAll('.nav-btn');

    let closeTimer = null;

    // 点击球体切换展开/收起
    if (orb && nav) {
        orb.addEventListener('click', (e) => {
            e.stopPropagation();
            nav.classList.toggle('active');
        });

        // 鼠标离开时延迟收起，避免离开微小移动导致无法点击
        nav.addEventListener('mouseleave', () => {
            if (closeTimer) clearTimeout(closeTimer);
            closeTimer = setTimeout(() => nav.classList.remove('active'), 420);
        });

        // 鼠标进入立即取消收起
        nav.addEventListener('mouseenter', () => {
            if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
        });

        // 点击页面其他地方收起菜单
        document.addEventListener('click', (e) => {
            if (!nav.contains(e.target)) {
                nav.classList.remove('active');
            }
        });
    }

    navButtons.forEach(btn => {
        btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const season = btn.dataset.season;
            const targetIndex = cardData.findIndex(card => card.season === season);
            if (targetIndex !== -1 && targetIndex !== currentIndex) {
                navigateToCard(targetIndex);
            }
            // 点击后收起菜单（短延迟以便看到反馈）
            if (nav) {
                setTimeout(()=> nav.classList.remove('active'), 220);
            }
        });
    });
}

// 导航到指定卡片（绘制当前主卡到目标卡的连线）
function navigateToCard(index) {
    const previousIndex = currentIndex;
    // 短暂禁用交互避免重复触发，快速恢复
    disableInteraction = true;
    currentIndex = index;
    targetScroll = index;
    scrollProgress = 0;
    updateCardPositions();

    // 每次切换时，所有现有路径段的 switchCount +1
    pathDrawing.activeSegments.forEach(segment => {
        segment.switchCount++;
    });

    // 立即开始绘制从 previousIndex 到 index 的新段
    if (previousIndex !== index) {
        pathDrawing.currentDrawing = {
            from: previousIndex,
            to: index,
            startTime: Date.now()
        };
    }

    // 快速恢复交互（200ms后，避免重复触发但保持响应性）
    setTimeout(() => {
        disableInteraction = false;
    }, 200);
}

// 初始化拖拽滚动
function initDragScroll() {
    const container = document.getElementById('mainContainer');
    
    container.addEventListener('mousedown', startDrag);
    container.addEventListener('touchstart', startDrag);
    
    document.addEventListener('mousemove', drag);
    document.addEventListener('touchmove', drag);
    
    document.addEventListener('mouseup', endDrag);
    document.addEventListener('touchend', endDrag);
}

function startDrag(e) {
    if (disableInteraction) return;
    isDragging = true;
    startX = e.type.includes('mouse') ? e.clientX : e.touches[0].clientX;
    document.body.classList.add('dragging');
}

function drag(e) {
    if (disableInteraction) return;
    if (!isDragging) return;
    
    const currentX = e.type.includes('mouse') ? e.clientX : e.touches[0].clientX;
    const diff = startX - currentX;
    
    if (Math.abs(diff) > 50) {
        if (diff > 0) {
            // 向左拖,下一张
            if (currentIndex < cards.length - 1) {
                navigateToCard(currentIndex + 1);
            } else {
                navigateToCard(0); // 循环
            }
        } else {
            // 向右拖,上一张
            if (currentIndex > 0) {
                navigateToCard(currentIndex - 1);
            } else {
                navigateToCard(cards.length - 1); // 循环
            }
        }
        isDragging = false;
        document.body.classList.remove('dragging');
    }
}

function endDrag() {
    isDragging = false;
    document.body.classList.remove('dragging');
}

// 初始化滚轮滚动
function initWheelScroll() {
    // 使用累加器与阈值来降低滚轮灵敏度（兼容触控板）
    let wheelAccumulator = 0;
    let lastTrigger = 0;
    const THRESHOLD = 140; // 经验值，越大越不灵敏
    const COOLDOWN = 300; // ms

    window.addEventListener('wheel', (e) => {
        if (disableInteraction) return; // 切换期间屏蔽滚轮
        e.preventDefault();
        const now = Date.now();
        wheelAccumulator += e.deltaY;

        // 限制累积值
        const maxAcc = THRESHOLD * 3;
        if (Math.abs(wheelAccumulator) > maxAcc) wheelAccumulator = Math.sign(wheelAccumulator) * maxAcc;

        if (Math.abs(wheelAccumulator) >= THRESHOLD && now - lastTrigger > COOLDOWN) {
            if (wheelAccumulator > 0) {
                if (currentIndex < cards.length - 1) navigateToCard(currentIndex + 1);
                else navigateToCard(0);
            } else {
                if (currentIndex > 0) navigateToCard(currentIndex - 1);
                else navigateToCard(cards.length - 1);
            }
            lastTrigger = now;
            wheelAccumulator = 0;
        }
    }, { passive: false });
}

// 动画循环
function startAnimationLoop() {
    function animate() {
        // 更新滚动进度(用于卡片缩放动画)
        scrollProgress += 0.02;
        if (scrollProgress > 1) scrollProgress = 0;
        
        // 更新视差滚动偏移（路径随背景轻微偏移，偏移量=背景层滚动速度的50%）
        parallaxOffset.x = scrollProgress * 10; // 可根据实际背景滚动调整
        parallaxOffset.y = scrollProgress * 5;
        
        // 平滑过渡到目标位置
        const currentScroll = currentIndex;
        if (Math.abs(targetScroll - currentScroll) > 0.01) {
            updateCardPositions();
        }
        
        // 每帧绘制路径，支持贝塞尔曲线延伸动画
        drawPath();
        
        requestAnimationFrame(animate);
    }
    
    animate();
}

// 键盘导航
document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        if (currentIndex < cards.length - 1) {
            navigateToCard(currentIndex + 1);
        } else {
            navigateToCard(0);
        }
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        if (currentIndex > 0) {
            navigateToCard(currentIndex - 1);
        } else {
            navigateToCard(cards.length - 1);
        }
    }
});