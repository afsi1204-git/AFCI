from __future__ import annotations

import base64
import hashlib
import mimetypes
import os
from pathlib import Path

import streamlit as st
from reel_component import blob_uploader, reel_player, splash_screen


st.set_page_config(
    page_title="AFCI Video Maker",
    page_icon=":material/movie:",
    layout="wide",
)

def enter_studio() -> None:
    st.session_state["studio_open"] = True


def adjust_image_zoom(change: int) -> None:
    current_zoom = int(st.session_state.get("image_zoom", 100))
    st.session_state["image_zoom"] = min(200, max(50, current_zoom + change))


if not st.session_state.get("studio_open", False):
    splash_screen(
        key="afci-splash",
        on_enter_change=enter_studio,
        width="stretch",
        height="content",
    )
    st.stop()

st.session_state.setdefault("image_zoom", 100)

IS_VERCEL = os.environ.get("VERCEL") == "1"
MAX_UPLOAD_SIZE = 50
IMAGE_EXTENSIONS = {".bmp", ".jpg", ".jpeg", ".png", ".webp"}

st.title("AFCI Video Maker")
if IS_VERCEL:
    st.caption(
        "Create a cinematic ASCII reel from your video. Vercel Blob stores uploads "
        "temporarily; deletion is scheduled after one day."
    )
else:
    st.caption(
        "Create a cinematic ASCII reel from your video. No third-party media service is used."
    )

with st.sidebar:
    st.header("Your clip")
    if IS_VERCEL:
        component_state = st.session_state.get("blob-media-uploader", {})
        upload_result = blob_uploader(
            data={"currentMedia": component_state.get("uploaded_media")},
            key="blob-media-uploader",
            on_uploaded_media_change=lambda: None,
            width="stretch",
            height="content",
        )
        uploaded_media = upload_result.uploaded_media
        uploaded_is_image = (
            uploaded_media is not None and uploaded_media.get("mediaType") == "image"
        )
    else:
        uploaded_media = st.file_uploader(
            "Upload a video or image",
            type=["mp4", "webm", "mov", "m4v", "bmp", "jpg", "jpeg", "png", "webp"],
            max_upload_size=MAX_UPLOAD_SIZE,
            help=(
                "MP4, WebM, JPG, PNG, and WebP work best. "
                f"Files are handled only by this app; the upload limit is {MAX_UPLOAD_SIZE} MB."
            ),
        )
        uploaded_is_image = uploaded_media is not None and (
            (uploaded_media.type or "").startswith("image/")
            or Path(uploaded_media.name).suffix.lower() in IMAGE_EXTENSIONS
        )

    st.divider()
    st.header("Look and feel")
    frame_mode = st.segmented_control(
        "Video screen",
        options=["Fit", "Fill"],
        default="Fit",
        help="Fit shows the whole frame. Fill crops the edges to cover the portrait screen.",
        width="stretch",
    )
    if uploaded_is_image:
        st.subheader("Image adjustments")
        image_orientation = st.segmented_control(
            "Image orientation",
            options=["Portrait", "Landscape"],
            default="Portrait",
            width="stretch",
        )
        zoom_out, zoom_label, zoom_in = st.columns([1, 1, 1])
        with zoom_out:
            st.button(
                "Zoom out",
                icon=":material/zoom_out:",
                key="image-zoom-out",
                on_click=adjust_image_zoom,
                args=(-10,),
                disabled=st.session_state["image_zoom"] <= 50,
                width="stretch",
            )
        with zoom_label:
            st.caption(f"{st.session_state['image_zoom']}%")
        with zoom_in:
            st.button(
                "Zoom in",
                icon=":material/zoom_in:",
                key="image-zoom-in",
                on_click=adjust_image_zoom,
                args=(10,),
                disabled=st.session_state["image_zoom"] >= 200,
                width="stretch",
            )
        image_zoom = st.session_state["image_zoom"]
        brightness = st.slider(
            "Brightness", min_value=50, max_value=150, value=100, step=5, format="%d%%"
        )
        contrast = st.slider(
            "Contrast", min_value=50, max_value=150, value=100, step=5, format="%d%%"
        )
        saturation = st.slider(
            "Saturation", min_value=0, max_value=200, value=100, step=5, format="%d%%"
        )
    else:
        image_orientation = "Portrait"
        image_zoom = 100
        brightness = 100
        contrast = 100
        saturation = 100

    columns = st.slider("Character detail", min_value=36, max_value=100, value=68)
    palette = st.selectbox(
        "Colour treatment",
        options=["Moonlight", "Sunset", "Original colour"],
        index=0,
    )
    title = st.text_input("Reel title", value="AFTERGLOW")
    subtitle = st.text_input("Small caption", value="A moment, made of light.")

if IS_VERCEL:
    if uploaded_media is not None:
        media_bytes = b""
        media_url = uploaded_media["url"]
        filename = uploaded_media["filename"]
        mime_type = uploaded_media["mime"]
        media_type = uploaded_media["mediaType"]
        media_id = uploaded_media["mediaId"]
    else:
        media_bytes = b""
        media_url = ""
        filename = ""
        mime_type = "video/mp4"
        media_type = "video"
        media_id = ""
elif uploaded_media is not None:
    media_bytes = uploaded_media.getvalue()
    media_url = ""
    filename = uploaded_media.name
    mime_type = uploaded_media.type or mimetypes.guess_type(filename)[0]
    if not mime_type or not mime_type.startswith("video/"):
        if uploaded_is_image:
            mime_type = mimetypes.guess_type(filename)[0] or "image/png"
        else:
            mime_type = "video/mp4"
    media_type = "image" if uploaded_is_image else "video"
    media_id = hashlib.sha256(media_bytes).hexdigest()
else:
    media_bytes = b""
    media_url = ""
    filename = ""
    mime_type = "video/mp4"
    media_type = "video"
    media_id = ""

if not media_bytes and not media_url:
    st.info(
        "Upload a video or image in the sidebar to preview and edit it."
    )
else:
    media_data = base64.b64encode(media_bytes).decode("ascii") if media_bytes else ""
    player_result = reel_player(
        data={
            "video": media_data,
            "mediaUrl": media_url,
            "media_id": media_id,
            "mime": mime_type,
            "filename": filename,
            "mediaType": media_type,
            "frameMode": frame_mode or "Fit",
            "imageOrientation": image_orientation or "Portrait",
            "imageZoom": image_zoom,
            "columns": columns,
            "palette": palette,
            "brightness": brightness,
            "contrast": contrast,
            "saturation": saturation,
            "title": title,
            "subtitle": subtitle,
        },
        key="ascii-reel-player",
        width="stretch",
        height=(
            340
            if media_type == "image" and image_orientation == "Landscape"
            else 850
        ),
        on_image_export_change=lambda: None,
    )
    if player_result.image_export is not None:
        image_export = player_result.image_export
        with st.container(border=True):
            st.subheader("Your edited image is ready")
            st.download_button(
                "Download edited PNG",
                data=base64.b64decode(image_export["png_base64"], validate=True),
                file_name=image_export["filename"],
                mime="image/png",
                key="afci-edited-png",
                type="primary",
                icon=":material/download:",
                width="stretch",
                on_click="ignore",
            )
    st.caption(
        "Edit image orientation, zoom, light, and colour in the sidebar. Video "
        "clips can be recorded as WebM; still images can be downloaded as PNG."
    )
