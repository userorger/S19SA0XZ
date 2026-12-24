import * as THREE from 'three';
import { animateCharacterModel } from './characters.js';
import { CHASE_CRY, CHASE_SCORE } from './chase_tracks.js';

const chaseClamp = x => THREE.MathUtils.clamp(x, 0, 1);
const chaseActions = [
  [-142, 'Grab gasoline can'], [-107, 'Lower side window'],
  [-72, 'Pour gasoline'], [-37, 'Ready lighter'], [9, 'Ignite trail']
];
const chaseStart = 5;
const chaseBuffers = new Map();

export class BridgeChase {
  constructor(drive) {
    this.d = drive;
    this.start = drive.carDist;
    this.stage = 'run';
    this.age = this.step = this.hits = this.misses = this.brake = this.hold = 0;
    this.slow = this.shake = this.stride = this.wait = 0;
    this.gap = 14;
    this.prompt = 'SHORNJAYS';
    this.group = new THREE.Group();
    drive.scene.add(this.group);
    this.sources = [];
    this.facility = drive.facilityGroup;
    this.home = this.facility.position.clone();
    this.facility.rotation.y = Math.PI;
    this.facility.position.set(drive._roadX(this.start), 0, -this.start + 1);
    this.light = new THREE.PointLight(0xffae79, 38, 12);
    this.rim = new THREE.PointLight(0x90bcff,85,12);
    this.group.add(this.light,this.rim);
    this.setupMirror();
    this.setupProps();
    this.trees = [74,142,201,269,330,394].map((at,i) =>
      this.makeTree(this.start + at, [-1,1,-1,1,1,-1][i]));
    this.blaze = Array.from({length:42}, (_,i) => {
      const fire = this.flame();
      fire.position.set(this.facility.position.x + Math.sin(i*17)*13, i%3 ? 0 : 7.6,
        -this.start + (i%3 ? 13 : 15));
      return fire;
    });
    this.trail = [];
    this.intro = new THREE.PerspectiveCamera(48, drive.camera.aspect, .05, 100);
  }

  mesh(parent, geo, color, x, y, z, lit = false) {
    const Mat = lit ? THREE.MeshLambertMaterial : THREE.MeshBasicMaterial;
    const mesh = new THREE.Mesh(geo, new Mat({color}));
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }

  flame() {
    const flame = this.mesh(this.group, new THREE.ConeGeometry(.52,1,5),0xf34911,0,0,0);
    flame.geometry.translate(0,.5,0);
    this.mesh(flame,new THREE.ConeGeometry(.38,.77,4),0xffbc35,0,.34,-.16);
    return flame;
  }

  makeTree(dist, side) {
    const base = new THREE.Group(), trunk = new THREE.Group();
    this.group.add(base);
    base.position.set(this.d._roadX(dist),0,-dist);
    base.rotation.y = this.d._roadHeading(dist);
    base.add(trunk);
    trunk.position.set(3.75*side,.18,0);
    this.mesh(trunk,new THREE.CylinderGeometry(.11,.24,3.9,6),0x995333,0,1.95,0,true);
    for(let i=0;i<3;i++)
      this.mesh(trunk,new THREE.ConeGeometry(.87-i*.19,1.44,6),0x365845,0,2+i*.63,0,true);
    this.mesh(trunk,new THREE.CylinderGeometry(.18,.2,.16,6),0xffad4b,0,1,0);
    return {trunk,dist,side,fall:0};
  }

