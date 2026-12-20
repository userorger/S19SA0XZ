/**
 * 5 Nights at Shornjays — Night 5 Interactive & Cinematic Endings Controller
 *
 * Manages both Night 5 6:00 AM finales with zero duplicated systems:
 *   1. Canon Bad Ending ("SHORN ESCAPES") — Always available (default):
 *        Playable 1st-person Fuel & Lighter collection -> Ignite Shornjays Main Hall ->
 *        Scripted 1st-person evacuation to Parking Lot (w/ free-look) ->
 *        Upright Form B Shorn emerges unharmed from the burning building & kills player (non-graphic).
 *
 *   2. Non-Canon Good Ending ("THE BRIDGE") — Strictly gated by `ryanThomasNoteFound === true`:
 *        Playable 1st-person grab Fuel & Lighter -> Exit to Parked Car ->
 *        Return Forest Drive to Old Timber Bridge (reusing OpeningDriveSequence!) ->
 *        Playable 1st-person Bridge Ignition -> Upright Form B Shorn destroyed in the flames ->
 *        Possession breaks, friends spared, miserable Deepwoken update stopped!
 */

import { animateCharacterModel } from './characters.js';

export const ENDING_METADATA = {
  shorn_escapes: {
    id: 'shorn_escapes',
    title: 'SHORN ESCAPES',
    badge: 'CANON BAD ENDING',
    isGood: false,
    summary:
      'You burned Shornjays to the ground hoping to end whatever possessed the team. ' +
      'The fire destroyed the office—but Shorn walked straight out of the flames unharmed. ' +
      'Without the building to anchor him, he is finally free.',
  },
  the_bridge: {
    id: 'the_bridge',
    title: 'THE BRIDGE',
    badge: 'NON-CANON GOOD ENDING',
    isGood: true,
    summary:
      'Following Ryan Thomas\'s warning, you drove back down the forest road and burned the Old Timber Bridge before dawn. ' +
      'Shorn stepped into the blaze and perished with his crossing. Back at the office, Rohan, Bailey, Davud, Arkin, and Sanjay woke up with no memory of the night—and the miserable Deepwoken update was never shipped.',
  },
};

export class EndingsController {
  constructor() {
    this.active = false;
    this.endingType = null;   // 'shorn_escapes' | 'the_bridge'
    this.stage = 'idle';      // Bad: 'collect' | 'ignite' | 'burn_cinematic' | 'done'
                              // Good: 'collect_escape' | 'reach_car' | 'bridge_drive' | 'done'
    this.hasFuel = false;
    this.hasLighter = false;
    this.cinematicT = 0;
    this.shornCued = false;
    this.shornStrikePlayed = false;
    this.fadeAlpha = 0;
    this.world = null;
    this.charMgr = null;
    this.openingSeq = null;
    this.audio = null;
    this.callbacks = {};
    this._savedShornPos = null;
  }

  reset(world, audio) {
    this.active = false;
    this.endingType = null;
    this.stage = 'idle';
    this.hasFuel = false;
    this.hasLighter = false;
    this.cinematicT = 0;
    this.shornCued = false;
    this.shornStrikePlayed = false;
    this.fadeAlpha = 0;
    world?.configureEndingProps?.({ active: false });
    world?.updateFacilityFire?.(0.016, 0, 0);
    audio?.updateFireAudio?.(0);
  }

