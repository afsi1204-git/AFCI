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

The project includes a Vercel ASGI entry point and configuration. Import this
repository into Vercel with the repository root as the project root, then
deploy using the Python framework preset. `vercel.json` enables Fluid Compute
for Streamlit's WebSocket connection and includes the custom component assets.

Create a **public** Vercel Blob store and connect it to this project with its
`BLOB_READ_WRITE_TOKEN` environment variable. On Vercel, the browser uploads
media directly to Blob, bypassing the function request-body limit. Supported
image/video files are limited by Vercel Blob's 5 TB per-file maximum rather
than an app-level size cap. Uploaded objects are public while available and
are scheduled to expire after one day; Blob evaluates expiration daily, so
objects may remain longer. Anyone can use the upload endpoint, so public
uploads can consume your Blob quota and incur charges.

Only the app's supported media formats can be converted; this is not a
general-purpose converter for arbitrary file types. Processing very large or
long videos still depends on the viewer's browser, memory, and connection.
Vercel function duration limits can close active WebSocket sessions, so users
may need to reconnect.

Local runs continue to use Streamlit's file uploader and its configured size
limit. Uploaded media in local runs stays on the local app server.
