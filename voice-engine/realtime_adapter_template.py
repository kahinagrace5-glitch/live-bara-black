"""
Template for a real RVC streaming adapter.

Implement this module on the GPU/CPU server only after integrating a streaming
RVC inference pipeline. Do not use this template as a fake voice converter.
The app loads it through:
    RVC_ENGINE_FACTORY=realtime_adapter:create_engine

Contract:
- input: one mono PCM signed 16-bit little-endian frame, 2048 samples at 48 kHz
- output: converted mono PCM signed 16-bit little-endian frame, exactly 2048 samples
- preserve converter state between frames; do not reinitialize the model per frame
- return converted speech only; never return the raw input as "converted"
- close() releases model and audio resources
"""


class RVCStreamingAdapter:
    def __init__(self):
        raise RuntimeError(
            "RVC streaming model is not installed. "
            "Implement model loading and stateful streaming inference first."
        )

    def convert_frame(self, pcm_frame: bytes) -> bytes:
        raise NotImplementedError(
            "Connect this method to the selected RVC streaming inference implementation."
        )

    def close(self):
        pass


def create_engine():
    return RVCStreamingAdapter()
