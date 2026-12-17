import * as THREE from 'three';
import {
  DREAMWORLD_MOODS,
  type DreamworldMood,
  type DreamworldUpdateContext,
  type IDreamworldScene,
} from './DreamworldTypes';
import {
  createMistCloudTexture,
  createSeededRandom,
  createSoftGlowSpriteTexture,
  disposeSubtree,
  smoothstep01,
} from './DreamworldUtils';

const MALIBU_SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MALIBU_SKY_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uBlend;
  uniform float uAudioEnergy;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    if (uBlend <= 0.002) discard;
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, -0.1, 1.0);

    // Golden-hour Malibu peach-coral-lavender Dreamcore twilight gradient
    vec3 horizonGlow = vec3(0.98, 0.58, 0.34);
    vec3 roseMid = vec3(0.58, 0.29, 0.36);
    vec3 violetUpper = vec3(0.18, 0.13, 0.28);
    vec3 deepZenith = vec3(0.08, 0.07, 0.16);

    vec3 col = mix(horizonGlow, roseMid, smoothstep(0.01, 0.24, h));
    col = mix(col, violetUpper, smoothstep(0.20, 0.52, h));
    col = mix(col, deepZenith, smoothstep(0.46, 0.92, h));

    // Low molten Pacific sunset orb (slightly right of center, mirroring malibu-sunset.jpg)
    vec3 sunDir = normalize(vec3(0.20, 0.095, -0.975));
    float sunDot = max(0.0, dot(dir, sunDir));
    float sunDisc = smoothstep(0.9985, 0.99945, sunDot);
    float sunAura = pow(sunDot, 12.0) * 0.62 + pow(sunDot, 64.0) * 0.72 + pow(sunDot, 3.0) * 0.18;
    col += vec3(1.0, 0.66, 0.34) * sunAura * (0.9 + uAudioEnergy * 0.15);
    col += vec3(1.0, 0.94, 0.80) * sunDisc * 1.65;

    // Multi-layer drifting sunlit cumulus & dreamcore cotton clouds
    if (dir.y > 0.01) {
      vec2 cloudUv = dir.xz / (dir.y + 0.18) * 0.75;
      float c1 = fbm(cloudUv * 1.15 + vec2(uTime * 0.014, -uTime * 0.008));
      float c2 = fbm(cloudUv * 2.4 - vec2(uTime * 0.022, uTime * 0.006));
      float cloudDensity = smoothstep(0.42, 0.76, c1 * 0.72 + c2 * 0.34) * smoothstep(0.01, 0.14, dir.y) * smoothstep(0.88, 0.25, dir.y);
      vec3 cloudShadow = vec3(0.24, 0.14, 0.26);
      vec3 cloudLit = mix(vec3(0.98, 0.56, 0.42), vec3(1.0, 0.82, 0.54), pow(sunDot, 3.5));
      float rim = smoothstep(0.35, 0.82, c2) * (0.45 + 0.55 * pow(sunDot, 2.0));
      vec3 cloudCol = mix(cloudShadow, cloudLit, rim);
      col = mix(col, cloudCol, cloudDensity * 0.74);
    }

    // Delicate twilight stars emerging high in the violet zenith
    if (dir.y > 0.25) {
      vec2 starGrid = floor((dir.xz / (dir.y + 0.1)) * 95.0);
      float sr = hash(starGrid);
      float twinkle = 0.65 + 0.35 * sin(uTime * 2.1 + sr * 40.0);
      float star = step(0.994, sr) * smoothstep(0.28, 0.72, dir.y) * twinkle;
      col += vec3(1.0, 0.94, 0.88) * star * 0.65;
    }

    gl_FragColor = vec4(col, uBlend);
  }
