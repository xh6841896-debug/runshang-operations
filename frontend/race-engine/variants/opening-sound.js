/** 原创合成声效：低频蓄势、名牌点亮、标题重击与入榜收束；不使用外部音乐或业务数据。 */
export class OpeningSound {
  constructor() { this.nodes = []; this.enabled = true; }
  async start(offset = 0) {
    this.stop();
    this.context ||= new AudioContext();
    await this.context.resume();
    const c = this.context;
    this.output ||= c.createGain();
    this.recording ||= c.createMediaStreamDestination();
    if (!this.connected) { this.output.connect(c.destination); this.output.connect(this.recording); this.connected = true; }
    this.output.gain.setValueAtTime(this.enabled ? .65 : 0, c.currentTime);
    const base = c.currentTime - offset;
    // 持续音只承担氛围，重要节奏点留给短促声效，避免占满整段的动态范围。
    [55, 82.4, 110].forEach((frequency, index) => {
      const oscillator = c.createOscillator(), gain = c.createGain();
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, c.currentTime); gain.gain.linearRampToValueAtTime(.032 / (index + 1), c.currentTime + .8);
      gain.gain.setValueAtTime(.032 / (index + 1), Math.max(c.currentTime + .8, base + 9.5));
      gain.gain.linearRampToValueAtTime(0, Math.max(c.currentTime + 1, base + 11.8));
      oscillator.connect(gain); gain.connect(this.output); oscillator.start(); oscillator.stop(Math.max(c.currentTime + 1.1, base + 12));
      this.nodes.push(oscillator);
    });
    // 冲击点对应光流汇聚成字，揭幕与定榜分别收束，不沿用旧十六秒版本的声画节拍。
    const marks = [{ t: .12, type: 'rise' }, { t: 1.3, type: 'impact' }, { t: 4, type: 'rise' }, { t: 8.5, type: 'resolve' }];
    for (const mark of marks) if (mark.t >= offset) {
      const at = base + mark.t;
      if (mark.type === 'impact') { this.tone(at, 112, 29, 1.1, .72); this.noise(at, .75, .22, 950); }
      if (mark.type === 'rise') this.noise(at, mark.t > 3 ? .7 : .95, .10, 1900);
      if (mark.type === 'resolve') { this.tone(at, 164.8, 164.8, 1.5, .08); this.tone(at, 220, 220, 1.4, .045); }
    }
  }
  tone(at, from, to, duration, volume) {
    const c = this.context, oscillator = c.createOscillator(), gain = c.createGain();
    oscillator.frequency.setValueAtTime(from, at); oscillator.frequency.exponentialRampToValueAtTime(to, at + duration);
    gain.gain.setValueAtTime(.0001, at); gain.gain.exponentialRampToValueAtTime(volume, at + .012); gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
    oscillator.connect(gain); gain.connect(this.output); oscillator.start(at); oscillator.stop(at + duration + .05); this.nodes.push(oscillator);
  }
  noise(at, duration, volume, frequency) {
    const c = this.context;
    if (!this.noiseBuffer) {
      this.noiseBuffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const channel = this.noiseBuffer.getChannelData(0); let seed = 257;
      for (let i = 0; i < channel.length; i++) { seed = (seed * 16807) % 2147483647; channel[i] = seed / 1073741823.5 - 1; }
    }
    const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain(); source.buffer = this.noiseBuffer;
    filter.type = 'bandpass'; filter.Q.value = .6; filter.frequency.setValueAtTime(140, at); filter.frequency.exponentialRampToValueAtTime(frequency, at + duration);
    gain.gain.setValueAtTime(.0001, at); gain.gain.linearRampToValueAtTime(volume, at + duration * .72); gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
    source.connect(filter); filter.connect(gain); gain.connect(this.output); source.start(at); source.stop(at + duration); this.nodes.push(source);
  }
  setEnabled(value) { this.enabled = value; if (this.output) this.output.gain.setTargetAtTime(value ? .65 : 0, this.context.currentTime, .04); }
  stop() { for (const source of this.nodes) { try { source.stop(); } catch { /* 已自然结束的短声无需再次停止。 */ } } this.nodes = []; }
  dispose() { this.stop(); void this.context?.close(); }
}
