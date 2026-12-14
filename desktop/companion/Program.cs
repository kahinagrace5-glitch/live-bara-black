using System.Net;
using System.Net.WebSockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;

internal static class Program
{
    private const int Width = 640;
    private const int Height = 480;
    private const int RgbaBytes = Width * Height * 4;
    private const int BgrBytes = Width * Height * 3;
    private const string Prefix = "http://127.0.0.1:8765/";

    [DllImport("softcam.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern IntPtr scCreateCamera(int width, int height, float framerate);

    [DllImport("softcam.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern void scDeleteCamera(IntPtr camera);

    [DllImport("softcam.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern void scSendFrame(IntPtr camera, byte[] imageBits);

    private static async Task<int> Main()
    {
        Console.Title = "LIVE BARA BLACK — Caméra virtuelle";
        string pairingCode = RandomNumberGenerator.GetInt32(100000, 999999).ToString();
        Console.WriteLine("LIVE BARA BLACK — compagnon Windows");
        Console.WriteLine("Code de jumelage (à saisir dans le studio) : " + pairingCode);
        Console.WriteLine("Adresse locale : ws://127.0.0.1:8765/");
        Console.WriteLine("En attente. Ferme cette fenêtre pour arrêter le compagnon.");
        Console.WriteLine("La caméra virtuelle nécessite softcam.dll installé et enregistré.");
        
        IntPtr camera;
        try
        {
            camera = scCreateCamera(Width, Height, 30.0f);
        }
        catch (DllNotFoundException)
        {
            Console.WriteLine("ERREUR : softcam.dll introuvable. Aucun flux caméra n'est lancé.");
            Console.WriteLine("Installe d'abord le pilote Softcam x64 depuis ses sources officielles.");
            return 2;
        }
        if (camera == IntPtr.Zero)
        {
            Console.WriteLine("ERREUR : impossible de créer la caméra virtuelle.");
            return 3;
        }

        using var listener = new HttpListener();
        listener.Prefixes.Add(Prefix);
        try { listener.Start(); }
        catch (HttpListenerException ex)
        {
            scDeleteCamera(camera);
            Console.WriteLine("Impossible d'ouvrir le port local 8765 : " + ex.Message);
            return 4;
        }

        try
        {
            while (true)
            {
                var context = await listener.GetContextAsync();
                if (!context.Request.IsWebSocketRequest ||
                    context.Request.RemoteEndPoint?.Address.ToString() != "127.0.0.1")
                {
                    context.Response.StatusCode = 403;
                    context.Response.Close();
                    continue;
                }

                var origin = context.Request.Headers["Origin"] ?? "";
                if (origin != "https://kahinagrace5-glitch.github.io" &&
                    origin != "http://localhost" && origin != "http://127.0.0.1")
                {
                    context.Response.StatusCode = 403;
                    context.Response.Close();
                    continue;
                }

                var wsContext = await context.AcceptWebSocketAsync(null);
                using var socket = wsContext.WebSocket;
                var authBuffer = new byte[128];
                var authResult = await socket.ReceiveAsync(authBuffer, CancellationToken.None);
                string supplied = System.Text.Encoding.UTF8.GetString(authBuffer, 0, authResult.Count);
                if (authResult.MessageType != WebSocketMessageType.Text ||
                    supplied != pairingCode)
                {
                    await socket.CloseAsync(WebSocketCloseStatus.PolicyViolation, "Code incorrect", CancellationToken.None);
                    continue;
                }

                await socket.SendAsync(System.Text.Encoding.UTF8.GetBytes("PAIRED"),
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
                                throw new InvalidDataException("Trame vidéo invalide.");
                            received += part.Count;
                        } while (!part.EndOfMessage);

                        if (part.MessageType == WebSocketMessageType.Close) break;
                        if (received != RgbaBytes)
                            throw new InvalidDataException("Taille de trame incorrecte.");

                        // Le navigateur envoie RGBA. DirectShow Softcam attend du BGR.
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
        }
        finally
        {
            listener.Stop();
            scDeleteCamera(camera);
        }
    }
}
