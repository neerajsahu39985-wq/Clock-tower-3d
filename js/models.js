(function () {
  // Automatically loads real animated 3D human characters from models/enemy.glb and models/boss.glb
  // If no .glb file is present yet, seamlessly falls back to stylized Shadow Raiders!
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
      () => { /* No custom GLB yet — fallback mesh will be used cleanly */ }
    );
  }

  window.ModelLoader = {
    preload() {
      tryLoadGLB('models/enemy.glb', 'enemy');
      tryLoadGLB('models/boss.glb', 'boss');
    },

    buildEnemyVisual(isBoss) {
      const sc = isBoss ? 1.38 : 1.0;
      const g = new THREE.Group();
      const key = isBoss ? 'boss' : 'enemy';
      const gltf = cache[key] || (isBoss ? cache.enemy : null);

      let mixer = null;
      let flashMat = null;
      let bodyHit, headHit;

      if (gltf && gltf.scene) {
        // Real 3D human .glb model!
        const model = gltf.scene.clone(true);
        // Normalize height to ~1.95m * sc
        const box = new THREE.Box3().setFromObject(model);
        const h = Math.max(0.1, box.max.y - box.min.y);
        const norm = (1.95 * sc) / h;
        model.scale.setScalar(norm);
        model.position.y = -box.min.y * norm;
        g.add(model);

        if (gltf.animations && gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          mixer.clipAction(gltf.animations[0]).play();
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
        // Built-in stylized Shadow Raider fallback
        flashMat = new THREE.MeshStandardMaterial({ color: isBoss ? 0x26080d : 0x161822, roughness: 0.65 });
        const armorMat = new THREE.MeshStandardMaterial({ color: 0x3b1218, metalness: 0.45, roughness: 0.5 });
        const maskMat = new THREE.MeshBasicMaterial({ color: 0xff2233 });

        bodyHit = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * sc, 0.56 * sc, 1.5 * sc, 10), flashMat);
        bodyHit.position.y = 0.75 * sc;
        bodyHit.userData = { part: 'body' };
        g.add(bodyHit);

        const sh = new THREE.Mesh(new THREE.BoxGeometry(1.15 * sc, 0.28 * sc, 0.52 * sc), armorMat);
        sh.position.y = 1.42 * sc; sh.userData = { part: 'body' };
        g.add(sh);

        headHit = new THREE.Mesh(new THREE.SphereGeometry(0.32 * sc, 12, 12), new THREE.MeshStandardMaterial({ color: 0x24161a, roughness: 0.6 }));
        headHit.position.y = 1.82 * sc; headHit.userData = { part: 'head' };
        g.add(headHit);

        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38 * sc, 0.2 * sc, 0.14 * sc), maskMat);
        visor.position.set(0, 1.82 * sc, 0.26 * sc); visor.userData = { part: 'head' };
        g.add(visor);

        if (isBoss) {
          const aura = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffbb22 }));
          aura.rotation.x = Math.PI / 2; aura.position.y = 2.45 * sc;
          g.add(aura);
        }
      }

      return { group: g, body: bodyHit, head: headHit, mixer, flashMat, sc };
    }
  };
})();
