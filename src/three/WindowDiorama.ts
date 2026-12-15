import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { RoomAmbianceMode } from '../types/album';

const SCENE_MODE_INDEX: Record<RoomAmbianceMode, number> = {
  'tokyo-rain': 0,
  'malibu-sunset': 1,
  'nordic-cabin': 2,
  'kyoto-sunny': 3,
  'neon-bar': 4,
};

/**
 * Custom GLSL Exterior World Backdrop Shader (Linear HDR Light Space for ACES Filmic + Selective Bloom):
 *   0 = Rainy Tokyo Jazz Loft (3-layer parallax skyscrapers, warm/cyan apartment windows, Tokyo Tower lattice & red beacon, street bokeh, lightning)
 *   1 = Malibu Golden Sunset (deep twilight indigo -> crimson -> molten gold sky, HDR sun disc, perspective shimmering ocean glitter path, headland)
 *   2 = Nordic Snow Cabin (pinpoint circular starfield, multi-ribbon emerald/violet Aurora Borealis, jagged alpine peaks, spruce forest)
 *   3 = Kyoto Sunny Courtyard (cerulean sky, drifting cumulus clouds, Arashiyama hills, articulated swaying bamboo grove & stone lantern)
 *   4 = Cyber Vinyl Bar (midnight violet megacity spires, diagonal searchlight cones, glowing vertical holographic bars)
 */
