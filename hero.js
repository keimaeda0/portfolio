// The name on the home page, seen through a glass lens lit like an eclipse.
// The lens slides along the name with the mouse and its light turns to face it.
// Nothing runs while the mouse is still. Touch screens have no mouse to move it,
// so there, and without WebGL, the plain heading shows.
(async () => {
  if (matchMedia("(hover: none)").matches) return;
  const holder = document.querySelector(".hero-name");
  const heading = holder.querySelector("h1");
  const hero = document.querySelector(".hero");
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");

  const gl = canvas.getContext("webgl", { alpha: false, antialias: false });
  if (!gl) return;

  const vertexSource = `
    attribute vec2 corner;
    void main() { gl_Position = vec4(corner, 0.0, 1.0); }
  `;

  const fragmentSource = `
    precision highp float;
    uniform sampler2D name;
    uniform vec2 size;     // canvas, in pixels
    uniform vec2 centre;   // lens centre
    uniform float radius;
    uniform float scale;   // device pixels per CSS pixel
    uniform vec2 light;    // unit vector towards the light
    uniform float glow;    // 0 to 1, rises once on load

    float ink(vec2 at) {
      return texture2D(name, at / size).r;
    }

    void main() {
      vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
      vec2 offset = (at - centre) / radius;
      float r = length(offset);
      vec2 direction = offset / max(r, 0.0001);

      vec3 colour = vec3(ink(at)) * 0.86;

      // Clear in the middle, bending hard at the rim, like a glass ball.
      float bend = 0.62 * pow(r, 6.0);
      vec3 bent = vec3(
        ink(centre + direction * radius * (r - bend * 0.96)),
        ink(centre + direction * radius * (r - bend)),
        ink(centre + direction * radius * (r - bend * 1.04))
      );
      float inside = smoothstep(1.0, 1.0 - 1.5 / radius, r);
      colour = mix(colour, bent * (0.86 - 0.62 * pow(r, 3.0)), inside);

      // A thin rim everywhere, a bright crescent on the lit side.
      float facing = pow(0.5 + 0.5 * dot(direction, light), 5.0);
      float gap = abs(r - 1.0) * radius / scale;
      float rim = exp(-gap * gap / 1.2) * (0.22 + facing);
      float crescent = facing * exp(-gap / (r < 1.0 ? 4.0 : 6.0)) * 0.95;
      float halo = facing * exp(-max(r - 1.0, 0.0) * 3.2) * step(1.0, r) * 0.2;
      vec2 edge = min(at, size - at) / radius;
      halo *= smoothstep(0.0, 0.6, min(edge.x, edge.y));
      colour += (rim + crescent + halo) * glow;

      // Fine noise stops the halo from banding on black.
      colour += (fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(colour, 1.0);
    }
  `;

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexSource],
    [gl.FRAGMENT_SHADER, fragmentSource],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, "corner");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

  const uniform = Object.fromEntries(
    ["size", "centre", "radius", "scale", "light", "glow"].map((id) => [
      id,
      gl.getUniformLocation(program, id),
    ])
  );

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const REST_ANGLE = Math.PI / 2; // Light from below.
  const now = { x: 0, angle: REST_ANGLE, glow: still ? 1 : 0 };
  const goal = { x: 0, angle: REST_ANGLE, glow: 1 };
  let fontSize = 0;
  let reach = 0;
  let frame = 0;
  let lastTime = 0;

  const draw = () => {
    const scale = canvas.width / holder.clientWidth;
    gl.uniform2f(uniform.size, canvas.width, canvas.height);
    gl.uniform2f(uniform.centre, canvas.width / 2 + now.x * scale, canvas.height / 2);
    gl.uniform1f(uniform.radius, fontSize * 0.72 * scale);
    gl.uniform1f(uniform.scale, scale);
    gl.uniform2f(uniform.light, Math.cos(now.angle), Math.sin(now.angle));
    gl.uniform1f(uniform.glow, now.glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const animate = (time) => {
    const elapsed = Math.min((time - lastTime) / 1000, 0.05);
    lastTime = time;
    const turn = Math.atan2(Math.sin(goal.angle - now.angle), Math.cos(goal.angle - now.angle));
    now.x += (goal.x - now.x) * (1 - Math.exp(-3.5 * elapsed));
    now.angle += turn * (1 - Math.exp(-4 * elapsed));
    now.glow += (goal.glow - now.glow) * (1 - Math.exp(-2.2 * elapsed));

    const settled =
      Math.abs(goal.x - now.x) < 0.1 && Math.abs(turn) < 0.002 && goal.glow - now.glow < 0.004;
    if (settled) Object.assign(now, goal);
    draw();
    frame = settled ? 0 : requestAnimationFrame(animate);
  };

  const wake = () => {
    if (frame) return;
    lastTime = performance.now();
    frame = requestAnimationFrame(animate);
  };

  const resize = () => {
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(holder.clientWidth * scale);
    canvas.height = Math.round(holder.clientHeight * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);

    const style = getComputedStyle(heading);
    fontSize = parseFloat(style.fontSize);
    reach = heading.offsetWidth / 2;

    const text = document.createElement("canvas");
    text.width = canvas.width;
    text.height = canvas.height;
    const pen = text.getContext("2d");
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, text.width, text.height);
    pen.fillStyle = "#fff";
    pen.font = `${style.fontWeight} ${fontSize * scale}px ${style.fontFamily}`;
    pen.textAlign = "center";
    pen.fillText(heading.textContent, text.width / 2, text.height / 2 + fontSize * 0.36 * scale);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, text);
    draw();
  };

  await document.fonts.load(`500 100px "M PLUS 1"`).catch(() => {});
  holder.append(canvas);
  resize();
  holder.classList.add("is-drawn");
  new ResizeObserver(resize).observe(holder);
  canvas.addEventListener("webglcontextlost", () => {
    holder.classList.remove("is-drawn");
    canvas.remove();
  });
  if (still) return;
  wake();

  hero.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const box = holder.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    goal.x = Math.max(-reach, Math.min(reach, x));
    // Directly over the lens there is no "towards", so the light stays put.
    if (Math.hypot(x - now.x, y) > fontSize * 0.3) goal.angle = Math.atan2(y, x - now.x);
    wake();
  });

  hero.addEventListener("pointerleave", () => {
    goal.x = 0;
    goal.angle = REST_ANGLE;
    wake();
  });
})();
