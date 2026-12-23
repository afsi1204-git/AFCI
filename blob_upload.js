const instances = new WeakMap();
const SDK_URL = "https://esm.sh/@vercel/blob@3.0.1/client?bundle";
const MEDIA_TYPES = {
  ".bmp": ["image/bmp", "image/x-ms-bmp"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".png": ["image/png"],
  ".webp": ["image/webp"],
  ".mp4": ["video/mp4"],
  ".webm": ["video/webm"],
  ".mov": ["video/quicktime"],
  ".m4v": ["video/mp4", "video/x-m4v"],
};

function mediaTypeFor(file) {
  const extension = `.${file.name.split(".").pop().toLowerCase()}`;
  const allowedTypes = MEDIA_TYPES[extension];
  if (!allowedTypes) return null;
  const isImage = [".bmp", ".jpg", ".jpeg", ".png", ".webp"].includes(extension);
  return {
    extension,
    contentType: allowedTypes.includes(file.type) ? file.type : allowedTypes[0],
    mediaType: isImage ? "image" : "video",
  };
}

export default function (component) {
  const { data, parentElement, setStateValue } = component;
  let uploader = instances.get(parentElement);

  if (!uploader) {
    const input = parentElement.querySelector("#blob-media-file");
    const button = parentElement.querySelector("#blob-upload-button");
    const status = parentElement.querySelector("#blob-upload-status");
    if (!input || !button || !status) return;

    const setStatus = (message, isError = false) => {
      status.textContent = message;
      status.classList.toggle("is-error", isError);
    };

    const updateButton = () => {
      button.disabled = !input.files?.length || button.dataset.uploading === "true";
    };

    input.onchange = updateButton;
    button.onclick = async () => {
      const file = input.files?.[0];
      if (!file) return;

      const media = mediaTypeFor(file);
      if (!media) {
        setStatus("Choose a supported image or video file.", true);
        return;
      }

      button.dataset.uploading = "true";
      updateButton();
      setStatus(`Preparing ${file.name} for direct upload…`);

      try {
        const { upload } = await import(SDK_URL);
        const originalName = file.name.split(/[\\/]/).pop();
        const extensionStart = originalName.lastIndexOf(".");
        const extension = extensionStart >= 0 ? originalName.slice(extensionStart) : "";
        const safeStem = (extensionStart >= 0
          ? originalName.slice(0, extensionStart)
          : originalName)
          .replace(/[^A-Za-z0-9._-]/g, "_")
          .slice(0, 180 - extension.length);
        const safeName = `${safeStem || "upload"}${extension}`;
        const pathname = `afci-uploads/${crypto.randomUUID()}/${safeName}`;
        const result = await upload(pathname, file, {
          access: "public",
          contentType: media.contentType,
          handleUploadUrl: "/api/blob-upload",
          multipart: file.size >= 100 * 1024 * 1024,
          onUploadProgress: ({ percentage }) => {
            setStatus(`Uploading ${file.name}: ${Math.round(percentage)}%`);
          },
        });

        const uploadedMedia = {
          url: result.url,
          filename: file.name,
          mime: media.contentType,
          mediaType: media.mediaType,
          mediaId: result.pathname,
        };
        setStateValue("uploaded_media", uploadedMedia);
        input.value = "";
        setStatus(`Uploaded ${file.name}. Loading it in the converter…`);
      } catch (error) {
        setStatus(
          error instanceof Error ? `Upload failed: ${error.message}` : "Upload failed.",
          true,
        );
      } finally {
        button.dataset.uploading = "false";
        updateButton();
      }
    };

    uploader = { input, button, status, setStatus };
    instances.set(parentElement, uploader);
  }

  const currentMedia = data?.currentMedia;
  if (currentMedia?.filename && !uploader.button.dataset.uploading) {
    uploader.setStatus(`Ready to convert: ${currentMedia.filename}`);
  }

  return () => {
    uploader.input.onchange = null;
    uploader.button.onclick = null;
    instances.delete(parentElement);
  };
}
