
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AppState, CapturedPhoto } from './types';
import { FILTERS, SHUTTER_SOUND_URL } from './constants';
import PhotoFrame from './components/PhotoFrame';

declare var html2canvas: any;

const App: React.FC = () => {
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [appState, setAppState] = useState<AppState>(AppState.LOADING);
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [currentFilterIndex, setCurrentFilterIndex] = useState(0);
  const [isCapturing, setIsCapturing] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isAutoMode, setIsAutoMode] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [initProgress, setInitProgress] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const collageRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const currentFilter = FILTERS[currentFilterIndex];

  const loadingMessages = [
    "DEVELOPING FILM",
    "FIXING EMULSION",
    "RECALIBRATING OPTICS",
    "FINALIZING ROLL"
  ];

  useEffect(() => {
    if (isDarkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [isDarkMode]);

  useEffect(() => {
    if (appState === AppState.LOADING) {
      setInitProgress(0);
      const interval = setInterval(() => {
        setInitProgress(prev => {
          const next = prev + Math.random() * 8;
          if (next >= 100) {
            clearInterval(interval);
            setTimeout(() => setAppState(AppState.START), 500);
            return 100;
          }
          return next;
        });
      }, 150);
      return () => clearInterval(interval);
    }
  }, [appState]);

  useEffect(() => {
    if (isGenerating) {
      setGenerationProgress(0);
      const interval = setInterval(() => {
        setLoadingStep(s => (s + 1) % loadingMessages.length);
      }, 800);

      const progressInterval = setInterval(() => {
        setGenerationProgress(p => {
          if (p >= 95) return p;
          return p + Math.random() * 5;
        });
      }, 100);

      return () => {
        clearInterval(interval);
        clearInterval(progressInterval);
      };
    }
  }, [isGenerating]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  };

  const startCamera = async () => {
    stopCamera();
    setCameraError(null);
    setCameraReady(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError("BROWSER NOT SUPPORTED");
      return;
    }

    let lastError: any = null;

    const tryStream = async (constraints: MediaStreamConstraints) => {
      try {
        console.log("Requesting constraints:", constraints);
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try {
            await videoRef.current.play();
          } catch (e) {
            console.warn("Play interrupted", e);
          }

          return new Promise<boolean>((resolve) => {
            let attempts = 0;
            const check = () => {
              if (videoRef.current && (videoRef.current.videoWidth > 0 || videoRef.current.currentTime > 0)) {
                setCameraReady(true);
                resolve(true);
              } else if (attempts < 60) {
                attempts++;
                setTimeout(check, 50);
              } else {
                if (videoRef.current && videoRef.current.srcObject) {
                  setCameraReady(true);
                  resolve(true);
                } else {
                  resolve(false);
                }
              }
            };
            check();
          });
        }
        return false;
      } catch (err) {
        console.warn("Stream failed:", err);
        lastError = err;
        return false;
      }
    };

    // Attempt 1: High quality
    let success = await tryStream({
      video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false
    });

    // Attempt 2: Standard quality
    if (!success) {
      success = await tryStream({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
    }

    // Attempt 3: Minimum requirements
    if (!success) {
      success = await tryStream({
        video: true,
        audio: false
      });
    }

    if (!success) {
      setCameraError(`LENS_ERROR: ${lastError?.name || 'UNKNOWN'}`);
    }
  };

  // Trigger camera start when shooting state is active
  useEffect(() => {
    if (appState === AppState.SHOOTING) {
      startCamera();
      return () => stopCamera();
    }
  }, [appState, facingMode]);

  const takeSingleShot = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || !cameraReady || photos.length >= 6 || isCapturing) return null;

    return new Promise<CapturedPhoto | null>((resolve) => {
      setIsCapturing(true);

      const flash = document.getElementById('flash-unit');
      flash?.classList.add('active');

      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => { });
      }

      const captureAttempt = (attemptsRemaining: number) => {
        const video = videoRef.current;
        const canvas = canvasRef.current;

        if (!video || !canvas) {
          setIsCapturing(false);
          flash?.classList.remove('active');
          resolve(null);
          return;
        }

        // Verify video is actually producing frames (currentTime should be moving if we wait a bit)
        if (video.readyState < 2 || video.videoWidth === 0 || video.paused) {
          if (attemptsRemaining > 0) {
            setTimeout(() => captureAttempt(attemptsRemaining - 1), 150);
          } else {
            console.warn("Capture failed: video stream inactive");
            setIsCapturing(false);
            flash?.classList.remove('active');
            resolve(null);
          }
          return;
        }

        const context = canvas.getContext('2d');
        if (context) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;

          context.save();
          if (facingMode === 'user') {
            context.translate(canvas.width, 0);
            context.scale(-1, 1);
          }
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          context.restore();

          // Liveness Check: Ensure the frame isn't a solid placeholder
          const pixelData = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let isSolid = true;
          const r = pixelData[0], g = pixelData[1], b = pixelData[2];
          for (let i = 0; i < 1000; i += 40) { // Sample 25 pixels
            if (pixelData[i] !== r || pixelData[i + 1] !== g || pixelData[i + 2] !== b) {
              isSolid = false;
              break;
            }
          }

          if (isSolid && attemptsRemaining > 0) {
            console.warn("Solid frame detected (hardware warming up), retrying...");
            setTimeout(() => captureAttempt(attemptsRemaining - 1), 300);
            return;
          }

          // Generate data URL
          const dataUrl = canvas.toDataURL('image/jpeg', 0.92);

          // Real photos are usually > 10KB minimum. 
          // A blank or "dummy" canvas might produce a very small string or a specific placeholder.
          // We increased the threshold to 15000 to be safer.
          if (dataUrl.length < 15000 && attemptsRemaining > 0) {
            console.warn("Captured data seems invalid/placeholder, retrying...", dataUrl.length);
            setTimeout(() => captureAttempt(attemptsRemaining - 1), 250);
            return;
          }

          const newPhoto: CapturedPhoto = {
            id: Date.now() + Math.random(),
            dataUrl: dataUrl,
            filter: FILTERS[currentFilterIndex],
            timestamp: `${new Date().getFullYear()}`,
            hasLightLeak: Math.random() > 0.7
          };

          setPhotos(prev => {
            if (prev.length >= 6) return prev;
            const updated = [...prev, newPhoto];
            if (updated.length === 6) {
              setTimeout(() => setAppState(AppState.COLLAGE), 800);
            }
            return updated;
          });

          setCurrentFilterIndex(prev => (prev + 1) % FILTERS.length);
          flash?.classList.remove('active');

          setTimeout(() => {
            setIsCapturing(false);
            resolve(newPhoto);
          }, 150);
        } else {
          setIsCapturing(false);
          flash?.classList.remove('active');
          resolve(null);
        }
      };

      // Start capture sequence after a tiny delay for flash/sync
      setTimeout(() => captureAttempt(15), 50);
    });
  }, [currentFilterIndex, cameraReady, facingMode, photos.length, isCapturing]);

  const startAutoSession = async () => {
    if (isAutoMode || photos.length >= 6 || !cameraReady) return;
    setIsAutoMode(true);
    const remaining = 6 - photos.length;
    for (let i = 0; i < remaining; i++) {
      for (let count = 3; count > 0; count--) {
        setCountdown(count);
        await new Promise(r => setTimeout(r, 1000));
      }
      setCountdown(null);
      const photo = await takeSingleShot();
      if (!photo) {
        // If capture failed, try one more time with a longer delay
        await new Promise(r => setTimeout(r, 500));
        await takeSingleShot();
      }
      if (i < remaining - 1) await new Promise(r => setTimeout(r, 600));
    }
    setIsAutoMode(false);
  };

  const download = async () => {
    if (!collageRef.current) return;
    setIsGenerating(true);
    try {
      await new Promise(r => setTimeout(r, 1500));
      const element = collageRef.current;
      const canvas = await html2canvas(element, {
        scale: 3,
        useCORS: true,
        backgroundColor: isDarkMode ? '#0a0a0a' : '#ffffff',
      });
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `NILA-STUDIO-${Date.now()}.png`;
      link.click();

      setTimeout(() => {
        setPhotos([]);
        setAppState(AppState.START);
        setIsGenerating(false);
      }, 1000);
    } catch (e) {
      console.error("Download failed", e);
      setIsGenerating(false);
      alert("Export failed.");
    }
  };

  return (
    <div className="app-container">
      <audio ref={audioRef} src={SHUTTER_SOUND_URL} preload="auto" />

      <div className="studio-bg-marquee">
        <div className="marquee-inner">
          NILA ARCHIVE NILA ARCHIVE NILA ARCHIVE NILA ARCHIVE&nbsp;
        </div>
        <div className="marquee-inner">
          NILA ARCHIVE NILA ARCHIVE NILA ARCHIVE NILA ARCHIVE&nbsp;
        </div>
      </div>

      {isGenerating && (
        <div className="fixed inset-0 z-[100] bg-white dark:bg-black flex flex-col items-center justify-center p-8 text-center animate-in fade-in duration-500">
          <div className="loading-percentage">{Math.round(generationProgress)}%</div>
          <div className="progress-bar-container">
            <div className="progress-bar-fill" style={{ width: `${generationProgress}%` }} />
          </div>
          <div className="text-[10px] font-black tracking-[0.5em] uppercase opacity-40 mb-12">{loadingMessages[loadingStep]}</div>
          <div className="w-12 h-12 border-2 border-neutral-100 dark:border-white/10 border-t-neutral-900 dark:border-t-white rounded-full animate-spin opacity-20" />
          <div className="scan-line" />
        </div>
      )}

      <header className="px-8 py-6 flex justify-between items-center relative z-20">
        <div className="flex flex-col">
          <div className="text-[14px] font-black tracking-[0.5em] uppercase italic leading-none">NILA.</div>
          <div className="text-[7px] text-neutral-400 font-bold tracking-[0.2em] mt-1.5 opacity-60">PRO ARCHIVE UNIT</div>
        </div>
        <button onClick={() => setIsDarkMode(!isDarkMode)} className="w-10 h-10 rounded-full border border-neutral-100 dark:border-white/10 flex items-center justify-center text-[10px] font-black hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors">
          {isDarkMode ? 'L' : 'D'}
        </button>
      </header>

      <main className="flex-grow flex flex-col items-center justify-center px-6 relative z-10 overflow-hidden">

        {appState === AppState.START && (
          <div className="text-center space-y-12 animate-in zoom-in-95 duration-1000">
            <div className="space-y-4">
              <h1 className="text-6xl font-black tracking-tighter italic opacity-90 leading-none">THE STUDIO.</h1>
              <p className="text-[10px] font-bold tracking-[0.5em] uppercase opacity-30">Archive Calibration Active</p>
            </div>
            <button
              onClick={() => {
                setAppState(AppState.SHOOTING);
              }}
              className="btn-pill max-w-[260px] mx-auto shadow-2xl"
            >
              Initialize Lens
            </button>
          </div>
        )}

        {appState === AppState.LOADING && (
          <div className="fixed inset-0 bg-white z-[500] flex items-end justify-end p-4 md:p-16 overflow-hidden">
            <div className="flex flex-row-reverse items-end gap-4 md:gap-12 animate-in fade-in slide-in-from-right-10 duration-1000">
              <div className="flex flex-col items-end gap-1 md:gap-4 text-right">
                <div className="text-[8px] md:text-[14px] font-black tracking-[0.6em] uppercase text-neutral-900 leading-none">SYSTEM_BOOT_INIT</div>
                <div className="text-[6px] md:text-[10px] font-mono opacity-40 tracking-widest mt-1 text-neutral-500">[ARCHIVE_CORE_V1.02]</div>
                <div className="text-[60px] md:text-[160px] font-black italic tracking-tighter leading-[0.8] mt-2 md:mt-6 text-neutral-900">
                  {Math.round(initProgress)}<span className="text-lg md:text-3xl not-italic opacity-10 ml-1 md:ml-3">%</span>
                </div>
              </div>

              <div className="w-[6px] md:w-[12px] h-32 md:h-80 bg-neutral-50 rounded-full relative overflow-hidden shadow-inner shrink-0">
                <div
                  className="absolute bottom-0 left-0 w-full bg-neutral-900 transition-all duration-300 ease-out"
                  style={{ height: `${initProgress}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {appState === AppState.SHOOTING && (
          <div className="w-full h-full flex flex-col max-w-[420px] gap-6 py-4 animate-in fade-in duration-500 overflow-hidden">
            <div className="flex justify-between items-end px-2">
              <div className="flex flex-col gap-1.5">
                <div className="text-[10px] font-black tracking-widest uppercase opacity-40">
                  Capture {photos.length + 1} / 6
                </div>
                <div className="w-24 h-[2px] bg-neutral-100 dark:bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-neutral-900 dark:bg-white transition-all duration-500" style={{ width: `${(photos.length / 6) * 100}%` }} />
                </div>
              </div>
              <div className="text-[8px] font-black tracking-[0.2em] uppercase text-rose-500 animate-pulse bg-rose-500/10 px-3 py-1 rounded-full">
                {isAutoMode ? "SEQUENCE RUNNING" : currentFilter.name}
              </div>
            </div>

            <div className="relative aspect-[4/5] w-full bg-black shadow-[0_40px_100px_rgba(0,0,0,0.3)] rounded-[12px] overflow-hidden border border-white/10"
              onClick={() => {
                if (cameraError) startCamera();
                else if (!isAutoMode && photos.length < 6) takeSingleShot();
              }}>

              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover transition-opacity duration-300"
                style={{
                  filter: currentFilter.cssFilter,
                  transform: facingMode === 'user' ? 'scaleX(-1)' : 'none',
                  opacity: cameraReady ? 1 : 0.4
                }}
              />

              {!cameraReady && !cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center z-50 bg-neutral-900 gap-4"
                  onClick={(e) => { e.stopPropagation(); startCamera(); }}>
                  <span className="text-[10px] text-white font-black tracking-widest uppercase animate-pulse">Initializing Lens...</span>
                  <span className="text-[7px] text-white/30 font-bold tracking-widest uppercase">Tap to force retry</span>
                </div>
              )}

              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center z-50 bg-neutral-900 gap-4"
                  onClick={(e) => { e.stopPropagation(); startCamera(); }}>
                  <span className="text-[10px] text-rose-500 font-black tracking-widest leading-relaxed uppercase animate-pulse">{cameraError}</span>
                  <span className="text-[7px] text-white/30 font-bold tracking-widest uppercase">Tap to re-calibrate</span>
                </div>
              )}

              {countdown && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/10 backdrop-blur-[1px] z-20">
                  <span className="text-9xl font-black italic text-white animate-ping">{countdown}</span>
                </div>
              )}

              <div className="absolute inset-0 pointer-events-none p-6 opacity-30 flex flex-col justify-between">
                <div className="flex justify-between">
                  <div className="w-8 h-8 border-t-2 border-l-2 border-white" />
                  <div className="w-8 h-8 border-t-2 border-r-2 border-white" />
                </div>
                <div className="flex justify-between">
                  <div className="w-8 h-8 border-b-2 border-l-2 border-white" />
                  <div className="w-8 h-8 border-b-2 border-r-2 border-white" />
                </div>
              </div>
            </div>

            <div className="mt-auto space-y-8 pb-10">
              <div className="flex justify-between items-center px-4">
                <button onClick={() => setFacingMode(f => f === 'user' ? 'environment' : 'user')} disabled={isAutoMode} className="text-[10px] font-black opacity-30 hover:opacity-100 transition-opacity p-4">ROT</button>

                <div className="relative">
                  <button
                    className={`w-20 h-20 rounded-full border-4 border-neutral-100 dark:border-white/10 flex items-center justify-center transition-all active:scale-90 ${isAutoMode || photos.length >= 6 || !cameraReady ? 'opacity-20 pointer-events-none' : 'hover:scale-105 shadow-2xl'}`}
                    onClick={takeSingleShot}
                  >
                    <div className="w-14 h-14 bg-neutral-900 dark:bg-white rounded-full" />
                  </button>
                  {isCapturing && <div className="absolute -top-12 left-1/2 -translate-x-1/2 text-[8px] font-black tracking-widest uppercase opacity-40 animate-bounce">Developing</div>}
                </div>

                <button onClick={() => { if (window.confirm("Clear all shots?")) setPhotos([]) }} disabled={isAutoMode || photos.length === 0} className="text-[10px] font-black opacity-30 hover:opacity-100 transition-opacity p-4">CLR</button>
              </div>

              {!isAutoMode && photos.length < 6 && (
                <button onClick={startAutoSession} className="text-[8px] font-black tracking-[0.5em] uppercase w-full text-center opacity-40 hover:opacity-100 transition-opacity">
                  Start Auto-Sequence
                </button>
              )}
              {photos.length === 6 && (
                <button onClick={() => setAppState(AppState.COLLAGE)} className="btn-pill shadow-xl">Process Archive</button>
              )}
            </div>
          </div>
        )}

        {appState === AppState.COLLAGE && (
          <div className="w-full h-full flex flex-col animate-in slide-in-from-bottom-10 duration-1000 max-w-[500px]">
            <div className="flex-grow overflow-y-auto no-scrollbar py-8">
              <div
                ref={collageRef}
                className="bg-white dark:bg-[#0a0a0a] p-8 shadow-[0_50px_100px_rgba(0,0,0,0.2)] border border-neutral-100 dark:border-white/5 rounded-[4px] mx-auto"
                style={{ width: '100%', maxWidth: '380px' }}
              >
                <div className="grid grid-cols-2 gap-4">
                  {photos.slice(0, 6).map(photo => (
                    <PhotoFrame key={photo.id} photo={photo} size="sm" />
                  ))}
                </div>
                <div className="mt-16 text-center border-t border-neutral-50 dark:border-white/5 pt-10 pb-4">
                  <div className="text-[8px] font-black text-neutral-300 mb-3 tracking-[0.8em] uppercase">Archive No. 001</div>
                  <div className="text-5xl font-black italic tracking-tighter opacity-90 leading-none">NILA.</div>
                </div>
              </div>
            </div>

            <div className="p-8 space-y-4 shrink-0 bg-white/50 dark:bg-black/50 backdrop-blur-md rounded-t-[32px] border-t border-neutral-100 dark:border-white/10">
              <button onClick={download} className="btn-pill w-full shadow-2xl">Export Collection</button>
              <button onClick={() => { setPhotos([]); setAppState(AppState.START); }} className="text-[9px] font-black text-center w-full opacity-30 tracking-[0.4em] uppercase hover:opacity-100 transition-opacity py-2">Start New Session</button>
            </div>
          </div>
        )}
      </main>

      <canvas ref={canvasRef} className="hidden" />
      <div id="flash-unit" className="camera-flash" />
    </div>
  );
};

export default App;