const EXTERIOR_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const EXTERIOR_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform int uScene;
  uniform float uLightning;
  varying vec2 vUv;

  float hash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = p * 2.04 + vec2(13.1, 7.7);
      a *= 0.5;
    }
    return v;
  }

  // 0: Rainy Tokyo Jazz Skyline (Deep rich linear HDR night colors)
  vec3 renderTokyoRain(vec2 uv) {
    vec3 skyTop = vec3(0.005, 0.011, 0.036);
    vec3 skyMid = vec3(0.018, 0.028, 0.075);
    vec3 skyBot = vec3(0.068, 0.038, 0.088);
    vec3 col = mix(skyBot, skyMid, smoothstep(0.14, 0.55, uv.y));
    col = mix(col, skyTop, smoothstep(0.52, 0.98, uv.y));

    // Wet neon city skyglow bouncing off low rain clouds
    float clouds = fbm(vec2(uv.x * 4.2 + uTime * 0.012, uv.y * 3.4));
    col += vec3(0.025, 0.042, 0.085) * clouds * smoothstep(0.25, 0.92, uv.y);
    col += vec3(0.14, 0.04, 0.09) * exp(-abs(uv.y - 0.25) * 6.5) * (0.65 + 0.35 * clouds);
    col += vec3(0.03, 0.09, 0.16) * exp(-abs(uv.y - 0.36) * 5.2);
    // Distant subtle sheet lightning in upper rain clouds
    col += vec3(0.32, 0.52, 0.95) * uLightning * smoothstep(0.35, 1.0, uv.y) * (0.5 + 0.5 * clouds);

    // Tokyo Tower glowing red-orange silhouette at x = 0.74
    float tx = abs(uv.x - 0.74);
    float tFrac = clamp((uv.y - 0.16) / 0.62, 0.0, 1.0);
    float tWidth = mix(0.028, 0.0022, pow(tFrac, 0.78));
    if (uv.y > 0.16 && uv.y < 0.78 && tx < tWidth) {
      col = mix(col, vec3(0.025, 0.016, 0.032), 0.85);
      float lattice = smoothstep(0.35, 0.85, abs(sin(uv.y * 120.0)));
      float deck = smoothstep(0.018, 0.0, abs(uv.y - 0.42)) + smoothstep(0.012, 0.0, abs(uv.y - 0.60));
      col += vec3(1.15, 0.26, 0.06) * (lattice * 0.42 + deck * 1.1);
    }
    // HDR pulsing red aviation beacon atop Tokyo Tower
    float beacon = exp(-length((uv - vec2(0.74, 0.785)) * vec2(2.1, 1.0)) * 48.0);
    col += vec3(2.4, 0.18, 0.12) * beacon * (0.45 + 0.55 * sin(uTime * 3.1));

    // Layer 1: Distant hazy skyline towers
    float farIdx = floor(uv.x * 34.0);
    float farH = 0.28 + hash11(farIdx * 3.71) * 0.32;
    if (uv.y < farH) {
      col = mix(vec3(0.014, 0.022, 0.048), vec3(0.028, 0.036, 0.068), smoothstep(0.0, farH, uv.y));
      vec2 wg = fract(vec2(uv.x * 34.0, uv.y * 56.0));
      vec2 wid = floor(vec2(uv.x * 34.0, uv.y * 56.0));
      float lit = step(0.68, hash21(wid + 11.0));
      float pane = step(0.22, wg.x) * step(wg.x, 0.78) * step(0.28, wg.y) * step(wg.y, 0.72);
      vec3 wCol = mix(vec3(0.75, 0.42, 0.16), vec3(0.22, 0.55, 0.88), hash21(wid + 73.0));
      col += wCol * lit * pane * 0.45;
    }

    // Layer 2: Mid-ground skyscrapers with rooftop beacons & vertical neon signs
    float midIdx = floor(uv.x * 20.0 + 0.35);
    float midH = 0.22 + hash11(midIdx * 8.13) * 0.34;
    float midLocalX = fract(uv.x * 20.0 + 0.35);
    float midPad = step(0.07, midLocalX) * step(midLocalX, 0.93);
    if (uv.y < midH && midPad > 0.5) {
      col = vec3(0.008, 0.012, 0.026);
      vec2 wg = fract(vec2(midLocalX * 4.0, uv.y * 44.0));
      vec2 wid = floor(vec2(uv.x * 80.0, uv.y * 44.0));
      float lit = step(0.66, hash21(wid + 27.0));
      float pane = step(0.18, wg.x) * step(wg.x, 0.82) * step(0.28, wg.y) * step(wg.y, 0.70);
      vec3 wCol = mix(vec3(1.15, 0.58, 0.18), vec3(0.32, 0.78, 1.15), step(0.62, hash21(wid + 5.0)));
      col += wCol * lit * pane * 0.62;
      // Vertical Japanese neon bar on building flank
      float hasSign = step(0.64, hash11(midIdx * 5.9));
      float signMask = step(0.76, midLocalX) * step(midLocalX, 0.87) * step(midH * 0.35, uv.y) * step(uv.y, midH * 0.84);
      vec3 signCol = mod(midIdx, 2.0) < 1.0 ? vec3(1.35, 0.22, 0.42) : vec3(0.14, 0.95, 1.25);
      col += signCol * hasSign * signMask * 0.58;
    }

    // Layer 3: Near deep dark foreground towers for cinematic silhouette framing
    float nearIdx = floor(uv.x * 11.0 + 0.15);
    float nearH = 0.14 + hash11(nearIdx * 13.7) * 0.22;
    float nearLx = fract(uv.x * 11.0 + 0.15);
    if (uv.y < nearH && nearLx > 0.09 && nearLx < 0.91) {
      col = vec3(0.004, 0.006, 0.014);
      vec2 wg = fract(vec2(nearLx * 5.0, uv.y * 32.0));
      vec2 wid = floor(vec2(uv.x * 55.0, uv.y * 32.0));
      float lit = step(0.74, hash21(wid + 41.0));
      float pane = step(0.2, wg.x) * step(wg.x, 0.8) * step(0.32, wg.y) * step(wg.y, 0.68);
      col += vec3(1.25, 0.68, 0.24) * lit * pane * 0.75;
    }

    // Soft out-of-focus amber, cyan & rose city bokeh lights along lower horizon
    for (int i = 0; i < 18; i++) {
      float fi = float(i);
      vec2 center = vec2(hash11(fi * 17.3 + 2.0), 0.05 + hash11(fi * 29.1 + 5.0) * 0.24);
      float rad = 0.014 + hash11(fi * 9.7) * 0.022;
      float d = length((uv - center) * vec2(2.15, 1.0));
      float orb = smoothstep(rad, rad * 0.25, d);
      vec3 bCol = mod(fi, 3.0) < 1.0
        ? vec3(1.25, 0.55, 0.14)
        : (mod(fi, 3.0) < 2.0 ? vec3(0.14, 0.75, 1.25) : vec3(1.25, 0.18, 0.45));
      col += bCol * orb * (0.28 + 0.08 * sin(uTime * 1.4 + fi));
    }
    return col;
  }

  // 1: Malibu Golden Sunset over Shimmering Pacific Ocean (Deep saturated HDR sunset)
  vec3 renderMalibuSunset(vec2 uv) {
    float horizon = 0.34;
    vec3 skyTop = vec3(0.022, 0.024, 0.095);
    vec3 skyUpper = vec3(0.14, 0.048, 0.13);
    vec3 skyMid = vec3(0.56, 0.14, 0.085);
    vec3 skyLow = vec3(0.95, 0.42, 0.11);

    vec3 sky = mix(skyLow, skyMid, smoothstep(horizon, 0.56, uv.y));
    sky = mix(sky, skyUpper, smoothstep(0.54, 0.80, uv.y));
    sky = mix(sky, skyTop, smoothstep(0.76, 1.0, uv.y));

    // Sculpted wispy sunset clouds underlit in molten coral & gold
    float c1 = fbm(vec2(uv.x * 4.5 + uTime * 0.01, uv.y * 8.5));
    float c2 = fbm(vec2(uv.x * 8.5 - uTime * 0.007, uv.y * 14.0));
    float cloudMask = smoothstep(0.46, 0.78, c1 * 0.65 + c2 * 0.35) * smoothstep(horizon + 0.04, 0.76, uv.y) * smoothstep(0.96, 0.68, uv.y);
    vec3 cloudLit = mix(vec3(0.18, 0.07, 0.12), vec3(1.15, 0.42, 0.14), smoothstep(0.78, 0.38, uv.y));
    sky = mix(sky, cloudLit, cloudMask * 0.62);

    // Radiant setting sun disc + golden atmospheric halo (HDR > 1.2 for subtle natural bloom!)
    vec2 sunPos = vec2(0.53, 0.455);
    float dSun = length((uv - sunPos) * vec2(2.2, 1.0));
    sky += vec3(0.95, 0.36, 0.08) * exp(-dSun * 4.8) * 0.75;
    sky += vec3(1.6, 0.92, 0.32) * exp(-dSun * 14.0) * 0.8;
    sky += vec3(2.8, 1.75, 0.78) * smoothstep(0.088, 0.068, dSun);

    if (uv.y >= horizon) {
      // Malibu coastal headland silhouettes on left & far right
      float hillL = horizon + 0.095 * exp(-pow((uv.x - 0.10) * 4.5, 2.0)) + 0.02 * noise2(vec2(uv.x * 16.0, 2.0));
      float hillR = horizon + 0.055 * exp(-pow((uv.x - 0.92) * 5.2, 2.0));
      if (uv.y < max(hillL, hillR)) {
        vec3 land = vec3(0.032, 0.016, 0.028);
        // Tiny twinkling coastal hillside villa lights
        vec2 lGrid = floor(vec2(uv.x * 95.0, uv.y * 65.0));
        vec2 lFrac = fract(vec2(uv.x * 95.0, uv.y * 65.0)) - 0.5;
        float villa = step(0.94, hash21(lGrid)) * smoothstep(0.22, 0.05, length(lFrac)) * step(uv.y, max(hillL, hillR) - 0.015);
        land += vec3(1.3, 0.75, 0.25) * villa;
        return land;
      }
      return sky;
    }

    // Photorealistic Perspective Pacific Ocean with fine shimmering molten-gold sun glitter path
    float depth = clamp((horizon - uv.y) / horizon, 0.004, 1.0);
    float perspZ = 1.0 / (depth + 0.055);
    vec3 sea = mix(vec3(0.24, 0.085, 0.075), vec3(0.014, 0.022, 0.056), pow(depth, 0.55));

    // Multi-frequency perspective water ripples
    float r1 = noise2(vec2(uv.x * 26.0 + uTime * 0.22, perspZ * 2.4 - uTime * 0.85));
    float r2 = noise2(vec2(uv.x * 58.0 - uTime * 0.18, perspZ * 5.2 - uTime * 1.35));
    float ripple = r1 * 0.58 + r2 * 0.42;

    // Converging sun-reflection glitter track on water
    float trackWidth = 0.035 + depth * 0.19;
    float track = exp(-pow((uv.x - sunPos.x) / trackWidth, 2.0));
    float glitter = smoothstep(0.56, 0.82, ripple) * track;
    float sparkle = smoothstep(0.74, 0.92, ripple) * track;

    sea += vec3(1.15, 0.44, 0.11) * glitter * (0.75 + 0.5 * (1.0 - depth));
    sea += vec3(2.4, 1.45, 0.55) * sparkle * 0.9;
    // Soft amber horizon reflection glow
    sea += vec3(0.55, 0.22, 0.08) * exp(-depth * 7.5) * 0.6;
    // Subtle dark wave troughs
    sea *= 0.82 + 0.28 * r1;
    return sea;
  }

  // 2: Nordic Snow Cabin (Pinpoint circular starfield, vivid multi-ribbon Aurora, jagged snowy peaks & pines)
  vec3 renderNordicCabin(vec2 uv) {
    vec3 col = mix(vec3(0.012, 0.032, 0.082), vec3(0.003, 0.008, 0.028), smoothstep(0.18, 0.95, uv.y));

    // Crisp pinpoint circular twinkling arctic stars (NO square cells!)
    vec2 sScale = vec2(96.0, 44.0);
    vec2 sId = floor(uv * sScale);
    vec2 sGv = fract(uv * sScale) - 0.5;
    vec2 sRnd = hash22(sId);
    if (sRnd.x > 0.86) {
      vec2 offset = (sRnd - 0.5) * 0.55;
      float dStar = length(sGv - offset);
      float size = 0.05 + hash11(sId.x * 17.0 + sId.y) * 0.06;
      float starDot = smoothstep(size, size * 0.15, dStar);
      float twinkle = 0.55 + 0.45 * sin(uTime * 2.8 + sRnd.y * 25.0);
      col += vec3(0.72, 0.86, 1.25) * starDot * twinkle * smoothstep(0.30, 0.65, uv.y);
    }

    // Ethereal multi-ribbon Aurora Borealis (emerald green base -> cyan -> violet crown)
    float w1 = sin(uv.x * 4.8 + uTime * 0.26) * 0.085 + cos(uv.x * 9.5 - uTime * 0.16) * 0.035;
    float w2 = sin(uv.x * 6.5 - uTime * 0.22 + 1.8) * 0.07 + cos(uv.x * 12.0 + uTime * 0.14) * 0.025;
    float dy1 = uv.y - (0.64 + w1);
    float dy2 = uv.y - (0.74 + w2);
    float curtain1 = exp(-abs(dy1) * (dy1 > 0.0 ? 8.5 : 22.0));
    float curtain2 = exp(-abs(dy2) * (dy2 > 0.0 ? 9.5 : 20.0));
    float rays1 = 0.52 + 0.48 * sin(uv.x * 52.0 + uTime * 0.65 + noise2(uv * 8.0) * 3.0);
    float rays2 = 0.5 + 0.5 * sin(uv.x * 38.0 - uTime * 0.5);

    vec3 aurCol1 = mix(vec3(0.04, 0.95, 0.42), vec3(0.12, 0.48, 0.92), smoothstep(-0.02, 0.16, dy1));
    vec3 aurCol2 = mix(vec3(0.08, 0.78, 0.68), vec3(0.42, 0.14, 0.85), smoothstep(-0.02, 0.16, dy2));
    col += aurCol1 * curtain1 * rays1 * 0.68;
    col += aurCol2 * curtain2 * rays2 * 0.42;

    // Jagged snow-capped Alpine peaks (ridged noise!)
    float ridge1 = 1.0 - abs(noise2(vec2(uv.x * 6.0 + 0.8, 1.4)) * 2.0 - 1.0);
    float ridge2 = 1.0 - abs(noise2(vec2(uv.x * 13.0 + 3.2, 2.7)) * 2.0 - 1.0);
    float mFar = 0.24 + ridge1 * 0.22 + ridge2 * 0.065;
    if (uv.y < mFar) {
      float snowCap = smoothstep(mFar - 0.065, mFar - 0.005, uv.y);
      float slopeShade = 0.65 + 0.35 * sin(uv.x * 26.0 + ridge2 * 4.0);
      vec3 rockCol = vec3(0.018, 0.032, 0.068) * slopeShade;
      vec3 snowCol = vec3(0.24, 0.36, 0.56) * slopeShade + vec3(0.02, 0.10, 0.08) * 0.4; // subtle aurora bounce on snow
      col = mix(rockCol, snowCol, snowCap);
    }

    // Dense silhouetted Nordic spruce pine forest along lower window frame
    float pineX = uv.x * 36.0;
    float pId = floor(pineX);
    float pf = abs(fract(pineX) - 0.5);
    float pH = 0.13 + hash11(pId * 4.31) * 0.15;
    float bough = 0.06 * sin((uv.y / max(0.01, pH)) * 26.0);
    float treeEdge = (1.0 - uv.y / max(0.01, pH)) * 0.44 + bough;
    if (uv.y < pH && pf < treeEdge) {
      col = vec3(0.008, 0.016, 0.032);
    }
    return col;
  }

  // 3: Kyoto Sunny Courtyard (Crisp cerulean daylight sky, Arashiyama hills & rich articulated emerald bamboo)
  vec3 renderKyotoSunny(vec2 uv) {
    vec3 skyTop = vec3(0.09, 0.28, 0.62);
    vec3 skyMid = vec3(0.26, 0.48, 0.72);
    vec3 skyBot = vec3(0.58, 0.66, 0.56);
    vec3 col = mix(skyBot, skyMid, smoothstep(0.08, 0.52, uv.y));
    col = mix(col, skyTop, smoothstep(0.50, 0.98, uv.y));

    // Soft sunlit afternoon clouds
    float cl = fbm(vec2(uv.x * 3.8 + uTime * 0.012, uv.y * 5.2));
    col = mix(col, vec3(0.86, 0.85, 0.79), smoothstep(0.52, 0.80, cl) * 0.62 * smoothstep(0.24, 0.72, uv.y));

    // Layered misty Kyoto Arashiyama green garden hills
    float hillFar = 0.30 + 0.08 * sin(uv.x * 4.2 + 0.4) + 0.04 * noise2(vec2(uv.x * 7.5, 1.2));
    if (uv.y < hillFar) {
      col = mix(vec3(0.08, 0.19, 0.12), vec3(0.19, 0.34, 0.22), smoothstep(0.0, hillFar, uv.y));
    }
    float hillNear = 0.19 + 0.055 * cos(uv.x * 6.5 - 0.6) + 0.025 * noise2(vec2(uv.x * 12.0, 4.1));
    if (uv.y < hillNear) {
      col = mix(vec3(0.045, 0.12, 0.055), vec3(0.11, 0.24, 0.11), smoothstep(0.0, hillNear, uv.y));
    }

    // Articulated swaying emerald bamboo culms + delicate leaf sprays
    for (int i = 0; i < 11; i++) {
      float fi = float(i);
      float bx = 0.04 + fi * 0.092 + hash11(fi * 7.1) * 0.032;
      float lean = (hash11(fi * 11.3) - 0.5) * 0.045 * uv.y;
      float sway = sin(uTime * 0.85 + fi * 1.35) * 0.011 * uv.y * uv.y;
      float cx = bx + lean + sway;
      float dist = abs(uv.x - cx);
      float stalkW = 0.0055 + hash11(fi * 3.9) * 0.0042;
      float depthShade = 0.68 + 0.32 * hash11(fi * 5.2);
      if (dist < stalkW) {
        float cyl = sqrt(max(0.0, 1.0 - pow(dist / stalkW, 2.0)));
        float sideLight = clamp((uv.x - cx) / stalkW * 0.5 + 0.5, 0.0, 1.0);
        float node = smoothstep(0.93, 0.985, abs(sin(uv.y * 26.0 + fi * 1.7)));
        vec3 bamDark = vec3(0.028, 0.095, 0.032);
        vec3 bamBright = vec3(0.19, 0.39, 0.10);
        vec3 bamCol = mix(bamDark, bamBright, cyl * (0.45 + 0.55 * sideLight)) * depthShade;
        col = mix(bamCol, vec3(0.02, 0.055, 0.02), node * 0.72);
      }

      // Slender lanceolate bamboo leaf clusters sprouting near nodes
      vec2 rel = vec2((uv.x - cx) * 1.9, uv.y);
      float leafNoise = noise2(vec2(rel.x * 22.0 + fi * 3.1, rel.y * 16.0 - abs(rel.x) * 9.0));
      float leafBand = smoothstep(0.14, 0.01, abs(uv.x - cx)) * smoothstep(0.26, 0.45, uv.y);
      if (leafBand > 0.1 && leafNoise > 0.64) {
        vec3 lfCol = mix(vec3(0.04, 0.14, 0.045), vec3(0.18, 0.36, 0.11), smoothstep(0.64, 0.86, leafNoise));
        col = mix(col, lfCol * depthShade, smoothstep(0.64, 0.74, leafNoise) * 0.82);
      }
    }

    // Warm golden Kyoto afternoon sunbeam wash from top-right
    float sunGlow = exp(-length((uv - vec2(0.86, 0.88)) * vec2(1.4, 1.0)) * 2.6);
    col += vec3(0.55, 0.44, 0.22) * sunGlow;
    return col;
  }

  // 4: Cyber Vinyl Bar (Deep midnight violet megacity, diagonal searchlights & glowing vertical holographic signs)
  vec3 renderNeonBar(vec2 uv) {
    vec3 col = mix(vec3(0.055, 0.012, 0.115), vec3(0.008, 0.005, 0.028), smoothstep(0.12, 0.95, uv.y));
    col += vec3(0.02, 0.15, 0.24) * exp(-abs(uv.y - 0.30) * 5.5) * 0.75;
    col += vec3(0.24, 0.03, 0.18) * exp(-abs(uv.y - 0.20) * 6.5) * 0.65;

    // Animated sweeping searchlight beams
    float beam1 = exp(-abs((uv.x - 0.26) - (uv.y - 0.12) * (0.42 + 0.16 * sin(uTime * 0.55))) * 26.0);
    float beam2 = exp(-abs((uv.x - 0.76) + (uv.y - 0.12) * (0.40 + 0.16 * cos(uTime * 0.48))) * 26.0);
    col += vec3(0.08, 0.85, 1.35) * beam1 * 0.34 + vec3(1.35, 0.12, 0.88) * beam2 * 0.34;

    // Far cyber spires
    float fId = floor(uv.x * 28.0);
    float fH = 0.28 + hash11(fId * 4.7) * 0.42;
    if (uv.y < fH) {
      col = vec3(0.016, 0.008, 0.038);
      vec2 wg = fract(vec2(uv.x * 28.0, uv.y * 50.0));
      vec2 wid = floor(vec2(uv.x * 28.0, uv.y * 50.0));
      float lit = step(0.76, hash21(wid + 13.0));
      vec3 nCol = mod(fId, 2.0) < 1.0 ? vec3(0.08, 0.95, 1.35) : vec3(1.35, 0.14, 0.92);
      col += nCol * lit * step(0.25, wg.x) * step(wg.x, 0.75) * step(0.32, wg.y) * step(wg.y, 0.65) * 0.55;
    }

    // Foreground towering megacity blocks with glowing neon edge strips & holographic banners
    float bId = floor(uv.x * 15.0 + 0.2);
    float bH = 0.20 + hash11(bId * 6.31) * 0.44;
    float bx = fract(uv.x * 15.0 + 0.2);
    if (uv.y < bH && bx > 0.06 && bx < 0.94) {
      col = vec3(0.008, 0.004, 0.022);
      float edgeNeon = step(0.84, bx) * step(0.45, hash11(bId * 2.1));
      vec3 neonCol = mod(bId, 3.0) < 1.0
        ? vec3(0.10, 1.35, 1.65)
        : (mod(bId, 3.0) < 2.0 ? vec3(1.65, 0.14, 1.15) : vec3(1.45, 0.55, 0.12));
      col += neonCol * edgeNeon * 0.85;
      vec2 wg = fract(vec2(bx * 4.0, uv.y * 36.0));
      vec2 wid = floor(vec2(uv.x * 60.0, uv.y * 36.0));
      float lit = step(0.74, hash21(wid + 19.0));
      col += neonCol * lit * step(0.2, wg.x) * step(wg.x, 0.78) * step(0.35, wg.y) * step(wg.y, 0.64) * 0.58;
    }
    return col;
  }

  void main() {
    vec3 color;
    if (uScene == 0) color = renderTokyoRain(vUv);
    else if (uScene == 1) color = renderMalibuSunset(vUv);
    else if (uScene == 2) color = renderNordicCabin(vUv);
    else if (uScene == 3) color = renderKyotoSunny(vUv);
    else color = renderNeonBar(vUv);

    // Subtle architectural depth vignette around window edges
    float vig = 1.0 - dot((vUv - 0.5) * vec2(0.82, 0.88), (vUv - 0.5) * vec2(0.82, 0.88));
    color *= clamp(vig + 0.22, 0.42, 1.04);
    gl_FragColor = vec4(color, 1.0);
  }
