/* Neon Block — three.js renderer, lights, sky, bloom post-processing */
'use strict';
/* ---------------- three.js boot ---------------- */
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
if ("outputColorSpace" in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.info.autoReset = false;

const SHARED_RES = new Set();
const markShared = (x) => { SHARED_RES.add(x); return x; };

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 600);

const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a4436, 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(1536, 1536);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 140;
sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34;
sun.shadow.bias = -0.0022;
sun.shadow.normalBias = 0.14;
scene.add(sun);
scene.add(sun.target);
const fill = new THREE.DirectionalLight(0x9db8ff, 0.35);
fill.position.set(-30, 20, -25);
scene.add(fill);

scene.fog = new THREE.Fog(0x9fb6cc, 55, 200);

// sky dome
const skyUniforms = {
  top: { value: new THREE.Color(0x2f6fd0) },
  bot: { value: new THREE.Color(0xbfe0f5) }
};
const skyMat = new THREE.ShaderMaterial({
  uniforms: skyUniforms,
  side: THREE.BackSide, depthWrite: false,
  vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: "uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float h = normalize(vP).y; float k = smoothstep(-0.08, 0.55, h); gl_FragColor = vec4(mix(bot, top, k), 1.0); }"
});
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), skyMat);
scene.add(skyMesh);

function makeGlowTex() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,240,1)");
  g.addColorStop(0.25, "rgba(255,240,190,.85)");
  g.addColorStop(0.55, "rgba(255,220,150,.25)");
  g.addColorStop(1, "rgba(255,220,150,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const starGeo = new THREE.BufferGeometry();
{
  const pts = [];
  for (let i = 0; i < 500; i++) {
    const a = rnd(0, TAU), e = rnd(0.05, 1.4), r = 340;
    pts.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
  }
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
}
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false });
const stars = new THREE.Points(starGeo, starMat);
scene.add(stars);

const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
  map: makeGlowTex(), transparent: true, depthWrite: false, depthTest: false,
  blending: THREE.AdditiveBlending, opacity: 0.9
}));
sunSprite.scale.set(70, 70, 1);
scene.add(sunSprite);

/* ---------------- post-processing (bloom) ---------------- */
const rtOpt = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: true };
const rtScene = new THREE.WebGLRenderTarget(4, 4, rtOpt);
const rtA = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
const rtB = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const VSHADER = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const brightMat = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, threshold: { value: 0.84 } },
  vertexShader: VSHADER,
  fragmentShader: "uniform sampler2D tDiffuse; uniform float threshold; varying vec2 vUv;" +
    "void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; float l = max(c.r, max(c.g, c.b));" +
    "float k = smoothstep(threshold, threshold + 0.30, l); gl_FragColor = vec4(c * k, 1.0); }"
});
const blurMat = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2(1, 0) }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: VSHADER,
  fragmentShader: "uniform sampler2D tDiffuse; uniform vec2 dir; uniform vec2 res; varying vec2 vUv;" +
    "void main(){ vec2 t = dir / res; vec3 s = vec3(0.0);" +
    "s += texture2D(tDiffuse, vUv - t*4.0).rgb*0.051;" +
    "s += texture2D(tDiffuse, vUv - t*3.0).rgb*0.0918;" +
    "s += texture2D(tDiffuse, vUv - t*2.0).rgb*0.12245;" +
    "s += texture2D(tDiffuse, vUv - t*1.0).rgb*0.1531;" +
    "s += texture2D(tDiffuse, vUv).rgb*0.1633;" +
    "s += texture2D(tDiffuse, vUv + t*1.0).rgb*0.1531;" +
    "s += texture2D(tDiffuse, vUv + t*2.0).rgb*0.12245;" +
    "s += texture2D(tDiffuse, vUv + t*3.0).rgb*0.0918;" +
    "s += texture2D(tDiffuse, vUv + t*4.0).rgb*0.051;" +
    "gl_FragColor = vec4(s, 1.0); }"
});
const compMat = new THREE.ShaderMaterial({
  uniforms: { tScene: { value: null }, tBloom: { value: null }, intensity: { value: 0.75 } },
  vertexShader: VSHADER,
  fragmentShader: "uniform sampler2D tScene; uniform sampler2D tBloom; uniform float intensity; varying vec2 vUv;" +
    "void main(){ vec3 c = texture2D(tScene, vUv).rgb; vec3 b = texture2D(tBloom, vUv).rgb;" +
    "vec3 o = c + b * intensity; gl_FragColor = vec4(pow(clamp(o, 0.0, 1.0), vec3(0.4545)), 1.0); }"
});
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), brightMat);
postScene.add(postQuad);
const IS_TOUCH = ("ontouchstart" in window) || navigator.maxTouchPoints > 0 ||
                 /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
