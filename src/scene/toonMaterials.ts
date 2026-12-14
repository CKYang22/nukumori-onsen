import * as THREE from 'three';

let sharedToonGradient: THREE.DataTexture | null = null;

/**
 * Soft 4-step watercolor storybook cel-shading gradient map.
 * Keeps shadows luminous and warm rather than harsh black.
 */
export function getStorybookToonGradient(): THREE.DataTexture {
  if (sharedToonGradient) return sharedToonGradient;
  // Soft stepped values for gentle illustrated falloff
  const data = new Uint8Array([
    172, 172, 172, 255,
    204, 204, 204, 255,
    232, 232, 232, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedToonGradient = tex;
  return tex;
}

const outlineMaterials = new Map<string, THREE.ShaderMaterial>();

/**
 * Returns a BackSide ink-outline ShaderMaterial that extrudes vertices smoothly along
 * vertex normals in world space, creating soft hand-drawn storybook linework around curved shapes.
 */
export function getInkOutlineMaterial(width = 0.018, colorHex = 0x2d2422): THREE.ShaderMaterial {
  const key = `${width.toFixed(4)}-${colorHex.toString(16)}`;
  let mat = outlineMaterials.get(key);
  if (mat) return mat;

  mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
    uniforms: {
      uWidth: { value: width },
      uColor: { value: new THREE.Color(colorHex) },
      uFogColor: { value: new THREE.Color(0xcbd5dc) },
      uFogDensity: { value: 0.0082 },
    },
    vertexShader: `
      uniform float uWidth;
      varying float vDist;
      void main() {
        vec3 displaced = position + normalize(normal) * uWidth;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vDist = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying float vDist;
      void main() {
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vDist * vDist);
        vec3 col = mix(uColor, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  outlineMaterials.set(key, mat);
  return mat;
}

export function syncOutlineFog(fogColor: THREE.Color, fogDensity: number): void {
  for (const mat of outlineMaterials.values()) {
    mat.uniforms.uFogColor.value.copy(fogColor);
    mat.uniforms.uFogDensity.value = fogDensity;
  }
}

export function attachInkOutline(
  mesh: THREE.Mesh,
  width = 0.018,
  colorHex = 0x2d2422,
): THREE.Mesh {
  const outline = new THREE.Mesh(mesh.geometry, getInkOutlineMaterial(width, colorHex));
  outline.name = 'ink-outline';
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return outline;
}
