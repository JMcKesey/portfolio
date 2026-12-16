import * as THREE from 'three';

/**
 * Interactive Retro CRT Screen Engine mapped directly onto Poly Haven's Television_01.
 * Channels:
 *   0: Standby Screensaver ("CABIN CRT // CLICK TO PLAY")
 *   1: ALPINE TABLE TENNIS (Pong) — W/S or Up/Down
 *   2: UNLIMITED BLOCK WORKS (Fate-themed Breakout) — A/D or Left/Right
 */
export class CabinCrtGame {
  constructor(onBeep = () => {}) {
    this.width = 512;
    this.height = 384;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    this.onBeep = onBeep;
    this.channel = 0; // 0 = standby, 1 = pong, 2 = breakout
    this.active = false;
    this.keys = { up: false, down: false, left: false, right: false };

    this._resetPong();
    this._resetBreakout();
    this._drawFrame(0);
  }

  setChannel(ch) {
    this.channel = ch;
    if (ch === 1) this._resetPong();
    if (ch === 2) this._resetBreakout();
    this.onBeep(ch === 1 ? 660 : 520, 0.06);
  }

  setActive(isActive) {
    this.active = Boolean(isActive);
    if (this.active && this.channel === 0) {
      this.setChannel(1);
    }
  }

  setKey(dir, pressed) {
    if (dir in this.keys) this.keys[dir] = pressed;
  }

  _resetPong() {
    this.pong = {
      pY: 162,
      aiY: 162,
      paddleH: 64,
      bX: 256,
      bY: 192,
      vx: 215,
      vy: 130,
      pScore: 0,
      aiScore: 0,
    };
  }

