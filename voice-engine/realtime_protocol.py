"""Small, dependency-free validation helpers for the LIVE BARA BLACK audio stream."""
import hmac

AUDIO_FORMAT = "pcm_s16le"
SAMPLE_RATE = 48_000
FRAME_SAMPLES = 2_048
BYTES_PER_SAMPLE = 2
FRAME_BYTES = FRAME_SAMPLES * BYTES_PER_SAMPLE


def validate_handshake(payload, expected_token):
    """Return an error code, or None when the handshake is valid."""
    if not isinstance(payload, dict):
        return "INVALID_HANDSHAKE"

    supplied_token = payload.get("token")
    if (
        not isinstance(expected_token, str)
        or not expected_token
        or not isinstance(supplied_token, str)
        or not hmac.compare_digest(supplied_token, expected_token)
    ):
        return "UNAUTHORIZED"

    if payload.get("consent") is not True:
        return "CONSENT_REQUIRED"

    if (
        payload.get("format") != AUDIO_FORMAT
        or payload.get("sample_rate") != SAMPLE_RATE
        or payload.get("frame_samples") != FRAME_SAMPLES
    ):
        return "UNSUPPORTED_AUDIO_FORMAT"

    return None


def is_valid_pcm_frame(frame):
    return isinstance(frame, (bytes, bytearray)) and len(frame) == FRAME_BYTES


def is_valid_engine_output(frame):
    # Do not accept memoryviews or arbitrary objects from a model adapter.
    return isinstance(frame, (bytes, bytearray)) and len(frame) == FRAME_BYTES
