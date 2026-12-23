// Click a photo to enlarge it.
const photos = document.querySelectorAll("figure img");

if (photos.length) {
  const lightbox = document.createElement("dialog");
  lightbox.className = "lightbox";
  lightbox.setAttribute("aria-label", "Enlarged photo");
  lightbox.innerHTML = `
    <img alt="" />
    <p></p>
    <button class="button" type="button">Close</button>
  `;
  document.body.append(lightbox);

  const large = lightbox.querySelector("img");
  const caption = lightbox.querySelector("p");

  photos.forEach((photo) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "zoom";
    button.setAttribute("aria-label", `Enlarge photo: ${photo.alt}`);
    photo.replaceWith(button);
    button.append(photo);

    button.addEventListener("click", () => {
      const figure = button.closest("figure");
      large.src = photo.src;
      large.alt = photo.alt;
      caption.textContent = figure.querySelector("figcaption")?.textContent ?? "";
      lightbox.classList.toggle("is-schematic", figure.classList.contains("schematic"));
      lightbox.showModal();
    });
  });

  // Escape closes a dialog by itself; a click anywhere does too.
  lightbox.addEventListener("click", () => lightbox.close());
}

// Video players. Without this script the browser's own controls show.
const icon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
const ICONS = {
  play: icon(`<path class="solid" d="M8 5.5v13l11-6.5z"/>`),
  pause: icon(`<path d="M8.5 6v12M15.5 6v12"/>`),
  sound: icon(`<path d="M4 9.5h3.5L12 6v12l-4.500-3.500H4zM16 9a4.500 4.500 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>`),
  muted: icon(`<path d="M4 9.5h3.5L12 6v12l-4.500-3.500H4zM16 9.500l5 5M21 9.500l-5 5"/>`),
  expand: icon(`<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>`),
};

const videos = document.querySelectorAll("figure video");
const clock = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

videos.forEach((video) => {
  const name = video.getAttribute("aria-label") || "video";
  const player = document.createElement("div");
  player.className = "player";
  video.replaceWith(player);
  player.innerHTML = `
    <button class="player-big" type="button">${ICONS.play}</button>
    <div class="player-bar">
      <input class="player-seek" type="range" min="0" max="1000" value="0" aria-label="Seek: ${name}" />
      <div class="player-row">
        <button class="player-toggle" type="button"></button>
        <span class="player-time"></span>
        <button class="player-mute" type="button"></button>
        <button class="player-full" type="button" aria-label="Full screen">${ICONS.expand}</button>
      </div>
    </div>
  `;
  player.prepend(video);
  video.controls = false;

  const find = (part) => player.querySelector(`.player-${part}`);
  const big = find("big");
  const seek = find("seek");
  const toggle = find("toggle");
  const time = find("time");
  const mute = find("mute");
  let frame = 0;
  let idle = 0;

  // Videos load only when played, so the length comes from the page until then.
  const length = () => video.duration || Number(video.dataset.duration) || 0;

  const paint = () => {
    const done = length() ? video.currentTime / length() : 0;
    seek.value = Math.round(done * 1000);
    seek.style.setProperty("--done", `${done * 100}%`);
    const label = `${clock(video.currentTime)} / ${clock(length())}`;
    if (time.textContent === label) return;
    time.textContent = label;
    seek.setAttribute("aria-valuetext", label.replace("/", "of"));
  };
  const run = () => {
    paint();
    frame = video.paused ? 0 : requestAnimationFrame(run);
  };

  // Controls step out of the way while the video plays untouched.
  const wake = () => {
    player.classList.remove("is-idle");
    clearTimeout(idle);
    if (!video.paused) idle = setTimeout(() => player.classList.add("is-idle"), 2200);
  };

  const state = () => {
    const label = video.paused ? "Play" : "Pause";
    player.classList.toggle("is-playing", !video.paused);
    toggle.innerHTML = video.paused ? ICONS.play : ICONS.pause;
    toggle.setAttribute("aria-label", label);
    big.setAttribute("aria-label", `${label}: ${name}`);
    mute.innerHTML = video.muted ? ICONS.muted : ICONS.sound;
    mute.setAttribute("aria-label", video.muted ? "Unmute" : "Mute");
  };

  const flip = () => (video.paused ? video.play().catch(() => {}) : video.pause());

  const fullScreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (player.requestFullscreen) player.requestFullscreen();
    else video.webkitEnterFullscreen?.(); // iPhone
  };

  mute.hidden = "silent" in video.dataset;
  big.addEventListener("click", flip);
  toggle.addEventListener("click", flip);
  mute.addEventListener("click", () => (video.muted = !video.muted));
  find("full").addEventListener("click", fullScreen);

  // On touch screens the first tap brings the controls back instead of pausing.
  let wasIdle = false;
  let touch = false;
  player.addEventListener("pointerdown", (event) => {
    wasIdle = player.classList.contains("is-idle");
    touch = event.pointerType === "touch";
    wake();
  });
  video.addEventListener("click", () => {
    if (!(touch && wasIdle)) flip();
  });

  seek.addEventListener("input", () => {
    if (video.preload === "none") video.preload = "auto";
    const target = (seek.value / 1000) * length();
    if (video.readyState) video.currentTime = target;
    else video.addEventListener("loadedmetadata", () => (video.currentTime = target), { once: true });
    seek.style.setProperty("--done", `${seek.value / 10}%`);
  });

  video.addEventListener("play", () => {
    videos.forEach((other) => other !== video && other.pause());
    player.classList.add("has-started");
    state();
    wake();
    if (!frame) run();
  });
  video.addEventListener("pause", () => {
    state();
    wake();
  });
  video.addEventListener("volumechange", state);
  ["seeked", "loadedmetadata", "ended"].forEach((type) => video.addEventListener(type, paint));

  player.addEventListener("pointermove", wake);
  player.addEventListener("focusin", wake);
  player.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "k") flip();
    else if (key === "m" && !mute.hidden) video.muted = !video.muted;
    else if (key === "f") fullScreen();
    else return;
    event.preventDefault();
    wake();
  });

  state();
  paint();
});