let bloomOn = !IS_TOUCH;

function renderScene() {
  if (!bloomOn) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
  try {
    renderSceneBloom();
  } catch (e) {
    bloomOn = false;
    try { renderer.setRenderTarget(null); } catch (e2) {}
    renderer.render(scene, camera);
  }
}
function renderSceneBloom() {
  renderer.setRenderTarget(rtScene);
  renderer.render(scene, camera);
  postQuad.material = brightMat;
  brightMat.uniforms.tDiffuse.value = rtScene.texture;
  renderer.setRenderTarget(rtA);
  renderer.render(postScene, postCam);
  postQuad.material = blurMat;
  blurMat.uniforms.tDiffuse.value = rtA.texture;
  blurMat.uniforms.dir.value.set(1, 0);
  renderer.setRenderTarget(rtB);
  renderer.render(postScene, postCam);
  blurMat.uniforms.tDiffuse.value = rtB.texture;
  blurMat.uniforms.dir.value.set(0, 1);
  renderer.setRenderTarget(rtA);
  renderer.render(postScene, postCam);
  postQuad.material = compMat;
  compMat.uniforms.tScene.value = rtScene.texture;
  compMat.uniforms.tBloom.value = rtA.texture;
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
}

function probeBlack(renderFn) {
  let rt = null;
  try {
    rt = new THREE.WebGLRenderTarget(64, 64, { depthBuffer: true });
    renderFn(rt);
    const buf = new Uint8Array(64 * 64 * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, 64, 64, buf);
    renderer.setRenderTarget(null);
    let sum = 0;
    for (let i = 0; i < buf.length; i += 4) sum += buf[i] + buf[i + 1] + buf[i + 2];
    rt.dispose();
    return sum / (64 * 64 * 3) < 5;
  } catch (e) {
    if (rt) rt.dispose();
    try { renderer.setRenderTarget(null); } catch (e2) {}
    return true;
  }
}
function selfTest() {
  // 1. does the raw scene render?
  const sceneBlack = probeBlack(rt => { renderer.setRenderTarget(rt); renderer.render(scene, camera); });
  if (sceneBlack) {
    hemi.intensity = Math.max(hemi.intensity, 2.2);
    sun.intensity = Math.max(sun.intensity, 3.2);
    renderer.shadowMap.enabled = false;
    sun.castShadow = false;
    game.message = "COMPATIBILITY MODE"; game.msgT = 2.2;
  }
  // 2. does the bloom composite render?
  if (bloomOn) {
    const postBlack = probeBlack(rt => {
      renderer.setRenderTarget(rtScene);
      renderer.render(scene, camera);
      postQuad.material = compMat;
      compMat.uniforms.tScene.value = rtScene.texture;
      compMat.uniforms.tBloom.value = rtA.texture;
      renderer.setRenderTarget(rt);
      renderer.render(postScene, postCam);
    });
    if (postBlack) {
      bloomOn = false;
      game.message = "SAFE MODE ON"; game.msgT = 2.2;
    }
  }
}

