import { useCallback, useEffect, useRef, useState } from 'react';

export interface RecordedVoice {
  dataUrl: string;
  duration: number;
  waveform: number[];
}

const LIVE_BAR_COUNT = 24;

export function useVoiceRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [liveLevels, setLiveLevels] = useState<number[]>(() =>
    Array.from({ length: LIVE_BAR_COUNT }, () => 0.16)
  );
  const [recordedVoice, setRecordedVoice] = useState<RecordedVoice | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const startedAtRef = useRef<number>(0);
  const capturedWaveformRef = useRef<number[]>([]);
  const cancelledRef = useRef<boolean>(false);

  const cleanupMedia = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    mediaRecorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, [cleanupMedia]);

  const downsampleWaveform = (samples: number[], targetCount = 24): number[] => {
    if (samples.length === 0) {
      return Array.from({ length: targetCount }, () => 0.35);
    }
    const result: number[] = [];
    const step = samples.length / targetCount;
    for (let i = 0; i < targetCount; i += 1) {
      const start = Math.floor(i * step);
      const end = Math.max(start + 1, Math.floor((i + 1) * step));
      let sum = 0;
      for (let j = start; j < end && j < samples.length; j += 1) {
        sum += samples[j];
      }
      const avg = sum / Math.max(1, end - start);
      result.push(Math.max(0.16, Math.min(1, avg)));
    }
    return result;
  };

  const startRecording = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      capturedWaveformRef.current = [];
      cancelledRef.current = false;
      setRecordedVoice(null);

      const mimeOptions = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedMime = mimeOptions.find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      // Live audio analyser for smooth reactive bars
      try {
        const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioCtx = new AudioContextClass();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        audioCtxRef.current = audioCtx;
        analyserRef.current = analyser;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const sampleLevels = () => {
          if (!analyserRef.current) return;
          analyserRef.current.getByteFrequencyData(dataArray);
          let total = 0;
          for (let i = 0; i < dataArray.length; i += 1) {
            total += dataArray[i];
          }
          const normalized = Math.max(0.15, Math.min(1, (total / dataArray.length / 255) * 2.1));
          capturedWaveformRef.current.push(normalized);
          setLiveLevels((prev) => [...prev.slice(1), normalized]);
          rafRef.current = window.requestAnimationFrame(sampleLevels);
        };
        rafRef.current = window.requestAnimationFrame(sampleLevels);
      } catch {
        // Fallback if Web Audio API fails
      }

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const duration = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
        const finalWaveform = downsampleWaveform(capturedWaveformRef.current, 24);
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        cleanupMedia();
        setIsRecording(false);
        setElapsedSeconds(0);

        if (cancelledRef.current || blob.size === 0) {
          return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            setRecordedVoice({
              dataUrl: reader.result,
              duration,
              waveform: finalWaveform,
            });
          }
        };
        reader.readAsDataURL(blob);
      };

      startedAtRef.current = Date.now();
      setElapsedSeconds(0);
      setIsRecording(true);
      recorder.start(150);

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setElapsedSeconds(secs);
        if (secs >= 120 && mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 250);
    } catch {
      cleanupMedia();
      setIsRecording(false);
      setError('Microphone access was denied. Enable mic permissions to record voice notes.');
    }
  }, [cleanupMedia]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupMedia();
      setIsRecording(false);
      setElapsedSeconds(0);
    }
  }, [cleanupMedia]);

  const clearRecordedVoice = useCallback(() => {
    setRecordedVoice(null);
    setError(null);
  }, []);

  return {
    isRecording,
    elapsedSeconds,
    liveLevels,
    recordedVoice,
    error,
    startRecording,
    stopRecording,
    cancelRecording,
    clearRecordedVoice,
  };
}
