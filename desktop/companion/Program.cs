using System.Net;
using System.Net.WebSockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

internal static class Program
{
    private const int Width = 640;
    private const int Height = 480;
    private const int RgbaBytes = Width * Height * 4;
    private const int BgrBytes = Width * Height * 3;
    private const string Prefix = "http://127.0.0.1:8765/";
    private const string AllowedOrigin = "https://kahinagrace5-glitch.github.io";

    [DllImport("softcam.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern IntPtr scCreateCamera(int width, int height, float framerate);

    [DllImport("softcam.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern void scDeleteCamera(IntPtr camera);

    [DllImport("softcam.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern void scSendFrame(IntPtr camera, byte[] imageBits);

    private static async Task<int> Main()
    {
        Console.Title = "LIVE BARA BLACK — Caméra virtuelle";
        Console.CancelKeyPress += (_, e) => { e.Cancel = true; Environment.Exit(0); };

        string pairingCode = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
        Console.WriteLine("LIVE BARA BLACK — compagnon Windows");
        Console.WriteLine("Code de jumelage (à saisir dans le studio) : " + pairingCode);
        Console.WriteLine("Adresse locale : ws://127.0.0.1:8765/");
        Console.WriteLine("Le compagnon attend uniquement le rendu final du futur moteur d’identité.");
        Console.WriteLine("Aucune webcam n’est capturée ou transmise par ce programme.");

        IntPtr camera;
        try
        {
            camera = scCreateCamera(Width, Height, 30.0f);
        }
        catch (DllNotFoundException)
        {
            Console.WriteLine("ERREUR : softcam.dll introuvable. Aucun flux n’est lancé.");
            Console.WriteLine("Le pilote Softcam x64 doit être compilé et enregistré séparément.");
            return 2;
        }
        catch (BadImageFormatException)
        {
            Console.WriteLine("ERREUR : architecture incompatible. Utilise la version x64 de softcam.dll.");
            return 2;
        }
        catch (EntryPointNotFoundException)
        {
            Console.WriteLine("ERREUR : API Softcam incompatible. Vérifie la version de softcam.dll.");
            return 2;
        }

        if (camera == IntPtr.Zero)
        {
            Console.WriteLine("ERREUR : impossible de créer la caméra virtuelle.");
            return 3;
        }

        using var listener = new HttpListener();
        listener.Prefixes.Add(Prefix);
        try
        {
            listener.Start();
        }
        catch (HttpListenerException ex)
        {
            scDeleteCamera(camera);
            Console.WriteLine("Impossible d’ouvrir le port local 8765 : " + ex.Message);
            return 4;
        }

        Console.WriteLine("Compagnon démarré. Le moteur d’identité doit encore être intégré.");
        try
        {
            while (listener.IsListening)
            {
                HttpListenerContext context;
                try { context = await listener.GetContextAsync(); }
                catch (HttpListenerException) { break; }
                catch (ObjectDisposedException) { break; }

                if (!context.Request.IsWebSocketRequest ||
                    context.Request.RemoteEndPoint?.Address.ToString() != "127.0.0.1")
                {
                    context.Response.StatusCode = 403;
                    context.Response.Close();
                    continue;
                }

                string origin = context.Request.Headers["Origin"] ?? "";
                if (origin != AllowedOrigin && origin != "http://localhost" &&
                    origin != "http://127.0.0.1")
                {
                    context.Response.StatusCode = 403;
                    context.Response.Close();
                    continue;
                }

                try
                {
                    var wsContext = await context.AcceptWebSocketAsync(null);
                    using var socket = wsContext.WebSocket;

                    if (!await Authenticate(socket, pairingCode))
                    {
                        if (socket.State == WebSocketState.Open)
                            await socket.CloseAsync(WebSocketCloseStatus.PolicyViolation, "Code incorrect", CancellationToken.None);
                        continue;
                    }

                    await socket.SendAsync(
                        new ArraySegment<byte>(Encoding.UTF8.GetBytes("PAIRED")),
                        WebSocketMessageType.Text, true, CancellationToken.None);
                    Console.WriteLine("Studio LIVE BARA BLACK connecté.");

                    byte[] rgba = new byte[RgbaBytes];
                    byte[] bgr = new byte[BgrBytes];
                    try
                    {
                        while (socket.State == WebSocketState.Open)
                        {
                            int received = 0;
                            WebSocketReceiveResult part;
                            do
                            {
                                part = await socket.ReceiveAsync(
                                    new ArraySegment<byte>(rgba, received, rgba.Length - received),
                                    CancellationToken.None);

                                if (part.MessageType == WebSocketMessageType.Close) break;
                                if (part.MessageType != WebSocketMessageType.Binary ||
                                    received + part.Count > RgbaBytes)
                                    throw new InvalidDataException("Trame vidéo invalide ou trop grande.");

                                received += part.Count;
                            }
                            while (!part.EndOfMessage);

                            if (part.MessageType == WebSocketMessageType.Close) break;
                            if (received != RgbaBytes)
                                throw new InvalidDataException("Taille de trame incorrecte.");

                            // Le navigateur envoie RGBA. Softcam attend des pixels BGR.
                            for (int src = 0, dst = 0; src < RgbaBytes; src += 4)
                            {
                                bgr[dst++] = rgba[src + 2];
                                bgr[dst++] = rgba[src + 1];
                                bgr[dst++] = rgba[src];
                            }
                            scSendFrame(camera, bgr);
                        }
                    }
                    catch (Exception ex) when (ex is WebSocketException or InvalidDataException)
                    {
                        Console.WriteLine("Flux arrêté : " + ex.Message);
                    }
                    Console.WriteLine("Studio déconnecté.");
                }
                catch (WebSocketException ex)
                {
                    Console.WriteLine("Connexion WebSocket interrompue : " + ex.Message);
                }
            }
        }
        finally
        {
            listener.Stop();
            scDeleteCamera(camera);
        }

        return 0;
    }

    private static async Task<bool> Authenticate(WebSocket socket, string expectedCode)
    {
        byte[] buffer = new byte[32];
        int count = 0;
        WebSocketReceiveResult result;

        do
        {
            result = await socket.ReceiveAsync(
                new ArraySegment<byte>(buffer, count, buffer.Length - count),
                CancellationToken.None);

            if (result.MessageType != WebSocketMessageType.Text ||
                result.Count == 0 || count + result.Count > 6)
                return false;

            count += result.Count;
        }
        while (!result.EndOfMessage);

        return count == 6 &&
            CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(Encoding.UTF8.GetString(buffer, 0, count)),
                Encoding.UTF8.GetBytes(expectedCode));
    }
}
