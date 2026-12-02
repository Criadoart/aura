// ----- Ayudantes -----
function porId(id) {
  return document.getElementById(id);
}

// Pone un "click" a un botón solo si el botón existe (así nada se rompe)
function alTocar(id, accion) {
  const elemento = porId(id);
  if (elemento) elemento.addEventListener("click", accion);
}

// ----- Cosas de la página -----
const portada = porId("portada");
const inicio = porId("inicio");
const pantallaCamara = porId("pantallaCamara");
const pantallaFinal = porId("final");
const video = porId("camara");
const marco = porId("marco");
const escenario = porId("escenario");
const mensaje = porId("mensaje");
const textoPaso = porId("paso");
const porcentaje = porId("porcentaje");
const relleno = porId("relleno");
const controles = porId("controles");
const revision = porId("revision");
const vista = porId("vista");
const fotoVista = porId("fotoVista");

// ----- Portada -> Inicio (va primero para que siempre funcione) -----
alTocar("botonComenzar", function () {
  portada.classList.add("oculto");
  inicio.classList.remove("oculto");
});

// ----- Memoria del programa -----
let paso = 0;             // 0 a 4 = foto 1 a 5, y 5 = terminado
let camaraUsada = "user"; // "user" = frontal, "environment" = trasera
let flujo = null;

// Colores de la barra: 0%, 20%, 40%, 60%, 80%, final
const colores = ["#ff4d4d", "#ff4d4d", "#ff9f1c", "#ffd60a", "#2ee66b", "#ffc83d"];

// ----- Las 5 formas (cada una más pequeña) -----
function formaActual(W, H) {
  const m = Math.min(W, H);
  const cx = W / 2;
  const cy = H / 2;

  if (paso === 0) {          // Rectángulo casi pantalla completa
    const caja = { x: W * 0.02, y: H * 0.02, w: W * 0.96, h: H * 0.96 };
    return { caja, trazar: (c) => c.rect(caja.x, caja.y, caja.w, caja.h) };
  }
  if (paso === 1) {          // Rectángulo mucho más cerrado
    const w = W * 0.68;
    const h = H * 0.6;
    const caja = { x: cx - w / 2, y: cy - h / 2, w: w, h: h };
    return { caja, trazar: (c) => c.rect(caja.x, caja.y, caja.w, caja.h) };
  }
  if (paso === 2) {          // Cuadrado pequeño
    const s = m * 0.5;
    const caja = { x: cx - s / 2, y: cy - s / 2, w: s, h: s };
    return { caja, trazar: (c) => c.rect(caja.x, caja.y, caja.w, caja.h) };
  }
  if (paso === 3) {          // Triángulo: mitad del cuadrado, en diagonal
    const s = m * 0.42;
    const x = cx - s / 2;
    const y = cy - s / 2;
    const caja = { x: x, y: y, w: s, h: s };
    return {
      caja,
      trazar: (c) => {
        c.moveTo(x, y);
        c.lineTo(x, y + s);
        c.lineTo(x + s, y + s);
        c.closePath();
      },
    };
  }
  // paso 4 (y 5): Círculo pequeño, bien centrado
  const r = m * 0.14;
  const caja = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 };
  return {
    caja,
    trazar: (c) => {
      c.moveTo(cx + r, cy);
      c.arc(cx, cy, r, 0, Math.PI * 2);
    },
  };
}

// ----- Dibujar el marco azul (lo de afuera de la forma) -----
function dibujarMarco() {
  if (!escenario || !marco) return;
  const W = escenario.clientWidth;
  const H = escenario.clientHeight;
  if (!W || !H) return;
  const dpr = window.devicePixelRatio || 1;
  marco.width = W * dpr;
  marco.height = H * dpr;
  const c = marco.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);

  const forma = formaActual(W, H);
  c.beginPath();
  c.rect(0, 0, W, H);
  forma.trazar(c);
  c.fillStyle = "#1887FF";
  c.shadowColor = "#00e5ff";
  c.shadowBlur = 22;
  c.fill("evenodd");
}

window.addEventListener("resize", dibujarMarco);
window.addEventListener("orientationchange", function () {
  setTimeout(dibujarMarco, 300);
});

// ----- Cámara -----
async function encenderCamara() {
  mensaje.textContent = "";
  try {
    if (flujo) flujo.getTracks().forEach((t) => t.stop());
    flujo = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: camaraUsada } },
      audio: false,
    });
    video.srcObject = flujo;
    video.classList.toggle("espejo", camaraUsada === "user");
  } catch (error) {
    mensaje.textContent = "No pude abrir la cámara 😢 Revisa el permiso.";
  }
}

// Cuando la cámara tiene tamaño, el escenario se adapta
if (video) {
  video.addEventListener("loadedmetadata", function () {
    const proporcion = video.videoWidth / video.videoHeight;
    escenario.style.setProperty("--proporcion", proporcion);
    dibujarMarco();
  });
}

