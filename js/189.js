
let left = document.querySelector('.btn-left');
let right = document.querySelector('.btn-right');
const TOTAL = 8; // 幻灯片总数（扩展至8）
let curpage = 1; // 当前图下标（1-based）
let sliding = false; // 防止多次切换
let click = true; // 防止多次点击
let svg = true; // 区分 svg1 和 svg2（左/右触发波纹）
// 自动播放控制变量
let autoplayTimer = null;
let resumeTimer = null;
const AUTOPLAY_INTERVAL = 4500; // 自动播放间隔（毫秒）
const AUTOPLAY_RESUME_DELAY = 8000; // 用户交互后恢复自动播放延迟
let userInteracting = false;
let touchStartX = null;
const SWIPE_THRESHOLD = 50;

// DOM 集合（将在 DOMContentLoaded 中初始化）
let slides = [];
let dots = [];
let lazyObserver = null;
const LOCALSTORAGE_KEY = 'focusSliderCurpage';

function saveCurrentPage(){
	try{ localStorage.setItem(LOCALSTORAGE_KEY, String(curpage)); }catch(e){ /* ignore */ }
}

function loadSavedPage(){
	try{
		const v = parseInt(localStorage.getItem(LOCALSTORAGE_KEY),10);
		if (!isNaN(v) && v>=1 && v<=TOTAL) return v;
	}catch(e){ }
	return 1;
}

function prev() {
	if (!click) return;
	sliding = true;
	curpage = (curpage - 2 + TOTAL) % TOTAL + 1; // 向前循环
	svg = true; // 左侧波纹
	click = false;
	for (let i = 1; i <= TOTAL; i++) {
		document.querySelector('.slide' + i).classList.add('scale');
	}
	setTimeout(change, 200);
	setTimeout(() => {
		for (let i = 1; i <= TOTAL; i++) {
			document.querySelector('.slide' + i).classList.remove('scale');
		}
	}, 1400);

	// 持久化当前索引
	saveCurrentPage();
}

function next() {
	if (!click) return;
	sliding = true;
	curpage = (curpage % TOTAL) + 1; // 向后循环
	svg = false; // 右侧波纹
	click = false;
	for (let i = 1; i <= TOTAL; i++) {
		document.querySelector('.slide' + i).classList.add('scale');
	}
	setTimeout(change, 200);
	setTimeout(() => {
		for (let i = 1; i <= TOTAL; i++) {
			document.querySelector('.slide' + i).classList.remove('scale');
		}
	}, 1400);

	// 持久化当前索引
	saveCurrentPage();
}

function change() {
	if (sliding) {
		sliding = false;
		// add streak to correct side svg
		var svgBase = svg ? '.svg1' : '.svg2';
		for (let j = 1; j <= 9; j++) document.querySelector(svgBase + ' .circle' + j).classList.add('streak');

		// transient highlight to active slide to emphasize the wave
		transientHighlight();

		setTimeout(() => {
			// set active slide (1-based index)
			for (let i = 1; i <= TOTAL; i++) {
				const el = document.querySelector('.slide' + i);
				if (!el) continue;
				if (i === curpage) {
					el.classList.add('active');
					el.classList.add('scale');
				} else {
					el.classList.remove('active');
					el.classList.remove('scale');
				}
			}

			// update dots active state
			dots.forEach(function(d,i){ if (d) d.classList.toggle('active', (i+1)===curpage); });

			sliding = true;
			// 保存当前索引到 localStorage
			saveCurrentPage();
		}, 600);

		// remove streak after short time
		setTimeout(() => {
			for (let j = 1; j <= 9; j++) document.querySelector(svgBase + ' .circle' + j).classList.remove('streak');
		}, 850);

		// allow clicks after animation finishes
		setTimeout(() => { click = true; }, 1700);
	}
}

