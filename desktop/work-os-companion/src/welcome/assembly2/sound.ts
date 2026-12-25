/** Small paper-and-wood sounds, synthesised so there is nothing to download.
 *  Off until someone turns them on. */
let ctx: AudioContext | null = null;
let on = false;
export function setSound(next: boolean) {
  on = next;
  if (on) { ctx ??= new AudioContext(); void ctx.resume(); }
}
function tone(freq: number, end: number, ms: number, gain: number, type: OscillatorType = "sine", wait = 0) {
  if (!on || !ctx) return;
  const at = ctx.currentTime + wait, osc = ctx.createOscillator(), amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(end, at + ms / 1000);
  amp.gain.setValueAtTime(gain, at);
  amp.gain.exponentialRampToValueAtTime(0.0008, at + ms / 1000);
  osc.connect(amp).connect(ctx.destination);
  osc.start(at); osc.stop(at + ms / 1000);
}
function noise(ms: number, freq: number, gain: number) {
  if (!on || !ctx) return;
  const length = Math.floor((ctx.sampleRate * ms) / 1000), buffer = ctx.createBuffer(1, length, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain();
  source.buffer = buffer; filter.type = "bandpass"; filter.frequency.value = freq; amp.gain.value = gain;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start();
}
/** One note per part. Placed in turn they climb; the ending plays them together. */
const NOTES = [261.6, 329.6, 392, 523.3];
export const sound = {
  thud: () => { tone(120, 46, 190, 0.5); noise(70, 900, 0.35); },
  note: (index: number, wait = 0) => { tone(NOTES[index % 4]!, NOTES[index % 4]!, 620, 0.12, "triangle", wait); tone(NOTES[index % 4]! * 2, NOTES[index % 4]! * 2, 300, 0.03, "sine", wait); },
  tick: () => noise(16, 2600, 0.22),
  lift: () => noise(130, 1500, 0.12),
  hop: () => tone(190, 300, 90, 0.07),
  no: () => tone(170, 120, 160, 0.12, "triangle"),
};
