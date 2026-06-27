import os
import json
import torch
from multiprocessing import Process, Queue
from pathlib import Path
from ultralytics import YOLO

def inference_worker(gpu_id, img_list, model_path, output_dir):
    """
    Task for a single inference process
    """
    # Specify the GPU visible to the current process
    os.environ["CUDA_VISIBLE_DEVICES"] = str(gpu_id)
    
    # Load model onto the specified GPU
    model = YOLO(model_path)
    
    for img_path in img_list:
        results = model.predict(img_path, device=f"cuda:{gpu_id}", conf=0.25, verbose=False)
        result = results[0]
        
        # Build the required JSON format
        output_data = {
            "id": int(Path(img_path).stem),
            "width": result.orig_shape[1],
            "height": result.orig_shape[0],
            "file_name": Path(img_path).name,
            "bboxes": []
        }
        
        # Iterate over detected boxes
        # box.xyxy format is [xmin, ymin, xmax, ymax]
        # JSON requires [xmin, ymin, width, height]
        raw_bboxes = []
        for i, box in enumerate(result.boxes):
            xyxy = box.xyxy[0].tolist()
            raw_bboxes.append({
                "bbox": [xyxy[0], xyxy[1], xyxy[2] - xyxy[0], xyxy[3] - xyxy[1]],
                "category_id": int(box.cls.item()) + 1  # YOLO ID + 1
            })
        
        sorted_bboxes = sorted(raw_bboxes, key=lambda b: (b["bbox"][1]+b["bbox"][3]/2,
                                                          b["bbox"][0]+b["bbox"][2]/2))

        for i, item in enumerate(sorted_bboxes):            
            output_data["bboxes"].append({
                "id": i,
                "bbox": item["bbox"],
                "category_id": item["category_id"]
            })
            
        # Save JSON
        json_name = Path(img_path).stem + ".json"
        with open(os.path.join(output_dir, json_name), 'w') as f:
            json.dump(output_data, f, indent=4)

def main():
    # --- Configuration parameters ---
    img_dir = "./images"         # Image folder path
    output_dir = "./labels"      # Output JSON folder
    model_path = "./yolo/weights/best.pt"  # Model path
    start_idx = 5                # Start index
    end_idx = 9                  # End index
    gpus = [0, 1]                # List of GPUs to use
    procs_per_gpu = 2            # Processes per GPU
    
    if not os.path.exists(output_dir):
        os.makedirs(output_dir)

    # 1. Filter images within the specified range
    all_imgs = []
    for i in range(start_idx, end_idx + 1):
        img_name = f"{i:06d}.png"  # Format as 002987.png
        img_path = os.path.join(img_dir, img_name)
        if os.path.exists(img_path):
            all_imgs.append(img_path)
    
    print(f"Found images to infer: {len(all_imgs)}")

    # 2. Split image list across different processes
    total_workers = len(gpus) * procs_per_gpu
    avg = len(all_imgs) // total_workers
    processes = []

    for i in range(total_workers):
        # Calculate the slice for the current worker
        start = i * avg
        end = None if i == total_workers - 1 else (i + 1) * avg
        subset = all_imgs[start:end]
        
        if not subset:
            continue
            
        # Assign GPU ID
        gpu_id = gpus[i // procs_per_gpu]
        
        p = Process(target=inference_worker, args=(gpu_id, subset, model_path, output_dir))
        p.start()
        processes.append(p)
        print(f"Process {i} started, handling {len(subset)} images, using GPU:{gpu_id}")

    # 3. Wait for all processes to finish
    for p in processes:
        p.join()

    print("All inference tasks completed.")

if __name__ == "__main__":
    main()