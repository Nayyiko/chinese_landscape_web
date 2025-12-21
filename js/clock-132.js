// clock-132.js - namespaced copy of 132.js adapted for index.html
(function(){
    // 单个数字的垂直偏移量（与 CSS 行高匹配）
    const size = 56; // 如果需要与 CSS 中 font-size 保持一致，请调整
    const class_list = ['visible','near','far','far','distant','distant'];
    const is24 = true; // 24小时制

    // 获取所有列（.clock-column）
    const columns = Array.from(document.querySelectorAll('.clock-column'));

    function getClock(){
        const d = new Date();
        let hour = is24 ? d.getHours() : d.getHours() % 12 || 12;
        hour = hour < 10 ? '0' + hour : '' + hour;
        const minute = d.getMinutes() < 10 ? '0' + d.getMinutes() : '' + d.getMinutes();
        const second = d.getSeconds() < 10 ? '0' + d.getSeconds() : '' + d.getSeconds();
        return hour + minute + second;
    }

    function getClass(n, i){
        return class_list.find(function(_class, class_index){
            return i - class_index === n || i + class_index === n;
        }) || '';
    }

    function tick(){
        const c = getClock();
        columns.forEach(function(col, i){
            const n = parseInt(c[i]);
                // compute translateY so the selected digit (n) aligns to the visible row inside the column
                const digitHeight = size; // px
                const colVisibleHeight = col.clientHeight || digitHeight; // container visible row height
                // offset: move the nth digit to the top, then shift down so the digit is vertically centered in the column area
                const translateY = -n * digitHeight + (colVisibleHeight - digitHeight) / 2;
                col.style.transform = 'translateY(' + translateY + 'px)';
            // 更新每个数字的 class
            Array.from(col.children).forEach(function(ele2, i2){
                ele2.className = 'clock-num ' + getClass(n, i2);
            });
        });
    }

    // 先运行一次，之后每秒运行
    document.addEventListener('DOMContentLoaded', function(){
        // 如果没有找到列则不执行
        if (!columns.length) return;
        tick();
        setInterval(tick, 1000);
    });
})();
