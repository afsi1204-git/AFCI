# AFCI Video Maker

A local Streamlit app that turns a video into animated ASCII art, with a
full-height portrait player and an animated welcome screen. Use **Fit** to keep
the whole frame visible or **Fill** to center-crop it to cover the screen. It also
supports still-image edits and a laptop-height-aware welcome screen. It uses no
third-party media service. When run locally, your media stays on this computer;
if hosted remotely, uploads are sent to that app's server.
The app uses a dark black-and-blue theme.

## Run on Windows

```powershell
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

Upload a video or image from the sidebar to get started. Supported images
include BMP, JPG, PNG, and WebP; MP4 and WebM are the most widely supported
video formats.

Choose **Enter the studio** on the welcome screen. For images, adjust
orientation (portrait or landscape), zoom, brightness, contrast, saturation,
framing, character detail, and colour, then choose **PREPARE PNG** and select
the prominent **Download edited PNG** button. Image zoom adjusts in 10% steps
from 50% to 200%. For videos, adjust framing and colour, choose whether the
recording includes the title and caption, then use **RECORD REEL** to create a
WebM recording.

The default upload limit is 50 MB. Recording is performed by the browser and
is supported in current Chromium-based browsers.

## Deploy to Vercel

Import this repository into Vercel with the repository root as the project
root. The Python entrypoint and Streamlit component assets are configured in
`pyproject.toml` and `vercel.json`; no external storage token is required.
Uploads are handled by the app and are not retained as durable storage.

The app uses Streamlit WebSockets, so the Vercel configuration enables Fluid
Compute. Vercel closes WebSocket connections when a function reaches its
maximum duration (configured here as 300 seconds), so a long-running session
may need to reconnect.
