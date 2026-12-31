(function () {
  const SFX = window.GameAudio;
  const $ = (id) => document.getElementById(id);

  // Free Fire Loading Screen Controller (with 4.5s safety dismiss so it never hangs)
  let _loadDismissed = false;
  window.updateLoadProgress = function (pct, label) {
    const fill = $('load-bar-fill'), txt = $('load-pct'), st = $('load-status');
    if (fill) fill.style.width = Math.min(100, Math.max(8, pct)) + '%';
    if (txt) txt.textContent = Math.min(100, Math.round(pct)) + '%';
    if (st && label) st.textContent = label;
  };
  window.onMapReady = function () {
    if (_loadDismissed) return;
    _loadDismissed = true;
    window.updateLoadProgress(100, 'Clock Tower Ready!');
    const ls = $('loading-screen');
    if (ls) {
      ls.classList.add('hide');
      setTimeout(() => { ls.style.display = 'none'; }, 380);
    }
  };
  setTimeout(() => { if (!_loadDismissed) window.onMapReady(); }, 4500);

  // Scene & Renderer
  const container = $('game-container');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a14);
  scene.fog = new THREE.FogExp2(0x090d1b, 0.014);

  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 155);
  scene.add(camera);

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.15));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  container.appendChild(renderer.domElement);

  // Lighting
  const hemiLight = new THREE.HemisphereLight(0x4c6ca8, 0x1a1d28, 0.88); scene.add(hemiLight);
  const moonDir = new THREE.DirectionalLight(0x9ec0ff, 0.78);
  moonDir.position.set(-34, 52, 28);
  moonDir.castShadow = true;
  moonDir.shadow.mapSize.width = 1024;
  moonDir.shadow.mapSize.height = 1024;
  moonDir.shadow.camera.near = 10;
  moonDir.shadow.camera.far = 160;
  const sd = 64;
  moonDir.shadow.camera.left = -sd; moonDir.shadow.camera.right = sd;
  moonDir.shadow.camera.top = sd; moonDir.shadow.camera.bottom = -sd;
  moonDir.shadow.bias = -0.001;
  scene.add(moonDir);
  const fireLight = new THREE.PointLight(0xff6b22, 3.5, 80);
  fireLight.position.set(0, 21, -43); scene.add(fireLight);

  // Textures, Expanded Map & 3D Models
  const tex = window.createGameTextures();
  const ARENA_HALF = 62;
  const mapData = window.buildClockTowerMap(scene, tex, ARENA_HALF);
  window.ModelLoader.preload();

  // Weapon Definitions (AK-47, MP40, AWM Sniper)
  const WEAPONS = {
    ak47: {
      name: 'AK-47', mode: 'AUTO', rate: 0.14, recoil: 0.045, magSize: 30, reloadTime: 1.4,
      bodyDmg: [36, 46], headDmg: [98, 118], optRange: 38, minFalloff: 0.72, tracer: 0xffe066,
      zoomFov: 44, scopeTag: '2X AK-47', color: 0xffb824, barrelLen: 0.36
    },
    mp40: {
      name: 'MP40', mode: 'RAPID SMG', rate: 0.075, recoil: 0.028, magSize: 32, reloadTime: 1.2,
      bodyDmg: [22, 29], headDmg: [62, 76], optRange: 19, minFalloff: 0.50, tracer: 0x5ceeff,
      zoomFov: 48, scopeTag: '2X MP40', color: 0x38bdf8, barrelLen: 0.22
    },
    awm: {
      name: 'AWM', mode: 'SNIPER', rate: 0.92, recoil: 0.11, magSize: 5, reloadTime: 1.8,
      bodyDmg: [130, 155], headDmg: [360, 410], optRange: 95, minFalloff: 1.0, tracer: 0xff5a36,
      zoomFov: 20, scopeTag: '6X AWM', color: 0x22c55e, barrelLen: 0.58
    },
    m1887: {
      name: 'M1887 GOLD', mode: 'SHOTGUN', rate: 0.58, recoil: 0.095, magSize: 2, reloadTime: 1.3,
      bodyDmg: [34, 42], headDmg: [82, 98], optRange: 13, minFalloff: 0.34, pellets: 5, spread: 0.055,
      tracer: 0xffd43b, zoomFov: 56, scopeTag: 'IRON M1887', color: 0xfacc15, barrelLen: 0.30
    },
    deagle: {
      name: 'DESERT EAGLE', mode: 'ONE-TAP', rate: 0.36, recoil: 0.085, magSize: 7, reloadTime: 1.25,
      bodyDmg: [62, 74], headDmg: [215, 248], optRange: 27, minFalloff: 0.65, tracer: 0xfef08a,
      zoomFov: 50, scopeTag: 'RED DOT DEAGLE', color: 0xe2e8f0, barrelLen: 0.24
    },
    fist: {
      name: 'FIST', mode: 'MELEE', rate: 0.38, recoil: 0.015, magSize: 1, reloadTime: 0.1,
      bodyDmg: [45, 58], headDmg: [95, 118], optRange: 3.6, minFalloff: 0.1, tracer: 0xffffff,
      zoomFov: 60, scopeTag: 'FIST', color: 0xfacc15, barrelLen: 0.1, isMelee: true
    }
  };
  let curWpnKey = 'ak47', lastWpnKey = 'deagle';

  // First-Person Gun
  const gunGroup = new THREE.Group();
  const gunMatDark = new THREE.MeshStandardMaterial({ color: 0x1c212b, metalness: 0.72, roughness: 0.28 });
  const gunMatAccent = new THREE.MeshStandardMaterial({ color: 0xffb824, emissive: 0x4a2800, metalness: 0.8, roughness: 0.25 });
  const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.56), gunMatDark);
  const gunBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.36), gunMatAccent);
  gunBarrel.position.set(0, 0.025, -0.34);
  const gunMag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.09), gunMatAccent);
  gunMag.position.set(0, -0.12, -0.05); gunMag.rotation.x = 0.25;
  const gunHandguard = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.095, 0.28), new THREE.MeshStandardMaterial({ color: 0x2a3140, metalness: 0.65, roughness: 0.35 }));
  gunHandguard.position.set(0, 0.01, -0.26);
  const gunRail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.025, 0.38), gunMatDark);
  gunRail.position.set(0, 0.075, -0.08);
  const gunGrip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.15, 0.075), gunMatDark);
  gunGrip.position.set(0, -0.11, 0.16); gunGrip.rotation.x = -0.28;
  const gunSuppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.16, 10), new THREE.MeshStandardMaterial({ color: 0x11151c, metalness: 0.85, roughness: 0.2 }));
  gunSuppressor.rotation.x = Math.PI / 2; gunSuppressor.position.set(0, 0.025, -0.56);
  const gunScope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.24, 10), gunMatDark);
  gunScope.rotation.x = Math.PI / 2; gunScope.position.set(0, 0.115, -0.08);
  gunScope.visible = false;
  const procGunGroup = new THREE.Group();
  procGunGroup.add(gunBody, gunBarrel, gunMag, gunScope, gunHandguard, gunRail, gunGrip, gunSuppressor);
  gunGroup.add(procGunGroup);
  const ak47DragonGroup = new THREE.Group();
  ak47DragonGroup.visible = false;
  gunGroup.add(ak47DragonGroup);
  let ak47DragonLoaded = false;

  function syncGunModel() {
    const isFist = (curWpnKey === 'fist');
    const useDragon = (!isFist && curWpnKey === 'ak47' && ak47DragonLoaded);
    ak47DragonGroup.visible = useDragon;
    procGunGroup.visible = (!isFist && !useDragon);
    if (typeof playerHero !== 'undefined' && playerHero && playerHero.handGun) {
      playerHero.handGun.visible = !isFist;
    }
  }

  if (THREE.GLTFLoader) {
    new THREE.GLTFLoader().load('models/ak47_dragon.glb', (gltf) => {
      const m = gltf.scene;
      const b = new THREE.Box3().setFromObject(m);
      const sz = new THREE.Vector3(); const ctr = new THREE.Vector3();
      b.getSize(sz); b.getCenter(ctr);
      const s = 0.88 / Math.max(0.05, sz.x, sz.z);
      m.scale.setScalar(s);
      m.position.set(-ctr.x * s, -ctr.y * s, -ctr.z * s);
      const wrap = new THREE.Group();
      wrap.add(m);
      // Point +X dragon barrel straight forward (-Z) in FPP view
      wrap.rotation.y = Math.PI / 2;
      wrap.position.set(0.02, -0.02, -0.06);
      ak47DragonGroup.add(wrap);
      const dragonGlow = new THREE.PointLight(0x38bdf8, 0.7, 2.5);
      dragonGlow.position.set(0, 0.05, -0.35);
      ak47DragonGroup.add(dragonGlow);
      ak47DragonLoaded = true;
      syncGunModel();
      console.log('[3D Gun Skin Loaded] models/ak47_dragon.glb');
    }, undefined, () => {});
  }

  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffde59, transparent: true, opacity: 0 }));
  muzzleFlash.position.set(0, 0.025, -0.56);
  const muzzleLight = new THREE.PointLight(0xffca40, 0, 10);
  muzzleLight.position.set(0, 0.025, -0.6);
  gunGroup.add(muzzleFlash, muzzleLight);
  gunGroup.position.set(0.28, -0.26, -0.45);
  camera.add(gunGroup);

  // 3rd-Person Hero Character (visible in TPP mode)
  const playerHero = window.ModelLoader.buildPlayerHero();
  scene.add(playerHero.group);
  const playerChute = window.ModelLoader.buildParachuteCanopy();
  playerChute.position.y = 1.9;
  playerHero.group.add(playerChute);

  // AI Squad Teammate Bot (Kelly Neon)
  const squadBot = window.ModelLoader.buildTeammateBot();
  squadBot.group.position.set(-3.2, 0, 26);
  squadBot.shootTimer = 1.0;
  squadBot.walkPhase = 0;
  squadBot.group.visible = false;
  scene.add(squadBot.group);

  // Drivable 3D Tactical Jeep
  const jeep = window.ModelLoader.buildTacticalJeep();
  jeep.group.position.set(6.5, 0, 20); jeep.group.visible = false;
  scene.add(jeep.group);

  // Alok Aura 3D Ring (follows player on ground)
  const alokRing = new THREE.Mesh(
    new THREE.RingGeometry(1.7, 2.35, 36),
    new THREE.MeshBasicMaterial({ color: 0xffd84d, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  alokRing.rotation.x = -Math.PI / 2;
  alokRing.position.y = 0.08;
  alokRing.visible = false;
  scene.add(alokRing);

  // Chrono 360-degree Glowing Blue Force Field Shield Dome
  const chronoDome = new THREE.Mesh(
    new THREE.SphereGeometry(2.65, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24, wireframe: false, side: THREE.DoubleSide, depthWrite: false })
  );
  const chronoWire = new THREE.Mesh(
    new THREE.SphereGeometry(2.68, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.45, wireframe: true })
  );
  chronoDome.add(chronoWire);
  chronoDome.visible = false;
  scene.add(chronoDome);

  // Safe Zone Ring
  const zoneMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 20, 56, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x00d9ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
  );
  zoneMesh.position.y = 10; scene.add(zoneMesh);

  // State
  let playing = false, yaw = 0, pitch = 0;
  let playerPos = new THREE.Vector3(0, 1.72, 28);
  let playerVy = 0, onGround = true;
  let hp = 200, maxHp = 200, glooLeft = 5, medLeft = 4, nadeLeft = 3, smokeLeft = 1, medTimer = 0;
  let smokeClouds = [], squadCmd = 'hold', booyahCamTimer = 0;
  let ownedWeapons = { deagle: true, fist: true, ak47: false, mp40: false, awm: false, m1887: false };
  let vestHp = 0, helmHp = 0, ep = 0, maxEp = 200, playerDiedThisRound = false;
  const glooPreviewMesh = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 2.8, 0.36),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24, wireframe: false, depthWrite: false })
  );
  glooPreviewMesh.visible = false;
  scene.add(glooPreviewMesh);
  let freeLookYaw = 0, freeLookActive = false, hudEditing = false, hudEditReturnTo = 'lobby';
  let screenShake = 0, streakCount = 0, streakTimer = 0;
  let lootBoxes = [], grenades = [], shockwaves = [], shells = [], fallingCorpses = [], stepTimer = 0, slowMoTimer = 0, aimDragUp = 0;
  let alokActive = 0, alokCooldown = 0;
  let scoped = false, tppMode = true, heroWalkPhase = 0;
  let csRound = 1, csYouWins = 0, csEnemyWins = 0, csCash = 500, csShopOpen = false;
  let csRoundTimer = 90, csFreezeTimer = 0, csLastFreezeSec = 0;
  let enemyGrenades = [];
  let _pGroundTick = 0, _cachedGroundY = 0;
  const csExtraBots = [window.ModelLoader.buildTeammateBot(), window.ModelLoader.buildTeammateBot()];
  csExtraBots.forEach((b) => { b.group.visible = false; b.shootTimer = 1.0; b.walkPhase = 0; scene.add(b.group); });
  let PLAYER_NAME = 'NEERAJ';
  let matchStats = {};
  const ALLY_NAMES = ['ALOK', 'HAYATO', 'MAXIM'];
  const ENEMY_NAMES = ['RAISTAR', 'WHITE444', 'VINCENZO', 'AJJUBHAI'];
  let paused = false, playerKnocked = false, playerBleedTimer = 0, playerReviveProg = 0;
  const allies = [squadBot, csExtraBots[0], csExtraBots[1]];
  function drawNameplate(canvas, texObj, name, hpVal, maxVal, isAlly, isKnocked, isBoss) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 160, 42);
    ctx.fillStyle = 'rgba(6,10,20,0.72)';
    ctx.fillRect(10, 2, 140, 22);
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isKnocked ? '#fb923c' : (isAlly ? '#7dd3fc' : (isBoss ? '#ffd43b' : '#ff6b6b'));
    ctx.fillText(isKnocked ? (name + ' [DOWN]') : name, 80, 18);
    ctx.fillStyle = 'rgba(0,0,0,0.82)';
    ctx.fillRect(16, 27, 128, 11);
    const pct = Math.max(0, Math.min(1, hpVal / Math.max(1, maxVal)));
    ctx.fillStyle = isKnocked ? '#f97316' : (isAlly ? '#38bdf8' : (isBoss ? '#ffbb22' : '#ff2e3d'));
    ctx.fillRect(18, 29, 124 * pct, 7);
    texObj.needsUpdate = true;
  }
  function drawAllyHp(bot) {
    if (!bot.hpC) return;
    drawNameplate(bot.hpC, bot.hpTex, bot.name || 'ALLY', bot.hp, bot.maxHp, true, bot.knocked, false);
  }
  allies.forEach((bot, idx) => {
    bot.name = ALLY_NAMES[idx];
    bot.hp = 100; bot.maxHp = 100; bot.knocked = false; bot.reviveProg = 0;
    const hpC = document.createElement('canvas'); hpC.width = 160; hpC.height = 42;
    const hpTex = new THREE.CanvasTexture(hpC);
    const hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTex, depthTest: true, transparent: true }));
    hpSprite.scale.set(1.45, 0.38, 1);
    hpSprite.position.y = 2.55;
    bot.group.add(hpSprite);
    bot.hpC = hpC; bot.hpTex = hpTex; bot.hpSprite = hpSprite;
    drawAllyHp(bot);
  });
  let m1887Unlocked = false;
  let airdropTimer = 0, airdropDropped = false;
  let airdropPlane = null, airdropCrate = null;
  let fireCooldown = 0, isFiring = false, recoilKick = 0;
  let wave = 1, kills = 0, headshots = 0, totalDamage = 0, matchStartTime = 0;
  let zoneRadius = 60, zoneTarget = 58, zoneDmgTimer = 0;
  let inJeep = false, bossFireballs = [], weatherMode = 'day', gameMode = 'clash', csFirstBlood = false, csRoundKills = 0, helmetShield = 0;
  let parachuting = false, emoteTimer = 0, crouching = false;
  let ammoMap = { ak47: 30, mp40: 32, awm: 5, m1887: 2, deagle: 7, fist: 1 };
  let reloadTimer = 0, reloadDur = 1.4;

  // Persistent Gold Coins & Shop Skins
  const SHOP_ITEMS = [
    { id: 'hero_alok', name: 'Alok Gold', type: 'hero', price: 0, jacket: 0x161b26, gold: 0xffc82c, glow: 0x38bdf8, swatch: '#ffc82c' },
    { id: 'hero_hayato', name: 'Hayato Blue', type: 'hero', price: 150, jacket: 0x1e3a8a, gold: 0x38bdf8, glow: 0x7dd3fc, swatch: '#2563eb' },
    { id: 'hero_kelly', name: 'Kelly Neon', type: 'hero', price: 200, jacket: 0xca8a04, gold: 0xfef08a, glow: 0x22d3ee, swatch: '#facc15' },
    { id: 'gun_classic', name: 'Classic Gold', type: 'gun', price: 0, color: 0xffb824, swatch: '#ffb824' },
    { id: 'gun_dragon', name: 'Dragon Crimson', type: 'gun', price: 180, color: 0xef4444, swatch: '#ef4444' },
    { id: 'gun_cobra', name: 'Cobra Cyan', type: 'gun', price: 240, color: 0x06b6d4, swatch: '#06b6d4' }
  ];
  let saveData = { coins: 200, rp: 0, bestKills: 0, streak: 0, sens: 1.05, autoFire: false, skill: 'alok', ign: 'NEERAJ', hudScale: 100, hudLayout: {}, owned: ['hero_alok', 'gun_classic'], hero: 'hero_alok', gun: 'gun_classic' };
  let cyberCrate = null, cyberProgress = 0;
  function announce(text) {
    try {
      if (!window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.18; u.pitch = 0.85; u.volume = 0.85;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }
  try {
    const raw = localStorage.getItem('ct3d_save_v25');
    if (raw) saveData = Object.assign(saveData, JSON.parse(raw));
  } catch (err) {}
  function persistSave() {
    try { localStorage.setItem('ct3d_save_v25', JSON.stringify(saveData)); } catch (err) {}
  }
  function initMatchStats() {
    matchStats = {};
    matchStats[PLAYER_NAME] = { team: 'ally', kills: 0, dmg: 0, isMe: true };
    ALLY_NAMES.forEach((n) => { matchStats[n] = { team: 'ally', kills: 0, dmg: 0 }; });
    ENEMY_NAMES.forEach((n) => { matchStats[n] = { team: 'enemy', kills: 0, dmg: 0 }; });
  }
  function recordStat(name, kAdd, dAdd) {
    if (!name) return;
    const clean = name.replace(' [ALLY]', '').trim();
    if (!matchStats[clean]) matchStats[clean] = { team: ALLY_NAMES.includes(clean) || clean === PLAYER_NAME ? 'ally' : 'enemy', kills: 0, dmg: 0 };
    matchStats[clean].kills += kAdd;
    matchStats[clean].dmg += Math.round(dAdd);
  }
  function getMvpEntry() {
    let bestName = PLAYER_NAME, bestScore = -1;
    Object.entries(matchStats).forEach(([n, s]) => {
      const sc = s.kills * 1000 + s.dmg;
      if (sc > bestScore) { bestScore = sc; bestName = n; }
    });
    return { name: bestName, stat: matchStats[bestName] || { kills: 0, dmg: 0 } };
  }
  function renderScoreboard(targetId, allowLikes = false) {
    const wrap = $(targetId);
    if (!wrap) return;
    const mvp = getMvpEntry();
    const rows = Object.entries(matchStats).sort((a, b) => (b[1].team === 'ally' ? 1 : 0) - (a[1].team === 'ally' ? 1 : 0) || (b[1].kills - a[1].kills) || (b[1].dmg - a[1].dmg));
    let html = `<table class="sb-table"><thead><tr><th>PLAYER</th><th>TEAM</th><th>KILLS</th><th>DMG</th>${allowLikes ? '<th>LIKE</th>' : ''}</tr></thead><tbody>`;
    rows.forEach(([n, s]) => {
      const cls = (s.team === 'ally' ? 'sb-row-ally' : 'sb-row-enemy') + (s.isMe ? ' sb-row-me' : '');
      const crown = (n === mvp.name && (s.kills > 0 || s.dmg > 0)) ? ' 👑' : '';
      const likeCell = allowLikes ? `<td><button class="like-btn${s.liked ? ' liked' : ''}" data-like="${n}">👍 ${s.likes || 0}</button></td>` : '';
      html += `<tr class="${cls}"><td>${n}${crown}</td><td>${s.team === 'ally' ? '🔵 YOU' : '🔴 ENEMY'}</td><td>${s.kills}</td><td>${s.dmg}</td>${likeCell}</tr>`;
    });
    html += '</tbody></table>';
    wrap.innerHTML = html;
    if (allowLikes) {
      wrap.querySelectorAll('.like-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const nm = btn.dataset.like;
          if (!matchStats[nm] || matchStats[nm].liked) return;
          matchStats[nm].liked = true;
          matchStats[nm].likes = (matchStats[nm].likes || 0) + 1;
          SFX.buy();
          btn.classList.add('liked');
          btn.textContent = `👍 ${matchStats[nm].likes}`;
          showToast(`👍 LIKED ${nm}!`);
        });
      });
    }
  }
  function getRankInfo(rp) {
    if (rp >= 1200) return { label: '🔥 GRANDMASTER', color: '#ff3b30' };
    if (rp >= 750) return { label: '💎 HEROIC', color: '#c084fc' };
    if (rp >= 400) return { label: '🥇 GOLD', color: '#facc15' };
    if (rp >= 150) return { label: '🥈 SILVER', color: '#cbd5e1' };
    return { label: '🥉 BRONZE', color: '#d97706' };
  }
  function updateRankUI() {
    const r = getRankInfo(saveData.rp || 0);
    const txt = `${r.label} • ${saveData.rp || 0} RP`;
    if ($('lobby-rank')) { $('lobby-rank').textContent = txt; $('lobby-rank').style.borderColor = r.color; }
    if ($('end-rank')) { $('end-rank').textContent = txt; $('end-rank').style.borderColor = r.color; }
    if ($('lobby-best')) $('lobby-best').textContent = saveData.bestKills || 0;
    if ($('lobby-streak')) $('lobby-streak').textContent = saveData.streak || 0;
  }
  function addRP(n) {
    saveData.rp = (saveData.rp || 0) + n;
    persistSave();
    updateRankUI();
  }
  function setGameMode(m) {
    gameMode = m;
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
  }
  function startReload() {
    if (!playing || reloadTimer > 0) return;
    const w = WEAPONS[curWpnKey];
    if (ammoMap[curWpnKey] >= w.magSize) return;
    reloadDur = w.reloadTime || 1.4;
    reloadTimer = reloadDur;
    if (scoped) setScoped(false);
    SFX.reload();
    showToast(`RELOADING ${w.name}...`);
  }
  function toggleCrouch() {
    if (!playing || parachuting || inJeep) return;
    crouching = !crouching;
    $('btn-crouch').classList.toggle('active', crouching);
  }
  function triggerEmote() {
    if (!playing || parachuting || inJeep || emoteTimer > 0) return;
    emoteTimer = 3.2;
    if (scoped) setScoped(false);
    SFX.emote();
    $('btn-emote').classList.add('dancing');
    showToast('VICTORY DANCE!');
  }
  function addCoins(n) {
    saveData.coins += n; persistSave();
    if ($('lobby-coins')) $('lobby-coins').textContent = saveData.coins;
    if ($('shop-coins')) $('shop-coins').textContent = saveData.coins;
  }
  function applyEquippedSkins() {
    const h = SHOP_ITEMS.find((x) => x.id === saveData.hero) || SHOP_ITEMS[0];
    if (playerHero.jacketMat) {
      playerHero.jacketMat.color.setHex(h.jacket);
      playerHero.goldMat.color.setHex(h.gold);
      playerHero.glowMat.color.setHex(h.glow);
    }
    const g = SHOP_ITEMS.find((x) => x.id === saveData.gun) || SHOP_ITEMS[3];
    if (g.id !== 'gun_classic') {
      gunMatAccent.color.setHex(g.color);
      if (playerHero.gunAccent) playerHero.gunAccent.material.color.setHex(g.color);
    }
  }
  function renderShop() {
    $('lobby-coins').textContent = saveData.coins;
    $('shop-coins').textContent = saveData.coins;
    const grid = $('shop-grid');
    grid.innerHTML = '';
    SHOP_ITEMS.forEach((item) => {
      const owned = saveData.owned.includes(item.id);
      const eq = (item.type === 'hero' ? saveData.hero : saveData.gun) === item.id;
      const card = document.createElement('div');
      card.className = 'shop-card' + (eq ? ' equipped' : '');
      card.innerHTML = `<div class="shop-swatch" style="background:${item.swatch}"></div>
        <div class="shop-name">${item.name}</div>
        <div class="shop-type">${item.type} skin</div>
        <button class="shop-act ${eq ? 'done' : owned ? 'equip' : ''}">${eq ? 'EQUIPPED' : owned ? 'EQUIP' : '🪙 ' + item.price}</button>`;
      card.querySelector('button').addEventListener('click', () => {
        SFX.ensure();
        if (eq) return;
        if (owned) {
          saveData[item.type] = item.id; persistSave(); applyEquippedSkins(); SFX.switchWpn(); renderShop();
        } else if (saveData.coins >= item.price) {
          saveData.coins -= item.price; saveData.owned.push(item.id); saveData[item.type] = item.id;
          persistSave(); applyEquippedSkins(); SFX.buy(); renderShop();
        } else {
          showToast('NOT ENOUGH COINS!');
        }
      });
      grid.appendChild(card);
    });
  }
  function setWeather(mode) {
    weatherMode = mode;
    document.querySelectorAll('.wx-btn').forEach((b) => b.classList.toggle('active', b.dataset.wx === mode));
    if (mode === 'day') {
      scene.background.setHex(0x7cc4fa);
      scene.fog.color.setHex(0xbfe0ff); scene.fog.density = 0.0042;
      hemiLight.color.setHex(0xffffff); hemiLight.groundColor.setHex(0x64748b); hemiLight.intensity = 1.38;
      moonDir.color.setHex(0xfff9e6); moonDir.intensity = 1.25;
      if (mapData.rainPoints) mapData.rainPoints.visible = false;
      if (mapData.skyMat) mapData.skyMat.map = tex.skyDay;
    } else if (mode === 'sunset') {
      scene.background.setHex(0x451a3b);
      scene.fog.color.setHex(0x9a3412); scene.fog.density = 0.0095;
      hemiLight.color.setHex(0xfdba74); hemiLight.groundColor.setHex(0x3b1d2a); hemiLight.intensity = 0.95;
      moonDir.color.setHex(0xfb923c); moonDir.intensity = 1.05;
      if (mapData.rainPoints) mapData.rainPoints.visible = false;
      if (mapData.skyMat) mapData.skyMat.map = tex.skySunset;
    } else {
      scene.background.setHex(0x070a14);
      scene.fog.color.setHex(0x090d1b); scene.fog.density = 0.011;
      hemiLight.color.setHex(0x4c6ca8); hemiLight.groundColor.setHex(0x1a1d28); hemiLight.intensity = 0.88;
      moonDir.color.setHex(0x9ec0ff); moonDir.intensity = 0.78;
      if (mapData.rainPoints) mapData.rainPoints.visible = true;
      if (mapData.skyMat) mapData.skyMat.map = tex.skyNight;
    }
  }
  function toggleJeep() {
    if (!playing) return;
    if (inJeep) {
      inJeep = false;
      playerPos.set(jeep.group.position.x + 2.5, 1.72, jeep.group.position.z);
      jeep.speed = 0;
      $('drive-lbl').textContent = 'DRIVE';
      $('btn-drive').classList.remove('in-jeep');
      showToast('EXITED JEEP');
    } else {
      const dj = Math.hypot(playerPos.x - jeep.group.position.x, playerPos.z - jeep.group.position.z);
      if (dj < 5.5) {
        inJeep = true;
        if (scoped) setScoped(false);
        SFX.jeepHorn();
        $('drive-lbl').textContent = 'EXIT';
        $('btn-drive').classList.add('in-jeep');
        showToast('DRIVING JEEP! ENEMIES KO UDA DO!');
      }
    }
  }
  let enemies = [], glooWalls = [], tracers = [], enemyBullets = [], shards = [];

  const keys = {};
  let joyVec = { x: 0, y: 0 }, joyTouchId = null, lookTouchId = null;
  let lastLookX = 0, lastLookY = 0, mouseLook = false;

  const hud = $('hud'), touchLayer = $('touch-layer'), crosshair = $('crosshair');
  const startOverlay = $('start-overlay'), endOverlay = $('end-overlay');
  const scopeOverlay = $('scope-overlay');
  const radarCtx = $('radar').getContext('2d');

  function pushKillFeed(killer, victim, wpnName, isHs) {
    const kf = $('kill-feed');
    if (!kf) return;
    const row = document.createElement('div');
    row.className = 'kf-item';
    row.innerHTML = `<b>${killer}</b> [${wpnName}] ${isHs ? '🎯' : '☠'} ${victim}`;
    kf.appendChild(row);
    while (kf.children.length > 4) kf.removeChild(kf.firstChild);
    setTimeout(() => row.remove(), 3400);
  }
  function showDamageDirection(sourcePos) {
    const el = $('dmg-dir');
    if (!el || !sourcePos) return;
    const dx = sourcePos.x - playerPos.x, dz = sourcePos.z - playerPos.z;
    const angToSrc = Math.atan2(-dx, -dz);
    const rel = yaw - angToSrc;
    el.style.transform = `rotate(${rel}rad)`;
    el.style.opacity = '1';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = '0'; }, 420);
  }
  function ejectShell() {
    if (scoped || tppMode || inJeep) return;
    const sh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.045, 6),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 })
    );
    const wp = new THREE.Vector3();
    gunBody.getWorldPosition(wp);
    sh.position.copy(wp);
    scene.add(sh);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    shells.push({ mesh: sh, vel: new THREE.Vector3(rx * (2.2 + Math.random()), 1.8 + Math.random(), rz * (2.2 + Math.random())), life: 0.55 });
  }
  function showToast(msg) {
    const el = $('banner-toast');
    el.textContent = msg; el.style.opacity = '1';
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { el.style.opacity = '0'; }, 1900);
  }
  function popDamage(amount, isHs, worldPos) {
    const el = document.createElement('div');
    el.className = 'dmg-pop' + (isHs ? ' hs' : '');
    el.textContent = isHs ? `💀 ${amount}` : `${amount}`;
    if (worldPos) {
      const p = worldPos.clone().project(camera);
      if (p.z < 1) {
        const sx = (p.x * 0.5 + 0.5) * window.innerWidth + (Math.random() - 0.5) * 28;
        const sy = (-p.y * 0.5 + 0.5) * window.innerHeight - 16 + (Math.random() - 0.5) * 14;
        el.style.left = Math.max(30, Math.min(window.innerWidth - 50, sx)) + 'px';
        el.style.top = Math.max(40, Math.min(window.innerHeight - 60, sy)) + 'px';
      }
    } else {
      el.style.marginLeft = ((Math.random() - 0.5) * 52) + 'px';
      el.style.marginTop = ((Math.random() - 0.5) * 24) + 'px';
    }
    $('fx-layer').appendChild(el);
    setTimeout(() => el.remove(), 700);
  }
  function popKillSkull(cnt, isHs) {
    const ks = $('kill-skull');
    if (!ks) return;
    const labels = ['', '1 KILL', 'DOUBLE KILL!', 'TRIPLE KILL!', '👑 ACE! QUADRA!'];
    $('ks-txt').textContent = (isHs ? 'HEADSHOT • ' : '') + (labels[Math.min(4, cnt)] || `${cnt} KILLS`);
    ks.classList.toggle('hs', !!isHs);
    ks.classList.add('show');
    clearTimeout(popKillSkull._t);
    popKillSkull._t = setTimeout(() => ks.classList.remove('show'), 1400);
  }
  function spawnFallingCorpse(grp) {
    fallingCorpses.push({ group: grp, fall: 0, life: 2.3 });
  }
  function handleEnemyHitFinish(e, isHs, isPlayer, killerName, wpnName) {
    const standingOthers = enemies.filter((x) => x !== e && !x.knocked).length;
    const eName = e.name || 'ENEMY';
    if (!e.knocked && standingOthers > 0) {
      e.knocked = true;
      e.bleedTimer = 14.0;
      e.hp = 55; e.maxHp = 55;
      e.group.scale.y *= 0.62;
      drawEnemyHp(e);
      SFX.knock();
      pushKillFeed(killerName, `${eName} [KNOCKED]`, wpnName, isHs);
      if (isPlayer) showToast(`KNOCKED ${eName}! FINISH HIM!`);
      return;
    }
    if (isPlayer) kills++;
    recordStat(killerName, 1, 0);
    addCoins(isHs ? 40 : 25); addRP(isHs ? 15 : 10);
    SFX.kill();
    pushKillFeed(killerName, eName, wpnName, isHs);
    if (isPlayer) {
      registerKillStreak(isHs);
      registerCsKillBonus(true);
      popKillSkull(csRoundKills, isHs);
    } else {
      registerCsKillBonus(false);
    }
    spawnLootBox(e.group.position.x, e.group.position.z);
    spawnShards(e.group.position.clone().add(new THREE.Vector3(0, 1.1, 0)), isHs ? 0xffd43b : 0xff2233);
    spawnFallingCorpse(e.group);
    enemies = enemies.filter((x) => x !== e);

    const stillStanding = enemies.some((x) => !x.knocked);
    if (!stillStanding && enemies.length > 0) {
      enemies.forEach((k) => {
        kills++; addCoins(20);
        spawnFallingCorpse(k.group);
      });
      enemies = [];
    }
    updateCsScorebar();
    if (enemies.length === 0) {
      slowMoTimer = 1.35;
      booyahCamTimer = 1.45;
      emoteTimer = 1.5;
      if (scoped) setScoped(false);
      SFX.emote();
      setTimeout(() => { if (playing) onAllEnemiesCleared(); }, 1450);
    }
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

  function syncWeaponButtons() {
    document.querySelectorAll('.wpn-btn').forEach((b) => {
      const k = b.dataset.wpn;
      const own = !!ownedWeapons[k];
      b.classList.toggle('locked', !own);
      b.classList.toggle('gold-unlocked', k === 'm1887' && own);
      b.classList.toggle('active', k === curWpnKey);
    });
  }
  function selectWeapon(key) {
    if (!WEAPONS[key]) return;
    if (!ownedWeapons[key]) {
      showToast(`CS STORE SE ${WEAPONS[key].name} BUY KARO!`);
      return;
    }
    if (curWpnKey && curWpnKey !== key) lastWpnKey = curWpnKey;
    curWpnKey = key;
    const w = WEAPONS[key];
    const gSkin = SHOP_ITEMS.find((x) => x.id === saveData.gun);
    const col = (gSkin && gSkin.id !== 'gun_classic') ? gSkin.color : w.color;
    gunMatAccent.color.setHex(col);
    if (playerHero.gunAccent) playerHero.gunAccent.material.color.setHex(col);
    // Distinct 3D gun silhouettes per weapon
    gunBarrel.scale.set(key === 'm1887' ? 1.55 : (key === 'deagle' ? 1.15 : 1), key === 'deagle' ? 1.2 : 1, w.barrelLen / 0.36);
    gunBody.scale.set(key === 'deagle' ? 0.85 : 1, key === 'deagle' ? 0.92 : 1, key === 'deagle' ? 0.56 : (key === 'awm' ? 1.25 : 1));
    gunMag.scale.set(1, key === 'mp40' ? 1.45 : (key === 'deagle' ? 0.65 : 1), 1);
    gunMag.visible = (key !== 'm1887');
    gunSuppressor.visible = (key === 'awm' || key === 'mp40');
    gunScope.visible = (key === 'awm');
    syncGunModel();
    syncWeaponButtons();
    $('ammo-lbl').textContent = w.isMelee ? 'FIST • +26% SPEED' : `${w.name} • ${ammoMap[key]}/${w.magSize}`;
    $('scope-tag').textContent = w.scopeTag;
    document.querySelectorAll('.wpn-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.wpn === key);
    });
    if (scoped) setScoped(false);
    SFX.switchWpn();
    if (playing) showToast(`${w.name} EQUIPPED!`);
  }

  function syncSkillButtonUI() {
    const sk = saveData.skill || 'alok';
    const btn = $('btn-alok'), lbl = $('skill-lbl');
    if (btn) {
      btn.classList.remove('skill-chrono', 'skill-kelly');
      if (sk === 'chrono') btn.classList.add('skill-chrono');
      else if (sk === 'kelly') btn.classList.add('skill-kelly');
    }
    if (lbl) lbl.textContent = sk === 'chrono' ? 'CHRONO' : (sk === 'kelly' ? 'DASH' : 'ALOK');
    document.querySelectorAll('.skill-btn').forEach((b) => b.classList.toggle('active', b.dataset.skill === sk));
  }
  function activateAlok() {
    if (!playing || playerKnocked || alokActive > 0 || alokCooldown > 0) return;
    const sk = saveData.skill || 'alok';
    if (sk === 'chrono') {
      alokActive = 6.0;
      alokCooldown = 18.0;
      chronoDome.visible = true;
      chronoDome.position.set(playerPos.x, playerPos.y - 0.5, playerPos.z);
      SFX.chrono();
      showToast('🛡️ CHRONO: 360° FORCE SHIELD ACTIVE!');
    } else if (sk === 'kelly') {
      alokActive = 5.0;
      alokCooldown = 12.0;
      alokRing.material.color.setHex(0x38bdf8);
      alokRing.visible = true;
      SFX.dash();
      showToast('⚡ KELLY DASH: TURBO SPEED + 1.35x DMG!');
    } else {
      alokActive = 8.0;
      alokCooldown = 16.0;
      alokRing.material.color.setHex(0xffd84d);
      alokRing.visible = true;
      $('alok-vignette').style.opacity = '1';
      SFX.alok();
      showToast('✨ ALOK: DROP THE BEAT! (+SPEED +HEAL)');
    }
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
    if (!e.hpC) return;
    drawNameplate(e.hpC, e.hpTex, e.name || 'ENEMY', e.hp, e.maxHp, false, e.knocked, e.isBoss);
  }

  function spawnEnemy(isBoss = false, isZombie = false, customName = '') {
    const vis = window.ModelLoader.buildEnemyVisual(isBoss, isZombie);
    const g = vis.group;

    const hpC = document.createElement('canvas'); hpC.width = 160; hpC.height = 42;
    const hpTex = new THREE.CanvasTexture(hpC);
    const hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTex, depthTest: true, transparent: true }));
    hpSprite.scale.set(1.48 * vis.sc, 0.39 * vis.sc, 1);
    hpSprite.position.y = 2.48 * vis.sc;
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

    const maxH = isBoss ? 380 : (isZombie ? (85 + wave * 18) : (115 + (wave - 1) * 22));
    const eObj = {
      group: g, body: vis.body, head: vis.head, mixer: vis.mixer, rig: vis.rig,
      flashMat: vis.flashMat, limbs: vis.limbs,
      name: customName || ENEMY_NAMES[enemies.length % ENEMY_NAMES.length], hpSprite, hpC, hpTex, hp: maxH, maxHp: maxH, isBoss, isZombie,
      speed: isBoss ? 3.7 : (isZombie ? (4.4 + Math.min(2.6, wave * 0.35)) : (3.0 + wave * 0.45 + Math.random() * 0.6)),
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
    if (gameMode === 'zombie') {
      zoneTarget = Math.max(26, 58 - w * 4);
      const cnt = Math.min(12, 4 + w * 2);
      for (let i = 0; i < cnt; i++) spawnEnemy(false, true);
      if (w % 3 === 0) spawnEnemy(true, false);
      SFX.zombie();
      showToast(`ZOMBIE WAVE ${w} — ${cnt} ZOMBIES RUSHING!`);
      updateHud();
      return;
    }
    if (w === 1) {
      zoneTarget = 58; for (let i = 0; i < 4; i++) spawnEnemy(false);
      showToast('WAVE 1 — SHADOW RAIDERS INCOMING!');
    } else if (w === 2) {
      zoneTarget = 42; for (let i = 0; i < 6; i++) spawnEnemy(false);
      showToast('WAVE 2 — SAFE ZONE SHRINKING!');
    } else {
      zoneTarget = 28; for (let i = 0; i < 6; i++) spawnEnemy(false); spawnEnemy(true);
      showToast('FINAL WAVE — BOSS DETECTED!');
    }
    SFX.wave(); updateHud();
  }

  function deployGlooWall() {
    if (!playing || glooLeft <= 0) return;
    glooLeft--; SFX.gloo();
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const pos = playerPos.clone().addScaledVector(fwd, 2.95);
    const gy = mapData.customMapLoaded ? mapData.getGroundY(pos.x, pos.z) : 0;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 2.8, 0.38),
      new THREE.MeshStandardMaterial({ map: tex.glooTex, color: 0x3beeff, emissive: 0x094866, transparent: true, opacity: 0.82, roughness: 0.15, metalness: 0.3 })
    );
    mesh.position.set(pos.x, gy + 1.4, pos.z);
    spawnShards(new THREE.Vector3(pos.x, gy + 1.1, pos.z), 0x38bdf8); mesh.rotation.y = yaw;
    scene.add(mesh);
    glooWalls.push({ mesh, hp: 160, maxHp: 160, pos: new THREE.Vector3(pos.x, 1.35, pos.z) });
    showToast('GLOO WALL DEPLOYED!'); updateHud();
  }

  function deployEnemyGloo(e) {
    if (!e || e.glooUsed) return;
    e.glooUsed = true;
    SFX.gloo();
    const toP = new THREE.Vector3(playerPos.x - e.group.position.x, 0, playerPos.z - e.group.position.z).normalize();
    const gx = e.group.position.x + toP.x * 2.2;
    const gz = e.group.position.z + toP.z * 2.2;
    const gy = mapData.customMapLoaded ? mapData.getGroundY(gx, gz) : 0;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 2.5, 0.36),
      new THREE.MeshStandardMaterial({ map: tex.glooTex, color: 0xff3b30, emissive: 0x6b0f12, transparent: true, opacity: 0.82, roughness: 0.18, metalness: 0.3 })
    );
    mesh.position.set(gx, gy + 1.25, gz);
    mesh.rotation.y = Math.atan2(toP.x, toP.z);
    scene.add(mesh);
    spawnShards(new THREE.Vector3(gx, gy + 1.0, gz), 0xff3b30);
    glooWalls.push({ mesh, hp: 110, maxHp: 110, pos: new THREE.Vector3(gx, gy + 1.25, gz), isEnemy: true });
    showToast('ENEMY DEPLOYED GLOO WALL!');
  }

  function throwEnemyGrenade(e, targetPos) {
    SFX.throwNade();
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff2233 })
    );
    const dangerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.0, 24),
      new THREE.MeshBasicMaterial({ color: 0xff2233, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
    );
    dangerRing.rotation.x = -Math.PI / 2;
    scene.add(dangerRing);
    const start = e.group.position.clone().add(new THREE.Vector3(0, 1.5, 0));
    mesh.position.copy(start);
    scene.add(mesh);
    const toT = new THREE.Vector3(targetPos.x - start.x, 0, targetPos.z - start.z);
    const dist = Math.min(26, Math.max(4, toT.length()));
    toT.normalize();
    const vel = new THREE.Vector3(toT.x * (dist * 0.65), 7.8, toT.z * (dist * 0.65));
    enemyGrenades.push({ mesh, dangerRing, vel, fuse: 1.75 });
    showToast('⚠️ ENEMY GRENADE! DODGE!');
  }

  function useMedkit() {
    if (!playing || medLeft <= 0 || medTimer > 0 || hp >= maxHp) return;
    medLeft--; medTimer = 1.25; SFX.med();
    $('med-progress-wrap').style.opacity = '1';
    showToast('FAST MEDKIT ACTIVE...'); updateHud();
  }

  function showStreak(text, count) {
    const el = $('streak-banner');
    el.textContent = text;
    el.classList.add('show');
    SFX.streak(count);
    clearTimeout(showStreak._t);
    showStreak._t = setTimeout(() => { el.classList.remove('show'); }, 1550);
  }

  function registerKillStreak(isHs) {
    streakCount = streakTimer > 0 ? streakCount + 1 : 1;
    streakTimer = 6.5;
    if (streakCount === 2) showStreak('DOUBLE KILL!', 2);
    else if (streakCount === 3) showStreak('TRIPLE KILL!', 3);
    else if (streakCount >= 4) showStreak(`UNSTOPPABLE x${streakCount}!`, streakCount);
    else if (isHs) showStreak('HEADSHOT KILL!', 2);
  }

  function spawnLootBox(x, z) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.56, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0c4a6e, metalness: 0.55, roughness: 0.35 })
    );
    body.position.y = 0.28;
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.14, 0.76),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    band.position.y = 0.34;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.85, 20),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    g.add(body, band, ring);
    const ly = mapData.customMapLoaded ? mapData.getGroundY(x, z, 18, 36) : 0;
    g.position.set(x, ly, z);
    scene.add(g);
    lootBoxes.push({ group: g, x, z, life: 22 });
  }

  function throwGrenade() {
    if (!playing || nadeLeft <= 0) return;
    nadeLeft--; SFX.throwNade();
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, roughness: 0.35, metalness: 0.5 })
    );
    const start = new THREE.Vector3(playerPos.x, playerPos.y - 0.15, playerPos.z);
    mesh.position.copy(start);
    scene.add(mesh);
    const dir = new THREE.Vector3(-Math.sin(yaw), 0.36, -Math.cos(yaw)).normalize();
    grenades.push({ mesh, vel: dir.multiplyScalar(19.5), fuse: 1.55 });
    showToast('FRAG GRENADE OUT!');
    updateHud();
  }

  function throwSmoke() {
    if (!playing || playerKnocked || smokeLeft <= 0) return;
    smokeLeft--; SFX.smoke();
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const sx = playerPos.x + fwd.x * 5.2, sz = playerPos.z + fwd.z * 5.2;
    const sy = mapData.customMapLoaded ? mapData.getGroundY(sx, sz) : 0;
    const grp = new THREE.Group();
    const sMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.72, roughness: 1.0, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(1.6 + Math.random() * 1.1, 10, 8), sMat);
      puff.position.set((Math.random() - 0.5) * 3.0, 1.2 + Math.random() * 1.4, (Math.random() - 0.5) * 3.0);
      grp.add(puff);
    }
    grp.position.set(sx, sy, sz);
    scene.add(grp);
    smokeClouds.push({ group: grp, x: sx, z: sz, life: 9.0, maxLife: 9.0, mat: sMat });
    showToast('💨 SMOKE DEPLOYED! SAFE COVER FOR REVIVE!');
    updateHud();
  }

  function explodeGrenade(pos) {
    SFX.boom();
    screenShake = Math.max(screenShake, 0.42);
    spawnShards(pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xff6b22);
    spawnShards(pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xffd43b);

    const waveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.95, 28),
      new THREE.MeshBasicMaterial({ color: 0xff8c22, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    waveRing.rotation.x = -Math.PI / 2;
    waveRing.position.set(pos.x, 0.18, pos.z);
    scene.add(waveRing);
    shockwaves.push({ mesh: waveRing, life: 0.42, maxLife: 0.42 });

    const BLAST_R = 8.5;
    let blasted = 0;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      const d = Math.hypot(e.group.position.x - pos.x, e.group.position.z - pos.z);
      if (d < BLAST_R) {
        blasted++;
        const dmg = Math.round(170 * (1 - d / (BLAST_R * 1.35)));
        e.hp -= dmg; totalDamage += dmg; e.hitFlash = 0.18;
        popDamage(dmg, false);
        drawEnemyHp(e);
        if (e.hp <= 0) {
          kills++; addCoins(25); SFX.kill(); registerKillStreak(false);
          spawnLootBox(e.group.position.x, e.group.position.z);
          spawnShards(e.group.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xff2233);
          scene.remove(e.group);
          enemies.splice(i, 1);
        }
      }
    }
    if (blasted > 0) {
      flashHitmarker(true);
      if (enemies.length === 0) {
        onAllEnemiesCleared();
      }
      updateHud();
    }
  }

  const raycaster = new THREE.Raycaster();
  const groundRay = new THREE.Raycaster();
  const downVec = new THREE.Vector3(0, -1, 0);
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

  function quickSwitchWeapon() {
    if (!playing) return;
    SFX.ensure();
    if (lastWpnKey && lastWpnKey !== curWpnKey && ownedWeapons[lastWpnKey]) {
      selectWeapon(lastWpnKey);
      return;
    }
    const order = ['m1887', 'ak47', 'mp40', 'awm', 'deagle', 'fist'];
    for (const k of order) {
      if (k !== curWpnKey && ownedWeapons[k]) { selectWeapon(k); return; }
    }
  }

  function fireGun() {
    if (!playing || fireCooldown > 0 || reloadTimer > 0) return;
    const w = WEAPONS[curWpnKey];
    if (w.isMelee) {
      fireCooldown = w.rate; recoilKick = 0.03;
      SFX.hit();
      // Close-range Fist Punch check!
      let punched = null, bestD = 3.8;
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      enemies.forEach((e) => {
        const d = Math.hypot(e.group.position.x - playerPos.x, e.group.position.z - playerPos.z);
        if (d < bestD) {
          const toE = new THREE.Vector3(e.group.position.x - playerPos.x, 0, e.group.position.z - playerPos.z).normalize();
          if (toE.dot(fwd) > 0.35) { bestD = d; punched = e; }
        }
      });
      if (punched) {
        const isHs = Math.random() < 0.28;
        const dmg = isHs ? 105 : 52;
        if (isHs) { headshots++; SFX.headshot(); } else SFX.hit();
        punched.hp -= dmg; totalDamage += dmg; recordStat(PLAYER_NAME, 0, dmg);
        punched.hitFlash = 0.16; punched.flinch = 0.22;
        const wp = punched.group.position.clone().add(new THREE.Vector3(0, isHs ? 1.8 : 1.25, 0));
        popDamage(dmg, isHs, wp);
        spawnShards(wp, isHs ? 0xffd43b : 0xff3b30);
        drawEnemyHp(punched); flashHitmarker(isHs);
        if (punched.hp <= 0) handleEnemyHitFinish(punched, isHs, true, PLAYER_NAME, 'FIST');
        updateHud();
      }
      return;
    }
    if (ammoMap[curWpnKey] <= 0) { startReload(); return; }
    ammoMap[curWpnKey]--;
    fireCooldown = w.rate; recoilKick = w.recoil;
    muzzleFlash.material.opacity = 0.95; muzzleLight.intensity = curWpnKey === 'awm' ? 8.5 : 5.5;
    if (curWpnKey === 'awm' || curWpnKey === 'm1887') screenShake = Math.max(screenShake, 0.14);
    SFX.shoot(curWpnKey); ejectShell();
    if (ammoMap[curWpnKey] <= 0) setTimeout(startReload, 120);

    const targets = [];
    enemies.forEach((e) => {
      e.group.traverse((o) => { if (o.isMesh && o.userData && o.userData.part) targets.push(o); });
    });

    const startWorld = new THREE.Vector3();
    if (scoped || tppMode) {
      if (tppMode && !scoped) {
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        startWorld.set(playerPos.x + rx * 0.34 + fx * 0.65, playerPos.y - 0.28, playerPos.z + rz * 0.34 + fz * 0.65);
      } else {
        startWorld.set(playerPos.x, playerPos.y - 0.18, playerPos.z);
      }
    } else {
      muzzleFlash.getWorldPosition(startWorld);
    }

    const pellets = w.pellets || 1;
    const spread = w.spread || 0;
    const dmgTotals = new Map();
    const hsFlags = new Map();
    let anyHs = false;

    const glooMeshes = glooWalls.map((g) => g.mesh);
    for (let pi = 0; pi < pellets; pi++) {
      const sx = spread ? (Math.random() - 0.5) * spread * 2 : 0;
      const sy = spread ? (Math.random() - 0.5) * spread * 2 : 0;
      raycaster.setFromCamera(new THREE.Vector2(sx, sy), camera);
      const maxRange = pellets > 1 ? 38 : 95;
      const hits = raycaster.intersectObjects(targets, false);
      const glooHits = glooMeshes.length > 0 ? raycaster.intersectObjects(glooMeshes, false) : [];
      const wallDist = mapData.customMapLoaded ? mapData.rayHitsWall(raycaster.ray.origin, raycaster.ray.direction, maxRange) : Infinity;
      const glooDist = glooHits.length > 0 ? glooHits[0].distance : Infinity;
      const enemyDist = hits.length > 0 ? hits[0].distance : Infinity;
      let endWorld = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, maxRange);

      if (glooDist < enemyDist && glooDist < wallDist) {
        endWorld = glooHits[0].point;
        const hitGloo = glooWalls.find((g) => g.mesh === glooHits[0].object);
        if (hitGloo) {
          hitGloo.hp -= 28;
          hitGloo.mesh.material.opacity = 0.25 + 0.55 * Math.max(0, hitGloo.hp / hitGloo.maxHp);
          spawnShards(endWorld, hitGloo.isEnemy ? 0xff3b30 : 0x3beeff);
          if (hitGloo.hp <= 0) { scene.remove(hitGloo.mesh); glooWalls = glooWalls.filter((x) => x !== hitGloo); }
        }
      } else if (wallDist < enemyDist) {
        endWorld = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, wallDist);
        spawnShards(endWorld, 0xdbe2ec);
      } else if (hits.length > 0) {
        const hit = hits[0]; endWorld = hit.point;
        const e = hit.object.userData.enemy;
        if (e) {
          const isHs = hit.object.userData.part === 'head';
          const range = isHs ? w.headDmg : w.bodyDmg;
          let dmg = range[0] + Math.floor(Math.random() * (range[1] - range[0] + 1));
          const distHit = hit.distance || 10;
          if (w.optRange && distHit > w.optRange) {
            const drop = Math.max(w.minFalloff || 0.5, 1 - ((distHit - w.optRange) / 36));
            dmg = Math.max(5, Math.round(dmg * drop));
          }
          if (alokActive > 0 && saveData.skill === 'kelly') dmg = Math.round(dmg * 1.35);
          dmgTotals.set(e, (dmgTotals.get(e) || 0) + dmg);
          if (isHs) { hsFlags.set(e, true); anyHs = true; }
          spawnShards(hit.point, isHs ? 0xffd43b : 0xff3b30);
        }
      }
      spawnTracer(startWorld, endWorld, w.tracer);
    }

    if (dmgTotals.size > 0) {
      if (anyHs) { SFX.headshot(); pulseScreen('hs-flash', 170); } else SFX.hit();
      flashHitmarker(anyHs);
      dmgTotals.forEach((dmg, e) => {
        const isHs = !!hsFlags.get(e);
        if (isHs) headshots++;
        e.hp -= dmg; totalDamage += dmg; recordStat(PLAYER_NAME, 0, dmg); e.hitFlash = 0.14; e.flinch = 0.16;
        popDamage(dmg, isHs, e.group.position.clone().add(new THREE.Vector3(0, isHs ? 1.82 : 1.28, 0)));
        drawEnemyHp(e);
        crosshair.classList.add('bloom');
        clearTimeout(crosshair._bt);
        crosshair._bt = setTimeout(() => crosshair.classList.remove('bloom'), 95);
        if (e.hp <= 0) {
          screenShake = Math.max(screenShake, isHs ? 0.22 : 0.13);
          handleEnemyHitFinish(e, isHs, true, PLAYER_NAME, w.name);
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
    // Solid Gloo Wall push-out so player cannot walk through Gloo Walls!
    for (let i = 0; i < glooWalls.length; i++) {
      const g = glooWalls[i];
      const dx = pos.x - g.pos.x, dz = pos.z - g.pos.z;
      const dist = Math.hypot(dx, dz);
      const minD = 1.65;
      if (dist > 0.001 && dist < minD) {
        pos.x = g.pos.x + (dx / dist) * minD;
        pos.z = g.pos.z + (dz / dist) * minD;
      }
    }
  }

  function calcStereoPan(worldPos) {
    if (!worldPos) return { pan: 0, vol: 1 };
    const dx = worldPos.x - playerPos.x, dz = worldPos.z - playerPos.z;
    const dist = Math.hypot(dx, dz);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const pan = dist > 0.2 ? Math.max(-1, Math.min(1, (rx * dx + rz * dz) / dist)) : 0;
    const vol = Math.max(0.22, Math.min(1.0, 1.15 - dist / 46));
    return { pan, vol };
  }
  function damagePlayer(rawDmg, sourcePos) {
    if (!playing || playerKnocked) return;
    let dmg = rawDmg;
    if (vestHp > 0) {
      const blocked = Math.round(dmg * 0.30);
      dmg -= blocked;
      vestHp = Math.max(0, vestHp - Math.max(6, blocked * 2));
      if (vestHp === 0) showToast('💔 VEST BROKEN!');
    }
    if (helmHp > 0) {
      const hBlock = Math.round(dmg * 0.22);
      dmg -= hBlock;
      helmHp = Math.max(0, helmHp - Math.max(5, hBlock * 2));
      if (helmHp === 0) showToast('💔 HELMET BROKEN!');
    }
    hp -= Math.max(1, Math.round(dmg));
    SFX.hurt();
    pulseScreen('dmg-vignette', 160);
    if (sourcePos) showDamageDirection(sourcePos);
    if (hp <= 0) {
      const standingAllies = allies.filter((a) => a.group.visible && !a.knocked);
      if (standingAllies.length > 0) {
        hp = 0;
        playerKnocked = true;
        playerBleedTimer = 12.0;
        playerReviveProg = 0;
        isFiring = false;
        if (scoped) setScoped(false);
        SFX.knock();
        pushKillFeed('ENEMY', `${PLAYER_NAME} [KNOCKED]`, 'AR', false);
        showToast('⚠️ YOU ARE KNOCKED! ALLY REVIVE KARNE AA RAHA HAI!');
        updateCsScorebar();
      } else {
        hp = 0; playerDiedThisRound = true;
        endMatch(false);
      }
    }
    updateHud();
  }

  function updateHud() {
    const pct = Math.max(0, (hp / maxHp) * 100);
    const fill = $('hp-fill'); fill.style.width = pct + '%'; fill.className = pct < 35 ? 'low' : '';
    $('hp-text').textContent = `${Math.ceil(Math.max(0, hp))} / ${maxHp}`;
    $('wave-lbl').textContent = `CLASH SQUAD R${csRound}`;
    $('alive-lbl').textContent = `ALIVE: ${enemies.length}`;
    $('kills-lbl').textContent = kills; $('hs-lbl').textContent = headshots;
    $('gloo-cnt').textContent = glooLeft; $('med-cnt').textContent = medLeft;
    if ($('nade-cnt')) $('nade-cnt').textContent = nadeLeft;
    if ($('smoke-cnt')) $('smoke-cnt').textContent = smokeLeft;
    if ($('armor-lbl')) $('armor-lbl').textContent = `🦺 ${Math.round(vestHp)}% • 🪖 ${Math.round(helmHp)}%`;
    if ($('dmg-vignette')) $('dmg-vignette').classList.toggle('low-hp', playing && hp > 0 && hp / maxHp < 0.35);
    $('zone-lbl').textContent = `SAFE ZONE: ${Math.round((zoneRadius / 60) * 100)}%`;
    const epWrap = $('ep-wrap'), epFill = $('ep-fill'), epTxt = $('ep-text');
    if (epWrap && epFill) {
      epWrap.style.display = ep > 0.5 ? 'block' : 'none';
      epFill.style.width = Math.min(100, (ep / maxEp) * 100) + '%';
      if (epTxt) epTxt.textContent = `EP ${Math.ceil(ep)}`;
    }
    const cw = WEAPONS[curWpnKey];
    $('ammo-lbl').textContent = reloadTimer > 0 ? `RELOADING...` : (cw.isMelee ? 'FIST • +26% SPEED' : `${cw.name} • ${ammoMap[curWpnKey]}/${cw.magSize}`);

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
    const ctx = radarCtx, w = 164, h = 164, cx = 82, cy = 82, scale = 1.18;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(8,14,24,0.65)'; ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#00d9ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, zoneRadius * scale, 0, Math.PI * 2); ctx.stroke();
    const cos = Math.cos(-yaw), sin = Math.sin(-yaw);
    if (cyberCrate) {
      const dx = (cyberCrate.position.x - playerPos.x) * scale, dz = (cyberCrate.position.z - playerPos.z) * scale;
      const rx = dx * cos - dz * sin, ry = dx * sin + dz * cos;
      if (Math.hypot(rx, ry) < 74) {
        ctx.fillStyle = '#ffd43b';
        ctx.fillRect(cx + rx - 4, cy + ry - 4, 8, 8);
      }
    }
    allies.forEach((b) => {
      if (!b.group.visible) return;
      const dx = (b.group.position.x - playerPos.x) * scale, dz = (b.group.position.z - playerPos.z) * scale;
      const rx = dx * cos - dz * sin, ry = dx * sin + dz * cos;
      if (Math.hypot(rx, ry) < 74) {
        ctx.fillStyle = b.knocked ? '#fb923c' : '#38bdf8';
        ctx.beginPath(); ctx.arc(cx + rx, cy + ry, b.knocked ? 5.5 : 4, 0, Math.PI * 2); ctx.fill();
      }
    });
    enemies.forEach((e) => {
      const dx = (e.group.position.x - playerPos.x) * scale, dz = (e.group.position.z - playerPos.z) * scale;
      const rx = dx * cos - dz * sin, ry = dx * sin + dz * cos;
      if (Math.hypot(rx, ry) < 74) {
        ctx.fillStyle = e.knocked ? '#fbbf24' : (e.isBoss ? '#ffbb22' : '#ff323e');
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
    lootBoxes.forEach((l) => scene.remove(l.group));
    grenades.forEach((gr) => scene.remove(gr.mesh));
    shockwaves.forEach((sw) => scene.remove(sw.mesh));
    bossFireballs.forEach((fb) => scene.remove(fb.mesh)); bossFireballs = [];
    shells.forEach((sh) => scene.remove(sh.mesh)); shells = [];
    fallingCorpses.forEach((c) => scene.remove(c.group)); fallingCorpses = []; slowMoTimer = 0;
    if (cyberCrate) { scene.remove(cyberCrate); cyberCrate = null; }
    cyberProgress = 0;
    if ($('cyber-bar')) $('cyber-bar').style.display = 'none';
    enemyGrenades.forEach((eg) => { scene.remove(eg.mesh); if (eg.dangerRing) scene.remove(eg.dangerRing); }); enemyGrenades = [];
    smokeClouds.forEach((sm) => scene.remove(sm.group)); smokeClouds = [];
    chronoDome.visible = false; booyahCamTimer = 0;
    playerKnocked = false; playerBleedTimer = 0; playerReviveProg = 0;
    if ($('knocked-banner')) $('knocked-banner').style.display = 'none';
    if ($('revive-bar')) $('revive-bar').style.display = 'none';
    if ($('reload-bar')) $('reload-bar').style.display = 'none';
    lootBoxes = []; grenades = []; shockwaves = [];
    enemies = []; glooWalls = []; tracers = []; enemyBullets = []; shards = [];
  }

  const CS_ITEMS = [
    { id: 'cs_deagle', name: 'Desert Eagle', price: 500, desc: '1-Tap Pistol', apply() { ownedWeapons.deagle = true; selectWeapon('deagle'); } },
    { id: 'cs_mp40', name: 'MP40 Cobra', price: 1100, desc: 'Fast SMG', apply() { ownedWeapons.mp40 = true; selectWeapon('mp40'); } },
    { id: 'cs_ak47', name: 'AK-47 Dragon', price: 1400, desc: '3D Rifle', apply() { ownedWeapons.ak47 = true; selectWeapon('ak47'); } },
    { id: 'cs_m1887', name: 'M1887 One-Tap', price: 1500, desc: 'Close Blast', apply() { m1887Unlocked = true; ownedWeapons.m1887 = true; selectWeapon('m1887'); } },
    { id: 'cs_awm', name: 'AWM 6X Sniper', price: 1900, desc: '1-Shot Head', apply() { ownedWeapons.awm = true; selectWeapon('awm'); } },
    { id: 'cs_gloo', name: 'Gloo Wall +2', price: 300, desc: 'Instant Cover', apply() { glooLeft = Math.min(8, glooLeft + 2); } },
    { id: 'cs_med', name: 'Medkit +2', price: 250, desc: 'Fast Heal', apply() { medLeft = Math.min(6, medLeft + 2); } },
    { id: 'cs_nade', name: 'Frag Bomb +2', price: 350, desc: 'Area Blast', apply() { nadeLeft = Math.min(5, nadeLeft + 2); } },
    { id: 'cs_smoke', name: 'Smoke +2', price: 250, desc: 'Revive Cover', apply() { smokeLeft = Math.min(4, smokeLeft + 2); } },
    { id: 'cs_vest', name: 'Vest Lv.3', price: 500, desc: '100% Armor', apply() { vestHp = 100; maxHp = Math.min(200, Math.max(maxHp, 150)); hp = maxHp; } },
    { id: 'cs_helm', name: 'Helmet Lv.3', price: 400, desc: '100% Helm', apply() { helmHp = 100; helmetShield = 0.25; } },
    { id: 'cs_mush', name: '🍄 Mushroom', price: 200, desc: '+100 EP Auto-Heal', apply() { ep = Math.min(maxEp, ep + 100); } },
    { id: 'cs_rep', name: '🔧 Repair Kit', price: 200, desc: 'Fix Vest & Helm', apply() { vestHp = 100; helmHp = 100; helmetShield = 0.25; } }
  ];

  function updateCsScorebar() {
    const bar = $('cs-score-bar');
    if (!bar) return;
    if (playing) {
      bar.style.display = 'flex';
      $('cs-you-sc').textContent = csYouWins;
      $('cs-en-sc').textContent = csEnemyWins;
      $('cs-rnd-lbl').textContent = `ROUND ${csRound}`;
      let allyAlive = hp > 0 ? 1 : 0;
      allies.forEach((b) => { if (b.group.visible && !b.knocked) allyAlive++; });
      if ($('cs-ally-alive')) $('cs-ally-alive').textContent = allyAlive;
      const tm = $('cs-timer');
      if (tm) {
        const s = Math.max(0, Math.ceil(csRoundTimer));
        const mm = String(Math.floor(s / 60)).padStart(2, '0');
        const ss = String(s % 60).padStart(2, '0');
        tm.textContent = mm + ':' + ss;
        tm.classList.toggle('urgent', s <= 20);
      }
      if ($('cs-en-alive')) $('cs-en-alive').textContent = enemies.length;
    } else {
      bar.style.display = 'none';
    }
  }

  function registerCsKillBonus(isPlayerKill) {
    csCash += 300;
    if (!csFirstBlood) {
      csFirstBlood = true;
      csCash += 300;
      showStreak('🩸 FIRST BLOOD! +$300', 2); announce('First Blood!');
    }
    if (isPlayerKill) {
      csRoundKills++;
      if (csRoundKills === 4) {
        csCash += 500;
        showStreak('👑 ACE! QUADRA KILL! +$500', 3); announce('Quadra Kill! Ace!');
        SFX.booyah();
      }
    }
    updateCsScorebar();
  }

  function renderCsShop() {
    $('cs-cash-lbl').textContent = csCash;
    $('cs-shop-title').textContent = `ROUND ${csRound} — BUY GEAR`;
    const grid = $('cs-shop-grid');
    grid.innerHTML = '';
    CS_ITEMS.forEach((it) => {
      const card = document.createElement('div');
      card.className = 'shop-card';
      const afford = csCash >= it.price;
      card.innerHTML = `<div class="sc-name">${it.name}</div><div style="font-size:10px;color:#94a3b8;margin:2px 0 6px;">${it.desc}</div><button class="sc-btn" ${afford ? '' : 'style="opacity:0.45;"'}>$${it.price}</button>`;
      const buyBtn = card.querySelector('button');
      const doBuy = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        SFX.ensure();
        if (csCash < it.price) { showToast('CASH KAM HAI!'); return; }
        csCash -= it.price;
        it.apply();
        SFX.buy();
        updateHud();
        renderCsShop();
        showToast(`${it.name} BOUGHT!`);
      };
      buyBtn.addEventListener('touchstart', doBuy, { passive: false });
      buyBtn.addEventListener('click', doBuy);
      grid.appendChild(card);
    });
  }

  function startClashRound() {
    clearEntities();
    csShopOpen = true;
    isFiring = false; setScoped(false);
    if (csRound === 1 || playerDiedThisRound) {
      ownedWeapons = { deagle: true, fist: true, ak47: false, mp40: false, awm: false, m1887: false };
      m1887Unlocked = false;
      vestHp = 0; helmHp = 0; maxHp = 100;
      selectWeapon('deagle');
    } else {
      syncWeaponButtons();
    }
    playerDiedThisRound = false;
    hp = maxHp; csFirstBlood = false; csRoundKills = 0;
    ammoMap = { ak47: 30, mp40: 32, awm: 5, m1887: 2, deagle: 7 }; smokeLeft = Math.max(1, smokeLeft);
    reloadTimer = 0;
    const baseGY = mapData.customMapLoaded ? mapData.getGroundY(0, 22, 25, 45) : 0;
    playerPos.set(0, baseGY + 1.72, 22); playerVy = 0; onGround = true; yaw = 0; pitch = 0;
    parachuting = false; playerChute.visible = false; $('alt-badge').style.display = 'none';
    csRoundTimer = 90; csFreezeTimer = 0; csLastFreezeSec = 0;
    const allySpawns = [[-4, 23], [4, 23], [-8, 21]];
    allies.forEach((b, idx) => {
      window.ModelLoader.upgradeTeammateModel(b);
      b.group.position.set(allySpawns[idx][0], baseGY, allySpawns[idx][1]);
      b.group.scale.y = 1;
      b.group.rotation.x = 0;
      b.group.visible = true;
      b.hp = 100; b.maxHp = 100; b.knocked = false; b.reviveProg = 0;
      b.shootTimer = 0.9 + idx * 0.2;
      if (b.marker) b.marker.material.color.setHex(0x22d3ee);
      if (b.allyRing) b.allyRing.material.color.setHex(0x38bdf8);
      drawAllyHp(b);
    });
    zoneRadius = 44; zoneTarget = 24;
    wave = csRound;
    const enSpawns = [[-16, -18], [-6, -24], [7, -23], [17, -17]];
    for (let i = 0; i < 4; i++) spawnEnemy(false, false, ENEMY_NAMES[i]);
    enemies.forEach((e, idx) => {
      const [ex, ez] = enSpawns[idx % enSpawns.length];
      const egy = mapData.customMapLoaded ? mapData.getGroundY(ex, ez) : 0;
      e.group.position.set(ex, egy, ez);
    });
    // Spawn Glowing Cyber Airdrop in Center of Clock Tower on Round 2+!
    if (csRound >= 2) {
      const cg = new THREE.Group();
      const boxM = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 1.5, 1.7),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x713f12, metalness: 0.7, roughness: 0.25 })
      );
      boxM.position.y = 0.75;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.45, 22, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
      );
      beam.position.y = 11;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(3.8, 4.2, 24),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12;
      cg.add(boxM, beam, ring);
      const cy = mapData.customMapLoaded ? mapData.getGroundY(0, 0) : 0;
      cg.position.set(0, cy, 0);
      scene.add(cg);
      cyberCrate = cg; cyberProgress = 0;
    }
    updateCsScorebar();
    updateHud();
    renderCsShop();
    touchLayer.style.display = 'none';
    $('cs-shop-modal').style.display = 'flex';
  }

  function onClashRoundEnd(playerWon) {
    if (playerWon) {
      csYouWins++; csCash += 1800;
      showStreak(`ROUND ${csRound} WON! +$1800`, 2);
      SFX.booyah();
    } else {
      csEnemyWins++; csCash += 1400;
      showToast(`ROUND ${csRound} LOST! +$1400`);
    }
    updateCsScorebar();
    if (csYouWins >= 4) { setTimeout(() => endMatch(true), 900); return; }
    if (csEnemyWins >= 4) { setTimeout(() => endMatch(false), 900); return; }
    csRound++;
    setTimeout(() => { if (playing) startClashRound(); }, 1300);
  }

  function closeCsShopAndFight(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    if (!csShopOpen) return;
    SFX.ensure();
    SFX.stopLobbyBgm();
    csShopOpen = false;
    csFreezeTimer = 2.4;
    booyahCamTimer = 0;
    camera.up.set(0, 1, 0);
    camera.rotation.set(0, yaw, 0, 'YXZ');
    csLastFreezeSec = 4;
    allies.forEach((b) => {
      window.ModelLoader.upgradeTeammateModel(b);
      b.group.visible = true;
    });
    updateCsScorebar();
    $('cs-shop-modal').style.display = 'none';
    touchLayer.style.display = 'block';
    showToast(`ROUND ${csRound} — 4v4 SQUAD READY!`);
  }
  $('btn-cs-ready').addEventListener('touchstart', closeCsShopAndFight, { passive: false });
  $('btn-cs-ready').addEventListener('click', closeCsShopAndFight);

  function onAllEnemiesCleared() {
    if (gameMode === 'clash') { onClashRoundEnd(true); return; }
    if (gameMode === 'zombie' || wave < 3) {
      glooLeft = Math.min(8, glooLeft + 2); medLeft = Math.min(6, medLeft + 1); nadeLeft = Math.min(5, nadeLeft + 1);
      setTimeout(() => { if (playing) spawnWave(wave + 1); }, 900);
    } else {
      endMatch(true);
    }
  }

  function startMatch() {
    SFX.ensure(); SFX.stopLobbyBgm(); clearEntities();
    playerPos.set(0, 48, 22); playerVy = 0; onGround = false; yaw = 0; pitch = -0.35;
    parachuting = true; emoteTimer = 0;
    playerChute.visible = true;
    $('alt-badge').style.display = 'block';
    $('btn-emote').classList.remove('dancing');
    SFX.chuteOpen();
    inJeep = false; jeep.group.position.set(6.5, 0, 20); jeep.heading = 0; jeep.speed = 0; jeep.group.rotation.y = 0;
    $('drive-lbl').textContent = 'DRIVE'; $('btn-drive').classList.remove('in-jeep'); $('btn-drive').style.display = 'none';
    squadBot.group.position.set(-3.2, 0, 26); squadBot.group.visible = true; squadBot.shootTimer = 0.8;
    applyEquippedSkins();
    PLAYER_NAME = (saveData.ign || 'NEERAJ').trim().toUpperCase() || 'NEERAJ';
    initMatchStats(); syncSkillButtonUI();
    hp = maxHp; glooLeft = 5; medLeft = 4; nadeLeft = 3; smokeLeft = 1; medTimer = 0;
    ammoMap = { ak47: 30, mp40: 32, awm: 5, m1887: 2, deagle: 7 }; reloadTimer = 0; crouching = false; $('btn-crouch').classList.remove('active');
    streakCount = 0; streakTimer = 0; screenShake = 0;
    $('streak-banner').classList.remove('show');
    alokActive = 0; alokCooldown = 0; alokRing.visible = false;
    $('alok-vignette').style.opacity = '0';
    m1887Unlocked = false;
    const mBtn = $('btn-m1887');
    if (mBtn) { mBtn.classList.add('locked'); mBtn.classList.remove('gold-unlocked'); }
    airdropTimer = 8.0; airdropDropped = false;
    kills = 0; headshots = 0; totalDamage = 0; zoneRadius = 43; zoneTarget = 58; isFiring = false;
    matchStartTime = performance.now(); playing = true;
    ownedWeapons = { deagle: true, ak47: false, mp40: false, awm: false, m1887: false }; vestHp = 0; helmHp = 0;
    selectWeapon('deagle'); setScoped(false);
    startOverlay.style.display = 'none'; endOverlay.style.display = 'none';
    if ($('btn-cam')) { $('btn-cam').textContent = tppMode ? 'FPP' : 'TPP'; $('btn-cam').classList.toggle('tpp-on', tppMode); }
    hud.style.display = 'block'; touchLayer.style.display = 'block'; crosshair.style.display = 'block';
    $('med-progress-wrap').style.opacity = '0';
    if (gameMode === 'clash') {
      csRound = 1; csYouWins = 0; csEnemyWins = 0; csCash = 500; maxHp = 100;
      startClashRound();
    } else {
      csExtraBots.forEach((b) => { b.group.visible = false; });
      if ($('cs-score-bar')) $('cs-score-bar').style.display = 'none';
      spawnWave(1); updateHud(); showToast('PARACHUTE DROP! LANDING ZONE CHUNO');
    }
  }

  function endMatch(win) {
    if (!win && gameMode === 'clash' && csEnemyWins < 3 && playing) {
      onClashRoundEnd(false);
      return;
    }
    playing = false; isFiring = false; setScoped(false); csShopOpen = false;
    if ($('cs-shop-modal')) $('cs-shop-modal').style.display = 'none';
    if ($('cs-score-bar')) $('cs-score-bar').style.display = 'none';
    csExtraBots.forEach((b) => { b.group.visible = false; });
    alokRing.visible = false; $('alok-vignette').style.opacity = '0'; playerHero.group.visible = false; squadBot.group.visible = false; playerChute.visible = false; $('alt-badge').style.display = 'none'; parachuting = false; emoteTimer = 0;
    const elapsed = Math.max(1, Math.round((performance.now() - matchStartTime) / 1000));
    hud.style.display = 'none'; touchLayer.style.display = 'none'; crosshair.style.display = 'none';
    endOverlay.style.display = 'flex';
    $('end-tag').textContent = win ? 'VICTORY' : 'DEFEATED';
    if (win) { saveData.streak = (saveData.streak || 0) + 1; addRP(25); announce('Booyah!'); }
    else { saveData.streak = 0; }
    persistSave();
    $('end-title').textContent = win ? `BOOYAH! (${csYouWins} - ${csEnemyWins})` : `DEFEAT (${csYouWins} - ${csEnemyWins})`;
    $('end-sub').textContent = win ? 'Clock Tower safe hai — tumne sabhi Shadow Raiders ko hara diya!' : 'Shadow Raiders ne gher liya! AWM Scope + Alok Aura use karke phir try karo.';
    const myRow = matchStats[PLAYER_NAME] || { kills, dmg: totalDamage };
    const myKills = myRow.kills || 0;
    const myDmg = myRow.dmg || 0;
    $('st-kills').textContent = myKills;
    const hsPct = myKills > 0 ? Math.min(100, Math.round((headshots / myKills) * 100)) : 0;
    $('st-hs').textContent = `${headshots} (${hsPct}%)`;
    if (myKills > (saveData.bestKills || 0)) { saveData.bestKills = myKills; persistSave(); }
    updateRankUI();
    $('st-dmg').textContent = myDmg; $('st-time').textContent = elapsed + 's';
    const mvp = getMvpEntry();
    if ($('end-mvp-pill')) {
      $('end-mvp-pill').style.display = 'inline-block';
      $('end-mvp-pill').textContent = `👑 MATCH MVP: ${mvp.name} (${mvp.stat.kills} KILLS • ${mvp.stat.dmg} DMG)`;
    }
    renderScoreboard('end-sb-wrap', true);
    if (mvp.name === PLAYER_NAME && kills > 0) { addCoins(100); showToast('👑 YOU ARE MVP! +100 BONUS COINS!'); }
    if (win) { addCoins(150); addRP(60); SFX.booyah(); }
    setTimeout(() => { if (!playing) SFX.startLobbyBgm(); }, 1800);
  }

  $('btn-play').addEventListener('click', startMatch);
  $('btn-retry').addEventListener('click', startMatch);
  $('btn-mute').addEventListener('click', () => { $('btn-mute').textContent = SFX.toggleMute() ? '🔇' : '🔊'; });
  if ($('btn-fs')) {
    $('btn-fs').addEventListener('click', (e) => {
      e.stopPropagation(); SFX.ensure();
      try {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().then(() => {
            if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
          }).catch(() => {});
          showToast('⛶ FULLSCREEN LANDSCAPE ON!');
        } else {
          document.exitFullscreen().catch(() => {});
        }
      } catch (_) {}
    });
  }
  if ($('btn-qswitch')) {
    $('btn-qswitch').addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); quickSwitchWeapon(); }, { passive: false });
    $('btn-qswitch').addEventListener('click', (e) => { e.stopPropagation(); quickSwitchWeapon(); });
  }
  $('btn-open-shop').addEventListener('click', () => { SFX.ensure(); renderShop(); $('shop-modal').style.display = 'flex'; });
  $('btn-close-shop').addEventListener('click', () => { $('shop-modal').style.display = 'none'; });
  document.querySelectorAll('.wx-btn').forEach((b) => b.addEventListener('click', () => { SFX.ensure(); setWeather(b.dataset.wx); }));
  document.querySelectorAll('.sens-btn').forEach((b) => {
    const val = parseFloat(b.dataset.sens);
    if (Math.abs((saveData.sens || 1.05) - val) < 0.05) {
      document.querySelectorAll('.sens-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
    }
    b.addEventListener('click', () => {
      SFX.ensure();
      saveData.sens = val; persistSave();
      document.querySelectorAll('.sens-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      showToast('AIM SENSITIVITY UPDATED!');
    });
  });
  $('btn-drive').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); toggleJeep(); });
  $('btn-drive').addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); SFX.ensure(); toggleJeep(); }, { passive: false });
  document.querySelectorAll('.mode-btn').forEach((b) => b.addEventListener('click', () => { SFX.ensure(); setGameMode(b.dataset.mode); }));
  $('btn-emote').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); triggerEmote(); });
  $('btn-reload').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); startReload(); });
  $('btn-reload').addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); SFX.ensure(); startReload(); }, { passive: false });
  $('btn-crouch').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); toggleCrouch(); });
  $('btn-crouch').addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); SFX.ensure(); toggleCrouch(); }, { passive: false });
  $('btn-emote').addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); SFX.ensure(); triggerEmote(); }, { passive: false });
  applyEquippedSkins(); renderShop(); updateRankUI(); setWeather('day'); syncSkillButtonUI();
  if ($('player-name-input')) {
    $('player-name-input').value = saveData.ign || 'NEERAJ';
    PLAYER_NAME = saveData.ign || 'NEERAJ';
    $('player-name-input').addEventListener('input', (e) => {
      const v = e.target.value.replace(/[^a-zA-Z0-9_ ]/g, '').toUpperCase();
      saveData.ign = v || 'NEERAJ'; PLAYER_NAME = saveData.ign; persistSave();
    });
  }
  document.querySelectorAll('.skill-btn').forEach((b) => {
    b.addEventListener('click', () => {
      SFX.ensure();
      saveData.skill = b.dataset.skill; persistSave(); syncSkillButtonUI();
      showToast(`SKILL: ${b.dataset.skill.toUpperCase()} EQUIPPED!`);
    });
  });
  document.querySelectorAll('.cmd-btn').forEach((b) => {
    const runCmd = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      SFX.ensure(); SFX.radio();
      squadCmd = b.dataset.cmd;
      document.querySelectorAll('.cmd-btn').forEach((x) => x.classList.toggle('active', x.dataset.cmd === squadCmd));
      if (squadCmd === 'rush') { showToast('⚔️ SQUAD: RUSH ENEMIES!'); announce('Squad, Rush!'); }
      else if (squadCmd === 'help') { showToast('➕ SQUAD: COME HELP ME!'); announce('Need backup!'); }
      else { showToast('🛡️ SQUAD: HOLD FORMATION!'); announce('Hold position!'); }
    };
    b.addEventListener('touchstart', runCmd, { passive: false });
    b.addEventListener('click', runCmd);
  });
  if ($('btn-smoke')) {
    $('btn-smoke').addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); SFX.ensure(); throwSmoke(); }, { passive: false });
    $('btn-smoke').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); throwSmoke(); });
  }
  if ($('btn-sb')) {
    const openSb = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } SFX.ensure(); renderScoreboard('sb-table-wrap'); $('sb-modal').style.display = 'flex'; };
    $('btn-sb').addEventListener('touchstart', openSb, { passive: false });
    $('btn-sb').addEventListener('click', openSb);
  }
  // Free-Look Eye Button (Orbit camera 360 around Kelly while running!)
  const eyeBtn = $('btn-freelook');
  if (eyeBtn) {
    let eyeId = null, eyeX = 0;
    eyeBtn.addEventListener('touchstart', (e) => {
      if (hudEditing) return;
      e.preventDefault(); e.stopPropagation();
      if (eyeId === null && e.changedTouches.length > 0) {
        eyeId = e.changedTouches[0].identifier; eyeX = e.changedTouches[0].clientX;
        freeLookActive = true; eyeBtn.classList.add('pressed');
      }
    }, { passive: false });
    eyeBtn.addEventListener('touchmove', (e) => {
      if (hudEditing || eyeId === null) return;
      e.preventDefault(); e.stopPropagation();
      for (const t of e.changedTouches) {
        if (t.identifier === eyeId) {
          freeLookYaw -= (t.clientX - eyeX) * 0.011;
          eyeX = t.clientX; break;
        }
      }
    }, { passive: false });
    const endEye = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === eyeId) { eyeId = null; freeLookActive = false; eyeBtn.classList.remove('pressed'); break; }
      }
    };
    eyeBtn.addEventListener('touchend', endEye);
    eyeBtn.addEventListener('touchcancel', endEye);
  }

  // Custom HUD Layout Editor (Drag any action button + Resize + Save to localStorage!)
  function applySavedHudLayout() {
    const sc = (saveData.hudScale || 100) / 100;
    const layout = saveData.hudLayout || {};
    document.querySelectorAll('#touch-layer .action-btn').forEach((btn) => {
      const pos = layout[btn.id];
      if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
        btn.style.left = pos.x + '%';
        btn.style.top = pos.y + '%';
        btn.style.right = 'auto';
        btn.style.bottom = 'auto';
      } else {
        btn.style.left = ''; btn.style.top = ''; btn.style.right = ''; btn.style.bottom = '';
      }
      btn.style.transform = sc === 1 ? '' : `scale(${sc})`;
    });
    if ($('hud-size-slider')) $('hud-size-slider').value = saveData.hudScale || 100;
    if ($('hud-size-val')) $('hud-size-val').textContent = (saveData.hudScale || 100) + '%';
  }
  applySavedHudLayout();

  function openHudEditor(fromWhere) {
    hudEditReturnTo = fromWhere;
    hudEditing = true;
    startOverlay.style.display = 'none';
    if ($('pause-modal')) $('pause-modal').style.display = 'none';
    touchLayer.style.display = 'block';
    touchLayer.classList.add('editing');
    if ($('hud-editor-bar')) $('hud-editor-bar').style.display = 'flex';
  }
  function closeHudEditor() {
    hudEditing = false;
    touchLayer.classList.remove('editing');
    if ($('hud-editor-bar')) $('hud-editor-bar').style.display = 'none';
    if (hudEditReturnTo === 'pause') {
      touchLayer.style.display = 'none';
      if ($('pause-modal')) $('pause-modal').style.display = 'flex';
    } else {
      touchLayer.style.display = 'none';
      startOverlay.style.display = 'flex';
    }
  }
  if ($('btn-hud-edit')) $('btn-hud-edit').addEventListener('click', () => { SFX.ensure(); openHudEditor('lobby'); });
  if ($('btn-pause-hud')) {
    const oP = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } openHudEditor('pause'); };
    $('btn-pause-hud').addEventListener('click', oP);
    $('btn-pause-hud').addEventListener('touchstart', oP, { passive: false });
  }
  if ($('hud-size-slider')) {
    $('hud-size-slider').addEventListener('input', (e) => {
      saveData.hudScale = parseInt(e.target.value, 10) || 100;
      applySavedHudLayout();
    });
  }
  if ($('btn-hud-reset')) {
    $('btn-hud-reset').addEventListener('click', () => {
      saveData.hudLayout = {}; saveData.hudScale = 100; persistSave();
      applySavedHudLayout(); showToast('HUD RESET TO DEFAULT!');
    });
  }
  if ($('btn-hud-save')) {
    $('btn-hud-save').addEventListener('click', () => {
      persistSave(); showToast('CUSTOM HUD SAVED!'); closeHudEditor();
    });
  }
  // Enable dragging on every action button while hudEditing === true
  document.querySelectorAll('#touch-layer .action-btn').forEach((btn) => {
    let dragId = null;
    const moveTo = (cx, cy) => {
      const xPct = Math.max(2, Math.min(92, ((cx - btn.offsetWidth / 2) / window.innerWidth) * 100));
      const yPct = Math.max(12, Math.min(88, ((cy - btn.offsetHeight / 2) / window.innerHeight) * 100));
      btn.style.left = xPct + '%'; btn.style.top = yPct + '%';
      btn.style.right = 'auto'; btn.style.bottom = 'auto';
      saveData.hudLayout = saveData.hudLayout || {};
      saveData.hudLayout[btn.id] = { x: Math.round(xPct * 10) / 10, y: Math.round(yPct * 10) / 10 };
    };
    btn.addEventListener('touchstart', (e) => {
      if (!hudEditing) return;
      e.preventDefault(); e.stopImmediatePropagation();
      dragId = e.changedTouches[0].identifier;
    }, { capture: true, passive: false });
    btn.addEventListener('touchmove', (e) => {
      if (!hudEditing || dragId === null) return;
      e.preventDefault(); e.stopImmediatePropagation();
      for (const t of e.changedTouches) if (t.identifier === dragId) { moveTo(t.clientX, t.clientY); break; }
    }, { capture: true, passive: false });
    btn.addEventListener('touchend', () => { dragId = null; }, { capture: true });
    btn.addEventListener('mousedown', (e) => {
      if (!hudEditing) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const onMm = (me) => moveTo(me.clientX, me.clientY);
      const onMu = () => { window.removeEventListener('mousemove', onMm); window.removeEventListener('mouseup', onMu); };
      window.addEventListener('mousemove', onMm); window.addEventListener('mouseup', onMu);
    }, { capture: true });
  });

  if ($('btn-close-sb')) {
    const closeSb = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } $('sb-modal').style.display = 'none'; };
    $('btn-close-sb').addEventListener('touchstart', closeSb, { passive: false });
    $('btn-close-sb').addEventListener('click', closeSb);
  }
  function setPaused(on) {
    if (!playing) return;
    paused = !!on;
    isFiring = false;
    if ($('pause-modal')) $('pause-modal').style.display = paused ? 'flex' : 'none';
    touchLayer.style.display = paused ? 'none' : (csShopOpen ? 'none' : 'block');
  }
  if ($('btn-pause')) {
    $('btn-pause').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); setPaused(true); });
    $('btn-pause').addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); SFX.ensure(); setPaused(true); }, { passive: false });
  }
  if ($('btn-resume')) {
    $('btn-resume').addEventListener('click', () => { SFX.ensure(); setPaused(false); });
    $('btn-resume').addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); setPaused(false); }, { passive: false });
  }
  if ($('btn-exit-lobby')) {
    const exitToLobby = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      paused = false; playing = false; csShopOpen = false; isFiring = false;
      clearEntities();
      if ($('pause-modal')) $('pause-modal').style.display = 'none';
      if ($('cs-shop-modal')) $('cs-shop-modal').style.display = 'none';
      if ($('cs-score-bar')) $('cs-score-bar').style.display = 'none';
      hud.style.display = 'none'; touchLayer.style.display = 'none'; crosshair.style.display = 'none';
      startOverlay.style.display = 'flex';
      SFX.startLobbyBgm();
    };
    $('btn-exit-lobby').addEventListener('click', exitToLobby);
    $('btn-exit-lobby').addEventListener('touchstart', exitToLobby, { passive: false });
  }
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
    const sm = saveData.sens || 1.05; const sens = (scoped ? 0.0022 : 0.0055) * sm;
    for (const t of e.changedTouches) if (t.identifier === lookTouchId) {
      const dx = t.clientX - lastLookX, dy = t.clientY - lastLookY;
      lastLookX = t.clientX; lastLookY = t.clientY;
      yaw -= dx * sens; pitch = Math.max(-0.82, Math.min(0.85, pitch - dy * sens * 0.85)); if (dy < -1.5) aimDragUp = Math.min(0.35, aimDragUp + (-dy) * 0.012);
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

  const afBtn = $('btn-autofire');
  function syncAutoFireUI() {
    if (!afBtn) return;
    afBtn.textContent = saveData.autoFire ? 'AUTO-FIRE: ON' : 'AUTO-FIRE: OFF';
    afBtn.classList.toggle('active', !!saveData.autoFire);
  }
  syncAutoFireUI();
  if (afBtn) {
    afBtn.addEventListener('click', () => {
      SFX.ensure();
      saveData.autoFire = !saveData.autoFire;
      persistSave();
      syncAutoFireUI();
      showToast(saveData.autoFire ? 'AUTO-FIRE ENABLED!' : 'AUTO-FIRE OFF');
    });
  }
  const startLobbyBgmOnce = () => { if (!playing) SFX.startLobbyBgm(); };
  startOverlay.addEventListener('touchstart', startLobbyBgmOnce, { once: true, passive: true });
  startOverlay.addEventListener('click', startLobbyBgmOnce, { once: true });

  ['btn-fire', 'btn-fire-left'].forEach((fid) => {
    const fb = $(fid);
    if (!fb) return;
    let fTouchId = null, fLastX = 0, fLastY = 0;
    fb.addEventListener('touchstart', (e) => {
      e.preventDefault(); e.stopPropagation(); SFX.ensure();
      isFiring = true; fb.classList.add('pressed');
      if (fTouchId === null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        fTouchId = t.identifier; fLastX = t.clientX; fLastY = t.clientY;
      }
    }, { passive: false });
    fb.addEventListener('touchmove', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (!playing || paused || fTouchId === null) return;
      const sm = saveData.sens || 1.05;
      const sens = (scoped ? 0.0022 : 0.0056) * sm;
      for (const t of e.changedTouches) {
        if (t.identifier === fTouchId) {
          const dx = t.clientX - fLastX, dy = t.clientY - fLastY;
          fLastX = t.clientX; fLastY = t.clientY;
          yaw -= dx * sens;
          pitch = Math.max(-0.82, Math.min(0.85, pitch - dy * sens * 0.9));
          if (dy < -1.2) aimDragUp = Math.min(0.42, aimDragUp + (-dy) * 0.016);
          break;
        }
      }
    }, { passive: false });
    const endFireTouch = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === fTouchId) { fTouchId = null; isFiring = false; fb.classList.remove('pressed'); break; }
      }
    };
    fb.addEventListener('touchend', endFireTouch);
    fb.addEventListener('touchcancel', endFireTouch);
    fb.addEventListener('mousedown', (e) => { e.stopPropagation(); SFX.ensure(); isFiring = true; });
  });

  $('btn-scope').addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); setScoped(!scoped); }, { passive: false });
  $('btn-scope').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); setScoped(!scoped); });
  $('btn-alok').addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); activateAlok(); }, { passive: false });
  $('btn-alok').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); activateAlok(); });
  $('btn-nade').addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); throwGrenade(); }, { passive: false });
  $('btn-nade').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); throwGrenade(); });
  $('btn-gloo').addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); deployGlooWall(); }, { passive: false });
  $('btn-gloo').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); deployGlooWall(); });
  $('btn-med').addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); useMedkit(); }, { passive: false });
  $('btn-med').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); useMedkit(); });

  function doJump() { if (playing && onGround) { playerVy = 9.4; onGround = false; SFX.jump(); } }
  $('btn-jump').addEventListener('touchstart', (e) => { e.preventDefault(); SFX.ensure(); doJump(); }, { passive: false });
  $('btn-jump').addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); doJump(); });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true; if (!playing) return;
    if (e.code === 'Space') doJump();
    if (e.code === 'Digit1') selectWeapon('ak47');
    if (e.code === 'Digit2') selectWeapon('mp40');
    if (e.code === 'Digit3') selectWeapon('awm');
    if (e.code === 'Digit4') selectWeapon('m1887');
    if (e.code === 'Digit5') selectWeapon('deagle');
    if (e.code === 'Digit6') selectWeapon('fist');
    if (e.code === 'KeyQ') quickSwitchWeapon();
    if (e.code === 'KeyC') toggleTPP();
    if (e.code === 'KeyV') toggleJeep();
    if (e.code === 'KeyB') triggerEmote();
    if (e.code === 'KeyX') startReload();
    if (e.code === 'KeyZ' || e.code === 'ShiftLeft') toggleCrouch();
    if (e.code === 'KeyF') setScoped(!scoped);
    if (e.code === 'KeyR') activateAlok();
    if (e.code === 'KeyG') throwGrenade();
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
    const rawDt = Math.min(0.05, (now - prev) / 1000); prev = now;
    if (slowMoTimer > 0) slowMoTimer = Math.max(0, slowMoTimer - rawDt);
    const dt = slowMoTimer > 0 ? rawDt * 0.28 : rawDt;
    aimDragUp = Math.max(0, aimDragUp - rawDt * 1.4);

    const rp = mapData.rainGeo.attributes.position.array;
    for (let i = 0; i < mapData.RAIN_CNT; i++) { rp[i * 3 + 1] -= 22 * dt; if (rp[i * 3 + 1] < 0) rp[i * 3 + 1] = 30; }
    mapData.rainGeo.attributes.position.needsUpdate = true;

    const fp = mapData.fireGeo.attributes.position.array;
    for (let i = 0; i < mapData.FIRE_CNT; i++) { fp[i * 3 + 1] += 4.2 * dt; if (fp[i * 3 + 1] > 33) fp[i * 3 + 1] = 15 + Math.random() * 4; }
    mapData.fireGeo.attributes.position.needsUpdate = true;
    fireLight.intensity = 2.9 + Math.sin(now * 0.011) * 0.55;

    if (paused) { renderer.render(scene, camera); return; }
    if (!playing || csShopOpen) {
      const a = now * 0.00024;
      camera.fov = 72; camera.updateProjectionMatrix();
      camera.position.set(Math.sin(a) * 26, 10.5, Math.cos(a) * 26 - 4);
      camera.up.set(0, 1, 0); camera.lookAt(0, 8, -22); gunGroup.visible = false; playerHero.group.visible = false;
      allies.forEach((b) => { b.group.visible = false; });
      zoneMesh.scale.set(zoneRadius, 1, zoneRadius);
      renderer.render(scene, camera); return;
    }

    // 3-2-1 Pre-Round Freeze Countdown Banner
    if (csFreezeTimer > 0) {
      csFreezeTimer = Math.max(0, csFreezeTimer - rawDt);
      const sec = Math.ceil(csFreezeTimer * 1.25);
      const fb = $('freeze-banner');
      if (sec !== csLastFreezeSec) {
        csLastFreezeSec = sec;
        if (fb) {
          fb.textContent = sec > 0 ? String(sec) : 'FIGHT!';
          fb.classList.add('show');
        }
        SFX.countdown(sec <= 0);
        if (sec <= 0) {
          announce('Fight!');
          setTimeout(() => { if (fb) fb.classList.remove('show'); }, 650);
        }
      }
    }

    // 90s Clash Squad Round Timer + Fast Final-35s Zone Shrink
    if (csFreezeTimer <= 0 && enemies.length > 0) {
      csRoundTimer = Math.max(0, csRoundTimer - dt);
      if (csRoundTimer < 35) zoneTarget = 8;
      updateCsScorebar();
      if (csRoundTimer <= 0) {
        let allyStanding = hp > 0 ? 1 : 0;
        allies.forEach((b) => { if (b.group.visible && !b.knocked) allyStanding++; });
        const enStanding = enemies.filter((e) => !e.knocked).length;
        onClashRoundEnd(allyStanding >= enStanding);
        return;
      }
    }

    // Center Cyber Airdrop Capture (Active Gameplay!)
    if (cyberCrate && csFreezeTimer <= 0) {
      cyberCrate.children[0].rotation.y += dt * 1.4;
      const dc = Math.hypot(playerPos.x - cyberCrate.position.x, playerPos.z - cyberCrate.position.z);
      if (dc < 4.5) {
        cyberProgress = Math.min(1, cyberProgress + dt / 2.4);
        $('cyber-bar').style.display = 'block';
        $('cyber-fill').style.width = Math.round(cyberProgress * 100) + '%';
        if (cyberProgress >= 1) {
          scene.remove(cyberCrate); cyberCrate = null;
          $('cyber-bar').style.display = 'none';
          m1887Unlocked = true; ownedWeapons.m1887 = true; vestHp = 100; helmHp = 100;
          selectWeapon('m1887');
          maxHp = Math.min(200, maxHp + 50); hp = maxHp; helmetShield = 0.25;
          csCash += 800; glooLeft = Math.min(8, glooLeft + 2);
          SFX.booyah(); announce('Cyber Airdrop Captured!');
          showStreak('⚡ CYBER AIRDROP! M1887 + ARMOR + $800!', 2);
          updateHud();
        }
      } else {
        cyberProgress = Math.max(0, cyberProgress - dt * 0.5);
        $('cyber-bar').style.display = 'none';
      }
    }

    // Active Character Skill Timer (Alok / Chrono Shield / Kelly Dash)
    if (alokActive > 0) {
      alokActive = Math.max(0, alokActive - dt);
      const sk = saveData.skill || 'alok';
      if (sk === 'alok') {
        hp = Math.min(maxHp, hp + 12 * dt);
        alokRing.position.set(playerPos.x, Math.max(0.09, playerPos.y - 1.6), playerPos.z);
        alokRing.rotation.z = now * 0.003;
        const pulse = 1 + Math.sin(now * 0.01) * 0.1;
        alokRing.scale.set(pulse, pulse, 1);
      } else if (sk === 'chrono') {
        chronoDome.position.set(playerPos.x, playerPos.y - 0.5, playerPos.z);
        chronoDome.rotation.y += dt * 1.4;
      } else if (sk === 'kelly') {
        alokRing.position.set(playerPos.x, Math.max(0.09, playerPos.y - 1.6), playerPos.z);
        alokRing.rotation.z = now * 0.009;
      }
      if (alokActive <= 0) {
        alokRing.visible = false;
        chronoDome.visible = false;
        $('alok-vignette').style.opacity = '0';
      }
    } else if (alokCooldown > 0) {
      alokCooldown = Math.max(0, alokCooldown - dt);
    }
    // Smoke Clouds fade & lifetime
    for (let i = smokeClouds.length - 1; i >= 0; i--) {
      const sm = smokeClouds[i];
      sm.life -= dt;
      sm.group.rotation.y += dt * 0.25;
      sm.mat.opacity = Math.min(0.72, (sm.life / 2.0) * 0.72);
      if (sm.life <= 0) { scene.remove(sm.group); smokeClouds.splice(i, 1); }
    }

    const showHero = (tppMode || parachuting || emoteTimer > 0) && !scoped && !inJeep;
    gunGroup.visible = !scoped && !showHero && !inJeep;
    playerHero.group.visible = showHero;
    let mx = csFreezeTimer > 0 ? 0 : joyVec.x, mz = csFreezeTimer > 0 ? 0 : joyVec.y;
    if (keys['KeyW'] || keys['ArrowUp']) mz -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) mz += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
    const mag = Math.hypot(mx, mz); if (mag > 1) { mx /= mag; mz /= mag; }

    const isSprinting = !scoped && !crouching && mag > 0.82 && !inJeep;
    const baseSpd = alokActive > 0 ? (saveData.skill === 'kelly' ? 21.5 : 15.2) : (parachuting ? 14.0 : (isSprinting ? 12.8 : 10.8));
    const spd = playerKnocked ? 2.4 : (scoped ? baseSpd * 0.58 : (crouching ? baseSpd * 0.68 : baseSpd)) * (curWpnKey === 'fist' ? 1.26 : 1.0);
    const targetFov = scoped ? WEAPONS[curWpnKey].zoomFov : (inJeep ? 77 : (isSprinting ? 75 : 72));
    if (Math.abs(camera.fov - targetFov) > 0.1) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 10);
      camera.updateProjectionMatrix();
    }
    const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw), rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);

    if (inJeep) {
      const accel = -mz * 28;
      jeep.speed += accel * dt;
      jeep.speed *= (1 - dt * 1.7);
      jeep.speed = Math.max(-12, Math.min(26, jeep.speed));
      if (Math.abs(jeep.speed) > 0.6) {
        jeep.heading -= mx * 2.4 * dt * (jeep.speed >= 0 ? 1 : -1);
      }
      jeep.group.rotation.y = jeep.heading;
      jeep.group.position.x += -Math.sin(jeep.heading) * jeep.speed * dt;
      jeep.group.position.z += -Math.cos(jeep.heading) * jeep.speed * dt;
      jeep.group.position.x = Math.max(-ARENA_HALF + 3, Math.min(ARENA_HALF - 3, jeep.group.position.x));
      jeep.group.position.z = Math.max(-ARENA_HALF + 3, Math.min(ARENA_HALF - 3, jeep.group.position.z));
      jeep.wheels.forEach((w) => { w.rotation.x += jeep.speed * dt * 1.1; });
      const jGY = mapData.customMapLoaded ? mapData.getGroundY(jeep.group.position.x, jeep.group.position.z, jeep.group.position.y + 4, 18) : 0;
      jeep.group.position.y += (jGY - jeep.group.position.y) * Math.min(1, dt * 12);
      playerPos.set(jeep.group.position.x, jeep.group.position.y + 1.95, jeep.group.position.z);
      yaw = jeep.heading;

      // Roadkill enemies rammed at speed!
      if (Math.abs(jeep.speed) > 4.5) {
        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          if (Math.hypot(e.group.position.x - jeep.group.position.x, e.group.position.z - jeep.group.position.z) < 2.8) {
            e.hp -= 220; totalDamage += 220;
            SFX.roadkill(); screenShake = Math.max(screenShake, 0.35);
            popDamage(220, true);
            if (e.hp <= 0) {
              kills++; addCoins(35); addRP(14); registerKillStreak(true);
              spawnLootBox(e.group.position.x, e.group.position.z);
              spawnShards(e.group.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xff2233);
              scene.remove(e.group); enemies.splice(i, 1);
              showToast('ROADKILL! +35 COINS');
              if (enemies.length === 0) {
                onAllEnemiesCleared();
              }
              updateHud();
            }
          }
        }
      }
      $('btn-drive').style.display = 'flex';
    } else {
      const stepX = (rightX * mx - fwdX * mz) * spd * dt;
      const stepZ = (rightZ * mx - fwdZ * mz) * spd * dt;
      const rayY = playerPos.y - 0.15;
      if (!mapData.customMapLoaded || parachuting) {
        playerPos.x += stepX;
        playerPos.z += stepZ;
      } else {
        if (Math.abs(stepX) > 0.0001 && !mapData.hitsWall(playerPos.x, rayY, playerPos.z, stepX, 0, 0.78)) playerPos.x += stepX;
        if (Math.abs(stepZ) > 0.0001 && !mapData.hitsWall(playerPos.x, rayY, playerPos.z, 0, stepZ, 0.78)) playerPos.z += stepZ;
      }
      resolvePlayerCollision(playerPos);
      const dj = Math.hypot(playerPos.x - jeep.group.position.x, playerPos.z - jeep.group.position.z);
      $('btn-drive').style.display = 'none';
    }

    const curGroundY = mapData.customMapLoaded ? mapData.getGroundY(playerPos.x, playerPos.z) : 0;
    if (parachuting) {
      playerPos.y -= 14.5 * dt;
      $('alt-val').textContent = Math.max(0, Math.round(playerPos.y - (curGroundY + 1.72))) + 'm';
      playerChute.rotation.z = Math.sin(now * 0.004) * 0.08;
      if (playerPos.y <= curGroundY + 1.72) {
        playerPos.y = curGroundY + 1.72; onGround = true; parachuting = false;
        playerChute.visible = false; $('alt-badge').style.display = 'none';
        pitch = 0;
        spawnShards(new THREE.Vector3(playerPos.x, curGroundY + 0.25, playerPos.z), 0xe2e8f0);
        SFX.airdropLand(); screenShake = Math.max(screenShake, 0.16);
        showToast('LANDED! FIGHT SHURU!');
      }
    } else {
      playerVy -= 19.5 * dt; playerPos.y += playerVy * dt;
      const targetY = curGroundY + (crouching ? 1.08 : 1.72);
      if (playerPos.y <= targetY) { playerPos.y = targetY; playerVy = 0; onGround = true; }
      if (inJeep) jeep.group.position.y = curGroundY;
    }

    const zRate = csRoundTimer < 35 ? 1.85 : 0.65;
    if (zoneRadius > zoneTarget) zoneRadius = Math.max(zoneTarget, zoneRadius - zRate * dt);
    zoneMesh.scale.set(zoneRadius, 1, zoneRadius);
    const outside = Math.hypot(playerPos.x, playerPos.z) > zoneRadius;
    $('zone-vignette').style.opacity = outside ? '1' : '0';
    if (outside) {
      zoneDmgTimer += dt;
      if (zoneDmgTimer > 0.75) { zoneDmgTimer = 0; damagePlayer(6, null); }
    }
    // Player Knockdown Bleed-Out Timer
    const kb = $('knocked-banner');
    if (playerKnocked) {
      playerBleedTimer = Math.max(0, playerBleedTimer - dt);
      if (kb) {
        kb.style.display = 'block';
        if ($('knocked-sec')) $('knocked-sec').textContent = Math.ceil(playerBleedTimer);
      }
      if (playerBleedTimer <= 0) { playerKnocked = false; if (kb) kb.style.display = 'none'; endMatch(false); return; }
    } else if (kb) {
      kb.style.display = 'none';
    }

    if (medTimer > 0) {
      medTimer -= dt;
      $('med-progress-bar').style.width = (Math.min(1, 1 - medTimer / 1.25) * 100) + '%';
      if (medTimer <= 0) { hp = Math.min(maxHp, hp + 75); $('med-progress-wrap').style.opacity = '0'; pulseScreen('heal-vignette', 320); showToast('+75 HP RESTORED!'); updateHud(); }
    }
    // Real FF EP (Mushroom) Auto-Heal conversion (+3.5 HP/sec when hurt)
    if (ep > 0 && hp > 0 && hp < maxHp && !playerKnocked) {
      const conv = Math.min(ep, maxHp - hp, 3.5 * dt);
      ep -= conv; hp += conv;
      if (Math.random() < 0.15) updateHud();
    }
    // Sit-Up Gloo Wall 3D Hologram Preview when crouched with Gloo ready
    if (glooPreviewMesh) {
      const showPrev = playing && !playerKnocked && !inJeep && !parachuting && glooLeft > 0 && crouching;
      glooPreviewMesh.visible = showPrev;
      if (showPrev) {
        const gf = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const gp = playerPos.clone().addScaledVector(gf, 2.95);
        const gy = mapData.customMapLoaded ? mapData.getGroundY(gp.x, gp.z) : 0;
        glooPreviewMesh.position.set(gp.x, gy + 1.4, gp.z);
        glooPreviewMesh.rotation.y = yaw;
      }
    }

    const rBar = $('reload-bar'), rFill = $('reload-fill');
    if (reloadTimer > 0) {
      reloadTimer = Math.max(0, reloadTimer - dt);
      if (rBar && rFill) {
        rBar.style.display = 'block';
        rFill.style.width = Math.round((1 - reloadTimer / Math.max(0.1, reloadDur)) * 100) + '%';
      }
      if (reloadTimer <= 0) {
        ammoMap[curWpnKey] = WEAPONS[curWpnKey].magSize;
        if (rBar) rBar.style.display = 'none';
        showToast(`${WEAPONS[curWpnKey].name} RELOADED!`);
      }
    } else if (rBar) {
      rBar.style.display = 'none';
    }
    fireCooldown = Math.max(0, fireCooldown - dt);
    if (isFiring && csFreezeTimer <= 0 && !playerKnocked) fireGun();
    recoilKick = Math.max(0, recoilKick - dt * 0.28);
    muzzleFlash.material.opacity = Math.max(0, muzzleFlash.material.opacity - dt * 16);
    muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 45);
    const bob = mag > 0.1 ? Math.sin(now * 0.012) * 0.016 : 0;
    gunGroup.position.set(0.28, -0.26 + bob, -0.45 + recoilKick * 1.6);
    gunGroup.rotation.x = recoilKick * 2.2 + (reloadTimer > 0 ? -0.58 : 0);

    // Classic BR Airdrop disabled in Clash Squad (uses Center Cyber Airdrop instead)
    if (gameMode !== 'clash' && !airdropDropped) {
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
        const dropGY = mapData.customMapLoaded ? mapData.getGroundY(airdropCrate.group.position.x, airdropCrate.group.position.z, airdropCrate.group.position.y + 2, 16) : 0;
        if (airdropCrate.group.position.y <= dropGY) {
          airdropCrate.group.position.y = dropGY;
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
    // Free Fire Default Aim-Assist (Magnetic Lock-On + Drag Headshot + Red Crosshair!)
    let lockedEnemy = null;
    if (playing && !csShopOpen && enemies.length > 0) {
      const camDir = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).normalize();
      let bestDot = 0.986; // ~9.5 degree lock-on cone
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        const aimY = e.knocked ? 0.55 : (aimDragUp > 0.04 ? 1.72 : 1.24);
        const toE = new THREE.Vector3(e.group.position.x - playerPos.x, (e.group.position.y + aimY) - playerPos.y, e.group.position.z - playerPos.z);
        const distE = toE.length();
        if (distE > 58 || distE < 1.2) continue;
        const dot = camDir.dot(toE.normalize());
        if (dot > bestDot) { bestDot = dot; lockedEnemy = e; }
      }
      crosshair.classList.toggle('locked', !!lockedEnemy);
      if (lockedEnemy && saveData.autoFire && csFreezeTimer <= 0 && !isFiring) {
        const toL = new THREE.Vector3(lockedEnemy.group.position.x - playerPos.x, (lockedEnemy.group.position.y + 1.2) - playerPos.y, lockedEnemy.group.position.z - playerPos.z);
        const distL = toL.length();
        const wBlock = mapData.customMapLoaded ? mapData.rayHitsWall(playerPos, toL.normalize(), distL) : Infinity;
        if (wBlock > distL - 0.6) fireGun();
      }
      if (lockedEnemy && (isFiring || bestDot > 0.992)) {
        const targetAimY = lockedEnemy.knocked ? 0.55 : (aimDragUp > 0.04 ? 1.74 : 1.25);
        const dxA = lockedEnemy.group.position.x - playerPos.x;
        const dyA = (lockedEnemy.group.position.y + targetAimY) - playerPos.y;
        const dzA = lockedEnemy.group.position.z - playerPos.z;
        const targetYaw = Math.atan2(-dxA, -dzA);
        const targetPitch = Math.atan2(dyA, Math.hypot(dxA, dzA));
        let dYaw = targetYaw - yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        const pull = isFiring ? Math.min(1, dt * 11) : Math.min(1, dt * 5.5);
        yaw += dYaw * pull;
        pitch += (targetPitch - pitch) * pull;
      }
    } else {
      crosshair.classList.remove('locked');
    }

    camera.up.set(0, 1, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(pitch + recoilKick * 0.75, yaw + freeLookYaw, 0, 'YXZ');
    if ((tppMode || inJeep || parachuting || emoteTimer > 0) && !scoped) {
      playerHero.group.position.set(playerPos.x, playerPos.y - (crouching ? 1.08 : 1.72), playerPos.z);
      playerHero.group.rotation.y = yaw;
      if (emoteTimer > 0) {
        emoteTimer = Math.max(0, emoteTimer - dt);
        if (playerHero.kellyLoaded && playerHero.mixer && playerHero.danceAction) {
          // Face Kelly toward TPP camera so player sees her real Free Fire dance moves!
          playerHero.group.rotation.y = yaw + Math.PI;
          playerHero.danceAction.setEffectiveWeight(1);
          playerHero.danceAction.paused = false;
          playerHero.mixer.update(dt);
        } else {
          playerHero.group.rotation.y = yaw + now * 0.006;
          playerHero.group.position.y = (playerPos.y - 1.72) + Math.abs(Math.sin(now * 0.012)) * 0.38;
          playerHero.limbs.armL.rotation.z = -2.4 + Math.sin(now * 0.02) * 0.35;
          playerHero.limbs.armR.rotation.z = 2.4 - Math.sin(now * 0.02) * 0.35;
          playerHero.limbs.legL.rotation.x = Math.sin(now * 0.016) * 0.45;
          playerHero.limbs.legR.rotation.x = -Math.sin(now * 0.016) * 0.45;
        }
        if (emoteTimer <= 0) {
          if (playerHero.danceAction) { playerHero.danceAction.setEffectiveWeight(0); playerHero.danceAction.paused = true; }
          playerHero.limbs.armL.rotation.z = 0; playerHero.limbs.armR.rotation.z = 0;
          $('btn-emote').classList.remove('dancing');
        }
      } else {
        if (mag > 0.1) heroWalkPhase += dt * spd * (isSprinting ? 1.28 : 1.05);
        if (playerHero.kellyLoaded && playerHero.rig) {
          let pState = 'idle';
          if (playerKnocked) pState = 'knocked';
          else if (!onGround && !parachuting) pState = 'jump';
          else if (medTimer > 0) pState = 'medkit';
          else if (reloadTimer > 0) pState = 'reload';
          else if (crouching) pState = mag > 0.1 ? 'crouchWalk' : 'crouch';
          else if (mag > 0.1) pState = isSprinting ? 'sprint' : 'walk';
          window.ModelLoader.updateCharacterAnim(playerHero.rig, {
            state: pState, phase: heroWalkPhase, now: now * 0.001, dt,
            isPistol: curWpnKey === 'deagle',
            isUnarmed: curWpnKey === 'fist',
            isFiring: isFiring && csFreezeTimer <= 0 && !playerKnocked,
            recoil: recoilKick, pitch,
            reloadProg: reloadDur > 0 ? Math.max(0, 1 - reloadTimer / reloadDur) : 0
          });
        } else if (mag > 0.1) {
          const hs = Math.sin(heroWalkPhase) * 0.58;
          playerHero.limbs.legL.rotation.x = hs;
          playerHero.limbs.legR.rotation.x = -hs;
          playerHero.limbs.armL.rotation.x = -hs * 0.65;
        } else {
          playerHero.limbs.legL.rotation.x *= 0.8;
          playerHero.limbs.legR.rotation.x *= 0.8;
          playerHero.limbs.armL.rotation.x *= 0.8;
        }
      }
      if (!freeLookActive && Math.abs(freeLookYaw) > 0.005) freeLookYaw *= Math.max(0, 1 - dt * 12);
      const viewYaw = yaw + freeLookYaw;
      const vFwdX = -Math.sin(viewYaw), vFwdZ = -Math.cos(viewYaw), vRightX = Math.cos(viewYaw), vRightZ = -Math.sin(viewYaw);
      const camBack = inJeep ? 7.6 : (parachuting ? 6.4 : 3.8), camRight = (inJeep || parachuting || emoteTimer > 0) ? 0.0 : 0.68;
      let cx = playerPos.x - vFwdX * camBack + vRightX * camRight;
      let cz = playerPos.z - vFwdZ * camBack + vRightZ * camRight;
      let cy = playerPos.y + 0.62 - Math.sin(pitch) * 1.4;
      if (mapData.customMapLoaded && !parachuting) {
        const camFrom = new THREE.Vector3(playerPos.x, playerPos.y + 0.15, playerPos.z);
        const camTo = new THREE.Vector3(cx, cy, cz);
        const camVec = camTo.clone().sub(camFrom);
        const camDist = camVec.length();
        if (camDist > 0.3) {
          const hitD = mapData.rayHitsWall(camFrom, camVec.normalize(), camDist);
          if (hitD < camDist) {
            const safeD = Math.max(0.65, hitD - 0.35);
            cx = camFrom.x + camVec.x * safeD;
            cy = camFrom.y + camVec.y * safeD;
            cz = camFrom.z + camVec.z * safeD;
          }
        }
      }
      if (booyahCamTimer > 0) {
        booyahCamTimer = Math.max(0, booyahCamTimer - rawDt);
        const ang = yaw + Math.PI + Math.sin(now * 0.0025) * 0.45;
        camera.position.set(playerPos.x - Math.sin(ang) * 3.4, playerPos.y + 0.2, playerPos.z - Math.cos(ang) * 3.4);
        camera.lookAt(playerPos.x, playerPos.y - 0.35, playerPos.z);
      } else {
        camera.position.set(
          Math.max(-ARENA_HALF + 1.2, Math.min(ARENA_HALF - 1.2, cx)),
          Math.max(1.2, cy),
          Math.max(-ARENA_HALF + 1.2, Math.min(ARENA_HALF - 1.2, cz))
        );
      }
    } else {
      camera.position.copy(playerPos);
    }

    // Animate Ragdoll Falling Corpses
    for (let i = fallingCorpses.length - 1; i >= 0; i--) {
      const c = fallingCorpses[i];
      c.fall = Math.min(1, c.fall + dt * 2.5);
      c.group.rotation.x = -c.fall * 1.48;
      c.life -= dt;
      if (c.life <= 0) { scene.remove(c.group); fallingCorpses.splice(i, 1); }
    }

    for (let ei = enemies.length - 1; ei >= 0; ei--) {
      const e = enemies[ei];
      if (e.hpSprite) e.hpSprite.visible = e.group.position.distanceTo(camera.position) > 2.6;
      if (Math.hypot(e.group.position.x, e.group.position.z) > zoneRadius) {
        e.hp -= 5 * dt; drawEnemyHp(e);
        if (e.hp <= 0) { handleEnemyHitFinish(e, false, false, 'SAFE ZONE', 'ZONE'); continue; }
      }
      if (e.knocked) {
        e.group.scale.y = 1;
        e.group.rotation.x = 0;
        if (e.rig) window.ModelLoader.updateCharacterAnim(e.rig, { state: 'knocked', now: now * 0.001, dt });
        e.bleedTimer = (e.bleedTimer === undefined ? 14 : e.bleedTimer - dt);
        if (e.bleedTimer <= 0) { handleEnemyHitFinish(e, false, false, 'BLEED OUT', 'ZONE'); }
        continue;
      }
      if (csFreezeTimer > 0) continue;
      if (e.flinch > 0) {
        e.flinch = Math.max(0, e.flinch - dt);
        e.group.rotation.x = -e.flinch * 1.9;
      } else {
        e.group.rotation.x = 0;
      }
      if (e.mixer) e.mixer.update(dt);

      // Smart Enemy Revive AI: if a teammate enemy is knocked, closest standing enemy rushes to revive them!
      let knockedMate = null;
      for (let ki = 0; ki < enemies.length; ki++) {
        if (enemies[ki] !== e && enemies[ki].knocked) { knockedMate = enemies[ki]; break; }
      }
      if (knockedMate && ei === enemies.findIndex((x) => !x.knocked)) {
        const dMate = Math.hypot(knockedMate.group.position.x - e.group.position.x, knockedMate.group.position.z - e.group.position.z);
        if (dMate < 3.0) {
          if (!e.glooUsed) deployEnemyGloo(e);
          knockedMate.enRevProg = (knockedMate.enRevProg || 0) + dt / 2.6;
          if (knockedMate.enRevProg >= 1) {
            knockedMate.knocked = false; knockedMate.enRevProg = 0;
            knockedMate.hp = Math.round(knockedMate.maxHp * 0.75);
            knockedMate.group.scale.y = 1; knockedMate.group.rotation.x = 0;
            drawEnemyHp(knockedMate);
            SFX.revive();
            showToast(`⚠️ ${e.name} REVIVED ${knockedMate.name}!`);
          }
          continue;
        }
      }

      // Smart 4v4 Targeting: Enemy targets closest standing Ally OR Player!
      let tgtPos = (knockedMate && ei === enemies.findIndex((x) => !x.knocked)) ? knockedMate.group.position : playerPos;
      let bestTgtDist = Math.hypot(tgtPos.x - e.group.position.x, tgtPos.z - e.group.position.z);
      for (let ai = 0; ai < allies.length; ai++) {
        const al = allies[ai];
        if (!al.group.visible || al.knocked) continue;
        const ad = Math.hypot(al.group.position.x - e.group.position.x, al.group.position.z - e.group.position.z);
        if (ad < bestTgtDist - 2.0) { bestTgtDist = ad; tgtPos = al.group.position; }
      }

      const toP = new THREE.Vector3(tgtPos.x - e.group.position.x, 0, tgtPos.z - e.group.position.z);
      const dist = toP.length(); e.group.lookAt(tgtPos.x, e.group.position.y, tgtPos.z);
      // Smart Tactical Strafe Flip + Occasional Close-Range Jump-Shot!
      e._strafeFlip = (e._strafeFlip === undefined ? (1.2 + Math.random() * 1.4) : e._strafeFlip - dt);
      if (e._strafeFlip <= 0) {
        e._strafeFlip = 1.1 + Math.random() * 1.5;
        e.strafeDir = -e.strafeDir;
      }
      e._jumpT = Math.max(0, (e._jumpT || 0) - dt);
      if (dist < 15 && e._jumpT <= 0 && Math.random() < dt * 0.28) e._jumpT = 0.55;

      let mvX = 0, mvZ = 0;
      const perp = dist > 0.1 ? new THREE.Vector3(-toP.z, 0, toP.x).normalize() : new THREE.Vector3(1, 0, 0);
      if (dist > 13) {
        toP.normalize();
        // Diagonal tactical push (harder to headshot!)
        mvX = (toP.x * 0.85 + perp.x * e.strafeDir * 0.45) * e.speed * dt;
        mvZ = (toP.z * 0.85 + perp.z * e.strafeDir * 0.45) * e.speed * dt;
      } else {
        // Active Peek-Strafe fight movement
        const backPush = dist < 5.5 ? -0.35 : 0.15;
        toP.normalize();
        mvX = (perp.x * e.strafeDir * 0.82 + toP.x * backPush) * e.speed * dt;
        mvZ = (perp.z * e.strafeDir * 0.82 + toP.z * backPush) * e.speed * dt;
      }
      // Solid Clock Tower wall-sliding for enemies!
      const eRayY = e.group.position.y + 1.1;
      if (!mapData.customMapLoaded) {
        e.group.position.x += mvX; e.group.position.z += mvZ;
      } else {
        if (Math.abs(mvX) > 0.0001 && !mapData.hitsWall(e.group.position.x, eRayY, e.group.position.z, mvX, 0, 0.85)) e.group.position.x += mvX;
        if (Math.abs(mvZ) > 0.0001 && !mapData.hitsWall(e.group.position.x, eRayY, e.group.position.z, 0, mvZ, 0.85)) e.group.position.z += mvZ;
      }
      e.group.position.x = Math.max(-ARENA_HALF + 2, Math.min(ARENA_HALF - 2, e.group.position.x));
      e.group.position.z = Math.max(-ARENA_HALF + 2, Math.min(ARENA_HALF - 2, e.group.position.z));
      if (mapData.customMapLoaded) {
        e._gTick = (e._gTick || 0) + 1;
        if (e._gTick % 6 === 1) e._targetGY = mapData.getGroundY(e.group.position.x, e.group.position.z);
        e.group.position.y += ((e._targetGY || 0) - e.group.position.y) * Math.min(1, dt * 10);
      }

      // Smart AI: Deploy Red Tactical Enemy Gloo Wall when HP < 45%!
      if (!e.glooUsed && e.hp < e.maxHp * 0.58 && dist < 36) {
        deployEnemyGloo(e);
      }

      // Smart AI: Occasional Warning Frag Grenade!
      e.nadeCd = (e.nadeCd === undefined ? (7 + Math.random() * 8) : e.nadeCd - dt);
      if (e.nadeCd <= 0 && dist > 10 && dist < 26) {
        e.nadeCd = 13 + Math.random() * 6;
        throwEnemyGrenade(e, tgtPos);
      }

      // Animate real rigged GLB skeleton bones OR fallback humanoid limbs while running
      e.walkPhase += dt * e.speed * 2.5;
      e._stepCd = (e._stepCd || 0.4) - dt;
      if (e._stepCd <= 0 && dist < 20) {
        e._stepCd = 0.48;
        const st = calcStereoPan(e.group.position);
        SFX.enemyStep(st.pan, st.vol * 0.8);
      }
      if (e.rig) {
        const enState = (e._jumpT > 0) ? 'jump' : (dist > 12 ? 'sprint' : 'walk');
        window.ModelLoader.updateCharacterAnim(e.rig, {
          state: enState, phase: e.walkPhase, now: now * 0.001, dt,
          isFiring: (e._burstLeft > 0) || e.shootTimer < 0.22, recoil: (e._burstLeft > 0) ? 0.09 : 0
        });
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

      // Hosiyar Enemy 3-Round Burst Fire + Wall Line-of-Sight + Fast Glowing Tracers!
      e.shootTimer -= dt;
      e._burstCd = Math.max(0, (e._burstCd || 0) - dt);
      const inSmoke = smokeClouds.some((sm) => Math.hypot(playerPos.x - sm.x, playerPos.z - sm.z) < 4.5);
      if (!parachuting && e.shootTimer <= 0 && dist < (inSmoke ? 12 : 46)) {
        e._burstLeft = e.isBoss ? 4 : 3;
        e.shootTimer = e.isBoss ? 0.92 : (1.05 + Math.random() * 0.65);
      }
      if (!parachuting && (e._burstLeft || 0) > 0 && e._burstCd <= 0 && dist < (inSmoke ? 12 : 46)) {
        e._burstLeft--;
        e._burstCd = 0.12;
        const origin = e.group.position.clone().add(new THREE.Vector3(0, 1.45, 0));
        const aimAt = tgtPos === playerPos ? playerPos.clone() : tgtPos.clone().add(new THREE.Vector3(0, 1.25, 0));
        const dir = aimAt.clone().sub(origin);
        const shotDist = dir.length();
        dir.normalize();
        const wallD = mapData.customMapLoaded ? mapData.rayHitsWall(origin, dir, shotDist) : Infinity;
        if (wallD > shotDist - 0.6) {
          // Slight natural spread so player can dodge with movement/crouch!
          dir.x += (Math.random() - 0.5) * 0.055;
          dir.y += (Math.random() - 0.5) * 0.035;
          dir.z += (Math.random() - 0.5) * 0.055;
          dir.normalize();
          const sp = calcStereoPan(e.group.position); SFX.enemyShoot(sp.pan, sp.vol);
          const isCrit = Math.random() < 0.18;
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), new THREE.MeshBasicMaterial({ color: isCrit ? 0xfacc15 : 0xff2b3b }));
          b.position.copy(origin); scene.add(b);
          spawnTracer(origin, origin.clone().addScaledVector(dir, Math.min(shotDist, 24)), isCrit ? 0xfacc15 : 0xff3b30);
          enemyBullets.push({
            mesh: b, vel: dir.multiplyScalar(44),
            dmg: e.isBoss ? 18 : (isCrit ? 22 : (12 + Math.min(4, csRound))),
            life: 1.8, origin: origin.clone(), shooter: e.name, isHs: isCrit
          });
        } else {
          e._burstLeft = 0; // Don't waste shots into solid Clock Tower walls!
        }
      }
    }

    // Real 4v4 AI Squad Teammates (ALOK, HAYATO, MAXIM) + Knockdown & Player Revive!
    let activeReviveBot = null;
    allies.forEach((bot, idx) => {
      if (!bot.group.visible) return;
      if (bot.marker) bot.marker.rotation.y += dt * 2.6;
      if (bot.knocked) {
        bot.group.scale.y = 1; bot.group.rotation.x = 0;
        if (bot.rig) window.ModelLoader.updateCharacterAnim(bot.rig, { state: 'knocked', now: now * 0.001, dt });
        if (bot.allyRing) {
          const p = 1 + Math.sin(now * 0.012) * 0.22;
          bot.allyRing.scale.set(p, p, 1);
        }
        const dPlayer = Math.hypot(playerPos.x - bot.group.position.x, playerPos.z - bot.group.position.z);
        if (dPlayer < 3.6 && !activeReviveBot) {
          activeReviveBot = bot;
          bot.reviveProg = Math.min(1, bot.reviveProg + dt / 2.2);
          if (bot.reviveProg >= 1) {
            bot.knocked = false;
            bot.hp = 80; bot.reviveProg = 0;
            bot.group.scale.y = 1; bot.group.rotation.x = 0;
            if (bot.marker) bot.marker.material.color.setHex(0x22d3ee);
            if (bot.allyRing) { bot.allyRing.material.color.setHex(0x38bdf8); bot.allyRing.scale.set(1, 1, 1); }
            drawAllyHp(bot);
            csCash += 400;
            SFX.revive();
            announce('Teammate Revived!');
            showToast(`➕ ${bot.name} REVIVED! +$400`);
            updateCsScorebar();
          }
        } else {
          bot.reviveProg = Math.max(0, bot.reviveProg - dt * 0.4);
        }
        return;
      }
      if (csFreezeTimer > 0) return;

      if (bot.hpSprite) bot.hpSprite.visible = bot.group.position.distanceTo(camera.position) > 2.8;
      if (Math.hypot(bot.group.position.x, bot.group.position.z) > zoneRadius) {
        bot.hp = Math.max(1, bot.hp - 4 * dt); drawAllyHp(bot);
      }
      // If player is knocked, standing allies rush to revive player!
      let tx, tz;
      if (playerKnocked) {
        tx = playerPos.x; tz = playerPos.z;
        const dToP = Math.hypot(playerPos.x - bot.group.position.x, playerPos.z - bot.group.position.z);
        if (dToP < 3.2) {
          playerReviveProg = Math.min(1, playerReviveProg + dt / 2.2);
          if ($('revive-bar')) {
            $('revive-bar').style.display = 'block';
            if ($('revive-lbl')) $('revive-lbl').textContent = `➕ ${bot.name} REVIVING YOU...`;
            if ($('revive-fill')) $('revive-fill').style.width = Math.round(playerReviveProg * 100) + '%';
          }
          if (playerReviveProg >= 1) {
            playerKnocked = false; hp = Math.min(maxHp, 80); playerReviveProg = 0;
            if ($('knocked-banner')) $('knocked-banner').style.display = 'none';
            if ($('revive-bar')) $('revive-bar').style.display = 'none';
            SFX.revive(); announce('Revived!');
            showToast(`➕ ${bot.name} REVIVED YOU! (+80 HP)`);
            updateHud(); updateCsScorebar();
          }
        }
      } else if (squadCmd === 'rush' && enemies.length > 0) {
        const tgtE = enemies[idx % enemies.length];
        tx = tgtE.group.position.x + (idx - 1) * 4.5;
        tz = tgtE.group.position.z + 6.5;
      } else if (squadCmd === 'help') {
        const hOff = [[-2.8, 0.8], [2.8, 0.8], [0, 2.8]];
        tx = playerPos.x + rightX * hOff[idx][0] - fwdX * hOff[idx][1];
        tz = playerPos.z + rightZ * hOff[idx][0] - fwdZ * hOff[idx][1];
      } else {
        const offsets = [[-5.2, -1.8], [5.8, -1.2], [-8.0, 0.8]];
        const [sideO, backO] = offsets[idx];
        tx = playerPos.x + rightX * sideO - fwdX * backO;
        tz = playerPos.z + rightZ * sideO - fwdZ * backO;
      }
      const dx = tx - bot.group.position.x, dz = tz - bot.group.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 2.0) {
        const bSpd = 10.6;
        const bx = (dx / d) * bSpd * dt, bz = (dz / d) * bSpd * dt;
        const bRayY = bot.group.position.y + 1.1;
        if (!mapData.customMapLoaded) {
          bot.group.position.x += bx; bot.group.position.z += bz;
        } else {
          if (!mapData.hitsWall(bot.group.position.x, bRayY, bot.group.position.z, bx, 0, 0.8)) bot.group.position.x += bx;
          if (!mapData.hitsWall(bot.group.position.x, bRayY, bot.group.position.z, 0, bz, 0.8)) bot.group.position.z += bz;
        }
        bot.walkPhase += dt * bSpd * 1.8;
        if (bot.mixer) bot.mixer.update(dt);
        else if (bot.rig) window.ModelLoader.updateCharacterAnim(bot.rig, { state: d > 6 ? 'sprint' : 'walk', phase: bot.walkPhase, now: now * 0.001 + idx, dt, isFiring: bot.shootTimer < 0.18 });
        else if (bot.limbs) {
          const sw = Math.sin(bot.walkPhase) * 0.52;
          bot.limbs.legL.rotation.x = sw; bot.limbs.legR.rotation.x = -sw;
          bot.limbs.armL.rotation.x = -sw * 0.6;
        }
      } else if (bot.rig) {
        window.ModelLoader.updateCharacterAnim(bot.rig, { state: 'idle', now: now * 0.001 + idx, dt, isFiring: bot.shootTimer < 0.18 });
      }

      if (mapData.customMapLoaded) {
        bot._gTick = (bot._gTick || 0) + 1;
        if (bot._gTick % 6 === 1) bot._targetGY = mapData.getGroundY(bot.group.position.x, bot.group.position.z);
        bot.group.position.y += ((bot._targetGY || 0) - bot.group.position.y) * Math.min(1, dt * 10);
      }

      let near = null, best = 38;
      enemies.forEach((e) => {
        const ed = Math.hypot(e.group.position.x - bot.group.position.x, e.group.position.z - bot.group.position.z);
        if (ed < best) { best = ed; near = e; }
      });
      if (near) {
        bot.group.lookAt(near.group.position.x, bot.group.position.y, near.group.position.z);
        bot.shootTimer -= dt;
        if (bot.shootTimer <= 0) {
          bot.shootTimer = 1.35 + Math.random() * 0.55;
          const from = bot.group.position.clone().add(new THREE.Vector3(0, 1.4, 0));
          const to = near.group.position.clone().add(new THREE.Vector3(0, 1.25, 0));
          const shotDir = to.clone().sub(from);
          const shotDist = shotDir.length();
          const wallD = mapData.customMapLoaded ? mapData.rayHitsWall(from, shotDir.normalize(), shotDist) : Infinity;
          if (wallD > shotDist - 0.5) {
            spawnTracer(from, to, idx === 0 ? 0x22d3ee : 0x38bdf8);
            if (Math.random() < 0.68) {
              near.hp -= 12; recordStat(bot.name, 0, 12); near.hitFlash = 0.1; drawEnemyHp(near);
              if (near.hp <= 0) {
                handleEnemyHitFinish(near, false, false, `${bot.name} [ALLY]`, idx === 0 ? 'SMG' : 'AR');
                updateHud();
              }
            }
          }
        }
      }
    });
    const revBar = $('revive-bar'), revFill = $('revive-fill'), revLbl = $('revive-lbl');
    if (revBar) {
      if (activeReviveBot && activeReviveBot.knocked) {
        revBar.style.display = 'block';
        if (revLbl) revLbl.textContent = `➕ REVIVING ${activeReviveBot.name}...`;
        if (revFill) revFill.style.width = Math.round(activeReviveBot.reviveProg * 100) + '%';
      } else {
        revBar.style.display = 'none';
      }
    }

    // Enemy Warning Grenades physics & blast
    for (let i = enemyGrenades.length - 1; i >= 0; i--) {
      const eg = enemyGrenades[i];
      eg.fuse -= dt;
      eg.vel.y -= 24 * dt;
      const nEx = eg.mesh.position.x + eg.vel.x * dt;
      const nEz = eg.mesh.position.z + eg.vel.z * dt;
      if (mapData.customMapLoaded && mapData.hitsWall(eg.mesh.position.x, eg.mesh.position.y, eg.mesh.position.z, eg.vel.x * dt, eg.vel.z * dt, 0.55)) {
        eg.vel.x *= -0.45; eg.vel.z *= -0.45;
      } else {
        eg.mesh.position.x = nEx; eg.mesh.position.z = nEz;
      }
      eg.mesh.position.y += eg.vel.y * dt;
      const gy = mapData.customMapLoaded ? mapData.getGroundY(eg.mesh.position.x, eg.mesh.position.z) : 0;
      if (eg.mesh.position.y < gy + 0.2) {
        eg.mesh.position.y = gy + 0.2;
        eg.vel.y *= -0.4; eg.vel.x *= 0.65; eg.vel.z *= 0.65;
      }
      if (eg.dangerRing) {
        eg.dangerRing.position.set(eg.mesh.position.x, gy + 0.12, eg.mesh.position.z);
        const rp = 1.6 + Math.sin(now * 0.025) * 0.45;
        eg.dangerRing.scale.set(rp, rp, 1);
      }
      eg.mesh.scale.setScalar(1 + Math.sin(now * 0.03) * 0.28);
      if (eg.fuse <= 0) {
        const bp = eg.mesh.position.clone();
        scene.remove(eg.mesh); if (eg.dangerRing) scene.remove(eg.dangerRing); enemyGrenades.splice(i, 1);
        SFX.boom();
        spawnShards(bp.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xff2233);
        const dp = Math.hypot(playerPos.x - bp.x, playerPos.z - bp.z);
        if (dp < 6.5) {
          screenShake = Math.max(screenShake, 0.35);
          damagePlayer(Math.round(32 * (1 - dp / 8)), bp);
        }
      }
    }

    // Boss special glowing Fireball attack
    for (const e of enemies) {
      if (e.isBoss) {
        e.fbTimer = (e.fbTimer === undefined ? 4.0 : e.fbTimer - dt);
        if (e.fbTimer <= 0) {
          e.fbTimer = 4.6;
          SFX.fireball();
          const fMesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.45, 12, 12),
            new THREE.MeshBasicMaterial({ color: 0xff6b00 })
          );
          const origin = e.group.position.clone().add(new THREE.Vector3(0, 2.0, 0));
          fMesh.position.copy(origin); scene.add(fMesh);
          const fDir = playerPos.clone().sub(origin).normalize();
          bossFireballs.push({ mesh: fMesh, vel: fDir.multiplyScalar(15), life: 3.5 });
          showToast('BOSS FIREBALL! DODGE KARO!');
        }
      }
    }
    for (let i = bossFireballs.length - 1; i >= 0; i--) {
      const fb = bossFireballs[i];
      fb.mesh.position.addScaledVector(fb.vel, dt); fb.life -= dt;
      fb.mesh.scale.setScalar(1 + Math.sin(now * 0.025) * 0.16);
      const dPlayer = fb.mesh.position.distanceTo(playerPos);
      if (dPlayer < 1.8 || fb.mesh.position.y < 0.2 || fb.life <= 0) {
        if (dPlayer < 4.0) {
          hp -= 24; SFX.boom(); screenShake = Math.max(screenShake, 0.32);
          pulseScreen('dmg-vignette', 240); updateHud();
          if (hp <= 0) endMatch(false);
        }
        spawnShards(fb.mesh.position, 0xff6b00);
        scene.remove(fb.mesh); bossFireballs.splice(i, 1);
      }
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const b = enemyBullets[i];
      const prevPos = b.mesh.position.clone();
      const stepVec = b.vel.clone().multiplyScalar(dt);
      const stepLen = stepVec.length();
      b.mesh.position.add(stepVec); b.life -= dt;
      let hit = false;
      if (mapData.customMapLoaded && stepLen > 0.01) {
        const wd = mapData.rayHitsWall(prevPos, stepVec.normalize(), stepLen + 0.35);
        if (wd < stepLen + 0.35) { spawnShards(b.mesh.position, 0xdbe2ec); hit = true; }
      }
      if (!hit) {
        for (let j = glooWalls.length - 1; j >= 0; j--) {
          const g = glooWalls[j];
          if (b.mesh.position.distanceTo(g.pos) < 2.25) {
            g.hp -= b.dmg; g.mesh.material.opacity = 0.25 + 0.55 * Math.max(0, g.hp / g.maxHp);
            spawnShards(b.mesh.position, g.isEnemy ? 0xff3b30 : 0x3beeff); hit = true;
            if (g.hp <= 0) { scene.remove(g.mesh); glooWalls.splice(j, 1); }
            break;
          }
        }
      }
      if (!hit) {
        for (let ai = 0; ai < allies.length; ai++) {
          const al = allies[ai];
          if (!al.group.visible || al.knocked) continue;
          const alCenter = al.group.position.clone().add(new THREE.Vector3(0, 1.15, 0));
          if (b.mesh.position.distanceTo(alCenter) < 0.92) {
            const dealt = Math.min(al.hp, b.dmg);
            al.hp -= b.dmg; hit = true;
            if (b.shooter) recordStat(b.shooter, 0, dealt);
            spawnShards(b.mesh.position, 0x38bdf8);
            if (al.hp <= 0) {
              al.hp = 0; al.knocked = true; al.reviveProg = 0;
              if (b.shooter) recordStat(b.shooter, 1, 0);
              if (al.marker) al.marker.material.color.setHex(0xf97316);
              if (al.allyRing) al.allyRing.material.color.setHex(0xf97316);
              SFX.knock();
              pushKillFeed(b.shooter || 'ENEMY', `${al.name} [KNOCKED]`, b.isHs ? 'HS' : 'AR', !!b.isHs);
              showToast(`⚠️ ${b.shooter || 'ENEMY'} KNOCKED ${al.name}! REVIVE KARO!`);
              updateCsScorebar();
            }
            drawAllyHp(al);
            break;
          }
        }
      }
      if (!hit && chronoDome.visible && b.mesh.position.distanceTo(chronoDome.position) < 2.75) {
        spawnShards(b.mesh.position, 0x38bdf8); hit = true;
      }
      if (!hit && b.mesh.position.distanceTo(playerPos) < 0.92) {
        if (b.shooter) recordStat(b.shooter, 0, b.dmg);
        const wasAlive = !playerKnocked && hp > 0;
        damagePlayer(b.dmg, b.origin); hit = true;
        if (wasAlive && (playerKnocked || hp <= 0) && b.shooter) {
          recordStat(b.shooter, 1, 0);
          pushKillFeed(b.shooter, PLAYER_NAME, b.isHs ? 'HS' : 'AR', !!b.isHs);
        }
      }
      if (hit || b.life <= 0) { scene.remove(b.mesh); enemyBullets.splice(i, 1); }
    }

    for (let i = tracers.length - 1; i >= 0; i--) {
      tracers[i].life -= dt; tracers[i].line.material.opacity = tracers[i].life / 0.09;
      if (tracers[i].life <= 0) { scene.remove(tracers[i].line); tracers.splice(i, 1); }
    }
    if (streakTimer > 0) streakTimer = Math.max(0, streakTimer - dt);

    // Animate & auto-collect Loot Boxes
    for (let i = lootBoxes.length - 1; i >= 0; i--) {
      const lb = lootBoxes[i];
      lb.life -= dt;
      lb.group.rotation.y += dt * 1.9;
      lb.group.position.y = Math.sin(now * 0.005 + i) * 0.1;
      const d = Math.hypot(playerPos.x - lb.x, playerPos.z - lb.z);
      if (d < 2.6) {
        hp = Math.min(maxHp, hp + 28);
        glooLeft = Math.min(8, glooLeft + 1);
        nadeLeft = Math.min(5, nadeLeft + 1);
        SFX.loot(); pulseScreen('heal-vignette', 200);
        showToast('LOOT! +28 HP • +1 GLOO • +1 BOMB');
        scene.remove(lb.group); lootBoxes.splice(i, 1); updateHud();
        continue;
      }
      if (lb.life <= 0) { scene.remove(lb.group); lootBoxes.splice(i, 1); }
    }

    // Grenade physics & fuse
    for (let i = grenades.length - 1; i >= 0; i--) {
      const gr = grenades[i];
      gr.fuse -= dt;
      gr.vel.y -= 24 * dt;
      if (mapData.customMapLoaded && mapData.hitsWall(gr.mesh.position.x, gr.mesh.position.y, gr.mesh.position.z, gr.vel.x * dt, gr.vel.z * dt, 0.55)) {
        gr.vel.x *= -0.45; gr.vel.z *= -0.45;
      } else {
        gr.mesh.position.x += gr.vel.x * dt; gr.mesh.position.z += gr.vel.z * dt;
      }
      gr.mesh.position.y += gr.vel.y * dt;
      const gGy = mapData.customMapLoaded ? mapData.getGroundY(gr.mesh.position.x, gr.mesh.position.z) : 0;
      if (gr.mesh.position.y < gGy + 0.2) {
        gr.mesh.position.y = gGy + 0.2;
        gr.vel.y *= -0.45; gr.vel.x *= 0.72; gr.vel.z *= 0.72;
      }
      if (gr.fuse <= 0) {
        const bp = gr.mesh.position.clone();
        scene.remove(gr.mesh); grenades.splice(i, 1);
        explodeGrenade(bp);
      }
    }

    // Shockwave expansion rings
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      const prog = 1 - sw.life / sw.maxLife;
      const sc = 1 + prog * 9.5;
      sw.mesh.scale.set(sc, sc, 1);
      sw.mesh.material.opacity = Math.max(0, (1 - prog) * 0.85);
      if (sw.life <= 0) { scene.remove(sw.mesh); shockwaves.splice(i, 1); }
    }

    if (screenShake > 0) {
      camera.position.x += (Math.random() - 0.5) * screenShake;
      camera.position.y += (Math.random() - 0.5) * screenShake * 0.8;
      screenShake = Math.max(0, screenShake - dt * 1.4);
    }

    // Footsteps while moving on ground
    if (onGround && !inJeep && !parachuting && mag > 0.2) {
      stepTimer -= dt;
      if (stepTimer <= 0) { stepTimer = alokActive > 0 ? 0.26 : (crouching ? 0.5 : 0.34); SFX.step(); }
    }
    // Ejected brass shell casings
    for (let i = shells.length - 1; i >= 0; i--) {
      const sh = shells[i];
      sh.vel.y -= 9.8 * dt;
      sh.mesh.position.addScaledVector(sh.vel, dt);
      sh.mesh.rotation.x += 14 * dt; sh.mesh.rotation.z += 11 * dt;
      sh.life -= dt;
      if (sh.life <= 0) { scene.remove(sh.mesh); shells.splice(i, 1); }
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
