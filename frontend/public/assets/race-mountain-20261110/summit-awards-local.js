// 山体版颁奖只绘制舞台与揭晓动效，名单由比赛的结算结果传入。
const width = 1280;
const height = 1152;
const cupX = 338;
const cupBaseY = 683;
const cupScale = .8;
const cupLight = [cupX, cupBaseY - (555 - 203) * cupScale];
const panelX = 620;
const panelRight = 1190;
const gold = "#fbd897";
const silver = "#cfebff";
const font = '"Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const clamp = value => Math.max(0, Math.min(1, value));
const easeOut = value => 1 - (1 - clamp(value)) ** 3;

function glow(ctx, x, y, radius, center, edge) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, center);
  light.addColorStop(1, edge);
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function line(ctx, x1, y1, x2, y2, color, thickness = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function diamond(ctx, x, y, radius, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x + radius * .68, y);
  ctx.lineTo(x, y + radius);
  ctx.lineTo(x - radius * .68, y);
  ctx.closePath();
  ctx.fill();
}

// 主视觉保留蓝色底景，灯光聚焦到奖杯和名单，留出可以远读的暗部。
function drawStage(ctx) {
  const wash = ctx.createLinearGradient(0, 0, width, height);
  wash.addColorStop(0, "#030f3380");
  wash.addColorStop(.52, "#041443b3");
  wash.addColorStop(1, "#04132bb8");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, width, height);
  glow(ctx, cupX, 509, 440, "#6097f152", "#284da100");
  glow(ctx, cupX, 471, 272, "#ffc76e36", "#ffb75900");

  ctx.save();
  ctx.translate(cupX, 520);
  ctx.scale(.56, 1.12);
  glow(ctx, 0, 0, 310, "#ffda8d43", "#ffdc8700");
  ctx.restore();

  ctx.save();
  ctx.translate(283, 737);
  ctx.scale(1, .24);
  glow(ctx, 0, 0, 265, "#95c6fa4f", "#305d9e00");
  ctx.restore();
  ctx.save();
  ctx.translate(cupX, 688);
  ctx.scale(1, .172);
  const platform = ctx.createRadialGradient(0, 0, 16, 0, 0, 223);
  platform.addColorStop(0, "#3d6891ae");
  platform.addColorStop(.78, "#163765bf");
  platform.addColorStop(1, "#0c2047e6");
  ctx.fillStyle = platform;
  ctx.strokeStyle = "#b6d9f08a";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 218, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "#e6bf7486";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 163, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.translate(cupX, 684);
  ctx.scale(1, .19);
  glow(ctx, 0, 0, 114, "#051b44b3", "#051b4400");
  ctx.restore();
}

function drawTitle(ctx, time) {
  const reveal = easeOut((time - .28) / .85);
  if (!reveal) return;
  ctx.save();
  ctx.globalAlpha *= reveal;
  ctx.translate(640, 171 + 17 * (1 - reveal));
  const foil = ctx.createLinearGradient(0, -79, 0, 4);
  foil.addColorStop(0, "#fff9e5");
  foil.addColorStop(.57, "#ffe2a3");
  foil.addColorStop(1, "#d49a49");
  ctx.font = `900 86px ${font}`;
  ctx.textAlign = "center";
  ctx.fillStyle = foil;
  ctx.shadowColor = "#edb86172";
  ctx.shadowBlur = 30;
  ctx.fillText("颁奖时刻", 0, 0);
  ctx.shadowBlur = 0;
  const rule = ctx.createLinearGradient(-496, 0, 496, 0);
  rule.addColorStop(0, "#d6ac6700");
  rule.addColorStop(.28, "#ebc686b0");
  rule.addColorStop(.72, "#ebc686b0");
  rule.addColorStop(1, "#d6ac6700");
  line(ctx, -496, -27, -210, -27, rule);
  line(ctx, 210, -27, 496, -27, rule);
  diamond(ctx, -215, -27, 6, gold);
  diamond(ctx, 215, -27, 6, gold);
  ctx.restore();
}