// 事件绑定（延迟到 DOMContentLoaded 保证节点存在）
document.addEventListener('DOMContentLoaded', () => {
	left = document.querySelector('.btn-left');
	right = document.querySelector('.btn-right');
	if (left && right) {
		// 从 localStorage 恢复上次查看的页码（1-based）
		curpage = loadSavedPage() || 1;

		left.addEventListener('click', prev);
		right.addEventListener('click', next);
		const slider = document.querySelector('#focus-slider .slider');
		slides = Array.prototype.slice.call(document.querySelectorAll('#focus-slider .slide'));
		dots = Array.prototype.slice.call(document.querySelectorAll('#focus-slider .dots .dot'));

		// initialize first slide active
		slides.forEach(function(s,i){ if ((i+1)===curpage) s.classList.add('active'); });
		dots.forEach(function(d,i){ if (d) d.classList.toggle('active', (i+1)===curpage); });

		// 确保当前 slide 背景优先加载（避免闪白）
		if (slides[curpage-1]) loadSlideBackground(slides[curpage-1]);

		// setup lazy-loading for slides
		setupLazyLoading();

		// wire dot click handlers (if not already wired elsewhere)
		dots.forEach(function(d,i){ d.addEventListener('click', function(){ jumpTo(i+1); }); });

		if (slider) {
			// 鼠标悬停时暂停自动播放
			slider.addEventListener('mouseenter', () => { pauseAutoplay(); });
			slider.addEventListener('mouseleave', () => { scheduleAutoplayResume(); });
			// 触摸事件：暂停并识别滑动
			slider.addEventListener('touchstart', (e) => { pauseAutoplay(); touchStartX = e.touches[0].clientX; }, {passive:true});
			slider.addEventListener('touchmove', (e) => { /* 仅用于阻止轻微抖动 */ }, {passive:true});
			slider.addEventListener('touchend', (e) => {
				if (touchStartX === null) { scheduleAutoplayResume(); return; }
				const endX = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientX : touchStartX;
				const diff = endX - touchStartX;
				if (Math.abs(diff) > SWIPE_THRESHOLD) {
					if (diff > 0) prev(); else next();
				}
				touchStartX = null;
				scheduleAutoplayResume();
			}, {passive:true});
		}
		// 启动自动播放
		ensureAutoplayRunning();
	}
});

// ---------- Lazy-loading and dots helpers ----------
function setupLazyLoading(){
	if (!slides || slides.length===0) return;
	if (!('IntersectionObserver' in window)) { slides.forEach(loadSlideBackground); return; }
	lazyObserver = new IntersectionObserver(function(entries){
		entries.forEach(function(entry){ if (entry.isIntersecting) { loadSlideBackground(entry.target); lazyObserver.unobserve(entry.target); } });
	}, { root: null, rootMargin: '300px', threshold: 0.01 });
	slides.forEach(function(s){ lazyObserver.observe(s); s.setAttribute('data-loading','true'); });
}

function loadSlideBackground(el){
	if (!el) return;
	var src = el.getAttribute('data-src');
	if (!src) { el.setAttribute('data-loaded','true'); el.removeAttribute('data-loading'); return; }
	var img = new Image(); img.onload = function(){ el.style.backgroundImage = 'url("'+src+'")'; el.setAttribute('data-loaded','true'); el.removeAttribute('data-loading'); };
	img.onerror = function(){ el.removeAttribute('data-loading'); };
	img.src = src;
}

function jumpTo(idx1based){
	if (typeof idx1based !== 'number') return;
	if (idx1based < 1) idx1based = 1; if (idx1based > TOTAL) idx1based = TOTAL;
	curpage = idx1based; change(); pauseAutoplay(); scheduleAutoplayResume();
	saveCurrentPage();
}

function transientHighlight(){
	var s = document.querySelector('.slide' + curpage);
	if (!s) return; s.classList.add('slide-highlight');
	setTimeout(function(){ s.classList.remove('slide-highlight'); }, 650);
}

// 键盘左右键切换
document.addEventListener('keydown', function (e) {
	if (e.key === 'ArrowLeft') prev();
	else if (e.key === 'ArrowRight') next();
});

// ---------- 自动播放与交互控制 ----------
function ensureAutoplayRunning() {
	if (autoplayTimer) return;
	autoplayTimer = setInterval(() => {
		if (!click) return; // 如果处于动画中，跳过
		if (!userInteracting) next();
	}, AUTOPLAY_INTERVAL);
}

function pauseAutoplay() {
	userInteracting = true;
	if (autoplayTimer) { clearInterval(autoplayTimer); autoplayTimer = null; }
	if (resumeTimer) { clearTimeout(resumeTimer); resumeTimer = null; }
}

function scheduleAutoplayResume() {
	// 在用户停止交互后延迟恢复自动播放
	if (resumeTimer) clearTimeout(resumeTimer);
	resumeTimer = setTimeout(() => {
		userInteracting = false;
		ensureAutoplayRunning();
	}, AUTOPLAY_RESUME_DELAY);
}