  getObjectiveText() {
    if (!this.active) return '';
    if (this.endingType === 'shorn_escapes') {
      if (this.stage === 'collect') {
        const need = [];
        if (!this.hasFuel) need.push('FUEL CAN (1F STORAGE)');
        if (!this.hasLighter) need.push('BRASS LIGHTER (1F KITCHENETTE)');
        return `OBJECTIVE: COLLECT ${need.join(' & ')}`;
      }
      if (this.stage === 'ignite') {
        return 'OBJECTIVE: GO TO 1F MAIN HALL CENTER & IGNITE SHORNJAYS [E]';
      }
      if (this.stage === 'burn_cinematic') {
        return this.cinematicT < 6.4
          ? 'SHORNJAYS IS BURNING — GET OUTSIDE!'
          : 'SOMETHING IS WALKING OUT OF THE FIRE...';
      }
    }
    if (this.endingType === 'the_bridge') {
      if (this.stage === 'collect_escape') {
        const need = [];
        if (!this.hasFuel) need.push('FUEL CAN (SECURITY OFFICE)');
        if (!this.hasLighter) need.push('BRASS LIGHTER (SECURITY DESK)');
        return `OBJECTIVE: GRAB ${need.join(' & ')}`;
      }
      if (this.stage === 'reach_car') {
        return 'OBJECTIVE: EXIT FRONT DOORS TO PARKING LOT & ENTER YOUR CAR [E]';
      }
      if (this.stage === 'bridge_drive') {
        const bp = this.openingSeq?.bridgePhase;
        if (bp === 'driving') return 'OBJECTIVE: DRIVE BACK TO THE OLD TIMBER BRIDGE';
        if (bp === 'on_foot') return 'OBJECTIVE: WALK ONTO THE OLD BRIDGE & POUR FUEL / IGNITE [E]';
        if (bp === 'burning') return 'THE BRIDGE IS BURNING — SHORN CANNOT ESCAPE THE FLAMES!';
      }
    }
    return '';
  }

  isInteractableActive(item) {
    if (!this.active || !item?.endingOnly) return false;
    if (item.endingOnly === 'fuel') {
      return !this.hasFuel && (this.stage === 'collect' || this.stage === 'collect_escape');
    }
    if (item.endingOnly === 'lighter') {
      return !this.hasLighter && (this.stage === 'collect' || this.stage === 'collect_escape');
    }
    if (item.endingOnly === 'ignite_facility') {
      return this.endingType === 'shorn_escapes' && this.stage === 'ignite';
    }
    if (item.endingOnly === 'good_car') {
      return this.endingType === 'the_bridge' && this.stage === 'reach_car';
    }
    return false;
  }

  /**
   * Begins Canon Bad Ending ("SHORN ESCAPES"): collect fuel & lighter -> burn facility -> Shorn walks out!
   */
  beginBadEnding({ world, charMgr, openingSeq, audio, callbacks }) {
    this.reset(world, audio);
    this.active = true;
    this.endingType = 'shorn_escapes';
    this.stage = 'collect';
    this.world = world;
    this.charMgr = charMgr;
    this.openingSeq = openingSeq;
    this.audio = audio;
    this.callbacks = callbacks || {};

    // Hide all normal AI characters during the playable ending setup (Shorn appears dramatically in the fire!)
    for (const a of charMgr.agents) {
      a.mesh.visible = false;
      a.state = 'absent';
    }
    if (charMgr.vincent?.mesh) charMgr.vincent.mesh.visible = false;
    charMgr.enragedBudgee?.reset?.('night');

    // Place Red Fuel Can in 1F Storage & Brass Lighter in 1F Kitchenette
    world.configureEndingProps({
      active: true,
      fuelPos: [-12.5, 0.02, -7.2],
      lighterPos: [12.4, 0.94, -8.5],
      showIgnite: false,
    });
    this.callbacks.onToast?.('6 AM — GRAB THE FUEL CAN (1F STORAGE) & LIGHTER (1F KITCHENETTE).');
  }

  /**
   * Begins Non-Canon Good Ending ("THE BRIDGE") — strictly called ONLY when ryanThomasNoteFound === true!
   */
  beginGoodEnding({ world, charMgr, openingSeq, audio, callbacks }) {
    this.reset(world, audio);
    this.active = true;
    this.endingType = 'the_bridge';
    this.stage = 'collect_escape';
    this.world = world;
    this.charMgr = charMgr;
    this.openingSeq = openingSeq;
    this.audio = audio;
    this.callbacks = callbacks || {};

    for (const a of charMgr.agents) {
      a.mesh.visible = false;
      a.state = 'absent';
    }
    if (charMgr.vincent?.mesh) charMgr.vincent.mesh.visible = false;
    charMgr.enragedBudgee?.reset?.('night');

    // Place Fuel Can & Lighter right inside Security Office so player grabs them & sprints to their car!
    world.configureEndingProps({
      active: true,
      fuelPos: [-13.2, 0.02, 3.6],
      lighterPos: [-10.9, 0.92, 4.9],
      showIgnite: false,
    });
    this.callbacks.onToast?.("FOLLOW RYAN'S PLAN — GRAB FUEL & LIGHTER, THEN GET TO YOUR CAR OUTSIDE!");
  }

