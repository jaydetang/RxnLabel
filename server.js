const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static('.'));

// Ensure directories exist
const imagesDir = path.join(__dirname, 'images');
const labelsDir = path.join(__dirname, 'labels');

if (!fs.existsSync(imagesDir)) {
    fs.mkdirSync(imagesDir);
}
if (!fs.existsSync(labelsDir)) {
    fs.mkdirSync(labelsDir);
}

// Get image list
app.get('/api/images', (req, res) => {
    try {
        const files = fs.readdirSync(imagesDir);
        const images = files.filter(file => {
            const ext = path.extname(file).toLowerCase();
            return ['.png', '.jpg', '.jpeg', '.gif', '.bmp'].includes(ext);
        });
        
        const imageList = images.map((filename, index) => {
            const labelPath = path.join(labelsDir, filename.replace(/\.[^.]+$/, '.json'));
            let hasLabel = false;
            
            if (fs.existsSync(labelPath)) {
                try {
                    const data = fs.readFileSync(labelPath, 'utf8');
                    const annotation = JSON.parse(data);
                    // Only consider annotated if bboxes or reactions have at least one non-empty entry
                    hasLabel = (annotation.bboxes && annotation.bboxes.length > 0) || 
                               (annotation.reactions && annotation.reactions.length > 0);
                } catch (error) {
                    console.error(`Error reading annotation file: ${labelPath}`, error);
                    hasLabel = false;
                }
            }
            
            return {
                id: index,
                filename: filename,
                hasLabel: hasLabel
            };
        });
        
        res.json(imageList);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get image
app.get('/api/images/:filename', (req, res) => {
    try {
        const filePath = path.join(imagesDir, req.params.filename);
        if (fs.existsSync(filePath)) {
            res.sendFile(filePath);
        } else {
            res.status(404).json({ error: 'Image not found' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get annotation data
app.get('/api/labels/:filename', (req, res) => {
    try {
        const jsonFilename = req.params.filename.replace(/\.[^.]+$/, '.json');
        const filePath = path.join(labelsDir, jsonFilename);
        
        if (fs.existsSync(filePath)) {
            const data = fs.readFileSync(filePath, 'utf8');
            res.json(JSON.parse(data));
        } else {
            res.status(404).json({ error: 'Label not found' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Save annotation data
app.post('/api/labels/:filename', (req, res) => {
    try {
        const jsonFilename = req.params.filename.replace(/\.[^.]+$/, '.json');
        const filePath = path.join(labelsDir, jsonFilename);
        
        // Check if there is annotation data, only save if bboxes or reactions have at least one non-empty entry
        const hasAnnotations = (req.body.bboxes && req.body.bboxes.length > 0) || 
                              (req.body.reactions && req.body.reactions.length > 0);
        
        if (hasAnnotations) {
            fs.writeFileSync(filePath, JSON.stringify(req.body, null, 4));
            res.json({ success: true });
        } else {
            // If no annotation data, delete existing file
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
            res.json({ success: true, message: 'No annotation data, file not saved' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
    console.log(`Please place images in the ${imagesDir} directory`);
});
