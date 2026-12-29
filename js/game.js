(function () {
  const SFX = window.GameAudio;
  const $ = (id) => document.getElementById(id);

  // Scene & Renderer
  const container = $('game-container');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a14);
  scene.fog = new THREE.FogExp2(0x090d1b, 0.014);

  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 210);
  scene.add(camera);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  // Lighting
  scene.add(new THREE.HemisphereLight(0x4c6ca8, 0x1a1d28, 0.88));
  const moonDir = new THREE.DirectionalLight(0x9ec0ff, 0.78);
  moonDir.position.set(-24, 38, 20); scene.add(moonDir);
  const fireLight = new THREE.PointLight(0xff6b22, 3.3, 66);
  fireLight.position.set(0, 19, -33); scene.add(fireLight);

  // Textures, Expanded Map & 3D Models
  const tex = window.createGameTextures();
  const ARENA_HALF = 44;
  const mapData = window.buildClockTowerMap(scene, tex, ARENA_HALF);
  window.ModelLoader.preload();

  // Weapon Definitions (AK-47, MP40, AWM Sniper)
  const WEAPONS = {
    ak47: {
      name: 'AK-47', mode: 'AUTO', rate: 0.14, recoil: 0.045,
      bodyDmg: [36, 46], headDmg: [98, 118], tracer: 0xffe066,
      zoomFov: 44, scopeTag: '2X AK-47', color: 0xffb824, barrelLen: 0.36
    },
    mp40: {
      name: 'MP40', mode: 'RAPID SMG', rate: 0.075, recoil: 0.028,
      bodyDmg: [22, 29], headDmg: [62, 76], tracer: 0x5ceeff,
      zoomFov: 48, scopeTag: '2X MP40', color: 0x38bdf8, barrelLen: 0.22
    },
    awm: {
      name: 'AWM', mode: 'SNIPER', rate: 0.92, recoil: 0.11,
      bodyDmg: [130, 155], headDmg: [360, 410], tracer: 0xff5a36,
      zoomFov: 20, scopeTag: '6X AWM', color: 0x22c55e, barrelLen: 0.58
    },
    m1887: {
      name: 'M1887 GOLD', mode: 'SHOTGUN', rate: 0.58, recoil: 0.095,
      bodyDmg: [34, 42], headDmg: [82, 98], pellets: 5, spread: 0.055,
      tracer: 0xffd43b, zoomFov: 56, scopeTag: 'IRON M1887', color: 0xfacc15, barrelLen: 0.30
    }
  };
  let curWpnKey = 'ak47';

  // First-Person Gun
  const gunGroup = new THREE.Group();
  const gunMatDark = new THREE.MeshStandardMaterial({ color: 0x1c212b, metalness: 0.72, roughness: 0.28 });
  const gunMatAccent = new THREE.MeshStandardMaterial({ color: 0xffb824, emissive: 0x4a2800, metalness: 0.8, roughness: 0.25 });
  const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.56), gunMatDark);
  const gunBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.36), gunMatAccent);
  gunBarrel.position.set(0, 0.025, -0.34);
  const gunMag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.09), gunMatAccent);
  gunMag.position.set(0, -0.12, -0.05); gunMag.rotation.x = 0.25;
  const gunScope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.24, 10), gunMatDark);
  gunScope.rotation.x = Math.PI / 2; gunScope.position.set(0, 0.1, -0.08);
  gunScope.visible = false;
  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffde59, transparent: true, opacity: 0 }));
  muzzleFlash.position.set(0, 0.025, -0.56);
  const muzzleLight = new THREE.PointLight(0xffca40, 0, 10);
  muzzleLight.position.set(0, 0.025, -0.6);
  gunGroup.add(gunBody, gunBarrel, gunMag, gunScope, muzzleFlash, muzzleLight);
  gunGroup.position.set(0.28, -0.26, -0.45);
  camera.add(gunGroup);

  // 3rd-Person Hero Character (visible in TPP mode)
  const playerHero = window.ModelLoader.buildPlayerHero();
  scene.add(playerHero.group);

  // Alok Aura 3D Ring (follows player on ground)
  const alokRing = new THREE.Mesh(
    new THREE.RingGeometry(1.7, 2.35, 36),
    new THREE.MeshBasicMaterial({ color: 0xffd84d, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  alokRing.rotation.x = -Math.PI / 2;
  alokRing.position.y = 0.08;
  alokRing.visible = false;
  scene.add(alokRing);

  // Safe Zone Ring
  const zoneMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 20, 56, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x00d9ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
  );
  zoneMesh.position.y = 10; scene.add(zoneMesh);

  // State
  let playing = false, yaw = 0, pitch = 0;
  let playerPos = new THREE.Vector3(0, 1.72, 24);
  let playerVy = 0, onGround = true;
  let hp = 200, maxHp = 200, glooLeft = 5, medLeft = 4, medTimer = 0;
  let alokActive = 0, alokCooldown = 0;
  let scoped = false, tppMode = false, heroWalkPhase = 0;
  let m1887Unlocked = false;
  let airdropTimer = 0, airdropDropped = false;
  let airdropPlane = null, airdropCrate = null;
  let fireCooldown = 0, isFiring = false, recoilKick = 0;
  let wave = 1, kills = 0, headshots = 0, totalDamage = 0, matchStartTime = 0;
  let zoneRadius = 43, zoneTarget = 42, zoneDmgTimer = 0;
  let enemies = [], glooWalls = [], tracers = [], enemyBullets = [], shards = [];

  const keys = {};
  let joyVec = { x: 0, y: 0 }, joyTouchId = null, lookTouchId = null;
  let lastLookX = 0, lastLookY = 0, mouseLook = false;

  const hud = $('hud'), touchLayer = $('touch-layer'), crosshair = $('crosshair');
  const startOverlay = $('start-overlay'), endOverlay = $('end-overlay');
  const scopeOverlay = $('scope-overlay');
  const radarCtx = $('radar').getContext('2d');

  function showToast(msg) {
    const el = $('banner-toast');
    el.textContent = msg; el.style.opacity = '1';
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { el.style.opacity = '0'; }, 1900);
  }
  function popDamage(amount, isHs) {
    const el = document.createElement('div');
    el.className = 'dmg-pop' + (isHs ? ' hs' : '');
    el.textContent = isHs ? `${amount} HEADSHOT!` : `${amount}`;
    el.style.marginLeft = ((Math.random() - 0.5) * 44) + 'px';
    $('fx-layer').appendChild(el);
    setTimeout(() => el.remove(), 660);
  }
  function flashHitmarker(isHs) {
    const hm = $('hitmarker');
    hm.className = isHs ? 'headshot' : ''; hm.style.opacity = '1';
    clearTimeout(flashHitmarker._t);
    flashHitmarker._t = setTimeout(() => { hm.style.opacity = '0'; }, 120);
  }
  function pulseScreen(id, ms = 180) {
    const el = $(id); el.style.opacity = '1';
    clearTimeout(el._t); el._t = setTimeout(() => { el.style.opacity = '0'; }, ms);
  }

  function setScoped(on) {
    scoped = !!on;
    const w = WEAPONS[curWpnKey];
    scopeOverlay.classList.toggle('active', scoped);
    $('btn-scope').classList.toggle('active', scoped);
    $('scope-tag').textContent = w.scopeTag;
    crosshair.style.display = (playing && !scoped) ? 'block' : 'none';
    SFX.scope(scoped);
  }

  function selectWeapon(key) {
    if (!WEAPONS[key]) return;
    if (key === 'm1887' && !m1887Unlocked) {
      showToast('AIRDROP LOOT KARO TO UNLOCK M1887!');
      return;
    }
    curWpnKey = key;
    const w = WEAPONS[key];
    gunMatAccent.color.setHex(w.color);
    if (playerHero.gunAccent) playerHero.gunAccent.material.color.setHex(w.color);
    gunBarrel.scale.z = w.barrelLen / 0.36;
    gunScope.visible = (key === 'awm');
    $('ammo-lbl').textContent = `${w.name} • ${w.mode}`;
    $('scope-tag').textContent = w.scopeTag;
    document.querySelectorAll('.wpn-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.wpn === key);
    });
    if (scoped) setScoped(false);
    SFX.switchWpn();
    if (playing) showToast(`${w.name} EQUIPPED!`);
  }

  function activateAlok() {
    if (!playing || alokActive > 0 || alokCooldown > 0) return;
    alokActive = 8.0;
    alokCooldown = 16.0;
    alokRing.visible = true;
    $('alok-vignette').style.opacity = '1';
    SFX.alok();
    showToast('ALOK: DROP THE BEAT! (+SPEED +HEAL)');
    updateHud();
  }

  function toggleTPP() {
    tppMode = !tppMode;
    const btn = $('btn-cam');
    if (btn) {
      btn.textContent = tppMode ? 'FPP' : 'TPP';
      btn.classList.toggle('tpp-on', tppMode);
    }
    if (tppMode && scoped) setScoped(false);
    if (playing) showToast(tppMode ? '3RD-PERSON (TPP) ON' : '1ST-PERSON (FPP) ON');
  }

  function launchAirdrop() {
    if (airdropDropped) return;
    airdropDropped = true;
    SFX.plane();
    showToast('AIRDROP PLANE INCOMING! WATCH THE SKY');

    const plane = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x374151, metalness: 0.6, roughness: 0.35 });
    const fuse = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 9.2), hullMat);
    const wings = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.28, 2.2), hullMat);
    wings.position.set(0, 0.1, -0.4);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.24, 1.4), hullMat);
    tail.position.set(0, 0.7, 3.8);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.8, 1.4), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    fin.position.set(0, 1.2, 3.8);
    const lightL = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2233 }));
    lightL.position.set(-5.7, 0.2, -0.4);
    const lightR = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22ff66 }));
    lightR.position.set(5.7, 0.2, -0.4);
    plane.add(fuse, wings, tail, fin, lightL, lightR);

    const dropX = (Math.random() - 0.5) * 14;
    const dropZ = (Math.random() - 0.5) * 10 + 4;
    plane.position.set(dropX, 27, -65);
    scene.add(plane);
    airdropPlane = { group: plane, dropX, dropZ, dropped: false };
  }

  function spawnAirdropCrate(x, z) {
    const cg = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 1.75, 1.75),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.35, roughness: 0.45 })
    );
    box.position.y = 0.88;
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(1.88, 0.36, 1.88),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.4, roughness: 0.4 })
    );
    lid.position.y = 1.65;
    const goldBand = new THREE.Mesh(
      new THREE.BoxGeometry(1.82, 0.22, 1.82),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    goldBand.position.y = 0.9;

    const chute = new THREE.Group();
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, side: THREE.DoubleSide, roughness: 0.8 })
    );
    canopy.position.y = 4.6;
    const ropeMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0 });
    [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]].forEach(([rx, rz]) => {
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(rx * 0.38, 1.8, rz * 0.38), new THREE.Vector3(rx, 4.7, rz)]),
        ropeMat
      );
      chute.add(line);
    });
    chute.add(canopy);

    // Tall red smoke flare beam so player spots the Airdrop easily
    const smoke = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.55, 22, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff2e3d, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })
    );
    smoke.position.y = 11.5;
    smoke.visible = false;

    cg.add(box, lid, goldBand, chute, smoke);
    cg.position.set(x, 25, z);
    scene.add(cg);
    airdropCrate = { group: cg, chute, smoke, landed: false, x, z };
  }

  function drawEnemyHp(e) {
    const ctx = e.hpC.getContext('2d');
    ctx.clearRect(0, 0, 64, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(0, 0, 64, 10);
    const pct = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = e.isBoss ? '#ffbb22' : '#ff2e3d';
    ctx.fillRect(2, 2, 60 * pct, 6);
    e.hpTex.needsUpdate = true;
  }

  function spawnEnemy(isBoss = false) {
    const vis = window.ModelLoader.buildEnemyVisual(isBoss);
    const g = vis.group;

    const hpC = document.createElement('canvas'); hpC.width = 64; hpC.height = 10;
    const hpTex = new THREE.CanvasTexture(hpC);
    const hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTex, depthTest: false }));
    hpSprite.scale.set(1.4 * vis.sc, 0.22 * vis.sc, 1);
    hpSprite.position.y = 2.45 * vis.sc;
    g.add(hpSprite);

    let sx = 0, sz = 0;
    for (let k = 0; k < 20; k++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 18 + Math.random() * 18;
      sx = Math.cos(ang) * dist; sz = Math.sin(ang) * dist;
      if (Math.hypot(sx - playerPos.x, sz - playerPos.z) > 14) break;
    }
    g.position.set(sx, 0, sz);
    scene.add(g);

    const maxH = isBoss ? 380 : (115 + (wave - 1) * 22);
    const eObj = {
      group: g, body: vis.body, head: vis.head, mixer: vis.mixer, rig: vis.rig,
      flashMat: vis.flashMat, limbs: vis.limbs,
      hpSprite, hpC, hpTex, hp: maxH, maxHp: maxH, isBoss,
      speed: isBoss ? 3.7 : (3.0 + wave * 0.45 + Math.random() * 0.6),
      shootTimer: 1.2 + Math.random() * 1.4,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      hitFlash: 0, walkPhase: Math.random() * Math.PI * 2
    };
    g.traverse((o) => { if (o.userData && o.userData.part) o.userData.enemy = eObj; });
    drawEnemyHp(eObj);
    enemies.push(eObj);
  }

  function spawnWave(w) {
    wave = w;
    if (w === 1) {
      zoneTarget = 42; for (let i = 0; i < 4; i++) spawnEnemy(false);
      showToast('WAVE 1 — SHADOW RAIDERS INCOMING!');
    } else if (w === 2) {
      zoneTarget = 30; for (let i = 0; i < 6; i++) spawnEnemy(false);
      showToast('WAVE 2 — SAFE ZONE SHRINKING!');
    } else {
      zoneTarget = 20; for (let i = 0; i < 6; i++) spawnEnemy(false); spawnEnemy(true);
      showToast('FINAL WAVE — BOSS DETECTED!');
    }
    SFX.wave(); updateHud();
  }

  function deployGlooWall() {
    if (!playing || glooLeft <= 0) return;
    glooLeft--; SFX.gloo();
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const pos = playerPos.clone().addScaledVector(fwd, 3.6);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 2.7, 0.36),
      new THREE.MeshStandardMaterial({ map: tex.glooTex, color: 0x3beeff, emissive: 0x094866, transparent: true, opacity: 0.78, roughness: 0.15, metalness: 0.3 })
    );
    mesh.position.set(pos.x, 1.35, pos.z); mesh.rotation.y = yaw;
    scene.add(mesh);
    glooWalls.push({ mesh, hp: 160, maxHp: 160, pos: new THREE.Vector3(pos.x, 1.35, pos.z) });
    showToast('GLOO WALL DEPLOYED!'); updateHud();
  }

  function useMedkit() {
    if (!playing || medLeft <= 0 || medTimer > 0 || hp >= maxHp) return;
    medLeft--; medTimer = 1.25; SFX.med();
    $('med-progress-wrap').style.opacity = '1';
    showToast('FAST MEDKIT ACTIVE...'); updateHud();
  }

  const raycaster = new THREE.Raycaster();
  function spawnTracer(from, to, color = 0xffe066) {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    scene.add(line); tracers.push({ line, life: 0.09 });
  }
  function spawnShards(pos, color) {
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), new THREE.MeshBasicMaterial({ color }));
      m.position.copy(pos); scene.add(m);
      shards.push({ mesh: m, vel: new THREE.Vector3((Math.random()-0.5)*7, 2+Math.random()*5, (Math.random()-0.5)*7), life: 0.45 });
    }
  }

  function fireGun() {
    if (!playing || fireCooldown > 0) return;
    const w = WEAPONS[curWpnKey];
    fireCooldown = w.rate; recoilKick = w.recoil;
    muzzleFlash.material.opacity = 0.95; muzzleLight.intensity = curWpnKey === 'awm' ? 8.5 : 5.5;
    SFX.shoot(curWpnKey);

    const targets = [];
    enemies.forEach((e) => {
      e.group.traverse((o) => { if (o.isMesh && o.userData && o.userData.part) targets.push(o); });
    });

    const startWorld = new THREE.Vector3();
    if (scoped || tppMode) {
      startWorld.set(playerPos.x, playerPos.y - 0.18, playerPos.z);
    } else {
      muzzleFlash.getWorldPosition(startWorld);
    }

    const pellets = w.pellets || 1;
    const spread = w.spread || 0;
    const dmgTotals = new Map();
    const hsFlags = new Map();
    let anyHs = false;

    for (let pi = 0; pi < pellets; pi++) {
      const sx = spread ? (Math.random() - 0.5) * spread * 2 : 0;
      const sy = spread ? (Math.random() - 0.5) * spread * 2 : 0;
      raycaster.setFromCamera(new THREE.Vector2(sx, sy), camera);
      const hits = raycaster.intersectObjects(targets, false);
      let endWorld = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, pellets > 1 ? 38 : 95);

      if (hits.length > 0) {
        const hit = hits[0]; endWorld = hit.point;
        const e = hit.object.userData.enemy;
        if (e) {
          const isHs = hit.object.userData.part === 'head';
          const range = isHs ? w.headDmg : w.bodyDmg;
          const dmg = range[0] + Math.floor(Math.random() * (range[1] - range[0] + 1));
          dmgTotals.set(e, (dmgTotals.get(e) || 0) + dmg);
          if (isHs) { hsFlags.set(e, true); anyHs = true; }
          spawnShards(hit.point, isHs ? 0xffd43b : 0xff3b30);
        }
      }
      spawnTracer(startWorld, endWorld, w.tracer);
    }

    if (dmgTotals.size > 0) {
      if (anyHs) SFX.headshot(); else SFX.hit();
      flashHitmarker(anyHs);
      dmgTotals.forEach((dmg, e) => {
        const isHs = !!hsFlags.get(e);
        if (isHs) headshots++;
        e.hp -= dmg; totalDamage += dmg; e.hitFlash = 0.12;
        popDamage(dmg, isHs);
        drawEnemyHp(e);
        if (e.hp <= 0) {
          kills++; SFX.kill();
          spawnShards(e.group.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xff2233);
          scene.remove(e.group);
          enemies = enemies.filter((x) => x !== e);
          if (enemies.length === 0) {
            if (wave < 3) {
              glooLeft = Math.min(8, glooLeft + 2); medLeft = Math.min(6, medLeft + 1);
              setTimeout(() => { if (playing) spawnWave(wave + 1); }, 900);
            } else { endMatch(true); }
          }
        }
      });
      updateHud();
    }
  }

  function resolvePlayerCollision(pos) {
    const r = 0.65;
    pos.x = Math.max(-ARENA_HALF + 1.5, Math.min(ARENA_HALF - 1.5, pos.x));
    pos.z = Math.max(-ARENA_HALF + 1.5, Math.min(ARENA_HALF - 1.5, pos.z));
    for (const c of mapData.colliders) {
      if (pos.x + r > c.minX && pos.x - r < c.maxX && pos.z + r > c.minZ && pos.z - r < c.maxZ) {
        const dx1 = Math.abs((pos.x + r) - c.minX), dx2 = Math.abs(c.maxX - (pos.x - r));
        const dz1 = Math.abs((pos.z + r) - c.minZ), dz2 = Math.abs(c.maxZ - (pos.z - r));
        const m = Math.min(dx1, dx2, dz1, dz2);
        if (m === dx1) pos.x = c.minX - r; else if (m === dx2) pos.x = c.maxX + r;
        else if (m === dz1) pos.z = c.minZ - r; else pos.z = c.maxZ + r;
      }
    }
  }

  function updateHud() {
    const pct = Math.max(0, (hp / maxHp) * 100);
    const fill = $('hp-fill'); fill.style.width = pct + '%'; fill.className = pct < 35 ? 'low' : '';
    $('hp-text').textContent = `${Math.ceil(Math.max(0, hp))} / ${maxHp}`;
    $('wave-lbl').textContent = `WAVE ${wave} / 3`;
    $('alive-lbl').textContent = `ALIVE: ${enemies.length}`;
    $('kills-lbl').textContent = kills; $('hs-lbl').textContent = headshots;
    $('gloo-cnt').textContent = glooLeft; $('med-cnt').textContent = medLeft;
    $('zone-lbl').textContent = `SAFE ZONE: ${Math.round((zoneRadius / 43) * 100)}%`;

    const alokBtn = $('btn-alok'), alokLbl = $('alok-cd');
    if (alokActive > 0) {
      alokLbl.textContent = Math.ceil(alokActive) + 's';
      alokBtn.classList.add('active'); alokBtn.classList.remove('cooling');
    } else if (alokCooldown > 0) {
      alokLbl.textContent = Math.ceil(alokCooldown) + 's';
      alokBtn.classList.remove('active'); alokBtn.classList.add('cooling');
    } else {
      alokLbl.textContent = 'RDY';
      alokBtn.classList.remove('active', 'cooling');
    }
  }

  function drawRadar() {
    const ctx = radarCtx, w = 164, h = 164, cx = 82, cy = 82, scale = 1.65;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(8,14,24,0.65)'; ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#00d9ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, zoneRadius * scale, 0, Math.PI * 2); ctx.stroke();
    enemies.forEach((e) => {
      const dx = (e.group.position.x - playerPos.x) * scale, dz = (e.group.position.z - playerPos.z) * scale;
      const cos = Math.cos(-yaw), sin = Math.sin(-yaw);
      const rx = dx * cos - dz * sin, ry = dx * sin + dz * cos;
      if (Math.hypot(rx, ry) < 74) {
        ctx.fillStyle = e.isBoss ? '#ffbb22' : '#ff323e';
        ctx.beginPath(); ctx.arc(cx + rx, cy + ry, e.isBoss ? 6 : 4, 0, Math.PI * 2); ctx.fill();
      }
    });
    ctx.fillStyle = alokActive > 0 ? '#ffd84d' : '#58f29c'; ctx.beginPath();
    ctx.moveTo(cx, cy - 8); ctx.lineTo(cx - 5, cy + 6); ctx.lineTo(cx + 5, cy + 6); ctx.closePath(); ctx.fill();
  }

  function clearEntities() {
    enemies.forEach((e) => scene.remove(e.group));
    glooWalls.forEach((g) => scene.remove(g.mesh));
    tracers.forEach((t) => scene.remove(t.line));
    enemyBullets.forEach((b) => scene.remove(b.mesh));
    shards.forEach((s) => scene.remove(s.mesh));
    if (airdropPlane) { scene.remove(airdropPlane.group); airdropPlane = null; }
    if (airdropCrate) { scene.remove(airdropCrate.group); airdropCrate = null; }
    enemies = []; glooWalls = []; tracers = []; enemyBullets = []; shards = [];
  }

  function startMatch() {
    SFX.ensure(); clearEntities();
    playerPos.set(0, 1.72, 24); playerVy = 0; onGround = true; yaw = 0; pitch = 0;
    hp = maxHp; glooLeft = 5; medLeft = 4; medTimer = 0;
    alokActive = 0; alokCooldown = 0; alokRing.visible = false;
    $('alok-vignette').style.opacity = '0';
    m1887Unlocked = false;
    const mBtn = $('btn-m1887');
    if (mBtn) { mBtn.classList.add('locked'); mBtn.classList.remove('gold-unlocked'); }
    airdropTimer = 8.0; airdropDropped = false;
    kills = 0; headshots = 0; totalDamage = 0; zoneRadius = 43; zoneTarget = 42; isFiring = false;
    matchStartTime = performance.now(); playing = true;
    selectWeapon('ak47'); setScoped(false);
    startOverlay.style.display = 'none'; endOverlay.style.display = 'none';
    hud.style.display = 'block'; touchLayer.style.display = 'block'; crosshair.style.display = 'block';
    $('med-progress-wrap').style.opacity = '0';
    spawnWave(1); updateHud();
  }

  function endMatch(win) {
    playing = false; isFiring = false; setScoped(false);
    alokRing.visible = false; $('alok-vignette').style.opacity = '0'; playerHero.group.visible = false;
    const elapsed = Math.max(1, Math.round((performance.now() - matchStartTime) / 1000));
    hud.style.display = 'none'; touchLayer.style.display = 'none'; crosshair.style.display = 'none';
    endOverlay.style.display = 'flex';
    $('end-tag').textContent = win ? 'VICTORY' : 'DEFEATED';
    $('end-title').textContent = win ? 'BOOYAH!' : 'ELIMINATED';
    $('end-sub').textContent = win ? 'Clock Tower safe hai — tumne sabhi Shadow Raiders ko hara diya!' : 'Shadow Raiders ne gher liya! AWM Scope + Alok Aura use karke phir try karo.';
    $('st-kills').textContent = kills; $('st-hs').textContent = headshots;
    $('st-dmg').textContent = totalDamage; $('st-time').textContent = elapsed + 's';
    if (win) SFX.booyah();
  }

  $('btn-play').addEventListener('click', startMatch);
  $('btn-retry').addEventListener('click', startMatch);
  $('btn-mute').addEventListener('click', () => { $('btn-mute').textContent = SFX.toggleMute() ? '🔇' : '🔊'; });
  $('btn-cam').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); toggleTPP(); });
  $('btn-cam').addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); SFX.ensure(); toggleTPP(); }, { passive: false });

  document.querySelectorAll('.wpn-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); selectWeapon(btn.dataset.wpn); });
    btn.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); SFX.ensure(); selectWeapon(btn.dataset.wpn); }, { passive: false });
  });

  const joyZone = $('joy-zone'), joyKnob = $('joy-knob');
  function setJoyFromTouch(t) {
    const rect = $('joy-base').getBoundingClientRect();
    let dx = t.clientX - (rect.left + rect.width / 2), dy = t.clientY - (rect.top + rect.height / 2);
    const maxR = 44, d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    joyVec.x = dx / maxR; joyVec.y = dy / maxR;
  }
  joyZone.addEventListener('touchstart', (e) => { SFX.ensure(); if (joyTouchId === null && e.changedTouches.length > 0) { joyTouchId = e.changedTouches[0].identifier; setJoyFromTouch(e.changedTouches[0]); } }, { passive: true });
  joyZone.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === joyTouchId) { setJoyFromTouch(t); break; } }, { passive: true });
  function endJoy(e) { for (const t of e.changedTouches) if (t.identifier === joyTouchId) { joyTouchId = null; joyVec.x = 0; joyVec.y = 0; joyKnob.style.transform = 'translate(0px, 0px)'; } }
  joyZone.addEventListener('touchend', endJoy); joyZone.addEventListener('touchcancel', endJoy);

  const lookZone = $('look-zone');
  lookZone.addEventListener('touchstart', (e) => { SFX.ensure(); if (lookTouchId === null && e.changedTouches.length > 0) { lookTouchId = e.changedTouches[0].identifier; lastLookX = e.changedTouches[0].clientX; lastLookY = e.changedTouches[0].clientY; } }, { passive: true });
  lookZone.addEventListener('touchmove', (e) => {
    const sens = scoped ? 0.0022 : 0.0055;
    for (const t of e.changedTouches) if (t.identifier === lookTouchId) {
      const dx = t.clientX - lastLookX, dy = t.clientY - lastLookY;
      lastLookX = t.clientX; lastLookY = t.clientY;
      yaw -= dx * sens; pitch = Math.max(-0.82, Math.min(0.85, pitch - dy * sens * 0.85));
    }
  }, { passive: true });
  function endLook(e) { for (const t of e.changedTouches) if (t.identifier === lookTouchId) lookTouchId = null; }
  lookZone.addEventListener('touchend', endLook); lookZone.addEventListener('touchcancel', endLook);

  lookZone.addEventListener('mousedown', (e) => {
    if (!playing) return; SFX.ensure();
    if (e.button === 2) { setScoped(!scoped); return; }
    mouseLook = true; lastLookX = e.clientX; lastLookY = e.clientY; isFiring = true;
  });
  lookZone.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('mousemove', (e) => {
    if (!playing || !mouseLook) return;
    const sens = scoped ? 0.0018 : 0.0048;
    const dx = e.clientX - lastLookX, dy = e.clientY - lastLookY;
    lastLookX = e.clientX; lastLookY = e.clientY;
    yaw -= dx * sens; pitch = Math.max(-0.82, Math.min(0.85, pitch - dy * sens * 0.88));
  });
  window.addEventListener('mouseup', () => { mouseLook = false; isFiring = false; });

  const fireBtn = $('btn-fire');
  fireBtn.addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); isFiring = true; fireBtn.classList.add('pressed'); }, { passive: false });
  fireBtn.addEventListener('touchend', () => { isFiring = false; fireBtn.classList.remove('pressed'); });
  fireBtn.addEventListener('touchcancel', () => { isFiring = false; fireBtn.classList.remove('pressed'); });
  fireBtn.addEventListener('mousedown', (e) => { e.stopPropagation(); SFX.ensure(); isFiring = true; });

  $('btn-scope').addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); setScoped(!scoped); }, { passive: false });
  $('btn-scope').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); setScoped(!scoped); });
  $('btn-alok').addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); activateAlok(); }, { passive: false });
  $('btn-alok').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); activateAlok(); });
  $('btn-gloo').addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); deployGlooWall(); }, { passive: false });
  $('btn-gloo').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); deployGlooWall(); });
  $('btn-med').addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); useMedkit(); }, { passive: false });
  $('btn-med').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); useMedkit(); });

  function doJump() { if (playing && onGround) { playerVy = 7.6; onGround = false; SFX.jump(); } }
  $('btn-jump').addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); doJump(); }, { passive: false });
  $('btn-jump').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); doJump(); });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true; if (!playing) return;
    if (e.code === 'Space') doJump();
    if (e.code === 'Digit1') selectWeapon('ak47');
    if (e.code === 'Digit2') selectWeapon('mp40');
    if (e.code === 'Digit3') selectWeapon('awm');
    if (e.code === 'Digit4') selectWeapon('m1887');
    if (e.code === 'KeyC') toggleTPP();
    if (e.code === 'KeyF') setScoped(!scoped);
    if (e.code === 'KeyR') activateAlok();
    if (e.code === 'KeyE' || e.code === 'KeyQ') deployGlooWall();
    if (e.code === 'KeyH' || e.code === 'Digit4') useMedkit();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  let prev = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;

    const rp = mapData.rainGeo.attributes.position.array;
    for (let i = 0; i < mapData.RAIN_CNT; i++) { rp[i * 3 + 1] -= 22 * dt; if (rp[i * 3 + 1] < 0) rp[i * 3 + 1] = 30; }
    mapData.rainGeo.attributes.position.needsUpdate = true;

    const fp = mapData.fireGeo.attributes.position.array;
    for (let i = 0; i < mapData.FIRE_CNT; i++) { fp[i * 3 + 1] += 4.2 * dt; if (fp[i * 3 + 1] > 33) fp[i * 3 + 1] = 15 + Math.random() * 4; }
    mapData.fireGeo.attributes.position.needsUpdate = true;
    fireLight.intensity = 2.9 + Math.sin(now * 0.011) * 0.55;

    if (!playing) {
      const a = now * 0.00024;
      camera.fov = 72; camera.updateProjectionMatrix();
      camera.position.set(Math.sin(a) * 26, 10.5, Math.cos(a) * 26 - 4);
      camera.lookAt(0, 8, -22); gunGroup.visible = false; playerHero.group.visible = false;
      zoneMesh.scale.set(zoneRadius, 1, zoneRadius);
      renderer.render(scene, camera); return;
    }

    // Smooth Sniper Scope FOV Zoom
    const targetFov = scoped ? WEAPONS[curWpnKey].zoomFov : 72;
    if (Math.abs(camera.fov - targetFov) > 0.2) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 14);
      camera.updateProjectionMatrix();
    }

    // Alok Skill ("Drop the Beat") Timer, Auto-Heal & Rotating Ring
    if (alokActive > 0) {
      alokActive = Math.max(0, alokActive - dt);
      hp = Math.min(maxHp, hp + 12 * dt);
      alokRing.position.set(playerPos.x, 0.09, playerPos.z);
      alokRing.rotation.z = now * 0.003;
      const pulse = 1 + Math.sin(now * 0.01) * 0.1;
      alokRing.scale.set(pulse, pulse, 1);
      if (alokActive <= 0) {
        alokRing.visible = false;
        $('alok-vignette').style.opacity = '0';
      }
    } else if (alokCooldown > 0) {
      alokCooldown = Math.max(0, alokCooldown - dt);
    }

    gunGroup.visible = !scoped && !tppMode;
    playerHero.group.visible = tppMode && !scoped;
    let mx = joyVec.x, mz = joyVec.y;
    if (keys['KeyW'] || keys['ArrowUp']) mz -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) mz += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
    const mag = Math.hypot(mx, mz); if (mag > 1) { mx /= mag; mz /= mag; }

    const baseSpd = alokActive > 0 ? 11.2 : 8.5;
    const spd = scoped ? baseSpd * 0.58 : baseSpd;
    const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw), rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
    playerPos.x += (rightX * mx - fwdX * mz) * spd * dt;
    playerPos.z += (rightZ * mx - fwdZ * mz) * spd * dt;
    resolvePlayerCollision(playerPos);

    playerVy -= 19.5 * dt; playerPos.y += playerVy * dt;
    if (playerPos.y <= 1.72) { playerPos.y = 1.72; playerVy = 0; onGround = true; }

    if (zoneRadius > zoneTarget) zoneRadius = Math.max(zoneTarget, zoneRadius - 0.85 * dt);
    zoneMesh.scale.set(zoneRadius, 1, zoneRadius);
    const outside = Math.hypot(playerPos.x, playerPos.z) > zoneRadius;
    $('zone-vignette').style.opacity = outside ? '1' : '0';
    if (outside) {
      zoneDmgTimer += dt;
      if (zoneDmgTimer > 0.7) { zoneDmgTimer = 0; hp -= 6; pulseScreen('dmg-vignette', 160); updateHud(); if (hp <= 0) endMatch(false); }
    }

    if (medTimer > 0) {
      medTimer -= dt;
      $('med-progress-bar').style.width = (Math.min(1, 1 - medTimer / 1.25) * 100) + '%';
      if (medTimer <= 0) { hp = Math.min(maxHp, hp + 75); $('med-progress-wrap').style.opacity = '0'; pulseScreen('heal-vignette', 320); showToast('+75 HP RESTORED!'); updateHud(); }
    }

    fireCooldown = Math.max(0, fireCooldown - dt);
    if (isFiring) fireGun();
    recoilKick = Math.max(0, recoilKick - dt * 0.28);
    muzzleFlash.material.opacity = Math.max(0, muzzleFlash.material.opacity - dt * 16);
    muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 45);
    const bob = mag > 0.1 ? Math.sin(now * 0.012) * 0.016 : 0;
    gunGroup.position.set(0.28, -0.26 + bob, -0.45 + recoilKick * 1.6);
    gunGroup.rotation.x = recoilKick * 2.2;

    // Airdrop countdown & animation
    if (!airdropDropped) {
      airdropTimer -= dt;
      if (airdropTimer <= 0 || wave >= 2) launchAirdrop();
    }
    if (airdropPlane) {
      airdropPlane.group.position.z += 28 * dt;
      if (!airdropPlane.dropped && airdropPlane.group.position.z >= airdropPlane.dropZ) {
        airdropPlane.dropped = true;
        spawnAirdropCrate(airdropPlane.dropX, airdropPlane.dropZ);
      }
      if (airdropPlane.group.position.z > 75) {
        scene.remove(airdropPlane.group); airdropPlane = null;
      }
    }
    if (airdropCrate) {
      if (!airdropCrate.landed) {
        airdropCrate.group.position.y -= 5.2 * dt;
        airdropCrate.group.rotation.y += dt * 0.6;
        if (airdropCrate.group.position.y <= 0) {
          airdropCrate.group.position.y = 0;
          airdropCrate.landed = true;
          airdropCrate.chute.visible = false;
          airdropCrate.smoke.visible = true;
          SFX.airdropLand();
          showToast('AIRDROP LANDED! LAAL SMOKE KE PAAS JAO');
        }
      } else {
        airdropCrate.smoke.rotation.y += dt * 1.4;
        const dCrate = Math.hypot(playerPos.x - airdropCrate.x, playerPos.z - airdropCrate.z);
        if (dCrate < 3.4) {
          m1887Unlocked = true;
          const mBtn = $('btn-m1887');
          if (mBtn) { mBtn.classList.remove('locked'); mBtn.classList.add('gold-unlocked'); }
          hp = Math.min(maxHp, hp + 50);
          glooLeft = Math.min(8, glooLeft + 2);
          medLeft = Math.min(6, medLeft + 1);
          SFX.loot(); pulseScreen('heal-vignette', 320);
          scene.remove(airdropCrate.group); airdropCrate = null;
          selectWeapon('m1887');
          showToast('AIRDROP LOOTED! GOLDEN M1887 UNLOCKED!');
          updateHud();
        }
      }
    }

    // FPP vs TPP Over-The-Shoulder Camera + Animated Hero
    camera.rotation.order = 'YXZ';
    camera.rotation.y = yaw;
    camera.rotation.x = pitch + recoilKick * 0.75;
    if (tppMode && !scoped) {
      playerHero.group.position.set(playerPos.x, playerPos.y - 1.72, playerPos.z);
      playerHero.group.rotation.y = yaw;
      if (mag > 0.1) {
        heroWalkPhase += dt * spd * 1.45;
        const hs = Math.sin(heroWalkPhase) * 0.58;
        playerHero.limbs.legL.rotation.x = hs;
        playerHero.limbs.legR.rotation.x = -hs;
        playerHero.limbs.armL.rotation.x = -hs * 0.65;
      } else {
        playerHero.limbs.legL.rotation.x *= 0.8;
        playerHero.limbs.legR.rotation.x *= 0.8;
        playerHero.limbs.armL.rotation.x *= 0.8;
      }
      const camBack = 3.8, camRight = 0.68;
      const cx = playerPos.x - fwdX * camBack + rightX * camRight;
      const cz = playerPos.z - fwdZ * camBack + rightZ * camRight;
      const cy = playerPos.y + 0.62 - Math.sin(pitch) * 1.4;
      camera.position.set(
        Math.max(-ARENA_HALF + 1.2, Math.min(ARENA_HALF - 1.2, cx)),
        Math.max(1.2, cy),
        Math.max(-ARENA_HALF + 1.2, Math.min(ARENA_HALF - 1.2, cz))
      );
    } else {
      camera.position.copy(playerPos);
    }

    for (const e of enemies) {
      if (e.mixer) e.mixer.update(dt);
      const toP = new THREE.Vector3(playerPos.x - e.group.position.x, 0, playerPos.z - e.group.position.z);
      const dist = toP.length(); e.group.lookAt(playerPos.x, 0, playerPos.z);
      if (dist > 8.5) {
        toP.normalize();
        e.group.position.x += toP.x * e.speed * dt;
        e.group.position.z += toP.z * e.speed * dt;
      } else {
        const perp = new THREE.Vector3(-toP.z, 0, toP.x).normalize();
        e.group.position.x += perp.x * e.strafeDir * e.speed * 0.55 * dt;
        e.group.position.z += perp.z * e.strafeDir * e.speed * 0.55 * dt;
      }
      e.group.position.x = Math.max(-ARENA_HALF + 2, Math.min(ARENA_HALF - 2, e.group.position.x));
      e.group.position.z = Math.max(-ARENA_HALF + 2, Math.min(ARENA_HALF - 2, e.group.position.z));

      // Animate real rigged GLB skeleton bones OR fallback humanoid limbs while running
      e.walkPhase += dt * e.speed * 2.5;
      if (e.rig) {
        window.ModelLoader.updateProceduralRig(e.rig, e.walkPhase, e.isBoss);
      } else if (e.limbs) {
        const sw = Math.sin(e.walkPhase) * 0.55;
        e.limbs.legL.rotation.x = sw;
        e.limbs.legR.rotation.x = -sw;
        e.limbs.armL.rotation.x = -sw * 0.7;
      }

      if (e.flashMat) {
        if (e.hitFlash > 0) { e.hitFlash -= dt; e.flashMat.emissive.setHex(0xff3322); }
        else { e.flashMat.emissive.setHex(0x000000); }
      }

      e.shootTimer -= dt;
      if (e.shootTimer <= 0 && dist < 40) {
        e.shootTimer = e.isBoss ? 0.95 : (1.7 + Math.random() * 1.1);
        SFX.enemyShoot();
        const origin = e.group.position.clone().add(new THREE.Vector3(0, 1.5, 0));
        const dir = playerPos.clone().sub(origin).normalize();
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), new THREE.MeshBasicMaterial({ color: e.isBoss ? 0xffbb22 : 0xff2b3b }));
        b.position.copy(origin); scene.add(b);
        enemyBullets.push({ mesh: b, vel: dir.multiplyScalar(23), dmg: e.isBoss ? 14 : 9, life: 2.5 });
      }
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const b = enemyBullets[i]; b.mesh.position.addScaledVector(b.vel, dt); b.life -= dt;
      let hit = false;
      for (let j = glooWalls.length - 1; j >= 0; j--) {
        const g = glooWalls[j];
        if (b.mesh.position.distanceTo(g.pos) < 2.25) {
          g.hp -= b.dmg; g.mesh.material.opacity = 0.25 + 0.55 * (g.hp / g.maxHp);
          spawnShards(b.mesh.position, 0x3beeff); hit = true;
          if (g.hp <= 0) { scene.remove(g.mesh); glooWalls.splice(j, 1); }
          break;
        }
      }
      if (!hit && b.mesh.position.distanceTo(playerPos) < 0.85) {
        hp -= b.dmg; SFX.hurt(); pulseScreen('dmg-vignette', 160); updateHud(); hit = true;
        if (hp <= 0) endMatch(false);
      }
      if (hit || b.life <= 0) { scene.remove(b.mesh); enemyBullets.splice(i, 1); }
    }

    for (let i = tracers.length - 1; i >= 0; i--) {
      tracers[i].life -= dt; tracers[i].line.material.opacity = tracers[i].life / 0.09;
      if (tracers[i].life <= 0) { scene.remove(tracers[i].line); tracers.splice(i, 1); }
    }
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i]; s.vel.y -= 15 * dt; s.mesh.position.addScaledVector(s.vel, dt);
      s.life -= dt; s.mesh.scale.setScalar(Math.max(0.01, s.life / 0.45));
      if (s.life <= 0) { scene.remove(s.mesh); shards.splice(i, 1); }
    }

    updateHud(); drawRadar(); renderer.render(scene, camera);
  }

  window.addEventListener('load', () => { requestAnimationFrame(animate); });
})();
