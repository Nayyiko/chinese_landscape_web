    // 滚动事件处理
  window.addEventListener("scroll", () => {
            const header = document.querySelector("header");
            header.classList.toggle("sticky", window.scrollY > 0);
            
            // 时间线滚动动画
            const timelineItems = document.querySelectorAll('.timeline-item');
            
            timelineItems.forEach(item => {
                const itemTop = item.getBoundingClientRect().top;
                const windowHeight = window.innerHeight;
                
                if (itemTop < windowHeight * 0.85) {
                    item.style.opacity = '1';
                    item.style.transform = 'translateY(0)';
                }
            });
        });

        // 平滑滚动
        document.querySelectorAll('a[href^="#"]').forEach(anchor => {
            anchor.addEventListener('click', function (e) {
                e.preventDefault();
                document.querySelector(this.getAttribute('href')).scrollIntoView({
                    behavior: 'smooth'
                });
            });
        });
        
        // 页面加载时初始化时间线动画
        window.addEventListener('load', () => {
            // 触发一次滚动事件，检查初始位置的元素
            window.dispatchEvent(new Event('scroll'));
        });