  setupMirror() {
    const d = this.d;
    for(const part of d.mirrorParts) part.visible = false;
    this.target = new THREE.WebGLRenderTarget(512,160,{magFilter:THREE.LinearFilter});
    this.rear = new THREE.PerspectiveCamera(26,3.2,.05,95);
    this.frame = this.mesh(d.camera,new THREE.PlaneGeometry(.333,.113),0x42444a,0,.204,-.5);
    const glass = this.mesh(this.frame,new THREE.PlaneGeometry(.32,.10),0xffffff,0,0,.001);
    glass.material.map = this.target.texture;
    glass.geometry.scale(-1,1,1);
    glass.material.side = THREE.DoubleSide;
    this.frame.traverse(o => {
      o.material.depthTest = o.material.depthWrite = false;
      o.material.fog = false;
      o.material.transparent = true;
      o.renderOrder = o === glass ? 501 : 500;
    });
    this.sill = this.mesh(this.group,new THREE.BoxGeometry(1.78,.15,.4),0x80645b,0,0,0);
    this.mesh(this.sill,new THREE.BoxGeometry(1.78,.65,.38),0x302c30,0,-.39,0);
    this.mesh(this.sill,new THREE.BoxGeometry(1.7,.03,.03),0xb34725,0,-.09,-.205);
    this.grips = new THREE.Group();
    this.sill.add(this.grips);
    for (const side of [-1,1]) {
      const x = side*.36;
      this.mesh(this.grips,new THREE.BoxGeometry(.21,.15,.39),0x201920,x,.13,0);
      for (let j=-1;j<=1;j++) {
        const claw = this.mesh(this.grips,new THREE.ConeGeometry(.045,.22,4),0xc78d65,
          x+j*.062,.035,-.213);
        claw.rotation.x = Math.PI-.27;
      }
    }
  }

  renderMirror(renderer) {
    const d = this.d;
    if (d.t < chaseStart) return this.intro;
    this.frame.scale.setScalar(Math.min(1.23,d.camera.aspect*1.7));
    const old = renderer.getRenderTarget();
    const oldFog = d.scene.fog;
    this.rearFog ??= new THREE.Fog(0x364355, 2, 57);
    d.scene.fog = this.rearFog;
    d.carRig.visible = false;
    this.sill.visible = true;
    try {
      renderer.setRenderTarget(this.target);
      renderer.render(d.scene,this.rear);
    } finally {
      renderer.setRenderTarget(old);
      d.scene.fog = oldFog;
      d.carRig.visible = true;
      this.sill.visible = false;
    }
    return d.camera;
  }

  setupProps() {
    const box = (p,w,h,l,c,x,y,z) => this.mesh(p,new THREE.BoxGeometry(w,h,l),c,x,y,z);
    this.can = box(this.d.camera,.105,.14,.06,0xa32f1c,-.245,-.132,-.43);
    box(this.can,.066,.014,.02,0x501c16,0,.077,0);
    box(this.can,.024,.038,.025,0x302e2b,-.04,.081,0);
    box(this.can,.006,.09,.002,0xd86737,0,0,.031).rotation.z=.66;
    this.stream = box(this.d.camera,.012,.29,.012,0xb59458,-.338,-.251,-.43);
    this.stream.rotation.z = -.11;
    this.lighter = box(this.d.camera,.039,.064,.023,0xbb8245,.16,-.108,-.31);
    box(this.lighter,.036,.024,.021,0x544f47,0,.042,0);
    this.spark = this.mesh(this.lighter,new THREE.ConeGeometry(.008,.032,5),0xffbd33,0,.07,0);
    this.pane = box(this.d.chassis,.005,.52,.9,0x86b7cc,-.81,1.22,0);
    this.pane.material.transparent = true;
    this.pane.material.opacity = .15;
    this.pane.material.depthWrite = false;
  }

