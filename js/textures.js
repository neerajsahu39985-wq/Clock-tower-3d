(function () {
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return [c, c.getContext('2d')];
  }

  function makeTexture(canvas, rx = 1, ry = 1) {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    return t;
  }

  window.createGameTextures = function () {
    // 1. Rich Bermuda Terrain (Grass + Dirt + Asphalt Crossroads)
    const [fc, fg] = makeCanvas(512, 512);
    fg.fillStyle = '#2d4628';
    fg.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4600; i++) {
      const gx = Math.random() * 512, gy = Math.random() * 512;
      fg.fillStyle = Math.random() > 0.5 ? 'rgba(68,105,48,0.38)' : 'rgba(28,44,24,0.42)';
      fg.fillRect(gx, gy, 3 + Math.random() * 5, 3 + Math.random() * 5);
    }
    fg.fillStyle = '#474f5c';
    fg.fillRect(216, 0, 80, 512);
    fg.fillRect(0, 216, 512, 80);
    fg.fillStyle = '#2c323d';
    fg.fillRect(222, 0, 68, 512);
    fg.fillRect(0, 222, 512, 68);
    for (let i = 0; i < 1100; i++) {
      fg.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
      fg.fillRect(222 + Math.random() * 68, Math.random() * 512, 2, 2);
      fg.fillRect(Math.random() * 512, 222 + Math.random() * 68, 2, 2);
    }
    fg.fillStyle = '#d8dee9';
    for (let y = 10; y < 512; y += 36) {
      if (y > 205 && y < 305) continue;
      fg.fillRect(254, y, 4, 20);
      fg.fillRect(y, 254, 20, 4);
    }
    const floorTex = makeTexture(fc, 2, 2);

    // 2. Weathered Brick (Clock Tower)
    const [bc, bg] = makeCanvas(256, 256);
    bg.fillStyle = '#4a3029';
    bg.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 16; row++) {
      const off = (row % 2) * 16;
      for (let col = -1; col < 9; col++) {
        const shade = Math.floor(Math.random() * 28);
        bg.fillStyle = `rgb(${96 + shade}, ${54 + Math.floor(shade * 0.6)}, ${44 + Math.floor(shade * 0.5)})`;
        bg.fillRect(col * 32 + off + 1, row * 16 + 1, 30, 14);
      }
    }
    const brickTex = makeTexture(bc, 2, 6);

    // 3. Weathered Plaster & Concrete Wall Texture (Houses)
    const [hc, hg] = makeCanvas(256, 256);
    hg.fillStyle = '#8b95a5';
    hg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      hg.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      hg.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
    hg.fillStyle = 'rgba(20,25,35,0.22)';
    hg.fillRect(0, 224, 256, 32); // ground grime
    hg.strokeStyle = 'rgba(255,255,255,0.12)'; hg.lineWidth = 2;
    for (let y = 64; y < 256; y += 64) { hg.beginPath(); hg.moveTo(0, y); hg.lineTo(256, y); hg.stroke(); }
    const houseTex = makeTexture(hc, 2, 2);

    // 4. Corrugated Shipping Container Metal Texture
    const [mc, mg] = makeCanvas(256, 256);
    mg.fillStyle = '#ffffff';
    mg.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 16) {
      mg.fillStyle = 'rgba(0,0,0,0.24)'; mg.fillRect(x, 0, 6, 256);
      mg.fillStyle = 'rgba(255,255,255,0.15)'; mg.fillRect(x + 6, 0, 3, 256);
    }
    mg.strokeStyle = 'rgba(0,0,0,0.35)'; mg.lineWidth = 8;
    mg.strokeRect(4, 4, 248, 248);
    const cargoTex = makeTexture(mc, 2, 1);

    // 5. Concrete Barrier Texture with Caution Stripes
    const [kc, kg] = makeCanvas(256, 128);
    kg.fillStyle = '#5a6475';
    kg.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 900; i++) {
      kg.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)';
      kg.fillRect(Math.random() * 256, Math.random() * 128, 3, 3);
    }
    kg.fillStyle = '#eab308'; kg.fillRect(0, 10, 256, 18);
    kg.fillStyle = '#18181b';
    for (let x = -20; x < 280; x += 32) {
      kg.beginPath(); kg.moveTo(x, 10); kg.lineTo(x + 14, 10); kg.lineTo(x + 4, 28); kg.lineTo(x - 10, 28); kg.fill();
    }
    const concreteTex = makeTexture(kc, 2, 1);

    // 6. Clock face
    const [cc, cg] = makeCanvas(256, 256);
    cg.fillStyle = '#1b1d24';
    cg.beginPath(); cg.arc(128, 128, 126, 0, Math.PI * 2); cg.fill();
    cg.fillStyle = '#ffe8b5';
    cg.beginPath(); cg.arc(128, 128, 112, 0, Math.PI * 2); cg.fill();
    cg.strokeStyle = '#221c18'; cg.lineWidth = 8;
    cg.beginPath(); cg.arc(128, 128, 112, 0, Math.PI * 2); cg.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      cg.save(); cg.translate(128, 128); cg.rotate(a);
      cg.fillStyle = '#1f1814'; cg.fillRect(-5, -100, 10, 22);
      cg.restore();
    }
    cg.strokeStyle = '#111'; cg.lineWidth = 10;
    cg.beginPath(); cg.moveTo(128, 128); cg.lineTo(128, 62); cg.stroke();
    cg.lineWidth = 7;
    cg.beginPath(); cg.moveTo(128, 128); cg.lineTo(182, 148); cg.stroke();
    const clockFaceTex = new THREE.CanvasTexture(cc);

    // 7. Cyan hex Gloo Wall texture
    const [gc, gg] = makeCanvas(256, 256);
    const grad = gg.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#74f7ff');
    grad.addColorStop(0.5, '#1ec8f2');
    grad.addColorStop(1, '#086796');
    gg.fillStyle = grad; gg.fillRect(0, 0, 256, 256);
    gg.strokeStyle = 'rgba(255,255,255,0.45)'; gg.lineWidth = 3;
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        gg.strokeRect(x + 2, y + 2, 28, 28);
      }
    }
    const glooTex = makeTexture(gc, 2, 1);

    // 8. Military wooden crate texture
    const [xc, xg] = makeCanvas(128, 128);
    xg.fillStyle = '#6c5236'; xg.fillRect(0, 0, 128, 128);
    xg.strokeStyle = '#3b2b1b'; xg.lineWidth = 10;
    xg.strokeRect(5, 5, 118, 118);
    xg.beginPath(); xg.moveTo(10, 10); xg.lineTo(118, 118); xg.moveTo(118, 10); xg.lineTo(10, 118); xg.stroke();
    const crateTex = new THREE.CanvasTexture(xc);

    // 9. Sky Dome gradients
    function makeSkyTex(top, mid, bot) {
      const [sc, sg] = makeCanvas(256, 256);
      const gr = sg.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(1, bot);
      sg.fillStyle = gr; sg.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 20; i++) {
        sg.fillStyle = 'rgba(255,255,255,0.09)';
        sg.beginPath();
        sg.ellipse(Math.random() * 256, 52 + Math.random() * 78, 24 + Math.random() * 32, 6 + Math.random() * 8, 0, 0, Math.PI * 2);
        sg.fill();
      }
      return new THREE.CanvasTexture(sc);
    }
    const skyNight = makeSkyTex('#050914', '#0f1c3d', '#1e293b');
    const skySunset = makeSkyTex('#2d1340', '#c2410c', '#fde047');
    const skyDay = makeSkyTex('#1d4ed8', '#60a5fa', '#e0f2fe');

    return { floorTex, brickTex, houseTex, cargoTex, concreteTex, clockFaceTex, glooTex, crateTex, skyNight, skySunset, skyDay };
  };
})();
