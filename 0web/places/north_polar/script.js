// 等待DOM加载完成
document.addEventListener('DOMContentLoaded', function() {
    initAurora();
    initStars();
    initInkSnow();
    initScrollEffects();
});

// 极光Canvas动画 - 水墨风格
function initAurora() {
    const canvas = document.getElementById('auroraCanvas');
    const ctx = canvas.getContext('2d');
    
    // 设置canvas尺寸
    function resizeCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    
    // 极光波浪参数
    class AuroraWave {
        constructor(y, amplitude, frequency, phase, color) {
            this.y = y;
            this.amplitude = amplitude;
            this.frequency = frequency;
            this.phase = phase;
            this.color = color;
            this.opacity = 0.15;
        }
        
        update() {
            this.phase += 0.005; // 缓慢流动
        }
        
        draw(ctx, width, height) {
            ctx.save();
            
            // 创建渐变 - 模拟水墨晕染
            const gradient = ctx.createLinearGradient(0, 0, 0, height);
            gradient.addColorStop(0, `rgba(${this.color}, 0)`);
            gradient.addColorStop(0.3, `rgba(${this.color}, ${this.opacity * 0.6})`);
            gradient.addColorStop(0.5, `rgba(${this.color}, ${this.opacity})`);
            gradient.addColorStop(0.7, `rgba(${this.color}, ${this.opacity * 0.6})`);
            gradient.addColorStop(1, `rgba(${this.color}, 0)`);
            
            ctx.fillStyle = gradient;
            
            // 绘制波浪路径
            ctx.beginPath();
            ctx.moveTo(0, height);
            
            for (let x = 0; x <= width; x += 5) {
                const y = this.y + Math.sin(x * this.frequency + this.phase) * this.amplitude;
                ctx.lineTo(x, y);
            }
            
            ctx.lineTo(width, height);
            ctx.closePath();
            ctx.fill();
            
            // 添加边缘光晕效果
            ctx.strokeStyle = `rgba(${this.color}, ${this.opacity * 0.8})`;
            ctx.lineWidth = 2;
            ctx.shadowBlur = 15;
            ctx.shadowColor = `rgba(${this.color}, 0.6)`;
            
            ctx.beginPath();
            for (let x = 0; x <= width; x += 5) {
                const y = this.y + Math.sin(x * this.frequency + this.phase) * this.amplitude;
                if (x === 0) {
                    ctx.moveTo(x, y);
                } else {
                    ctx.lineTo(x, y);
                }
            }
            ctx.stroke();
            
            ctx.restore();
        }
    }
    
    // 创建多层极光波浪 - 青绿色系
    const waves = [
        new AuroraWave(150, 40, 0.003, 0, '74, 124, 89'),      // 深青绿
        new AuroraWave(120, 50, 0.004, Math.PI / 3, '106, 190, 142'),  // 亮青绿
        new AuroraWave(180, 35, 0.0025, Math.PI / 2, '90, 156, 115'),  // 中青绿
        new AuroraWave(140, 45, 0.0035, Math.PI, '58, 140, 98'),       // 墨绿
    ];
    
    // 动画循环
    function animate() {
        // 清除画布 - 深蓝黑背景
        const bgGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
        bgGradient.addColorStop(0, '#0a1628');
        bgGradient.addColorStop(0.5, '#1a2332');
        bgGradient.addColorStop(1, '#0f1a2d');
        ctx.fillStyle = bgGradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // 更新并绘制所有波浪
        waves.forEach(wave => {
            wave.update();
            wave.draw(ctx, canvas.width, canvas.height);
        });
        
        requestAnimationFrame(animate);
    }
    
    animate();
}

// 星星效果 - 金色点苔
function initStars() {
    const container = document.querySelector('.stars-container');
    const starCount = 80;
    
    for (let i = 0; i < starCount; i++) {
        const star = document.createElement('div');
        star.style.position = 'absolute';
        star.style.width = Math.random() * 3 + 1 + 'px';
        star.style.height = star.style.width;
        star.style.borderRadius = '50%';
        star.style.background = '#d4af37';
        star.style.left = Math.random() * 100 + '%';
        star.style.top = Math.random() * 60 + '%';
        star.style.opacity = Math.random() * 0.7 + 0.3;
        star.style.boxShadow = `0 0 ${Math.random() * 8 + 4}px #d4af37`;
        
        // 随机闪烁动画
        const duration = Math.random() * 3 + 2;
        const delay = Math.random() * 3;
        star.style.animation = `starTwinkle ${duration}s ease-in-out ${delay}s infinite`;
        
        container.appendChild(star);
    }
    
    // 添加闪烁动画
    if (!document.getElementById('starAnimation')) {
        const style = document.createElement('style');
        style.id = 'starAnimation';
        style.textContent = `
            @keyframes starTwinkle {
                0%, 100% { opacity: 0.3; transform: scale(1); }
                50% { opacity: 1; transform: scale(1.3); }
            }
        `;
        document.head.appendChild(style);
    }
}

