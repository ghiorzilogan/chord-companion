import * as THREE from 'three';
import { playKickflip } from './foley.js';

const SAND_COLOR = 0xcdb183;
const CREAM = 0xf2e9d6;
const BRASS = 0xc9a24a;
const DARK = 0x1c1712;
const WOOD = 0x8a5a2b;
const WOOD_DARK = 0x4a2f18;

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}
function easeOutExpo(t) {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}
function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function skyGradientTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#24415f');
  grad.addColorStop(0.32, '#6d7fa3');
  grad.addColorStop(0.56, '#e08a5b');
  grad.addColorStop(0.76, '#f6c488');
  grad.addColorStop(1, '#fbe7c4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A little stylized MIDI keyboard — reused at hero scale (background prop) and
 *  pick scale (the "Piano" option), so the intro ties visually into the real
 *  hardware panel the app already shows. */
function buildMiniKeyboard({ keyCount = 7, width = 1 } = {}) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.55, metalness: 0.05 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, width * 0.22, width * 0.42), bodyMat);
  body.position.y = width * 0.11;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const screenMat = new THREE.MeshStandardMaterial({
    color: DARK,
    roughness: 0.3,
    metalness: 0.2,
    emissive: 0x0b1a10,
    emissiveIntensity: 0.4,
  });
  const screen = new THREE.Mesh(new THREE.BoxGeometry(width * 0.4, width * 0.03, width * 0.18), screenMat);
  screen.position.set(-width * 0.05, width * 0.225, -width * 0.05);
  group.add(screen);

  const trimMat = new THREE.MeshStandardMaterial({ color: BRASS, roughness: 0.3, metalness: 0.7 });
  const trim = new THREE.Mesh(new THREE.BoxGeometry(width * 0.9, width * 0.012, width * 0.012), trimMat);
  trim.position.set(0, width * 0.225, width * 0.19);
  group.add(trim);

  const keyW = (width * 0.82) / keyCount;
  for (let i = 0; i < keyCount; i++) {
    const isBlack = i % 2 === 1 && i % 7 !== 0;
    const keyMat = new THREE.MeshStandardMaterial({ color: isBlack ? 0x1a1a1a : 0xfbf7ec, roughness: 0.4 });
    const key = new THREE.Mesh(new THREE.BoxGeometry(keyW * 0.86, width * 0.025, width * 0.16), keyMat);
    key.position.set(-width * 0.41 + keyW * (i + 0.5), width * 0.235, width * 0.16);
    key.castShadow = true;
    group.add(key);
  }
  return group;
}

/** A toy-guitar figurine: a real figure-8 body outline (extruded, not a blob),
 *  a soundhole ring, a long thin neck + headstock, and a couple of strings. */
