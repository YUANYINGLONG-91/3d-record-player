import * as THREE from 'three';
import {
  buildCustomDreamworldMood,
  type DreamworldMood,
  type DreamworldUpdateContext,
  type IDreamworldScene,
} from './DreamworldTypes';
import {
  createSeededRandom,
  createSoftGlowSpriteTexture,
  disposeSubtree,
  smoothstep01,
} from './DreamworldUtils';

const CUSTOM_CYC_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CUSTOM_CYC_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform float uDeckBlend;
  uniform float uIsVideo;
  uniform float uBlend;
  uniform float uAudioEnergy;
  uniform vec3 uTint;
  varying vec2 vUv;

  vec3 toLinearIfVideo(vec3 c, float isVid) {
    return isVid > 0.5 ? pow(max(c, vec3(0.0)), vec3(2.2)) : c;
  }

  void main() {
    if (uBlend <= 0.002) discard;

    // Gentle mirrored-edge UV mapping across the grand 230-degree curved sanctuary dome
    vec2 uv = clamp(vUv, vec2(0.004), vec2(0.996));
    vec3 a = toLinearIfVideo(texture2D(uTexA, uv).rgb, uIsVideo);
    vec3 col = uDeckBlend > 0.001
      ? mix(a, toLinearIfVideo(texture2D(uTexB, uv).rgb, uIsVideo), uDeckBlend)
      : a;

    // Subtle dreamcore atmospheric depth polish + seamless top/bottom/side vignette
    col *= 0.86 + uAudioEnergy * 0.08;
    float edgeX = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
    float edgeY = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
    vec3 mistTint = uTint * 0.16 + vec3(0.04, 0.035, 0.05);
    col = mix(mistTint, col, edgeX * edgeY);

    gl_FragColor = vec4(col, uBlend);
  }
`;

const CUSTOM_POOL_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CUSTOM_POOL_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform float uDeckBlend;
  uniform float uIsVideo;
  uniform float uTime;
  uniform float uBlend;
  uniform float uAudioEnergy;
  uniform vec3 uTint;
  uniform vec3 uFogColor;
  varying vec3 vWorldPos;

  vec3 toLinearIfVideo(vec3 c, float isVid) {
    return isVid > 0.5 ? pow(max(c, vec3(0.0)), vec3(2.2)) : c;
  }

  void main() {
    if (uBlend <= 0.002) discard;

    vec2 p = vWorldPos.xz;
    float dist = length(p);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Serene shallow mirror water floor reflecting the user's custom photo/video!
    float rip = sin(dist * 3.8 - uTime * 1.45) * 0.012 + cos(p.x * 1.4 + uTime * 0.7) * 0.008;
    vec2 reflUv = vec2(
      clamp(0.5 + p.x / 36.0 + rip, 0.02, 0.98),
      clamp(0.28 + smoothstep(0.0, -28.0, p.y) * 0.52 - rip, 0.02, 0.98)
    );
    vec3 a = toLinearIfVideo(texture2D(uTexA, reflUv).rgb, uIsVideo);
    vec3 mediaRefl = uDeckBlend > 0.001
      ? mix(a, toLinearIfVideo(texture2D(uTexB, reflUv).rgb, uIsVideo), uDeckBlend)
      : a;

    float fresnel = 0.20 + 0.75 * pow(1.0 - max(0.0, V.y), 3.0);
    vec3 darkPool = uTint * 0.06 + vec3(0.025, 0.022, 0.032);
    vec3 col = mix(darkPool, mediaRefl * 0.78, fresnel);

    // Subtle glowing ripple halo around credenza island
    float ring = exp(-pow((dist - 3.7) / 0.24, 2.0));
    col += uTint * ring * (0.20 + uAudioEnergy * 0.10);

    vec2 sd = abs(p - vec2(0.0, 0.05));
    float underShelf = smoothstep(3.2, 2.3, sd.x) * smoothstep(1.05, 0.45, sd.y);
    col *= mix(1.0, 0.44, underShelf);

    col = mix(col, uFogColor, smoothstep(20.0, 52.0, dist));
    float alpha = smoothstep(56.0, 44.0, dist) * uBlend;
    gl_FragColor = vec4(col, alpha);
  }
`;

const CUSTOM_RAIN_VERT = /* glsl */ `
  uniform float uTime;
  attribute vec3 aOffset;
  attribute float aSpeed;
  varying float vAlpha;
  void main() {
    vec3 pos = position;
    float fallY = mod(aOffset.y - uTime * aSpeed, 16.0) - 1.0;
    vec3 wc = vec3(aOffset.x, fallY, aOffset.z);
    vec4 mv = viewMatrix * modelMatrix * vec4(wc, 1.0);
    mv.xy += pos.xy;
    vAlpha = smoothstep(-0.5, 1.4, fallY) * smoothstep(14.5, 11.0, fallY);
    gl_Position = projectionMatrix * mv;
  }
`;

