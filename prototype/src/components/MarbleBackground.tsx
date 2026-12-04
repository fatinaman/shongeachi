/*
  Slowly moving cream marble behind every screen, drawn by a small WebGL shader.
  No image files. The colours stay within a narrow pale range so text on top of it stays readable.

  Cost is kept low: 60% resolution, 20 frames a second, nothing at all while the tab is hidden,
  and a single still frame when the device asks for reduced motion. Without
  WebGL the flat cream behind the canvas shows instead.
*/
import { useEffect, useRef } from "react";

const RESOLUTION = 0.6; // canvas pixels per screen pixel; the veins are soft, so this is not visible
const FRAME_MS = 50;
const VEIN_SIZE_PX = 440; // screen pixels per unit of the pattern
const DRIFT = 0.02; // pattern units per second

const VERTEX = `
attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 u_resolution;
uniform float u_scale;
uniform float u_time;

/* The four colours of the stone. The darkest sets the worst-case text contrast. */
const vec3 LIGHT = vec3(252.0, 248.0, 239.0) / 255.0;
const vec3 CLOUD = vec3(241.0, 232.0, 215.0) / 255.0;
const vec3 VEIN  = vec3(222.0, 208.0, 186.0) / 255.0;
const vec3 GOLD  = vec3(229.0, 205.0, 165.0) / 255.0;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    amp *= 0.5;
  }
  return sum / 0.9375;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y) / u_scale;
  float t = u_time;

  /* Noise bent by more noise: this is what makes the veins wander like stone. */
  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3) - vec2(t, 0.0)));
  vec2 r = vec2(fbm(p + 1.8 * q + vec2(1.7, 9.2) + 0.6 * t),
                fbm(p + 1.8 * q + vec2(8.3, 2.8) - 0.5 * t));

  vec3 colour = mix(LIGHT, CLOUD, smoothstep(0.32, 0.72, fbm(p * 1.3 + 1.6 * r)));

  /* Broad soft veins, with a halo, running diagonally. */
  float wide = abs(sin((p.x * 0.85 + p.y * 0.55 + r.x * 2.6) * 2.3));
  float fade = smoothstep(0.28, 0.68, q.y);
  colour = mix(colour, VEIN, pow(1.0 - wide, 4.0) * fade * 0.35);
  colour = mix(colour, VEIN, pow(1.0 - wide, 22.0) * fade * 0.9);

  /* Fine warm hairlines crossing them. */
  float fine = abs(sin((p.y * 1.25 - p.x * 0.45 + r.y * 3.4) * 3.1));
  colour = mix(colour, GOLD, pow(1.0 - fine, 30.0) * smoothstep(0.36, 0.72, q.x) * 0.75);

  /* A little grain stops the pale gradients from banding. */
  colour += (hash(gl_FragCoord.xy) - 0.5) / 160.0;

  gl_FragColor = vec4(colour, 1.0);
}
`;

function createProgram(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

export function MarbleBackground() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { antialias: false, depth: false, powerPreference: "low-power" });
    if (!canvas || !gl) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = 0; // time of the previous animated frame
    let elapsed = 0; // how far the pattern has drifted
    let uniforms: Record<"resolution" | "scale" | "time", WebGLUniformLocation | null> | null = null;

    const setUp = () => {
      const program = createProgram(gl);
      if (!program) return;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      // One triangle large enough to cover the whole canvas.
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, "a_position");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      uniforms = {
        resolution: gl.getUniformLocation(program, "u_resolution"),
        scale: gl.getUniformLocation(program, "u_scale"),
        time: gl.getUniformLocation(program, "u_time"),
      };
    };

    const draw = () => {
      if (!uniforms || gl.isContextLost()) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
      gl.uniform1f(uniforms.scale, VEIN_SIZE_PX * RESOLUTION);
      gl.uniform1f(uniforms.time, still.matches ? 0 : elapsed);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const resize = () => {
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * RESOLUTION));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * RESOLUTION));
      draw(); // resizing clears the canvas, so repaint at once
    };

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (now - last < FRAME_MS) return;
      // A long gap means the tab was hidden; count at most one second of it.
      if (last) elapsed += (Math.min(now - last, 1000) / 1000) * DRIFT;
      last = now;
      draw();
    };

    const start = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (still.matches) draw();
      else frame = requestAnimationFrame(loop);
    };

    const lost = (e: Event) => e.preventDefault();
    const restored = () => {
      setUp();
      draw();
    };

    setUp();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    start();
    still.addEventListener("change", start);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      still.removeEventListener("change", start);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="no-print pointer-events-none fixed inset-0 -z-10 h-full w-full" />;
}