function buildGuitarPick(width = 1) {
  const group = new THREE.Group();
  const thickness = width * 0.16;

  const outline = new THREE.Shape();
  outline.moveTo(0, 0.72);
  outline.bezierCurveTo(0.52, 0.7, 0.58, 0.32, 0.36, 0.06);
  outline.bezierCurveTo(0.6, -0.04, 0.58, -0.56, 0, -0.72);
  outline.bezierCurveTo(-0.58, -0.56, -0.6, -0.04, -0.36, 0.06);
  outline.bezierCurveTo(-0.58, 0.32, -0.52, 0.7, 0, 0.72);

  const bodyGeo = new THREE.ExtrudeGeometry(outline, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.15,
    bevelSize: thickness * 0.1,
    bevelSegments: 2,
    curveSegments: 16,
  });
  bodyGeo.scale(width * 0.52, width * 0.52, 1);
  bodyGeo.rotateX(-Math.PI / 2);
  bodyGeo.translate(0, thickness / 2, 0);
  const bodyMat = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.45, metalness: 0.08 });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // the body's upper lobe (outline y > 0, now +Z after rotation) is the wide
  // bout; the lower lobe (now -Z) is where the neck attaches.
  const holeMat = new THREE.MeshStandardMaterial({ color: 0x1a1008, roughness: 0.6 });
  const hole = new THREE.Mesh(new THREE.CircleGeometry(width * 0.1, 24), holeMat);
  hole.rotation.x = -Math.PI / 2;
  hole.position.set(0, thickness + 0.002, width * 0.1);
  group.add(hole);

  const ringMat = new THREE.MeshStandardMaterial({ color: WOOD_DARK, roughness: 0.6 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(width * 0.1, width * 0.118, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, thickness + 0.0015, width * 0.1);
  group.add(ring);

  const neckMat = new THREE.MeshStandardMaterial({ color: 0x3b2718, roughness: 0.5 });
  const neck = new THREE.Mesh(new THREE.BoxGeometry(width * 0.09, thickness * 0.7, width * 0.68), neckMat);
  neck.position.set(0, thickness * 0.55, -width * 0.72);
  neck.castShadow = true;
  group.add(neck);

  const headMat = new THREE.MeshStandardMaterial({ color: 0x2a1a0f, roughness: 0.5 });
  const head = new THREE.Mesh(new THREE.BoxGeometry(width * 0.16, thickness * 0.5, width * 0.12), headMat);
  head.position.set(0, thickness * 0.5, -width * 1.1);
  group.add(head);

  const stringMat = new THREE.MeshStandardMaterial({ color: 0xdcd3bd, metalness: 0.6, roughness: 0.3 });
  for (const dx of [-width * 0.022, width * 0.022]) {
    const str = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.003, width * 0.003, width * 0.85, 6), stringMat);
    str.rotation.x = Math.PI / 2;
    str.position.set(dx, thickness + 0.004, -width * 0.38);
    group.add(str);
  }

  return group;
}

/**
 * A close-up, cinematic instrument picker: a hero keyboard prop and two
 * clickable figurines sitting in sand at sunset. Clicking one plays a
 * spin/flip "kickflip" animation with synthesized foley, pushes the camera
 * in close, then hands off to `onPick(mode)`.
 */
export class IntroScene {
  constructor(container, { onPick }) {
    this.container = container;
    this.onPick = onPick;
    this.picked = null;
    this._hovered = null;
    this._disposed = false;
    this._build();
    this._bindEvents();
    this._loop();
  }

  _build() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const portrait = w / h < 0.9;
    this._spread = portrait ? 0.4 : 0.75;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = skyGradientTexture();
    this.scene.fog = new THREE.Fog(0xf6c488, 6, 16);

    // A tall/narrow viewport gives a much tighter horizontal frustum at a given
    // vertical FOV, so the side-by-side picks would fall out of frame — widen
    // the FOV and pull the resting camera back a bit to compensate.
    this.camera = new THREE.PerspectiveCamera(portrait ? 58 : 42, w / h, 0.1, 60);
    this._introCamStart = new THREE.Vector3(0, 0.55, 1.5);
    this._introLookStart = new THREE.Vector3(0, 0.35, -0.6);
    this._restCamPos = new THREE.Vector3(0, portrait ? 1.35 : 1.15, portrait ? 3.2 : 2.6);
    this._restCamLook = new THREE.Vector3(0, 0.2, -0.3);
    this.camera.position.copy(this._introCamStart);
    this.camera.lookAt(this._introLookStart);
    this._introStart = performance.now();
    this._introDuration = 1300;

