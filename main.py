import io
from fastapi import FastAPI, File, UploadFile, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from rembg import remove
from PIL import Image
from typing import Optional

app = FastAPI(title="AI Background Remover", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory="static"), name="static")

@app.get("/", response_class=HTMLResponse)
async def root():
    with open("static/index.html", "r", encoding="utf-8") as f:
        return HTMLResponse(content=f.read(), status_code=200)

def process_image(image_bytes: bytes, bg_color: Optional[str] = None) -> bytes:
    img = Image.open(io.BytesIO(image_bytes))
    result = remove(img)
    
    if bg_color:
        if bg_color.startswith("#"):
            bg_color = bg_color.lstrip("#")
        if len(bg_color) == 6:
            r = int(bg_color[0:2], 16)
            g = int(bg_color[2:4], 16)
            b = int(bg_color[4:6], 16)
            alpha = 255
        elif len(bg_color) == 8:
            r = int(bg_color[0:2], 16)
            g = int(bg_color[2:4], 16)
            b = int(bg_color[4:6], 16)
            alpha = int(bg_color[6:8], 16)
        else:
            r, g, b, alpha = 255, 255, 255, 255
        
        background = Image.new("RGBA", result.size, (r, g, b, alpha))
        background.paste(result, (0, 0), result)
        result = background
    
    buf = io.BytesIO()
    result.save(buf, format="PNG")
    buf.seek(0)
    return buf.getvalue()

@app.post("/remove-background")
async def remove_background(
    file: UploadFile = File(...),
    bg_color: Optional[str] = Form(None)
):
    image_bytes = await file.read()
    processed_bytes = process_image(image_bytes, bg_color)
    
    return StreamingResponse(
        io.BytesIO(processed_bytes),
        media_type="image/png",
        headers={
            "Content-Disposition": f"attachment; filename=processed_{file.filename.split('.')[0]}.png"
        }
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
