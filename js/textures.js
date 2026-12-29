(function () {
  function makeCanvasTex(w, h, drawFn, repX = 1, repY = 1) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    drawFn(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    return tex;
  }

  window.createGameTextures = function () {
    const floorTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#252b38'; ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 64) {
        for (let x = 0; x < w; x += 64) {
          const s = 34 + Math.floor(Math.random() * 14);
          ctx.fillStyle = `rgb(${s},${s+5},${s+15})`;
          ctx.fillRect(x + 2, y + 2, 60, 60);
        }
      }
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3);
      }
    }, 16, 16);

    const brickTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#4e392d'; ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 16; r++) {
        const off = (r % 2) * 16;
        for (let c = -1; c < 9; c++) {
          const v = 68 + Math.floor(Math.random() * 24);
          ctx.fillStyle = `rgb(${v+12},${v-4},${v-18})`;
          ctx.fillRect(c * 32 + off + 1, r * 16 + 1, 30, 14);
        }
      }
    }, 2, 6);

    const clockFaceTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#14171f'; ctx.fillRect(0, 0, w, h);
      const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 118);
      g.addColorStop(0, '#fff4cf'); g.addColorStop(0.75, '#e8a845'); g.addColorStop(1, '#5a310a');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(128, 128, 110, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1a120a'; ctx.lineWidth = 10; ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.save(); ctx.translate(128, 128); ctx.rotate(a);
        ctx.fillStyle = '#1a120a'; ctx.fillRect(-4, -98, 8, i % 3 === 0 ? 22 : 13);
        ctx.restore();
      }
      ctx.strokeStyle = '#120d08'; ctx.lineCap = 'round';
      ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(175, 92); ctx.stroke();
      ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128, 46); ctx.stroke();
    }, 1, 1);

    const glooTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#62f5ff'); g.addColorStop(0.5, '#0ea6dc'); g.addColorStop(1, '#074f82');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(205,255,255,0.65)'; ctx.lineWidth = 3;
      for (let y = 0; y < h; y += 36) {
        for (let x = 0; x < w; x += 42) {
          const ox = (Math.floor(y / 36) % 2) * 21;
          ctx.beginPath();
          ctx.moveTo(x + ox, y); ctx.lineTo(x + ox + 21, y + 18);
          ctx.lineTo(x + ox, y + 36); ctx.lineTo(x + ox - 21, y + 18);
          ctx.closePath(); ctx.stroke();
        }
      }
    }, 1, 1);

    const crateTex = makeCanvasTex(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#5d4228'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#362415'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.beginPath(); ctx.moveTo(8, 8); ctx.lineTo(w - 8, h - 8);
      ctx.moveTo(w - 8, 8); ctx.lineTo(8, h - 8); ctx.stroke();
      ctx.fillStyle = '#ff9c24'; ctx.fillRect(22, 56, 84, 16);
    }, 1, 1);

    return { floorTex, brickTex, clockFaceTex, glooTex, crateTex };
  };
})();