// Touch screens have no hover, so the card crossing mid-screen lights up.
if (matchMedia("(hover: none)").matches) {
  const middle = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => entry.target.classList.toggle("is-lit", entry.isIntersecting)),
    { rootMargin: "-50% 0px -50% 0px" }
  );
  document.querySelectorAll(".project-card").forEach((card) => middle.observe(card));
}

// Cursor: the dot sits on the pointer, the circle eases after it, so the
// faster the mouse moves the further the circle falls behind.
const hasMouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

if (hasMouse && !reducedMotion) {
  const CATCH_UP = 11; // Higher closes the gap sooner.

  const cursor = document.createElement("div");
  cursor.className = "cursor";
  cursor.setAttribute("aria-hidden", "true");
  cursor.innerHTML = `<i class="cursor-ring"></i><i class="cursor-dot"></i>`;
  document.body.append(cursor);

  const [ring, dot] = cursor.children;
  const pointer = { x: 0, y: 0 };
  const trail = { x: 0, y: 0 };
  let visible = false;
  let frame = 0;
  let lastTime = 0;

  const place = (element, { x, y }) => {
    element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  };

  const follow = (time) => {
    const elapsed = Math.min((time - lastTime) / 1000, 0.05);
    lastTime = time;
    const step = 1 - Math.exp(-CATCH_UP * elapsed);
    trail.x += (pointer.x - trail.x) * step;
    trail.y += (pointer.y - trail.y) * step;

    const settled = Math.hypot(pointer.x - trail.x, pointer.y - trail.y) < 0.1;
    if (settled) Object.assign(trail, pointer);
    place(ring, trail);
    frame = settled ? 0 : requestAnimationFrame(follow);
  };

  const setVisible = (next) => {
    visible = next;
    cursor.classList.toggle("is-visible", next);
    document.documentElement.classList.toggle("has-cursor", next);
  };

  document.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    place(dot, pointer);

    if (!visible) {
      Object.assign(trail, pointer);
      setVisible(true);
    }
    cursor.classList.toggle("over-link", Boolean(event.target.closest?.("a, button, input")));

    if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(follow);
    }
  });

  document.addEventListener("pointerdown", () => cursor.classList.add("is-pressed"));
  document.addEventListener("pointerup", () => cursor.classList.remove("is-pressed"));
  document.addEventListener("dragend", () => cursor.classList.remove("is-pressed"));
  document.documentElement.addEventListener("mouseleave", () => setVisible(false));

  // Only what is inside the full-screen element gets drawn.
  document.addEventListener("fullscreenchange", () => {
    (document.fullscreenElement ?? document.body).append(cursor);
  });

  // An open dialog covers the whole page, so the cursor moves inside it.
  const dialog = document.querySelector("dialog");
  if (dialog) {
    new MutationObserver(() => {
      (dialog.open ? dialog : document.body).append(cursor);
      cursor.classList.remove("over-link");
    }).observe(dialog, { attributeFilter: ["open"] });
  }
}
