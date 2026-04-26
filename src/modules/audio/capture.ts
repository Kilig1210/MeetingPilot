import { audioFrameBus } from "./event-bus";

const CHUNK_MS = 500;

type CaptureController = {
  stop: () => void;
};

const startRecorder = async (
  stream: MediaStream,
  source: "system" | "mic"
): Promise<CaptureController> => {
  const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
    ? "audio/webm;codecs=opus"
    : "audio/webm";
  const recorder = new MediaRecorder(stream, { mimeType });
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size <= 0) return;
    audioFrameBus.emit({
      source,
      chunk: event.data,
      timestamp: Date.now()
    });
  });
  recorder.start(CHUNK_MS);
  return {
    stop: () => {
      if (recorder.state !== "inactive") recorder.stop();
      stream.getTracks().forEach((track) => track.stop());
    }
  };
};

async function captureSystemAudio() {
  return navigator.mediaDevices.getDisplayMedia({
    video: false,
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      sampleRate: 16000
    }
  });
}

async function captureMicAudio() {
  return navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      sampleRate: 16000
    },
    video: false
  });
}

export async function startDualAudioCapture() {
  const [systemStream, micStream] = await Promise.all([
    captureSystemAudio(),
    captureMicAudio()
  ]);
  const [systemRecorder, micRecorder] = await Promise.all([
    startRecorder(systemStream, "system"),
    startRecorder(micStream, "mic")
  ]);
  return {
    stop: () => {
      systemRecorder.stop();
      micRecorder.stop();
    }
  };
}
