"""Run with: python -m unittest discover -s tests -v"""
import unittest

from realtime_protocol import (
    AUDIO_FORMAT,
    FRAME_BYTES,
    FRAME_SAMPLES,
    SAMPLE_RATE,
    is_valid_engine_output,
    is_valid_pcm_frame,
    validate_handshake,
)


class RealtimeProtocolTests(unittest.TestCase):
    def setUp(self):
        self.valid = {
            "token": "test-secret",
            "consent": True,
            "format": AUDIO_FORMAT,
            "sample_rate": SAMPLE_RATE,
            "frame_samples": FRAME_SAMPLES,
        }

    def test_accepts_valid_handshake(self):
        self.assertIsNone(validate_handshake(self.valid, "test-secret"))

    def test_rejects_non_object_handshake(self):
        self.assertEqual(validate_handshake([], "test-secret"), "INVALID_HANDSHAKE")

    def test_rejects_wrong_token(self):
        payload = dict(self.valid, token="wrong")
        self.assertEqual(validate_handshake(payload, "test-secret"), "UNAUTHORIZED")

    def test_rejects_missing_server_token(self):
        self.assertEqual(validate_handshake(self.valid, ""), "UNAUTHORIZED")

    def test_requires_explicit_consent(self):
        payload = dict(self.valid, consent=1)
        self.assertEqual(validate_handshake(payload, "test-secret"), "CONSENT_REQUIRED")

    def test_rejects_wrong_sample_rate(self):
        payload = dict(self.valid, sample_rate=44100)
        self.assertEqual(validate_handshake(payload, "test-secret"), "UNSUPPORTED_AUDIO_FORMAT")

    def test_requires_exact_pcm_frame_size(self):
        self.assertEqual(FRAME_BYTES, 4096)
        self.assertTrue(is_valid_pcm_frame(b"\x00" * FRAME_BYTES))
        self.assertFalse(is_valid_pcm_frame(b"\x00" * (FRAME_BYTES - 1)))
        self.assertFalse(is_valid_pcm_frame("not audio"))

    def test_rejects_invalid_engine_output(self):
        self.assertTrue(is_valid_engine_output(b"\x00" * FRAME_BYTES))
        self.assertFalse(is_valid_engine_output(b"\x00" * 12))
        self.assertFalse(is_valid_engine_output(None))


if __name__ == "__main__":
    unittest.main()