`;

const MIRROR_SEA_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MIRROR_SEA_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uBlend;
  uniform float uAudioEnergy;
  uniform vec3 uFogColor;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  // Analytical sky reflection matching the Malibu Dreamcore sky dome
  vec3 evalSkyReflection(vec3 rd, float energy) {
    float h = clamp(rd.y, 0.0, 1.0);
    vec3 horizon = vec3(0.98, 0.56, 0.32);
    vec3 rose = vec3(0.56, 0.27, 0.35);
    vec3 violet = vec3(0.16, 0.11, 0.25);
    vec3 sky = mix(horizon, rose, smoothstep(0.0, 0.24, h));
    sky = mix(sky, violet, smoothstep(0.20, 0.65, h));

    vec3 sunDir = normalize(vec3(0.20, 0.095, -0.975));
    float sDot = max(0.0, dot(rd, sunDir));
    sky += vec3(1.0, 0.68, 0.34) * pow(sDot, 10.0) * 0.72;
    sky += vec3(1.0, 0.90, 0.68) * pow(sDot, 120.0) * (1.85 + energy * 0.35);
    return sky;
  }

  void main() {
    if (uBlend <= 0.002) discard;

    vec2 p = vWorldPos.xz;
    float dist = length(p);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Multi-octave silky shallow mirror ocean wave height & gradient
    float t = uTime;
    float w1 = noise(p * 0.34 + vec2(t * 0.18, -t * 0.32));
    float w2 = noise(p * 0.92 + vec2(-t * 0.24, -t * 0.42));
    float w3 = noise(p * 2.35 + vec2(t * 0.45, -t * 0.65));

    // Gentle dreamcore swell normal (ultra-calm mirror near shelf, livelier Pacific ripples further out)
    float calmFactor = smoothstep(2.6, 12.0, dist);
    float eps = 0.09;
    float hC = w1 * 0.55 + w2 * 0.30 + w3 * 0.15;
    float hX = noise((p + vec2(eps, 0.0)) * 0.34 + vec2(t * 0.18, -t * 0.32)) * 0.55
             + noise((p + vec2(eps, 0.0)) * 0.92 + vec2(-t * 0.24, -t * 0.42)) * 0.30
             + noise((p + vec2(eps, 0.0)) * 2.35 + vec2(t * 0.45, -t * 0.65)) * 0.15;
    float hZ = noise((p + vec2(0.0, eps)) * 0.34 + vec2(t * 0.18, -t * 0.32)) * 0.55
             + noise((p + vec2(0.0, eps)) * 0.92 + vec2(-t * 0.24, -t * 0.42)) * 0.30
             + noise((p + vec2(0.0, eps)) * 2.35 + vec2(t * 0.45, -t * 0.65)) * 0.15;

    float waveAmp = mix(0.085, 0.26, calmFactor);
    vec3 N = normalize(vec3((hC - hX) * waveAmp / eps, 1.0, (hC - hZ) * waveAmp / eps));

    // Subtle concentric dreamcore water ripples expanding around the Hi-Fi listening island!
    float ringDist = length(p - vec2(0.0, 0.05));
    float ringEnv = smoothstep(11.5, 4.0, ringDist) * smoothstep(2.6, 3.8, ringDist);
    float ringWave = sin(ringDist * 4.4 - t * 1.65) * ringEnv * (0.028 + uAudioEnergy * 0.018);
    vec2 radialDir = normalize(p + vec2(0.0001));
    N = normalize(N + vec3(radialDir.x * ringWave, 0.0, radialDir.y * ringWave));

    vec3 R = reflect(-V, N);
    R.y = max(0.005, R.y);
    vec3 skyRefl = evalSkyReflection(R, uAudioEnergy);

    // Physical Schlick Fresnel between deep velvet twilight ocean & radiant sunset sky mirror
    float ndv = max(0.0, dot(N, V));
    float fresnel = 0.20 + 0.80 * pow(1.0 - ndv, 3.2);
    vec3 deepWater = vec3(0.055, 0.045, 0.095);
    vec3 shallowTint = vec3(0.12, 0.085, 0.15);
    vec3 waterBody = mix(deepWater, shallowTint, smoothstep(16.0, 2.5, dist));

    vec3 col = mix(waterBody, skyRefl * 0.92, clamp(fresnel, 0.0, 0.95));

    // Shimmering molten golden Pacific sun glitter column dancing right across wave crests!
    vec3 sunDir = normalize(vec3(0.20, 0.105, -0.975));
    vec3 H = normalize(sunDir + V);
    float spec = pow(max(0.0, dot(N, H)), 140.0);
    float broadSpec = pow(max(0.0, dot(N, H)), 20.0);
    float glitterMask = smoothstep(0.32, 0.72, w3);
    col += vec3(1.0, 0.90, 0.64) * spec * (1.85 + glitterMask * 0.95);
    col += vec3(1.0, 0.60, 0.30) * broadSpec * 0.36;

    // Subtle warm golden reflection pool directly mirroring the warm-lit walnut credenza & giant vinyl
    float islandGlow = exp(-pow(p.x / 3.4, 2.0) - pow((p.y - 0.35) / 2.2, 2.0));
    col += vec3(0.85, 0.56, 0.28) * islandGlow * (0.14 + uAudioEnergy * 0.06);

    // Delicate luminous shoreline foam ring whispering around the credenza silhouette
    float foamRing = exp(-pow((ringDist - 3.65) / 0.22, 2.0)) * (0.45 + 0.55 * w2);
    col += vec3(1.0, 0.84, 0.66) * foamRing * 0.14;

    // Soft grounding shadow directly under the walnut credenza
    vec2 sd = abs(p - vec2(0.0, 0.05));
    float underShelf = smoothstep(3.15, 2.3, sd.x) * smoothstep(1.0, 0.45, sd.y);
    col *= mix(1.0, 0.48, underShelf);

    // Seamless sunset mist horizon melt
    float fogFactor = smoothstep(26.0, 68.0, dist);
    col = mix(col, uFogColor, fogFactor * 0.82);

    float edgeAlpha = smoothstep(70.0, 56.0, dist) * uBlend;
    gl_FragColor = vec4(col, edgeAlpha);
  }
`;

