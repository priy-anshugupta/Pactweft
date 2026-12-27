import { useRef, useState, useEffect } from "react";
import { Pause, Play, Move3d } from "lucide-react";
import * as THREE from "three";
import { createFilaments } from "./Filaments";

// A single closed strand. Its three repeating lobes stand for the three roles.
const vertexShader = `
varying vec3 N;
varying vec2 coords;
void main(){
 N=normalMatrix*normal;
 coords=uv;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragmentShader = `
varying vec3 N;
varying vec2 coords;
void main(){
 vec3 n=normalize(N);
 float rim=pow(1.-abs(n.z),2.);
 float longitudinal=coords.y*42.+coords.x*7.;
 float groove=smoothstep(.0,.27,abs(fract(longitudinal)-.5));
 float bright=pow(max(dot(n,normalize(vec3(-.6,.65,.55))),0.),3.);
 float fill=pow(max(dot(n,normalize(vec3(.45,-.35,.75))),0.),4.);
 float glint=pow(max(dot(n,normalize(vec3(.45,.72,.43))),0.),12.);
 float side=pow(max(dot(n,normalize(vec3(-.9,-.3,.16))),0.),8.);
 float stripe=smoothstep(.89,.96,cos(coords.x*18.849556));
 vec3 jade=vec3(.034,.29,.265)+vec3(.36,.65,.51)*bright+vec3(.12,.35,.31)*fill;
 vec3 gold=vec3(.57,.27,.075)+vec3(.52,.53,.33)*bright+vec3(.39,.34,.21)*fill;
 vec3 c=mix(jade,gold,stripe);
 c+=glint*vec3(.8,.9,.75)+side*vec3(.48,.78,.68)+rim*.45;
 c*=.51+.49*groove;
 c+=.15*pow(.5+.5*sin(longitudinal*6.283),6.);
 gl_FragColor=vec4(c,1.);
}`;
export default function Orbit({ filaments = false }: { filaments?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [paused, set] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const stop = useRef(paused);
  useEffect(() => {
    stop.current = paused;
  }, [paused]);
  useEffect(() => {
    const el = ref.current!;
    let frame = 0,
      last = 0,
      angle = 0,
      drag = false,
      prev = 0,
      visible = true;
    const canvas = document.createElement("canvas");
    const paintStrands = filaments ? createFilaments(canvas) : null;
    const gl =
      !filaments &&
      canvas.getContext("webgl2", { alpha: true, antialias: true });
    const renderer = gl
      ? new THREE.WebGLRenderer({
          canvas,
          context: gl,
          alpha: true,
          antialias: true,
        })
      : null;
    const ctx = renderer ? null : canvas.getContext("2d");
    el.appendChild(canvas);
    const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 100);
    const scene = new THREE.Scene();
    const mesh = filaments
      ? null
      : new THREE.Mesh(
          new THREE.TorusKnotGeometry(1.42, 0.395, 420, 128, 2, 3),
          new THREE.ShaderMaterial({ vertexShader, fragmentShader }),
        );
    if (mesh) scene.add(mesh);
    const resize = () => {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      const d = Math.min(devicePixelRatio, 1.65);
      if (renderer) {
        renderer.setPixelRatio(d);
        renderer.setSize(w, h, false);
      } else {
        canvas.width = w * d;
        canvas.height = h * d;
      }
      camera.aspect = w / h;
      camera.position.z = 9.65 / Math.min(1, w / h);
      camera.updateProjectionMatrix();
      paint();
    };
    function paint() {
      if (paintStrands) {
        paintStrands(angle);
        return;
      }
      if (!mesh) return;
      mesh.rotation.set(
        0.36 + 0.18 * Math.sin(angle),
        0.42 * Math.cos(angle * 0.9),
        angle - 0.55,
      );
      if (renderer) {
        renderer.render(scene, camera);
        return;
      }
      // CPU projection on browsers with WebGL disabled.
      if (!ctx) return;
      const { width: w, height: h } = canvas,
        s = Math.min(w, h) / 5.8;
      ctx.clearRect(0, 0, w, h);
      const points = Array.from({ length: 580 }, (_, i) => {
        const t = (i * Math.PI) / 290,
          r = 1.42 * (1 + 0.5 * Math.cos(3 * t));
        return new THREE.Vector3(
          r * Math.cos(2 * t),
          r * Math.sin(2 * t),
          0.71 * Math.sin(3 * t),
        ).applyEuler(mesh.rotation);
      });
      for (const p of points.sort((a, b) => a.z - b.z)) {
        const x = w / 2 + s * p.x,
          y = h / 2 + s * p.y,
          r = s * 0.395;
        const l = ctx.createRadialGradient(
          x - r * 0.32,
          y - r * 0.32,
          r * 0.08,
          x,
          y,
          r,
        );
        l.addColorStop(0, "#bdffdd");
        l.addColorStop(0.52, "#3fafa2");
        l.addColorStop(1, "#06473f");
        ctx.fillStyle = l;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    function tick(now: number) {
      if (visible && !stop.current && !drag && now - last > 32) {
        angle += Math.min(now - last, 80) * (filaments ? 0.00047 : 0.00027);
        last = now;
        paint();
      }
      frame = requestAnimationFrame(tick);
    }
    const io = new IntersectionObserver((e) => (visible = e[0].isIntersecting));
    io.observe(el);
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    frame = requestAnimationFrame(tick);
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      drag = true;
      prev = e.clientX;
    };
    canvas.onpointermove = (e) => {
      if (drag) {
        angle += (e.clientX - prev) * 0.012;
        prev = e.clientX;
        paint();
      }
    };
    canvas.onlostpointercapture = () => (drag = false);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
      renderer?.dispose();
      mesh?.geometry.dispose();
      mesh?.material.dispose();
      canvas.remove();
    };
  }, [filaments]);
  return (
    <div className="orbit">
      <div
        className="canvas"
        ref={ref}
        role="img"
        aria-label={
          filaments
            ? "Three revolving loops of teal filaments with gold signals moving between them"
            : "Interactive rotating three-loop knot representing three collaborating agents"
        }
      />
      <div className="orbitControls">
        <Move3d size={16} /> Drag to rotate
        <button
          onClick={() => set(!paused)}
          aria-label={paused ? "Play rotation" : "Pause rotation"}
        >
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
      </div>
    </div>
  );
}
