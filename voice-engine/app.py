import os
import asyncio
import hmac
import shutil
import tempfile
from pathlib import Path
from typing import Optional

import torch
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile, BackgroundTasks, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from melo.api import TTS
from openvoice import se_extractor
from openvoice.api import ToneColorConverter

APP_NAME = "LIVE BARA BLACK Voice Engine"
MODEL_ROOT = Path(os.getenv("OPENVOICE_MODEL_ROOT", "./checkpoints_v2"))
API_TOKEN = os.getenv("VOICE_ENGINE_API_TOKEN", "")
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_TEXT_LENGTH = 500
SUPPORTED_LANGUAGES = {"EN_NEWEST", "EN", "ES", "FR", "ZH", "JP", "KR"}

app = FastAPI(title=APP_NAME, version="0.1.0")
device = "cuda:0" if torch.cuda.is_available() else "cpu"
converter: Optional[ToneColorConverter] = None
tts_models = {}


@app.on_event("startup")
def load_models():
    global converter, tts_models
    converter_dir = MODEL_ROOT / "converter"
    config = converter_dir / "config.json"
    checkpoint = converter_dir / "checkpoint.pth"
    if not config.exists() or not checkpoint.exists():
        # The API stays alive so deployment health checks can explain missing weights.
        return
    converter = ToneColorConverter(str(config), device=device)
    converter.load_ckpt(str(checkpoint))


@app.get("/health")
def health():
    factory_path = os.getenv("RVC_ENGINE_FACTORY", "").strip()
    adapter_configured = bool(factory_path and ":" in factory_path)
    return {
        "success": True,
        "service": APP_NAME,
        "model_loaded": converter is not None,
        # Configuration alone does not prove that an RVC model can be loaded
        # or that real-time inference works; keep readiness false until tested.
        "realtime_engine_configured": adapter_configured,
        "realtime_conversion_ready": False,
        "realtime_status": (
            "RVC adapter path configured; model loading and streaming inference are not verified."
            if adapter_configured
            else "No RVC streaming adapter configured."
        ),
        "device": device,
        "supported_languages": sorted(SUPPORTED_LANGUAGES),
    }


def remove_temp_dir(path: str):
    shutil.rmtree(path, ignore_errors=True)


@app.post("/v1/voice/clone")
async def clone_voice(
    background_tasks: BackgroundTasks,
    text: str = Form(...),
    language: str = Form("FR"),
    consent: bool = Form(False),
    audio: UploadFile = File(...),
    authorization: Optional[str] = Header(None),
):
    if not API_TOKEN:
        raise HTTPException(503, "VOICE_ENGINE_API_TOKEN is not configured.")
    if authorization != f"Bearer {API_TOKEN}":
        raise HTTPException(401, "Unauthorized.")
    if consent is not True:
        raise HTTPException(400, "Explicit voice-use permission is required.")
    if converter is None:
        raise HTTPException(503, "OpenVoice V2 model weights are not installed.")
    if language not in SUPPORTED_LANGUAGES:
        raise HTTPException(400, "Unsupported language.")
    text = text.strip()
    if not text or len(text) > MAX_TEXT_LENGTH:
        raise HTTPException(400, f"Text must contain 1 to {MAX_TEXT_LENGTH} characters.")
    if not audio.content_type or not audio.content_type.startswith("audio/"):
        raise HTTPException(415, "Upload an audio file. Extract video audio in the browser first.")

    temp_dir = tempfile.mkdtemp(prefix="lbb-voice-")
    temp_path = Path(temp_dir)
    try:
        input_path = temp_path / "reference-audio"
        size = 0
        with input_path.open("wb") as out:
            while True:
                chunk = await audio.read(1024 * 1024)
                if not chunk:
                    break
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    raise HTTPException(413, "Audio file exceeds the 15 MB limit.")
                out.write(chunk)
        if size < 1024:
            raise HTTPException(400, "Audio file is empty or too small.")

        # MeloTTS provides the base French speech; OpenVoice transfers the
        # permitted reference speaker's tone color to that generated speech.
        tts = tts_models.get(language)
        if tts is None:
            tts = TTS(language=language, device=device)
            tts_models[language] = tts
        speaker_ids = tts.hps.data.spk2id
        if not speaker_ids:
            raise HTTPException(503, "No base speaker is available for this language.")
        speaker_name, speaker_id = next(iter(speaker_ids.items()))
        source_se_path = MODEL_ROOT / "base_speakers" / "ses" / f"{speaker_name.lower().replace('_', '-')}.pth"
        if not source_se_path.exists():
            raise HTTPException(503, f"Base speaker embedding is missing: {source_se_path.name}")
        source_se = torch.load(str(source_se_path), map_location=device)

        target_se, _ = se_extractor.get_se(
            str(input_path), converter, target_dir=str(temp_path / "processed"), vad=True
        )
        base_path = temp_path / "base.wav"
        output_path = temp_path / "live-bara-black-voice.wav"
        tts.tts_to_file(text, speaker_id, str(base_path), speed=1.0)
        converter.convert(
            audio_src_path=str(base_path),
            src_se=source_se,
            tgt_se=target_se,
            output_path=str(output_path),
            message="@LIVE-BARA-BLACK",
        )
        background_tasks.add_task(remove_temp_dir, temp_dir)
        return FileResponse(
            output_path,
            media_type="audio/wav",
            filename="live-bara-black-voice.wav",
            background=background_tasks,
        )
    except HTTPException:
        remove_temp_dir(temp_dir)
        raise
    except Exception as exc:
        remove_temp_dir(temp_dir)
        raise HTTPException(500, f"Voice processing failed: {type(exc).__name__}") from exc
    finally:
        await audio.close()