`;

/**
 * Custom GLSL Rain-on-Glass Window Pane Shader (Linear HDR):
 * Renders organic varying-speed sliding raindrop beads, slender glossy wet tracks,
 * fine cold-glass micro-condensation, and sharp specular crescent + warm city bokeh glints!
 */
const RAIN_GLASS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uRainStrength;
  uniform float uTintMode;
  varying vec2 vUv;

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  vec3 rainLayer(vec2 uv, float t, vec2 scale, float seed) {
    vec2 aspect = vec2(2.2, 1.0);
    vec2 st = uv * scale * aspect;
    float colId = floor(st.x);
    // Random per-column vertical stagger & fall speed so drops never line up in rows!
    vec2 colRnd = hash22(vec2(colId, seed));
    st.y += t * (0.22 + colRnd.x * 0.20) + colRnd.y * 7.3;

    vec2 id = floor(st);
    vec2 gv = fract(st) - 0.5;

    vec2 rnd = hash22(id + seed * 19.1);
    float dropT = t * (0.6 + rnd.y * 0.65) + rnd.x * 6.2831;

    float xOff = (rnd.x - 0.5) * 0.52;
    float wiggle = xOff + sin(dropT + sin(dropT * 0.5)) * 0.16;
    float y = -sin(dropT + sin(dropT + sin(dropT) * 0.5)) * 0.42;

    vec2 dropPos = (gv - vec2(wiggle, y)) / aspect;
    float dropRad = 0.036 + rnd.y * 0.022;
    float drop = smoothstep(dropRad, dropRad * 0.25, length(dropPos));

    // Tiny satellite beads left along the curved gravity track
    vec2 trailPos = (gv - vec2(wiggle, 0.0)) / aspect;
    trailPos.y = (fract(trailPos.y * 9.5 + rnd.x) - 0.5) / 9.5;
    float trailMask = smoothstep(-0.015, 0.04, gv.y - y) * smoothstep(0.49, y, gv.y);
    float trailBead = smoothstep(0.018, 0.005, length(trailPos)) * trailMask;

    // Slender glossy water streak above sliding drop
    float streak = smoothstep(0.022, 0.0, abs(gv.x - wiggle) / aspect.x) * trailMask * 0.34;

    vec2 grad = dropPos * drop * 24.0 + trailPos * trailBead * 14.0;
    return vec3(grad, clamp(drop + trailBead * 0.72 + streak, 0.0, 1.0));
  }

  void main() {
    float diagSheen = smoothstep(0.38, 0.0, abs((vUv.x * 0.85 - vUv.y * 0.65) - 0.12)) * 0.032;
    float edgeFrost = smoothstep(0.43, 0.5, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5))) * 0.12;

    if (uRainStrength < 0.01) {
      vec3 dryColor = vec3(0.42, 0.48, 0.56);
      gl_FragColor = vec4(dryColor, diagSheen + edgeFrost * 0.22);
      return;
    }

    vec3 r1 = rainLayer(vUv, uTime * 0.92, vec2(12.0, 3.8), 1.0);
    vec3 r2 = rainLayer(vUv + vec2(0.41, 0.23), uTime * 0.68, vec2(19.0, 6.2), 7.0);

    // Fine static condensation micro-beads scattered naturally on glass
    vec2 mUv = vUv * vec2(92.0, 42.0);
    vec2 mId = floor(mUv);
    vec2 mGv = fract(mUv) - 0.5;
    vec2 mRnd = hash22(mId + 91.0);
    float mDrop = smoothstep(0.20, 0.05, length(mGv - (mRnd - 0.5) * 0.52)) * step(0.62, mRnd.x);

    vec2 normalXY = r1.xy + r2.xy * 0.7;
    float mask = clamp(r1.z + r2.z * 0.78 + mDrop * 0.26, 0.0, 1.0);

    // Sharp moonlight top specular crescent + warm city/lamp amber refraction glint at drop bottom
    vec3 nrm = normalize(vec3(normalXY, 0.42));
    float specTop = clamp(dot(nrm, normalize(vec3(0.32, 0.88, 0.35))), 0.0, 1.0);
    float specBot = clamp(dot(nrm, normalize(vec3(-0.28, -0.82, 0.48))), 0.0, 1.0);

    vec3 dropColor = vec3(0.18, 0.32, 0.58) * (0.35 + pow(specTop, 4.0) * 2.2);
    dropColor += vec3(1.15, 0.52, 0.16) * pow(specBot, 5.0) * 1.35;
    dropColor += vec3(0.32, 0.46, 0.68) * mDrop * 0.32;

    float mist = edgeFrost * (1.0 - clamp(r1.z + r2.z, 0.0, 0.85));
    vec3 finalCol = mix(vec3(0.16, 0.24, 0.38), dropColor, clamp(mask * 1.5, 0.0, 1.0));
    float alpha = clamp((mask * 0.64 + mist * 0.55 + diagSheen) * uRainStrength, 0.0, 0.82);

    gl_FragColor = vec4(finalCol, alpha);
  }
`;

