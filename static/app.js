document.addEventListener('DOMContentLoaded', function() {
    lucide.createIcons();
    
    const uploadArea = document.getElementById('uploadArea');
    const fileInput = document.getElementById('fileInput');
    const imagePreviewContainer = document.getElementById('imagePreviewContainer');
    const optionsContainer = document.getElementById('optionsContainer');
    const actionButtons = document.getElementById('actionButtons');
    const originalImage = document.getElementById('originalImage');
    const resultPlaceholder = document.getElementById('resultPlaceholder');
    const resultImage = document.getElementById('resultImage');
    const processButton = document.getElementById('processButton');
    const downloadButton = document.getElementById('downloadButton');
    const resetButton = document.getElementById('resetButton');
    const customColor = document.getElementById('customColor');
    const loadingOverlay = document.getElementById('loadingOverlay');
    
    let selectedFile = null;
    let processedImageBlob = null;
    let selectedBgColor = 'transparent';
    
    uploadArea.addEventListener('click', function() {
        fileInput.click();
    });
    
    fileInput.addEventListener('change', handleFileSelect);
    
    uploadArea.addEventListener('dragover', function(e) {
        e.preventDefault();
        uploadArea.classList.add('dragover');
    });
    
    uploadArea.addEventListener('dragleave', function(e) {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
    });
    
    uploadArea.addEventListener('drop', function(e) {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
        
        if (e.dataTransfer.files.length > 0) {
            const file = e.dataTransfer.files[0];
            if (file.type.startsWith('image/')) {
                handleFile(file);
            } else {
                alert('请选择图片文件');
            }
        }
    });
    
    function handleFileSelect(e) {
        if (e.target.files.length > 0) {
            handleFile(e.target.files[0]);
        }
    }
    
    function handleFile(file) {
        if (!file.type.startsWith('image/')) {
            alert('请选择图片文件');
            return;
        }
        
        selectedFile = file;
        
        const reader = new FileReader();
        reader.onload = function(e) {
            originalImage.src = e.target.result;
            imagePreviewContainer.classList.remove('hidden');
            imagePreviewContainer.classList.add('fade-in');
            optionsContainer.classList.remove('hidden');
            optionsContainer.classList.add('fade-in');
            actionButtons.classList.remove('hidden');
            actionButtons.classList.add('fade-in');
            
            resultPlaceholder.classList.remove('hidden');
            resultImage.classList.add('hidden');
            downloadButton.classList.add('hidden');
        };
        reader.readAsDataURL(file);
    }
    
    document.querySelectorAll('.color-option').forEach(button => {
        button.addEventListener('click', function() {
            document.querySelectorAll('.color-option').forEach(btn => {
                btn.classList.remove('selected', 'ring-3', 'ring-blue-500');
            });
            this.classList.add('selected', 'ring-3', 'ring-blue-500');
            selectedBgColor = this.dataset.color;
        });
    });
    
    customColor.addEventListener('change', function() {
        document.querySelectorAll('.color-option').forEach(btn => {
            btn.classList.remove('selected', 'ring-3', 'ring-blue-500');
        });
        selectedBgColor = this.value;
    });
    
    processButton.addEventListener('click', async function() {
        if (!selectedFile) {
            alert('请先选择图片');
            return;
        }
        
        loadingOverlay.classList.remove('hidden');
        processButton.disabled = true;
        
        try {
            const formData = new FormData();
            formData.append('file', selectedFile);
            
            if (selectedBgColor !== 'transparent') {
                formData.append('bg_color', selectedBgColor);
            }
            
            const response = await fetch('/remove-background', {
                method: 'POST',
                body: formData
            });
            
            if (response.ok) {
                processedImageBlob = await response.blob();
                const imageUrl = URL.createObjectURL(processedImageBlob);
                
                resultImage.src = imageUrl;
                resultPlaceholder.classList.add('hidden');
                resultImage.classList.remove('hidden');
                resultImage.classList.add('fade-in');
                downloadButton.classList.remove('hidden');
            } else {
                const errorText = await response.text();
                alert('处理失败: ' + errorText);
            }
        } catch (error) {
            console.error('处理图片时出错:', error);
            alert('处理失败，请重试');
        } finally {
            loadingOverlay.classList.add('hidden');
            processButton.disabled = false;
        }
    });
    
    downloadButton.addEventListener('click', function() {
        if (!processedImageBlob) {
            alert('没有可下载的图片');
            return;
        }
        
        const link = document.createElement('a');
        link.href = URL.createObjectURL(processedImageBlob);
        const originalName = selectedFile ? selectedFile.name.split('.')[0] : 'processed';
        link.download = `processed_${originalName}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    });
    
    resetButton.addEventListener('click', function() {
        selectedFile = null;
        processedImageBlob = null;
        selectedBgColor = 'transparent';
        
        fileInput.value = '';
        imagePreviewContainer.classList.add('hidden');
        optionsContainer.classList.add('hidden');
        actionButtons.classList.add('hidden');
        
        document.querySelectorAll('.color-option').forEach(btn => {
            btn.classList.remove('selected', 'ring-3', 'ring-blue-500');
        });
        document.querySelector('.color-option[data-color="transparent"]').classList.add('selected', 'ring-3', 'ring-blue-500');
        
        customColor.value = '#ffffff';
        
        resultPlaceholder.classList.remove('hidden');
        resultImage.classList.add('hidden');
        downloadButton.classList.add('hidden');
    });
});
