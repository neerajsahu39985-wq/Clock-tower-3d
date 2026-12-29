(function () {
  window.buildClockTowerMap = function (scene, tex, ARENA_HALF) {
    const colliders = [];

    function addBox(x, y, z, w, h, d, mat, isSolid = true) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y + h / 2, z);
      scene.add(m);
      if (isSolid) {
        colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, height: y + h });
      }
      return m;
    }

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(135, 135),
      new THREE.MeshStandardMaterial({ map: tex.floorTex, roughness: 0.35, metalness: 0.25 })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // Outer perimeter walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x353c4c, roughness: 0.78 });
    addBox(0, 0, -ARENA_HALF, ARENA_HALF * 2, 3.6, 1.5, wallMat);
    addBox(0, 0,  ARENA_HALF, ARENA_HALF * 2, 3.6, 1.5, wallMat);
    addBox(-ARENA_HALF, 0, 0, 1.5, 3.6, ARENA_HALF * 2, wallMat);
    addBox( ARENA_HALF, 0, 0, 1.5, 3.6, ARENA_HALF * 2, wallMat);

    // Iconic Burning Clock Tower (North)
    const towerMat = new THREE.MeshStandardMaterial({ map: tex.brickTex, roughness: 0.85 });
    addBox(0, 0, -34, 7.6, 25, 7.6, towerMat);
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(5.9, 13.5, 4),
      new THREE.MeshStandardMaterial({ color: 0x202633, roughness: 0.7 })
    );
    spire.position.set(0, 31.7, -34); spire.rotation.y = Math.PI / 4;
    scene.add(spire);

    const clockMat = new THREE.MeshBasicMaterial({ map: tex.clockFaceTex });
    const cfFront = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), clockMat);
    cfFront.position.set(0, 21.2, -30.1); scene.add(cfFront);
    const cfLeft = new THREE.Mesh(new THREE.CircleGeometry(2.2, 24), clockMat);
    cfLeft.position.set(-3.88, 21.2, -34); cfLeft.rotation.y = -Math.PI / 2; scene.add(cfLeft);
    const cfRight = new THREE.Mesh(new THREE.CircleGeometry(2.2, 24), clockMat);
    cfRight.position.set(3.88, 21.2, -34); cfRight.rotation.y = Math.PI / 2; scene.add(cfRight);

    // Bermuda White Mansion (West)
    const whiteHouseMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.8 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x2b3242, roughness: 0.75 });
    addBox(-23, 0, -12, 12, 8.0, 17, whiteHouseMat);
    const houseRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 11.4, 4.8, 4), roofMat);
    houseRoof.position.set(-23, 10.4, -12); houseRoof.rotation.y = Math.PI / 4;
    houseRoof.scale.set(0.95, 1, 1.35); scene.add(houseRoof);

    const winMat = new THREE.MeshBasicMaterial({ color: 0xffaa44 });
    [[-16.95, 5.1, -15], [-16.95, 5.1, -9], [-16.95, 2.2, -15]].forEach(([wx, wy, wz]) => {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.8), winMat);
      win.position.set(wx, wy, wz); win.rotation.y = Math.PI / 2; scene.add(win);
    });

    // East Red House
    const eastMat = new THREE.MeshStandardMaterial({ color: 0x624238, roughness: 0.86 });
    addBox(24, 0, -14, 10.5, 6.8, 13, eastMat);
    const eastWin = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.6), winMat);
    eastWin.position.set(18.7, 3.8, -14); eastWin.rotation.y = -Math.PI / 2; scene.add(eastWin);

    // NEW: South-West Tactical Warehouse
    const warehouseMat = new THREE.MeshStandardMaterial({ color: 0x3c4a5e, roughness: 0.75, metalness: 0.2 });
    addBox(-25, 0, 18, 11, 5.8, 10, warehouseMat);
    const whGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    whGlow.position.set(-19.45, 1.5, 18); whGlow.rotation.y = Math.PI / 2; scene.add(whGlow);

    // NEW: South-East Sniper Watchtower
    const watchMat = new THREE.MeshStandardMaterial({ color: 0x4b4238, roughness: 0.85 });
    addBox(25, 0, 16, 6.5, 9.5, 6.5, watchMat);
    const watchTop = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.8, 7.6), roofMat);
    watchTop.position.set(25, 9.9, 16); scene.add(watchTop);

    // NEW: Military Cargo Containers (Blue & Crimson)
    const blueCargo = new THREE.MeshStandardMaterial({ color: 0x1d4e89, roughness: 0.65, metalness: 0.35 });
    const redCargo = new THREE.MeshStandardMaterial({ color: 0x8c232c, roughness: 0.65, metalness: 0.35 });
    addBox(-10, 0, 2, 2.8, 2.9, 6.4, blueCargo);
    addBox(12, 0, 4, 6.4, 2.9, 2.8, redCargo);
    addBox(0, 0, -18, 6.0, 2.8, 2.6, blueCargo);

    // Tactical Crates & Concrete Bunkers
    const crateMat = new THREE.MeshStandardMaterial({ map: tex.crateTex, roughness: 0.8 });
    const concreteBarrier = new THREE.MeshStandardMaterial({ color: 0x4b5568, roughness: 0.8 });
    addBox(-6, 0, -9, 2.5, 2.2, 2.5, crateMat);
    addBox( 8, 0, -10, 2.5, 2.2, 2.5, crateMat);
    addBox( 0, 0,  8, 5.2, 1.4, 1.2, concreteBarrier);
    addBox(-13, 0, 14, 2.6, 2.2, 2.6, crateMat);
    addBox( 13, 0, 14, 2.6, 2.2, 2.6, crateMat);
    addBox(14, 0, 26, 4.6, 1.5, 1.2, concreteBarrier);
    addBox(-14, 0, 26, 4.6, 1.5, 1.2, concreteBarrier);
    addBox(0, 0, 28, 3.2, 2.2, 3.2, crateMat);

    function addLamp(x, z) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.2, 8), new THREE.MeshStandardMaterial({ color: 0x202633 }));
      pole.position.set(x, 3.1, z); scene.add(pole);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffd07a }));
      bulb.position.set(x, 6.3, z); scene.add(bulb);
      const l = new THREE.PointLight(0xffb85c, 1.55, 20); l.position.set(x, 6.0, z); scene.add(l);
    }
    addLamp(-11, -22); addLamp(11, -22); addLamp(-16, 6); addLamp(16, 6); addLamp(0, 20);

    // Fire embers & Rain
    const FIRE_CNT = 52;
    const firePos = new Float32Array(FIRE_CNT * 3);
    for (let i = 0; i < FIRE_CNT; i++) {
      firePos[i * 3] = (Math.random() - 0.5) * 10;
      firePos[i * 3 + 1] = 15 + Math.random() * 14;
      firePos[i * 3 + 2] = -34 + (Math.random() - 0.5) * 8;
    }
    const fireGeo = new THREE.BufferGeometry();
    fireGeo.setAttribute('position', new THREE.BufferAttribute(firePos, 3));
    scene.add(new THREE.Points(fireGeo, new THREE.PointsMaterial({ color: 0xff7722, size: 0.78, transparent: true, opacity: 0.85 })));

    const RAIN_CNT = 720;
    const rainPos = new Float32Array(RAIN_CNT * 3);
    for (let i = 0; i < RAIN_CNT; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 88;
      rainPos[i * 3 + 1] = Math.random() * 30;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 88;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    scene.add(new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0x9ec8ff, size: 0.14, transparent: true, opacity: 0.52 })));

    return { colliders, fireGeo, FIRE_CNT, rainGeo, RAIN_CNT };
  };
})();
