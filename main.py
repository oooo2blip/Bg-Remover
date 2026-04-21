import io
import os
import base64
from typing import Optional, List
from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from rembg import remove
from PIL import Image, ImageDraw, ImageFont, ImageOps
import numpy as np

app = FastAPI(title="AI Image Editor", version="2.0.0")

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

@app.post("/edit/crop")
async def crop_image(
    file: UploadFile = File(...),
    x: int = Form(0),
    y: int = Form(0),
    width: int = Form(0),
    height: int = Form(0)
):
    image_bytes = await file.read()
    img = Image.open(io.BytesIO(image_bytes))
    
    if width <= 0 or height <= 0:
        width = img.width
        height = img.height
    
    cropped = img.crop((x, y, x + width, y + height))
    
    buf = io.BytesIO()
    cropped.save(buf, format="PNG")
    buf.seek(0)
    
    return StreamingResponse(
        buf,
        media_type="image/png",
        headers={
            "Content-Disposition": f"attachment; filename=cropped_{file.filename.split('.')[0]}.png"
        }
    )

@app.post("/edit/rotate")
async def rotate_image(
    file: UploadFile = File(...),
    angle: float = Form(0.0),
    expand: bool = Form(True),
    flip_horizontal: bool = Form(False),
    flip_vertical: bool = Form(False)
):
    image_bytes = await file.read()
    img = Image.open(io.BytesIO(image_bytes))
    
    if flip_horizontal:
        img = ImageOps.mirror(img)
    if flip_vertical:
        img = ImageOps.flip(img)
    
    if angle != 0:
        img = img.rotate(angle, expand=expand)
    
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    
    return StreamingResponse(
        buf,
        media_type="image/png",
        headers={
            "Content-Disposition": f"attachment; filename=rotated_{file.filename.split('.')[0]}.png"
        }
    )

@app.post("/edit/resize")
async def resize_image(
    file: UploadFile = File(...),
    width: int = Form(0),
    height: int = Form(0),
    maintain_aspect_ratio: bool = Form(True)
):
    image_bytes = await file.read()
    img = Image.open(io.BytesIO(image_bytes))
    
    if maintain_aspect_ratio and (width > 0 or height > 0):
        original_width, original_height = img.size
        if width > 0 and height == 0:
            ratio = width / original_width
            height = int(original_height * ratio)
        elif height > 0 and width == 0:
            ratio = height / original_height
            width = int(original_width * ratio)
    
    if width > 0 and height > 0:
        img = img.resize((width, height), Image.Resampling.LANCZOS)
    
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    
    return StreamingResponse(
        buf,
        media_type="image/png",
        headers={
            "Content-Disposition": f"attachment; filename=resized_{file.filename.split('.')[0]}.png"
        }
    )

@app.post("/edit/convert")
async def convert_format(
    file: UploadFile = File(...),
    format: str = Form("PNG")
):
    image_bytes = await file.read()
    img = Image.open(io.BytesIO(image_bytes))
    
    format = format.upper()
    if format in ["JPG", "JPEG"]:
        format = "JPEG"
        if img.mode == "RGBA":
            background = Image.new("RGB", img.size, (255, 255, 255))
            background.paste(img, mask=img.split()[3] if len(img.split()) > 3 else None)
            img = background
    
    buf = io.BytesIO()
    if format == "JPEG":
        img.save(buf, format=format, quality=95)
    else:
        img.save(buf, format=format)
    buf.seek(0)
    
    ext = format.lower()
    if ext == "jpeg":
        ext = "jpg"
    
    return StreamingResponse(
        buf,
        media_type=f"image/{ext}",
        headers={
            "Content-Disposition": f"attachment; filename=converted_{file.filename.split('.')[0]}.{ext}"
        }
    )