@app.websocket("/ws/audio")
async def realtime_audio(websocket: WebSocket):
    """
    Binary protocol:
      1) JSON handshake: {"token": "...", "consent": true, "format": "pcm_s16le", "sample_rate": 48000, "frame_samples": 2048}
      2) Binary frames: exactly 2048 mono PCM16 samples (4096 bytes)
      3) Binary response: same frame size, converted audio only
    A configured adapter is required. Without one, no microphone audio is accepted.
    """
    await websocket.accept()
    engine = None
    try:
        handshake = await websocket.receive_json()
        if not isinstance(handshake, dict):
            await websocket.send_json({"type": "error", "code": "INVALID_HANDSHAKE"})
            await websocket.close(code=4400)
            return
        supplied_token = handshake.get("token")
        if (
            not API_TOKEN
            or not isinstance(supplied_token, str)
            or not hmac.compare_digest(supplied_token, API_TOKEN)
        ):
            await websocket.send_json({"type": "error", "code": "UNAUTHORIZED"})
            await websocket.close(code=4401)
            return
        if handshake.get("consent") is not True:
            await websocket.send_json({"type": "error", "code": "CONSENT_REQUIRED"})
            await websocket.close(code=4403)
            return
        if (
            handshake.get("format") != "pcm_s16le"
            or handshake.get("sample_rate") != 48000
            or handshake.get("frame_samples") != 2048
        ):
            await websocket.send_json({"type": "error", "code": "UNSUPPORTED_AUDIO_FORMAT"})
            await websocket.close(code=4400)
            return

        factory_path = os.getenv("RVC_ENGINE_FACTORY", "")
        if not factory_path or ":" not in factory_path:
            await websocket.send_json({
                "type": "error",
                "code": "REALTIME_ENGINE_NOT_CONFIGURED",
                "message": "Aucun adaptateur RVC temps réel n'est configuré. Aucun audio n'a été traité."
            })
            await websocket.close(code=1013)
            return

        import importlib
        module_name, factory_name = factory_path.split(":", 1)
        factory = getattr(importlib.import_module(module_name), factory_name)
        engine = factory()
        await websocket.send_json({
            "type": "ready",
            "format": "pcm_s16le",
            "sample_rate": 48000,
            "frame_samples": 2048
        })

        while True:
            frame = await websocket.receive_bytes()
            if len(frame) != 4096:
                await websocket.send_json({"type": "error", "code": "INVALID_FRAME_SIZE"})
                await websocket.close(code=4400)
                return
            # Sequential processing bounds memory and prevents a growing latency queue.
            converted = await asyncio.to_thread(engine.convert_frame, frame)
            if not isinstance(converted, (bytes, bytearray)) or len(converted) != 4096:
                await websocket.send_json({"type": "error", "code": "INVALID_ENGINE_OUTPUT"})
                await websocket.close(code=1011)
                return
            await websocket.send_bytes(bytes(converted))
    except WebSocketDisconnect:
        return
    except Exception as exc:
        try:
            await websocket.send_json({"type": "error", "code": "STREAM_FAILED", "message": type(exc).__name__})
            await websocket.close(code=1011)
        except Exception:
            pass
    finally:
        if engine is not None:
            close = getattr(engine, "close", None)
            if callable(close):
                try:
                    await asyncio.to_thread(close)
                except Exception:
                    pass
