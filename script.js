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
      large.src = photo.currentSrc || photo.src;
      large.alt = photo.alt;
      caption.textContent = figure.querySelector("figcaption")?.textContent ?? "";
      lightbox.classList.toggle("is-schematic", figure.classList.contains("schematic"));
      lightbox.showModal();
    });
  });

  // Escape closes a dialog by itself; a click anywhere does too.
  lightbox.addEventListener("click", () => lightbox.close());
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

    // Video controls keep the normal cursor.
    const overVideo = event.target.closest?.("video");
    if (visible === Boolean(overVideo)) {
      if (!visible) Object.assign(trail, pointer);
      setVisible(!overVideo);
    }
    cursor.classList.toggle("over-link", Boolean(event.target.closest?.("a, button")));

    if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(follow);
    }
  });

  document.addEventListener("pointerdown", () => cursor.classList.add("is-pressed"));
  document.addEventListener("pointerup", () => cursor.classList.remove("is-pressed"));
  document.addEventListener("dragend", () => cursor.classList.remove("is-pressed"));
  document.documentElement.addEventListener("mouseleave", () => setVisible(false));

  // An open dialog covers the whole page, so the cursor moves inside it.
  const dialog = document.querySelector("dialog");
  if (dialog) {
    new MutationObserver(() => {
      (dialog.open ? dialog : document.body).append(cursor);
      cursor.classList.remove("over-link");
    }).observe(dialog, { attributeFilter: ["open"] });
  }
}