  audioTick(audio) {
    if (!audio?.ctx) return;
    this.audio = audio;
    const ctx = audio.ctx;
    if (!this.gain) {
      this.gain = ctx.createGain();
      this.gain.connect(audio.master);
      for (const track of (audio.devSilent ? [CHASE_SCORE] : [CHASE_CRY,CHASE_SCORE])) {
        if (!chaseBuffers.has(track)) {
          const data = Uint8Array.from(atob(track.split(',')[1]), c => c.charCodeAt(0));
          chaseBuffers.set(track,ctx.decodeAudioData(data.buffer).catch(()=>null));
        }
      }
    }
    const play = (track, level, duration) => {
      chaseBuffers.get(track).then(buffer => {
        if (!buffer || this.disposed || this.stage === 'escape') return;
        const src = ctx.createBufferSource(), amp = ctx.createGain();
        src.buffer = buffer;
        src.connect(amp).connect(this.gain);
        const t = ctx.currentTime;
        amp.gain.setValueAtTime(0,t);
        amp.gain.linearRampToValueAtTime(level,t+.15);
        if (track === CHASE_SCORE) {
          // Stay with the drive until the bridge fade or retry disposes the source.
          src.loop = true;
          src.start(t);
        } else {
          amp.gain.setValueAtTime(level,t+duration-1.8);
          amp.gain.linearRampToValueAtTime(0,t+duration);
          src.start(t,0,duration);
        }
        this.sources.push(src);
      });
    };
    if (!audio.devSilent && this.d.t >= 1.85 && !this.cried) {
      this.cried = true;
      play(CHASE_CRY,.36,8);
    }
    if (this.d.t >= chaseStart && !this.scored) {
      this.scored = true;
      play(CHASE_SCORE,.62);
    }
  }

  noise(hz,level,duration,pan=0) {
    if (!this.gain || this.audio.devSilent) return;
    const {ctx,noiseBuffer} = this.audio;
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    const amp = ctx.createGain(), stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    src.buffer = noiseBuffer;
    const t = ctx.currentTime;
    filter.frequency.setValueAtTime(hz,t);
    filter.frequency.exponentialRampToValueAtTime(hz*.23,t+duration);
    amp.gain.setValueAtTime(level,t);
    amp.gain.exponentialRampToValueAtTime(.001,t+duration);
    src.connect(filter).connect(amp).connect(stereo).connect(this.gain);
    src.start(t,0,duration);
  }

  change(stage) {
    this.stage = stage;
    this.age = 0;
    if (stage === 'grab' || stage === 'caught') this.audio?.playCarBump();
    if (stage === 'escape') this.deathDist = this.d.carDist - 2.8;
  }

  snapshot() {
    const {stage,age,step,hits,deathDist,gap} = this;
    return {stage,age,step,hits,deathDist,gap};
  }

  restore(state) {
    if (this.d.t < 1 && this.prevDist!=null && this.stage==='caught') {
      this.d.startReturnDrive();
      return;
    }
    for (const key of Object.keys(this.snapshot())) this[key] = state[key];
  }

  press() {
    if (!this.wait || this.stage !== 'run') return;
    this.audio?.playSwitchClick(.8);
    this.wait = 0;
    this.step++;
    this.lastPress = this.d.t;
    if (this.step === 5) this.change('fire');
  }

