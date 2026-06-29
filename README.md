# ⚛️ RxnLabel - Chemical Reaction Annotation Platform

> **Efficient Annotation Platform** for the paper: *[RobustRDP: Advancing Reaction Diagram Parsing via Synthetic-to-Real Data Scaling and Robustness-Oriented Training]()*

A web-based tool for annotating chemical reaction diagrams. It uses a **YOLO** model to automatically detect molecules and text regions in reaction images, and provides an interactive interface for labeling relationships between detected objects (reactants, conditions, and products).

<p align="center">
  <video src="https://github.com/jaydetang/RxnLabel/raw/refs/heads/main/OperationDemonstration.mp4#t=0.001" controls width="800">
    Your browser does not support the video tag. <a href="https://github.com/jaydetang/RxnLabel/raw/refs/heads/main/OperationDemonstration.mp4">Download the demo video</a>.
  </video>
</p>

---

## Features

- **Object Detection**: Automatically detect molecules (Mol) and text (Txt) regions in chemical reaction images using a YOLO model
- **Interactive Annotation**: Draw bounding boxes, assign categories (Mol/Txt/Idt), and organize them into reaction relationships
- **Reaction Labeling**: Define reaction relationships by grouping detected objects into reactants, conditions, and products
- **Visualization**: Color-coded visualization of reaction relationships (red for reactants, green for conditions, blue for products)
- **Image Navigation**: Browse through images with filtering by annotation status (all/annotated/unannotated)

---

## Data Format

Each annotation is stored as a JSON file with the following structure:

```json
{
  "id": 0,
  "width": 816,
  "height": 1358,
  "file_name": "000000.png",
  "bboxes": [
    {
      "id": 0,
      "bbox": [x, y, width, height],
      "category_id": 1
    }
  ],
  "reactions": [
    {
      "reactants": [0],
      "conditions": [1],
      "products": [2, 3, 4]
    }
  ]
}
```

### Category IDs

| ID  | Label | Description  |
|-----|-------|-------------|
| `1` | Mol   | Molecule    |
| `2` | Txt   | Text        |
| `3` | Idt   | Identifier  |

---

## Installation

### Prerequisites

- Python 3.8+
- Node.js 16+
- PyTorch (with CUDA support recommended)

### Setup

1. Clone the repository (with Git LFS):

   ```bash
   # Install Git LFS first if not already installed:
   #   Ubuntu/Debian: sudo apt install git-lfs
   #   macOS: brew install git-lfs
   #   Windows: https://git-lfs.com
   git lfs install

   git clone https://github.com/yourusername/RxnLabel.git
   cd RxnLabel
   git lfs pull
   ```

   > The YOLO model weights (`yolo/weights/best.pt`) are stored with Git LFS. If you skip `git lfs install` and `git lfs pull`, the weight file will be a placeholder pointer and the inference script will fail.

2. Install Python dependencies:

   ```bash
   pip install torch ultralytics
   ```

3. Install Node.js dependencies:

   ```bash
   npm install
   ```

4. Place your reaction images in the `images/` directory (PNG format, named as 6-digit numbers, e.g., `000000.png`)

---

## Usage

### Step 1: Object Detection

Run the YOLO inference script to detect molecules and text regions in your images:

```bash
python yolo/predict_bbox.py
```

This script will:

- Load images from the `images/` directory
- Run inference using the YOLO model
- Generate JSON annotation files in the `labels/` directory with detected bounding boxes

__Configuration__ (edit `yolo/predict_bbox.py`):

| Variable        | Description                       |
|-----------------|-----------------------------------|
| `start_idx` / `end_idx` | Range of image indices to process |
| `gpus`          | List of GPU IDs to use            |
| `procs_per_gpu` | Number of processes per GPU       |

After this step, each image will have a corresponding JSON file in `labels/` with populated `bboxes`.

### Step 2: Relationship Annotation

Start the web server to annotate relationships between detected objects:

```bash
node server.js
```

Then open your browser and navigate to: **[http://localhost:3000](http://localhost:3000)**

#### Annotation Workflow

1. __Browse Images__: Use the left panel to select images. Filter by annotation status (All/Annotated/Unannotated).

2. __Draw Bounding Boxes__ (if needed):

   - Switch to __Annotation Mode__ (✏️)
   - Click and drag on the canvas to draw a rectangle around an object
   - Select the category (MOL/TXT/IDT) from the popup menu
   - If you want to cancel the annotation of current object, double-click on the canvas

3. __Add Reactions__:

   - Click __"Add Reaction"__ to create a new reaction entry
   - Click on a reaction cell (Reactants/Conditions/Products) to select it
   - Click on a bounding box in the list to add it to the selected cell
   - Click on an object tag inside a cell to remove it

4. __Visualize Reactions__:

   - Click on a reaction row to highlight its objects on the canvas
   - Reactants are shown in __red__, Conditions in __green__, Products in __blue__

5. __Save__: Click __"Save Annotation"__ to persist your changes.

### Navigation Controls

| Button | Action |
|--------|--------|
| ✏️ Annotation Mode | Switch to drawing mode |
| ✋ Drag Mode | Switch to pan / zoom mode |
| 🔍 Zoom In | Zoom in |
| 🔍 Zoom Out | Zoom out |
| ♻️ Reset Zoom | Reset zoom level |
| ◀ Previous / Next ▶ | Navigate between images |

---

## Project Structure

```text
RxnLabel/
├── images/              # Input reaction images
├── labels/              # Generated annotation JSON files
├── yolo/
│   ├── predict_bbox.py  # YOLO inference script
│   └── weights/
│       └── best.pt      # YOLO model weights
├── OperationDemonstration.mp4  # Demo video showcasing the annotation workflow
├── app.js               # Frontend annotation application
├── index.html           # Main HTML page
├── server.js            # Node.js backend server
├── style.css            # Stylesheet
├── package.json         # Node.js dependencies
└── README.md            # This file
```

## License

[MIT License](LICENSE)

