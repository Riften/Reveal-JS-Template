import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CameraKeyboardControls } from "./camera-keyboard-controls.js";

function createPointCloud() {
  const count = 720;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color();
  for (let index = 0; index < count; index += 1) {
    const angle = index * 2.399963;
    const radius = 1.15 * Math.sqrt(index / count);
    const y = 0.9 + 0.42 * Math.sin(angle * 2.2) + (Math.random() - 0.5) * 0.08;
    positions[index * 3] = 2.15 + Math.cos(angle) * radius;
    positions[index * 3 + 1] = y;
    positions[index * 3 + 2] = -0.25 + Math.sin(angle) * radius;
    color.setHSL(0.54 + 0.08 * (index / count), 0.72, 0.54);
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ size: 0.048, vertexColors: true, sizeAttenuation: true }),
  );
}

function makeMaterial(color, roughness = 0.55) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.08 });
}

function addDemoObjects(scene) {
  const group = new THREE.Group();
  group.name = "Demo objects";
  const cube = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.25, 1.25), makeMaterial(0x4472c4));
  cube.position.set(-1.65, 0.72, 0.1);
  cube.rotation.set(0.1, 0.55, 0.08);
  const sphere = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.78, 3),
    makeMaterial(0xd89b35, 0.42),
  );
  sphere.position.set(0, 0.84, -0.45);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.82, 0.2, 24, 80),
    makeMaterial(0x2d9d78, 0.4),
  );
  ring.position.set(1.9, 0.78, 1.45);
  ring.rotation.set(Math.PI / 2.8, 0.18, 0.1);
  group.add(cube, sphere, ring, createPointCloud());
  scene.add(group);
  return { group, cube, sphere };
}

export function setupThreeViewer(deck, slide) {
  const canvas = slide.querySelector("[data-three-canvas]");
  const viewport = slide.querySelector("[data-three-viewport]");
  const resetButton = slide.querySelector("[data-viewer-reset]");
  const cloudButton = slide.querySelector("[data-viewer-cloud]");
  const loading = slide.querySelector("[data-viewer-loading]");
  if (!canvas || !viewport) throw new Error("The 3D viewer markup is incomplete.");

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf4f7fb);
  scene.fog = new THREE.Fog(0xf4f7fb, 10, 19);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 3;
  controls.maxDistance = 13;
  controls.maxPolarAngle = Math.PI * 0.49;

  const ambient = new THREE.HemisphereLight(0xffffff, 0x637087, 2.4);
  const key = new THREE.DirectionalLight(0xffffff, 3.4);
  key.position.set(-3, 7, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  scene.add(ambient, key);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshStandardMaterial({ color: 0xe3e8ef, roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const grid = new THREE.GridHelper(18, 18, 0xa5b0bf, 0xcbd2dc);
  grid.position.y = 0.006;
  scene.add(grid);
  const { group, cube, sphere } = addDemoObjects(scene);
  group.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });

  function resetCamera() {
    camera.position.set(5.7, 4.25, 7.2);
    controls.target.set(0.2, 0.65, 0.2);
    controls.update();
  }
  resetCamera();

  const keyboardControls = new CameraKeyboardControls({
    camera,
    controls,
    isActive: () => deck.getCurrentSlide() === slide && !document.hidden,
    getMoveSpeed: () => THREE.MathUtils.clamp(
      camera.position.distanceTo(controls.target) * 0.7,
      1.4,
      5,
    ),
  });

  cloudButton?.addEventListener("click", () => {
    const cloud = group.children.find((object) => object.isPoints);
    if (!cloud) return;
    cloud.visible = !cloud.visible;
    cloudButton.setAttribute("aria-pressed", String(cloud.visible));
    cloudButton.classList.toggle("is-active", cloud.visible);
  });
  resetButton?.addEventListener("click", resetCamera);

  function resize() {
    const width = Math.max(1, viewport.clientWidth);
    const height = Math.max(1, viewport.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(viewport);
  resize();
  loading.hidden = true;

  const clock = new THREE.Clock();
  let animationFrame = 0;
  function render() {
    animationFrame = requestAnimationFrame(render);
    const delta = Math.min(clock.getDelta(), 0.05);
    if (deck.getCurrentSlide() !== slide || document.hidden) return;
    keyboardControls.update(delta);
    cube.rotation.y += delta * 0.16;
    sphere.rotation.y -= delta * 0.12;
    controls.update();
    renderer.render(scene, camera);
  }
  render();

  return {
    destroy() {
      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      keyboardControls.dispose();
      controls.dispose();
      renderer.dispose();
      scene.traverse((object) => {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
        else object.material?.dispose();
      });
    },
  };
}
