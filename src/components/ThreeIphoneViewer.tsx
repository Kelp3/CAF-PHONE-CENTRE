import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { CameraLayout, FrameMaterial, NotchStyle } from '../types';
import { ChevronDown, ChevronUp, RotateCw } from 'lucide-react';

export interface ThreeIphoneViewerProps {
  modelName: string;
  finishHex: string;
  cameraLayout: CameraLayout;
  frameMaterial: FrameMaterial;
  notchStyle: NotchStyle;
  compact?: boolean;
  fallbackImage?: string;
}

type CameraPreset = 'showcase' | 'front' | 'camera' | 'side';

const _vec3 = new THREE.Vector3();
const _targetPos = new THREE.Vector3();

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

function createScreenTexture(modelName: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 1024);
    grad.addColorStop(0, '#040916');
    grad.addColorStop(0.45, '#0B1D42');
    grad.addColorStop(0.75, '#1D4ED8');
    grad.addColorStop(1, '#050811');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 1024);

    // Subtle electric blue radial bloom
    const glow = ctx.createRadialGradient(256, 460, 20, 256, 460, 320);
    glow.addColorStop(0, 'rgba(96, 165, 250, 0.55)');
    glow.addColorStop(0.5, 'rgba(37, 99, 235, 0.22)');
    glow.addColorStop(1, 'rgba(5, 8, 17, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 512, 1024);

    // Abstract metallic ribbons
    ctx.strokeStyle = 'rgba(191, 219, 254, 0.22)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(256, 520, 120 + i * 28, 220 + i * 32, Math.PI / 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Lockscreen time
    ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
    ctx.font = '600 108px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('9:41', 256, 220);

    ctx.fillStyle = 'rgba(203, 213, 225, 0.8)';
    ctx.font = '500 22px sans-serif';
    ctx.fillText('CAF HUB CENTRE · NAIROBI', 256, 265);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
    ctx.font = '500 20px sans-serif';
    ctx.fillText(modelName.toUpperCase(), 256, 910);

    // Home indicator bar
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.roundRect(176, 976, 160, 8, 4);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    grad.addColorStop(0, 'rgba(37, 99, 235, 0.36)');
    grad.addColorStop(0.55, 'rgba(10, 15, 28, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const ThreeIphoneViewer: React.FC<ThreeIphoneViewerProps> = ({
  modelName,
  finishHex,
  cameraLayout,
  frameMaterial,
  notchStyle,
  compact = false,
  fallbackImage,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<CameraPreset>('showcase');
  const [autoRotate, setAutoRotate] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  const presetRef = useRef<CameraPreset>('showcase');
  const autoRotateRef = useRef(true);
  const transitionActiveRef = useRef(false);

  useEffect(() => {
    presetRef.current = preset;
    transitionActiveRef.current = true;
  }, [preset]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06080d);
    scene.fog = new THREE.FogExp2(0x06080d, 0.065);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(1.65, 0.45, 3.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // 3-Point Studio Lighting + Electric Blue Rim
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
    keyLight.position.set(3.2, 4.5, 4.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0x2f7dff, 5.5, 12, 2);
    rimLight.position.set(-2.4, 1.4, -2.5);
    scene.add(rimLight);

    const silverFill = new THREE.DirectionalLight(0xcbd5e1, 1.1);
    silverFill.position.set(-3.5, -1.0, 2.5);
    scene.add(silverFill);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xe2e8f0, 3.2, 2.6, 4.2);
      softbox.position.set(2.4, 1.8, 2.2);
      softbox.lookAt(0, 0, 0);
      scene.add(softbox);
    }

    // Build Composite Procedural iPhone Group
    const phoneGroup = new THREE.Group();
    scene.add(phoneGroup);

    const bodyW = 0.92;
    const bodyH = 1.92;
    const bodyD = 0.1;
    const cornerR = 0.15;

    const disposables: Array<{ dispose: () => void }> = [];

    const frameColor = new THREE.Color(finishHex || '#A8A39B');
    const isTitanium = frameMaterial === 'titanium';
    const isSteel = frameMaterial === 'steel';

    const frameMat = new THREE.MeshPhysicalMaterial({
      color: frameColor,
      metalness: isTitanium ? 0.92 : isSteel ? 0.98 : 0.85,
      roughness: isTitanium ? 0.24 : isSteel ? 0.1 : 0.28,
      anisotropy: isTitanium ? 0.75 : 0.2,
      clearcoat: isSteel ? 0.8 : 0.15,
    });
    disposables.push(frameMat);

    // 1. Primary Chassis Extrude
    const chassisShape = createRoundedRectShape(bodyW, bodyH, cornerR);
    const chassisGeo = new THREE.ExtrudeGeometry(chassisShape, {
      depth: bodyD,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 4,
      curveSegments: 24,
    });
    chassisGeo.center();
    disposables.push(chassisGeo);
    const chassisMesh = new THREE.Mesh(chassisGeo, frameMat);
    chassisMesh.castShadow = !isSoftwareGl;
    chassisMesh.receiveShadow = !isSoftwareGl;
    phoneGroup.add(chassisMesh);

    // 2. Rear Matte/Gloss Glass Back Plate
    const backShape = createRoundedRectShape(bodyW - 0.03, bodyH - 0.03, cornerR - 0.015);
    const backGeo = new THREE.ShapeGeometry(backShape, 20);
    disposables.push(backGeo);
    const backGlassMat = new THREE.MeshPhysicalMaterial({
      color: frameColor.clone().multiplyScalar(0.88),
      metalness: 0.12,
      roughness: isTitanium || isSteel ? 0.38 : 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: isTitanium ? 0.35 : 0.08,
    });
    disposables.push(backGlassMat);
    const backPlate = new THREE.Mesh(backGeo, backGlassMat);
    backPlate.rotation.y = Math.PI;
    backPlate.position.z = -(bodyD / 2 + 0.013);
    phoneGroup.add(backPlate);

    // 3. Front Bezel & Super Retina XDR Display
    const bezelGeo = new THREE.ShapeGeometry(
      createRoundedRectShape(bodyW - 0.025, bodyH - 0.025, cornerR - 0.012),
      20
    );
    const bezelMat = new THREE.MeshPhysicalMaterial({
      color: 0x050608,
      metalness: 0.1,
      roughness: 0.06,
      clearcoat: 1.0,
    });
    disposables.push(bezelGeo, bezelMat);
    const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
    bezelMesh.position.z = bodyD / 2 + 0.013;
    phoneGroup.add(bezelMesh);

    const screenTex = createScreenTexture(modelName);
    screenTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    disposables.push(screenTex);
    const screenGeo = new THREE.PlaneGeometry(bodyW - 0.085, bodyH - 0.085);
    const screenMat = new THREE.MeshStandardMaterial({
      map: screenTex,
      emissive: new THREE.Color(0x1e3a8a),
      emissiveMap: screenTex,
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.05,
    });
    disposables.push(screenGeo, screenMat);
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.z = bodyD / 2 + 0.0145;
    phoneGroup.add(screenMesh);

    // 4. Dynamic Island or Notch
    const islandGeo =
      notchStyle === 'dynamic-island'
        ? new THREE.CapsuleGeometry(0.022, 0.14, 8, 12)
        : new THREE.BoxGeometry(0.24, 0.05, 0.01);
    const islandMat = new THREE.MeshBasicMaterial({ color: 0x020305 });
    disposables.push(islandGeo, islandMat);
    const islandMesh = new THREE.Mesh(islandGeo, islandMat);
    if (notchStyle === 'dynamic-island') {
      islandMesh.rotation.z = Math.PI / 2;
      islandMesh.position.set(0, bodyH / 2 - 0.11, bodyD / 2 + 0.0155);
    } else {
      islandMesh.position.set(0, bodyH / 2 - 0.065, bodyD / 2 + 0.0155);
    }
    phoneGroup.add(islandMesh);

    // 5. Camera Plateau & Authentic Lens Geometry
    const islandSize = cameraLayout === 'triple-pro' ? 0.39 : 0.34;
    const camBumpShape = createRoundedRectShape(islandSize, islandSize, 0.085);
    const camBumpGeo = new THREE.ExtrudeGeometry(camBumpShape, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 3,
      curveSegments: 16,
    });
    camBumpGeo.center();
    const camBumpMat = new THREE.MeshPhysicalMaterial({
      color: frameColor.clone().multiplyScalar(0.82),
      metalness: 0.25,
      roughness: 0.22,
      clearcoat: 0.9,
    });
    disposables.push(camBumpGeo, camBumpMat);
    const camBump = new THREE.Mesh(camBumpGeo, camBumpMat);
    camBump.rotation.y = Math.PI;
    camBump.position.set(
      bodyW / 2 - islandSize / 2 - 0.065,
      bodyH / 2 - islandSize / 2 - 0.065,
      -(bodyD / 2 + 0.024)
    );
    phoneGroup.add(camBump);

    const lensOuterGeo = new THREE.CylinderGeometry(0.068, 0.072, 0.024, 28);
    const lensGlassGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.027, 24);
    const lensOpticMat = new THREE.MeshPhysicalMaterial({
      color: 0x050914,
      metalness: 0.15,
      roughness: 0.05,
      clearcoat: 1.0,
      ior: 1.77,
    });
    const flashGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.012, 16);
    const flashMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    const lidarMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.1 });
    disposables.push(lensOuterGeo, lensGlassGeo, lensOpticMat, flashGeo, flashMat, lidarMat);

    const addLens = (lx: number, ly: number) => {
      const ring = new THREE.Mesh(lensOuterGeo, frameMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(lx, ly, -(bodyD / 2 + 0.042));
      phoneGroup.add(ring);

      const glass = new THREE.Mesh(lensGlassGeo, lensOpticMat);
      glass.rotation.x = Math.PI / 2;
      glass.position.set(lx, ly, -(bodyD / 2 + 0.043));
      phoneGroup.add(glass);
    };

    const cx = camBump.position.x;
    const cy = camBump.position.y;
    if (cameraLayout === 'triple-pro') {
      addLens(cx + 0.09, cy + 0.09);
      addLens(cx + 0.09, cy - 0.09);
      addLens(cx - 0.09, cy);
      const flash = new THREE.Mesh(flashGeo, flashMat);
      flash.rotation.x = Math.PI / 2;
      flash.position.set(cx - 0.09, cy + 0.11, -(bodyD / 2 + 0.038));
      phoneGroup.add(flash);
      const lidar = new THREE.Mesh(flashGeo, lidarMat);
      lidar.rotation.x = Math.PI / 2;
      lidar.position.set(cx - 0.09, cy - 0.11, -(bodyD / 2 + 0.038));
      phoneGroup.add(lidar);
    } else if (cameraLayout === 'dual-vertical') {
      addLens(cx + 0.065, cy + 0.085);
      addLens(cx + 0.065, cy - 0.085);
      const flash = new THREE.Mesh(flashGeo, flashMat);
      flash.rotation.x = Math.PI / 2;
      flash.position.set(cx - 0.075, cy, -(bodyD / 2 + 0.038));
      phoneGroup.add(flash);
    } else if (cameraLayout === 'dual-diagonal') {
      addLens(cx + 0.08, cy + 0.08);
      addLens(cx - 0.08, cy - 0.08);
      const flash = new THREE.Mesh(flashGeo, flashMat);
      flash.rotation.x = Math.PI / 2;
      flash.position.set(cx - 0.08, cy + 0.08, -(bodyD / 2 + 0.038));
      phoneGroup.add(flash);
    } else {
      addLens(cx + 0.04, cy + 0.04);
      const flash = new THREE.Mesh(flashGeo, flashMat);
      flash.rotation.x = Math.PI / 2;
      flash.position.set(cx - 0.075, cy + 0.04, -(bodyD / 2 + 0.038));
      phoneGroup.add(flash);
    }

    // 6. Side Hardware Buttons (Power + Volume)
    const sideBtnGeo = new THREE.BoxGeometry(0.016, 0.16, 0.036);
    const volBtnGeo = new THREE.BoxGeometry(0.016, 0.11, 0.034);
    disposables.push(sideBtnGeo, volBtnGeo);
    const powerBtn = new THREE.Mesh(sideBtnGeo, frameMat);
    powerBtn.position.set(bodyW / 2 + 0.011, 0.18, 0);
    phoneGroup.add(powerBtn);

    const volUp = new THREE.Mesh(volBtnGeo, frameMat);
    volUp.position.set(-(bodyW / 2 + 0.011), 0.25, 0);
    phoneGroup.add(volUp);

    const volDown = new THREE.Mesh(volBtnGeo, frameMat);
    volDown.position.set(-(bodyW / 2 + 0.011), 0.08, 0);
    phoneGroup.add(volDown);

    // 7. Grounding Pedestal Glow Plane
    const shadowTex = createContactShadowTexture();
    const shadowPlaneGeo = new THREE.PlaneGeometry(2.6, 2.6);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    });
    disposables.push(shadowTex, shadowPlaneGeo, shadowPlaneMat);
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.25;
    scene.add(shadowPlane);

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.0;
    controls.maxDistance = 5.5;
    controls.target.set(0, 0, 0);

    controls.addEventListener('start', () => {
      transitionActiveRef.current = false;
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      if (!prefersReducedMotion) {
        phoneGroup.position.y = Math.sin(elapsed * 1.4) * 0.045;
        if (autoRotateRef.current && !transitionActiveRef.current) {
          phoneGroup.rotation.y += delta * 0.42;
        }
      }

      if (transitionActiveRef.current) {
        const p = presetRef.current;
        if (p === 'showcase') _targetPos.set(1.65, 0.45, 3.6);
        else if (p === 'front') _targetPos.set(0, 0.08, 3.4);
        else if (p === 'camera') _targetPos.set(-0.9, 0.65, -2.55);
        else _targetPos.set(2.9, 0.15, 0.4);

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 5, delta);
        phoneGroup.rotation.y = THREE.MathUtils.damp(phoneGroup.rotation.y, 0, 6, delta);

        if (_vec3.copy(camera.position).distanceTo(_targetPos) < 0.02) {
          transitionActiveRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      envTex.dispose();
      renderer.dispose();
    };
  }, [modelName, finishHex, cameraLayout, frameMaterial, notchStyle]);

  return (
    <div
      className={`relative w-full ${
        compact ? 'h-[380px] sm:h-[440px]' : 'h-[480px] lg:h-[600px]'
      } rounded-2xl overflow-hidden border border-white/10 bg-[#06080D]`}
    >
      {contextLost && fallbackImage ? (
        <img
          src={fallbackImage}
          alt={modelName}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : (
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      )}

      {/* Top-Left Minimal Spec Label */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-2 rounded-lg bg-black/75 border border-white/10 px-3 py-1.5 text-xs text-slate-200">
        <span className="font-medium text-white">{modelName}</span>
        <span aria-hidden="true" className="text-slate-500">·</span>
        <span className="text-slate-400">Drag to rotate 360°</span>
      </div>

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion, no backdrop-filter over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 w-[min(92%,520px)] flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="mb-1.5 inline-flex items-center gap-1.5 rounded-md bg-[#0D111A]/95 border border-white/10 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'Hide Controls' : 'Show 3D Controls'}
        </button>

        {dockOpen && (
          <div className="w-full flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0B0F18]/95 border border-white/12 px-3 py-2 shadow-2xl">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'showcase', label: 'Hero' },
                  { id: 'front', label: 'Display' },
                  { id: 'camera', label: 'Cameras' },
                  { id: 'side', label: 'Profile' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPreset(item.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    preset === item.id
                      ? 'bg-[#2F7DFF] text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                autoRotate
                  ? 'bg-white/12 text-white border border-white/15'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <RotateCw className="w-3.5 h-3.5" />
              {autoRotate ? 'Spinning' : 'Paused'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
