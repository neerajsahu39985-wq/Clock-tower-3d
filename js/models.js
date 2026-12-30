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

  // Reusable math objects (zero GC per frame)
  const _axX = new THREE.Vector3(1, 0, 0);
  const _axY = new THREE.Vector3(0, 1, 0);
  const _axZ = new THREE.Vector3(0, 0, 1);
  const _q1 = new THREE.Quaternion();
  const _qTarget = new THREE.Quaternion();

  function setBoneDelta(b, dx, dy, dz, blend = 1) {
    if (!b) return;
    _qTarget.copy(b.baseQ);
    if (dx) { _q1.setFromAxisAngle(_axX, dx); _qTarget.multiply(_q1); }
    if (dy) { _q1.setFromAxisAngle(_axY, dy); _qTarget.multiply(_q1); }
    if (dz) { _q1.setFromAxisAngle(_axZ, dz); _qTarget.multiply(_q1); }
    if (blend >= 0.99) b.node.quaternion.copy(_qTarget);
    else b.node.quaternion.slerp(_qTarget, blend);
  }

  window.ModelLoader = {
    preload() {
      tryLoadGLB('models/enemy.glb', 'enemy');
      tryLoadGLB('models/boss.glb', 'boss');
    },

    updateProceduralRig(rig, phase, isBoss) {
      if (!rig) return;
      const s = Math.sin(phase);
      const c = Math.cos(phase);

      // Legs stride forward/backward + natural backward knee bend
      setBoneDelta(rig.leftUpLeg, s * 0.72, 0, 0);
      setBoneDelta(rig.rightUpLeg, -s * 0.72, 0, 0);
      setBoneDelta(rig.leftLeg, -(0.22 + Math.max(0, Math.sin(phase + 0.55)) * 0.88), 0, 0);
      setBoneDelta(rig.rightLeg, -(0.22 + Math.max(0, Math.sin(phase + Math.PI + 0.55)) * 0.88), 0, 0);

      // Lower arms out of T-pose into natural tactical combat running pose
      // Left arm swings forward opposite to left leg; right arm holds rifle aimed forward
      setBoneDelta(rig.leftArm, 0.58, 0, -0.35 + s * 0.42);
      setBoneDelta(rig.leftForeArm, 0, 0, -0.95);
      setBoneDelta(rig.rightArm, 0.52, 0, 0.68 - s * 0.14);
      setBoneDelta(rig.rightForeArm, 0, 0, 0.82);

      // Forward combat lean + torso counter-twist
      setBoneDelta(rig.spine, 0.14, -s * 0.12, 0);

      // Running hip bounce
      if (rig.hips) {
        const bounce = Math.abs(c) * (rig.hips.basePos.y > 10 ? 3.8 : 0.045);
        rig.hips.node.position.y = rig.hips.basePos.y + bounce;
      }
    },

    updateProceduralIdle(rig, nowSec) {
      if (!rig) return;
      const br = Math.sin(nowSec * 2.2) * 0.03;
      setBoneDelta(rig.leftUpLeg, 0.04, 0, -0.05);
      setBoneDelta(rig.rightUpLeg, -0.04, 0, 0.05);
      setBoneDelta(rig.leftLeg, -0.08, 0, 0);
      setBoneDelta(rig.rightLeg, -0.08, 0, 0);
      setBoneDelta(rig.leftArm, 0.45, 0, -0.65);
      setBoneDelta(rig.leftForeArm, 0, 0, -0.75);
      setBoneDelta(rig.rightArm, 0.48, 0, 0.65);
      setBoneDelta(rig.rightForeArm, 0, 0, 0.78);
      setBoneDelta(rig.spine, 0.05 + br, 0, 0);
      if (rig.hips) rig.hips.node.position.y = rig.hips.basePos.y;
    },

    // Full Real-Free-Fire 9-State Smooth Slerp Character Animation Engine!
    // States: 'idle', 'walk', 'sprint', 'crouch', 'crouchWalk', 'jump', 'reload', 'medkit', 'knocked'
    updateCharacterAnim(rig, cfg) {
      if (!rig) return;
      const state = cfg.state || 'idle';
      const phase = cfg.phase || 0;
      const now = cfg.now || 0;
      const dt = cfg.dt || 0.016;
      const isPistol = !!cfg.isPistol;
      const isFiring = !!cfg.isFiring;
      const recoil = cfg.recoil || 0;
      const pitch = Math.max(-0.55, Math.min(0.55, cfg.pitch || 0));
      const reloadProg = cfg.reloadProg || 0;
      const blend = Math.min(1, dt * 14);
      const hipUnit = (rig.hips && rig.hips.basePos.y > 10) ? 100 : 1;
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const br = Math.sin(now * 2.4) * 0.025;

      // Default neutral neck/head/shoulders
      let hipsYOff = 0, hipsRotX = 0, hipsRotY = 0;
      let spX = 0.06, sp1X = 0.04, sp2X = -pitch * 0.45, sp2Y = 0;
      let headX = -pitch * 0.35, headY = 0;
      let lUpX = 0.05, lUpZ = -0.04, lLegX = -0.1, lFootX = 0.05;
      let rUpX = -0.05, rUpZ = 0.04, rLegX = -0.1, rFootX = 0.05;

      // Two-handed Rifle Grip (default) vs Weaver Pistol Grip (Desert Eagle)
      let lArmX = isPistol ? 0.85 : 0.72, lArmY = isPistol ? 0.45 : 0.52, lArmZ = isPistol ? -0.35 : -0.45;
      let lForeX = 0.15, lForeZ = isPistol ? -0.85 : -1.08;
      let rArmX = isPistol ? 0.92 : 0.78, rArmY = isPistol ? -0.12 : -0.18, rArmZ = isPistol ? 0.25 : 0.42;
      let rForeX = 0.1, rForeZ = isPistol ? 0.35 : 0.82;

      if (state === 'knocked') {
        // Real FF Knockdown: drop onto knees & prop up on arms, slight crawl sway
        hipsYOff = -0.44 * hipUnit;
        hipsRotX = 0.48;
        spX = 0.35; sp1X = 0.22; sp2X = -0.18; headX = -0.32;
        lUpX = 1.15; lLegX = -1.75; lFootX = 0.4;
        rUpX = 0.95; rLegX = -1.65; rFootX = 0.4;
        const cw = Math.sin(now * 3.8) * 0.12;
        lArmX = 0.95 + cw; lArmZ = -0.3; lForeZ = -0.35;
        rArmX = 0.95 - cw; rArmZ = 0.3; rForeZ = 0.35;
      } else if (state === 'jump') {
        // Real FF Mid-Air Athletic Jump Tuck
        hipsYOff = 0.08 * hipUnit;
        spX = 0.16; sp1X = 0.08;
        lUpX = 0.82; lLegX = -1.15; lFootX = -0.32;
        rUpX = 0.38; rLegX = -0.72; rFootX = -0.25;
        lArmX = 0.55; lArmZ = -0.68; lForeZ = -0.92;
        rArmX = 0.62; rArmZ = 0.55; rForeZ = 0.78;
      } else if (state === 'crouch' || state === 'crouchWalk') {
        // Real FF Tactical Crouch (Sit-Up Gloo / Cover Stance)
        const walkAmp = state === 'crouchWalk' ? 1 : 0;
        hipsYOff = (-0.34 + Math.abs(c) * 0.03 * walkAmp) * hipUnit;
        spX = 0.28; sp1X = 0.16; sp2X = -0.18 - pitch * 0.4; headX = -0.16 - pitch * 0.3;
        lUpX = 0.92 + s * 0.36 * walkAmp; lLegX = -1.42 - Math.max(0, s) * 0.32 * walkAmp; lFootX = 0.42;
        rUpX = 0.78 - s * 0.36 * walkAmp; rLegX = -1.32 - Math.max(0, -s) * 0.32 * walkAmp; rFootX = 0.42;
      } else if (state === 'sprint') {
        // Iconic Free Fire Full-Speed Forward-Lean Sprint (Kelly Dash style!)
        hipsYOff = (Math.abs(c) * 0.068 - 0.03) * hipUnit;
        hipsRotY = -s * 0.16;
        spX = 0.26; sp1X = 0.16; sp2X = 0.04; sp2Y = s * 0.18;
        headX = -0.22;
        lUpX = s * 0.96; lLegX = -(0.28 + Math.max(0, Math.sin(phase + 0.5)) * 1.12); lFootX = Math.sin(phase - 0.4) * 0.38;
        rUpX = -s * 0.96; rLegX = -(0.28 + Math.max(0, Math.sin(phase + Math.PI + 0.5)) * 1.12); rFootX = Math.sin(phase + Math.PI - 0.4) * 0.38;
        if (!isFiring) {
          // Carry rifle diagonally across chest while sprinting!
          lArmX = 0.65 + s * 0.38; lArmY = 0.42; lArmZ = -0.45; lForeZ = -1.15;
          rArmX = 0.58 - s * 0.22; rArmY = -0.28; rArmZ = 0.52; rForeZ = 1.05;
        }
      } else if (state === 'walk') {
        // Tactical Combat Jog (Steady upper body aiming + athletic stride)
        hipsYOff = (Math.abs(c) * 0.042) * hipUnit;
        hipsRotY = -s * 0.09;
        spX = 0.14; sp1X = 0.08; sp2Y = s * 0.09;
        lUpX = s * 0.68; lLegX = -(0.18 + Math.max(0, Math.sin(phase + 0.55)) * 0.84); lFootX = Math.sin(phase - 0.35) * 0.28;
        rUpX = -s * 0.68; rLegX = -(0.18 + Math.max(0, Math.sin(phase + Math.PI + 0.55)) * 0.84); rFootX = Math.sin(phase + Math.PI - 0.35) * 0.28;
      } else {
        // Athletic Free Fire Combat Idle with breathing & subtle scan
        spX = 0.06 + br; sp1X = 0.04 + br;
        headY = Math.sin(now * 0.9) * 0.08;
        lUpX = 0.12; lLegX = -0.18; lFootX = 0.06;
        rUpX = -0.08; rLegX = -0.14; rFootX = 0.08;
      }

      // Overlay Real Two-Handed Magazine Reload Animation!
      if (state === 'reload') {
        const rp = Math.sin(reloadProg * Math.PI);
        rArmX = 0.82; rArmY = -0.35; rArmZ = 0.52; rForeZ = 1.12;
        lArmX = 0.42 + rp * 0.55; lArmY = 0.25 + rp * 0.45; lArmZ = -0.35 - (1 - rp) * 0.35; lForeZ = -0.65 - rp * 0.65;
        sp2Y = -0.12 * rp;
      } else if (state === 'medkit') {
        // Kneeling Medkit Bandage Wrap Animation!
        hipsYOff = -0.36 * hipUnit;
        spX = 0.34; sp1X = 0.18; headX = 0.24;
        lUpX = 0.96; lLegX = -1.5; rUpX = 0.86; rLegX = -1.45;
        const wrap = Math.sin(now * 10.5) * 0.28;
        lArmX = 0.95 + wrap; lArmY = 0.45; lArmZ = -0.35; lForeZ = -1.25;
        rArmX = 0.95 - wrap; rArmY = -0.45; rArmZ = 0.35; rForeZ = 1.25;
      }

      // Firing Recoil Kickback on Upper Body & Arms!
      if (isFiring || recoil > 0.005) {
        const kick = Math.min(0.28, recoil * 2.6 + (isFiring ? 0.05 : 0));
        sp2X -= kick * 0.45;
        rArmX += kick * 0.85;
        lArmX += kick * 0.65;
      }

      // Apply all 17 Mixamo bones smoothly via Slerp!
      if (rig.hips) {
        rig.hips.node.position.y += ((rig.hips.basePos.y + hipsYOff) - rig.hips.node.position.y) * blend;
        setBoneDelta(rig.hips, hipsRotX, hipsRotY, 0, blend);
      }
      setBoneDelta(rig.spine, spX, 0, 0, blend);
      setBoneDelta(rig.spine1, sp1X, 0, 0, blend);
      setBoneDelta(rig.spine2, sp2X, sp2Y, 0, blend);
      setBoneDelta(rig.neck, headX * 0.35, headY * 0.35, 0, blend);
      setBoneDelta(rig.head, headX * 0.65, headY * 0.65, 0, blend);

      setBoneDelta(rig.leftShoulder, 0, 0, -0.06, blend);
      setBoneDelta(rig.rightShoulder, 0, 0, 0.06, blend);
      setBoneDelta(rig.leftArm, lArmX, lArmY, lArmZ, blend);
      setBoneDelta(rig.leftForeArm, lForeX, 0, lForeZ, blend);
      setBoneDelta(rig.rightArm, rArmX, rArmY, rArmZ, blend);
      setBoneDelta(rig.rightForeArm, rForeX, 0, rForeZ, blend);

      setBoneDelta(rig.leftUpLeg, lUpX, 0, lUpZ, blend);
      setBoneDelta(rig.leftLeg, lLegX, 0, 0, blend);
      setBoneDelta(rig.leftFoot, lFootX, 0, 0, blend);
      setBoneDelta(rig.rightUpLeg, rUpX, 0, rUpZ, blend);
      setBoneDelta(rig.rightLeg, rLegX, 0, 0, blend);
      setBoneDelta(rig.rightFoot, rFootX, 0, 0, blend);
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
            const rMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, metalness: 0.75, roughness: 0.3 });
            const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.06 * gunScale, 0.09 * gunScale, 0.68 * gunScale), rMat);
            barrel.position.set(0, 0.06 * gunScale, 0.24 * gunScale);
            const mag = new THREE.Mesh(new THREE.BoxGeometry(0.045 * gunScale, 0.16 * gunScale, 0.07 * gunScale), rMat);
            mag.position.set(0, -0.05 * gunScale, 0.22 * gunScale);
            rifle.add(barrel, mag);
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
                const aScale = (0.82 / Math.max(0.05, asz.x, asz.z)) / norm;
                ak.scale.setScalar(aScale);
                ak.rotation.set(0, -Math.PI / 2, 0);
                ak.position.set(0, 0.04 / norm, 0.16 / norm);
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
          const rMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.7, roughness: 0.3 });
          const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.06 * gunScale, 0.09 * gunScale, 0.65 * gunScale), rMat);
          barrel.position.set(0, 0.06 * gunScale, 0.24 * gunScale);
          rifle.add(barrel);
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