  handleInteraction(itemId) {
    if (!this.active) return false;

    if (itemId === 'ending_pickup_fuel' && !this.hasFuel) {
      this.hasFuel = true;
      this.audio?.playSwitchClick?.(0.92);
      if (this.world?.props?.endingFuelMesh) this.world.props.endingFuelMesh.visible = false;
      this._checkCollectionComplete();
      return true;
    }

    if (itemId === 'ending_pickup_lighter' && !this.hasLighter) {
      this.hasLighter = true;
      this.audio?.playSwitchClick?.(1.18);
      if (this.world?.props?.endingLighterMesh) this.world.props.endingLighterMesh.visible = false;
      this._checkCollectionComplete();
      return true;
    }

    if (itemId === 'ending_ignite_facility' && this.endingType === 'shorn_escapes' && this.stage === 'ignite') {
      this.stage = 'burn_cinematic';
      this.cinematicT = 0;
      this.shornCued = false;
      this.shornStrikePlayed = false;
      this.world?.configureEndingProps?.({ active: false });
      this.audio?.playIgniteWhoosh?.();
      this.callbacks.onToast?.('SHORNJAYS IGNITED! GET OUT TO THE PARKING LOT!');
      return true;
    }

    if (itemId === 'ending_car_entry' && this.endingType === 'the_bridge' && this.stage === 'reach_car') {
      this.stage = 'bridge_drive';
      this.world?.configureEndingProps?.({ active: false });
      this.audio?.playSwitchClick?.(0.85);
      this.openingSeq?.startReturnDrive?.();
      this.callbacks.onEnterBridgeDrive?.();
      return true;
    }

    return false;
  }

  _checkCollectionComplete() {
    if (!this.hasFuel || !this.hasLighter) {
      this.callbacks.onToast?.(this.hasFuel ? 'FUEL CAN COLLECTED — NOW FIND THE BRASS LIGHTER!' : 'BRASS LIGHTER COLLECTED — NOW FIND THE FUEL CAN!');
      return;
    }
    if (this.endingType === 'shorn_escapes') {
      this.stage = 'ignite';
      if (this.world?.props?.endingIgniteGroup) this.world.props.endingIgniteGroup.visible = true;
      this.callbacks.onToast?.('FUEL & LIGHTER READY — GO TO 1F MAIN HALL CENTER & IGNITE SHORNJAYS!');
    } else if (this.endingType === 'the_bridge') {
      this.stage = 'reach_car';
      this.callbacks.onToast?.('SUPPLIES READY — EXIT THE FRONT DOORS & START YOUR CAR IN THE PARKING LOT!');
    }
  }

  isControllingPlayerPos() {
    return this.active && this.endingType === 'shorn_escapes' && this.stage === 'burn_cinematic';
  }

  isUsingOpeningRenderer() {
    return this.active && this.endingType === 'the_bridge' && this.stage === 'bridge_drive';
  }