@app.post("/watermark/text")
async def add_text_watermark(
    file: UploadFile = File(...),
    text: str = Form(...),
    font_size: int = Form(36),
    color: str = Form("#FFFFFF"),
    opacity: int = Form(128),
    position: str = Form("bottom-right"),
    rotation: int = Form(0)
):
    image_bytes = await file.read()
    img = Image.open(io.BytesIO(image_bytes)).convert("RGBA")
    
    watermark = Image.new("RGBA", img.size, (255, 255, 255, 0))
    draw = ImageDraw.Draw(watermark)
    
    if color.startswith("#"):
        color = color.lstrip("#")
    r = int(color[0:2], 16)
    g = int(color[2:4], 16)
    b = int(color[4:6], 16)
    fill_color = (r, g, b, opacity)
    
    try:
        font = ImageFont.truetype("arial.ttf", font_size)
    except:
        try:
            font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", font_size)
        except:
            font = ImageFont.load_default()
    
    text_bbox = draw.textbbox((0, 0), text, font=font)
    text_width = text_bbox[2] - text_bbox[0]
    text_height = text_bbox[3] - text_bbox[1]
    
    padding = 20
    
    if position == "top-left":
        x, y = padding, padding
    elif position == "top-right":
        x, y = img.width - text_width - padding, padding
    elif position == "bottom-left":
        x, y = padding, img.height - text_height - padding
    elif position == "bottom-right":
        x, y = img.width - text_width - padding, img.height - text_height - padding
    elif position == "center":
        x, y = (img.width - text_width) // 2, (img.height - text_height) // 2
    else:
        x, y = img.width - text_width - padding, img.height - text_height - padding
    
    if rotation != 0:
        temp_img = Image.new("RGBA", (text_width, text_height), (255, 255, 255, 0))
        temp_draw = ImageDraw.Draw(temp_img)
        temp_draw.text((0, 0), text, font=font, fill=fill_color)
        temp_img = temp_img.rotate(rotation, expand=True)
        
        paste_x = x - (temp_img.width - text_width) // 2
        paste_y = y - (temp_img.height - text_height) // 2
        watermark.paste(temp_img, (paste_x, paste_y), temp_img)
    else:
        draw.text((x, y), text, font=font, fill=fill_color)
    
    result = Image.alpha_composite(img, watermark)
    
    buf = io.BytesIO()
    result.save(buf, format="PNG")
    buf.seek(0)
    
    return StreamingResponse(
        buf,
        media_type="image/png",
        headers={
            "Content-Disposition": f"attachment; filename=watermarked_{file.filename.split('.')[0]}.png"
        }
    )

