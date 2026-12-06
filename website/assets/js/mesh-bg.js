/* =========================================================
   首屏网格渐变（Paper Design MeshGradient）
   本地文件，无 CDN；WebGL 不可用时静默退出，不影响页面
   ========================================================= */

const host = document.getElementById("heroShader");
const pageHost = document.getElementById("pageShader");

if (host && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  start();
} else if (host) {
  // 用户偏好减少动效：只画一帧静态渐变
  start(0);
}

/* 整页色场（低透明、慢速） */
if (pageHost) {
  (async () => {
    try {
      const [{ ShaderMount: SM }, { meshGradientFragmentShader: MG }, { getShaderColorFromString: parse }] =
        await Promise.all([
          import("./vendor/paper/shader-mount.js"),
          import("./vendor/paper/shaders/mesh-gradient.js"),
          import("./vendor/paper/get-shader-color-from-string.js")
        ]);
      const c = ["#ece9ff", "#4a3bd6", "#8b6bff", "#c9bfff"];
      const u = {
        u_colors: c.map(parse), u_colorsCount: c.length,
        u_distortion: 0.9, u_swirl: 0.2, u_grainMixer: 0, u_grainOverlay: 0,
        u_fit: 1, u_rotation: 0, u_scale: 0.62, u_offsetX: 0, u_offsetY: 0,
        u_originX: 0.5, u_originY: 0.5, u_worldWidth: 0, u_worldHeight: 0
      };
      const sp = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 0.22;
      const pageMount = new SM(pageHost, MG, u, undefined, sp, 0, 1, 2000000);
      pageHost.classList.add("is-live");

      // 切到后台就停，回来再跑
      document.addEventListener("visibilitychange", () => {
        pageMount.setSpeed(document.hidden ? 0 : sp);
      });
    } catch (e) {
      pageHost.style.background =
        "radial-gradient(60% 50% at 20% 10%, rgba(159,80,211,.35), transparent 60%), radial-gradient(55% 45% at 85% 70%, rgba(247,80,146,.28), transparent 62%)";
      pageHost.classList.add("is-live");
    }
  })();
}

async function start(speedOverride) {
  try {
    const [{ ShaderMount }, { meshGradientFragmentShader }, { getShaderColorFromString }] =
      await Promise.all([
        import("./vendor/paper/shader-mount.js"),
        import("./vendor/paper/shaders/mesh-gradient.js"),
        import("./vendor/paper/get-shader-color-from-string.js")
      ]);

    const colors = ["#cfdcff", "#241d9a", "#f75092", "#9f50d3"];
    const speed = speedOverride === undefined ? 0.55 : speedOverride;

    const uniforms = {
      u_colors: colors.map(getShaderColorFromString),
      u_colorsCount: colors.length,
      u_distortion: 0.82,
      u_swirl: 0.12,
      u_grainMixer: 0,
      u_grainOverlay: 0,
      u_fit: 1, // contain
      u_rotation: 0,
      u_scale: 1,
      u_offsetX: 0,
      u_offsetY: 0,
      u_originX: 0.5,
      u_originY: 0.5,
      u_worldWidth: 0,
      u_worldHeight: 0
    };

    const mount = new ShaderMount(host, meshGradientFragmentShader, uniforms, undefined, speed);
    host.classList.add("is-live");

    // 页面切到后台/离开首屏时停掉动画，省电
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) mount.setSpeed(0);
      else if (speed !== 0) mount.setSpeed(speed);
    });
  } catch (err) {
    // 静默降级：保留 CSS 渐变底
    host.classList.add("is-fallback");
  }
}
