/**
 * 5 Nights at Shornjays — Two-Storey Live 3D Security Camera Surveillance System
 *
 * Connects 14 real Three.js PerspectiveCameras across BOTH floors (1F & 2F)
 * with floor toggling, live enemy interference static, and subtle motorized sweep.
 */

import * as THREE from 'three';
import { CAMERA_DEFS } from './config.js';

export class CameraSystem {
  constructor(audio) {
    this.audio = audio;
    this.isOpen = false;
    this.activeFloor = 1;
    this.activeIndex = 0;
    this.cameras = [];
    this.interference = {};
    this.panTarget = new THREE.Vector3();
    this.switchBurst = 0;

    this._initCameras();
  }

  _initCameras() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.cameras = CAMERA_DEFS.map((def, idx) => {
      const cam = new THREE.PerspectiveCamera(def.fov || 64, aspect, 0.1, 55);
      cam.position.set(def.pos[0], def.pos[1], def.pos[2]);
      cam.lookAt(def.lookAt[0], def.lookAt[1], def.lookAt[2]);
      this.interference[def.id] = 0;
      return {
        index: idx,
        def,
        cam,
        baseLookAt: new THREE.Vector3(def.lookAt[0], def.lookAt[1], def.lookAt[2]),
      };
    });
  }

  resize(width, height) {
    const aspect = width / Math.max(1, height);
    for (const c of this.cameras) {
      c.cam.aspect = aspect;
      c.cam.updateProjectionMatrix();
    }
  }

  getActive() {
    return this.cameras[this.activeIndex] || this.cameras[0];
  }

  getActiveId() {
    return this.getActive().def.id;
  }

  getActiveCode() {
    return this.getActive().def.code;
  }

  getCamerasOnFloor(floorNum) {
    return this.cameras.filter(c => c.def.floor === floorNum);
  }

  setFloor(floorNum) {
    if (floorNum !== 1 && floorNum !== 2) return;
    this.activeFloor = floorNum;
    const onFloor = this.getCamerasOnFloor(floorNum);
    if (onFloor.length > 0 && this.getActive().def.floor !== floorNum) {
      this.select(onFloor[0].index);
    }
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.switchBurst = 0.45;
    this.audio.playCamSwitch(0.4);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.audio.playSwitchClick(0.8);
  }

  select(index) {
    if (index < 0 || index >= this.cameras.length) return;
    this.activeIndex = index;
    this.activeFloor = this.cameras[index].def.floor;
    this.switchBurst = 0.50;
    this.audio.playCamSwitch(0.32 + (this.interference[this.getActiveId()] || 0));
  }

  triggerInterference(camId, amount = 0.72) {
    this.interference[camId] = Math.min(1.0, Math.max(this.interference[camId] || 0, amount));
  }

  update(dt, time, wiringBroken) {
    this.switchBurst = Math.max(0, this.switchBurst - dt * 3.8);
    for (const id of Object.keys(this.interference)) {
      this.interference[id] = Math.max(0, this.interference[id] - dt * 0.75);
    }

    // Pan is a function of absolute time, so switching feeds needs no catch-up.
    const active = this.getActive();
    const pan = Math.sin(time * 0.26 + active.index * 1.4) * 0.42;
    this.panTarget.copy(active.baseLookAt);
    this.panTarget.x += Math.cos(active.index) * pan;
    this.panTarget.z += Math.sin(active.index) * pan;
    active.cam.lookAt(this.panTarget);
    const base = active.def.baseNoise;
    const spike = this.interference[active.def.id] || 0;
    const fault = wiringBroken ? 0.34 + 0.14 * Math.sin(time * 9.5) : 0;
    const glitch = Math.sin(time * 3.1 + active.index) > 0.96 ? 0.12 : 0;

    return {
      camera: active.cam,
      def: active.def,
      staticLevel: Math.min(0.95, base + spike + this.switchBurst + fault + glitch),
      signalLost: (spike > 0.48) || (wiringBroken && Math.sin(time * 5.2) > 0.78),
    };
  }
}