@app.post("/watermark/image")
async def add_image_watermark(
    file: UploadFile = File(...),
    watermark_file: UploadFile = File(...),
    opacity: int = Form(128),
    scale: float = Form(0.2),
    position: str = Form("bottom-right"),
    tile: bool = Form(False)
):
    image_bytes = await file.read()
    watermark_bytes = await watermark_file.read()
    
    img = Image.open(io.BytesIO(image_bytes)).convert("RGBA")
    watermark = Image.open(io.BytesIO(watermark_bytes)).convert("RGBA")
    
    if scale != 1.0:
        new_width = int(img.width * scale)
        new_height = int(watermark.height * (new_width / watermark.width))
        watermark = watermark.resize((new_width, new_height), Image.Resampling.LANCZOS)
    
    if opacity < 255:
        alpha = watermark.split()[3]
        alpha = alpha.point(lambda p: p * opacity // 255)
        watermark.putalpha(alpha)
    
    result = Image.new("RGBA", img.size, (255, 255, 255, 0))
    
    if tile:
        for y in range(0, img.height, watermark.height + 20):
            for x in range(0, img.width, watermark.width + 20):
                result.paste(watermark, (x, y), watermark)
    else:
        padding = 20
        if position == "top-left":
            x, y = padding, padding
        elif position == "top-right":
            x, y = img.width - watermark.width - padding, padding
        elif position == "bottom-left":
            x, y = padding, img.height - watermark.height - padding
        elif position == "bottom-right":
            x, y = img.width - watermark.width - padding, img.height - watermark.height - padding
        elif position == "center":
            x, y = (img.width - watermark.width) // 2, (img.height - watermark.height) // 2
        else:
            x, y = img.width - watermark.width - padding, img.height - watermark.height - padding
        
        result.paste(watermark, (x, y), watermark)
    
    final = Image.alpha_composite(img, result)
    
    buf = io.BytesIO()
    final.save(buf, format="PNG")
    buf.seek(0)
    
    return StreamingResponse(
        buf,
        media_type="image/png",
        headers={
            "Content-Disposition": f"attachment; filename=watermarked_{file.filename.split('.')[0]}.png"
        }
    )

@app.post("/collage")
async def create_collage(
    files: List[UploadFile] = File(...),
    mode: str = Form("horizontal"),
    cols: int = Form(2),
    spacing: int = Form(10),
    bg_color: str = Form("#FFFFFF")
):
    if len(files) < 2:
        raise HTTPException(status_code=400, detail="至少需要2张图片")
    
    images = []
    max_width = 0
    max_height = 0
    
    for file in files:
        image_bytes = await file.read()
        img = Image.open(io.BytesIO(image_bytes))
        images.append(img)
        if img.width > max_width:
            max_width = img.width
        if img.height > max_height:
            max_height = img.height
    
    if bg_color.startswith("#"):
        bg_color = bg_color.lstrip("#")
    r = int(bg_color[0:2], 16)
    g = int(bg_color[2:4], 16)
    b = int(bg_color[4:6], 16)
    bg = (r, g, b)
    
    if mode == "horizontal":
        total_width = sum(img.width for img in images) + spacing * (len(images) - 1)
        total_height = max(img.height for img in images)
        result = Image.new("RGB", (total_width, total_height), bg)
        
        x = 0
        for img in images:
            result.paste(img, (x, (total_height - img.height) // 2))
            x += img.width + spacing
    
    elif mode == "vertical":
        total_width = max(img.width for img in images)
        total_height = sum(img.height for img in images) + spacing * (len(images) - 1)
        result = Image.new("RGB", (total_width, total_height), bg)
        
        y = 0
        for img in images:
            result.paste(img, ((total_width - img.width) // 2, y))
            y += img.height + spacing
    
    elif mode == "grid":
        rows = (len(images) + cols - 1) // cols
        cell_width = max_width
        cell_height = max_height
        
        total_width = cell_width * cols + spacing * (cols - 1)
        total_height = cell_height * rows + spacing * (rows - 1)
        result = Image.new("RGB", (total_width, total_height), bg)
        
        for idx, img in enumerate(images):
            row = idx // cols
            col = idx % cols
            
            x = col * (cell_width + spacing) + (cell_width - img.width) // 2
            y = row * (cell_height + spacing) + (cell_height - img.height) // 2
            
            result.paste(img, (x, y))
    else:
        raise HTTPException(status_code=400, detail="不支持的拼接模式")
    
    buf = io.BytesIO()
    result.save(buf, format="PNG")
    buf.seek(0)
    
    return StreamingResponse(
        buf,
        media_type="image/png",
        headers={
            "Content-Disposition": "attachment; filename=collage.png"
        }
    )

@app.post("/remove-object")
async def remove_object(
    file: UploadFile = File(...),
    mask: str = Form(...),
    mask_type: str = Form("base64")
):
    try:
        image_bytes = await file.read()
        img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        
        if mask_type == "base64":
            mask_data = base64.b64decode(mask.split(",")[1] if "," in mask else mask)
            mask_img = Image.open(io.BytesIO(mask_data)).convert("L")
            mask_img = mask_img.resize(img.size, Image.Resampling.LANCZOS)
        else:
            raise HTTPException(status_code=400, detail="不支持的掩码类型")
        
        try:
            from iopaint.model_manager import ModelManager
            from iopaint.schema import HDStrategy, SDSampler
            from iopaint.tests.test_helper import (
                get_data,
                check_pad,
                check_divisible,
                norm_img,
            )
            
            model = ModelManager(name="lama", device="cpu")
            
            img_array = np.array(img)
            mask_array = np.array(mask_img)
            
            img_array = norm_img(img_array)
            mask_array = (mask_array > 127).astype(np.uint8) * 255
            
            img_array, mask_array = check_pad(img_array, mask_array)
            img_array, mask_array = check_divisible(img_array, mask_array)
            
            result_array = model(
                img_array,
                mask_array,
                HDStrategy.ORIGINAL,
                config=None
            )
            
            result = Image.fromarray(result_array.astype(np.uint8))
            
        except Exception as e:
            print(f"IOPaint 处理失败，使用简单修复方法: {e}")
            from PIL import ImageFilter
            
            mask_array = np.array(mask_img)
            img_array = np.array(img)
            
            for _ in range(5):
                dilated_mask = Image.fromarray(mask_array).filter(ImageFilter.MaxFilter(3))
                dilated_mask = np.array(dilated_mask)
                
                for i in range(3):
                    channel = img_array[:, :, i]
                    blurred = Image.fromarray(channel).filter(ImageFilter.GaussianBlur(5))
                    blurred = np.array(blurred)
                    
                    mask_area = (mask_array > 127)
                    img_array[mask_area, i] = blurred[mask_area]
                
                mask_array = dilated_mask
            
            result = Image.fromarray(img_array)
        
        buf = io.BytesIO()
        result.save(buf, format="PNG")
        buf.seek(0)
        
        return StreamingResponse(
            buf,
            media_type="image/png",
            headers={
                "Content-Disposition": f"attachment; filename=removed_{file.filename.split('.')[0]}.png"
            }
        )
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"处理失败: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