export class MalibuMirrorSeaWorld implements IDreamworldScene {
  public readonly id = 'malibu-sunset' as const;
  public readonly root = new THREE.Group();

  private propsGroup = new THREE.Group();
  private skyMat: THREE.ShaderMaterial;
  private waterMat: THREE.ShaderMaterial;
  private waterMesh: THREE.Mesh;
  private mistPlanes: Array<{ mesh: THREE.Mesh; baseX: number; speed: number; phase: number; baseOpacity: number }> = [];
  private lanternLights: THREE.PointLight[] = [];
  private emberPoints: THREE.Points;
  private emberMat: THREE.PointsMaterial;
  private emberBasePos: Float32Array;
  private totalEmberCount = 170;

  constructor() {
    this.root.name = 'dreamworld-malibu-mirror-sea';
    this.root.visible = false;

    const rnd = createSeededRandom(90265);

    // 1. 360° Golden-Hour Malibu Sunset Cloud & Twilight Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
        uAudioEnergy: { value: 0 },
      },
      vertexShader: MALIBU_SKY_VERT,
      fragmentShader: MALIBU_SKY_FRAG,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(72, 48, 32), this.skyMat);
    skyDome.renderOrder = -10;
    this.root.add(skyDome);

    // 2. Dreamcore Shallow Infinity Mirror Ocean Plane (sits cleanly at y = -0.004)
    const waterGeo = new THREE.PlaneGeometry(144, 144, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBlend: { value: 0 },
        uAudioEnergy: { value: 0 },
        uFogColor: { value: new THREE.Color('#6b3b44') },
      },
      vertexShader: MIRROR_SEA_VERT,
      fragmentShader: MIRROR_SEA_FRAG,
      transparent: true,
      depthWrite: true,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    this.waterMesh.position.y = -0.004;
    this.root.add(this.waterMesh);

    this.root.add(this.propsGroup);

    // 3. Sculpted Left Malibu Coastal Headland Silhouette + Distant Cliffside Villa Lights (faithful to malibu-sunset.jpg!)
    this.buildCoastalHeadland(rnd);

    // 4. Dreamcore Weathered Wooden Sea-Pier Pilings & Warm Marine Lanterns framing the far flanks
    this.buildDreamcorePierPilings();

    // 5. Low Peach-Gold Horizon Sea-Mist Veils
    const mistTex = createMistCloudTexture();
    for (let i = 0; i < 10; i++) {
      const mMat = new THREE.MeshBasicMaterial({
        map: mistTex,
        color: i % 2 === 0 ? '#f7a579' : '#c880a8',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const w = 13.0 + rnd() * 12.0;
      const mPlane = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.28), mMat);
      const mx = (rnd() - 0.5) * 44.0;
      mPlane.position.set(mx, 1.4 + rnd() * 2.6, -18.0 - rnd() * 24.0);
      this.mistPlanes.push({
        mesh: mPlane,
        baseX: mx,
        speed: 0.1 + rnd() * 0.14,
        phase: rnd() * Math.PI * 2,
        baseOpacity: 0.08 + rnd() * 0.07,
      });
      this.root.add(mPlane);
    }

    // 6. Floating Golden Sunset Sea-Spray Bokeh Motes
    const pos = new Float32Array(this.totalEmberCount * 3);
    this.emberBasePos = new Float32Array(this.totalEmberCount * 3);
    for (let i = 0; i < this.totalEmberCount; i++) {
      const ex = (rnd() - 0.5) * 32.0;
      const ey = 0.45 + rnd() * 8.6;
      const ez = -22.0 + rnd() * 26.0;
      pos[i * 3] = ex;
      pos[i * 3 + 1] = ey;
      pos[i * 3 + 2] = ez;
      this.emberBasePos[i * 3] = ex;
      this.emberBasePos[i * 3 + 1] = ey;
      this.emberBasePos[i * 3 + 2] = ez;
    }
    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.emberMat = new THREE.PointsMaterial({
      map: createSoftGlowSpriteTexture(
        'rgba(255, 248, 224, 1.0)',
        'rgba(255, 186, 118, 0.58)',
        'rgba(255, 140, 96, 0.0)'
      ),
      size: 0.11,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.emberPoints = new THREE.Points(eGeo, this.emberMat);
    this.root.add(this.emberPoints);
  }

  private buildCoastalHeadland(rnd: () => number): void {
    const cliffMat = new THREE.MeshStandardMaterial({
      color: '#1b111c',
      roughness: 0.96,
      metalness: 0.02,
    });

    // Sculpted layered coastal ridge stretching out from the left horizon
    const ridgeGeo = new THREE.PlaneGeometry(36, 16, 48, 18);
    ridgeGeo.rotateX(-Math.PI / 2);
    const pos = ridgeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const rx = pos.getX(i); // -18..+18
      const rz = pos.getZ(i); // -8..+8
      // Taper down cleanly into the Pacific toward the right tip (+x) and front/back edges
      const eastTaper = smoothstep01((16.5 - rx) / 26.0);
      const edgeZ = Math.cos((rz / 8.0) * Math.PI * 0.5);
      const profile =
        (3.8 + Math.sin(rx * 0.24) * 1.15 + Math.cos(rx * 0.55 + rz * 0.35) * 0.55) *
        eastTaper *
        Math.max(0, edgeZ);
      pos.setY(i, Math.max(-0.2, profile - 0.15));
    }
    ridgeGeo.computeVertexNormals();
    const headland = new THREE.Mesh(ridgeGeo, cliffMat);
    headland.position.set(-24.5, 0, -29.0);
    headland.rotation.y = 0.22;
    this.propsGroup.add(headland);

    // Subtle warm distant Malibu hillside villa lights twinkling along the coastal ridge
    const lightGeo = new THREE.SphereGeometry(0.085, 8, 8);
    const lightMat = new THREE.MeshBasicMaterial({ color: '#ffd394' });
    const count = 28;
    const villaInst = new THREE.InstancedMesh(lightGeo, lightMat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const lx = -37.0 + rnd() * 23.0;
      const lz = -24.5 - rnd() * 9.5;
      const ly = 0.45 + rnd() * 2.1 * smoothstep01((-12.0 - lx) / 24.0);
      dummy.position.set(lx, ly, lz);
      dummy.scale.setScalar(0.65 + rnd() * 0.85);
      dummy.updateMatrix();
      villaInst.setMatrixAt(i, dummy.matrix);
    }
    villaInst.instanceMatrix.needsUpdate = true;
    this.propsGroup.add(villaInst);
  }

  private buildDreamcorePierPilings(): void {
    const driftwoodMat = new THREE.MeshStandardMaterial({
      color: '#342522',
      roughness: 0.9,
      metalness: 0.04,
    });
    const brassCapMat = new THREE.MeshStandardMaterial({
      color: '#cfa052',
      roughness: 0.32,
      metalness: 0.85,
    });
    const lanternGlassMat = new THREE.MeshStandardMaterial({
      color: '#fff4d6',
      emissive: '#ffaa48',
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });

    // Minimalist poetic pier pilings receding peacefully into the golden mirror sea on left & right flanks
    const pilings: Array<[number, number, number, boolean]> = [
      [-6.8, -4.6, 1.45, true],
      [-9.2, -9.4, 1.25, false],
      [-11.8, -14.8, 1.08, false],
      [6.8, -4.6, 1.45, true],
      [9.4, -9.8, 1.22, false],
      [12.2, -15.4, 1.05, false],
    ];

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffcca0',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    for (const [px, pz, ph, hasLantern] of pilings) {
      const postGroup = new THREE.Group();
      postGroup.position.set(px, 0, pz);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, ph, 14), driftwoodMat);
      post.position.y = ph * 0.5 - 0.05;
      postGroup.add(post);

      // Subtle rope band wrap
      const rope = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.018, 8, 18), driftwoodMat);
      rope.rotation.x = Math.PI / 2;
      rope.position.y = ph * 0.78;
      postGroup.add(rope);

      // Subtle glowing water ripple ring around piling base
      const waterRing = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.42, 28), ringMat);
      waterRing.rotation.x = -Math.PI / 2;
      waterRing.position.y = 0.008;
      postGroup.add(waterRing);

      if (hasLantern) {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.06, 14), brassCapMat);
        base.position.y = ph - 0.02;
        postGroup.add(base);
        const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.22, 12), lanternGlassMat);
        glass.position.y = ph + 0.12;
        postGroup.add(glass);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.11, 14), brassCapMat);
        cap.position.y = ph + 0.28;
        postGroup.add(cap);

        const light = new THREE.PointLight('#ffaa55', 0, 7.5, 1.45);
        light.position.set(0, ph + 0.15, 0);
        postGroup.add(light);
        this.lanternLights.push(light);
      }

      this.propsGroup.add(postGroup);
    }
  }

  public getMood(): DreamworldMood {
    return DREAMWORLD_MOODS['malibu-sunset'];
  }

  public update(ctx: DreamworldUpdateContext): void {
    const { elapsed, blend, audioEnergy, qualityScale } = ctx;
    if (blend <= 0.002) {
      this.root.visible = false;
      for (const l of this.lanternLights) l.intensity = 0;
      return;
    }

    this.root.visible = true;
    const ease = smoothstep01(blend);
    const e = Math.max(0, Math.min(1, audioEnergy));

    this.skyMat.uniforms.uTime.value = elapsed;
    this.skyMat.uniforms.uBlend.value = ease;
    this.skyMat.uniforms.uAudioEnergy.value = e;

    this.waterMat.uniforms.uTime.value = elapsed;
    this.waterMat.uniforms.uBlend.value = ease;
    this.waterMat.uniforms.uAudioEnergy.value = e;
    this.waterMesh.position.y = THREE.MathUtils.lerp(-0.04, -0.004, ease);

    this.propsGroup.position.y = THREE.MathUtils.lerp(-0.7, 0.0, ease);
    this.propsGroup.visible = ease > 0.04;

    this.lanternLights.forEach((l, i) => {
      l.intensity = (1.65 + Math.sin(elapsed * 4.5 + i * 1.8) * 0.14) * ease;
    });

    for (const m of this.mistPlanes) {
      m.mesh.position.x = m.baseX + Math.sin(elapsed * m.speed + m.phase) * 3.2;
      (m.mesh.material as THREE.MeshBasicMaterial).opacity = m.baseOpacity * ease;
    }

    this.emberMat.opacity = (0.48 + e * 0.22) * ease;
    const activeCount = Math.floor(this.totalEmberCount * Math.max(0.45, qualityScale));
    this.emberPoints.geometry.setDrawRange(0, activeCount);
    const posAttr = this.emberPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < activeCount; i++) {
      const bx = this.emberBasePos[i * 3];
      const by = this.emberBasePos[i * 3 + 1];
      const bz = this.emberBasePos[i * 3 + 2];
      posAttr.setXYZ(
        i,
        bx + Math.sin(elapsed * 0.26 + i * 0.77) * 0.65,
        by + Math.cos(elapsed * 0.22 + i * 0.93) * 0.28,
        bz + Math.sin(elapsed * 0.18 + i * 0.53) * 0.38
      );
    }
    posAttr.needsUpdate = true;
  }

  public dispose(): void {
    disposeSubtree(this.root);
  }
}
