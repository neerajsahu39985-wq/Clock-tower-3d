(function () {
  // Automatically loads real animated 3D human characters from models/enemy.glb and models/boss.glb
  // Uses THREE.SkeletonUtils.clone so multiple rigged SkinnedMesh enemies animate independently!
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

  window.ModelLoader = {
    preload() {
      tryLoadGLB('models/enemy.glb', 'enemy');
      tryLoadGLB('models/boss.glb', 'boss');
    },

    buildEnemyVisual(isBoss) {
      const sc = isBoss ? 1.32 : 1.0;
      const g = new THREE.Group();
      const key = isBoss ? 'boss' : 'enemy';
      const gltf = cache[key] || (isBoss ? cache.enemy : null);

      let mixer = null;
      let flashMat = null;
      let limbs = null;
      let bodyHit, headHit;

      if (gltf && gltf.scene) {
        // Properly clone rigged SkinnedMesh using SkeletonUtils
        const model = (THREE.SkeletonUtils && THREE.SkeletonUtils.clone)
          ? THREE.SkeletonUtils.clone(gltf.scene)
          : gltf.scene.clone(true);

        // Normalize height to ~1.95m * sc and ground feet at y=0
        const box = new THREE.Box3().setFromObject(model);
        const h = Math.max(0.1, box.max.y - box.min.y);
        const norm = (1.95 * sc) / h;
        model.scale.setScalar(norm);
        model.position.y = -box.min.y * norm;

        // Prevent frustum-culling flicker on animated SkinnedMeshes
        model.traverse((obj) => {
          if (obj.isSkinnedMesh || obj.isMesh) {
            obj.frustumCulled = false;
          }
        });
        g.add(model);

        if (gltf.animations && gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          const action = mixer.clipAction(gltf.animations[0]);
          action.play();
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
          color: isBoss ? 0x1e1326 : 0x1b2232,
          roughness: 0.58,
          metalness: 0.25
        });
        const skinMat = new THREE.MeshStandardMaterial({ color: 0xd69f7e, roughness: 0.65 });
        const pantsMat = new THREE.MeshStandardMaterial({ color: 0x141821, roughness: 0.8 });
        const accentMat = new THREE.MeshStandardMaterial({
          color: isBoss ? 0xffb824 : 0xe63946,
          emissive: isBoss ? 0x663800 : 0x4a0810,
          roughness: 0.4,
          metalness: 0.45
        });
        const hairMat = new THREE.MeshStandardMaterial({ color: 0x11131a, roughness: 0.75 });
        const shadesMat = new THREE.MeshBasicMaterial({ color: isBoss ? 0xffd43b : 0xff2e3d });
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

      return { group: g, body: bodyHit, head: headHit, mixer, flashMat, limbs, sc };
    }
  };
})();
