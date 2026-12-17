import { useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { Pause, Play } from 'lucide-react';

interface AudioPlayerProps {
  src: string;
  durationHint?: number;
  waveform?: number[];
  variant?: 'outgoing' | 'incoming' | 'preview';
}

const DEFAULT_BARS = [
  0.28, 0.52, 0.4, 0.74, 0.62, 0.9, 0.48, 0.36, 0.68, 0.84, 0.55, 0.42, 0.76, 0.64,
  0.34, 0.58, 0.82, 0.46, 0.66, 0.44, 0.72, 0.5, 0.38, 0.6,
];

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const AudioPlayer: React.FC<AudioPlayerProps> = ({
  src,
  durationHint = 0,
  waveform,
  variant = 'incoming',
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationHint);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);

  const bars = useMemo(() => {
    if (waveform && waveform.length >= 12) {
      return waveform.slice(0, 28);
    }
    return DEFAULT_BARS;
  }, [waveform]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(durationHint);
  }, [src, durationHint]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };

    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('durationchange', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('durationchange', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
    };
  }, []);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        audio.playbackRate = playbackRate;
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    const effectiveDuration = duration > 0 ? duration : durationHint;
    if (!audio || effectiveDuration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = ratio * effectiveDuration;
    audio.currentTime = targetTime;
    setCurrentTime(targetTime);
  };

  const cycleRate = () => {
    const nextRate: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const effectiveDuration = duration > 0 ? duration : durationHint;
  const progress = effectiveDuration > 0 ? Math.min(1, currentTime / effectiveDuration) : 0;

  const playBtnClasses =
    variant === 'outgoing'
      ? 'bg-white text-[#0071E3] hover:bg-white/90'
      : 'bg-[#0071E3] text-white hover:bg-[#0A7FF5]';

  const activeBarColor =
    variant === 'outgoing' ? 'bg-white' : 'bg-[#0A84FF]';
  const inactiveBarColor =
    variant === 'outgoing' ? 'bg-white/35' : 'bg-white/20';
  const metaTextColor =
    variant === 'outgoing' ? 'text-white/85' : 'text-[#A1A1AA]';
  const rateBtnClasses =
    variant === 'outgoing'
      ? 'bg-white/15 text-white hover:bg-white/25'
      : 'bg-white/[0.07] text-[#D4D4D8] hover:bg-white/[0.12]';

  return (
    <div className="flex items-center gap-3 min-w-[230px] sm:min-w-[270px] select-none">
      <audio ref={audioRef} src={src} preload="metadata" className="hidden" />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Pause voice message' : 'Play voice message'}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${playBtnClasses}`}
      >
        {isPlaying ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current translate-x-[1px]" />
        )}
      </button>

      <div className="flex-1 flex flex-col gap-1.5 min-w-0">
        <div
          role="slider"
          tabIndex={0}
          aria-label="Audio playback progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(effectiveDuration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={handleSeek}
          onKeyDown={(e) => {
            const audio = audioRef.current;
            if (!audio || effectiveDuration <= 0) return;
            if (e.key === 'ArrowRight') {
              audio.currentTime = Math.min(effectiveDuration, audio.currentTime + 2);
            } else if (e.key === 'ArrowLeft') {
              audio.currentTime = Math.max(0, audio.currentTime - 2);
            }
          }}
          className="h-7 flex items-center gap-[3px] cursor-pointer group focus-visible:outline-none"
        >
          {bars.map((amp, index) => {
            const barRatio = (index + 0.5) / bars.length;
            const isPlayed = barRatio <= progress;
            const heightPct = Math.max(22, Math.round(amp * 100));
            return (
              <span
                key={index}
                style={{ height: `${heightPct}%` }}
                className={`flex-1 rounded-full transition-colors duration-100 ${
                  isPlayed ? activeBarColor : inactiveBarColor
                } group-hover:opacity-95`}
              />
            );
          })}
        </div>

        <div className={`flex items-center justify-between text-[11px] font-mono-tabular ${metaTextColor}`}>
          <span>
            {formatDuration(isPlaying || currentTime > 0 ? currentTime : effectiveDuration)}
          </span>
          {effectiveDuration > 0 && (isPlaying || currentTime > 0) && (
            <span className="opacity-70">/ {formatDuration(effectiveDuration)}</span>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={cycleRate}
        aria-label={`Playback speed ${playbackRate}x`}
        className={`px-2 py-1 rounded-lg text-[11px] font-mono-tabular font-medium shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${rateBtnClasses}`}
      >
        {playbackRate}x
      </button>
    </div>
  );
};