// 流光从原金属杯正面的高光飞向奖项，尾巴跟随同一条曲线渐隐。
function drawRibbon(ctx, time, launch, targetY, color) {
  const age = (time - launch) / .8;
  if (age < 0 || age > 1.4) return;
  const head = easeOut(age);
  const tail = easeOut(age - .54);
  const curve = t => {
    const u = 1 - t;
    return [
      u ** 3 * cupLight[0] + 3 * u * u * t * 431 + 3 * u * t * t * 504 + t ** 3 * panelX,
      u ** 3 * cupLight[1] + 3 * u * u * t * (cupLight[1] - 93) + 3 * u * t * t * (targetY + 74) + t ** 3 * targetY,
    ];
  };
  const [hx, hy] = curve(head);
  const [tx, ty] = curve(tail);
  if (Math.hypot(hx - tx, hy - ty) < 1) return;
  const beam = ctx.createLinearGradient(tx, ty, hx, hy);
  beam.addColorStop(0, color + "00");
  beam.addColorStop(.6, color + "b6");
  beam.addColorStop(1, "#fff8e9");
  ctx.save();
  ctx.globalAlpha *= 1 - clamp((age - 1) / .4);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  for (let step = 1; step <= 24; step++) {
    ctx.lineTo(...curve(tail + (head - tail) * step / 24));
  }
  ctx.shadowColor = color;
  ctx.shadowBlur = 24;
  ctx.strokeStyle = beam;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.9;
  ctx.stroke();
  glow(ctx, hx, hy, 31, color + "cc", color + "00");
  diamond(ctx, hx, hy, 7, "#fff8e9");
  ctx.restore();
}