export class WindowDiorama {
  public readonly root = new THREE.Group();

  private exteriorUniforms: {
    uTime: { value: number };
    uScene: { value: number };
    uLightning: { value: number };
  };
  private rainGlassUniforms: {
    uTime: { value: number };
    uRainStrength: { value: number };
    uTintMode: { value: number };
  };

  private outerRainLines: THREE.LineSegments;
  private outerRainSpeeds: Float32Array;
  private snowPoints: THREE.Points;
  private snowVel: Float32Array;
  private sunbeamsGroup = new THREE.Group();
  private neonSignGroup = new THREE.Group();
  private neonLight: THREE.PointLight;
  private fireplaceLight: THREE.PointLight;
  private windowKeyLight: THREE.PointLight;
  private curtainMat: THREE.MeshStandardMaterial;

  private mode: RoomAmbianceMode = 'malibu-sunset';
  private nextLightningAt = 6.0;
  private lightningIntensity = 0;

  constructor(woodMat: THREE.Material, darkSteelMat: THREE.Material, brassMat: THREE.Material) {
    this.root.name = 'panoramic-window-diorama';

    // 1. Living Exterior World Backdrop Plane (recessed behind glass at z = -2.55)
    this.exteriorUniforms = {
      uTime: { value: 0 },
      uScene: { value: SCENE_MODE_INDEX[this.mode] },
      uLightning: { value: 0 },
    };
    const exteriorMat = new THREE.ShaderMaterial({
      uniforms: this.exteriorUniforms,
      vertexShader: EXTERIOR_VERTEX_SHADER,
      fragmentShader: EXTERIOR_FRAGMENT_SHADER,
      depthWrite: false,
    });
    const exteriorPlane = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 5.2), exteriorMat);
    exteriorPlane.position.set(0, 4.15, -2.55);
    this.root.add(exteriorPlane);

    // 2. Architectural Mullioned Black-Steel Window Frame & Deep Walnut Sill
    const frameW = 7.44;
    const frameH = 3.16;
    const frameY = 4.12;
    const frameZ = -1.36;

    const sill = new THREE.Mesh(new RoundedBoxGeometry(frameW + 0.36, 0.08, 0.34, 2, 0.01), woodMat);
    sill.position.set(0, 2.54, frameZ + 0.06);
    sill.receiveShadow = true;
    this.root.add(sill);

    const headerBeam = new THREE.Mesh(new RoundedBoxGeometry(frameW + 0.36, 0.14, 0.34, 2, 0.01), darkSteelMat);
    headerBeam.position.set(0, frameY + frameH / 2 + 0.04, frameZ + 0.04);
    this.root.add(headerBeam);

    // Outer jambs + 2 wide-set slender architectural mullions framing outside the 3 hero albums
    const mullionGeo = new RoundedBoxGeometry(0.05, frameH + 0.06, 0.15, 2, 0.008);
    for (const mx of [-frameW / 2, -2.44, 2.44, frameW / 2]) {
      const m = new THREE.Mesh(mullionGeo, darkSteelMat);
      m.position.set(mx, frameY, frameZ);
      m.castShadow = true;
      this.root.add(m);
    }

    // Slender high transom bar
    const transom = new THREE.Mesh(new THREE.BoxGeometry(frameW, 0.032, 0.09), darkSteelMat);
    transom.position.set(0, 5.22, frameZ);
    this.root.add(transom);

    // 3. GLSL Rain-on-Glass Window Pane
    this.rainGlassUniforms = {
      uTime: { value: 0 },
      uRainStrength: { value: 0 },
      uTintMode: { value: 0 },
    };
    const rainGlassMat = new THREE.ShaderMaterial({
      uniforms: this.rainGlassUniforms,
      vertexShader: EXTERIOR_VERTEX_SHADER,
      fragmentShader: RAIN_GLASS_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(frameW - 0.06, frameH - 0.04), rainGlassMat);
    glassPane.position.set(0, frameY, frameZ + 0.02);
    this.root.add(glassPane);

    // 4. Sculpted Pleated Woven Linen Side Curtains + Brass Curtain Rod
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, frameW + 1.15, 16), brassMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, 5.56, frameZ + 0.18);
    this.root.add(rod);
    for (const fx of [-(frameW / 2 + 0.58), frameW / 2 + 0.58]) {
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 14), brassMat);
      finial.position.set(fx, 5.56, frameZ + 0.18);
      this.root.add(finial);
    }

    this.curtainMat = new THREE.MeshStandardMaterial({
      color: '#a39585',
      roughness: 0.94,
      metalness: 0.0,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    for (const side of [-1, 1]) {
      const cGeo = new THREE.PlaneGeometry(0.92, 4.95, 22, 8);
      const pos = cGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const py = pos.getY(i);
        const fold = Math.sin(px * 20.0) * 0.06 + Math.cos(py * 1.4) * 0.015;
        pos.setZ(i, fold);
      }
      cGeo.computeVertexNormals();
      const curtain = new THREE.Mesh(cGeo, this.curtainMat);
      curtain.position.set(side * (frameW / 2 + 0.1), 3.06, frameZ + 0.17);
      curtain.castShadow = true;
      curtain.receiveShadow = true;
      this.root.add(curtain);
    }

    // 5. Outdoor Slanted Rain Streaks (strictly behind glass: z = -1.55 .. -2.35!)
    const rainCount = 240;
    const rainPos = new Float32Array(rainCount * 2 * 3);
    const rainSpeeds = new Float32Array(rainCount);
    for (let i = 0; i < rainCount; i++) {
      const x = (Math.random() - 0.5) * 9.0;
      const y = 2.4 + Math.random() * 3.6;
      const z = -1.52 - Math.random() * 0.8;
      const len = 0.22 + Math.random() * 0.26;
      rainPos[i * 6] = x;
      rainPos[i * 6 + 1] = y;
      rainPos[i * 6 + 2] = z;
      rainPos[i * 6 + 3] = x - 0.055;
      rainPos[i * 6 + 4] = y - len;
      rainPos[i * 6 + 5] = z;
      rainSpeeds[i] = 5.4 + Math.random() * 3.2;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.outerRainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: '#9ec4ff', transparent: true, opacity: 0.36, depthWrite: false })
    );
    this.outerRainLines.visible = false;
    this.outerRainSpeeds = rainSpeeds;
    this.root.add(this.outerRainLines);

    // 6. Outdoor Soft-Focus Bokeh 3D Snowflakes (Nordic Snow Cabin)
    const snowTex = this.createSoftCircleTexture('#eef6ff');
    const snowCount = 280;
    const snowPos = new Float32Array(snowCount * 3);
    const snowVel = new Float32Array(snowCount * 2);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 9.2;
      snowPos[i * 3 + 1] = 2.4 + Math.random() * 3.6;
      snowPos[i * 3 + 2] = -1.52 - Math.random() * 0.85;
      snowVel[i * 2] = 0.55 + Math.random() * 0.65;
      snowVel[i * 2 + 1] = Math.random() * Math.PI * 2;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    this.snowPoints = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({
        map: snowTex,
        size: 0.095,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    this.snowPoints.visible = false;
    this.snowVel = snowVel;
    this.root.add(this.snowPoints);

    // 7. Subtle Volumetric Golden Sunbeams (low opacity so covers stay razor crisp!)
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ffba66',
      transparent: true,
      opacity: 0.028,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const bx of [-2.1, -0.25, 1.6]) {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 5.0), beamMat);
      shaft.position.set(bx, 2.75, 0.15);
      shaft.rotation.set(0.36, 0.08, -0.25);
      this.sunbeamsGroup.add(shaft);
    }
    this.root.add(this.sunbeamsGroup);

    // 8. Cyberpunk Neon Bar HDR Glowing Tubes (triggers silky Selective Bloom!)
    const magentaNeon = new THREE.MeshStandardMaterial({
      color: '#f5d0fe',
      emissive: '#e879f9',
      emissiveIntensity: 3.4,
      roughness: 0.2,
    });
    const cyanNeon = new THREE.MeshStandardMaterial({
      color: '#cffafe',
      emissive: '#22d3ee',
      emissiveIntensity: 3.2,
      roughness: 0.2,
    });
    const topNeonBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 5.6, 16), magentaNeon);
    topNeonBar.rotation.z = Math.PI / 2;
    topNeonBar.position.set(0, 5.36, frameZ + 0.14);
    this.neonSignGroup.add(topNeonBar);

    for (const sx of [-3.64, 3.64]) {
      const sideNeon = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 2.7, 14), cyanNeon);
      sideNeon.position.set(sx, 3.98, frameZ + 0.14);
      this.neonSignGroup.add(sideNeon);
    }
    this.neonLight = new THREE.PointLight('#e879f9', 2.2, 9.5, 1.25);
    this.neonLight.position.set(0, 4.9, -0.4);
    this.neonSignGroup.add(this.neonLight);
    this.neonSignGroup.visible = false;
    this.root.add(this.neonSignGroup);

    // 9. Dynamic Fireplace Flicker Light (Nordic Cabin warm hearth glow from left-front)
    this.fireplaceLight = new THREE.PointLight('#ff641c', 0, 9.5, 1.35);
    this.fireplaceLight.position.set(-4.1, 1.25, 1.4);
    this.root.add(this.fireplaceLight);

    // 10. Window Spill Light casting subtle outdoor tint onto credenza & top vinyls
    this.windowKeyLight = new THREE.PointLight('#ffaa58', 1.15, 8.2, 1.35);
    this.windowKeyLight.position.set(0, 4.2, -0.72);
    this.root.add(this.windowKeyLight);

    this.setMode(this.mode);
  }

  private createSoftCircleTexture(hex: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, hex);
    g.addColorStop(0.45, 'rgba(235, 245, 255, 0.55)');
    g.addColorStop(1, 'rgba(235, 245, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public setMode(mode: RoomAmbianceMode): void {
    this.mode = mode;
    this.exteriorUniforms.uScene.value = SCENE_MODE_INDEX[mode];
    this.rainGlassUniforms.uRainStrength.value = mode === 'tokyo-rain' ? 1.0 : 0.0;
    this.outerRainLines.visible = mode === 'tokyo-rain';
    this.snowPoints.visible = mode === 'nordic-cabin';
    this.sunbeamsGroup.visible = mode === 'malibu-sunset' || mode === 'kyoto-sunny';
    this.neonSignGroup.visible = mode === 'neon-bar';

    if (mode === 'tokyo-rain') {
      this.windowKeyLight.color.set('#4c85f5');
      this.windowKeyLight.intensity = 1.25;
      this.curtainMat.color.set('#3d485e');
      this.fireplaceLight.intensity = 0;
    } else if (mode === 'malibu-sunset') {
      this.windowKeyLight.color.set('#ff9a4c');
      this.windowKeyLight.intensity = 1.35;
      this.curtainMat.color.set('#9e8772');
      this.fireplaceLight.intensity = 0;
    } else if (mode === 'nordic-cabin') {
      this.windowKeyLight.color.set('#5e98f2');
      this.windowKeyLight.intensity = 1.15;
      this.curtainMat.color.set('#6b778c');
      this.fireplaceLight.intensity = 2.35;
    } else if (mode === 'kyoto-sunny') {
      this.windowKeyLight.color.set('#fff1d4');
      this.windowKeyLight.intensity = 1.45;
      this.curtainMat.color.set('#bfb7a8');
      this.fireplaceLight.intensity = 0;
    } else {
      this.windowKeyLight.color.set('#d946ef');
      this.windowKeyLight.intensity = 1.4;
      this.curtainMat.color.set('#332340');
      this.fireplaceLight.intensity = 0;
    }
  }

  public update(dt: number, audioEnergy: number): void {
    this.exteriorUniforms.uTime.value += dt;
    this.rainGlassUniforms.uTime.value += dt;
    const t = this.exteriorUniforms.uTime.value;

    if (this.mode === 'tokyo-rain') {
      const posAttr = this.outerRainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.outerRainSpeeds.length; i++) {
        const dy = this.outerRainSpeeds[i] * dt;
        const dx = dy * 0.16;
        let x0 = posAttr.getX(i * 2) - dx;
        let y0 = posAttr.getY(i * 2) - dy;
        let x1 = posAttr.getX(i * 2 + 1) - dx;
        let y1 = posAttr.getY(i * 2 + 1) - dy;
        if (y0 < 2.2) {
          const len = Math.max(0.2, y0 - y1);
          x0 = (Math.random() - 0.5) * 9.0;
          y0 = 5.9 + Math.random() * 0.5;
          x1 = x0 - 0.055;
          y1 = y0 - len;
        }
        posAttr.setXYZ(i * 2, x0, y0, posAttr.getZ(i * 2));
        posAttr.setXYZ(i * 2 + 1, x1, y1, posAttr.getZ(i * 2 + 1));
      }
      posAttr.needsUpdate = true;

      if (t >= this.nextLightningAt) {
        this.lightningIntensity = 0.85;
        this.nextLightningAt = t + 8.5 + Math.random() * 9.0;
      }
      this.lightningIntensity = Math.max(0, this.lightningIntensity - dt * 2.4);
      this.exteriorUniforms.uLightning.value = this.lightningIntensity;
    } else {
      this.exteriorUniforms.uLightning.value = 0;
    }

    if (this.mode === 'nordic-cabin') {
      const posAttr = this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.snowVel.length / 2; i++) {
        const fall = this.snowVel[i * 2] * dt;
        const phase = this.snowVel[i * 2 + 1];
        let x = posAttr.getX(i) + Math.sin(t * 0.8 + phase) * 0.18 * dt;
        let y = posAttr.getY(i) - fall;
        if (y < 2.25) {
          y = 5.9 + Math.random() * 0.4;
          x = (Math.random() - 0.5) * 9.2;
        }
        posAttr.setXYZ(i, x, y, posAttr.getZ(i));
      }
      posAttr.needsUpdate = true;

      const flicker =
        2.1 + Math.sin(t * 9.3) * 0.34 + Math.sin(t * 17.7) * 0.18 + Math.cos(t * 4.2) * 0.24;
      this.fireplaceLight.intensity = flicker;
    }

    if (this.mode === 'neon-bar') {
      this.neonLight.intensity = 1.85 + audioEnergy * 1.45;
    }
  }
}
