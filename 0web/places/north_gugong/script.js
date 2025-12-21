document.addEventListener('DOMContentLoaded', () => {
    // --- 动画3: 雪花飘落效果 ---
    const snowContainer = document.querySelector('.snow-container');
    const numSnowflakes = 100; // 雪花数量

    for (let i = 0; i < numSnowflakes; i++) {
    const snowflake = document.createElement('img');
    snowflake.src = 'snow.png';
    snowflake.alt = '雪花';
    snowflake.classList.add('snowflake');
    
    snowflake.style.left = `${Math.random() * 100}vw`;
    snowflake.style.animationDuration = `${Math.random() * 5 + 5}s`;
    snowflake.style.animationDelay = `${Math.random() * 5}s`;
    snowflake.style.opacity = `${Math.random() * 0.7 + 0.3}`;
    snowflake.style.width = `${Math.random() * 20 + 10}px`;
    snowflake.style.setProperty('--drift-x', `${(Math.random() - 0.5) * 200}`);
    
    snowContainer.appendChild(snowflake);
}

    // --- 动画5: 内容滚动渐入/上滑效果 ---
    const revealElements = document.querySelectorAll('.content-reveal');

    const observerOptions = {
        root: null, // 观察视口
        rootMargin: '0px',
        threshold: 0.2 // 当元素20%进入视口时触发
    };

    const observer = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('active');
                observer.unobserve(entry.target); // 一旦动画触发，停止观察该元素
            }
        });
    }, observerOptions);

    revealElements.forEach(element => {
        observer.observe(element);
    });
});
