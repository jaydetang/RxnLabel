class AnnotationApp {
    constructor() {
        this.images = [];
        this.currentImageIndex = -1;
        this.currentImage = null;
        this.scale = 1;
        this.offsetX = 0;
        this.offsetY = 0;
        this.mode = 'draw'; // 'draw' or 'pan'
        this.isDragging = false;
        this.isDrawing = false;
        this.startX = 0;
        this.startY = 0;
        this.currentRect = null;
        this.bboxes = [];
        this.reactions = [];
        this.currentFilter = 'all';
        this.imageFilter = 'all'; // 'all', 'labeled', 'unlabeled'
        this.selectedReactionCell = null;
        
        this.canvas = document.getElementById('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.canvasWrapper = document.getElementById('canvasWrapper');
        this.canvasContainer = document.getElementById('canvasContainer');
        
        this.categoryColors = {
            1: '#e74c3c', // Mol - red
            2: '#2ecc71', // Txt - green
            3: '#f39c12'  // Idt - orange
        };
        
        // Reaction annotation visualization colors
        this.reactionColors = {
            reactants: '#e74c3c', // Reactants - red
            conditions: '#2ecc71', // Conditions - green
            products: '#3498db'    // Products - blue
        };
        
        this.selectedReactionForVisualization = null; // Used for visualizing the selected reaction
        
        this.init();
    }
    
    async init() {
        this.setupEventListeners();
        await this.loadImages();
        if (this.images.length > 0) {
            this.loadImage(0);
        }
    }
    
    setupEventListeners() {
        // Toolbar buttons
        document.getElementById('drawBtn').addEventListener('click', () => this.setMode('draw'));
        document.getElementById('panBtn').addEventListener('click', () => this.setMode('pan'));
        document.getElementById('zoomInBtn').addEventListener('click', () => this.zoom(1.2));
        document.getElementById('zoomOutBtn').addEventListener('click', () => this.zoom(0.8));
        document.getElementById('resetZoomBtn').addEventListener('click', () => this.resetZoom());
        
        // Navigation buttons
        document.getElementById('prevBtn').addEventListener('click', () => this.navigate(-1));
        document.getElementById('nextBtn').addEventListener('click', () => this.navigate(1));
        
        // Canvas events
        this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.canvas.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        this.canvas.addEventListener('wheel', (e) => this.handleWheel(e));
        this.canvas.addEventListener('dblclick', (e) => this.handleDoubleClick(e));
        
        // Category selection menu
        document.querySelectorAll('#categoryMenu button').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const categoryId = parseInt(e.target.dataset.category);
                this.finishDrawing(categoryId);
            });
        });
        
        // Tab switching
        document.querySelectorAll('.tab').forEach(tab => {
            tab.addEventListener('click', (e) => {
                document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
                e.target.classList.add('active');
                this.currentFilter = e.target.dataset.category;
                this.updateBboxList();
                this.redraw();
            });
        });
        
        // Add reaction button
        document.getElementById('addReactionBtn').addEventListener('click', () => this.addReaction());
        
        // Save button
        document.getElementById('submitBtn').addEventListener('click', () => this.saveAnnotation());
        
        // Image filter buttons
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                this.imageFilter = e.target.dataset.filter;
                this.updateImageList();
            });
        });
        
        // Close menu when clicking outside canvas
        document.addEventListener('click', (e) => {
            if (!e.target.closest('#categoryMenu') && !e.target.closest('#canvas')) {
                document.getElementById('categoryMenu').style.display = 'none';
            }
        });
    }
    
    async loadImages() {
        try {
            const response = await fetch('http://localhost:3000/api/images');
            this.images = await response.json();
            this.updateImageList();
        } catch (error) {
            console.error('Failed to load image list:', error);
            alert('Failed to load image list. Please make sure the server is running.');
        }
    }
    
    updateImageList() {
        const imageList = document.getElementById('imageList');
        imageList.innerHTML = '';
        
        // Filter images based on filter criteria
        const filteredImages = this.images.filter((img, index) => {
            switch (this.imageFilter) {
                case 'labeled':
                    return img.hasLabel;
                case 'unlabeled':
                    return !img.hasLabel;
                default: // 'all'
                    return true;
            }
        });
        
        filteredImages.forEach((img, filteredIndex) => {
            const item = document.createElement('div');
            item.className = 'image-item';
            
            // Only use hasLabel to determine whether to show as gray
            // Note: Color is based on whether annotation file exists, not on active state
            if (img.hasLabel) {
                item.classList.add('labeled');
            }
            
            // Find the original index
            const originalIndex = this.images.findIndex(image => image.filename === img.filename);
            if (originalIndex === this.currentImageIndex) {
                item.classList.add('active');
            }
            
            item.textContent = img.filename;
            item.addEventListener('click', () => this.loadImage(originalIndex));
            imageList.appendChild(item);
        });
        
        // Auto scroll to the currently selected image
        this.scrollToCurrentImage();
        
        this.updateImageInfo();
    }
    
    scrollToCurrentImage() {
        const imageList = document.getElementById('imageList');
        const activeItem = imageList.querySelector('.image-item.active');
        
        if (activeItem) {
            // Calculate scroll position to center the current image in the visible area
            const containerHeight = imageList.clientHeight;
            const itemHeight = activeItem.offsetHeight;
            const itemTop = activeItem.offsetTop;
            const scrollTop = itemTop - (containerHeight / 2) + (itemHeight / 2);
            
            // Smooth scroll to the target position
            imageList.scrollTo({
                top: scrollTop,
                behavior: 'smooth'
            });
        }
    }
    
    updateImageInfo() {
        const info = document.getElementById('imageInfo');
        info.textContent = `${this.currentImageIndex + 1} / ${this.images.length}`;
        
        document.getElementById('prevBtn').disabled = this.currentImageIndex <= 0;
        document.getElementById('nextBtn').disabled = this.currentImageIndex >= this.images.length - 1;
    }
    
    async loadImage(index) {
        if (index < 0 || index >= this.images.length) return;
        
        // Save current annotation
        if (this.currentImageIndex >= 0) {
            await this.saveAnnotation(true);
        }
        
        this.currentImageIndex = index;
        const imageData = this.images[index];
        
        // Reset state to avoid confusion
        this.currentRect = null;
        this.isDrawing = false;
        this.isDragging = false;
        this.selectedReactionCell = null;
        this.selectedReactionForVisualization = null;
        
        const img = new Image();
        img.onload = async () => {
            this.currentImage = img;
            this.resetZoom();
            
            // Load annotation data
            await this.loadAnnotation(imageData.filename);
            
            this.updateImageList();
            this.redraw();
        };
        img.src = `http://localhost:3000/api/images/${imageData.filename}`;
    }
    
    async loadAnnotation(filename) {
        try {
            const response = await fetch(`http://localhost:3000/api/labels/${filename}`);
            if (response.ok) {
                const data = await response.json();
                this.bboxes = data.bboxes || [];
                this.reactions = data.reactions || [];
            } else {
                this.bboxes = [];
                this.reactions = [];
            }
        } catch (error) {
            this.bboxes = [];
            this.reactions = [];
        }
        
        this.updateBboxList();
        this.updateReactionList();
    }
    
    async saveAnnotation(silent = false) {
        if (this.currentImageIndex < 0) return;
        
        const imageData = this.images[this.currentImageIndex];
        const annotation = {
            id: this.currentImageIndex,
            width: this.currentImage.width,
            height: this.currentImage.height,
            file_name: imageData.filename,
            bboxes: this.bboxes,
            reactions: this.reactions
        };
        
        // Check if there is annotation data
        const hasAnnotations = (this.bboxes && this.bboxes.length > 0) || 
                              (this.reactions && this.reactions.length > 0);
        
        if (!hasAnnotations && !silent) {
            // If no annotation data and not silent save, show red prompt
            this.showToast('No annotation data, not saving', 'error');
            return;
        }
        
        try {
            const response = await fetch(`http://localhost:3000/api/labels/${imageData.filename}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(annotation)
            });
            
            if (response.ok) {
                this.images[this.currentImageIndex].hasLabel = hasAnnotations;
                this.updateImageList();
                if (!silent) {
                    this.showToast('Saved successfully!', 'success');
                }
            }
        } catch (error) {
            console.error('Save failed:', error);
            if (!silent) {
                this.showToast('Save failed!', 'error');
            }
        }
    }
    
    showToast(message, type = 'info') {
        // Create Toast element
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        
        // Set styles - position to the top
        toast.style.cssText = `
            position: fixed;
            top: 2px;
            right: 20px;
            padding: 12px 20px;
            background: ${type === 'success' ? '#27ae60' : type === 'error' ? '#e74c3c' : '#3498db'};
            color: white;
            border-radius: 4px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.2);
            z-index: 10000;
            font-size: 14px;
            opacity: 0;
            transform: translateX(100%);
            transition: all 0.3s ease;
        `;
        
        document.body.appendChild(toast);
        
        // Show animation
        setTimeout(() => {
            toast.style.opacity = '1';
            toast.style.transform = 'translateX(0)';
        }, 100);
        
        // Auto disappear after 3 seconds
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100%)';
            setTimeout(() => {
                if (toast.parentNode) {
                    toast.parentNode.removeChild(toast);
                }
            }, 300);
        }, 2000);
    }
    
    setMode(mode) {
        this.mode = mode;
        document.getElementById('drawBtn').classList.toggle('active', mode === 'draw');
        document.getElementById('panBtn').classList.toggle('active', mode === 'pan');
        this.canvasWrapper.classList.toggle('grab', mode === 'pan');
        this.canvas.style.cursor = mode === 'draw' ? 'crosshair' : 'grab';
    }
    
    zoom(factor) {
        this.scale *= factor;
        this.scale = Math.max(0.1, Math.min(10, this.scale));
        this.redraw();
    }
    
    resetZoom() {
        if (!this.currentImage) return;
        
        const containerWidth = this.canvasContainer.clientWidth;
        const containerHeight = this.canvasContainer.clientHeight;
        
        // Increase canvas display range
        const displayWidth = Math.min(containerWidth * 0.95, 1000); // Increase to 95% and 1000px
        const displayHeight = Math.min(containerHeight * 0.95, 800); // Increase to 95% and 800px
        
        this.canvas.width = displayWidth;
        this.canvas.height = displayHeight;
        
        // Calculate scale to fit display area
        const scaleX = displayWidth / this.currentImage.width;
        const scaleY = displayHeight / this.currentImage.height;
        this.scale = Math.min(scaleX, scaleY);
        
        this.offsetX = 0;
        this.offsetY = 0;
        
        this.redraw();
    }
    
    handleMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        if (this.mode === 'pan') {
            this.isDragging = true;
            this.startX = x - this.offsetX;
            this.startY = y - this.offsetY;
            this.canvas.style.cursor = 'grabbing';
        } else if (this.mode === 'draw') {
            this.isDrawing = true;
            const worldPos = this.screenToWorld(x, y);
            this.startX = worldPos.x;
            this.startY = worldPos.y;
        }
    }
    
    handleMouseMove(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        if (this.isDragging && this.mode === 'pan') {
            this.offsetX = x - this.startX;
            this.offsetY = y - this.startY;
            this.redraw();
        } else if (this.isDrawing && this.mode === 'draw') {
            const worldPos = this.screenToWorld(x, y);
            
            // Constrain rectangle coordinates within image bounds
            const minX = 0;
            const minY = 0;
            const maxX = this.currentImage.width;
            const maxY = this.currentImage.height;
            
            const rectX = Math.max(minX, Math.min(this.startX, worldPos.x));
            const rectY = Math.max(minY, Math.min(this.startY, worldPos.y));
            const rectWidth = Math.min(maxX - rectX, Math.abs(worldPos.x - this.startX));
            const rectHeight = Math.min(maxY - rectY, Math.abs(worldPos.y - this.startY));
            
            this.currentRect = {
                x: rectX,
                y: rectY,
                width: rectWidth,
                height: rectHeight
            };
            this.redraw();
        }
    }
    
    handleMouseUp(e) {
        if (this.isDragging) {
            this.isDragging = false;
            this.canvas.style.cursor = this.mode === 'pan' ? 'grab' : 'crosshair';
        } else if (this.isDrawing && this.currentRect) {
            // Stop drawing immediately to prevent rectangle from changing while mouse moves
            this.isDrawing = false;
            
            if (this.currentRect.width > 5 && this.currentRect.height > 5) {
                // Show category selection menu
                const rect = this.canvas.getBoundingClientRect();
                const menu = document.getElementById('categoryMenu');
                menu.style.display = 'block';
                menu.style.left = (e.clientX + 10) + 'px';
                menu.style.top = e.clientY + 'px';
            } else {
                this.currentRect = null;
                this.redraw();
            }
        }
    }
    
    finishDrawing(categoryId) {
        if (this.currentRect) {
            // Calculate new ID: use current max ID + 1, start from 0 if no bbox
            let newId = 0;
            if (this.bboxes.length > 0) {
                const maxId = Math.max(...this.bboxes.map(bbox => bbox.id));
                newId = maxId + 1;
            }
            
            const bbox = {
                id: newId,
                bbox: [
                    this.currentRect.x,
                    this.currentRect.y,
                    this.currentRect.width,
                    this.currentRect.height
                ],
                category_id: categoryId
            };
            
            this.bboxes.push(bbox);
            this.currentRect = null;
            this.isDrawing = false;
            
            document.getElementById('categoryMenu').style.display = 'none';
            
            this.updateBboxList();
            this.redraw();
        }
    }
    
    handleWheel(e) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? 0.9 : 1.1;
        this.zoom(delta);
    }

    handleDoubleClick(e) {
        // Double click to cancel the current rectangle being drawn
        if (this.currentRect) {
            this.currentRect = null;
            this.isDrawing = false;
            document.getElementById('categoryMenu').style.display = 'none';
            this.redraw();
        }
    }
    
    screenToWorld(screenX, screenY) {
        const x = (screenX - this.offsetX - this.canvas.width / 2) / this.scale + this.currentImage.width / 2;
        const y = (screenY - this.offsetY - this.canvas.height / 2) / this.scale + this.currentImage.height / 2;
        return { x, y };
    }
    
    worldToScreen(worldX, worldY) {
        const x = (worldX - this.currentImage.width / 2) * this.scale + this.canvas.width / 2 + this.offsetX;
        const y = (worldY - this.currentImage.height / 2) * this.scale + this.canvas.height / 2 + this.offsetY;
        return { x, y };
    }
    
    redraw() {
        if (!this.currentImage) return;
        
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Draw image
        this.ctx.save();
        this.ctx.translate(this.canvas.width / 2 + this.offsetX, this.canvas.height / 2 + this.offsetY);
        this.ctx.scale(this.scale, this.scale);
        this.ctx.translate(-this.currentImage.width / 2, -this.currentImage.height / 2);
        this.ctx.drawImage(this.currentImage, 0, 0);
        this.ctx.restore();
        
        // If a reaction is selected for visualization, only show that reaction's objects
        if (this.selectedReactionForVisualization !== null) {
            this.drawReactionVisualization();
        } else {
            // Draw all bounding boxes normally
            this.drawAllBboxes();
        }
        
        // Draw the rectangle currently being drawn
        if (this.currentRect) {
            const screenPos = this.worldToScreen(this.currentRect.x, this.currentRect.y);
            const screenW = this.currentRect.width * this.scale;
            const screenH = this.currentRect.height * this.scale;
            
            this.ctx.strokeStyle = '#3498db';
            this.ctx.lineWidth = 2;
            this.ctx.setLineDash([5, 5]);
            this.ctx.strokeRect(screenPos.x, screenPos.y, screenW, screenH);
            this.ctx.setLineDash([]);
        }
    }
    
    drawAllBboxes() {
        this.bboxes.forEach((bbox, index) => {
            if (this.currentFilter !== 'all') {
                const filterMap = { mol: 1, txt: 2, idt: 3 };
                if (bbox.category_id !== filterMap[this.currentFilter]) {
                    return;
                }
            }
            
            const [x, y, w, h] = bbox.bbox;
            const screenPos = this.worldToScreen(x, y);
            const screenW = w * this.scale;
            const screenH = h * this.scale;
            
            this.ctx.strokeStyle = this.categoryColors[bbox.category_id];
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(screenPos.x, screenPos.y, screenW, screenH);
            
            // Draw ID - colored block matching bbox color with white text
            const idText = bbox.id.toString();
            this.ctx.font = 'bold 12px Arial'; // Reduce font size
            const textMetrics = this.ctx.measureText(idText);
            const padding = 4; // Reduce padding
            const boxWidth = textMetrics.width + padding * 2;
            const boxHeight = 16; // Reduce height
            
            // Draw background with same color as bounding box
            this.ctx.fillStyle = this.categoryColors[bbox.category_id];
            this.ctx.fillRect(screenPos.x, screenPos.y, boxWidth, boxHeight);
            
            // Draw white text
            this.ctx.fillStyle = '#ffffff';
            this.ctx.fillText(idText, screenPos.x + padding, screenPos.y + 12);
        });
    }
    
    drawReactionVisualization() {
        const reaction = this.reactions[this.selectedReactionForVisualization];
        if (!reaction) return;
        
        // Draw reactants (red)
        reaction.reactants.forEach(bboxId => {
            const bbox = this.bboxes.find(b => b.id === bboxId);
            if (bbox) {
                this.drawBboxWithColor(bbox, this.reactionColors.reactants);
            }
        });
        
        // Draw conditions (green)
        reaction.conditions.forEach(bboxId => {
            const bbox = this.bboxes.find(b => b.id === bboxId);
            if (bbox) {
                this.drawBboxWithColor(bbox, this.reactionColors.conditions);
            }
        });
        
        // Draw products (blue)
        reaction.products.forEach(bboxId => {
            const bbox = this.bboxes.find(b => b.id === bboxId);
            if (bbox) {
                this.drawBboxWithColor(bbox, this.reactionColors.products);
            }
        });
    }
    
    drawBboxWithColor(bbox, color) {
        const [x, y, w, h] = bbox.bbox;
        const screenPos = this.worldToScreen(x, y);
        const screenW = w * this.scale;
        const screenH = h * this.scale;
        
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(screenPos.x, screenPos.y, screenW, screenH);
        
        // Draw ID - colored block with white text
        const idText = bbox.id.toString();
        this.ctx.font = 'bold 12px Arial';
        const textMetrics = this.ctx.measureText(idText);
        const padding = 4;
        const boxWidth = textMetrics.width + padding * 2;
        const boxHeight = 16;
        
        // Draw background with same color as bounding box
        this.ctx.fillStyle = color;
        this.ctx.fillRect(screenPos.x, screenPos.y, boxWidth, boxHeight);
        
        // Draw white text
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fillText(idText, screenPos.x + padding, screenPos.y + 12);
    }
    
    updateBboxList() {
        const list = document.getElementById('bboxList');
        list.innerHTML = '';
        
        const filteredBboxes = this.bboxes.filter(bbox => {
            if (this.currentFilter === 'all') return true;
            const filterMap = { mol: 1, txt: 2, idt: 3 };
            return bbox.category_id === filterMap[this.currentFilter];
        });
        
        filteredBboxes.forEach(bbox => {
            const item = document.createElement('div');
            item.className = 'bbox-item';
            const categoryNames = { 1: 'mol', 2: 'txt', 3: 'idt' };
            item.classList.add(categoryNames[bbox.category_id]);
            
            const [x, y, w, h] = bbox.bbox;
            
            const content = document.createElement('div');
            content.className = 'bbox-content';
            content.innerHTML = `
                <strong>ID ${bbox.id} (${categoryNames[bbox.category_id].toUpperCase()}) </strong> 
                X: ${x.toFixed(1)}, Y: ${y.toFixed(1)}
                W: ${w.toFixed(1)}, H: ${h.toFixed(1)}
            `;
            
            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'delete-bbox';
            deleteBtn.textContent = '×';
            deleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.deleteBbox(bbox.id);
            });
            
            // Set pointer cursor for all object list items
            item.style.cursor = 'pointer';
            
            // Add click event to select object for adding to reaction
            // Regardless of current tab, if a reaction cell is selected, object can be added
            if (this.selectedReactionCell) {
                item.addEventListener('click', (e) => {
                    if (e.target !== deleteBtn) {
                        this.addObjectToReaction(bbox.id);
                    }
                });
            }
            
            item.appendChild(content);
            item.appendChild(deleteBtn);
            list.appendChild(item);
        });
    }
    
    addObjectToReaction(bboxId) {
        if (!this.selectedReactionCell) return;
        
        const { index, type } = this.selectedReactionCell;
        const reaction = this.reactions[index];
        
        if (!reaction[type].includes(bboxId)) {
            reaction[type].push(bboxId);
            this.updateReactionList();
        }
    }
    
    deleteBbox(bboxId) {
        // Delete from bboxes, but do not renumber
        this.bboxes = this.bboxes.filter(bbox => bbox.id !== bboxId);
        
        // Delete corresponding object from reactions
        this.reactions.forEach(reaction => {
            reaction.reactants = reaction.reactants.filter(id => id !== bboxId);
            reaction.conditions = reaction.conditions.filter(id => id !== bboxId);
            reaction.products = reaction.products.filter(id => id !== bboxId);
        });
        
        // No longer reassign IDs, keep numbering gaps
        // this.bboxes.forEach((bbox, index) => {
        //     bbox.id = index;
        // });
        
        this.updateBboxList();
        this.updateReactionList();
        this.redraw();
    }
    
    updateReactionList() {
        const list = document.getElementById('reactionList');
        list.innerHTML = '';
        
        this.reactions.forEach((reaction, index) => {
            const row = document.createElement('div');
            row.className = 'reaction-row';
            
            // Add row click event for visualization
            row.addEventListener('click', (e) => {
                // If clicking delete button or cell, do not trigger row click
                if (e.target.closest('.delete-reaction') || e.target.closest('.reaction-cell')) {
                    return;
                }
                
                // Toggle reaction visualization
                if (this.selectedReactionForVisualization === index) {
                    // If already selected, deselect
                    this.selectedReactionForVisualization = null;
                    row.classList.remove('active');
                } else {
                    // Select new reaction for visualization
                    this.selectedReactionForVisualization = index;
                    document.querySelectorAll('.reaction-row').forEach(r => r.classList.remove('active'));
                    row.classList.add('active');
                    // Cancel cell selection
                    this.selectedReactionCell = null;
                    document.querySelectorAll('.reaction-cell').forEach(c => c.classList.remove('active'));
                }
                this.redraw();
            });
            
            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'delete-reaction';
            deleteBtn.textContent = '×';
            deleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.reactions.splice(index, 1);
                this.updateReactionList();
                // If the currently visualized reaction is deleted, cancel visualization
                if (this.selectedReactionForVisualization === index) {
                    this.selectedReactionForVisualization = null;
                }
                this.redraw();
            });
            row.appendChild(deleteBtn);
            
            ['reactants', 'conditions', 'products'].forEach(type => {
                const cell = document.createElement('div');
                cell.className = 'reaction-cell';
                
                const title = document.createElement('div');
                title.className = 'reaction-cell-title';
                const titleMap = {
                    reactants: 'Reactants',
                    conditions: 'Conditions',
                    products: 'Products'
                };
                title.textContent = titleMap[type];
                cell.appendChild(title);
                
                const content = document.createElement('div');
                content.className = 'reaction-cell-content';
                
                reaction[type].forEach(id => {
                    const tag = document.createElement('span');
                    tag.className = 'object-tag';
                    tag.textContent = id;
                    tag.addEventListener('click', (e) => {
                        e.stopPropagation();
                        reaction[type] = reaction[type].filter(objId => objId !== id);
                        this.updateReactionList();
                    });
                    content.appendChild(tag);
                });
                
                cell.appendChild(content);
                
                cell.addEventListener('click', (e) => {
                    e.stopPropagation();
                    document.querySelectorAll('.reaction-cell').forEach(c => c.classList.remove('active'));
                    cell.classList.add('active');
                    this.selectedReactionCell = { index, type };
                    // Cancel reaction visualization
                    this.selectedReactionForVisualization = null;
                    document.querySelectorAll('.reaction-row').forEach(r => r.classList.remove('active'));
                    // When selecting a reaction cell, update bbox list to add click events
                    this.updateBboxList();
                    this.redraw();
                });
                
                row.appendChild(cell);
            });
            
            list.appendChild(row);
        });
    }
    
    addReaction() {
        this.reactions.push({
            reactants: [],
            conditions: [],
            products: []
        });
        this.updateReactionList();
    }
    
    navigate(direction) {
        // Save current annotation
        this.saveAnnotation(true);
        
        // Get filtered image list based on current filter criteria
        const filteredImages = this.images.filter((img, index) => {
            switch (this.imageFilter) {
                case 'labeled':
                    return img.hasLabel;
                case 'unlabeled':
                    return !img.hasLabel;
                default: // 'all'
                    return true;
            }
        });
        
        // Find the position of the current image in the filtered list
        const currentImage = this.images[this.currentImageIndex];
        const currentFilteredIndex = filteredImages.findIndex(img => img.filename === currentImage.filename);
        
        // Calculate new index
        let newFilteredIndex = currentFilteredIndex + direction;
        
        // Boundary check
        if (newFilteredIndex < 0 || newFilteredIndex >= filteredImages.length) {
            return;
        }
        
        // Find the index of the new image in the original list
        const newImage = filteredImages[newFilteredIndex];
        const newIndex = this.images.findIndex(img => img.filename === newImage.filename);
        
        if (newIndex >= 0 && newIndex < this.images.length) {
            this.loadImage(newIndex);
        }
    }
}

// Click on bbox on canvas to add to selected reaction cell
document.addEventListener('DOMContentLoaded', () => {
    const app = new AnnotationApp();
    
    app.canvas.addEventListener('click', (e) => {
        if (app.mode !== 'draw' || app.isDrawing) return;
        if (!app.selectedReactionCell) return;
        
        const rect = app.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const worldPos = app.screenToWorld(x, y);
        
        // Find the clicked bbox
        for (let i = app.bboxes.length - 1; i >= 0; i--) {
            const bbox = app.bboxes[i];
            const [bx, by, bw, bh] = bbox.bbox;
            
            if (worldPos.x >= bx && worldPos.x <= bx + bw &&
                worldPos.y >= by && worldPos.y <= by + bh) {
                
                const { index, type } = app.selectedReactionCell;
                const reaction = app.reactions[index];
                
                if (!reaction[type].includes(bbox.id)) {
                    reaction[type].push(bbox.id);
                    app.updateReactionList();
                }
                break;
            }
        }
    });
});
