import io
import os
import base64
import platform
from typing import Optional, List
from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from rembg import remove
from PIL import Image, ImageDraw, ImageFont, ImageOps
import numpy as np

try:
    import cv2
    CV2_AVAILABLE = True
except ImportError:
    CV2_AVAILABLE = False

app = FastAPI(title="AI Image Editor", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory="static"), name="static")

SYSTEM = platform.system()

def get_msyh_font():
    font_paths = []
    
    if SYSTEM == "Windows":
        windir = os.environ.get("WINDIR", "C:\\Windows")
        font_paths.extend([
            os.path.join(windir, "Fonts", "msyh.ttc"),
            os.path.join(windir, "Fonts", "msyh.ttf"),
            os.path.join(windir, "Fonts", "msyhl.ttc"),
            os.path.join(windir, "Fonts", "msyhl.ttf"),
            os.path.join(windir, "Fonts", "simhei.ttf"),
            os.path.join(windir, "Fonts", "simsun.ttc"),
        ])
    elif SYSTEM == "Darwin":
        font_paths.extend([
            "/System/Library/Fonts/PingFang.ttc",
            "/System/Library/Fonts/STHeiti Light.ttc",
            "/Library/Fonts/Microsoft Yahei.ttf",
        ])
    else:
        font_paths.extend([
            "/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf",
            "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
            "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
            "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        ])
    
    for font_path in font_paths:
        if os.path.exists(font_path):
            return font_path
    
    return None

@app.get("/", response_class=HTMLResponse)
async def root():
    with open("static/index.html", "r", encoding="utf-8") as f:
        return HTMLResponse(content=f.read(), status_code=200)

def process_image(image_bytes: bytes, bg_color: Optional[str] = None) -> bytes:
    try:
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
    except Exception as e:
        raise RuntimeError(f"处理图片失败: {str(e)}")

@app.post("/remove-background")
async def remove_background(
    file: UploadFile = File(...),
    bg_color: Optional[str] = Form(None)
):
    try:
        image_bytes = await file.read()
        processed_bytes = process_image(image_bytes, bg_color)
        
        return StreamingResponse(
            io.BytesIO(processed_bytes),
            media_type="image/png",
            headers={
                "Content-Disposition": f"attachment; filename=processed_{file.filename.split('.')[0]}.png"
            }
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"抠图失败: {str(e)}")

@app.post("/edit/crop")
async def crop_image(
    file: UploadFile = File(...),
    x: int = Form(0),
    y: int = Form(0),
    width: int = Form(0),
    height: int = Form(0)
):
    try:
        image_bytes = await file.read()
        
        try:
            img = Image.open(io.BytesIO(image_bytes))
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"无法打开图片: {str(e)}")
        
        try:
            if width <= 0 or height <= 0:
                width = img.width
                height = img.height
            
            x = max(0, x)
            y = max(0, y)
            
            if x + width > img.width:
                width = img.width - x
            if y + height > img.height:
                height = img.height - y
            
            if width <= 0 or height <= 0:
                raise HTTPException(status_code=400, detail=f"裁剪区域无效。图片尺寸: {img.width}x{img.height}")
            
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
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"裁剪失败: {str(e)}")
            
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"处理请求失败: {str(e)}")

@app.post("/edit/rotate")
async def rotate_image(
    file: UploadFile = File(...),
    angle: float = Form(0.0),
    expand: bool = Form(True),
    flip_horizontal: bool = Form(False),
    flip_vertical: bool = Form(False)
):
    try:
        image_bytes = await file.read()
        
        try:
            img = Image.open(io.BytesIO(image_bytes))
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"无法打开图片: {str(e)}")
        
        try:
            if flip_horizontal:
                img = ImageOps.mirror(img)
            if flip_vertical:
                img = ImageOps.flip(img)
            
            if angle != 0:
                if angle < -360 or angle > 360:
                    angle = angle % 360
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
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"旋转失败: {str(e)}")
            
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"处理请求失败: {str(e)}")

