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
      new THREE.PlaneGeometry(110, 110),
      new THREE.MeshStandardMaterial({ map: tex.floorTex, roughness: 0.35, metalness: 0.25 })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x353c4c, roughness: 0.78 });
    addBox(0, 0, -ARENA_HALF, ARENA_HALF * 2, 3.2, 1.5, wallMat);
    addBox(0, 0,  ARENA_HALF, ARENA_HALF * 2, 3.2, 1.5, wallMat);
    addBox(-ARENA_HALF, 0, 0, 1.5, 3.2, ARENA_HALF * 2, wallMat);
    addBox( ARENA_HALF, 0, 0, 1.5, 3.2, ARENA_HALF * 2, wallMat);

    const towerMat = new THREE.MeshStandardMaterial({ map: tex.brickTex, roughness: 0.85 });
    addBox(0, 0, -29, 7.2, 24, 7.2, towerMat);
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(5.6, 13, 4),
      new THREE.MeshStandardMaterial({ color: 0x202633, roughness: 0.7 })
    );
    spire.position.set(0, 30.5, -29); spire.rotation.y = Math.PI / 4;
    scene.add(spire);

    const clockMat = new THREE.MeshBasicMaterial({ map: tex.clockFaceTex });
    const cfFront = new THREE.Mesh(new THREE.CircleGeometry(2.3, 24), clockMat);
    cfFront.position.set(0, 20.5, -25.32); scene.add(cfFront);
    const cfLeft = new THREE.Mesh(new THREE.CircleGeometry(2.1, 24), clockMat);
    cfLeft.position.set(-3.65, 20.5, -29); cfLeft.rotation.y = -Math.PI / 2; scene.add(cfLeft);
    const cfRight = new THREE.Mesh(new THREE.CircleGeometry(2.1, 24), clockMat);
    cfRight.position.set(3.65, 20.5, -29); cfRight.rotation.y = Math.PI / 2; scene.add(cfRight);

    const whiteHouseMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.8 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x2b3242, roughness: 0.75 });
    addBox(-19, 0, -10, 11, 7.5, 16, whiteHouseMat);
    const houseRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 10.5, 4.5, 4), roofMat);
    houseRoof.position.set(-19, 9.75, -10); houseRoof.rotation.y = Math.PI / 4;
    houseRoof.scale.set(0.95, 1, 1.35); scene.add(houseRoof);

    const winMat = new THREE.MeshBasicMaterial({ color: 0xffaa44 });
    [[-13.45, 4.8, -13], [-13.45, 4.8, -7], [-13.45, 2.1, -13]].forEach(([wx, wy, wz]) => {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.7), winMat);
      win.position.set(wx, wy, wz); win.rotation.y = Math.PI / 2; scene.add(win);
    });

    const eastMat = new THREE.MeshStandardMaterial({ color: 0x5c4036, roughness: 0.88 });
    addBox(20, 0, -12, 9.5, 6.2, 12, eastMat);

    const crateMat = new THREE.MeshStandardMaterial({ map: tex.crateTex, roughness: 0.8 });
    const concreteBarrier = new THREE.MeshStandardMaterial({ color: 0x4b5568, roughness: 0.8 });
    addBox(-6, 0, -6, 2.4, 2.2, 2.4, crateMat);
    addBox( 7, 0, -8, 2.4, 2.2, 2.4, crateMat);
    addBox( 0, 0,  4, 4.8, 1.4, 1.2, concreteBarrier);
    addBox(-11, 0, 10, 2.6, 2.2, 2.6, crateMat);
    addBox( 11, 0, 8, 2.6, 2.2, 2.6, crateMat);
    addBox(-2, 0, -15, 3.6, 1.5, 1.2, concreteBarrier);
    addBox(12, 0, 20, 4.2, 1.4, 1.2, concreteBarrier);
    addBox(-12, 0, 20, 4.2, 1.4, 1.2, concreteBarrier);

    function addLamp(x, z) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6, 8), new THREE.MeshStandardMaterial({ color: 0x202633 }));
      pole.position.set(x, 3, z); scene.add(pole);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffd07a }));
      bulb.position.set(x, 6.1, z); scene.add(bulb);
      const l = new THREE.PointLight(0xffb85c, 1.6, 18); l.position.set(x, 5.8, z); scene.add(l);
    }
    addLamp(-10, -18); addLamp(10, -18); addLamp(-15, 4); addLamp(15, 4);

    // Fire embers & Rain
    const FIRE_CNT = 48;
    const firePos = new Float32Array(FIRE_CNT * 3);
    for (let i = 0; i < FIRE_CNT; i++) {
      firePos[i * 3] = (Math.random() - 0.5) * 9;
      firePos[i * 3 + 1] = 14 + Math.random() * 14;
      firePos[i * 3 + 2] = -29 + (Math.random() - 0.5) * 8;
    }
    const fireGeo = new THREE.BufferGeometry();
    fireGeo.setAttribute('position', new THREE.BufferAttribute(firePos, 3));
    scene.add(new THREE.Points(fireGeo, new THREE.PointsMaterial({ color: 0xff7722, size: 0.75, transparent: true, opacity: 0.85 })));

    const RAIN_CNT = 650;
    const rainPos = new Float32Array(RAIN_CNT * 3);
    for (let i = 0; i < RAIN_CNT; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 70;
      rainPos[i * 3 + 1] = Math.random() * 28;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    scene.add(new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0x9ec8ff, size: 0.14, transparent: true, opacity: 0.52 })));

    return { colliders, fireGeo, FIRE_CNT, rainGeo, RAIN_CNT };
  };
})();
