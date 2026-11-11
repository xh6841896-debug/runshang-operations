export const awardSegments = [
  { title: '颁奖开场', duration: 2.35, dwell: 2.0 },
  { title: '团体二等奖', duration: 1.8, dwell: 7 },
  { title: '团体一等奖', duration: 2.05, dwell: 7 },
  { title: '五队合影', duration: 1.35, dwell: 0 },
];

const width = 1280;
const height = 1152;
const font = '"Microsoft YaHei", "PingFang SC", sans-serif';
const silver = { light: '#cbeaff', edge: '#83c5f3', top: '#193a61', base: '#091d3d' };
const gold = { light: '#ffe7ae', edge: '#d8a85f', top: '#4d3528', base: '#231a27' };
const clamp = (value) => Math.min(1, Math.max(0, value));
const ease = (value) => 1 - (1 - clamp(value)) ** 3;

export async function loadImage(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function label(c, text, x, y, size, color, weight = 700, maxWidth = Infinity) {
  c.font = `${weight} ${size}px ${font}`;
  const measured = c.measureText(text).width;
  if (measured > maxWidth) c.font = `${weight} ${Math.floor(size * maxWidth / measured)}px ${font}`;
  c.fillStyle = color;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.fillText(text, x, y);
}

function polygon(c, points) {
  c.beginPath();
  points.forEach(([x, y], index) => index ? c.lineTo(x, y) : c.moveTo(x, y));
  c.closePath();
}

function diamond(c, x, y, radius) {
  polygon(c, [[x, y - radius], [x + radius, y], [x, y + radius], [x - radius, y]]);
}

/** 双侧遮罩在中轴打开，发光边缘随揭晓消失，停留画面保留完整字面。 */
function reveal(c, x, y, w, h, progress, color, paint) {
  const p = ease(progress);
  if (!p) return;
  if (p === 1) {
    paint();
    return;
  }
  const shown = w * p;
  const left = x + (w - shown) / 2;
  c.save();
  c.beginPath();
  c.rect(left, y, shown, h);
  c.clip();
  paint();
  c.restore();

  c.save();
  c.globalAlpha = Math.sin(p * Math.PI) * .85;
  c.shadowColor = color;
  c.shadowBlur = 22;
  c.fillStyle = color;
  c.fillRect(left, y + 5, 2, h - 10);
  c.fillRect(left + shown - 2, y + 5, 2, h - 10);
  c.restore();
}

/** 同奖项以最长队名确定统一字号，整行测宽，保留完整中文词组和混排队名。 */
function nameSize(c, teams, preferred, available) {
  c.font = `800 ${preferred}px ${font}`;
  const longest = Math.max(1, ...teams.map(({name}) => c.measureText(name).width));
  return Math.floor(preferred * Math.min(1, available / longest));
}

/** 颁奖只合成透明舞台前景。双屏复制同一帧，分别透出各自的原始背景。 */
export class AwardsEffects {
  constructor(awards, mascot, left, right) {
    this.awards = awards;
    this.mascot = mascot;
    this.canvas = left;
    this.context = left.getContext('2d');
    this.mirror = right.getContext('2d');
    this.dim = this.context.createRadialGradient(640, 520, 145, 640, 520, 760);
    this.dim.addColorStop(0, '#06142bce');
    this.dim.addColorStop(.54, '#06142b92');
    this.dim.addColorStop(1, '#06142b04');
    this.sizes = {
      second: nameSize(this.context, awards.secondPrize, 76, 930),
      first: nameSize(this.context, awards.firstPrize, 88, 930),
      photo: nameSize(this.context, [...awards.firstPrize, ...awards.secondPrize], 58, 762),
    };
  }

  /** 光束从对角扫向中轴，散光随段首衰减，留给原背景和队名稳定的曝光。 */
  lights(step, time, palette) {
    const c = this.context;
    const p = clamp(time / (awardSegments[step].duration - .15));
    const energy = Math.sin(p * Math.PI);
    if (!energy || p === 1) return;
    c.save();
    c.globalCompositeOperation = 'screen';
    for (const side of [-1, 1]) {
      const origin = 640 + side * 544;
      const target = 640 + side * (415 - 510 * ease(p));
      const beam = c.createLinearGradient(origin, 0, target, 1010);
      beam.addColorStop(0, palette.light + 'a0');
      beam.addColorStop(.58, palette.edge + '45');
      beam.addColorStop(1, palette.edge + '00');
      c.fillStyle = beam;
      c.globalAlpha = energy * .86;
      polygon(c, [[origin - 12, 0], [origin + 12, 0], [target + 280, 1040], [target - 280, 1040]]);
      c.fill();

      c.fillStyle = palette.light;
      for (let i = 0; i < 14; i++) {
        const spread = ease(p);
        const x = 640 + side * (62 + (i * 53 % 449) * spread);
        const y = 423 + (i * 79 % 350) + i * 10 * spread;
        c.globalAlpha = energy * (.30 + (i % 4) * .15);
        diamond(c, x, y, 1.5 + i % 3);
        c.fill();
      }
    }
    c.restore();
  }

  heading(kicker, title, y, size, time, palette) {
    const c = this.context;
    reveal(c, 118, y - 116, 1044, 194, (time - .15) / .76, palette.light, () => {
      const metal = c.createLinearGradient(0, y - 44, 0, y + 56);
      metal.addColorStop(0, '#fffdf6');
      metal.addColorStop(.54, '#fffdf6');
      metal.addColorStop(1, palette.edge);
      label(c, kicker, 640, y - 82, 26, palette.light, 700);
      c.fillStyle = palette.edge;
      for (const x of [476, 804]) {
        diamond(c, x, y - 82, 6);
        c.fill();
      }
      label(c, title, 640, y, size, metal, 900, 1010);
    });
  }

  /** 开场用光环带出原版福小窗，落位后才打开典礼标题。 */
  opening(time) {
    const c = this.context;
    const p = ease((time - .08) / .86);
    const halo = c.createRadialGradient(640, 676, 45, 640, 676, 327);
    halo.addColorStop(0, '#8bdfff7a');
    halo.addColorStop(.62, '#75bdff31');
    halo.addColorStop(1, '#75bdff00');
    c.save();
    c.globalAlpha = p;
    c.fillStyle = halo;
    c.fillRect(305, 340, 670, 670);
    c.translate(640, 680);
    c.rotate(-.20);
    for (const [radius, rotation, sweep] of [[247, .13, 2.78], [247, Math.PI + .13, 2.78], [270, -.68, 1.78], [270, Math.PI - .68, 1.78]]) {
      c.strokeStyle = radius === 247 ? '#99ddffa0' : '#a5d6fa55';
      c.lineWidth = radius === 247 ? 3 : 1.5;
      c.beginPath();
      c.arc(0, 0, radius, rotation, rotation + sweep * p);
      c.stroke();
    }
    c.restore();
    this.mascot.drawPose(c, time < .72 ? 0 : 1, 640, 878 + (1 - p) * 84, 344, 0, p);
    this.heading('赛 事 荣 誉 时 刻', '颁奖典礼', 280, 116, time - .46, silver);
  }

  /** 每位获奖队伍占同一规格的整宽牌面，奖章、边框和文字均共用揭晓时点。 */
  plaque(name, y, h, size, palette, progress, badge = '') {
    const c = this.context;
    const x = 98;
    const w = 1084;
    reveal(c, x - 3, y - 3, w + 6, h + 6, progress, palette.light, () => {
      const panel = c.createLinearGradient(0, y, 0, y + h);
      panel.addColorStop(0, palette.top);
      panel.addColorStop(1, palette.base);
      const cut = 27;
      polygon(c, [[x + cut, y], [x + w - cut, y], [x + w, y + h / 2], [x + w - cut, y + h], [x + cut, y + h], [x, y + h / 2]]);
      c.fillStyle = panel;
      c.fill();
      c.strokeStyle = palette.edge;
      c.lineWidth = 2;
      c.stroke();

      const center = y + h / 2;
      c.fillStyle = palette.edge;
      for (const [edge, side] of [[x, 1], [x + w, -1]]) {
        polygon(c, [[edge, center], [edge + side * cut, y], [edge + side * 13, center], [edge + side * cut, y + h]]);
        c.fill();
        diamond(c, edge + side * 48, center, 7);
        c.fill();
      }

      if (badge) {
        const badgeX = x + 132;
        polygon(c, [[badgeX - 61, center - 23], [badgeX + 61, center - 23], [badgeX + 69, center], [badgeX + 61, center + 23], [badgeX - 61, center + 23], [badgeX - 69, center]]);
        c.fillStyle = palette.light;
        c.fill();
        label(c, badge, badgeX, center, 27, palette.base, 800);
      }
      label(c, name, badge ? 712 : 640, center, size, '#fffdf8', 800);
    });
  }

  awardsScene(step, time, palette) {
    const first = step === 2;
    const teams = first ? this.awards.firstPrize : this.awards.secondPrize;
    this.heading(first ? '并 列 荣 膺' : '荣 誉 揭 晓', awardSegments[step].title, 263, 104, time, palette);
    // 两个一等奖同时揭榜，二等奖也整组揭晓，牌位不表示奖项内名次。
    const progress = (time - (first ? .73 : .59)) / .79;
    if (first) {
      // 金色双翼沿两块奖牌之间的中轴展开，两队牌位保持等权。
      const c = this.context;
      const span = 196 * ease((time - .70) / .75);
      c.save();
      c.globalAlpha = clamp(span / 75);
      c.fillStyle = gold.light;
      diamond(c, 640, 605, 8);
      c.fill();
      for (const side of [-1, 1]) {
        const wing = c.createLinearGradient(640, 0, 640 + side * 196, 0);
        wing.addColorStop(0, gold.light);
        wing.addColorStop(1, gold.edge + '00');
        c.fillStyle = wing;
        polygon(c, [[640 + side * 19, 605], [640 + side * (22 + span), 602], [640 + side * 45, 609]]);
        c.fill();
      }
      c.restore();
    }
    teams.forEach(({name}, index) => {
      const y = first ? 419 + index * 206 : 388 + index * 150;
      this.plaque(name, y, first ? 166 : 122, first ? this.sizes.first : this.sizes.second, palette, progress);
    });
  }

  photo(time) {
    this.heading('全 体 获 奖 队 伍', '荣耀合影', 227, 91, time, gold);
    const teams = [
      ...this.awards.firstPrize.map(({name}) => [name, '一等奖', gold]),
      ...this.awards.secondPrize.map(({name}) => [name, '二等奖', silver]),
    ];
    teams.forEach(([name, badge, palette], index) => {
      this.plaque(name, 322 + index * 108, 89, this.sizes.photo, palette, (time - .37) / .74, badge);
    });
  }

  draw(step, time) {
    const c = this.context;
    const palette = step < 2 ? silver : gold;
    c.clearRect(0, 0, width, height);
    c.fillStyle = this.dim;
    c.fillRect(0, 0, width, height);
    this.lights(step, time, palette);
    if (step === 0) this.opening(time);
    else {
      if (step === 3) this.photo(time);
      else this.awardsScene(step, time, palette);
      // 福小窗在揭榜前举手、揭榜时起跳，落位后远离五队名单的安全区。
      const p = ease((time - .06) / .45);
      const jump = 34 * Math.sin(Math.PI * clamp((time - .47) / .72));
      const x = 1080 + (1 - p) * 90;
      const foot = 1074 - jump;
      this.mascot.drawPose(c, step === 3 || time < .47 ? 1 : 2, x, foot, 151, 0, p);
      this.mascot.sparkles(c, x, foot - 116, time * 1000, p);
    }
    this.mirror.clearRect(0, 0, width, height);
    this.mirror.drawImage(this.canvas, 0, 0);
  }
}