@app.post("/edit/resize")
async def resize_image(
    file: UploadFile = File(...),
    width: int = Form(0),
    height: int = Form(0),
    maintain_aspect_ratio: bool = Form(True)
):
    try:
        image_bytes = await file.read()
        
        try:
            img = Image.open(io.BytesIO(image_bytes))
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"无法打开图片: {str(e)}")
        
        try:
            original_width, original_height = img.size
            
            if width <= 0 and height <= 0:
                raise HTTPException(status_code=400, detail="请至少指定宽度或高度")
            
            if width < 0 or height < 0:
                raise HTTPException(status_code=400, detail="尺寸不能为负数")
            
            if width > 10000 or height > 10000:
                raise HTTPException(status_code=400, detail="尺寸太大，最大支持10000像素")
            
            if maintain_aspect_ratio and (width > 0 or height > 0):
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
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"调整尺寸失败: {str(e)}")
            
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"处理请求失败: {str(e)}")

@app.post("/edit/convert")
async def convert_format(
    file: UploadFile = File(...),
    format: str = Form("PNG")
):
    try:
        image_bytes = await file.read()
        
        try:
            img = Image.open(io.BytesIO(image_bytes))
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"无法打开图片: {str(e)}")
        
        try:
            format = format.upper()
            valid_formats = ["PNG", "JPEG", "JPG", "WEBP", "BMP", "GIF", "TIFF"]
            
            if format not in valid_formats:
                raise HTTPException(status_code=400, detail=f"不支持的格式。支持的格式: {', '.join(valid_formats)}")
            
            if format in ["JPG", "JPEG"]:
                format = "JPEG"
                if img.mode == "RGBA":
                    try:
                        background = Image.new("RGB", img.size, (255, 255, 255))
                        if len(img.split()) > 3:
                            background.paste(img, mask=img.split()[3])
                        else:
                            background.paste(img)
                        img = background
                    except Exception as e:
                        raise HTTPException(status_code=500, detail=f"转换RGB模式失败: {str(e)}")
            
            buf = io.BytesIO()
            try:
                if format == "JPEG":
                    img.save(buf, format=format, quality=95)
                elif format == "WEBP":
                    img.save(buf, format=format, quality=95)
                elif format == "GIF":
                    if img.mode in ("RGBA", "P"):
                        img = img.convert("RGB")
                    img.save(buf, format=format)
                else:
                    img.save(buf, format=format)
            except Exception as e:
                raise HTTPException(status_code=500, detail=f"保存图片失败: {str(e)}")
            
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
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"格式转换失败: {str(e)}")
            
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"处理请求失败: {str(e)}")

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
    try:
        if not text or text.strip() == "":
            raise HTTPException(status_code=400, detail="水印文字不能为空")
        
        if font_size < 1 or font_size > 500:
            raise HTTPException(status_code=400, detail="字体大小必须在1-500之间")
        
        if opacity < 0 or opacity > 255:
            raise HTTPException(status_code=400, detail="透明度必须在0-255之间")
        
        valid_positions = ["top-left", "top-right", "bottom-left", "bottom-right", "center"]
        if position not in valid_positions:
            raise HTTPException(status_code=400, detail=f"无效的位置。有效值: {', '.join(valid_positions)}")
        
        image_bytes = await file.read()
        
        try:
            img = Image.open(io.BytesIO(image_bytes)).convert("RGBA")
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"无法打开图片: {str(e)}")
        
        try:
            watermark = Image.new("RGBA", img.size, (255, 255, 255, 0))
            draw = ImageDraw.Draw(watermark)
            
            if color.startswith("#"):
                color = color.lstrip("#")
            
            try:
                if len(color) == 6:
                    r = int(color[0:2], 16)
                    g = int(color[2:4], 16)
                    b = int(color[4:6], 16)
                elif len(color) == 3:
                    r = int(color[0] + color[0], 16)
                    g = int(color[1] + color[1], 16)
                    b = int(color[2] + color[2], 16)
                else:
                    raise ValueError(f"无效的颜色格式: {color}")
            except Exception as e:
                raise HTTPException(status_code=400, detail=f"无效的颜色: {str(e)}")
            
            fill_color = (r, g, b, opacity)
            
            font = None
            font_path = get_msyh_font()
            
            try:
                if font_path:
                    font = ImageFont.truetype(font_path, font_size)
                else:
                    try:
                        font = ImageFont.truetype("arial.ttf", font_size)
                    except:
                        try:
                            font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", font_size)
                        except:
                            font = ImageFont.load_default()
            except Exception as e:
                font = ImageFont.load_default()
            
            try:
                text_bbox = draw.textbbox((0, 0), text, font=font)
                text_width = text_bbox[2] - text_bbox[0]
                text_height = text_bbox[3] - text_bbox[1]
            except Exception as e:
                raise HTTPException(status_code=500, detail=f"计算文字尺寸失败: {str(e)}")
            
            padding = 20
            
            try:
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
            except Exception as e:
                raise HTTPException(status_code=500, detail=f"计算位置失败: {str(e)}")
            
            try:
                if rotation != 0:
                    temp_img = Image.new("RGBA", (max(text_width, text_height) * 2, max(text_width, text_height) * 2), (255, 255, 255, 0))
                    temp_draw = ImageDraw.Draw(temp_img)
                    temp_draw.text((temp_img.width // 2 - text_width // 2, temp_img.height // 2 - text_height // 2), text, font=font, fill=fill_color)
                    temp_img = temp_img.rotate(rotation, expand=True)
                    
                    paste_x = x - (temp_img.width // 2 - text_width // 2)
                    paste_y = y - (temp_img.height // 2 - text_height // 2)
                    watermark.paste(temp_img, (paste_x, paste_y), temp_img)
                else:
                    draw.text((x, y), text, font=font, fill=fill_color)
            except Exception as e:
                raise HTTPException(status_code=500, detail=f"绘制水印失败: {str(e)}")
            
            try:
                result = Image.alpha_composite(img, watermark)
            except Exception as e:
                raise HTTPException(status_code=500, detail=f"合成图片失败: {str(e)}")
            
            buf = io.BytesIO()
            try:
                result.save(buf, format="PNG")
            except Exception as e:
                raise HTTPException(status_code=500, detail=f"保存图片失败: {str(e)}")
            
            buf.seek(0)
            
            return StreamingResponse(
                buf,
                media_type="image/png",
                headers={
                    "Content-Disposition": f"attachment; filename=watermarked_{file.filename.split('.')[0]}.png"
                }
            )
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"添加文字水印失败: {str(e)}")
            
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"处理请求失败: {str(e)}")

@app.post("/watermark/image")
async def add_image_watermark(
    file: UploadFile = File(...),
    watermark_file: UploadFile = File(...),
    opacity: int = Form(128),
    scale: float = Form(0.2),
    position: str = Form("bottom-right"),
    tile: bool = Form(False)
):
    try:
        if opacity < 0 or opacity > 255:
            raise HTTPException(status_code=400, detail="透明度必须在0-255之间")
        
        if scale < 0.01 or scale > 10:
            raise HTTPException(status_code=400, detail="缩放比例必须在0.01-10之间")
        
        valid_positions = ["top-left", "top-right", "bottom-left", "bottom-right", "center"]
        if position not in valid_positions and not tile:
            raise HTTPException(status_code=400, detail=f"无效的位置。有效值: {', '.join(valid_positions)}")
        
        image_bytes = await file.read()
        watermark_bytes = await watermark_file.read()
        
        try:
            img = Image.open(io.BytesIO(image_bytes)).convert("RGBA")
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"无法打开原图: {str(e)}")
        
        try:
            watermark = Image.open(io.BytesIO(watermark_bytes)).convert("RGBA")
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"无法打开水印图片: {str(e)}")
        
        try:
            if scale != 1.0:
                new_width = max(1, int(img.width * scale))
                new_height = max(1, int(watermark.height * (new_width / watermark.width)))
                watermark = watermark.resize((new_width, new_height), Image.Resampling.LANCZOS)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"调整水印尺寸失败: {str(e)}")
        
        try:
            if opacity < 255:
                alpha = watermark.split()[3]
                alpha = alpha.point(lambda p: p * opacity // 255)
                watermark.putalpha(alpha)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"调整透明度失败: {str(e)}")
        
        result = Image.new("RGBA", img.size, (255, 255, 255, 0))
        
        try:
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
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"绘制水印失败: {str(e)}")
        
        try:
            final = Image.alpha_composite(img, result)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"合成图片失败: {str(e)}")
        
        buf = io.BytesIO()
        try:
            final.save(buf, format="PNG")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"保存图片失败: {str(e)}")
        
        buf.seek(0)
        
        return StreamingResponse(
            buf,
            media_type="image/png",
            headers={
                "Content-Disposition": f"attachment; filename=watermarked_{file.filename.split('.')[0]}.png"
            }
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"处理请求失败: {str(e)}")