  advance(dt,keys,audio) {
    const d = this.d;
    this.audioTick(audio);
    if (d.isPassenger) {
      this.prompt = 'THE BRIDGE   /   PASSENGER';
      return d.speed;
    }
    this.age += dt;
    this.shake = Math.max(0,this.shake-dt);
    this.slow = Math.max(0,this.slow-dt);
    if (d.t < chaseStart) return 0;
    if (this.stage === 'caught') {
      this.prompt = 'SHORN CAUGHT YOU   /   RETRYING DRIVE';
      this.retry = this.age > 2.6;
      return 0;
    }
    if (this.stage === 'escape') {
      this.prompt = 'CROSS THE BRIDGE';
      if (d.carDist > d.bridgeEndDist + 16) d.bridgePhase = 'done';
      return 16;
    }
    if (this.stage === 'fire') {
      this.prompt = 'THE TRAIL IS BURNING';
      if (this.age > 1.65) this.change('grab');
      return 6;
    }
    if (this.stage === 'grab') {
      if (!keys.KeyW) this.released = true;
      if (this.released && keys.KeyW) this.hold += dt;
      else this.hold = 0;
      this.prompt = !this.released ? 'RELEASE [W] TO DOWNSHIFT' :
        'HOLD [W]   /   BREAK FREE   ' + Math.floor(this.hold*100/1.3) + '%';
      if (this.hold >= 1.3 && this.age > 2.2) this.change('escape');
      else if (this.age > 6) this.change('caught');
      return this.age < .85 ? .6 : -1.6 + this.hold*.65;
    }
    this.prompt = '[A / D] STEER    [W] GAS    [S] BRAKE';
    this.brake = keys.KeyS ? this.brake+dt : Math.max(0,this.brake-dt*2);
    if (this.brake > 1.5) this.prompt = 'HE’S CLOSING IN   /   RELEASE BRAKE';
    for (const tree of this.trees) {
      const ahead = tree.dist-d.carDist;
      if (ahead < 44 && ahead > 1.8)
        this.prompt = tree.side > 0 ? 'TREE ON RIGHT   /   [A] KEEP LEFT' : 'TREE ON LEFT   /   [D] KEEP RIGHT';
      if (!tree.passed && ahead <= 1.8) {
        tree.passed = true;
        if (d.latOffset*tree.side > -1.03) {
          this.hits++;
          this.slow = 1.45;
          this.shake = .65;
          audio?.playCarBump(tree.side*.6);
          this.noise(3400,.22,.85);
        }
      }
    }
    if (this.shake) this.prompt = 'IMPACT   /   HE’S GAINING';
    const [gate,action] = chaseActions[this.step];
    if (d.carDist >= d.bridgeStartDist + gate && d.t-(this.lastPress ?? 0) > 1.15) {
      if (!this.wait) this.wait = 3.25;
      this.wait -= dt;
      if (this.wait <= 0) {
        this.wait = 3.25;
        this.misses++;
        this.slow = 2;
        this.noise(900,.28,.45);
      }
      this.prompt = (this.slow ? 'RETRY  ' : '') + '[E] ' + action + '   /   ' + this.wait.toFixed(1) + 's';
    }
    if (this.hits >= 3 || this.misses >= 2 || this.brake > 4) this.change('caught');
    return keys.KeyS ? 0 : this.slow ? 4 : this.step < 5 && d.carDist >= d.bridgeStartDist-142 ? 10 : keys.KeyW ? 13.5 : 12.5;
  }

  forest(dt) {
    const d = this.d;
    for (const [i,f] of this.blaze.entries()) {
      f.visible = d.carDist - this.start < 55;
      f.scale.set(2,3+1.8*Math.sin(i+d.t*9),2);
    }
    for (const tree of this.trees) {
      const ahead = tree.dist-d.carDist;
      tree.trunk.visible = ahead < 65 && ahead > -48;
      if (ahead > 44) continue;
      if (!tree.fall) {
        this.cut = tree;
        // The sweep in the mirror and the cut in the bark share one animation.
        tree.slash = this.mesh(tree.trunk,new THREE.BoxGeometry(.8,.045,.52),0xffdeac,0,.12,0);
        tree.slash.rotation.z = tree.side*.28;
        this.noise(3700,.31,.43,tree.side*.8);
        this.noise(760,.42,1.6,tree.side*.8);
      }
      const prev = tree.fall;
      tree.fall = Math.min(1,tree.fall + dt/1.95);
      tree.slash.visible = tree.fall<.29;
      tree.slash.position.x = tree.side*(tree.fall*2-.25);
      tree.trunk.rotation.z = tree.side*chaseClamp((tree.fall-.19)/.81)**2*Math.PI*.5;
      if (prev < 1 && tree.fall === 1) this.noise(420,.72,.74,tree.side*.6);
    }
    if (Math.abs(d.latVel)>2 && d.t > (this.tyreAt||0)) {
      this.tyreAt = d.t+.32;
      this.noise(2700,.046,.48);
    }
  }

