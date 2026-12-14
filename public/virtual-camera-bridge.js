/* LIVE BARA BLACK — pont de caméra virtuelle locale.
   Ne capture jamais la webcam. Seul un canvas de rendu final explicitement fourni peut être envoyé. */
(() => {
  let socket = null;
  const WIDTH = 640, HEIGHT = 480;
  window.BaraVirtualCameraBridge = {
    get connected() { return !!socket && socket.readyState === WebSocket.OPEN; },
    connect(code) {
      return new Promise((resolve, reject) => {
        if (!/^\d{6}$/.test(String(code || ""))) return reject(new Error("Saisis le code à 6 chiffres affiché par le compagnon Windows."));
        if (socket) { try { socket.close(); } catch {} }
        socket = new WebSocket("ws://127.0.0.1:8765/");
        socket.binaryType = "arraybuffer";
        const timeout = setTimeout(() => { try { socket.close(); } catch {} reject(new Error("Le compagnon Windows ne répond pas sur le PC.")); }, 7000);
        socket.onopen = () => socket.send(String(code));
        socket.onmessage = event => {
          if (event.data === "PAIRED") { clearTimeout(timeout); resolve(true); }
          else { clearTimeout(timeout); reject(new Error("Réponse inattendue du compagnon.")); }
        };
        socket.onerror = () => { clearTimeout(timeout); reject(new Error("Connexion impossible. Vérifie que le compagnon Windows est lancé sur ce même PC.")); };
        socket.onclose = () => { clearTimeout(timeout); };
      });
    },
    sendFrame(finalCanvas) {
      if (!this.connected) throw new Error("Caméra virtuelle non connectée.");
      if (!(finalCanvas instanceof HTMLCanvasElement) || finalCanvas.width !== WIDTH || finalCanvas.height !== HEIGHT)
        throw new Error("Le rendu final doit être un canvas 640 × 480.");
      const ctx = finalCanvas.getContext("2d", {willReadFrequently:true});
      const pixels = ctx.getImageData(0, 0, WIDTH, HEIGHT);
      socket.send(pixels.data.buffer.slice(0));
    },
    disconnect() {
      if (socket) { try { socket.close(1000, "Studio arrêté"); } catch {} }
      socket = null;
    }
  };
  window.addEventListener("beforeunload", () => window.BaraVirtualCameraBridge.disconnect());
})();