@app.post("/collage")
async def create_collage(
    files: List[UploadFile] = File(...),
    mode: str = Form("horizontal"),
    cols: int = Form(2),
    spacing: int = Form(10),
    bg_color: str = Form("#FFFFFF")
):
    try:
        if len(files) < 2:
            raise HTTPException(status_code=400, detail="至少需要2张图片")
        
        if len(files) > 50:
            raise HTTPException(status_code=400, detail="最多支持50张图片")
        
        valid_modes = ["horizontal", "vertical", "grid"]
        if mode not in valid_modes:
            raise HTTPException(status_code=400, detail=f"无效的拼接模式。有效值: {', '.join(valid_modes)}")
        
        if cols < 2 or cols > 10:
            raise HTTPException(status_code=400, detail="每行图片数必须在2-10之间")
        
        if spacing < 0 or spacing > 500:
            raise HTTPException(status_code=400, detail="间距必须在0-500之间")
        
        images = []
        max_width = 0
        max_height = 0
        
        for idx, file in enumerate(files):
            try:
                image_bytes = await file.read()
                img = Image.open(io.BytesIO(image_bytes))
                images.append(img)
                if img.width > max_width:
                    max_width = img.width
                if img.height > max_height:
                    max_height = img.height
            except Exception as e:
                raise HTTPException(status_code=400, detail=f"第 {idx + 1} 张图片无法打开: {str(e)}")
        
        try:
            if bg_color.startswith("#"):
                bg_color = bg_color.lstrip("#")
            
            if len(bg_color) == 6:
                r = int(bg_color[0:2], 16)
                g = int(bg_color[2:4], 16)
                b = int(bg_color[4:6], 16)
            elif len(bg_color) == 3:
                r = int(bg_color[0] + bg_color[0], 16)
                g = int(bg_color[1] + bg_color[1], 16)
                b = int(bg_color[2] + bg_color[2], 16)
            else:
                raise ValueError(f"无效的颜色格式: {bg_color}")
            
            bg = (r, g, b)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"无效的背景颜色: {str(e)}")
        
        try:
            if mode == "horizontal":
                try:
                    total_width = sum(img.width for img in images) + spacing * (len(images) - 1)
                    total_height = max(img.height for img in images)
                    
                    if total_width > 100000 or total_height > 100000:
                        raise HTTPException(status_code=400, detail="拼接后的图片太大，请减少图片数量或尺寸")
                    
                    result = Image.new("RGB", (total_width, total_height), bg)
                    
                    x = 0
                    for img in images:
                        result.paste(img, (x, (total_height - img.height) // 2))
                        x += img.width + spacing
                except HTTPException:
                    raise
                except Exception as e:
                    raise HTTPException(status_code=500, detail=f"横向拼接失败: {str(e)}")
            
            elif mode == "vertical":
                try:
                    total_width = max(img.width for img in images)
                    total_height = sum(img.height for img in images) + spacing * (len(images) - 1)
                    
                    if total_width > 100000 or total_height > 100000:
                        raise HTTPException(status_code=400, detail="拼接后的图片太大，请减少图片数量或尺寸")
                    
                    result = Image.new("RGB", (total_width, total_height), bg)
                    
                    y = 0
                    for img in images:
                        result.paste(img, ((total_width - img.width) // 2, y))
                        y += img.height + spacing
                except HTTPException:
                    raise
                except Exception as e:
                    raise HTTPException(status_code=500, detail=f"纵向拼接失败: {str(e)}")
            
            elif mode == "grid":
                try:
                    rows = (len(images) + cols - 1) // cols
                    cell_width = max_width
                    cell_height = max_height
                    
                    total_width = cell_width * cols + spacing * (cols - 1)
                    total_height = cell_height * rows + spacing * (rows - 1)
                    
                    if total_width > 100000 or total_height > 100000:
                        raise HTTPException(status_code=400, detail="拼接后的图片太大，请减少图片数量或尺寸")
                    
                    result = Image.new("RGB", (total_width, total_height), bg)
                    
                    for idx, img in enumerate(images):
                        row = idx // cols
                        col = idx % cols
                        
                        x = col * (cell_width + spacing) + (cell_width - img.width) // 2
                        y = row * (cell_height + spacing) + (cell_height - img.height) // 2
                        
                        result.paste(img, (x, y))
                except HTTPException:
                    raise
                except Exception as e:
                    raise HTTPException(status_code=500, detail=f"网格拼接失败: {str(e)}")
            else:
                raise HTTPException(status_code=400, detail="不支持的拼接模式")
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"创建拼接图失败: {str(e)}")
        
        buf = io.BytesIO()
        try:
            result.save(buf, format="PNG")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"保存图片失败: {str(e)}")
        
        buf.seek(0)
        
        return StreamingResponse(
            buf,
            media_type="image/png",
            headers={
                "Content-Disposition": "attachment; filename=collage.png"
            }
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"处理请求失败: {str(e)}")

@app.post("/remove-object")
async def remove_object(
    file: UploadFile = File(...),
    mask: str = Form(...),
    mask_type: str = Form("base64")
):
    try:
        if not CV2_AVAILABLE:
            raise HTTPException(status_code=500, detail="OpenCV 未安装，请安装 opencv-python")
        
        image_bytes = await file.read()
        
        try:
            img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"无法打开图片: {str(e)}")
        
        try:
            if mask_type == "base64":
                try:
                    if "," in mask:
                        mask_data = base64.b64decode(mask.split(",")[1])
                    else:
                        mask_data = base64.b64decode(mask)
                except Exception as e:
                    raise HTTPException(status_code=400, detail=f"无效的掩码数据: {str(e)}")
                
                try:
                    mask_img = Image.open(io.BytesIO(mask_data)).convert("L")
                    mask_img = mask_img.resize(img.size, Image.Resampling.LANCZOS)
                except Exception as e:
                    raise HTTPException(status_code=400, detail=f"无法解码掩码图片: {str(e)}")
            else:
                raise HTTPException(status_code=400, detail="不支持的掩码类型")
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"处理掩码失败: {str(e)}")
        
        try:
            img_array = np.array(img)
            mask_array = np.array(mask_img)
            
            mask_binary = (mask_array > 127).astype(np.uint8)
            
            if np.sum(mask_binary) == 0:
                buf = io.BytesIO()
                img.save(buf, format="PNG")
                buf.seek(0)
                return StreamingResponse(
                    buf,
                    media_type="image/png",
                    headers={
                        "Content-Disposition": f"attachment; filename=removed_{file.filename.split('.')[0]}.png"
                    }
                )
            
            if img_array.dtype != np.uint8:
                img_array = img_array.astype(np.uint8)
            if mask_binary.dtype != np.uint8:
                mask_binary = mask_binary.astype(np.uint8)
            
            if len(img_array.shape) == 2:
                img_array = cv2.cvtColor(img_array, cv2.COLOR_GRAY2BGR)
            elif img_array.shape[2] == 3:
                img_array = cv2.cvtColor(img_array, cv2.COLOR_RGB2BGR)
            elif img_array.shape[2] == 4:
                img_array = cv2.cvtColor(img_array, cv2.COLOR_RGBA2BGR)
            
            try:
                radius = 3
                result_array = cv2.inpaint(img_array, mask_binary, radius, cv2.INPAINT_TELEA)
            except Exception as e:
                try:
                    result_array = cv2.inpaint(img_array, mask_binary, 5, cv2.INPAINT_NS)
                except Exception as e2:
                    raise HTTPException(status_code=500, detail=f"OpenCV inpaint 失败: {str(e)}, {str(e2)}")
            
            result_array = cv2.cvtColor(result_array, cv2.COLOR_BGR2RGB)
            result = Image.fromarray(result_array.astype(np.uint8))
            
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"图像修复失败: {str(e)}")
        
        buf = io.BytesIO()
        try:
            result.save(buf, format="PNG")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"保存图片失败: {str(e)}")
        
        buf.seek(0)
        
        return StreamingResponse(
            buf,
            media_type="image/png",
            headers={
                "Content-Disposition": f"attachment; filename=removed_{file.filename.split('.')[0]}.png"
            }
        )
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"处理请求失败: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
