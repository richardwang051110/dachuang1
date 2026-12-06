/* =========================================================
   三维模型查看器
   依赖：assets/js/vendor/ 下的 three.module.js / GLTFLoader.js / OrbitControls.js
   策略：滚动到临近区块时才开始加载 three.js 与模型，避免拖慢首屏
   ========================================================= */

const holder = document.getElementById("viewerCanvas");

if (holder) {
  let started = false;

  function start() {
    if (started) return;
    started = true;

    Promise.all([
      import("three"),
      import("./vendor/GLTFLoader.js"),
      import("./vendor/OrbitControls.js")
    ])
      .then(([THREE, gltfMod, orbitMod]) => {
        try {
          init(THREE, gltfMod.GLTFLoader, orbitMod.OrbitControls);
        } catch (err) {
          fail(err);
        }
      })
      .catch(fail);
  }

  function observe() {
    if (!window.IntersectionObserver) {
      start();
      return;
    }
    const trigger = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          // 元素还没排版（高度为 0）时不算进入视野，避免首屏就下载模型
          if (en.isIntersecting && en.boundingClientRect.height > 10) {
            start();
            trigger.disconnect();
            return;
          }
        }
      },
      { rootMargin: "400px 0px" }
    );
    trigger.observe(holder);
  }

  // 等样式和图片加载完再观察，否则取到的高度是 0
  if (document.readyState === "complete") observe();
  else window.addEventListener("load", observe, { once: true });
}

function fail(err) {
  const loading = document.getElementById("viewerLoading");
  const errorBox = document.getElementById("viewerError");
  const canvasBox = document.getElementById("viewerCanvas");
  if (loading) loading.remove();
  if (errorBox) {
    errorBox.hidden = false;
    const p = errorBox.querySelector("p");
    if (p && err && err.message) {
      p.insertAdjacentHTML("beforeend", "<br><em style='opacity:.55'>" + err.message + "</em>");
    }
  }
  if (canvasBox) canvasBox.style.display = "none";
}