  fuel(dt) {
    const d = this.d;
    this.can.visible = this.step >= 1 && this.step < 4;
    this.pane.position.y = Math.max(.67,this.pane.position.y-(this.step>=2 ? dt : 0));
    this.can.rotation.z = this.step === 3 ? 1.85 : .14;
    this.can.position.x = this.step===3 ? -.272 : -.219;
    this.stream.visible = this.step===3;
    this.stream.scale.x = 1+.23*Math.sin(d.t*37);
    this.lighter.visible = this.step === 4 || (this.stage==='fire' && this.age<.45);
    this.spark.visible = this.step===5;
    if (this.step>=3 && (this.step<=4 || (this.stage==='fire' && this.age<1.5)) && d.carDist-(this.lastDrop??-Infinity)>.85) {
      this.lastDrop = d.carDist;
      const x = d.carRig.position.x-.77;
      const patch = this.mesh(this.group,new THREE.BoxGeometry(1.1,.014,1.6),0x141517,x,
        d.carDist > d.bridgeStartDist ? .166 : .055,-d.carDist);
      const fire = this.flame();
      fire.position.copy(patch.position);
      this.trail.push({fire,dist:d.carDist});
    }
    if (this.step===5 && this.ignition==null) this.ignition = d.carDist;
    const front = this.stage==='fire' ? this.ignition-this.age*17 : -Infinity;
    for (const {fire,dist} of this.trail) {
      fire.visible = this.step===5 && dist>=front && dist<d.carDist-1.8 && d.carDist-dist<64;
      if (fire.visible) fire.scale.set(2,1.4+Math.sin(11*d.t+dist),2);
    }
    const burning = ['fire','grab','escape'].includes(this.stage);
    if (burning && !this.inferno) {
      this.inferno = Array.from({length:22},()=>this.flame());
      this.noise(1600,.45,1.6);
    }
    this.inferno?.forEach((fire,i)=>{
      const r = this.stage==='fire' ? chaseClamp((this.age-.35)/1.2) : 1;
      const x = (i%2?1:-1)*(.65+(i%5)*.27);
      fire.position.set(d.shornRoot.position.x+x,.15,d.shornRoot.position.z+i*.37);
      fire.scale.set(1.3,r*(2.1+Math.sin(i+d.t*12)+(this.stage==='escape'?1.7:0)),1.3);
    });
    if (!this.audio?.devSilent) this.audio?.updateFireAudio(burning ? (this.stage==='escape'?chaseClamp(1-this.age/3):.7)
      : .52*chaseClamp(1-(d.carDist-this.start)/32));
  }

