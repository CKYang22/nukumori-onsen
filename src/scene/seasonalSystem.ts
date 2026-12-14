import * as THREE from 'three';
import type { Season } from '../shared/protocol.ts';
import { computeSkyAtmosphere } from '../world/onsenWorld.ts';
import { createSoftParticleTexture } from './textures.ts';

export interface SeasonalAtmosphereRig {
  skyUniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uAfterglowColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uDuskFactor: { value: number };
    uStarOpacity: { value: number };
    uTime: { value: number };
  };
  sunLight: THREE.DirectionalLight;
  duskRimLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fog: THREE.FogExp2;
  triggerPetalBurst: () => void;
  update: (dt: number, elapsed: number, hour: number, season: Season) => {
    fogColor: THREE.Color;
    fogDensity: number;
    skyHorizon: THREE.Color;
    skyAfterglow: THREE.Color;
    lanternFactor: number;
    duskFactor: number;
    sunDir: THREE.Vector3;
  };
}

export function createSeasonalAtmosphere(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
): SeasonalAtmosphereRig {
  const fog = new THREE.FogExp2(0xcbd5dc, 0.0082);
  scene.fog = fog;
  scene.background = new THREE.Color(0xcbd5dc);

  // Custom Sky Dome with Gradient + Sunset Afterglow Band + Sun/Moon Halo + Twinkling Stars
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x4c7fae) },
    uHorizonColor: { value: new THREE.Color(0xd9e1e6) },
    uAfterglowColor: { value: new THREE.Color(0xff5a33) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, -0.4).normalize() },
    uSunColor: { value: new THREE.Color(0xfff2dc) },
    uDuskFactor: { value: 0.0 },
    uStarOpacity: { value: 0.0 },
    uTime: { value: 0.0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uAfterglowColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uDuskFactor;
      uniform float uStarOpacity;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 dir = normalize(vDir);
        vec3 sunD = normalize(uSunDir);
        float h = clamp(dir.y, 0.0, 1.0);
        float skyMix = mix(pow(h, 0.50), smoothstep(0.04, 0.62, h), uDuskFactor);
        vec3 col = mix(uHorizonColor, uTopColor, skyMix);

        // Layered apricot-tangerine sunset afterglow hugging the valley horizon at dusk
        if (uDuskFactor > 0.01) {
          vec2 horizDir = normalize(vec2(dir.x, dir.z) + vec2(0.0001));
          vec2 horizSun = normalize(vec2(sunD.x, sunD.z) + vec2(0.0001));
          float sunAzimuthMix = pow(max(dot(horizDir, horizSun), 0.0), 1.8);
          float ribbon = exp(-h * 7.6) * (0.42 + 0.58 * sunAzimuthMix);
          col = mix(col, uAfterglowColor, clamp(ribbon * 0.52 * uDuskFactor, 0.0, 0.65));
        }

        // Sun / Moon disc & warm sunset atmospheric corona
        float sunAmt = max(dot(dir, sunD), 0.0);
        col += uAfterglowColor * pow(sunAmt, 4.5) * 0.24 * uDuskFactor;
        col += uSunColor * pow(sunAmt, 14.0) * (0.35 + 0.12 * uDuskFactor);
        col += uSunColor * pow(sunAmt, 6.0) * 0.14 * uStarOpacity;
        col += uSunColor * smoothstep(0.996, 0.9992, sunAmt) * 0.95;

        // Subtle starfield & valley night mist glow when night falls
        if (uStarOpacity > 0.02 && dir.y > 0.08) {
          vec3 grid = floor(dir * 140.0);
          float star = step(0.994, hash(grid));
          float twinkle = 0.6 + 0.4 * sin(uTime * 2.4 + hash(grid) * 40.0);
          col += vec3(0.92, 0.95, 1.0) * star * twinkle * uStarOpacity * smoothstep(0.08, 0.4, dir.y);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(140, 24, 16), skyMat);
  scene.add(skyDome);

  // Key Directional Light (Sun / Moon) + Cool Hemisphere Fill + Low Dusk Silhouette Rim Light
  const hemiLight = new THREE.HemisphereLight(0xaed0ea, 0x575b4c, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff2dc, 1.75);
  sunLight.position.set(22, 36, -12);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 110;
  sunLight.shadow.camera.left = -38;
  sunLight.shadow.camera.right = 38;
  sunLight.shadow.camera.top = 38;
  sunLight.shadow.camera.bottom = -38;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.06;
  scene.add(sunLight);

  const duskRimLight = new THREE.DirectionalLight(0xff7840, 0.0);
  duskRimLight.position.set(-28, 7.5, -24);
  duskRimLight.castShadow = false;
  scene.add(duskRimLight);

  // =========================================================================
  // POOLED SEASONAL PARTICLES (Petals / Fireflies / Maple Leaves / Snow)
  // =========================================================================
  const PARTICLE_COUNT = 260;
  const pGeom = new THREE.PlaneGeometry(0.18, 0.12);
  const pMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const particleMesh = new THREE.InstancedMesh(pGeom, pMat, PARTICLE_COUNT);
  particleMesh.frustumCulled = false;

  interface ParticleState {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
    rz: number;
    phase: number;
  }

  const particles: ParticleState[] = Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
    x: ((i * 7.3) % 56) - 28,
    y: 0.4 + ((i * 3.1) % 14),
    z: ((i * 11.7) % 72) - 40,
    vx: (Math.sin(i) * 0.4),
    vy: -(0.6 + (i % 5) * 0.18),
    vz: (Math.cos(i) * 0.4),
    rx: i * 0.5,
    ry: i * 0.9,
    rz: i * 0.3,
    phase: i * 0.7,
  }));

  // Steam Vapor Pool hovering over the hot spring pools
  const STEAM_COUNT = 85;
  const steamGeo = new THREE.BufferGeometry();
  const steamPos = new Float32Array(STEAM_COUNT * 3);
  const steamPhases = new Float32Array(STEAM_COUNT);
  for (let i = 0; i < STEAM_COUNT; i++) {
    steamPos[i * 3] = ((i * 4.7) % 24) - 12;
    steamPos[i * 3 + 1] = 0.25 + (i % 6) * 0.28;
    steamPos[i * 3 + 2] = -19 + ((i * 5.3) % 28);
    steamPhases[i] = i * 0.6;
  }
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  const steamMat = new THREE.PointsMaterial({
    map: createSoftParticleTexture(),
    color: 0xf4f8fa,
    size: 2.8,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const steamPoints = new THREE.Points(steamGeo, steamMat);
  steamPoints.renderOrder = 3;

  scene.add(particleMesh);
  scene.add(steamPoints);

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const horizonColor = new THREE.Color();
  const afterglowColor = new THREE.Color();
  const fogColor = new THREE.Color();
  const steamDayColor = new THREE.Color(0xf4f8fa);
  const steamDuskColor = new THREE.Color(0xffc9ab);
  const sunDir = new THREE.Vector3();
  let burstBoost = 0;

  return {
    skyUniforms,
    sunLight,
    duskRimLight,
    hemiLight,
    fog,
    triggerPetalBurst() {
      burstBoost = 1.0;
    },
    update(dt, elapsed, hour, season) {
      const clampedDt = Math.min(dt, 0.05);
      const atmo = computeSkyAtmosphere(hour, season);

      // Sky & Fog interpolation
      skyUniforms.uTopColor.value.setHex(atmo.skyTopHex);
      skyUniforms.uHorizonColor.value.setHex(atmo.skyHorizonHex);
      skyUniforms.uAfterglowColor.value.setHex(atmo.skyAfterglowHex);
      skyUniforms.uSunColor.value.setHex(atmo.sunColorHex);
      skyUniforms.uDuskFactor.value = atmo.duskFactor;
      skyUniforms.uStarOpacity.value = atmo.starOpacity;
      skyUniforms.uTime.value = elapsed;

      sunDir.set(
        Math.sin(atmo.sunAzimuth) * Math.cos(atmo.sunAltitude),
        Math.sin(atmo.sunAltitude),
        -Math.cos(atmo.sunAzimuth) * Math.cos(atmo.sunAltitude),
      ).normalize();
      skyUniforms.uSunDir.value.copy(sunDir);

      sunLight.position.copy(sunDir).multiplyScalar(48);
      sunLight.color.setHex(atmo.sunColorHex);
      sunLight.intensity = atmo.sunIntensity;

      duskRimLight.intensity = atmo.duskFactor * 0.62;
      duskRimLight.color.setHex(atmo.sunColorHex);

      hemiLight.color.setHex(atmo.hemiSkyHex);
      hemiLight.groundColor.setHex(atmo.hemiGroundHex);
      hemiLight.intensity = atmo.hemiIntensity;

      fogColor.setHex(atmo.fogHex);
      horizonColor.setHex(atmo.skyHorizonHex);
      afterglowColor.setHex(atmo.skyAfterglowHex);
      fog.color.copy(fogColor);
      fog.density = atmo.fogDensity;
      (scene.background as THREE.Color).copy(fogColor);

      // Update Seasonal Particles
      burstBoost = Math.max(0, burstBoost - clampedDt * 0.25);
      const isNight = atmo.lanternFactor > 0.4;

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        if (season === 'summer') {
          // Summer Fireflies dance softly at dusk/night, hide high in daylight
          const active = isNight || i < 30;
          if (!active) {
            dummy.position.set(0, -50, 0);
            dummy.scale.setScalar(0.001);
            dummy.updateMatrix();
            particleMesh.setMatrixAt(i, dummy.matrix);
            continue;
          }
          p.x += Math.sin(elapsed * 0.9 + p.phase) * clampedDt * 0.55;
          p.y = 0.65 + (i % 5) * 0.45 + Math.sin(elapsed * 1.6 + p.phase) * 0.35;
          p.z += Math.cos(elapsed * 0.8 + p.phase) * clampedDt * 0.55;
          const pulse = 0.45 + 0.55 * Math.sin(elapsed * 3.2 + p.phase);
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, elapsed, 0);
          dummy.scale.setScalar(0.45 * pulse);
          dummy.updateMatrix();
          particleMesh.setMatrixAt(i, dummy.matrix);
          cTmp.setHex(0xd4f558);
          particleMesh.setColorAt(i, cTmp);
        } else {
          // Falling Sakura Petals (Spring), Maple Leaves (Autumn), or Snowflakes (Winter)
          const fallRate = season === 'winter' ? 1.55 : 0.72;
          const sway = season === 'winter' ? 0.55 : 0.95;
          p.x += (Math.sin(elapsed * 1.1 + p.phase) * sway + 0.25) * clampedDt;
          p.y -= (Math.abs(p.vy) * fallRate + burstBoost * 0.7) * clampedDt;
          p.z += Math.cos(elapsed * 0.9 + p.phase) * 0.45 * clampedDt;
          p.rx += clampedDt * 1.5;
          p.ry += clampedDt * 1.8;

          if (p.y < 0.05) {
            p.y = 11.5 + (i % 4) * 1.5;
            p.x = ((i * 7.3 + elapsed * 2.1) % 52) - 26;
            p.z = ((i * 11.7 + elapsed * 1.3) % 68) - 38;
          }

          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(p.rx, p.ry, p.rz);
          const sc = season === 'autumn' ? 1.35 : season === 'winter' ? 0.85 : 1.05;
          dummy.scale.setScalar(sc);
          dummy.updateMatrix();
          particleMesh.setMatrixAt(i, dummy.matrix);

          if (season === 'spring') {
            cTmp.setHex(i % 3 === 0 ? 0xfad2df : 0xf4abc4);
          } else if (season === 'autumn') {
            cTmp.setHex(i % 3 === 0 ? 0xd94b27 : i % 3 === 1 ? 0xe88d2a : 0xa82e24);
          } else {
            cTmp.setHex(0xf4f8fc);
          }
          particleMesh.setColorAt(i, cTmp);
        }
      }
      particleMesh.instanceMatrix.needsUpdate = true;
      if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;

      // Update Hot Spring Surface Steam (warm peach-apricot glow during dusk, boosted in Winter)
      steamMat.color.copy(steamDayColor).lerp(steamDuskColor, atmo.duskFactor * 0.85);
      steamMat.opacity = season === 'winter' ? 0.42 : atmo.duskFactor > 0.35 ? 0.28 : isNight ? 0.28 : 0.18;
      steamMat.size = season === 'winter' ? 3.4 : 2.6;
      const posArr = steamGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < STEAM_COUNT; i++) {
        posArr[i * 3 + 1] += clampedDt * (season === 'winter' ? 0.42 : 0.25);
        posArr[i * 3] += Math.sin(elapsed * 0.6 + steamPhases[i]) * clampedDt * 0.18;
        if (posArr[i * 3 + 1] > 2.3) {
          posArr[i * 3 + 1] = 0.15;
        }
      }
      steamGeo.attributes.position.needsUpdate = true;

      return {
        fogColor,
        fogDensity: fog.density,
        skyHorizon: horizonColor,
        skyAfterglow: afterglowColor,
        lanternFactor: atmo.lanternFactor,
        duskFactor: atmo.duskFactor,
        sunDir,
      };
    },
  };
}
