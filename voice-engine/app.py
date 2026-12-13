import os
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
    return {
        "success": True,
        "service": APP_NAME,
        "model_loaded": converter is not None,
        "realtime_conversion_ready": False,
        "realtime_status": "RVC streaming inference is not installed or configured.",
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
    Reserved real-time PCM endpoint.
    It deliberately refuses audio until an RVC streaming worker is installed.
    It never echoes raw microphone audio as if it were converted.
    """
    await websocket.accept()
    try:
        handshake = await websocket.receive_json()
        if not API_TOKEN or handshake.get("token") != API_TOKEN:
            await websocket.send_json({"type": "error", "code": "UNAUTHORIZED", "message": "Session non autorisée."})
            await websocket.close(code=4401)
            return
        if handshake.get("consent") is not True:
            await websocket.send_json({"type": "error", "code": "CONSENT_REQUIRED", "message": "Autorisation explicite de la voix requise."})
            await websocket.close(code=4403)
            return
        await websocket.send_json({
            "type": "error",
            "code": "REALTIME_ENGINE_NOT_CONFIGURED",
            "message": "Le protocole microphone est réservé, mais le moteur RVC temps réel n'est pas encore installé. Aucun audio ne sera traité."
        })
        await websocket.close(code=1013)
    except WebSocketDisconnect:
        return
    except Exception:
        try:
            await websocket.close(code=1011)
        except Exception:
            pass
