document.addEventListener('DOMContentLoaded', function() {
    lucide.createIcons();
    
    const loadingOverlay = document.getElementById('loadingOverlay');
    const loadingText = document.getElementById('loadingText');

    function showLoading(text = '正在处理图片，请稍候...') {
        loadingText.textContent = text;
        loadingOverlay.classList.remove('hidden');
    }

    function hideLoading() {
        loadingOverlay.classList.add('hidden');
    }

    function downloadBlob(blob, filename) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    function dataURLtoFile(dataurl, filename) {
        const arr = dataurl.split(',');
        const mime = arr[0].match(/:(.*?);/)[1];
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
            u8arr[n] = bstr.charCodeAt(n);
        }
        return new File([u8arr], filename, { type: mime });
    }

    document.querySelectorAll('.tab-button').forEach(button => {
        button.addEventListener('click', function() {
            const tab = this.dataset.tab;
            
            document.querySelectorAll('.tab-button').forEach(btn => {
                btn.classList.remove('active');
            });
            this.classList.add('active');
            
            document.querySelectorAll('.tab-content').forEach(content => {
                content.classList.remove('active');
            });
            document.getElementById(`tab-${tab}`).classList.add('active');
        });
    });

    const removebgTab = {
        uploadArea: document.getElementById('uploadAreaRemovebg'),
        fileInput: document.getElementById('fileInputRemovebg'),
        imagePreviewContainer: document.getElementById('imagePreviewContainerRemovebg'),
        optionsContainer: document.getElementById('optionsContainerRemovebg'),
        actionButtons: document.getElementById('actionButtonsRemovebg'),
        originalImage: document.getElementById('originalImageRemovebg'),
        resultPlaceholder: document.getElementById('resultPlaceholderRemovebg'),
        resultImage: document.getElementById('resultImageRemovebg'),
        processButton: document.getElementById('processButtonRemovebg'),
        downloadButton: document.getElementById('downloadButtonRemovebg'),
        resetButton: document.getElementById('resetButtonRemovebg'),
        customColor: document.getElementById('customColorRemovebg'),
        
        selectedFile: null,
        processedImageBlob: null,
        selectedBgColor: 'transparent',

        init() {
            this.bindEvents();
        },

        bindEvents() {
            this.uploadArea.addEventListener('click', () => this.fileInput.click());
            this.fileInput.addEventListener('change', (e) => this.handleFileSelect(e));
            this.setupDragDrop(this.uploadArea, (file) => this.handleFile(file));

            document.querySelectorAll('#optionsContainerRemovebg .color-option').forEach(button => {
                button.addEventListener('click', () => {
                    document.querySelectorAll('#optionsContainerRemovebg .color-option').forEach(btn => {
                        btn.classList.remove('selected');
                    });
                    button.classList.add('selected');
                    this.selectedBgColor = button.dataset.color;
                });
            });

            this.customColor.addEventListener('change', () => {
                document.querySelectorAll('#optionsContainerRemovebg .color-option').forEach(btn => {
                    btn.classList.remove('selected');
                });
                this.selectedBgColor = this.customColor.value;
            });

            this.processButton.addEventListener('click', () => this.processImage());
            this.downloadButton.addEventListener('click', () => this.downloadImage());
            this.resetButton.addEventListener('click', () => this.reset());
        },

        setupDragDrop(element, callback) {
            element.addEventListener('dragover', (e) => {
                e.preventDefault();
                element.classList.add('dragover');
            });
            
            element.addEventListener('dragleave', (e) => {
                e.preventDefault();
                element.classList.remove('dragover');
            });
            
            element.addEventListener('drop', (e) => {
                e.preventDefault();
                element.classList.remove('dragover');
                
                if (e.dataTransfer.files.length > 0) {
                    const file = e.dataTransfer.files[0];
                    if (file.type.startsWith('image/')) {
                        callback(file);
                    } else {
                        alert('请选择图片文件');
                    }
                }
            });
        },

        handleFileSelect(e) {
            if (e.target.files.length > 0) {
                this.handleFile(e.target.files[0]);
            }
        },

        handleFile(file) {
            if (!file.type.startsWith('image/')) {
                alert('请选择图片文件');
                return;
            }
            
            this.selectedFile = file;
            
            const reader = new FileReader();
            reader.onload = (e) => {
                this.originalImage.src = e.target.result;
                this.imagePreviewContainer.classList.remove('hidden');
                this.imagePreviewContainer.classList.add('fade-in');
                this.optionsContainer.classList.remove('hidden');
                this.optionsContainer.classList.add('fade-in');
                this.actionButtons.classList.remove('hidden');
                this.actionButtons.classList.add('fade-in');
                
                this.resultPlaceholder.classList.remove('hidden');
                this.resultImage.classList.add('hidden');
                this.downloadButton.classList.add('hidden');
            };
            reader.readAsDataURL(file);
        },

        async processImage() {
            if (!this.selectedFile) {
                alert('请先选择图片');
                return;
            }
            
            showLoading('正在智能抠图，请稍候...');
            this.processButton.disabled = true;
            
            try {
                const formData = new FormData();
                formData.append('file', this.selectedFile);
                
                if (this.selectedBgColor !== 'transparent') {
                    formData.append('bg_color', this.selectedBgColor);
                }
                
                const response = await fetch('/remove-background', {
                    method: 'POST',
                    body: formData
                });
                
                if (response.ok) {
                    this.processedImageBlob = await response.blob();
                    const imageUrl = URL.createObjectURL(this.processedImageBlob);
                    
                    this.resultImage.src = imageUrl;
                    this.resultPlaceholder.classList.add('hidden');
                    this.resultImage.classList.remove('hidden');
                    this.resultImage.classList.add('fade-in');
                    this.downloadButton.classList.remove('hidden');
                } else {
                    const errorText = await response.text();
                    alert('处理失败: ' + errorText);
                }
            } catch (error) {
                console.error('处理图片时出错:', error);
                alert('处理失败，请重试');
            } finally {
                hideLoading();
                this.processButton.disabled = false;
            }
        },

        downloadImage() {
            if (!this.processedImageBlob) {
                alert('没有可下载的图片');
                return;
            }
            
            const originalName = this.selectedFile ? this.selectedFile.name.split('.')[0] : 'processed';
            downloadBlob(this.processedImageBlob, `processed_${originalName}.png`);
        },

        reset() {
            this.selectedFile = null;
            this.processedImageBlob = null;
            this.selectedBgColor = 'transparent';
            
            this.fileInput.value = '';
            this.imagePreviewContainer.classList.add('hidden');
            this.optionsContainer.classList.add('hidden');
            this.actionButtons.classList.add('hidden');
            
            document.querySelectorAll('#optionsContainerRemovebg .color-option').forEach(btn => {
                btn.classList.remove('selected');
            });
            document.querySelector('#optionsContainerRemovebg .color-option[data-color="transparent"]').classList.add('selected');
            
            this.customColor.value = '#ffffff';
            
            this.resultPlaceholder.classList.remove('hidden');
            this.resultImage.classList.add('hidden');
            this.downloadButton.classList.add('hidden');
        }
    };

    const editTab = {
        uploadArea: document.getElementById('uploadAreaEdit'),
        fileInput: document.getElementById('fileInputEdit'),
        editToolsContainer: document.getElementById('editToolsContainer'),
        actionButtons: document.getElementById('actionButtonsEdit'),
        editImage: document.getElementById('editImage'),
        editResultImage: document.getElementById('editResultImage'),
        editResultPlaceholder: document.getElementById('editResultPlaceholder'),
        downloadButton: document.getElementById('downloadButtonEdit'),
        resetButton: document.getElementById('resetButtonEdit'),
        
        toggleCrop: document.getElementById('toggleCrop'),
        cropOverlay: document.getElementById('cropOverlay'),
        cropInfo: document.getElementById('cropInfo'),
        applyCrop: document.getElementById('applyCrop'),
        cropPosition: document.getElementById('cropPosition'),
        cropSize: document.getElementById('cropSize'),
        
        rotateLeft: document.getElementById('rotateLeft'),
        rotateRight: document.getElementById('rotateRight'),
        flipHorizontal: document.getElementById('flipHorizontal'),
        flipVertical: document.getElementById('flipVertical'),
        rotateAngle: document.getElementById('rotateAngle'),
        rotateAngleValue: document.getElementById('rotateAngleValue'),
        applyRotate: document.getElementById('applyRotate'),
        
        resizeWidth: document.getElementById('resizeWidth'),
        resizeHeight: document.getElementById('resizeHeight'),
        maintainAspectRatio: document.getElementById('maintainAspectRatio'),
        originalSizeInfo: document.getElementById('originalSizeInfo'),
        applyResize: document.getElementById('applyResize'),
        
        convertFormat: document.getElementById('convertFormat'),
        applyConvert: document.getElementById('applyConvert'),

        selectedFile: null,
        currentImageBlob: null,
        originalWidth: 0,
        originalHeight: 0,
        cropMode: false,
        cropRect: { x: 0, y: 0, width: 0, height: 0 },
        isDragging: false,
        isResizing: false,
        resizeHandle: null,
        dragStartX: 0,
        dragStartY: 0,
        currentAngle: 0,
        currentFlipH: false,
        currentFlipV: false,

        init() {
            this.bindEvents();
        },

        bindEvents() {
            this.uploadArea.addEventListener('click', () => this.fileInput.click());
            this.fileInput.addEventListener('change', (e) => this.handleFileSelect(e));
            this.setupDragDrop(this.uploadArea, (file) => this.handleFile(file));

            this.toggleCrop.addEventListener('click', () => this.toggleCropMode());
            this.applyCrop.addEventListener('click', () => this.applyCropImage());

            this.rotateLeft.addEventListener('click', () => this.quickRotate(-90));
            this.rotateRight.addEventListener('click', () => this.quickRotate(90));
            this.flipHorizontal.addEventListener('click', () => this.flipImage(true));
            this.flipVertical.addEventListener('click', () => this.flipImage(false));
            this.rotateAngle.addEventListener('input', (e) => {
                this.rotateAngleValue.textContent = e.target.value + '°';
            });
            this.applyRotate.addEventListener('click', () => this.applyRotateImage());

            this.resizeWidth.addEventListener('input', () => this.handleResizeInput('width'));
            this.resizeHeight.addEventListener('input', () => this.handleResizeInput('height'));
            this.applyResize.addEventListener('click', () => this.applyResizeImage());

            this.applyConvert.addEventListener('click', () => this.applyConvertFormat());

            this.downloadButton.addEventListener('click', () => this.downloadImage());
            this.resetButton.addEventListener('click', () => this.reset());

            this.cropOverlay.addEventListener('mousedown', (e) => this.handleCropMouseDown(e));
            document.addEventListener('mousemove', (e) => this.handleCropMouseMove(e));
            document.addEventListener('mouseup', () => this.handleCropMouseUp());
        },

        setupDragDrop(element, callback) {
            element.addEventListener('dragover', (e) => {
                e.preventDefault();
                element.classList.add('dragover');
            });
            
            element.addEventListener('dragleave', (e) => {
                e.preventDefault();
                element.classList.remove('dragover');
            });
            
            element.addEventListener('drop', (e) => {
                e.preventDefault();
                element.classList.remove('dragover');
                
                if (e.dataTransfer.files.length > 0) {
                    const file = e.dataTransfer.files[0];
                    if (file.type.startsWith('image/')) {
                        callback(file);
                    } else {
                        alert('请选择图片文件');
                    }
                }
            });
        },

        handleFileSelect(e) {
            if (e.target.files.length > 0) {
                this.handleFile(e.target.files[0]);
            }
        },

        handleFile(file) {
            if (!file.type.startsWith('image/')) {
                alert('请选择图片文件');
                return;
            }
            
            this.selectedFile = file;
            this.currentImageBlob = file;
            
            const reader = new FileReader();
            reader.onload = (e) => {
                this.editImage.src = e.target.result;
                
                const img = new Image();
                img.onload = () => {
                    this.originalWidth = img.width;
                    this.originalHeight = img.height;
                    this.originalSizeInfo.textContent = `原始尺寸: ${img.width} x ${img.height}`;
                    this.resizeWidth.placeholder = img.width;
                    this.resizeHeight.placeholder = img.height;
                };
                img.src = e.target.result;
                
                this.editToolsContainer.classList.remove('hidden');
                this.editToolsContainer.classList.add('fade-in');
                this.actionButtons.classList.remove('hidden');
                this.actionButtons.classList.add('fade-in');
                
                this.editResultPlaceholder.classList.remove('hidden');
                this.editResultImage.classList.add('hidden');
            };
            reader.readAsDataURL(file);
        },

        toggleCropMode() {
            this.cropMode = !this.cropMode;
            
            if (this.cropMode) {
                this.toggleCrop.textContent = '取消裁剪模式';
                this.cropOverlay.classList.remove('hidden');
                this.cropInfo.classList.remove('hidden');
                this.applyCrop.classList.remove('hidden');
                
                const imgRect = this.editImage.getBoundingClientRect();
                const containerRect = document.getElementById('editImageContainer').getBoundingClientRect();
                
                this.cropRect = {
                    x: 20,
                    y: 20,
                    width: imgRect.width - 40,
                    height: imgRect.height - 40
                };
                
                this.updateCropOverlay();
            } else {
                this.toggleCrop.textContent = '启用裁剪模式';
                this.cropOverlay.classList.add('hidden');
                this.cropInfo.classList.add('hidden');
                this.applyCrop.classList.add('hidden');
            }
        },

        updateCropOverlay() {
            this.cropOverlay.style.left = this.cropRect.x + 'px';
            this.cropOverlay.style.top = this.cropRect.y + 'px';
            this.cropOverlay.style.width = this.cropRect.width + 'px';
            this.cropOverlay.style.height = this.cropRect.height + 'px';
            
            this.cropPosition.textContent = `${Math.round(this.cropRect.x)}, ${Math.round(this.cropRect.y)}`;
            this.cropSize.textContent = `${Math.round(this.cropRect.width)} x ${Math.round(this.cropRect.height)}`;
        },

        handleCropMouseDown(e) {
            e.preventDefault();
            
            const handle = e.target.dataset.handle;
            if (handle) {
                this.isResizing = true;
                this.resizeHandle = handle;
            } else if (e.target === this.cropOverlay) {
                this.isDragging = true;
            }
            
            this.dragStartX = e.clientX;
            this.dragStartY = e.clientY;
        },

        handleCropMouseMove(e) {
            if (!this.isDragging && !this.isResizing) return;
            
            const dx = e.clientX - this.dragStartX;
            const dy = e.clientY - this.dragStartY;
            
            if (this.isDragging) {
                this.cropRect.x = Math.max(0, Math.min(this.cropRect.x + dx, this.editImage.offsetWidth - this.cropRect.width));
                this.cropRect.y = Math.max(0, Math.min(this.cropRect.y + dy, this.editImage.offsetHeight - this.cropRect.height));
            } else if (this.isResizing) {
                const handle = this.resizeHandle;
                
                if (handle === 'se') {
                    this.cropRect.width = Math.max(50, this.cropRect.width + dx);
                    this.cropRect.height = Math.max(50, this.cropRect.height + dy);
                } else if (handle === 'sw') {
                    this.cropRect.x += dx;
                    this.cropRect.width = Math.max(50, this.cropRect.width - dx);
                    this.cropRect.height = Math.max(50, this.cropRect.height + dy);
                } else if (handle === 'ne') {
                    this.cropRect.y += dy;
                    this.cropRect.width = Math.max(50, this.cropRect.width + dx);
                    this.cropRect.height = Math.max(50, this.cropRect.height - dy);
                } else if (handle === 'nw') {
                    this.cropRect.x += dx;
                    this.cropRect.y += dy;
                    this.cropRect.width = Math.max(50, this.cropRect.width - dx);
                    this.cropRect.height = Math.max(50, this.cropRect.height - dy);
                }
            }
            
            this.dragStartX = e.clientX;
            this.dragStartY = e.clientY;
            
            this.updateCropOverlay();
        },

        handleCropMouseUp() {
            this.isDragging = false;
            this.isResizing = false;
            this.resizeHandle = null;
        },

        async applyCropImage() {
            if (!this.currentImageBlob) return;
            
            const imgRect = this.editImage.getBoundingClientRect();
            const scaleX = this.originalWidth / imgRect.width;
            const scaleY = this.originalHeight / imgRect.height;
            
            const x = Math.round(this.cropRect.x * scaleX);
            const y = Math.round(this.cropRect.y * scaleY);
            const width = Math.round(this.cropRect.width * scaleX);
            const height = Math.round(this.cropRect.height * scaleY);
            
            showLoading('正在裁剪图片...');
            
            try {
                const formData = new FormData();
                formData.append('file', this.currentImageBlob);
                formData.append('x', x);
                formData.append('y', y);
                formData.append('width', width);
                formData.append('height', height);
                
                const response = await fetch('/edit/crop', {
                    method: 'POST',
                    body: formData
                });
                
                if (response.ok) {
                    this.currentImageBlob = await response.blob();
                    const imageUrl = URL.createObjectURL(this.currentImageBlob);
                    
                    this.editResultImage.src = imageUrl;
                    this.editResultPlaceholder.classList.add('hidden');
                    this.editResultImage.classList.remove('hidden');
                    this.editResultImage.classList.add('fade-in');
                    
                    this.editImage.src = imageUrl;
                    this.originalWidth = width;
                    this.originalHeight = height;
                    this.originalSizeInfo.textContent = `原始尺寸: ${width} x ${height}`;
                } else {
                    alert('裁剪失败');
                }
            } catch (error) {
                console.error('裁剪出错:', error);
                alert('裁剪失败，请重试');
            } finally {
                hideLoading();
                this.toggleCropMode();
            }
        },

        quickRotate(angle) {
            this.currentAngle = angle;
        },

        flipImage(horizontal) {
            if (horizontal) {
                this.currentFlipH = !this.currentFlipH;
            } else {
                this.currentFlipV = !this.currentFlipV;
            }
        },

        async applyRotateImage() {
            if (!this.currentImageBlob) return;
            
            const angle = parseInt(this.rotateAngle.value) || this.currentAngle;
            
            showLoading('正在旋转图片...');
            
            try {
                const formData = new FormData();
                formData.append('file', this.currentImageBlob);
                formData.append('angle', angle);
                formData.append('expand', true);
                formData.append('flip_horizontal', this.currentFlipH);
                formData.append('flip_vertical', this.currentFlipV);
                
                const response = await fetch('/edit/rotate', {
                    method: 'POST',
                    body: formData
                });
                
                if (response.ok) {
                    this.currentImageBlob = await response.blob();
                    const imageUrl = URL.createObjectURL(this.currentImageBlob);
                    
                    this.editResultImage.src = imageUrl;
                    this.editResultPlaceholder.classList.add('hidden');
                    this.editResultImage.classList.remove('hidden');
                    this.editResultImage.classList.add('fade-in');
                    
                    this.editImage.src = imageUrl;
                    
                    this.currentAngle = 0;
                    this.currentFlipH = false;
                    this.currentFlipV = false;
                    this.rotateAngle.value = 0;
                    this.rotateAngleValue.textContent = '0°';
                } else {
                    alert('旋转失败');
                }
            } catch (error) {
                console.error('旋转出错:', error);
                alert('旋转失败，请重试');
            } finally {
                hideLoading();
            }
        },

        handleResizeInput(type) {
            if (!this.maintainAspectRatio.checked) return;
            
            const width = parseInt(this.resizeWidth.value) || 0;
            const height = parseInt(this.resizeHeight.value) || 0;
            
            if (type === 'width' && width > 0) {
                const ratio = width / this.originalWidth;
                this.resizeHeight.value = Math.round(this.originalHeight * ratio);
            } else if (type === 'height' && height > 0) {
                const ratio = height / this.originalHeight;
                this.resizeWidth.value = Math.round(this.originalWidth * ratio);
            }
        },

        async applyResizeImage() {
            if (!this.currentImageBlob) return;
            
            const width = parseInt(this.resizeWidth.value) || 0;
            const height = parseInt(this.resizeHeight.value) || 0;
            
            if (width <= 0 && height <= 0) {
                alert('请输入宽度或高度');
                return;
            }
            
            showLoading('正在调整尺寸...');
            
            try {
                const formData = new FormData();
                formData.append('file', this.currentImageBlob);
                formData.append('width', width);
                formData.append('height', height);
                formData.append('maintain_aspect_ratio', this.maintainAspectRatio.checked);
                
                const response = await fetch('/edit/resize', {
                    method: 'POST',
                    body: formData
                });
                
                if (response.ok) {
                    this.currentImageBlob = await response.blob();
                    const imageUrl = URL.createObjectURL(this.currentImageBlob);
                    
                    this.editResultImage.src = imageUrl;
                    this.editResultPlaceholder.classList.add('hidden');
                    this.editResultImage.classList.remove('hidden');
                    this.editResultImage.classList.add('fade-in');
                    
                    this.editImage.src = imageUrl;
                    
                    if (width > 0) this.originalWidth = width;
                    if (height > 0) this.originalHeight = height;
                    this.originalSizeInfo.textContent = `原始尺寸: ${this.originalWidth} x ${this.originalHeight}`;
                } else {
                    alert('调整尺寸失败');
                }
            } catch (error) {
                console.error('调整尺寸出错:', error);
                alert('调整尺寸失败，请重试');
            } finally {
                hideLoading();
            }
        },

        async applyConvertFormat() {
            if (!this.currentImageBlob) return;
            
            const format = this.convertFormat.value;
            
            showLoading(`正在转换为 ${format} 格式...`);
            
            try {
                const formData = new FormData();
                formData.append('file', this.currentImageBlob);
                formData.append('format', format);
                
                const response = await fetch('/edit/convert', {
                    method: 'POST',
                    body: formData
                });
                
                if (response.ok) {
                    const blob = await response.blob();
                    const ext = format.toLowerCase();
                    const originalName = this.selectedFile ? this.selectedFile.name.split('.')[0] : 'image';
                    downloadBlob(blob, `converted_${originalName}.${ext === 'jpeg' ? 'jpg' : ext}`);
                } else {
                    alert('格式转换失败');
                }
            } catch (error) {
                console.error('格式转换出错:', error);
                alert('格式转换失败，请重试');
            } finally {
                hideLoading();
            }
        },

        downloadImage() {
            if (!this.currentImageBlob) {
                alert('没有可下载的图片');
                return;
            }
            
            const originalName = this.selectedFile ? this.selectedFile.name.split('.')[0] : 'edited';
            downloadBlob(this.currentImageBlob, `edited_${originalName}.png`);
        },

        reset() {
            this.selectedFile = null;
            this.currentImageBlob = null;
            this.originalWidth = 0;
            this.originalHeight = 0;
            this.cropMode = false;
            this.currentAngle = 0;
            this.currentFlipH = false;
            this.currentFlipV = false;
            
            this.fileInput.value = '';
            this.editToolsContainer.classList.add('hidden');
            this.actionButtons.classList.add('hidden');
            
            this.editResultPlaceholder.classList.remove('hidden');
            this.editResultImage.classList.add('hidden');
            
            this.resizeWidth.value = '';
            this.resizeHeight.value = '';
            this.rotateAngle.value = 0;
            this.rotateAngleValue.textContent = '0°';
        }
    };

    const watermarkTab = {
        uploadArea: document.getElementById('uploadAreaWatermark'),
        fileInput: document.getElementById('fileInputWatermark'),
        watermarkToolsContainer: document.getElementById('watermarkToolsContainer'),
        actionButtons: document.getElementById('actionButtonsWatermark'),
        watermarkImage: document.getElementById('watermarkImage'),
        watermarkResultImage: document.getElementById('watermarkResultImage'),
        watermarkResultPlaceholder: document.getElementById('watermarkResultPlaceholder'),
        downloadButton: document.getElementById('downloadButtonWatermark'),
        resetButton: document.getElementById('resetButtonWatermark'),
        
        textWatermarkTab: document.getElementById('textWatermarkTab'),
        imageWatermarkTab: document.getElementById('imageWatermarkTab'),
        textWatermarkSettings: document.getElementById('textWatermarkSettings'),
        imageWatermarkSettings: document.getElementById('imageWatermarkSettings'),
        
        watermarkText: document.getElementById('watermarkText'),
        watermarkFontSize: document.getElementById('watermarkFontSize'),
        fontSizeValue: document.getElementById('fontSizeValue'),
        watermarkColor: document.getElementById('watermarkColor'),
        watermarkOpacity: document.getElementById('watermarkOpacity'),
        opacityValue: document.getElementById('opacityValue'),
        watermarkPosition: document.getElementById('watermarkPosition'),
        watermarkRotation: document.getElementById('watermarkRotation'),
        textRotationValue: document.getElementById('textRotationValue'),
        
        logoUploadArea: document.getElementById('logoUploadArea'),
        logoFileInput: document.getElementById('logoFileInput'),
        logoPreviewContainer: document.getElementById('logoPreviewContainer'),
        logoPreview: document.getElementById('logoPreview'),
        logoScale: document.getElementById('logoScale'),
        logoScaleValue: document.getElementById('logoScaleValue'),
        logoOpacity: document.getElementById('logoOpacity'),
        logoOpacityValue: document.getElementById('logoOpacityValue'),
        logoPosition: document.getElementById('logoPosition'),
        tileWatermark: document.getElementById('tileWatermark'),
        
        previewWatermark: document.getElementById('previewWatermark'),
        applyWatermark: document.getElementById('applyWatermark'),

        selectedFile: null,
        currentImageBlob: null,
        logoFile: null,
        watermarkMode: 'text',

        init() {
            this.bindEvents();
        },

        bindEvents() {
            this.uploadArea.addEventListener('click', () => this.fileInput.click());
            this.fileInput.addEventListener('change', (e) => this.handleFileSelect(e));
            this.setupDragDrop(this.uploadArea, (file) => this.handleFile(file));

            this.textWatermarkTab.addEventListener('click', () => this.switchMode('text'));
            this.imageWatermarkTab.addEventListener('click', () => this.switchMode('image'));

            this.watermarkFontSize.addEventListener('input', (e) => {
                this.fontSizeValue.textContent = e.target.value;
            });
            this.watermarkOpacity.addEventListener('input', (e) => {
                this.opacityValue.textContent = e.target.value;
            });
            this.watermarkRotation.addEventListener('input', (e) => {
                this.textRotationValue.textContent = e.target.value;
            });

            this.logoUploadArea.addEventListener('click', () => this.logoFileInput.click());
            this.logoFileInput.addEventListener('change', (e) => this.handleLogoSelect(e));

            this.logoScale.addEventListener('input', (e) => {
                this.logoScaleValue.textContent = e.target.value;
            });
            this.logoOpacity.addEventListener('input', (e) => {
                this.logoOpacityValue.textContent = e.target.value;
            });

            this.previewWatermark.addEventListener('click', () => this.preview());
            this.applyWatermark.addEventListener('click', () => this.apply());

            this.downloadButton.addEventListener('click', () => this.downloadImage());
            this.resetButton.addEventListener('click', () => this.reset());
        },

        setupDragDrop(element, callback) {
            element.addEventListener('dragover', (e) => {
                e.preventDefault();
                element.classList.add('dragover');
            });
            
            element.addEventListener('dragleave', (e) => {
                e.preventDefault();
                element.classList.remove('dragover');
            });
            
            element.addEventListener('drop', (e) => {
                e.preventDefault();
                element.classList.remove('dragover');
                
                if (e.dataTransfer.files.length > 0) {
                    const file = e.dataTransfer.files[0];
                    if (file.type.startsWith('image/')) {
                        callback(file);
                    } else {
                        alert('请选择图片文件');
                    }
                }
            });
        },

        handleFileSelect(e) {
            if (e.target.files.length > 0) {
                this.handleFile(e.target.files[0]);
            }
        },

        handleFile(file) {
            if (!file.type.startsWith('image/')) {
                alert('请选择图片文件');
                return;
            }
            
            this.selectedFile = file;
            this.currentImageBlob = file;
            
            const reader = new FileReader();
            reader.onload = (e) => {
                this.watermarkImage.src = e.target.result;
                this.watermarkToolsContainer.classList.remove('hidden');
                this.watermarkToolsContainer.classList.add('fade-in');
                this.actionButtons.classList.remove('hidden');
                this.actionButtons.classList.add('fade-in');
                
                this.watermarkResultPlaceholder.classList.remove('hidden');
                this.watermarkResultImage.classList.add('hidden');
            };
            reader.readAsDataURL(file);
        },

        handleLogoSelect(e) {
            if (e.target.files.length > 0) {
                const file = e.target.files[0];
                if (!file.type.startsWith('image/')) {
                    alert('请选择图片文件');
                    return;
                }
                
                this.logoFile = file;
                const reader = new FileReader();
                reader.onload = (e) => {
                    this.logoPreview.src = e.target.result;
                    this.logoPreviewContainer.classList.remove('hidden');
                };
                reader.readAsDataURL(file);
            }
        },

        switchMode(mode) {
            this.watermarkMode = mode;
            
            if (mode === 'text') {
                this.textWatermarkTab.classList.add('bg-blue-500', 'text-white');
                this.textWatermarkTab.classList.remove('bg-gray-100', 'text-gray-700');
                this.imageWatermarkTab.classList.remove('bg-blue-500', 'text-white');
                this.imageWatermarkTab.classList.add('bg-gray-100', 'text-gray-700');
                this.textWatermarkSettings.classList.remove('hidden');
                this.imageWatermarkSettings.classList.add('hidden');
            } else {
                this.imageWatermarkTab.classList.add('bg-blue-500', 'text-white');
                this.imageWatermarkTab.classList.remove('bg-gray-100', 'text-gray-700');
                this.textWatermarkTab.classList.remove('bg-blue-500', 'text-white');
                this.textWatermarkTab.classList.add('bg-gray-100', 'text-gray-700');
                this.imageWatermarkSettings.classList.remove('hidden');
                this.textWatermarkSettings.classList.add('hidden');
            }
        },

        async preview() {
            await this.applyWatermarkInternal(false);
        },

        async apply() {
            await this.applyWatermarkInternal(true);
        },

        async applyWatermarkInternal(isApply) {
            if (!this.currentImageBlob) {
                alert('请先上传图片');
                return;
            }
            
            showLoading('正在添加水印...');
            
            try {
                let response;
                
                if (this.watermarkMode === 'text') {
                    const text = this.watermarkText.value;
                    if (!text) {
                        alert('请输入水印文字');
                        hideLoading();
                        return;
                    }
                    
                    const formData = new FormData();
                    formData.append('file', this.currentImageBlob);
                    formData.append('text', text);
                    formData.append('font_size', this.watermarkFontSize.value);
                    formData.append('color', this.watermarkColor.value);
                    formData.append('opacity', Math.round(parseInt(this.watermarkOpacity.value) * 2.55));
                    formData.append('position', this.watermarkPosition.value);
                    formData.append('rotation', this.watermarkRotation.value);
                    
                    response = await fetch('/watermark/text', {
                        method: 'POST',
                        body: formData
                    });
                } else {
                    if (!this.logoFile) {
                        alert('请先上传Logo图片');
                        hideLoading();
                        return;
                    }
                    
                    const formData = new FormData();
                    formData.append('file', this.currentImageBlob);
                    formData.append('watermark_file', this.logoFile);
                    formData.append('opacity', Math.round(parseInt(this.logoOpacity.value) * 2.55));
                    formData.append('scale', parseInt(this.logoScale.value) / 100);
                    formData.append('position', this.logoPosition.value);
                    formData.append('tile', this.tileWatermark.checked);
                    
                    response = await fetch('/watermark/image', {
                        method: 'POST',
                        body: formData
                    });
                }
                
                if (response.ok) {
                    const blob = await response.blob();
                    const imageUrl = URL.createObjectURL(blob);
                    
                    this.watermarkResultImage.src = imageUrl;
                    this.watermarkResultPlaceholder.classList.add('hidden');
                    this.watermarkResultImage.classList.remove('hidden');
                    this.watermarkResultImage.classList.add('fade-in');
                    
                    if (isApply) {
                        this.currentImageBlob = blob;
                        this.watermarkImage.src = imageUrl;
                    }
                } else {
                    alert('添加水印失败');
                }
            } catch (error) {
                console.error('添加水印出错:', error);
                alert('添加水印失败，请重试');
            } finally {
                hideLoading();
            }
        },

        downloadImage() {
            if (!this.currentImageBlob) {
                alert('没有可下载的图片');
                return;
            }
            
            const originalName = this.selectedFile ? this.selectedFile.name.split('.')[0] : 'watermarked';
            downloadBlob(this.currentImageBlob, `watermarked_${originalName}.png`);
        },

        reset() {
            this.selectedFile = null;
            this.currentImageBlob = null;
            this.logoFile = null;
            this.watermarkMode = 'text';
            
            this.fileInput.value = '';
            this.watermarkToolsContainer.classList.add('hidden');
            this.actionButtons.classList.add('hidden');
            
            this.watermarkResultPlaceholder.classList.remove('hidden');
            this.watermarkResultImage.classList.add('hidden');
            
            this.logoPreviewContainer.classList.add('hidden');
            this.switchMode('text');
        }
    };

    const collageTab = {
        uploadArea: document.getElementById('uploadAreaCollage'),
        fileInput: document.getElementById('fileInputCollage'),
        collageToolsContainer: document.getElementById('collageToolsContainer'),
        actionButtons: document.getElementById('actionButtonsCollage'),
        collageImageList: document.getElementById('collageImageList'),
        imageCount: document.getElementById('imageCount'),
        collageResultImage: document.getElementById('collageResultImage'),
        collageResultPlaceholder: document.getElementById('collageResultPlaceholder'),
        downloadButton: document.getElementById('downloadButtonCollage'),
        resetButton: document.getElementById('resetButtonCollage'),
        
        collageMode: document.getElementById('collageMode'),
        gridSettings: document.getElementById('gridSettings'),
        gridCols: document.getElementById('gridCols'),
        gridColsValue: document.getElementById('gridColsValue'),
        collageSpacing: document.getElementById('collageSpacing'),
        collageSpacingValue: document.getElementById('collageSpacingValue'),
        collageBgColor: document.getElementById('collageBgColor'),
        
        previewCollage: document.getElementById('previewCollage'),
        applyCollage: document.getElementById('applyCollage'),

        files: [],
        currentResultBlob: null,
        draggedItem: null,

        init() {
            this.bindEvents();
        },

        bindEvents() {
            this.uploadArea.addEventListener('click', () => this.fileInput.click());
            this.fileInput.addEventListener('change', (e) => this.handleFilesSelect(e));
            this.setupDragDrop(this.uploadArea, (files) => this.handleFiles(files));

            this.collageMode.addEventListener('change', (e) => {
                if (e.target.value === 'grid') {
                    this.gridSettings.classList.remove('hidden');
                } else {
                    this.gridSettings.classList.add('hidden');
                }
            });

            this.gridCols.addEventListener('input', (e) => {
                this.gridColsValue.textContent = e.target.value;
            });

            this.collageSpacing.addEventListener('input', (e) => {
                this.collageSpacingValue.textContent = e.target.value;
            });

            this.previewCollage.addEventListener('click', () => this.preview());
            this.applyCollage.addEventListener('click', () => this.apply());

            this.downloadButton.addEventListener('click', () => this.downloadImage());
            this.resetButton.addEventListener('click', () => this.reset());
        },

        setupDragDrop(element, callback) {
            element.addEventListener('dragover', (e) => {
                e.preventDefault();
                element.classList.add('dragover');
            });
            
            element.addEventListener('dragleave', (e) => {
                e.preventDefault();
                element.classList.remove('dragover');
            });
            
            element.addEventListener('drop', (e) => {
                e.preventDefault();
                element.classList.remove('dragover');
                
                if (e.dataTransfer.files.length > 0) {
                    const imageFiles = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
                    if (imageFiles.length > 0) {
                        callback(imageFiles);
                    } else {
                        alert('请选择图片文件');
                    }
                }
            });
        },

        handleFilesSelect(e) {
            if (e.target.files.length > 0) {
                this.handleFiles(Array.from(e.target.files));
            }
        },

        handleFiles(newFiles) {
            const imageFiles = newFiles.filter(f => f.type.startsWith('image/'));
            
            if (imageFiles.length === 0) {
                alert('请选择图片文件');
                return;
            }
            
            this.files = [...this.files, ...imageFiles];
            this.renderImageList();
            
            if (this.files.length >= 2) {
                this.collageToolsContainer.classList.remove('hidden');
                this.collageToolsContainer.classList.add('fade-in');
                this.actionButtons.classList.remove('hidden');
                this.actionButtons.classList.add('fade-in');
            }
        },

        renderImageList() {
            this.collageImageList.innerHTML = '';
            this.imageCount.textContent = `${this.files.length} 张`;
            
            this.files.forEach((file, index) => {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const item = document.createElement('div');
                    item.className = 'collage-item glass-effect rounded-xl overflow-hidden p-2 relative group';
                    item.draggable = true;
                    item.dataset.index = index;
                    
                    item.innerHTML = `
                        <img src="${e.target.result}" class="w-full h-24 object-cover rounded-lg" alt="图片 ${index + 1}">
                        <div class="absolute top-1 right-1 bg-red-500 text-white w-6 h-6 rounded-full flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity" data-remove="${index}">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </div>
                        <div class="text-xs text-center mt-1 text-gray-500">${index + 1}</div>
                    `;
                    
                    item.addEventListener('dragstart', (e) => {
                        this.draggedItem = index;
                        item.classList.add('dragging');
                    });
                    
                    item.addEventListener('dragend', () => {
                        item.classList.remove('dragging');
                        this.draggedItem = null;
                    });
                    
                    item.addEventListener('dragover', (e) => {
                        e.preventDefault();
                    });
                    
                    item.addEventListener('drop', (e) => {
                        e.preventDefault();
                        const targetIndex = parseInt(item.dataset.index);
                        if (this.draggedItem !== null && this.draggedItem !== targetIndex) {
                            const temp = this.files[this.draggedItem];
                            this.files[this.draggedItem] = this.files[targetIndex];
                            this.files[targetIndex] = temp;
                            this.renderImageList();
                        }
                    });
                    
                    const removeBtn = item.querySelector('[data-remove]');
                    removeBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const removeIndex = parseInt(removeBtn.dataset.remove);
                        this.files.splice(removeIndex, 1);
                        this.renderImageList();
                        
                        if (this.files.length < 2) {
                            this.collageToolsContainer.classList.add('hidden');
                            this.actionButtons.classList.add('hidden');
                        }
                    });
                    
                    this.collageImageList.appendChild(item);
                    lucide.createIcons();
                };
                reader.readAsDataURL(file);
            });
        },

        async preview() {
            await this.createCollage(false);
        },

        async apply() {
            await this.createCollage(true);
        },

        async createCollage(isApply) {
            if (this.files.length < 2) {
                alert('至少需要2张图片');
                return;
            }
            
            showLoading('正在创建拼接图...');
            
            try {
                const formData = new FormData();
                this.files.forEach(file => {
                    formData.append('files', file);
                });
                formData.append('mode', this.collageMode.value);
                formData.append('cols', this.gridCols.value);
                formData.append('spacing', this.collageSpacing.value);
                formData.append('bg_color', this.collageBgColor.value);
                
                const response = await fetch('/collage', {
                    method: 'POST',
                    body: formData
                });
                
                if (response.ok) {
                    const blob = await response.blob();
                    const imageUrl = URL.createObjectURL(blob);
                    
                    this.collageResultImage.src = imageUrl;
                    this.collageResultPlaceholder.classList.add('hidden');
                    this.collageResultImage.classList.remove('hidden');
                    this.collageResultImage.classList.add('fade-in');
                    
                    if (isApply) {
                        this.currentResultBlob = blob;
                    }
                } else {
                    const errorText = await response.text();
                    alert('创建拼接图失败: ' + errorText);
                }
            } catch (error) {
                console.error('创建拼接图出错:', error);
                alert('创建拼接图失败，请重试');
            } finally {
                hideLoading();
            }
        },

        downloadImage() {
            if (!this.currentResultBlob) {
                alert('没有可下载的图片，请先生成拼接图');
                return;
            }
            
            downloadBlob(this.currentResultBlob, 'collage.png');
        },

        reset() {
            this.files = [];
            this.currentResultBlob = null;
            
            this.fileInput.value = '';
            this.collageImageList.innerHTML = '';
            this.collageToolsContainer.classList.add('hidden');
            this.actionButtons.classList.add('hidden');
            
            this.collageResultPlaceholder.classList.remove('hidden');
            this.collageResultImage.classList.add('hidden');
            
            this.imageCount.textContent = '0 张';
        }
    };

    const inpaintTab = {
        uploadArea: document.getElementById('uploadAreaInpaint'),
        fileInput: document.getElementById('fileInputInpaint'),
        inpaintToolsContainer: document.getElementById('inpaintToolsContainer'),
        actionButtons: document.getElementById('actionButtonsInpaint'),
        inpaintImage: document.getElementById('inpaintImage'),
        paintCanvas: document.getElementById('paintCanvas'),
        inpaintResultImage: document.getElementById('inpaintResultImage'),
        inpaintResultPlaceholder: document.getElementById('inpaintResultPlaceholder'),
        downloadButton: document.getElementById('downloadButtonInpaint'),
        resetButton: document.getElementById('resetButtonInpaint'),
        
        brushSize: document.getElementById('brushSize'),
        brushSizeValue: document.getElementById('brushSizeValue'),
        clearMask: document.getElementById('clearMask'),
        undoMask: document.getElementById('undoMask'),
        applyInpaint: document.getElementById('applyInpaint'),

        selectedFile: null,
        currentImageBlob: null,
        canvasContext: null,
        isDrawing: false,
        brushColor: '#ef4444',
        maskHistory: [],
        originalWidth: 0,
        originalHeight: 0,

        init() {
            this.bindEvents();
        },

        bindEvents() {
            this.uploadArea.addEventListener('click', () => this.fileInput.click());
            this.fileInput.addEventListener('change', (e) => this.handleFileSelect(e));
            this.setupDragDrop(this.uploadArea, (file) => this.handleFile(file));

            this.brushSize.addEventListener('input', (e) => {
                this.brushSizeValue.textContent = e.target.value;
            });

            document.querySelectorAll('[data-brush-color]').forEach(btn => {
                btn.addEventListener('click', () => {
                    document.querySelectorAll('[data-brush-color]').forEach(b => b.classList.remove('selected'));
                    btn.classList.add('selected');
                    this.brushColor = btn.dataset.brushColor;
                });
            });

            this.clearMask.addEventListener('click', () => this.clear());
            this.undoMask.addEventListener('click', () => this.undo());
            this.applyInpaint.addEventListener('click', () => this.apply());

            this.downloadButton.addEventListener('click', () => this.downloadImage());
            this.resetButton.addEventListener('click', () => this.reset());

            this.paintCanvas.addEventListener('mousedown', (e) => this.startDrawing(e));
            this.paintCanvas.addEventListener('mousemove', (e) => this.draw(e));
            this.paintCanvas.addEventListener('mouseup', () => this.stopDrawing());
            this.paintCanvas.addEventListener('mouseleave', () => this.stopDrawing());
        },

        setupDragDrop(element, callback) {
            element.addEventListener('dragover', (e) => {
                e.preventDefault();
                element.classList.add('dragover');
            });
            
            element.addEventListener('dragleave', (e) => {
                e.preventDefault();
                element.classList.remove('dragover');
            });
            
            element.addEventListener('drop', (e) => {
                e.preventDefault();
                element.classList.remove('dragover');
                
                if (e.dataTransfer.files.length > 0) {
                    const file = e.dataTransfer.files[0];
                    if (file.type.startsWith('image/')) {
                        callback(file);
                    } else {
                        alert('请选择图片文件');
                    }
                }
            });
        },

        handleFileSelect(e) {
            if (e.target.files.length > 0) {
                this.handleFile(e.target.files[0]);
            }
        },

        handleFile(file) {
            if (!file.type.startsWith('image/')) {
                alert('请选择图片文件');
                return;
            }
            
            this.selectedFile = file;
            this.currentImageBlob = file;
            
            const reader = new FileReader();
            reader.onload = (e) => {
                this.inpaintImage.src = e.target.result;
                
                const img = new Image();
                img.onload = () => {
                    this.originalWidth = img.width;
                    this.originalHeight = img.height;
                    
                    this.inpaintImage.onload = () => {
                        this.setupCanvas();
                    };
                };
                img.src = e.target.result;
                
                this.inpaintToolsContainer.classList.remove('hidden');
                this.inpaintToolsContainer.classList.add('fade-in');
                this.actionButtons.classList.remove('hidden');
                this.actionButtons.classList.add('fade-in');
                
                this.inpaintResultPlaceholder.classList.remove('hidden');
                this.inpaintResultImage.classList.add('hidden');
            };
            reader.readAsDataURL(file);
        },

        setupCanvas() {
            const rect = this.inpaintImage.getBoundingClientRect();
            this.paintCanvas.width = rect.width;
            this.paintCanvas.height = rect.height;
            
            this.canvasContext = this.paintCanvas.getContext('2d');
            this.canvasContext.clearRect(0, 0, this.paintCanvas.width, this.paintCanvas.height);
            
            this.maskHistory = [];
            this.saveMaskState();
        },

        saveMaskState() {
            this.maskHistory.push(this.paintCanvas.toDataURL());
            if (this.maskHistory.length > 10) {
                this.maskHistory.shift();
            }
        },

        startDrawing(e) {
            this.isDrawing = true;
            this.draw(e);
        },

        draw(e) {
            if (!this.isDrawing) return;
            
            const rect = this.paintCanvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const size = parseInt(this.brushSize.value);
            
            this.canvasContext.fillStyle = this.brushColor;
            this.canvasContext.beginPath();
            this.canvasContext.arc(x, y, size / 2, 0, Math.PI * 2);
            this.canvasContext.fill();
        },

        stopDrawing() {
            if (this.isDrawing) {
                this.isDrawing = false;
                this.saveMaskState();
            }
        },

        clear() {
            if (this.canvasContext) {
                this.canvasContext.clearRect(0, 0, this.paintCanvas.width, this.paintCanvas.height);
                this.saveMaskState();
            }
        },

        undo() {
            if (this.maskHistory.length > 1) {
                this.maskHistory.pop();
                const previousState = this.maskHistory[this.maskHistory.length - 1];
                const img = new Image();
                img.onload = () => {
                    this.canvasContext.clearRect(0, 0, this.paintCanvas.width, this.paintCanvas.height);
                    this.canvasContext.drawImage(img, 0, 0);
                };
                img.src = previousState;
            }
        },

        async apply() {
            if (!this.currentImageBlob) {
                alert('请先上传图片');
                return;
            }
            
            const maskData = this.paintCanvas.toDataURL();
            
            const tempCanvas = document.createElement('canvas');
            const tempCtx = tempCanvas.getContext('2d');
            tempCanvas.width = this.originalWidth;
            tempCanvas.height = this.originalHeight;
            
            const displayScaleX = this.originalWidth / this.paintCanvas.width;
            const displayScaleY = this.originalHeight / this.paintCanvas.height;
            
            tempCtx.scale(displayScaleX, displayScaleY);
            tempCtx.drawImage(this.paintCanvas, 0, 0);
            
            const originalMaskData = tempCanvas.toDataURL();
            
            showLoading('正在AI智能修复，请稍候...');
            
            try {
                const formData = new FormData();
                formData.append('file', this.currentImageBlob);
                formData.append('mask', originalMaskData);
                formData.append('mask_type', 'base64');
                
                const response = await fetch('/remove-object', {
                    method: 'POST',
                    body: formData
                });
                
                if (response.ok) {
                    const blob = await response.blob();
                    const imageUrl = URL.createObjectURL(blob);
                    
                    this.inpaintResultImage.src = imageUrl;
                    this.inpaintResultPlaceholder.classList.add('hidden');
                    this.inpaintResultImage.classList.remove('hidden');
                    this.inpaintResultImage.classList.add('fade-in');
                    
                    this.currentImageBlob = blob;
                    this.inpaintImage.src = imageUrl;
                    
                    this.inpaintImage.onload = () => {
                        this.setupCanvas();
                    };
                } else {
                    const errorText = await response.text();
                    alert('修复失败: ' + errorText);
                }
            } catch (error) {
                console.error('修复出错:', error);
                alert('修复失败，请重试');
            } finally {
                hideLoading();
            }
        },

        downloadImage() {
            if (!this.currentImageBlob) {
                alert('没有可下载的图片');
                return;
            }
            
            const originalName = this.selectedFile ? this.selectedFile.name.split('.')[0] : 'inpainted';
            downloadBlob(this.currentImageBlob, `inpainted_${originalName}.png`);
        },

        reset() {
            this.selectedFile = null;
            this.currentImageBlob = null;
            this.maskHistory = [];
            this.isDrawing = false;
            
            this.fileInput.value = '';
            this.inpaintToolsContainer.classList.add('hidden');
            this.actionButtons.classList.add('hidden');
            
            this.inpaintResultPlaceholder.classList.remove('hidden');
            this.inpaintResultImage.classList.add('hidden');
        }
    };

    removebgTab.init();
    editTab.init();
    watermarkTab.init();
    collageTab.init();
    inpaintTab.init();
});
