// 当DOM内容加载完成时触发动画
document.addEventListener("DOMContentLoaded", () => {
  // 导航栏滚动效果
  window.addEventListener('scroll', function() {
    const header = document.querySelector('header');
    if (window.scrollY > 50) {
      header.classList.add('sticky');
    } else {
      header.classList.remove('sticky');
    }
    
    // 视差滚动效果
    const scrollPosition = window.scrollY;
    const windowHeight = window.innerHeight;
    const scrollProgress = scrollPosition / windowHeight;
    
    // 获取视差元素
    const loader = document.querySelector('.loader');
    const sun = document.querySelector('.sun');
    
    // 应用视差效果 - loader向左移动
    // 负号表示与滚动方向相反，系数0.3控制移动速度
    if (loader) {
      const loaderParallaxValue = -scrollProgress * 150;
      loader.style.transform = `translateY(-50%) translateX(${loaderParallaxValue}px)`;
      
      // 添加透明度变化增强效果
      const opacity = 1 - scrollProgress * 0.5;
      loader.style.opacity = Math.max(0, opacity);
    }
    
    // 应用视差效果 - sun向右移动
    if (sun) {
      const sunParallaxValue = scrollProgress * 120;
      sun.style.transform = `translateY(-50%) translateX(${sunParallaxValue}px)`;
      
      // 添加透明度变化增强效果
      const opacity = 1 - scrollProgress * 0.5;
      sun.style.opacity = Math.max(0, opacity);
    }
  });
  
  // 定义要显示的文本
  const text = "方寸屏间 万里河山";
  // 获取用于显示动画的容器元素
  const container = document.querySelector(".animated-text");
  
  // 创建水墨效果容器
  const inkContainer = document.createElement('div');
  inkContainer.id = 'inkContainer';
  inkContainer.style.position = 'absolute';
  inkContainer.style.top = '0';
  inkContainer.style.left = '0';
  inkContainer.style.pointerEvents = 'none';
  container.parentElement.style.position = 'relative';
  container.parentElement.appendChild(inkContainer);

  //   循环为每个字符创建一个span元素，包括空格
  text.split("").forEach((char, index) => {
    const span = document.createElement("span");
    span.className = "letter";
    span.dataset.index = index;
    span.innerHTML = char === " " ? "&nbsp;" : char;
    container.appendChild(span);
  });

  //   获取所有的字母元素
  const letters = document.querySelectorAll(".letter");
  const totalLetters = letters.length;
  //   延迟增量，单位毫秒
  const delayIncrement = 100;

  // 水墨粒子效果
  let scene, camera, renderer, particles;
  let particleCount = 200;
  
  // 初始化Three.js场景
  function initThreeJS() {
    // 创建场景
    scene = new THREE.Scene();
    
    // 创建正交相机
    camera = new THREE.OrthographicCamera(
      window.innerWidth / -2, 
      window.innerWidth / 2, 
      window.innerHeight / 2, 
      window.innerHeight / -2, 
      1, 
      1000
    );
    camera.position.z = 5;
    
    // 创建渲染器
    renderer = new THREE.WebGLRenderer({ alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    inkContainer.appendChild(renderer.domElement);
    
    // 创建水墨粒子
    createParticles();
    
    // 动画循环
    function animate() {
      requestAnimationFrame(animate);
      updateParticles();
      renderer.render(scene, camera);
    }
    animate();
  }
  
  // 创建水墨粒子
  function createParticles() {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const opacities = new Float32Array(particleCount);
    
    // 初始化粒子位置和颜色
    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;
      // 初始位置设置在屏幕外
      positions[i3] = -1000;
      positions[i3 + 1] = -1000;
      positions[i3 + 2] = 0;
      
      // 水墨颜色（黑白灰）
      const gray = Math.random() * 0.3 + 0.7; // 0.7-1.0的灰度
      colors[i3] = gray;
      colors[i3 + 1] = gray;
      colors[i3 + 2] = gray;
      
      opacities[i] = 0;
    }
    
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('opacity', new THREE.BufferAttribute(opacities, 1));
    
    // 创建材质
    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 }
      },
      vertexShader: `
        attribute float opacity;
        varying float vOpacity;
        void main() {
          vOpacity = opacity;
          gl_PointSize = 5.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying float vOpacity;
        void main() {
          vec2 p = gl_PointCoord.xy - 0.5;
          float r = length(p);
          gl_FragColor = vec4(1.0, 1.0, 1.0, vOpacity * smoothstep(0.5, 0.0, r));
        }
      `,
      transparent: true
    });
    
    // 创建粒子系统
    particles = new THREE.Points(geometry, material);
    scene.add(particles);
  }
  
  // 更新粒子
  function updateParticles() {
    const positions = particles.geometry.attributes.position.array;
    const opacities = particles.geometry.attributes.opacity.array;
    
    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;
      
      // 如果粒子有透明度，让它慢慢消失
      if (opacities[i] > 0) {
        opacities[i] *= 0.98;
      }
      
      // 粒子轻微移动，模拟水墨扩散
      if (opacities[i] > 0) {
        positions[i3] += (Math.random() - 0.5) * 2;
        positions[i3 + 1] += (Math.random() - 0.5) * 2;
      }
    }
    
    particles.geometry.attributes.position.needsUpdate = true;
    particles.geometry.attributes.opacity.needsUpdate = true;
  }
  
  // 在特定字符位置创建水墨效果
  function createInkEffect(element) {
    const rect = element.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2 - containerRect.left;
    const centerY = rect.top + rect.height / 2 - containerRect.top;
    
    // 激活部分粒子，让它们从字符中心扩散
    const positions = particles.geometry.attributes.position.array;
    const opacities = particles.geometry.attributes.opacity.array;
    
    // 只为当前字符激活20个粒子
    const inkParticles = 20;
    for (let i = 0; i < inkParticles; i++) {
      const particleIndex = Math.floor(Math.random() * particleCount);
      const i3 = particleIndex * 3;
      
      // 设置粒子起始位置在字符中心附近
      positions[i3] = centerX + (Math.random() - 0.5) * 10;
      positions[i3 + 1] = centerY + (Math.random() - 0.5) * 10;
      positions[i3 + 2] = 0;
      
      // 设置初始透明度
      opacities[particleIndex] = Math.random() * 0.3 + 0.2;
    }
    
    particles.geometry.attributes.position.needsUpdate = true;
    particles.geometry.attributes.opacity.needsUpdate = true;
  }
  
  //   定义一个缓动函数，用于动画平滑过渡
  function easeInOutQuart(t) {
    return t < 0.5 ? 8 * t * t * t * t : 1 - 8 * --t * t * t * t;
  }

  //   动画函数
  function animateLetters(forward = true) {
    letters.forEach((letter, index) => {
      // 计算延迟时间，使用缓动函数进行平滑处理
      const normalizedIndex = 
        Math.max(index, totalLetters - 1 - index) / (totalLetters - 1);
      const easedDelay = easeInOutQuart(normalizedIndex);
      const delay = easedDelay * (totalLetters - 1) * delayIncrement;

      // 使用GSAP代替setTimeout，实现更流畅的动画
      gsap.to(letter, {
        duration: 0.8,
        delay: delay / 1000,
        '--wght': forward ? 700 : 100,
        '--wdth': forward ? 300 : 150,
        '--opacity': forward ? 1 : 0.25,
        '--letter-spacing': forward ? '0.02em' : '-0.02em',
        fontSize: '0.9em',
        ease: 'power3.inOut',
        onStart: () => {
          if (forward && scene) {
            // 在字体浮现开始时创建水墨效果
            createInkEffect(letter);
          }
        }
      });
    });

    // 设置下一个动画周期的超时，实现动画循环播放
    setTimeout(() => {
      animateLetters(!forward);
    }, 4000);
  }
  
  // 确保Three.js和GSAP加载完成后初始化
  function init() {
    initThreeJS();
    //   开始播放动画
    animateLetters();
  }
  
  // 初始化
  init();
});
