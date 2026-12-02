import { getCountryByCode } from '../shared/countries';
import { getMapById, VOID_CELL } from '../shared/maps';
import { getSkinById } from '../shared/skins';
import {
  ArenaTheme,
  BlastZoneSnapshot,
  GraphicsQuality,
  MapId,
  PickupSnapshot,
  PlayerSnapshot,
  SkinDefinition,
} from '../shared/types';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface Shockwave {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export class ArenaRenderer {
  private particles: Particle[] = Array.from({ length: 360 }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 4,
    color: '#fff',
    alpha: 1,
    life: 0,
    maxLife: 1,
  }));

  private popups: FloatingText[] = Array.from({ length: 28 }, () => ({
    active: false,
    x: 0,
    y: 0,
    text: '',
    color: '#fff',
    life: 0,
    maxLife: 1,
  }));

  private shockwaves: Shockwave[] = Array.from({ length: 18 }, () => ({
    active: false,
    x: 0,
    y: 0,
    radius: 10,
    maxRadius: 120,
    color: '#fff',
    life: 0,
    maxLife: 0.5,
  }));

  private imageCache = new Map<string, HTMLImageElement>();
  private patternCache = new Map<string, CanvasPattern | null>();
  private playerTrailHistory = new Map<string, Array<{ x: number; y: number }>>();

  // Offscreen smooth Marching Squares & cached static backdrop layers
  private territoryCanvas: HTMLCanvasElement | null = null;
  private territoryCtx: CanvasRenderingContext2D | null = null;
  private bgCanvas: HTMLCanvasElement | null = null;
  private bgCtx: CanvasRenderingContext2D | null = null;
  private bgCacheKey = '';
  private badgeCache = new Map<string, { label: string; width: number }>();
  private arenaClipPath: Path2D | null = null;
  private arenaBorderPath: Path2D | null = null;
  private cachedWorldW = 0;
  private cachedWorldH = 0;
  private fullBakePending = true;

  public camX = 1100;
  public camY = 1100;
  public shakeTime = 0;
  public shakeIntensity = 0;
  public hitstopTimer = 0;

  public getTerritoryCanvas(): HTMLCanvasElement | null {
    return this.territoryCanvas;
  }

  public invalidateTerritoryLayer() {
    this.fullBakePending = true;
    this.arenaClipPath = null;
    this.arenaBorderPath = null;
    this.bgCacheKey = '';
  }

  public triggerShake(intensity: number, duration = 0.25) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  public triggerHitstop(duration = 0.045) {
    this.hitstopTimer = Math.max(this.hitstopTimer, duration);
  }

  public spawnBurst(x: number, y: number, color: string, count = 22, speed = 260) {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.35 + Math.random() * 0.85);
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd;
        p.size = 4 + Math.random() * 6;
        p.color = color;
        p.alpha = 1;
        p.maxLife = 0.35 + Math.random() * 0.35;
        p.life = p.maxLife;
        spawned++;
      }
    }
  }

  public spawnPopup(x: number, y: number, text: string, color: string) {
    for (let i = 0; i < this.popups.length; i++) {
      const pop = this.popups[i];
      if (!pop.active) {
        pop.active = true;
        pop.x = x;
        pop.y = y;
        pop.text = text;
        pop.color = color;
        pop.maxLife = 1.2;
        pop.life = pop.maxLife;
        return;
      }
    }
  }

  public spawnShockwave(x: number, y: number, color: string, maxRadius = 110) {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) {
        sw.active = true;
        sw.x = x;
        sw.y = y;
        sw.radius = 16;
        sw.maxRadius = maxRadius;
        sw.color = color;
        sw.maxLife = 0.48;
        sw.life = sw.maxLife;
        return;
      }
    }
  }

  public updateEffects(dt: number) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.alpha = p.life / p.maxLife;
    }

    for (const pop of this.popups) {
      if (!pop.active) continue;
      pop.life -= dt;
      if (pop.life <= 0) {
        pop.active = false;
        continue;
      }
      pop.y -= 42 * dt;
    }

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        continue;
      }
      const prog = 1 - sw.life / sw.maxLife;
      sw.radius = 16 + (sw.maxRadius - 16) * (1 - (1 - prog) * (1 - prog));
    }
  }

  private getMapImage(url?: string): HTMLImageElement | null {
    if (!url || typeof Image === 'undefined') return null;
    let img = this.imageCache.get(url);
    if (!img) {
      img = new Image();
      img.onload = () => {
        this.bgCacheKey = '';
      };
      img.src = url;
      this.imageCache.set(url, img);
    }
    if (img.complete && img.naturalWidth > 0) return img;
    return null;
  }

  private getPattern(ctx: CanvasRenderingContext2D, skin: SkinDefinition): CanvasPattern | null {
    const key = `${skin.id}`;
    if (this.patternCache.has(key)) {
      return this.patternCache.get(key) || null;
    }
    if (typeof document === 'undefined' || skin.pattern === 'solid') {
      this.patternCache.set(key, null);
      return null;
    }

    const tile = document.createElement('canvas');
    tile.width = 24;
    tile.height = 24;
    const tctx = tile.getContext('2d');
    if (!tctx) return null;

    tctx.fillStyle = skin.fill;
    tctx.fillRect(0, 0, 24, 24);
    tctx.fillStyle = 'rgba(255,255,255,0.13)';
    tctx.strokeStyle = 'rgba(255,255,255,0.16)';
    tctx.lineWidth = 1.5;

    if (skin.pattern === 'stripes') {
      tctx.beginPath();
      tctx.moveTo(-4, 24);
      tctx.lineTo(24, -4);
      tctx.moveTo(8, 28);
      tctx.lineTo(28, 8);
      tctx.stroke();
    } else if (skin.pattern === 'dots') {
      tctx.beginPath();
      tctx.arc(6, 6, 2.2, 0, Math.PI * 2);
      tctx.arc(18, 18, 2.2, 0, Math.PI * 2);
      tctx.fill();
    } else if (skin.pattern === 'grid') {
      tctx.strokeRect(0.5, 0.5, 23, 23);
    } else if (skin.pattern === 'checker') {
      tctx.fillRect(0, 0, 12, 12);
      tctx.fillRect(12, 12, 12, 12);
    } else if (skin.pattern === 'chevrons') {
      tctx.beginPath();
      tctx.moveTo(0, 14);
      tctx.lineTo(12, 4);
      tctx.lineTo(24, 14);
      tctx.stroke();
    } else if (skin.pattern === 'hex') {
      tctx.beginPath();
      tctx.arc(12, 12, 5, 0, Math.PI * 2);
      tctx.stroke();
    }

    const pat = ctx.createPattern(tile, 'repeat');
    this.patternCache.set(key, pat);
    return pat;
  }

  private ensureTerritoryCanvas(worldW: number, worldH: number) {
    if (typeof document === 'undefined') return;
    if (!this.territoryCanvas || this.cachedWorldW !== worldW || this.cachedWorldH !== worldH) {
      this.territoryCanvas = document.createElement('canvas');
      this.territoryCanvas.width = worldW;
      this.territoryCanvas.height = worldH;
      this.territoryCtx = this.territoryCanvas.getContext('2d');
      this.bgCanvas = document.createElement('canvas');
      this.bgCanvas.width = worldW;
      this.bgCanvas.height = worldH;
      this.bgCtx = this.bgCanvas.getContext('2d');
      this.bgCacheKey = '';
      this.cachedWorldW = worldW;
      this.cachedWorldH = worldH;
      this.fullBakePending = true;
      this.arenaClipPath = null;
      this.arenaBorderPath = null;
    }
  }

  private ensureBgBaked(
    worldW: number,
    worldH: number,
    gridW: number,
    gridH: number,
    cellSize: number,
    mapId: MapId,
    isDark: boolean
  ) {
    if (!this.bgCanvas || !this.bgCtx) return;
    const mapDef = getMapById(mapId);
    const mapPhoto = this.getMapImage(mapDef.photoUrl);
    const key = `${worldW}x${worldH}_${mapId}_${isDark ? 'd' : 'l'}_${mapPhoto ? 'p' : 'n'}`;
    if (this.bgCacheKey === key) return;
    this.bgCacheKey = key;

    const bctx = this.bgCtx;
    bctx.clearRect(0, 0, worldW, worldH);
    if (mapPhoto) {
      bctx.drawImage(mapPhoto, 0, 0, worldW, worldH);
      bctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.25)' : 'rgba(255, 255, 255, 0.12)';
      bctx.fillRect(0, 0, worldW, worldH);
    } else {
      bctx.fillStyle = isDark ? mapDef.baseBgDark : mapDef.baseBgLight;
      bctx.fillRect(0, 0, worldW, worldH);
    }

    const gridStep = 2;
    bctx.strokeStyle = isDark ? mapDef.gridColorDark : mapDef.gridColorLight;
    bctx.lineWidth = 1;
    bctx.beginPath();
    for (let gx = 0; gx <= gridW; gx += gridStep) {
      const px = gx * cellSize;
      bctx.moveTo(px, 0);
      bctx.lineTo(px, worldH);
    }
    for (let gy = 0; gy <= gridH; gy += gridStep) {
      const py = gy * cellSize;
      bctx.moveTo(0, py);
      bctx.lineTo(worldW, py);
    }
    bctx.stroke();
  }

  private buildMarchingMaskPaths(
    territory: Int16Array,
    gridW: number,
    minGx: number,
    maxGx: number,
    minGy: number,
    maxGy: number,
    cellSize: number,
    predicate: (val: number) => boolean
  ): { fillPath: Path2D; edgePath: Path2D } {
    const fillPath = new Path2D();
    const edgePath = new Path2D();

    for (let gy = minGy; gy <= maxGy; gy++) {
      const y0 = (gy + 0.5) * cellSize;
      const y1 = y0 + cellSize;
      const ym = y0 + cellSize * 0.5;
      const r0 = gy * gridW;
      const r1 = (gy + 1) * gridW;

      for (let gx = minGx; gx <= maxGx; gx++) {
        const tl = predicate(territory[r0 + gx]) ? 8 : 0;
        const tr = predicate(territory[r0 + gx + 1]) ? 4 : 0;
        const br = predicate(territory[r1 + gx + 1]) ? 2 : 0;
        const bl = predicate(territory[r1 + gx]) ? 1 : 0;
        const mask = tl | tr | br | bl;
        if (mask === 0) continue;

        const x0 = (gx + 0.5) * cellSize;
        const x1 = x0 + cellSize;
        const xm = x0 + cellSize * 0.5;

        if (mask === 15) {
          fillPath.rect(x0, y0, cellSize + 0.35, cellSize + 0.35);
          continue;
        }

        switch (mask) {
          case 1:
            fillPath.moveTo(x0, ym);
            fillPath.lineTo(xm, y1);
            fillPath.lineTo(x0, y1);
            fillPath.closePath();
            edgePath.moveTo(x0, ym);
            edgePath.lineTo(xm, y1);
            break;
          case 2:
            fillPath.moveTo(xm, y1);
            fillPath.lineTo(x1, ym);
            fillPath.lineTo(x1, y1);
            fillPath.closePath();
            edgePath.moveTo(xm, y1);
            edgePath.lineTo(x1, ym);
            break;
          case 3:
            fillPath.moveTo(x0, ym);
            fillPath.lineTo(x1, ym);
            fillPath.lineTo(x1, y1);
            fillPath.lineTo(x0, y1);
            fillPath.closePath();
            edgePath.moveTo(x0, ym);
            edgePath.lineTo(x1, ym);
            break;
          case 4:
            fillPath.moveTo(xm, y0);
            fillPath.lineTo(x1, y0);
            fillPath.lineTo(x1, ym);
            fillPath.closePath();
            edgePath.moveTo(xm, y0);
            edgePath.lineTo(x1, ym);
            break;
          case 5:
            fillPath.moveTo(x0, ym);
            fillPath.lineTo(xm, y0);
            fillPath.lineTo(x1, y0);
            fillPath.lineTo(x1, ym);
            fillPath.lineTo(xm, y1);
            fillPath.lineTo(x0, y1);
            fillPath.closePath();
            edgePath.moveTo(x0, ym);
            edgePath.lineTo(xm, y0);
            edgePath.moveTo(x1, ym);
            edgePath.lineTo(xm, y1);
            break;
          case 6:
            fillPath.moveTo(xm, y0);
            fillPath.lineTo(x1, y0);
            fillPath.lineTo(x1, y1);
            fillPath.lineTo(xm, y1);
            fillPath.closePath();
            edgePath.moveTo(xm, y0);
            edgePath.lineTo(xm, y1);
            break;
          case 7:
            fillPath.moveTo(xm, y0);
            fillPath.lineTo(x1, y0);
            fillPath.lineTo(x1, y1);
            fillPath.lineTo(x0, y1);
            fillPath.lineTo(x0, ym);
            fillPath.closePath();
            edgePath.moveTo(x0, ym);
            edgePath.lineTo(xm, y0);
            break;
          case 8:
            fillPath.moveTo(x0, y0);
            fillPath.lineTo(xm, y0);
            fillPath.lineTo(x0, ym);
            fillPath.closePath();
            edgePath.moveTo(xm, y0);
            edgePath.lineTo(x0, ym);
            break;
          case 9:
            fillPath.moveTo(x0, y0);
            fillPath.lineTo(xm, y0);
            fillPath.lineTo(xm, y1);
            fillPath.lineTo(x0, y1);
            fillPath.closePath();
            edgePath.moveTo(xm, y0);
            edgePath.lineTo(xm, y1);
            break;
          case 10:
            fillPath.moveTo(x0, y0);
            fillPath.lineTo(xm, y0);
            fillPath.lineTo(x1, ym);
            fillPath.lineTo(x1, y1);
            fillPath.lineTo(xm, y1);
            fillPath.lineTo(x0, ym);
            fillPath.closePath();
            edgePath.moveTo(xm, y0);
            edgePath.lineTo(x1, ym);
            edgePath.moveTo(x0, ym);
            edgePath.lineTo(xm, y1);
            break;
          case 11:
            fillPath.moveTo(x0, y0);
            fillPath.lineTo(xm, y0);
            fillPath.lineTo(x1, ym);
            fillPath.lineTo(x1, y1);
            fillPath.lineTo(x0, y1);
            fillPath.closePath();
            edgePath.moveTo(xm, y0);
            edgePath.lineTo(x1, ym);
            break;
          case 12:
            fillPath.moveTo(x0, y0);
            fillPath.lineTo(x1, y0);
            fillPath.lineTo(x1, ym);
            fillPath.lineTo(x0, ym);
            fillPath.closePath();
            edgePath.moveTo(x0, ym);
            edgePath.lineTo(x1, ym);
            break;
          case 13:
            fillPath.moveTo(x0, y0);
            fillPath.lineTo(x1, y0);
            fillPath.lineTo(x1, ym);
            fillPath.lineTo(xm, y1);
            fillPath.lineTo(x0, y1);
            fillPath.closePath();
            edgePath.moveTo(x1, ym);
            edgePath.lineTo(xm, y1);
            break;
          case 14:
            fillPath.moveTo(x0, y0);
            fillPath.lineTo(x1, y0);
            fillPath.lineTo(x1, y1);
            fillPath.lineTo(xm, y1);
            fillPath.lineTo(x0, ym);
            fillPath.closePath();
            edgePath.moveTo(x0, ym);
            edgePath.lineTo(xm, y1);
            break;
        }
      }
    }

    return { fillPath, edgePath };
  }

  public updateTerritoryRegion(
    territory: Int16Array,
    gridW: number,
    gridH: number,
    cellSize: number,
    players: PlayerSnapshot[],
    mapId: MapId,
    quality: GraphicsQuality,
    dirtyDeltas?: number[]
  ) {
    const worldW = gridW * cellSize;
    const worldH = gridH * cellSize;
    this.ensureTerritoryCanvas(worldW, worldH);
    const tctx = this.territoryCtx;
    if (!tctx) return;

    if (!this.arenaClipPath || !this.arenaBorderPath) {
      const shapePaths = this.buildMarchingMaskPaths(
        territory,
        gridW,
        0,
        gridW - 2,
        0,
        gridH - 2,
        cellSize,
        (v) => v !== VOID_CELL
      );
      this.arenaClipPath = shapePaths.fillPath;
      this.arenaBorderPath = shapePaths.edgePath;
    }

    let minGx = 0;
    let maxGx = gridW - 2;
    let minGy = 0;
    let maxGy = gridH - 2;

    if (!this.fullBakePending) {
      if (!dirtyDeltas || dirtyDeltas.length === 0) return;
      minGx = gridW - 2;
      maxGx = 0;
      minGy = gridH - 2;
      maxGy = 0;
      for (let i = 0; i < dirtyDeltas.length; i += 2) {
        const idx = dirtyDeltas[i];
        const gx = idx % gridW;
        const gy = (idx - gx) / gridW;
        if (gx - 2 < minGx) minGx = Math.max(0, gx - 2);
        if (gx + 1 > maxGx) maxGx = Math.min(gridW - 2, gx + 1);
        if (gy - 2 < minGy) minGy = Math.max(0, gy - 2);
        if (gy + 1 > maxGy) maxGy = Math.min(gridH - 2, gy + 1);
      }
      if (minGx > maxGx || minGy > maxGy) return;
    } else {
      this.fullBakePending = false;
    }

    const clearX = minGx === 0 ? 0 : (minGx + 0.5) * cellSize;
    const clearY = minGy === 0 ? 0 : (minGy + 0.5) * cellSize;
    const clearMaxX = maxGx === gridW - 2 ? worldW : (maxGx + 1.5) * cellSize;
    const clearMaxY = maxGy === gridH - 2 ? worldH : (maxGy + 1.5) * cellSize;
    tctx.clearRect(clearX, clearY, clearMaxX - clearX, clearMaxY - clearY);

    tctx.save();
    tctx.beginPath();
    tctx.rect(clearX, clearY, clearMaxX - clearX, clearMaxY - clearY);
    tctx.clip();

    const ownersInRegion = new Set<number>();
    for (let gy = minGy; gy <= maxGy + 1; gy++) {
      const row = gy * gridW;
      for (let gx = minGx; gx <= maxGx + 1; gx++) {
        const val = territory[row + gx];
        if (val > 0) ownersInRegion.add(val);
      }
    }

    const skinByNum = new Map<number, SkinDefinition>();
    for (const p of players) {
      skinByNum.set(p.numId, getSkinById(p.skinId));
    }

    const mapDef = getMapById(mapId);

    for (const owner of ownersInRegion) {
      const skin = skinByNum.get(owner);
      if (!skin) continue;

      const { fillPath, edgePath } = this.buildMarchingMaskPaths(
        territory,
        gridW,
        minGx,
        maxGx,
        minGy,
        maxGy,
        cellSize,
        (v) => v === owner
      );

      if (quality === 'high') {
        tctx.save();
        tctx.translate(0, 4);
        tctx.fillStyle = skin.lip;
        tctx.globalAlpha = 0.52;
        tctx.fill(fillPath);
        tctx.restore();
      }

      const fillStyle = (quality === 'high' ? this.getPattern(tctx, skin) : null) || skin.fill;
      tctx.save();
      tctx.globalAlpha = mapDef.photoUrl ? 0.86 : 0.94;
      tctx.fillStyle = fillStyle;
      tctx.fill(fillPath);
      tctx.restore();

      tctx.save();
      tctx.strokeStyle = skin.lip;
      tctx.lineWidth = 2.6;
      tctx.lineCap = 'round';
      tctx.lineJoin = 'round';
      tctx.stroke(edgePath);
      tctx.restore();
    }

    tctx.restore();
  }

  private updatePlayerHistory(players: PlayerSnapshot[]) {
    const aliveIds = new Set<string>();
    for (const p of players) {
      if (!p.alive) {
        this.playerTrailHistory.delete(p.id);
        continue;
      }
      aliveIds.add(p.id);
      let hist = this.playerTrailHistory.get(p.id);
      if (!hist) {
        hist = [{ x: p.x, y: p.y }];
        this.playerTrailHistory.set(p.id, hist);
      } else {
        const head = hist[hist.length - 1];
        const d = Math.hypot(p.x - head.x, p.y - head.y);
        if (d >= 4) {
          hist.push({ x: p.x, y: p.y });
          if (hist.length > 220) {
            hist.shift();
          }
        }
      }
    }
    for (const id of this.playerTrailHistory.keys()) {
      if (!aliveIds.has(id)) {
        this.playerTrailHistory.delete(id);
      }
    }
  }

  private sampleHistoryAtDistance(
    hist: Array<{ x: number; y: number }>,
    targetDist: number
  ): { x: number; y: number } | null {
    if (hist.length === 0) return null;
    let accum = 0;
    for (let i = hist.length - 1; i > 0; i--) {
      const a = hist[i];
      const b = hist[i - 1];
      const seg = Math.hypot(b.x - a.x, b.y - a.y);
      if (accum + seg >= targetDist) {
        const remain = targetDist - accum;
        const t = seg > 0.001 ? remain / seg : 0;
        return {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
        };
      }
      accum += seg;
    }
    return hist[0];
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    territory: Int16Array,
    gridW: number,
    gridH: number,
    cellSize: number,
    players: PlayerSnapshot[],
    blastZones: BlastZoneSnapshot[],
    pickups: PickupSnapshot[],
    targetCamX: number,
    targetCamY: number,
    theme: ArenaTheme,
    mapId: MapId,
    quality: GraphicsQuality,
    shakeEnabled: boolean,
    dt: number,
    localPlayerId?: string
  ) {
    const worldW = gridW * cellSize;
    const worldH = gridH * cellSize;
    const mapDef = getMapById(mapId);

    this.updatePlayerHistory(players);
    if (this.fullBakePending) {
      this.updateTerritoryRegion(territory, gridW, gridH, cellSize, players, mapId, quality);
    }

    const camLerp = 1 - Math.exp(-10 * dt);
    this.camX += (targetCamX - this.camX) * camLerp;
    this.camY += (targetCamY - this.camY) * camLerp;

    const minDim = Math.min(width, height);
    const zoom = Math.max(0.68, Math.min(1.12, minDim / 780));

    let sx = 0;
    let sy = 0;
    if (shakeEnabled && this.shakeTime > 0) {
      sx = (Math.random() * 2 - 1) * this.shakeIntensity;
      sy = (Math.random() * 2 - 1) * this.shakeIntensity;
    }

    const isDark = theme === 'dark' || Boolean(mapDef.isDarkDefault);

    // Outer void background outside arena shape
    ctx.fillStyle = isDark ? '#050811' : '#CBD5E1';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(width / 2 + sx, height / 2 + sy);
    ctx.scale(zoom, zoom);
    ctx.translate(-this.camX, -this.camY);

    // Clip playable arena shape (Circle, Hexagon, Diamond, Stadium, Star, Random, Square)
    ctx.save();
    if (this.arenaClipPath) {
      ctx.clip(this.arenaClipPath);
    }

    // Compute visible world rectangle so we only blit pixels actually inside the camera viewport
    const halfViewW = width / (2 * zoom) + 80;
    const halfViewH = height / (2 * zoom) + 80;
    const visX = Math.max(0, Math.floor(this.camX - halfViewW));
    const visY = Math.max(0, Math.floor(this.camY - halfViewH));
    const visMaxX = Math.min(worldW, Math.ceil(this.camX + halfViewW));
    const visMaxY = Math.min(worldH, Math.ceil(this.camY + halfViewH));
    const visW = Math.max(1, visMaxX - visX);
    const visH = Math.max(1, visMaxY - visY);

    // 1. Pre-baked Map Background + Gridlines
    this.ensureBgBaked(worldW, worldH, gridW, gridH, cellSize, mapId, isDark);
    if (this.bgCanvas && visMaxX > visX && visMaxY > visY) {
      ctx.drawImage(this.bgCanvas, visX, visY, visW, visH, visX, visY, visW, visH);
    } else {
      ctx.fillStyle = isDark ? mapDef.baseBgDark : mapDef.baseBgLight;
      ctx.fillRect(visX, visY, visW, visH);
    }

    // 2. Volatile Blast Zones (Claimable Explosive Sections)
    const pulse = (Math.sin(performance.now() * 0.005) + 1) * 0.5;
    for (const bz of blastZones) {
      ctx.save();
      ctx.translate(bz.x, bz.y);
      ctx.fillStyle = `rgba(249, 115, 22, ${0.14 + pulse * 0.12})`;
      ctx.beginPath();
      ctx.arc(0, 0, bz.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, bz.radius + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();

      // Inner bomb/blast core icon
      ctx.setLineDash([]);
      ctx.fillStyle = '#EA580C';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Smooth Marching-Squares Territory Layer (visible camera slice only)
    if (this.territoryCanvas && visMaxX > visX && visMaxY > visY) {
      ctx.drawImage(this.territoryCanvas, visX, visY, visW, visH, visX, visY, visW, visH);
    }

    // 4. Map Pickups (Overdrive / Shield)
    for (const pk of pickups) {
      ctx.save();
      ctx.translate(pk.x, pk.y);
      const bob = Math.sin(performance.now() * 0.006 + pk.x) * 3;
      ctx.translate(0, bob);
      const isOverdrive = pk.kind === 'overdrive';
      ctx.fillStyle = isOverdrive ? 'rgba(245, 158, 11, 0.25)' : 'rgba(56, 189, 248, 0.25)';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isOverdrive ? '#F59E0B' : '#0EA5E9';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      if (isOverdrive) {
        ctx.beginPath();
        ctx.moveTo(2, -6);
        ctx.lineTo(-4, 1);
        ctx.lineTo(1, 1);
        ctx.lineTo(-2, 6);
        ctx.lineTo(4, -1);
        ctx.lineTo(-1, -1);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore(); // end arena shape clip

    // Crisp smooth boundary wall around exact arena shape
    if (this.arenaBorderPath) {
      ctx.save();
      ctx.strokeStyle = mapDef.borderColor;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(this.arenaBorderPath);
      ctx.restore();
    }

    // 5. Shockwaves
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      const alpha = sw.life / sw.maxLife;
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.72;
      ctx.lineWidth = 5 * alpha + 1.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Smooth Curved Player Trails
    for (const p of players) {
      if (!p.alive || p.trail.length === 0) continue;
      const skin = getSkinById(p.skinId);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.strokeStyle = p.hasShield ? 'rgba(56, 189, 248, 0.75)' : skin.trail;
      ctx.lineWidth = p.powerActive > 0 && p.powerId === 'magnet_claim' ? 22 : 14;
      ctx.beginPath();
      ctx.moveTo(p.trail[0].x, p.trail[0].y);
      for (let i = 1; i < p.trail.length; i++) {
        ctx.lineTo(p.trail[i].x, p.trail[i].y);
      }
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      ctx.strokeStyle = p.hasShield ? '#FFFFFF' : skin.accent;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
    }

    // 7. Killed Opponents' Color Trophies Following Behind Each Player
    for (const p of players) {
      if (!p.alive || !p.capturedTrophies || p.capturedTrophies.length === 0) continue;
      const hist = this.playerTrailHistory.get(p.id);
      if (!hist || hist.length < 2) continue;

      const count = p.capturedTrophies.length;
      const points: Array<{ x: number; y: number; skin: SkinDefinition }> = [];
      for (let i = 0; i < count; i++) {
        const pt = this.sampleHistoryAtDistance(hist, 28 + i * 20);
        if (pt) {
          points.push({ x: pt.x, y: pt.y, skin: getSkinById(p.capturedTrophies[count - 1 - i]) });
        }
      }

      if (points.length > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        for (const pt of points) {
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
        ctx.restore();

        for (let i = points.length - 1; i >= 0; i--) {
          const item = points[i];
          ctx.save();
          ctx.translate(item.x, item.y);
          ctx.fillStyle = item.skin.lip;
          ctx.beginPath();
          ctx.arc(0, 2.5, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = item.skin.fill;
          ctx.beginPath();
          ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = item.skin.accent;
          ctx.beginPath();
          ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // 8. Player Heads & Active Power Auras
    for (const p of players) {
      if (!p.alive) continue;
      const skin = getSkinById(p.skinId);
      const isLocal = p.id === localPlayerId;

      if ((p.isBoosting || p.powerActive > 0) && quality === 'high' && Math.random() < 0.7) {
        this.spawnBurst(
          p.x - Math.cos(p.angle) * 14,
          p.y - Math.sin(p.angle) * 14,
          p.powerActive > 0 ? skin.fill : skin.accent,
          1,
          100
        );
      }

      ctx.save();
      ctx.translate(p.x, p.y);

      // Active Power / Shield / Slow Auras
      if (p.hasShield) {
        ctx.save();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (p.powerActive > 0) {
        ctx.save();
        ctx.strokeStyle = skin.accent;
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(0, 0, 25 + pulse * 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (p.slowedTimer > 0) {
        ctx.save();
        ctx.strokeStyle = '#7DD3FC';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 23, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (p.spawnShield > 0) {
        ctx.save();
        ctx.strokeStyle = skin.accent;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.beginPath();
      ctx.roundRect(-13, -10, 26, 26, 7);
      ctx.fill();

      ctx.save();
      ctx.rotate(p.angle);
      if (p.isBoosting || (p.powerActive > 0 && p.powerId === 'turbo_dash')) {
        ctx.scale(1.2, 0.86);
      }

      ctx.fillStyle = skin.lip;
      ctx.beginPath();
      ctx.roundRect(-13, -12, 26, 26, 7);
      ctx.fill();

      ctx.fillStyle = skin.head;
      ctx.beginPath();
      ctx.roundRect(-13, -14, 26, 26, 7);
      ctx.fill();

      ctx.strokeStyle = isLocal ? '#FFFFFF' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = isLocal ? 2.2 : 1.2;
      ctx.stroke();

      this.drawSkinEmblem(ctx, skin);
      ctx.restore();

      ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const cacheKey = `${p.countryCode || ''}_${p.name}`;
      let badge = this.badgeCache.get(cacheKey);
      if (!badge) {
        const flag = p.countryCode ? getCountryByCode(p.countryCode).flag : '';
        const label = flag ? `${flag} ${p.name}` : p.name;
        badge = { label, width: ctx.measureText(label).width };
        if (this.badgeCache.size > 120) this.badgeCache.clear();
        this.badgeCache.set(cacheKey, badge);
      }
      ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.82)' : 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.roundRect(-badge.width / 2 - 6, -37, badge.width + 12, 18, 5);
      ctx.fill();

      ctx.fillStyle = isDark ? '#F8FAFC' : '#0F172A';
      ctx.fillText(badge.label, 0, -22);

      ctx.restore();
    }

    // 9. Particles
    for (const pt of this.particles) {
      if (!pt.active) continue;
      ctx.save();
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      ctx.restore();
    }

    // 10. Floating Popups
    for (const pop of this.popups) {
      if (!pop.active) continue;
      const alpha = Math.min(1, pop.life / (pop.maxLife * 0.4));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 16px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = isDark ? '#0F172A' : '#FFFFFF';
      ctx.lineWidth = 4;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawSkinEmblem(ctx: CanvasRenderingContext2D, skin: SkinDefinition) {
    ctx.fillStyle = skin.accent;
    ctx.strokeStyle = skin.accent;
    ctx.lineWidth = 1.8;

    switch (skin.emblem) {
      case 'crown':
        ctx.beginPath();
        ctx.moveTo(-5, -6);
        ctx.lineTo(3, -6);
        ctx.lineTo(6, 0);
        ctx.lineTo(3, 6);
        ctx.lineTo(-5, 6);
        ctx.lineTo(-2, 0);
        ctx.closePath();
        ctx.fill();
        break;
      case 'visor':
        ctx.beginPath();
        ctx.roundRect(2, -8, 7, 16, 3);
        ctx.fill();
        break;
      case 'fangs':
        ctx.beginPath();
        ctx.moveTo(3, -6);
        ctx.lineTo(9, -3);
        ctx.lineTo(3, -1);
        ctx.moveTo(3, 1);
        ctx.lineTo(9, 3);
        ctx.lineTo(3, 6);
        ctx.fill();
        break;
      case 'bolt':
        ctx.beginPath();
        ctx.moveTo(-4, 2);
        ctx.lineTo(1, -6);
        ctx.lineTo(1, -1);
        ctx.lineTo(7, -2);
        ctx.lineTo(0, 6);
        ctx.lineTo(0, 1);
        ctx.closePath();
        ctx.fill();
        break;
      case 'prism':
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(0, -7);
        ctx.lineTo(-6, 0);
        ctx.lineTo(0, 7);
        ctx.closePath();
        ctx.fill();
        break;
      case 'fox':
        ctx.beginPath();
        ctx.moveTo(-4, -9);
        ctx.lineTo(4, -5);
        ctx.lineTo(-4, -3);
        ctx.moveTo(-4, 9);
        ctx.lineTo(4, 5);
        ctx.lineTo(-4, 3);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(6, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'astro':
        ctx.beginPath();
        ctx.arc(2, 0, 6, -Math.PI / 2, Math.PI / 2);
        ctx.fill();
        break;
      case 'ninja':
        ctx.fillRect(-2, -11, 5, 22);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(5, -4, 1.8, 0, Math.PI * 2);
        ctx.arc(5, 4, 1.8, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'sakura':
        for (let i = 0; i < 5; i++) {
          const a = (i * Math.PI * 2) / 5;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 4, Math.sin(a) * 4, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'pixel':
        ctx.fillRect(2, -6, 4, 4);
        ctx.fillRect(2, 2, 4, 4);
        break;
      case 'knight':
        ctx.fillRect(2, -8, 4, 16);
        ctx.fillRect(-3, -2, 11, 4);
        break;
      case 'oni':
        ctx.beginPath();
        ctx.moveTo(2, -6);
        ctx.lineTo(9, -10);
        ctx.lineTo(5, -3);
        ctx.moveTo(2, 6);
        ctx.lineTo(9, 10);
        ctx.lineTo(5, 3);
        ctx.fill();
        break;
      case 'frost':
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.lineTo(6, 0);
        ctx.moveTo(0, -6);
        ctx.lineTo(0, 6);
        ctx.moveTo(-4, -4);
        ctx.lineTo(4, 4);
        ctx.moveTo(-4, 4);
        ctx.lineTo(4, -4);
        ctx.stroke();
        break;
      case 'phantom':
      default:
        ctx.beginPath();
        ctx.arc(4, -4, 2.3, 0, Math.PI * 2);
        ctx.arc(4, 4, 2.3, 0, Math.PI * 2);
        ctx.fill();
        break;
    }
  }
}
