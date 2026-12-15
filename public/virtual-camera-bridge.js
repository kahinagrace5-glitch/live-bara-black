/* LIVE BARA BLACK — pont local vers la caméra virtuelle Windows.
   Ne capture jamais la webcam. Seul le canvas final fourni explicitement par le futur moteur est accepté. */
(() => {
  let socket = null;
  let connectionTimer = null;
  const WIDTH = 640, HEIGHT = 480;

  const clearConnectionTimer = () => {
    if (connectionTimer !== null) clearTimeout(connectionTimer);
    connectionTimer = null;
  };

  window.BaraVirtualCameraBridge = {
    get connected() {
      return !!socket && socket.readyState === WebSocket.OPEN;
    },

    connect(code) {
      const pairingCode = String(code || "").trim();
      if (!/^\d{6}$/.test(pairingCode)) {
        return Promise.reject(new Error("Saisis le code à 6 chiffres affiché par le compagnon Windows."));
      }

      this.disconnect();

      return new Promise((resolve, reject) => {
        let settled = false;
        const current = new WebSocket("ws://127.0.0.1:8765/");
        socket = current;
        current.binaryType = "arraybuffer";

        const fail = message => {
          if (settled) return;
          settled = true;
          clearConnectionTimer();
          if (socket === current) socket = null;
          try { current.close(); } catch {}
          reject(new Error(message));
        };

        connectionTimer = setTimeout(() => {
          fail("Le compagnon Windows ne répond pas. Vérifie qu’il est lancé sur le même PC.");
        }, 7000);

        current.onopen = () => {
          if (socket === current && current.readyState === WebSocket.OPEN) {
            current.send(pairingCode);
          }
        };

        current.onmessage = event => {
          if (settled) return;
          if (event.data === "PAIRED") {
            settled = true;
            clearConnectionTimer();
            resolve(true);
          } else {
            fail("Réponse inattendue du compagnon Windows.");
          }
        };

        current.onerror = () => fail("Connexion impossible. Vérifie le compagnon Windows et l’autorisation d’accès local.");
        current.onclose = () => {
          clearConnectionTimer();
          if (!settled) fail("Le compagnon Windows a fermé la connexion ou a refusé le code.");
          if (socket === current) socket = null;
        };
      });
    },

    sendFrame(finalCanvas) {
      if (!this.connected) throw new Error("Compagnon Windows non connecté.");
      if (!(finalCanvas instanceof HTMLCanvasElement) ||
          finalCanvas.width !== WIDTH || finalCanvas.height !== HEIGHT) {
        throw new Error("Le rendu final doit être un canvas 640 × 480.");
      }

      const ctx = finalCanvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Impossible de lire le rendu final.");
      const pixels = ctx.getImageData(0, 0, WIDTH, HEIGHT);
      if (socket.bufferedAmount > WIDTH * HEIGHT * 8) {
        throw new Error("Le flux est momentanément trop chargé. Attends avant de renvoyer une image.");
      }
      socket.send(pixels.data.buffer.slice(0));
    },

    disconnect() {
      clearConnectionTimer();
      const oldSocket = socket;
      socket = null;
      if (oldSocket) {
        try {
          if (oldSocket.readyState === WebSocket.OPEN ||
              oldSocket.readyState === WebSocket.CONNECTING) {
            oldSocket.close(1000, "Studio arrêté");
          }
        } catch {}
      }
    }
  };

  window.addEventListener("beforeunload", () => window.BaraVirtualCameraBridge.disconnect());
})();
