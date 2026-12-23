const instances = new WeakMap();
const ASCII_RAMP = " .,:;!+*?%S#@";

export default function (component) {
  const { data, parentElement, setTriggerValue } = component;
  let player = instances.get(parentElement);

  if (!player) {
    const root = parentElement.querySelector(".reel");
    if (!root) return;

    const scene = root.querySelector(".scene");
    const video = root.querySelector(".source-video");
    const image = root.querySelector(".source-image");
    const canvas = root.querySelector(".ascii-canvas");
    const context = canvas.getContext("2d", { alpha: false });
    const recordingCanvas = document.createElement("canvas");
    const recordingContext = recordingCanvas.getContext("2d");
    const sampleCanvas = document.createElement("canvas");
    const sampleContext = sampleCanvas.getContext("2d", { willReadFrequently: true });
    const title = root.querySelector(".reel-title");
    const subtitle = root.querySelector(".reel-subtitle");
    const filename = root.querySelector(".scene-filename");
    const loadMessage = root.querySelector(".load-message");
    const scenePlay = root.querySelector(".scene-play");
    const playToggle = root.querySelector(".play-toggle");
    const audioToggle = root.querySelector(".audio-toggle");
    const seek = root.querySelector(".seek");
    const timeLabel = root.querySelector(".time-label");
    const recordToggle = root.querySelector(".record-toggle");
    const recordOptions = root.querySelector(".record-options");
    const recordTextMode = root.querySelector(".record-text-mode");
    const imageDownload = root.querySelector(".image-download");
    const playbackState = root.querySelector(".playback-state");
    const downloadLink = root.querySelector(".download-link");
    let animationFrame = 0;
    let previousFrameTime = 0;
    let recorder = null;
    let recordedChunks = [];
    let mediaStream = null;
    let currentVideoId = "";
    let currentMediaType = "video";
    let currentFilename = "";
    let lastObjectUrl = "";
    let currentColumns = 68;
    let currentPalette = "Moonlight";
    let currentFrameMode = "Fit";
    let currentBrightness = 100;
    let currentContrast = 100;
    let currentSaturation = 100;
    let currentImageZoom = 100;
    let recordingWithText = true;
    let disposed = false;

    const showMessage = (message) => {
      loadMessage.textContent = message;
      loadMessage.classList.add("is-visible");
    };

    const hideMessage = () => {
      loadMessage.classList.remove("is-visible");
    };

    const formatTime = (seconds) => {
      if (!Number.isFinite(seconds)) return "0:00";
      const minutes = Math.floor(seconds / 60);
      const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
      return `${minutes}:${remainder}`;
    };

    const updatePlaybackControls = () => {
      const imageMode = currentMediaType === "image";
      scenePlay.hidden = imageMode;
      playToggle.hidden = imageMode;
      audioToggle.hidden = imageMode;
      seek.hidden = imageMode;
      timeLabel.hidden = imageMode;
      recordToggle.hidden = imageMode;
      recordOptions.hidden = imageMode;
      imageDownload.hidden = !imageMode;
      if (imageMode) {
        imageDownload.disabled = !image.complete || image.naturalWidth === 0;
        playbackState.textContent = imageDownload.disabled
          ? "IMAGE LOADING"
          : "IMAGE READY";
        canvas.setAttribute("aria-label", "Edited image rendered as ASCII art");
        return;
      }

      imageDownload.disabled = false;
      canvas.setAttribute("aria-label", "Animated video rendered as ASCII art");
      const playing = !video.paused && !video.ended;
      playToggle.textContent = playing ? "PAUSE" : "PLAY";
      playToggle.setAttribute("aria-label", playing ? "Pause video" : "Play video");
      scenePlay.classList.toggle("is-playing", playing);
      scenePlay.setAttribute("aria-label", playing ? "Pause video" : "Play video");
      playbackState.textContent = playing ? "RENDERING" : "READY";
      video.muted
        ? (audioToggle.textContent = "SOUND OFF")
        : (audioToggle.textContent = "SOUND ON");
      audioToggle.setAttribute(
        "aria-label",
        video.muted ? "Unmute audio" : "Mute audio",
      );
    };

    const fitCanvas = () => {
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return null;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(bounds.width * ratio);
      const height = Math.round(bounds.height * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      return { width: bounds.width, height: bounds.height };
    };

    const colourFor = (red, green, blue, luminance, palette) => {
      const glow = Math.min(1, 0.33 + luminance / 225);
      if (palette === "Sunset") {
        return `rgb(${Math.round(255 * glow)}, ${Math.round((112 + luminance * 0.49) * glow)}, ${Math.round((48 + luminance * 0.36) * glow)})`;
      }
      if (palette === "Moonlight") {
        return `rgb(${Math.round((104 + luminance * 0.58) * glow)}, ${Math.round((166 + luminance * 0.35) * glow)}, ${Math.round((205 + luminance * 0.2) * glow)})`;
      }
      return `rgb(${Math.round(red * glow)}, ${Math.round(green * glow)}, ${Math.round(blue * glow)})`;
    };

    const wrapText = (text, font, maxWidth) => {
      recordingContext.font = font;
      const words = text.trim().split(/\s+/).filter(Boolean);
      const lines = [];
      let line = "";
      for (const word of words) {
        const nextLine = line ? `${line} ${word}` : word;
        if (!line || recordingContext.measureText(nextLine).width <= maxWidth) {
          line = nextLine;
        } else {
          lines.push(line);
          line = word;
        }
      }
      if (line) lines.push(line);
      return lines;
    };

    const drawRecordingFrame = () => {
      if (!canvas.width || !canvas.height) return;
      if (recordingCanvas.width !== canvas.width) {
        recordingCanvas.width = canvas.width;
      }
      if (recordingCanvas.height !== canvas.height) {
        recordingCanvas.height = canvas.height;
      }
      recordingContext.setTransform(1, 0, 0, 1, 0, 0);
      recordingContext.drawImage(canvas, 0, 0);
      if (!recordingWithText) return;

      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const scale = canvas.width / bounds.width;
      const left = 22;
      const maxWidth = bounds.width - left * 2;
      const titleSize = Math.max(20, Math.min(29, bounds.width * 0.06));
      const kickerFont = '600 8px ui-monospace, "Cascadia Code", Consolas, monospace';
      const titleFont = `500 ${titleSize}px Georgia, "Times New Roman", serif`;
      const subtitleFont = '400 11px ui-sans-serif, system-ui, sans-serif';
      const titleLines = wrapText(title.textContent || "", titleFont, maxWidth);
      const subtitleLines = wrapText(subtitle.textContent || "", subtitleFont, maxWidth);
      const kickerLineHeight = 11;
      const titleLineHeight = titleSize * 1.08;
      const subtitleLineHeight = 15.4;
      const titleBlockHeight = titleLines.length
        ? 5 + titleLines.length * titleLineHeight
        : 0;
      const subtitleBlockHeight = subtitleLines.length
        ? 5 + subtitleLines.length * subtitleLineHeight
        : 0;
      let y =
        bounds.height -
        23 -
        kickerLineHeight -
        titleBlockHeight -
        subtitleBlockHeight;

      recordingContext.save();
      recordingContext.setTransform(scale, 0, 0, scale, 0, 0);
      recordingContext.textBaseline = "top";
      recordingContext.shadowColor = "rgba(0, 0, 0, 0.75)";
      recordingContext.shadowBlur = 14;
      recordingContext.shadowOffsetY = 2;
      recordingContext.font = kickerFont;
      recordingContext.fillStyle = "#93c5fd";
      recordingContext.fillText("A MOVING STUDY", left, y, maxWidth);
      y += kickerLineHeight;

      if (titleLines.length) {
        y += 5;
        recordingContext.font = titleFont;
        recordingContext.fillStyle = "#f3eee4";
        for (const line of titleLines) {
          recordingContext.fillText(line, left, y, maxWidth);
          y += titleLineHeight;
        }
      }
      if (subtitleLines.length) {
        y += 5;
        recordingContext.font = subtitleFont;
        recordingContext.fillStyle = "rgba(239, 239, 232, 0.7)";
        for (const line of subtitleLines) {
          recordingContext.fillText(line, left, y, maxWidth);
          y += subtitleLineHeight;
        }
      }
      recordingContext.restore();
    };

    const drawFrame = () => {
      const bounds = fitCanvas();
      if (!bounds) return;
      const width = bounds.width;
      const height = bounds.height;
      const cols = Math.max(24, Number(currentColumns) || 68);
      const rows = Math.max(12, Math.round((height / width) * cols * 0.6));
      const imageMode = currentMediaType === "image";
      const source = imageMode ? image : video;
      const sourceWidth = imageMode ? image.naturalWidth : video.videoWidth;
      const sourceHeight = imageMode ? image.naturalHeight : video.videoHeight;
      const sourceLoaded = imageMode
        ? image.complete && sourceWidth > 0
        : video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && sourceWidth > 0;

      context.fillStyle = "#05080c";
      context.fillRect(0, 0, width, height);
      if (!sourceLoaded) return;

      sampleCanvas.width = cols;
      sampleCanvas.height = rows;
      sampleContext.fillStyle = "#05080c";
      sampleContext.fillRect(0, 0, cols, rows);
      sampleContext.filter =
        `brightness(${currentBrightness}%) contrast(${currentContrast}%) ` +
        `saturate(${currentSaturation}%)`;
      const zoom = imageMode ? currentImageZoom / 100 : 1;
      const targetAspect = cols / rows;
      if (currentFrameMode === "Fill" && zoom >= 1) {
        const cropAspect = targetAspect / zoom;
        let cropWidth = sourceWidth;
        let cropHeight = sourceHeight;
        let cropX = 0;
        let cropY = 0;
        if (sourceWidth / sourceHeight > cropAspect) {
          cropWidth = sourceHeight * cropAspect;
          cropX = (sourceWidth - cropWidth) / 2;
        } else {
          cropHeight = sourceWidth / cropAspect;
          cropY = (sourceHeight - cropHeight) / 2;
        }
        sampleContext.drawImage(
          source,
          cropX,
          cropY,
          cropWidth,
          cropHeight,
          0,
          0,
          cols,
          rows,
        );
      } else {
        const scaleFunction = currentFrameMode === "Fill" ? Math.max : Math.min;
        const scale = scaleFunction(
          cols / sourceWidth,
          rows / sourceHeight,
        ) * zoom;
        const drawWidth = sourceWidth * scale;
        const drawHeight = sourceHeight * scale;
        sampleContext.drawImage(
          source,
          (cols - drawWidth) / 2,
          (rows - drawHeight) / 2,
          drawWidth,
          drawHeight,
        );
      }
      sampleContext.filter = "none";

      const pixels = sampleContext.getImageData(0, 0, cols, rows).data;
      const cellWidth = width / cols;
      const cellHeight = height / rows;
      context.font = `${Math.max(6, cellHeight * 0.87)}px ui-monospace, "Cascadia Code", Consolas, monospace`;
      context.textBaseline = "top";

      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
          const index = (y * cols + x) * 4;
          const red = pixels[index];
          const green = pixels[index + 1];
          const blue = pixels[index + 2];
          const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
          const rampIndex = Math.min(
            ASCII_RAMP.length - 1,
            Math.floor((luminance / 256) * ASCII_RAMP.length),
          );
          const glyph = ASCII_RAMP[rampIndex];
          if (glyph === " ") continue;
          context.fillStyle = colourFor(red, green, blue, luminance, currentPalette);
          context.fillText(
            glyph,
            x * cellWidth,
            y * cellHeight,
            cellWidth + 0.7,
          );
        }
      }
      if (recorder && recorder.state === "recording") drawRecordingFrame();
    };

    const renderWhilePlaying = (timestamp) => {
      if (disposed || video.paused || video.ended) return;
      if (timestamp - previousFrameTime >= 1000 / 24) {
        drawFrame();
        previousFrameTime = timestamp;
      }
      animationFrame = window.requestAnimationFrame(renderWhilePlaying);
    };

    const startRendering = () => {
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      previousFrameTime = 0;
      animationFrame = window.requestAnimationFrame(renderWhilePlaying);
    };

    const togglePlayback = async () => {
      if (video.paused || video.ended) {
        try {
          await video.play();
          hideMessage();
        } catch {
          showMessage("This video could not be played. Try an MP4 or WebM clip.");
        }
      } else {
        video.pause();
      }
      updatePlaybackControls();
    };

    const onLoaded = () => {
      hideMessage();
      drawFrame();
      updatePlaybackControls();
    };

    const onVideoError = () => {
      showMessage("This media format is not supported. Try JPG, PNG, WebP, MP4, or WebM.");
      playbackState.textContent = "MEDIA UNAVAILABLE";
    };

    const onTimeUpdate = () => {
      const duration = video.duration;
      if (Number.isFinite(duration) && duration > 0) {
        seek.value = String(Math.round((video.currentTime / duration) * 1000));
        timeLabel.textContent = formatTime(video.currentTime);
      }
    };

    const stopRecording = () => {
      if (recorder && recorder.state === "recording") recorder.stop();
    };

    const startRecording = () => {
      if (currentMediaType === "image") return;
      if (!window.MediaRecorder || !recordingCanvas.captureStream) {
        showMessage("Recording is not supported by this browser.");
        return;
      }
      downloadLink.hidden = true;
      recordedChunks = [];
      recordingWithText = recordTextMode.value === "with";
      drawFrame();
      drawRecordingFrame();
      const videoStream = recordingCanvas.captureStream(24);
      const tracks = [...videoStream.getVideoTracks()];
      if (!video.muted && video.captureStream) {
        const audioTracks = video.captureStream().getAudioTracks();
        tracks.push(...audioTracks);
      }
      mediaStream = new MediaStream(tracks);
      const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
        .find((candidate) => MediaRecorder.isTypeSupported(candidate));
      try {
        recorder = mimeType
          ? new MediaRecorder(mediaStream, { mimeType })
          : new MediaRecorder(mediaStream);
      } catch {
        tracks.forEach((track) => track.stop());
        recordingWithText = false;
        showMessage("This browser could not start a WebM recording.");
        return;
      }
      recorder.ondataavailable = (event) => {
        if (event.data.size) recordedChunks.push(event.data);
      };
      recorder.onstop = () => {
        if (mediaStream) {
          mediaStream.getTracks().forEach((track) => track.stop());
          mediaStream = null;
        }
        recordToggle.classList.remove("is-recording");
        recordToggle.textContent = "RECORD REEL";
        recordToggle.setAttribute("aria-label", "Record reel");
        recordTextMode.disabled = false;
        if (disposed || !recordedChunks.length) return;
        const blob = new Blob(recordedChunks, { type: recorder.mimeType || "video/webm" });
        if (lastObjectUrl) URL.revokeObjectURL(lastObjectUrl);
        lastObjectUrl = URL.createObjectURL(blob);
        downloadLink.href = lastObjectUrl;
        downloadLink.download = recordingWithText
          ? "ascii-reel-with-text.webm"
          : "ascii-reel-without-text.webm";
        downloadLink.textContent = `Download recorded reel · ${(blob.size / (1024 * 1024)).toFixed(1)} MB`;
        downloadLink.hidden = false;
        playbackState.textContent = "REEL READY";
        recordingWithText = false;
      };
      recorder.start();
      recordTextMode.disabled = true;
      recordToggle.classList.add("is-recording");
      recordToggle.textContent = "STOP";
      recordToggle.setAttribute("aria-label", "Stop recording");
      if (video.paused || video.ended) togglePlayback();
    };

    const downloadEditedImage = () => {
      drawFrame();
      const safeName = currentFilename
        .replace(/\.[^.]+$/, "")
        .replace(/[^\w-]+/g, "-");
      const dataUrl = canvas.toDataURL("image/png");
      setTriggerValue("image_export", {
        filename: `${safeName || "afci-image"}-edited.png`,
        png_base64: dataUrl.split(",", 2)[1],
      });
      playbackState.textContent = "PNG PREPARED";
    };

    const updateMediaSource = (nextData) => {
      const nextId = `${nextData.mediaType || "video"}:${nextData.media_id || ""}`;
      if ((!nextData.video && !nextData.mediaUrl) || nextId === currentVideoId) return;
      currentVideoId = nextId;
      currentMediaType = nextData.mediaType === "image" ? "image" : "video";
      currentFilename = nextData.filename || "";
      downloadLink.hidden = true;
      video.pause();
      video.removeAttribute("src");
      video.load();
      image.onload = null;
      image.onerror = null;
      image.removeAttribute("src");
      showMessage("Loading your media…");
      playbackState.textContent = "LOADING";
      image.crossOrigin = "anonymous";
      video.crossOrigin = "anonymous";
      if (currentMediaType === "image") {
        image.onload = onLoaded;
        image.onerror = onVideoError;
        image.src = nextData.mediaUrl ||
          `data:${nextData.mime || "image/png"};base64,${nextData.video}`;
      } else {
        video.src = nextData.mediaUrl ||
          `data:${nextData.mime || "video/mp4"};base64,${nextData.video}`;
        video.muted = true;
        video.load();
      }
      updatePlaybackControls();
    };

    video.addEventListener("loadeddata", onLoaded);
    video.addEventListener("canplay", onLoaded);
    video.addEventListener("error", onVideoError);
    video.addEventListener("play", () => {
      hideMessage();
      updatePlaybackControls();
      startRendering();
    });
    video.addEventListener("pause", () => {
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      drawFrame();
      updatePlaybackControls();
    });
    video.addEventListener("ended", updatePlaybackControls);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("durationchange", onTimeUpdate);
    scenePlay.onclick = togglePlayback;
    playToggle.onclick = togglePlayback;
    audioToggle.onclick = () => {
      video.muted = !video.muted;
      updatePlaybackControls();
    };
    seek.oninput = () => {
      if (Number.isFinite(video.duration)) {
        video.currentTime = (Number(seek.value) / 1000) * video.duration;
      }
    };
    recordToggle.onclick = () => {
      if (recorder && recorder.state === "recording") stopRecording();
      else startRecording();
    };
    imageDownload.onclick = downloadEditedImage;
    window.addEventListener("resize", drawFrame);

    player = {
      configure(nextData) {
        const playerData = nextData || {};
        currentColumns = playerData.columns || 68;
        currentPalette = playerData.palette || "Moonlight";
        currentFrameMode = playerData.frameMode === "Fill" ? "Fill" : "Fit";
        currentBrightness = Number.isFinite(playerData.brightness)
          ? playerData.brightness
          : 100;
        currentContrast = Number.isFinite(playerData.contrast)
          ? playerData.contrast
          : 100;
        currentSaturation = Number.isFinite(playerData.saturation)
          ? playerData.saturation
          : 100;
        currentImageZoom = Number.isFinite(playerData.imageZoom)
          ? Math.min(200, Math.max(50, playerData.imageZoom))
          : 100;
        scene.classList.toggle(
          "is-landscape",
          playerData.mediaType === "image" &&
            playerData.imageOrientation === "Landscape",
        );
        title.textContent = playerData.title || "";
        subtitle.textContent = playerData.subtitle || "";
        filename.textContent = playerData.filename || "";
        updateMediaSource(playerData);
        drawFrame();
      },
      dispose() {
        disposed = true;
        if (animationFrame) window.cancelAnimationFrame(animationFrame);
        stopRecording();
        window.removeEventListener("resize", drawFrame);
        if (lastObjectUrl) URL.revokeObjectURL(lastObjectUrl);
        video.pause();
        video.removeAttribute("src");
        video.load();
      },
    };
    instances.set(parentElement, player);
  }

  player.configure(data);
  return () => {
    player.dispose();
    instances.delete(parentElement);
  };
}
