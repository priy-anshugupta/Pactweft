import { Vector3,Euler,Quaternion } from "three";

const TAU = 2 * Math.PI;
// A closed over-under path with three petals. Construct a local cross-section
// at each sample so the strands stay together through each bend.
function center(t: number) {
  return new Vector3(
    2 * Math.sin(2 * t) + Math.sin(t),
    2 * Math.cos(2 * t) - Math.cos(t),
    1.24 * Math.sin(3 * t),
  );
}
const samples = 240;
function buildStrands() {
  let seed = 117;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const frames = Array.from({ length: samples }, (_, i) => {
    const t = (TAU * i) / samples;
    const p = center(t);
    const tangent = center(t + 0.001)
      .sub(center(t - 0.001))
      .normalize();
    const normal = new Vector3(tangent.y, -tangent.x, 0).normalize();
    return { p, t, normal, binormal: tangent.cross(normal) };
  });
  return Array.from({ length: 164 }, (_, j) => {
    const phase = TAU * random(),
      band = j % 9;
    const size =
      j < 151 ? 0.21 + Math.pow(random(), 0.68) * 0.43 : 0.7 + random() * 0.055;
    const bias = random() * 0.35;
    const points = frames.map(({ t, p, normal, binormal }) => {
      const twist =
        (band * TAU) / 9 +
        phase * 0.22 +
        2 * t +
        0.31 * Math.sin(3 * t + phase) +
        0.1 * Math.cos(7 * t + phase);
      const radius = size * (1 + 0.105 * Math.sin(6 * t + phase));
      return p
        .clone()
        .addScaledVector(normal, Math.cos(twist) * radius)
        .addScaledVector(binormal, Math.sin(twist) * radius);
    });
    return { points, phase, bias, accent: j % 17 === 1, halo: j >= 151 };
  });
}
export function createFilaments(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const strands = buildStrands();
  const vertices = strands.map((s) => s.points.map((p) => p.clone()));
  const rotation = new Euler();
  const orientation = new Quaternion();
  // Draw short sections back to front so crossings occlude naturally.
  const sections = strands.flatMap((s, j) =>
    Array.from({ length: 20 }, (_, k) => ({ s, j, start: k * 12, depth: 0 })),
  );
  const mix = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  return (angle: number) => {
    const { width: w, height: h } = canvas;
    const scale = Math.min(w / 7.65, h / 7.62);
    ctx.clearRect(0, 0, w, h);
    rotation.set(
      0.36 + 0.38 * Math.sin(angle * 0.77),
      -0.46 + 0.55 * Math.sin(angle * 1.14),
      -0.28 + angle * 0.54,
      "ZXY",
    );
    orientation.setFromEuler(rotation);
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (let j = 0; j < strands.length; j++) {
      const src = strands[j],
        arr = vertices[j];
      const pulse = 1 + 0.011 * Math.sin(angle * 3 + src.phase);
      for (let i = 0; i < samples; i++) {
        const v = arr[i].copy(src.points[i]).applyQuaternion(orientation);
        const perspective = (scale * pulse) / (1 - v.z * 0.042);
        v.x *= perspective;
        v.y *= -perspective;
        minX = Math.min(minX, v.x);
        maxX = Math.max(maxX, v.x);
        minY = Math.min(minY, v.y);
        maxY = Math.max(maxY, v.y);
      }
    }
    ctx.save();
    ctx.translate((w - minX - maxX) / 2, (h - minY - maxY) / 2);
    for (const part of sections)
      part.depth = vertices[part.j][part.start + 6].z;
    sections.sort((a, b) => a.depth - b.depth);
    ctx.lineCap = "round";
    const unit = Math.min(w, h) / 520;
    for (const { s, j, start, depth } of sections) {
      const arr = vertices[j],
        mid = arr[start + 6];
      const light = clamp(
        0.48 -
          mid.y / (h * 0.81) +
          depth * 0.069 +
          0.13 * Math.sin(s.phase + angle + start * 0.052) +
          s.bias -
          0.17,
      );
      const gloss = Math.pow(
        Math.max(0, Math.cos(s.phase + start * 0.078 + angle * 1.7)),
        9,
      );
      const shine = clamp(gloss * 0.52 + Math.max(0, light - 0.73) * 1.12);
      let r = mix(6, 1, light),
        g = mix(31, 148, light),
        b = mix(34, 119, light);
      if (s.accent) {
        r = 191;
        g = 109;
        b = 46;
      }
      ctx.strokeStyle =
        "rgba(" +
        mix(r, 172, shine) +
        "," +
        mix(g, 241, shine) +
        "," +
        mix(b, 206, shine) +
        "," +
        (s.halo ? 0.24 : s.accent ? 0.82 : 0.45 + s.bias) +
        ")";
      ctx.lineWidth =
        unit *
        (s.halo ? 0.58 : s.accent ? 1.16 : 0.84 + s.bias + 0.085 * depth);
      ctx.beginPath();
      ctx.moveTo(arr[start].x, arr[start].y);
      for (let i = 1; i <= 12; i++) {
        const p = arr[(start + i) % samples];
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    for (let j = 0; j < 3; j++) {
      const path = vertices[1 + 17 * j],
        u = (angle * 22 + (j * samples) / 3 + samples * 1000) % samples;
      const i = Math.floor(u);
      const p = path[i].clone().lerp(path[(i + 1) % samples], u - i);
      ctx.globalAlpha = clamp(0.8 + p.z * 0.25);
      ctx.shadowColor = "#d0974d";
      ctx.shadowBlur = 8 * unit;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.6 * unit, 0, TAU);
      ctx.fillStyle = "#e29547";
      ctx.fill();
      ctx.strokeStyle = "#fff9ea";
      ctx.lineWidth = 1.6 * unit;
      ctx.stroke();
    }
    ctx.restore();
  };
}