// 墨点雪花效果
function initInkSnow() {
    const container = document.querySelector('.ink-snow');
    
    function createInkDot() {
        const dot = document.createElement('div');
        const size = Math.random() * 4 + 2;
        
        dot.style.position = 'fixed';
        dot.style.width = size + 'px';
        dot.style.height = size + 'px';
        dot.style.borderRadius = '50%';
        dot.style.background = `rgba(200, 200, 200, ${Math.random() * 0.4 + 0.2})`;
        dot.style.left = Math.random() * window.innerWidth + 'px';
        dot.style.top = '-10px';
        dot.style.pointerEvents = 'none';
        
        // 水墨扩散效果
        dot.style.boxShadow = `0 0 ${size * 2}px rgba(200, 200, 200, 0.3)`;
        
        const duration = Math.random() * 15 + 10;
        const drift = (Math.random() - 0.5) * 100;
        
        dot.style.animation = `inkFall ${duration}s linear forwards`;
        dot.style.setProperty('--drift', drift + 'px');
        
        container.appendChild(dot);
        
        setTimeout(() => {
            dot.remove();
        }, duration * 1000);
    }
    
    // 定期创建墨点
    setInterval(createInkDot, 300);
    
    // 添加下落动画
    if (!document.getElementById('inkFallAnimation')) {
        const style = document.createElement('style');
        style.id = 'inkFallAnimation';
        style.textContent = `
            @keyframes inkFall {
                0% {
                    transform: translateY(0) translateX(0) rotate(0deg);
                    opacity: 0;
                }
                10% {
                    opacity: 1;
                }
                90% {
                    opacity: 0.8;
                }
                100% {
                    transform: translateY(100vh) translateX(var(--drift)) rotate(360deg);
                    opacity: 0;
                }
            }
        `;
        document.head.appendChild(style);
    }
}

// 滚动效果
function initScrollEffects() {
    const auroraCanvas = document.getElementById('auroraCanvas');
    let lastScrollY = window.scrollY;
    
    window.addEventListener('scroll', () => {
        const scrollY = window.scrollY;
        const delta = scrollY - lastScrollY;
        
        // 极光跟随滚动缓动
        if (auroraCanvas) {
            const offset = scrollY * 0.3;
            auroraCanvas.style.transform = `translateY(${offset}px)`;
        }
        
        lastScrollY = scrollY;
    });
    
    // 元素淡入效果
    const observerOptions = {
        threshold: 0.1,
        rootMargin: '0px 0px -100px 0px'
    };
    
    const fadeObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.opacity = '1';
                entry.target.style.transform = 'translateY(0)';
            }
        });
    }, observerOptions);
    
    // 观察需要淡入的元素
    document.querySelectorAll('.fan-frame, .screen-panel, .jade-button').forEach(el => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(30px)';
        el.style.transition = 'opacity 0.8s ease, transform 0.8s ease';
        fadeObserver.observe(el);
    });
}

// 按钮交互效果
document.addEventListener('click', function(e) {
    if (e.target.closest('.jade-button')) {
        const button = e.target.closest('.jade-button');
        
        // 创建涟漪效果
        const ripple = document.createElement('div');
        ripple.style.position = 'absolute';
        ripple.style.width = '100%';
        ripple.style.height = '100%';
        ripple.style.borderRadius = '50%';
        ripple.style.background = 'radial-gradient(circle, rgba(106, 190, 142, 0.6) 0%, transparent 70%)';
        ripple.style.top = '0';
        ripple.style.left = '0';
        ripple.style.animation = 'rippleEffect 0.8s ease-out';
        ripple.style.pointerEvents = 'none';
        
        button.appendChild(ripple);
        
        setTimeout(() => ripple.remove(), 800);
        
        // 添加涟漪动画
        if (!document.getElementById('rippleAnimation')) {
            const style = document.createElement('style');
            style.id = 'rippleAnimation';
            style.textContent = `
                @keyframes rippleEffect {
                    0% {
                        transform: scale(0);
                        opacity: 1;
                    }
                    100% {
                        transform: scale(2);
                        opacity: 0;
                    }
                }
            `;
            document.head.appendChild(style);
        }
    }
});

// 平滑滚动到锚点
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        if (target) {
            target.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }
    });
});