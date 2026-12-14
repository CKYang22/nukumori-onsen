import * as THREE from 'three';
import { WATER_LEVEL } from '../world/onsenWorld.ts';

export const MAX_RIPPLES = 16;

export interface WaterSystem {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  triggerRipple: (x: number, z: number, strength?: number, isGold?: boolean) => void;
  update: (
    elapsed: number,
    fogColor: THREE.Color,
    fogDensity: number,
    skyHorizon: THREE.Color,
    skyAfterglow: THREE.Color,
    lanternFactor: number,
    duskFactor: number,
    sunDir: THREE.Vector3,
  ) => void;
}

export function createOnsenWaterSystem(scene: THREE.Scene): WaterSystem {
  // Single continuous water plane covering both Indoor Pool (z: 2..10.2) and Outdoor Pool (z: -21..2)
  // Positioned at Y = WATER_LEVEL (0.0); ground/rock rim hides outer edges naturally.
  const geom = new THREE.PlaneGeometry(29.0, 32.5, 96, 96);
  geom.rotateX(-Math.PI / 2);

  const rippleArray: THREE.Vector4[] = Array.from(
    { length: MAX_RIPPLES },
    () => new THREE.Vector4(0, 0, -100, 0),
  );
  const rippleGoldArray: number[] = Array.from({ length: MAX_RIPPLES }, () => 0);
  let rippleCursor = 0;

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(0xcbd5dc) },
      uFogDensity: { value: 0.0082 },
      uSkyColor: { value: new THREE.Color(0xd9e1e6) },
      uAfterglowColor: { value: new THREE.Color(0xff5a33) },
      uDeepColor: { value: new THREE.Color(0x4f787d) },
      uShallowColor: { value: new THREE.Color(0x9ac0b9) },
      uLanternGlow: { value: 0.0 },
      uDuskFactor: { value: 0.0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.2) },
      uRipples: { value: rippleArray },
      uRippleGold: { value: rippleGoldArray },
    },
    vertexShader: `
      uniform float uTime;
      uniform vec4 uRipples[${MAX_RIPPLES}];
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w = sin(wp.x * 1.4 + uTime * 1.2) * cos(wp.z * 1.3 - uTime * 0.9) * 0.014;
        w += sin(wp.x * 2.9 - uTime * 1.8 + wp.z * 2.1) * 0.006;

        float rSum = 0.0;
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age > 0.0 && age < 4.5 && rp.w > 0.01) {
            float d = length(wp.xz - rp.xy);
            float speed = mix(1.85, 2.35, clamp(rp.w, 0.0, 1.0));
            float radius = age * speed;
            float ring = exp(-pow((d - radius) * 2.35, 2.0));
            float fade = exp(-age * 0.78) * rp.w;
            rSum += sin((d - radius) * 8.5) * ring * fade * 0.032;
          }
        }

        wp.y += w + rSum;
        vWorldPos = wp.xyz;
        vWave = w + rSum;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSkyColor;
      uniform vec3 uAfterglowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform float uLanternGlow;
      uniform float uDuskFactor;
      uniform vec3 uSunDir;
      uniform vec4 uRipples[${MAX_RIPPLES}];
      uniform float uRippleGold[${MAX_RIPPLES}];

      varying vec3 vWorldPos;
      varying float vWave;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        // Multi-octave perturbed water normal for gentle storybook shimmer & reflections
        vec2 uv1 = vWorldPos.xz * 0.72 + vec2(uTime * 0.055, -uTime * 0.038);
        vec2 uv2 = vWorldPos.xz * 1.55 - vec2(uTime * 0.048, uTime * 0.068);
        float n1 = noise(uv1);
        float n2 = noise(uv2);
        float h = (n1 * 0.58 + n2 * 0.42) * 0.085 + vWave * 2.4;

        float eps = 0.075;
        float hx = (noise(uv1 + vec2(eps, 0.0)) * 0.58 + noise(uv2 + vec2(eps, 0.0)) * 0.42) * 0.085;
        float hz = (noise(uv1 + vec2(0.0, eps)) * 0.58 + noise(uv2 + vec2(0.0, eps)) * 0.42) * 0.085;
        vec3 normal = normalize(vec3((h - hx) * 1.65, 1.0, (h - hz) * 1.65));

        // Subtle underwater caustic lacework
        float c1 = sin(uv1.x * 4.2 + n2 * 3.8 + uTime * 0.7);
        float c2 = cos(uv2.y * 4.5 - n1 * 3.6 - uTime * 0.6);
        float caustic = pow(clamp(0.5 + 0.5 * c1 * c2, 0.0, 1.0), 3.0) * 0.22;

        // Concentric ripple & wading wake ring highlights (standard white-jade & golden rave beat)
        float rippleHighlight = 0.0;
        float goldRippleHighlight = 0.0;
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age > 0.0 && age < 4.5 && rp.w > 0.01) {
            float d = length(vWorldPos.xz - rp.xy);
            float speed = mix(1.85, 2.35, clamp(rp.w, 0.0, 1.0));
            float radius = age * speed;
            float tightness = mix(3.1, 2.35, clamp(rp.w, 0.0, 1.0));
            float ring = exp(-pow((d - radius) * tightness, 2.0));
            float fade = exp(-age * 0.78) * rp.w;
            float crestFreq = mix(11.5, 9.0, clamp(rp.w, 0.0, 1.0));
            float crest = ring * fade * (0.58 + 0.42 * sin((d - radius) * crestFreq));
            float goldMix = clamp(uRippleGold[i], 0.0, 1.0);
            rippleHighlight += crest * (1.0 - goldMix);
            goldRippleHighlight += crest * goldMix;
          }
        }

        // Compute pool perimeter & shallow-step fade so rock rim, wooden steps & shoulders blend softly
        float wx = vWorldPos.x;
        float wz = vWorldPos.z;

        // 1. Outdoor organic superellipse mask (matches onsenWorld.ts)
        float ox = wx;
        float oz = wz + 9.6;
        float angle = atan(oz, ox);
        float wobble = 1.0 + 0.045 * sin(angle * 5.0) + 0.025 * cos(angle * 3.0);
        float dxNorm = max(abs(ox) / 13.6, 0.0001);
        float dzNorm = max(abs(oz) / 11.1, 0.0001);
        float outRatio = pow(pow(dxNorm, 2.4) + pow(dzNorm, 2.4), 1.0 / 2.4) / wobble;
        float outdoorEdge = smoothstep(1.06, 0.88, outRatio);
        float outdoorRimShallow = smoothstep(0.76, 1.0, outRatio);

        // 2. Indoor rectangular pool + portal throat
        float indoorX = smoothstep(5.75, 5.2, abs(wx));
        float indoorZ = smoothstep(10.35, 9.85, wz) * smoothstep(1.75, 2.3, wz);
        float indoorEdge = indoorX * indoorZ;
        float throatEdge = smoothstep(4.45, 3.9, abs(wx)) * smoothstep(2.4, 1.85, wz) * smoothstep(0.2, 0.85, wz);

        float poolEdge = clamp(max(outdoorEdge, max(indoorEdge, throatEdge)), 0.0, 1.0);

        // 3. Shallow wooden steps zones (indoor south ramp & east lakeside corridor ramp)
        float indoorSteps = smoothstep(3.4, 2.8, abs(wx)) * smoothstep(8.2, 10.1, wz);
        float eastSteps = smoothstep(11.6, 14.1, wx) * smoothstep(-6.7, -5.8, wz) * smoothstep(-2.3, -3.1, wz);
        float shallowMask = clamp(max(outdoorRimShallow * 0.65, max(indoorSteps * 0.88, eastSteps * 0.88)), 0.0, 1.0);

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 2.8);
        fresnel = clamp(fresnel * 0.82 + 0.1, 0.0, 1.0);

        // Mineral hot spring jade-turquoise gradient with gentler shallow tint & warm sunset reflection
        vec3 waterBase = mix(uDeepColor, uShallowColor, clamp(n1 * 0.45 + 0.24 + shallowMask * 0.45, 0.0, 1.0));
        waterBase += vec3(0.14, 0.22, 0.2) * caustic * (1.0 - shallowMask * 0.4);
        vec3 sunsetSky = mix(uSkyColor, uAfterglowColor, 0.28 * uDuskFactor);
        vec3 reflColor = mix(waterBase, sunsetSky * 0.88, fresnel * (0.76 + 0.06 * uDuskFactor));

        // Crisp sun/moon sparkle highlights (tangerine-amber trail at dusk)
        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(normal, halfVec), 0.0), 72.0) * (0.62 + 0.24 * uDuskFactor);
        vec3 specColor = mix(vec3(1.0, 0.95, 0.86), vec3(1.0, 0.72, 0.42), uDuskFactor);
        reflColor += specColor * spec;

        // Warm amber underwater, indoor hinoki glow & soft sunset afterglow reflection at dusk/night
        float indoorZone = smoothstep(3.8, 1.5, abs(wx)) * smoothstep(1.0, 4.0, wz);
        float rockEdgeGlow = smoothstep(6.0, 13.0, length(vWorldPos.xz - vec2(0.0, -9.5))) * 0.5;
        vec3 warmAmber = vec3(1.0, 0.70, 0.34);
        reflColor += warmAmber * uLanternGlow * (0.14 + indoorZone * 0.24 + rockEdgeGlow * 0.14);
        reflColor += uAfterglowColor * uDuskFactor * (0.04 + indoorZone * 0.05 + rockEdgeGlow * 0.06);

        // Soft mineral mist veil, white-jade ripple crest & golden beat concentric ripples
        float mistSheen = n2 * 0.18 + shallowMask * 0.12;
        vec3 mistTint = mix(vec3(0.90, 0.95, 0.94), vec3(1.0, 0.84, 0.70), uDuskFactor);
        reflColor = mix(reflColor, mistTint, mistSheen * 0.22);
        reflColor += mix(vec3(0.88, 0.96, 0.94), vec3(1.0, 0.86, 0.72), uDuskFactor * 0.7) * clamp(rippleHighlight * 0.48, 0.0, 0.48);
        reflColor += vec3(1.0, 0.84, 0.34) * clamp(goldRippleHighlight * 0.82, 0.0, 0.82);

        // Exponential squared fog matching scene.fog
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        vec3 finalColor = mix(reflColor, uFogColor, clamp(fogFactor, 0.0, 1.0));

        // Translucent mineral water: ~0.73 in deep pool, softening to ~0.42 at steps & 0 at shoreline
        float baseAlpha = mix(0.72, 0.42, shallowMask) + fresnel * 0.1;
        float finalAlpha = clamp(baseAlpha, 0.34, 0.82) * poolEdge;
        gl_FragColor = vec4(finalColor, finalAlpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geom, material);
  mesh.position.set(0, WATER_LEVEL, -5.5);
  mesh.renderOrder = 2;
  scene.add(mesh);

  let latestElapsed = 0;

  return {
    mesh,
    material,
    triggerRipple(x: number, z: number, strength = 1.0, isGold = false) {
      rippleArray[rippleCursor].set(x, z, latestElapsed, strength);
      rippleGoldArray[rippleCursor] = isGold ? 1.0 : 0.0;
      rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
    },
    update(
      elapsed: number,
      fogColor: THREE.Color,
      fogDensity: number,
      skyHorizon: THREE.Color,
      skyAfterglow: THREE.Color,
      lanternFactor: number,
      duskFactor: number,
      sunDir: THREE.Vector3,
    ) {
      latestElapsed = elapsed;
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uFogColor.value.copy(fogColor);
      material.uniforms.uFogDensity.value = fogDensity;
      material.uniforms.uSkyColor.value.copy(skyHorizon);
      material.uniforms.uAfterglowColor.value.copy(skyAfterglow);
      material.uniforms.uLanternGlow.value = lanternFactor;
      material.uniforms.uDuskFactor.value = duskFactor;
      material.uniforms.uSunDir.value.copy(sunDir);
    },
  };
}
