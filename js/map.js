(function () {
  window.buildClockTowerMap = function (scene, tex, ARENA_HALF) {
    const colliders = [];
    const proceduralGroup = new THREE.Group();
    scene.add(proceduralGroup);

    function addBox(x, y, z, w, h, d, mat, isSolid = true) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y + h / 2, z);
      m.castShadow = true; m.receiveShadow = true;
      proceduralGroup.add(m);
      if (isSolid) {
        colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, height: y + h });
      }
      return m;
    }

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA_HALF * 2 + 24, ARENA_HALF * 2 + 24),
      new THREE.MeshStandardMaterial({ map: tex.floorTex, roughness: 0.38, metalness: 0.22 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Outer perimeter walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x353c4c, roughness: 0.78 });
    addBox(0, 0, -ARENA_HALF, ARENA_HALF * 2, 4.0, 1.8, wallMat);
    addBox(0, 0,  ARENA_HALF, ARENA_HALF * 2, 4.0, 1.8, wallMat);
    addBox(-ARENA_HALF, 0, 0, 1.8, 4.0, ARENA_HALF * 2, wallMat);
    addBox( ARENA_HALF, 0, 0, 1.8, 4.0, ARENA_HALF * 2, wallMat);

    // Iconic Burning Clock Tower (North Center)
    const towerMat = new THREE.MeshStandardMaterial({ map: tex.brickTex, roughness: 0.85 });
    addBox(0, 0, -44, 8.2, 27, 8.2, towerMat);
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(6.3, 14, 4),
      new THREE.MeshStandardMaterial({ color: 0x202633, roughness: 0.7 })
    );
    spire.position.set(0, 34.0, -44); spire.rotation.y = Math.PI / 4;
    proceduralGroup.add(spire);

    const clockMat = new THREE.MeshBasicMaterial({ map: tex.clockFaceTex });
    const cfFront = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), clockMat);
    cfFront.position.set(0, 22.8, -39.8); proceduralGroup.add(cfFront);
    const cfLeft = new THREE.Mesh(new THREE.CircleGeometry(2.3, 24), clockMat);
    cfLeft.position.set(-4.18, 22.8, -44); cfLeft.rotation.y = -Math.PI / 2; proceduralGroup.add(cfLeft);
    const cfRight = new THREE.Mesh(new THREE.CircleGeometry(2.3, 24), clockMat);
    cfRight.position.set(4.18, 22.8, -44); cfRight.rotation.y = Math.PI / 2; proceduralGroup.add(cfRight);

    // Bermuda White Mansion (West)
    const whiteHouseMat = new THREE.MeshStandardMaterial({ map: tex.houseTex, color: 0xdbe2ec, roughness: 0.78 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x2b3242, roughness: 0.75 });
    addBox(-28, 0, -14, 13, 8.5, 19, whiteHouseMat);
    const houseRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 12.6, 5.2, 4), roofMat);
    houseRoof.position.set(-28, 11.1, -14); houseRoof.rotation.y = Math.PI / 4;
    houseRoof.scale.set(0.95, 1, 1.38); proceduralGroup.add(houseRoof);

    const winMat = new THREE.MeshBasicMaterial({ color: 0xffaa44 });
    [[-21.45, 5.4, -18], [-21.45, 5.4, -10], [-21.45, 2.3, -18]].forEach(([wx, wy, wz]) => {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.9), winMat);
      win.position.set(wx, wy, wz); win.rotation.y = Math.PI / 2; proceduralGroup.add(win);
    });

    // East Red House
    const eastMat = new THREE.MeshStandardMaterial({ map: tex.houseTex, color: 0x9c6252, roughness: 0.82 });
    addBox(30, 0, -16, 12, 7.2, 15, eastMat);
    const eastWin = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.8), winMat);
    eastWin.position.set(23.9, 4.0, -16); eastWin.rotation.y = -Math.PI / 2; proceduralGroup.add(eastWin);

    // South-West Tactical Warehouse
    const warehouseMat = new THREE.MeshStandardMaterial({ map: tex.cargoTex, color: 0x64748b, roughness: 0.62, metalness: 0.35 });
    addBox(-34, 0, 22, 13, 6.2, 12, warehouseMat);
    const whGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.8), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    whGlow.position.set(-27.45, 1.6, 22); whGlow.rotation.y = Math.PI / 2; proceduralGroup.add(whGlow);

    // South-East Sniper Watchtower
    const watchMat = new THREE.MeshStandardMaterial({ color: 0x4b4238, roughness: 0.85 });
    addBox(34, 0, 22, 7.0, 10.5, 7.0, watchMat);
    const watchTop = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.9, 8.2), roofMat);
    watchTop.position.set(34, 10.9, 22); proceduralGroup.add(watchTop);

    // NEW: North-West Fuel Station Canopy
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.45, metalness: 0.35 });
    addBox(-42, 6.0, -40, 14, 0.9, 10, canopyMat, false);
    addBox(-47, 0, -43, 1.1, 6.0, 1.1, wallMat);
    addBox(-37, 0, -43, 1.1, 6.0, 1.1, wallMat);
    addBox(-47, 0, -37, 1.1, 6.0, 1.1, wallMat);
    addBox(-37, 0, -37, 1.1, 6.0, 1.1, wallMat);
    addBox(-42, 0, -40, 3.2, 1.6, 1.4, new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 }));

    // NEW: North-East Factory Hangar
    addBox(42, 0, -40, 15, 7.5, 12, new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8, metalness: 0.25 }));

    // NEW: South Compound Pillars & Archway
    addBox(-16, 0, 44, 14, 5.2, 8.5, new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 }));
    addBox( 18, 0, 44, 14, 5.2, 8.5, new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 0.82 }));

    // Military Cargo Containers
    const blueCargo = new THREE.MeshStandardMaterial({ map: tex.cargoTex, color: 0x2563eb, roughness: 0.55, metalness: 0.4 });
    const redCargo = new THREE.MeshStandardMaterial({ map: tex.cargoTex, color: 0xb91c1c, roughness: 0.55, metalness: 0.4 });
    addBox(-12, 0, 2, 2.8, 2.9, 6.8, blueCargo);
    addBox(14, 0, 5, 6.8, 2.9, 2.8, redCargo);
    addBox(0, 0, -24, 6.6, 2.8, 2.6, blueCargo);
    addBox(-2, 0, 38, 6.4, 2.8, 2.8, redCargo);

    // Tactical Crates & Concrete Bunkers
    const crateMat = new THREE.MeshStandardMaterial({ map: tex.crateTex, roughness: 0.8 });
    const concreteBarrier = new THREE.MeshStandardMaterial({ map: tex.concreteTex, roughness: 0.75 });
    addBox(-7, 0, -10, 2.6, 2.2, 2.6, crateMat);
    addBox( 9, 0, -11, 2.6, 2.2, 2.6, crateMat);
    addBox( 0, 0,  10, 5.6, 1.4, 1.2, concreteBarrier);
    addBox(-16, 0, 18, 2.6, 2.2, 2.6, crateMat);
    addBox( 16, 0, 18, 2.6, 2.2, 2.6, crateMat);
    addBox(18, 0, 31, 4.8, 1.5, 1.2, concreteBarrier);
    addBox(-18, 0, 31, 4.8, 1.5, 1.2, concreteBarrier);

    // Bermuda Pine Trees around outer courtyard
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3222, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x1a4d2e, roughness: 0.85 });
    [[-50, -6], [-50, 12], [50, -6], [50, 12], [-50, 44], [50, 44], [-22, -48], [22, -48]].forEach(([tx, tz]) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 4.6, 8), trunkMat);
      trunk.position.set(tx, 2.3, tz); proceduralGroup.add(trunk);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 6.2, 8), leafMat);
      cone.position.set(tx, 6.4, tz); proceduralGroup.add(cone);
      colliders.push({ minX: tx - 0.8, maxX: tx + 0.8, minZ: tz - 0.8, maxZ: tz + 0.8, height: 8 });
    });

    function addLamp(x, z) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.4, 8), new THREE.MeshStandardMaterial({ color: 0x202633 }));
      pole.position.set(x, 3.2, z); proceduralGroup.add(pole);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffd07a }));
      bulb.position.set(x, 6.5, z); proceduralGroup.add(bulb);
      const l = new THREE.PointLight(0xffb85c, 1.5, 22); l.position.set(x, 6.2, z); proceduralGroup.add(l);
    }
    addLamp(-12, -26); addLamp(12, -26); addLamp(-18, 6); addLamp(18, 6); addLamp(0, 26); addLamp(-28, 36); addLamp(28, 36);

    // Fire embers & Rain
    const FIRE_CNT = 28;
    const firePos = new Float32Array(FIRE_CNT * 3);
    for (let i = 0; i < FIRE_CNT; i++) {
      firePos[i * 3] = (Math.random() - 0.5) * 11;
      firePos[i * 3 + 1] = 16 + Math.random() * 15;
      firePos[i * 3 + 2] = -44 + (Math.random() - 0.5) * 9;
    }
    const fireGeo = new THREE.BufferGeometry();
    fireGeo.setAttribute('position', new THREE.BufferAttribute(firePos, 3));
    scene.add(new THREE.Points(fireGeo, new THREE.PointsMaterial({ color: 0xff7722, size: 0.82, transparent: true, opacity: 0.85 })));

    const RAIN_CNT = 220;
    const rainPos = new Float32Array(RAIN_CNT * 3);
    for (let i = 0; i < RAIN_CNT; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 124;
      rainPos[i * 3 + 1] = Math.random() * 32;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 124;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainPoints = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0x9ec8ff, size: 0.14, transparent: true, opacity: 0.52 }));
    scene.add(rainPoints);

    // 3D Gradient Sky Dome
    const skyMat = new THREE.MeshBasicMaterial({ map: tex.skyNight, side: THREE.BackSide, fog: false });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(185, 24, 16), skyMat);
    scene.add(skyDome);

    // Distant Bermuda Mountain Silhouettes
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x162235, roughness: 0.95 });
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const dist = ARENA_HALF + 28 + (i % 3) * 10;
      const h = 18 + (i % 4) * 9;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(26 + (i % 3) * 8, h, 7), hillMat);
      hill.position.set(Math.cos(ang) * dist, h / 2 - 2, Math.sin(ang) * dist);
      scene.add(hill);
    }

    const _gRay = new THREE.Raycaster();
    const _wRay = new THREE.Raycaster();
    const _down = new THREE.Vector3(0, -1, 0);
    const _origin = new THREE.Vector3();
    const _dir = new THREE.Vector3();
    const heightCache = new Map();
    let groundTargets = [];

    // Hide heavy rain particles by default for maximum Clash Squad FPS
    rainPoints.visible = false;

    const mapObj = {
      colliders, proceduralGroup, floor, customMapMeshes: [], wallMeshes: [], customMapLoaded: false,
      fireGeo, FIRE_CNT, rainGeo, RAIN_CNT, rainPoints, skyMat,
      // Instant Lazy O(1) 2m-tile height cache: 0ms startup freeze + cached forever after 1st step!
      getGroundY(x, z) {
        if (!this.customMapLoaded || groundTargets.length === 0) return 0;
        const gx = Math.round(x * 0.5);
        const gz = Math.round(z * 0.5);
        const key = (gx + 512) * 1024 + (gz + 512);
        const cached = heightCache.get(key);
        if (cached !== undefined) return cached;
        const wx = gx * 2, wz = gz * 2;
        const cands = [];
        for (let i = 0; i < groundTargets.length; i++) {
          const m = groundTargets[i];
          const b = m.userData.box2D;
          if (!b || (wx >= b.minX && wx <= b.maxX && wz >= b.minZ && wz <= b.maxZ)) cands.push(m);
        }
        let hy = 0;
        if (cands.length > 0) {
          _origin.set(wx, 28, wz);
          _gRay.set(_origin, _down);
          _gRay.far = 56;
          const hits = _gRay.intersectObjects(cands, false);
          if (hits.length > 0) hy = hits[0].point.y;
        }
        heightCache.set(key, hy);
        return hy;
      },
      // Ultra-lightweight building-only wall collision (skips 52k-tri terrain meshes!)
      hitsWall(x, y, z, dx, dz, dist = 0.8) {
        if (!this.customMapLoaded || this.wallMeshes.length === 0) return false;
        const len = Math.hypot(dx, dz);
        if (len < 0.001) return false;
        const candidates = [];
        const pad = dist + 0.5;
        for (let i = 0; i < this.wallMeshes.length; i++) {
          const m = this.wallMeshes[i];
          const b = m.userData.box2D;
          if (!b || (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad)) candidates.push(m);
        }
        if (candidates.length === 0) return false;
        _origin.set(x, y, z);
        _dir.set(dx / len, 0, dz / len);
        _wRay.set(_origin, _dir);
        _wRay.far = dist;
        const hits = _wRay.intersectObjects(candidates, false);
        for (let i = 0; i < hits.length; i++) {
          const n = hits[i].face ? hits[i].face.normal : null;
          if (!n || Math.abs(n.y) < 0.55) return true;
        }
        return false;
      },
      // Fast 3D bullet & TPP camera raycast against building walls only (returns hit distance or Infinity)
      rayHitsWall(origin, dir, maxDist = 90) {
        if (!this.customMapLoaded || this.wallMeshes.length === 0) return Infinity;
        const endX = origin.x + dir.x * maxDist;
        const endZ = origin.z + dir.z * maxDist;
        const minRX = Math.min(origin.x, endX) - 1.5;
        const maxRX = Math.max(origin.x, endX) + 1.5;
        const minRZ = Math.min(origin.z, endZ) - 1.5;
        const maxRZ = Math.max(origin.z, endZ) + 1.5;
        const candidates = [];
        for (let i = 0; i < this.wallMeshes.length; i++) {
          const m = this.wallMeshes[i];
          const b = m.userData.box2D;
          if (!b || !(b.maxX < minRX || b.minX > maxRX || b.maxZ < minRZ || b.minZ > maxRZ)) {
            candidates.push(m);
          }
        }
        if (candidates.length === 0) return Infinity;
        _wRay.set(origin, dir);
        _wRay.near = 0.25;
        _wRay.far = maxDist;
        const hits = _wRay.intersectObjects(candidates, false);
        return hits.length > 0 ? hits[0].distance : Infinity;
      }
    };

    // Automatic Custom 3D Map Loader (models/map.glb)
    if (THREE.GLTFLoader) {
      const loader = new THREE.GLTFLoader();
      loader.load(
        'models/map.glb',
        (gltf) => {
          const root = gltf.scene;
          root.updateMatrixWorld(true);

          // 1. Hide embedded giant sky spheres so our Day/Sunset/Night sky & scale stay clean
          const buildingBox = new THREE.Box3();
          const allNonSphereBox = new THREE.Box3();
          let hasBuildings = false;

          root.traverse((obj) => {
            if (!obj.isMesh) return;
            const ln = (obj.name || '').toLowerCase();
            if (ln.includes('sphere') || ln.includes('sky') || ln.startsWith('disc_') || (ln.startsWith('plane_') && !ln.includes('mat.4'))) {
              obj.visible = false;
              return;
            }
            const mb = new THREE.Box3().setFromObject(obj);
            if (!mb.isEmpty()) {
              allNonSphereBox.union(mb);
              if (ln.includes('zone_a') || ln.includes('house') || ln.includes('clock') || ln.includes('tower')) {
                buildingBox.union(mb);
                hasBuildings = true;
              }
            }
          });

          const refBox = hasBuildings ? buildingBox : allNonSphereBox;
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          refBox.getSize(size);
          refBox.getCenter(center);

          // Scale buildings to realistic human scale (~106m compound inside 124m arena)
          const maxSpan = Math.max(0.1, size.x, size.z);
          const scale = (ARENA_HALF * 1.72) / maxSpan;
          root.scale.setScalar(scale);
          root.position.set(-center.x * scale, -(refBox.min.y + 0.14) * scale, -center.z * scale);
          root.updateMatrixWorld(true);

          // 2. Register walkable meshes with 2D bounding boxes for ultra-fast mobile raycasting
          root.traverse((obj) => {
            if (!obj.isMesh || !obj.visible) return;
            const ln = (obj.name || '').toLowerCase();
            obj.receiveShadow = true;
            // Static custom map already has baked textures — keep castShadow off for 60 FPS on Android tablets
            obj.castShadow = false;
            if (obj.material) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              mats.forEach((m) => { m.side = THREE.DoubleSide; });
            }
            const wb = new THREE.Box3().setFromObject(obj);
            obj.userData.box2D = { minX: wb.min.x, maxX: wb.max.x, minZ: wb.min.z, maxZ: wb.max.z };
            mapObj.customMapMeshes.push(obj);
            // Separate building walls from terrain so wall collision never raycasts 52k-tri ground
            if (ln.includes('zone_a') || ln.includes('house') || ln.includes('clock') || ln.includes('tower')) {
              mapObj.wallMeshes.push(obj);
            }
          });

          // Register ground meshes for instant lazy 2m-tile caching (ZERO startup freeze!)
          const groundMeshes = mapObj.customMapMeshes.filter((m) => {
            const ln = (m.name || '').toLowerCase();
            return ln.includes('base_02') || ln.includes('landscape');
          });
          groundTargets = groundMeshes.length > 0 ? groundMeshes : mapObj.customMapMeshes;
          heightCache.clear();

          // Fully remove procedural buildings & its 7 PointLights from scene for massive mobile FPS boost
          proceduralGroup.visible = false;
          scene.remove(proceduralGroup);
          floor.position.y = -24;
          colliders.length = 0;
          scene.add(root);
          mapObj.customMapLoaded = true;
          console.log('[Real 3D Map Loaded] models/map.glb | scale=' + scale.toFixed(2) + ' | meshes=' + mapObj.customMapMeshes.length);
          if (window.updateLoadProgress) window.updateLoadProgress(100, 'Clock Tower Ready!');
          if (window.onMapReady) window.onMapReady();
          const toast = document.getElementById('banner-toast');
          if (toast) {
            toast.textContent = 'REAL CLOCK TOWER 3D LOADED!';
            toast.style.opacity = '1';
            setTimeout(() => { toast.style.opacity = '0'; }, 2400);
          }
        },
        (xhr) => {
          if (xhr && xhr.total > 0 && window.updateLoadProgress) {
            const p = Math.min(92, 18 + Math.round((xhr.loaded / xhr.total) * 74));
            window.updateLoadProgress(p, 'Loading Clock Tower 3D Map...');
          }
        },
        () => {
          if (window.updateLoadProgress) window.updateLoadProgress(100, 'Arena Ready!');
          if (window.onMapReady) window.onMapReady();
        }
      );
    }

    return mapObj;
  };
})();