  _resetBreakout() {
    const blocks = [];
    const colors = ['#e63946', '#f4a261', '#ffd166', '#2ec4b6'];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 8; c++) {
        blocks.push({
          x: 34 + c * 56,
          y: 66 + r * 26,
          w: 48,
          h: 18,
          alive: true,
          color: colors[r],
        });
      }
    }
    this.brk = {
      padX: 216,
      padW: 84,
      bX: 256,
      bY: 290,
      vx: 185,
      vy: -210,
      score: 0,
      blocks,
    };
  }

  update(dt, elapsed) {
    const safeDt = Math.min(dt, 0.04);
    if (this.active) {
      if (this.channel === 1) this._updatePong(safeDt);
      else if (this.channel === 2) this._updateBreakout(safeDt);
    }
    this._drawFrame(elapsed);
    this.texture.needsUpdate = true;
  }

  _updatePong(dt) {
    const p = this.pong;
    const speed = 290;
    if (this.keys.up) p.pY -= speed * dt;
    if (this.keys.down) p.pY += speed * dt;
    p.pY = Math.max(46, Math.min(this.height - 20 - p.paddleH, p.pY));

    // Smooth AI opponent
    const aiCenter = p.aiY + p.paddleH / 2;
    const diff = p.bY - aiCenter;
    p.aiY += Math.max(-210 * dt, Math.min(210 * dt, diff * 4.5 * dt));
    p.aiY = Math.max(46, Math.min(this.height - 20 - p.paddleH, p.aiY));

    p.bX += p.vx * dt;
    p.bY += p.vy * dt;

    if (p.bY < 48 || p.bY > this.height - 20) {
      p.vy *= -1;
      p.bY = Math.max(48, Math.min(this.height - 20, p.bY));
      this.onBeep(440, 0.03);
    }

    // Player paddle collision (left)
    if (p.bX < 46 && p.bX > 26 && p.bY >= p.pY - 6 && p.bY <= p.pY + p.paddleH + 6 && p.vx < 0) {
      const rel = (p.bY - (p.pY + p.paddleH / 2)) / (p.paddleH / 2);
      p.vx = Math.min(370, Math.abs(p.vx) * 1.05);
      p.vy = rel * 240;
      this.onBeep(740, 0.045);
    }

    // AI paddle collision (right)
    if (p.bX > this.width - 46 && p.bX < this.width - 26 && p.bY >= p.aiY - 6 && p.bY <= p.aiY + p.paddleH + 6 && p.vx > 0) {
      const rel = (p.bY - (p.aiY + p.paddleH / 2)) / (p.paddleH / 2);
      p.vx = -Math.min(370, Math.abs(p.vx) * 1.05);
      p.vy = rel * 220;
      this.onBeep(560, 0.045);
    }

    if (p.bX < 0) {
      p.aiScore++;
      p.bX = 256;
      p.bY = 192;
      p.vx = 215;
      p.vy = (Math.random() - 0.5) * 200;
      this.onBeep(220, 0.12);
    } else if (p.bX > this.width) {
      p.pScore++;
      p.bX = 256;
      p.bY = 192;
      p.vx = -215;
      p.vy = (Math.random() - 0.5) * 200;
      this.onBeep(880, 0.12);
    }
  }

  _updateBreakout(dt) {
    const b = this.brk;
    const speed = 340;
    if (this.keys.left) b.padX -= speed * dt;
    if (this.keys.right) b.padX += speed * dt;
    b.padX = Math.max(18, Math.min(this.width - 18 - b.padW, b.padX));

    b.bX += b.vx * dt;
    b.bY += b.vy * dt;

    if (b.bX < 18 || b.bX > this.width - 18) {
      b.vx *= -1;
      b.bX = Math.max(18, Math.min(this.width - 18, b.bX));
      this.onBeep(440, 0.03);
    }
    if (b.bY < 46) {
      b.vy = Math.abs(b.vy);
      this.onBeep(440, 0.03);
    }

    // Paddle bounce
    if (b.bY > 332 && b.bY < 350 && b.bX >= b.padX - 6 && b.bX <= b.padX + b.padW + 6 && b.vy > 0) {
      const rel = (b.bX - (b.padX + b.padW / 2)) / (b.padW / 2);
      b.vx = rel * 280;
      b.vy = -Math.min(340, Math.abs(b.vy) * 1.03);
      this.onBeep(680, 0.04);
    }

    // Block collisions
    let aliveCount = 0;
    for (const blk of b.blocks) {
      if (!blk.alive) continue;
      aliveCount++;
      if (b.bX > blk.x - 6 && b.bX < blk.x + blk.w + 6 && b.bY > blk.y - 6 && b.bY < blk.y + blk.h + 6) {
        blk.alive = false;
        b.vy *= -1;
        b.score += 100;
        this.onBeep(860 + (b.score % 400), 0.05);
        break;
      }
    }

    if (aliveCount === 0) {
      this._resetBreakout();
      this.onBeep(1046, 0.14);
    } else if (b.bY > this.height + 10) {
      b.bX = 256;
      b.bY = 270;
      b.vx = 180 * (Math.random() > 0.5 ? 1 : -1);
      b.vy = -200;
      this.onBeep(200, 0.12);
    }
  }

  _drawFrame(elapsed) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    // Warm dark CRT phosphor base
    const bg = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.65);
    bg.addColorStop(0, '#141e1c');
    bg.addColorStop(1, '#070b0b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (this.channel === 0) {
      // Cozy idle screensaver visible from across the cabin
      ctx.fillStyle = '#f2a65a';
      ctx.font = '700 22px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CH 00 // CABIN CRT', w / 2, 118);

      // Animated bouncing retro ping-pong ball screensaver
      const bx = 90 + Math.abs(((elapsed * 110) % 660) - 330);
      const by = 170 + Math.sin(elapsed * 3.1) * 52;
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(52, 142, w - 104, 138);
      ctx.fillStyle = '#5eead4';
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(244, 234, 218, 0.78)';
      ctx.font = '500 16px ui-monospace, Menlo, monospace';
      ctx.fillText('CLICK TV TO PLAY MINI-GAMES', w / 2, 326);
    } else if (this.channel === 1) {
      // CH 01: ALPINE TABLE TENNIS
      const p = this.pong;
      ctx.fillStyle = '#182420';
      ctx.fillRect(16, 40, w - 32, h - 54);
      ctx.strokeStyle = 'rgba(244, 201, 93, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 40, w - 32, h - 54);

      // Center net
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(w / 2, 42);
      ctx.lineTo(w / 2, h - 16);
      ctx.stroke();
      ctx.setLineDash([]);

      // Header
      ctx.fillStyle = '#f2a65a';
      ctx.font = '700 17px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('CH 01 · TABLE TENNIS', 20, 28);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#5eead4';
      ctx.fillText(`${p.pScore}  -  ${p.aiScore}`, w - 20, 28);

      // Paddles & Ball
      ctx.fillStyle = '#f4c95d';
      ctx.fillRect(28, p.pY, 12, p.paddleH);
      ctx.fillStyle = '#ff6b6b';
      ctx.fillRect(w - 40, p.aiY, 12, p.paddleH);

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.bX, p.bY, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.channel === 2) {
      // CH 02: UNLIMITED BLOCK WORKS (Fate-themed Breakout)
      const b = this.brk;
      ctx.fillStyle = '#f4a261';
      ctx.font = '700 17px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('CH 02 · UNLIMITED BLOCK WORKS', 20, 28);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e63946';
      ctx.fillText(`SCORE ${b.score}`, w - 20, 28);

      for (const blk of b.blocks) {
        if (!blk.alive) continue;
        ctx.fillStyle = blk.color;
        ctx.fillRect(blk.x, blk.y, blk.w, blk.h);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(blk.x, blk.y, blk.w, 4);
      }

      // Paddle & Ball
      ctx.fillStyle = '#f2d39c';
      ctx.fillRect(b.padX, 340, b.padW, 12);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.bX, b.bY, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp base phosphor frame — authentic curved scanlines, aperture grille, RGB aberration & rolling sync bar are rendered by the 3D GLSL CRT shader
  }
}
