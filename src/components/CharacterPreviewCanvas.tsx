import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCw } from 'lucide-react';
import type { PlayerAppearance } from '../shared/protocol.ts';
import { createCharacterRig, type CharacterRig } from '../scene/characterModel.ts';

interface CharacterPreviewCanvasProps {
  appearance: PlayerAppearance;
  previewWading: boolean;
  onTogglePreviewWading: (wading: boolean) => void;
}

export function CharacterPreviewCanvas({
  appearance,
  previewWading,
  onTogglePreviewWading,
}: CharacterPreviewCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;
  const wadingRef = useRef(previewWading);
  wadingRef.current = previewWading;
  const [backView, setBackView] = useState(false);
  const targetYawOffsetRef = useRef(Math.PI - 0.34);

  useEffect(() => {
    targetYawOffsetRef.current = backView ? 0.34 : Math.PI - 0.34;
  }, [backView]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 240;
    const height = container.clientHeight || 260;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'low-power',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.2, 20);
    camera.position.set(0, 0.92, 2.38);
    camera.lookAt(0, 0.56, 0);

    const hemiLight = new THREE.HemisphereLight(0xfff4e0, 0x3b4856, 1.35);
    const keyLight = new THREE.DirectionalLight(0xffe9ca, 1.6);
    keyLight.position.set(1.6, 2.6, 2.4);
    const rimLight = new THREE.DirectionalLight(0xaad0e6, 0.75);
    rimLight.position.set(-1.8, 1.4, -2.0);
    scene.add(hemiLight, keyLight, rimLight);

    // Hinoki wooden stand (land) vs translucent hot-spring water disc (wading)
    const landStand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.48, 0.06, 28),
      new THREE.MeshToonMaterial({ color: 0xb98d5c }),
    );
    landStand.position.y = -0.03;
    scene.add(landStand);

    const waterDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, 0.02, 32),
      new THREE.MeshBasicMaterial({
        color: 0x76b8b6,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
      }),
    );
    // Align water disc with the exact pool waterline (local body Y = 0.52 when bodyPosY = +0.14)
    waterDisc.position.y = 0.52;
    waterDisc.visible = false;
    scene.add(waterDisc);

    const waterRing = new THREE.Mesh(
      new THREE.RingGeometry(0.19, 0.23, 32),
      new THREE.MeshBasicMaterial({
        color: 0xe6f6f5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    waterRing.rotation.x = -Math.PI / 2;
    waterRing.position.y = 0.532;
    waterRing.visible = false;
    scene.add(waterRing);

    let rig: CharacterRig | null = null;
    let rigKey = '';
    const ensureRig = () => {
      const app = appearanceRef.current;
      const key = `${app.gender}-${app.yukata}`;
      if (rig && rigKey === key) return rig;
      if (rig) scene.remove(rig.root);
      rigKey = key;
      rig = createCharacterRig(app, true, isSoftwareGl);
      scene.add(rig.root);
      return rig;
    };

    let dragging = false;
    let lastDragX = 0;
    let spinYaw = Math.PI - 0.34;
    let manualSpinOffset = 0;
    let disposed = false;
    let frameId = 0;
    let prevTime = performance.now();
    let elapsed = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastDragX = e.clientX;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastDragX;
      lastDragX = e.clientX;
      manualSpinOffset += dx * 0.014;
    };
    const onPointerUp = (e: PointerEvent) => {
      dragging = false;
      if (renderer.domElement.hasPointerCapture(e.pointerId)) {
        renderer.domElement.releasePointerCapture(e.pointerId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    const onResize = () => {
      const w = container.clientWidth || 240;
      const h = container.clientHeight || 260;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - prevTime) * 0.001, 0.05);
      prevTime = now;
      elapsed += dt;

      const activeRig = ensureRig();
      const isWading = wadingRef.current;

      landStand.visible = !isWading;
      waterDisc.visible = isWading;
      waterRing.visible = isWading;

      if (!dragging) {
        const target = targetYawOffsetRef.current + manualSpinOffset + Math.sin(elapsed * 0.75) * 0.22;
        spinYaw = THREE.MathUtils.damp(spinYaw, target, 7, dt);
      } else {
        spinYaw = targetYawOffsetRef.current + manualSpinOffset;
      }

      // Root stays at y = -0.14 when wading so bodyGroup (y = +0.14) cancels out, keeping waterDisc at y=0.52 exact
      activeRig.root.position.set(0, isWading ? -0.14 : 0, 0);
      activeRig.root.rotation.y = spinYaw;
      activeRig.updatePose({
        dt,
        elapsed,
        moving: false,
        isWading,
        isSitting: false,
        soakRest: false,
        isTipsy: false,
        towelOnHead: isWading,
        firstPerson: false,
      });

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 90);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="flex flex-col rounded-xl bg-[#10141b]/95 border border-[#e7dfd2]/15 p-2.5">
      <div className="relative w-full h-[210px] sm:h-[268px] rounded-lg overflow-hidden bg-gradient-to-b from-[#1a2230] to-[#12161e]">
        <div
          ref={mountRef}
          data-testid="character-preview-canvas"
          className="w-full h-full cursor-grab active:cursor-grabbing"
        />
        <button
          type="button"
          onClick={() => setBackView((b) => !b)}
          data-testid="preview-rotate-btn"
          aria-label={backView ? '切回正面预览' : '转身查看背面造型'}
          className="absolute top-2 right-2 flex items-center gap-1 px-2 py-1 rounded-md bg-[#16191f]/85 hover:bg-[#232934] border border-[#e7dfd2]/15 text-[11px] text-[#ded4c3] transition-colors cursor-pointer"
        >
          <RotateCw className="w-3 h-3 text-[#d9b882]" />
          <span>{backView ? '正面' : '看背面'}</span>
        </button>
        <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-[#10141b]/75 text-[10px] text-[#c7beb0] pointer-events-none">
          拖拽可 360° 旋转
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5 mt-2">
        <button
          type="button"
          data-testid="preview-mode-yukata"
          onClick={() => onTogglePreviewWading(false)}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
            !previewWading
              ? 'bg-[#2a323e] border-[#d9b882] text-[#f5efe4]'
              : 'bg-[#12161d] border-[#e7dfd2]/10 text-[#9c9487] hover:text-[#f3efe6]'
          }`}
        >
          岸上浴衣
        </button>
        <button
          type="button"
          data-testid="preview-mode-bath"
          onClick={() => onTogglePreviewWading(true)}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
            previewWading
              ? 'bg-[#244359] border-[#89c4eb]/60 text-[#e4f4ff]'
              : 'bg-[#12161d] border-[#e7dfd2]/10 text-[#9c9487] hover:text-[#f3efe6]'
          }`}
        >
          入水浴巾
        </button>
      </div>
    </div>
  );
}
