(function () {
  // Loads real 3D human characters from models/enemy.glb and models/boss.glb.
  // If the GLB has a real multi-frame animation (duration > 0.05s), plays it via AnimationMixer.
  // If the GLB is a rigged T-pose/A-pose (static 1-frame), automatically animates its real Mixamo bones
  // with natural running legs, bending knees, lowered combat arms, torso lean, and hip bounce!
  const cache = { enemy: null, boss: null };

  function tryLoadGLB(path, key) {
    if (!THREE.GLTFLoader) return;
    const loader = new THREE.GLTFLoader();
    loader.load(
      path,
      (gltf) => {
        cache[key] = gltf;
        console.log('[3D Model Loaded]', path);
      },
      undefined,
      () => { /* No custom GLB yet — articulated humanoid fallback will be used */ }
    );
  }

  function findBones(root) {
    const bones = {};
    const matchers = [
      ['hips', /hips/i],
      ['spine', /spine($|_0?2$)/i],
      ['spine1', /spine1/i],
      ['spine2', /spine2/i],
      ['neck', /neck/i],
      ['head', /head($|_0?6$)/i],
      ['leftShoulder', /left.*shoulder/i],
      ['rightShoulder', /right.*shoulder/i],
      ['leftUpLeg', /left.*upleg/i],
      ['leftLeg', /left.*(?<!up)leg/i],
      ['leftFoot', /left.*foot/i],
      ['rightUpLeg', /right.*upleg/i],
      ['rightLeg', /right.*(?<!up)leg/i],
      ['rightFoot', /right.*foot/i],
      ['leftArm', /left.*(?<!fore)arm/i],
      ['leftForeArm', /left.*forearm/i],
      ['leftHand', /left.*hand($|_\d+$)/i],
      ['rightArm', /right.*(?<!fore)arm/i],
      ['rightForeArm', /right.*forearm/i],
      ['rightHand', /right.*hand($|_\d+$)/i]
    ];
    root.traverse((obj) => {
      if (!obj.name) return;
      for (const [key, rx] of matchers) {
        if (!bones[key] && rx.test(obj.name)) {
          bones[key] = {
            node: obj,
            baseQ: obj.quaternion.clone(),
            basePos: obj.position.clone()
          };
        }
      }
    });
    return bones;
  }

  // Reusable math objects (zero GC per frame) for Model-Space Bone Aiming
  const _vX = new THREE.Vector3();
  const _vY = new THREE.Vector3();
  const _vZ = new THREE.Vector3();
  const _mBasis = new THREE.Matrix4();
  const _qModel = new THREE.Quaternion();
  const _qInvParent = new THREE.Quaternion();
  const _qLocal = new THREE.Quaternion();
  const _qId = new THREE.Quaternion();

  // Build a target orientation in Character Model Space (+X=Left, +Y=Up, +Z=Forward)
  // where bone local +Y points along (dyX, dyY, dyZ) and local +Z aligns with (hzX, hzY, hzZ).
  // Converts cleanly to local quaternion relative to parentModelQ so ANY Mixamo rig
  // (T-pose, A-pose, or Kelly's mid-dance bind pose!) hits the EXACT anatomical 3D pose!
  function aimBone(b, parentModelQ, dyX, dyY, dyZ, hzX, hzY, hzZ, blend, outModelQ) {
    _vY.set(dyX, dyY, dyZ).normalize();
    _vZ.set(hzX, hzY, hzZ);
    _vX.crossVectors(_vY, _vZ);
    if (_vX.lengthSq() < 1e-5) {
      _vZ.set(0, 0, 1);
      _vX.crossVectors(_vY, _vZ);
      if (_vX.lengthSq() < 1e-5) _vX.set(1, 0, 0);
    }
    _vX.normalize();
    _vZ.crossVectors(_vX, _vY).normalize();
    _mBasis.makeBasis(_vX, _vY, _vZ);
    _qModel.setFromRotationMatrix(_mBasis);

    if (b && b.node) {
      _qInvParent.copy(parentModelQ).invert();
      _qLocal.copy(_qInvParent).multiply(_qModel);
      if (blend >= 0.99) b.node.quaternion.copy(_qLocal);
      else b.node.quaternion.slerp(_qLocal, blend);
      if (outModelQ) outModelQ.copy(parentModelQ).multiply(b.node.quaternion);
    } else if (outModelQ) {
      outModelQ.copy(parentModelQ);
    }
  }

  // Helper: rotate a 3D vector by yaw around Y and pitch around X in Character Model Space
  function rotYP(x, y, z, yaw, pitch) {
    // Pitch around X (+pitch lifts +Z toward +Y)
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const y1 = y * cp + z * sp;
    const z1 = -y * sp + z * cp;
    // Yaw around Y (+yaw turns +Z toward +X)
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    return [x * cy + z1 * sy, y1, -x * sy + z1 * cy];
  }

  // Pre-allocated chain quaternions (zero GC per frame)
  const _qHips = new THREE.Quaternion();
  const _qSp = new THREE.Quaternion();
  const _qSp1 = new THREE.Quaternion();
  const _qSp2 = new THREE.Quaternion();
  const _qNeck = new THREE.Quaternion();
  const _qLSh = new THREE.Quaternion();
  const _qLArm = new THREE.Quaternion();
  const _qLFore = new THREE.Quaternion();
  const _qRSh = new THREE.Quaternion();
  const _qRArm = new THREE.Quaternion();
  const _qRFore = new THREE.Quaternion();
  const _qLUp = new THREE.Quaternion();
  const _qLLeg = new THREE.Quaternion();
  const _qRUp = new THREE.Quaternion();
  const _qRLeg = new THREE.Quaternion();

  window.ModelLoader = {
    preload() {
      tryLoadGLB('models/enemy.glb', 'enemy');
      tryLoadGLB('models/boss.glb', 'boss');
    },

    updateProceduralRig(rig, phase, isBoss) {
      this.updateCharacterAnim(rig, { state: 'walk', phase: phase || 0, now: 0, dt: 0.1 });
    },

    updateProceduralIdle(rig, nowSec) {
      this.updateCharacterAnim(rig, { state: 'idle', phase: 0, now: nowSec || 0, dt: 0.1 });
    },

    // Full Real-Free-Fire 9-State Model-Space Skeletal Animation Engine (v9.1)!
    // Every limb is aimed in Character Model Space (+X=Left, +Y=Up, +Z=Forward) —
    // GUARANTEED: arms & gun ALWAYS in front of chest, elbows bent naturally, knees bend backward!
    // States: 'idle', 'walk', 'sprint', 'crouch', 'crouchWalk', 'jump', 'reload', 'medkit', 'knocked'
    updateCharacterAnim(rig, cfg) {
      if (!rig) return;
      const state = cfg.state || 'idle';
      const phase = cfg.phase || 0;
      const now = cfg.now || 0;
      const dt = cfg.dt || 0.016;
      const isPistol = !!cfg.isPistol;
      const isUnarmed = !!cfg.isUnarmed;
      const isFiring = !!cfg.isFiring;
      const recoil = cfg.recoil || 0;
      const pitch = Math.max(-0.52, Math.min(0.52, cfg.pitch || 0));
      const reloadProg = cfg.reloadProg || 0;
      const blend = Math.min(1, Math.max(0.18, dt * 15));
      const hipH = (rig.hips && Math.abs(rig.hips.basePos.y) > 0.1) ? Math.abs(rig.hips.basePos.y) : 1;

      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const br = Math.sin(now * 2.4) * 0.022;

      // --- 1. HIPS & TORSO ---
      let hipsYFrac = 0;       // fraction of hipH
      let hipsYaw = 0;         // twist around Y
      let hipsLean = 0.03;     // forward lean (+Z)
      let torsoLean = 0.06;    // cumulative spine forward lean
      let torsoYaw = isPistol ? -0.10 : -0.22; // classic FF bladed shooting stance!
      let headPitch = pitch * 0.55;
      let headYaw = -torsoYaw * 0.85;

      // --- 2. LEGS (angles: +fwd swings thigh FORWARD into +Z; kneeBend > 0 bends shin BACKWARD!) ---
      let lThighFwd = 0.10, lThighOut = 0.07, lKneeBend = 0.16, lFootPitch = 0.0;
      let rThighFwd = -0.12, rThighOut = 0.08, rKneeBend = 0.18, rFootPitch = 0.0;

      // --- 3. ARMS IN MODEL SPACE (+X=Left, +Y=Up, +Z=Forward) ---
      // Default: Real Free Fire Two-Handed Rifle Stance vs Weaver Pistol Stance
      // Rifle: Right hand holds trigger closer to right shoulder; Left hand reaches forward under foregrip!
      // Pistol: Both hands meet together centered straight in front of chest!
      let rArmDir = isPistol ? [0.08, -0.22, 0.97] : [-0.14, -0.78, 0.60];
      let rForeDir = isPistol ? [0.44, 0.22, 0.87] : [0.28, 0.56, 0.78];
      let rHandDir = [0.0, 0.03, 1.0];

      let lArmDir = isPistol ? [-0.08, -0.22, 0.97] : [-0.18, -0.42, 0.89];
      let lForeDir = isPistol ? [-0.46, 0.22, 0.86] : [-0.58, 0.26, 0.77];
      let lHandDir = [-0.18, 0.18, 0.96];

      if (state === 'knocked') {
        // Real FF Knockdown: hands-and-knees crawl on the ground!
        hipsYFrac = -0.58;
        hipsLean = 0.78;
        torsoLean = 1.02;
        torsoYaw = 0;
        headPitch = -0.25;
        headYaw = Math.sin(now * 2.2) * 0.15;
        lThighFwd = 1.25; lKneeBend = 2.05; lFootPitch = 0.45;
        rThighFwd = 1.05; rKneeBend = 1.95; rFootPitch = 0.45;
        const cw = Math.sin(now * 4.2) * 0.18;
        rArmDir = [-0.14, -0.78, 0.60 + cw];
        rForeDir = [0.06, -0.82, 0.56 + cw * 0.6];
        rHandDir = [0.0, -0.20, 0.98];
        lArmDir = [0.14, -0.78, 0.60 - cw];
        lForeDir = [-0.06, -0.82, 0.56 - cw * 0.6];
        lHandDir = [0.0, -0.20, 0.98];
      } else if (state === 'jump') {
        // Real FF Mid-Air Athletic Jump Tuck
        hipsYFrac = 0.06;
        torsoLean = 0.18;
        lThighFwd = 0.88; lKneeBend = 1.35; lFootPitch = -0.35;
        rThighFwd = 0.42; rKneeBend = 0.92; rFootPitch = -0.28;
      } else if (state === 'crouch' || state === 'crouchWalk') {
        // Real FF Tactical Crouch (Sit-Up Gloo / Cover Stance)
        const wAmp = state === 'crouchWalk' ? 1 : 0;
        hipsYFrac = -0.32 + Math.abs(c) * 0.025 * wAmp;
        hipsLean = 0.14;
        torsoLean = 0.24;
        lThighFwd = 1.05 + s * 0.34 * wAmp;
        lKneeBend = 1.62 + Math.max(0, s) * 0.26 * wAmp;
        lFootPitch = 0.28;
        rThighFwd = 0.88 - s * 0.34 * wAmp;
        rKneeBend = 1.52 + Math.max(0, -s) * 0.26 * wAmp;
        rFootPitch = 0.28;
      } else if (state === 'sprint') {
        // Iconic Free Fire Forward-Lean Full-Speed Sprint (Kelly Dash!)
        hipsYFrac = Math.abs(c) * 0.055 - 0.03;
        hipsYaw = -s * 0.16;
        hipsLean = 0.16;
        torsoLean = 0.34;
        torsoYaw = s * 0.18;
        headYaw = -torsoYaw * 0.6;
        headPitch = 0.04;
        lThighFwd = s * 0.88;
        lKneeBend = 0.22 + Math.max(0, Math.sin(phase - 0.55)) * 1.18;
        lFootPitch = Math.sin(phase - 0.4) * 0.34;
        rThighFwd = -s * 0.88;
        rKneeBend = 0.22 + Math.max(0, Math.sin(phase + Math.PI - 0.55)) * 1.18;
        rFootPitch = Math.sin(phase + Math.PI - 0.4) * 0.34;
        if (isUnarmed && !isFiring) {
          // Real FF Fist/Unarmed Full-Speed Athletic Arm Pumping (Kelly Dash!)
          const p = s * 0.42;
          rArmDir = [-0.14, -0.68 - p * 0.6, 0.72 - p];
          rForeDir = [0.06, 0.35 - p * 0.5, 0.92];
          rHandDir = [0.04, 0.40, 0.90];
          lArmDir = [0.14, -0.68 + p * 0.6, 0.72 + p];
          lForeDir = [-0.06, 0.35 + p * 0.5, 0.92];
          lHandDir = [-0.04, 0.40, 0.90];
        } else if (!isFiring) {
          // Iconic FF Diagonal Chest Rifle Carry while sprinting (arms pump in FRONT of chest!)
          const pump = s * 0.14;
          rArmDir = [-0.20, -0.58 + pump * 0.5, 0.78];
          rForeDir = [0.46, 0.18 + pump, 0.86];
          rHandDir = [0.48, 0.22, 0.85];
          lArmDir = [0.10, -0.46 - pump * 0.5, 0.88];
          lForeDir = [-0.36, 0.30 - pump, 0.88];
          lHandDir = [-0.25, 0.22, 0.94];
        }
      } else if (state === 'walk') {
        // Tactical Combat Jog (Steady aiming upper body + athletic stride)
        hipsYFrac = Math.abs(c) * 0.035;
        hipsYaw = -s * 0.09;
        torsoLean = 0.13;
        torsoYaw = (isPistol ? -0.08 : -0.18) + s * 0.07;
        headYaw = -torsoYaw * 0.85;
        lThighFwd = s * 0.60;
        lKneeBend = 0.16 + Math.max(0, Math.sin(phase - 0.55)) * 0.88;
        lFootPitch = Math.sin(phase - 0.35) * 0.25;
        rThighFwd = -s * 0.60;
        rKneeBend = 0.16 + Math.max(0, Math.sin(phase + Math.PI - 0.55)) * 0.88;
        rFootPitch = Math.sin(phase + Math.PI - 0.35) * 0.25;
      } else {
        // Athletic Free Fire Combat Idle with chest breathing & subtle head scan
        torsoLean = 0.06 + br;
        headYaw = -torsoYaw * 0.85 + Math.sin(now * 0.9) * 0.08;
      }

      // --- 4. OVERLAY: RELOAD & MEDKIT ---
      if (state === 'reload') {
        // Right hand tilts rifle across chest; left hand reaches hip pouch & snaps mag up!
        const rp = Math.sin(reloadProg * Math.PI); // 0 -> 1 -> 0
        rArmDir = [-0.18, -0.46, 0.86];
        rForeDir = [0.42, 0.32, 0.85];
        rHandDir = [0.35, 0.28, 0.89];
        // Left hand dips down to pouch (rp near 0.3) then lifts mag to rifle well (rp near 1)
        const dip = Math.sin(reloadProg * Math.PI * 2);
        lArmDir = [0.16 - rp * 0.22, -0.72 + rp * 0.34, 0.66 + rp * 0.24];
        lForeDir = [-0.34 * rp, -0.20 + rp * 0.56 - Math.max(0, dip) * 0.25, 0.88];
        lHandDir = [-0.25, 0.35 * rp, 0.90];
        torsoYaw = -0.14;
      } else if (state === 'medkit') {
        // Kneeling Medkit Bandage Wrap in front of chest
        hipsYFrac = -0.35;
        hipsLean = 0.18;
        torsoLean = 0.36;
        torsoYaw = 0;
        headPitch = -0.28;
        headYaw = 0;
        lThighFwd = 1.12; lKneeBend = 1.72; lFootPitch = 0.32;
        rThighFwd = 0.98; rKneeBend = 1.65; rFootPitch = 0.32;
        const wrap = Math.sin(now * 10.5) * 0.24;
        rArmDir = [-0.18, -0.58, 0.78];
        rForeDir = [0.52, 0.08 + wrap, 0.84];
        rHandDir = [0.45, 0.15, 0.88];
        lArmDir = [0.18, -0.58, 0.78];
        lForeDir = [-0.52, 0.08 - wrap, 0.84];
        lHandDir = [-0.45, 0.15, 0.88];
      }

      if (isUnarmed && state !== 'knocked' && state !== 'medkit' && state !== 'sprint') {
        // Boxing guard stance + forward punch when attacking!
        const punch = isFiring ? Math.sin(now * 28) * 0.45 : 0;
        rArmDir = [-0.12, -0.48 + punch * 0.4, 0.86 + Math.max(0, punch) * 0.3];
        rForeDir = [0.14, 0.36 + punch * 0.3, 0.92];
        lArmDir = [0.12, -0.44 - punch * 0.3, 0.88];
        lForeDir = [-0.16, 0.40, 0.90];
      }

      // --- 5. FIRING RECOIL & AIM-PITCH TRACKING ---
      let armPitch = (state === 'knocked' || state === 'medkit') ? 0 : pitch * 0.65;
      if (isFiring || recoil > 0.005) {
        const kick = Math.min(0.24, recoil * 2.2 + (isFiring ? 0.045 : 0));
        armPitch += kick * 0.7;
        torsoLean -= kick * 0.35;
      }

      // Apply aim pitch to arm & hand vectors
      if (Math.abs(armPitch) > 0.002) {
        rArmDir = rotYP(rArmDir[0], rArmDir[1], rArmDir[2], 0, armPitch * 0.65);
        rForeDir = rotYP(rForeDir[0], rForeDir[1], rForeDir[2], 0, armPitch);
        rHandDir = rotYP(rHandDir[0], rHandDir[1], rHandDir[2], 0, armPitch);
        lArmDir = rotYP(lArmDir[0], lArmDir[1], lArmDir[2], 0, armPitch * 0.65);
        lForeDir = rotYP(lForeDir[0], lForeDir[1], lForeDir[2], 0, armPitch);
        lHandDir = rotYP(lHandDir[0], lHandDir[1], lHandDir[2], 0, armPitch);
      }

      // === APPLY ALL 19 MIXAMO BONES IN STRICT PARENT -> CHILD ORDER ===

      // 1. Hips (root of skeleton)
      if (rig.hips) {
        const targetY = rig.hips.basePos.y + hipsYFrac * hipH;
        rig.hips.node.position.y += (targetY - rig.hips.node.position.y) * blend;
      }
      const hDir = rotYP(0, 1, 0, hipsYaw, -hipsLean);
      const hFwd = rotYP(0, 0, 1, hipsYaw, -hipsLean);
      aimBone(rig.hips, _qId, hDir[0], hDir[1], hDir[2], hFwd[0], hFwd[1], hFwd[2], blend, _qHips);

      // 2. Spine -> Spine1 -> Spine2 -> Neck -> Head
      const sp1Lean = torsoLean * 0.45;
      const sp1Yaw = hipsYaw + torsoYaw * 0.35;
      const spDir = rotYP(0, 1, 0, sp1Yaw, -sp1Lean);
      const spFwd = rotYP(0, 0, 1, sp1Yaw, -sp1Lean);
      aimBone(rig.spine, _qHips, spDir[0], spDir[1], spDir[2], spFwd[0], spFwd[1], spFwd[2], blend, _qSp);

      const sp2Lean = torsoLean * 0.78;
      const sp2Yaw = hipsYaw + torsoYaw * 0.70;
      const s1Dir = rotYP(0, 1, 0, sp2Yaw, -sp2Lean);
      const s1Fwd = rotYP(0, 0, 1, sp2Yaw, -sp2Lean);
      aimBone(rig.spine1, _qSp, s1Dir[0], s1Dir[1], s1Dir[2], s1Fwd[0], s1Fwd[1], s1Fwd[2], blend, _qSp1);

      const sp3Lean = torsoLean - armPitch * 0.25;
      const sp3Yaw = torsoYaw;
      const s2Dir = rotYP(0, 1, 0, sp3Yaw, -sp3Lean);
      const s2Fwd = rotYP(0, 0, 1, sp3Yaw, -sp3Lean);
      aimBone(rig.spine2, _qSp1, s2Dir[0], s2Dir[1], s2Dir[2], s2Fwd[0], s2Fwd[1], s2Fwd[2], blend, _qSp2);

      const nDir = rotYP(0, 1, 0, headYaw * 0.4, headPitch * 0.4);
      const nFwd = rotYP(0, 0, 1, headYaw * 0.4, headPitch * 0.4);
      aimBone(rig.neck, _qSp2, nDir[0], nDir[1], nDir[2], nFwd[0], nFwd[1], nFwd[2], blend, _qNeck);

      const hdDir = rotYP(0, 1, 0, headYaw, headPitch);
      const hdFwd = rotYP(0, 0, 1, headYaw, headPitch);
      aimBone(rig.head, _qNeck, hdDir[0], hdDir[1], hdDir[2], hdFwd[0], hdFwd[1], hdFwd[2], blend, null);

      // 3. Left Arm Chain (Shoulder -> Upper Arm -> Forearm -> Hand)
      // Left arm local +Z faces inward/down (palm side: [-1, -0.35, 0])
      aimBone(rig.leftShoulder, _qSp2, 0.88, -0.22, 0.42, -0.35, -0.92, 0.15, blend, _qLSh);
      aimBone(rig.leftArm, _qLSh, lArmDir[0], lArmDir[1], lArmDir[2], -0.92, -0.38, 0.05, blend, _qLArm);
      aimBone(rig.leftForeArm, _qLArm, lForeDir[0], lForeDir[1], lForeDir[2], -0.88, -0.45, 0.10, blend, _qLFore);
      aimBone(rig.leftHand, _qLFore, lHandDir[0], lHandDir[1], lHandDir[2], -0.95, 0.25, 0.0, blend, null);

      // 4. Right Arm Chain (Shoulder -> Upper Arm -> Forearm -> Hand)
      // Right arm local +Z faces inward/down (palm side: [+1, -0.35, 0])
      // Right hand local +Z = [+1, 0, 0] (palm inward), +Y = barrel forward, +X = gun UP!
      aimBone(rig.rightShoulder, _qSp2, -0.90, -0.22, 0.36, 0.35, -0.92, 0.15, blend, _qRSh);
      aimBone(rig.rightArm, _qRSh, rArmDir[0], rArmDir[1], rArmDir[2], 0.92, -0.38, 0.05, blend, _qRArm);
      aimBone(rig.rightForeArm, _qRArm, rForeDir[0], rForeDir[1], rForeDir[2], 0.92, -0.35, 0.05, blend, _qRFore);
      aimBone(rig.rightHand, _qRFore, rHandDir[0], rHandDir[1], rHandDir[2], 1.0, 0.0, 0.0, blend, null);

      // 5. Left Leg Chain (UpLeg -> Leg -> Foot)
      // Local +Y points DOWN along leg, local +Z points FORWARD (+Z)!
      const lThighY = -Math.cos(lThighFwd), lThighZ = Math.sin(lThighFwd);
      aimBone(rig.leftUpLeg, _qHips, lThighOut, lThighY, lThighZ, 0, lThighZ, -lThighY, blend, _qLUp);
      const lShinAng = lThighFwd - lKneeBend; // knee bend subtracts angle -> shin folds BACKWARD!
      const lShinY = -Math.cos(lShinAng), lShinZ = Math.sin(lShinAng);
      aimBone(rig.leftLeg, _qLUp, 0.03, lShinY, lShinZ, 0, lShinZ, -lShinY, blend, _qLLeg);
      const lFtDir = rotYP(0, -0.38, 0.92, 0, lFootPitch);
      const lFtUp = rotYP(0, 0.92, 0.38, 0, lFootPitch);
      aimBone(rig.leftFoot, _qLLeg, lFtDir[0], lFtDir[1], lFtDir[2], lFtUp[0], lFtUp[1], lFtUp[2], blend, null);

      // 6. Right Leg Chain (UpLeg -> Leg -> Foot)
      const rThighY = -Math.cos(rThighFwd), rThighZ = Math.sin(rThighFwd);
      aimBone(rig.rightUpLeg, _qHips, -rThighOut, rThighY, rThighZ, 0, rThighZ, -rThighY, blend, _qRUp);
      const rShinAng = rThighFwd - rKneeBend;
      const rShinY = -Math.cos(rShinAng), rShinZ = Math.sin(rShinAng);
      aimBone(rig.rightLeg, _qRUp, -0.03, rShinY, rShinZ, 0, rShinZ, -rShinY, blend, _qRLeg);
      const rFtDir = rotYP(0, -0.38, 0.92, 0, rFootPitch);
      const rFtUp = rotYP(0, 0.92, 0.38, 0, rFootPitch);
      aimBone(rig.rightFoot, _qRLeg, rFtDir[0], rFtDir[1], rFtDir[2], rFtUp[0], rFtUp[1], rFtUp[2], blend, null);
    },

    buildEnemyVisual(isBoss, isZombie = false) {
      const sc = isBoss ? 1.32 : 1.0;
      const g = new THREE.Group();
      const key = isBoss ? 'boss' : 'enemy';
      const gltf = isZombie ? null : (cache[key] || (isBoss ? cache.enemy : null));

      let mixer = null;
      let rig = null;
      let flashMat = null;
      let limbs = null;
      let bodyHit, headHit;

      if (gltf && gltf.scene) {
        const model = (THREE.SkeletonUtils && THREE.SkeletonUtils.clone)
          ? THREE.SkeletonUtils.clone(gltf.scene)
          : gltf.scene.clone(true);

        // Normalize height to ~1.95m * sc and ground feet at y=0
        const box = new THREE.Box3().setFromObject(model);
        const h = Math.max(0.1, box.max.y - box.min.y);
        const norm = (1.95 * sc) / h;
        model.scale.setScalar(norm);
        model.position.y = -box.min.y * norm;

        model.traverse((obj) => {
          if (obj.isSkinnedMesh || obj.isMesh) {
            obj.frustumCulled = false;
            if (obj.material) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              mats.forEach((m) => {
                if (m.emissive) m.emissive.setHex(isBoss ? 0x331c00 : 0x260808);
              });
            }
          }
        });
        g.add(model);
        // High-visibility Red Tactical Ring at enemy feet + floating Red Chevron
        const enRing = new THREE.Mesh(
          new THREE.RingGeometry(0.52 * sc, 0.72 * sc, 20),
          new THREE.MeshBasicMaterial({ color: isBoss ? 0xffbb22 : 0xff2233, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
        );
        enRing.rotation.x = -Math.PI / 2;
        enRing.position.y = 0.07;
        g.add(enRing);

        const hasRealAnim = gltf.animations && gltf.animations.length > 0 && gltf.animations[0].duration > 0.05;
        if (hasRealAnim) {
          mixer = new THREE.AnimationMixer(model);
          mixer.clipAction(gltf.animations[0]).play();
        } else {
          // Rigged T-pose model -> drive real Mixamo bones procedurally!
          rig = findBones(model);
          if (rig.rightHand && rig.rightHand.node) {
            // Attach a tactical 3D rifle in the soldier's right hand
            const gunScale = rig.hips && rig.hips.basePos.y > 10 ? 100 : 1;
            const rifle = new THREE.Group();
            const rMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, metalness: 0.78, roughness: 0.28 });
            const accent = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x450a0a, metalness: 0.5, roughness: 0.35 });
            // rightHand local: +Y = barrel forward, +X = gun UP, +Z = palm inward
            const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.08 * gunScale, 0.74 * gunScale, 0.055 * gunScale), rMat);
            barrel.position.set(0.04 * gunScale, 0.22 * gunScale, 0.02 * gunScale);
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025 * gunScale, 0.36 * gunScale, 0.04 * gunScale), accent);
            rail.position.set(0.09 * gunScale, 0.20 * gunScale, 0.02 * gunScale);
            const mag = new THREE.Mesh(new THREE.BoxGeometry(0.16 * gunScale, 0.07 * gunScale, 0.042 * gunScale), rMat);
            mag.position.set(-0.07 * gunScale, 0.24 * gunScale, 0.02 * gunScale);
            rifle.add(barrel, rail, mag);
            rig.rightHand.node.add(rifle);
          }
          // Apply initial combat pose immediately so frame 0 is never T-pose
          this.updateProceduralRig(rig, 0, isBoss);
        }

        if (isBoss) {
          const aura = new THREE.Mesh(
            new THREE.TorusGeometry(0.95, 0.06, 8, 24),
            new THREE.MeshBasicMaterial({ color: 0xffbb22 })
          );
          aura.rotation.x = Math.PI / 2;
          aura.position.y = 2.35 * sc;
          g.add(aura);
        }

        // Clean invisible hitboxes for accurate Body & Headshot detection
        const invMat = new THREE.MeshBasicMaterial({ visible: false });
        bodyHit = new THREE.Mesh(new THREE.CylinderGeometry(0.45 * sc, 0.52 * sc, 1.45 * sc, 8), invMat);
        bodyHit.position.y = 0.75 * sc;
        bodyHit.userData = { part: 'body' };
        headHit = new THREE.Mesh(new THREE.SphereGeometry(0.34 * sc, 8, 8), invMat);
        headHit.position.y = 1.78 * sc;
        headHit.userData = { part: 'head' };
        g.add(bodyHit, headHit);
      } else {
        // Articulated Animated 3D Tactical Humanoid fallback
        flashMat = new THREE.MeshStandardMaterial({
          color: isZombie ? 0x1e3a1e : (isBoss ? 0x1e1326 : 0x1b2232),
          emissive: isZombie ? 0x0a2e0a : 0x000000,
          roughness: 0.58,
          metalness: 0.25
        });
        const skinMat = new THREE.MeshStandardMaterial({ color: isZombie ? 0x65a30d : 0xd69f7e, roughness: 0.65 });
        const pantsMat = new THREE.MeshStandardMaterial({ color: 0x141821, roughness: 0.8 });
        const accentMat = new THREE.MeshStandardMaterial({
          color: isBoss ? 0xffb824 : 0xe63946,
          emissive: isBoss ? 0x663800 : 0x4a0810,
          roughness: 0.4,
          metalness: 0.45
        });
        const hairMat = new THREE.MeshStandardMaterial({ color: 0x11131a, roughness: 0.75 });
        const shadesMat = new THREE.MeshBasicMaterial({ color: isZombie ? 0xa3e635 : (isBoss ? 0xffd43b : 0xff2e3d) });
        const gunMat = new THREE.MeshStandardMaterial({ color: 0x2a303c, metalness: 0.75, roughness: 0.3 });

        const legL = new THREE.Group(); legL.position.set(-0.18 * sc, 0.85 * sc, 0);
        const legLMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * sc, 0.1 * sc, 0.85 * sc, 8), pantsMat);
        legLMesh.position.y = -0.42 * sc; legLMesh.userData = { part: 'body' };
        legL.add(legLMesh); g.add(legL);

        const legR = new THREE.Group(); legR.position.set(0.18 * sc, 0.85 * sc, 0);
        const legRMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * sc, 0.1 * sc, 0.85 * sc, 8), pantsMat);
        legRMesh.position.y = -0.42 * sc; legRMesh.userData = { part: 'body' };
        legR.add(legRMesh); g.add(legR);

        bodyHit = new THREE.Mesh(new THREE.BoxGeometry(0.58 * sc, 0.72 * sc, 0.32 * sc), flashMat);
        bodyHit.position.y = 1.22 * sc; bodyHit.userData = { part: 'body' };
        g.add(bodyHit);

        const vest = new THREE.Mesh(new THREE.BoxGeometry(0.61 * sc, 0.18 * sc, 0.35 * sc), accentMat);
        vest.position.y = 1.32 * sc; vest.userData = { part: 'body' };
        g.add(vest);

        const armL = new THREE.Group(); armL.position.set(-0.39 * sc, 1.5 * sc, 0);
        const armLMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * sc, 0.085 * sc, 0.68 * sc, 8), flashMat);
        armLMesh.position.y = -0.32 * sc; armLMesh.userData = { part: 'body' };
        armL.add(armLMesh); g.add(armL);

        const armR = new THREE.Group(); armR.position.set(0.39 * sc, 1.5 * sc, 0);
        const armRMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * sc, 0.085 * sc, 0.68 * sc, 8), flashMat);
        armRMesh.position.y = -0.28 * sc; armRMesh.rotation.x = -0.9; armRMesh.userData = { part: 'body' };
        const enemyGun = new THREE.Mesh(new THREE.BoxGeometry(0.09 * sc, 0.12 * sc, 0.62 * sc), gunMat);
        enemyGun.position.set(0, -0.34 * sc, 0.38 * sc);
        armR.add(armRMesh, enemyGun); g.add(armR);

        headHit = new THREE.Mesh(new THREE.SphereGeometry(0.24 * sc, 12, 12), skinMat);
        headHit.position.y = 1.82 * sc; headHit.userData = { part: 'head' };
        g.add(headHit);

        const hair = new THREE.Mesh(new THREE.SphereGeometry(0.255 * sc, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
        hair.position.y = 1.85 * sc; hair.userData = { part: 'head' };
        g.add(hair);

        const shades = new THREE.Mesh(new THREE.BoxGeometry(0.32 * sc, 0.1 * sc, 0.12 * sc), shadesMat);
        shades.position.set(0, 1.83 * sc, 0.2 * sc); shades.userData = { part: 'head' };
        g.add(shades);

        if (isBoss) {
          const aura = new THREE.Mesh(
            new THREE.TorusGeometry(0.95, 0.06, 8, 24),
            new THREE.MeshBasicMaterial({ color: 0xffbb22 })
          );
          aura.rotation.x = Math.PI / 2; aura.position.y = 2.45 * sc;
          g.add(aura);
        }

        limbs = { legL, legR, armL, armR };
      }

      return { group: g, body: bodyHit, head: headHit, mixer, rig, flashMat, limbs, sc };
    },

    buildPlayerHero() {
      // Alok-style 3D tactical hero visible in 3rd-Person (TPP) mode
      const g = new THREE.Group();
      const jacketMat = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.5, metalness: 0.3 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc82c, emissive: 0x5c3c00, roughness: 0.3, metalness: 0.75 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.75 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a07b, roughness: 0.6 });
      const hairMat = new THREE.MeshStandardMaterial({ color: 0x0e1017, roughness: 0.7 });
      const glowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const gunMat = new THREE.MeshStandardMaterial({ color: 0x262d38, metalness: 0.8, roughness: 0.25 });

      const legL = new THREE.Group(); legL.position.set(-0.16, 0.84, 0);
      const lMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.84, 8), pantsMat);
      lMesh.position.y = -0.42; legL.add(lMesh); g.add(legL);

      const legR = new THREE.Group(); legR.position.set(0.16, 0.84, 0);
      const rMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.84, 8), pantsMat);
      rMesh.position.y = -0.42; legR.add(rMesh); g.add(legR);

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.32), jacketMat);
      torso.position.y = 1.2; g.add(torso);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.14, 0.35), goldMat);
      stripe.position.y = 1.36; g.add(stripe);

      const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.18), new THREE.MeshStandardMaterial({ color: 0x232938, roughness: 0.6 }));
      backpack.position.set(0, 1.26, 0.22); g.add(backpack);
      const bpGlow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.04), glowMat);
      bpGlow.position.set(0, 1.32, 0.32); g.add(bpGlow);

      const armL = new THREE.Group(); armL.position.set(-0.37, 1.48, 0);
      const alMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.66, 8), jacketMat);
      alMesh.position.y = -0.31; armL.add(alMesh); g.add(armL);

      const armR = new THREE.Group(); armR.position.set(0.37, 1.48, 0);
      const arMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.64, 8), jacketMat);
      arMesh.position.y = -0.26; arMesh.rotation.x = 0.85;
      const heroGun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.64), gunMat);
      heroGun.position.set(0, -0.3, -0.38);
      const heroGunAccent = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.28), goldMat);
      heroGunAccent.position.set(0, -0.24, -0.45);
      armR.add(arMesh, heroGun, heroGunAccent); g.add(armR);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 12), skinMat);
      head.position.y = 1.8; g.add(head);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.245, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
      hair.position.y = 1.83; g.add(hair);
      // Glowing DJ headphones ring
      const hpL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 10), goldMat);
      hpL.rotation.z = Math.PI / 2; hpL.position.set(-0.23, 1.8, 0); g.add(hpL);
      const hpR = hpL.clone(); hpR.position.x = 0.23; g.add(hpR);

      // Wrap procedural fallback meshes so real 3D Kelly GLB replaces them seamlessly
      const fallbackGroup = new THREE.Group();
      while (g.children.length > 0) fallbackGroup.add(g.children[0]);
      g.add(fallbackGroup);

      const heroObj = {
        group: g, fallbackGroup, limbs: { legL, legR, armL, armR },
        gunAccent: heroGunAccent, jacketMat, goldMat, glowMat,
        kellyLoaded: false, kellyModel: null, rig: null, mixer: null, danceAction: null
      };

      // Load real 3D Kelly character (models/kelly.glb) + attach AK-47 Evil Dragon in her right hand
      if (THREE.GLTFLoader) {
        const loader = new THREE.GLTFLoader();
        loader.load(
          'models/kelly.glb',
          (gltf) => {
            const model = gltf.scene;
            // Remove any embedded lights or cameras inside the GLB so they don't blow out lighting or lag GPU
            const toRemove = [];
            model.traverse((obj) => {
              if (obj.isLight || obj.isCamera || /sun|camera/i.test(obj.name || '')) toRemove.push(obj);
              if (obj.isSkinnedMesh || obj.isMesh) {
                obj.frustumCulled = false;
                obj.castShadow = false;
                obj.receiveShadow = false;
              }
            });
            toRemove.forEach((o) => { if (o.parent) o.parent.remove(o); });

            // Apply standing base pose (animations[1]) ONCE if present so Kelly starts upright (NOT mid-dance!)
            if (gltf.animations && gltf.animations.length > 1) {
              const baseMixer = new THREE.AnimationMixer(model);
              const baseAct = baseMixer.clipAction(gltf.animations[1]);
              baseAct.play();
              baseMixer.update(0.01);
              baseMixer.stopAllAction();
            }

            // Compute exact human height from skeleton bones (Head to Feet = 89.2cm -> 1.78m) so feet sit at y=0
            model.updateMatrixWorld(true);
            let headY = 0, footY = 9999;
            model.traverse((o) => {
              const n = (o.name || '').toLowerCase();
              if (n.includes('head_end') || n.includes('head_06')) {
                const wp = new THREE.Vector3(); o.getWorldPosition(wp);
                if (wp.y > headY) headY = wp.y;
              }
              if (n.includes('foot')) {
                const wp = new THREE.Vector3(); o.getWorldPosition(wp);
                if (wp.y < footY) footY = wp.y;
              }
            });
            const skelH = (headY > 10 && footY < 9999) ? Math.max(10, headY) : 89.2;
            const norm = 1.78 / skelH;
            model.scale.setScalar(norm);
            model.position.set(0, 0, 0);
            // Face forward (-Z) away from over-the-shoulder TPP camera
            model.rotation.y = Math.PI;

            const rig = findBones(model);
            // Normalize hips & spine upright so she never leans from dance pose
            if (rig.hips) rig.hips.baseQ.identity();
            heroObj.rig = rig;
            heroObj.kellyModel = model;

            if (gltf.animations && gltf.animations.length > 0 && gltf.animations[0].duration > 0.1) {
              const mixer = new THREE.AnimationMixer(model);
              const act = mixer.clipAction(gltf.animations[0]);
              act.setEffectiveWeight(0);
              act.play();
              act.paused = true;
              heroObj.mixer = mixer;
              heroObj.danceAction = act;
            }

            // Attach real 3D AK-47 Evil Dragon right into Kelly's right hand + muzzle point
            if (rig.rightHand && rig.rightHand.node) {
              const akLoader = new THREE.GLTFLoader();
              akLoader.load('models/ak47_dragon.glb', (akGltf) => {
                const ak = akGltf.scene;
                const ab = new THREE.Box3().setFromObject(ak);
                const asz = new THREE.Vector3(); ab.getSize(asz);
                const aScale = (0.84 / Math.max(0.05, asz.x, asz.z)) / norm;
                ak.scale.setScalar(aScale);
                // Map AK +X (barrel) -> rightHand +Y (forward), AK +Y (top) -> rightHand +X (up), AK +Z -> rightHand -Z
                const akM = new THREE.Matrix4().makeBasis(
                  new THREE.Vector3(0, 1, 0),
                  new THREE.Vector3(1, 0, 0),
                  new THREE.Vector3(0, 0, -1)
                );
                ak.quaternion.setFromRotationMatrix(akM);
                ak.position.set(0.04 / norm, 0.20 / norm, 0.02 / norm);
                rig.rightHand.node.add(ak);
                heroObj.handGun = ak;
              }, undefined, () => {});
            }

            window.ModelLoader.updateProceduralIdle(rig, 0);
            fallbackGroup.visible = false;
            g.add(model);
            heroObj.kellyLoaded = true;
            console.log('[Real 3D Hero Loaded] models/kelly.glb norm=' + norm.toFixed(4));
          },
          undefined,
          () => { /* Keep procedural hero fallback if kelly.glb missing */ }
        );
      }

      g.visible = false;
      return heroObj;
    },

    buildTeammateBot() {
      // AI Squad Teammate (Kelly Neon inspired — yellow/cyan jacket + glowing visor)
      const g = new THREE.Group();
      const jacketMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5, metalness: 0.2 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0aa82, roughness: 0.62 });
      const hairMat = new THREE.MeshStandardMaterial({ color: 0x1a1510, roughness: 0.72 });
      const cyanMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
      const gunMat = new THREE.MeshStandardMaterial({ color: 0x262d38, metalness: 0.75, roughness: 0.3 });

      const legL = new THREE.Group(); legL.position.set(-0.15, 0.82, 0);
      const lMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.088, 0.82, 8), pantsMat);
      lMesh.position.y = -0.41; legL.add(lMesh); g.add(legL);

      const legR = new THREE.Group(); legR.position.set(0.15, 0.82, 0);
      const rMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.088, 0.82, 8), pantsMat);
      rMesh.position.y = -0.41; legR.add(rMesh); g.add(legR);

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.68, 0.28), jacketMat);
      torso.position.y = 1.16; g.add(torso);

      const armL = new THREE.Group(); armL.position.set(-0.34, 1.44, 0);
      const alMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.62, 8), jacketMat);
      alMesh.position.y = -0.3; armL.add(alMesh); g.add(armL);

      const armR = new THREE.Group(); armR.position.set(0.34, 1.44, 0);
      const arMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.62, 8), jacketMat);
      arMesh.position.y = -0.24; arMesh.rotation.x = -0.85;
      const botGun = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, 0.56), gunMat);
      botGun.position.set(0, -0.3, 0.36);
      armR.add(arMesh, botGun); g.add(armR);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), skinMat);
      head.position.y = 1.74; g.add(head);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.235, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
      hair.position.y = 1.77; g.add(hair);

      const fallbackGroup = new THREE.Group();
      while (g.children.length > 0) fallbackGroup.add(g.children[0]);
      g.add(fallbackGroup);

      // Glowing Blue Ally Ring at feet
      const allyRing = new THREE.Mesh(
        new THREE.RingGeometry(0.48, 0.68, 22),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
      );
      allyRing.rotation.x = -Math.PI / 2;
      allyRing.position.y = 0.06;
      g.add(allyRing);

      // Ally floating diamond marker
      const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), cyanMat.clone());
      marker.position.y = 2.35; g.add(marker);

      const botObj = {
        group: g, fallbackGroup, limbs: { legL, legR, armL, armR },
        marker, allyRing, rig: null, mixer: null, soldierUpgraded: false
      };
      this.upgradeTeammateModel(botObj);
      return botObj;
    },

    upgradeTeammateModel(bot) {
      if (!bot || bot.soldierUpgraded || !cache.enemy || !cache.enemy.scene) return false;
      const model = (THREE.SkeletonUtils && THREE.SkeletonUtils.clone)
        ? THREE.SkeletonUtils.clone(cache.enemy.scene)
        : cache.enemy.scene.clone(true);
      const box = new THREE.Box3().setFromObject(model);
      const h = Math.max(0.1, box.max.y - box.min.y);
      const norm = 1.9 / h;
      model.scale.setScalar(norm);
      model.position.y = -box.min.y * norm;
      model.traverse((obj) => {
        if (obj.isSkinnedMesh || obj.isMesh) {
          obj.frustumCulled = false;
          obj.castShadow = false;
        }
      });
      const hasRealAnim = cache.enemy.animations && cache.enemy.animations.length > 0 && cache.enemy.animations[0].duration > 0.05;
      if (hasRealAnim) {
        bot.mixer = new THREE.AnimationMixer(model);
        bot.mixer.clipAction(cache.enemy.animations[0]).play();
      } else {
        bot.rig = findBones(model);
        if (bot.rig.rightHand && bot.rig.rightHand.node) {
          const gunScale = bot.rig.hips && bot.rig.hips.basePos.y > 10 ? 100 : 1;
          const rifle = new THREE.Group();
          const rMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.28 });
          const cyan = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, metalness: 0.5, roughness: 0.3 });
          const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.08 * gunScale, 0.72 * gunScale, 0.055 * gunScale), rMat);
          barrel.position.set(0.04 * gunScale, 0.22 * gunScale, 0.02 * gunScale);
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025 * gunScale, 0.34 * gunScale, 0.04 * gunScale), cyan);
          rail.position.set(0.09 * gunScale, 0.20 * gunScale, 0.02 * gunScale);
          const mag = new THREE.Mesh(new THREE.BoxGeometry(0.15 * gunScale, 0.07 * gunScale, 0.042 * gunScale), rMat);
          mag.position.set(-0.07 * gunScale, 0.24 * gunScale, 0.02 * gunScale);
          rifle.add(barrel, rail, mag);
          bot.rig.rightHand.node.add(rifle);
        }
        this.updateProceduralIdle(bot.rig, 0);
      }
      if (bot.fallbackGroup) bot.fallbackGroup.visible = false;
      bot.group.add(model);
      bot.soldierUpgraded = true;
      return true;
    },

    buildTacticalJeep() {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3f4f3c, roughness: 0.65, metalness: 0.35 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.75, metalness: 0.4 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, roughness: 0.15 });
      const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
      const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2e3d });

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.95, 4.4), bodyMat);
      chassis.position.y = 0.98; g.add(chassis);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 1.35), bodyMat);
      hood.position.set(0, 1.38, -1.4); g.add(hood);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.95, 2.2), darkMat);
      cabin.position.set(0, 1.9, 0.3); g.add(cabin);
      const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.68, 0.1), glassMat);
      windshield.position.set(0, 1.92, -0.82); g.add(windshield);

      const wheels = [];
      [[-1.22, -1.35], [1.22, -1.35], [-1.22, 1.35], [1.22, 1.35]].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.42, 14), darkMat);
        w.rotation.z = Math.PI / 2; w.position.set(wx, 0.52, wz);
        g.add(w); wheels.push(w);
      });

      const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.1), headMat);
      hlL.position.set(-0.78, 1.15, -2.22); g.add(hlL);
      const hlR = hlL.clone(); hlR.position.x = 0.78; g.add(hlR);

      const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.1), tailMat);
      tlL.position.set(-0.78, 1.15, 2.22); g.add(tlL);
      const tlR = tlL.clone(); tlR.position.x = 0.78; g.add(tlR);

      // Headlight beam light
      const beam = new THREE.PointLight(0xfff3b0, 1.6, 18);
      beam.position.set(0, 1.5, -3.2); g.add(beam);

      return { group: g, wheels, heading: 0, speed: 0 };
    },

    buildParachuteCanopy() {
      const chute = new THREE.Group();
      const canopy = new THREE.Mesh(
        new THREE.SphereGeometry(2.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        new THREE.MeshStandardMaterial({ color: 0xff6b22, side: THREE.DoubleSide, roughness: 0.65 })
      );
      canopy.position.y = 2.6;
      const stripe = new THREE.Mesh(
        new THREE.SphereGeometry(2.53, 16, 6, 0, Math.PI * 2, 0.2, 0.28),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide })
      );
      stripe.position.y = 2.6;
      const ropeMat = new THREE.LineBasicMaterial({ color: 0xf8fafc });
      [[-1.8, -1.5], [1.8, -1.5], [-1.8, 1.5], [1.8, 1.5]].forEach(([rx, rz]) => {
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(rx * 0.2, 0.2, rz * 0.2), new THREE.Vector3(rx, 2.6, rz)]),
          ropeMat
        );
        chute.add(line);
      });
      chute.add(canopy, stripe);
      chute.visible = false;
      return chute;
    }
  };
})();
