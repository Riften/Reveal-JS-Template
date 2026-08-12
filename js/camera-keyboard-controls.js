import * as THREE from "three";

const MOVE_CODES = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"]);
const WORLD_UP = new THREE.Vector3(0, 1, 0);

function isEditableTarget(target) {
  return target instanceof Element
    && Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

export class CameraKeyboardControls {
  constructor({ camera, controls, isActive, getMoveSpeed, onMoveStart }) {
    this.camera = camera;
    this.controls = controls;
    this.isActive = isActive;
    this.getMoveSpeed = getMoveSpeed;
    this.onMoveStart = onMoveStart;
    this.pressedCodes = new Set();
    this.moving = false;
    this.forward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.cameraUp = new THREE.Vector3();
    this.offset = new THREE.Vector3();

    this.handleKeyDown = (event) => {
      if (
        !this.isActive()
        || !MOVE_CODES.has(event.code)
        || event.altKey
        || event.ctrlKey
        || event.metaKey
        || isEditableTarget(event.target)
      ) return;

      event.preventDefault();
      event.stopPropagation();
      this.pressedCodes.add(event.code);
    };

    this.handleKeyUp = (event) => {
      if (!MOVE_CODES.has(event.code) || !this.pressedCodes.has(event.code)) return;
      event.preventDefault();
      event.stopPropagation();
      this.pressedCodes.delete(event.code);
      if (this.pressedCodes.size === 0) this.moving = false;
    };

    this.handleWindowBlur = () => this.reset();
    window.addEventListener("keydown", this.handleKeyDown, true);
    window.addEventListener("keyup", this.handleKeyUp, true);
    window.addEventListener("blur", this.handleWindowBlur);
  }

  update(deltaSeconds) {
    if (!this.isActive() || this.pressedCodes.size === 0) {
      this.moving = false;
      return false;
    }

    const forwardAmount = Number(this.pressedCodes.has("KeyW"))
      - Number(this.pressedCodes.has("KeyS"));
    const rightAmount = Number(this.pressedCodes.has("KeyD"))
      - Number(this.pressedCodes.has("KeyA"));
    const verticalAmount = Number(this.pressedCodes.has("KeyE"))
      - Number(this.pressedCodes.has("KeyQ"));

    this.camera.getWorldDirection(this.forward);
    this.forward.y = 0;
    if (this.forward.lengthSq() < 1e-8) {
      this.cameraUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
      this.cameraUp.y = 0;
      this.forward.copy(this.cameraUp);
    }
    if (this.forward.lengthSq() < 1e-8) this.forward.set(0, 0, -1);
    this.forward.normalize();
    this.right.crossVectors(this.forward, WORLD_UP).normalize();

    this.offset
      .set(0, verticalAmount, 0)
      .addScaledVector(this.forward, forwardAmount)
      .addScaledVector(this.right, rightAmount);
    if (this.offset.lengthSq() === 0) return false;
    if (this.offset.lengthSq() > 1) this.offset.normalize();

    if (!this.moving) {
      this.onMoveStart?.();
      this.moving = true;
    }

    const speed = Math.max(Number(this.getMoveSpeed()) || 0, 0.01);
    const distance = speed * Math.min(Math.max(deltaSeconds, 0), 0.1);
    this.offset.multiplyScalar(distance);
    this.camera.position.add(this.offset);
    this.controls.target.add(this.offset);
    return true;
  }

  reset() {
    this.pressedCodes.clear();
    this.moving = false;
  }

  dispose() {
    this.reset();
    window.removeEventListener("keydown", this.handleKeyDown, true);
    window.removeEventListener("keyup", this.handleKeyUp, true);
    window.removeEventListener("blur", this.handleWindowBlur);
  }
}