    const hemi = new THREE.HemisphereLight(0xfff1d8, 0x9c8156, 0.9);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffd9a0, 1.2);
    sun.position.set(-3, 4, 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -3;
    sun.shadow.camera.right = 3;
    sun.shadow.camera.top = 3;
    sun.shadow.camera.bottom = -3;
    this.scene.add(sun);

    const groundGeo = new THREE.PlaneGeometry(30, 30, 60, 60);
    const posAttr = groundGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const bump = Math.sin(x * 1.3) * 0.03 + Math.cos(y * 1.7) * 0.025 + (Math.random() - 0.5) * 0.01;
      posAttr.setZ(i, bump);
    }
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ color: SAND_COLOR, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this.hero = buildMiniKeyboard({ keyCount: 10, width: 1.5 });
    this.hero.position.set(0, 0, -0.9);
    this.hero.rotation.y = 0.15;
    this.scene.add(this.hero);

    this.pianoPick = buildMiniKeyboard({ keyCount: 7, width: 0.55 });
    this.pianoPick.position.set(-this._spread, 0, 0.55);
    this.pianoPick.rotation.y = 0.35;
    this.scene.add(this.pianoPick);

    this.guitarPick = buildGuitarPick(0.7);
    this.guitarPick.position.set(this._spread, 0, 0.55);
    this.guitarPick.rotation.y = -1.15;
    this.scene.add(this.guitarPick);

    this.pianoPick.userData.mode = 'midi';
    this.guitarPick.userData.mode = 'guitar';
    for (const p of [this.pianoPick, this.guitarPick]) {
      p.userData.basePos = p.position.clone();
      p.userData.baseRot = p.rotation.y;
      p.userData.baseScale = p.scale.clone();
    }
    this.pickables = [this.pianoPick, this.guitarPick];

    this.labelPiano = this._makeLabel('🎹 PIANO / MIDI');
    this.labelGuitar = this._makeLabel('🎸 GUITAR');
    this.container.appendChild(this.labelPiano);
    this.container.appendChild(this.labelGuitar);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-10, -10);
  }

  _makeLabel(text) {
    const el = document.createElement('div');
    el.className = 'intro-label';
    el.textContent = text;
    return el;
  }

  _bindEvents() {
    this._onResize = () => this._resize();
    window.addEventListener('resize', this._onResize);

    this._onPointerMove = (e) => {
      const rect = this.container.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };
    this.container.addEventListener('pointermove', this._onPointerMove);

    this._onClick = (e) => {
      if (this.picked) return;
      const rect = this.container.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const py = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera({ x: px, y: py }, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickables, true);
      if (!hits.length) return;
      let obj = hits[0].object;
      while (obj.parent && !obj.userData.mode) obj = obj.parent;
      if (obj.userData.mode) this._pick(obj);
    };
    this.container.addEventListener('click', this._onClick);
  }

  _resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const portrait = w / h < 0.9;
    this.camera.fov = portrait ? 58 : 42;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this._restCamPos.set(0, portrait ? 1.35 : 1.15, portrait ? 3.2 : 2.6);
    this.renderer.setSize(w, h);
  }

  _pick(obj) {
    this.picked = { obj, start: performance.now(), duration: 1100, done: false };
    const other = obj === this.pianoPick ? this.guitarPick : this.pianoPick;
    other.userData.fadeOut = { start: performance.now(), duration: 400 };
    this.container.style.cursor = 'default';
    playKickflip(this.picked.duration / 1000);
  }

  _loop() {
    if (this._disposed) return;
    this._raf = requestAnimationFrame(() => this._loop());
    const now = performance.now();

    for (const p of this.pickables) {
      if (this.picked && this.picked.obj === p) continue;
      const t = now * 0.0016 + (p === this.pianoPick ? 0 : Math.PI);
      const hovered = !this.picked && this._hovered === p;
      p.position.y = Math.sin(t) * 0.02;
      p.rotation.y = p.userData.baseRot + Math.sin(t * 0.6) * 0.08;
      const targetScaleMul = hovered ? 1.08 : 1;
      let scaleMul = targetScaleMul;
      if (p.userData.fadeOut) {
        const ft = Math.min(1, (now - p.userData.fadeOut.start) / p.userData.fadeOut.duration);
        scaleMul = targetScaleMul * (1 - easeOutCubic(ft));
        p.visible = scaleMul > 0.02;
      }
      p.scale.copy(p.userData.baseScale).multiplyScalar(scaleMul);
    }

    if (!this.picked) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickables, true);
      let hit = null;
      if (hits.length) {
        let obj = hits[0].object;
        while (obj.parent && !obj.userData.mode) obj = obj.parent;
        hit = obj;
      }
      if (hit !== this._hovered) {
        this._hovered = hit;
        this.container.style.cursor = hit ? 'pointer' : 'default';
      }
    }

    if (this.picked) {
      this._stepKickflip(now);
    } else if (now - this._introStart < this._introDuration) {
      const t = easeInOutCubic(Math.min(1, (now - this._introStart) / this._introDuration));
      this.camera.position.lerpVectors(this._introCamStart, this._restCamPos, t);
      const look = this._introLookStart.clone().lerp(this._restCamLook, t);
      this.camera.lookAt(look);
    } else {
      const t = now * 0.00022;
      this.camera.position.set(this._restCamPos.x + Math.sin(t) * 0.05, this._restCamPos.y, this._restCamPos.z);
      this.camera.lookAt(this._restCamLook);
    }

    this._updateLabel(this.labelPiano, this.pianoPick);
    this._updateLabel(this.labelGuitar, this.guitarPick);

    this.renderer.render(this.scene, this.camera);
  }

  _stepKickflip(now) {
    const { obj, start, duration } = this.picked;
    const t = Math.min(1, (now - start) / duration);
    const base = obj.userData.basePos;

    const popHeight = 0.55;
    const popZ = 0.9;
    let y, z, scaleMul;
    if (t < 0.5) {
      const upT = easeOutCubic(t / 0.5);
      y = base.y + popHeight * upT;
      z = base.z + popZ * upT;
      scaleMul = 1 + 0.6 * upT;
    } else {
      const downT = easeOutBack(Math.min(1, (t - 0.5) / 0.5));
      y = base.y + popHeight * (1 - downT);
      z = base.z + popZ * (1 - downT);
      scaleMul = 1 + 0.6 * (1 - downT);
    }
    obj.position.set(base.x, y, z);
    obj.scale.copy(obj.userData.baseScale).multiplyScalar(Math.max(0.05, scaleMul));

    const spinEase = easeOutExpo(t);
    obj.rotation.y = obj.userData.baseRot + spinEase * Math.PI * 4;
    obj.rotation.x = spinEase * Math.PI * 2;

    const pushEnvelope = Math.sin(Math.PI * t);
    const pushPos = new THREE.Vector3(base.x * 0.4, this._restCamPos.y - 0.1, this._restCamPos.z - 0.9);
    this.camera.position.lerpVectors(this._restCamPos, pushPos, pushEnvelope);
    this.camera.lookAt(obj.position);

    if (t >= 1 && !this.picked.done) {
      this.picked.done = true;
      this._finish(obj.userData.mode);
    }
  }

  _updateLabel(el, obj) {
    if (obj.scale.x < 0.05) {
      el.style.display = 'none';
      return;
    }
    const pos = obj.position.clone();
    pos.y += 0.42 * obj.userData.baseScale.x;
    pos.project(this.camera);
    if (pos.z > 1) {
      el.style.display = 'none';
      return;
    }
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const x = (pos.x * 0.5 + 0.5) * w;
    const y = (-pos.y * 0.5 + 0.5) * h;
    el.style.display = 'block';
    el.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
    el.style.opacity = this.picked ? '0' : '1';
  }

  _finish(mode) {
    this.container.classList.add('intro-fading');
    setTimeout(() => {
      if (!this._disposed) this.onPick(mode);
    }, 420);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._onResize);
    this.container.removeEventListener('pointermove', this._onPointerMove);
    this.container.removeEventListener('click', this._onClick);
    this.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.scene.background?.dispose?.();
    this.renderer.dispose();
    this.labelPiano?.remove();
    this.labelGuitar?.remove();
    if (this.renderer.domElement.parentNode) this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
  }
}