  runner(dt) {
    const d = this.d, root = d.shornRoot, t = d.t;
    const intro = t < chaseStart;
    const grip = this.stage==='grab', dead = this.stage==='escape', caught = this.stage==='caught';
    const target = caught ? 2.6 : grip ? 2.85 : this.stage==='fire' ?
      2.85+6*(1-chaseClamp(this.age/1.4)) : 9-this.hits*1.35-this.misses-this.brake;
    if (intro) this.gap = 15-Math.min(t,1.85)*2.1-Math.max(0,t-3.75)*2;
    else if (!d.isPassenger) this.gap += (target-this.gap)*Math.min(1,dt*5);
    const dist = dead ? this.deathDist : d.carDist-this.gap;
    const moved = Math.abs(dist-(this.prevDist??dist));
    this.prevDist = dist;
    const running = moved>.001 && !dead && !grip && !(caught && this.age>.7);
    if (running) {
      const old = this.stride;
      this.stride += moved*2*Math.PI/(intro?1.65:4.5);
      if (Math.floor(old/Math.PI)!==Math.floor(this.stride/Math.PI))
        this.noise(280,intro?.22:.14,.17);
    }
    const x = intro ? this.facility.position.x : d._roadX(dist)+d.latOffset;
    if (intro || this.runnerX==null) this.runnerX=x;
    else if (!dead) this.runnerX += (x-this.runnerX)*Math.min(1,dt*(grip?14:6));
    root.visible = !dead || this.age < 2.05;
    root.position.set(this.runnerX,dist>=d.bridgeStartDist?.16:.04,-dist);
    root.rotation.set(0,Math.PI + (intro ? .86*chaseClamp(1.82-t) : d._roadHeading(dist)),0);
    animateCharacterModel(d.shornModel,running?'walk':'idle',t,this.stride,true,{formBlend:1});
    const p = d.shornModel.parts;
    if (running) {
      p.torsoPivot.rotation.x += .22;
      p.leftLegPivot.rotation.x += .36*Math.sin(this.stride);
      p.rightLegPivot.rotation.x -= .36*Math.sin(this.stride);
      p.leftElbowPivot.rotation.x = p.rightElbowPivot.rotation.x = -1.1;
      root.position.y += .095*Math.abs(Math.sin(this.stride));
    }
    if (this.cut && this.cut.fall<.31) {
      const arm = this.cut.side>0?p.leftArmPivot:p.rightArmPivot;
      arm.rotation.x = -2.75 + this.cut.fall*7;
      arm.rotation.z = this.cut.side*.65;
    }
    if (intro && t>1.85 && t<3.8) p.headGroup.rotation.x -= .42;
    if (grip || caught) {
      p.leftArmPivot.rotation.set(-1.17,0,.2);
      p.rightArmPivot.rotation.set(-1.17,0,-.2);
      p.leftElbowPivot.rotation.x = p.rightElbowPivot.rotation.x = .18;
      p.torsoPivot.rotation.x = .28+.09*Math.sin(t*13);
      d.rpm = 4200+800*Math.sin(t*15)+this.hold*550;
    }
    if (dead) {
      root.rotation.x = -1.35*chaseClamp(this.age/1.65);
      root.position.y -= .76*chaseClamp(this.age/1.7);
      if (this.age>=2 && !this.fading && this.gain) {
        this.fading = true;
        this.gain.gain.setTargetAtTime(0,this.audio.ctx.currentTime,.92);
      }
    }
    this.light.position.copy(root.position);
    this.light.position.z -= 2.4;
    this.light.position.y += 2;
    this.light.intensity = grip||dead||intro ? 48+9*Math.sin(t*15) : 48;
    this.intro.aspect = d.camera.aspect;
    this.intro.updateProjectionMatrix();
    this.intro.position.set(this.facility.position.x+1.45,1.35,-this.start+2+t*.46);
    this.intro.lookAt(root.position.x,1.52,root.position.z);
    const rear = this.rear, car = d.carRig.position;
    rear.position.set(car.x,1.54,car.z+.7);
    rear.lookAt(root.position.x,grip?1.67:1.36,root.position.z);
    rear.fov = THREE.MathUtils.clamp(171/Math.max(1,root.position.z-rear.position.z),18,72);
    rear.updateProjectionMatrix();
    this.sill.position.set(car.x,1.12,car.z+1.99);
    this.grips.visible = grip || (caught && this.age>.5);
    this.grips.position.y = .019*Math.sin(t*18);
    this.rim.position.set(root.position.x+1.1,2.7,root.position.z+2.3);
    this.rim.intensity = dead||grip||intro ? 0 : 105;
    const jolt = grip||caught ? .027 : .046*this.shake;
    d.chassis.position.y += Math.sin(t*65)*jolt;
    d.chassis.rotation.z += Math.sin(t*43)*jolt;
  }

  present(dt,audio) {
    const d = this.d;
    this.forest(dt);
    this.runner(dt);
    this.fuel(dt);
    d.fadeAlpha = Math.max(chaseClamp(1-d.t/.6), this.stage==='caught' ?
      chaseClamp(this.age-1.4) : chaseClamp((d.carDist-d.bridgeEndDist)/16));
  }

  dispose() {
    this.disposed = true;
    for (const src of this.sources) src.stop();
    this.gain?.disconnect();
    this.audio?.updateFireAudio(0);
    this.facility.position.copy(this.home);
    this.facility.rotation.y = 0;
    for(const part of this.d.mirrorParts) part.visible = true;
    for(const obj of [this.group,this.frame,this.can,this.stream,this.lighter,this.pane]) {
      obj.removeFromParent();
      obj.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
    }
    this.target.dispose();
    this.d.shornRoot.visible = false;
  }
}