// ----- Destello suave al tomar foto -----
function destello() {
  const flash = porId("flash");
  if (!flash) return;
  flash.classList.remove("activo");
  void flash.offsetWidth; // reinicia la animación
  flash.classList.add("activo");
}

// ----- Tomar la foto recortada con la forma -----
function tomarFoto() {
  if (!video.videoWidth) {
    mensaje.textContent = "La cámara todavía no está lista.";
    return;
  }
  destello();

  const W = escenario.clientWidth;
  const H = escenario.clientHeight;
  const vw = video.videoWidth;
  const vh = video.videoHeight;

  const escala = Math.max(W / vw, H / vh);
  const k = 1 / escala;
  const ox = (W - vw * escala) / 2;
  const oy = (H - vh * escala) / 2;

  // 1. Copiamos lo que se ve en pantalla
  const trabajo = document.createElement("canvas");
  trabajo.width = Math.round(W * k);
  trabajo.height = Math.round(H * k);
  const t = trabajo.getContext("2d");
  if (camaraUsada === "user") {
    t.translate(trabajo.width, 0);
    t.scale(-1, 1);
  }
  t.drawImage(video, ox * k, oy * k, vw, vh);

  // 2. Recortamos con la forma (afuera queda transparente)
  const forma = formaActual(W, H);
  const caja = forma.caja;
  const salida = document.createElement("canvas");
  salida.width = Math.round(caja.w * k);
  salida.height = Math.round(caja.h * k);
  const s = salida.getContext("2d");
  s.beginPath();
  s.setTransform(k, 0, 0, k, -caja.x * k, -caja.y * k);
  forma.trazar(s);
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.clip();
  s.drawImage(trabajo, -caja.x * k, -caja.y * k);

  // 3. Descargamos y mostramos la foto
  salida.toBlob(function (blob) {
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "aura-foto-" + (paso + 1) + ".png";
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();

    fotoVista.src = url;
    vista.classList.remove("oculto");
    controles.classList.add("oculto");
    mensaje.textContent = "¡Foto guardada! 📥";

    if (paso === 4) {
      // Última foto: la barra se llena y el mensaje sale solo
      paso = 5;
      actualizarAura();
      if (flujo) flujo.getTracks().forEach((t) => t.stop());
      setTimeout(function () {
        pantallaFinal.classList.remove("oculto");
      }, 1500);
    } else {
      revision.classList.remove("oculto");
    }
  }, "image/png");
}

// ----- Barra de aura y pasos -----
function actualizarAura() {
  const color = colores[Math.min(paso, 5)];
  if (paso >= 5) {
    porcentaje.textContent = "?";
    relleno.style.width = "100%";
  } else {
    porcentaje.textContent = paso * 20 + "%";
    relleno.style.width = paso * 20 + "%";
  }
  relleno.style.background = color;
  relleno.style.boxShadow = "0 0 20px " + color;
  porcentaje.style.color = color;
  textoPaso.textContent = "Foto " + Math.min(paso + 1, 5) + " de 5";
}

function volverACamara() {
  vista.classList.add("oculto");
  revision.classList.add("oculto");
  controles.classList.remove("oculto");
  mensaje.textContent = "";
  dibujarMarco();
}

// ----- Botones -----

// Inicio -> Cámara
alTocar("botonIniciar", function () {
  inicio.classList.add("oculto");
  pantallaCamara.classList.remove("oculto");
  actualizarAura();
  dibujarMarco();
  encenderCamara();
});

alTocar("botonCambiar", function () {
  camaraUsada = camaraUsada === "user" ? "environment" : "user";
  encenderCamara();
});

alTocar("boton", tomarFoto);

alTocar("botonRepetir", volverACamara);

alTocar("botonContinuar", function () {
  paso = paso + 1;
  actualizarAura();
  volverACamara();
});

// "Entendido": el aura vuelve a 0% y el ciclo comienza de nuevo
alTocar("botonEntendido", function () {
  paso = 0;
  pantallaFinal.classList.add("oculto");
  pantallaCamara.classList.add("oculto");
  inicio.classList.remove("oculto");
  actualizarAura();
  volverACamara();
});

// ----- Partículas de la portada (al final, para no estorbar) -----
const capaParticulas = porId("particulas");
if (capaParticulas) {
  for (let i = 0; i < 30; i++) {
    const punto = document.createElement("span");
    const tamano = 3 + Math.random() * 5;
    punto.style.width = tamano + "px";
    punto.style.height = tamano + "px";
    punto.style.left = Math.random() * 100 + "%";
    punto.style.animationDuration = 6 + Math.random() * 8 + "s";
    punto.style.animationDelay = Math.random() * 8 + "s";
    capaParticulas.appendChild(punto);
  }
}