  update(dt, time, player, keys) {
    if (!this.active) return { finished: false };

    // 1. GOOD ENDING RETURN DRIVE & BRIDGE CONFRONTATION (delegated cleanly to OpeningDriveSequence!)
    if (this.endingType === 'the_bridge' && this.stage === 'bridge_drive') {
      const res = this.openingSeq.update(dt, this.audio, keys);
      this.fadeAlpha = res?.fadeAlpha || 0;
      if (res?.finished) {
        this.stage = 'done';
        this.active = false;
        this.callbacks.onComplete?.('the_bridge');
        return { finished: true, endingId: 'the_bridge', fadeAlpha: 1.0 };
      }
      return {
        finished: false,
        fadeAlpha: this.fadeAlpha,
        bridgePhase: res?.phase,
        canIgniteBridge: Boolean(res?.canIgnite),
      };
    }

    // 2. BAD ENDING BURNING BUILDING & SHORN ESCAPES CINEMATIC (player keeps mouse free-look!)
    if (this.endingType === 'shorn_escapes' && this.stage === 'burn_cinematic') {
      this.cinematicT += dt;
      const t = this.cinematicT;

      // Ramp 3D facility flames & roaring fire audio
      const fireLvl = Math.min(1.0, 0.25 + t / 2.2);
      this.world.updateFacilityFire(dt, time, fireLvl);
      this.audio?.updateFireAudio?.(t > 14.5 ? 0 : fireLvl);

      // Smoothly evacuate player out through 1F Entrance Lobby into the Parking Lot facing the blazing facade!
      if (t <= 6.2) {
        const u = Math.min(1, t / 6.2);
        const s = u * u * (3 - 2 * u);
        // Move along central corridor out the unlocked front doors (Z: -1.2 -> +19.2)
        player.x = player.x + (0.0 - player.x) * Math.min(1, dt * 2.4);
        player.floorY = 0;
        player.z = -1.2 + s * 20.6;
        // Gently bias yaw toward burning facade when crossing outside (while preserving player free-look!)
        if (t > 4.2 && t < 5.6) {
          let dYaw = 0.0 - player.yaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          player.yaw += dYaw * Math.min(1, dt * 1.8);
        }
      } else {
        player.x = 0.0;
        player.floorY = 0;
        player.z = 19.4;
      }

      // Upright Form B SHORN walks calmly, unharmed out of the blazing front doors & confronts player!
      const shorn = this.charMgr?.agents?.find(a => a.id === 'shorn');
      if (shorn && t >= 6.0) {
        shorn.mesh = shorn.realModel.root;
        shorn.model = shorn.realModel;
        shorn.mesh.visible = true;
        shorn.shornFormBlend = 1.0;
        if (shorn.model.isShorn) shorn.model.shornFormBlend = 1.0;

        if (t < 9.8) {
          // Emerges calmly straight out of the flaming Front Entrance Doors (Z: 9.2 -> 14.2)!
          const u = (t - 6.0) / 3.8;
          shorn.mesh.position.set(0.0, 0.0, 9.2 + u * 5.0);
          shorn.mesh.rotation.set(0, 0, 0);
          animateCharacterModel(shorn.model, 'walk', time, t * 3.1, true, { formBlend: 1.0 });
        } else if (t < 11.4) {
          // Chilling motionless pause in the orange firelight staring directly at the player!
          if (!this.shornCued) {
            this.shornCued = true;
            this.audio?.playShornCue?.(0);
          }
          shorn.mesh.position.set(0.0, 0.0, 14.2);
          shorn.mesh.rotation.set(0, 0, 0);
          animateCharacterModel(shorn.model, 'idle', time, t, true, { formBlend: 1.0 });
        } else {
          // Deliberate fatal approach across parking lot -> sudden non-graphic blackout!
          const u = Math.min(1, (t - 11.4) / 3.0);
          shorn.mesh.position.set(0.0, 0.0, 14.2 + u * 4.25);
          shorn.mesh.rotation.set(0, 0, 0);
          animateCharacterModel(shorn.model, u > 0.78 ? 'jumpscare' : 'walk', time, t * 4.4, true, { formBlend: 1.0 });
          if (u >= 0.85 && !this.shornStrikePlayed) {
            this.shornStrikePlayed = true;
            this.audio?.playDoorBang?.(0, false);
            this.audio?.playShornCue?.(0);
          }
        }
      }

      // Sudden clean blackout on contact (14.4s -> 15.6s) — non-graphic horror finish!
      this.fadeAlpha = t >= 14.35 ? 1.0 : 0.0;

      if (t >= 15.6) {
        this.stage = 'done';
        this.active = false;
        this.audio?.updateFireAudio?.(0);
        this.callbacks.onComplete?.('shorn_escapes');
        return { finished: true, endingId: 'shorn_escapes', fadeAlpha: 1.0 };
      }
      return { finished: false, fadeAlpha: this.fadeAlpha };
    }

    return { finished: false, fadeAlpha: 0 };
  }
}