function init(THREE, GLTFLoader, OrbitControls) {
  const holder = document.getElementById("viewerCanvas");
  const wrap = document.getElementById("viewer");
  const loading = document.getElementById("viewerLoading");
  const fill = document.getElementById("vlFill");
  const text = document.getElementById("vlText");

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    if (!renderer.getContext()) throw new Error("WebGL context unavailable");
  } catch (err) {
    fail(err);
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  holder.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 800);

  /* ---------- 灯光 ---------- */
  scene.add(new THREE.HemisphereLight(0xe9e2ff, 0x0a1a2c, 1.15));

  const key = new THREE.DirectionalLight(0xffffff, 1.95);
  key.position.set(30, 46, 38);
  scene.add(key);

  const fillLight = new THREE.DirectionalLight(0xc7b6ff, 0.95);
  fillLight.position.set(-38, 10, -30);
  scene.add(fillLight);

  const rim = new THREE.DirectionalLight(0x8b6bff, 0.9);
  rim.position.set(0, -30, -40);
  scene.add(rim);

  /* ---------- 地面网格 ---------- */
  const grid = new THREE.GridHelper(70, 14, 0x8b6bff, 0x2b2150);
  grid.material.transparent = true;
  grid.material.opacity = 0.2;
  scene.add(grid);

  /* ---------- 控制器 ---------- */
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.rotateSpeed = 0.8;
  controls.zoomSpeed = 0.9;
  controls.maxPolarAngle = Math.PI * 0.92;
  controls.autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  controls.autoRotateSpeed = 0.55;

  let model = null;
  const center = new THREE.Vector3();
  let bounds = null;

  /* ---------- 载入模型 ---------- */
  const loader = new GLTFLoader();
  loader.load(
    "assets/models/garage.glb",
    (gltf) => {
      model = gltf.scene;

      // 半透明外壳双面渲染，避免看进去时“漏面”
      model.traverse((o) => {
        if (!o.isMesh) return;
        o.frustumCulled = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (m && m.transparent) {
            m.depthWrite = false;
            m.side = THREE.DoubleSide;
          }
        });
      });

      scene.add(model);

      bounds = new THREE.Box3().setFromObject(model);
      bounds.getCenter(center);

      // 网格落在模型顶部：地面标高
      grid.position.y = bounds.max.y;

      resetView();
      hideLoading();
    },
    (evt) => {
      if (evt.lengthComputable && evt.total) {
        const p = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
        if (fill) fill.style.width = p + "%";
        if (text) text.textContent = "正在载入模型 " + p + "%";
      }
    },
    (err) => fail(err)
  );

  // 求一个刚好把包围盒 8 个角点都装进画面的距离（二分逼近，斜视也不会裁掉）
  function fitDistance(dir) {
    const c = bounds.getCenter(new THREE.Vector3());
    const corners = [];
    for (let i = 0; i < 8; i++) {
      corners.push(
        new THREE.Vector3(
          i & 1 ? bounds.max.x : bounds.min.x,
          i & 2 ? bounds.max.y : bounds.min.y,
          i & 4 ? bounds.max.z : bounds.min.z
        )
      );
    }

    let lo = bounds.getSize(new THREE.Vector3()).length() * 0.25;
    let hi = lo * 12;
    const v = new THREE.Vector3();

    for (let k = 0; k < 26; k++) {
      const mid = (lo + hi) / 2;
      camera.position.copy(c).addScaledVector(dir, mid);
      camera.lookAt(c);
      camera.updateMatrixWorld();

      let fits = true;
      for (let i = 0; i < corners.length; i++) {
        v.copy(corners[i]).project(camera);
        if (Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.93 || v.z > 1) {
          fits = false;
          break;
        }
      }
      if (fits) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  function resetView() {
    if (!model || !bounds) return;

    const dir = new THREE.Vector3(0.52, 0.30, 0.95).normalize();
    const dist = fitDistance(dir);

    camera.position.copy(center).addScaledVector(dir, dist);
    camera.near = Math.max(0.5, dist / 600);
    camera.far = dist * 9;
    camera.updateProjectionMatrix();

    controls.minDistance = dist * 0.4;
    controls.maxDistance = dist * 2.2;
    controls.target.copy(center);
    controls.update();
  }

  function hideLoading() {
    if (!loading) return;
    loading.classList.add("is-done");
    setTimeout(() => loading.remove(), 600);
  }

  /* ---------- 工具栏 ---------- */
  const tools = document.querySelector(".viewer-tools");
  if (tools) {
    tools.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;

      if (btn.dataset.action === "rotate") {
        controls.autoRotate = !controls.autoRotate;
        btn.classList.toggle("is-on", controls.autoRotate);
      } else if (btn.dataset.action === "reset") {
        resetView();
      } else if (btn.dataset.action === "full") {
        if (!document.fullscreenElement) (wrap || holder).requestFullscreen?.();
        else document.exitFullscreen?.();
      }
    });
  }

  // 用户一动手，先停下自动旋转
  renderer.domElement.addEventListener("pointerdown", () => {
    controls.autoRotate = false;
    const b = document.querySelector('[data-action="rotate"]');
    if (b) b.classList.remove("is-on");
  });

  /* ---------- 尺寸自适应 ---------- */
  function resize() {
    const w = holder.clientWidth;
    const h = holder.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  if (window.ResizeObserver) new ResizeObserver(resize).observe(holder);
  else window.addEventListener("resize", resize);

  /* ---------- 只在可见时渲染 ---------- */
  let visible = true;
  if (window.IntersectionObserver) {
    new IntersectionObserver(
      (entries) => entries.forEach((en) => (visible = en.isIntersecting)),
      { rootMargin: "120px" }
    ).observe(holder);
  }

  renderer.setAnimationLoop(() => {
    if (!visible) return;
    controls.update();
    renderer.render(scene, camera);
  });
}