const CUSTOM_RAIN_FRAG = /* glsl */ `
  precision highp float;
  uniform float uBlend;
  varying float vAlpha;
  void main() {
    if (uBlend <= 0.002) discard;
    gl_FragColor = vec4(0.84, 0.90, 1.0, vAlpha * 0.22 * uBlend);
  }
`;

export class CustomDreamSanctuaryWorld implements IDreamworldScene {
  public readonly id = 'custom' as const;
  public readonly root = new THREE.Group();

  private fallbackTex: THREE.DataTexture;
  private cycMat: THREE.ShaderMaterial;
  private poolMat: THREE.ShaderMaterial;
  private poolMesh: THREE.Mesh;
  private skyMat: THREE.MeshBasicMaterial;
  private motePoints: THREE.Points;
  private moteMat: THREE.PointsMaterial;
  private moteBasePos: Float32Array;
  private totalMotes = 150;
  private rainMat: THREE.ShaderMaterial;
  private rainMesh: THREE.Mesh;
  private rainTotal = 220;
  private currentTintHex = '#d4a373';

  constructor() {
    this.root.name = 'dreamworld-custom-sanctuary';
    this.root.visible = false;

    const rnd = createSeededRandom(7773);

    this.fallbackTex = new THREE.DataTexture(new Uint8Array([22, 18, 28, 255]), 1, 1);
    this.fallbackTex.colorSpace = THREE.SRGBColorSpace;
    this.fallbackTex.needsUpdate = true;

    // 1. Soft atmospheric dark sanctuary backdrop dome
    this.skyMat = new THREE.MeshBasicMaterial({
      color: '#0e0b12',
      side: THREE.BackSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(68, 32, 20), this.skyMat);
    dome.renderOrder = -12;
    this.root.add(dome);

    // 2. Grand Curved 225-Degree Immersive Panoramic Projection Cyclorama (projects user's live video/photo!)
    const arc = Math.PI * 1.25;
    const cycGeo = new THREE.CylinderGeometry(30, 30, 24, 64, 1, true, Math.PI - arc * 0.5, arc);
    // Flip horizontal UV so image reads left-to-right from inside the cylinder!
    const uv = cycGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setX(i, 1.0 - uv.getX(i));
    }
    uv.needsUpdate = true;

    this.cycMat = new THREE.ShaderMaterial({
      uniforms: {
        uTexA: { value: this.fallbackTex },
        uTexB: { value: this.fallbackTex },
        uDeckBlend: { value: 0 },
        uIsVideo: { value: 0 },
        uBlend: { value: 0 },
        uAudioEnergy: { value: 0 },
        uTint: { value: new THREE.Color('#d4a373') },
      },
      vertexShader: CUSTOM_CYC_VERT,
      fragmentShader: CUSTOM_CYC_FRAG,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    const cycMesh = new THREE.Mesh(cycGeo, this.cycMat);
    cycMesh.position.set(0, 8.8, 3.0);
    cycMesh.renderOrder = -8;
    this.root.add(cycMesh);

    // 3. Dreamcore Shallow Mirror Pool reflecting the custom photo / live video
    const poolGeo = new THREE.PlaneGeometry(116, 116, 1, 1);
    poolGeo.rotateX(-Math.PI / 2);
    this.poolMat = new THREE.ShaderMaterial({
      uniforms: {
        uTexA: { value: this.fallbackTex },
        uTexB: { value: this.fallbackTex },
        uDeckBlend: { value: 0 },
        uIsVideo: { value: 0 },
        uTime: { value: 0 },
        uBlend: { value: 0 },
        uAudioEnergy: { value: 0 },
        uTint: { value: new THREE.Color('#d4a373') },
        uFogColor: { value: new THREE.Color('#120e15') },
      },
      vertexShader: CUSTOM_POOL_VERT,
      fragmentShader: CUSTOM_POOL_FRAG,
      transparent: true,
      depthWrite: true,
    });
    this.poolMesh = new THREE.Mesh(poolGeo, this.poolMat);
    this.poolMesh.position.y = -0.004;
    this.root.add(this.poolMesh);

    // 4. Floating Tint-Matched Dreamcore Bokeh Motes
    const pos = new Float32Array(this.totalMotes * 3);
    this.moteBasePos = new Float32Array(this.totalMotes * 3);
    for (let i = 0; i < this.totalMotes; i++) {
      const mx = (rnd() - 0.5) * 26.0;
      const my = 0.6 + rnd() * 8.2;
      const mz = -16.0 + rnd() * 22.0;
      pos[i * 3] = mx;
      pos[i * 3 + 1] = my;
      pos[i * 3 + 2] = mz;
      this.moteBasePos[i * 3] = mx;
      this.moteBasePos[i * 3 + 1] = my;
      this.moteBasePos[i * 3 + 2] = mz;
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.moteMat = new THREE.PointsMaterial({
      map: createSoftGlowSpriteTexture(),
      color: '#ffe4c4',
      size: 0.105,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motePoints = new THREE.Points(mGeo, this.moteMat);
    this.root.add(this.motePoints);

    // 5. Optional 3D Rain Curtain (activates automatically when user enables Custom Glass Rain FX!)
    const baseStreak = new THREE.PlaneGeometry(0.014, 0.7);
    const rGeo = new THREE.InstancedBufferGeometry();
    rGeo.index = baseStreak.index;
    rGeo.attributes.position = baseStreak.attributes.position;
    const offsets = new Float32Array(this.rainTotal * 3);
    const speeds = new Float32Array(this.rainTotal);
    for (let i = 0; i < this.rainTotal; i++) {
      offsets[i * 3] = (rnd() - 0.5) * 22.0;
      offsets[i * 3 + 1] = rnd() * 16.0;
      offsets[i * 3 + 2] = -14.0 + rnd() * 20.0;
      speeds[i] = 11.0 + rnd() * 6.5;
    }
    rGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    rGeo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speeds, 1));
    rGeo.instanceCount = this.rainTotal;
    baseStreak.dispose();

    this.rainMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
      },
      vertexShader: CUSTOM_RAIN_VERT,
      fragmentShader: CUSTOM_RAIN_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.rainMesh = new THREE.Mesh(rGeo, this.rainMat);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.root.add(this.rainMesh);
  }

  public getMood(customTintHex?: string): DreamworldMood {
    return buildCustomDreamworldMood(customTintHex || this.currentTintHex);
  }

  public update(ctx: DreamworldUpdateContext): void {
    const { elapsed, blend, audioEnergy, qualityScale, customMedia } = ctx;
    if (blend <= 0.002) {
      this.root.visible = false;
      return;
    }

    this.root.visible = true;
    const ease = smoothstep01(blend);
    const e = Math.max(0, Math.min(1, audioEnergy));

    if (customMedia) {
      this.currentTintHex = customMedia.tintHex || '#d4a373';
      this.cycMat.uniforms.uTexA.value = customMedia.texA;
      this.cycMat.uniforms.uTexB.value = customMedia.texB;
      this.cycMat.uniforms.uDeckBlend.value = customMedia.deckBlend;
      this.cycMat.uniforms.uIsVideo.value = customMedia.isVideo ? 1.0 : 0.0;

      this.poolMat.uniforms.uTexA.value = customMedia.texA;
      this.poolMat.uniforms.uTexB.value = customMedia.texB;
      this.poolMat.uniforms.uDeckBlend.value = customMedia.deckBlend;
      this.poolMat.uniforms.uIsVideo.value = customMedia.isVideo ? 1.0 : 0.0;

      const tint = new THREE.Color(this.currentTintHex);
      (this.cycMat.uniforms.uTint.value as THREE.Color).copy(tint);
      (this.poolMat.uniforms.uTint.value as THREE.Color).copy(tint);
      const mood = this.getMood(this.currentTintHex);
      (this.poolMat.uniforms.uFogColor.value as THREE.Color).set(mood.fogColor);
      this.skyMat.color.set(mood.fogColor);
      this.moteMat.color.copy(tint).lerp(new THREE.Color('#fff5e6'), 0.55);

      this.rainMesh.visible = customMedia.rainOverlay;
      this.rainMat.uniforms.uTime.value = elapsed;
      this.rainMat.uniforms.uBlend.value = customMedia.rainOverlay ? ease : 0;
      (this.rainMesh.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.floor(
        this.rainTotal * Math.max(0.45, qualityScale)
      );
    }

    this.skyMat.opacity = ease;
    this.cycMat.uniforms.uBlend.value = ease;
    this.cycMat.uniforms.uAudioEnergy.value = e;

    this.poolMat.uniforms.uTime.value = elapsed;
    this.poolMat.uniforms.uBlend.value = ease;
    this.poolMat.uniforms.uAudioEnergy.value = e;
    this.poolMesh.position.y = THREE.MathUtils.lerp(-0.04, -0.004, ease);

    this.moteMat.opacity = (0.45 + e * 0.2) * ease;
    const activeCount = Math.floor(this.totalMotes * Math.max(0.45, qualityScale));
    this.motePoints.geometry.setDrawRange(0, activeCount);
    const posAttr = this.motePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < activeCount; i++) {
      const bx = this.moteBasePos[i * 3];
      const by = this.moteBasePos[i * 3 + 1];
      const bz = this.moteBasePos[i * 3 + 2];
      posAttr.setXYZ(
        i,
        bx + Math.sin(elapsed * 0.25 + i * 0.8) * 0.52,
        by + Math.cos(elapsed * 0.22 + i * 1.1) * 0.26,
        bz + Math.sin(elapsed * 0.19 + i * 0.6) * 0.36
      );
    }
    posAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.fallbackTex.dispose();
    disposeSubtree(this.root);
  }
}