// 每档奖项用一组名单呈现。队名过长时自动收字，奖项标签与名单保持层级。
function drawTier(ctx, time, teams, {label, headingY, rowHeight, arrival, color, size}) {
  const reveal = easeOut((time - arrival) / .62);
  if (!reveal) return;
  ctx.save();
  ctx.globalAlpha *= reveal;
  const rule = ctx.createLinearGradient(panelX, 0, panelRight, 0);
  rule.addColorStop(0, color + "df");
  rule.addColorStop(1, color + "04");
  diamond(ctx, panelX, headingY - 9, 8, color);
  ctx.fillStyle = color;
  ctx.font = `700 31px ${font}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(label, panelX + 24, headingY - 9);
  line(ctx, panelX + 196, headingY - 9, panelRight, headingY - 9, rule);

  for (const [index, team] of teams.entries()) {
    const show = easeOut((time - arrival - .18 - index * .18) / .66);
    if (!show) continue;
    const top = headingY + 23 + rowHeight * index;
    const center = top + rowHeight / 2;
    ctx.save();
    ctx.globalAlpha *= show;
    ctx.translate(24 * (1 - show), 0);
    const shelf = ctx.createLinearGradient(panelX, 0, panelRight, 0);
    shelf.addColorStop(0, "#122b53e0");
    shelf.addColorStop(.63, "#0c1f43b8");
    shelf.addColorStop(1, "#081b3700");
    ctx.fillStyle = shelf;
    ctx.fillRect(panelX, top, panelRight - panelX, rowHeight - 9);
    line(ctx, panelX, top + rowHeight - 9, panelRight, top + rowHeight - 9, "#cadcf14d");
    ctx.beginPath();
    ctx.arc(panelX + 27, center - 4, 12, 0, Math.PI * 2);
    ctx.strokeStyle = color + "b8";
    ctx.lineWidth = 1.25;
    ctx.stroke();
    diamond(ctx, panelX + 27, center - 4, 5, color);
    ctx.font = `700 ${size}px ${font}`;
    ctx.fillStyle = "#f8fbff";
    ctx.fillText(team.name, panelX + 58, center - 3, panelRight - panelX - 70);
    ctx.restore();
  }
  ctx.restore();
}

// 只把原图的亮部转成透明光层，原来的黑底在半透明舞台上也不会显形。
function extractTrophyGlow(poster) {
  const layer = Object.assign(document.createElement("canvas"), {width: poster.width, height: poster.height});
  const ctx = layer.getContext("2d");
  ctx.drawImage(poster, 0, 0);
  const pixels = ctx.getImageData(0, 0, layer.width, layer.height);
  const data = pixels.data;
  for (let offset = 0; offset < data.length; offset += 4) {
    const light = Math.max(data[offset], data[offset + 1], data[offset + 2]);
    if (light <= 5) {
      data[offset + 3] = 0;
      continue;
    }
    const normalize = 255 / light;
    data[offset] *= normalize;
    data[offset + 1] *= normalize;
    data[offset + 2] *= normalize;
    data[offset + 3] = (light - 5) * 255 / 250;
  }
  ctx.putImageData(pixels, 0, 0);
  return layer;
}

export class SummitAwardStage {
  constructor({awardsPoster, originalHost}) {
    this.trophy = awardsPoster;
    this.trophyGlow = extractTrophyGlow(awardsPoster);
    this.host = originalHost;
    // 原素材为黑底。杯身和底座保留实色，杯耳及周围光晕用滤色融入舞台。
    this.cupBody = new Path2D(
      "M245 85 C316 81 482 81 553 85 L548 97 " +
      "C542 167 527 234 496 269 C474 295 446 317 426 334 " +
      "C408 352 410 385 417 410 C427 435 446 455 469 471 " +
      "L502 471 Q510 472 510 480 L510 512 L528 514 Q534 514 534 521 " +
      "L534 551 Q534 554 529 554 L269 554 Q265 554 265 550 " +
      "L265 521 Q265 515 273 515 L290 513 L290 479 Q290 471 299 471 " +
      "L330 471 C350 451 371 426 381 405 C387 381 383 350 369 333 " +
      "C345 315 320 295 300 269 C272 235 256 168 251 99 Z"
    );
  }

  // 山顶与颁奖共用同一座金杯。透明光层保留杯耳，实色轮廓保留杯身和底座，避免黑底盖住山景。
  createSummitTrophy() {
    const sprite = Object.assign(document.createElement("canvas"), {width: 590, height: 520});
    const ctx = sprite.getContext("2d");
    ctx.translate(-105, -35);
    ctx.drawImage(this.trophyGlow, 0, 0);
    ctx.clip(this.cupBody);
    ctx.drawImage(this.trophy, 0, 0);
    return sprite;
  }

  // 奖杯落台时同时移动实色和光晕，扫光限制在杯身轮廓内。
  drawHostAndCup(ctx, time) {
    const landing = easeOut((time - .23) / 1.12);
    if (!landing) return;
    ctx.save();
    ctx.globalAlpha *= landing;
    const offset = 82 * (1 - landing);
    ctx.save();
    ctx.translate(cupX - 400 * cupScale, cupBaseY - 555 * cupScale - offset);
    ctx.scale(cupScale, cupScale);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.drawImage(this.trophyGlow, 0, 0);
    ctx.restore();
    ctx.clip(this.cupBody);
    ctx.drawImage(this.trophy, 0, 0);
    const shine = clamp((time - 1.02) / .95);
    if (shine > 0 && shine < 1) {
      const sweep = 164 + 480 * shine;
      const gloss = ctx.createLinearGradient(sweep - 49, 0, sweep + 60, 100);
      gloss.addColorStop(0, "#fff0");
      gloss.addColorStop(.46, "#fff1c456");
      gloss.addColorStop(1, "#fff0");
      ctx.fillStyle = gloss;
      ctx.fillRect(0, 0, 800, 640);
    }
    ctx.restore();
    const cupFlash = Math.max(
      Math.max(0, 1 - Math.abs(time - 1.65) * 3.1),
      Math.max(0, 1 - Math.abs(time - 3.39) * 3.1),
    );
    if (cupFlash > 0) {
      ctx.globalAlpha *= cupFlash;
      glow(ctx, cupLight[0], cupLight[1] - offset, 25 + 27 * cupFlash, "#fff1b8b6", "#fbc86c00");
    }
    ctx.restore();

    const hostReveal = easeOut((time - .64) / .84);
    if (hostReveal) {
      ctx.save();
      ctx.globalAlpha *= hostReveal;
      ctx.translate(164 - 23 * (1 - hostReveal), 779);
      ctx.fillStyle = "#04163095";
      ctx.beginPath();
      ctx.ellipse(2, -1, 48, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      const wave = Math.sin(clamp((time - .92) / .92) * Math.PI) * .045;
      ctx.rotate(wave);
      const h = 194, w = h * this.host.width / this.host.height;
      ctx.drawImage(this.host, -w / 2, -h, w, h);
      ctx.restore();
    }
  }

  render(ctx, time, awards, _playing, reducedMotion) {
    const clock = reducedMotion ? 9.2 : time;
    ctx.save();
    ctx.globalAlpha *= easeOut(clock / .95);
    drawStage(ctx);
    drawTitle(ctx, clock);
    this.drawHostAndCup(ctx, clock);
    drawRibbon(ctx, clock, 1.53, 341, gold);
    drawRibbon(ctx, clock, 3.28, 651, silver);
    drawTier(ctx, clock, awards.firstPrize, {
      label: "团体一等奖", headingY: 350, rowHeight: 105, arrival: 2.21, color: gold, size: 46,
    });
    drawTier(ctx, clock, awards.secondPrize, {
      label: "团体二等奖", headingY: 660, rowHeight: 86, arrival: 3.96, color: silver, size: 38,
    });
    ctx.restore();
  }

  // 该版本由比赛时间轴驱动，没有独立计时器或媒体需要暂停。
  stop() {}

  dispose() {}
}
